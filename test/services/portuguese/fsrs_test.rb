require "test_helper"

class Portuguese::FsrsTest < ActiveSupport::TestCase
  test "at the desired retention of 0.9 the interval equals the stability" do
    assert_equal 10, Portuguese::Fsrs.interval(10.0)
    assert_in_delta 0.9, Portuguese::Fsrs.retrievability(10, 10.0), 0.001
  end

  test "intervals stay between a day and the maximum" do
    assert_equal 1, Portuguese::Fsrs.interval(0.2)
    assert_equal PortugueseConfig::MAX_INTERVAL_DAYS, Portuguese::Fsrs.interval(10_000)
  end

  test "a first answer sets the starting state from the grade" do
    assert_in_delta 3.7145, Portuguese::Fsrs.first(3)[:stability]
    assert_operator Portuguese::Fsrs.first(1)[:difficulty], :>, Portuguese::Fsrs.first(4)[:difficulty]
  end

  test "remembering grows the stability, easy more than good, forgetting shrinks it" do
    state = { stability: 4.0, difficulty: 5.0, elapsed_days: 4 }
    good = Portuguese::Fsrs.review(**state, grade: 3)[:stability]
    easy = Portuguese::Fsrs.review(**state, grade: 4)[:stability]
    forgot = Portuguese::Fsrs.review(**state, grade: 1)[:stability]

    assert_operator good, :>, 4.0
    assert_operator easy, :>, good
    assert_operator forgot, :<, 4.0
  end
end
