# Runs every minute (config/recurring.yml). When an alarm goes off the bedroom goes to the "Wake" scene
# and flashes for a minute (AlarmFlashJob), the heating goes to "home", and Jarvis says good morning.
# Only while you're home.
class AlarmClockJob < ApplicationJob
  queue_as :default

  # An alarm the server slept through isn't rung at lunchtime.
  TOO_LATE = 15.minutes

  def perform(now = Time.current)
    Alarm.plan_daily!(now)
    house = Lights::House.new

    Alarm.upcoming.where(wake_at: ..now).order(:wake_at).each do |alarm|
      alarm.update!(fired_at: now)
      ring(alarm, house) if house.at_home? && alarm.wake_at > now - TOO_LATE
    end

    prepare_morning(now) if house.at_home?
  end

  private

  # Once per alarm: the briefing is written and turned into sound before it's needed.
  def prepare_morning(now)
    return unless Assistant::Speaker.configured?

    alarm = Alarm.upcoming.where(wake_at: ..(now + AiConfig::MORNING_PREPARE)).order(:wake_at).first
    return unless alarm && Rails.cache.write("assistant/morning/#{alarm.id}", true, expires_in: 1.hour, unless_exist: true)

    AssistantAnnounceJob.perform_later("prepare_morning", alarm.id)
  end

  def wake_scene = LightsConfig::SCENES.find { |scene| scene[:name] == "Wake" }

  def ring(alarm, house)
    begin
      wake_scene&.dig(:devices)&.each do |slug, change|
        id = Lights::House.id_for(slug)
        Lights::Bridge.change(id, { on: true }.merge(change)) if id
      end
      if (thermostat = house.thermostat_id)
        Lights::Bridge.change(thermostat, setpoint: LightsConfig::HEATING.fetch(:home), mode: "heat")
      end
    rescue Lights::Bridge::Error => error
      Rails.logger.warn("[alarm] lights/heating failed: #{error.message}")
    end

    AlarmFlashJob.perform_later
    AssistantAnnounceJob.perform_later("good_morning", alarm.id)
  end
end
