module Portuguese
  class Review < ApplicationRecord
    self.table_name = "portuguese_reviews"

    # 1 forgot, 2 hard, 3 got it, 4 easy.
    validates :grade, inclusion: { in: 1..4 }

    scope :counted, -> { where(first: false) }
  end
end
