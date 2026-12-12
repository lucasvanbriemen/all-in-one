require "net/http"

module Lights
  # The only way Rails reaches devices: the matter-connector on the Pi, over ZeroTier.
  class Bridge
    BASE_URL = "http://10.167.192.213:4003/" # ZeroTier IP to the raspberry pi running the lights bridge

    # What a change may contain; the bridge answers 422 for something a device can't do.
    CHANGE_KEYS = %i[on brightness hex mireds setpoint mode].freeze

    class Error < StandardError; end

    def self.change(id, changes)
      post("devices/#{id}", changes.to_h.symbolize_keys.slice(*CHANGE_KEYS))
    end

    def self.change_many(ids, changes)
      return if ids.empty?

      post("devices", changes.to_h.symbolize_keys.slice(*CHANGE_KEYS).merge(ids: ids))
    end

    def self.post(path, body)
      uri = URI.join(BASE_URL, path)
      request = Net::HTTP::Post.new(uri.path, { "Content-Type" => "application/json" })
      request.body = body.to_json

      response = Net::HTTP.start(uri.host, uri.port, open_timeout: 2, read_timeout: 4) { |http| http.request(request) }
      raise Error, "bridge answered #{response.code}: #{response.body}" unless response.is_a?(Net::HTTPSuccess)

      response
    rescue SystemCallError, Net::OpenTimeout, Net::ReadTimeout, SocketError => error
      raise Error, "bridge unreachable: #{error.message}"
    end
  end
end
