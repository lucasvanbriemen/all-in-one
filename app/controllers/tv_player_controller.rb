require "net/http"

class TvPlayerController < ApplicationController
  skip_before_action :require_login

  # Try these in order. First one that actually has the movie wins.
  MIRRORS = [
    "https://vidsrc.sh/embed/movie/{imdbId}?autoplay=1&start={start}",
    "https://vidsrc.me/embed/movie/{imdbId}?autoplay=1&start={start}",
    "https://vidsrc.xyz/embed/movie/{imdbId}?autoplay=1&start={start}",
    "https://vidsrc.net/embed/movie/{imdbId}?autoplay=1&start={start}",
    # vidsrc.to often returns a broken nested iframe — keep last or remove
    "https://vidsrc.to/embed/movie/{imdbId}?autoplay=1&start={start}",
    "https://vidsrc.mov/embed/movie/{imdbId}?autoplay=1&start={start}"
  ].freeze

  # Hosts we are allowed to proxy frames for.
  # Add more when the console logs "[tv] the middle is a frame from ..."
  PROXY_HOSTS = %w[
    vidsrc.sh
    vidsrc.me
    vidsrc.xyz
    vidsrc.net
    vidsrc.to
    vidsrc.mov
    stellarconductornexus.com
  ].freeze

  PRESS_DELAY_MS = 1500

  USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

  UNAVAILABLE_PATTERNS = [
    /this media is unavailable/i,
    /media is unavailable at the moment/i,
    /not available at the moment/i,
    /no sources available/i,
    /video unavailable/i
  ].freeze

  # /tv/player/:imdb_id
  def show
    imdb_id = params[:imdb_id]
    start   = params[:start].to_i

    last_error = nil

    MIRRORS.each do |template|
      uri = URI(template.sub("{imdbId}", imdb_id).sub("{start}", start.to_s))

      begin
        upstream, final_uri = fetch(uri)
        body = upstream.body.to_s.b
        type = upstream["Content-Type"].presence || "text/html"

        # Skip this mirror if it looks like a dead/unavailable page
        if type.include?("html") && unavailable?(body)
          next
        end

        # Success — inject the auto-click script and return
        response.headers.delete("X-Frame-Options")
        body = inject(body, final_uri) if type.include?("html")
        return send_data body, type: type, disposition: "inline", status: upstream.code.to_i

      rescue SocketError, SystemCallError, Net::OpenTimeout, Net::ReadTimeout, OpenSSL::SSL::SSLError => e
        last_error = e
        next
      end
    end

    # Every mirror failed
    message = last_error ? "Couldn't load the player: #{last_error.message}" : "No working source found for this title."
    render plain: message, status: :bad_gateway
  end

  # /tv/player/frame?url=…
  def frame
    uri = URI(params.require(:url))
    return head :forbidden unless uri.is_a?(URI::HTTP) && proxy_host?(uri.host)

    # Reject broken / empty movie paths (e.g. /embed/movie//)
    if uri.path.match?(%r{/embed/movie/*$}i) || uri.path.match?(%r{/embed/movie/+/?$}i)
      return render plain: "Invalid player frame", status: :bad_request
    end

    serve_single(uri)
  rescue URI::InvalidURIError
    head :bad_request
  end

  def inject(html, uri)
    # IMPORTANT: base must be origin only, not the full movie URL
    base = "#{uri.scheme}://#{uri.host}/"
    tags = %(<base href="#{ERB::Util.html_escape(base)}"><script>#{press_script}</script>).b

    if html.match?(/<head[^>]*>/i)
      html.sub(/<head[^>]*>/i) { |head| head + tags }
    elsif html.match?(/<html[^>]*>/i)
      html.sub(/<html[^>]*>/i) { |tag| tag + "<head>".b + tags + "</head>".b }
    else
      tags + html
    end
  end

  private

  def serve_single(uri)
    upstream, final_uri = fetch(uri)
    response.headers.delete("X-Frame-Options")
    type = upstream["Content-Type"].presence || "text/html"
    body = upstream.body.to_s.b
    body = inject(body, final_uri) if type.include?("html")
    send_data body, type: type, disposition: "inline", status: upstream.code.to_i
  rescue SocketError, SystemCallError, Net::OpenTimeout, Net::ReadTimeout, OpenSSL::SSL::SSLError => e
    render plain: "Couldn't load the player: #{e.message}", status: :bad_gateway
  end

  def unavailable?(html)
    text = html.force_encoding("UTF-8").encode("UTF-8", invalid: :replace, undef: :replace)

    return true if UNAVAILABLE_PATTERNS.any? { |pat| text.match?(pat) }

    # vidsrc.to (and similar) sometimes embed a broken empty-ID frame
    return true if text.match?(%r{embed/movie//+}i)
    return true if text.match?(%r{src=["']https?://[^"']+/embed/movie/*["']}i)

    false
  end

  def fetch(uri, redirects = 5)
    request = Net::HTTP::Get.new(uri)
    request["User-Agent"] = USER_AGENT
    request["Accept"] = "text/html,application/xhtml+xml,*/*;q=0.8"
    request["Accept-Language"] = "en"
    request["Referer"] = "#{uri.scheme}://#{uri.host}/"

    upstream = Net::HTTP.start(
      uri.host,
      uri.port,
      use_ssl: uri.scheme == "https",
      open_timeout: 6,
      read_timeout: 12,
      verify_mode: OpenSSL::SSL::VERIFY_NONE   # <-- add this
    ) do |http|
      http.request(request)
    end

    return [ upstream, uri ] unless upstream.is_a?(Net::HTTPRedirection) && upstream["Location"] && redirects.positive?

    fetch(URI.join(uri, upstream["Location"]), redirects - 1)
  end

  def inject(html, uri)
    base = "#{uri.scheme}://#{uri.host}/"   # origin only
    tags = %(<base href="#{ERB::Util.html_escape(base)}"><script>#{press_script}</script>).b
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
    config = {
      frame: tv_player_frame_url(url: ""),
      hosts: PROXY_HOSTS,
      delay: PRESS_DELAY_MS
    }

    <<~JS.gsub("CONFIG", config.to_json.gsub("</", "<\\/"))
      (function () {
        var cfg = CONFIG;

        window.open = function () { return null; };

        function proxied(url) {
          var host = url.hostname;
          return cfg.hosts.some(function (h) {
            return host === h || host.slice(-h.length - 1) === '.' + h;
          });
        }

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
            if (r.type === 'attributes') {
              if (r.target.tagName === 'IFRAME') route(r.target);
              return;
            }
            r.addedNodes.forEach(function (node) {
              if (node.nodeType !== 1) return;
              if (node.tagName === 'IFRAME') route(node);
              else if (node.querySelectorAll) [].forEach.call(node.querySelectorAll('iframe'), route);
            });
          });
        }).observe(document.documentElement, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['src']
        });

        function press() {
          var x = window.innerWidth / 2, y = window.innerHeight / 2;
          var el = document.elementFromPoint(x, y);
          if (!el) return;

          if (el.tagName === 'IFRAME') {
            if (el.src.indexOf(cfg.frame) !== 0) {
              console.log('[tv] the middle is a frame from ' + el.src + ': add its host to PROXY_HOSTS');
            }
            return;
          }

          var opts = {
            bubbles: true, cancelable: true, view: window,
            clientX: x, clientY: y, button: 0, isPrimary: true, pointerType: 'mouse'
          };

          ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (type) {
            var Event = type.indexOf('pointer') === 0 && window.PointerEvent ? PointerEvent : MouseEvent;
            el.dispatchEvent(new Event(type, opts));
          });

          if (el.tagName === 'VIDEO' && el.paused) el.play();
        }

        window.addEventListener('load', function () {
          setTimeout(press, cfg.delay);
        });
      })();
    JS
  end
end
