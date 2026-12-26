// Debug log: an on-screen panel for the TV, where there is no console to
// look at. Turn it on with CONFIG.DEBUG, or press the remote's red (A)
// button or the D key to show and hide it. Everything also goes to the
// console, and the last lines are kept in Log.lines.
var Log = (function () {
  var MAX = 200;        // lines kept
  var SHOWN = 40;       // lines on screen
  var lines = [];
  var panel = null;
  var visible = !!(window.CONFIG && CONFIG.DEBUG);
  var started = Date.now();

  function stamp() {
    var t = (Date.now() - started) / 1000;
    return '+' + t.toFixed(1) + 's';
  }

  function text(value) {
    if (value instanceof Error) return value.message + (value.stack ? '\n' + value.stack.split('\n').slice(1, 3).join('\n') : '');
    if (typeof value === 'string') return value;
    try { return JSON.stringify(value); } catch (e) { return String(value); }
  }

  function add(level, args) {
    var msg = Array.prototype.map.call(args, text).join(' ');
    var line = { level: level, at: stamp(), msg: msg };
    lines.push(line);
    if (lines.length > MAX) lines.shift();
    var out = console[level] || console.log;
    out.call(console, '[' + level + '] ' + line.at + ' ' + msg);
    render();
  }

  function render() {
    if (!visible) return;
    if (!panel) {
      panel = document.createElement('pre');
      panel.id = 'debug-log';
      document.body.appendChild(panel);
    }
    panel.style.display = 'block';
    panel.innerHTML = lines.slice(-SHOWN).map(function (l) {
      return '<div class="log-' + l.level + '"><span>' + l.at + '</span> ' +
        l.msg.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }) +
        '</div>';
    }).join('');
    panel.scrollTop = panel.scrollHeight;
  }

  function toggle() {
    visible = !visible;
    if (visible) render();
    else if (panel) panel.style.display = 'none';
    add('info', ['log panel ' + (visible ? 'shown' : 'hidden')]);
  }

  // Uncaught errors and failed promises nobody handled.
  window.addEventListener('error', function (e) {
    add('error', ['uncaught: ' + e.message + ' (' + (e.filename || '').split('/').pop() + ':' + e.lineno + ')']);
  });
  window.addEventListener('unhandledrejection', function (e) {
    add('error', ['unhandled promise:', e.reason]);
  });

  // Red (A) on the remote, or D on a keyboard. Registered with Tizen in nav.js.
  document.addEventListener('keydown', function (e) {
    if (e.keyCode === 403 || e.keyCode === 68 && document.activeElement.tagName !== 'INPUT') toggle();
  }, true);

  document.addEventListener('DOMContentLoaded', function () {
    add('info', ['app start', navigator.userAgent]);
  });

  return {
    lines: lines,
    info: function () { add('info', arguments); },
    warn: function () { add('warn', arguments); },
    error: function () { add('error', arguments); },
    toggle: toggle
  };
})();
