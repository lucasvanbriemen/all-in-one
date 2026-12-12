require "net/http"

module Ai
  # Talks to ai-connector (Node), which runs Claude Code in the background with the app's tools.
  class Connector
    BASE_URL = ENV.fetch("AI_CONNECTOR_URL", "http://127.0.0.1:4004")
    SECRET = ENV["AI_CONNECTOR_SECRET"]

    class Error < StandardError
      attr_reader :status

      def initialize(status, message)
        @status = status
        super(message)
      end
    end

    # Waits for the whole answer: { "reply" => "...", "tools" => [...] }.
    # The connector streams it as it's written (newline-delimited JSON); the app gets it in one go for now.
    # mode: "chat" (the AI page), "voice" (the speaker) or "announce" (spoken, without tools).
    def self.chat(conversation:, message:, token: nil, mode: "chat")
      events = post("/chat", conversation: conversation, message: message, token: token, mode: mode).body.to_s.lines.filter_map do |line|
        JSON.parse(line)
      rescue JSON::ParserError
        nil
      end

      error = events.find { |event| event["type"] == "error" }
      raise Error.new(502, error["error"]) if error

      done = events.find { |event| event["type"] == "done" }
      raise Error.new(502, "the AI connector stopped without an answer") unless done

      done.slice("reply", "tools")
    end

    def self.reset(conversation:)
      post("/reset", conversation: conversation)
    end

    def self.post(path, body)
      uri = URI("#{BASE_URL}#{path}")
      request = Net::HTTP::Post.new(uri)
      request["Content-Type"] = "application/json"
      request["X-Connector-Secret"] = SECRET
      request.body = body.to_json

      response = Net::HTTP.start(uri.host, uri.port, open_timeout: 2, read_timeout: 150) { |http| http.request(request) }
      unless response.is_a?(Net::HTTPSuccess)
        error = JSON.parse(response.body)["error"] rescue nil
        raise Error.new(502, error || "the AI connector answered #{response.code}")
      end

      response
    rescue Errno::ECONNREFUSED, Net::OpenTimeout
      raise Error.new(503, "the AI connector is not running")
    rescue Net::ReadTimeout
      raise Error.new(504, "the AI connector timed out")
    end
  end
end
