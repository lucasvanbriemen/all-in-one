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
    "dining-room" => { name: "Dining room" },
    "bedroom" => { name: "Bedroom" },
    "office" => { name: "Office" },
    "hallway" => { name: "Hallway" },
    "bathroom" => { name: "Bathroom" },
    "wc" => { name: "WC" }
  }.freeze

  # Every paired device, keyed by its bridge id (`curl <pi>:4003/devices` lists them).
  # The kind (colour light, sensor, ...) comes from the bridge, so it isn't repeated here.
  # Devices without a room (the thermostat) belong to the whole house.
  DEVICES = {
    "1-1" => { slug: "bed", name: "Bed lamp", room: "bedroom" },
    "14-1" => { slug: "bedroom-1", name: "Bedroom light 1", room: "bedroom" },
    "15-1" => { slug: "bedroom-2", name: "Bedroom light 2", room: "bedroom" },
    "16-1" => { slug: "bedroom-3", name: "Bedroom light 3", room: "bedroom" },
    "2-1" => { slug: "living-room", name: "Living room lamp", room: "living-room" },
    "9-1" => { slug: "living-room-2", name: "Living room light", room: "living-room" },
    "8-1" => { slug: "dining-room", name: "Dining room lamp", room: "dining-room" },
    "5-1" => { slug: "office-1", name: "Office light 1", room: "office" },
    "6-1" => { slug: "office-2", name: "Office light 2", room: "office" },
    "7-1" => { slug: "office-3", name: "Office light 3", room: "office" },
    "3-1" => { slug: "hallway-1", name: "Hallway light 1", room: "hallway" },
    "4-1" => { slug: "hallway-2", name: "Hallway light 2", room: "hallway" },
    "10-1" => { slug: "hallway-3", name: "Hallway light 3", room: "hallway" },
    "17-1" => { slug: "bathroom-1", name: "Bathroom light 1", room: "bathroom" },
    "18-1" => { slug: "bathroom-2", name: "Bathroom light 2", room: "bathroom" },
    "19-1" => { slug: "bathroom-3", name: "Bathroom light 3", room: "bathroom" },
    "20-1" => { slug: "bathroom-door", name: "Bathroom door", room: "bathroom" },
    "11-1" => { slug: "wc-door", name: "WC door", room: "wc" },
    "12-1" => { slug: "wc-1", name: "WC light 1", room: "wc" },
    "13-1" => { slug: "wc-2", name: "WC light 2", room: "wc" },
    "21-1" => { slug: "thermostat", name: "Thermostat" }
  }.freeze

  # The Tado; automations, the alarm and the Climate page set its temperature.
  THERMOSTAT = "thermostat".freeze

  # The temperatures automations and the Climate page switch between.
  HEATING = {
    home: 19.0,
    away: 15.0,
    night: 16.0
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
  #          heating: a HEATING preset; greet: true has Jarvis welcome you home with a summary (AiConfig);
  #          pc: the Jarvis PC (Assistant::Pc): :sleep, :night (stays asleep until morning), :welcome
  #          (wake, unless it's night) or :wake.
  # off_after: turns those lights off again after this long, counted from the last time the rule ran.
  # off_when_left: for a room with one door. Each close is someone going in or coming out; a close
  #          at least shortest_visit after the one that started the visit means they left, and the
  #          lights go off `after` later. A door left open for left_open means nobody's inside:
  #          lights off, and the next close starts a new visit. off_after stays as the backstop.
  AUTOMATIONS = [
    {
      name: "Leaving home",
      when: { phone: "home_wifi", value: false },
      then: { lights: :all, on: false, heating: :away, pc: :sleep }
    },
    {
      name: "Coming home",
      when: { phone: "home_wifi", value: true },
      then: { heating: :home, greet: true, pc: :welcome }
    },
    {
      name: "Bedtime",
      when: { phone: "charger", value: true },
      only_if: { at_home: true, between: [ "22:30", "04:00" ] },
      then: { lights: :all, on: false, heating: :night, pc: :night }
    },
    {
      # For mornings without an alarm; with one, the PC is already awake.
      name: "Getting up",
      when: { phone: "charger", value: false },
      only_if: { at_home: true, between: [ "05:00", "12:00" ] },
      then: { pc: :wake }
    },
    {
      name: "WC door",
      when: { device: "wc-door", attribute: "open", value: true },
      then: { lights: { room: "wc" }, on: true, brightness: 220, mireds: 370 },
      off_after: 15.minutes,
      off_when_left: { device: "wc-door", shortest_visit: 30.seconds, after: 5.seconds, left_open: 1.minute }
    },
    {
      # Same idea as the WC, with a longer backstop so a long shower stays lit.
      name: "Bathroom door",
      when: { device: "bathroom-door", attribute: "open", value: true },
      then: { lights: { room: "bathroom" }, on: true, brightness: 220, mireds: 370 },
      off_after: 1.hour,
      off_when_left: { device: "bathroom-door", shortest_visit: 30.seconds, after: 5.seconds, left_open: 1.minute }
    }
  ].freeze

  # Automations compare clock times in this zone; the server itself runs in UTC.
  TIME_ZONE = "Europe/Amsterdam".freeze
end
