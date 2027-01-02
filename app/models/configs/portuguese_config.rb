module PortugueseConfig
  GROUPS = [
    { path: "today", name: "Path" },
    { path: "rewards", name: "Trophies" },
    { path: "practice", name: "Extra practice" },
    { path: "units", name: "Library" },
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
  # One phrase step on the path is PHRASES_PER_STEP phrases, so a normal day is one phrase step.
  NEW_PER_DAY = 8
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

  # The path: every lesson is a row of steps done one after the other (Portuguese::Path). A lesson is done when
  # all its steps are; its tile on the mural is "glazed" once most of its phrases have really stuck.
  PHRASES_PER_STEP = 8
  MASTERED_WHEN_KNOWN = 0.8
  KNOWN_STABILITY_DAYS = 7
  LISTENING_PASS = 80 # percent
  # After this many failed tries the speaking task can be skipped for now (the lesson then ends without its star).
  SPEAKING_SKIP_AFTER = 2

  # ---- The game (Portuguese::Game) -----------------------------------------------------------

  # Points for each thing you do. A step gets its points once, when it's first done.
  XP = {
    grade: { 1 => 1, 2 => 2, 3 => 3, 4 => 3 },
    combo_bonus: 1,      # per answer from COMBO_AT right answers in a row
    new_phrase: 4,
    known_phrase: 2,
    listening_try: 10,
    listening_perfect: 10,
    speaking_try: 10,
    lesson: 100,
    chest_lesson: 25,
    activity: { "friend" => 30, "audio" => 10 }
  }.freeze
  STEP_XP = { "intro" => 15, "phrases" => 15, "grammar" => 15, "dialogue" => 20, "listening" => 30, "story" => 20, "speaking" => 50 }.freeze
  COMBO_AT = 5

  # Points a day to keep the streak going. You can pick another one on the Trophies page.
  DAILY_XP_GOALS = { "casual" => 30, "regular" => 50, "serious" => 80, "intense" => 120 }.freeze
  DEFAULT_GOAL = "regular"

  # Pastéis de nata: each one saves the streak on a day you miss. One for every 7 days in a row, at most 3.
  FREEZE_EVERY = 7
  MAX_FREEZES = 3

  # Levels: stops on a trip through Portugal (config/portuguese/trip.yml). Level n starts at LEVEL_XP * (n - 1)².
  LEVEL_XP = 80
  TRIP_PATH = Rails.root.join("config/portuguese/trip.yml")
  PARTY_TRICKS_PATH = Rails.root.join("config/portuguese/party_tricks.yml")

  # Pushes when the day's goal isn't reached yet (PortugueseReminderJob, config/recurring.yml).
  REMINDER_SOURCE = "portuguese.today"
end
