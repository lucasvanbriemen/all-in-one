# Runs automations outside the request, so the bridge and iOS Shortcuts never wait on the Pi.
class LightsAutomationJob < ApplicationJob
  def perform(source, device_id, attribute, value, at)
    Lights::Automations.handle(source:, device_id:, attribute:, value:, at: Time.zone.parse(at))
  end
end
