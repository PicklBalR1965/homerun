(function () {
  'use strict';

  var DEG = Math.PI / 180;
  var PITCHES = 10;
  var STORE = 'homerunDerby.v2';

  var DIFF = {
    easy:   { pitch: 2.55, window: 0.40, perfect: 0.13, move: 0.00, power: 1.12, foul: 0.08 },
    normal: { pitch: 1.85, window: 0.24, perfect: 0.08, move: 0.10, power: 1.04, foul: 0.18 },
    hard:   { pitch: 1.28, window: 0.15, perfect: 0.05, move: 0.22, power: 1.00, foul: 0.28 }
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
  scene.fog = new THREE.Fog(0x1a2d4a, 140, 520);
  var camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 800);

  var hemi = new THREE.HemisphereLight(0xb7d4ff, 0x3a6a30, 0.78);
  var moon = new THREE.DirectionalLight(0xffe2b8, 0.72);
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
  scene.add(hemi, moon, moon.target);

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

  var sky = new THREE.Mesh(
    new THREE.SphereGeometry(500, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'varying vec3 vP;',
        'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }',
        'void main(){',
        '  vec3 d = normalize(vP);',
        '  float h = d.y;',
        '  vec3 top = vec3(0.03,0.06,0.14);',
        '  vec3 mid = vec3(0.10,0.18,0.36);',
        '  vec3 hor = vec3(0.92,0.42,0.22);',
        '  vec3 glow = vec3(0.98,0.72,0.38);',
        '  vec3 col = mix(hor, mid, smoothstep(-0.08, 0.22, h));',
        '  col = mix(col, top, smoothstep(0.18, 0.82, h));',
        '  col += glow * pow(max(0.0, 1.0 - abs(h + 0.02) * 3.2), 3.0) * 0.35;',
        '  float star = hash(d.xz * 80.0 + d.y * 40.0);',
        '  if (h > 0.22 && star > 0.993) col += vec3(0.85, 0.9, 1.0) * (star - 0.993) * 80.0;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    })
  );
  sky.renderOrder = -10;
  scene.add(sky);

  function fenceR(a) { return 102 + 20 * Math.max(0, Math.cos(2 * a)); }

  var grassTex = canvasTex(lowEnd ? 1024 : 2048, lowEnd ? 1024 : 2048, function (x, S) {
    var k = S / 250;
    x.fillStyle = '#2f6a28';
    x.fillRect(0, 0, S, S);
    x.save();
    x.translate(S / 2, S / 2 + 50 * k);
    x.scale(k, k);
    x.save();
    x.beginPath();
    x.moveTo(0, -28);
    for (var a = -50; a <= 50; a += 2) {
      var r = fenceR(clamp(a, -45, 45) * DEG);
      x.lineTo(Math.sin(a * DEG) * r, Math.cos(a * DEG) * r);
    }
    x.closePath();
    x.clip();
    x.fillStyle = '#8b5a32';
    x.fillRect(-180, -50, 360, 240);
    x.beginPath();
    x.moveTo(0, -22);
    for (a = -50; a <= 50; a += 2) {
      r = fenceR(clamp(a, -45, 45) * DEG) - 5;
      x.lineTo(Math.sin(a * DEG) * r, Math.cos(a * DEG) * r);
    }
    x.closePath();
    x.clip();
    x.save();
    x.rotate(Math.PI / 4);
    for (var i = -40; i < 40; i++) {
      for (var j = -40; j < 40; j++) {
        x.fillStyle = (i + j) % 2 ? '#3f9a3a' : '#2f7d30';
        x.fillRect(i * 6, j * 6, 6.04, 6.04);
      }
    }
    x.restore();
    x.restore();
    x.save();
    x.beginPath();
    x.moveTo(0, -1);
    x.lineTo(33, 32);
    x.arc(0, 18.4, 29.2, Math.PI * 0.15, Math.PI * 0.85);
    x.lineTo(-33, 32);
    x.closePath();
    x.clip();
    x.fillStyle = '#b56a38';
    x.beginPath();
    x.arc(0, 18.4, 29.2, 0, 7);
    x.fill();
    x.restore();
    x.fillStyle = '#348433';
    x.save();
    x.rotate(Math.PI / 4);
    x.fillRect(1.7, 1.7, 24.2, 24.2);
    for (i = 0; i < 4; i++) {
      x.fillStyle = i % 2 ? '#2f7830' : '#3a8d36';
      x.fillRect(1.7 + i * 6.05, 1.7, 3.02, 24.2);
    }
    x.restore();
    x.fillStyle = '#b56a38';
    [[0, 0, 4.3], [0, 18.4, 3.0], [19.4, 19.4, 3.3], [-19.4, 19.4, 3.3], [0, 38.8, 3.5]].forEach(function (c) {
      x.beginPath(); x.arc(c[0], c[1], c[2], 0, 7); x.fill();
    });
    x.strokeStyle = '#f4f1e6';
    x.lineWidth = 0.14;
    [-1, 1].forEach(function (s) {
      x.beginPath(); x.moveTo(s * 0.95, 0.95); x.lineTo(s * 78, 78); x.stroke();
    });
    x.lineWidth = 0.1;
    x.strokeRect(0.42, -0.95, 1.2, 1.9);
    x.strokeRect(-1.62, -0.95, 1.2, 1.9);
    x.restore();
    for (i = 0; i < 18000; i++) {
      x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
      x.fillRect(Math.random() * S, Math.random() * S, 1.4, 2.2);
    }
  });
  grassTex.wrapS = grassTex.wrapT = THREE.ClampToEdgeWrapping;
  var field = mesh(new THREE.PlaneGeometry(250, 250), new THREE.MeshLambertMaterial({ map: grassTex }), 0, 0, 50);
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);

  var dirt = new THREE.MeshLambertMaterial({ color: 0xb56a38 });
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
      x.fillStyle = num ? '#0f3b28' : ['#132c4a', '#7a1d24', '#123f2a', '#1a3358'][i % 4];
      x.fillRect(i * pw, 0, pw + 1, h);
      x.fillStyle = '#ffd23a';
      x.fillRect(i * pw, 0, pw + 1, 12);
      x.fillStyle = num ? '#ffd23a' : '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      var fs = num ? 92 : 46;
      do { x.font = '800 ' + fs-- + 'px Trebuchet MS, Arial'; } while (x.measureText(ads[i]).width > pw - 28);
      x.fillText(ads[i], (i + 0.5) * pw, h / 2 + 8);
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
    var rail = new THREE.MeshLambertMaterial({ color: 0xffd23a });
    [-1, 1].forEach(function (s) {
      var a = s * 45 * DEG, r = fenceR(a);
      scene.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 14, 10), rail, Math.sin(a) * r, 7, Math.cos(a) * r));
    });
  })();

  var crowd = (function () {
    var seats = [];
    var steel = new THREE.MeshLambertMaterial({ color: 0x8b97a6 });
    var deck = new THREE.MeshLambertMaterial({ color: 0x3d4d63 });
    var navy = new THREE.MeshLambertMaterial({ color: 0x1a2a3d });
    function stand(x, z, yaw, len, rows, y0) {
      var g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = yaw;
      for (var r = 0; r < rows; r++) {
        g.add(mesh(new THREE.BoxGeometry(len, 0.48, 0.92), r % 2 ? steel : deck, 0, y0 + r * 0.58, r * 0.92));
      }
      g.add(mesh(new THREE.BoxGeometry(len + 0.4, y0 + rows * 0.58 + 1.4, 0.35), navy, 0, (y0 + rows * 0.58) / 2, rows * 0.92 + 0.3));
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
    var bodyG = new THREE.BoxGeometry(0.38, 0.58, 0.28);
    var headG = new THREE.SphereGeometry(0.13, 8, 6);
    var bodies = new THREE.InstancedMesh(bodyG, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
    var heads = new THREE.InstancedMesh(headG, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
    var colors = [0xe23b32, 0xffd23a, 0x2f7de1, 0x2faf62, 0xff8a2a, 0xf4f4f4, 0x8a5ad0, 0x1d2a3a, 0x19b3c7];
    var skins = [0xf0c8a4, 0xe0b089, 0xc6865a, 0x8d5a3b, 0x5c3a28];
    var col = new THREE.Color();
    var m = new THREE.Matrix4();
    var q = new THREE.Quaternion();
    var up = new THREE.Vector3(0, 1, 0);
    var one = new THREE.Vector3(1, 1, 1);
    for (i = 0; i < n; i++) {
      bodies.setColorAt(i, col.setHex(colors[Math.floor(hash(i, 5) * colors.length)]));
      heads.setColorAt(i, col.setHex(skins[Math.floor(hash(i, 6) * skins.length)]));
    }
    bodies.frustumCulled = heads.frustumCulled = false;
    scene.add(bodies, heads);
    var joy = 0, dirty = true;
    function layout(t) {
      for (var i = 0; i < n; i++) {
        var s = seats[i];
        var bounce = joy > 0 ? Math.max(0, Math.sin(t * (8 + hash(i, 8) * 5) + i)) * 0.38 * Math.min(1, joy) : 0;
        q.setFromAxisAngle(up, s[3]);
        m.compose(new THREE.Vector3(s[0], s[1] + 0.32 + bounce, s[2]), q, one);
        bodies.setMatrixAt(i, m);
        m.compose(new THREE.Vector3(s[0], s[1] + 0.78 + bounce, s[2]), q, one);
        heads.setMatrixAt(i, m);
      }
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    }
    layout(0);
    return {
      cheer: function (s) { joy = Math.max(joy, s); dirty = true; },
      step: function (dt, t) {
        if (joy > 0) { joy -= dt; layout(t); dirty = true; }
        else if (dirty) { dirty = false; layout(t); }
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
    scene.add(g);
  })();

  function drawBoard(title, a, b, c, msg) {
    var x = boardCtx;
    x.fillStyle = '#08141f';
    x.fillRect(0, 0, 1024, 512);
    x.fillStyle = '#c81e1e';
    x.fillRect(0, 0, 1024, 96);
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.font = '900 54px Trebuchet MS, Arial';
    x.fillText(title, 512, 66);
    function cell(label, val, X) {
      x.fillStyle = '#9fb7c9';
      x.font = '700 32px Trebuchet MS, Arial';
      x.fillText(label, X, 190);
      x.fillStyle = '#ffd23a';
      x.font = '900 110px Trebuchet MS, Arial';
      x.fillText(String(val), X, 320);
    }
    cell('HOME RUNS', a, 180);
    cell('PITCH', b, 512);
    cell('BEST', c, 844);
    x.fillStyle = '#fff';
    x.font = '800 42px Trebuchet MS, Arial';
    x.fillText(msg || '', 512, 450);
    boardTex.needsUpdate = true;
  }

  (function lightsAndWorld() {
    var steel = new THREE.MeshPhongMaterial({ color: 0xb7c0c8, shininess: 40 });
    var glow = new THREE.MeshBasicMaterial({ color: 0xfff6d2 });
    [[78, 88], [-78, 88], [70, 18], [-70, 18], [34, 136]].forEach(function (q) {
      var g = new THREE.Group();
      g.position.set(q[0], 0, q[1]);
      g.lookAt(0, 8, 30);
      g.add(mesh(new THREE.CylinderGeometry(0.32, 0.55, 36, 10), steel, 0, 18, 0));
      g.add(mesh(new THREE.BoxGeometry(8.2, 4.8, 0.45), new THREE.MeshLambertMaterial({ color: 0x2a3340 }), 0, 37, 0));
      for (var i = 0; i < 15; i++) {
        g.add(mesh(new THREE.CircleGeometry(0.48, 12), glow, -2.9 + (i % 5) * 1.45, 35.6 + Math.floor(i / 5) * 1.35, 0.26));
      }
      var lamp = new THREE.PointLight(0xfff1c8, 0.55, 90, 2);
      lamp.position.set(0, 36, 2);
      g.add(lamp);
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
      halo.scale.set(18, 18, 1);
      halo.position.set(0, 36.5, 0.4);
      g.add(halo);
      scene.add(g);
    });

    var hill = new THREE.MeshLambertMaterial({ color: 0x24384a });
    [[-520, 980, 380], [40, 1100, 460], [560, 980, 360]].forEach(function (h) {
      var m = mesh(new THREE.SphereGeometry(h[2], 24, 10, 0, 6.3, 0, 1.4), hill, h[0], -h[2] * 0.18 - 30, h[1]);
      m.scale.y = 0.28;
      scene.add(m);
    });
  })();

  function makePerson(opts) {
    var g = new THREE.Group();
    var skin = new THREE.MeshLambertMaterial({ color: opts.skin || 0xe0b089 });
    var shirt = new THREE.MeshLambertMaterial({ color: opts.shirt });
    var pants = new THREE.MeshLambertMaterial({ color: opts.pants });
    var shoes = new THREE.MeshLambertMaterial({ color: 0x17191d });
    var cap = new THREE.MeshLambertMaterial({ color: opts.cap });
    var belt = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });

    var hips = mesh(new THREE.SphereGeometry(0.16, 12, 10), pants, 0, 0.92, 0);
    hips.scale.set(1.15, 0.7, 0.85);
    var torso = mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.52, 14), shirt, 0, 1.24, 0);
    torso.scale.z = 0.72;
    var chest = mesh(new THREE.SphereGeometry(0.2, 12, 10), shirt, 0, 1.42, 0.01);
    chest.scale.set(1.05, 0.7, 0.72);
    var neck = mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 10), skin, 0, 1.56, 0);
    var head = mesh(new THREE.SphereGeometry(0.125, 16, 12), skin, 0, 1.72, 0.01);
    head.scale.y = 1.12;
    var nose = mesh(new THREE.SphereGeometry(0.022, 8, 6), skin, 0, 1.71, 0.13);
    var eyeL = mesh(new THREE.SphereGeometry(0.016, 8, 6), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }), -0.04, 1.745, 0.11);
    var eyeR = mesh(new THREE.SphereGeometry(0.016, 8, 6), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }), 0.04, 1.745, 0.11);
    g.add(hips, torso, chest, neck, head, nose, eyeL, eyeR);
    g.add(mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.05, 14), belt, 0, 1.0, 0));

    if (opts.helmet) {
      var helm = mesh(new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, 1.7), new THREE.MeshPhongMaterial({ color: opts.cap, shininess: 80 }), 0, 1.76, 0.01);
      var flap = mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshPhongMaterial({ color: opts.cap, shininess: 80 }), -0.12, 1.68, 0.02);
      var brim = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 14, 1, false, -1.2, 2.4), cap, 0, 1.7, 0.08);
      brim.scale.z = 1.2;
      g.add(helm, flap, brim);
    } else {
      var hat = mesh(new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, 1.35), cap, 0, 1.78, 0);
      var brim2 = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.018, 14, 1, false, -1.4, 2.8), cap, 0, 1.73, 0.07);
      brim2.scale.z = 1.25;
      g.add(hat, brim2);
    }

    function limb(mat, r) {
      var m = mesh(new THREE.CylinderGeometry(r, r * 0.92, 1, 8), mat);
      m.castShadow = true;
      return m;
    }
    function placeLimb(obj, a, b) {
      var dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      var len = Math.hypot(dx, dy, dz) || 0.001;
      obj.scale.set(1, len, 1);
      obj.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len));
    }

    var parts = {
      group: g,
      lUpper: limb(opts.sleeves ? shirt : skin, 0.05),
      lFore: limb(skin, 0.042),
      rUpper: limb(opts.sleeves ? shirt : skin, 0.05),
      rFore: limb(skin, 0.042),
      lThigh: limb(pants, 0.07),
      lShin: limb(pants, 0.058),
      rThigh: limb(pants, 0.07),
      rShin: limb(pants, 0.058),
      lHand: mesh(new THREE.SphereGeometry(0.05, 8, 6), skin),
      rHand: mesh(new THREE.SphereGeometry(0.05, 8, 6), skin),
      lShoe: mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), shoes),
      rShoe: mesh(new THREE.BoxGeometry(0.1, 0.07, 0.24), shoes)
    };
    Object.keys(parts).forEach(function (k) { if (k !== 'group') g.add(parts[k]); });
    parts.placeLimb = placeLimb;
    g.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
    return parts;
  }

  var batter = makePerson({ shirt: 0xf4f1e8, pants: 0xe8e4d8, cap: 0xc4161c, helmet: true, sleeves: false, skin: 0xe0b089 });
  batter.group.position.set(-0.92, 0, -0.15);
  var jersey = mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, function (x) {
      x.fillStyle = '#f4f1e8';
      x.fillRect(0, 0, 128, 128);
      x.fillStyle = '#c4161c';
      x.font = '900 84px Trebuchet MS, Arial';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('7', 64, 70);
    }),
    transparent: true
  }), 0, 1.28, -0.15);
  jersey.rotation.y = Math.PI;
  batter.group.add(jersey);
  scene.add(batter.group);

  var bat = new THREE.Group();
  var wood = canvasTex(64, 256, function (x) {
    x.fillStyle = '#d7a15a';
    x.fillRect(0, 0, 64, 256);
    for (var i = 0; i < 40; i++) {
      x.strokeStyle = 'rgba(120,70,20,' + (0.08 + Math.random() * 0.12) + ')';
      x.beginPath();
      x.moveTo(Math.random() * 64, 0);
      x.lineTo(Math.random() * 64, 256);
      x.stroke();
    }
  });
  bat.add(mesh(new THREE.CylinderGeometry(0.018, 0.034, 0.86, 12), new THREE.MeshPhongMaterial({ map: wood, shininess: 50 }), 0, 0.43, 0));
  bat.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 10), new THREE.MeshLambertMaterial({ color: 0x1a1a1a }), 0, 0.08, 0));
  scene.add(bat);

  var pitcher = makePerson({ shirt: 0x1d4f8c, pants: 0xd9dde2, cap: 0x12305a, helmet: false, sleeves: true, skin: 0xc6865a });
  pitcher.group.position.set(0.15, 0.28, 18.15);
  pitcher.group.scale.setScalar(1.12);
  pitcher.group.rotation.y = Math.PI;
  scene.add(pitcher.group);
  var glove = mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshLambertMaterial({ color: 0x7a4a22 }), 0.28, 1.18, 0.28);
  glove.scale.set(1.1, 0.8, 1.2);
  pitcher.group.add(glove);

  function poseBatter(swingT, load) {
    var g = batter.group;
    var swing = swingT < 0 ? 0 : smooth(clamp(swingT / 0.18, 0, 1));
    var follow = swingT > 0.22 ? smooth(clamp((swingT - 0.22) / 0.35, 0, 1)) : 0;
    g.rotation.y = -0.55 - load * 0.18 + swing * 1.55 - follow * 0.35;
    g.position.z = -0.15 - load * 0.04 + swing * 0.08;

    var hipL = new THREE.Vector3(-0.16, 0.92, 0.02);
    var hipR = new THREE.Vector3(0.16, 0.92, -0.02);
    var kneeL = new THREE.Vector3(-0.28, 0.5, 0.08);
    var kneeR = new THREE.Vector3(0.26, 0.5, -0.06);
    var footL = new THREE.Vector3(-0.32, 0.06, 0.1);
    var footR = new THREE.Vector3(0.3, 0.06, -0.08);
    batter.placeLimb(batter.lThigh, hipL, kneeL);
    batter.placeLimb(batter.lShin, kneeL, footL);
    batter.placeLimb(batter.rThigh, hipR, kneeR);
    batter.placeLimb(batter.rShin, kneeR, footR);
    batter.lShoe.position.copy(footL);
    batter.rShoe.position.copy(footR);

    var shL = new THREE.Vector3(-0.22, 1.42, 0);
    var shR = new THREE.Vector3(0.22, 1.42, 0);
    var handL = new THREE.Vector3(-0.08 + swing * 0.35, 1.28 - swing * 0.08, 0.38 - load * 0.12 + swing * 0.1);
    var handR = new THREE.Vector3(-0.02 + swing * 0.42, 1.22 - swing * 0.1, 0.34 - load * 0.1 + swing * 0.12);
    var elbL = new THREE.Vector3(-0.28, 1.22, 0.16);
    var elbR = new THREE.Vector3(0.18 - swing * 0.1, 1.18, 0.18);
    batter.placeLimb(batter.lUpper, shL, elbL);
    batter.placeLimb(batter.lFore, elbL, handL);
    batter.placeLimb(batter.rUpper, shR, elbR);
    batter.placeLimb(batter.rFore, elbR, handR);
    batter.lHand.position.copy(handL);
    batter.rHand.position.copy(handR);

    var hands = handL.clone().add(handR).multiplyScalar(0.5);
    hands.applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y);
    bat.position.copy(g.position).add(hands);
    bat.rotation.order = 'YXZ';
    bat.rotation.y = g.rotation.y - 1.2 + swing * 3.3;
    bat.rotation.x = -1.15 + swing * 0.9;
    bat.rotation.z = 0.2 - swing * 0.4;
  }

  function posePitcher(t, throwing) {
    var g = pitcher.group;
    var wind = throwing ? clamp(t, 0, 1) : 0;
    g.rotation.y = Math.PI - Math.sin(wind * Math.PI) * 0.55;
    g.position.z = 18.15 - smooth(clamp((wind - 0.45) / 0.4, 0, 1)) * 0.7;

    var hipL = new THREE.Vector3(-0.12, 0.92, 0);
    var hipR = new THREE.Vector3(0.12, 0.92, 0);
    var kick = throwing ? Math.sin(clamp(wind, 0, 1) * Math.PI) : 0;
    var kneeL = new THREE.Vector3(-0.14, 0.5 + kick * 0.35, 0.04 + kick * 0.18);
    var kneeR = new THREE.Vector3(0.16, 0.5, -0.02);
    var footL = new THREE.Vector3(-0.16, 0.06 + kick * 0.42, 0.02 + kick * 0.28);
    var footR = new THREE.Vector3(0.18, 0.06, -0.04);
    pitcher.placeLimb(pitcher.lThigh, hipL, kneeL);
    pitcher.placeLimb(pitcher.lShin, kneeL, footL);
    pitcher.placeLimb(pitcher.rThigh, hipR, kneeR);
    pitcher.placeLimb(pitcher.rShin, kneeR, footR);
    pitcher.lShoe.position.copy(footL);
    pitcher.rShoe.position.copy(footR);

    var shL = new THREE.Vector3(-0.22, 1.42, 0);
    var shR = new THREE.Vector3(0.22, 1.42, 0);
    var throwAmt = throwing ? smooth(clamp((wind - 0.35) / 0.5, 0, 1)) : 0;
    var handR = new THREE.Vector3(0.22 - throwAmt * 0.1, 1.2 + Math.sin(throwAmt * Math.PI) * 0.55, 0.2 + throwAmt * 0.45);
    var handL = new THREE.Vector3(-0.28, 1.18, 0.28);
    var elbR = new THREE.Vector3(0.32, 1.28 + throwAmt * 0.2, 0.05);
    var elbL = new THREE.Vector3(-0.3, 1.22, 0.12);
    pitcher.placeLimb(pitcher.rUpper, shR, elbR);
    pitcher.placeLimb(pitcher.rFore, elbR, handR);
    pitcher.placeLimb(pitcher.lUpper, shL, elbL);
    pitcher.placeLimb(pitcher.lFore, elbL, handL);
    pitcher.rHand.position.copy(handR);
    pitcher.lHand.position.copy(handL);
    glove.position.set(-0.3, 1.16, 0.3);
  }

  var ballTex = canvasTex(128, 64, function (x) {
    x.fillStyle = '#fbfaf4';
    x.fillRect(0, 0, 128, 64);
    x.strokeStyle = '#d0202a';
    x.lineWidth = 3;
    [0, 64].forEach(function (o) {
      x.beginPath();
      x.ellipse(32 + o, 32, 15, 24, 0, 0, 7);
      x.stroke();
    });
  });
  var ball = mesh(new THREE.SphereGeometry(0.16, 22, 16), new THREE.MeshPhongMaterial({ map: ballTex, emissive: 0x4a4638, shininess: 50 }));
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

  var TRAIL = 28;
  var trailPos = new Float32Array(TRAIL * 3);
  var trailCol = new Float32Array(TRAIL * 3);
  for (var ti = 0; ti < TRAIL; ti++) {
    var fade = 1 - ti / TRAIL;
    trailCol[ti * 3] = 1;
    trailCol[ti * 3 + 1] = 0.92 * fade + 0.08;
    trailCol[ti * 3 + 2] = 0.45 * fade;
  }
  var trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  var trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false }));
  trail.frustumCulled = false;
  trail.visible = false;
  scene.add(trail);
  function resetTrail(p) {
    for (var i = 0; i < TRAIL; i++) {
      trailPos[i * 3] = p.x; trailPos[i * 3 + 1] = p.y; trailPos[i * 3 + 2] = p.z;
    }
    trailGeo.attributes.position.needsUpdate = true;
  }
  function pushTrail(p) {
    trailPos.copyWithin(3, 0, (TRAIL - 1) * 3);
    trailPos[0] = p.x; trailPos[1] = p.y; trailPos[2] = p.z;
    trailGeo.attributes.position.needsUpdate = true;
  }

  var NP = 700;
  var pP = new Float32Array(NP * 3).fill(-999);
  var pC = new Float32Array(NP * 3);
  var pV = new Float32Array(NP * 3);
  var pL = new Float32Array(NP);
  var pn = 0;
  var pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pP, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(pC, 3));
  var sparks = new THREE.Points(pg, new THREE.PointsMaterial({
    size: 2.4,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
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
    pC.set([r, g, bl], i * 3);
    pL[i] = l;
  }
  function burst(x, y, z, n, pal) {
    var c = pal || [[1, 0.35, 0.3], [1, 0.85, 0.25], [0.35, 0.8, 1], [0.5, 1, 0.55], [1, 0.5, 0.95]][Math.floor(Math.random() * 5)];
    for (var i = 0; i < n; i++) {
      var u = Math.random() * 6.28, v = Math.acos(2 * Math.random() - 1), s = 8 + Math.random() * 7;
      emit(x, y, z, Math.sin(v) * Math.cos(u) * s, Math.cos(v) * s, Math.sin(v) * Math.sin(u) * s, 1.2 + Math.random() * 0.8, c[0], c[1], c[2]);
    }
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

  function rememberRecords() {
    var changed = false;
    if (G.score > saved.best) { saved.best = G.score; changed = true; }
    if (G.longest > saved.longest) { saved.longest = G.longest; changed = true; }
    if (changed) persist();
  }

  function openMenu() {
    rememberRecords();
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
    var speed = (31 + 12 * q) * c.power * (perfect ? 1.06 : 1) * (G.diff === 'easy' ? 1.08 : 1);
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
    G.shake = perfect ? 0.28 : 0.16;
    burst(ball.position.x, ball.position.y, ball.position.z, perfect ? 40 : 22, perfect ? [1, 0.9, 0.35] : [1, 1, 1]);
    $('flash').style.opacity = perfect ? '0.35' : '0.18';
    if (navigator.vibrate) try { navigator.vibrate(perfect ? 40 : 18); } catch (e) {}
    if (perfect) callout('Perfect!', 'gold', 0.9);
    else if (err < 0) callout('Early — pulled it', 'good', 0.8);
    else callout('Late — pushed it', 'good', 0.8);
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
      rememberRecords();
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
      hitFlash.scale.setScalar(0.4 + (0.16 - hitFlash.userData.t) * 4);
      if (hitFlash.userData.t <= 0) hitFlash.visible = false;
    }
    if ($('flash').style.opacity > 0) $('flash').style.opacity = Math.max(0, $('flash').style.opacity - dt * 2.2);
    var i;
    for (i = 0; i < NP; i++) {
      if (pL[i] > 0) {
        pL[i] -= dt;
        if (pL[i] <= 0) { pP[i * 3 + 1] = -999; continue; }
        pV[i * 3 + 1] -= 6 * dt;
        pP[i * 3] += pV[i * 3] * dt;
        pP[i * 3 + 1] += pV[i * 3 + 1] * dt;
        pP[i * 3 + 2] += pV[i * 3 + 2] * dt;
      }
    }
    pg.attributes.position.needsUpdate = true;
    for (i = shows.length - 1; i >= 0; i--) {
      shows[i].t -= dt;
      if (shows[i].t <= 0) {
        var f = shows.splice(i, 1)[0];
        burst(f.x, f.y, f.z, 70);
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

  function pose(dt) {
    var load = G.st === 'pitch' ? smooth(clamp(G.t / Math.max(0.4, G.pitch.T * 0.7), 0, 1)) : 0;
    var swingT = G.swingT >= 0 ? (G.st === 'pitch' ? G.t - G.swingT : 0.4) : -1;
    if (G.st === 'flight' || G.st === 'result') swingT = 0.45;
    poseBatter(swingT, load);
    var wind = 0;
    if (G.st === 'ready') wind = clamp(G.t / 0.95, 0, 1);
    else if (G.st === 'pitch') wind = 1;
    posePitcher(wind, G.st === 'ready' || G.st === 'pitch');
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

  poseBatter(-1, 0);
  posePitcher(0, false);
  menuRecords();
  drawBoard('HOME RUN DERBY', 0, '0/10', saved.best, 'WELCOME');
  $('load').style.display = 'none';

  var last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    for (var t = dt; t > 0; t -= 1 / 120) step(Math.min(t, 1 / 120));
    pose(dt);
    cam(dt);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);

  window.HRD = {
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
