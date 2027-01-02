module Lights
  # Runs the rules in LightsConfig::AUTOMATIONS for one incoming event.
  # Called (through LightsAutomationJob) for every phone event and every live bridge event.
  class Automations
    BOOLEAN = ActiveModel::Type::Boolean.new

    # How long being seen in another room counts as "left" for a room with off_when_elsewhere.
    # Longer than the sensor takes to report empty after you walk out; short enough that popping
    # out and straight back in (the sensor never saw you leave) is forgotten by the time you sit still.
    ELSEWHERE_WINDOW = 3.minutes

    # source: :phone, :bridge or :clock. value is whatever the event carried.
    def self.handle(source:, device_id:, attribute:, value:, at: Time.current)
      new(source:, device_id:, attribute:, value:, at:).run
    end

    # Every minute (LightsClockJob): runs the rules with a `when: { at: ... }` for this minute.
    def self.tick(at = Time.current)
      handle(source: :clock, device_id: nil, attribute: "time", value: nil, at:)
    end

    # Whether any rule listens for this event, so most events never queue a job.
    # Rules with `stay` listen to motion ("occupied") to start their timer; the thermostat's
    # temperature is watched for open windows (OpenWindow).
    def self.listens_for?(source, attribute)
      key = source.to_sym == :phone ? :phone : :attribute
      return true if key == :attribute && attribute.to_s == "temperature"

      LightsConfig::AUTOMATIONS.any? do |rule|
        rule[:when][key].to_s == attribute.to_s || (key == :attribute && rule[:when][:stay] && attribute.to_s == "occupied")
      end
    end

    # Whether every motion sensor that saw anyone since `since` is in one of these rooms:
    # nobody was seen anywhere else, so you've been there all along. One person at home,
    # so never in guest mode.
    def self.stayed?(rooms, since)
      return false if House.new.guests?

      # Newest first by id (device_events has no other index); 200 is far more motion than fits in `since`.
      DeviceEvent.where(attribute_name: "occupied").order(id: :desc).limit(200)
        .select { |event| event.occurred_at > since && BOOLEAN.cast(event.value) }
        .all? { |event| rooms.include?(LightsConfig::DEVICES.dig(event.device_id, :room)) }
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
      begin
        OpenWindow.check(@house, @at) if @source == :bridge && @attribute == "temperature" && @device_id == @house.thermostat_id
      rescue Bridge::Error => error
        Rails.logger.warn("[open window] failed: #{error.message}")
      end

      LightsConfig::AUTOMATIONS.each do |rule|
        track_visit(rule) if rule[:off_when_left]
        track_motion(rule) if rule[:off_when_empty] || rule[:off_when_elsewhere]
        track_elsewhere(rule) if rule[:off_when_elsewhere]
        track_stay(rule) if rule[:when][:stay]
      rescue Bridge::Error => error
        Rails.logger.warn("[automations] #{rule[:name]} failed: #{error.message}")
      end

      LightsConfig::AUTOMATIONS.filter_map do |rule|
        next unless triggered?(rule) && conditions_met?(rule[:only_if] || {})

        perform(rule)
        Rails.logger.info("[automations] #{rule[:name]} ran (#{@attribute}=#{@value.inspect})")
        rule[:name]
      rescue Bridge::Error => error
        Rails.logger.warn("[automations] #{rule[:name]} failed: #{error.message}")
        nil
      end
    end

    def triggered?(rule)
      trigger = rule[:when]
      if trigger[:phone]
        @source == :phone && @attribute == trigger[:phone].to_s && same_value?(trigger[:value], @value)
      elsif trigger[:at]
        @source == :clock && Clock.minute_of_day(@at) == Clock.minutes(trigger[:at], @at)
      elsif trigger[:stay]
        @source == :stay && @attribute == rule[:name]
      elsif trigger[:device]
        @source == :bridge && self.class.ids_for(trigger[:device]).include?(@device_id) &&
          @attribute == trigger[:attribute].to_s && same_value?(trigger[:value], @value)
      else
        false
      end
    end

    def conditions_met?(conditions)
      return false if conditions.key?(:at_home) && @house.at_home? != conditions[:at_home]
      return false if conditions[:between] && !Clock.within?(*conditions[:between], @at)
      return false if conditions[:lights_on] && !@house.lit?(conditions[:lights_on])
      return false if conditions[:lights_off] && @house.lit?(conditions[:lights_off])
      return false if conditions[:here] && !@house.here?(conditions[:here])
      return false if conditions[:heating_above] && !heating_compared(conditions[:heating_above], :>)
      return false if conditions[:heating_below] && !heating_compared(conditions[:heating_below], :<)

      true
    end

    private

    # The thermostat's setpoint compared with a HEATING preset; false without a thermostat or setpoint.
    def heating_compared(preset, operator)
      setpoint = (id = @house.thermostat_id) && @house.setpoint(id)
      setpoint.present? && setpoint.to_f.public_send(operator, LightsConfig::HEATING.fetch(preset))
    end

    # Motion in one of a stay rule's rooms starts its timer; LightsStayJob runs the rule `for` later
    # if nobody was seen anywhere else in between. Every sighting starts one, so coming back after
    # popping out starts over; once the rule has done its thing, its only_if keeps the rest from repeating it.
    def track_stay(rule)
      return unless @source == :bridge && @attribute == "occupied" && same_value?(true, @value)
      return unless Array(rule[:when][:stay]).include?(LightsConfig::DEVICES.dig(@device_id, :room))

      LightsStayJob.set(wait: rule[:when][:for]).perform_later(rule[:name], @at.iso8601(3))
    end

    # Shortcuts sends "true"/"false" as text as often as as booleans.
    def same_value?(expected, actual)
      return BOOLEAN.cast(actual) == expected if expected == true || expected == false

      actual.to_s == expected.to_s
    end

    def perform(rule)
      action = rule[:then]
      # First, so a bridge that's down doesn't cost the greeting.
      Assistant::Announcer.greet_later if action[:greet]
      Scenes.apply(action[:scene], except: action[:except]) if action[:scene]
      House.set_guests(action[:guests]) if action.key?(:guests) && @house.guests? != action[:guests]
      Music::Speakers.pause if action[:music] == :pause
      Notification.create!(title: action[:notify][:title], body: action[:notify][:body], source: "home.automations") if action[:notify]

      if action[:lights]
        ids = @house.light_ids(action[:lights])
        Bridge.change_many(ids, light_change(action))
        schedule_off(rule, ids) if rule[:off_after] && ids.any?
      end

      if action[:heating] && (thermostat = @house.thermostat_id)
        setpoint = LightsConfig::HEATING.fetch(action[:heating])
        OpenWindow.paused? ? OpenWindow.resume_to(setpoint) : Bridge.change(thermostat, setpoint:, mode: "heat")
      end
    end

    # mood: true takes brightness and colour from the time of day (LightsConfig::MOODS).
    def light_change(action)
      change = action.except(:lights, :heating, :greet, :scene, :except, :mood, :guests, :music, :notify)
      change = Clock.mood(@at).slice(:brightness, :mireds).merge(change) if action[:mood]
      change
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

    # A room with a motion sensor: empty schedules the lights off, movement calls that off again.
    # This runs whether or not the rule's conditions hold, so a room you lit yourself also goes dark
    # once you've left it.
    # With several sensors (rule[:sensors]), the room only counts as empty once all of them are quiet.
    def track_motion(rule)
      sensors = self.class.sensor_ids(rule)
      return unless @source == :bridge && sensors.include?(@device_id) && @attribute == "occupied"

      if same_value?(true, @value)
        cancel_off(rule)
        Rails.cache.delete(self.class.elsewhere_key(rule))
        return
      end
      return if sensors.any? { |id| @house.occupied?(id) }

      left = rule[:off_when_elsewhere] && !@house.guests? && Rails.cache.exist?(self.class.elsewhere_key(rule))
      wait = left ? rule[:off_when_elsewhere] : rule[:off_when_empty]
      ids = rule_light_ids(rule)
      schedule_off(rule, ids, wait:) if wait && @house.any_on?(ids)
    end

    # Motion in another room, or a door there opening, means you've left this one (one person at home,
    # so not in guest mode: then only off_when_empty applies).
    # Remembered for ELSEWHERE_WINDOW so the sensor here going quiet soon after counts as you leaving;
    # if it's quiet already, the lights go off off_when_elsewhere from now.
    def track_elsewhere(rule)
      return unless @source == :bridge && %w[occupied open].include?(@attribute) && same_value?(true, @value)
      return if @house.guests?

      sensors = self.class.sensor_ids(rule)
      room = LightsConfig::DEVICES.dig(@device_id, :room)
      return if room.nil? || sensors.any? { |id| LightsConfig::DEVICES.dig(id, :room) == room }

      Rails.cache.write(self.class.elsewhere_key(rule), @at.iso8601, expires_in: ELSEWHERE_WINDOW)
      # Only rooms that are lit: every sighting reaches every rule, and a dark room needs no commands.
      ids = rule_light_ids(rule)
      schedule_off(rule, ids, wait: rule[:off_when_elsewhere]) if @house.any_on?(ids) && sensors.none? { |id| @house.occupied?(id) }
    end

    # Bridge ids for a slug or a list of slugs.
    def self.ids_for(slugs) = Array(slugs).filter_map { |slug| House.id_for(slug) }

    # The sensors that make up a rule's room: rule[:sensors], else the ones that set it off.
    def self.sensor_ids(rule) = ids_for(rule[:sensors] || rule[:when][:device])

    # The lights a rule switches: its lights selector, or the lights in its scene.
    def rule_light_ids(rule)
      action = rule[:then]
      return @house.light_ids(action[:lights]) if action[:lights]

      scene = action[:scene] && Scenes.find(action[:scene])
      scene ? @house.light_ids(scene[:devices].keys - Array(action[:except])) : []
    end

    def self.visit_key(rule) = "automations/#{rule[:name]}/visit_started"
    def self.door_open_key(rule) = "automations/#{rule[:name]}/door_opened"
    def self.elsewhere_key(rule) = "automations/#{rule[:name]}/seen_elsewhere"

    # Every run bumps a counter. The job only switches off if no later run bumped it
    # again, so a door that keeps moving keeps the lights on.
    def schedule_off(rule, ids, wait: rule[:off_after])
      LightsAutomationOffJob.set(wait:).perform_later(rule[:name], cancel_off(rule), ids)
    end

    # Makes any switch-off that's still waiting for this rule do nothing. Returns the new version.
    def cancel_off(rule)
      Rails.cache.increment("automations/#{rule[:name]}", 1, expires_in: 1.day)
    end
  end
end
