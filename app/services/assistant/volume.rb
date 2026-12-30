module Assistant
  # How loud Jarvis talks, in decibels below his maximum: loud enough for the room you're in
  # (the last motion sensor that saw you), and no louder, for the neighbours.
  class Volume
    def self.now(house = Lights::House.new)
      room = house.last_seen_room unless house.guests?
      volume = AiConfig::VOLUMES.fetch(room, AiConfig::VOLUME_ELSEWHERE)
      Lights::Clock.within?(*AiConfig::VOLUME_EVENING, Time.current) ? volume + AiConfig::VOLUME_EVENING_CHANGE : volume
    end
  end
end
