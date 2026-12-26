# The picture on the Frame TV: the sky right now, seasonal trees, the month's music and a few stats.
# The Pi (matter-connector/frame.js) fetches it with the frame secret and screenshots it every 5 minutes;
# signed in, you can open /frame in a browser to see the same picture.
class FrameController < ApplicationController
  skip_before_action :require_login, if: :frame_request?

  def show
    @scene = Frame::Scene.new.to_h
    render layout: false
  end

  private

  def frame_request?
    secret = ENV["FRAME_SECRET"]
    given = request.headers["X-Frame-Secret"].to_s
    secret.present? && given.present? && ActiveSupport::SecurityUtils.secure_compare(given, secret)
  end
end
