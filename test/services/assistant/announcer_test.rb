require "test_helper"

class Assistant::AnnouncerTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper

  ZONE = ActiveSupport::TimeZone[LightsConfig::TIME_ZONE]

  # Nothing here may reach Claude, the voice connector or the real speakers.
  setup do
    [ DeviceEvent, Alarm, Notification ].each(&:delete_all)
    @played, @made, @broken, @originals = [], [], [], []
    played, made, broken = @played, @made, @broken
    fake(Ai::Connector, :chat) { |**| broken.include?(:claude) ? raise(Ai::Connector::Error.new(503, "down")) : { "reply" => "Hello there." } }
    fake(Ai::Connector, :reset) { |**| nil }
    fake(Assistant::Speaker, :configured?) { true }
    fake(Assistant::Speaker, :make) { |text, chime: "notice"| made << [ text, chime ]; "sound" }
    fake(Assistant::Speaker, :play) { |audio| broken.include?(:pi) ? raise(Assistant::Speaker::Error, "the Pi isn't reachable") : played << audio }
    fake(Weather::Forecast, :weather_for_today) { raise "no weather in tests" }
  end

  teardown do
    @originals.reverse_each { |object, name, original| object.define_singleton_method(name, original) }
    Assistant::MorningSound::FOLDER.glob("morning-*").each(&:delete)
  end

  def fake(object, name, &block)
    @originals << [ object, name, object.method(name) ]
    object.define_singleton_method(name, &block)
  end

  def at(time, &) = travel_to(ZONE.parse("2026-12-29 #{time}"), &)

  def phone_home(value)
    DeviceEvent.create!(device_id: "iphone", device_type: "phone", attribute_name: "home_wifi", value: value, occurred_at: Time.current, created_at: Time.current)
  end

  test "a greeting is made and played, but not at night or when you left meanwhile" do
    at("18:00") { Assistant::Announcer.new.greet }
    assert_equal [ "sound" ], @played

    at("23:00") { Assistant::Announcer.new.greet }
    fake(Assistant::Speaker, :make) { |*, **| DeviceEvent.create!(device_id: "iphone", device_type: "phone", attribute_name: "home_wifi", value: false, occurred_at: Time.current, created_at: Time.current); "late" }
    at("18:30") { Assistant::Announcer.new.greet }
    assert_equal [ "sound" ], @played
  end

  test "the alarm plays the briefing that was made for it" do
    alarm = Alarm.create!(wake_at: ZONE.parse("2026-12-29 07:00"))
    Assistant::Announcer.new.prepare_morning(alarm)
    assert_equal [ [ "Hello there.", "alarm" ] ], @made
    assert_empty @played

    Assistant::Announcer.new.good_morning(alarm)
    assert_equal [ "sound" ], @played
  end

  test "without a briefing the alarm still makes a sound" do
    @broken << :claude
    alarm = Alarm.create!(wake_at: ZONE.parse("2026-12-29 07:00"))
    perform_enqueued_jobs { AssistantAnnounceJob.perform_later("prepare_morning", alarm.id) }
    Assistant::Announcer.new.good_morning(alarm)
    assert_equal [ Assistant::MorningSound::FALLBACK.binread ], @played
  end

  test "an alarm without speakers goes to your phone" do
    @broken << :pi
    Assistant::Announcer.new.good_morning(Alarm.create!(wake_at: ZONE.parse("2026-12-29 07:00")))
    assert_equal [ "⏰ Time to wake up" ], Notification.pluck(:title)
  end

  test "the alarm clock prepares the briefing a few minutes ahead" do
    fake(Alarm, :plan_daily!) { |*| nil }
    fake(Lights::Bridge, :change) { |*, **| nil }
    alarm = Alarm.create!(wake_at: ZONE.parse("2026-12-29 07:00"), sunrise: false)

    assert_no_enqueued_jobs(only: AssistantAnnounceJob) { AlarmClockJob.perform_now(ZONE.parse("2026-12-29 06:50")) }
    assert_enqueued_with(job: AssistantAnnounceJob, args: [ "prepare_morning", alarm.id ]) { AlarmClockJob.perform_now(ZONE.parse("2026-12-29 06:55")) }
  end
end
