module Portuguese
  # Where you are in the course, and what today looks like: which cards are due, how many new phrases
  # you're ready for (from how well the last week went), which lessons are open, and what's left to do.
  # The numbers it works with are in PortugueseConfig.
  class Progress
    def initialize(now: Time.current)
      @now = now.in_time_zone(self.class.zone)
    end

    def self.zone = ActiveSupport::TimeZone[LightsConfig::TIME_ZONE]

    def today = @now.to_date
    def today_range = @now.beginning_of_day..@now.end_of_day

    # ---- Answering a card -------------------------------------------------------------------

    def review!(key, grade, seconds: nil)
      phrase = Course.card(key) or raise ActiveRecord::RecordNotFound, "no phrase #{key}"
      grade = grade.to_i
      card = Card.find_by(key: key)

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
      refresh_units!
      card
    end

    # "I know this one already": skips it ahead as if you'd known it for a month.
    def known!(key)
      phrase = Course.card(key) or raise ActiveRecord::RecordNotFound, "no phrase #{key}"
      card = Card.find_or_initialize_by(key: key)
      card.update!(unit: phrase["unit"], stability: 30, difficulty: Fsrs.initial_difficulty(4), reps: card.reps + 1,
                   last_review_at: @now, due_at: @now.beginning_of_day + Fsrs.interval(30).days)
      Review.create!(card_key: key, grade: 4, first: true, reviewed_at: @now)
      refresh_units!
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

    # Every lesson with how far along it is: "done", "open" or "locked".
    def units
      @units ||= begin
        progress = UnitProgress.all.index_by(&:number)
        cards = Card.all.group_by(&:unit)
        open = 0
        previous = nil

        Course.units.map do |unit|
          number = unit["number"]
          row = progress[number]
          introduced = cards.fetch(number, [])
          total = unit["phrases"].size
          known = introduced.count(&:known?)
          status =
            if row&.completed_at then "done"
            elsif introduced.any? || row&.started_at || previous.nil? || (previous[:introduced_share] >= PortugueseConfig::OPEN_NEXT_AT && open < PortugueseConfig::OPEN_UNITS)
              open += 1
              "open"
            else
              "locked"
            end
          entry = {
            number: number, title: unit["title"], goal: unit["goal"], status: status,
            total: total, introduced: introduced.size, known: known,
            introduced_share: total.zero? ? 1.0 : introduced.size.fdiv(total),
            known_share: total.zero? ? 1.0 : known.fdiv(total),
            listening_score: row&.listening_score, listening_passed: row&.listening_passed? || false,
            speaking_passed: row&.speaking_passed? || false, speaking_feedback: row&.speaking_feedback,
            completed_at: row&.completed_at,
            leeches: introduced.count(&:leech?)
          }
          entry[:ready_for_speaking] = entry[:introduced_share] >= PortugueseConfig::OPEN_NEXT_AT
          previous = entry
          entry
        end
      end
    end

    def current_unit = units.find { |unit| unit[:status] == "open" } || units.reverse.find { |unit| unit[:status] == "done" } || units.first

    # Marks lessons done once their phrases have stuck and both checks are passed.
    def refresh_units!
      @units = nil
      units.each do |unit|
        next if unit[:status] == "done"
        next unless unit[:known_share] >= PortugueseConfig::DONE_WHEN_KNOWN && unit[:listening_passed] && unit[:speaking_passed]

        UnitProgress.find_or_create_by!(number: unit[:number]).update!(completed_at: @now)
      end
      @units = nil
    end

    def listening!(number, correct:, total:)
      score = total.to_i.positive? ? (correct.to_i * 100.0 / total.to_i).round : 0
      row = UnitProgress.find_or_create_by!(number: number)
      row.update!(listening_score: [ row.listening_score.to_i, score ].max, started_at: row.started_at || @now)
      mark_done!("listening")
      refresh_units!
      score
    end

    def speaking!(number, passed:, feedback:)
      row = UnitProgress.find_or_create_by!(number: number)
      row.update!(speaking_feedback: feedback, started_at: row.started_at || @now, speaking_passed_at: passed ? (row.speaking_passed_at || @now) : row.speaking_passed_at)
      refresh_units!
    end

    # New phrases to learn next, from the open lessons, in order.
    def next_new(count)
      return [] if count <= 0

      introduced = Card.pluck(:key).to_set
      open = units.select { |unit| unit[:status] == "open" }.map { |unit| unit[:number] }
      Course.units.select { |unit| open.include?(unit["number"]) }
        .flat_map { |unit| unit["phrases"] }
        .reject { |phrase| introduced.include?(phrase["key"]) }
        .first(count)
    end

    # Why there are no new phrases even though the pace allows some: every open lesson is fully introduced,
    # and the oldest one is waiting for its listening check or speaking task.
    def blocked_by
      open = units.select { |unit| unit[:status] == "open" }
      return nil if open.empty? || open.any? { |unit| unit[:introduced_share] < 1 }

      waiting = open.first
      needs = []
      needs << "listening" unless waiting[:listening_passed]
      needs << "speaking" unless waiting[:speaking_passed]
      needs << "reviews" if needs.empty? && waiting[:known_share] < PortugueseConfig::DONE_WHEN_KNOWN
      { unit: waiting[:number], title: waiting[:title], needs: needs }
    end

    # ---- Today ------------------------------------------------------------------------------

    def day = Day.find_or_create_by!(date: today)

    def mark_done!(activity)
      record = day
      record.update!(done: (record.done_list | [ activity ]))
    end

    def add_minutes!(minutes)
      day.increment!(:minutes, minutes.to_i.clamp(0, 30))
    end

    def plan
      pace = self.pace
      due = due_cards.limit(pace[:review_cap]).to_a
      new_phrases = next_new(pace[:new_today])
      unit = current_unit
      done = Day.find_by(date: today)&.done_list || []
      friend_recently = Day.where(date: (today - 6)..today).any? { |day| day.done_list.include?("friend") }

      {
        date: today,
        pace: pace,
        blocked_by: pace[:new_today].positive? && new_phrases.empty? ? blocked_by : nil,
        reviews: due.map { |card| card_payload(Course.card(card.key), card) }.compact,
        new: new_phrases.map { |phrase| card_payload(phrase, nil) },
        reviewed_today: Review.where(reviewed_at: today_range).count,
        unit: unit,
        done: done,
        friend_due: !friend_recently,
        minutes: Day.find_by(date: today)&.minutes || 0,
        daily_minutes: PortugueseConfig::DAILY_MINUTES,
        streak: streak,
        stats: stats
      }
    end

    # Days in a row with any practice, counting today only once something's been done.
    def streak
      days = practice_days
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
