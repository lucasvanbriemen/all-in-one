module Portuguese
  # The FSRS-4.5 spaced-repetition scheduler (github.com/open-spaced-repetition), with its default weights.
  # A card has a stability (days until you'd remember it 90% of the time) and a difficulty (1–10).
  # grade: 1 forgot, 2 hard, 3 got it, 4 easy.
  module Fsrs
    W = [ 0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367,
          1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755 ].freeze
    DECAY = -0.5
    FACTOR = 19.0 / 81

    module_function

    # Chance you still remember a card with this stability after elapsed days.
    def retrievability(elapsed_days, stability)
      (1 + FACTOR * elapsed_days / stability)**DECAY
    end

    # Days until the chance of remembering has dropped to the desired retention.
    def interval(stability, retention: PortugueseConfig::DESIRED_RETENTION)
      days = stability / FACTOR * (retention**(1 / DECAY) - 1)
      days.round.clamp(1, PortugueseConfig::MAX_INTERVAL_DAYS)
    end

    # State after the first time you see a card.
    def first(grade)
      { stability: W[grade - 1], difficulty: initial_difficulty(grade) }
    end

    # State after a review, elapsed_days after the previous one.
    def review(stability:, difficulty:, elapsed_days:, grade:)
      r = retrievability(elapsed_days, stability)
      new_stability =
        if grade == 1
          [ W[11] * difficulty**-W[12] * ((stability + 1)**W[13] - 1) * Math.exp(W[14] * (1 - r)), stability ].min
        else
          bonus = { 2 => W[15], 4 => W[16] }.fetch(grade, 1)
          stability * (1 + Math.exp(W[8]) * (11 - difficulty) * stability**-W[9] * (Math.exp(W[10] * (1 - r)) - 1) * bonus)
        end
      { stability: new_stability.clamp(0.1, 36_500), difficulty: next_difficulty(difficulty, grade), retrievability: r }
    end

    def initial_difficulty(grade) = (W[4] - (grade - 3) * W[5]).clamp(1, 10)

    def next_difficulty(difficulty, grade)
      changed = difficulty - W[6] * (grade - 3)
      # Mean reversion towards a "got it" card's difficulty, so it doesn't drift to the ends.
      (W[7] * initial_difficulty(3) + (1 - W[7]) * changed).clamp(1, 10)
    end
  end
end
