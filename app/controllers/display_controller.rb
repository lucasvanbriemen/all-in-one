# The 7" screen on the Pi in the living room (1024×600, no touch): the clock, what's playing, the house.
# Open to anyone, no login, like /frame: Chromium on the Pi shows it full screen.
class DisplayController < ApplicationController
  skip_before_action :require_login

  def show
    render layout: false
  end

  # GET /display/status: polled by the page every few seconds.
  def status
    render json: Display::Status.new.to_h
  end
end
