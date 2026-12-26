require "test_helper"

class Lights::AutomationsTest < ActiveSupport::TestCase
  include ActiveJob::TestHelper

  THERMOSTAT_ID = "3-1".freeze
  DEVICES = LightsConfig::DEVICES.merge(THERMOSTAT_ID => { slug: "thermostat", name: "Thermostat" }).freeze

  setup do
    DeviceEvent.delete_all
    @calls = []
    calls = @calls
    @change = Lights::Bridge.method(:change)
    @change_many = Lights::Bridge.method(:change_many)
    Lights::Bridge.define_singleton_method(:change) { |id, changes| calls << [ :change, id, changes ] }
    Lights::Bridge.define_singleton_method(:change_many) { |ids, changes| calls << [ :change_many, ids, changes ] }

    # A paired thermostat, without changing the real config.
    LightsConfig.send(:remove_const, :DEVICES)
    LightsConfig.const_set(:DEVICES, DEVICES)

    report "1-1", "color_light", "isTurnedOn", true
    report "2-1", "color_light", "isTurnedOn", true
    report THERMOSTAT_ID, "thermostat", "setpoint", 20.5
  end

  teardown do
    Lights::Bridge.define_singleton_method(:change, @change)
    Lights::Bridge.define_singleton_method(:change_many, @change_many)
    LightsConfig.send(:remove_const, :DEVICES)
    LightsConfig.const_set(:DEVICES, DEVICES.except(THERMOSTAT_ID).freeze)
  end

  test "leaving home turns every light off and the heating down" do
    phone "home_wifi", false, at: local("12:00")

    assert_equal [ "Leaving home" ], phone_event("home_wifi", "false", at: local("12:00"))
    assert_includes @calls, [ :change_many, [ "1-1", "2-1" ], { on: false } ]
    assert_includes @calls, [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:away], mode: "heat" } ]
  end

  test "coming home in daylight turns the heating back up and leaves the lights alone" do
    assert_equal [ "Coming home" ], phone_event("home_wifi", true, at: local("15:00"))
    assert_equal [ [ :change, THERMOSTAT_ID, { setpoint: LightsConfig::HEATING[:home], mode: "heat" } ] ], @calls
  end

  test "coming home after sunset lights the hallway and sets the living room to golden hour" do
    assert_equal [ "Coming home", "Coming home after dark", "Coming home in the evening" ],
      phone_event("home_wifi", true, at: local("18:00"))
    assert_includes @calls, [ :change, "2-1", { on: true, hex: "#FFA640", brightness: 200 } ]
  end

  test "coming home in the middle of the night lights only the hallway" do
    assert_equal [ "Coming home", "Coming home after dark" ], phone_event("home_wifi", true, at: local("02:00"))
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

  test "half an hour after sunrise the living space goes off" do
    sunrise = Lights::Sun.sunrise(Date.new(2026, 12, 12))

    assert_equal [ "Morning" ], Lights::Automations.tick(sunrise + 30.minutes)
    assert_includes @calls, [ :change_many, [ "2-1" ], { on: false } ]
  end

  test "at sunset a dark living room stays dark" do
    report "2-1", "color_light", "isTurnedOn", false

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

  test "motion in a dark office turns on the scene for the time of day" do
    %w[5-1 6-1 7-1].each { |id| report id, "white_light", "isTurnedOn", false }

    assert_equal [ "Office motion" ], motion(true, at: local("10:00"))
    assert_includes @calls, [ :change, "5-1", { on: true, mireds: 230, brightness: 254 } ]

    assert_equal [ "Office motion in the evening" ], motion(true, at: local("20:00"))
    assert_includes @calls, [ :change, "5-1", { on: true, mireds: 454, brightness: 90 } ]
  end

  test "motion leaves a lit office alone" do
    report "5-1", "white_light", "isTurnedOn", true

    assert_empty motion(true, at: local("10:00"))
    assert_empty @calls
  end

  test "an empty office goes dark after a while, even when it was lit by hand" do
    %w[5-1 6-1 7-1].each { |id| report id, "white_light", "isTurnedOn", true }

    assert_enqueued_with(job: LightsAutomationOffJob, args: ->(args) { args[0] == "Office motion" && args[2] == %w[5-1 6-1 7-1] }) do
      motion(false, at: local("10:00"))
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
    assert_equal [ [ :change_many, [ "1-1", "2-1" ], { on: false } ] ], @calls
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

  def motion(occupied, at:)
    Lights::Automations.handle(source: :bridge, device_id: "25-2", attribute: "occupied", value: occupied, at: at)
  end

  def phone_event(attribute, value, at:)
    Lights::Automations.handle(source: :phone, device_id: "iphone", attribute: attribute, value: value, at: at)
  end
end
