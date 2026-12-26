require "net/http"

module Assistant
  # Makes Jarvis (jarvis/ in this repo, on the PC at home) talk, over ZeroTier.
  # Rails only ever asks it to say something; questions go the other way (AssistantController).
  class Speaker
    class Error < StandardError; end

    def self.configured? = Pc.configured?

    # chime: "alarm" for a wake-up, otherwise a soft "I'm about to talk" sound.
    def self.say(text, chime: "notice")
      return false unless configured? && text.present?

      uri = URI.join(Pc::URL, "/say")
      request = Net::HTTP::Post.new(uri, "Content-Type" => "application/json", "X-Assistant-Secret" => Pc::SECRET)
      request.body = { text: text, chime: chime }.to_json
      response = Net::HTTP.start(uri.host, uri.port, open_timeout: 3, read_timeout: 10) { |http| http.request(request) }
      raise Error, "the speaker answered #{response.code}" unless response.is_a?(Net::HTTPSuccess)

      true
    rescue SystemCallError, Net::OpenTimeout, Net::ReadTimeout, SocketError => error
      raise Error, "the speaker isn't reachable (#{error.class.name.demodulize})"
    end
  end
end
