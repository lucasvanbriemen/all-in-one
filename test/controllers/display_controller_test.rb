require "test_helper"

class DisplayControllerTest < ActionDispatch::IntegrationTest
  test "the page and its status open without a login" do
    forecast = Weather::Forecast.method(:weather_for_today)
    Weather::Forecast.define_singleton_method(:weather_for_today) { raise "no weather in tests" }

    get "/display"
    assert_response :success
    get "/display/status"
    assert_response :success
    assert_includes response.parsed_body.keys, "rooms"
  ensure
    Weather::Forecast.define_singleton_method(:weather_for_today, forecast)
  end
end
