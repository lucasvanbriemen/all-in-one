module MusicConfig
  GROUPS = [
    {
      path: "songs",
      name: "Songs"
    },
    {
      path: "search",
      name: "Search"
    },
    {
      path: "stats",
      name: "Statistics"
    }
  ].freeze

  ALLOWED_PLATFORMS = ["web", "macOS", "iOS"].freeze

  # While you're home, music plays on the Bluetooth speakers in the living room (Music::Speakers), this
  # loud in decibels: 0 is their maximum, every -6 sounds clearly softer. The speakers' own knob comes on top.
  SPEAKER_VOLUME = -12
end
