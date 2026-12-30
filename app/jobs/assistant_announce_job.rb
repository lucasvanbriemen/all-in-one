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
    when "greet" then announcer.greet(not_before: args.first)
    when "notifications" then announcer.announce_notifications(args.first)
    when "prepare_morning" then announcer.prepare_morning(Alarm.find(args.first))
    when "good_morning" then announcer.good_morning(Alarm.find(args.first))
    end
  end
end
