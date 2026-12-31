// Game controllers (Xbox, 8BitDo, GameSir, PlayStation...): Bluetooth or USB, read through the browser's Gamepad API.
var PAD = (function () {
  var N = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'view', 'menu', 'l3', 'r3', 'up', 'down', 'left', 'right'], P = { on: false, lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, h: {}, hit: {}, id: '' }, prev = {}, sel = 0, rep = 0;
  function dz(v) { v = v || 0; var a = Math.abs(v); return a < 0.16 ? 0 : (a - 0.16) / 0.84 * (v < 0 ? -1 : 1); }
  function blank() { P.lx = P.ly = P.rx = P.ry = P.lt = P.rt = 0; N.forEach(function (n) { P.h[n] = P.hit[n] = false; }); }
  blank();
  // small message at the top of the screen
  var note = null, noteT = 0;
  function toast(m) { if (!note) { note = document.createElement('div'); note.className = 'padnote'; document.body.appendChild(note); } note.textContent = m; note.classList.add('on'); clearTimeout(noteT); noteT = setTimeout(function () { note.classList.remove('on'); }, 2400); }
  P.onchange = null;
  P.poll = function () {
    var L = [], g = null, i; try { L = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) {}
    for (i = 0; i < L.length; i++) if (L[i] && L[i].connected !== false && L[i].buttons.length > 3 && (!g || L[i].timestamp > g.timestamp)) g = L[i];
    if (!g) { if (P.on) { P.on = false; blank(); P.x = P.y = 0; prev = {}; P.mark(null); toast('🎮 Controller disconnected'); if (P.onchange) P.onchange(); } return false; }
    if (!P.on) { P.on = true; P.id = g.id; toast('🎮 Controller connected!'); if (P.onchange) P.onchange(); }
    var b = function (k) { return g.buttons[k] ? Math.max(g.buttons[k].value || 0, g.buttons[k].pressed ? 1 : 0) : 0; }, ax = g.axes, std = g.mapping === 'standard';
    P.lx = dz(ax[0]); P.ly = dz(ax[1]); P.rx = std ? dz(ax[2]) : 0; P.ry = std ? dz(ax[3]) : 0;
    var now = {}; N.forEach(function (n, k) { now[n] = (k < 4 || std) && b(k) > 0.3; }); P.lt = std ? b(6) : 0; P.rt = std ? b(7) : 0;
    if (!std && ax.length > 9 && ax[9] >= -1.05 && ax[9] <= 1.05) { var d = Math.round((ax[9] + 1) * 3.5); now.up = d === 7 || d < 2; now.right = d > 0 && d < 4; now.down = d > 2 && d < 6; now.left = d > 4; }   // d-pad sent as a "hat"
    N.forEach(function (n) { P.hit[n] = now[n] && !prev[n]; P.h[n] = now[n]; }); prev = now;
    P.x = Math.max(-1, Math.min(1, P.lx + (now.right ? 1 : 0) - (now.left ? 1 : 0))); P.y = Math.max(-1, Math.min(1, P.ly + (now.down ? 1 : 0) - (now.up ? 1 : 0)));
    return true;
  };
  // a short buzz, on controllers and browsers that allow it
  P.buzz = function (ms, power) { try { var L = navigator.getGamepads(), i; for (i = 0; i < L.length; i++) if (L[i] && L[i].id === P.id && L[i].vibrationActuator) { var q = L[i].vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: power, weakMagnitude: power }); if (q && q.catch) q.catch(function () {}); } } catch (e) {} };
  // move around a menu with the d-pad or stick; A picks
  // start: the button that is picked first when this menu opens
  var lastBox = null;
  P.play = function () { lastBox = null; P.mark(null); };
  P.menu = function (box, dt, start) {
    var L = Array.prototype.filter.call(box.querySelectorAll('button'), function (e) { return !e.disabled && e.offsetParent !== null; }); if (!L.length) return; if (box !== lastBox) { lastBox = box; sel = Math.max(0, L.indexOf(start)); } if (sel >= L.length) sel = L.length - 1;
    var dx = P.x > 0.5 ? 1 : P.x < -0.5 ? -1 : 0, dy = P.y > 0.5 ? 1 : P.y < -0.5 ? -1 : 0; rep -= dt; if (!dx && !dy) rep = 0;
    if ((dx || dy) && rep <= 0) { rep = 0.24; var r = L[sel].getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, best = 1e9, bi = -1;
      L.forEach(function (e, i) { if (i === sel) return; var q = e.getBoundingClientRect(), x = q.left + q.width / 2 - cx, y = q.top + q.height / 2 - cy, f = dy ? y * dy : x * dx, s = dy ? Math.max(0, Math.abs(x) - q.width / 2) : Math.abs(y) * 4; if (f < 6) return; if (f + s * 2 < best) { best = f + s * 2; bi = i; } });
      if (bi >= 0) { sel = bi; L[sel].scrollIntoView({ block: 'nearest' }); } }
P.mark(L[sel]); if (P.hit.a) L[sel].click();
  };
  P.mark = function (e) { Array.prototype.forEach.call(document.querySelectorAll('.padsel'), function (q) { if (q !== e) q.classList.remove('padsel'); }); if (e) e.classList.add('padsel'); };
  var st = document.createElement('style'); st.textContent = '.padsel { outline: 4px solid #fff !important; outline-offset: 1px; box-shadow: 0 0 0 8px #1c6ff0 !important; } .padnote { position: fixed; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 84px); transform: translate(-50%, -20px); z-index: 999; padding: 10px 18px; border-radius: 999px; background: #10264d; color: #fff; font: 800 15px ui-rounded, "Trebuchet MS", sans-serif; white-space: nowrap; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35); opacity: 0; pointer-events: none; transition: opacity 0.2s, transform 0.2s; } .padnote.on { opacity: 1; transform: translate(-50%, 0); }'; document.head.appendChild(st);
  return P;
})();
