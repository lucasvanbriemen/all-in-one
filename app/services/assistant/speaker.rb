require "net/http"

module Assistant
  # The "hey Jarvis" speaker (speaker/ in this repo) on the GPU server at home, over ZeroTier.
  # Rails only ever asks it to say something; questions go the other way (AssistantController).
  class Speaker
    URL = ENV["ASSISTANT_SPEAKER_URL"] # e.g. http://10.167.192.x:4006
    SECRET = ENV["ASSISTANT_SECRET"]

    class Error < StandardError; end

    def self.configured? = URL.present? && SECRET.present?

    # chime: "alarm" for a wake-up, otherwise a soft "I'm about to talk" sound.
    def self.say(text, chime: "notice")
      return false unless configured? && text.present?

      uri = URI.join(URL, "/say")
      request = Net::HTTP::Post.new(uri, "Content-Type" => "application/json", "X-Assistant-Secret" => SECRET)
      request.body = { text: text, chime: chime }.to_json
      response = Net::HTTP.start(uri.host, uri.port, open_timeout: 3, read_timeout: 10) { |http| http.request(request) }
      raise Error, "the speaker answered #{response.code}" unless response.is_a?(Net::HTTPSuccess)

      true
    rescue SystemCallError, Net::OpenTimeout, Net::ReadTimeout, SocketError => error
      raise Error, "the speaker isn't reachable (#{error.class.name.demodulize})"
    end
  end
end
