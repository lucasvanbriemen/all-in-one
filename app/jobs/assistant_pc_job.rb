# Wakes the Jarvis PC or lets it hibernate (see Assistant::Pc).
class AssistantPcJob < ApplicationJob
  queue_as :default

  WAKE_RETRY = 30.seconds
  WAKE_ATTEMPTS = 20 # ten minutes: for an alarm that still leaves ten to set one on your phone
  SLEEP_RETRY = 15.minutes

  def perform(action, version, attempt: 1, alarm: false)
    return unless Assistant::Pc.version == version

    action == "wake" ? wake(version, attempt, alarm) : sleep(version)
  end

  private

  def wake(version, attempt, alarm)
    return if Assistant::Pc.ready?
    return give_up(alarm) if attempt > WAKE_ATTEMPTS

    begin
      Assistant::Pc.send_wake # harmless when it's already awake and still loading
    rescue Lights::Bridge::Error => error
      Rails.logger.warn("[pc] couldn't send the wake-up: #{error.message}")
    end
    self.class.set(wait: WAKE_RETRY).perform_later("wake", version, attempt: attempt + 1, alarm: alarm)
  end

  def give_up(alarm)
    Rails.logger.warn("[pc] didn't wake up")
    return unless alarm

    Notification.create!(title: "⏰ Jarvis isn't awake", source: "home.jarvis",
                         body: "The PC didn't start, so there may be no alarm sound. Set one on your phone.")
  end

  def sleep(version)
    alarm_soon = Lights::House.new.at_home? && Alarm.upcoming.where(wake_at: Time.current..1.hour.from_now).exists?
    return unless alarm_soon || Assistant::Pc.hibernate == :busy

    self.class.set(wait: SLEEP_RETRY).perform_later("sleep", version)
  end
end
