module Display
  # Everything the living room screen (/display) shows, except the clock, which runs on the page itself.
  # It stands next to the Frame TV, so the page leaves out the time and weather while the TV shows them.
  class Status
    # Players report every 5 seconds; without a report for this long the music has stopped.
    PLAYING_WITHIN = 20.seconds
    LOOK_AHEAD = 24.hours
    COMING_UP = 4

    def initialize(now = Time.current)
      @now = now
      @states = DeviceEvent.latest_states
      @house = Lights::House.new(@states)
    end

    def to_h
      {
        night: night?,
        frame: frame_showing?,
        alarm: next_alarm && clock(next_alarm.wake_at),
        coming_up: coming_up,
        rooms: lit_rooms,
        weather: Frame::Scene.new(@now).weather,
        playing: playing
      }
    end

    private

    def clock(time) = Lights::Clock.local(time).strftime("%H:%M")

    # Only the dim clock at night, unless someone's still up in the living room.
    def night?
      Lights::Clock.within?(*AiConfig::QUIET_HOURS, @now) && !@house.lit?("living-room")
    end

    def next_alarm
      @next_alarm ||= Alarm.upcoming.where(wake_at: @now..(@now + LOOK_AHEAD)).order(:wake_at).first
    end

    # Whether the Frame TV shows our picture right now; matter-connector/frame.js reports it.
    def frame_showing?
      @states.fetch("frame-tv", {})["art_mode"] == true
    end

    # The coming day's reminders, and the alarm where it falls between them.
    def coming_up
      items = Reminder.uncompleted.where(remind_at: @now..(@now + LOOK_AHEAD)).order(:remind_at).limit(COMING_UP)
        .map { |reminder| [ reminder.remind_at, reminder.title ] }
      items << [ next_alarm.wake_at, "Alarm" ] if next_alarm

      items.sort_by(&:first).first(COMING_UP).map { |at, title| { time: clock(at), title: title } }
    end

    # Rooms with a light on, each with its lamps' colours: a hex for colour lamps, else the warmth in mireds.
    def lit_rooms
      LightsConfig::ROOMS.filter_map do |slug, room|
        on = @house.light_ids(room: slug).select { |id| @house.any_on?([ id ]) }
        next if on.empty?

        { name: room[:name], lamps: on.map { |id| @states[id].slice("currentHex", "mireds") } }
      end
    end

    # Newest first. A paused player keeps reporting the same second, so the page picks the one that moves.
    def playing
      Music::Play.includes(:song).where(updated_at: (@now - PLAYING_WITHIN)..).order(updated_at: :desc).limit(5).filter_map do |play|
        song = play.song
        next unless song

        { id: play.id, title: song.title, artist: song.artist, image: song.image_url, seconds: play.seconds_played, duration: song.duration }
      end
    end
  end
end
