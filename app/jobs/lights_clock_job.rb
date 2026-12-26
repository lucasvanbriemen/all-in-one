# Runs every minute (config/recurring.yml): the automations that go by the clock, like a scene at sunset.
class LightsClockJob < ApplicationJob
  queue_as :default

  def perform
    Lights::Automations.tick
  end
end
