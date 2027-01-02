require "test_helper"

class PortugueseControllerTest < ActionDispatch::IntegrationTest
  TOKEN = "portuguese-test-token".freeze

  setup do
    @fetch_account = Authentication.method(:fetch_account)
    Authentication.define_singleton_method(:fetch_account) { |token| token == TOKEN ? { "id" => 1 } : nil }
    @chat = Ai::Connector.method(:chat)
    @reset = Ai::Connector.method(:reset)
    Ai::Connector.define_singleton_method(:reset) { |**| nil }
    Portuguese::Course.path = Rails.root.join("test/fixtures/files/portuguese")
    [ Portuguese::Card, Portuguese::Review, Portuguese::UnitProgress, Portuguese::Day, Portuguese::Step, Portuguese::Reward ].each(&:delete_all)
  end

  teardown do
    Authentication.define_singleton_method(:fetch_account, @fetch_account)
    Ai::Connector.define_singleton_method(:chat, @chat)
    Ai::Connector.define_singleton_method(:reset, @reset)
    Portuguese::Course.path = nil
  end

  def headers = { "Authorization" => "Bearer #{TOKEN}" }

  def replies_with(text)
    Ai::Connector.define_singleton_method(:chat) { |**args| (@asked ||= []) << args; { "reply" => text } }
  end

  test "the path: meet the lesson, learn its phrases, earn points, open the chest" do
    get "/portuguese", headers: headers
    assert_response :ok
    assert_equal "u1-intro", response.parsed_body["step"]["key"]
    assert_equal 50, response.parsed_body["game"]["goal"]

    post "/portuguese/steps/u1-intro/complete", headers: headers, as: :json
    assert_equal 15, response.parsed_body["rewards"]["xp"]

    get "/portuguese", headers: headers
    first = response.parsed_body["new"].first
    assert_equal "Frase 1 um", first["pt"]

    post "/portuguese/cards/#{first['key']}/review", params: { grade: 3, seconds: 8, combo: 0 }, headers: headers, as: :json
    assert_response :ok
    assert_equal 4, response.parsed_body["rewards"]["xp"]

    post "/portuguese/goal", params: { goal: "casual" }, headers: headers, as: :json
    assert_equal 30, response.parsed_body["game"]["goal"]
    post "/portuguese/steps/u1-grammar/complete", headers: headers, as: :json
    assert response.parsed_body["rewards"]["goal_reached"]

    get "/portuguese", headers: headers
    assert_equal 1, response.parsed_body["reviewed_today"]
    assert_equal 1, response.parsed_body["streak"]
    assert_equal({ "kind" => "day" }, response.parsed_body["game"]["chest"])

    post "/portuguese/chest", headers: headers, as: :json
    assert_response :ok
    post "/portuguese/chest", headers: headers, as: :json
    assert_response :not_found

    get "/portuguese/rewards", headers: headers
    assert_equal "Sagres", response.parsed_body["trip"].first["name"]
    assert_includes response.parsed_body["badges"].select { |badge| badge["earned_at"] }.map { |badge| badge["key"] }, "first_step"

    get "/portuguese/year", headers: headers
    assert_equal 1, response.parsed_body["days"].first["cards"]
  end

  test "steps that aren't ticked off by hand are refused" do
    post "/portuguese/steps/u1-listening/complete", headers: headers, as: :json
    assert_response :not_found
    post "/portuguese/steps/u1-speaking/skip", headers: headers, as: :json
    assert_response :unprocessable_entity
  end

  test "ticking off an activity and the listening check" do
    post "/portuguese/today", params: { done: "shadowing", minutes: 5 }, headers: headers, as: :json
    assert_equal [ "shadowing" ], response.parsed_body["done"]
    assert_equal 5, response.parsed_body["minutes"]

    post "/portuguese/units/1/listening", params: { correct: 4, total: 5 }, headers: headers, as: :json
    assert response.parsed_body["passed"]
    assert_includes response.parsed_body.keys, "score"
  end

  test "a lesson with its phrases" do
    get "/portuguese/units/2", headers: headers
    assert_response :ok
    assert_equal 4, response.parsed_body["phrases"].size
    assert_equal "locked", response.parsed_body["progress"]["status"]
  end

  test "the speaking task: start, talk, and a passing judgement" do
    replies_with("Olá! Como te chamas?\nEN: Hi! What's your name?")
    post "/portuguese/tutor/start", params: { kind: "task", unit: 1 }, headers: headers, as: :json
    conversation = response.parsed_body["conversation"]
    assert_match(/\Apt-\h{16}\z/, conversation)

    replies_with('{"passed": true, "feedback": "Muito bem!", "missing": []}')
    post "/portuguese/tutor/judge", params: { conversation: conversation, unit: 1 }, headers: headers, as: :json
    assert response.parsed_body["passed"]
    assert Portuguese::UnitProgress.find_by(number: 1).speaking_passed?
  end

  test "conversations the tutor didn't start are refused" do
    post "/portuguese/tutor/say", params: { conversation: "someone-else", message: "Olá" }, headers: headers, as: :json
    assert_response :bad_request
  end
end
