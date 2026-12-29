require "net/http"

module Assistant
  # Makes Jarvis talk at home: voice-connector (on this server) turns the words into sound, which takes
  # about 7 seconds per second of speech, and the Pi plays it on its speakers (matter-connector's POST /play).
  class Speaker
    URL = ENV["VOICE_CONNECTOR_URL"] # e.g. http://127.0.0.1:4006; without it Jarvis stays quiet
    SECRET = ENV["ASSISTANT_SECRET"]
    # A long briefing, after another one that was still being made.
    MAKING_TIMEOUT = 10.minutes

    class Error < StandardError; end

    class << self
      def configured? = URL.present? && SECRET.present?

      # chime: "alarm" for a wake-up, otherwise a soft "I'm about to talk" sound.
      def say(text, chime: "notice")
        return false unless configured? && text.present?

        play(make(text, chime: chime), volume: Volume.now)
      end

      # The words as a WAV file.
      def make(text, chime: "notice")
        send_to("the voice connector", URI.join(URL, "/speak"), { text: text, chime: chime }.to_json,
                { "Content-Type" => "application/json", "X-Assistant-Secret" => SECRET }, MAKING_TIMEOUT).body
      end

      # volume: decibels (Assistant::Volume), on the Bluetooth speakers. Without it the sound goes to the
      # ones in the Pi's headphone jack, which are always connected: that's what the alarm uses.
      def play(audio, volume: nil)
        path = volume ? "/play?volume=#{volume}" : "/play"
        send_to("the Pi", URI.join(Lights::Bridge::BASE_URL, path), audio, { "Content-Type" => "audio/wav" }, 20)
        true
      end

      private

      def send_to(name, uri, body, headers, timeout)
        request = Net::HTTP::Post.new(uri, headers)
        request.body = body
        # max_retries: a message that failed halfway shouldn't be made or played twice.
        response = Net::HTTP.start(uri.host, uri.port, open_timeout: 3, read_timeout: timeout, max_retries: 0) { |http| http.request(request) }
        raise Error, "#{name} answered #{response.code}" unless response.is_a?(Net::HTTPSuccess)

        response
      rescue SystemCallError, Net::OpenTimeout, Net::ReadTimeout, SocketError, EOFError => error
        raise Error, "#{name} isn't reachable (#{error.class.name.demodulize})"
      end
    end
  end
end
