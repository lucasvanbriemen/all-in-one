# The app's player while you're home: music on the Bluetooth speakers instead of the phone (Music::Speakers).
class MusicSpeakersController < ApplicationController
  rescue_from Music::Speakers::Error do |error|
    render json: { error: error.message }, status: :bad_gateway
  end

  # GET /music/speakers
  def show
    render json: Music::Speakers.state
  end

  # POST /music/speakers/:command
  #   play { song, queue, history, repeat, position }, pause, resume, next, previous, repeat { on }, stop
  def update
    return head :not_found unless Music::Speakers::ACTIONS.include?(params[:command])

    render json: Music::Speakers.control(params[:command], command_params, token: auth_token)
  end

  private

  # Songs come as the app has them (title, artist, image_url, ...) and go back to it the same way,
  # so they're passed on whole; only the Pi reads them.
  def command_params
    params.slice(:song, :queue, :history, :repeat, :position, :on).permit!.to_h
  end
end
