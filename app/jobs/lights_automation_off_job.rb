# The "off_after" half of an automation. See Lights::Automations#schedule_off.
class LightsAutomationOffJob < ApplicationJob
  def perform(rule_name, version, ids)
    return unless Rails.cache.read("automations/#{rule_name}") == version

    Lights::Bridge.change_many(ids, on: false)
  end
end
