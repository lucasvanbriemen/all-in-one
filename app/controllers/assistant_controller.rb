# The "hey Jarvis" speaker (speaker/ in this repo) asks its questions here. It has no login,
# so it shows ASSISTANT_SECRET, the same secret Rails uses to make it talk.
class AssistantController < ActionController::API
  CONVERSATION = "speaker".freeze

  before_action :verify_secret

  rescue_from Ai::Connector::Error do |error|
    render json: { error: error.message }, status: error.status
  end

  # POST /assistant/ask { text } -> { reply }
  def ask
    text = params.require(:text).to_s.first(1000)
    reply = Ai::Connector.chat(conversation: CONVERSATION, message: text, mode: "voice")
    render json: { reply: reply["reply"], tools: reply["tools"] }
  end

  # POST /assistant/reset: "hey Jarvis, forget that" or a long pause; the next question starts fresh.
  def reset
    Ai::Connector.reset(conversation: CONVERSATION)
    head :ok
  end

  private

  def verify_secret
    secret = ENV["ASSISTANT_SECRET"]
    return if secret.present? && ActiveSupport::SecurityUtils.secure_compare(request.headers["X-Assistant-Secret"].to_s, secret)

    head :unauthorized
  end
end
