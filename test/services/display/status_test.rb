require "test_helper"

class Display::StatusTest < ActiveSupport::TestCase
  ZONE = ActiveSupport::TimeZone[LightsConfig::TIME_ZONE]

  setup do
    [ DeviceEvent, Alarm, Reminder, Music::Play ].each(&:delete_all)
    @forecast = Weather::Forecast.method(:weather_for_today)
    Weather::Forecast.define_singleton_method(:weather_for_today) { raise "no weather in tests" }
  end

  teardown { Weather::Forecast.define_singleton_method(:weather_for_today, @forecast) }

  def status(time) = Display::Status.new(ZONE.parse("2026-12-26 #{time}")).to_h

  def report(id, attribute, value, type: "color_light")
    DeviceEvent.create!(device_id: id, device_type: type, attribute_name: attribute, value: value, occurred_at: Time.current, created_at: Time.current)
  end

  test "it's night in quiet hours, unless the living room is lit" do
    assert_not status("21:00")[:night]
    assert status("23:30")[:night]

    report "22-1", "isTurnedOn", true
    assert_not status("23:30")[:night]
  end

  test "rooms with a light on, with their lamps' colours" do
    assert_empty status("21:00")[:rooms]

    report "22-1", "isTurnedOn", true
    report "22-1", "currentHex", "#FFA640"
    report "24-1", "isTurnedOn", false
    assert_equal [ { name: "Living room", lamps: [ { "currentHex" => "#FFA640" } ] } ], status("21:00")[:rooms]
  end

  test "coming up mixes the alarm in with the reminders of the next day" do
    assert_empty status("18:00")[:coming_up]

    Alarm.create!(wake_at: ZONE.parse("2026-12-27 07:00"))
    Reminder.create!(title: "Bins out", remind_at: ZONE.parse("2026-12-26 19:00"))
    Reminder.create!(title: "Call", remind_at: ZONE.parse("2026-12-27 10:00"))
    Reminder.create!(title: "Next week", remind_at: ZONE.parse("2027-01-02 10:00"))
    assert_equal [ [ "19:00", "Bins out" ], [ "07:00", "Alarm" ], [ "10:00", "Call" ] ], status("18:00")[:coming_up].map(&:values)
    assert_equal "07:00", status("18:00")[:alarm]
  end

  test "knows whether the Frame shows the picture" do
    assert_not status("18:00")[:frame]
    report "frame-tv", "art_mode", true, type: "tv"
    assert status("18:00")[:frame]
    report "frame-tv", "art_mode", false, type: "tv"
    assert_not status("18:00")[:frame]
  end

  test "only plays reported in the last moments are playing" do
    song = Music::Song.create!(id: "display-test", title: "Nightcall", artist: "Kavinsky", album: "OutRun", image_url: "https://example.com/a.jpg", duration: 258)
    now = ZONE.parse("2026-12-26 21:00")
    Music::Play.create!(song: song, seconds_played: 40, updated_at: now - 5.seconds)
    Music::Play.create!(song: song, seconds_played: 90, updated_at: now - 5.minutes)

    playing = status("21:00")[:playing]
    assert_equal [ 40 ], playing.pluck(:seconds)
    assert_equal "Nightcall", playing.first[:title]
  ensure
    Music::Play.delete_all
    song&.destroy
  end
end
