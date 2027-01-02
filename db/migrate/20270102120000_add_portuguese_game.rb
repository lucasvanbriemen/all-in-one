# The game on top of the Portuguese course (Portuguese::Game): daily points, streak freezes, path steps and rewards.
class AddPortugueseGame < ActiveRecord::Migration[8.0]
  def change
    # Points earned that day; reaching PortugueseConfig::DAILY_XP_GOAL keeps the streak going.
    add_column :portuguese_days, :xp, :integer, null: false, default: 0
    add_column :portuguese_days, :goal_met_at, :datetime
    # A missed day saved by a streak freeze.
    add_column :portuguese_days, :freeze_used, :boolean, null: false, default: false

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
