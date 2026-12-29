# Flashes the bedroom lights when an alarm goes off, so sleeping on is hard; they stay on afterwards.
# Its own job, because it takes a minute (AiConfig::FLASH_FOR) and Jarvis talks at the same time.
class AlarmFlashJob < ApplicationJob
  queue_as :default

  def perform
    ids = Lights::House.new.light_ids(room: AiConfig::WAKE_ROOM)
    (AiConfig::FLASH_FOR / AiConfig::FLASH_EVERY).to_i.times do |turn|
      switch(ids, turn.odd?) # they're on when this starts, so off comes first and on last
      pause
    end
    # Once more, in case a lamp missed the last one.
    switch(ids, true)
  end

  private

  # One missed flash doesn't matter; keep going.
  def switch(ids, on)
    Lights::Bridge.change_many(ids, on: on)
  rescue Lights::Bridge::Error => error
    Rails.logger.warn("[alarm] flash failed: #{error.message}")
  end

  def pause = sleep(AiConfig::FLASH_EVERY)
end
