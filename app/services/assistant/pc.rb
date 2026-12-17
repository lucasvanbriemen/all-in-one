require "net/http"

module Assistant
  # The Windows PC at home that runs Jarvis's voice (voice-server/). It hibernates while you're out
  # or in bed, and the Pi wakes it over the home network (matter-connector's POST /wake).
  #
  # Every wake or sleep gets a new version, and a job only acts while its version is the newest. So
  # coming back within a few minutes of leaving cancels the sleep that was waiting.
  class Pc
    URL = ENV["ASSISTANT_PC_URL"] # e.g. http://10.167.192.19:4005
    SECRET = ENV["ASSISTANT_SECRET"]
    VERSION_KEY = "assistant/pc_version".freeze
    NIGHT_KEY = "assistant/pc_night".freeze

    class << self
      def configured? = URL.present? && SECRET.present?

      # The `pc:` part of a rule in LightsConfig::AUTOMATIONS.
      def automate(action)
        return unless configured?

        case action
        when :sleep then sleep_later
        when :night
          Rails.cache.write(NIGHT_KEY, true, expires_in: 10.hours)
          sleep_later
        # A phone that loses Wi-Fi for a moment at night also "comes home": let the PC sleep.
        when :welcome then wake_later unless Rails.cache.exist?(NIGHT_KEY)
        when :wake then wake_later
        end
      end

      def wake_later(alarm: false)
        return unless configured?

        Rails.cache.delete(NIGHT_KEY)
        AssistantPcJob.perform_later("wake", next_version, alarm: alarm)
      end

      def sleep_later
        AssistantPcJob.set(wait: AiConfig::PC_SLEEP_AFTER).perform_later("sleep", next_version) if configured?
      end

      def version = Rails.cache.read(VERSION_KEY, raw: true).to_i

      # Awake, with both speech models loaded.
      def ready?
        response = request(Net::HTTP::Get.new("/health"))
        response.is_a?(Net::HTTPSuccess) && JSON.parse(response.body)["ready"] == true
      rescue JSON::ParserError
        false
      end

      def send_wake = Lights::Bridge.post("wake", mac: AiConfig::PC_MAC)

      # :ok, :busy (someone's using it) or :unreachable (most likely asleep already).
      def hibernate
        response = request(Net::HTTP::Post.new("/sleep", "X-Assistant-Secret" => SECRET))
        case response
        when nil then :unreachable
        when Net::HTTPSuccess then :ok
        when Net::HTTPConflict then :busy
        else
          Rails.logger.warn("[pc] wouldn't sleep: #{response.code} #{response.body.to_s.truncate(200)}")
          :refused
        end
      end

      private

      def next_version = Rails.cache.increment(VERSION_KEY, 1, expires_in: 1.week)

      # Nil when it doesn't answer.
      def request(request)
        uri = URI(URL)
        Net::HTTP.start(uri.host, uri.port, open_timeout: 2, read_timeout: 5) { |http| http.request(request) }
      rescue SystemCallError, Net::OpenTimeout, Net::ReadTimeout, SocketError, EOFError
        nil
      end
    end
  end
end
