// Screens: Home, Movies, Watchlist, Search (with the sidebar), and the
// full-screen Detail and Player on top of them.
(function () {
  var main = document.getElementById('main');
  var overlay = document.getElementById('overlay');
  var sidebar = document.getElementById('sidebar');
  var focusSink = document.getElementById('focus-sink');

  var section = 'home';
  var stack = [];          // open overlays: { type: 'detail'|'player', id, returnFocus }
  var player = null;       // { id, frame, timer }
  var HANDOFF_MS = 8000;   // how long the player keeps the remote before the app takes it back

  // ---------- helpers ----------

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function clock(seconds) {
    seconds = Math.max(0, Math.floor(seconds));
    var h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
    var mm = (h && m < 10 ? '0' : '') + m, ss = (s < 10 ? '0' : '') + s;
    return (h ? h + ':' : '') + mm + ':' + ss;
  }

  function duration(minutes) {
    var h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
    return h ? h + 'h ' + (m < 10 ? '0' : '') + m + 'm' : m + ' min';
  }

  function endsAt(minutesLeft) {
    var d = new Date(Date.now() + minutesLeft * 60000);
    var m = d.getMinutes();
    return d.getHours() + ':' + (m < 10 ? '0' : '') + m;
  }

  function greeting() {
    var h = new Date().getHours();
    if (h < 6) return 'Good night';
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }

  function minutesLeft(film, progress) {
    var total = progress && progress.duration ? progress.duration / 60 : film.runtimeMinutes;
    return Math.max(0, total - (progress ? progress.position / 60 : 0));
  }

  function poster(film, cls) {
    if (film.poster) return '<img class="' + cls + '" src="' + esc(film.poster) + '" alt="">';
    return '<div class="' + cls + ' poster-empty">' + esc(film.title) + '</div>';
  }

  function posterCard(film) {
    return '<button class="poster-card" data-focus data-open="' + esc(film.id) + '">' +
      poster(film, 'poster') +
      '<div class="poster-title">' + esc(film.title) + '</div>' +
      '<div class="poster-meta">' + esc([film.year, film.rating].filter(Boolean).join(' · ')) + '</div>' +
      '</button>';
  }

  function continueCard(film) {
    var p = Store.progress(film.id);
    var pct = p && p.duration ? Math.round(p.position / p.duration * 100) : 0;
    return '<button class="continue-card" data-focus data-open="' + esc(film.id) + '">' +
      poster(film, 'continue-poster') +
      '<div class="continue-body">' +
      '<div class="continue-title">' + esc(film.title) + '</div>' +
      '<div class="continue-meta">' + esc(duration(minutesLeft(film, p))) + ' left</div>' +
      '<div class="bar"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
      '</div></button>';
  }

  function message(text) {
    return '<p class="empty">' + esc(text) + '</p>';
  }

  function loading() {
    main.innerHTML = '<div class="loading">Loading…</div>';
  }

  function lastError() { return Omdb.lastError; }

  function keyMissing() {
    return !CONFIG.OMDB_API_KEY || CONFIG.OMDB_API_KEY === 'YOUR_OMDB_KEY';
  }

  // ---------- sidebar sections ----------

  var sections = {
    home: function () {
      var inProgress = Store.inProgress();
      var ids = inProgress.concat(CONFIG.LIBRARY.slice(0, 14)).filter(function (id, i, all) {
        return all.indexOf(id) === i;
      });
      return Omdb.films(ids).then(function (films) {
        var byId = {};
        films.forEach(function (f) { byId[f.id] = f; });
        var going = inProgress.map(function (id) { return byId[id]; }).filter(Boolean);
        var recent = CONFIG.LIBRARY.slice(0, 14).map(function (id) { return byId[id]; }).filter(Boolean);

        var html = '<h1 class="title">' + greeting() + '</h1>' +
          '<div class="subtitle">' + CONFIG.LIBRARY.length + ' films · ' + going.length + ' in progress</div>';
        if (going.length) {
          html += '<h2 class="heading">Continue watching</h2>' +
            '<div class="row">' + going.map(continueCard).join('') + '</div>';
        }
        html += '<h2 class="heading">Recently added</h2>' +
          (recent.length ? '<div class="row">' + recent.map(posterCard).join('') + '</div>'
            : message(keyMissing() ? 'Add your OMDb key in js/config.js to load the library.' : 'Couldn\u2019t load the library: ' + (lastError() || 'unknown error')));
        return html;
      });
    },

    movies: function () {
      return Omdb.films(CONFIG.LIBRARY).then(function (films) {
        films.sort(function (a, b) { return a.title.localeCompare(b.title); });
        return '<h1 class="title">Movies</h1>' +
          '<div class="subtitle">' + films.length + ' films, A to Z</div>' +
          '<div class="grid">' + films.map(posterCard).join('') + '</div>';
      });
    },

    watchlist: function () {
      return Omdb.films(Store.watchlist()).then(function (films) {
        return '<h1 class="title">Watchlist</h1>' +
          (films.length ? '<div class="grid">' + films.map(posterCard).join('') + '</div>'
            : message('Nothing here yet. Add films from their detail page.'));
      });
    },

    search: function () {
      return Promise.resolve(
        '<h1 class="title">Search</h1>' +
        '<input id="search-input" class="search-input" data-focus type="text" placeholder="Search for a film" autocomplete="off">' +
        '<div id="search-results"></div>');
    }
  };

  function showSection(name, focusMain) {
    section = name;
    Log.info('section', name);
    var t0 = Date.now();
    var buttons = sidebar.querySelectorAll('[data-section]');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('selected', buttons[i].getAttribute('data-section') === name);
    }
    loading();
    sections[name]().then(function (html) {
      if (section !== name) { Log.info('section', name, 'loaded after switching away'); return; }
      Log.info('section', name, 'rendered in', (Date.now() - t0) + 'ms');
      main.innerHTML = html;
      main.scrollTop = 0;
      if (name === 'search') wireSearch();
      if (focusMain) Nav.focusFirst('#main [data-focus]');
    }).catch(function (err) {
      Log.error('section', name, 'failed:', err);
      if (section === name) main.innerHTML = message('Something went wrong: ' + err.message);
    });
  }

  function wireSearch() {
    var input = document.getElementById('search-input');
    var results = document.getElementById('search-results');
    var run = function () {
      var text = input.value.trim();
      if (!text) return;
      input.blur();
      Log.info('search', text);
      results.innerHTML = '<div class="loading">Searching…</div>';
      Omdb.search(text).then(function (films) {
        results.innerHTML = films.length
          ? '<div class="grid">' + films.map(posterCard).join('') + '</div>'
          : message('No films found for \u201c' + text + '\u201d.');
        Nav.focusFirst('#search-results [data-focus]');
      }).catch(function (err) {
        Log.error('search failed:', err);
        results.innerHTML = message('Search failed: ' + err.message);
      });
    };
    input.addEventListener('submit-search', run);
  }

  // ---------- detail ----------

  function openDetail(id) {
    Log.info('detail open', id);
    stack.push({ type: 'detail', id: id, returnFocus: document.activeElement });
    renderDetail(id);
  }

  function renderDetail(id, focusSelector) {
    document.body.classList.add('has-overlay');
    overlay.innerHTML = '<div class="loading">Loading…</div>';
    Omdb.film(id).then(function (film) {
      var p = Store.progress(id);
      var left = minutesLeft(film, p);
      var pct = p && p.duration ? Math.round(p.position / p.duration * 100) : 0;
      var saved = Store.inWatchlist(id);
      var third = film.metascore
        ? '<div class="stat-value">' + esc(film.metascore) + '</div><div class="stat-label">Metascore</div>'
        : '<div class="stat-value">' + esc(film.year) + '</div><div class="stat-label">' + esc(film.language.split(',')[0] || 'Released') + '</div>';

      overlay.innerHTML =
        '<div class="detail">' +
          poster(film, 'detail-poster') +
          '<div class="detail-body">' +
            '<h1 class="detail-title">' + esc(film.title) + '</h1>' +
            '<div class="detail-meta">' + esc([film.year, film.genre, film.rated].filter(Boolean).join(' · ')) + '</div>' +
            '<p class="detail-plot">' + esc(film.plot) + '</p>' +
            '<div class="stats">' +
              '<div class="stat"><div class="stat-value">' + esc(film.rating || '–') + '</div><div class="stat-label">IMDb' + (film.votes ? ' · ' + esc(film.votes) + ' votes' : '') + '</div></div>' +
              '<div class="stat"><div class="stat-value">' + esc(film.runtimeMinutes ? duration(film.runtimeMinutes) : '–') + '</div><div class="stat-label">Ends at ' + endsAt(left) + '</div></div>' +
              '<div class="stat">' + third + '</div>' +
            '</div>' +
            '<div class="actions">' +
              (p
                ? '<button class="pill pill-primary" data-focus data-play="resume">' + playIcon() + 'Resume from ' + clock(p.position) + '</button>' +
                  '<button class="pill" data-focus data-play="start">Start over</button>'
                : '<button class="pill pill-primary" data-focus data-play="start">' + playIcon() + 'Play</button>') +
              '<button class="pill pill-icon' + (saved ? ' active' : '') + '" data-focus data-watchlist aria-label="' + (saved ? 'Remove from watchlist' : 'Add to watchlist') + '">' + bookmarkIcon(saved) + '</button>' +
            '</div>' +
            (p ? '<div class="detail-progress"><div class="bar bar-short"><div class="bar-fill" style="width:' + pct + '%"></div></div>' + esc(duration(left)) + ' left</div>' : '') +
          '</div>' +
        '</div>';
      Nav.focusFirst(focusSelector || '#overlay [data-play]');
    }).catch(function (err) {
      Log.error('detail', id, 'failed:', err);
      overlay.innerHTML = '<div class="detail">' + message('Couldn\u2019t load this film.') + '</div>';
    });
  }

  function playIcon() {
    return '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg>';
  }

  function bookmarkIcon(filled) {
    return '<svg width="28" height="28" viewBox="0 0 24 24" fill="' + (filled ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>';
  }

  // ---------- player ----------

  function openPlayer(id, start) {
    var url = CONFIG.PLAYER_URL
      .replace('{imdbId}', encodeURIComponent(id))
      .replace('{start}', String(Math.floor(start || 0)));
    Log.info('player open', id, 'start', Math.floor(start || 0), url);
    stack.push({ type: 'player', id: id, returnFocus: document.activeElement });
    document.body.classList.add('playing');

    var frame = document.createElement('iframe');
    frame.className = 'player';
    frame.src = url;
    frame.setAttribute('tabindex', '-1');
    frame.setAttribute('allow', 'autoplay; fullscreen; encrypted-media');
    frame.addEventListener('load', function () {
      Log.info('player frame loaded');
      send({ type: 'init', imdbId: id, start: Math.floor(start || 0) });
      giveRemoteToPlayer();
    });
    document.getElementById('player-layer').appendChild(frame);
    player = { id: id, frame: frame, timer: null };
    focusSink.focus();
  }

  function closePlayer() {
    if (!player) return;
    Log.info('player close', player.id);
    clearTimeout(player.timer);
    player.frame.parentNode.removeChild(player.frame);
    player = null;
    hint.classList.remove('show');
    document.body.classList.remove('playing');
  }

  // While the player page has focus the TV sends every key to it, Back
  // included, and this app hears nothing. So the player gets the remote for
  // a while, then the app takes it back: Back then closes the player and any
  // other key hands the remote to the player again.
  var hint = document.getElementById('player-hint');
  var hintTimer = null;

  function giveRemoteToPlayer() {
    if (!player) return;
    Log.info('remote -> player for', HANDOFF_MS + 'ms');
    hint.classList.remove('show');
    player.frame.focus();
    clearTimeout(player.timer);
    player.timer = setTimeout(takeRemoteBack, HANDOFF_MS);
  }

  function takeRemoteBack() {
    if (!player) return;
    Log.info('remote -> app');
    focusSink.focus();
    hint.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { hint.classList.remove('show'); }, 4000);
  }

  function send(msg) {
    if (player && player.frame.contentWindow) player.frame.contentWindow.postMessage(msg, '*');
  }

  // Messages from the player page (see README for the contract).
  window.addEventListener('message', function (e) {
    if (!player || e.source !== player.frame.contentWindow) return;
    var msg = e.data || {};
    if (msg.type !== 'progress') Log.info('from player:', msg);
    if (msg.type === 'progress' && typeof msg.position === 'number') {
      Store.saveProgress(player.id, msg.position, msg.duration || 0);
    }
    if (msg.type === 'ended' || msg.type === 'close') back();
  });

  // ---------- navigation ----------

  function back() {
    var top = stack.pop();
    Log.info('back', top ? 'from ' + top.type : 'at section ' + section);
    if (!top) {
      if (section !== 'home') { showSection('home', true); return; }
      Nav.exit();
      return;
    }
    if (top.type === 'player') {
      closePlayer();
      renderDetail(top.id); // progress changed: refresh resume button
      return;
    }
    // closing detail
    overlay.innerHTML = '';
    document.body.classList.remove('has-overlay');
    if (section === 'home' || section === 'watchlist') {
      showSection(section, false);
      setTimeout(function () { Nav.focusFirst('[data-open="' + top.id + '"]'); }, 50);
    } else if (top.returnFocus && document.body.contains(top.returnFocus)) {
      Nav.focus(top.returnFocus);
    }
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-section],[data-open],[data-play],[data-watchlist]') : null;
    if (!t) return;
    if (t.hasAttribute('data-section')) showSection(t.getAttribute('data-section'), t.getAttribute('data-section') === 'search');
    else if (t.hasAttribute('data-open')) openDetail(t.getAttribute('data-open'));
    else if (t.hasAttribute('data-play')) {
      var id = stack[stack.length - 1].id;
      var p = Store.progress(id);
      openPlayer(id, t.getAttribute('data-play') === 'resume' && p ? p.position : 0);
    } else if (t.hasAttribute('data-watchlist')) {
      Log.info('watchlist', stack[stack.length - 1].id, Store.toggleWatchlist(stack[stack.length - 1].id) ? 'added' : 'removed');
      renderDetail(stack[stack.length - 1].id, '#overlay [data-watchlist]');
    }
  });

  Nav.init({
    back: back,
    // The app only hears keys while it holds the remote (see above): Back
    // closes the player, anything else hands the remote back to it.
    intercept: function (action) {
      if (!player) return false;
      if (action === 'back') { back(); return true; }
      send({ type: 'key', key: action });
      giveRemoteToPlayer();
      return true;
    },
    media: function (action) {
      if (!player) return;
      send({ type: 'key', key: action });
      giveRemoteToPlayer();
    }
  });

  showSection('home', true);
})();
