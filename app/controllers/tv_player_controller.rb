require "net/http"

# The film player for the Frame TV app (tv-app/). A third-party embed only starts after someone
# presses the middle of it, and the TV app can't reach into another site's page to do that. So the
# embed is served from here with a small script added that presses the middle itself, about a second
# after the page has loaded. Frames inside the embed from PROXY_HOSTS are served from here as well,
# so the press reaches the player wherever it sits.
# Open to anyone, no login: the TV app loads it in an iframe.
class TvPlayerController < ApplicationController
  skip_before_action :require_login

  # The embed page. {imdbId} is replaced with the film's IMDb id, and {start} (optional) with the
  # resume position in seconds.
  EMBED_URL = "https://vidsrc.mov/embed/movie/{imdbId}?autoplay=1&start=0"

  # Hosts whose frames are also served from here (subdomains included). The embed's own host is
  # always in; add the host of the frame the player sits in once the real embed is known.
  PROXY_HOSTS = [ URI(EMBED_URL.gsub(/\{\w+\}/, "0")).host ].freeze

  # How long after a page has loaded the middle is pressed.
  PRESS_DELAY_MS = 1000

  USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

  # /tv/player/:imdb_id
  def show
    serve URI(EMBED_URL.sub("{imdbId}", params[:imdb_id]).sub("{start}", params[:start].to_i.to_s))
  end

  # /tv/player/frame?url=… for a frame inside the embed.
  def frame
    uri = URI(params.require(:url))
    return head :forbidden unless uri.is_a?(URI::HTTP) && proxy_host?(uri.host)

    serve uri
  rescue URI::InvalidURIError
    head :bad_request
  end

  private

  def serve(uri)
    upstream, uri = fetch(uri)
    response.headers.delete("X-Frame-Options") # Rails' own default would stop the TV app framing this
    type = upstream["Content-Type"].presence || "text/html"
    body = upstream.body.to_s.b
    body = inject(body, uri) if type.include?("html")
    send_data body, type: type, disposition: "inline", status: upstream.code.to_i
  rescue SocketError, SystemCallError, Net::OpenTimeout, Net::ReadTimeout, OpenSSL::SSL::SSLError => e
    render plain: "Couldn't load the player: #{e.message}", status: :bad_gateway
  end

  # Follows redirects, so the page's links resolve against where it really is.
  def fetch(uri, redirects = 5)
    request = Net::HTTP::Get.new(uri)
    request["User-Agent"] = USER_AGENT
    request["Accept"] = "text/html,application/xhtml+xml,*/*;q=0.8"
    request["Accept-Language"] = "en"
    request["Referer"] = "#{uri.scheme}://#{uri.host}/"
    upstream = Net::HTTP.start(uri.host, uri.port, use_ssl: uri.scheme == "https", open_timeout: 5, read_timeout: 15) do |http|
      http.request(request)
    end
    return [ upstream, uri ] unless upstream.is_a?(Net::HTTPRedirection) && upstream["Location"] && redirects.positive?

    fetch(URI.join(uri, upstream["Location"]), redirects - 1)
  end

  # <base> keeps the page's own scripts, pictures and links pointing at the real site.
  def inject(html, uri)
    tags = %(<base href="#{ERB::Util.html_escape(uri.to_s)}"><script>#{press_script}</script>).b
    if html.match?(/<head[^>]*>/i)
      html.sub(/<head[^>]*>/i) { |head| head + tags }
    elsif html.match?(/<html[^>]*>/i)
      html.sub(/<html[^>]*>/i) { |tag| tag + "<head>".b + tags + "</head>".b }
    else
      tags + html
    end
  end

  def proxy_host?(host)
    PROXY_HOSTS.any? { |allowed| host == allowed || host.end_with?(".#{allowed}") }
  end

  def press_script
    config = { frame: tv_player_frame_url(url: ""), hosts: PROXY_HOSTS, delay: PRESS_DELAY_MS }
    <<~JS.gsub("CONFIG", config.to_json.gsub("</", "<\\/"))
      (function () {
        var cfg = CONFIG;

        // The first press on these pages often opens an ad window; the TV can't close one.
        window.open = function () { return null; };

        function proxied(url) {
          var host = url.hostname;
          return cfg.hosts.some(function (h) { return host === h || host.slice(-h.length - 1) === '.' + h; });
        }

        // Frames from PROXY_HOSTS load from the TV server too, so this script runs inside them.
        function route(frame) {
          var src = frame.getAttribute('src');
          if (!src || src.indexOf(cfg.frame) === 0) return;
          var url;
          try { url = new URL(src, document.baseURI); } catch (e) { return; }
          if (!/^https?:$/.test(url.protocol) || !proxied(url)) return;
          frame.setAttribute('src', cfg.frame + encodeURIComponent(url.href));
        }

        new MutationObserver(function (records) {
          records.forEach(function (r) {
            if (r.type === 'attributes') { if (r.target.tagName === 'IFRAME') route(r.target); return; }
            r.addedNodes.forEach(function (node) {
              if (node.nodeType !== 1) return;
              if (node.tagName === 'IFRAME') route(node);
              else if (node.querySelectorAll) [].forEach.call(node.querySelectorAll('iframe'), route);
            });
          });
        }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });

        function press() {
          var x = window.innerWidth / 2, y = window.innerHeight / 2;
          var el = document.elementFromPoint(x, y);
          if (!el) return;
          if (el.tagName === 'IFRAME') {
            // A routed frame presses its own middle. Any other frame can't be reached from here.
            if (el.src.indexOf(cfg.frame) !== 0) console.log('[tv] the middle is a frame from ' + el.src + ': add its host to PROXY_HOSTS');
            return;
          }
          var opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, isPrimary: true, pointerType: 'mouse' };
          ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (type) {
            var Event = type.indexOf('pointer') === 0 && window.PointerEvent ? PointerEvent : MouseEvent;
            el.dispatchEvent(new Event(type, opts));
          });
          if (el.tagName === 'VIDEO' && el.paused) el.play();
        }

        window.addEventListener('load', function () { setTimeout(press, cfg.delay); });
      })();
    JS
  end
end
