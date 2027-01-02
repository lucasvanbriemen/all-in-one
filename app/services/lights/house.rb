module Lights
  # Joins LightsConfig (names, rooms) with what the devices last reported (DeviceEvent).
  # The app, the controller and automations all talk about devices by slug; only this
  # class and the bridge know bridge ids.
  class House
    LIGHT_TYPES = %w[color_light white_light dimmable_light].freeze

    def initialize(states = DeviceEvent.latest_states)
      @states = states
    end

    def self.id_for(slug)
      LightsConfig::DEVICES.find { |_id, device| device[:slug] == slug.to_s }&.first
    end

    def type_of(id)
      @states.dig(id, "type")
    end

    # Bridge ids of the lights a selector names: :all, { room: "bedroom" }, or slugs.
    # Only devices that are known to be lights, so a sensor never ends up in a light change.
    def light_ids(selector)
      ids =
        case selector
        when :all, "all" then LightsConfig::DEVICES.keys
        when Hash then LightsConfig::DEVICES.select { |_id, device| device[:room] == selector[:room].to_s }.keys
        else Array(selector).filter_map { |slug| self.class.id_for(slug) }
        end

      ids.select { |id| LIGHT_TYPES.include?(type_of(id)) }
    end

    # Whether any light in the room is on right now, so a timed scene only changes a room in use.
    def lit?(room)
      any_on?(light_ids(room: room))
    end

    # An unplugged lamp keeps reporting its last state, so it never counts as on.
    def any_on?(ids)
      ids.any? { |id| reachable?(id) && ActiveModel::Type::Boolean.new.cast(@states.dig(id, "isTurnedOn")) }
    end

    # Known, and its node connected to the bridge (devices from before the bridge reported this count as reachable).
    def reachable?(id)
      state = @states.fetch(id, nil) # fetch: reading a missing key would add an empty entry
      state.present? && state["reachable"] != false
    end

    # What a motion sensor last reported; unknown counts as empty.
    def occupied?(id)
      ActiveModel::Type::Boolean.new.cast(@states.dig(id, "occupied")) || false
    end

    # Whether you're in this room: the last motion sensor that saw anyone is in it. One person at home,
    # so in guest mode every room counts, and so does any room before a sensor has seen you.
    def here?(room)
      return true if guests?

      seen = last_seen_room
      seen.nil? || seen == room.to_s
    end

    # The room of the newest "occupied" report from a motion sensor.
    def last_seen_room
      return @last_seen_room if defined?(@last_seen_room)

      sensors = @states.select { |_id, state| state["type"] == "motion_sensor" }.keys
      event = DeviceEvent.where(device_id: sensors, attribute_name: "occupied").order(id: :desc).limit(20)
        .find { |e| ActiveModel::Type::Boolean.new.cast(e.value) }
      @last_seen_room = event && LightsConfig::DEVICES.dig(event.device_id, :room)
    end

    # Nil until the thermostat is in DEVICES and has reported in through the bridge.
    def thermostat_id
      id = self.class.id_for(LightsConfig::THERMOSTAT)
      id if type_of(id) == "thermostat"
    end

    # What the thermostat was last set to, nil until it reports one.
    def setpoint(id)
      @states.dig(id, "setpoint")
    end

    # Guest mode (the switch on the Lights page). Stored as an event of the "house" itself,
    # so it lives next to everything else House reads. Off unless switched on.
    def guests?
      ActiveModel::Type::Boolean.new.cast(@states.dig("house", "guests")) || false
    end

    def self.set_guests(on)
      now = Time.current
      DeviceEvent.create!(device_id: "house", device_type: "house", attribute_name: "guests", value: on, occurred_at: now, created_at: now)
    end

    # From the phone's last home_wifi event; unknown counts as home.
    def at_home?
      value = @states.dig("iphone", "home_wifi")
      value.nil? || ActiveModel::Type::Boolean.new.cast(value)
    end

    def rooms_json
      LightsConfig::ROOMS.map do |slug, room|
        devices = LightsConfig::DEVICES.select { |_id, device| device[:room] == slug }
        { slug: slug, name: room[:name], devices: devices.map { |id, device| device_json(id, device) } }
      end
    end

    def climate_json
      id = thermostat_id
      return nil unless id

      state = @states[id]
      {
        slug: LightsConfig::THERMOSTAT,
        temperature: state["temperature"],
        setpoint: state["setpoint"],
        mode: state["mode"] || "heat",
        presets: LightsConfig::HEATING
      }
    end

    private

    def device_json(id, device)
      state = @states[id]

      {
        slug: device[:slug],
        name: device[:name],
        type: state&.dig("type"),
        reachable: reachable?(id),
        state: state && {
          on: state["isTurnedOn"],
          brightness: state["brightness"],
          hex: state["currentHex"],
          mireds: state["mireds"],
          open: state["open"],
          occupied: state["occupied"]
        }.compact
      }
    end
  end
end
