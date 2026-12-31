/* Goals and stars, shared by the camp games. Finished goals are saved on this device.
 * GOALS.setup({ key, list: [{ id, name, tip }] })   GOALS.win(id)   GOALS.open()
 * GOALS.stars(element, count, message) draws the 1 to 3 stars on an end screen. */
var GOALS = (function () {
  var done = {}, extra = {}, key = '', list = [], queue = [], showing = false, panel = null, note = null, buttons = [], from = null;
  function save() { try { localStorage.setItem(key, JSON.stringify({ done: done, extra: extra })); } catch (e) {} }
  var css = document.createElement('style');
  css.textContent =
    '.goalpanel{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;box-sizing:border-box;padding:calc(env(safe-area-inset-top,0px) + 12px) 12px calc(env(safe-area-inset-bottom,0px) + 12px);background:rgba(6,16,40,.72);font-family:ui-rounded,"SF Pro Rounded","Trebuchet MS",sans-serif;color:#fff;touch-action:pan-y}' +
    '.goalpanel.open{display:flex}.goalbox{width:min(640px,100%);max-height:100%;box-sizing:border-box;display:flex;flex-direction:column;border-radius:26px;padding:16px;background:linear-gradient(180deg,#2c62b8,#16305f);box-shadow:0 0 0 4px #ffd23a,0 20px 50px rgba(0,0,0,.5)}' +
    '.goalbox h2{margin:0;font-size:24px;line-height:1.15;color:#fff;opacity:1;text-transform:none;letter-spacing:0;text-align:left}.goalbox .bar{height:12px;border-radius:99px;margin:10px 0 12px;background:rgba(0,0,0,.35);overflow:hidden;flex:none}.goalbox .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(180deg,#fff2a0,#ffb81c)}' +
    '.goallist{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;min-height:0}.goal{display:flex;gap:10px;align-items:center;padding:9px 12px;border-radius:14px;background:rgba(255,255,255,.12);text-align:left}.goal b{display:block;font-size:16px}.goal small{display:block;font-size:13px;line-height:1.3;color:#dbe7ff}.goal span{font-size:24px;line-height:1;filter:grayscale(1);opacity:.35}.goal.won{background:rgba(255,210,58,.26)}.goal.won span{filter:none;opacity:1}' +
    '.goalbox .goalclose{flex:none;width:100%;min-height:48px;margin:12px 0 0;border:0;border-radius:16px;background:linear-gradient(180deg,#ffe066,#f5a81c);color:#2a1c4a;font:900 18px ui-rounded,"Trebuchet MS",sans-serif;text-shadow:none;box-shadow:0 5px 0 #a86b05;cursor:pointer}' +
    '.goalnote{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 84px);z-index:70;transform:translate(-50%,-26px) scale(.9);opacity:0;pointer-events:none;box-sizing:border-box;max-width:92vw;padding:10px 20px;border-radius:18px;background:linear-gradient(180deg,#ffe98a,#ffb81c);color:#2a1c4a;border:3px solid #fff;box-shadow:0 10px 26px rgba(0,0,0,.4);font:900 17px ui-rounded,"Trebuchet MS",sans-serif;text-align:center;white-space:nowrap;transition:opacity .2s,transform .35s cubic-bezier(.2,1.7,.4,1)}.goalnote small{display:block;font-size:12px;font-weight:800;opacity:.8}.goalnote.on{opacity:1;transform:translate(-50%,0) scale(1)}' +
    '.endstars{display:block;margin:4px 0 6px;text-align:center}.endstars i{display:inline-block;font-style:normal;font-size:40px;line-height:1.1;margin:0 3px;color:#ffc527;text-shadow:0 3px 0 rgba(120,70,0,.45)}.endstars i.no{color:rgba(120,130,150,.45);text-shadow:none}.endstars i.yes{animation:starpop .45s cubic-bezier(.2,1.8,.4,1) both}.endstars small{display:block;font-size:14px;font-weight:800}@keyframes starpop{from{transform:scale(0) rotate(-70deg)}to{transform:none}}' +
    '@media (max-height:430px){.goalbox{padding:10px 14px}.goalbox h2{font-size:19px}.goalbox .bar{height:8px;margin:6px 0 8px}.goal{padding:5px 10px}.goal b{font-size:14px}.goal small{font-size:12px}.goalbox .goalclose{min-height:40px;margin-top:8px}.endstars{margin:0}.endstars i{font-size:26px}.endstars small{font-size:12px}.goalnote{top:calc(env(safe-area-inset-top,0px) + 62px);font-size:15px;padding:6px 16px}}' +
    '@media (prefers-reduced-motion:reduce){.endstars i.yes{animation:none}}';
  document.head.appendChild(css);
  function count() { return list.filter(function (g) { return done[g.id]; }).length; }
  function label() { buttons.forEach(function (b) { b.textContent = '⭐ Goals ' + count() + ' of ' + list.length; }); }
  function pump() {
    if (showing || !queue.length) return;
    showing = true;
    var g = queue.shift();
    if (!note) { note = document.createElement('div'); note.className = 'goalnote'; note.setAttribute('role', 'status'); document.body.appendChild(note); }
    note.innerHTML = '<small>Goal done!</small>';
    note.appendChild(document.createTextNode('⭐ ' + g.name));
    void note.offsetWidth;
    note.classList.add('on');
    setTimeout(function () { note.classList.remove('on'); setTimeout(function () { showing = false; pump(); }, 260); }, 2100);
  }
  var api = {
    setup: function (o) {
      key = o.key; list = o.list;
      try { var s = JSON.parse(localStorage.getItem(key) || '{}'); done = s.done || {}; extra = s.extra || {}; } catch (e) {}
      buttons = Array.prototype.slice.call(document.querySelectorAll('[data-goals]'));
      buttons.forEach(function (b) { b.addEventListener('click', api.open); });
      label();
      addEventListener('keydown', function (e) { if (e.key === 'Escape') api.close(); });
    },
    win: function (id) {
      if (done[id]) return;
      var g = list.filter(function (q) { return q.id === id; })[0];
      if (!g) return;
      done[id] = 1; save(); label(); queue.push(g); pump();
    },
    // remembers a set of things across visits, such as every target hit; returns how many so far
    collect: function (name, item) { var s = extra[name] = extra[name] || []; if (s.indexOf(item) < 0) { s.push(item); save(); } return s.length; },
    has: function (id) { return !!done[id]; },
    open: function () {
      if (!panel) {
        panel = document.createElement('div'); panel.className = 'goalpanel';
        panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Goals');
        panel.innerHTML = '<div class="goalbox"><h2></h2><div class="bar"><i></i></div><div class="goallist"></div><button type="button" class="goalclose">Close</button></div>';
        document.body.appendChild(panel);
        panel.querySelector('.goalclose').addEventListener('click', api.close);
        panel.addEventListener('click', function (e) { if (e.target === panel) api.close(); });
      }
      var n = count(), box = panel.querySelector('.goallist');
      panel.querySelector('h2').textContent = n === list.length ? '⭐ Every goal done!' : '⭐ Goals: ' + n + ' of ' + list.length;
      panel.querySelector('.bar i').style.width = 100 * n / list.length + '%';
      box.innerHTML = '';
      list.forEach(function (g) {
        var d = document.createElement('div'), s = document.createElement('span'), t = document.createElement('div'), b = document.createElement('b'), m = document.createElement('small');
        d.className = 'goal' + (done[g.id] ? ' won' : ''); s.textContent = '⭐'; b.textContent = g.name; m.textContent = done[g.id] ? 'Done! ' + g.tip : g.tip;
        t.appendChild(b); t.appendChild(m); d.appendChild(s); d.appendChild(t); box.appendChild(d);
      });
      box.scrollTop = 0; from = document.activeElement;
      panel.classList.add('open'); panel.querySelector('.goalclose').focus({ preventScroll: true });
    },
    close: function () { if (panel && panel.classList.contains('open')) { panel.classList.remove('open'); if (from && from.focus) from.focus({ preventScroll: true }); } },
    // controller: returns true while the goals page is open. The stick scrolls it, A or B closes it.
    pad: function (dt, pad) {
      if (!panel || !panel.classList.contains('open')) return false;
      pad.mark(panel.querySelector('.goalclose'));
      panel.querySelector('.goallist').scrollTop += pad.y * 520 * dt;
      if (pad.hit.a || pad.hit.b) { api.close(); pad.mark(null); }
      return true;
    },
    stars: function (el, n, msg) {
      el.className = 'endstars'; el.innerHTML = '';
      el.setAttribute('aria-label', n + ' of 3 stars');
      for (var i = 0; i < 3; i++) { var s = document.createElement('i'); s.className = i < n ? 'yes' : 'no'; s.textContent = '★'; s.style.animationDelay = i * 0.18 + 's'; el.appendChild(s); }
      var m = document.createElement('small'); m.textContent = msg; el.appendChild(m);
    },
    // marks: the scores for 1, 2 and 3 stars
    rate: function (el, value, marks, unit) {
      var n = marks.filter(function (m) { return value >= m; }).length;
      api.stars(el, n, n === 3 ? 'All 3 stars!' : 'Next star at ' + marks[n] + ' ' + unit);
      return n;
    }
  };
  return api;
})();
