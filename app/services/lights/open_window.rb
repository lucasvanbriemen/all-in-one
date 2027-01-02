module Lights
  # No window sensors: like tado's own open window detection, a sudden drop in the living room
  # temperature (the thermostat's reading) means a window or door is open. The heating pauses at
  # the away temperature for a while, then goes back to what it was; a window that's still open
  # sets it off again. Rules that change the heating during the pause change what it goes back to.
  class OpenWindow
    KEY = "heating/open_window/resume_to".freeze

    # On every temperature report from the thermostat (Automations#run).
    def self.check(house, at)
      id = house.thermostat_id
      return unless id && !paused?

      setpoint = house.setpoint(id).to_f
      return unless setpoint > away

      config = LightsConfig::OPEN_WINDOW
      readings = DeviceEvent.where(device_id: id, attribute_name: "temperature").order(id: :desc).limit(100)
        .select { |event| event.occurred_at >= at - config[:within] }.map { |event| event.value.to_f }
      return if readings.size < 2 || readings.max - readings.first < config[:drop]

      Rails.cache.write(KEY, setpoint, expires_in: config[:pause] + 1.hour)
      Bridge.change(id, setpoint: away, mode: "heat")
      LightsOpenWindowJob.set(wait: config[:pause]).perform_later
      Rails.logger.info("[open window] #{readings.max} -> #{readings.first}: heating paused")
    end

    def self.paused? = Rails.cache.exist?(KEY)

    # A rule set the heating while it's paused: that's where it goes once the pause is over.
    def self.resume_to(setpoint) = Rails.cache.write(KEY, setpoint, expires_in: LightsConfig::OPEN_WINDOW[:pause] + 1.hour)

    # The end of the pause (LightsOpenWindowJob). Left alone if someone set the heating by hand meanwhile.
    def self.resume
      setpoint = Rails.cache.read(KEY) or return
      Rails.cache.delete(KEY)

      house = House.new
      id = house.thermostat_id
      Bridge.change(id, setpoint: setpoint, mode: "heat") if id && house.setpoint(id).to_f == away
    end

    def self.away = LightsConfig::HEATING.fetch(:away)
  end
end
