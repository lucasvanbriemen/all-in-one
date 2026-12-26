module Lights
  # Local clock times for automations: "22:30", or "sunrise"/"sunset" at home (LightsConfig::HOME),
  # worked out here so no weather service is needed. Times are minutes since local midnight.
  module Clock
    module_function

    def local(at) = at.in_time_zone(LightsConfig::TIME_ZONE)

    def minute_of_day(at)
      time = local(at)
      time.hour * 60 + time.min
    end

    # "22:30", "sunset" or "sunset+30"/"sunrise-15" (minutes), on the day `at` falls in.
    def minutes(token, at)
      token = token.to_s
      if (match = token.match(/\A(sunrise|sunset)([+-]\d+)?\z/))
        sun = Sun.public_send(match[1], local(at).to_date)
        minute_of_day(sun) + match[2].to_i
      else
        hours, mins = token.split(":").map(&:to_i)
        hours * 60 + mins
      end
    end

    # A window may run past midnight: "22:30".."04:00".
    def within?(from, to, at)
      now = minute_of_day(at)
      start = minutes(from, at)
      finish = minutes(to, at)

      start <= finish ? (start <= now && now < finish) : (now >= start || now < finish)
    end

    # The LightsConfig::MOODS entry for this moment: the first whose window holds it, else the last.
    def mood(at)
      LightsConfig::MOODS.find { |mood| mood[:between] && within?(*mood[:between], at) } || LightsConfig::MOODS.last
    end
  end
end
