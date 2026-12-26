// Remote control: arrow keys move focus to the nearest focusable element in
// that direction, OK clicks it, Back goes back.
var Nav = (function () {
  var KEYS = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down',
    13: 'enter', 65376: 'enter',                 // 65376: Done on the TV keyboard
    10009: 'back', 27: 'back', 65385: 'back',    // 10009: remote Back, 65385: keyboard Cancel
    10252: 'playpause', 415: 'play', 19: 'pause', 413: 'stop',
    417: 'forward', 412: 'rewind'
  };
  var MEDIA_KEYS = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind', 'ColorF0Red'];

  var handlers = {};   // set by the app: back, media
  var root = document.body;

  function focusables() {
    var all = root.querySelectorAll('[data-focus]');
    var visible = [];
    for (var i = 0; i < all.length; i++) {
      var r = all[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) visible.push(all[i]);
    }
    return visible;
  }

  // A short name for an element, for the log.
  function describe(el) {
    if (!el || el === document.body) return 'none';
    var attrs = ['data-section', 'data-open', 'data-play', 'data-watchlist'];
    for (var i = 0; i < attrs.length; i++) {
      if (el.hasAttribute && el.hasAttribute(attrs[i])) return attrs[i] + '=' + (el.getAttribute(attrs[i]) || 'on');
    }
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : el.className ? '.' + String(el.className).split(' ')[0] : '');
  }

  function current() {
    var el = document.activeElement;
    return el && el.hasAttribute && el.hasAttribute('data-focus') ? el : null;
  }

  function focus(el) {
    if (!el) return;
    el.focus({ preventScroll: true });
    reveal(el);
  }

  // Scroll a row sideways, or the page up and down, so the focused item shows.
  function reveal(el) {
    var row = el.closest('.row');
    if (row) {
      var rr = row.getBoundingClientRect();
      var er = el.getBoundingClientRect();
      if (er.right > rr.right - 48) row.scrollLeft += er.right - rr.right + 96;
      if (er.left < rr.left) row.scrollLeft -= rr.left - er.left + 96;
    }
    var page = el.closest('.scroll');
    if (page) {
      var pr = page.getBoundingClientRect();
      var r = el.getBoundingClientRect();
      if (r.bottom > pr.bottom - 64) page.scrollTop += r.bottom - pr.bottom + 120;
      if (r.top < pr.top + 64) page.scrollTop -= pr.top - r.top + 120;
    }
  }

  function move(dir) {
    var from = current();
    var items = focusables();
    if (!from) { focus(items[0]); return; }

    var a = from.getBoundingClientRect();
    var ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var best = null, bestScore = Infinity;

    items.forEach(function (el) {
      if (el === from) return;
      var b = el.getBoundingClientRect();
      var bx = b.left + b.width / 2, by = b.top + b.height / 2;
      var main, side;
      if (dir === 'left')  { main = a.left - b.right;  side = Math.abs(ay - by); }
      if (dir === 'right') { main = b.left - a.right;  side = Math.abs(ay - by); }
      if (dir === 'up')    { main = a.top - b.bottom;  side = Math.abs(ax - bx); }
      if (dir === 'down')  { main = b.top - a.bottom;  side = Math.abs(ax - bx); }
      if (main < -8) return; // not in that direction
      // Up and down: prefer staying in the same column over the closest row.
      var score = (dir === 'up' || dir === 'down') ? main * 2 + side : main + side * 3;
      if (score < bestScore) { bestScore = score; best = el; }
    });

    if (best) focus(best);
    else Log.info('nothing', dir, 'of', describe(from));
  }

  function onKey(e) {
    var action = KEYS[e.keyCode];
    if (!action) return;
    Log.info('key', action, '(' + e.keyCode + ')', 'focus:', describe(document.activeElement));

    var typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (typing && (action === 'left' || action === 'right')) return; // move the text cursor
    if (typing && e.keyCode === 8) return;

    if (handlers.media && ['playpause', 'play', 'pause', 'stop', 'forward', 'rewind'].indexOf(action) !== -1) {
      e.preventDefault();
      handlers.media(action);
      return;
    }
    if (handlers.intercept && handlers.intercept(action)) {
      e.preventDefault();
      return;
    }

    e.preventDefault();
    if (action === 'back') {
      if (typing) { document.activeElement.blur(); move('down'); return; }
      if (handlers.back) handlers.back();
      return;
    }
    if (action === 'enter') {
      var el = current();
      if (el) {
        if (el.tagName === 'INPUT') el.dispatchEvent(new Event('submit-search'));
        else el.click();
      }
      return;
    }
    move(action);
  }

  function registerKeys() {
    if (window.tizen && tizen.tvinputdevice) {
      MEDIA_KEYS.forEach(function (k) {
        try { tizen.tvinputdevice.registerKey(k); } catch (e) { Log.warn('key not registered:', k); }
      });
    }
  }

  return {
    init: function (h) {
      handlers = h;
      registerKeys();
      document.addEventListener('keydown', onKey);
    },
    setRoot: function (el) { root = el; },
    describe: describe,
    focus: focus,
    focusFirst: function (selector) {
      var el = selector ? root.querySelector(selector) : null;
      if (selector && !el) Log.warn('focusFirst: no match for', selector);
      focus(el || focusables()[0]);
    },
    exit: function () {
      if (window.tizen && tizen.application) tizen.application.getCurrentApplication().exit();
    }
  };
})();
