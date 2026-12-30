require "test_helper"

class LightsControllerTest < ActionDispatch::IntegrationTest
  TOKEN = "lights-test-token".freeze

  setup do
    @fetch_account = Authentication.method(:fetch_account)
    Authentication.define_singleton_method(:fetch_account) { |token| token == TOKEN ? { "id" => 1 } : nil }

    @calls = []
    calls = @calls
    @change = Lights::Bridge.method(:change)
    @change_many = Lights::Bridge.method(:change_many)
    Lights::Bridge.define_singleton_method(:change) { |id, changes| calls << [ :change, id, changes ] }
    Lights::Bridge.define_singleton_method(:change_many) { |ids, changes| calls << [ :change_many, ids, changes ] }

    DeviceEvent.delete_all
    report "14-1", "color_light", "isTurnedOn", true
    report "14-1", "color_light", "currentHex", "#ff8800"
  end

  teardown do
    Authentication.define_singleton_method(:fetch_account, @fetch_account)
    Lights::Bridge.define_singleton_method(:change, @change)
    Lights::Bridge.define_singleton_method(:change_many, @change_many)
  end

  def headers = { "Authorization" => "Bearer #{TOKEN}" }

  test "index lists rooms with each device's kind and state" do
    get "/lights", headers: headers
    assert_response :success

    bedroom = response.parsed_body["rooms"].find { |room| room["slug"] == "bedroom" }
    bed = bedroom["devices"].first
    assert_equal "color_light", bed["type"]
    assert_equal({ "on" => true, "hex" => "#ff8800" }, bed["state"])

    living_room_lamp = response.parsed_body["rooms"].find { |room| room["slug"] == "living-room" }["devices"].first
    assert_equal false, living_room_lamp["reachable"]
    assert_nil response.parsed_body["climate"]
  end

  test "a device is changed by slug, passing on only what the bridge understands" do
    post "/lights/devices/bedroom-1", params: { brightness: 120, hex: "#00ff00", sneaky: 1 }, headers: headers, as: :json
    assert_response :accepted
    assert_equal [ [ :change, "14-1", { brightness: 120, hex: "#00ff00" } ] ], @calls
  end

  test "an unknown device or room is a 404" do
    post "/lights/devices/nope", params: { on: true }, headers: headers, as: :json
    assert_response :not_found
    post "/lights/rooms/nope", params: { on: true }, headers: headers, as: :json
    assert_response :not_found
  end

  test "a room only changes its lights" do
    post "/lights/rooms/bedroom", params: { on: false }, headers: headers, as: :json
    assert_response :accepted
    assert_equal [ [ :change_many, [ "14-1" ], { on: false } ] ], @calls
  end

  test "a scene turns each of its lights on with its settings" do
    post "/lights/scenes", params: { name: "Sleep" }, headers: headers, as: :json
    assert_response :accepted
    assert_equal %w[14-1 15-1 16-1].map { |id| [ :change, id, { on: true, mireds: 454, brightness: 10 } ] }, @calls
  end

  test "an unreachable bridge is a 502" do
    Lights::Bridge.define_singleton_method(:change) { |*| raise Lights::Bridge::Error, "bridge unreachable" }

    post "/lights/devices/bedroom-1", params: { on: true }, headers: headers, as: :json
    assert_response :bad_gateway
  end

  test "a phone event a rule listens for queues the automation" do
    assert_enqueued_with(job: LightsAutomationJob) do
      post "/phone/events", params: { event: "charger", value: true }, headers: headers, as: :json
    end
    assert_no_enqueued_jobs(only: LightsAutomationJob) do
      post "/phone/events", params: { event: "fuel", value: 40 }, headers: headers, as: :json
    end
  end

  private

  def report(id, type, attribute, value)
    DeviceEvent.create!(device_id: id, device_type: type, attribute_name: attribute, value: value, occurred_at: Time.current, created_at: Time.current)
  end
end
