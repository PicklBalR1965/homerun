(function () {
  'use strict';

  var DEG = Math.PI / 180;
  var PITCHES = 10;
  var STORE = 'homerunDerby.v2';

  var DIFF = {
    easy:   { pitch: 2.55, window: 0.40, perfect: 0.13, move: 0.00, power: 1.12, soft: 1.0, foul: 0.08 },
    normal: { pitch: 1.85, window: 0.24, perfect: 0.08, move: 0.10, power: 1.08, soft: 0.45, foul: 0.12 },
    hard:   { pitch: 1.28, window: 0.15, perfect: 0.05, move: 0.22, power: 1.05, soft: 0.75, foul: 0.28 }
  };
  var SPEED = { slow: 1.28, medium: 1.0, fast: 0.78 };

  function $(id) { return document.getElementById(id); }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function hash(i, k) { var n = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return n - Math.floor(n); }

  var saved = { diff: 'easy', speed: 'slow', best: 0, longest: 0, sound: true };
  try {
    var raw = JSON.parse(localStorage.getItem(STORE) || '{}');
    if (raw && typeof raw === 'object') {
      if (DIFF[raw.diff]) saved.diff = raw.diff;
      if (SPEED[raw.speed]) saved.speed = raw.speed;
      saved.best = +raw.best || 0;
      saved.longest = +raw.longest || 0;
      if (raw.sound === false) saved.sound = false;
    }
  } catch (e) {}
  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify(saved)); } catch (e) {}
  }

  var lowEnd = Math.min(screen.width, screen.height) < 500;
  var renderer = new THREE.WebGLRenderer({ antialias: !lowEnd, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowEnd ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  document.body.prepend(renderer.domElement);

  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x3a3f63, 150, 620);
  var camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 800);

  var hemi = new THREE.HemisphereLight(0xdfe8ff, 0x8a9a6a, 0.56);
  var moon = new THREE.DirectionalLight(0xfff1d6, 0.62);
  moon.position.set(-30, 48, -18);
  moon.castShadow = true;
  moon.shadow.mapSize.set(lowEnd ? 1024 : 2048, lowEnd ? 1024 : 2048);
  moon.shadow.camera.near = 4;
  moon.shadow.camera.far = 160;
  moon.shadow.camera.left = -50;
  moon.shadow.camera.right = 50;
  moon.shadow.camera.top = 50;
  moon.shadow.camera.bottom = -50;
  moon.shadow.bias = -0.0008;
  var rim = new THREE.DirectionalLight(0x9fc0ff, 0.3);
  rim.position.set(35, 26, 40);
  scene.add(hemi, moon, moon.target, rim);

  function canvasTex(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  function mesh(geo, mat, x, y, z) {
    var m = new THREE.Mesh(geo, mat);
    if (x !== undefined) m.position.set(x, y, z);
    return m;
  }

  // Sunset sky, painted once: glowing horizon, lit clouds and a big moon.
  var skyTex = canvasTex(2048, 1024, function (x, w, h) {
    var g = x.createLinearGradient(0, 0, 0, h * 0.53);
    [[0, '#050a26'], [0.5, '#111a55'], [0.62, '#252f86'], [0.72, '#4f449e'], [0.8, '#9a5299'], [0.865, '#e2737c'], [0.915, '#ffa869'], [0.95, '#ffdc9a'], [1, '#ffe9b8']].forEach(function (k) { g.addColorStop(k[0], k[1]); });
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    var hy = h * 0.5;
    var sun = x.createRadialGradient(w * 0.66, hy, 10, w * 0.66, hy, 520);
    sun.addColorStop(0, 'rgba(255,246,200,0.95)'); sun.addColorStop(0.18, 'rgba(255,214,130,0.55)'); sun.addColorStop(1, 'rgba(255,150,110,0)');
    x.fillStyle = sun; x.fillRect(0, 0, w, h);
    for (var c = 0; c < 26; c++) {
      var cy = hy - 34 - Math.pow(hash(c, 11), 1.6) * 190, cx = hash(c, 12) * w, len = 90 + hash(c, 13) * 190, up = (hy - cy) / 190;
      for (var i = 0; i < 70; i++) {
        var px = cx + (hash(c * 80 + i, 14) - 0.5) * len * 2, py = cy + (hash(c * 80 + i, 15) - 0.5) * 26, pr = 8 + hash(c * 80 + i, 16) * 20 * (1 - Math.abs(px - cx) / (len * 1.4));
        if (pr < 3) continue;
        [[0, 5, up > 0.5 ? 'rgba(70,60,130,' : 'rgba(150,76,120,', 0.09], [0, -2, up > 0.5 ? 'rgba(214,150,200,' : 'rgba(255,205,150,', 0.1]].forEach(function (k) {
          for (var o = -w; o <= w; o += w) {
            if (px + o < -60 || px + o > w + 60) continue;
            var q = x.createRadialGradient(px + o, py + k[1], 0, px + o, py + k[1], pr);
            q.addColorStop(0, k[2] + k[3] * 1.7 + ')'); q.addColorStop(1, k[2] + '0)');
            x.save(); x.translate(0, (py) * 0.45); x.scale(1, 0.55); x.fillStyle = q; x.beginPath(); x.arc(px + o, py + k[1], pr, 0, 7); x.fill(); x.restore();
          }
        });
      }
    }
    var mx = w * 0.4, my = h * 0.27, halo = x.createRadialGradient(mx, my, 14, mx, my, 120);
    halo.addColorStop(0, 'rgba(255,250,226,0.6)'); halo.addColorStop(1, 'rgba(255,250,226,0)');
    x.fillStyle = halo; x.fillRect(mx - 130, my - 130, 260, 260);
    x.fillStyle = '#fffbe8'; x.beginPath(); x.arc(mx, my, 21, 0, 7); x.fill();
    x.fillStyle = 'rgba(205,196,176,0.55)';
    [[-6, -5, 5], [7, 3, 4], [-3, 9, 3], [8, -9, 2.5]].forEach(function (k) { x.beginPath(); x.arc(mx + k[0], my + k[1], k[2], 0, 7); x.fill(); });
  });
  skyTex.wrapS = THREE.RepeatWrapping;
  skyTex.repeat.x = 2;
  var sky = new THREE.Mesh(new THREE.SphereGeometry(500, 40, 24), new THREE.MeshBasicMaterial({ color: 0xdcdcea, map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.renderOrder = -10;
  scene.add(sky);
  (function stars() {
    var p = [], c = [];
    for (var i = 0; i < 420; i++) {
      var a = hash(i, 21) * Math.PI * 2, e = 0.36 + hash(i, 22) * 1.1, b = 0.35 + hash(i, 23) * 0.65;
      p.push(Math.cos(e) * Math.sin(a) * 470, Math.sin(e) * 470, Math.cos(e) * Math.cos(a) * 470);
      c.push(b, b, b * 0.94);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    var st = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.1, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    st.renderOrder = -9;
    sky.add(st);
  })();

  function fenceR(a) { return 102 + 20 * Math.max(0, Math.cos(2 * a)); }

  // Paints any square of the field, so the infield can have its own close-up picture.
  // Canvas right is world +x and canvas down is world +z.
  function paintField(x, S, cx, cz, size) {
    var k = S / size, i, j, a, r;
    function edge(d) {
      x.beginPath(); x.moveTo(0, -d * 1.4 - 1);
      for (var a = -47; a <= 47; a += 1.5) { var r = fenceR(clamp(a, -45, 45) * DEG) - d; x.lineTo(Math.sin(a * DEG) * r, Math.cos(a * DEG) * r); }
      x.closePath();
    }
    x.fillStyle = '#2c6b2f'; x.fillRect(0, 0, S, S);
    x.save();
    x.translate(S / 2 - cx * k, S / 2 - cz * k); x.scale(k, k);
    // grass everywhere, cut in a checkerboard
    x.save(); x.rotate(Math.PI / 4);
    for (i = -30; i < 30; i++) for (j = -30; j < 30; j++) { x.fillStyle = (i + j) % 2 ? '#4fae43' : '#3a9238'; x.fillRect(i * 6.4, j * 6.4, 6.45, 6.45); }
    x.restore();
    x.fillStyle = 'rgba(18,58,30,0.42)'; x.beginPath(); x.rect(-200, -200, 400, 400);
    x.moveTo(0, -3); x.lineTo(-140, 137); x.lineTo(140, 137); x.closePath(); x.fill('evenodd');
    // warning track
    x.save(); x.lineWidth = 11; x.strokeStyle = '#a9653a'; x.beginPath();
    for (a = -47; a <= 47; a += 1.5) { r = fenceR(clamp(a, -45, 45) * DEG); x.lineTo(Math.sin(a * DEG) * r, Math.cos(a * DEG) * r); }
    x.stroke(); x.lineWidth = 0.5; x.strokeStyle = 'rgba(80,40,18,0.35)'; edge(5.6); x.stroke(); x.restore();
    // infield dirt with a curved back edge
    var dg = x.createRadialGradient(0, 20, 4, 0, 20, 36);
    dg.addColorStop(0, '#cd8450'); dg.addColorStop(1, '#b56c3c');
    x.save(); x.beginPath(); x.moveTo(0, -4); x.lineTo(60, 56); x.lineTo(-60, 56); x.closePath(); x.clip();
    x.fillStyle = dg; x.beginPath(); x.arc(0, 18.4, 29, 0, 7); x.fill(); x.restore();
    // infield grass
    x.save(); x.rotate(Math.PI / 4); x.beginPath(); x.rect(2.2, 2.2, 23, 23); x.clip();
    for (i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#3a9238' : '#4fae43'; x.fillRect(2.2 + i * 2.9, 2.2, 2.95, 23); }
    x.restore();
    x.fillStyle = dg;
    [[0, 0, 4.6], [0, 18.4, 3.2], [19.4, 19.4, 3.4], [-19.4, 19.4, 3.4], [0, 38.8, 3.6]].forEach(function (c) { x.beginPath(); x.arc(c[0], c[1], c[2], 0, 7); x.fill(); });
    // raked dirt marks around home
    x.strokeStyle = 'rgba(110,58,26,0.2)'; x.lineWidth = 0.05;
    for (i = 1; i < 9; i++) { x.beginPath(); x.arc(0, 0, i * 0.5, 0, 7); x.stroke(); }
    // chalk
    x.strokeStyle = '#fffdf2'; x.lineWidth = 0.16;
    [-1, 1].forEach(function (s) { x.beginPath(); x.moveTo(s * 1.3, 1.3); x.lineTo(s * 78, 78); x.stroke(); });
    x.lineWidth = 0.09;
    x.strokeRect(0.4, -0.95, 1.2, 1.9); x.strokeRect(-1.6, -0.95, 1.2, 1.9);
    x.strokeRect(-0.6, -2.7, 1.2, 1.6);
    // pools of light from the towers
    [[0, 6, 34, 0.24], [0, 74, 60, 0.13], [-46, 60, 40, 0.09], [46, 60, 40, 0.09]].forEach(function (q) {
      var g = x.createRadialGradient(q[0], q[1], 1, q[0], q[1], q[2]);
      g.addColorStop(0, 'rgba(255,248,205,' + q[3] + ')'); g.addColorStop(1, 'rgba(255,248,205,0)');
      x.fillStyle = g; x.fillRect(-140, -90, 280, 280);
    });
    x.restore();
    for (i = 0; i < (size < 100 ? 60000 : 30000); i++) {
      x.fillStyle = Math.random() < 0.5 ? 'rgba(10,30,5,0.1)' : 'rgba(255,255,210,0.08)';
      x.fillRect(Math.random() * S, Math.random() * S, 1.6, size < 100 ? 3.4 : 2.2);
    }
  }
  function fieldPlane(S, cx, cz, size, y) {
    var t = canvasTex(S, S, function (x) { paintField(x, S, cx, cz, size); });
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    var m = mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: t, polygonOffset: y > 0, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), cx, y, cz);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    scene.add(m);
  }
  fieldPlane(2048, 0, 50, 280, 0);
  fieldPlane(lowEnd ? 1536 : 2048, 0, 19, 62, 0.015);

  var dirt = new THREE.MeshLambertMaterial({ color: 0xc67b48 });
  var chalk = new THREE.MeshLambertMaterial({ color: 0xf7f4ea });
  var plateShape = new THREE.Shape();
  plateShape.moveTo(-0.215, -0.215);
  plateShape.lineTo(0.215, -0.215);
  plateShape.lineTo(0.215, 0);
  plateShape.lineTo(0, 0.215);
  plateShape.lineTo(-0.215, 0);
  var plate = mesh(new THREE.ExtrudeGeometry(plateShape, { depth: 0.03, bevelEnabled: false }), chalk, 0, 0.02, 0);
  plate.rotation.x = -Math.PI / 2;
  scene.add(plate);
  [[19.4, 19.4], [-19.4, 19.4], [0, 38.8]].forEach(function (b) {
    var bag = mesh(new THREE.BoxGeometry(0.46, 0.1, 0.46), chalk, b[0], 0.06, b[1]);
    bag.rotation.y = 0.785;
    bag.castShadow = true;
    scene.add(bag);
  });
  var mound = mesh(new THREE.SphereGeometry(8.4, 36, 12, 0, Math.PI * 2, 0, 0.34), dirt, 0, -8.12, 18.4);
  mound.receiveShadow = true;
  scene.add(mound, mesh(new THREE.BoxGeometry(0.62, 0.05, 0.16), chalk, 0, 0.3, 18.4));

  var wallTex = canvasTex(4096, 160, function (x, w, h) {
    var ads = ['CURIOSITY CAMP', '330', 'SWING BIG', '370', 'HOME RUN DERBY', '400', 'PLAY BALL', '370', 'CAMP CURIOSITY', '330'];
    var pw = w / ads.length;
    for (var i = 0; i < ads.length; i++) {
      var num = /^\d+$/.test(ads[i]);
      x.fillStyle = num ? '#0f5a38' : ['#1b4f8f', '#c02c35', '#157a4b', '#5a35a0'][i % 4];
      x.fillRect(i * pw, 0, pw + 1, h);
      var sh = x.createLinearGradient(0, 0, 0, h);
      sh.addColorStop(0, 'rgba(255,255,255,0.24)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.4)');
      x.fillStyle = sh; x.fillRect(i * pw, 0, pw + 1, h);
      for (var sm = 0; sm < 4; sm++) { x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect((i + sm / 4) * pw, 0, 3, h); x.fillStyle = 'rgba(255,255,255,0.14)'; x.fillRect((i + sm / 4) * pw + 3, 0, 2, h); }
      x.fillStyle = '#ffd23a';
      x.fillRect(i * pw, 0, pw + 1, 14);
      x.shadowColor = 'rgba(0,0,0,0.5)'; x.shadowBlur = 8; x.shadowOffsetY = 4;
      x.fillStyle = num ? '#ffd23a' : '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      var fs = num ? 92 : 46;
      do { x.font = '800 ' + fs-- + 'px Trebuchet MS, Arial'; } while (x.measureText(ads[i]).width > pw - 28);
      x.fillText(ads[i], (i + 0.5) * pw, h / 2 + 8);
      x.shadowColor = 'transparent';
    }
  });
  (function buildWall() {
    var p = [], uv = [], ix = [], N = 80, WALL = 3.2;
    for (var i = 0; i <= N; i++) {
      var a = (45 - i / N * 90) * DEG, r = fenceR(a);
      var X = Math.sin(a) * r, Z = Math.cos(a) * r;
      p.push(X, 0, Z, X, WALL, Z);
      uv.push(i / N, 0, i / N, 1);
      if (i < N) { var o = i * 2; ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    var wall = mesh(g, new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide }));
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
    // padded yellow top on the wall
    var tp = [], ti = [];
    for (i = 0; i <= N; i++) {
      a = (45 - i / N * 90) * DEG; r = fenceR(a);
      [[-0.12, 3.18], [-0.12, 3.5], [0.4, 3.5]].forEach(function (q) { tp.push(Math.sin(a) * (r + q[0]), q[1], Math.cos(a) * (r + q[0])); });
      if (i < N) { o = i * 3; ti.push(o, o + 1, o + 3, o + 3, o + 1, o + 4, o + 1, o + 2, o + 4, o + 4, o + 2, o + 5); }
    }
    var tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tg.setIndex(ti); tg.computeVertexNormals();
    scene.add(mesh(tg, new THREE.MeshLambertMaterial({ color: 0xffcf2e, emissive: 0x6a4a00, side: THREE.DoubleSide })));
    var rail = new THREE.MeshLambertMaterial({ color: 0xffd23a, emissive: 0x7a5a00 });
    [-1, 1].forEach(function (s) {
      var a = s * 45 * DEG, r = fenceR(a);
      scene.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 14, 10), rail, Math.sin(a) * r, 7, Math.cos(a) * r));
    });
  })();

  var crowd = (function () {
    var seats = [];
    var steel = new THREE.MeshLambertMaterial({ color: 0x8b97a6 });
    var deck = new THREE.MeshLambertMaterial({ color: 0x3d4d63 });
    var navy = new THREE.MeshLambertMaterial({ color: 0x2b3f66 });
    var trim = new THREE.MeshLambertMaterial({ color: 0x1f5fb0 });
    var led = new THREE.MeshBasicMaterial({ color: 0xffd76a });
    var flags = [];
    function stand(x, z, yaw, len, rows, y0) {
      var g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = yaw;
      for (var r = 0; r < rows; r++) {
        g.add(mesh(new THREE.BoxGeometry(len, 0.48, 0.92), r % 2 ? steel : deck, 0, y0 + r * 0.58, r * 0.92));
      }
      g.add(mesh(new THREE.BoxGeometry(len + 0.4, y0 + rows * 0.58 + 1.4, 0.35), navy, 0, (y0 + rows * 0.58) / 2, rows * 0.92 + 0.3));
      g.add(mesh(new THREE.BoxGeometry(len, 0.75, 0.16), trim, 0, y0 + 0.2, -0.6));
      g.add(mesh(new THREE.BoxGeometry(len, 0.14, 0.2), led, 0, y0 + 0.62, -0.62));
      g.add(mesh(new THREE.BoxGeometry(len + 0.4, 0.3, 3.4), navy, 0, y0 + rows * 0.58 + 3.1, rows * 0.92 - 1.1));
      g.add(mesh(new THREE.BoxGeometry(len + 0.4, 0.14, 0.12), led, 0, y0 + rows * 0.58 + 3.05, rows * 0.92 - 2.8));
      [-1, 1].forEach(function (e) { g.add(mesh(new THREE.BoxGeometry(0.2, 3.4, 0.2), steel, e * len * 0.45, y0 + rows * 0.58 + 1.5, rows * 0.92)); });
      for (var pf = 0; pf < 7; pf++) flags.push([g, -len / 2 + 1 + pf * (len - 2) / 6, y0 + rows * 0.58 + 3.3, rows * 0.92 - 1.1]);
      g.traverse(function (o) { if (o.isMesh) { o.receiveShadow = true; o.castShadow = true; } });
      scene.add(g);
      g.updateMatrixWorld();
      for (r = 0; r < rows; r++) {
        for (var c = 0; c < len / 0.7; c++) {
          if (hash(c + r * 80 + x * 5, 3) < 0.16) continue;
          var v = new THREE.Vector3(-len / 2 + 0.38 + c * 0.7, y0 + r * 0.58 + 0.28, r * 0.92 + 0.08);
          v.applyMatrix4(g.matrixWorld);
          seats.push([v.x, v.y, v.z, yaw]);
        }
      }
    }
    var i;
    for (i = -42; i <= 42; i += 14) {
      var a = i * DEG, r = fenceR(a) + 7;
      stand(Math.sin(a) * r, Math.cos(a) * r, a, 18, lowEnd ? 7 : 11, 2.4);
    }
    [-1, 1].forEach(function (s) {
      [22, 40, 58].forEach(function (d) {
        stand(s * (d * 0.72 + 14), d * 0.55 - 10, s * 0.9, 18, lowEnd ? 6 : 9, 1.1);
      });
    });
    var n = seats.length;
    // Fans: rounded bodies, heads, hats, and arms that shoot up when they cheer.
    var bodyG = new THREE.CylinderGeometry(0.15, 0.23, 0.62, lowEnd ? 5 : 8, 1, lowEnd);
    var headG = new THREE.SphereGeometry(0.17, lowEnd ? 5 : 9, lowEnd ? 4 : 7);
    var hatG = new THREE.SphereGeometry(0.185, lowEnd ? 5 : 9, lowEnd ? 2 : 4, 0, Math.PI * 2, 0, 1.45);
    var armG = (function () {
      var p = [], ix = [];
      [-1, 1].forEach(function (s) {
        var o = p.length / 3;
        [[0.17, 0, 0.05], [0.28, 0, 0.05], [0.28, 0, -0.05], [0.36, 0.62, 0.04], [0.46, 0.6, 0.04], [0.46, 0.6, -0.05]].forEach(function (v) { p.push(v[0] * s, v[1], v[2]); });
        ix.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4, o + 2, o, o + 5, o, o + 3, o + 5);
      });
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
      return g;
    })();
    function many(geo, side) { var im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff, side: side || THREE.FrontSide }), n); im.frustumCulled = false; scene.add(im); return im; }
    var bodies = many(bodyG), heads = many(headG), hats = many(hatG), arms = many(armG, THREE.DoubleSide);
    var colors = [0xff4b40, 0xffd23a, 0x3a8df5, 0x37c872, 0xff9433, 0xffffff, 0xa46be8, 0xff7db4, 0x25c4d8];
    var skins = [0xf5cfae, 0xe6b68f, 0xcb8d61, 0x96613f, 0x6a4431];
    var hair = [0x3a261a, 0x6b4526, 0xd9a441, 0x1d1b1f, 0xa0522d];
    var col = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
    var speed = new Float32Array(n), eager = new Float32Array(n);
    for (i = 0; i < n; i++) {
      var s = seats[i], shirt = colors[Math.floor(hash(i, 5) * colors.length)];
      bodies.setColorAt(i, col.setHex(shirt)); arms.setColorAt(i, col);
      heads.setColorAt(i, col.setHex(skins[Math.floor(hash(i, 6) * skins.length)]));
      hats.setColorAt(i, col.setHex(hash(i, 7) < 0.55 ? hair[Math.floor(hash(i, 9) * hair.length)] : colors[Math.floor(hash(i, 10) * colors.length)]));
      speed[i] = 7 + hash(i, 8) * 5; eager[i] = hash(i, 12);
      q.setFromAxisAngle(up, s[3]);
      m.compose(at.set(s[0], s[1] + 0.32, s[2]), q, one); bodies.setMatrixAt(i, m);
      m.compose(at.set(s[0], s[1] + 0.78, s[2]), q, one); heads.setMatrixAt(i, m);
      m.compose(at.set(s[0], s[1] + 0.8, s[2]), q, one); hats.setMatrixAt(i, m);
      m.compose(at.set(s[0], s[1] + 0.5, s[2]), q, one); arms.setMatrixAt(i, m);
    }
    // Only heights change after this, so cheering costs very little.
    var bA = bodies.instanceMatrix.array, hA = heads.instanceMatrix.array, tA = hats.instanceMatrix.array, aA = arms.instanceMatrix.array;
    var joy = 0, beat = 0;
    function layout(t) {
      var amp = Math.min(1, joy);
      for (var i = 0, o = 0; i < n; i++, o += 16) {
        var w = Math.sin(t * speed[i] + i), y = seats[i][1];
        var b = amp > 0 ? Math.max(0, w) * 0.42 * amp : 0;
        var idle = eager[i] > 0.82 ? Math.sin(t * 1.6 + i) * 0.05 : 0;
        bA[o + 13] = y + 0.32 + b; hA[o + 13] = y + 0.78 + b + idle * 0.4; tA[o + 13] = y + 0.8 + b + idle * 0.4;
        aA[o + 13] = y + 0.5 + b;
        aA[o + 5] = amp > 0 && eager[i] > 0.25 ? amp * (0.75 + 0.35 * w) : eager[i] > 0.965 ? 0.7 + 0.3 * Math.sin(t * 4 + i) : -0.55;
      }
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = hats.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = true;
    }
    layout(0);
    // Pennants along the top of every stand
    var fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1.1, 0, 1.7, 0.6, 0], 3)); fg.computeVertexNormals();
    fg.translate(0, 1.3, 0);
    var fm = new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), flags.length);
    var pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 5), steel, flags.length);
    fm.frustumCulled = pm.frustumCulled = false;
    flags.forEach(function (f, i) {
      at.set(f[1], f[2], f[3]).applyMatrix4(f[0].matrixWorld); f[4] = at.x; f[5] = at.y; f[6] = at.z;
      m.makeTranslation(at.x, at.y + 1.2, at.z); pm.setMatrixAt(i, m);
      fm.setColorAt(i, col.setHex([0xff4b40, 0xffd23a, 0x3a8df5, 0x37c872, 0xffffff][i % 5]));
    });
    scene.add(fm, pm);
    function wave(t) {
      flags.forEach(function (f, i) { q.setFromAxisAngle(up, Math.PI + Math.sin(t * 2.6 + i * 0.7) * 0.4); m.compose(at.set(f[4], f[5], f[6]), q, one); fm.setMatrixAt(i, m); });
      fm.instanceMatrix.needsUpdate = true;
    }
    wave(0);
    return {
      seats: seats,
      cheer: function (s) { joy = Math.max(joy, s); },
      step: function (dt, t) { if (joy > 0) joy = Math.max(0, joy - dt); },
      // called once per drawn frame
      draw: function (t) {
        beat++;
        if (joy > 0 || beat % (lowEnd ? 6 : 3) === 0) layout(t);
        if (beat % 2) wave(t);
      }
    };
  })();

  var boardCanvas = document.createElement('canvas');
  boardCanvas.width = 1024;
  boardCanvas.height = 512;
  var boardCtx = boardCanvas.getContext('2d');
  var boardTex = new THREE.CanvasTexture(boardCanvas);
  boardTex.encoding = THREE.sRGBEncoding;
  (function () {
    var g = new THREE.Group();
    var a = -2 * DEG, r = fenceR(0) + 12;
    g.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    g.rotation.y = Math.PI;
    var dark = new THREE.MeshLambertMaterial({ color: 0x101820 });
    var steel = new THREE.MeshLambertMaterial({ color: 0x4a5562 });
    g.add(mesh(new THREE.BoxGeometry(22, 11, 1.1), dark, 0, 13.4, 0.6));
    g.add(mesh(new THREE.BoxGeometry(0.8, 9, 0.8), steel, -7.4, 4.2, 0.6));
    g.add(mesh(new THREE.BoxGeometry(0.8, 9, 0.8), steel, 7.4, 4.2, 0.6));
    var face = mesh(new THREE.PlaneGeometry(20.6, 9.8), new THREE.MeshBasicMaterial({ map: boardTex }), 0, 13.4, 1.18);
    g.add(face);
    var gold = new THREE.MeshBasicMaterial({ color: 0xffd76a });
    [[0, 19.05, 22.4, 0.3], [0, 7.75, 22.4, 0.3]].forEach(function (b) { g.add(mesh(new THREE.BoxGeometry(b[2], b[3], 1.3), gold, b[0], b[1], 0.6)); });
    [-11.1, 11.1].forEach(function (X) { g.add(mesh(new THREE.BoxGeometry(0.3, 11.6, 1.3), gold, X, 13.4, 0.6)); });
    g.add(mesh(new THREE.BoxGeometry(15, 2.8, 0.8), new THREE.MeshLambertMaterial({ color: 0x1b4f8f }), 0, 20.7, 0.6));
    g.add(mesh(new THREE.PlaneGeometry(14.6, 2.4), new THREE.MeshBasicMaterial({ map: canvasTex(1024, 168, function (x) {
      var q = x.createLinearGradient(0, 0, 0, 168); q.addColorStop(0, '#2f7de1'); q.addColorStop(1, '#17458a');
      x.fillStyle = q; x.fillRect(0, 0, 1024, 168);
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 96px Trebuchet MS, Arial';
      x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillText('CAMP CURIOSITY', 512, 94); x.fillStyle = '#fff'; x.fillText('CAMP CURIOSITY', 512, 88);
    }) }), 0, 20.7, 1.02));
    scene.add(g);
  })();

  function drawBoard(title, a, b, c, msg) {
    var x = boardCtx;
    var bg = x.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#0c2036'); bg.addColorStop(1, '#050c16');
    x.fillStyle = bg;
    x.fillRect(0, 0, 1024, 512);
    bg = x.createLinearGradient(0, 0, 0, 96);
    bg.addColorStop(0, '#ff5a4a'); bg.addColorStop(1, '#b3161c');
    x.fillStyle = bg;
    x.fillRect(0, 0, 1024, 96);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.font = '900 54px Trebuchet MS, Arial';
    x.fillText(title, 512, 66);
    function cell(label, val, X) {
      x.fillStyle = 'rgba(120,180,255,0.1)';
      x.fillRect(X - 150, 130, 300, 226);
      x.strokeStyle = 'rgba(130,190,255,0.35)'; x.lineWidth = 4; x.strokeRect(X - 150, 130, 300, 226);
      x.fillStyle = '#b9d4ea';
      x.font = '700 32px Trebuchet MS, Arial';
      x.fillText(label, X, 190);
      x.fillStyle = '#ffd23a';
      x.font = '900 110px Trebuchet MS, Arial';
      x.shadowColor = '#ff9d1e'; x.shadowBlur = 26;
      x.fillText(String(val), X, 320);
      x.shadowColor = 'transparent'; x.shadowBlur = 0;
    }
    cell('HOME RUNS', a, 180);
    cell('PITCH', b, 512);
    cell('BEST', c, 844);
    x.fillStyle = '#fff';
    x.font = '800 42px Trebuchet MS, Arial';
    x.fillStyle = '#7dffb0';
    x.fillText(msg || '', 512, 450);
    x.fillStyle = 'rgba(0,0,0,0.16)';
    for (var ly = 100; ly < 512; ly += 5) x.fillRect(0, ly, 1024, 1.6);
    boardTex.needsUpdate = true;
  }

  (function lightsAndWorld() {
    var steel = new THREE.MeshPhongMaterial({ color: 0xb7c0c8, shininess: 40 });
    var glow = new THREE.MeshBasicMaterial({ color: 0xfffbe6 });
    var beamMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, map: canvasTex(128, 256, function (x) {
      for (var y = 0; y < 256; y++) {
        var f = y / 256, w = 10 + f * 54, a = 0.11 * Math.pow(1 - f, 1.4) * Math.min(1, f * 7), q = x.createLinearGradient(64 - w, 0, 64 + w, 0);
        q.addColorStop(0, 'rgba(255,244,205,0)'); q.addColorStop(0.5, 'rgba(255,244,205,' + a + ')'); q.addColorStop(1, 'rgba(255,244,205,0)');
        x.fillStyle = q; x.fillRect(0, y, 128, 1);
      }
    }) });
    [[78, 88], [-78, 88], [70, 18], [-70, 18], [34, 136]].forEach(function (q) {
      var g = new THREE.Group();
      g.position.set(q[0], 0, q[1]);
      g.lookAt(0, 8, 30);
      g.add(mesh(new THREE.CylinderGeometry(0.32, 0.55, 36, 10), steel, 0, 18, 0));
      g.add(mesh(new THREE.BoxGeometry(8.2, 4.8, 0.45), new THREE.MeshLambertMaterial({ color: 0x2a3340 }), 0, 37, 0));
      for (var i = 0; i < 15; i++) {
        g.add(mesh(new THREE.CircleGeometry(0.48, 12), glow, -2.9 + (i % 5) * 1.45, 35.6 + Math.floor(i / 5) * 1.35, 0.26));
      }
      // soft beam of light reaching toward the field
      var beam = mesh(new THREE.PlaneGeometry(26, 58), beamMat, 0, 15, 12);
      beam.rotation.x = 0.72;
      beam.renderOrder = 4;
      if (!lowEnd) g.add(beam);
      var halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: canvasTex(64, 64, function (c) {
          var grd = c.createRadialGradient(32, 32, 2, 32, 32, 32);
          grd.addColorStop(0, 'rgba(255,246,210,0.95)');
          grd.addColorStop(0.35, 'rgba(255,220,140,0.35)');
          grd.addColorStop(1, 'rgba(255,220,140,0)');
          c.fillStyle = grd;
          c.fillRect(0, 0, 64, 64);
        }),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      }));
      halo.scale.set(20, 20, 1);
      halo.material.opacity = 0.8;
      halo.position.set(0, 36.5, 0.4);
      g.add(halo);
      scene.add(g);
    });

    // Woods beyond the ballpark, in two layers
    [[176, 34, 0.0, ['#2a3f4e', '#34506a', '#3f5f6e']], [160, 25, 0.37, ['#173a2c', '#1f4d36', '#2b6242']]].forEach(function (L, li) {
      var t = canvasTex(2048, 256, function (x, w, h) {
        for (var row = 0; row < 3; row++) for (var i = 0; i < 74; i++) {
          var px = (i + hash(i + row * 90, 31 + li) * 0.9) * w / 74, sz = 26 + hash(i + row * 90, 33 + li) * 34, base = h - 60 + row * 26, ph = 74 + hash(i, 35 + li + row) * 78 - row * 24;
          for (var o = -w; o <= w; o += w) {
            var X = px + o; if (X < -90 || X > w + 90) continue;
            if (i % 5 === 2) {
              x.fillStyle = L[3][row]; x.beginPath(); x.moveTo(X, base - ph * 1.25); x.lineTo(X + sz * 0.62, base + 40); x.lineTo(X - sz * 0.62, base + 40); x.fill();
            } else {
              for (var b = 0; b < 6; b++) {
                var bx = X + (hash(i * 6 + b, 36) - 0.5) * sz * 1.3, by = base - ph * 0.62 - (hash(i * 6 + b, 37) - 0.4) * sz, br = sz * (0.42 + hash(i * 6 + b, 38) * 0.26);
                var g = x.createRadialGradient(bx + br * 0.4, by - br * 0.6, 1, bx, by, br);
                g.addColorStop(0, li ? '#6f8f5a' : '#8a7f94'); g.addColorStop(0.55, L[3][row]); g.addColorStop(1, L[3][0]);
                x.fillStyle = g; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill();
              }
              x.fillStyle = L[3][0]; x.fillRect(X - sz * 0.5, base - ph * 0.6, sz, ph + 40);
            }
          }
        }
        x.fillStyle = L[3][0]; x.fillRect(0, h - 40, w, 40);
      });
      t.wrapS = THREE.RepeatWrapping; t.repeat.x = 3; t.offset.x = L[2];
      var ring = mesh(new THREE.CylinderGeometry(L[0], L[0], L[1], 64, 1, true), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.35, side: THREE.BackSide, fog: false }), 0, L[1] / 2 - 1, 40);
      ring.renderOrder = -5 + li;
      scene.add(ring);
    });
  })();

  // Cartoon ballplayers: big friendly heads, rounded limbs and real joints.
  function makePerson(opts) {
    var g = new THREE.Group();
    function mat(c, sh) { return new THREE.MeshPhongMaterial({ color: c, shininess: sh || 8, specular: sh ? 0x777777 : 0x1c1c1c }); }
    var skin = mat(opts.skin), shirt = mat(opts.shirt), pants = mat(opts.pants), trim = mat(opts.trim), shoes = mat(0x22262e, 30), sock = mat(opts.trim);
    var white = mat(0xffffff, 60), ink = mat(0x20242c, 80), hair = mat(opts.hair), cap = mat(opts.cap, opts.helmet ? 90 : 10);
    function add(geo, m, x, y, z, sx, sy, sz) { var o = mesh(geo, m, x, y, z); if (sx) o.scale.set(sx, sy, sz); g.add(o); return o; }
    var ball16 = new THREE.SphereGeometry(1, lowEnd ? 12 : 18, lowEnd ? 9 : 14);
    add(ball16, pants, 0, 0.93, 0, 0.2, 0.15, 0.155);
    var prof = [[0.165, 0], [0.18, 0.1], [0.195, 0.25], [0.215, 0.4], [0.19, 0.5], [0.1, 0.56], [0.001, 0.57]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    add(new THREE.LatheGeometry(prof, 20), shirt, 0, 0.98, 0, 1.08, 1, 0.78);
    add(new THREE.CylinderGeometry(0.188, 0.188, 0.045, 20), ink, 0, 1.0, 0, 1.06, 1, 0.8);
    add(new THREE.BoxGeometry(0.06, 0.045, 0.02), mat(0xffd76a, 90), 0, 1.0, 0.155);
    add(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 12), skin, 0, 1.56, 0);
    add(new THREE.TorusGeometry(0.085, 0.014, 8, 20), trim, 0, 1.53, 0).rotation.x = Math.PI / 2;

    var head = new THREE.Group();
    head.position.set(0, 1.74, 0.01);
    g.add(head);
    function hadd(geo, m, x, y, z, sx, sy, sz) { var o = mesh(geo, m, x, y, z); if (sx) o.scale.set(sx, sy, sz); head.add(o); return o; }
    hadd(ball16, skin, 0, 0, 0, 0.17, 0.18, 0.168);
    hadd(ball16, skin, 0, -0.012, 0.168, 0.028, 0.024, 0.028);
    [-1, 1].forEach(function (s) {
      hadd(ball16, skin, s * 0.168, -0.01, 0, 0.03, 0.042, 0.026);
      hadd(ball16, white, s * 0.06, 0.03, 0.143, 0.034, 0.042, 0.02);
      hadd(ball16, ink, s * 0.057, 0.028, 0.161, 0.017, 0.022, 0.009);
      hadd(ball16, new THREE.MeshBasicMaterial({ color: 0xffffff }), s * 0.057 + 0.007, 0.038, 0.169, 0.006, 0.007, 0.004);
      hadd(ball16, mat(0xf08f7c), s * 0.105, -0.045, 0.125, 0.03, 0.018, 0.012);
      var brow = hadd(new THREE.BoxGeometry(0.055, 0.012, 0.012), hair, s * 0.06, 0.085, 0.15); brow.rotation.z = -s * 0.12;
    });
    var smile = hadd(new THREE.TorusGeometry(0.052, 0.009, 6, 16, 2.2), mat(0x9b3b34), 0, -0.045, 0.152);
    smile.rotation.set(-0.25, 0, Math.PI + 0.47);
    hadd(new THREE.SphereGeometry(0.178, 18, 12, 0, Math.PI * 2, 0, 1.75), hair, 0, 0.008, -0.018);
    if (opts.helmet) {
      hadd(new THREE.SphereGeometry(0.198, 24, 16, 0, Math.PI * 2, 0, 1.62), cap, 0, 0.035, -0.005);
      hadd(ball16, cap, -0.15, -0.045, 0.01, 0.06, 0.085, 0.085);
      hadd(new THREE.TorusGeometry(0.197, 0.008, 8, 30), mat(0xffffff), 0, 0.03, -0.005).rotation.x = Math.PI / 2;
    } else {
      hadd(new THREE.SphereGeometry(0.19, 22, 14, 0, Math.PI * 2, 0, 1.5), cap, 0, 0.04, -0.005);
      hadd(ball16, cap, 0, 0.23, -0.005, 0.018, 0.012, 0.018);
    }
    var brim = hadd(new THREE.CylinderGeometry(0.15, 0.158, 0.016, 22, 1, false, -1.35, 2.7), cap, 0, 0.055, 0.1, 1, 1, 1.15); brim.rotation.x = 0.1;
    hadd(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(64, 64, function (x) {
      x.fillStyle = '#ffffff'; x.font = '900 58px Trebuchet MS, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('C', 32, 35);
    }) }), 0, 0.125, 0.182).rotation.x = -0.42;

    // jersey picture wrapped on the back and chest
    function badge(text, z, turn, w) {
      var b = mesh(new THREE.CylinderGeometry(0.229, 0.207, 0.3, 16, 1, true, -0.6, 1.2), new THREE.MeshLambertMaterial({ transparent: true, map: canvasTex(256, 256, function (x) {
        x.fillStyle = opts.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 ' + w + 'px Trebuchet MS, Arial'; x.fillText(text, 128, 136);
      }) }), 0, 1.3, 0);
      b.scale.set(1.08, 1, 0.82); b.rotation.y = turn; g.add(b);
    }
    badge(opts.number, 0, Math.PI, 220);
    badge('CAMP', 0, 0, 74);

    function limb(m, r1, r2) { return mesh(new THREE.CylinderGeometry(r2, r1, 1, 12), m); }
    function joint(m, r) { return mesh(new THREE.SphereGeometry(r, 12, 10), m); }
    function shoe() {
      var o = new THREE.Group();
      var top = mesh(ball16, shoes, 0, 0.02, 0.04); top.scale.set(0.062, 0.055, 0.125); o.add(top);
      var sole = mesh(ball16, white, 0, -0.022, 0.04); sole.scale.set(0.066, 0.02, 0.13); o.add(sole);
      return o;
    }
    var sl = opts.sleeves ? shirt : skin;
    var parts = {
      group: g, head: head,
      lUpper: limb(sl, 0.062, 0.05), lFore: limb(skin, 0.048, 0.038), rUpper: limb(sl, 0.062, 0.05), rFore: limb(skin, 0.048, 0.038),
      lThigh: limb(pants, 0.088, 0.07), lShin: limb(sock, 0.068, 0.046), rThigh: limb(pants, 0.088, 0.07), rShin: limb(sock, 0.068, 0.046),
      lHand: joint(mat(opts.glove), 0.058), rHand: joint(mat(opts.glove), 0.058),
      lElb: joint(sl, 0.051), rElb: joint(sl, 0.051), lKnee: joint(pants, 0.074), rKnee: joint(pants, 0.074),
      lSh: joint(shirt, 0.085), rSh: joint(shirt, 0.085), lShoe: shoe(), rShoe: shoe()
    };
    Object.keys(parts).forEach(function (k) { if (k !== 'group' && k !== 'head') g.add(parts[k]); });
    var UP = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
    parts.placeLimb = function (obj, a, b) {
      d.subVectors(b, a); var len = d.length() || 0.001;
      obj.scale.set(1, len, 1); obj.position.addVectors(a, b).multiplyScalar(0.5);
      obj.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
    };
    parts.arms = function (sL, eL, hL, sR, eR, hR) {
      parts.placeLimb(parts.lUpper, sL, eL); parts.placeLimb(parts.lFore, eL, hL); parts.placeLimb(parts.rUpper, sR, eR); parts.placeLimb(parts.rFore, eR, hR);
      parts.lSh.position.copy(sL); parts.rSh.position.copy(sR); parts.lElb.position.copy(eL); parts.rElb.position.copy(eR); parts.lHand.position.copy(hL); parts.rHand.position.copy(hR);
    };
    parts.legs = function (hL, kL, fL, hR, kR, fR) {
      parts.placeLimb(parts.lThigh, hL, kL); parts.placeLimb(parts.lShin, kL, fL); parts.placeLimb(parts.rThigh, hR, kR); parts.placeLimb(parts.rShin, kR, fR);
      parts.lKnee.position.copy(kL); parts.rKnee.position.copy(kR); parts.lShoe.position.copy(fL); parts.rShoe.position.copy(fR);
    };
    // only the big shapes need to cast shadows
    g.traverse(function (o) { if (o.isMesh) o.castShadow = o.parent !== head || o.scale.x > 0.15 || o.scale.x === 1 && o.position.y < 0.05; });
    return parts;
  }

  var batter = makePerson({ shirt: 0xffffff, pants: 0xf3f1ea, cap: 0xd81f2a, trim: 0xd81f2a, ink: '#d81f2a', number: '7', hair: 0x5a3820, glove: 0xd81f2a, helmet: true, sleeves: true, skin: 0xeab38c });
  batter.group.position.set(-0.92, 0, -0.15);
  scene.add(batter.group);

  var bat = new THREE.Group();
  var wood = canvasTex(64, 256, function (x) {
    x.fillStyle = '#e2ab62';
    x.fillRect(0, 0, 64, 256);
    for (var i = 0; i < 46; i++) {
      x.strokeStyle = 'rgba(130,74,20,' + (0.08 + Math.random() * 0.16) + ')';
      x.beginPath();
      x.moveTo(Math.random() * 64, 0);
      x.lineTo(Math.random() * 64, 256);
      x.stroke();
    }
    x.fillStyle = '#c4161c'; x.fillRect(0, 84, 64, 5); x.fillRect(0, 94, 64, 2);
  });
  bat.add(mesh(new THREE.LatheGeometry([[0.001, 0], [0.032, 0.004], [0.034, 0.018], [0.019, 0.034], [0.018, 0.3], [0.025, 0.46], [0.038, 0.62], [0.042, 0.78], [0.04, 0.88], [0.026, 0.915], [0.001, 0.92]].map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 18), new THREE.MeshPhongMaterial({ map: wood, shininess: 80, specular: 0x886644 })));
  bat.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 12), new THREE.MeshPhongMaterial({ color: 0x23262e, shininess: 10 }), 0, 0.16, 0));
  bat.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
  scene.add(bat);

  var pitcher = makePerson({ shirt: 0x2f7de1, pants: 0xeef1f5, cap: 0x17458a, trim: 0x17458a, ink: '#ffffff', number: '21', hair: 0x231a17, glove: 0xc6865a, helmet: false, sleeves: true, skin: 0xc6865a });
  pitcher.group.position.set(0.15, 0.28, 18.15);
  pitcher.group.scale.setScalar(1.12);
  pitcher.group.rotation.y = Math.PI;
  scene.add(pitcher.group);
  var glove = mesh(new THREE.SphereGeometry(0.13, 14, 12), new THREE.MeshPhongMaterial({ color: 0x9a5a28, shininess: 20 }), 0.28, 1.18, 0.28);
  glove.scale.set(1.1, 0.85, 1.2);
  glove.castShadow = true;
  pitcher.group.add(glove);

  function V(x, y, z) { return new THREE.Vector3(x, y, z); }
  // swing and follow run 0..1, load is the small lean back as the pitch comes in
  function poseBatter(swing, follow, load, t) {
    var g = batter.group;
    var idle = (1 - swing) * (1 - load * 0.7), sway = Math.sin(t * 2.4) * idle, bob = Math.sin(t * 4.8) * 0.008 * idle;
    g.rotation.y = -0.55 - load * 0.22 + swing * 1.55 + follow * 0.22 + sway * 0.03;
    g.position.z = -0.15 - load * 0.06 + swing * 0.14;
    g.position.y = bob - load * 0.012;
    var step = swing * 0.14, bend = 0.03 * load;
    batter.legs(V(-0.13, 0.9, 0.02), V(-0.25 - step * 0.4, 0.49 - bend, 0.12 + load * 0.05), V(-0.31 - step, 0.06 + load * 0.08 * (1 - swing), 0.06),
      V(0.13, 0.9, -0.02), V(0.27 - swing * 0.08, 0.49 - bend, 0.08), V(0.31 - swing * 0.03, 0.06 + swing * 0.05, -0.06));
    var hL = V(-0.08 + swing * 0.35 - follow * 0.14, 1.28 - swing * 0.08 + follow * 0.2 + sway * 0.01, 0.38 - load * 0.12 + swing * 0.1 - follow * 0.12);
    var hR = V(-0.02 + swing * 0.42 - follow * 0.14, 1.22 - swing * 0.1 + follow * 0.2 + sway * 0.01, 0.34 - load * 0.1 + swing * 0.12 - follow * 0.1);
    batter.arms(V(-0.2, 1.42, 0.01), V(-0.27 + follow * 0.08, 1.21 + follow * 0.08, 0.2), hL, V(0.2, 1.42, 0.01), V(0.2 - swing * 0.02, 1.17 + follow * 0.08, 0.2), hR);
    // eyes stay on the ball while the body turns
    batter.head.rotation.y = 0.5 + load * 0.2 - swing * 1.15 - follow * 0.1;
    batter.head.rotation.x = 0.05 - follow * 0.22;

    var hands = hL.clone().add(hR).multiplyScalar(0.5);
    hands.applyAxisAngle(V(0, 1, 0), g.rotation.y);
    bat.position.copy(g.position).add(hands);
    bat.rotation.order = 'YXZ';
    bat.rotation.y = g.rotation.y - 1.2 + swing * 3.3 + follow * 0.75;
    bat.rotation.x = -1.15 + swing * 0.9 + load * 0.12 + sway * 0.09 + Math.sin(t * 6.1) * 0.03 * idle + follow * 0.1;
    bat.rotation.z = 0.2 - swing * 0.4;
    bat.translateY(-0.12);
  }

  // wind: 0..1 through the windup. after: 0..1 once the ball is gone.
  function posePitcher(wind, after, t) {
    var g = pitcher.group;
    var kick = Math.sin(wind * Math.PI) * (1 - after), stride = Math.max(smooth(clamp((wind - 0.45) / 0.5, 0, 1)), after), thr = Math.max(smooth(clamp((wind - 0.55) / 0.42, 0, 1)), after);
    var breathe = Math.sin(t * 2.1) * 0.008 * (1 - wind);
    g.rotation.y = Math.PI - Math.sin(wind * Math.PI) * 0.6 * (1 - after) + after * 0.35;
    g.position.z = 18.15 - stride * 0.7;
    g.position.y = 0.28 - stride * 0.06 + breathe;
    pitcher.legs(V(-0.12, 0.9, 0), V(-0.15, 0.49 + kick * 0.42, 0.08 + kick * 0.24 + stride * 0.18), V(-0.17, 0.06 + kick * 0.45, 0.02 + kick * 0.2 + stride * 0.34),
      V(0.12, 0.9, 0), V(0.17, 0.47, 0.03 - stride * 0.04), V(0.19, 0.06 + after * 0.12, -0.04 - stride * 0.3));
    var up = Math.sin(clamp(thr, 0, 1) * Math.PI);
    var hR = V(lerp(0.06, 0.1, thr) + up * 0.22, lerp(1.2, 0.82, thr) + up * 0.75, lerp(0.26, 0.46, thr) - up * 0.2);
    var eR = V(0.33 - after * 0.04, lerp(1.2, 1.12, thr) + up * 0.36, lerp(0.1, 0.24, thr) - up * 0.12);
    var hL = V(lerp(-0.04, -0.26, thr), 1.2 + kick * 0.1, lerp(0.29, 0.22, thr) + kick * 0.08);
    pitcher.arms(V(-0.2, 1.42, 0), V(-0.31, 1.19, 0.12), hL, V(0.2, 1.42, 0), eR, hR);
    pitcher.head.rotation.y = Math.sin(wind * Math.PI) * 0.5 * (1 - after) - after * 0.3;
    glove.position.set(hL.x - 0.01, hL.y, hL.z + 0.05);
  }

  var ballTex = canvasTex(512, 256, function (x) {
    x.fillStyle = '#fffdf6';
    x.fillRect(0, 0, 512, 256);
    for (var o = 0; o < 2; o++) {
      var cx = 128 + o * 256;
      x.strokeStyle = '#e02430'; x.lineWidth = 6;
      x.beginPath(); x.ellipse(cx, 128, 62, 92, 0, 0, 7); x.stroke();
      x.lineWidth = 4;
      for (var i = 0; i < 34; i++) {
        var a = i / 34 * 6.283, c = Math.cos(a), s = Math.sin(a);
        x.beginPath(); x.moveTo(cx + c * 50, 128 + s * 80 - 5); x.lineTo(cx + c * 74, 128 + s * 104 + 5); x.stroke();
      }
    }
  });
  var ball = mesh(new THREE.SphereGeometry(0.16, 22, 16), new THREE.MeshPhongMaterial({ map: ballTex, emissive: 0x6a665c, shininess: 70 }));
  ball.castShadow = true;
  ball.visible = false;
  scene.add(ball);
  var ballGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: canvasTex(64, 64, function (c) {
      var g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.4, 'rgba(255,230,140,0.35)');
      g.addColorStop(1, 'rgba(255,230,140,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  ballGlow.scale.set(0.95, 0.95, 1);
  ballGlow.visible = false;
  scene.add(ballGlow);

  // A glowing ribbon that follows the ball.
  var TRAIL = 30;
  var trailPts = new Float32Array(TRAIL * 3), ribbon = new Float32Array(TRAIL * 6), ribCol = new Float32Array(TRAIL * 6), ribIx = [];
  for (var ti = 0; ti < TRAIL - 1; ti++) ribIx.push(ti * 2, ti * 2 + 1, ti * 2 + 2, ti * 2 + 2, ti * 2 + 1, ti * 2 + 3);
  var trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(ribbon, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(ribCol, 3));
  trailGeo.setIndex(ribIx);
  var trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  trail.frustumCulled = false;
  trail.visible = false;
  scene.add(trail);
  function resetTrail(p) { for (var i = 0; i < TRAIL; i++) { trailPts[i * 3] = p.x; trailPts[i * 3 + 1] = p.y; trailPts[i * 3 + 2] = p.z; } }
  var trailTick = 0;
  function pushTrail(p) {
    // the game steps 120 times a second; keep every other point so the ribbon is longer
    if (trailTick++ % 2 === 0) trailPts.copyWithin(3, 0, (TRAIL - 1) * 3);
    trailPts[0] = p.x; trailPts[1] = p.y; trailPts[2] = p.z;
  }
  var tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3();
  function drawTrail(hot) {
    if (!trail.visible) return;
    for (var i = 0; i < TRAIL; i++) {
      var a = Math.max(0, i - 1) * 3, b = Math.min(TRAIL - 1, i + 1) * 3, o = i * 3, f = 1 - i / (TRAIL - 1);
      tA.set(trailPts[a] - trailPts[b], trailPts[a + 1] - trailPts[b + 1], trailPts[a + 2] - trailPts[b + 2]);
      tB.set(trailPts[o], trailPts[o + 1], trailPts[o + 2]).sub(camera.position);
      var far = tB.length();
      tC.crossVectors(tA, tB);
      var len = tC.length();
      tC.multiplyScalar(len > 1e-6 ? f * clamp(far * 0.0058, 0.03, 0.6) / len : 0);
      ribbon[i * 6] = trailPts[o] + tC.x; ribbon[i * 6 + 1] = trailPts[o + 1] + tC.y; ribbon[i * 6 + 2] = trailPts[o + 2] + tC.z;
      ribbon[i * 6 + 3] = trailPts[o] - tC.x; ribbon[i * 6 + 4] = trailPts[o + 1] - tC.y; ribbon[i * 6 + 5] = trailPts[o + 2] - tC.z;
      var k = f * f * 0.85;
      for (var e = 0; e < 6; e += 3) { ribCol[i * 6 + e] = k; ribCol[i * 6 + e + 1] = k * (hot ? 0.45 + 0.45 * f : 0.92); ribCol[i * 6 + e + 2] = k * (hot ? 0.1 + 0.5 * f * f : 0.75); }
    }
    trailGeo.attributes.position.needsUpdate = trailGeo.attributes.color.needsUpdate = true;
  }

  var NP = lowEnd ? 900 : 1800;
  var pB = new Float32Array(NP * 3), pM = new Float32Array(NP);
  var pP = new Float32Array(NP * 3).fill(-999);
  var pC = new Float32Array(NP * 4);
  var pV = new Float32Array(NP * 3);
  var pL = new Float32Array(NP);
  var pn = 0;
  var pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pP, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(pC, 4));
  var sparks = new THREE.Points(pg, new THREE.PointsMaterial({
    size: 3.4,
    fog: false,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    map: canvasTex(32, 32, function (x) {
      var g = x.createRadialGradient(16, 16, 1, 16, 16, 16);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.4, 'rgba(255,255,255,.8)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 32, 32);
    })
  }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  function emit(x, y, z, a, b, c, l, r, g, bl) {
    var i = pn; pn = (pn + 1) % NP;
    pP.set([x, y, z], i * 3);
    pV.set([a, b, c], i * 3);
    pC.set([r, g, bl, 1], i * 4);
    pB.set([r, g, bl], i * 3);
    pL[i] = pM[i] = l;
  }
  // Fine sparks and dust for things close to the camera, where the big glowing dots would hide the ball.
  var fine = (function () {
    var N = 160, P = new Float32Array(N * 3).fill(-999), C = new Float32Array(N * 3), B = new Float32Array(N * 3), Q = new Float32Array(N * 3), L = new Float32Array(N), M = new Float32Array(N), k = 0;
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    var pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.17, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, map: sparks.material.map }));
    pts.frustumCulled = false; scene.add(pts);
    return {
      burst: function (x, y, z, n, c) {
        for (var i = 0; i < n; i++) {
          var u = Math.random() * 6.283, v = Math.acos(2 * Math.random() - 1), s = 2 + Math.random() * 6; k = (k + 1) % N;
          P.set([x, y, z], k * 3); B.set(c, k * 3); Q.set([Math.sin(v) * Math.cos(u) * s, Math.cos(v) * s, Math.sin(v) * Math.sin(u) * s + 2], k * 3); L[k] = M[k] = 0.3 + Math.random() * 0.45;
        }
      },
      step: function (dt) {
        for (var i = 0; i < N; i++) if (L[i] > 0) {
          L[i] -= dt; var o = i * 3, f = Math.max(0, L[i] / M[i]);
          if (L[i] <= 0) { P[o + 1] = -999; continue; }
          Q[o + 1] -= 7 * dt;
          for (var e = 0; e < 3; e++) { P[o + e] += Q[o + e] * dt; C[o + e] = B[o + e] * f; }
        }
        g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true;
      }
    };
  })();
  function burst(x, y, z, n, pal) {
    if (z < 12) { fine.burst(x, y, z, n * 2, pal); return; }
    var c = pal || [[1, 0.35, 0.3], [1, 0.85, 0.25], [0.35, 0.8, 1], [0.5, 1, 0.55], [1, 0.5, 0.95]][Math.floor(Math.random() * 5)];
    for (var i = 0; i < n; i++) {
      var u = Math.random() * 6.28, v = Math.acos(2 * Math.random() - 1), s = 8 + Math.random() * 7;
      emit(x, y, z, Math.sin(v) * Math.cos(u) * s, Math.cos(v) * s, Math.sin(v) * Math.sin(u) * s, 1.2 + Math.random() * 0.8, c[0], c[1], c[2]);
    }
  }
  // Fireworks: round shells, rings and stars, each with a bright flash.
  var flashes = [], flashTex = null;
  function firework(x, y, z) {
    var pal = [[1, 0.1, 0.1], [1, 0.78, 0.05], [0.08, 0.55, 1], [0.12, 1, 0.3], [1, 0.14, 0.75], [1, 1, 0.85]];
    var a = pal[Math.floor(Math.random() * 6)], b = pal[Math.floor(Math.random() * 6)], n = lowEnd ? 60 : 110, kind = Math.floor(Math.random() * 3), sp = 15 + Math.random() * 6;
    for (var i = 0; i < n; i++) {
      var u = Math.random() * 6.283, v = Math.acos(2 * Math.random() - 1), s = sp * (0.92 + Math.random() * 0.16), c = i % 3 ? a : b, vx, vy, vz;
      if (kind === 1 && i % 3) { u = i / n * 6.283; vx = Math.cos(u) * s * 1.15; vy = Math.sin(u) * s * 1.15; vz = (Math.random() - 0.5) * 2; }
      else if (kind === 2 && i % 3) { u = i / n * 6.283; s *= 0.62 + 0.5 * Math.abs(Math.cos(u * 2.5)); vx = Math.cos(u + 1.57) * s; vy = Math.sin(u + 1.57) * s; vz = (Math.random() - 0.5) * 2; }
      else { if (i % 3 === 0) s *= 0.5; vx = Math.sin(v) * Math.cos(u) * s; vy = Math.cos(v) * s; vz = Math.sin(v) * Math.sin(u) * s; }
      emit(x, y, z, vx, vy, vz, 1.3 + Math.random() * 0.8, c[0], c[1], c[2]);
    }
    var fl = null, k;
    for (k = 0; k < flashes.length; k++) if (flashes[k].userData.t <= 0) { fl = flashes[k]; break; }
    if (!fl) { fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: ballGlow.material.map, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); flashes.push(fl); scene.add(fl); }
    fl.material.color.setRGB(a[0], a[1], a[2]); fl.position.set(x, y, z); fl.userData.t = 0.35; fl.visible = true;
    skyFlash = 1;
  }
  var skyFlash = 0;
  function stepFlashes(dt) {
    flashes.forEach(function (f) { if (f.userData.t > 0) { f.userData.t -= dt; f.scale.setScalar(12 + (0.35 - f.userData.t) * 90); f.material.opacity = Math.max(0, f.userData.t / 0.35); if (f.userData.t <= 0) f.visible = false; } });
    skyFlash = Math.max(0, skyFlash - dt * 3); hemi.intensity = 0.56 + skyFlash * 0.25;
  }
  // Camera flashes twinkling in the stands
  function snapshots(dt, busy) {
    if (Math.random() < dt * (busy ? 26 : 3)) { var s = crowd.seats[Math.floor(Math.random() * crowd.seats.length)]; emit(s[0], s[1] + 1, s[2], 0, 0.1, 0, 0.13, 1, 1, 1); }
  }
  var shows = [];
  function fireworks(n) {
    for (var i = 0; i < n; i++) shows.push({ t: i * 0.28, x: rand(-50, 50), y: rand(32, 52), z: rand(118, 140) });
  }

  var aimRing = mesh(new THREE.RingGeometry(0.42, 0.5, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false }));
  aimRing.visible = false;
  aimRing.renderOrder = 8;
  scene.add(aimRing);

  var hitFlash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: canvasTex(128, 128, function (x) {
      x.translate(64, 64);
      x.fillStyle = '#fff6c0';
      for (var i = 0; i < 12; i++) {
        x.rotate(Math.PI / 6);
        x.beginPath();
        x.moveTo(-5, 0);
        x.lineTo(0, i % 2 ? -60 : -38);
        x.lineTo(5, 0);
        x.fill();
      }
      x.beginPath(); x.arc(0, 0, 16, 0, 7); x.fill();
    }),
    transparent: true,
    depthTest: false
  }));
  hitFlash.visible = false;
  scene.add(hitFlash);

  var shock = mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  shock.visible = false; shock.renderOrder = 9;
  scene.add(shock);

  var ac = null, crowdGain = null;
  function initAudio() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      var b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate);
      var d = b.getChannelData(0), v = 0;
      for (var i = 0; i < d.length; i++) {
        v = v * 0.96 + (Math.random() * 2 - 1) * 0.04;
        d[i] = v * 5;
      }
      var s = ac.createBufferSource();
      var f = ac.createBiquadFilter();
      s.buffer = b; s.loop = true;
      f.type = 'bandpass'; f.frequency.value = 850; f.Q.value = 0.5;
      crowdGain = ac.createGain();
      crowdGain.gain.value = saved.sound ? 0.04 : 0;
      s.connect(f); f.connect(crowdGain); crowdGain.connect(ac.destination);
      s.start();
    } catch (e) {}
  }
  function tone(f, d, w, ty, g) {
    if (!ac || !saved.sound) return;
    var o = ac.createOscillator(), q = ac.createGain(), t = ac.currentTime + (w || 0);
    o.type = ty || 'sine'; o.frequency.value = f;
    q.gain.setValueAtTime(g || 0.08, t);
    q.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(q); q.connect(ac.destination); o.start(t); o.stop(t + d);
  }
  function noise(d, f, g, ty) {
    if (!ac || !saved.sound) return;
    var n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0);
    for (var i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.3);
    var s = ac.createBufferSource(), q = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = b; q.type = ty || 'lowpass'; q.frequency.value = f; v.gain.value = g;
    s.connect(q); q.connect(v); v.connect(ac.destination); s.start();
  }
  function crack(q) { noise(0.09, 3600, 0.45 + q * 0.5, 'bandpass'); tone(240 + q * 260, 0.1, 0, 'triangle', 0.2); }
  function roar(s) {
    if (!crowdGain || !saved.sound) return;
    var t = ac.currentTime;
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.linearRampToValueAtTime(0.04 + 0.38 * s, t + 0.2);
    crowdGain.gain.linearRampToValueAtTime(0.04, t + 1.3 + 2.2 * s);
  }

  var G = {
    on: false, st: 'menu', t: 0, time: 0,
    hr: 0, n: 0, score: 0, streak: 0, longest: 0,
    diff: saved.diff, speed: saved.speed,
    pitch: null, swingT: -1, judged: false,
    ballVel: new THREE.Vector3(), flying: false, flightT: 0,
    result: null, hold: 0, callT: 0, shake: 0
  };

  var camPos = new THREE.Vector3(0.15, 2.6, -6.4);
  var camLook = new THREE.Vector3(0, 1.5, 16);

  function cfg() {
    var d = DIFF[G.diff];
    return {
      T: d.pitch * SPEED[G.speed],
      window: d.window * (G.speed === 'slow' ? 1.08 : G.speed === 'fast' ? 0.92 : 1),
      perfect: d.perfect,
      move: d.move,
      power: d.power,
      soft: d.soft,
      foul: d.foul
    };
  }

  function callout(text, kind, sec) {
    var el = $('callout');
    el.textContent = text;
    el.className = 'show ' + (kind || '');
    G.callT = sec || 1.3;
  }

  function hud() {
    $('hHR').textContent = String(G.hr);
    $('hPitch').textContent = Math.min(PITCHES, G.n + (G.st === 'result' || G.st === 'over' ? 0 : 1)) + '/' + PITCHES;
    $('hStreak').textContent = String(G.streak);
    $('hLong').textContent = G.longest ? G.longest + ' ft' : '—';
    $('hBest').textContent = 'Best ' + Math.max(saved.best, G.score) + (Math.max(saved.longest, G.longest) ? ' · Longest ' + Math.max(saved.longest, G.longest) + ' ft' : '');
    drawBoard('HOME RUN DERBY', G.hr, Math.min(PITCHES, G.n + 1) + '/' + PITCHES, saved.best, G.streak > 1 ? G.streak + ' IN A ROW' : 'PLAY BALL');
  }

  function menuRecords() {
    $('menuRecords').textContent = 'Best score ' + saved.best + ' · Longest homer ' + (saved.longest ? saved.longest + ' ft' : '—');
  }

  function setMeter(progress, windowN, perfectN, label) {
    var zone = $('meterZone');
    var perfect = $('meterPerfect');
    var ballEl = $('meterBall');
    var left = clamp(1 - windowN, 0, 1) * 100;
    var width = clamp(windowN * 2, 0.08, 0.7) * 100;
    zone.style.left = left + '%';
    zone.style.width = width + '%';
    var pLeft = clamp(1 - perfectN, 0, 1) * 100;
    perfect.style.left = pLeft + '%';
    perfect.style.width = clamp(perfectN * 2, 0.03, 0.3) * 100 + '%';
    ballEl.style.left = clamp(progress, 0, 1.05) * 100 + '%';
    $('meterLabel').textContent = label;
  }

  function startGame() {
    initAudio();
    saved.diff = G.diff;
    saved.speed = G.speed;
    persist();
    G.on = true;
    G.hr = G.n = G.score = G.streak = G.longest = 0;
    G.st = 'ready';
    G.t = 0;
    G.flying = false;
    G.result = null;
    $('menu').hidden = true;
    $('over').hidden = true;
    document.body.classList.add('playing');
    ball.visible = ballGlow.visible = trail.visible = aimRing.visible = false;
    hud();
    callout('Get ready!', 'gold', 1.1);
  }

  function openMenu() {
    G.on = false;
    G.st = 'menu';
    G.flying = false;
    ball.visible = ballGlow.visible = trail.visible = aimRing.visible = false;
    $('over').hidden = true;
    $('menu').hidden = false;
    document.body.classList.remove('playing');
    menuRecords();
    drawBoard('HOME RUN DERBY', 0, '0/10', saved.best, 'WELCOME');
  }

  function finish() {
    G.on = false;
    G.st = 'over';
    var rec = G.score > saved.best;
    if (rec) saved.best = G.score;
    if (G.longest > saved.longest) saved.longest = G.longest;
    persist();
    $('overKicker').textContent = rec && G.score ? 'New best!' : 'Final';
    $('overTitle').textContent = G.hr >= 7 ? 'What a show!' : G.hr >= 3 ? 'Nice hitting!' : 'Good swings!';
    $('overScore').textContent = G.hr + ' HR';
    $('overDetail').textContent = 'Score ' + G.score + ' · Longest ' + (G.longest ? G.longest + ' ft' : '—') + ' · Best ' + saved.best;
    GOALS.rate($('overStars'), G.hr, { easy: [4, 7, 10], normal: [3, 5, 8], hard: [1, 3, 5] }[G.diff], 'home runs');
    $('over').hidden = false;
    document.body.classList.remove('playing');
    drawBoard('HOME RUN DERBY', G.hr, '10/10', saved.best, rec ? 'NEW RECORD!' : 'FINAL');
    if (G.hr) { crowd.cheer(4); roar(1); fireworks(4 + G.hr); }
    menuRecords();
  }

  function nextPitch() {
    if (G.n >= PITCHES) { G.st = 'hold'; G.hold = 1.4; return; }
    G.st = 'ready';
    G.t = 0;
    G.swingT = -1;
    G.judged = false;
    G.flying = false;
    G.result = null;
    ball.visible = ballGlow.visible = trail.visible = aimRing.visible = false;
    hud();
  }

  function launchPitch() {
    var c = cfg();
    var side = (Math.random() - 0.5) * (G.diff === 'easy' ? 0.18 : 0.42);
    G.pitch = {
      T: c.T,
      x: side,
      y: 1.05 + Math.random() * (G.diff === 'easy' ? 0.18 : 0.38),
      move: c.move * (Math.random() < 0.5 ? -1 : 1)
    };
    G.st = 'pitch';
    G.t = 0;
    G.judged = false;
    ball.visible = ballGlow.visible = trail.visible = true;
    ball.position.set(0.2, 2.05, 16.6);
    resetTrail(ball.position);
    noise(0.1, 800, 0.07);
  }

  function pitchPos(u, out) {
    var P = G.pitch;
    var q = u * (1 - u) * 4;
    out.set(
      0.2 + (P.x - 0.2) * u + P.move * q * 0.55,
      2.05 + (P.y - 2.05) * u + 0.28 * q,
      16.6 * (1 - u) + 0.35 * u
    );
    return out;
  }

  function trySwing() {
    if (!G.on) return;
    initAudio();
    if (G.st === 'ready') {
      callout('Wait for the pitch', 'bad', 0.8);
      return;
    }
    if (G.st !== 'pitch' || G.judged || G.swingT >= 0) return;
    G.swingT = G.t;
    noise(0.12, 1400, 0.1, 'bandpass');
  }

  function resolveSwing() {
    if (G.n === 0) sweet = 0;
    var c = cfg();
    var err = G.swingT - G.pitch.T;
    G.judged = true;
    if (Math.abs(err) > c.window) {
      G.streak = 0;
      G.n++;
      callout(err < 0 ? 'Too early' : 'Too late', 'bad', 1.1);
      tone(180, 0.12, 0, 'square', 0.05);
      aimRing.visible = false;
      G.st = 'result';
      G.hold = 1.05;
      hud();
      return;
    }
    var q = 1 - Math.abs(err) / c.window;
    if (G.diff === 'easy') q = Math.max(q, 0.62);
    var perfect = Math.abs(err) <= c.perfect;
    var foulChance = G.diff === 'easy' ? 0 : c.foul * (1 - q);
    var foul = Math.random() < foulChance && Math.abs(err) > c.perfect;
    var dir = clamp(-err / c.window * (G.diff === 'easy' ? 18 : 32) + (Math.random() - 0.5) * 8, -48, 48) * DEG;
    if (foul) dir = (dir < 0 ? -1 : 1) * rand(50, 68) * DEG;
    var up = (G.diff === 'easy' ? 31 : 27) + 6 * q + (Math.random() - 0.5) * (G.diff === 'easy' ? 2.5 : 6);
    up = clamp(up, 20, 38) * DEG;
    var speed = (43 - 12 * (1 - q) * c.soft) * c.power * (perfect ? 1.06 : 1) * (G.diff === 'easy' ? 1.08 : 1);
    G.ballVel.set(Math.sin(dir) * Math.cos(up) * speed, Math.sin(up) * speed, Math.cos(dir) * Math.cos(up) * speed);
    G.flying = true;
    G.flightT = 0;
    G.result = { q: q, perfect: perfect, foul: foul, dist: 0, hr: false, over: false, told: false };
    G.st = 'flight';
    G.t = 0;
    aimRing.visible = false;
    crack(q);
    hitFlash.position.copy(ball.position);
    hitFlash.visible = true;
    hitFlash.userData.t = 0.16;
    shock.position.copy(ball.position); shock.userData.t = 0; shock.visible = true;
    G.shake = perfect ? 0.28 : 0.16;
    burst(ball.position.x, ball.position.y, ball.position.z, perfect ? 40 : 22, perfect ? [1, 0.9, 0.35] : [1, 1, 1]);
    $('flash').style.opacity = perfect ? '0.35' : '0.18';
    if (navigator.vibrate) try { navigator.vibrate(perfect ? 40 : 18); } catch (e) {}
    if (perfect) callout('Perfect!', 'gold', 0.9);
    else if (err < 0) callout('Early — pulled it', 'good', 0.8);
    else callout('Late — pushed it', 'good', 0.8);
  }

  GOALS.setup({ key: 'homerunDerby.goals', list: [
    { id: 'first', name: 'Going, going, gone', tip: 'Hit your first home run.' },
    { id: 'row3', name: 'Three in a row', tip: 'Hit 3 home runs in a row.' },
    { id: 'row6', name: 'On fire', tip: 'Hit 6 home runs in a row.' },
    { id: 'five', name: 'High five', tip: 'Hit 5 home runs in one round.' },
    { id: 'ten', name: 'Perfect ten', tip: 'Hit all 10 pitches out of the park.' },
    { id: 'sweet', name: 'Sweet spot', tip: 'Hit 5 perfect swings in one round.' },
    { id: 'fast', name: 'Bring the heat', tip: 'Hit a home run off a Fast pitch.' },
    { id: 'norm', name: 'Step it up', tip: 'Hit 5 home runs in a round on Normal.' },
    { id: 'hard1', name: 'Tough out', tip: 'Hit a home run on Hard.' },
    { id: 'hard5', name: 'Camp legend', tip: 'Hit 5 home runs in a round on Hard.' }
  ] });
  var sweet = 0;
  function checkGoals(R) {
    if (G.n === 1) sweet = 0;
    if (R.perfect && ++sweet >= 5) GOALS.win('sweet');
    if (!R.hr || R.foul) return;
    GOALS.win('first');
    if (G.streak >= 3) GOALS.win('row3');
    if (G.streak >= 6) GOALS.win('row6');
    if (G.speed === 'fast') GOALS.win('fast');
    if (G.diff === 'hard') GOALS.win('hard1');
    if (G.hr >= 5) { GOALS.win('five'); if (G.diff === 'normal') GOALS.win('norm'); if (G.diff === 'hard') GOALS.win('hard5'); }
    if (G.hr >= 10) GOALS.win('ten');
  }

  function settleFlight() {
    var R = G.result;
    var ft = Math.round(R.dist * 3.28084);
    G.n++;
    if (R.hr && !R.foul) {
      G.hr++;
      G.streak++;
      G.longest = Math.max(G.longest, ft);
      var bonus = 100 + Math.min(G.streak, 8) * 25 + (R.perfect ? 50 : 0);
      G.score += bonus;
      var title = ft > 450 ? 'MONSTER SHOT!' : 'HOME RUN!';
      callout(title + '\n' + ft + ' feet', 'gold', 2.0);
      crowd.cheer(3.2);
      roar(1);
      fireworks(ft > 440 ? 10 : 7);
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, i * 0.1, 'triangle', 0.09); });
      drawBoard('HOME RUN DERBY', G.hr, G.n + '/' + PITCHES, saved.best, ft + ' FT');
    } else {
      G.streak = 0;
      if (R.foul) callout('Foul ball', 'bad', 1.1);
      else if (R.wall) callout('Off the wall!\n' + ft + ' ft', 'good', 1.3);
      else callout((ft > 280 ? 'Deep fly' : 'Base hit') + '\n' + ft + ' ft', 'good', 1.2);
      if (R.wall) roar(0.35);
    }
    hud();
    G.st = 'result';
    G.hold = R.hr ? 2.0 : 1.15;
    checkGoals(R);
  }

  function stepFlight(dt) {
    if (!G.flying) return;
    G.flightT += dt;
    var p = ball.position, v = G.ballVel;
    var s = v.length();
    var k = 0.0058 * s;
    v.x -= v.x * k * dt;
    v.z -= v.z * k * dt;
    v.y -= (9.81 + v.y * k * 0.8 - 0.85 * clamp(s / 42, 0, 1)) * dt;
    var ox = p.x, oz = p.z;
    p.addScaledVector(v, dt);
    ball.rotation.x += dt * 28;
    var a = Math.atan2(p.x, p.z);
    var r = Math.hypot(p.x, p.z);
    var r0 = Math.hypot(ox, oz);
    var fair = Math.abs(a) <= Math.PI / 4;
    var R = G.result;
    if (!R.over && fair && r0 < fenceR(a) && r >= fenceR(a)) {
      if (p.y > 3.2) R.over = true;
      else if (!R.landed) {
        v.x *= -0.28; v.z *= -0.28;
        p.x = Math.sin(a) * (fenceR(a) - 0.2);
        p.z = Math.cos(a) * (fenceR(a) - 0.2);
        R.dist = fenceR(a);
        R.wall = true;
        R.landed = true;
        noise(0.12, 240, 0.45);
      }
    }
    if (p.y < 0.12 && v.y < 0) {
      p.y = 0.12;
      if (!R.landed) {
        R.landed = true;
        R.dist = r;
        R.hr = R.over && fair && !R.foul;
        burst(p.x, 0.3, p.z, R.hr ? 30 : 12, R.hr ? [1, 0.85, 0.3] : [0.7, 0.6, 0.4]);
      }
      v.y *= -0.38; v.x *= 0.62; v.z *= 0.62;
      if (Math.abs(v.y) < 0.7) v.y = 0;
    }
    pushTrail(p);
    ballGlow.position.copy(p);
    if (R.over && fair && !R.foul && !R.told && G.flightT > 1.15) {
      R.told = true;
      R.hr = true;
      R.landed = true;
      R.dist = Math.max(fenceR(a) + 10, r + Math.max(0, v.z) * 0.55);
      settleFlight();
      return;
    }
    if (R.landed && !R.told && (R.hr || G.flightT > 0.35 || Math.abs(v.y) < 0.2)) {
      R.told = true;
      settleFlight();
    }
    if (G.flightT > 6 && !R.told) {
      R.told = true;
      if (!R.dist) R.dist = r;
      R.hr = R.over && fair && !R.foul;
      settleFlight();
    }
  }

  function step(dt) {
    G.time += dt;
    crowd.step(dt, G.time);
    if (G.callT > 0) {
      G.callT -= dt;
      if (G.callT <= 0) $('callout').className = '';
    }
    if (hitFlash.visible) {
      hitFlash.userData.t -= dt;
      hitFlash.scale.setScalar(0.5 + (0.16 - hitFlash.userData.t) * 6);
      if (hitFlash.userData.t <= 0) hitFlash.visible = false;
    }
    if ($('flash').style.opacity > 0) $('flash').style.opacity = Math.max(0, $('flash').style.opacity - dt * 2.2);
    var i;
    for (i = 0; i < NP; i++) {
      if (pL[i] > 0) {
        pL[i] -= dt;
        if (pL[i] <= 0) { pP[i * 3 + 1] = -999; continue; }
        var fd = pL[i] / pM[i], tw = fd > 0.45 ? 1 : fd / 0.45 * (0.65 + 0.35 * Math.sin(G.time * 40 + i));
pC[i * 4 + 3] = tw;
        var dr = 1 - 0.9 * dt;
        pV[i * 3] *= dr; pV[i * 3 + 1] *= dr; pV[i * 3 + 2] *= dr;
        pV[i * 3 + 1] -= 6 * dt;
        pP[i * 3] += pV[i * 3] * dt;
        pP[i * 3 + 1] += pV[i * 3 + 1] * dt;
        pP[i * 3 + 2] += pV[i * 3 + 2] * dt;
      }
    }
    pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
    for (i = shows.length - 1; i >= 0; i--) {
      shows[i].t -= dt;
      if (shows[i].t <= 0) {
        var f = shows.splice(i, 1)[0];
        firework(f.x, f.y, f.z);
        noise(0.35, 360, 0.18);
      }
    }

    if (G.st === 'hold') {
      G.hold -= dt;
      if (G.hold <= 0) finish();
      return;
    }
    if (!G.on) return;
    G.t += dt;

    if (G.st === 'ready') {
      setMeter(0, cfg().window / cfg().T, cfg().perfect / cfg().T, 'Pitcher is winding up');
      if (G.t > 0.95) launchPitch();
    } else if (G.st === 'pitch') {
      var u = G.t / G.pitch.T;
      if (u < 1.2) pitchPos(Math.min(u, 1), ball.position);
      if (u > 1) ball.position.z = 0.35 - (u - 1) * 14;
      ball.rotation.x -= dt * 36;
      pushTrail(ball.position);
      ballGlow.position.copy(ball.position);
      var c = cfg();
      var inWindow = Math.abs(G.t - G.pitch.T) <= c.window;
      var inPerfect = Math.abs(G.t - G.pitch.T) <= c.perfect;
      aimRing.visible = u < 1.08;
      aimRing.position.copy(ball.position);
      aimRing.quaternion.copy(camera.quaternion);
      aimRing.scale.setScalar(0.7 + (1 - clamp(u, 0, 1)) * 2.4);
      aimRing.material.color.setHex(inPerfect ? 0xffd23a : inWindow ? 0x3ee08a : 0xffffff);
      aimRing.material.opacity = 0.35 + 0.55 * u;
      setMeter(clamp(u, 0, 1.08), c.window / c.T, c.perfect / c.T, inPerfect ? 'NOW! Perfect!' : inWindow ? 'NOW!' : u < 0.72 ? 'Watch the ball' : 'Get ready…');
      if (G.swingT >= 0 && !G.judged) {
        if (G.t >= Math.min(G.pitch.T, G.swingT + 0.04)) resolveSwing();
      }
      if (!G.judged && G.t > G.pitch.T + c.window + 0.08) {
        G.judged = true;
        G.streak = 0;
        G.n++;
        callout(G.swingT < 0 ? 'Too late' : 'Miss', 'bad', 1.1);
        G.st = 'result';
        G.hold = 1.0;
        ball.visible = ballGlow.visible = trail.visible = aimRing.visible = false;
        hud();
      }
    } else if (G.st === 'flight') {
      setMeter(1, cfg().window / cfg().T, cfg().perfect / cfg().T, 'Watch it fly!');
      stepFlight(dt);
    } else if (G.st === 'result') {
      G.hold -= dt;
      if (G.flying) stepFlight(dt);
      if (G.hold <= 0) {
        G.flying = false;
        ball.visible = ballGlow.visible = trail.visible = aimRing.visible = false;
        nextPitch();
      }
    }
  }

  // Looks only. Eases every move so nothing snaps between moments of the game.
  var view = { swing: 0, follow: 0, load: 0, wind: 0, after: 0, sw: -1, fov: 0 };
  function pose(dt) {
    var load = G.st === 'pitch' && G.swingT < 0 ? smooth(clamp(G.t / Math.max(0.4, G.pitch.T * 0.7), 0, 1)) : 0;
    if (G.swingT >= 0) { view.sw = view.sw < 0 ? 0.03 : view.sw + dt; } else view.sw = -1;
    if (view.sw >= 0) { view.swing = Math.max(view.swing, smooth(clamp(view.sw / 0.17, 0, 1))); view.follow += ((view.sw > 0.13 ? 1 : 0) - view.follow) * Math.min(1, dt * 9); }
    else { view.swing += (0 - view.swing) * Math.min(1, dt * 6); view.follow += (0 - view.follow) * Math.min(1, dt * 6); }
    view.load += (load - view.load) * Math.min(1, dt * 9);
    poseBatter(view.swing, view.follow, view.load, G.time);
    var wind = G.st === 'ready' && G.on ? clamp(G.t / 0.95, 0, 1) : 0;
    if (G.st === 'pitch') view.after = Math.min(1, view.after + dt * 4); else view.after = Math.max(0, view.after - dt * 2);
    posePitcher(wind, view.after, G.time);
    crowd.draw(G.time);
    snapshots(dt, G.st === 'pitch' || G.st === 'flight');
    stepFlashes(dt);
    fine.step(dt);
    if (shock.visible) { shock.userData.t += dt; var f = shock.userData.t / 0.35; shock.scale.setScalar(0.3 + f * 2.1); shock.material.opacity = 0.9 * (1 - f); shock.quaternion.copy(camera.quaternion); if (f >= 1) shock.visible = false; }
  }

  function cam(dt) {
    var tall = innerHeight > innerWidth;
    var tv = new THREE.Vector3();
    var tq = new THREE.Vector3();
    var kp = 4.5, kl = 6, fv = tall ? 56 : 46;
    if (!G.on && G.st !== 'hold') {
      var a = G.time * 0.08;
      tv.set(Math.sin(a) * 22, 10 + Math.sin(G.time * 0.25) * 1.4, -12 + Math.cos(a) * 7);
      tq.set(0, 4.5, 55);
      kp = kl = 1.3;
      fv = 54;
    } else if ((G.st === 'flight' || (G.st === 'result' && G.flying)) && G.flying) {
      var p = ball.position;
      tv.set(p.x * 0.12, 9.5, -10);
      tq.set(p.x * 0.35, Math.min(16, Math.max(4, p.y * 0.55)), Math.max(36, p.z * 0.72));
      kp = 2.2; kl = 5; fv = tall ? 58 : 50;
    } else {
      tv.set(tall ? 0.05 : 0.2, tall ? 2.85 : 2.35, tall ? -7.1 : -6.2);
      tq.set(0.05, tall ? 1.55 : 1.4, 17);
    }
    if (G.shake > 0) {
      G.shake -= dt;
      tv.x += (Math.random() - 0.5) * G.shake;
      tv.y += (Math.random() - 0.5) * G.shake * 0.6;
    }
    camPos.lerp(tv, 1 - Math.exp(-dt * kp));
    camLook.lerp(tq, 1 - Math.exp(-dt * kl));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.fov += (fv - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
    sky.position.copy(camPos);
    moon.target.position.set(0, 0, G.st === 'flight' ? 28 : 8);
    var ballScale = clamp(ball.position.distanceTo(camPos) * 0.038, 1, 2.6);
    ball.scale.setScalar(G.st === 'pitch' ? Math.max(1.35, ballScale) : G.st === 'flight' || G.flying ? Math.max(2.2, ballScale * 1.8) : Math.max(1.2, ballScale));
    ballGlow.scale.setScalar((G.st === 'pitch' ? 1.15 : 0.9) * ball.scale.x);
  }

  function bindChoices(root, attr, key) {
    Array.prototype.forEach.call(root.querySelectorAll('.choice'), function (btn) {
      btn.addEventListener('click', function () {
        G[key] = btn.getAttribute(attr);
        Array.prototype.forEach.call(root.querySelectorAll('.choice'), function (b) { b.classList.toggle('sel', b === btn); });
      });
    });
  }
  bindChoices($('diffChoices'), 'data-diff', 'diff');
  bindChoices($('speedChoices'), 'data-speed', 'speed');
  Array.prototype.forEach.call($('diffChoices').querySelectorAll('.choice'), function (b) {
    b.classList.toggle('sel', b.getAttribute('data-diff') === G.diff);
  });
  Array.prototype.forEach.call($('speedChoices').querySelectorAll('.choice'), function (b) {
    b.classList.toggle('sel', b.getAttribute('data-speed') === G.speed);
  });

  $('btnPlay').addEventListener('click', startGame);
  $('btnAgain').addEventListener('click', startGame);
  $('btnChange').addEventListener('click', openMenu);
  $('btnMenu').addEventListener('click', openMenu);
  $('btnSound').addEventListener('click', function () {
    saved.sound = !saved.sound;
    persist();
    $('btnSound').textContent = saved.sound ? '🔊' : '🔇';
    if (crowdGain) crowdGain.gain.value = saved.sound ? 0.04 : 0;
  });
  $('btnSound').textContent = saved.sound ? '🔊' : '🔇';

  $('swing').addEventListener('pointerdown', function (e) {
    e.preventDefault();
    e.stopPropagation();
    trySwing();
  });
  renderer.domElement.addEventListener('pointerdown', function (e) {
    if (!G.on) return;
    e.preventDefault();
    trySwing();
  });
  addEventListener('keydown', function (e) {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      if (G.on) { e.preventDefault(); trySwing(); }
      else if (!$('menu').hidden) { e.preventDefault(); startGame(); }
    }
    if (e.key === 'Escape') openMenu();
  });

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  addEventListener('orientationchange', function () { setTimeout(resize, 150); });

  // Colors above are written the way they should look, so convert them once for the renderer.
  (function () {
    var seen = [], c = new THREE.Color();
    scene.traverse(function (o) {
      if (o.isInstancedMesh && o.instanceColor) { var a = o.instanceColor.array; for (var i = 0; i < a.length; i += 3) { c.setRGB(a[i], a[i + 1], a[i + 2]).convertSRGBToLinear(); a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } }
      var m = o.material;
      if (!m || seen.indexOf(m) >= 0) return;
      seen.push(m);
      if (m.color) m.color.convertSRGBToLinear();
      if (m.emissive) m.emissive.convertSRGBToLinear();
    });
    renderer.shadowMap.needsUpdate = true;
  })();

  poseBatter(0, 0, 0, 0);
  posePitcher(0, 0, 0);
  menuRecords();
  drawBoard('HOME RUN DERBY', 0, '0/10', saved.best, 'WELCOME');
  $('load').style.display = 'none';

  // Keeps play smooth: if a phone can't hold a good frame rate, the picture gets slightly softer.
  var ratio = renderer.getPixelRatio(), slowT = 0, slowN = 0, before = 0, keep = ratio, tuneOff = false;
  function tune(ms) {
    if (ms > 250) { slowT = slowN = 0; return; }
    slowT += ms;
    if (++slowN < 50) return;
    var avg = slowT / slowN; slowT = slowN = 0;
    if (tuneOff) return;
    // Some phones cap games at 30 frames a second to save power. If softening didn't help, put it back and stop.
    if (before && avg > before * 0.93) { ratio = keep; renderer.setPixelRatio(ratio); tuneOff = true; return; }
    before = 0;
    if (avg > 23 && ratio > 0.8) { before = avg; keep = ratio; ratio = Math.max(0.8, ratio * 0.8); renderer.setPixelRatio(ratio); }
  }

  // Xbox and other controllers: any main button swings, Menu opens the menu.
  var hintWords = $('meterHint').textContent, buzzed = null;
  PAD.onchange = function () { $('meterHint').textContent = PAD.on ? 'Press A when the ball hits the green zone' : hintWords; };
  function padStep(dt) {
    if (!PAD.poll()) return;
    var h = PAD.hit, menu = $('menu'), over = $('over');
    if (GOALS.pad(dt, PAD)) return;
    if (h.y) $('btnSound').click();
    if (!over.hidden) { if (h.b) openMenu(); else PAD.menu(over, dt, $('btnAgain')); return; }
    if (!menu.hidden) { if (h.menu) startGame(); else PAD.menu(menu, dt, $('btnPlay')); return; }
    PAD.play();
    if (h.menu || h.view) { openMenu(); return; }
    if (h.a || h.b || h.x || h.rt || h.lt || h.rb || h.lb) trySwing();
    if (G.result !== buzzed) { buzzed = G.result; if (G.result && G.flying) PAD.buzz(G.result.perfect ? 220 : 110, G.result.perfect ? 1 : 0.6); }
  }

  var last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    if (!document.hidden) tune(now - last);
    last = now;
    padStep(dt);
    for (var t = dt; t > 0; t -= 1 / 120) step(Math.min(t, 1 / 120));
    pose(dt);
    cam(dt);
    drawTrail(G.flying && G.result && (G.result.perfect || G.result.hr || G.result.over));
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);

  window.HRD = {
    info: function () { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
    G: G,
    start: startGame,
    swing: trySwing,
    cfg: cfg,
    saved: saved,
    bat: bat,
    batter: batter.group,
    pitcher: pitcher.group,
    ball: ball,
    camera: camera,
    forcePerfect: function () {
      if (G.st === 'pitch' && G.pitch) {
        G.swingT = G.pitch.T;
        resolveSwing();
      }
    }
  };
})();
