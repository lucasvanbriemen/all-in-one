class AiController < ApplicationController
  rescue_from Ai::Connector::Error do |error|
    render json: { error: error.message }, status: error.status
  end

  # POST /ai/chat { conversation, message } -> { reply, tools }
  def chat
    conversation = params.require(:conversation).to_s
    message = params.require(:message).to_s

    # Claude's tools call this app with the same login as the person chatting.
    render json: Ai::Connector.chat(conversation: conversation, message: message, token: auth_token)
  end

  # POST /ai/reset { conversation }: the next message starts a new conversation.
  def reset
    Ai::Connector.reset(conversation: params.require(:conversation).to_s)
    head :ok
  end
end
