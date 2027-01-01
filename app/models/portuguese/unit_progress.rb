module Portuguese
  # How far you are with one lesson. The lesson itself is Portuguese::Course.unit(number).
  class UnitProgress < ApplicationRecord
    self.table_name = "portuguese_units"

    def listening_passed? = listening_score.to_i >= PortugueseConfig::LISTENING_PASS
    def speaking_passed? = speaking_passed_at.present?
  end
end
