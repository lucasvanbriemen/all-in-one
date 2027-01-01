module PortugueseConfig
  GROUPS = [
    { path: "today", name: "Today" },
    { path: "practice", name: "Practice" },
    { path: "units", name: "Lessons" },
    { path: "tutor", name: "Tutor" },
    { path: "year", name: "Year" }
  ].freeze

  ALLOWED_PLATFORMS = [ "web", "macOS", "iOS" ].freeze

  # The lessons: one YAML file per unit (config/portuguese/BRIEF.md says how they're written).
  UNITS_PATH = Rails.root.join("config/portuguese/units")

  # Spaced repetition (FSRS). 0.9: you remember about 9 in 10 cards when they come back.
  DESIRED_RETENTION = 0.9
  MAX_INTERVAL_DAYS = 180

  # A day is about 30 minutes: ~12 of them flashcards, at ~10 seconds a card.
  DAILY_MINUTES = 30
  REVIEW_CAP = 70

  # New phrases a day follow your pace: fewer when the last week went badly, more when it went well.
  NEW_PER_DAY = 7
  MAX_NEW_PER_DAY = 12
  RETENTION_WINDOW = 7.days
  # Below this many answers in the window there's too little to judge, so the normal amount.
  RETENTION_MIN_REVIEWS = 20
  RETENTION_STOP = 0.80  # below: no new phrases until it's better
  RETENTION_SLOW = 0.85  # below: half as many
  RETENTION_FAST = 0.92  # above, with little waiting: half as many more
  # More due than this times the cap: catch-up days, no new phrases.
  CATCH_UP_BACKLOG = 1.5

  # A card you keep forgetting gets extra help.
  LEECH_LAPSES = 8

  # At most this many lessons open at once; the next opens when the last one's phrases are nearly all introduced.
  OPEN_UNITS = 2
  OPEN_NEXT_AT = 0.9
  # A lesson is done when most of its phrases have stuck, and you passed the listening check and the speaking task.
  DONE_WHEN_KNOWN = 0.8
  KNOWN_STABILITY_DAYS = 7
  LISTENING_PASS = 80 # percent
end
