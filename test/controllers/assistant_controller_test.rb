require "test_helper"

class AssistantControllerTest < ActionDispatch::IntegrationTest
  setup do
    @chat = Ai::Connector.method(:chat)
    Ai::Connector.define_singleton_method(:chat) { |message:, mode:, **| { "reply" => "#{mode}: #{message}", "tools" => [] } }
    @secret, ENV["SIRI_SECRET"] = ENV["SIRI_SECRET"], "siri"
  end

  teardown do
    Ai::Connector.define_singleton_method(:chat, @chat)
    ENV["SIRI_SECRET"] = @secret
  end

  def ask(secret) = post("/assistant/ask", params: { text: "hi" }, headers: { "X-Siri-Secret" => secret }, as: :json)

  test "Siri gets an answer with the right secret" do
    ask "siri"
    assert_equal "voice: hi", response.parsed_body["reply"]
  end

  test "nobody else does, also when no secret is set" do
    ask "wrong"
    assert_response :unauthorized
    ENV["SIRI_SECRET"] = ""
    ask ""
    assert_response :unauthorized
  end
end
