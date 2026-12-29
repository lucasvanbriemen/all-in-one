module AiConfig
  GROUPS = [
    {
      path: "ai",
      name: "AI"
    }
  ].freeze

  ALLOWED_PLATFORMS = [ "web", "macOS", "iOS" ].freeze

  # Jarvis talks through the speakers on the Pi, with sound made by voice-connector.
  # Without VOICE_CONNECTOR_URL he stays quiet (see Assistant::Speaker).
  NAME = "Jarvis".freeze

  # Said out loud a little after the phone joins the home Wi-Fi: long enough to get inside.
  GREETING_DELAY = 1.minute
  # Wi-Fi drops and comes back; don't greet twice within this.
  GREETING_COOLDOWN = 30.minutes

  # Every new notification is read out while you're home, a short summary per source.
  # They're gathered for a moment first, so a burst of messages becomes one read-out.
  ANNOUNCE_AFTER = 20.seconds
  # No read-outs (or greetings) at night.
  QUIET_HOURS = [ "22:30", "07:30" ].freeze

  # How loud he talks in the room you're in, in decibels: 0 is his maximum, every -6 sounds clearly softer.
  # The speakers are in the living room, so further away is louder. Tested with the doors open, 2026-12-29.
  VOLUMES = {
    "living-room" => -18,
    "dining-room" => -18,
    "kitchen" => -14,
    "hallway" => -10,
    "bathroom" => -6,
    "wc" => -6,
    "office" => -6,
    "bedroom" => -2
  }.freeze
  # With guests, or before a sensor has seen you.
  VOLUME_ELSEWHERE = -10
  # Softer everywhere in the evening, for the neighbours.
  VOLUME_EVENING = [ "20:00", "07:30" ].freeze
  VOLUME_EVENING_CHANGE = -3

  # Wake-up alarms. Set them by asking ("wake me at 7"), or every week here:
  # { mon: "07:00", tue: "07:00", ... }. Days that aren't listed have no alarm.
  DAILY_ALARMS = {
    mon: "07:00",
    tue: "07:00",
    wed: "05:45",
    thu: "07:00",
    fri: "07:00",
    sat: "07:00",
    sun: "07:00"
  }.freeze

  # The good-morning briefing is made this long before the alarm: about three minutes of work, and some to spare.
  MORNING_PREPARE = 6.minutes

  # At the alarm the bedroom lights go on and off for this long, switching this often. Keep it at
  # half a second or more: faster flashing can set off seizures, and the lamps can't keep up.
  WAKE_ROOM = "bedroom".freeze
  FLASH_FOR = 1.minute
  FLASH_EVERY = 1.second
end
