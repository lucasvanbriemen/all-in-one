require "net/http"

module Music
  # The Bluetooth speakers in the living room, through matter-connector on the Pi (music.js there).
  # While you're home the app plays music on them instead of on the phone; the Pi then runs the queue
  # and streams each song from /get-mp3/:id with the token the app's request came with.
  class Speakers
    ACTIONS = %w[play pause resume next previous repeat stop].freeze

    class Error < StandardError; end

    class << self
      # { available, song, playing, position, queue, history, repeat }; available is false while you're
      # away, or the Pi can't be reached or has no speakers, and then the app plays on the phone.
      # The song and its place come along even then, so the phone can carry on with it.
      def state(house = Lights::House.new)
        pi = JSON.parse(request(Net::HTTP::Get.new(uri), timeout: 3).body)
        pi.merge("available" => pi["available"] == true && house.at_home?)
      rescue Error, JSON::ParserError => error
        Rails.logger.info("Music speakers: #{error.message}")
        { available: false }
      end

      # token: the app's own, for the Pi to stream songs and report plays with.
      # Connecting the speakers can take a while, hence the long timeout.
      def control(action, data = {}, token: nil)
        raise ArgumentError, "unknown action #{action}" unless ACTIONS.include?(action.to_s)

        body = data.to_h.merge(action: action.to_s, token: token, volume: MusicConfig::SPEAKER_VOLUME).compact
        post = Net::HTTP::Post.new(uri, "Content-Type" => "application/json")
        post.body = body.to_json
        JSON.parse(request(post, timeout: 25).body)
      end

      # Leaving home: the music stops with you, but keeps its place (see LightsConfig::AUTOMATIONS).
      def pause
        control(:pause)
      rescue Error => error
        Rails.logger.info("Music speakers: #{error.message}")
      end

      private

      def uri = URI.join(Lights::Bridge::BASE_URL, "music")

      def request(request, timeout:)
        response = Net::HTTP.start(uri.host, uri.port, open_timeout: 2, read_timeout: timeout, max_retries: 0) { |http| http.request(request) }
        raise Error, "the Pi answered #{response.code}: #{response.body.to_s.truncate(200)}" unless response.is_a?(Net::HTTPSuccess)

        response
      rescue SystemCallError, Net::OpenTimeout, Net::ReadTimeout, SocketError, EOFError => error
        raise Error, "the Pi isn't reachable (#{error.class.name.demodulize})"
      end
    end
  end
end
