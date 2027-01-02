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
    "14-1" => { slug: "bedroom-1", name: "Bedroom light 1", room: "bedroom" },
    "15-1" => { slug: "bedroom-2", name: "Bedroom light 2", room: "bedroom" },
    "16-1" => { slug: "bedroom-3", name: "Bedroom light 3", room: "bedroom" },
    "27-2" => { slug: "bedroom-motion", name: "Bedroom motion", room: "bedroom" },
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
  # Each degree lower is roughly 6% less gas. Night matches away: under a duvet you don't feel it.
  HEATING = {
    home: 18.5,
    away: 15.0,
    night: 15.0
  }.freeze

  # A window open in winter drops the living room a degree within minutes; cooling down normally
  # (evening, office) takes well over an hour for that. On a drop this fast the heating pauses
  # at the away temperature, like tado's open window detection (Lights::OpenWindow).
  OPEN_WINDOW = {
    drop: 0.8,
    within: 10.minutes,
    pause: 15.minutes
  }.freeze

  # brightness is the lamp's own scale: 1-254. mireds sets a white light: 153 cool to 454 warm.
  # hex is for colour lights only. on: false switches a light off as part of the scene.
  # Living room scenes cover the living room and the dining table. The kitchen is its own room,
  # so no living room scene touches it.
  SCENES = [
    {
      # The warm glow for when it gets dark; automations switch to it at sunset.
      name: "Golden hour",
      room: "living-room",
      devices: {
        "living-room-2" => { mireds: 454, brightness: 110 },
        "tv-1" => { hex: "#FFA235", brightness: 160 },
        "tv-2" => { mireds: 454, brightness: 130 },
        "dining-room" => { hex: "#FFB067", brightness: 170 }
      }
    },
    {
      # Low and amber, for the end of the evening.
      name: "Cozy",
      room: "living-room",
      devices: {
        "living-room-2" => { on: false },
        "tv-1" => { hex: "#FFA347", brightness: 90 },
        "tv-2" => { mireds: 454, brightness: 50 },
        "dining-room" => { hex: "#FFB060", brightness: 60 }
      }
    },
    {
      # The table lit, the rest dim around it.
      name: "Dinner",
      room: "living-room",
      devices: {
        "dining-room" => { hex: "#FFB46B", brightness: 230 },
        "living-room-2" => { on: false },
        "tv-1" => { hex: "#FFA347", brightness: 50 },
        "tv-2" => { on: false }
      }
    },
    {
      # A blue glow behind the TV and almost nothing else.
      name: "Movie",
      room: "living-room",
      devices: {
        "tv-1" => { hex: "#3B2BFF", brightness: 70 },
        "living-room-2" => { on: false },
        "tv-2" => { on: false },
        "dining-room" => { on: false }
      }
    },
    {
      # Northern lights: green, blue and indigo.
      name: "Aurora",
      room: "living-room",
      devices: {
        "living-room-2" => { on: false },
        "tv-1" => { hex: "#3A6BFF", brightness: 140 },
        "tv-2" => { on: false },
        "dining-room" => { hex: "#6A5BFF", brightness: 110 }
      }
    },
    {
      # Everything up, for cleaning or finding something.
      name: "Bright",
      room: "living-room",
      devices: {
        "living-room-2" => { mireds: 250, brightness: 254 },
        "tv-1" => { hex: "#FFFFFF", brightness: 254 },
        "tv-2" => { mireds: 250, brightness: 254 },
        "dining-room" => { hex: "#FFFFFF", brightness: 254 }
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
        "bedroom-1" => { mireds: 400, brightness: 180 },
        "bedroom-2" => { mireds: 400, brightness: 180 },
        "bedroom-3" => { mireds: 400, brightness: 180 }
      }
    },
    {
      name: "Unwind",
      room: "bedroom",
      devices: {
        "bedroom-1" => { mireds: 454, brightness: 50 },
        "bedroom-2" => { mireds: 454, brightness: 50 },
        "bedroom-3" => { mireds: 454, brightness: 50 }
      }
    },
    {
      name: "Sleep",
      room: "bedroom",
      devices: {
        "bedroom-1" => { mireds: 454, brightness: 10 },
        "bedroom-2" => { mireds: 454, brightness: 10 },
        "bedroom-3" => { mireds: 454, brightness: 10 }
      }
    },
    {
      name: "Wake",
      room: "bedroom",
      devices: {
        "bedroom-1" => { mireds: 250, brightness: 254 },
        "bedroom-2" => { mireds: 250, brightness: 254 },
        "bedroom-3" => { mireds: 250, brightness: 254 }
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
  HOME = { lat: 51.0, lng: 5.87 }.freeze

  # Rules that run by themselves. To pause one, comment it out.
  #
  # when:    the event that sets it off. Phone events come from iOS Shortcuts (POST /phone/events),
  #          device events from the bridge: { device: "wc-door", attribute: "open", value: true }
  #          (device may be a list: any of them sets it off),
  #          a time of day: { at: "sunset" } or { at: "21:30" } (checked every minute, LightsClockJob),
  #          or staying in rooms: { stay: %w[office], for: 20.minutes } once the motion sensors have seen
  #          you there and nowhere else for that long (LightsStayJob; never in guest mode).
  # only_if: everything else that has to be true at that moment.
  #          at_home: the last home_wifi event; between: local time (see MOODS), may run past midnight;
  #          lights_on: a room where at least one light is on, so timed scenes leave empty rooms dark;
  #          lights_off: a room that's completely dark, so motion never overrides a scene you picked;
  #          here: the room a motion sensor saw you in last, so a timed scene only changes the room
  #          you're in (always true in guest mode, or before any sensor has seen you);
  #          heating_above / heating_below: the thermostat is set above or below a HEATING preset.
  # then:    scene: a SCENES name (except: slugs it leaves alone);
  #          lights: :all, a room ({ room: "bedroom" }) or a list of slugs, plus on/brightness/hex/mireds,
  #          or mood: true for the time of day's brightness and warmth (MOODS);
  #          guests: false switches guest mode off (true would switch it on);
  #          heating: a HEATING preset; greet: true has Jarvis welcome you home with a summary (AiConfig);
  #          music: :pause pauses the music on the Bluetooth speakers (Music::Speakers);
  #          notify: { title:, body: } sends a push (and Jarvis reads it out at home).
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
  AUTOMATIONS = [
    {
      name: "Leaving home",
      when: { phone: "home_wifi", value: false },
      then: { lights: :all, on: false, heating: :away, guests: false, music: :pause }
    },
    {
      name: "Coming home",
      when: { phone: "home_wifi", value: true },
      then: { greet: true }
    },
    {
      # Only before the evening cool-down; coming home later goes straight to the night temperature.
      name: "Coming home to a warm house",
      when: { phone: "home_wifi", value: true },
      only_if: { between: [ "04:00", "21:15" ] },
      then: { heating: :home }
    },
    {
      name: "Coming home late",
      when: { phone: "home_wifi", value: true },
      only_if: { between: [ "21:15", "04:00" ] },
      then: { heating: :night }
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
      # Daylight's up: nothing left on from the night before in the living room, office and hallway.
      name: "Morning",
      when: { at: "sunrise+30" },
      only_if: { at_home: true },
      then: {
        lights: %w[living-room-2 tv-1 tv-2 dining-room office-1 office-2 office-3 hallway-1 hallway-2 hallway-3],
        on: false
      }
    },
    {
      name: "Sunset",
      when: { at: "sunset" },
      only_if: { at_home: true, lights_on: "living-room", here: "living-room" },
      then: { scene: "Golden hour" }
    },
    {
      name: "Late evening",
      when: { at: "21:30" },
      only_if: { at_home: true, lights_on: "living-room", here: "living-room" },
      then: { scene: "Cozy" }
    },
    {
      # Windows lose the most heat once it's dark; closed curtains keep more of it in.
      name: "Close the curtains",
      when: { at: "sunset+15" },
      only_if: { at_home: true },
      then: { notify: { title: "Close the curtains", body: "It's getting dark: curtains shut keeps the heat in." } }
    },
    {
      # Still on something bright from the day: down to the evening light.
      name: "Office after dark",
      when: { at: "sunset" },
      only_if: { at_home: true, lights_on: "office", here: "office" },
      then: { scene: "Wind down" }
    },
    {
      # The house holds its warmth for an hour or two, so the boiler stops well before bed
      # and the rooms cool slowly through the rest of the evening. Bump it on the Climate page
      # on a late night; the backstop below lowers it again.
      name: "Evening cool-down",
      when: { at: "21:15" },
      only_if: { at_home: true },
      then: { heating: :night }
    },
    {
      # Catches a manual bump and nights the phone never went on the charger.
      name: "Night backstop",
      when: { at: "00:30" },
      only_if: { at_home: true },
      then: { heating: :night }
    },
    {
      # The Tado is in the living room, and the office and bedroom aren't heated: working, reading
      # or napping there, there's no one to keep warm. Down once you've been there a while, so
      # fetching something doesn't count; up again once you've settled in the living room (the kitchen counts too).
      name: "Out of the living room",
      when: { stay: %w[office bedroom], for: 20.minutes },
      only_if: { at_home: true, heating_above: :away },
      then: { heating: :away }
    },
    {
      # Also warms the house on mornings without an alarm. Not after the evening cool-down.
      name: "Back in the living room",
      when: { stay: %w[living-room kitchen], for: 10.minutes },
      only_if: { at_home: true, between: [ "07:00", "21:15" ], heating_below: :home },
      then: { heating: :home }
    },
    {
      name: "Bedtime",
      when: { phone: "charger", value: true },
      only_if: { at_home: true, between: [ "22:30", "04:00" ] },
      then: { lights: :all, on: false, heating: :night }
    },
    {
      # Only after dark, and dim; by day there's enough light, and Focus or Video call is one tap away.
      # It goes dark a minute after you show up in another room, or after 45 quiet minutes, so working
      # without moving keeps it lit. That also goes for lights you switched on yourself.
      name: "Office motion",
      when: { device: "office-motion", attribute: "occupied", value: true },
      only_if: { between: [ "sunset", "sunrise" ], lights_off: "office" },
      then: { scene: "Wind down" },
      off_when_empty: 45.minutes,
      off_when_elsewhere: 1.minute
    },
    {
      # Two sensors cover the living room and dining table; it's empty once both are quiet. The kitchen
      # is its own room (no living room scene touches it). Watching TV is very still, so the
      # backstop is long, and a quick trip to the WC mid-movie doesn't cost the scene.
      name: "Living room motion",
      when: { device: %w[living-room-motion-1 living-room-motion-2], attribute: "occupied", value: true },
      only_if: { between: [ "sunset", "22:30" ], lights_off: "living-room" },
      then: { scene: "Golden hour" },
      off_when_empty: 1.hour,
      off_when_elsewhere: 5.minutes
    },
    {
      name: "Living room motion at night",
      when: { device: %w[living-room-motion-1 living-room-motion-2], attribute: "occupied", value: true },
      only_if: { between: [ "22:30", "sunrise" ], lights_off: "living-room" },
      then: { scene: "Cozy" },
      off_when_empty: 1.hour,
      off_when_elsewhere: 5.minutes
    },
    {
      # Its own room, the same light at any time of day: on when you walk in, off a minute after you
      # show up anywhere else (the living room too).
      name: "Kitchen motion",
      when: { device: "kitchen-motion", attribute: "occupied", value: true },
      only_if: { lights_off: "kitchen" },
      then: { lights: { room: "kitchen" }, on: true, brightness: 230, mireds: 350 },
      off_when_empty: 15.minutes,
      off_when_elsewhere: 1.minute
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
