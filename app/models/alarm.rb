class Alarm < ApplicationRecord
  # The old "alarms" table belongs to an earlier alarm feature (left untouched, with its data).
  self.table_name = "wake_alarms"

  scope :upcoming, -> { where(fired_at: nil, cancelled_at: nil) }

  validates :wake_at, presence: true

  def self.zone = ActiveSupport::TimeZone[LightsConfig::TIME_ZONE]

  # Makes sure today's and tomorrow's daily alarms (AiConfig::DAILY_ALARMS) exist, so they
  # show up in the list and can be cancelled one day at a time like any other alarm.
  def self.plan_daily!(now = Time.current)
    today = now.in_time_zone(zone).to_date
    [ today, today + 1 ].each do |date|
      time = AiConfig::DAILY_ALARMS[date.strftime("%a").downcase.to_sym]
      next unless time

      hours, minutes = time.split(":").map(&:to_i)
      wake_at = zone.local(date.year, date.month, date.day, hours, minutes)
      next if wake_at < now

      find_or_create_by!(wake_at: wake_at, daily: true)
    end
  end

  # "2026-12-13T07:30" is read as Amsterdam time.
  def self.parse_local(text)
    zone.parse(text.to_s) || raise(ArgumentError, "can't read #{text.inspect} as a time")
  end

  def as_json(*)
    { id: id, wake_at: wake_at.in_time_zone(self.class.zone).iso8601, daily: daily }
  end
end
