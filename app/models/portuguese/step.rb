module Portuguese
  # A step on the path that's ticked off by hand (Portuguese::Path says which ones).
  class Step < ApplicationRecord
    self.table_name = "portuguese_steps"

    def done? = completed_at.present?
  end
end
