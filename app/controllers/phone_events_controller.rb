class PhoneEventsController < ApplicationController
  # Sent by iOS Shortcuts automations, e.g. event=home_wifi value=true, event=charger value=true, or
  # event=carplay value={"connected": true, "lat": 51.99, "lng": 5.86}.
  # home_wifi and charger also drive LightsConfig::AUTOMATIONS.
  def create
    event = params.require(:event).to_s
    now = Time.current

    device_event = DeviceEvent.create!(
      device_id: params[:device].presence || "iphone",
      device_type: "phone",
      attribute_name: event,
      value: event_value,
      occurred_at: now,
      created_at: now
    )
    Lights::Automations.enqueue(source: :phone, device_id: device_event.device_id, attribute: event, value: device_event.value, at: now)
    head :ok
  end

  private

  # A Shortcuts "Dictionary" arrives as nested params; plain values stay as-is.
  def event_value
    value = params[:value]
    value.respond_to?(:permit!) ? value.permit!.to_h : value
  end
end
