module Portuguese
  # A day's other practice, ticked off on the Today page.
  class Day < ApplicationRecord
    self.table_name = "portuguese_days"

    # MariaDB keeps JSON as text, so say what it holds.
    attribute :done, :json, default: -> { [] }

    ACTIVITIES = %w[listening shadowing tutor friend audio].freeze

    def done_list = Array(done)
  end
end
