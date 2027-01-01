require "digest"

module Portuguese
  # The lessons, read from config/portuguese/units/*.yml. Every phrase becomes a card, keyed by its unit and text,
  # so fixing a typo in a phrase starts that one phrase afresh and nothing else.
  module Course
    module_function

    # Tests point this at a small course of their own.
    def path = @path || PortugueseConfig::UNITS_PATH

    def path=(value)
      @path = value && Pathname(value)
      @units = nil
    end

    def units
      files = Dir[path.join("*.yml")].sort
      stamp = files.map { |file| [ file, File.mtime(file) ] }
      return @units if @units && @stamp == stamp

      @stamp = stamp
      @units = files.map { |file| load_unit(file) }.sort_by { |unit| unit["number"] }
    end

    def unit(number) = units.find { |unit| unit["number"] == number.to_i }

    def cards = units.flat_map { |unit| unit["phrases"] }

    def card(key) = cards.find { |card| card["key"] == key }

    def key_for(number, text) = "u#{number}-#{Digest::SHA1.hexdigest(text.strip)[0, 10]}"

    def load_unit(file)
      unit = YAML.load_file(file)
      unit["phrases"] = Array(unit["phrases"]).map.with_index do |phrase, index|
        phrase.merge("key" => key_for(unit["number"], phrase["pt"]), "unit" => unit["number"], "position" => index)
      end
      unit
    end
  end
end
