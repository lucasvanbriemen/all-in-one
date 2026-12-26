class LightsController < ApplicationController
  rescue_from Lights::Bridge::Error do |error|
    render json: { error: error.message }, status: :bad_gateway
  end

  # Everything the Lights and Climate pages show, in one call.
  def index
    house = Lights::House.new

    render json: {
      rooms: house.rooms_json,
      scenes: LightsConfig::SCENES,
      climate: house.climate_json,
      at_home: house.at_home?,
      guests: house.guests?
    }
  end

  # POST /lights/devices/:slug { on, brightness, hex, mireds, setpoint, mode }
  def update_device
    id = Lights::House.id_for(params[:slug])
    return head :not_found unless id

    Lights::Bridge.change(id, change_params)
    head :accepted
  end

  # POST /lights/rooms/:slug { on, brightness, ... }: every light in the room.
  def update_room
    return head :not_found unless LightsConfig::ROOMS.key?(params[:slug])

    ids = Lights::House.new.light_ids(room: params[:slug])
    Lights::Bridge.change_many(ids, change_params)
    head :accepted
  end

  # POST /lights/all { on }
  def update_all
    ids = Lights::House.new.light_ids(:all)
    Lights::Bridge.change_many(ids, change_params)
    head :accepted
  end

  # POST /lights/scenes { name }
  def apply_scene
    return head :not_found unless Lights::Scenes.apply(params[:name])

    head :accepted
  end

  # POST /lights/guests { on }: guest mode, so automations stop assuming you're the only one home.
  def update_guests
    Lights::House.set_guests(ActiveModel::Type::Boolean.new.cast(params[:on]) || false)
    head :accepted
  end

  private

  def change_params
    params.permit(*Lights::Bridge::CHANGE_KEYS).to_h.symbolize_keys
  end
end
