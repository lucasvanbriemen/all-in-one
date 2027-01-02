require "test_helper"

class Portuguese::ProgressTest < ActiveSupport::TestCase
  TABLES = [ Portuguese::Card, Portuguese::Review, Portuguese::UnitProgress, Portuguese::Day, Portuguese::Step, Portuguese::Reward ].freeze

  setup do
    Portuguese::Course.path = Rails.root.join("test/fixtures/files/portuguese")
    TABLES.each(&:delete_all)
  end

  teardown { Portuguese::Course.path = nil }

  def key(unit, word) = Portuguese::Course.key_for(unit, "Frase #{unit} #{word}")
  def words = %w[um dois três quatro]

  def answers(good:, forgot:, at: Time.current)
    (good + forgot).times do |i|
      Portuguese::Review.create!(card_key: "x#{i}", grade: i < good ? 3 : 1, reviewed_at: at - 1.hour)
    end
  end

  # Walks through a whole lesson on the path.
  def finish_lesson(progress, unit)
    progress.complete_step!("u#{unit}-intro")
    words.each { |word| progress.review!(key(unit, word), 3) }
    progress.complete_step!("u#{unit}-grammar")
    progress.complete_step!("u#{unit}-dialogue")
    progress.listening!(unit, correct: 1, total: 1)
    progress.complete_step!("u#{unit}-story")
    progress.speaking!(unit, passed: true, feedback: "Bom")
  end

  test "a new learner starts at the first step of the first lesson, with nothing new until the phrase step" do
    plan = Portuguese::Progress.new.plan

    assert_equal "normal", plan[:pace][:reason]
    assert_equal "u1-intro", plan[:step][:key]
    assert_equal %w[intro phrases grammar dialogue listening story speaking], plan[:steps].map { |step| step[:kind] }
    assert_empty plan[:new]
    assert_equal [ "open", "locked" ], plan[:lessons].map { |lesson| lesson[:status] }
  end

  test "after meeting the lesson, its first phrases come in and the step completes when they're all seen" do
    progress = Portuguese::Progress.new
    progress.complete_step!("u1-intro")
    assert_equal 15, progress.game.events[:xp]

    plan = Portuguese::Progress.new.plan
    assert_equal "u1-phrases-1", plan[:step][:key]
    assert_equal 4, plan[:new].size

    progress = Portuguese::Progress.new
    words.each { |word| progress.review!(key(1, word), 3) }
    assert_includes progress.game.events[:steps], "u1-phrases-1"
    assert_equal "u1-grammar", Portuguese::Progress.new.current_step[:key]
  end

  test "the pace slows, stops and speeds up with last week's retention" do
    answers(good: 15, forgot: 5) # 75%
    assert_equal [ "struggling", 0 ], Portuguese::Progress.new.pace.values_at(:reason, :new_today)

    Portuguese::Review.delete_all
    answers(good: 33, forgot: 7) # 82.5%
    assert_equal [ "slower", 4 ], Portuguese::Progress.new.pace.values_at(:reason, :new_today)

    Portuguese::Review.delete_all
    answers(good: 19, forgot: 1) # 95%
    assert_equal [ "faster", 12 ], Portuguese::Progress.new.pace.values_at(:reason, :new_today)
  end

  test "a phrase step waits for tomorrow or for repairs when the pace allows nothing new" do
    Portuguese::Progress.new.complete_step!("u1-intro")
    (PortugueseConfig::REVIEW_CAP * 2).times do |i|
      Portuguese::Card.create!(key: "c#{i}", unit: 1, stability: 1, difficulty: 5, due_at: 1.day.ago)
    end

    plan = Portuguese::Progress.new.plan
    assert_equal "catch_up", plan[:pace][:reason]
    assert_equal "repair", plan[:waiting]
  end

  test "answering cards schedules them with FSRS" do
    progress = Portuguese::Progress.new
    progress.complete_step!("u1-intro")
    progress.review!(key(1, "um"), 3)

    card = Portuguese::Card.find_by(key: key(1, "um"))
    assert_equal 4, card.due_at.in_time_zone(Portuguese::Progress.zone).to_date - progress.today # a first "got it" comes back in about 4 days
  end

  test "finishing every step finishes the lesson, opens the next and leaves a chest" do
    progress = Portuguese::Progress.new
    finish_lesson(progress, 1)

    assert_equal 1, progress.game.events[:lesson_done]
    plan = Portuguese::Progress.new.plan
    assert_equal [ "done", "open" ], plan[:lessons].map { |lesson| lesson[:status] }
    assert_equal "u2-intro", plan[:step][:key]
    assert_equal({ kind: "lesson", unit: 1 }, plan[:game][:chest])

    game = Portuguese::Progress.new.game
    prize = game.open_chest!
    assert_equal "lesson", prize[:kind]
    assert prize[:trick], "a finished lesson's chest always has a party trick"
    assert_equal({ kind: "day" }, Portuguese::Progress.new.game.chest) # the goal was reached along the way
  end

  test "the speaking task can be skipped after two failed tries" do
    progress = Portuguese::Progress.new
    progress.speaking!(1, passed: false, feedback: "Quase")
    assert_not progress.skip_step!("u1-speaking")

    progress.speaking!(1, passed: false, feedback: "Quase")
    assert progress.skip_step!("u1-speaking")
    assert Portuguese::Progress.new.path.steps_for(Portuguese::Course.unit(1)).find { |step| step[:kind] == "speaking" }[:skipped]
  end

  test "points add up to the daily goal, which counts for the streak" do
    travel_to Time.zone.parse("2027-03-10 12:00") do
      [ 1, 2 ].each { |ago| Portuguese::Day.create!(date: Date.new(2027, 3, 10) - ago, xp: 60, goal_met_at: ago.days.ago) }
      progress = Portuguese::Progress.new
      assert_equal 2, progress.streak
      assert progress.game.summary[:streak_at_risk]

      progress.complete_step!("u1-intro") # 15
      progress.complete_step!("u1-grammar") # 15, not in order but still counts
      words.each { |word| progress.review!(key(1, word), 3) } # 4 × 4 + 15 for the step
      assert progress.game.events[:goal_reached]
      assert_equal 3, Portuguese::Progress.new.streak
      assert_includes progress.game.events[:badges].map { |badge| badge[:key] }, "streak_3"
    end
  end

  test "a streak freeze saves a missed day, if there are enough of them" do
    travel_to Time.zone.parse("2027-03-10 12:00") do
      Portuguese::Day.create!(date: Date.new(2027, 3, 8), xp: 60, goal_met_at: 2.days.ago)
      Portuguese::Reward.once("freeze_earned", "test")

      plan = Portuguese::Progress.new.plan
      assert_equal [ Date.new(2027, 3, 9) ], plan[:saved_by_freeze]
      assert_equal 2, plan[:streak]
      assert_equal 0, plan[:game][:freezes]
    end
  end

  test "levels are stops on the trip" do
    game = Portuguese::Progress.new.game
    assert_equal "Sagres", game.level_info(0)[:name]
    assert_equal "Lagos", game.level_info(80)[:name]
    assert_equal "Porto", game.level_info(10_000_000)[:name]
  end
end
