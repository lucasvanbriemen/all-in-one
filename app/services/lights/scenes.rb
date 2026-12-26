module Lights
  # Applies a LightsConfig::SCENES entry: each of its lights on with its settings,
  # or off where the scene says on: false. Used by the app and by automations.
  module Scenes
    module_function

    def find(name) = LightsConfig::SCENES.find { |scene| scene[:name] == name.to_s }

    # False for an unknown name. except: slugs to leave alone (a rule that only covers part of the scene).
    def apply(name, except: [])
      scene = find(name) or return false

      scene[:devices].except(*Array(except)).each do |slug, change|
        id = House.id_for(slug)
        Bridge.change(id, { on: true }.merge(change)) if id
      end
      true
    end
  end
end
