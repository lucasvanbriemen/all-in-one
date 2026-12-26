# The picture on the Frame TV: the sky right now, seasonal trees, the month's music and a few stats.
# Open to anyone, no login: the Pi (matter-connector/frame.js) fetches it and screenshots it every 5 minutes.
class FrameController < ApplicationController
  skip_before_action :require_login

  def show
    @scene = Frame::Scene.new.to_h
    render layout: false
  end
end
