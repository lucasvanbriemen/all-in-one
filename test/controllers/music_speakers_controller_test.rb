require "test_helper"

class MusicSpeakersControllerTest < ActionDispatch::IntegrationTest
  TOKEN = "music-test-token".freeze

  setup do
    @fetch_account = Authentication.method(:fetch_account)
    Authentication.define_singleton_method(:fetch_account) { |token| token == TOKEN ? { "id" => 1 } : nil }

    @calls = []
    calls = @calls
    @control = Music::Speakers.method(:control)
    Music::Speakers.define_singleton_method(:control) do |action, data = {}, token: nil|
      calls << [ action, data, token ]
      { "available" => true, "song" => data["song"], "playing" => true }
    end
  end

  teardown do
    Authentication.define_singleton_method(:fetch_account, @fetch_account)
    Music::Speakers.define_singleton_method(:control, @control)
  end

  def headers = { "Authorization" => "Bearer #{TOKEN}" }

  test "play passes the song, the queue and the app's token on to the Pi" do
    song = { "id" => "abc", "title" => "Song" }
    post "/music/speakers/play", params: { song: song, queue: [ { "id" => "def" } ], history: [], repeat: false, sneaky: 1 }, headers: headers, as: :json

    assert_response :success
    action, data, token = @calls.sole
    assert_equal "play", action
    assert_equal song, data["song"]
    assert_equal [ { "id" => "def" } ], data["queue"]
    assert_not data.key?("sneaky")
    assert_equal TOKEN, token
    assert_equal true, response.parsed_body["playing"]
  end

  test "an unknown command is a 404" do
    post "/music/speakers/explode", headers: headers, as: :json
    assert_response :not_found
    assert_empty @calls
  end

  test "a Pi that can't be reached is a bad gateway" do
    Music::Speakers.define_singleton_method(:control) { |*| raise Music::Speakers::Error, "the Pi isn't reachable" }
    post "/music/speakers/pause", headers: headers, as: :json
    assert_response :bad_gateway
  end

  test "away from home the speakers aren't available, but what they played still comes along" do
    house = Lights::House.new({ "iphone" => { "home_wifi" => false } })
    pi = { "available" => true, "song" => { "id" => "abc" }, "playing" => false, "position" => 42 }
    speakers = Music::Speakers.singleton_class
    speakers.send(:alias_method, :original_request, :request)
    speakers.define_method(:request) { |*, **| Struct.new(:body).new(pi.to_json) }

    state = Music::Speakers.state(house)
    assert_equal false, state["available"]
    assert_equal 42, state["position"]
  ensure
    speakers.send(:alias_method, :request, :original_request)
    speakers.send(:remove_method, :original_request)
  end
end
