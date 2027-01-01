require "test_helper"

class Portuguese::ProgressTest < ActiveSupport::TestCase
  setup do
    Portuguese::Course.path = Rails.root.join("test/fixtures/files/portuguese")
    [ Portuguese::Card, Portuguese::Review, Portuguese::UnitProgress, Portuguese::Day ].each(&:delete_all)
  end

  teardown { Portuguese::Course.path = nil }

  def key(unit, word) = Portuguese::Course.key_for(unit, "Frase #{unit} #{word}")

  def answers(good:, forgot:, at: Time.current)
    (good + forgot).times do |i|
      Portuguese::Review.create!(card_key: "x#{i}", grade: i < good ? 3 : 1, reviewed_at: at - 1.hour)
    end
  end

  test "a new learner gets the normal number of new phrases from the first lesson" do
    plan = Portuguese::Progress.new.plan

    assert_equal "normal", plan[:pace][:reason]
    assert_equal 4, plan[:new].size # the first lesson only has four, and the second isn't open yet
    assert_equal [ "open", "locked" ], Portuguese::Progress.new.units.map { |unit| unit[:status] }
  end

  test "the pace slows, stops and speeds up with last week's retention" do
    answers(good: 15, forgot: 5) # 75%
    assert_equal [ "struggling", 0 ], Portuguese::Progress.new.pace.values_at(:reason, :new_today)

    Portuguese::Review.delete_all
    answers(good: 33, forgot: 7) # 82.5%
    assert_equal [ "slower", 4 ], Portuguese::Progress.new.pace.values_at(:reason, :new_today)

    Portuguese::Review.delete_all
    answers(good: 19, forgot: 1) # 95%
    assert_equal [ "faster", 11 ], Portuguese::Progress.new.pace.values_at(:reason, :new_today)
  end

  test "too many cards waiting means catch-up days without new phrases" do
    (PortugueseConfig::REVIEW_CAP * 2).times do |i|
      Portuguese::Card.create!(key: "c#{i}", unit: 1, stability: 1, difficulty: 5, due_at: 1.day.ago)
    end

    assert_equal [ "catch_up", 0 ], Portuguese::Progress.new.pace.values_at(:reason, :new_today)
  end

  test "answering cards schedules them and opens the next lesson once this one is nearly introduced" do
    progress = Portuguese::Progress.new
    %w[um dois três quatro].each { |word| progress.review!(key(1, word), 3) }

    card = Portuguese::Card.find_by(key: key(1, "um"))
    assert_equal 4, card.due_at.in_time_zone(Portuguese::Progress.zone).to_date - progress.today # FSRS: a first "got it" comes back in about 4 days
    assert_equal [ "open", "open" ], Portuguese::Progress.new.units.map { |unit| unit[:status] }
    assert_equal 4, Portuguese::Progress.new.introduced_today
  end

  test "a lesson is done when its phrases stuck and both checks are passed" do
    progress = Portuguese::Progress.new
    %w[um dois três quatro].each { |word| progress.known!(key(1, word)) }
    progress.listening!(1, correct: 1, total: 1)
    assert_equal "open", Portuguese::Progress.new.units.first[:status]

    progress.speaking!(1, passed: true, feedback: "Good")
    assert_equal "done", Portuguese::Progress.new.units.first[:status]
  end

  test "with every open lesson introduced, new phrases wait for the oldest lesson's checks" do
    progress = Portuguese::Progress.new
    [ 1, 2 ].each { |unit| %w[um dois três quatro].each { |word| progress.known!(key(unit, word)) } }

    assert_equal({ unit: 1, title: "Lesson 1", needs: [ "listening", "speaking" ] }, Portuguese::Progress.new.blocked_by)
  end

  test "the streak counts days in a row with practice" do
    travel_to Time.zone.parse("2027-03-10 12:00") do
      [ 0, 1, 2, 4 ].each { |ago| Portuguese::Review.create!(card_key: "x", grade: 3, reviewed_at: ago.days.ago) }
      assert_equal 3, Portuguese::Progress.new.streak
    end
  end
end
