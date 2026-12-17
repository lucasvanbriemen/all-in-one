# Something Jarvis says without being asked (see Assistant::Announcer).
class AssistantAnnounceJob < ApplicationJob
  queue_as :default

  # A speaker or connector that's down shouldn't retry: by then the moment has passed.
  discard_on Assistant::Speaker::Error, Ai::Connector::Error do |_job, error|
    Rails.logger.warn("[assistant] couldn't speak: #{error.message}")
  end

  # The PC may still be waking up: hold a greeting or good morning for up to three minutes.
  PC_RETRY = 15.seconds
  PC_ATTEMPTS = 12

  def perform(kind, *args, attempt: 1)
    if Assistant::Pc.configured? && !Assistant::Pc.ready?
      return if kind == "notifications" # asleep: they're in the next summary
      return self.class.set(wait: PC_RETRY).perform_later(kind, *args, attempt: attempt + 1) if attempt <= PC_ATTEMPTS
    end

    announcer = Assistant::Announcer.new
    case kind
    when "greet" then announcer.greet
    when "notifications" then announcer.announce_notifications(args.first)
    when "good_morning" then announcer.good_morning(Alarm.find_by(id: args.first))
    end
  end
end
