module Lights
  # Applies a LightsConfig::SCENES entry: each of its lights on with its settings,
  # or off where the scene says on: false. Used by the app and by automations.
  module Scenes
    module_function

    def find(name) = LightsConfig::SCENES.find { |scene| scene[:name] == name.to_s }

    # False for an unknown name.
    def apply(name)
      scene = find(name) or return false

      scene[:devices].each do |slug, change|
        id = House.id_for(slug)
        Bridge.change(id, { on: true }.merge(change)) if id
      end
      true
    end
  end
end
