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
      at_home: house.at_home?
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
    scene = LightsConfig::SCENES.find { |s| s[:name] == params[:name] }
    return head :not_found unless scene

    scene[:devices].each do |slug, change|
      id = Lights::House.id_for(slug)
      Lights::Bridge.change(id, { on: true }.merge(change)) if id
    end
    head :accepted
  end

  private

  def change_params
    params.permit(*Lights::Bridge::CHANGE_KEYS).to_h.symbolize_keys
  end
end
