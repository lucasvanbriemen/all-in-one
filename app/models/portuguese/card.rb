module Portuguese
  # A phrase you've started learning, and when it comes back (Portuguese::Fsrs).
  class Card < ApplicationRecord
    self.table_name = "portuguese_cards"

    scope :due, ->(at = Time.current) { where(due_at: ..at) }

    def leech? = lapses >= PortugueseConfig::LEECH_LAPSES
    def known? = stability >= PortugueseConfig::KNOWN_STABILITY_DAYS
  end
end
