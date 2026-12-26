module Frame
  # Everything the Frame TV picture shows (/frame), gathered in one place. The page draws the
  # sky, the trees and the music aurora from this; the Pi screenshots it every 5 minutes.
  class Scene
    MUSIC_CACHE = 10.minutes

    # Genre columns of the aurora, in songs.genre spelling. Anything else is "the rest".
    GENRES = [ "Rock", "Pop", "Alternative", "Heavy Metal" ].freeze

    # Before this day of the month the month would be a sliver, so show the last 30 days instead.
    FULL_MONTH_FROM_DAY = 8

    # A known new moon, and the length of a lunar month in days.
    NEW_MOON = Time.utc(2000, 1, 6, 18, 14)
    LUNAR_MONTH = 29.530588853

    WEATHER_KINDS = {
      "Clear" => [ "clear", "Clear" ],
      "Clouds" => [ "cloudy", "Cloudy" ],
      "Rain" => [ "rain", "Rain" ],
      "Drizzle" => [ "rain", "Drizzle" ],
      "Thunderstorm" => [ "rain", "Thunderstorm" ],
      "Snow" => [ "snow", "Snow" ]
    }.freeze

    def initialize(now = Time.current)
      @now = now.in_time_zone(LightsConfig::TIME_ZONE)
    end

    def to_h
      {
        hour: @now.hour + @now.min / 60.0,
        day_of_year: @now.yday,
        clock: @now.strftime("%H:%M"),
        date: @now.strftime("%A %-d %B"),
        latitude: LightsConfig::HOME[:lat],
        sunrise: local_hour(Lights::Sun.sunrise(@now.to_date)),
        sunset: local_hour(Lights::Sun.sunset(@now.to_date)),
        moon: moon_phase,
        weather: weather,
        inside: Lights::House.new.climate_json&.slice(:temperature, :setpoint, :mode),
        music: music
      }
    end

    private

    def local_hour(time)
      local = time.in_time_zone(LightsConfig::TIME_ZONE)
      local.hour + local.min / 60.0
    end

    # 0 is a new moon, 0.5 a full moon.
    def moon_phase
      (((@now - NEW_MOON) / 1.day) % LUNAR_MONTH / LUNAR_MONTH).round(3)
    end

    # Nil when the weather service is down, so the picture still renders (without weather).
    def weather
      today = Rails.cache.fetch("weather:today", expires_in: WeatherController::CACHE_DURATION) do
        Weather::Forecast.weather_for_today
      end
      kind, label = WEATHER_KINDS.fetch(today[:condition], [ "cloudy", "Foggy" ])

      {
        kind: kind,
        label: label,
        temperature: today[:temperature].to_i,
        detail: "Feels like #{today[:feels_like].to_i}° · #{today[:min].to_i}° to #{today[:max].to_i}°"
      }
    rescue StandardError => error
      Rails.logger.warn("Frame: no weather (#{error.class}: #{error.message})")
      nil
    end

    # Minutes listened per day, split into GENRES plus the rest, for this month (or the last
    # 30 days early in a month). Days not reached yet are left out; the page leaves them empty.
    def music
      Rails.cache.fetch("frame:music:#{@now.to_date}", expires_in: MUSIC_CACHE) do
        full_month = @now.day >= FULL_MONTH_FROM_DAY
        first_day = full_month ? @now.to_date.beginning_of_month : @now.to_date - 29
        slots = full_month ? @now.end_of_month.day : 30

        days = Array.new((@now.to_date - first_day).to_i + 1) { Array.new(GENRES.size + 1, 0) }
        Music::Play.joins(:song)
          .where(created_at: first_day.in_time_zone(LightsConfig::TIME_ZONE)..@now)
          .pluck("plays.created_at", "plays.seconds_played", "songs.genre")
          .each do |played_at, seconds, genre|
            day = (played_at.in_time_zone(LightsConfig::TIME_ZONE).to_date - first_day).to_i
            column = GENRES.index(genre) || GENRES.size
            days[day][column] += seconds if days[day]
          end

        minutes = days.map { |day| day.map { |seconds| (seconds / 60.0).round } }
        totals = GENRES.each_index.map { |column| minutes.sum { |day| day[column] } }
        top = totals.max.to_i.positive? ? GENRES[totals.index(totals.max)].sub("Heavy ", "").downcase : nil

        {
          title: full_month ? "Music in #{@now.strftime('%B')}" : "Music, last 30 days",
          caption: full_month ? "Your music in #{@now.strftime('%B')}." : "Your music, the last 30 days.",
          days: minutes,
          slots: slots,
          hours: (minutes.flatten.sum / 60.0).round,
          top: top
        }
      end
    end
  end
end
