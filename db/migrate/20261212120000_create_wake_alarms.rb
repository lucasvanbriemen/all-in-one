class CreateWakeAlarms < ActiveRecord::Migration[8.0]
  def change
    create_table :wake_alarms do |t|
      t.datetime :wake_at, null: false
      # Made from AiConfig::DAILY_ALARMS rather than set by hand.
      t.boolean :daily, null: false, default: false
      # Snoozes skip the sunrise: the lights are already on.
      t.boolean :sunrise, null: false, default: true
      t.datetime :fired_at
      t.datetime :cancelled_at
      t.timestamps
    end
    add_index :wake_alarms, :wake_at
  end
end
