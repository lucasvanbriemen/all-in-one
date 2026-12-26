require "net/http"
require "json"

class TvPlayerController < ApplicationController
  skip_before_action :require_login

  # ─── EDIT THESE (or set ENV) ───────────────────────────────────────────
  # Primary embed host — change this when vidsrc moves domains.
  EMBED_HOST = ENV.fetch("VIDSRC_EMBED_HOST", "vidsrc.sh")

  # Optional fallbacks (tried in order if primary fails).
  FALLBACK_HOSTS = ENV.fetch("VIDSRC_FALLBACK_HOSTS", "vidsrc.mov,vidsrc.me")
                       .split(",").map(&:strip).reject(&:empty?).freeze

  # Nested player frames we proxy so auto-press can run inside them too.
  PROXY_HOSTS = ENV.fetch(
    "VIDSRC_PROXY_HOSTS",
    "vidsrc.sh,vidsrc.me,vidsrc.mov,stellarconductornexus.com"
  ).split(",").map(&:strip).reject(&:empty!).freeze

  # How long to wait before first auto-press, then retry interval / count.
  PRESS_DELAY_MS   = Integer(ENV.fetch("VIDSRC_PRESS_DELAY_MS", "1200"))
  PRESS_RETRY_MS   = Integer(ENV.fetch("VIDSRC_PRESS_RETRY_MS", "800"))
  PRESS_MAX_TRIES  = Integer(ENV.fetch("VIDSRC_PRESS_MAX_TRIES", "12"))

  USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) " \
               "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

  UNAVAILABLE_PATTERNS = [
    /this media is unavailable/i,
    /media is unavailable at the moment/i,
    /not available at the moment/i,
    /no sources available/i,
    /video unavailable/i,
    /router\.parklogic\.com/i,
    /headlinelogic\.com/i,
    /parklogic/i
  ].freeze
  # ───────────────────────────────────────────────────────────────────────

  # /tv/player/:imdb_id
  def show
    imdb_id = params[:imdb_id].to_s
    start   = params[:start].to_i

    last_error = nil

    mirror_hosts.each do |host|
      uri = URI("https://#{host}/embed/movie/#{imdb_id}?autoplay=1&start=#{start}")
      begin
        Rails.logger.info("[tv] trying #{uri}")
        upstream, final_uri = fetch(uri)
        body = upstream.body.to_s.b
        type = upstream["Content-Type"].presence || "text/html"

        if type.include?("html") && unavailable?(body)
          Rails.logger.info("[tv] skip #{host}: unavailable content")
          next
        end

        Rails.logger.info("[tv] WIN #{final_uri}")
        response.headers.delete("X-Frame-Options")
        body = inject(body, final_uri) if type.include?("html")
        return send_data body, type: type, disposition: "inline", status: upstream.code.to_i
      rescue SocketError, SystemCallError, Net::OpenTimeout, Net::ReadTimeout, OpenSSL::SSL::SSLError => e
        Rails.logger.warn("[tv] fail #{host}: #{e.class}: #{e.message}")
        last_error = e
        next
      end
    end

    message = last_error ? "Couldn't load the player: #{last_error.message}" : "No working source found for this title."
    render plain: message, status: :bad_gateway
  end

  # /tv/player/frame?url=…
  def frame
    uri = URI(params.require(:url))
    return head :forbidden unless uri.is_a?(URI::HTTP) && proxy_host?(uri.host)

    if uri.path.match?(%r{/embed/movie/*$}i) || uri.path.match?(%r{/embed/movie/+/?$}i)
      return render plain: "Invalid player frame", status: :bad_request
    end

    serve_single(uri)
  rescue URI::InvalidURIError
    head :bad_request
  end

  private

  def mirror_hosts
    ([ EMBED_HOST ] + FALLBACK_HOSTS).map(&:downcase).uniq
  end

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
    return true if text.match?(%r{embed/movie//+}i)
    return true if text.match?(%r{src=["']https?://[^"']+/embed/movie/*["']}i)
    false
  end

  def fetch(uri, redirects = 5)
    request = Net::HTTP::Get.new(uri)
    request["User-Agent"]      = USER_AGENT
    request["Accept"]          = "text/html,application/xhtml+xml,*/*;q=0.8"
    request["Accept-Language"] = "en"
    request["Referer"]         = "#{uri.scheme}://#{uri.host}/"

    upstream = Net::HTTP.start(
      uri.host,
      uri.port,
      use_ssl: uri.scheme == "https",
      open_timeout: 8,
      read_timeout: 15,
      verify_mode: OpenSSL::SSL::VERIFY_NONE
    ) { |http| http.request(request) }

    return [ upstream, uri ] unless upstream.is_a?(Net::HTTPRedirection) && upstream["Location"] && redirects.positive?

    fetch(URI.join(uri, upstream["Location"]), redirects - 1)
  end

  def inject(html, uri)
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

  def proxy_host?(host)
    return false if host.blank?
    PROXY_HOSTS.any? { |allowed| host == allowed || host.end_with?(".#{allowed}") }
  end

  def press_script
    config = {
      frame:    tv_player_frame_url(url: ""),
      hosts:    PROXY_HOSTS,
      delay:    PRESS_DELAY_MS,
      retryMs:  PRESS_RETRY_MS,
      maxTries: PRESS_MAX_TRIES
    }

    <<~JS.gsub("CONFIG", config.to_json.gsub("</", "<\\/"))
      (function () {
        var cfg = CONFIG;
        var tries = 0;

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

        // Route any iframes already in the page
        [].forEach.call(document.querySelectorAll('iframe'), route);

        function fireClick(el) {
          if (!el) return;
          var x = window.innerWidth / 2, y = window.innerHeight / 2;
          var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
          if (r && r.width && r.height) {
            x = r.left + r.width / 2;
            y = r.top + r.height / 2;
          }
          var opts = {
            bubbles: true, cancelable: true, view: window,
            clientX: x, clientY: y, button: 0, buttons: 1,
            isPrimary: true, pointerType: 'mouse'
          };
          ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (type) {
            var Ev = (type.indexOf('pointer') === 0 && window.PointerEvent) ? PointerEvent : MouseEvent;
            try { el.dispatchEvent(new Ev(type, opts)); } catch (e) {}
          });
        }

        function tryPlayVideo(v) {
          if (!v || v.tagName !== 'VIDEO') return false;
          try {
            v.muted = true;
            v.playsInline = true;
            v.setAttribute('playsinline', '');
            v.setAttribute('muted', '');
            var p = v.play();
            if (p && p.then) p.catch(function () {});
            return true;
          } catch (e) {
            return false;
          }
        }

        function findPlayControl() {
          var selectors = [
            'button[aria-label*="play" i]',
            'button[title*="play" i]',
            '[class*="play" i][role="button"]',
            '.vjs-big-play-button',
            '.ytp-large-play-button',
            'button.play',
            '.play-button',
            '[data-play]'
          ];
          for (var i = 0; i < selectors.length; i++) {
            var el = document.querySelector(selectors[i]);
            if (el) return el;
          }
          // largest visible button-like node near center
          var nodes = document.querySelectorAll('button, [role="button"], .play, [class*="Play"]');
          var best = null, bestArea = 0;
          for (var j = 0; j < nodes.length; j++) {
            var n = nodes[j];
            var b = n.getBoundingClientRect();
            if (b.width < 20 || b.height < 20) continue;
            var area = b.width * b.height;
            if (area > bestArea) { bestArea = area; best = n; }
          }
          return best;
        }

        function pressOnce() {
          tries += 1;

          // 1) real <video> elements
          var videos = document.querySelectorAll('video');
          for (var i = 0; i < videos.length; i++) {
            if (tryPlayVideo(videos[i])) return true;
          }

          // 2) explicit play UI
          var playBtn = findPlayControl();
          if (playBtn) {
            fireClick(playBtn);
            return true;
          }

          // 3) center click (what worked on desktop)
          var x = window.innerWidth / 2, y = window.innerHeight / 2;
          var el = document.elementFromPoint(x, y);
          if (el) {
            if (el.tagName === 'IFRAME') {
              if (el.src.indexOf(cfg.frame) !== 0) {
                console.log('[tv] middle is frame from ' + el.src + ' — add host to VIDSRC_PROXY_HOSTS');
              }
              // still click the iframe element; inner script (if proxied) does the real work
              fireClick(el);
              return false;
            }
            fireClick(el);
            if (el.tagName === 'VIDEO') tryPlayVideo(el);
            return true;
          }

          // 4) synthetic OK / Enter for TV remotes that only send keys
          try {
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
            document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
          } catch (e) {}

          return false;
        }

        function loop() {
          pressOnce();
          if (tries < cfg.maxTries) {
            setTimeout(loop, cfg.retryMs);
          }
        }

        function start() {
          setTimeout(loop, cfg.delay);
        }

        if (document.readyState === 'complete') start();
        else window.addEventListener('load', start);

        // Also react when a video node appears later
        new MutationObserver(function () {
          var v = document.querySelector('video');
          if (v) tryPlayVideo(v);
        }).observe(document.documentElement, { childList: true, subtree: true });
      })();
    JS
  end
end
