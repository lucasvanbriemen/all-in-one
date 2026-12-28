# Questions for Jarvis through Siri: an Apple Shortcut sends what you said and Siri reads out the reply.
# A shortcut has no login, so it shows SIRI_SECRET instead.
# That one is only for this, so changing it never affects the rest.
class AssistantController < ActionController::API
  CONVERSATION = "speaker".freeze

  before_action :verify_secret

  rescue_from Ai::Connector::Error do |error|
    # Siri reads out the reply, also when there's no answer.
    render json: { error: error.message, reply: "Sorry, I can't think right now." }, status: error.status
  end

  # POST /assistant/ask { text } -> { reply }
  def ask
    text = params.require(:text).to_s.first(1000)
    reply = Ai::Connector.chat(conversation: CONVERSATION, message: text, mode: "voice")
    render json: { reply: reply["reply"], tools: reply["tools"] }
  end

  # POST /assistant/reset: the next question starts a fresh conversation.
  def reset
    Ai::Connector.reset(conversation: CONVERSATION)
    head :ok
  end

  private

  def verify_secret
    secret = ENV["SIRI_SECRET"]
    return if secret.present? && ActiveSupport::SecurityUtils.secure_compare(request.headers["X-Siri-Secret"].to_s, secret)

    head :unauthorized
  end
end
