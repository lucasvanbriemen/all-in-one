module LightsConfig
  GROUPS = [
    {
      path: "lights",
      name: "Lights"
    },
    {
      path: "climate",
      name: "Climate"
    }
  ].freeze

  ALLOWED_PLATFORMS = [ "web", "macOS", "iOS" ].freeze

  ROOMS = {
    "living-room" => { name: "Living room" },
    "bedroom" => { name: "Bedroom" },
    "wc" => { name: "WC" }
  }.freeze

  # Every paired device, keyed by its bridge id (`curl <pi>:4003/devices` lists them).
  # The kind (colour light, sensor, ...) comes from the bridge, so it isn't repeated here.
  # Devices without a room (the thermostat) belong to the whole house.
  DEVICES = {
    "1-1" => { slug: "bed", name: "Bed lamp", room: "bedroom" },
    "2-1" => { slug: "living-room", name: "Living room lamp", room: "living-room" },
    "11-1" => { slug: "wc-door", name: "WC door", room: "wc" },
    "12-1" => { slug: "wc-1", name: "WC light 1", room: "wc" },
    "13-1" => { slug: "wc-2", name: "WC light 2", room: "wc" }
  }.freeze

  # The Tado, once it's paired and listed in DEVICES.
  THERMOSTAT = "thermostat".freeze

  # The temperatures automations and the Climate page switch between.
  HEATING = {
    home: 20.5,
    away: 16.0,
    night: 17.0
  }.freeze

  # brightness is the lamp's own scale: 1-254. mireds sets a white light: 153 cool to 454 warm.
  SCENES = [
    {
      name: "Sleep",
      room: "bedroom",
      devices: {
        "bed" => { hex: "#FFD700", brightness: 80 }
      }
    },
    {
      name: "Wake",
      room: "bedroom",
      devices: {
        "bed" => { hex: "#FFFFFF", brightness: 254 }
      }
    }
  ].freeze

  # Rules that run by themselves. To pause one, comment it out.
  #
  # when:    the event that sets it off. Phone events come from iOS Shortcuts (POST /phone/events),
  #          device events from the bridge: { device: "wc-door", attribute: "open", value: true }.
  # only_if: everything else that has to be true at that moment.
  #          at_home: the last home_wifi event; between: local time, may run past midnight.
  # then:    lights: :all, a room ({ room: "bedroom" }) or a list of slugs, plus on/brightness/hex/mireds;
  #          heating: a HEATING preset; greet: true has Jarvis welcome you home with a summary (AiConfig).
  # off_after: turns those lights off again after this long, counted from the last time the rule ran.
  # off_when_left: for a room with one door. Each close is someone going in or coming out; a close
  #          at least shortest_visit after the one that started the visit means they left, and the
  #          lights go off `after` later. A door left open for left_open means nobody's inside:
  #          lights off, and the next close starts a new visit. off_after stays as the backstop.
  AUTOMATIONS = [
    {
      name: "Leaving home",
      when: { phone: "home_wifi", value: false },
      then: { lights: :all, on: false, heating: :away }
    },
    {
      name: "Coming home",
      when: { phone: "home_wifi", value: true },
      then: { heating: :home, greet: true }
    },
    {
      name: "Bedtime",
      when: { phone: "charger", value: true },
      only_if: { at_home: true, between: [ "22:30", "04:00" ] },
      then: { lights: :all, on: false, heating: :night }
    },
    {
      name: "WC door",
      when: { device: "wc-door", attribute: "open", value: true },
      then: { lights: { room: "wc" }, on: true, brightness: 220, mireds: 370 },
      off_after: 15.minutes,
      off_when_left: { device: "wc-door", shortest_visit: 30.seconds, after: 5.seconds, left_open: 1.minute }
    }
  ].freeze

  # Automations compare clock times in this zone; the server itself runs in UTC.
  TIME_ZONE = "Europe/Amsterdam".freeze
end
