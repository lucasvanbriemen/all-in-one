# Wake-up alarms, set by asking Jarvis (the AI's alarm tools) or every week in AiConfig::DAILY_ALARMS.
class AlarmsController < ApplicationController
  rescue_from ArgumentError do |error|
    render json: { error: error.message }, status: :unprocessable_entity
  end

  def index
    Alarm.plan_daily!
    render json: upcoming
  end

  # POST /alarms { wake_at: "2026-12-13T07:30" } (Amsterdam time)
  def create
    wake_at = Alarm.parse_local(params.require(:wake_at))
    raise ArgumentError, "that time has already passed" if wake_at <= Time.current

    Alarm.find_or_create_by!(wake_at: wake_at, cancelled_at: nil, fired_at: nil)
    render json: upcoming
  end

  # Cancelling a daily alarm skips that one day: the record stays, cancelled, so it isn't made again.
  def destroy
    Alarm.upcoming.find(params[:id]).update!(cancelled_at: Time.current)
    render json: upcoming
  end

  # POST /alarms/snooze { minutes }: rings again soon (sunrise: false marks it as a snooze).
  def snooze
    minutes = params.fetch(:minutes, 9).to_i.clamp(1, 60)
    Alarm.create!(wake_at: minutes.minutes.from_now, sunrise: false)
    render json: upcoming
  end

  private

  def upcoming = Alarm.upcoming.where(wake_at: Time.current..).order(:wake_at).limit(20)
end
