module Lights
  # Sunrise and sunset from NOAA's simplified formulas; within a couple of minutes, which is plenty.
  module Sun
    ZENITH = 90.833 # the sun's centre just below the horizon, with refraction

    module_function

    def sunrise(date) = event(date, -1)
    def sunset(date) = event(date, 1)

    def event(date, direction)
      lat = LightsConfig::HOME[:lat] * Math::PI / 180
      lng = LightsConfig::HOME[:lng]
      g = 2 * Math::PI / 365 * (date.yday - 1)

      eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) -
                         0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
      decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) +
             0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)

      cos_ha = Math.cos(ZENITH * Math::PI / 180) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl)
      hour_angle = Math.acos(cos_ha.clamp(-1.0, 1.0)) * 180 / Math::PI

      minutes_utc = 720 - 4 * (lng - direction * hour_angle) - eqtime
      Time.utc(date.year, date.month, date.day) + (minutes_utc * 60).round
    end
  end
end
