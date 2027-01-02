module Portuguese
  # Something won or kept for the game: kind "chest", "trick", "badge", "freeze_earned", "freeze_used",
  # "level", "reminder" or "setting", with a key that makes it happen only once.
  class Reward < ApplicationRecord
    self.table_name = "portuguese_rewards"

    # MariaDB keeps JSON as text, so say what it holds.
    attribute :data, :json, default: -> { {} }

    scope :of, ->(kind) { where(kind: kind) }

    # Creates it unless it's there already. Returns the new record, or nil when it existed.
    def self.once(kind, key, data = {})
      create!(kind: kind, key: key.to_s, data: data)
    rescue ActiveRecord::RecordNotUnique
      nil
    end
  end
end
