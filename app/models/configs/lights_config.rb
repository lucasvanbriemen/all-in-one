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
    "kitchen" => { name: "Kitchen" },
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
    "27-2" => { slug: "bedroom-motion", name: "Bedroom motion", room: "bedroom" },
    "2-1" => { slug: "living-room", name: "Living room lamp", room: "living-room" },
    "9-1" => { slug: "living-room-2", name: "Living room light", room: "living-room" },
    "22-1" => { slug: "tv-1", name: "TV lamp 1", room: "living-room" },
    "23-1" => { slug: "tv-2", name: "TV lamp 2", room: "living-room" },
    # Two sensors cover the living room and dining table; the kitchen has its own (30-2).
    "28-2" => { slug: "living-room-motion-1", name: "Living room motion 1", room: "living-room" },
    "29-2" => { slug: "living-room-motion-2", name: "Living room motion 2", room: "living-room" },
    "8-1" => { slug: "dining-room", name: "Dining room lamp", room: "dining-room" },
    "24-1" => { slug: "kitchen", name: "Kitchen light", room: "kitchen" },
    "30-2" => { slug: "kitchen-motion", name: "Kitchen motion", room: "kitchen" },
    "5-1" => { slug: "office-1", name: "Office light 1", room: "office" },
    "6-1" => { slug: "office-2", name: "Office light 2", room: "office" },
    "7-1" => { slug: "office-3", name: "Office light 3", room: "office" },
    "25-2" => { slug: "office-motion", name: "Office motion", room: "office" },
    "3-1" => { slug: "hallway-1", name: "Hallway light 1", room: "hallway" },
    "4-1" => { slug: "hallway-2", name: "Hallway light 2", room: "hallway" },
    "10-1" => { slug: "hallway-3", name: "Hallway light 3", room: "hallway" },
    "26-2" => { slug: "hallway-motion", name: "Hallway motion", room: "hallway" },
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
  # hex is for colour lights only. on: false switches a light off as part of the scene.
  # Living room scenes set the whole open-plan space: living room, dining table and kitchen.
  SCENES = [
    {
      # The warm glow for when it gets dark; automations switch to it at sunset.
      name: "Golden hour",
      room: "living-room",
      devices: {
        "living-room" => { hex: "#FFA640", brightness: 200 },
        "living-room-2" => { mireds: 454, brightness: 110 },
        "tv-1" => { hex: "#FFA235", brightness: 160 },
        "tv-2" => { mireds: 454, brightness: 130 },
        "dining-room" => { hex: "#FFB067", brightness: 170 },
        "kitchen" => { hex: "#FFC27A", brightness: 150 }
      }
    },
    {
      # Low and amber, for the end of the evening.
      name: "Cozy",
      room: "living-room",
      devices: {
        "living-room" => { hex: "#FFA54F", brightness: 120 },
        "living-room-2" => { on: false },
        "tv-1" => { hex: "#FFA347", brightness: 90 },
        "tv-2" => { mireds: 454, brightness: 50 },
        "dining-room" => { hex: "#FFB060", brightness: 60 },
        "kitchen" => { hex: "#FFB060", brightness: 40 }
      }
    },
    {
      # The table lit, the rest dim around it.
      name: "Dinner",
      room: "living-room",
      devices: {
        "dining-room" => { hex: "#FFB46B", brightness: 230 },
        "living-room" => { hex: "#FFAA55", brightness: 70 },
        "living-room-2" => { on: false },
        "tv-1" => { hex: "#FFA347", brightness: 50 },
        "tv-2" => { on: false },
        "kitchen" => { hex: "#FFD2A0", brightness: 110 }
      }
    },
    {
      # A blue glow behind the TV and almost nothing else.
      name: "Movie",
      room: "living-room",
      devices: {
        "tv-1" => { hex: "#3B2BFF", brightness: 70 },
        "living-room" => { hex: "#4A3BFF", brightness: 25 },
        "living-room-2" => { on: false },
        "tv-2" => { on: false },
        "dining-room" => { on: false },
        "kitchen" => { hex: "#FFAA55", brightness: 12 }
      }
    },
    {
      # Northern lights: green, blue and indigo.
      name: "Aurora",
      room: "living-room",
      devices: {
        "living-room" => { hex: "#2BD9A8", brightness: 140 },
        "living-room-2" => { on: false },
        "tv-1" => { hex: "#3A6BFF", brightness: 140 },
        "tv-2" => { on: false },
        "dining-room" => { hex: "#6A5BFF", brightness: 110 },
        "kitchen" => { hex: "#24C8FF", brightness: 90 }
      }
    },
    {
      # Everything up, for cleaning or finding something.
      name: "Bright",
      room: "living-room",
      devices: {
        "living-room" => { hex: "#FFFFFF", brightness: 254 },
        "living-room-2" => { mireds: 250, brightness: 254 },
        "tv-1" => { hex: "#FFFFFF", brightness: 254 },
        "tv-2" => { mireds: 250, brightness: 254 },
        "dining-room" => { hex: "#FFFFFF", brightness: 254 },
        "kitchen" => { hex: "#FFFFFF", brightness: 254 }
      }
    },
    {
      name: "Focus",
      room: "office",
      devices: {
        "office-1" => { mireds: 230, brightness: 254 },
        "office-2" => { mireds: 230, brightness: 254 },
        "office-3" => { mireds: 230, brightness: 254 }
      }
    },
    {
      # Even, neutral light on your face.
      name: "Video call",
      room: "office",
      devices: {
        "office-1" => { mireds: 320, brightness: 230 },
        "office-2" => { mireds: 320, brightness: 230 },
        "office-3" => { mireds: 320, brightness: 230 }
      }
    },
    {
      # Warm and low; automations switch a lit office to it in the evening.
      name: "Wind down",
      room: "office",
      devices: {
        "office-1" => { mireds: 454, brightness: 90 },
        "office-2" => { mireds: 454, brightness: 60 },
        "office-3" => { mireds: 454, brightness: 60 }
      }
    },
    {
      name: "Read",
      room: "bedroom",
      devices: {
        "bed" => { hex: "#FFC58A", brightness: 210 },
        "bedroom-1" => { on: false },
        "bedroom-2" => { on: false },
        "bedroom-3" => { on: false }
      }
    },
    {
      name: "Unwind",
      room: "bedroom",
      devices: {
        "bed" => { hex: "#FFAA55", brightness: 90 },
        "bedroom-1" => { mireds: 454, brightness: 20 },
        "bedroom-2" => { mireds: 454, brightness: 20 },
        "bedroom-3" => { mireds: 454, brightness: 20 }
      }
    },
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
    },
    {
      # Just enough to find your way at night.
      name: "Night path",
      room: "hallway",
      devices: {
        "hallway-1" => { mireds: 454, brightness: 10 },
        "hallway-2" => { mireds: 454, brightness: 10 },
        "hallway-3" => { mireds: 454, brightness: 10 }
      }
    }
  ].freeze

  # How bright and how warm lights are at each time of day, for rules with mood: true
  # (WC, bathroom, coming home). The first window that holds the time wins; the last mood is the rest.
  # Times may be "HH:MM", "sunrise" or "sunset", optionally with minutes: "sunset-30".
  MOODS = [
    { name: :night, between: [ "22:30", "07:00" ], brightness: 25, mireds: 454 },
    { name: :evening, between: [ "sunset", "22:30" ], brightness: 150, mireds: 420 },
    { name: :day, brightness: 230, mireds: 350 }
  ].freeze

  # Roughly where the house is, for sunrise and sunset (Lights::Sun).
  HOME = { lat: 51.99, lng: 5.86 }.freeze

  # Rules that run by themselves. To pause one, comment it out.
  #
  # when:    the event that sets it off. Phone events come from iOS Shortcuts (POST /phone/events),
  #          device events from the bridge: { device: "wc-door", attribute: "open", value: true }
  #          (device may be a list: any of them sets it off),
  #          a time of day: { at: "sunset" } or { at: "21:30" } (checked every minute, LightsClockJob).
  # only_if: everything else that has to be true at that moment.
  #          at_home: the last home_wifi event; between: local time (see MOODS), may run past midnight;
  #          lights_on: a room where at least one light is on, so timed scenes leave empty rooms dark;
  #          lights_off: a room that's completely dark, so motion never overrides a scene you picked.
  # then:    scene: a SCENES name;
  #          lights: :all, a room ({ room: "bedroom" }) or a list of slugs, plus on/brightness/hex/mireds,
  #          or mood: true for the time of day's brightness and warmth (MOODS);
  #          guests: false switches guest mode off (true would switch it on);
  #          heating: a HEATING preset; greet: true has Jarvis welcome you home with a summary (AiConfig);
  #          pc: the Jarvis PC (Assistant::Pc): :sleep, :night (stays asleep until morning), :welcome
  #          (wake, unless it's night) or :wake.
  # off_after: turns those lights off again after this long, counted from the last time the rule ran.
  # off_when_left: for a room with one door. Each close is someone going in or coming out; a close
  #          at least shortest_visit after the one that started the visit means they left, and the
  #          lights go off `after` later. A door left open for left_open means nobody's inside:
  #          lights off, and the next close starts a new visit. off_after stays as the backstop.
  # off_when_empty: for a rule set off by a motion sensor (attribute "occupied"). Once the sensor
  #          reports the room empty, its lights (or its scene's) go off this long later; new motion
  #          before then keeps them on, even when the rule itself doesn't run (lights_off).
  #          Keep it long: sitting still looks the same as an empty room.
  # off_when_elsewhere: the quick way out, assuming one person at home. Motion in another room or a
  #          door there opening means you left: once this room's sensor is quiet too, its lights go off
  #          this long later. Movement here again cancels it. Off in guest mode (the Lights page).
  # sensors: the motion sensors that together make up the rule's room for the two options above,
  #          when that's more than the ones that set it off. Empty means all of them quiet.
  LIVING_SPACE_SENSORS = %w[living-room-motion-1 living-room-motion-2 kitchen-motion].freeze

  AUTOMATIONS = [
    {
      name: "Leaving home",
      when: { phone: "home_wifi", value: false },
      then: { lights: :all, on: false, heating: :away, pc: :sleep, guests: false }
    },
    {
      name: "Coming home",
      when: { phone: "home_wifi", value: true },
      then: { heating: :home, greet: true, pc: :welcome }
    },
    {
      # Walking into a dark house: the hallway on, in the time of day's mood.
      name: "Coming home after dark",
      when: { phone: "home_wifi", value: true },
      only_if: { between: [ "sunset", "sunrise" ] },
      then: { lights: { room: "hallway" }, on: true, mood: true }
    },
    {
      name: "Coming home in the evening",
      when: { phone: "home_wifi", value: true },
      only_if: { between: [ "sunset", "22:30" ] },
      then: { scene: "Golden hour" }
    },
    {
      # Daylight's up: nothing left on from the night before in the living space and hallway.
      name: "Morning",
      when: { at: "sunrise+30" },
      only_if: { at_home: true },
      then: {
        lights: %w[living-room living-room-2 tv-1 tv-2 dining-room kitchen hallway-1 hallway-2 hallway-3],
        on: false
      }
    },
    {
      name: "Sunset",
      when: { at: "sunset" },
      only_if: { at_home: true, lights_on: "living-room" },
      then: { scene: "Golden hour" }
    },
    {
      name: "Late evening",
      when: { at: "21:30" },
      only_if: { at_home: true, lights_on: "living-room" },
      then: { scene: "Cozy" }
    },
    {
      name: "Office evening",
      when: { at: "19:00" },
      only_if: { at_home: true, lights_on: "office" },
      then: { scene: "Wind down" }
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
      # Walking into a dark office lights it for the time of day. It goes dark a minute after you show
      # up in another room, or after 45 quiet minutes, so working without moving keeps it lit.
      name: "Office motion",
      when: { device: "office-motion", attribute: "occupied", value: true },
      only_if: { between: [ "07:00", "19:00" ], lights_off: "office" },
      then: { scene: "Focus" },
      off_when_empty: 45.minutes,
      off_when_elsewhere: 1.minute
    },
    {
      name: "Office motion in the evening",
      when: { device: "office-motion", attribute: "occupied", value: true },
      only_if: { between: [ "19:00", "07:00" ], lights_off: "office" },
      then: { scene: "Wind down" },
      off_when_empty: 45.minutes,
      off_when_elsewhere: 1.minute
    },
    {
      # The open-plan living room, dining table and kitchen are one space with three sensors: being in
      # the kitchen keeps the living room lit. Watching TV is very still, so the backstop is long, and
      # a quick trip to the WC mid-movie doesn't cost the scene.
      name: "Living room motion",
      when: { device: %w[living-room-motion-1 living-room-motion-2], attribute: "occupied", value: true },
      only_if: { between: [ "sunset", "22:30" ], lights_off: "living-room" },
      then: { scene: "Golden hour" },
      sensors: LIVING_SPACE_SENSORS,
      off_when_empty: 1.hour,
      off_when_elsewhere: 5.minutes
    },
    {
      name: "Living room motion at night",
      when: { device: %w[living-room-motion-1 living-room-motion-2], attribute: "occupied", value: true },
      only_if: { between: [ "22:30", "sunrise" ], lights_off: "living-room" },
      then: { scene: "Cozy" },
      sensors: LIVING_SPACE_SENSORS,
      off_when_empty: 1.hour,
      off_when_elsewhere: 5.minutes
    },
    {
      # A late snack lights only the kitchen; walking on into the living room brings up its scene.
      name: "Kitchen motion",
      when: { device: "kitchen-motion", attribute: "occupied", value: true },
      only_if: { between: [ "sunset", "sunrise" ], lights_off: "kitchen" },
      then: { lights: { room: "kitchen" }, on: true, mood: true },
      sensors: LIVING_SPACE_SENSORS,
      off_when_empty: 1.hour,
      off_when_elsewhere: 5.minutes
    },
    {
      # Never at night: rolling over in bed looks like walking in. No quiet timer either, since reading
      # in bed is as still as sleeping; Bedtime (phone on the charger) turns it off.
      name: "Bedroom motion",
      when: { device: "bedroom-motion", attribute: "occupied", value: true },
      only_if: { between: [ "sunset", "22:30" ], lights_off: "bedroom" },
      then: { scene: "Unwind" },
      off_when_elsewhere: 1.minute
    },
    {
      # A hallway is for passing through: lit only when it's dark out, and off soon after it's quiet.
      name: "Hallway motion",
      when: { device: "hallway-motion", attribute: "occupied", value: true },
      only_if: { between: [ "sunset", "22:30" ], lights_off: "hallway" },
      then: { lights: { room: "hallway" }, on: true, mood: true },
      off_when_empty: 2.minutes
    },
    {
      name: "Hallway motion at night",
      when: { device: "hallway-motion", attribute: "occupied", value: true },
      only_if: { between: [ "22:30", "sunrise" ], lights_off: "hallway" },
      then: { scene: "Night path" },
      off_when_empty: 2.minutes
    },
    {
      name: "WC door",
      when: { device: "wc-door", attribute: "open", value: true },
      then: { lights: { room: "wc" }, on: true, mood: true },
      off_after: 15.minutes,
      off_when_left: { device: "wc-door", shortest_visit: 30.seconds, after: 5.seconds, left_open: 1.minute }
    },
    {
      # Same idea as the WC, with a longer backstop so a long shower stays lit.
      name: "Bathroom door",
      when: { device: "bathroom-door", attribute: "open", value: true },
      then: { lights: { room: "bathroom" }, on: true, mood: true },
      off_after: 1.hour,
      off_when_left: { device: "bathroom-door", shortest_visit: 30.seconds, after: 5.seconds, left_open: 1.minute }
    }
  ].freeze

  # Automations compare clock times in this zone; the server itself runs in UTC.
  TIME_ZONE = "Europe/Amsterdam".freeze
end
