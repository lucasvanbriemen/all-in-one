require "test_helper"

class PortugueseReminderJobTest < ActiveJob::TestCase
  setup do
    Portuguese::Course.path = Rails.root.join("test/fixtures/files/portuguese")
    [ Portuguese::Card, Portuguese::Review, Portuguese::UnitProgress, Portuguese::Day, Portuguese::Step, Portuguese::Reward ].each(&:delete_all)
    Notification.where(source: PortugueseConfig::REMINDER_SOURCE).delete_all
  end

  teardown { Portuguese::Course.path = nil }

  def reminders = Notification.where(source: PortugueseConfig::REMINDER_SOURCE)

  test "a reminder goes out once while the goal isn't reached, and not after" do
    PortugueseReminderJob.perform_now("morning")
    PortugueseReminderJob.perform_now("morning")
    assert_equal 1, reminders.count

    Portuguese::Progress.new.day.update!(xp: 60, goal_met_at: Time.current)
    PortugueseReminderJob.perform_now("evening")
    assert_equal 1, reminders.count
  end

  test "the evening one warns about the streak" do
    Portuguese::Day.create!(date: Portuguese::Progress.new.today - 1, xp: 60, goal_met_at: 1.day.ago)
    PortugueseReminderJob.perform_now("evening")

    assert_match(/1-day streak|50 XP|XP/, [ reminders.last.title, reminders.last.body ].join(" "))
  end
end
