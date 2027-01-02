# The end of an open-window pause: the heating goes back to where it was. See Lights::OpenWindow.
class LightsOpenWindowJob < ApplicationJob
  def perform
    Lights::OpenWindow.resume
  end
end
