module Lights
  # Runs the rules in LightsConfig::AUTOMATIONS for one incoming event.
  # Called (through LightsAutomationJob) for every phone event and every live bridge event.
  class Automations
    BOOLEAN = ActiveModel::Type::Boolean.new

    # source: :phone or :bridge. value is whatever the event carried.
    def self.handle(source:, device_id:, attribute:, value:, at: Time.current)
      new(source:, device_id:, attribute:, value:, at:).run
    end

    # Whether any rule listens for this event, so most events never queue a job.
    def self.listens_for?(source, attribute)
      key = source.to_sym == :phone ? :phone : :attribute
      LightsConfig::AUTOMATIONS.any? { |rule| rule[:when][key].to_s == attribute.to_s }
    end

    def self.enqueue(source:, device_id:, attribute:, value:, at: Time.current)
      return unless listens_for?(source, attribute)

      LightsAutomationJob.perform_later(source.to_s, device_id, attribute.to_s, value, at.iso8601)
    end

    def initialize(source:, device_id:, attribute:, value:, at:)
      @source = source.to_sym
      @device_id = device_id
      @attribute = attribute.to_s
      @value = value
      @at = at
      @house = House.new
    end

    # The names of the rules that ran.
    def run
      LightsConfig::AUTOMATIONS.each do |rule|
        track_visit(rule) if rule[:off_when_left]
      rescue Bridge::Error => error
        Rails.logger.warn("[automations] #{rule[:name]} failed: #{error.message}")
      end

      LightsConfig::AUTOMATIONS.filter_map do |rule|
        next unless triggered?(rule[:when]) && conditions_met?(rule[:only_if] || {})

        perform(rule)
        Rails.logger.info("[automations] #{rule[:name]} ran (#{@attribute}=#{@value.inspect})")
        rule[:name]
      rescue Bridge::Error => error
        Rails.logger.warn("[automations] #{rule[:name]} failed: #{error.message}")
        nil
      end
    end

    def triggered?(trigger)
      if trigger[:phone]
        @source == :phone && @attribute == trigger[:phone].to_s && same_value?(trigger[:value], @value)
      elsif trigger[:device]
        @source == :bridge && @device_id == House.id_for(trigger[:device]) &&
          @attribute == trigger[:attribute].to_s && same_value?(trigger[:value], @value)
      else
        false
      end
    end

    def conditions_met?(conditions)
      return false if conditions.key?(:at_home) && @house.at_home? != conditions[:at_home]
      return false if conditions[:between] && !within?(*conditions[:between])

      true
    end

    private

    # Shortcuts sends "true"/"false" as text as often as as booleans.
    def same_value?(expected, actual)
      return BOOLEAN.cast(actual) == expected if expected == true || expected == false

      actual.to_s == expected.to_s
    end

    # "22:30".."04:00" runs past midnight; "09:00".."17:00" doesn't.
    def within?(from, to)
      local = @at.in_time_zone(LightsConfig::TIME_ZONE)
      now = local.hour * 60 + local.min
      start, finish = [ from, to ].map { |time| hours, minutes = time.split(":").map(&:to_i); hours * 60 + minutes }

      start <= finish ? (start <= now && now < finish) : (now >= start || now < finish)
    end

    def perform(rule)
      action = rule[:then]
      # First, so a bridge that's down doesn't cost the greeting.
      Assistant::Announcer.greet_later if action[:greet]
      Assistant::Pc.automate(action[:pc]) if action[:pc]

      if action[:lights]
        ids = @house.light_ids(action[:lights])
        Bridge.change_many(ids, action.except(:lights, :heating, :greet, :pc))
        schedule_off(rule, ids) if rule[:off_after] && ids.any?
      end

      if action[:heating] && (thermostat = @house.thermostat_id)
        Bridge.change(thermostat, setpoint: LightsConfig::HEATING.fetch(action[:heating]), mode: "heat")
      end
    end

    # A room with one door: every time it closes, someone went in or came out.
    # The first close starts a visit (kept in the cache); a close at least shortest_visit later ends it,
    # and the lights go off shortly after. Opening the door again in that moment runs the rule
    # and so cancels the switch-off. Starting a visit switches the lights on too. A door left open for left_open means nobody's inside:
    # lights off, visit over (LightsDoorLeftOpenJob). The visit also expires with off_after.
    def track_visit(rule)
      left = rule[:off_when_left]
      return unless @source == :bridge && @device_id == House.id_for(left[:device]) && @attribute == "open"

      if same_value?(true, @value)
        door_opened(rule, left)
      else
        door_closed(rule, left)
      end
    end

    def door_opened(rule, left)
      Rails.cache.write(self.class.door_open_key(rule), @at.iso8601(3), expires_in: 1.day)
      LightsDoorLeftOpenJob.set(wait: left[:left_open]).perform_later(rule[:name], @at.iso8601(3))
    end

    def door_closed(rule, left)
      Rails.cache.delete(self.class.door_open_key(rule))
      key = self.class.visit_key(rule)
      started = Rails.cache.read(key)

      if started.nil?
        Rails.cache.write(key, @at, expires_in: rule[:off_after])
        # Usually they're on already; not when you walked in through a door that was left open.
        perform(rule)
      elsif @at - started >= left[:shortest_visit]
        Rails.cache.delete(key)
        ids = @house.light_ids(rule[:then][:lights])
        schedule_off(rule, ids, wait: left[:after]) if ids.any?
        Rails.logger.info("[automations] #{rule[:name]}: came out, lights off in #{left[:after].inspect}")
      end
    end

    def self.visit_key(rule) = "automations/#{rule[:name]}/visit_started"
    def self.door_open_key(rule) = "automations/#{rule[:name]}/door_opened"

    # Every run bumps a counter. The job only switches off if no later run bumped it
    # again, so a door that keeps moving keeps the lights on.
    def schedule_off(rule, ids, wait: rule[:off_after])
      version = Rails.cache.increment("automations/#{rule[:name]}", 1, expires_in: 1.day)
      LightsAutomationOffJob.set(wait:).perform_later(rule[:name], version, ids)
    end
  end
end
