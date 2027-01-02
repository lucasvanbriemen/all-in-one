# The Portuguese course (PortugueseConfig): the lessons are YAML files in config/portuguese/units,
# these tables hold only the learner's progress through them.
class CreatePortugueseTables < ActiveRecord::Migration[8.0]
  def change
    # One row per phrase that has been introduced, with its spaced-repetition state (FSRS).
    create_table :portuguese_cards do |t|
      t.string :key, null: false
      t.integer :unit, null: false
      t.float :stability, null: false
      t.float :difficulty, null: false
      t.datetime :due_at, null: false
      t.datetime :last_review_at
      t.integer :reps, null: false, default: 0
      t.integer :lapses, null: false, default: 0
      t.timestamps
    end
    add_index :portuguese_cards, :key, unique: true
    add_index :portuguese_cards, :due_at

    # Every answer, for the pace (recent retention) and the year overview.
    create_table :portuguese_reviews do |t|
      t.string :card_key, null: false
      t.integer :grade, null: false
      # First time the card was seen: doesn't count towards retention.
      t.boolean :first, null: false, default: false
      t.integer :seconds
      t.datetime :reviewed_at, null: false
    end
    add_index :portuguese_reviews, :reviewed_at

    create_table :portuguese_units do |t|
      t.integer :number, null: false
      t.datetime :started_at
      t.integer :listening_score
      t.datetime :speaking_passed_at
      t.text :speaking_feedback
      t.datetime :completed_at
      t.timestamps
    end
    add_index :portuguese_units, :number, unique: true

    # What was done on a day besides flashcards: listening, shadowing, the tutor, the friend, Pimsleur...
    create_table :portuguese_days do |t|
      t.date :date, null: false
      t.json :done
      t.integer :minutes, null: false, default: 0
      # Points earned that day; reaching PortugueseConfig::DAILY_XP_GOAL keeps the streak going.
      t.integer :xp, null: false, default: 0
      t.datetime :goal_met_at
      # A missed day saved by a streak freeze.
      t.boolean :freeze_used, null: false, default: false
      t.string :note
      t.timestamps
    end
    add_index :portuguese_days, :date, unique: true

    # Steps on the path that are ticked off by hand: meeting a lesson, the grammar, the dialogue, the story,
    # or skipping a speaking task for now. Phrase steps, the listening check and the speaking task follow
    # from cards and portuguese_units.
    create_table :portuguese_steps do |t|
      t.string :key, null: false
      t.integer :unit, null: false
      t.datetime :completed_at
      t.boolean :skipped, null: false, default: false
      t.integer :attempts, null: false, default: 0
      t.timestamps
    end
    add_index :portuguese_steps, :key, unique: true

    # What you've won: opened chests, party-trick cards, badges, streak freezes earned and used, levels reached.
    create_table :portuguese_rewards do |t|
      t.string :kind, null: false
      t.string :key, null: false
      t.json :data
      t.timestamps
    end
    add_index :portuguese_rewards, [ :kind, :key ], unique: true
  end
end
