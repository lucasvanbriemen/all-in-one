module Portuguese
  # Everything that makes the course a game: points (XP), the daily goal, the streak and its freezes
  # (pastéis de nata), levels as stops on a trip through Portugal, badges, and chests with party-trick cards.
  #
  # Every action that earns something goes through #award!, which collects what happened in #events,
  # so the app can celebrate it: confetti for a goal, a level-up card, a new badge.
  class Game
    BADGES = [
      { key: "first_step", emoji: "🥾", title: "Primeiro passo", text: "Finish your first step on the path" },
      { key: "streak_3", emoji: "🔥", title: "A aquecer", text: "Reach your goal 3 days in a row" },
      { key: "streak_7", emoji: "🔥", title: "Uma semana", text: "7 days in a row" },
      { key: "streak_30", emoji: "🔥", title: "Um mês", text: "30 days in a row" },
      { key: "streak_100", emoji: "💯", title: "Cem dias", text: "100 days in a row" },
      { key: "streak_365", emoji: "👑", title: "Um ano inteiro", text: "365 days in a row" },
      { key: "phrases_50", emoji: "🗣️", title: "Tagarela", text: "Start 50 phrases" },
      { key: "phrases_250", emoji: "🗣️", title: "Conversador", text: "Start 250 phrases" },
      { key: "phrases_500", emoji: "📚", title: "Meio caminho", text: "Start 500 phrases" },
      { key: "phrases_1000", emoji: "🧠", title: "Mil frases", text: "Start 1,000 phrases" },
      { key: "lesson_1", emoji: "🎓", title: "Primeira lição", text: "Finish a whole lesson" },
      { key: "lesson_10", emoji: "🎓", title: "Dez lições", text: "Finish 10 lessons" },
      { key: "lesson_24", emoji: "🥉", title: "Nível A1", text: "Finish lesson 24, the A1 checkpoint" },
      { key: "lesson_45", emoji: "🏆", title: "Nível A2", text: "Finish all 45 lessons" },
      { key: "perfect_listening", emoji: "🎧", title: "Ouvido de ouro", text: "Get every question right in a listening check" },
      { key: "first_roleplay", emoji: "🎭", title: "Ator", text: "Pass a speaking task" },
      { key: "combo_20", emoji: "⚡", title: "Imparável", text: "20 right answers in a row" },
      { key: "early_bird", emoji: "🐦", title: "Madrugador", text: "Practise before 8 in the morning" },
      { key: "night_owl", emoji: "🦉", title: "Mocho", text: "Practise after 11 at night" },
      { key: "comeback", emoji: "💪", title: "Regresso", text: "Come back after 4 or more days away" },
      { key: "friend", emoji: "💬", title: "Amizade", text: "Practise with your Portuguese friend" },
      { key: "tricks_10", emoji: "🎩", title: "Mágico", text: "Collect 10 party tricks" },
      { key: "tricks_all", emoji: "🪄", title: "Rei da festa", text: "Collect every party trick" },
      { key: "mastered_1", emoji: "✨", title: "Vidrado", text: "Glaze a tile: most of a lesson's phrases stuck" },
      { key: "lisboa", emoji: "🚋", title: "Chegada a Lisboa", text: "Reach Lisboa on the trip" },
      { key: "porto", emoji: "🍷", title: "Chegada ao Porto", text: "Reach Porto, the end of the trip" }
    ].freeze

    attr_reader :events

    def initialize(progress)
      @progress = progress
      @events = { xp: 0, steps: [], badges: [], lesson_done: nil, goal_reached: false, level_up: nil, freeze_earned: false }
    end

    def self.trip = load_yaml(PortugueseConfig::TRIP_PATH)
    def self.tricks = load_yaml(PortugueseConfig::PARTY_TRICKS_PATH)

    def self.load_yaml(path)
      @yaml ||= {}
      mtime = File.mtime(path)
      cached = @yaml[path]
      return cached[:data] if cached && cached[:mtime] == mtime

      YAML.safe_load_file(path).tap { |data| @yaml[path] = { mtime: mtime, data: data } }
    end

    # ---- Points -------------------------------------------------------------------------------

    def award!(amount, reason = nil)
      amount = amount.to_i
      return if amount <= 0

      before = total_xp
      day = @progress.day
      day.increment!(:xp, amount)
      @total_xp = before + amount
      @events[:xp] += amount

      if !day.goal_met_at && day.xp >= goal_xp
        day.update!(goal_met_at: @progress.now)
        @events[:goal_reached] = true
        earn_freeze!
        # The reminders for today aren't needed any more.
        Notification.where(source: PortugueseConfig::REMINDER_SOURCE, read: false).update_all(read: true)
      end

      new_level = level_for(@total_xp)
      if new_level > level_for(before) && Reward.once("level", new_level)
        @events[:level_up] = level_info(@total_xp)
      end
    end

    def total_xp = @total_xp ||= Day.sum(:xp)

    # ---- Daily goal ---------------------------------------------------------------------------

    def goal_name
      name = Reward.of("setting").find_by(key: "goal")&.data&.dig("goal")
      PortugueseConfig::DAILY_XP_GOALS.key?(name) ? name : PortugueseConfig::DEFAULT_GOAL
    end

    def goal_xp = PortugueseConfig::DAILY_XP_GOALS[goal_name]

    def goal=(name)
      raise ArgumentError, "unknown goal #{name}" unless PortugueseConfig::DAILY_XP_GOALS.key?(name)

      Reward.find_or_initialize_by(kind: "setting", key: "goal").update!(data: { "goal" => name })
    end

    # ---- Streak freezes -----------------------------------------------------------------------

    def freezes = Reward.of("freeze_earned").count - Reward.of("freeze_used").count

    # One for every FREEZE_EVERY days in a row, while you have fewer than MAX_FREEZES.
    def earn_freeze!
      streak = @progress.streak
      return unless streak.positive? && (streak % PortugueseConfig::FREEZE_EVERY).zero? && freezes < PortugueseConfig::MAX_FREEZES

      @events[:freeze_earned] = true if Reward.once("freeze_earned", "streak-#{@progress.today}")
    end

    # Days missed since the last goal are saved with freezes, if there are enough for all of them;
    # otherwise the streak is gone and the freezes are kept for next time.
    def apply_freezes!
      today = @progress.today
      last = Day.where(date: ...today).where("goal_met_at IS NOT NULL OR freeze_used = ?", true).maximum(:date)
      return unless last

      missed = ((last + 1)...today).to_a
      return if missed.empty? || missed.size > freezes

      missed.each do |date|
        Day.find_or_create_by!(date: date).update!(freeze_used: true)
        Reward.once("freeze_used", date)
      end
    end

    # ---- Levels -------------------------------------------------------------------------------

    def level_for(xp) = [ Math.sqrt(xp.to_f / PortugueseConfig::LEVEL_XP).floor + 1, self.class.trip.size ].min
    def threshold(level) = PortugueseConfig::LEVEL_XP * (level - 1)**2

    def level_info(xp = total_xp)
      level = level_for(xp)
      stop = self.class.trip[level - 1]
      from = threshold(level)
      to = level < self.class.trip.size ? threshold(level + 1) : nil
      {
        number: level, name: stop["name"], region: stop["region"], fact: stop["fact"],
        xp: xp, from: from, to: to, share: to ? (xp - from).fdiv(to - from).round(3) : 1.0,
        next: to ? self.class.trip[level]["name"] : nil
      }
    end

    # ---- Badges -------------------------------------------------------------------------------

    # Checks which badges are newly earned. combo/perfect/roleplay/friend: what just happened.
    def check_badges!(combo: 0, perfect: false, roleplay: false, friend: false)
      have = Reward.of("badge").pluck(:key).to_set
      earned = ->(key) { !have.include?(key) }
      stats = @progress.stats
      streak = @progress.streak
      hour = @progress.now.hour
      tricks = Reward.of("trick").count
      level = level_for(total_xp)

      checks = {
        "first_step" => -> { Reward.of("step").exists? },
        "streak_3" => -> { streak >= 3 }, "streak_7" => -> { streak >= 7 }, "streak_30" => -> { streak >= 30 },
        "streak_100" => -> { streak >= 100 }, "streak_365" => -> { streak >= 365 },
        "phrases_50" => -> { stats[:phrases_started] >= 50 }, "phrases_250" => -> { stats[:phrases_started] >= 250 },
        "phrases_500" => -> { stats[:phrases_started] >= 500 }, "phrases_1000" => -> { stats[:phrases_started] >= 1000 },
        "lesson_1" => -> { stats[:units_done] >= 1 }, "lesson_10" => -> { stats[:units_done] >= 10 },
        "lesson_24" => -> { UnitProgress.where(number: 24).where.not(completed_at: nil).exists? },
        "lesson_45" => -> { stats[:units_done] >= stats[:units_total] },
        "perfect_listening" => -> { perfect }, "first_roleplay" => -> { roleplay }, "combo_20" => -> { combo.to_i >= 20 },
        "early_bird" => -> { hour < 8 && @events[:xp].positive? }, "night_owl" => -> { hour >= 23 && @events[:xp].positive? },
        "comeback" => -> { comeback? }, "friend" => -> { friend },
        "tricks_10" => -> { tricks >= 10 }, "tricks_all" => -> { tricks >= self.class.tricks.size },
        "mastered_1" => -> { @progress.units.any? { |unit| unit[:mastered] } },
        "lisboa" => -> { level >= 13 }, "porto" => -> { level >= self.class.trip.size }
      }

      BADGES.each do |badge|
        next unless earned.call(badge[:key]) && checks[badge[:key]]&.call
        @events[:badges] << badge if Reward.once("badge", badge[:key])
      end
    end

    # Practising today after at least four days without.
    def comeback?
      return false unless @events[:xp].positive?

      last = Day.where(date: ...@progress.today).where("xp > 0").maximum(:date)
      last.present? && (@progress.today - last) >= 4
    end

    def badges
      have = Reward.of("badge").pluck(:key, :created_at).to_h
      BADGES.map { |badge| badge.merge(earned_at: have[badge[:key]]) }
    end

    # ---- Chests -------------------------------------------------------------------------------

    # A finished lesson's chest first, then today's once the goal is reached.
    def chest
      opened = Reward.of("chest").pluck(:key).to_set
      lesson = UnitProgress.where.not(completed_at: nil).order(:number).pluck(:number).find { |number| !opened.include?("lesson-#{number}") }
      return { kind: "lesson", unit: lesson } if lesson

      day = @progress.day
      return { kind: "day" } if day.goal_met_at && !opened.include?("day-#{@progress.today}")

      nil
    end

    def open_chest!
      chest = self.chest or return nil
      key = chest[:kind] == "lesson" ? "lesson-#{chest[:unit]}" : "day-#{@progress.today}"
      random = Random.new(key.sum * 7919 + @progress.today.jd)

      prize =
        if chest[:kind] == "lesson"
          award!(PortugueseConfig::XP[:chest_lesson], "chest")
          { kind: "lesson", unit: chest[:unit], xp: PortugueseConfig::XP[:chest_lesson], trick: win_trick!(random) }
        else
          roll = random.rand
          trick = roll < 0.3 ? win_trick!(random) : nil
          if trick
            { kind: "day", trick: trick }
          elsif roll < 0.45 && freezes < PortugueseConfig::MAX_FREEZES
            Reward.once("freeze_earned", "chest-#{@progress.today}")
            { kind: "day", freeze: true }
          else
            xp = random.rand(15..40)
            award!(xp, "chest")
            { kind: "day", xp: xp }
          end
        end

      Reward.once("chest", key, prize.deep_stringify_keys) or return Reward.of("chest").find_by(key: key).data
      check_badges!
      prize
    end

    # A party trick you don't have yet, or nil when you have them all.
    def win_trick!(random)
      have = Reward.of("trick").pluck(:key).to_set
      left = self.class.tricks.reject { |trick| have.include?(trick["key"]) }
      return nil if left.empty?

      trick = left[random.rand(left.size)]
      Reward.once("trick", trick["key"])
      trick
    end

    def tricks
      have = Reward.of("trick").pluck(:key, :created_at).to_h
      self.class.tricks.filter_map { |trick| trick.merge("won_at" => have[trick["key"]]) if have[trick["key"]] }
    end

    # ---- For the app --------------------------------------------------------------------------

    def summary
      day = Day.find_by(date: @progress.today)
      streak = @progress.streak
      {
        today_xp: day&.xp || 0, goal: goal_xp, goal_name: goal_name, goal_met: day&.goal_met_at.present?,
        streak: streak, freezes: freezes, max_freezes: PortugueseConfig::MAX_FREEZES,
        # The streak ends tonight unless today's goal is reached (or a freeze covers it).
        streak_at_risk: streak.positive? && !day&.goal_met_at,
        total_xp: total_xp, level: level_info, chest: chest
      }
    end

    def result = @events.merge(summary: summary)
  end
end
