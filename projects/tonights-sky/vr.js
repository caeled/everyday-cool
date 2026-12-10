/* Tonight's Sky VR planetarium (vr.html).
   All astronomy comes from AstroMath / SKY_DATA / SKY_OBJECTS / SatPass / RadioMath, computed the way
   app.js computes the 2D dome (same matrices, same topocentric Moon, same planet routine). This file
   only maps horizon vectors onto a dome and draws a console.
   Room axes: +X = east, +Y = up, -Z = north. Dome centre at eye height. */
(function () {
  'use strict';
  var A = window.AstroMath, DATA = window.SKY_DATA, OBJ = window.SKY_OBJECTS, R = window.RadioMath;
  var SP = window.SatPass, SNAP = window.SAT_SNAPSHOT;
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var DOME_R = 30, EYE = 1.6, CENTER = new THREE.Vector3(0, EYE, 0);

  var S = {
    place: OBJ.PLACES[0], lat: OBJ.PLACES[0].lat, lon: OBJ.PLACES[0].lon, tz: OBJ.PLACES[0].tz,
    t: Date.now(), playing: false, speedIdx: 1,
    layers: { lines: true, cons: true, names: true, deep: false, ecl: false, eq: false, trails: false, grid: false, sats: true, radio: false, ground: true },
    panel: null, card: null, highlight: null
  };
  var SPEEDS = [[60, '1 min/s'], [600, '10 min/s'], [3600, '1 hour/s'], [86400, '1 day/s']];

  /* ---------- time zones: same Intl approach as app.js ---------- */
  var fmtCache = {};
  function fmt(tz, opts) {
    var key = tz + JSON.stringify(opts);
    if (!fmtCache[key]) { try { fmtCache[key] = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz }, opts)); } catch (e) { fmtCache[key] = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: 'UTC' }, opts)); } }
    return fmtCache[key];
  }
  function wallParts(ms, tz) {
    var o = {};
    fmt(tz, { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second };
  }
  function offsetMs(ms, tz) { var p = wallParts(ms, tz); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000; }
  function wallToMs(y, mo, d, h, mi, tz) { var guess = Date.UTC(y, mo - 1, d, h, mi), t = guess - offsetMs(guess, tz); return guess - offsetMs(t, tz); }
  function timeText(ms, withDay) {
    var o = { hour: 'numeric', minute: '2-digit' };
    if (withDay) { o.weekday = 'short'; o.month = 'short'; o.day = 'numeric'; }
    return fmt(S.tz, o).format(new Date(ms));
  }
  function dateText(ms) { return fmt(S.tz, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(ms)); }
  function zoneName(ms) { var n = ''; fmt(S.tz, { timeZoneName: 'short' }).formatToParts(new Date(ms)).forEach(function (p) { if (p.type === 'timeZoneName') n = p.value; }); return n; }
  function nightBase() { // local noon that starts the current night (as app.js syncNight)
    var p = wallParts(S.t, S.tz), base = wallToMs(p.y, p.mo, p.d, 12, 0, S.tz);
    if (S.t < base) { var q = wallParts(base - 86400000, S.tz); base = wallToMs(q.y, q.mo, q.d, 12, 0, S.tz); }
    return base;
  }

  /* ---------- the same colour/limit tables as app.js ---------- */
  function mix(a, b, t) { t = Math.max(0, Math.min(1, t)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function skyColor(sunAlt) {
    if (sunAlt > 5) return [62, 124, 201];
    if (sunAlt > -1) return mix([46, 72, 130], [62, 124, 201], (sunAlt + 1) / 6);
    if (sunAlt > -6) return mix([24, 36, 78], [46, 72, 130], (sunAlt + 6) / 5);
    if (sunAlt > -12) return mix([11, 18, 44], [24, 36, 78], (sunAlt + 12) / 6);
    if (sunAlt > -18) return mix([5, 10, 24], [11, 18, 44], (sunAlt + 18) / 6);
    return [5, 10, 24];
  }
  function skyLimit(sunAlt) {
    if (sunAlt > 0) return -3.5;
    if (sunAlt > -6) return -3.5 + (-sunAlt) / 6 * 5;
    if (sunAlt > -12) return 1.5 + (-sunAlt - 6) / 6 * 2.5;
    if (sunAlt > -18) return 4 + (-sunAlt - 12) / 6 * 2.5;
    return 99;
  }
  function starRGB(bv) {
    var c = bv < 0 ? '#b9ccff' : bv < 0.3 ? '#dfe7ff' : bv < 0.6 ? '#fff8ec' : bv < 1.0 ? '#ffe2b0' : bv < 1.4 ? '#ffc98a' : '#ffab70';
    return [parseInt(c.substr(1, 2), 16) / 255, parseInt(c.substr(3, 2), 16) / 255, parseInt(c.substr(5, 2), 16) / 255];
  }

  /* ---------- catalogue (as app.js) ---------- */
  var stars = DATA.stars.map(function (s) {
    var named = OBJ.NAMED[s[4]];
    return { kind: 'star', ra: s[0], dec: s[1], mag: s[2], bv: s[3], hr: s[4], bayer: s[5], con: s[6], v: A.unitVector(s[0], s[1]), name: named ? named[0] : null, info: named || null };
  });
  var starByHR = {}; stars.forEach(function (s, i) { s.index = i; starByHR[s.hr] = s; });
  var figures = DATA.figures.map(function (f) {
    var sum = [0, 0, 0];
    var polys = f[1].map(function (poly) { return poly.map(function (pt) { var v = A.unitVector(pt[0], pt[1]); sum[0] += v[0]; sum[1] += v[1]; sum[2] += v[2]; return v; }); });
    var len = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    return { id: f[0], polys: polys, center: [sum[0] / len, sum[1] / len, sum[2] / len], info: DATA.constellations[f[0]] };
  });
  var deep = OBJ.DEEP_SKY.map(function (d) { return { kind: 'deep', id: d[0], name: d[1], ra: d[2] * 15, dec: d[3], mag: d[4], ly: d[5], note: d[6], v: A.unitVector(d[2] * 15, d[3]) }; });
  var radioSrc = R.SOURCES.map(function (s) { return Object.assign({ kind: 'radio', v: A.unitVector(s.ra * 15, s.dec) }, s); });
  var galPlane = [];
  for (var gl = 0; gl < 360; gl += 1) { var gq = R.galacticToEq(gl, 0); galPlane.push({ l: gl, v: A.unitVector(gq.ra * 15, gq.dec) }); }
  var sats = (SP && SNAP) ? SNAP.tle.map(SP.makeSat).filter(Boolean) : [];

  /* ---------- frame: the same computation as app.js computeFrame() ---------- */
  var F = null;
  function compute() {
    var jd = A.julianDay(new Date(S.t));
    var P = A.precessionMatrix(jd), H = A.horizonMatrix(jd, S.lat, S.lon), M = A.matMul(H, P);
    var s = A.sun(jd), m = A.moon(jd);
    var sunH = A.altAz(s.ra, s.dec, S.lat, S.lon, jd);
    var moonGeo = A.altAz(m.ra, m.dec, S.lat, S.lon, jd);
    var moonH = { alt: A.topocentricMoonAlt(moonGeo.alt, m.r), az: moonGeo.az };
    var bodies = [
      { kind: 'sun', name: 'Sun', alt: sunH.alt, az: sunH.az, mag: -26.7, distanceKm: s.distanceKm, ra: s.ra, dec: s.dec },
      { kind: 'moon', name: 'Moon', alt: moonH.alt, az: moonH.az, mag: -10, distanceKm: m.distanceKm, ra: m.ra, dec: m.dec, phase: A.moonPhase(jd) }
    ];
    A.PLANETS.forEach(function (n) {
      var p = A.planet(n, jd), h = A.altAz(p.ra, p.dec, S.lat, S.lon, jd);
      bodies.push({ kind: 'planet', name: n, alt: h.alt, az: h.az, mag: p.mag, distanceKm: p.distanceKm, ra: p.ra, dec: p.dec, illuminated: p.illuminated });
    });
    var satNow = [];
    if (S.layers.sats && sats.length) {
      var d = new Date(S.t);
      sats.forEach(function (st) {
        var l = SP.look(st, d, S.lat, S.lon);
        if (l && l.alt > -2) satNow.push({ kind: 'sat', name: st.name, sat: st, alt: l.alt, az: l.az, heightKm: l.heightKm, rangeKm: l.rangeKm, lit: SP.sunlit(l.eci, d), mag: 3 });
      });
    }
    F = { jd: jd, M: M, H: H, sun: bodies[0], moon: bodies[1], bodies: bodies, sats: satNow, d: A.dayNumber(jd) };
  }

  /* ---------- horizon vector <-> room ---------- */
  function hv3(h) { return new THREE.Vector3(h[0], h[2], -h[1]); }              // [east, north, up] -> room direction
  function altAzDir(alt, az) { return hv3(A.altAzToVec(alt, az)); }
  function onDome(dir, k) { return dir.clone().multiplyScalar(DOME_R * (k || 1)).add(CENTER); }
  function roomAltAz(p) { var d = p.clone().sub(CENTER), L = d.length(); return { alt: Math.asin(d.y / L) * R2D, az: A.rev(Math.atan2(d.x, -d.z) * R2D) }; }
  function eqJ2000ToH(v) { return A.applyMat(F.M, v); }

  /* ---------- small canvas helpers ---------- */
  function tex(canvas) { var t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  var FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  function makeLabel(text, color, worldH, opts) {
    opts = opts || {};
    var px = 64, c = document.createElement('canvas'), x = c.getContext('2d');
    x.font = (opts.weight || '700') + ' ' + px + 'px ' + FONT;
    var w = Math.ceil(x.measureText(text).width) + 24;
    c.width = w; c.height = px + 24;
    x.font = (opts.weight || '700') + ' ' + px + 'px ' + FONT; x.textBaseline = 'middle'; x.textAlign = 'center';
    x.shadowColor = 'rgba(0,0,0,.9)'; x.shadowBlur = 10;
    x.fillStyle = color; x.fillText(text, w / 2, c.height / 2 + 2);
    var m = new THREE.Mesh(new THREE.PlaneGeometry(worldH * w / c.height, worldH), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }));
    m.renderOrder = 5;
    return m;
  }
  function placeLabel(m, dir, below, k) { m.position.copy(onDome(dir, k || 0.975)); m.up.set(0, 1, 0); m.lookAt(CENTER); if (below) m.translateY(-below); }
  function wrap(c, text, x, y, maxW, lh) {
    var words = String(text).split(' '), line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (c.measureText(test).width > maxW && line) { c.fillText(line, x, y); y += lh; line = words[i]; } else line = test;
    }
    if (line) { c.fillText(line, x, y); y += lh; }
    return y;
  }
  function drawMoon(c, x, y, r, k, ang) { // app.js drawMoon: lit half on the +x side, rotated by ang
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = '#2a2d36'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.fillStyle = '#f1efe4'; c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); c.fill();
    var rx = r * Math.abs(1 - 2 * k);
    c.fillStyle = k < 0.5 ? '#2a2d36' : '#f1efe4';
    c.beginPath(); c.ellipse(0, 0, Math.max(rx, 0.01), r, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = Math.max(1, r / 30); c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
    c.restore();
  }
  function dotTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d');
    var g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.95)'); g.addColorStop(0.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return tex(c);
  }

  /* ---------- a canvas-drawn control surface with uv hit testing (laser or mouse) ---------- */
  function UI(name, cw, ch, ww, wh, draw) {
    this.name = name; this.cw = cw; this.ch = ch; this.draw = draw; this.hits = []; this.hoverId = null;
    this.canvas = document.createElement('canvas'); this.canvas.width = cw; this.canvas.height = ch;
    this.ctx = this.canvas.getContext('2d'); this.texture = tex(this.canvas);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: this.texture, transparent: true }));
    this.mesh.renderOrder = 10;
    this.holder = new THREE.Group(); this.holder.add(this.mesh);
    var el = this.el = document.createElement('a-entity');
    el.classList.add('clickable'); el.id = 'ui-' + name;
    var self = this;
    el.addEventListener('click', function (e) { var i = e.detail && e.detail.intersection; if (i && i.uv) self.click(i.uv); });
  }
  UI.prototype.render = function () {
    var c = this.ctx; this.hits = []; c.clearRect(0, 0, this.cw, this.ch); this.draw(c, this); this.texture.needsUpdate = true; this.dirty = false;
  };
  UI.prototype.at = function (uv) { var x = uv.x * this.cw, y = (1 - uv.y) * this.ch; for (var i = this.hits.length - 1; i >= 0; i--) { var h = this.hits[i]; if (h.action && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return { hit: h, x: x, y: y }; } return null; };
  UI.prototype.click = function (uv) { var r = this.at(uv); if (r && r.hit.action) { r.hit.action(r.x, r.y, r.hit); refresh(true); this.dirty = true; } };
  UI.prototype.press = function (id) { // test hook: press a button through the same uv path a laser uses
    var h = this.hits.filter(function (k) { return k.id === id; })[0]; if (!h) return false;
    this.click({ x: (h.x + h.w / 2) / this.cw, y: 1 - (h.y + h.h / 2) / this.ch }); return true;
  };
  UI.prototype.button = function (x, y, w, h, label, action, o) {
    o = o || {}; var c = this.ctx, id = o.id || label, hov = this.hoverId === id;
    rr(c, x, y, w, h, Math.min(18, h / 4));
    c.fillStyle = o.on ? (o.color || '#ffcf7d') : hov ? '#2a3d5c' : (o.bg || '#132036'); c.fill();
    c.lineWidth = hov ? 6 : 3; c.strokeStyle = hov ? '#ffffff' : o.on ? (o.color || '#ffcf7d') : '#46618c'; c.stroke();
    c.fillStyle = o.on ? '#0a0f18' : (o.fg || '#eef3ff');
    var size = o.size || 40; c.font = '700 ' + size + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    var lines = String(label).split('\n');
    lines.forEach(function (ln, i) { c.fillText(ln, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.08); });
    this.hits.push({ x: x, y: y, w: w, h: h, id: id, action: action });
  };

  /* ---------- scene objects ---------- */
  var root, starGroup, starMat, starPts, lineMat, consLines, eclLine, eqLine, trailLines, gridLines;
  var bodySprites = {}, bodyLabels = {}, moonMesh, moonCanvas, moonTex, moonDrawnK = -1, sunSprite;
  var consLabels = [], starLabels = [], deepSprites = [], radioGroup, galPts, satPts, satLabel, highlightRing;
  var skyMat, groundWall, floorMesh, consoleUI, panelUI, wingUI, panelEl;
  var lastUpdate = 0, needUpdate = true, lastConsoleDraw = 0, lastPanelDraw = 0, DOT;

  function refresh(now) { needUpdate = true; if (now) lastUpdate = -1e9; }
  function setTime(ms) { S.t = ms; refresh(true); }
  function setPlace(id) { var p = OBJ.PLACES.filter(function (q) { return q.id === id; })[0]; if (!p) return; S.place = p; S.lat = p.lat; S.lon = p.lon; S.tz = p.tz; passCache.key = null; refresh(true); }
  function setLayer(k, v) { S.layers[k] = v === undefined ? !S.layers[k] : v; refresh(true); }
  function openPanel(id) { S.panel = id; S.highlight = null; showPanel(!!id); if (panelUI) panelUI.dirty = true; refresh(true); }
  function showPanel(on) {
    panelEl.object3D.visible = on;
    if (on) panelEl.classList.add('clickable'); else panelEl.classList.remove('clickable');
    document.querySelectorAll('[raycaster]').forEach(function (e) { if (e.components.raycaster) e.components.raycaster.refreshObjects(); });
  }

  /* ---------------- build the room ---------------- */
  function buildRoom(el) {
    root = el.object3D; DOT = dotTexture();

    // Sky dome: inside of a sphere, coloured by the Sun's altitude, a little brighter toward the horizon.
    skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color(0.02, 0.04, 0.09) }, hor: { value: new THREE.Color(0.06, 0.09, 0.17) }, cy: { value: EYE } },
      vertexShader: 'varying float vUp; uniform float cy; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vUp = (w.y-cy)/' + DOME_R.toFixed(1) + '; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying float vUp; uniform vec3 top; uniform vec3 hor; void main(){ float k = pow(clamp(1.0-max(vUp,0.0),0.0,1.0), 3.0); gl_FragColor = vec4(mix(top, hor, k), 1.0); }'
    });
    var dome = new THREE.Mesh(new THREE.SphereGeometry(DOME_R * 1.01, 96, 48), skyMat);
    dome.position.copy(CENTER); dome.renderOrder = -10;
    var domeEl = document.createElement('a-entity'); domeEl.id = 'dome'; domeEl.classList.add('clickable');
    domeEl.addEventListener('click', function (e) { var i = e.detail && e.detail.intersection; if (i) pickAt(i.point); });
    el.appendChild(domeEl); domeEl.setObject3D('mesh', dome);

    // Stars: one Points cloud in J2000 coordinates; the group matrix turns it to the local sky.
    starGroup = new THREE.Group(); starGroup.matrixAutoUpdate = false; root.add(starGroup);
    var n = stars.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), mag = new Float32Array(n);
    stars.forEach(function (s, i) {
      pos[i * 3] = s.v[0]; pos[i * 3 + 1] = s.v[1]; pos[i * 3 + 2] = s.v[2];
      var c = starRGB(s.bv); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      size[i] = Math.max(2.4, 9.5 - 1.55 * s.mag); mag[i] = s.mag;
    });
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('mag', new THREE.BufferAttribute(mag, 1));
    starMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { magLimit: { value: 99 }, pxScale: { value: 1 }, ground: { value: 1 }, cy: { value: EYE }, dim: { value: 1 } },
      vertexShader: [
        'attribute float size; attribute vec3 color; attribute float mag;',
        'uniform float magLimit, pxScale, ground, cy, dim; varying vec3 vC; varying float vA;',
        'void main(){ vec4 w = modelMatrix*vec4(position,1.0);',
        '  vA = clamp(magLimit - mag + 0.5, 0.0, 1.0) * dim;',
        '  if (ground > 0.5 && w.y < cy - 0.05) vA = 0.0;',
        '  vC = color; gl_Position = projectionMatrix*viewMatrix*w; gl_PointSize = size*pxScale; }'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vC; varying float vA;',
        'void main(){ if (vA <= 0.0) discard; vec2 c = gl_PointCoord-0.5; float d = length(c); if (d > 0.5) discard;',
        '  float a = pow(1.0 - d*2.0, 1.6); gl_FragColor = vec4(vC*(0.75+0.6*a), a*vA); }'
      ].join('\n')
    });
    starPts = new THREE.Points(g, starMat); starPts.frustumCulled = false; starPts.renderOrder = 2; starGroup.add(starPts);

    // Constellation figures (J2000), subdivided so segments follow the dome's curve.
    var lp = [];
    figures.forEach(function (f) { f.polys.forEach(function (poly) {
      for (var i = 0; i + 1 < poly.length; i++) {
        var a = new THREE.Vector3().fromArray(poly[i]), b = new THREE.Vector3().fromArray(poly[i + 1]);
        var steps = Math.max(1, Math.ceil(a.angleTo(b) * R2D / 2));
        for (var k = 0; k < steps; k++) {
          var p = a.clone().lerp(b, k / steps).normalize().multiplyScalar(0.995), q = a.clone().lerp(b, (k + 1) / steps).normalize().multiplyScalar(0.995);
          lp.push(p.x, p.y, p.z, q.x, q.y, q.z);
        }
      }
    }); });
    var lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
    lineMat = new THREE.LineBasicMaterial({ color: 0x6f9cff, transparent: true, opacity: 0.55, depthWrite: false });
    consLines = new THREE.LineSegments(lg, lineMat); consLines.frustumCulled = false; consLines.renderOrder = 1; starGroup.add(consLines);

    // World-space lines: ecliptic, equator, trails, grid.
    function dynLine(nPts, color, opacity, segments) {
      var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nPts * 3), 3));
      var m = new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: opacity, depthWrite: false });
      var L = segments ? new THREE.LineSegments(geo, m) : new THREE.LineLoop(geo, m); L.frustumCulled = false; L.renderOrder = 1; root.add(L); return L;
    }
    eclLine = dynLine(360, 0xffcf7d, 0.85); eqLine = dynLine(360, 0x7fe0c8, 0.6);
    var trailStars = stars.filter(function (s) { return s.mag < 3; });
    trailLines = dynLine(trailStars.length * 24 * 2, 0xc8d7ff, 0.5, true); trailLines.userData.stars = trailStars;
    var gp = [];
    [30, 60].forEach(function (h) { for (var a2 = 0; a2 < 360; a2 += 3) { var p = onDome(altAzDir(h, a2), 0.99), q = onDome(altAzDir(h, a2 + 3), 0.99); gp.push(p.x, p.y, p.z, q.x, q.y, q.z); } });
    for (var az = 0; az < 360; az += 45) for (var h2 = 0; h2 < 88; h2 += 4) { var p2 = onDome(altAzDir(h2, az), 0.99), q2 = onDome(altAzDir(h2 + 4, az), 0.99); gp.push(p2.x, p2.y, p2.z, q2.x, q2.y, q2.z); }
    var gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    gridLines = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x78aaff, transparent: true, opacity: 0.3, depthWrite: false })); root.add(gridLines);

    // Sun, Moon, planets.
    sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xffd76a, depthWrite: false, transparent: true }));
    sunSprite.scale.setScalar(DOME_R * Math.tan(3 * D2R)); root.add(sunSprite);
    moonCanvas = document.createElement('canvas'); moonCanvas.width = moonCanvas.height = 256; moonTex = tex(moonCanvas);
    moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, depthWrite: false }));
    var moonSize = 2 * DOME_R * Math.tan(1.0 * D2R); moonMesh.scale.set(moonSize, moonSize, 1); moonMesh.renderOrder = 4; root.add(moonMesh);
    bodyLabels.Moon = makeLabel('Moon', '#f1efe4', 1.0); root.add(bodyLabels.Moon);
    bodyLabels.Sun = makeLabel('Sun', '#ffd76a', 1.0); root.add(bodyLabels.Sun);
    A.PLANETS.forEach(function (nm) {
      var b = OBJ.BODIES[nm];
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: new THREE.Color(b.color), depthWrite: false, transparent: true }));
      sp.renderOrder = 3; root.add(sp); bodySprites[nm] = sp;
      var lb = makeLabel(nm, b.color, 0.85); root.add(lb); bodyLabels[nm] = lb;
    });

    // Labels: constellation names, bright-star names, deep sky.
    figures.forEach(function (f) { if (!f.info || f.info.rank > 2) return; var m = makeLabel(f.info.name.toUpperCase(), 'rgba(170,198,245,.85)', 1.05, { weight: '600' }); m.userData.f = f; root.add(m); consLabels.push(m); });
    stars.forEach(function (s) { if (s.name && (s.mag < 2.05 || s.hr === 424)) { var m = makeLabel(s.name.split(' (')[0], '#fff2c8', 0.8, { weight: '600' }); m.userData.s = s; root.add(m); starLabels.push(m); } });
    deep.forEach(function (d) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0x9fd8c0, opacity: 0.55, depthWrite: false, transparent: true }));
      sp.scale.setScalar(DOME_R * Math.tan(1.1 * D2R)); var lb = makeLabel(d.name, '#9fd8c0', 0.55); sp.userData = { d: d, label: lb }; root.add(sp); root.add(lb); deepSprites.push(sp);
    });

    // Radio eyes: the galactic plane as a soft glow + the bright radio sources (RadioMath data).
    radioGroup = new THREE.Group(); root.add(radioGroup);
    var gpos = new Float32Array(galPlane.length * 3), gcol = new Float32Array(galPlane.length * 3), gsz = new Float32Array(galPlane.length), gmag = new Float32Array(galPlane.length);
    galPlane.forEach(function (g2, i) { var dl = Math.min(g2.l, 360 - g2.l), br = 0.25 + 0.75 * Math.exp(-dl / 50); gcol[i * 3] = br; gcol[i * 3 + 1] = (90 + 90 * br) / 255 * br; gcol[i * 3 + 2] = 0.3 * br; gsz[i] = 34 + 40 * br; gmag[i] = -5; });
    var gg2 = new THREE.BufferGeometry(); gg2.setAttribute('position', new THREE.BufferAttribute(gpos, 3)); gg2.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
    gg2.setAttribute('size', new THREE.BufferAttribute(gsz, 1)); gg2.setAttribute('mag', new THREE.BufferAttribute(gmag, 1));
    var gm = starMat.clone(); gm.uniforms = THREE.UniformsUtils.clone(starMat.uniforms); gm.uniforms.dim.value = 0.35;
    galPts = new THREE.Points(gg2, gm); galPts.frustumCulled = false; radioGroup.add(galPts);
    radioSrc.forEach(function (s) {
      var ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.75, 40), new THREE.MeshBasicMaterial({ color: 0xff9a50, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
      var lb = makeLabel(s.name, '#ffb27a', 0.6); ring.userData = { s: s, label: lb }; radioGroup.add(ring); radioGroup.add(lb);
    });

    // Satellites (bundled TLE snapshot through SatPass / satellite.js).
    var sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sats.length * 3), 3));
    sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sats.length * 3), 3));
    satPts = new THREE.Points(sg, new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, map: DOT })); satPts.frustumCulled = false; root.add(satPts);
    satLabel = makeLabel('ISS', '#9ff0ff', 0.75); root.add(satLabel);

    highlightRing = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.5, 48), new THREE.MeshBasicMaterial({ color: 0xffd94d, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    highlightRing.renderOrder = 6; root.add(highlightRing);

    // Ground: a dark wall below the horizon, a faint horizon glow, a horizon ring with the compass.
    var wallH = EYE + 0.02;
    groundWall = new THREE.Mesh(new THREE.CylinderGeometry(DOME_R * 0.996, DOME_R * 0.996, wallH, 128, 1, true), new THREE.MeshBasicMaterial({ color: 0x070a10, side: THREE.BackSide }));
    groundWall.position.y = wallH / 2; groundWall.renderOrder = 7; root.add(groundWall);
    var gc = document.createElement('canvas'); gc.width = 4; gc.height = 128; var gx = gc.getContext('2d'), grd = gx.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, 'rgba(90,120,170,0)'); grd.addColorStop(1, 'rgba(90,120,170,.28)'); gx.fillStyle = grd; gx.fillRect(0, 0, 4, 128);
    var glowH = DOME_R * Math.tan(5 * D2R);
    var glowBand = new THREE.Mesh(new THREE.CylinderGeometry(DOME_R * 0.994, DOME_R * 0.994, glowH, 128, 1, true), new THREE.MeshBasicMaterial({ map: tex(gc), transparent: true, depthWrite: false, side: THREE.BackSide }));
    glowBand.position.y = EYE + glowH / 2; root.add(glowBand);
    var hp = []; for (var a3 = 0; a3 < 360; a3 += 1) { var p3 = onDome(altAzDir(0, a3), 0.99), q3 = onDome(altAzDir(0, a3 + 1), 0.99); hp.push(p3.x, p3.y, p3.z, q3.x, q3.y, q3.z); }
    for (var a4 = 0; a4 < 360; a4 += 15) { var tk = a4 % 90 === 0 ? 2.2 : a4 % 45 === 0 ? 1.4 : 0.7, p4 = onDome(altAzDir(0, a4), 0.99), q4 = onDome(altAzDir(tk, a4), 0.99); hp.push(p4.x, p4.y, p4.z, q4.x, q4.y, q4.z); }
    var hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    root.add(new THREE.LineSegments(hg, new THREE.LineBasicMaterial({ color: 0x9fc0ff, transparent: true, opacity: 0.8 })));
    [['N', 0, 3.0, '#ffd94d'], ['E', 90, 3.0, '#ffd94d'], ['S', 180, 3.0, '#ffd94d'], ['W', 270, 3.0, '#ffd94d'],
     ['NE', 45, 1.6, '#cfe0ff'], ['SE', 135, 1.6, '#cfe0ff'], ['SW', 225, 1.6, '#cfe0ff'], ['NW', 315, 1.6, '#cfe0ff']].forEach(function (c) {
      var m = makeLabel(c[0], c[3], c[2]); placeLabel(m, altAzDir(0, c[1]), 0, 0.97); m.position.y = EYE + c[2] / 2 + 0.6; root.add(m);
    });

    // Observatory floor: dark disc, rings every 2 m, a compass rose under your feet.
    var fc = document.createElement('canvas'); fc.width = fc.height = 2048; var fx = fc.getContext('2d');
    fx.fillStyle = '#0b0e15'; fx.fillRect(0, 0, 2048, 2048);
    var pxm = 1024 / DOME_R;
    for (var rr2 = 2; rr2 < DOME_R; rr2 += 2) { fx.strokeStyle = rr2 === 6 ? 'rgba(200,170,90,.55)' : 'rgba(110,140,190,.16)'; fx.lineWidth = rr2 === 6 ? 5 : 3; fx.beginPath(); fx.arc(1024, 1024, rr2 * pxm, 0, 7); fx.stroke(); }
    for (var k2 = 0; k2 < 16; k2++) { var an = k2 * Math.PI / 8; fx.strokeStyle = k2 % 4 === 0 ? 'rgba(255,217,77,.35)' : 'rgba(110,140,190,.14)'; fx.lineWidth = k2 % 4 === 0 ? 5 : 3; fx.beginPath(); fx.moveTo(1024 + Math.sin(an) * 1.2 * pxm, 1024 - Math.cos(an) * 1.2 * pxm); fx.lineTo(1024 + Math.sin(an) * 1020, 1024 - Math.cos(an) * 1020); fx.stroke(); }
    fx.fillStyle = 'rgba(255,217,77,.8)'; fx.beginPath(); fx.moveTo(1024, 1024 - 1.0 * pxm); fx.lineTo(1024 + 0.18 * pxm, 1024); fx.lineTo(1024 - 0.18 * pxm, 1024); fx.closePath(); fx.fill();
    fx.fillStyle = 'rgba(160,180,220,.6)'; fx.beginPath(); fx.moveTo(1024, 1024 + 1.0 * pxm); fx.lineTo(1024 + 0.18 * pxm, 1024); fx.lineTo(1024 - 0.18 * pxm, 1024); fx.closePath(); fx.fill();
    fx.font = '700 ' + Math.round(0.42 * pxm) + 'px ' + FONT; fx.textAlign = 'center'; fx.textBaseline = 'middle'; fx.fillStyle = 'rgba(255,217,77,.9)';
    fx.fillText('N', 1024, 1024 - 1.45 * pxm); fx.fillText('S', 1024, 1024 + 1.45 * pxm); fx.fillText('E', 1024 + 1.45 * pxm, 1024); fx.fillText('W', 1024 - 1.45 * pxm, 1024);
    floorMesh = new THREE.Mesh(new THREE.CircleGeometry(DOME_R * 0.996, 128), new THREE.MeshBasicMaterial({ map: tex(fc), transparent: true }));
    floorMesh.rotation.x = -Math.PI / 2; root.add(floorMesh);   // canvas up = -Z = north
    var rail = new THREE.Mesh(new THREE.TorusGeometry(6, 0.035, 8, 160), new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.6, roughness: 0.4 }));
    rail.rotation.x = Math.PI / 2; rail.position.y = 0.95; root.add(rail);
    for (var pk = 0; pk < 24; pk++) { var post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 8), rail.material); var pa = pk * Math.PI / 12; post.position.set(Math.sin(pa) * 6, 0.475, Math.cos(pa) * 6); root.add(post); }

    buildConsoles(el);
  }

  /* ---------------- consoles ---------------- */
  function faceEye(obj, x, y, z, tiltDeg) { obj.position.set(x, y, z); obj.rotation.set(-tiltDeg * D2R, Math.atan2(-x, -z), 0, 'YXZ'); }
  function desk(el, x, z, w, faceY, tilt, faceH) {
    var mat = new THREE.MeshStandardMaterial({ color: 0x1b2436, roughness: 0.8, metalness: 0.2 }), trim = new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.6, roughness: 0.35 });
    var g = new THREE.Group(); faceEye(g, x, 0, z, 0);
    var depth = faceH * Math.cos((90 - tilt) * D2R), rise = faceH * Math.sin((90 - tilt) * D2R), lowY = faceY - rise / 2;
    var base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, lowY, depth + 0.1), mat); base.position.set(0, lowY / 2, 0); g.add(base);
    var back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, faceY + rise / 2, 0.08), mat); back.position.set(0, (faceY + rise / 2) / 2, -depth / 2 - 0.06); g.add(back);
    var lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.03, 0.04), trim); lip.position.set(0, lowY, depth / 2 + 0.04); g.add(lip);
    el.object3D.add(g);
  }
  function mountUI(el, ui) { el.appendChild(ui.el); ui.el.setObject3D('mesh', ui.holder); ui.render(); }

  var BENCHES = [
    ['whatsup', "02 WHAT'S\nUP TONIGHT"], ['moving', '03 WHY STARS\nMOVE'], ['ecliptic', "04 PLANETS'\nROAD"], ['moon', '05 MOON\nPHASES'],
    ['light', '06 OLD\nLIGHT'], ['latitude', '07 LATITUDE\n& POLARIS'], ['sats', '08 SATEL-\nLITES'], ['radio', '09 RADIO\nASTRONOMY']
  ];
  var LAYERS = [['lines', 'LINES'], ['cons', 'CONST.\nNAMES'], ['names', 'STAR\nNAMES'], ['deep', 'DEEP\nSKY'], ['ecl', 'ECLIPTIC'], ['eq', 'EQUATOR'], ['trails', 'STAR\nTRAILS'], ['grid', 'ALT/AZ\nGRID'], ['sats', 'SATEL-\nLITES'], ['radio', 'RADIO\nEYES'], ['ground', 'SOLID\nGROUND']];
  var PLACE_BTNS = [['columbus', 'COLUMBUS'], ['miami', 'MIAMI'], ['denver', 'DENVER'], ['quito', 'QUITO'], ['london', 'LONDON'], ['tromso', 'TROMSØ'], ['sydney', 'SYDNEY'], ['northpole', 'N. POLE']];
  var EXHIBITS = [
    ['index.html', '2D WORKBENCH', "Tonight's Sky page", '#ffcf7d'],
    ['starfield-atlas.html', 'STARFIELD ATLAS', '3D star field', '#9fd8ff'],
    ['is-the-earth-flat.html', 'IS THE EARTH\nFLAT?', 'the proofs', '#9fd8ff'],
    ['solar-orrery.html', 'SOLAR ORRERY', 'orbits, retrograde', '#9fd8ff'],
    ['stellar-evolution.html', 'STELLAR\nEVOLUTION', 'star lives', '#9fd8ff'],
    ['exoplanet-transit.html', 'EXOPLANET\nTRANSIT', 'Kepler lab', '#9fd8ff'],
    ['cosmology-expansion.html', 'COSMOLOGY\nEXPANSION', 'expanding universe', '#9fd8ff'],
    ['eclipse-tides.html', 'ECLIPSE &\nTIDES', 'syzygy', '#9fd8ff'],
    ['gravitational-lensing.html', 'GRAVITATIONAL\nLENSING', 'Einstein ring', '#9fd8ff'],
    ['protoplanetary-disk.html', 'PROTOPLANETARY\nDISK', 'planet formation', '#9fd8ff'],
    ['pulsar-lighthouse.html', 'PULSAR\nLIGHTHOUSE', 'radio timing', '#9fd8ff'],
    ['hydrogen-line.html', 'HYDROGEN\nLINE', '21 cm song', '#ffb27a'],
    ['backyard-radio-telescope.html', 'BACKYARD RADIO\nTELESCOPE', 'the plan', '#ffb27a'],
    ['spectrum-bench-vr.html', 'THE SPECTRUM\nBENCH VR', 'the rest of the light, in VR', '#7ec8ff'],
    ['../vr-zone/index.html', 'THE VR ZONE', 'back to the entrance hall', '#a78bfa']
  ];

  function buildConsoles(el) {
    // Main console, straight ahead (south).
    desk(el, 0, 1.0, 1.9, 0.98, 50, 1.0);
    consoleUI = new UI('console', 2048, 1080, 1.9, 1.0, drawConsole);
    faceEye(consoleUI.holder, 0, 0.98, 1.0, 50); mountUI(el, consoleUI);
    // Exhibit desk to your left (south-east).
    var ax = Math.sin(84 * D2R) * 1.5, az = Math.cos(84 * D2R) * 1.5;
    desk(el, ax, az, 1.4, 0.95, 50, 1.0);
    wingUI = new UI('wing', 1434, 1024, 1.4, 1.0, drawWing);
    faceEye(wingUI.holder, ax, 0.95, az, 50); mountUI(el, wingUI);
    // Bench screen, up and to your right (south-west). Closed until you pick a bench.
    var px = -Math.sin(47 * D2R) * 2.25, pz = Math.cos(47 * D2R) * 2.25;
    panelUI = new UI('panel', 1600, 1000, 2.56, 1.6, drawPanel);
    faceEye(panelUI.holder, px, 1.98, pz, -8); mountUI(el, panelUI); panelEl = panelUI.el;
    var frame = new THREE.Mesh(new THREE.PlaneGeometry(2.66, 1.7), new THREE.MeshBasicMaterial({ color: 0x0a0f18 }));
    frame.position.z = -0.01; panelUI.holder.add(frame);
    showPanel(false);
  }

  /* ---------- console drawing ---------- */
  function drawConsole(c, ui) {
    var W = ui.cw;
    rr(c, 0, 0, W, ui.ch, 30); c.fillStyle = '#0a1120'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#b08a3e'; c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = '#ffcf7d'; c.font = '800 50px ' + FONT; c.fillText("TONIGHT'S SKY · PLANETARIUM CONSOLE", 36, 66);
    c.fillStyle = '#9fd8ff'; c.font = '700 38px ' + FONT; c.textAlign = 'right'; c.fillText(S.place.name, W - 36, 66); c.textAlign = 'left';
    if (F) {
      c.fillStyle = '#ffffff'; c.font = '700 44px ' + FONT;
      c.fillText(timeText(S.t, true) + ' ' + zoneName(S.t) + '   ·   Sun ' + Math.round(F.sun.alt) + '° (' + A.twilight(F.sun.alt) + ')   ·   Moon: ' + F.moon.phase.name.toLowerCase() + ', ' + Math.round(F.moon.phase.illuminated * 100) + '% lit', 36, 128);
    }
    function rowLabel(t, y) { c.fillStyle = '#7f9cc8'; c.font = '800 34px ' + FONT; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, 36, y); }
    var x0 = 230, W2 = W - x0 - 30, gap = 12;
    // TIME
    var y = 158, h = 92; rowLabel('TIME', y + h / 2);
    var tb = [['NOW', function () { S.playing = false; setTime(Date.now()); }], ['−1 DAY', function () { setTime(S.t - 86400000); }], ['−1 HR', function () { setTime(S.t - 3600000); }],
      ['−10 MIN', function () { setTime(S.t - 600000); }], ['+10 MIN', function () { setTime(S.t + 600000); }], ['+1 HR', function () { setTime(S.t + 3600000); }], ['+1 DAY', function () { setTime(S.t + 86400000); }]];
    var bw = 168;
    tb.forEach(function (b, i) { ui.button(x0 + i * (bw + gap), y, bw, h, b[0], b[1], { id: 'time:' + b[0] }); });
    var lx = x0 + 7 * (bw + gap);
    ui.button(lx, y, 190, h, S.playing ? '❚❚ PAUSE' : '▶ TIME-\nLAPSE', function () { S.playing = !S.playing; }, { id: 'lapse', on: S.playing, size: 34 });
    ui.button(lx + 202, y, W - 30 - lx - 202, h, 'SPEED\n' + SPEEDS[S.speedIdx][1], function () { S.speedIdx = (S.speedIdx + 1) % SPEEDS.length; }, { id: 'speed', size: 32 });
    // NIGHT slider: local noon to noon, with sunset, darkness and sunrise from AstroMath.nightTimes
    y = 266; h = 84; rowLabel('NIGHT', y + h / 2);
    var base = nightBase(), nt = nightTimesCached(base), sx = x0, sw = W2;
    rr(c, sx, y, sw, h, 16); c.fillStyle = '#20406e'; c.fill();
    function fx(jd) { return sx + ((A.dateFromJD(jd).getTime() - base) / 86400000) * sw; }
    if (nt.sunset && nt.sunrise) { c.fillStyle = '#0c1a36'; c.fillRect(fx(nt.sunset), y + 4, fx(nt.sunrise) - fx(nt.sunset), h - 8); }
    if (nt.darkStart && nt.darkEnd) { c.fillStyle = '#03060e'; c.fillRect(fx(nt.darkStart), y + 4, fx(nt.darkEnd) - fx(nt.darkStart), h - 8); }
    c.strokeStyle = '#46618c'; c.lineWidth = 3; rr(c, sx, y, sw, h, 16); c.stroke();
    c.font = '700 28px ' + FONT; c.textBaseline = 'middle'; c.textAlign = 'center';
    for (var hr = 0; hr <= 24; hr += 3) { var tx = sx + hr / 24 * sw; c.fillStyle = '#c4d2ea'; c.fillText(timeText(base + hr * 3600000).replace(':00', ''), Math.min(sx + sw - 44, Math.max(sx + 44, tx)), y + h - 22); c.fillRect(tx - 1, y + 4, 2, 14); }
    c.font = '700 26px ' + FONT;
    if (nt.sunset) { c.fillStyle = '#ffb27a'; c.fillText('sunset', fx(nt.sunset), y + 24); }
    if (nt.sunrise) { c.fillStyle = '#ffb27a'; c.fillText('sunrise', fx(nt.sunrise), y + 24); }
    var mxp = sx + Math.max(0, Math.min(1, (S.t - base) / 86400000)) * sw;
    c.fillStyle = '#ffd94d'; c.fillRect(mxp - 5, y - 6, 10, h + 12);
    ui.hits.push({ x: sx, y: y, w: sw, h: h, id: 'slider', action: function (px) { setTime(base + Math.max(0, Math.min(1, (px - sx) / sw)) * 86400000); } });
    // LAYERS
    y = 366; h = 96; rowLabel('LAYERS', y + h / 2);
    bw = (W2 - gap * (LAYERS.length - 1)) / LAYERS.length;
    LAYERS.forEach(function (l, i) { ui.button(x0 + i * (bw + gap), y, bw, h, l[1], function () { setLayer(l[0]); }, { id: 'layer:' + l[0], on: S.layers[l[0]], size: 30, color: '#7fe0c8' }); });
    // PLACE
    y = 478; h = 84; rowLabel('PLACE', y + h / 2);
    bw = (W2 - gap * (PLACE_BTNS.length - 1)) / PLACE_BTNS.length;
    PLACE_BTNS.forEach(function (p, i) { ui.button(x0 + i * (bw + gap), y, bw, h, p[1], function () { setPlace(p[0]); }, { id: 'place:' + p[0], on: S.place.id === p[0], size: 34, color: '#9fd8ff' }); });
    // BENCHES
    y = 578; h = 116; rowLabel('BENCHES', y + h / 2);
    bw = (W2 - gap * (BENCHES.length - 1)) / BENCHES.length;
    BENCHES.forEach(function (b, i) { ui.button(x0 + i * (bw + gap), y, bw, h, b[1], function () { openPanel(S.panel === b[0] ? null : b[0]); }, { id: 'bench:' + b[0], on: S.panel === b[0], size: 32 }); });
    // THE SPECTRUM BENCH — a door on the console itself, not only on the exhibits desk:
    // the console is where a visitor looks first, so the newest room hangs here too.
    ui.button(x0, 706, W2, 58, 'THE SPECTRUM BENCH VR \u2014 THE REST OF THE LIGHT \u2192', function () { window.location.href = 'spectrum-bench-vr.html'; }, { id: 'go:spectrum-bench-vr.html', size: 30, color: '#7ec8ff' });
    // help
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#cfdaf0'; c.font = '600 34px ' + FONT;
    var hy = wrap(c, 'Point the laser and pull the trigger, or click with the mouse. Left thumbstick or WASD walks; the brass rail is the edge. Point at a star, planet or the Moon on the dome for its card. Benches open on the screen to your right; the desk on your left opens the other exhibits.', 36, 790, W - 72, 46);
    c.fillStyle = '#7f9cc8'; c.font = '600 30px ' + FONT;
    hy = wrap(c, "Real sky from the Tonight's Sky engine for this moment: Yale Bright Star Catalogue to magnitude 4.5, the Moon and planets (drawn bigger than life so you can find them).", 36, hy + 6, W - 72, 40);
    if (S.highlight) { c.fillStyle = '#ffd94d'; c.font = '700 36px ' + FONT; c.fillText('◎ Ringed on the dome: ' + S.highlight.name + ' (' + describeDir(S.highlight.alt, S.highlight.az) + ')', 36, hy + 24); }
  }

  function drawWing(c, ui) {
    var W = ui.cw, Hh = ui.ch;
    rr(c, 0, 0, W, Hh, 28); c.fillStyle = '#0a1120'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#b08a3e'; c.stroke();
    c.fillStyle = '#ffcf7d'; c.font = '800 46px ' + FONT; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('EXHIBITS · OPEN THE FULL PAGE', 30, 62);
    c.fillStyle = '#9fb3d6'; c.font = '600 28px ' + FONT; c.fillText('These leave VR and open the existing page. Browser Back returns here.', 30, 104);
    var cols = 4, gap = 14, x0 = 26, y0 = 128, bw = (W - 2 * x0 - gap * (cols - 1)) / cols, bh = (Hh - y0 - 26 - gap * 3) / 4;
    EXHIBITS.forEach(function (e, i) {
      var col = i % cols, row = Math.floor(i / cols), x = x0 + col * (bw + gap), y = y0 + row * (bh + gap);
      ui.button(x, y, bw, bh - 0, e[1], function () { window.location.href = e[0]; }, { id: 'go:' + e[0], size: 31, fg: e[3] });
      c.fillStyle = '#9fb3d6'; c.font = '600 24px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(e[2], x + bw / 2, y + bh - 12);
    });
  }

  /* ---------- engine-backed bench content ---------- */
  var nightCache = { key: null }, passCache = { key: null }, phaseCache = { key: null };
  function nightTimesCached(base) {
    var key = base + ':' + S.lat + ':' + S.lon;
    if (nightCache.key !== key) nightCache = { key: key, v: A.nightTimes(S.lat, S.lon, A.julianDay(new Date(base))) };
    return nightCache.v;
  }
  function describeDir(alt, az) { return Math.round(alt) + '° up, toward the ' + A.compass(az); }
  function lightText(sec) { if (sec < 120) return sec.toFixed(1) + ' seconds'; if (sec < 7200) return (sec / 60).toFixed(1) + ' minutes'; return (sec / 3600).toFixed(1) + ' hours'; }
  function lyText(ly) { if (ly >= 1e6) return (ly / 1e6).toFixed(1) + ' million light-years'; return (ly < 20 ? ly.toFixed(1) : Math.round(ly).toLocaleString('en-US')) + ' light-years'; }
  function leftWhen(ly) { var year = new Date(S.t).getUTCFullYear(); if (ly >= 1e6) return 'about ' + (ly / 1e6).toFixed(1) + ' million years ago'; var y = Math.round(year - ly); return 'around ' + (y > 0 ? 'the year ' + y : Math.abs(y) + ' BCE'); }
  function starAltAz(s) { return A.vecToAltAz(eqJ2000ToH(s.v)); }
  function upItems() { // the same selection rules as app.js updatePanels()
    var f = F, items = [], lim = skyLimit(f.sun.alt);
    f.bodies.forEach(function (b) { if (b.kind === 'moon' && b.alt > 0) items.push(b); if (b.kind === 'planet' && b.alt > 5 && b.mag < 6.5) items.push(b); });
    stars.forEach(function (s) { if (s.name && s.mag < 1.5) { var h = starAltAz(s); if (h.alt > 10 && s.mag < lim) items.push({ kind: 'star', name: s.name, alt: h.alt, az: h.az, mag: s.mag }); } });
    if (f.sun.alt < -12) deep.forEach(function (d) { var h = A.vecToAltAz(eqJ2000ToH(d.v)); if (h.alt > 25 && d.mag < 4.6) items.push({ kind: 'deep', name: d.name, alt: h.alt, az: h.az, mag: d.mag }); });
    f.sats.forEach(function (s) { if (/ISS/.test(s.name) && s.alt > 10) items.unshift(s); });
    return items.slice(0, 14);
  }
  function moonEvents() {
    var key = Math.floor(S.t / 3600000) + ':' + S.lat + ':' + S.lon;
    if (phaseCache.key === key) return phaseCache.v;
    var jd0 = A.julianDay(new Date(S.t)), prev = A.moonPhase(jd0).lonDiff, nextFull = null, nextNew = null;
    for (var k = 1; k <= 31 * 24 && (!nextFull || !nextNew); k++) {
      var d = A.moonPhase(jd0 + k / 24).lonDiff;
      if (!nextFull && prev < 180 && d >= 180) nextFull = jd0 + k / 24;
      if (!nextNew && d < prev - 180) nextNew = jd0 + k / 24;
      prev = d;
    }
    var mr = A.crossings(function (j) { var m = A.moon(j); return { ra: m.ra, dec: m.dec, altFix: function (a) { return A.topocentricMoonAlt(a, m.r); } }; }, S.lat, S.lon, jd0, 1, 0.125, 10);
    phaseCache = { key: key, v: { full: nextFull, nw: nextNew, rise: mr.rises[0] || null, set: mr.sets[0] || null } };
    return phaseCache.v;
  }
  function issPasses() {
    var key = Math.floor(S.t / 1800000) + ':' + S.place.id;
    if (passCache.key === key) return passCache.v;
    var out = [];
    sats.filter(function (s) { return s.group === 'iss'; }).forEach(function (s) { out = out.concat(SP.findPasses(s, S.lat, S.lon, new Date(S.t), 48, 10, 30)); });
    out.sort(function (a, b) { return a.rise - b.rise; });
    passCache = { key: key, v: out };
    return out;
  }

  function panelHead(c, ui, kicker, title) {
    var W = ui.cw;
    rr(c, 0, 0, W, ui.ch, 26); c.fillStyle = '#0b1424'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#46618c'; c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = '#ffcf7d'; c.font = '800 34px ' + FONT; c.fillText(kicker, 40, 62);
    c.fillStyle = '#ffffff'; c.font = '800 58px ' + FONT; c.fillText(title, 40, 130);
    ui.button(W - 230, 26, 200, 80, '✕ CLOSE', function () { S.card = null; openPanel(null); }, { id: 'close', size: 34 });
  }
  function txt(c, size, color) { c.font = (size >= 38 ? '700 ' : '500 ') + size + 'px ' + FONT; c.fillStyle = color || '#e6edf8'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; }
  function mark(o) { S.highlight = { name: o.name, alt: o.alt, az: o.az, kind: o.kind }; refresh(true); }
  function markStar(hr) { var s = starByHR[hr], h = starAltAz(s); mark({ name: s.name.split(' (')[0], alt: h.alt, az: h.az }); }

  function drawPanel(c, ui) {
    if (!F) return;
    var W = ui.cw, p = S.panel;
    if (p === 'whatsup') {
      panelHead(c, ui, '02 / GO OUTSIDE', "What's up tonight");
      var nt = nightTimesCached(nightBase()), rows = [];
      var tt = function (j) { return j ? timeText(A.dateFromJD(j).getTime(), false) : '—'; };
      if (nt.sunNeverUp) rows.push(['Sun', 'does not rise']); else if (nt.sunAlwaysUp) rows.push(['Sun', 'does not set']); else { rows.push(['Sunset', tt(nt.sunset)]); rows.push(['Sunrise', tt(nt.sunrise)]); }
      if (nt.neverDark) rows.push(['Full dark', 'not tonight']); else if (!nt.sunNeverUp || nt.darkStart) { rows.push(['Truly dark', tt(nt.darkStart)]); rows.push(['until', tt(nt.darkEnd)]); }
      rows.push(['Times in', zoneName(S.t)]);
      var y = 200; rows.forEach(function (r) { txt(c, 34, '#9fb3d6'); c.fillText(r[0], 40, y); txt(c, 40, '#ffffff'); c.fillText(r[1], 250, y); y += 56; });
      var ph = F.moon.phase; drawMoon(c, 130, y + 100, 86, ph.illuminated, ph.waxing === (S.lat >= 0) ? 0 : Math.PI);
      txt(c, 38, '#ffffff'); c.fillText(ph.name, 240, y + 62); txt(c, 32, '#cfdaf0');
      c.fillText(Math.round(ph.illuminated * 100) + '% lit · ' + ph.age.toFixed(1) + ' days', 240, y + 108);
      wrap(c, F.moon.alt > 0 ? 'Up now, ' + describeDir(F.moon.alt, F.moon.az) : 'Below the horizon now', 240, y + 152, 340, 40);
      txt(c, 32, '#ffcf7d'); c.fillText('Above the horizon now · select one to ring it on the dome', 620, 196);
      var items = upItems();
      if (!items.length) { txt(c, 34); c.fillText(F.sun.alt > -6 ? 'Nothing bright yet: the sky is too bright. Try +1 HR.' : 'Nothing bright is up right now.', 620, 260); }
      items.slice(0, 11).forEach(function (o, i) {
        var yy = 220 + i * 70, what = o.kind === 'planet' ? 'planet' : o.kind === 'moon' ? 'Moon' : o.kind === 'deep' ? 'binoculars' : o.kind === 'sat' ? 'space station!' : 'bright star';
        ui.button(612, yy, 960, 62, '', function () { mark(o); }, { id: 'up:' + o.name, bg: i % 2 ? '#0f1a2c' : '#15233b' });
        txt(c, 36, '#ffffff'); c.font = '700 36px ' + FONT; c.fillText(o.name, 632, yy + 44);
        var nw = c.measureText(o.name).width;
        txt(c, 28, '#9fb3d6'); c.fillText(what, 632 + nw + 18, yy + 43);
        txt(c, 32, '#cfe0ff'); c.textAlign = 'right'; c.fillText(describeDir(o.alt, o.az), 1552, yy + 44); c.textAlign = 'left';
      });
    } else if (p === 'moving') {
      panelHead(c, ui, '03 / ASK', 'Why do the stars move?');
      txt(c, 36); var y2 = wrap(c, 'The stars are not moving. You are. Earth turns once a day, so the whole dome wheels around one point, the celestial pole, right beside Polaris in the north. Turn on star trails, run the time-lapse, then turn around and look north to see the circles.', 40, 210, 1520, 50);
      var pol = starAltAz(starByHR[424]);
      txt(c, 34, '#ffcf7d'); c.fillText('Polaris now: ' + describeDir(pol.alt, pol.az) + '. Stars close to it never set here.', 40, y2 + 24);
      var by = y2 + 70;
      ui.button(40, by, 360, 116, 'STAR TRAILS\n' + (S.layers.trails ? 'ON' : 'OFF'), function () { setLayer('trails'); }, { id: 'p:trails', on: S.layers.trails, color: '#7fe0c8' });
      ui.button(420, by, 360, 116, S.playing ? 'PAUSE\nTIME-LAPSE' : 'RUN TIME-LAPSE\n10 min/s', function () { S.speedIdx = 1; S.playing = !S.playing; }, { id: 'p:lapse', on: S.playing });
      ui.button(800, by, 360, 116, 'RING POLARIS\n(look north)', function () { markStar(424); }, { id: 'p:polaris' });
      ui.button(1180, by, 380, 116, S.place.id === 'quito' ? 'BACK TO\nCOLUMBUS' : 'GO TO QUITO\n(on the equator)', function () { setPlace(S.place.id === 'quito' ? 'columbus' : 'quito'); S.layers.trails = true; }, { id: 'p:quito' });
      txt(c, 32, '#cfdaf0'); wrap(c, 'At the equator the stars rise straight up in the east and set straight down in the west. At the North Pole (PLACE: N. POLE) they circle flat around the sky and never set.', 40, by + 180, 1520, 44);
    } else if (p === 'ecliptic') {
      panelHead(c, ui, '04 / NOTICE', 'The planets all use one road');
      txt(c, 34); var y3 = wrap(c, "The gold line on the dome is the ecliptic, the Sun's yearly path. The Moon and every planet stay close to it, because the solar system is nearly flat.", 40, 200, 1520, 46);
      var sun = F.sun, y4 = y3 + 20;
      F.bodies.filter(function (b) { return b.kind !== 'sun'; }).forEach(function (b) {
        var el = A.separation(b.ra, b.dec, sun.ra, sun.dec), side = A.rev(b.ra * 15 - sun.ra * 15) < 180 ? 'evening sky (east of Sun)' : 'morning sky (west of Sun)';
        txt(c, 38, OBJ.BODIES[b.name].color); c.fillText(b.name, 50, y4);
        txt(c, 32, '#e6edf8'); c.fillText(b.alt > 0 ? describeDir(b.alt, b.az) : 'below the horizon', 290, y4);
        txt(c, 30, '#9fb3d6'); c.fillText(Math.round(el) + '° from the Sun · ' + side + (b.kind === 'planet' ? ' · mag ' + b.mag.toFixed(1) : ''), 760, y4);
        y4 += 52;
      });
      ui.button(40, 872, 440, 96, 'ECLIPTIC ' + (S.layers.ecl ? 'ON' : 'OFF'), function () { setLayer('ecl'); }, { id: 'p:ecl', on: S.layers.ecl, color: '#ffcf7d' });
      var dayRun = S.playing && S.speedIdx === 3;
      ui.button(500, 872, 560, 96, dayRun ? 'PAUSE' : 'RUN 1 DAY PER SECOND', function () { if (dayRun) S.playing = false; else { S.speedIdx = 3; S.playing = true; S.layers.ecl = true; } }, { id: 'p:days', on: dayRun });
    } else if (p === 'moon') {
      panelHead(c, ui, '05 / UNDERSTAND', 'Why the Moon changes shape');
      var ph2 = F.moon.phase, ev = moonEvents();
      drawMoon(c, 230, 400, 165, ph2.illuminated, ph2.waxing === (S.lat >= 0) ? 0 : Math.PI);
      var ly = 214; var ln = function (a, b2) { txt(c, 32, '#9fb3d6'); c.fillText(a, 470, ly); txt(c, 38, '#ffffff'); c.fillText(b2, 820, ly); ly += 58; };
      ln('Phase', ph2.name); ln('Lit', Math.round(ph2.illuminated * 100) + '%'); ln('Age', ph2.age.toFixed(1) + ' days since new Moon');
      ln('Angle from the Sun', Math.round(ph2.elongation) + '°');
      ln('Right now', F.moon.alt > 0 ? describeDir(F.moon.alt, F.moon.az) : 'below the horizon');
      ln('Next moonrise', ev.rise ? timeText(A.dateFromJD(ev.rise).getTime(), true) : '—');
      ln('Next moonset', ev.set ? timeText(A.dateFromJD(ev.set).getTime(), true) : '—');
      ln('Next full Moon', ev.full ? dateText(A.dateFromJD(ev.full).getTime()) : '—'); ln('Next new Moon', ev.nw ? dateText(A.dateFromJD(ev.nw).getTime()) : '—');
      txt(c, 30, '#cfdaf0'); wrap(c, 'Half the Moon is always lit by the Sun. As it orbits Earth (about 29.5 days) we see more or less of that lit half. On the dome, its lit edge points at the Sun.', 40, 760, 1000, 42);
      ui.button(1080, 750, 230, 96, '−1 DAY', function () { setTime(S.t - 86400000); }, { id: 'p:mback' });
      ui.button(1330, 750, 230, 96, '+1 DAY', function () { setTime(S.t + 86400000); }, { id: 'p:mfwd' });
      ui.button(1080, 862, 480, 96, 'RING THE MOON', function () { mark(F.moon); }, { id: 'p:mmark', size: 36 });
    } else if (p === 'light') {
      panelHead(c, ui, '06 / OLD LIGHT', 'You are looking into the past');
      var rows2 = [];
      F.bodies.forEach(function (b) { var s2 = A.lightSeconds(b.distanceKm); rows2.push([b.name, Math.round(b.distanceKm).toLocaleString('en-US') + ' km', lightText(s2), b.kind === 'moon' ? 'just over a second ago' : lightText(s2) + ' ago']); });
      [2491, 7001, 424, 2061, 7924].forEach(function (hr) { var n = OBJ.NAMED[hr]; rows2.push([n[0], lyText(n[1]), Math.round(n[1]).toLocaleString('en-US') + ' years', leftWhen(n[1])]); });
      rows2.push(['Andromeda Galaxy', lyText(2500000), '2.5 million years', leftWhen(2500000)]);
      var yy = 192; txt(c, 28, '#ffcf7d'); c.fillText('OBJECT', 40, yy); c.fillText('DISTANCE', 420, yy); c.fillText('LIGHT TAKES', 830, yy); c.fillText('THE LIGHT LEFT', 1150, yy); yy += 46;
      rows2.forEach(function (r) { txt(c, 32, '#ffffff'); c.font = '700 32px ' + FONT; c.fillText(r[0], 40, yy); txt(c, 30, '#cfdaf0'); c.fillText(r[1], 420, yy); c.fillText(r[2], 830, yy); c.fillText(r[3], 1150, yy); yy += 46; });
    } else if (p === 'latitude') {
      panelHead(c, ui, '07 / WHERE YOU STAND', 'The North Star tells you your latitude');
      var pa = starAltAz(starByHR[424]);
      txt(c, 46, '#ffcf7d'); c.fillText('Latitude ' + S.lat.toFixed(1) + '°   ·   Polaris ' + (pa.alt > 0 ? pa.alt.toFixed(1) + '° up' : 'below the horizon (' + pa.alt.toFixed(1) + '°)'), 40, 224);
      txt(c, 34); var y5 = wrap(c, "Polaris sits almost exactly above Earth's North Pole, so its height above your northern horizon is (nearly) your latitude. At the equator it sits on the horizon; at the North Pole it is straight overhead; south of the equator you cannot see it at all.", 40, 296, 1520, 48);
      var lb = [['quito', 'QUITO 0°'], ['miami', 'MIAMI 26°'], ['columbus', 'COLUMBUS 40°'], ['london', 'LONDON 52°'], ['tromso', 'TROMSØ 70°'], ['northpole', 'N. POLE 90°'], ['sydney', 'SYDNEY −34°']];
      lb.forEach(function (b, i) { ui.button(40 + (i % 4) * 385, y5 + 24 + Math.floor(i / 4) * 116, 365, 100, b[1], function () { setPlace(b[0]); }, { id: 'p:lat:' + b[0], on: S.place.id === b[0], color: '#9fd8ff', size: 36 }); });
      ui.button(40, 880, 560, 90, 'RING POLARIS (look north)', function () { markStar(424); }, { id: 'p:pmark', size: 34 });
    } else if (p === 'sats') {
      panelHead(c, ui, '08 / SPACECRAFT OVERHEAD', 'Catch a satellite going over');
      var iss = sats.filter(function (s) { return s.group === 'iss'; })[0];
      txt(c, 30, '#cfdaf0');
      var ageTxt = iss ? SP.ageDays(iss, new Date(S.t)).toFixed(0) : '?';
      var y6 = wrap(c, 'Orbits: the bundled CelesTrak snapshot from ' + SNAP.fetched + ' (the ISS + ' + (sats.length - 1) + ' Starlinks), so it works offline. At this time the ISS orbit is ' + ageTxt + ' days old; predictions are good for a week or two, then drift by minutes. The 2D page can refresh the orbits when online.', 40, 192, 1520, 42);
      var now = F.sats.filter(function (s) { return /ISS/.test(s.name); })[0];
      txt(c, 36, '#9ff0ff'); c.font = '700 36px ' + FONT;
      c.fillText(!S.layers.sats ? 'Turn on the SATELLITES layer to draw them on the dome' : now && now.alt > 0 ? 'ISS now: ' + describeDir(now.alt, now.az) + (now.lit ? ', in sunlight' : ", in Earth's shadow") : 'ISS now: below the horizon', 40, y6 + 20);
      txt(c, 32, '#ffcf7d'); c.fillText('Next ISS passes above 10° (48 hours) · select one to jump there', 40, y6 + 80);
      var ps = issPasses(), y7 = y6 + 106;
      if (!ps.length) { txt(c, 32); c.fillText('No ISS passes above 10° in the next two days.', 40, y7 + 40); }
      ps.slice(0, 6).forEach(function (pp, i) {
        var vis = pp.visible ? 'VISIBLE ' + timeText(pp.visibleFrom.getTime()) + '–' + timeText(pp.visibleTo.getTime()) : (pp.sunAltAtPeak > -6 ? 'sky too bright' : "in Earth's shadow");
        var yy2 = y7 + i * 70;
        ui.button(40, yy2, 1520, 62, '', function () { S.layers.sats = true; S.playing = false; setTime(pp.peak.getTime()); mark({ name: 'ISS at its highest', alt: pp.maxAlt, az: pp.peakAz }); }, { id: 'pass:' + i, bg: i % 2 ? '#0f1a2c' : '#15233b' });
        txt(c, 32, '#ffffff'); c.font = '700 32px ' + FONT; c.fillText(timeText(pp.rise.getTime(), true), 60, yy2 + 43);
        txt(c, 30, '#cfdaf0'); c.fillText('rises ' + A.compass(pp.riseAz) + ' · up to ' + Math.round(pp.maxAlt) + '° ' + A.compass(pp.peakAz) + ' · sets ' + A.compass(pp.setAz), 470, yy2 + 43);
        txt(c, 30, pp.visible ? '#7fe0c8' : '#7f9cc8'); c.fillText(vis, 1110, yy2 + 43);
      });
      ui.button(W - 570, 26, 320, 80, 'SATELLITES ' + (S.layers.sats ? 'ON' : 'OFF'), function () { setLayer('sats'); }, { id: 'p:sats', on: S.layers.sats, color: '#9ff0ff', size: 32 });
    } else if (p === 'radio') {
      panelHead(c, ui, '09 / RADIO ASTRONOMY', 'Listening to the sky');
      txt(c, 32); var y8 = wrap(c, "Radio eyes paints a simulated radio sky on the dome: the Milky Way's glow, brightest toward the galactic centre in Sagittarius, and the brightest radio sources as orange rings. Radio telescopes can listen in daylight and through clouds.", 40, 196, 1520, 44);
      var yb = y8 + 24; txt(c, 28, '#ffcf7d'); c.fillText('SOURCE', 40, yb); c.fillText('WHERE IT IS NOW', 560, yb); c.fillText('FLUX (Jy)', 1250, yb); yb += 50;
      radioSrc.forEach(function (s) { var h = A.vecToAltAz(eqJ2000ToH(s.v)); txt(c, 34, '#ffffff'); c.font = '700 34px ' + FONT; c.fillText(s.name, 40, yb); txt(c, 32, '#cfdaf0'); c.fillText(h.alt > 0 ? describeDir(h.alt, h.az) : 'below the horizon', 560, yb); c.fillText(String(s.jy), 1250, yb); yb += 54; });
      ui.button(40, 872, 460, 96, 'RADIO EYES ' + (S.layers.radio ? 'ON' : 'OFF'), function () { setLayer('radio'); }, { id: 'p:radio', on: S.layers.radio, color: '#ffb27a' });
      txt(c, 28, '#9fb3d6'); wrap(c, 'The hydrogen line, pulsar timing and the backyard dish plan are full pages: open them from the exhibit desk on your left.', 530, 906, 1030, 38);
    } else if (p === 'card' && S.card) {
      var o = S.card, kind = o.kind === 'planet' ? 'PLANET' : o.kind === 'moon' ? 'THE MOON' : o.kind === 'sun' ? 'THE SUN' : o.kind === 'deep' ? 'BINOCULAR TREASURE' : o.kind === 'radio' ? 'RADIO SOURCE' : o.kind === 'sat' ? 'SATELLITE' : 'STAR';
      panelHead(c, ui, kind + ' · YOU POINTED AT', o.name);
      var rows3 = [['Where', o.alt > 0 ? describeDir(o.alt, o.az) : 'below the horizon (' + Math.round(o.alt) + '°)']];
      if (o.mag !== undefined && o.kind !== 'sun' && o.kind !== 'moon' && o.kind !== 'radio') rows3.push(['Brightness', 'magnitude ' + o.mag.toFixed(1)]);
      if (o.distanceKm) rows3.push(['Distance', Math.round(o.distanceKm).toLocaleString('en-US') + ' km · light takes ' + lightText(A.lightSeconds(o.distanceKm))]);
      if (o.ly) rows3.push(['Distance', lyText(o.ly) + ' · the light left ' + leftWhen(o.ly)]);
      if (o.phase) rows3.push(['Phase', o.phase.name + ', ' + Math.round(o.phase.illuminated * 100) + '% lit']);
      if (o.heightKm) rows3.push(['Height', Math.round(o.heightKm) + ' km up · ' + (o.lit ? 'in sunlight' : "in Earth's shadow")]);
      if (o.con) rows3.push(['Constellation', (DATA.constellations[o.con] || {}).name || o.con]);
      if (o.jy) rows3.push(['Radio flux', o.jy + ' Jy']);
      var yc = 212; rows3.forEach(function (r) { txt(c, 32, '#9fb3d6'); c.fillText(r[0], 40, yc); txt(c, 38, '#ffffff'); c.fillText(r[1], 330, yc); yc += 62; });
      if (o.note) { txt(c, 34, '#e6edf8'); wrap(c, o.note, 40, yc + 30, 1520, 48); }
    }
  }

  /* ---------- pointing at a star / planet on the dome ---------- */
  function pickAt(point) {
    if (!F) return;
    var d = point.clone().sub(CENTER).normalize(), h = [d.x, -d.z, d.y], best = null, bd = 3.0;
    function test(o, v, pri) { var a = Math.acos(Math.max(-1, Math.min(1, v[0] * h[0] + v[1] * h[1] + v[2] * h[2]))) * R2D - (pri || 0); if (a < bd) { bd = a; best = o; } }
    F.bodies.forEach(function (b) { if (b.kind === 'sun' && b.alt < -1) return; test(b, A.altAzToVec(b.alt, b.az), 1); });
    stars.forEach(function (s) {
      if (s.mag > 3.2) return; var v = eqJ2000ToH(s.v), aa = A.vecToAltAz(v), cn = DATA.constellations[s.con] || {};
      test({ kind: 'star', name: s.name || ((s.bayer ? s.bayer + ' ' : '') + (cn.gen || s.con)), alt: aa.alt, az: aa.az, mag: s.mag, con: s.con, ly: s.info ? s.info[1] : null, note: s.info ? s.info[2] : null }, v, s.name ? 0.4 : 0);
    });
    if (S.layers.deep) deep.forEach(function (o) { var v = eqJ2000ToH(o.v); test(Object.assign({}, o, A.vecToAltAz(v)), v); });
    if (S.layers.radio) radioSrc.forEach(function (o) { var v = eqJ2000ToH(o.v); test(Object.assign({}, o, A.vecToAltAz(v)), v, 0.5); });
    F.sats.forEach(function (o) { test(o, A.altAzToVec(o.alt, o.az), 0.5); });
    if (!best) return;
    if (best.kind === 'moon' || best.kind === 'planet' || best.kind === 'sun') best = Object.assign({ note: OBJ.BODIES[best.name].note }, best);
    S.card = best; S.highlight = { name: best.name, alt: best.alt, az: best.az, kind: best.kind }; S.panel = 'card'; showPanel(true); panelUI.dirty = true; refresh(true);
  }

  /* ---------- per-update placement of everything on the dome ---------- */
  function update() {
    compute();
    var f = F, T = f.M, Rr = DOME_R;
    // J2000 -> horizon [e, n, u] (AstroMath matrices) -> room (x = e, y = u, z = -n), scaled to the dome.
    starGroup.matrix.set(
      Rr * T[0], Rr * T[1], Rr * T[2], CENTER.x,
      Rr * T[6], Rr * T[7], Rr * T[8], CENTER.y,
      -Rr * T[3], -Rr * T[4], -Rr * T[5], CENTER.z,
      0, 0, 0, 1);
    starGroup.matrixWorldNeedsUpdate = true;
    var sunAlt = f.sun.alt, sc = skyColor(sunAlt), lim = skyLimit(sunAlt);
    skyMat.uniforms.top.value.setRGB(sc[0] / 255, sc[1] / 255, sc[2] / 255);
    skyMat.uniforms.hor.value.setRGB(Math.min(1, (sc[0] * 1.6 + 14) / 255), Math.min(1, (sc[1] * 1.5 + 16) / 255), Math.min(1, (sc[2] * 1.3 + 22) / 255));
    starMat.uniforms.magLimit.value = lim;
    starMat.uniforms.ground.value = S.layers.ground ? 1 : 0;
    starMat.uniforms.dim.value = S.layers.radio ? 0.35 : 1;
    galPts.material.uniforms.ground.value = S.layers.ground ? 1 : 0;
    consLines.visible = S.layers.lines && !S.layers.radio;
    lineMat.opacity = sunAlt > -6 ? 0.25 : 0.55;
    var vis = function (alt) { return !S.layers.ground || alt > -0.3; };
    groundWall.visible = S.layers.ground; floorMesh.material.opacity = S.layers.ground ? 1 : 0.4; floorMesh.material.depthWrite = S.layers.ground;

    // Sun, Moon, planets: directions straight from the engine's alt/az.
    f.bodies.forEach(function (b) {
      var dir = altAzDir(b.alt, b.az), lab = bodyLabels[b.name], show = vis(b.alt);
      if (b.kind === 'sun') { sunSprite.position.copy(onDome(dir, 0.985)); sunSprite.visible = show; placeLabel(lab, dir, 1.6); lab.visible = show; return; }
      if (b.kind === 'moon') {
        moonMesh.position.copy(onDome(dir, 0.98)); moonMesh.up.set(0, 1, 0); moonMesh.lookAt(CENTER); moonMesh.visible = show;
        var k = Math.round(b.phase.illuminated * 200) / 200;
        if (k !== moonDrawnK) { var mc = moonCanvas.getContext('2d'); mc.clearRect(0, 0, 256, 256); drawMoon(mc, 128, 128, 120, k, 0); moonTex.needsUpdate = true; moonDrawnK = k; }
        // turn the lit limb (+x of the disc) toward the Sun's direction across the dome
        moonMesh.updateMatrix();
        var s = altAzDir(f.sun.alt, f.sun.az), st = s.clone().sub(dir.clone().multiplyScalar(s.dot(dir)));
        var ex = new THREE.Vector3().setFromMatrixColumn(moonMesh.matrix, 0).normalize(), ey = new THREE.Vector3().setFromMatrixColumn(moonMesh.matrix, 1).normalize();
        moonMesh.rotateZ(Math.atan2(st.dot(ey), st.dot(ex)));
        placeLabel(lab, dir, 1.35); lab.visible = show; return;
      }
      var sp = bodySprites[b.name]; sp.position.copy(onDome(dir, 0.98));
      var deg = Math.max(0.45, Math.min(1.35, 0.95 - 0.13 * b.mag)); sp.scale.setScalar(Rr * Math.tan(deg * D2R));
      var bright = b.mag < lim + 1; sp.visible = show && bright; placeLabel(lab, dir, 0.85); lab.visible = show && bright;
    });
    // labels
    consLabels.forEach(function (m) { var v = eqJ2000ToH(m.userData.f.center), aa = A.vecToAltAz(v); m.visible = S.layers.cons && !S.layers.radio && aa.alt > 2; if (m.visible) placeLabel(m, hv3(v), 0, 0.97); });
    starLabels.forEach(function (m) { var s = m.userData.s, v = eqJ2000ToH(s.v), aa = A.vecToAltAz(v); m.visible = S.layers.names && aa.alt > 0.5 && s.mag < lim; if (m.visible) placeLabel(m, hv3(v), 0.65); });
    deepSprites.forEach(function (sp) { var d = sp.userData.d, v = eqJ2000ToH(d.v), aa = A.vecToAltAz(v), on = S.layers.deep && vis(aa.alt) && sunAlt < -12; sp.visible = on; sp.userData.label.visible = on; if (on) { sp.position.copy(onDome(hv3(v), 0.98)); placeLabel(sp.userData.label, hv3(v), 0.6); } });
    // ecliptic & celestial equator, of date
    var ea = eclLine.geometry.attributes.position, qa = eqLine.geometry.attributes.position;
    for (var i = 0; i < 360; i++) {
      var q = A.eclToEq(i, 0, f.d), v1 = hv3(A.applyMat(f.H, A.unitVector(q.ra * 15, q.dec))).multiplyScalar(Rr * 0.992).add(CENTER); ea.setXYZ(i, v1.x, v1.y, v1.z);
      var v2 = hv3(A.applyMat(f.H, A.unitVector(i, 0))).multiplyScalar(Rr * 0.992).add(CENTER); qa.setXYZ(i, v2.x, v2.y, v2.z);
    }
    ea.needsUpdate = true; qa.needsUpdate = true; eclLine.visible = S.layers.ecl; eqLine.visible = S.layers.eq;
    // star trails: the last two hours, as app.js drawTrails
    trailLines.visible = S.layers.trails;
    if (S.layers.trails) {
      var mats = [], steps = 24, span = 2 * 3600000;
      for (var k2 = 0; k2 <= steps; k2++) { var jd = A.julianDay(new Date(S.t - span * k2 / steps)); mats.push(A.matMul(A.horizonMatrix(jd, S.lat, S.lon), A.precessionMatrix(jd))); }
      var ta = trailLines.geometry.attributes.position, idx = 0;
      trailLines.userData.stars.forEach(function (st) {
        var prev = null;
        for (var k3 = 0; k3 <= steps; k3++) {
          var v = A.applyMat(mats[k3], st.v), p = hv3(v).multiplyScalar(Rr * 0.993).add(CENTER);
          if (prev) { if (S.layers.ground && (v[2] < 0 || prev.u < 0)) { ta.setXYZ(idx++, 0, -50, 0); ta.setXYZ(idx++, 0, -50, 0); } else { ta.setXYZ(idx++, prev.p.x, prev.p.y, prev.p.z); ta.setXYZ(idx++, p.x, p.y, p.z); } }
          prev = { p: p, u: v[2] };
        }
      });
      ta.needsUpdate = true;
    }
    gridLines.visible = S.layers.grid;
    // radio eyes
    radioGroup.visible = S.layers.radio;
    if (S.layers.radio) {
      var ga = galPts.geometry.attributes.position;
      galPlane.forEach(function (g, j) { var p = hv3(eqJ2000ToH(g.v)).multiplyScalar(Rr * 0.99).add(CENTER); ga.setXYZ(j, p.x, p.y, p.z); });
      ga.needsUpdate = true;
      radioGroup.children.forEach(function (m) { if (!m.userData.s) return; var v = eqJ2000ToH(m.userData.s.v), aa = A.vecToAltAz(v), dir = hv3(v); m.visible = vis(aa.alt); m.userData.label.visible = m.visible; m.position.copy(onDome(dir, 0.975)); m.lookAt(CENTER); placeLabel(m.userData.label, dir, 1.1); });
    }
    // satellites
    satPts.visible = S.layers.sats; satLabel.visible = false;
    if (S.layers.sats) {
      var sa = satPts.geometry.attributes.position, sc2 = satPts.geometry.attributes.color, j2 = 0;
      f.sats.forEach(function (s) {
        if (!vis(s.alt)) return; var dir = altAzDir(s.alt, s.az), p = onDome(dir, 0.97);
        sa.setXYZ(j2, p.x, p.y, p.z); var lit = s.lit && sunAlt < -4; sc2.setXYZ(j2, lit ? 0.62 : 0.3, lit ? 0.94 : 0.36, lit ? 1 : 0.45); j2++;
        if (/ISS/.test(s.name)) { satLabel.visible = true; placeLabel(satLabel, dir, 0.7); }
      });
      for (var z = j2; z < sats.length; z++) sa.setXYZ(z, 0, -50, 0);
      sa.needsUpdate = true; sc2.needsUpdate = true;
    }
    // ring marker
    if (S.highlight && S.highlight.kind === 'moon') { S.highlight.alt = f.moon.alt; S.highlight.az = f.moon.az; }
    highlightRing.visible = !!S.highlight;
    if (S.highlight) { highlightRing.position.copy(onDome(altAzDir(S.highlight.alt, S.highlight.az), 0.97)); highlightRing.lookAt(CENTER); }
  }

  /* ---------- hover highlight on the canvas consoles (laser or mouse) ---------- */
  function hoverScan() {
    var uis = [consoleUI, wingUI, panelUI], hov = {};
    document.querySelectorAll('[raycaster]').forEach(function (e) {
      var rc = e.components.raycaster; if (!rc || !rc.intersections || !rc.intersections.length) return;
      var it = rc.intersections[0]; if (!it.uv) return;
      uis.forEach(function (u) { if (it.object === u.mesh) { var r = u.at(it.uv); if (r) hov[u.name] = r.hit.id; } });
    });
    uis.forEach(function (u) { var id = hov[u.name] || null; if (u.hoverId !== id) { u.hoverId = id; u.dirty = true; } });
  }

  AFRAME.registerComponent('planetarium', {
    init: function () {
      buildRoom(this.el);
      var self = this;
      function uiBy(n) { return ({ console: consoleUI, wing: wingUI, panel: panelUI })[n]; }
      // Automation / test hook: read back where the dome actually drew things from the scene graph.
      window.TSVR = {
        state: S, frame: function () { return F; }, setTime: setTime, setPlace: setPlace, setLayer: setLayer, openPanel: openPanel,
        update: function () { update(); consoleUI.render(); if (S.panel) panelUI.render(); },
        press: function (ui, id) { var u = uiBy(ui); u.render(); return u.press(id); },
        hitIds: function (ui) { return uiBy(ui).hits.map(function (h) { return h.id; }); },
        domeStar: function (hr) { starGroup.updateMatrixWorld(true); var v = new THREE.Vector3().fromArray(starByHR[hr].v).applyMatrix4(starGroup.matrixWorld); return roomAltAz(v); },
        domeBody: function (name) { var o = name === 'Moon' ? moonMesh : name === 'Sun' ? sunSprite : bodySprites[name]; o.updateMatrixWorld(true); return roomAltAz(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)); },
        moonLimbToSun: function () {
          moonMesh.updateMatrixWorld(true); var ex = new THREE.Vector3().setFromMatrixColumn(moonMesh.matrixWorld, 0).normalize();
          var m = altAzDir(F.moon.alt, F.moon.az), s = altAzDir(F.sun.alt, F.sun.az), st = s.clone().sub(m.clone().multiplyScalar(s.dot(m))).normalize();
          return Math.acos(Math.max(-1, Math.min(1, ex.dot(st)))) * R2D;
        },
        visible: function () { return { lines: consLines.visible, trails: trailLines.visible, ecl: eclLine.visible, sats: satPts.visible, radio: radioGroup.visible, panel: panelEl.object3D.visible }; },
        pickDir: function (alt, az) { pickAt(onDome(altAzDir(alt, az), 1)); return S.card && { name: S.card.name, kind: S.card.kind }; },
        screenOf: function (ui, id) { // screen position of a console button, for real mouse clicks in tests
          var u = uiBy(ui); u.render(); var h = u.hits.filter(function (k) { return k.id === id; })[0]; if (!h) return null;
          var pw = u.mesh.geometry.parameters.width, ph = u.mesh.geometry.parameters.height;
          u.mesh.updateMatrixWorld(true);
          var p = new THREE.Vector3(((h.x + h.w / 2) / u.cw - 0.5) * pw, (0.5 - (h.y + h.h / 2) / u.ch) * ph, 0).applyMatrix4(u.mesh.matrixWorld);
          var cam = self.el.sceneEl.camera; cam.updateMatrixWorld(true); p.project(cam); var cv = self.el.sceneEl.canvas.getBoundingClientRect();
          return { x: cv.left + (p.x + 1) / 2 * cv.width, y: cv.top + (1 - p.y) / 2 * cv.height };
        }
      };
      update(); consoleUI.render();
    },
    tick: function (time, dt) {
      dt = Math.min(dt || 16, 100);
      if (S.playing) { S.t += SPEEDS[S.speedIdx][0] * dt; needUpdate = true; }
      var renderer = this.el.sceneEl.renderer;
      starMat.uniforms.pxScale.value = renderer && renderer.xr && renderer.xr.isPresenting ? 1.5 : Math.min(2, window.devicePixelRatio || 1);
      galPts.material.uniforms.pxScale.value = starMat.uniforms.pxScale.value;
      if (needUpdate && time - lastUpdate > (S.playing ? 60 : 0)) { update(); lastUpdate = time; needUpdate = false; consoleUI.dirty = true; if (S.panel) panelUI.dirty = true; }
      hoverScan();
      if (consoleUI.dirty && time - lastConsoleDraw > (S.playing ? 250 : 0)) { consoleUI.render(); lastConsoleDraw = time; }
      if (S.panel && panelUI.dirty && time - lastPanelDraw > (S.playing ? 500 : 0)) { panelUI.render(); lastPanelDraw = time; }
      if (wingUI.dirty) wingUI.render();
      if (highlightRing.visible) highlightRing.scale.setScalar(1 + 0.15 * Math.sin(time / 250));
      // keep desktop WASD walking inside the brass rail as well
      var cam = document.querySelector('#cam'), rig = document.querySelector('#rig');
      if (cam && rig) {
        var w = new THREE.Vector3(); cam.object3D.getWorldPosition(w); var r = Math.hypot(w.x, w.z);
        if (r > 5.6) { var k = 5.6 / r; rig.object3D.position.x += w.x * k - w.x; rig.object3D.position.z += w.z * k - w.z; }
      }
    }
  });
})();
