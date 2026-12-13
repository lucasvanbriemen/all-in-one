module Lights
  # The lamp bridge (matter-connector on the Pi) posts batches of state changes here:
  # { events: [{ device_id, device_type, attribute, value, snapshot, at }] }
  # No secret for now: anyone who knows this URL can post events.
  class EventsController < ActionController::API
    def create
      now = Time.current
      rows = params.require(:events).map do |event|
        {
          device_id: event[:device_id],
          device_type: event[:device_type],
          attribute_name: event[:attribute],
          value: event[:value],
          snapshot: event[:snapshot] == true,
          occurred_at: Time.zone.parse(event[:at].to_s) || now,
          created_at: now
        }
      end
      DeviceEvent.insert_all(rows) if rows.any?

      # A snapshot is the state after a bridge restart, not something that just happened.
      rows.reject { |row| row[:snapshot] }.each do |row|
        Lights::Automations.enqueue(source: :bridge, device_id: row[:device_id], attribute: row[:attribute_name], value: row[:value], at: row[:occurred_at])
      end
      head :ok
    end
  end
end
