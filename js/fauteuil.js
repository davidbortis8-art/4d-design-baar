/* 3D-Fauteuil: zerlegt sich beim Scrollen und wird Schicht für Schicht neu gepolstert. */
(function () {
  'use strict';
  var T = window.THREE, stage = document.querySelector('[data-fauteuil]');
  if (!stage) return;
  var canvas = stage.querySelector('canvas');
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var renderer;
  try { if (!T) throw 0; renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { document.documentElement.classList.add('no-webgl'); return; }

  var small = innerWidth < 800;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  var scene = new T.Scene(), cam = new T.PerspectiveCamera(27, 1, 0.1, 60);
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  /* Studiolicht als Umgebung */
  (function () {
    var s = new T.Scene(), box = new T.BoxGeometry(1, 1, 1);
    s.add(new T.Mesh(new T.SphereGeometry(12, 24, 16), new T.MeshBasicMaterial({ color: 0x8d989d, side: T.BackSide })));
    [[0, 8, 1, 7, .3, 5, 7], [-8, 2, 3, .3, 6, 5, 4], [8, 1, 1, .3, 5, 3, 2.2], [0, -7, 0, 14, .3, 14, .35]].forEach(function (l) {
      var m = new T.Mesh(box, new T.MeshBasicMaterial()); m.material.color.setScalar(l[6]); m.position.set(l[0], l[1], l[2]); m.scale.set(l[3], l[4], l[5]); s.add(m);
    });
    var p = new T.PMREMGenerator(renderer); scene.environment = p.fromScene(s, .035).texture; p.dispose();
  })();
  var key = new T.DirectionalLight(0xfff4e4, 2.1); key.position.set(-3.2, 5.5, 4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .02;
  var sc = key.shadow.camera; sc.left = sc.bottom = -3; sc.right = sc.top = 3; sc.far = 14; scene.add(key);

  /* ---------- Texturen (gezeichnet, keine Dateien) ---------- */
  function tex(size, draw, rep, srgb) {
    var c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    var t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8;
    if (srgb !== false) t.colorSpace = T.SRGBColorSpace; return t;
  }
  function weave(g, n) {
    g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
    for (var y = 0; y < n; y += 4) for (var x = 0; x < n; x += 4) { var v = ((x + y) / 4) % 2 ? 165 : 85; v += rnd() * 40 - 20; g.fillStyle = 'rgb(' + [v, v, v].map(Math.round) + ')'; g.fillRect(x, y, 4, 4); }
  }
  var bumpWeave = tex(256, weave, 5, false);
  var bumpLeather = tex(512, function (g, n) {
    g.fillStyle = '#999'; g.fillRect(0, 0, n, n);
    for (var i = 0; i < 5200; i++) { var x = rnd() * n, y = rnd() * n, r = 2 + rnd() * 5; g.strokeStyle = 'rgba(40,40,40,.35)'; g.beginPath(); g.ellipse(x, y, r, r * .7, rnd() * 3, 0, 6.3); g.stroke(); }
  }, 1.6, false);
  var wood = tex(512, function (g, n) {
    g.fillStyle = '#5a321c'; g.fillRect(0, 0, n, n);
    for (var i = 0; i < 420; i++) { var x = rnd() * n; g.strokeStyle = rnd() > .5 ? 'rgba(30,12,4,.28)' : 'rgba(150,92,52,.2)'; g.lineWidth = .5 + rnd() * 2.4; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + rnd() * 16 - 8, n * .3, x + rnd() * 16 - 8, n * .7, x, n); g.stroke(); }
  }, 1);
  function stripes(base, bands) {
    return tex(512, function (g, n) {
      g.fillStyle = base; g.fillRect(0, 0, n, n);
      bands.forEach(function (b) { g.fillStyle = b[2]; g.fillRect(b[0] * n, 0, b[1] * n, n); });
      g.globalAlpha = .1; for (var y = 0; y < n; y += 3) { g.fillStyle = y % 2 ? '#000' : '#fff'; g.fillRect(0, y, n, 1); }
    }, 1.9);
  }
  var fabrics = {
    streifen: { map: stripes('#a9b394', [[0, .2, '#5f6650'], [.05, .02, '#c8c79c'], [.13, .02, '#c8c79c'], [.36, .035, '#6f785c'], [.45, .1, '#8b9676'], [.62, .035, '#6f785c'], [.8, .012, '#d9d6ae'], [.88, .012, '#d9d6ae']]), rough: .92, bump: bumpWeave, bs: .6 },
    blau: { color: '#0a4a78', rough: .95, bump: bumpWeave, bs: .7, sheen: '#2f7fae' },
    cognac: { color: '#9c4f1f', rough: .42, bump: bumpLeather, bs: 1.1 },
    leinen: { color: '#d8d3c4', rough: .95, bump: bumpWeave, bs: 1.1 }
  };

  /* ---------- Geometrie ---------- */
  function outline(a, b, n, th, trap) {
    var c = Math.cos(th), s = Math.sin(th), x = a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), z = b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    return [b ? x * (1 + (trap || 0) * z / b) : 0, z];
  }
  function geo(pos, uv, idx) {
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  /* gewölbtes Polster: o = {a,b,n,h,dome,trap,lump,tuft} */
  function pad(o) {
    var R = 30, S = 120, pos = [], uv = [], idx = [], m = o.m || 3.2;
    for (var i = 0; i <= R; i++) for (var j = 0; j <= S; j++) {
      var f = i / R * Math.PI / 2, r = Math.pow(Math.sin(f), 2 / m), y = o.h * Math.pow(Math.max(0, Math.cos(f)), 2 / m), p = outline(o.a * r, o.b * r, o.n, j / S * Math.PI * 2, o.trap);
      y += (o.dome || 0) * (1 - r * r);
      if (o.lump) y += o.lump * (Math.sin(p[0] * 9 + 1) * Math.sin(p[1] * 8) + .6 * Math.sin(p[0] * 17) * Math.cos(p[1] * 19)) * (1 - r * .5);
      (o.tuft || []).forEach(function (k) { var d = (p[0] - k[0]) * (p[0] - k[0]) + (p[1] - k[1]) * (p[1] - k[1]); y -= .085 * Math.exp(-d / .009) + .03 * Math.exp(-d / .05); });
      pos.push(p[0], y, p[1]); uv.push(p[0] * .5 + .5, p[1] * .5 + .5 - (i > R * .8 ? y * .5 : 0));
    }
    for (i = 0; i < R; i++) for (j = 0; j < S; j++) { var q = i * (S + 1) + j; idx.push(q, q + 1, q + S + 1, q + 1, q + S + 2, q + S + 1); }
    return geo(pos, uv, idx);
  }
  /* geschlossener Rahmen mit profiliertem Querschnitt */
  function ring(a, b, n, trap, sec) {
    var S = 140, pos = [], uv = [], idx = [], K = sec.length;
    for (var j = 0; j <= S; j++) {
      var th = j / S * Math.PI * 2, p = outline(a, b, n, th, trap), q = outline(a, b, n, th + .012, trap), tx = q[0] - p[0], tz = q[1] - p[1], l = Math.hypot(tx, tz) || 1, nx = tz / l, nz = -tx / l;
      for (var k = 0; k <= K; k++) { var s = sec[k % K]; pos.push(p[0] + nx * s[0], s[1], p[1] + nz * s[0]); uv.push(k / K, j / S * 6); }
    }
    for (j = 0; j < S; j++) for (k = 0; k < K; k++) { var u = j * (K + 1) + k; idx.push(u, u + 1, u + K + 1, u + 1, u + K + 2, u + K + 1); }
    return geo(pos, uv, idx);
  }
  function oval(w, h, bx) { var r = []; for (var i = 0; i < 16; i++) { var t = -i / 16 * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); r.push([w * Math.sign(c) * Math.pow(Math.abs(c), 2 / bx), h * Math.sign(s) * Math.pow(Math.abs(s), 2 / bx)]); } return r; }
  function sweep(pts, rad, seg) {
    var c = new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); })), N = seg || 44, M = 14, fr = c.computeFrenetFrames(N, false), pos = [], uv = [], idx = [];
    for (var i = 0; i <= N; i++) { var P = c.getPointAt(i / N), r = rad(i / N); for (var j = 0; j <= M; j++) { var t = j / M * Math.PI * 2, A = fr.normals[i], B = fr.binormals[i]; pos.push(P.x + r * (Math.cos(t) * A.x + Math.sin(t) * B.x), P.y + r * (Math.cos(t) * A.y + Math.sin(t) * B.y), P.z + r * (Math.cos(t) * A.z + Math.sin(t) * B.z)); uv.push(j / M, i / N * 2); } }
    for (i = 0; i < N; i++) for (j = 0; j < M; j++) { var q = i * (M + 1) + j; idx.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2); }
    return geo(pos, uv, idx);
  }
  function mesh(g, m, par) { var x = new T.Mesh(g, m); x.castShadow = x.receiveShadow = true; par.add(x); return x; }

  var chair = new T.Group(); scene.add(chair);
  var A = 1, B = .92, TR = .09, D = T.DoubleSide;
  var mWood = new T.MeshStandardMaterial({ map: wood, roughness: .38, side: D, envMapIntensity: .9 });

  /* Holzgestell */
  mesh(ring(A - .02, B - .02, 6, TR, oval(.075, .13, 4)), mWood, chair);
  [-1, 1].forEach(function (s) {
    mesh(sweep([[s * .99, .06, .86], [s * 1.07, -.22, .95], [s * 1.0, -.62, .9], [s * .97, -.92, .89], [s * 1.02, -1.08, .97]], function (t) { return t < .28 ? .125 - t * .1 : t > .86 ? .046 + (t - .86) * .28 : .1 - (t - .28) * .094; }), mWood, chair);
    mesh(sweep([[s * .82, .1, -.86], [s * .83, -.35, -.9], [s * .85, -.75, -1.02], [s * .87, -1.1, -1.22]], function (t) { return .1 - t * .045; }), mWood, chair);
    mesh(sweep([[s * .8, .02, -.86], [s * .78, .35, -.9], [s * .69, .72, -.99], [s * .6, .98, -1.05]], function (t) { return .088 - t * .02; }), mWood, chair);
    /* Armlehne */
    mesh(sweep([[s * .74, 1.08, -1.02], [s * .98, .98, -.72], [s * 1.12, .92, -.2], [s * 1.13, .9, .2], [s * 1.12, .8, .38], [s * 1.05, .52, .3], [s * 1.04, .2, .34], [s * 1.02, .02, .42]], function (t) { return .058 + .022 * Math.sin(t * 9) * Math.sin(t * 9); }, 70), mWood, chair);
    var knob = mesh(new T.SphereGeometry(.088, 20, 16), mWood, chair); knob.position.set(s * 1.125, .85, .35); knob.scale.set(1, .85, 1.1);
  });
  var back = new T.Group(); back.position.set(0, 1.47, -1.1); back.rotation.x = Math.PI / 2 - .2; chair.add(back); /* lokale y-Achse zeigt nach vorn */
  mesh(ring(.8, .84, 2.7, 0, oval(.072, .085, 2.6)), mWood, back);
  var crest = mesh(sweep([[-.34, .02, -.86], [-.16, .05, -.94], [0, .07, -.98], [.16, .05, -.94], [.34, .02, -.86]], function (t) { return .035 + .06 * Math.sin(t * Math.PI); }), mWood, back);
  crest.scale.y = 1.1;

  /* Schichten */
  var layers = [];
  function layer(y) { var g = new T.Group(); g.userData.y = y; chair.add(g); var b = new T.Group(); back.add(b); var l = { seat: g, back: b, y: y }; layers.push(l); return l; }

  /* 1 Federn */
  var L = layer(0), steel = new T.MeshStandardMaterial({ color: 0xb9a58a, metalness: .85, roughness: .3 }), twine = new T.MeshStandardMaterial({ color: 0xd9c39a, roughness: 1 });
  (function () {
    var pts = []; for (var i = 0; i <= 150; i++) { var s = i / 150, r = .105 + .16 * Math.pow(2 * s - 1, 2) * .55, t = s * Math.PI * 2 * 5; pts.push(new T.Vector3(r * Math.cos(t), s * .42 - .05, r * Math.sin(t))); }
    var g = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 190, .0125, 6), P = [-.56, 0, .56];
    P.forEach(function (x) { P.forEach(function (z) { mesh(g, steel, L.seat).position.set(x * (1 + .06 * z), 0, z * .92); }); });
    var h = .385;
    function cord(a, b) { var c = new T.CatmullRomCurve3([new T.Vector3(a[0], .1, a[1]), new T.Vector3(a[0] * .72, h, a[1] * .72), new T.Vector3((a[0] + b[0]) / 2, h + .012, (a[1] + b[1]) / 2), new T.Vector3(b[0] * .72, h, b[1] * .72), new T.Vector3(b[0], .1, b[1])]); mesh(new T.TubeGeometry(c, 40, .011, 6), twine, L.seat); }
    P.forEach(function (p) { cord([-.93, p], [.93, p]); cord([p, -.86], [p, .86]); });
    cord([-.86, -.8], [.86, .8]); cord([-.86, .8], [.86, -.8]);
  })();

  function fibres(g, count, len, cols, par) {
    var P = g.attributes.position, N = g.attributes.normal, n = P.count, pos = [], col = [], c = new T.Color();
    for (var i = 0; i < count; i++) {
      var k = Math.floor(rnd() * n), x = P.getX(k), y = P.getY(k), z = P.getZ(k), nx = N.getX(k), ny = N.getY(k), nz = N.getZ(k), a = rnd() * 6.3, d = len * (.5 + rnd()), px = x + (rnd() - .5) * .1, pz = z + (rnd() - .5) * .1; c.set(cols[Math.floor(rnd() * cols.length)]);
      var last = null; for (var s = 0; s <= 4; s++) { var q = s / 4, v = [px + Math.cos(a + q * 2.4) * d * q + nx * .045 * Math.sin(q * 3), y + ny * .045 * Math.sin(q * 3) + .004, pz + Math.sin(a + q * 2.4) * d * q + nz * .045 * Math.sin(q * 3)]; if (last) { pos.push.apply(pos, last.concat(v)); col.push(c.r, c.g, c.b, c.r, c.g, c.b); } last = v; }
    }
    var b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); b.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    par.add(new T.LineSegments(b, new T.LineBasicMaterial({ vertexColors: true })));
  }
  var F = small ? 2600 : 5200;
  /* 2 Kokosfasern */
  L = layer(.33); var g = pad({ a: .88, b: .8, n: 5, h: .13, dome: .04, trap: TR, lump: .012 });
  mesh(g, new T.MeshStandardMaterial({ color: 0x7a4a25, roughness: 1, side: D }), L.seat); fibres(g, F, .13, ['#a8693a', '#6d3f1f', '#c38a55', '#54301a'], L.seat);
  /* 3 Crin d'Afrique */
  L = layer(.42); g = pad({ a: .87, b: .79, n: 5, h: .12, dome: .09, trap: TR, lump: .02 });
  var mCrin = new T.MeshStandardMaterial({ color: 0x49472c, roughness: 1, side: D }), cc = ['#7f7b4c', '#3b3a22', '#a39c66', '#5c5a35'];
  mesh(g, mCrin, L.seat); fibres(g, F, .11, cc, L.seat);
  g = pad({ a: .67, b: .71, n: 2.7, h: .09, dome: .05, lump: .012 }); mesh(g, mCrin, L.back); fibres(g, F * .6, .12, cc, L.back);
  /* 4 Weisstuch */
  L = layer(.1); var mCloth = new T.MeshStandardMaterial({ color: 0xf1efe8, roughness: 1, bumpMap: bumpWeave, bumpScale: 1, side: D });
  mesh(pad({ a: .965, b: .885, n: 5.5, h: .42, dome: .12, trap: TR }), mCloth, L.seat); mesh(pad({ a: .735, b: .775, n: 2.7, h: .13, dome: .06 }), mCloth, L.back);
  /* 5 Bezug */
  L = layer(.09); var mCover = new T.MeshPhysicalMaterial({ side: D, roughness: .9, sheen: .4, sheenRoughness: .5 });
  mesh(pad({ a: .985, b: .905, n: 5.5, h: .45, dome: .13, trap: TR }), mCover, L.seat);
  mesh(pad({ a: .75, b: .79, n: 2.7, h: .15, dome: .07 }), mCover, L.back);
  var rear = mesh(pad({ a: .75, b: .79, n: 2.7, h: .05, dome: .02 }), mCover, L.back); rear.rotation.x = Math.PI;
  [-1, 1].forEach(function (s) { var p = mesh(new T.CapsuleGeometry(.075, .34, 8, 18), mCover, L.seat); p.rotation.x = Math.PI / 2; p.scale.set(1, 1, .75); p.position.set(s * 1.125, .88, -.1); });
  (function () { /* Messingnägel */
    var m = new T.MeshStandardMaterial({ color: 0xd8a24a, metalness: 1, roughness: .28 }), s = new T.SphereGeometry(.0175, 10, 8), M = new T.Matrix4();
    function nails(a, b, n, tr, y, par) {
      var S = 1600, P = [], len = 0, prev = outline(a, b, n, 0, tr), out = [prev]; for (var i = 1; i <= S; i++) { var p = outline(a, b, n, i / S * Math.PI * 2, tr); len += Math.hypot(p[0] - prev[0], p[1] - prev[1]); if (len > .062) { out.push(p); len = 0; } prev = p; }
      var im = new T.InstancedMesh(s, m, out.length); out.forEach(function (p, i) { M.makeTranslation(p[0], y, p[1]); im.setMatrixAt(i, M); }); par.add(im);
    }
    nails(1.0, .92, 5.8, TR, .06, L.seat); nails(.755, .795, 2.7, 0, .075, L.back);
  })();

  function cover(name) {
    var f = fabrics[name]; mCover.map = f.map || null; mCover.color.set(f.color || '#fff'); mCover.roughness = f.rough; mCover.bumpMap = f.bump; mCover.bumpScale = f.bs;
    mCover.sheenColor = new T.Color(f.sheen || '#000'); mCover.needsUpdate = true; current = name; dirty = true;
  }
  var current, dirty = true, chosen = 'cognac';

  var floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: .3, color: 0x06202c })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.13; floor.receiveShadow = true; scene.add(floor);

  /* ---------- Ablauf ---------- */
  function cl(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function io(x) { x = cl(x); return x * x * (3 - 2 * x); }
  var drops = [.34, .45, .56, .67, .79], steps = [].slice.call(stage.querySelectorAll('[data-step]')), hero = stage.querySelector('[data-hero]'), end = stage.querySelector('[data-end]'), lastStep = -2;
  var W = 0, H = 0;
  function size() { var r = canvas.parentElement.getBoundingClientRect(); if (r.width === W && r.height === H) return; W = r.width; H = r.height; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); dirty = true; }
  function pose(t, mx, my) {
    if (t < .31) { if (current !== 'streifen') cover('streifen'); } else if (current !== chosen) cover(chosen);
    var druck = t < .31 ? 1 - cl((t - .062) / .03) : cl((t - drops[3] - .02) / .045); /* Weisstuch presst die Fasern zusammen */
    layers.forEach(function (l, i) {
      var k = 4 - i, y, sq = 1;
      if (t < .31) { var u = cl((t - .05 - k * .012) / (.17 + k * .008)); y = Math.pow(u, 1.7) * (5.2 - k * .15) * (1 - k * .08); if (u >= 1) y = 9; }
      else { var d = cl((t - drops[i]) / .075), e = 1 - Math.pow(1 - d, 3); y = (1 - e) * 3.4; if (d <= 0) y = 9; sq = 1 + .1 * Math.sin(cl((t - drops[i] - .05) / .04) * Math.PI) * -1; }
      l.seat.visible = l.back.visible = y < 6; l.seat.position.y = l.y + y; l.seat.scale.y = sq; if (i === 1 || i === 2) { l.seat.position.y -= druck * .2; l.seat.scale.set(1 - druck * .1, sq * (1 - druck * .3), 1 - druck * .1); l.back.scale.set(1 - druck * .1, 1 - druck * .5, 1 - druck * .1); if (druck >= 1) l.seat.visible = l.back.visible = false; }
      l.seat.rotation.z = Math.min(y, 3) * .03 * (i % 2 ? 1 : -1);
      /* Rückenschichten verlassen den Rahmen nach vorn und oben */
      l.back.position.set(0, Math.min(y * .5, .7) + .02, -y * 1.02);
    });
    var wide = W / H > 1, frei = Math.max(180, H - 366), dist = Math.max(7.6 * H / W, 7.8 * H / frei), px = 7.7 * H / dist, z = io(t / .12) - io((t - .8) / .14);
    chair.rotation.y = -.55 + io((t - .05) / .3) * .95 + io((t - .34) / .5) * -.95 + io((t - .86) / .12) * .1 + mx * .16;
    cam.position.set(0, 1.55 + my * .15, wide ? 10.4 + z * .4 : dist);
    cam.lookAt(0, .55, 0);
    /* Bildausschnitt: Fauteuil rechts (Laptop) bzw. unten (Handy) */
    if (wide) cam.setViewOffset(W, H, -W * .2, H * .01, W, H); else cam.setViewOffset(W, H, 0, -(H / 2 - 52 - px / 2 + px * .045), W, H);
    cam.updateProjectionMatrix();
    var s = t < .1 ? -1 : t < .25 ? 0 : t >= .885 ? 7 : 1; if (s === 1) drops.forEach(function (d, i) { if (t >= d - .01) s = i + 2; });
    if (s !== lastStep) { lastStep = s; steps.forEach(function (e, i) { e.classList.toggle('on', i === s); }); end && end.classList.toggle('on', s === 7); stage.style.setProperty('--n', Math.max(0, s - 1)); stage.classList.toggle('bau', s > 0 && s < 7); stage.classList.toggle('text', s >= 0); }
    if (hero && !reduce) { var o = 1 - cl((t - .03) / .07); hero.style.opacity = o; hero.style.transform = 'translateY(' + (-40 * (1 - o)) + 'px)'; hero.style.visibility = o < .02 ? 'hidden' : 'visible'; }
  }
  var t = 0, target = 0, mx = 0, my = 0, tx = 0, ty = 0, seen = true, raf = 0;
  function read() { var r = stage.getBoundingClientRect(); target = cl(-r.top / Math.max(1, r.height - innerHeight)); }
  function frame() {
    raf = 0; if (!seen) return; size();
    var d = target - t, ex = tx - mx, ey = ty - my;
    if (Math.abs(d) > .0002 || Math.abs(ex) > .002 || Math.abs(ey) > .002 || dirty) {
      t += Math.abs(d) < .0002 ? d : d * .14; mx += ex * .06; my += ey * .06; dirty = false;
      pose(reduce ? 1 : t, mx, my); renderer.render(scene, cam); raf = requestAnimationFrame(frame);
    }
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  addEventListener('scroll', function () { if (!reduce) { read(); wake(); } }, { passive: true });
  addEventListener('resize', function () { read(); dirty = true; wake(); });
  if (matchMedia('(hover:hover)').matches && !reduce) stage.addEventListener('pointermove', function (e) { tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; wake(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen) { dirty = true; wake(); } }, { rootMargin: '100px' }).observe(stage);
  stage.querySelectorAll('[data-stoff]').forEach(function (b) {
    b.addEventListener('click', function () { chosen = b.dataset.stoff; stage.querySelectorAll('[data-stoff]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); cover(chosen); wake(); });
  });
  document.documentElement.classList.add('webgl');
  read(); t = target; wake();
  window.__fauteuil = { jump: function (v) { target = t = v; dirty = true; wake(); } };
})();
