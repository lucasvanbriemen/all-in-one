// Everything the app remembers lives in localStorage on the TV.
var Store = (function () {
  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      Log.warn('store: bad value for', key, e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { Log.warn('store: could not write', key, e); } // storage full: not worth crashing over
  }

  return {
    // OMDb answers, keyed by request.
    cached: function (key) {
      var entry = read('cache:' + key, null);
      if (!entry) return null;
      var maxAge = CONFIG.CACHE_DAYS * 24 * 60 * 60 * 1000;
      return Date.now() - entry.at < maxAge ? entry.value : null;
    },
    cache: function (key, value) {
      write('cache:' + key, { at: Date.now(), value: value });
    },

    watchlist: function () { return read('watchlist', []); },
    inWatchlist: function (id) { return this.watchlist().indexOf(id) !== -1; },
    toggleWatchlist: function (id) {
      var list = this.watchlist();
      var i = list.indexOf(id);
      if (i === -1) list.unshift(id); else list.splice(i, 1);
      write('watchlist', list);
      return i === -1;
    },

    // Playback positions, reported by the player page (see README).
    // { tt123: { position: seconds, duration: seconds, at: timestamp } }
    progress: function (id) { return read('progress', {})[id] || null; },
    saveProgress: function (id, position, duration) {
      var all = read('progress', {});
      var finished = duration > 0 && position / duration > 0.95;
      if (finished) delete all[id];
      else all[id] = { position: position, duration: duration, at: Date.now() };
      write('progress', all);
    },
    inProgress: function () {
      var all = read('progress', {});
      return Object.keys(all)
        .sort(function (a, b) { return all[b].at - all[a].at; });
    }
  };
})();
