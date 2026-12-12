module AiConfig
  GROUPS = [
    {
      path: "ai",
      name: "AI"
    }
  ].freeze

  ALLOWED_PLATFORMS = [ "web", "macOS", "iOS" ].freeze

  # The speaker (speaker/ in this repo) runs on the GPU server at home. Rails reaches it over
  # ZeroTier at ASSISTANT_SPEAKER_URL; without that, the assistant stays quiet.
  NAME = "Jarvis".freeze

  # Said out loud a little after the phone joins the home Wi-Fi: long enough to get inside.
  GREETING_DELAY = 1.minute
  # Wi-Fi drops and comes back; don't greet twice within this.
  GREETING_COOLDOWN = 30.minutes

  # New notifications are read out while you're home, a short summary per source.
  # They're gathered for a moment first, so a burst of messages becomes one read-out.
  ANNOUNCE_AFTER = 20.seconds
  ANNOUNCE_AT_MOST_EVERY = 2.minutes
  # Only these sources are read out (the start of Notification#source).
  ANNOUNCE_SOURCES = %w[messages.whatsapp email.home email.pathe].freeze
  # No read-outs (or greetings) at night.
  QUIET_HOURS = [ "22:30", "07:30" ].freeze

  # Wake-up alarms. Set them by asking ("hey Jarvis, wake me at 7"), or every week here:
  # { mon: "07:00", tue: "07:00", ... }. Days that aren't listed have no alarm.
  DAILY_ALARMS = {
    mon: "07:00",
    tue: "07:00",
    wed: "07:00",
    thu: "07:00",
    fri: "07:00",
    sat: "07:00",
    sun: "07:00"
  }.freeze

  # The bedroom lights go from off to the "Wake" scene over this long before the alarm.
  SUNRISE = 20.minutes
  SUNRISE_ROOM = "bedroom".freeze
end
