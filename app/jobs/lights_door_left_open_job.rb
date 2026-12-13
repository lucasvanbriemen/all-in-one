# Part of off_when_left (see Lights::Automations#track_visit): runs left_open after the door
# opened. If it hasn't closed (or opened again) since, nobody's inside: end the visit, lights off.
class LightsDoorLeftOpenJob < ApplicationJob
  def perform(rule_name, opened_at)
    rule = LightsConfig::AUTOMATIONS.find { |candidate| candidate[:name] == rule_name } or return
    return unless Rails.cache.read(Lights::Automations.door_open_key(rule)) == opened_at

    Rails.cache.delete(Lights::Automations.visit_key(rule))
    ids = Lights::House.new.light_ids(rule[:then][:lights])
    Lights::Bridge.change_many(ids, on: false)
  end
end
