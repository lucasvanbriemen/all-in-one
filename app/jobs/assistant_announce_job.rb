# Something Jarvis says without being asked (see Assistant::Announcer).
class AssistantAnnounceJob < ApplicationJob
  queue_as :default

  # A speaker or connector that's down shouldn't retry: by then the moment has passed.
  discard_on Assistant::Speaker::Error, Ai::Connector::Error do |_job, error|
    Rails.logger.warn("[assistant] couldn't speak: #{error.message}")
  end

  def perform(kind, *args)
    announcer = Assistant::Announcer.new
    case kind
    when "greet" then announcer.greet
    when "notifications" then announcer.announce_notifications(args.first)
    when "good_morning" then announcer.good_morning(Alarm.find_by(id: args.first))
    end
  end
end
