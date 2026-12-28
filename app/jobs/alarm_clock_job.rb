# Runs every minute (config/recurring.yml). Before an alarm the bedroom lights slowly come up
# like a sunrise; at the time itself the room goes to the "Wake" scene, the heating to "home",
# and Jarvis says good morning. Only while you're home.
class AlarmClockJob < ApplicationJob
  queue_as :default

  # A warm start for colour lights; the Wake scene takes over at the end.
  SUNRISE_HEX = "#FFAA55".freeze
  # An alarm the server slept through isn't rung at lunchtime.
  TOO_LATE = 15.minutes

  def perform(now = Time.current)
    Alarm.plan_daily!(now)
    house = Lights::House.new

    Alarm.upcoming.where(wake_at: ..now).order(:wake_at).each do |alarm|
      alarm.update!(fired_at: now)
      ring(alarm, house) if house.at_home? && alarm.wake_at > now - TOO_LATE
    end

    wake_pc(now) if house.at_home?
    prepare_morning(now) if house.at_home?

    # Once you're woken, a second alarm soon after doesn't dim the room again for its sunrise.
    return if !house.at_home? || Alarm.where(fired_at: (now - AiConfig::SUNRISE)..).exists?

    next_alarm = Alarm.upcoming.where(sunrise: true, wake_at: ..(now + AiConfig::SUNRISE)).order(:wake_at).first
    sunrise(next_alarm, now) if next_alarm
  end

  private

  # Once per alarm; the job itself keeps trying until the PC is up.
  def wake_pc(now)
    return unless Assistant::Pc.configured?

    alarm = Alarm.upcoming.where(wake_at: ..(now + AiConfig::PC_WAKE_BEFORE)).order(:wake_at).first
    return unless alarm && Rails.cache.write("assistant/pc_woken/#{alarm.id}", true, expires_in: 1.hour, unless_exist: true)

    Assistant::Pc.wake_later(alarm: true)
  end

  # Once per alarm: the briefing is written and turned into sound before it's needed.
  def prepare_morning(now)
    return unless Assistant::Speaker.configured?

    alarm = Alarm.upcoming.where(wake_at: ..(now + AiConfig::MORNING_PREPARE)).order(:wake_at).first
    return unless alarm && Rails.cache.write("assistant/morning/#{alarm.id}", true, expires_in: 1.hour, unless_exist: true)

    AssistantAnnounceJob.perform_later("prepare_morning", alarm.id)
  end

  def wake_scene = LightsConfig::SCENES.find { |scene| scene[:name] == "Wake" }

  # Brightness grows with the time that's passed, so every tick sets where it should be by now.
  def sunrise(alarm, now)
    progress = 1 - ((alarm.wake_at - now) / AiConfig::SUNRISE.to_f)
    wake_scene&.dig(:devices)&.each do |slug, target|
      next unless (id = Lights::House.id_for(slug))

      brightness = [ (target.fetch(:brightness, 254) * progress).round, 1 ].max
      change = { on: true, brightness: brightness }
      change[:hex] = SUNRISE_HEX if target[:hex]
      Lights::Bridge.change(id, change)
    end
  rescue Lights::Bridge::Error => error
    Rails.logger.warn("[alarm] sunrise failed: #{error.message}")
  end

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

    AssistantAnnounceJob.perform_later("good_morning", alarm.id)
  end
end
