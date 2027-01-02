require "test_helper"

class Lights::AutomationsTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper

  THERMOSTAT_ID = Lights::House.id_for("thermostat")

  setup do
    DeviceEvent.delete_all
    @calls = []
    calls = @calls
    @change = Lights::Bridge.method(:change)
    @change_many = Lights::Bridge.method(:change_many)
    Lights::Bridge.define_singleton_method(:change) { |id, changes| calls << [ :change, id, changes ] }
    Lights::Bridge.define_singleton_method(:change_many) { |ids, changes| calls << [ :change_many, ids, changes ] }
    @pause_music = Music::Speakers.method(:pause)
    Music::Speakers.define_singleton_method(:pause) { calls << [ :pause_music ] }

    report "14-1", "white_light", "isTurnedOn", true
    report "22-1", "color_light", "isTurnedOn", true
    report THERMOSTAT_ID, "thermostat", "setpoint", 20.5
  end

  teardown do
    Lights::Bridge.define_singleton_method(:change, @change)
    Lights::Bridge.define_singleton_method(:change_many, @change_many)
    Music::Speakers.define_singleton_method(:pause, @pause_music)
  end

  test "leaving home turns every light off and the heating down" do
    phone "home_wifi", false, at: local("12:00")

    assert_equal [ "Leaving home" ], phone_event("home_wifi", "false", at: local("12:00"))
    assert_includes @calls, [ :change_many, [ "14-1", "22-1" ], { on: false } ]
    assert_includes @calls, [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:away], mode: "heat" } ]
    assert_includes @calls, [ :pause_music ]
  end

  test "leaving home switches guest mode off" do
    report "house", "house", "guests", true

    phone_event("home_wifi", false, at: local("12:00"))
    assert_not Lights::House.new.guests?
  end

  test "coming home in daylight turns the heating back up and leaves the lights alone" do
    assert_equal [ "Coming home", "Coming home to a warm house" ], phone_event("home_wifi", true, at: local("15:00"))
    assert_equal [ [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:home], mode: "heat" } ] ], @calls
  end

  test "coming home after sunset lights the hallway and sets the living room to golden hour" do
    assert_equal [ "Coming home", "Coming home to a warm house", "Coming home after dark", "Coming home in the evening" ],
      phone_event("home_wifi", true, at: local("18:00"))
    assert_includes @calls, [ :change, "22-1", { on: true, hex: "#FFA235", brightness: 160 } ]
  end

  test "coming home in the middle of the night lights only the hallway and keeps the heating low" do
    assert_equal [ "Coming home", "Coming home late", "Coming home after dark" ], phone_event("home_wifi", true, at: local("02:00"))
    assert_includes @calls, [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:night], mode: "heat" } ]
  end

  test "the wc door follows the time of day: bright by day, dim and warm at night" do
    report "12-1", "white_light", "isTurnedOn", false

    door "11-1", true, at: local("12:00")
    assert_includes @calls, [ :change_many, [ "12-1" ], { on: true, brightness: 230, mireds: 350 } ]

    @calls.clear
    door "11-1", true, at: local("03:00")
    assert_includes @calls, [ :change_many, [ "12-1" ], { on: true, brightness: 25, mireds: 454 } ]
  end

  test "at sunset a lit living room goes to golden hour" do
    sunset = Lights::Sun.sunset(Date.new(2026, 12, 12))

    assert_equal [ "Sunset" ], Lights::Automations.tick(sunset)
    assert_includes @calls, [ :change, "8-1", { on: true, hex: "#FFB067", brightness: 170 } ]
    assert_empty Lights::Automations.tick(sunset + 5.minutes)
  end

  test "golden hour at sunset leaves the kitchen alone" do
    report "24-1", "color_light", "isTurnedOn", false

    assert_equal [ "Sunset" ], Lights::Automations.tick(Lights::Sun.sunset(Date.new(2026, 12, 12)))
    assert_not @calls.any? { |call| call[1] == "24-1" }
  end

  test "at sunset a lit living room keeps its scene while you're in another room" do
    report "25-2", "motion_sensor", "occupied", true

    assert_empty Lights::Automations.tick(Lights::Sun.sunset(Date.new(2026, 12, 12)))
  end

  test "at sunset the living room changes when it's where you were seen last" do
    report "25-2", "motion_sensor", "occupied", true
    report "25-2", "motion_sensor", "occupied", false
    report "28-2", "motion_sensor", "occupied", true
    report "28-2", "motion_sensor", "occupied", false

    assert_equal [ "Sunset" ], Lights::Automations.tick(Lights::Sun.sunset(Date.new(2026, 12, 12)))
  end

  test "in guest mode a timed scene changes every lit room" do
    report "25-2", "motion_sensor", "occupied", true
    Lights::House.set_guests(true)

    assert_equal [ "Sunset" ], Lights::Automations.tick(Lights::Sun.sunset(Date.new(2026, 12, 12)))
  end

  test "half an hour after sunrise the living space goes off" do
    sunrise = Lights::Sun.sunrise(Date.new(2026, 12, 12))

    assert_equal [ "Morning" ], Lights::Automations.tick(sunrise + 30.minutes)
    assert_includes @calls, [ :change_many, [ "22-1" ], { on: false } ]
  end

  test "at sunset a dark living room stays dark" do
    report "22-1", "color_light", "isTurnedOn", false

    assert_empty Lights::Automations.tick(Lights::Sun.sunset(Date.new(2026, 12, 12)))
    assert_empty @calls
  end

  test "plugging the phone in late at home is bedtime" do
    phone "home_wifi", true, at: local("20:00")

    assert_equal [ "Bedtime" ], phone_event("charger", true, at: local("23:15"))
    assert_equal [ "Bedtime" ], phone_event("charger", true, at: local("01:30"))
    assert_includes @calls, [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:night], mode: "heat" } ]
  end

  test "plugging the phone in during the day does nothing" do
    phone "home_wifi", true, at: local("08:00")

    assert_empty phone_event("charger", true, at: local("15:00"))
    assert_empty @calls
  end

  test "plugging the phone in late while away does nothing" do
    phone "home_wifi", false, at: local("20:00")

    assert_empty phone_event("charger", true, at: local("23:30"))
  end

  test "unplugging is not bedtime" do
    phone "home_wifi", true, at: local("20:00")

    assert_empty phone_event("charger", false, at: local("23:30"))
  end

  test "motion lights a dark office dimly after sunset, and not at all by day" do
    %w[5-1 6-1 7-1].each { |id| report id, "white_light", "isTurnedOn", false }

    assert_empty motion(true, at: local("10:00"))
    assert_empty @calls

    assert_equal [ "Office motion" ], motion(true, at: local("17:30"))
    assert_includes @calls, [ :change, "5-1", { on: true, mireds: 454, brightness: 90 } ]
  end

  test "motion leaves a lit office alone" do
    report "5-1", "white_light", "isTurnedOn", true

    assert_empty motion(true, at: local("20:00"))
    assert_empty @calls
  end

  test "a quiet office goes dark after the long backstop, even when it was lit by hand" do
    %w[5-1 6-1 7-1].each { |id| report id, "white_light", "isTurnedOn", true }

    assert_equal 45, office_off_in { motion(false, at: local("10:00")) }
  end

  test "showing up in another room turns the office off a minute after it goes quiet" do
    with_memory_cache do
      %w[5-1 6-1 7-1].each { |id| report id, "white_light", "isTurnedOn", true }
      report "25-2", "motion_sensor", "occupied", true

      assert_nil office_off_in { door "11-1", true, at: local("10:00") }
      report "25-2", "motion_sensor", "occupied", false # the bridge's report is stored before the rules run
      assert_equal 1, office_off_in { motion(false, at: local("10:00:50")) }
    end
  end

  test "a door opening elsewhere while the office is already quiet turns it off a minute later" do
    with_memory_cache do
      %w[5-1 6-1 7-1].each { |id| report id, "white_light", "isTurnedOn", true }
      report "25-2", "motion_sensor", "occupied", false

      assert_equal 1, office_off_in { door "11-1", true, at: local("10:00") }
    end
  end

  test "with guests over, someone else in the wc doesn't turn the office off" do
    with_memory_cache do
      %w[5-1 6-1 7-1].each { |id| report id, "white_light", "isTurnedOn", true }
      report "25-2", "motion_sensor", "occupied", false
      report "house", "house", "guests", true

      assert_nil office_off_in { door "11-1", true, at: local("10:00") }
      assert_equal 45, office_off_in { motion(false, at: local("10:00:30")) }
    end
  end

  test "coming back to the office forgets that you were elsewhere" do
    with_memory_cache do
      %w[5-1 6-1 7-1].each { |id| report id, "white_light", "isTurnedOn", true }
      report "25-2", "motion_sensor", "occupied", true

      door "11-1", true, at: local("10:00")
      motion(true, at: local("10:00:30"))
      report "25-2", "motion_sensor", "occupied", false
      assert_equal 45, office_off_in { motion(false, at: local("10:00:50")) }
    end
  end

  test "hallway motion lights it in the evening, dims it at night and leaves it alone by day" do
    %w[3-1 4-1 10-1].each { |id| report id, "white_light", "isTurnedOn", false }

    assert_empty hallway_motion(at: local("12:00"))
    assert_equal [ "Hallway motion" ], hallway_motion(at: local("19:00"))
    assert_includes @calls, [ :change_many, [ "3-1", "4-1", "10-1" ], { on: true, brightness: 150, mireds: 420 } ]
    assert_equal [ "Hallway motion at night" ], hallway_motion(at: local("02:00"))
    assert_includes @calls, [ :change, "3-1", { on: true, mireds: 454, brightness: 10 } ]
    assert_equal [ "Hallway motion at night" ], hallway_motion(at: local("08:00"))
  end

  test "a quiet hallway goes dark after two minutes" do
    %w[3-1 4-1 10-1].each { |id| report id, "white_light", "isTurnedOn", true }

    before = enqueued_jobs.size
    freeze_time do
      Lights::Automations.handle(source: :bridge, device_id: "26-2", attribute: "occupied", value: false, at: local("19:00"))
      job = enqueued_jobs.drop(before).find { |j| j["arguments"][0] == "Hallway motion" }
      assert_equal 2, ((Time.zone.parse(job["scheduled_at"]) - Time.current) / 60).round
    end
  end

  test "the living room stays lit while either of its sensors sees you, and leaves the kitchen alone" do
    %w[9-1 8-1 22-1 23-1].each { |id| report id, "white_light", "isTurnedOn", true }
    report "29-2", "motion_sensor", "occupied", true
    report "28-2", "motion_sensor", "occupied", false

    assert_nil living_off_in { Lights::Automations.handle(source: :bridge, device_id: "28-2", attribute: "occupied", value: false, at: local("20:00")) }

    report "29-2", "motion_sensor", "occupied", false
    assert_equal 60, living_off_in { Lights::Automations.handle(source: :bridge, device_id: "29-2", attribute: "occupied", value: false, at: local("20:01")) }
  end

  test "walking into the dark living room sets golden hour without the kitchen" do
    %w[9-1 22-1 23-1 8-1 24-1].each { |id| report id, "white_light", "isTurnedOn", false }

    assert_equal [ "Living room motion" ], Lights::Automations.handle(source: :bridge, device_id: "28-2", attribute: "occupied", value: true, at: local("18:00"))
    assert_includes @calls, [ :change, "8-1", { on: true, hex: "#FFB067", brightness: 170 } ]
    assert_not @calls.any? { |call| call[1] == "24-1" }
  end

  test "being in the living room turns the kitchen off a minute after it's quiet" do
    with_memory_cache do
      report "24-1", "color_light", "isTurnedOn", true
      report "30-2", "motion_sensor", "occupied", false

      before = enqueued_jobs.size
      freeze_time do
        Lights::Automations.handle(source: :bridge, device_id: "28-2", attribute: "occupied", value: true, at: local("20:00"))
        job = enqueued_jobs.drop(before).find { |j| j["arguments"][0] == "Kitchen motion" }
        assert_equal 1, ((Time.zone.parse(job["scheduled_at"]) - Time.current) / 60).round
      end
    end
  end

  test "the bedroom lights up in the evening but never at night" do
    %w[14-1 15-1 16-1].each { |id| report id, "white_light", "isTurnedOn", false }

    assert_equal [ "Bedroom motion" ], Lights::Automations.handle(source: :bridge, device_id: "27-2", attribute: "occupied", value: true, at: local("20:00"))
    assert_empty Lights::Automations.handle(source: :bridge, device_id: "27-2", attribute: "occupied", value: true, at: local("23:30"))
  end

  test "an unplugged lamp that was last on doesn't keep the bedroom from lighting up" do
    report "14-1", "white_light", "reachable", false
    %w[15-1 16-1].each { |id| report id, "white_light", "isTurnedOn", false }

    assert_equal [ "Bedroom motion" ], Lights::Automations.handle(source: :bridge, device_id: "27-2", attribute: "occupied", value: true, at: local("20:00"))
  end

  test "walking into the kitchen lights only the kitchen, the same at any time" do
    report "24-1", "color_light", "isTurnedOn", false

    %w[12:00 19:00 23:30].each do |time|
      @calls.clear
      assert_equal [ "Kitchen motion" ], Lights::Automations.handle(source: :bridge, device_id: "30-2", attribute: "occupied", value: true, at: local(time))
      assert_equal [ [ :change_many, [ "24-1" ], { on: true, brightness: 230, mireds: 350 } ] ], @calls
    end
  end

  test "motion in the office starts the twenty-minute timer for turning the heating down" do
    motion(true, at: local("10:00"))

    job = enqueued_jobs.find { |j| j["job_class"] == "LightsStayJob" && j["arguments"][0] == "Out of the living room" }
    assert job
    assert_in_delta 20.minutes.from_now, Time.zone.parse(job["scheduled_at"]), 5
  end

  test "you've stayed in the office only if no sensor elsewhere saw you since" do
    since = 20.minutes.ago
    sighting "25-2", at: 10.minutes.ago
    assert Lights::Automations.stayed?(%w[office], since)

    sighting "26-2", at: 5.minutes.ago
    assert_not Lights::Automations.stayed?(%w[office], since)
  end

  test "guests in the house never count as you staying somewhere" do
    report "house", "house", "guests", true

    assert_not Lights::Automations.stayed?(%w[office], 20.minutes.ago)
  end

  test "staying in the office turns the heating down, once" do
    phone "home_wifi", true, at: local("08:00")

    assert_equal [ "Out of the living room" ], stay("Out of the living room", at: local("10:20"))
    assert_equal [ [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:away], mode: "heat" } ] ], @calls

    report THERMOSTAT_ID, "thermostat", "setpoint", LightsConfig::HEATING[:away]
    assert_empty stay("Out of the living room", at: local("10:40"))
  end

  test "settling in the living room turns the heating back up, but not after the evening cool-down" do
    phone "home_wifi", true, at: local("08:00")
    report THERMOSTAT_ID, "thermostat", "setpoint", LightsConfig::HEATING[:away]

    assert_empty stay("Back in the living room", at: local("22:30"))
    assert_equal [ "Back in the living room" ], stay("Back in the living room", at: local("17:10"))
    assert_equal [ [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:home], mode: "heat" } ] ], @calls
  end

  test "at dusk a push reminds you to close the curtains, only while you're home" do
    sunset = Lights::Sun.sunset(Date.new(2026, 12, 12))
    phone "home_wifi", false, at: sunset - 1.hour
    assert_no_difference -> { Notification.count } do
      assert_empty Lights::Automations.tick(sunset + 15.minutes)
    end

    phone "home_wifi", true, at: sunset - 1.minute
    assert_difference -> { Notification.where(source: "home.automations").count }, 1 do
      assert_equal [ "Close the curtains" ], Lights::Automations.tick(sunset + 15.minutes)
    end
  end

  test "the evening cool-down lowers the heating while you're home" do
    phone "home_wifi", true, at: local("18:00")

    assert_includes Lights::Automations.tick(local("21:15")), "Evening cool-down"
    assert_includes @calls, [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:night], mode: "heat" } ]
  end

  test "a sudden drop in the living room temperature pauses the heating, then puts it back" do
    with_memory_cache do
      temperature 19.0, at: 6.minutes.ago
      temperature 18.1, at: Time.current
      thermostat_temperature_event

      assert_equal [ [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:away], mode: "heat" } ] ], @calls
      assert enqueued_jobs.any? { |j| j["job_class"] == "LightsOpenWindowJob" }

      report THERMOSTAT_ID, "thermostat", "setpoint", LightsConfig::HEATING[:away]
      @calls.clear
      Lights::OpenWindow.resume
      assert_equal [ [ :change, THERMOSTAT_ID, { setpoint: 20.5, mode: "heat" } ] ], @calls
    end
  end

  test "cooling down slowly is not an open window" do
    with_memory_cache do
      temperature 19.0, at: 40.minutes.ago
      temperature 18.6, at: 5.minutes.ago
      temperature 18.4, at: Time.current
      thermostat_temperature_event

      assert_empty @calls
    end
  end

  test "a rule that sets the heating during an open-window pause sets where it goes back to" do
    with_memory_cache do
      temperature 19.0, at: 6.minutes.ago
      temperature 18.0, at: Time.current
      thermostat_temperature_event
      report THERMOSTAT_ID, "thermostat", "setpoint", LightsConfig::HEATING[:away]
      phone "home_wifi", true, at: local("18:00")
      @calls.clear

      Lights::Automations.tick(local("21:15")) # evening cool-down
      assert_empty @calls

      Lights::OpenWindow.resume
      assert_equal [ [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:night], mode: "heat" } ] ], @calls
    end
  end

  test "heating set by hand during an open-window pause is left alone" do
    with_memory_cache do
      temperature 19.0, at: 6.minutes.ago
      temperature 18.0, at: Time.current
      thermostat_temperature_event
      report THERMOSTAT_ID, "thermostat", "setpoint", 21.0
      @calls.clear

      Lights::OpenWindow.resume
      assert_empty @calls
    end
  end

  test "only events a rule listens for queue a job" do
    assert Lights::Automations.listens_for?(:phone, "charger")
    assert_not Lights::Automations.listens_for?(:phone, "carplay")
    assert_not Lights::Automations.listens_for?(:bridge, "brightness")
  end

  test "without a paired thermostat only the lights change" do
    DeviceEvent.where(device_id: THERMOSTAT_ID).delete_all

    phone_event("home_wifi", false, at: local("12:00"))
    assert_equal [ [ :change_many, [ "14-1", "22-1" ], { on: false } ] ], @calls
  end

  private

  def local(time)
    Time.find_zone(LightsConfig::TIME_ZONE).parse("2026-12-12 #{time}")
  end

  def report(id, type, attribute, value)
    DeviceEvent.create!(device_id: id, device_type: type, attribute_name: attribute, value: value, occurred_at: Time.current, created_at: Time.current)
  end

  def phone(attribute, value, at:)
    DeviceEvent.create!(device_id: "iphone", device_type: "phone", attribute_name: attribute, value: value, occurred_at: at, created_at: at)
  end

  def door(id, open, at:)
    Lights::Automations.handle(source: :bridge, device_id: id, attribute: "open", value: open, at: at)
  end

  # Minutes until the office's switch-off that the block schedules, or nil when it schedules none.
  def office_off_in
    before = enqueued_jobs.size
    freeze_time do
      yield
      job = enqueued_jobs.drop(before).find { |j| j["job_class"] == "LightsAutomationOffJob" && j["arguments"][0] == "Office motion" }
      job && ((Time.zone.parse(job["scheduled_at"]) - Time.current) / 60).round
    end
  end

  def living_off_in
    before = enqueued_jobs.size
    freeze_time do
      yield
      job = enqueued_jobs.drop(before).find { |j| j["arguments"][0] == "Living room motion" }
      job && ((Time.zone.parse(job["scheduled_at"]) - Time.current) / 60).round
    end
  end

  # The test env caches nothing; "seen elsewhere" needs a real cache.
  def with_memory_cache
    original = Rails.cache
    Rails.cache = ActiveSupport::Cache::MemoryStore.new
    yield
  ensure
    Rails.cache = original
  end

  def hallway_motion(at:)
    Lights::Automations.handle(source: :bridge, device_id: "26-2", attribute: "occupied", value: true, at: at)
  end

  def motion(occupied, at:)
    Lights::Automations.handle(source: :bridge, device_id: "25-2", attribute: "occupied", value: occupied, at: at)
  end

  def temperature(value, at:)
    DeviceEvent.create!(device_id: THERMOSTAT_ID, device_type: "thermostat", attribute_name: "temperature", value: value, occurred_at: at, created_at: at)
  end

  def thermostat_temperature_event
    Lights::Automations.handle(source: :bridge, device_id: THERMOSTAT_ID, attribute: "temperature", value: nil, at: Time.current)
  end

  def sighting(id, at:)
    DeviceEvent.create!(device_id: id, device_type: "motion_sensor", attribute_name: "occupied", value: true, occurred_at: at, created_at: at)
  end

  def stay(rule_name, at:)
    Lights::Automations.handle(source: :stay, device_id: nil, attribute: rule_name, value: nil, at: at)
  end

  def phone_event(attribute, value, at:)
    Lights::Automations.handle(source: :phone, device_id: "iphone", attribute: attribute, value: value, at: at)
  end
end
