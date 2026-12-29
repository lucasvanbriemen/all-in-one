require "test_helper"

class Assistant::AnnouncerTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper

  ZONE = ActiveSupport::TimeZone[LightsConfig::TIME_ZONE]

  # Nothing here may reach Claude, the voice connector or the real speakers.
  setup do
    [ DeviceEvent, Alarm, Notification ].each(&:delete_all)
    @played, @made, @broken, @volumes, @originals = [], [], [], [], []
    played, made, broken, volumes = @played, @made, @broken, @volumes
    fake(Ai::Connector, :chat) { |**| broken.include?(:claude) ? raise(Ai::Connector::Error.new(503, "down")) : { "reply" => "Hello there." } }
    fake(Ai::Connector, :reset) { |**| nil }
    fake(Assistant::Speaker, :configured?) { true }
    fake(Assistant::Speaker, :make) { |text, chime: "notice"| made << [ text, chime ]; "sound" }
    fake(Assistant::Speaker, :play) { |audio, volume: nil| volumes << volume; broken.include?(:pi) ? raise(Assistant::Speaker::Error, "the Pi isn't reachable") : played << audio }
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

  test "he talks as loud as the room you're in needs, softer in the evening, and the alarm ignores that" do
    seen_in = ->(id) { DeviceEvent.create!(device_id: id, device_type: "motion_sensor", attribute_name: "occupied", value: true, occurred_at: Time.current, created_at: Time.current) }
    at("18:00") do
      assert_equal(-10, Assistant::Volume.now)
      seen_in.call("27-2")
      Assistant::Announcer.new.greet
      seen_in.call("28-2")
      Assistant::Announcer.new.greet
    end
    at("21:00") { Assistant::Announcer.new.greet }
    Assistant::Announcer.new.good_morning(Alarm.create!(wake_at: ZONE.parse("2026-12-29 07:00")))
    assert_equal [ -2, -18, -21, nil ], @volumes
  end

  test "every notification is read out once, whatever it's from, but only at home and not at night" do
    store = ActiveSupport::Cache::MemoryStore.new
    fake(Rails, :cache) { store }
    announce = -> { Assistant::Announcer.new.announce_notifications(nil) }

    at("18:00") do
      Notification.create!(title: "Build failed", source: "github.repo")
      2.times { announce.call }
      assert_equal 1, @played.size

      Notification.create!(title: "Dinner?", source: "messages.slack.1", silent: true)
      announce.call
      assert_equal 2, @played.size

      phone_home(false)
      Notification.create!(title: "While you're out", source: "email.work")
      announce.call
    end

    at("23:00") do
      phone_home(true)
      Notification.create!(title: "Late", source: "email.work")
      announce.call
    end
    assert_equal 2, @played.size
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

  test "at the alarm the bedroom lights flash for a minute and stay on" do
    changes, flashes = [], []
    fake(Alarm, :plan_daily!) { |*| nil }
    fake(Lights::Bridge, :change) { |id, change| changes << id }
    fake(Lights::Bridge, :change_many) { |ids, change| flashes << [ ids, change[:on] ] }
    %w[14-1 15-1 16-1].each { |id| DeviceEvent.create!(device_id: id, device_type: "white_light", attribute_name: "isTurnedOn", value: false, occurred_at: Time.current, created_at: Time.current) }
    Alarm.create!(wake_at: ZONE.parse("2026-12-29 07:00"))

    assert_no_enqueued_jobs(only: AlarmFlashJob) { AlarmClockJob.perform_now(ZONE.parse("2026-12-29 06:50")) }
    assert_empty changes
    assert_enqueued_with(job: AlarmFlashJob) { AlarmClockJob.perform_now(ZONE.parse("2026-12-29 07:00")) }
    assert_equal %w[14-1 15-1 16-1], changes

    job, slept = AlarmFlashJob.new, 0
    job.define_singleton_method(:pause) { slept += AiConfig::FLASH_EVERY }
    job.perform
    assert_equal 1.minute, slept
    assert_equal [ false, true ] * 30 + [ true ], flashes.map(&:last)
    assert_equal [ %w[14-1 15-1 16-1] ], flashes.map(&:first).uniq
  end

  test "the alarm clock prepares the briefing a few minutes ahead" do
    fake(Alarm, :plan_daily!) { |*| nil }
    fake(Lights::Bridge, :change) { |*, **| nil }
    alarm = Alarm.create!(wake_at: ZONE.parse("2026-12-29 07:00"), sunrise: false)

    assert_no_enqueued_jobs(only: AssistantAnnounceJob) { AlarmClockJob.perform_now(ZONE.parse("2026-12-29 06:50")) }
    assert_enqueued_with(job: AssistantAnnounceJob, args: [ "prepare_morning", alarm.id ]) { AlarmClockJob.perform_now(ZONE.parse("2026-12-29 06:55")) }
  end
end
