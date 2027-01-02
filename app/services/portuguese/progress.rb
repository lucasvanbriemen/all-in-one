module Portuguese
  # Where you are in the course, and what today looks like: which cards are due, how many new phrases
  # you're ready for (from how well the last week went), where you are on the path (Portuguese::Path),
  # and what you've earned (Portuguese::Game). The numbers it works with are in PortugueseConfig.
  class Progress
    def initialize(now: Time.current)
      @now = now.in_time_zone(self.class.zone)
    end

    attr_reader :now

    def self.zone = ActiveSupport::TimeZone[LightsConfig::TIME_ZONE]

    def game = @game ||= Game.new(self)

    def today = @now.to_date
    def today_range = @now.beginning_of_day..@now.end_of_day

    # ---- Answering a card -------------------------------------------------------------------

    # combo: right answers in a row so far in this round, for bonus points.
    def review!(key, grade, seconds: nil, combo: 0)
      phrase = Course.card(key) or raise ActiveRecord::RecordNotFound, "no phrase #{key}"
      grade = grade.to_i
      card = Card.find_by(key: key)
      first = card.nil?

      Card.transaction do
        if card
          elapsed = [ (@now - (card.last_review_at || card.created_at)) / 1.day, 0 ].max
          state = Fsrs.review(stability: card.stability, difficulty: card.difficulty, elapsed_days: elapsed, grade: grade)
          card.assign_attributes(stability: state[:stability], difficulty: state[:difficulty], lapses: card.lapses + (grade == 1 ? 1 : 0))
        else
          card = Card.new(key: key, unit: phrase["unit"], **Fsrs.first(grade))
          UnitProgress.find_or_create_by!(number: phrase["unit"]).tap { |unit| unit.update!(started_at: @now) unless unit.started_at }
        end
        card.update!(reps: card.reps + 1, last_review_at: @now, due_at: @now.beginning_of_day + Fsrs.interval(card.stability).days)
        Review.create!(card_key: key, grade: grade, first: card.reps == 1, seconds: seconds, reviewed_at: @now)
      end
      xp = first ? PortugueseConfig::XP[:new_phrase] : PortugueseConfig::XP[:grade].fetch(grade, 1)
      xp += PortugueseConfig::XP[:combo_bonus] if grade > 1 && combo.to_i >= PortugueseConfig::COMBO_AT
      game.award!(xp, "card")
      settle!
      game.check_badges!(combo: combo)
      card
    end

    # "I know this one already": skips it ahead as if you'd known it for a month.
    def known!(key)
      phrase = Course.card(key) or raise ActiveRecord::RecordNotFound, "no phrase #{key}"
      card = Card.find_or_initialize_by(key: key)
      card.update!(unit: phrase["unit"], stability: 30, difficulty: Fsrs.initial_difficulty(4), reps: card.reps + 1,
                   last_review_at: @now, due_at: @now.beginning_of_day + Fsrs.interval(30).days)
      Review.create!(card_key: key, grade: 4, first: true, reviewed_at: @now)
      game.award!(PortugueseConfig::XP[:known_phrase], "card")
      settle!
      game.check_badges!
      card
    end

    # ---- Pace -------------------------------------------------------------------------------

    # Share of answers in the last week that weren't "forgot". nil while there are too few to judge.
    def retention
      reviews = Review.counted.where(reviewed_at: (@now - PortugueseConfig::RETENTION_WINDOW)..@now)
      total = reviews.count
      return nil if total < PortugueseConfig::RETENTION_MIN_REVIEWS

      reviews.where.not(grade: 1).count.fdiv(total).round(3)
    end

    def due_cards = Card.due(@now.end_of_day).order(:due_at)
    def backlog = due_cards.count

    def introduced_today = Review.where(first: true, reviewed_at: today_range).count

    # How many new phrases today, and why.
    def pace
      retention = self.retention
      backlog = self.backlog
      cap = PortugueseConfig::REVIEW_CAP
      base = PortugueseConfig::NEW_PER_DAY

      count, reason =
        if backlog > cap * PortugueseConfig::CATCH_UP_BACKLOG
          [ 0, "catch_up" ]
        elsif retention.nil?
          [ base, "normal" ]
        elsif retention < PortugueseConfig::RETENTION_STOP
          [ 0, "struggling" ]
        elsif retention < PortugueseConfig::RETENTION_SLOW
          [ (base / 2.0).ceil, "slower" ]
        elsif retention > PortugueseConfig::RETENTION_FAST && backlog < cap / 2
          [ (base * 1.5).round, "faster" ]
        else
          [ base, "normal" ]
        end

      count = [ count.clamp(0, PortugueseConfig::MAX_NEW_PER_DAY) - introduced_today, 0 ].max
      { new_today: count, reason: reason, retention: retention, backlog: backlog, review_cap: cap }
    end

    # ---- Lessons ----------------------------------------------------------------------------

    # Every lesson with how far along it is: "done", "open" (the one you're on: only ever one) or "locked".
    def units
      @units ||= begin
        progress = UnitProgress.all.index_by(&:number)
        cards = Card.all.to_a
        by_unit = cards.group_by(&:unit)
        path = self.path(cards: cards, progress: progress)
        open = false

        Course.units.map do |unit|
          number = unit["number"]
          row = progress[number]
          introduced = by_unit.fetch(number, [])
          total = unit["phrases"].size
          known = introduced.count(&:known?)
          steps = path.steps_for(unit)
          status =
            if row&.completed_at then "done"
            elsif !open then (open = true) && "open"
            else "locked"
            end
          known_share = total.zero? ? 1.0 : known.fdiv(total)
          {
            number: number, title: unit["title"], goal: unit["goal"], status: status,
            total: total, introduced: introduced.size, known: known,
            introduced_share: total.zero? ? 1.0 : introduced.size.fdiv(total), known_share: known_share,
            steps_done: steps.count { |step| step[:done] }, steps_total: steps.size,
            listening_score: row&.listening_score, listening_passed: row&.listening_passed? || false,
            speaking_passed: row&.speaking_passed? || false, speaking_feedback: row&.speaking_feedback,
            completed_at: row&.completed_at,
            # The lesson's tile on the mural gets glazed once most phrases have really stuck, and a star for the speaking task.
            mastered: status == "done" && known_share >= PortugueseConfig::MASTERED_WHEN_KNOWN,
            starred: row&.speaking_passed? || false,
            leeches: introduced.count(&:leech?)
          }
        end
      end
    end

    def path(cards: Card.all.to_a, progress: UnitProgress.all.index_by(&:number))
      Path.new(introduced: cards.map(&:key).to_set, steps: Step.all.index_by(&:key), progress: progress)
    end

    def current_unit = units.find { |unit| unit[:status] == "open" } || units.last

    # The open lesson's steps, each "done", "current" (the first one not done) or "locked".
    def current_steps
      unit = Course.unit(current_unit[:number])
      current = nil
      path.steps_for(unit).map do |step|
        status = step[:done] ? "done" : current ? "locked" : (current = step) && "current"
        step.merge(status: status)
      end
    end

    def current_step = current_steps.find { |step| step[:status] == "current" }

    # Gives points for steps that just got done, and finishes the lesson when all of them are.
    def settle!
      @units = nil
      loop do
        unit = current_unit
        break if unit[:status] == "done"

        steps = current_steps
        steps.select { |step| step[:done] }.each do |step|
          next unless Reward.once("step", step[:key])
          game.award!(step[:skipped] ? 0 : step[:xp], "step")
          game.events[:steps] << step[:key]
        end
        break unless steps.all? { |step| step[:done] }

        UnitProgress.find_or_create_by!(number: unit[:number]).update!(completed_at: @now)
        game.award!(PortugueseConfig::XP[:lesson], "lesson")
        game.events[:lesson_done] = unit[:number]
        @units = nil
      end
      @units = nil
    end

    # A step that's ticked off by hand: meeting the lesson, the grammar, the dialogue, the story.
    def complete_step!(key)
      parsed = Path.parse(key)
      raise ActiveRecord::RecordNotFound, "no step #{key}" unless parsed && Path::MANUAL.include?(parsed[:kind]) && Course.unit(parsed[:unit])

      Step.find_or_create_by!(key: key) { |step| step.unit = parsed[:unit] }.tap { |step| step.update!(completed_at: step.completed_at || @now) }
      mark_done!("shadowing") if parsed[:kind] == "dialogue"
      mark_done!("listening") if parsed[:kind] == "story"
      settle!
      game.check_badges!
    end

    # Skips a speaking task for now after a few tries, so the path goes on. The lesson then has no star.
    def skip_step!(key)
      parsed = Path.parse(key)
      raise ActiveRecord::RecordNotFound, "no step #{key}" unless parsed && parsed[:kind] == "speaking" && Course.unit(parsed[:unit])

      step = Step.find_or_create_by!(key: key) { |row| row.unit = parsed[:unit] }
      return false if step.attempts < PortugueseConfig::SPEAKING_SKIP_AFTER

      step.update!(skipped: true, completed_at: @now)
      settle!
      true
    end

    def listening!(number, correct:, total:)
      score = total.to_i.positive? ? (correct.to_i * 100.0 / total.to_i).round : 0
      row = UnitProgress.find_or_create_by!(number: number)
      row.update!(listening_score: [ row.listening_score.to_i, score ].max, started_at: row.started_at || @now)
      mark_done!("listening")
      game.award!(PortugueseConfig::XP[:listening_try], "listening")
      game.award!(PortugueseConfig::XP[:listening_perfect], "listening") if score == 100
      settle!
      game.check_badges!(perfect: score == 100)
      score
    end

    def speaking!(number, passed:, feedback:)
      row = UnitProgress.find_or_create_by!(number: number)
      row.update!(speaking_feedback: feedback, started_at: row.started_at || @now, speaking_passed_at: passed ? (row.speaking_passed_at || @now) : row.speaking_passed_at)
      step = Step.find_or_create_by!(key: Path.key(number, "speaking")) { |record| record.unit = number }
      step.increment!(:attempts)
      game.award!(PortugueseConfig::XP[:speaking_try], "speaking")
      settle!
      game.check_badges!(roleplay: passed)
    end

    # New phrases to learn next: the rest of the current phrase step, when that's where you are on the path.
    def next_new(count)
      return [] if count <= 0

      step = current_step
      return [] unless step && step[:kind] == "phrases"

      introduced = Card.where(key: step[:phrases]).pluck(:key).to_set
      step[:phrases].reject { |key| introduced.include?(key) }.first(count).map { |key| Course.card(key) }
    end

    # ---- Today ------------------------------------------------------------------------------

    def day = Day.find_or_create_by!(date: today)

    def mark_done!(activity)
      record = day
      return if record.done_list.include?(activity)

      record.update!(done: record.done_list + [ activity ])
      if (xp = PortugueseConfig::XP[:activity][activity])
        game.award!(xp, "activity")
        game.check_badges!(friend: activity == "friend")
      end
    end

    def add_minutes!(minutes)
      day.increment!(:minutes, minutes.to_i.clamp(0, 30))
    end

    def plan
      game.apply_freezes!
      pace = self.pace
      due = due_cards.limit(pace[:review_cap]).to_a
      new_phrases = next_new(pace[:new_today])
      unit = current_unit
      steps = current_steps
      step = steps.find { |entry| entry[:status] == "current" }
      today_day = Day.find_by(date: today)
      friend_recently = Day.where(date: (today - 6)..today).any? { |day| day.done_list.include?("friend") }

      {
        date: today,
        pace: pace,
        reviews: due.map { |card| card_payload(Course.card(card.key), card) }.compact,
        new: new_phrases.map { |phrase| card_payload(phrase, nil) },
        reviewed_today: Review.where(reviewed_at: today_range).count,
        unit: unit,
        steps: steps.map { |entry| entry.except(:phrases) },
        step: step&.except(:phrases),
        # Why the current phrase step can't go on today: "repair" (reviews first) or "tomorrow" (today's new phrases are in).
        waiting: step && step[:kind] == "phrases" && new_phrases.empty? ? (pace[:reason].in?(%w[struggling catch_up]) ? "repair" : "tomorrow") : nil,
        lessons: units.map { |entry| entry.slice(:number, :title, :status, :mastered, :starred, :steps_done, :steps_total) },
        done: today_day&.done_list || [],
        friend_due: !friend_recently,
        minutes: today_day&.minutes || 0,
        daily_minutes: PortugueseConfig::DAILY_MINUTES,
        streak: streak,
        saved_by_freeze: Day.where(date: (today - 3)...today, freeze_used: true).order(:date).pluck(:date),
        game: game.summary,
        stats: stats
      }
    end

    # Days in a row the goal was reached (or saved by a freeze), counting today only once it's reached.
    def streak
      days = Day.where(date: (today - 800)..today).where("goal_met_at IS NOT NULL OR freeze_used = ?", true).pluck(:date).to_set
      day = days.include?(today) ? today : today - 1
      count = 0
      while days.include?(day)
        count += 1
        day -= 1
      end
      count
    end

    def practice_days
      reviewed = Review.where(reviewed_at: (@now - 400.days)..@now).pluck(:reviewed_at).map { |time| time.in_time_zone(self.class.zone).to_date }
      other = Day.where(date: (today - 400)..today).select { |day| day.done_list.any? || day.minutes.positive? }.map(&:date)
      (reviewed + other).to_set
    end

    def stats
      {
        phrases_started: Card.count,
        phrases_known: Card.where(stability: PortugueseConfig::KNOWN_STABILITY_DAYS..).count,
        phrases_total: Course.cards.size,
        units_done: UnitProgress.where.not(completed_at: nil).count,
        units_total: Course.units.size
      }
    end

    # A calendar of the year: per day how many cards, minutes and what else was done.
    def year(year = today.year)
      range = Date.new(year, 1, 1)..Date.new(year, 12, 31)
      times = self.class.zone.local(year, 1, 1)..self.class.zone.local(year, 12, 31).end_of_day
      cards = Review.where(reviewed_at: times).pluck(:reviewed_at).map { |time| time.in_time_zone(self.class.zone).to_date }.tally
      days = Day.where(date: range).index_by(&:date)
      finished = UnitProgress.where(completed_at: times).map { |row| { number: row.number, date: row.completed_at.in_time_zone(self.class.zone).to_date } }

      {
        year: year,
        days: range.filter_map do |date|
          day = days[date]
          next unless cards[date] || day
          { date: date, cards: cards[date] || 0, minutes: day&.minutes || 0, done: day&.done_list || [] }
        end,
        units_finished: finished,
        streak: streak,
        stats: stats
      }
    end

    def card_payload(phrase, card)
      return nil unless phrase

      {
        key: phrase["key"], pt: phrase["pt"], en: phrase["en"], note: phrase["note"], unit: phrase["unit"],
        new: card.nil?, leech: card&.leech? || false, reps: card&.reps || 0
      }
    end
  end
end
