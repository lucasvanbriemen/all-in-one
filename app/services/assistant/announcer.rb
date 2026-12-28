module Assistant
  # Things Jarvis says without being asked: a greeting when you come home, a summary of new
  # notifications while you're home, and good morning when an alarm goes off.
  #
  # Rails gathers the facts and Claude (ai-connector, "announce" mode: no tools, since it reads
  # other people's messages) turns them into a sentence or two, which the speaker says.
  class Announcer
    # --- Coming home -----------------------------------------------------------------------

    def self.greet_later
      return unless Speaker.configured?
      # Wi-Fi that drops and reconnects shouldn't greet you twice.
      return unless Rails.cache.write("assistant/greeted", true, expires_in: AiConfig::GREETING_COOLDOWN, unless_exist: true)

      # Making the sound takes about as long as getting inside, so start now.
      AssistantAnnounceJob.perform_later("greet", AiConfig::GREETING_DELAY.from_now)
    end

    def greet(not_before: nil)
      house = Lights::House.new
      return unless house.at_home? && !quiet?

      left_at = last_left_home
      speak(<<~FACTS, not_before: not_before)
        The user just came home#{left_at ? " (they left #{left_at.in_time_zone(zone).strftime('%A %H:%M')})" : ''}.
        Welcome them home in one sentence, then give a short summary of what's worth knowing: what happened while they
        were away, and anything useful about the house or the weather. Two to four short sentences in total.

        #{weather_facts}
        #{heating_facts(house)}
        #{notification_facts(since: left_at || 12.hours.ago, label: 'Unread notifications that arrived while they were away')}
      FACTS
    end

    # --- New notifications ------------------------------------------------------------------

    # Called for every new notification. Cheap checks first; the read-out itself waits a moment,
    # so a burst of messages becomes one summary.
    def self.notification_arrived(notification)
      return unless Speaker.configured? && announced_source?(notification.source)
      return if notification.silent

      version = Rails.cache.increment("assistant/announce", 1, expires_in: 1.hour)
      AssistantAnnounceJob.set(wait: AiConfig::ANNOUNCE_AFTER).perform_later("notifications", version)
    end

    def self.announced_source?(source)
      AiConfig::ANNOUNCE_SOURCES.any? { |prefix| source.to_s == prefix || source.to_s.start_with?("#{prefix}.") }
    end

    # version: only the newest pending read-out runs; earlier ones in the same burst step aside.
    def announce_notifications(version)
      return if version && Rails.cache.read("assistant/announce", raw: true).to_i != version.to_i
      return if quiet? || !Lights::House.new.at_home?

      last = Rails.cache.read("assistant/announced_until") || 10.minutes.ago
      # Not more often than this: the next notification after the pause picks these up too.
      return if Rails.cache.exist?("assistant/announce_pause")

      rows = unread_since(last).select { |notification| self.class.announced_source?(notification.source) }
      return if rows.empty?

      Rails.cache.write("assistant/announced_until", rows.map(&:created_at).max, expires_in: 1.day)
      Rails.cache.write("assistant/announce_pause", true, expires_in: AiConfig::ANNOUNCE_AT_MOST_EVERY)
      speak(<<~FACTS)
        New notifications just came in. Tell the user in one or two short sentences who they're from and what they're
        about, summarised per source. If it's nothing that matters, a few words are enough ("Just a newsletter.").

        #{describe(rows)}
      FACTS
    end

    # --- Waking up --------------------------------------------------------------------------

    # The alarm itself. It has to make a sound whatever else is broken, and otherwise say so on your phone.
    def good_morning(alarm)
      return unless Speaker.configured?

      Speaker.play(MorningSound.for(alarm))
    rescue Speaker::Error => error
      Rails.logger.warn("[assistant] the alarm made no sound: #{error.message}")
      Notification.create!(title: "⏰ Time to wake up", source: "home.jarvis", body: "Jarvis's speaker didn't work: #{error.message}.")
    end

    # A few minutes before the alarm (AiConfig::MORNING_PREPARE), because making the sound takes a while.
    def prepare_morning(alarm)
      house = Lights::House.new
      upcoming = Alarm.upcoming.where(wake_at: Time.current..1.day.from_now).where.not(id: alarm.id).order(:wake_at).first

      text = write(<<~FACTS)
        It's #{alarm.wake_at.in_time_zone(zone).strftime('%H:%M')} and time for the user to wake up (their alarm). Wake them gently with good morning and a short briefing:
        the weather today and the most important things from overnight. Three to five short sentences.
        #{"They can ask Siri for #{AiConfig::NAME} and say \"snooze\" for a few more minutes." if alarm.sunrise}

        #{weather_facts}
        #{heating_facts(house)}
        #{notification_facts(since: 10.hours.ago, label: 'Unread notifications from overnight')}
        #{"Next alarm: #{upcoming.wake_at.in_time_zone(zone).strftime('%A %H:%M')}." if upcoming}
      FACTS
      MorningSound.keep(alarm, Speaker.make(text, chime: "alarm"))
    end

    private

    # Making the sound takes a while: check again that there's someone to hear it.
    def speak(facts, not_before: nil)
      text = write(facts)
      audio = Speaker.make(text)
      sleep([ not_before - Time.current, 0 ].max) if not_before
      return if quiet? || !Lights::House.new.at_home?

      Speaker.play(audio)
      Rails.logger.info("[assistant] said: #{text}")
      text
    end

    # A fresh conversation each time, so Jarvis only says what's in these facts and never
    # repeats something from an earlier read-out.
    def write(facts)
      conversation = "announce-#{SecureRandom.hex(6)}"
      Ai::Connector.chat(conversation: conversation, message: facts.squeeze("\n").strip, mode: "announce")["reply"]
    ensure
      Ai::Connector.reset(conversation: conversation) rescue nil
    end

    def zone = ActiveSupport::TimeZone[LightsConfig::TIME_ZONE]

    def quiet?
      from, to = AiConfig::QUIET_HOURS.map { |time| hours, minutes = time.split(":").map(&:to_i); hours * 60 + minutes }
      local = Time.current.in_time_zone(zone)
      now = local.hour * 60 + local.min
      from <= to ? (from <= now && now < to) : (now >= from || now < to)
    end

    def last_left_home
      DeviceEvent.where(device_id: "iphone", attribute_name: "home_wifi").where("JSON_UNQUOTE(value) IN ('false', '0')")
        .order(occurred_at: :desc).pick(:occurred_at)
    end

    def weather_facts
      weather = Rails.cache.fetch("weather:today", expires_in: WeatherController::CACHE_DURATION) { Weather::Forecast.weather_for_today }
      "Weather: #{weather.to_json}"
    rescue StandardError
      ""
    end

    def heating_facts(house)
      climate = house.climate_json
      climate ? "Heating: it's #{climate[:temperature]}°C inside, set to #{climate[:setpoint]}°C (#{climate[:mode]})." : ""
    end

    def unread_since(time)
      Notification.unread.audible.where(created_at: time..).order(:created_at).limit(60).to_a
    end

    def notification_facts(since:, label:)
      rows = unread_since(since)
      rows.empty? ? "#{label}: none." : "#{label}:\n#{describe(rows)}"
    end

    # One block per source: where it's from, then the messages (cut short).
    def describe(rows)
      rows.group_by(&:source).map do |source, notifications|
        lines = notifications.last(8).map { |n| "  - #{[ n.title, n.body ].compact_blank.join(': ').squish.truncate(240)}" }
        "#{source_label(source)} (#{notifications.size}):\n#{lines.join("\n")}"
      end.join("\n")
    end

    def source_label(source)
      kind, service, id = source.to_s.split(".", 3)
      case kind
      when "messages"
        channel = Channel.find_by(id: id)
        name = channel&.display_name
        "#{service.to_s.capitalize} #{channel&.direct_chat? ? 'chat with' : 'group'} #{name}".squish
      when "email" then "Email (#{service} mailbox)"
      else source.to_s
      end
    end
  end
end
