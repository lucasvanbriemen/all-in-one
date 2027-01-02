# The `stay` half of an automation (see Lights::Automations#track_stay): runs `for` after motion in
# the rule's rooms, and runs the rule if nobody was seen anywhere else since.
class LightsStayJob < ApplicationJob
  def perform(rule_name, since)
    rule = LightsConfig::AUTOMATIONS.find { |candidate| candidate[:name] == rule_name } or return
    return unless Lights::Automations.stayed?(Array(rule[:when][:stay]), Time.zone.parse(since))

    Lights::Automations.handle(source: :stay, device_id: nil, attribute: rule_name, value: nil)
  end
end
