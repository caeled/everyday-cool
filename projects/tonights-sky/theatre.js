/* Tonight's Sky: Planetarium Theatre (theatre.html).
   A theatre room: one big dome, a ring of reclined seats, and ONE lit console in the middle.
   All astronomy comes from the workshop engine (AstroMath / SKY_DATA / SKY_OBJECTS / RadioMath), computed
   exactly as vr.js and app.js do (same matrices, precession, topocentric Moon). This file maps the engine's
   horizon vectors onto the dome, paints optional real all-sky photographs behind the stars, and runs the
   console, spotlight pictures, the narrated tour and the show player (theatre-ssc.js).
   Room axes: +X = east, +Y = up, -Z = north. Dome centre at eye height above the console. */
(function () {
  'use strict';
  var A = window.AstroMath, DATA = window.SKY_DATA, OBJ = window.SKY_OBJECTS, R = window.RadioMath, TD = window.THEATRE_DATA;
  var D2R = Math.PI / 180, R2D = 180 / Math.PI;
  var DOME_R = 30, EYE = 1.6, CENTER = new THREE.Vector3(0, EYE, 0);
  var ROOM_R = 9.6, SEAT_R = 4.7, WALK_R = 8.4;
  var OPERATOR = { x: 0, z: -1.05 };                           // operator's spot, just north of the console, facing south

  var S = {
    place: TD.CITIES[0], lat: TD.CITIES[0].lat, lon: TD.CITIES[0].lon, tz: TD.CITIES[0].tz,
    t: Date.now(), rate: { mode: 'real', dir: 1, custom: 1 }, stepAcc: 0,
    layers: { painted: true, lines: true, names: true, cons: true, planets: true, grid: false, eq: false, ecl: false, daylight: true, ground: true, compass: true },
    survey: { on: false, id: 'eso', gain: 1, status: {} },
    tab: 'time', region: 'na', spot: null, spotLive: false, card: null,
    tour: null, voice: true, note: ''
  };
  var RATES = { real: 1, hour: 3600 };
  /* ---------- time: wall clock in any zone, any year (BC too) ---------- */
  var fmtCache = {};
  function fmt(tz, opts) {
    var key = tz + JSON.stringify(opts);
    if (!fmtCache[key]) { try { fmtCache[key] = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: tz }, opts)); } catch (e) { fmtCache[key] = new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: 'UTC' }, opts)); } }
    return fmtCache[key];
  }
  function utcMs(y, mo, d, h, mi, s) { var dt = new Date(0); dt.setUTCFullYear(y, mo - 1, d); dt.setUTCHours(h || 0, mi || 0, s || 0, 0); return dt.getTime(); }
  var WD = { Sun: 'Sun', Mon: 'Mon', Tue: 'Tue', Wed: 'Wed', Thu: 'Thu', Fri: 'Fri', Sat: 'Sat' };
  function wallParts(ms, tz) {
    var o = {};
    fmt(tz || S.tz, { hourCycle: 'h23', era: 'short', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    var y = +String(o.year).replace(/[^0-9]/g, ''); if (/^B/i.test(o.era || '')) y = 1 - y;
    return { y: y, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: WD[o.weekday] || o.weekday };
  }
  function offsetMs(ms, tz) { var p = wallParts(ms, tz); return utcMs(p.y, p.mo, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000; }
  function wallToMs(y, mo, d, h, mi, tz) { tz = tz || S.tz; var guess = utcMs(y, mo, d, h, mi, 0), t = guess - offsetMs(guess, tz); return guess - offsetMs(t, tz); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function yearText(y) { return y <= 0 ? (1 - y) + ' BC' : y < 1000 ? 'AD ' + y : String(y); }
  function zoneName(ms) { var n = ''; fmt(S.tz, { timeZoneName: 'short' }).formatToParts(new Date(ms)).forEach(function (p) { if (p.type === 'timeZoneName') n = p.value; }); return n; }
  function clockText(p) { var h = p.h % 12 || 12; return h + ':' + (p.mi < 10 ? '0' : '') + p.mi + (p.h < 12 ? ' AM' : ' PM'); }
  function dateLine(ms) { var p = wallParts(ms); return p.wd + ' ' + MON[p.mo - 1] + ' ' + p.d + ', ' + yearText(p.y) + '  ·  ' + clockText(p) + ' ' + zoneName(ms); }
  function addCal(field, n) {
    var p = wallParts(S.t);
    if (field === 'y') { p.y += n; if (p.mo === 2 && p.d === 29) p.d = 28; }
    else if (field === 'mo') { p.mo += n; while (p.mo > 12) { p.mo -= 12; p.y++; } while (p.mo < 1) { p.mo += 12; p.y--; } p.d = Math.min(p.d, 28 + (p.mo === 2 ? 0 : 2)); }
    else if (field === 'd') p.d += n; else if (field === 'h') p.h += n; else if (field === 'mi') p.mi += n;
    var t = wallToMs(p.y, p.mo, p.d, p.h, p.mi, S.tz);
    var yr = wallParts(t).y; if (yr < -2999 || yr > 3999) return false;   // keep to the range the engine's formulas can sensibly reach
    setTime(t); return true;
  }
  function tonightAt(h) { var p = wallParts(Date.now()), t = wallToMs(p.y, p.mo, p.d, h, 0, S.tz); if (t < Date.now() - 3 * 3600000) t = wallToMs(p.y, p.mo, p.d + 1, h, 0, S.tz); return t; }

  /* ---------- colours and star limits (same tables as app.js / vr.js) ---------- */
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
  var starByHR = {}; stars.forEach(function (s) { starByHR[s.hr] = s; });
  var figures = DATA.figures.map(function (f) {
    var sum = [0, 0, 0];
    var polys = f[1].map(function (poly) { return poly.map(function (pt) { var v = A.unitVector(pt[0], pt[1]); sum[0] += v[0]; sum[1] += v[1]; sum[2] += v[2]; return v; }); });
    var len = Math.hypot(sum[0], sum[1], sum[2]) || 1;
    return { id: f[0], polys: polys, center: [sum[0] / len, sum[1] / len, sum[2] / len], info: DATA.constellations[f[0]] };
  });
  var deep = OBJ.DEEP_SKY.map(function (d) { return { kind: 'deep', id: d[0], name: d[1], ra: d[2] * 15, dec: d[3], mag: d[4], ly: d[5], note: d[6], v: A.unitVector(d[2] * 15, d[3]) }; });
  var deepById = {}; deep.forEach(function (d) { deepById[d.id] = d; });
  var spotById = {}; TD.SPOT.forEach(function (s) { spotById[s.id] = s; });

  /* ---------- frame: the same computation as app.js computeFrame() / vr.js compute() ---------- */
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
    var byName = {}; bodies.forEach(function (b) { byName[b.name] = b; });
    F = { jd: jd, M: M, H: H, sun: bodies[0], moon: bodies[1], bodies: bodies, byName: byName, d: A.dayNumber(jd) };
  }

  /* ---------- horizon vector <-> room ---------- */
  function hv3(h) { return new THREE.Vector3(h[0], h[2], -h[1]); }
  function altAzDir(alt, az) { return hv3(A.altAzToVec(alt, az)); }
  function onDome(dir, k) { return dir.clone().multiplyScalar(DOME_R * (k || 1)).add(CENTER); }
  function roomAltAz(p) { var d = p.clone().sub(CENTER), L = d.length(); return { alt: Math.asin(d.y / L) * R2D, az: A.rev(Math.atan2(d.x, -d.z) * R2D) }; }
  function eqJ2000ToH(v) { return A.applyMat(F.M, v); }
  function dirAltAz(d) { return { alt: Math.asin(Math.max(-1, Math.min(1, d.y))) * R2D, az: A.rev(Math.atan2(d.x, -d.z) * R2D) }; }

  /* ---------- canvas helpers ---------- */
  function tex(canvas) { var t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  var FONT = 'system-ui, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  /* Dome labels: one front-facing plane each, turned to face the dome centre. You can never get behind
     them (they sit 29 m out and you stay inside the 8.4 m rail), so they can't be read mirrored. */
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
    m.renderOrder = 5; m.userData.text = text;
    return m;
  }
  function placeLabel(m, dir, below, k) { m.position.copy(onDome(dir, k || 0.975)); m.up.set(0, 1, 0); m.lookAt(CENTER); if (below) m.translateY(-below); }
  function wrap(c, text, x, y, maxW, lh, maxLines) {
    var words = String(text).split(' '), line = '', n = 0;
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (c.measureText(test).width > maxW && line) { c.fillText(line, x, y); y += lh; n++; line = words[i]; if (maxLines && n >= maxLines) return y; } else line = test;
    }
    if (line) { c.fillText(line, x, y); y += lh; }
    return y;
  }
  function drawMoon(c, x, y, r, k, ang) {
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

  /* ---------- canvas control surface with uv hit testing (laser or mouse), as vr.js ---------- */
  function UI(name, cw, ch, ww, wh, draw, opaque) {
    this.name = name; this.cw = cw; this.ch = ch; this.draw = draw; this.hits = []; this.hoverId = null;
    this.canvas = document.createElement('canvas'); this.canvas.width = cw; this.canvas.height = ch;
    this.ctx = this.canvas.getContext('2d'); this.texture = tex(this.canvas);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: this.texture, transparent: !opaque }));
    this.mesh.renderOrder = 10;
    this.holder = new THREE.Group(); this.holder.add(this.mesh);
    var el = this.el = document.createElement('a-entity');
    el.classList.add('clickable'); el.id = 'ui-' + name;
    var self = this;
    el.addEventListener('click', function (e) { var i = e.detail && e.detail.intersection; if (i && i.uv) self.click(i.uv); });
  }
  UI.prototype.render = function () { var c = this.ctx; this.hits = []; c.clearRect(0, 0, this.cw, this.ch); this.draw(c, this); this.texture.needsUpdate = true; this.dirty = false; };
  UI.prototype.at = function (uv) { var x = uv.x * this.cw, y = (1 - uv.y) * this.ch; for (var i = this.hits.length - 1; i >= 0; i--) { var h = this.hits[i]; if (h.action && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return { hit: h, x: x, y: y }; } return null; };
  UI.prototype.click = function (uv) { var r = this.at(uv); if (r && r.hit.action) { r.hit.action(r.x, r.y, r.hit); refresh(); this.render(); } };
  UI.prototype.press = function (id) {
    var h = this.hits.filter(function (k) { return k.id === id; })[0]; if (!h) return false;
    this.click({ x: (h.x + h.w / 2) / this.cw, y: 1 - (h.y + h.h / 2) / this.ch }); return true;
  };
  UI.prototype.button = function (x, y, w, h, label, action, o) {
    o = o || {}; var c = this.ctx, id = o.id || label, hov = this.hoverId === id;
    rr(c, x, y, w, h, Math.min(16, h / 4));
    c.fillStyle = o.on ? (o.color || '#ffcf7d') : hov ? '#2a3d5c' : (o.bg || '#132036'); c.fill();
    c.lineWidth = hov ? 6 : 3; c.strokeStyle = hov ? '#ffffff' : o.on ? (o.color || '#ffcf7d') : (o.edge || '#46618c'); c.stroke();
    c.fillStyle = o.on ? '#0a0f18' : (o.fg || '#eef3ff');
    var size = o.size || 34; c.font = '700 ' + size + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    var lines = String(label).split('\n');
    lines.forEach(function (ln, i) { c.fillText(ln, x + w / 2, y + h / 2 + 2 + (i - (lines.length - 1) / 2) * size * 1.08); });
    this.hits.push({ x: x, y: y, w: w, h: h, id: id, action: action });
  };

  /* ---------- scene state ---------- */
  var root, sceneEl, starGroup, starMat, starPts, lineMat, consLines, eclLine, eqLine, gridLines, skyMat, DOT;
  var surveyMesh, surveyMat, surveyTex = {}, bodySprites = {}, bodyLabels = {}, moonMesh, moonCanvas, moonTex, moonDrawnK = -1, sunSprite;
  var consLabels = [], starLabels = [], deepSprites = [], compassGroup, pointer, ringMesh, arrowMesh, screenGroup, picMesh, picFrame, captionUI;
  var consoleUI, seatsEl, seatInst, showLabelGroup;
  var needUpdate = true, lastConsoleDraw = 0, ticks = 0;
  function refresh() { needUpdate = true; if (consoleUI) consoleUI.dirty = true; }
  function setTime(ms) { S.t = ms; refresh(); }
  function setPlaceObj(p) { S.place = p; S.lat = p.lat; S.lon = p.lon; S.tz = p.tz; refresh(); }
  function setPlace(id) { var p = TD.CITIES.filter(function (q) { return q.id === id; })[0]; if (p) { setPlaceObj(p); return true; } return false; }
  function solarZone(lon) { var off = Math.round(lon / 15); return off === 0 ? 'UTC' : 'Etc/GMT' + (off > 0 ? '-' : '+') + Math.abs(off); }
  function setLatLon(lat, lon, name) {
    lat = Math.max(-89.99, Math.min(89.99, Math.round(lat * 100) / 100)); lon = ((Math.round(lon * 100) / 100 + 540) % 360) - 180;
    setPlaceObj({ id: 'custom', name: name || ('Custom spot ' + Math.abs(lat).toFixed(1) + '°' + (lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(lon).toFixed(1) + '°' + (lon >= 0 ? 'E' : 'W')), lat: lat, lon: lon, tz: solarZone(lon), custom: true });
  }
  function setRate(mode, dir) { S.rate.mode = mode; S.rate.dir = dir || 1; S.stepAcc = 0; refresh(); }

  /* ================= build the theatre ================= */
  function std(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.85, metalness: 0.1 }, o || {})); }
  function buildRoom(el) {
    root = el.object3D; DOT = dotTexture();
    // Sky dome: inside of a sphere, coloured by the Sun's altitude (as vr.js).
    skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color(0.02, 0.04, 0.09) }, hor: { value: new THREE.Color(0.06, 0.09, 0.17) }, cy: { value: EYE } },
      vertexShader: 'varying float vUp; uniform float cy; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vUp = (w.y-cy)/' + DOME_R.toFixed(1) + '; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying float vUp; uniform vec3 top; uniform vec3 hor; void main(){ float k = pow(clamp(1.0-max(vUp,0.0),0.0,1.0), 3.0); vec3 c = mix(top, hor, k); if (vUp < 0.0) c = vec3(0.012,0.016,0.026); gl_FragColor = vec4(c, 1.0); }'
    });
    var dome = new THREE.Mesh(new THREE.SphereGeometry(DOME_R * 1.01, 96, 48), skyMat);
    dome.position.copy(CENTER); dome.renderOrder = -10;
    var domeEl = document.createElement('a-entity'); domeEl.id = 'dome'; domeEl.classList.add('clickable');
    domeEl.addEventListener('click', function (e) { var i = e.detail && e.detail.intersection; if (i) pickAt(i.point); });
    el.appendChild(domeEl); domeEl.setObject3D('mesh', dome);

    // J2000 group: stars, figures and the survey photo all turn together with one matrix (precession included).
    starGroup = new THREE.Group(); starGroup.matrixAutoUpdate = false; root.add(starGroup);
    surveyMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { map: { value: null }, gain: { value: 1 }, black: { value: 0 }, cy: { value: EYE }, ground: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying float vY; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vY = w.y; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform sampler2D map; uniform float gain, black, cy, ground; varying vec2 vUv; varying float vY; void main(){ if (ground > 0.5 && vY < cy - 0.05) discard; vec3 c = max(texture2D(map, vUv).rgb - vec3(black), 0.0) / (1.0 - black); gl_FragColor = vec4(c*gain, 1.0); }'
    });
    surveyMesh = new THREE.Mesh(surveyGeometry('eq'), surveyMat); surveyMesh.renderOrder = -5; surveyMesh.frustumCulled = false; surveyMesh.visible = false;
    starGroup.add(surveyMesh);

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

    function dynLine(nPts, color, opacity) {
      var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nPts * 3), 3));
      var L = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: opacity, depthWrite: false })); L.frustumCulled = false; L.renderOrder = 1; root.add(L); return L;
    }
    eclLine = dynLine(360, 0xffcf7d, 0.85); eqLine = dynLine(360, 0x7fe0c8, 0.6);
    var gp = [];
    [30, 60].forEach(function (h) { for (var a2 = 0; a2 < 360; a2 += 3) { var p = onDome(altAzDir(h, a2), 0.99), q = onDome(altAzDir(h, a2 + 3), 0.99); gp.push(p.x, p.y, p.z, q.x, q.y, q.z); } });
    for (var az = 0; az < 360; az += 45) for (var h2 = 0; h2 < 88; h2 += 4) { var p2 = onDome(altAzDir(h2, az), 0.99), q2 = onDome(altAzDir(h2 + 4, az), 0.99); gp.push(p2.x, p2.y, p2.z, q2.x, q2.y, q2.z); }
    var gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    gridLines = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x78aaff, transparent: true, opacity: 0.3, depthWrite: false })); root.add(gridLines);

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
    figures.forEach(function (f) { if (!f.info || f.info.rank > 2) return; var m = makeLabel(f.info.name.toUpperCase(), 'rgba(170,198,245,.85)', 1.05, { weight: '600' }); m.userData.f = f; root.add(m); consLabels.push(m); });
    stars.forEach(function (s) { if (s.name && (s.mag < 2.05 || s.hr === 424 || s.hr === 5291)) { var m = makeLabel(s.name.split(' (')[0], '#fff2c8', 0.8, { weight: '600' }); m.userData.s = s; root.add(m); starLabels.push(m); } });
    deep.forEach(function (d) {
      var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0x9fd8c0, opacity: 0.55, depthWrite: false, transparent: true }));
      sp.scale.setScalar(DOME_R * Math.tan(1.1 * D2R)); var lb = makeLabel(d.name, '#9fd8c0', 0.55); sp.userData = { d: d, label: lb }; root.add(sp); root.add(lb); deepSprites.push(sp);
    });
    showLabelGroup = new THREE.Group(); root.add(showLabelGroup);

    // Pointer: a ring and an arrow, like a planetarium's arrow pointer.
    pointer = new THREE.Group(); pointer.visible = false; root.add(pointer);
    ringMesh = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.22, 48), new THREE.MeshBasicMaterial({ color: 0xffcf7d, transparent: true, opacity: 0.95, depthWrite: false }));
    ringMesh.renderOrder = 6; pointer.add(ringMesh);
    var ac = document.createElement('canvas'); ac.width = 128; ac.height = 256; var ax = ac.getContext('2d');
    ax.fillStyle = '#ffcf7d'; ax.strokeStyle = '#3a2a08'; ax.lineWidth = 6;
    ax.beginPath(); ax.moveTo(64, 6); ax.lineTo(120, 90); ax.lineTo(84, 90); ax.lineTo(84, 250); ax.lineTo(44, 250); ax.lineTo(44, 90); ax.lineTo(8, 90); ax.closePath(); ax.fill(); ax.stroke();
    arrowMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), new THREE.MeshBasicMaterial({ map: tex(ac), transparent: true, depthWrite: false }));
    arrowMesh.position.set(0, -2.6, 0); arrowMesh.renderOrder = 6; pointer.add(arrowMesh);

    buildTheatre(el);
    buildScreen(el);
  }

  /* The survey sphere: a grid in the picture's own frame (galactic or equatorial), each vertex turned into a
     J2000 direction with the engine's galactic pole, so the photo lines up with the catalogue stars. */
  var surveyGeos = {};
  function surveyGeometry(frame) {
    if (surveyGeos[frame]) return surveyGeos[frame];
    var NL = 180, NB = 90, pos = [], uv = [], idx = [];
    for (var j = 0; j <= NB; j++) for (var i = 0; i <= NL; i++) {
      var lon = i / NL * 360, lat = -90 + j / NB * 180, v;
      if (frame === 'gal') { var q = R.galacticToEq(lon, lat); v = A.unitVector(q.ra * 15, q.dec); } else v = A.unitVector(lon, lat);
      pos.push(v[0] * 1.004, v[1] * 1.004, v[2] * 1.004); uv.push(0.5 - lon / 360, (lat + 90) / 180);
    }
    for (var jj = 0; jj < NB; jj++) for (var ii = 0; ii < NL; ii++) { var a = jj * (NL + 1) + ii, b = a + 1, c = a + NL + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    geo.computeBoundingSphere(); surveyGeos[frame] = geo; return geo;
  }
  function surveyById(id) { return TD.SURVEYS.filter(function (s) { return s.id === id; })[0]; }
  function loadSurvey(id) {
    var sv = surveyById(id); if (!sv) return;
    S.survey.id = id; S.survey.gain = 1;
    if (surveyTex[id]) { applySurvey(); return; }
    if (S.survey.status[id] === 'loading') return;
    S.survey.status[id] = 'loading'; refresh();
    var loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
    var tryUrl = function (url, next) {
      loader.load(url, function (t) {
        t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
        t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
        surveyTex[id] = t; S.survey.status[id] = 'ready'; S.survey.loadedFrom = url; applySurvey(); refresh();
      }, undefined, function () {
        if (next) tryUrl(next, null);
        else { S.survey.status[id] = 'failed'; if (id !== 'eso') { S.note = sv.name + ' could not be fetched from CDS (offline?), so the hosted Milky Way photo is shown.'; loadSurvey('eso'); } refresh(); }
      });
    };
    tryUrl(sv.url, sv.urlBis || null);
  }
  function applySurvey() {
    var sv = surveyById(S.survey.id), t = surveyTex[S.survey.id]; if (!t) return;
    surveyMesh.geometry = surveyGeometry(sv.frame); surveyMat.uniforms.map.value = t; refresh();
  }
  function setRealSky(on) { S.survey.on = on; if (on) loadSurvey(S.survey.id); refresh(); }

  /* ---------- the room itself ---------- */
  function buildTheatre(el) {
    var g = new THREE.Group(); root.add(g);
    var floor = new THREE.Mesh(new THREE.CircleGeometry(ROOM_R, 96), std(0x161c29)); floor.rotation.x = -Math.PI / 2; g.add(floor);
    var carpet = new THREE.Mesh(new THREE.RingGeometry(SEAT_R - 0.75, SEAT_R + 0.75, 96), std(0x2a1b27)); carpet.rotation.x = -Math.PI / 2; carpet.position.y = 0.004; g.add(carpet);
    // The glowing ring round the console: point at it and pull the trigger to walk back to the console.
    var ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.52, 96), new THREE.MeshBasicMaterial({ color: 0x2e5fa8 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.008;
    var ringEl = document.createElement('a-entity'); ringEl.id = 'console-ring'; ringEl.classList.add('clickable');
    ringEl.addEventListener('click', function () { toConsole(); }); el.appendChild(ringEl); ringEl.setObject3D('mesh', ring);
    // Cove: the low wall round the edge of the dome, with an LED strip and the compass points.
    var cove = new THREE.Mesh(new THREE.CylinderGeometry(ROOM_R, ROOM_R, 1.45, 128, 1, true), std(0x0d1322, { side: THREE.BackSide })); cove.position.y = 0.725; g.add(cove);
    var led = new THREE.Mesh(new THREE.TorusGeometry(ROOM_R - 0.03, 0.025, 6, 192), new THREE.MeshBasicMaterial({ color: 0x3a66b0 })); led.rotation.x = Math.PI / 2; led.position.y = 1.45; g.add(led);
    var floorLed = new THREE.Mesh(new THREE.TorusGeometry(ROOM_R - 0.05, 0.02, 6, 192), new THREE.MeshBasicMaterial({ color: 0x1d3a6a })); floorLed.rotation.x = Math.PI / 2; floorLed.position.y = 0.02; g.add(floorLed);
    compassGroup = new THREE.Group(); g.add(compassGroup);
    [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]].forEach(function (c) {
      var big = c[0].length === 1, m = makeLabel(c[0], big ? '#ffcf7d' : '#9fb3d6', big ? 0.5 : 0.32);
      m.material.transparent = true; var a = c[1] * D2R, r = ROOM_R - 0.06;
      m.position.set(Math.sin(a) * r, 1.0, -Math.cos(a) * r); m.lookAt(0, 1.0, 0); compassGroup.add(m);
    });
    // A ring of reclined seats facing the console. Instanced: 16 seats cost a few draw calls.
    var seatAz = []; for (var a = 10; a < 360; a += 20) if (a !== 10 && a !== 350) seatAz.push(a);
    var parts = [
      { geo: new THREE.CylinderGeometry(0.11, 0.16, 0.3, 12), mat: std(0x2b3344, { metalness: 0.4 }), m: function (o) { o.position.set(0, 0.15, 0); } },
      { geo: new THREE.BoxGeometry(0.62, 0.13, 0.62), mat: std(0x7a2333), m: function (o) { o.position.set(0, 0.36, 0.02); } },
      { geo: new THREE.BoxGeometry(0.62, 0.86, 0.11), mat: std(0x7a2333), m: function (o) { o.position.set(0, 0.74, -0.42); o.rotation.x = -38 * D2R; } },
      { geo: new THREE.BoxGeometry(0.07, 0.08, 0.56), mat: std(0x2b3344, { metalness: 0.4 }), m: function (o) { o.position.set(0.345, 0.56, 0.0); } },
      { geo: new THREE.BoxGeometry(0.07, 0.08, 0.56), mat: std(0x2b3344, { metalness: 0.4 }), m: function (o) { o.position.set(-0.345, 0.56, 0.0); } },
      { geo: new THREE.BoxGeometry(0.5, 0.12, 0.3), mat: std(0x7a2333), m: function (o) { o.position.set(0, 0.36, 0.42); o.rotation.x = 12 * D2R; } }
    ];
    var seatGroup = new THREE.Group(); seatInst = [];
    parts.forEach(function (p) {
      var im = new THREE.InstancedMesh(p.geo, p.mat, seatAz.length), o = new THREE.Object3D(), base = new THREE.Object3D();
      seatAz.forEach(function (az, i) {
        var x = Math.sin(az * D2R) * SEAT_R, z = -Math.cos(az * D2R) * SEAT_R;
        base.position.set(x, 0, z); base.rotation.set(0, Math.atan2(-x, -z), 0); base.updateMatrix();
        o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); p.m(o); o.updateMatrix();
        im.setMatrixAt(i, base.matrix.clone().multiply(o.matrix));
      });
      im.instanceMatrix.needsUpdate = true; seatGroup.add(im); seatInst.push(im);
    });
    seatsEl = document.createElement('a-entity'); seatsEl.id = 'seats'; seatsEl.classList.add('clickable');
    seatsEl.addEventListener('click', function (e) { var i = e.detail && e.detail.intersection; if (i && i.instanceId !== undefined) sit(i.instanceId); });
    el.appendChild(seatsEl); seatsEl.setObject3D('mesh', seatGroup);
    seatsEl.userData = { az: seatAz };
    // The console: one desk, one lit screen on a solid backing board.
    var desk = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.9, 0.82), std(0x1b2436, { metalness: 0.35, roughness: 0.6 })); desk.position.set(0, 0.45, -0.1); g.add(desk);
    var trim = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.04, 0.04), std(0xb08a3e, { metalness: 0.7, roughness: 0.35 })); trim.position.set(0, 0.9, -0.52); g.add(trim);
    var glow = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.03, 0.02), new THREE.MeshBasicMaterial({ color: 0xffcf7d })); glow.position.set(0, 0.1, -0.515); g.add(glow);
    var glowB = glow.clone(); glowB.position.z = 0.315; g.add(glowB);
    consoleUI = new UI('console', 2048, 1280, 1.6, 1.0, drawConsole, true);
    var h = consoleUI.holder; h.position.set(0, 1.21, -0.13); h.rotation.set(-55 * D2R, Math.PI, 0, 'YXZ');
    var back = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.06, 0.04), std(0x101827, { metalness: 0.3 })); back.position.z = -0.03; h.add(back);
    el.appendChild(consoleUI.el); consoleUI.el.setObject3D('mesh', h); consoleUI.render();
    var lamp = new THREE.PointLight(0xffd9a0, 0.6, 4, 2); lamp.position.set(0, 2.2, -0.6); g.add(lamp);
  }

  /* ---------- the dome screen: a big picture panel and a caption board, both opaque and facing the centre ---------- */
  var picState = { key: null, aspect: 1, loading: false };
  var CAP_W = 15;
  function buildScreen(el) {
    screenGroup = new THREE.Group(); screenGroup.visible = false; root.add(screenGroup);
    picFrame = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0a1222 })); picFrame.renderOrder = 7; screenGroup.add(picFrame);
    picMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff })); picMesh.position.z = 0.05; picMesh.renderOrder = 8; screenGroup.add(picMesh);
    captionUI = new UI('caption', 1600, 520, CAP_W, CAP_W * 520 / 1600, drawCaption, true);
    captionUI.holder.position.set(0, -6, 0.06); screenGroup.add(captionUI.holder);
    var capEl = captionUI.el; el.appendChild(capEl); capEl.setObject3D('mesh', new THREE.Group());
    capEl.classList.remove('clickable');
  }

  /* ================= spotlight: pointer + real pictures on the dome ================= */
  var texLoader = new THREE.TextureLoader(); texLoader.setCrossOrigin('anonymous');
  var picCache = {};
  function compassWord(az) { return { N: 'north', NNE: 'north-north-east', NE: 'north-east', ENE: 'east-north-east', E: 'east', ESE: 'east-south-east', SE: 'south-east', SSE: 'south-south-east', S: 'south', SSW: 'south-south-west', SW: 'south-west', WSW: 'west-south-west', W: 'west', WNW: 'west-north-west', NW: 'north-west', NNW: 'north-north-west' }[A.compass(az)]; }
  /* Where is something right now? Returns a room direction plus alt/az, straight from the engine. */
  function targetOf(t) {
    if (!t || !F) return null;
    if (t.kind === 'body') { var b = F.byName[t.id]; if (!b) return null; return { dir: altAzDir(b.alt, b.az), alt: b.alt, az: b.az, raDeg: null }; }
    var v = null, raDeg, dec;
    if (t.kind === 'deep') { var d = deepById[t.id]; if (!d) return null; v = d.v; raDeg = d.ra; dec = d.dec; }
    else if (t.kind === 'star') { var s = starByHR[t.hr]; if (!s) return null; v = s.v; raDeg = s.ra; dec = s.dec; }
    else if (t.kind === 'con') { var f = figures.filter(function (q) { return q.id === t.id; })[0]; if (!f) return null; v = f.center; }
    else if (t.kind === 'radec') { v = A.unitVector(t.ra, t.dec); raDeg = t.ra; dec = t.dec; }
    else if (t.kind === 'altaz') { return { dir: altAzDir(t.alt, t.az), alt: t.alt, az: t.az }; }
    if (!v) return null;
    var h = eqJ2000ToH(v), aa = A.vecToAltAz(h);
    return { dir: hv3(h), alt: aa.alt, az: aa.az, raDeg: raDeg, dec: dec };
  }
  var point = { cur: null, from: null, t0: 0, dur: 0 };
  function aimPointer(t) {
    var g = targetOf(t); if (!g) { pointer.visible = false; return; }
    point.from = point.cur ? point.cur.clone() : altAzDir(30, 180); point.t0 = performance.now(); point.dur = 2200; point.target = t;
  }
  function spotTitle(sp) {
    if (sp.kind === 'body') return sp.id;
    var d = deepById[sp.id]; return d ? d.name + (d.id.charAt(0) === 'M' ? ' (' + d.id + ')' : d.id === 'N869' ? ' (NGC 869/884)' : '') : sp.id;
  }
  function openSpot(id, o) {
    o = o || {};
    var sp = spotById[id]; if (!sp) return false;
    S.spot = { id: id, kind: sp.kind, title: spotTitle(sp), line: o.line || sp.line, credit: sp.credit, lic: sp.lic, img: sp.img, globe: sp.globe, fov: sp.fov };
    showPicture(S.spot); aimPointer(S.spot); refresh(); return true;
  }
  function openCard(t, title, line) { S.spot = Object.assign({ title: title, line: line, img: null, noPic: true }, t); showPicture(S.spot); aimPointer(S.spot); refresh(); }
  function closeSpot() { S.spot = null; picState.key = null; pointer.visible = false; point.target = null; refresh(); }
  function setPicTexture(t, aspect) { picMesh.material.map = t; picMesh.material.needsUpdate = true; picState.aspect = aspect; picState.loading = false; refresh(); }
  function placeholder(text) {
    var c = document.createElement('canvas'); c.width = 512; c.height = 512; var x = c.getContext('2d');
    x.fillStyle = '#0c1628'; x.fillRect(0, 0, 512, 512); x.fillStyle = '#9fb3d6'; x.font = '700 40px ' + FONT; x.textAlign = 'center'; x.fillText(text, 256, 256);
    return tex(c);
  }
  /* Render a planet globe once, off-screen: sphere + colour map + bump map, lit from the upper left, then copied to a plain canvas
     so the dome's own renderer only ever sees a flat picture. Equirectangular maps, lon 0 in the centre; opts.lon/lat = the view centre. */
  function buildGlobe(o, ok, fail) {
    var maps = {}, left = o.bump ? 2 : 1, dead = false;
    function done() {
      if (dead || --left > 0) return;
      var N = 1024, r = null;
      try {
        var cv = document.createElement('canvas'); cv.width = cv.height = N;
        r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
        r.setPixelRatio(1); r.setSize(N, N, false); r.outputColorSpace = THREE.SRGBColorSpace; r.setClearColor(0x05080f, 1);
        var sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
        var lon = (o.lon || 0) * D2R, lat = (o.lat || 0) * D2R, d = 5.2;
        cam.position.set(Math.cos(lon) * Math.cos(lat) * d, Math.sin(lat) * d, -Math.sin(lon) * Math.cos(lat) * d); cam.lookAt(0, 0, 0);
        var mat = new THREE.MeshStandardMaterial({ map: maps.map, roughness: 1, metalness: 0 });
        if (maps.bump) { mat.bumpMap = maps.bump; mat.bumpScale = o.bumpScale || 4; }
        sc.add(new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), mat));
        sc.add(new THREE.AmbientLight(0xffffff, 0.35));
        var sun = new THREE.DirectionalLight(0xfff4e6, 3.1);
        var right = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon));   /* east, as seen from the camera */
        sun.position.copy(cam.position).add(right.multiplyScalar(-3.2)).add(new THREE.Vector3(0, 2.6, 0)); sc.add(sun);
        r.render(sc, cam);
        var out = document.createElement('canvas'); out.width = out.height = N; out.getContext('2d').drawImage(cv, 0, 0);
        mat.dispose(); maps.map.dispose(); if (maps.bump) maps.bump.dispose(); r.dispose(); if (r.forceContextLoss) r.forceContextLoss();
        ok(out);
      } catch (e) { try { if (r) r.dispose(); } catch (e2) {} fail(e); }
    }
    function load(name, key, srgb) {
      texLoader.load('theatre-img/' + name, function (t) { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; maps[key] = t; done(); },
        undefined, function () { if (!dead) { dead = true; fail(new Error('globe map missing: ' + name)); } });
    }
    load(o.map, 'map', true); if (o.bump) load(o.bump, 'bump', false);
  }
  function showPicture(sp) {
    var url = null, credit = sp.credit, live = false;
    if (sp.noPic) { picState.key = 'none'; picState.url = null; refresh(); return; }
    var useLive = (S.spotLive && sp.kind === 'deep') || (!sp.img && sp.kind === 'deep');
    if (useLive) { var d = deepById[sp.id]; if (d) { url = TD.cutoutUrl(d.ra, d.dec, sp.fov || 1.5); credit = TD.cutoutCredit(sp.fov || 1.5); live = true; } }
    else if (sp.globe) url = 'theatre-img/' + sp.globe.map;
    else if (sp.img) url = 'theatre-img/' + sp.img;
    sp.shownCredit = credit; sp.live = live;
    if (!url) { picState.key = 'none'; refresh(); return; }
    picState.key = url; picState.url = url; picState.status = 'loading'; picState.loading = true;
    if (picCache[url]) { picState.status = 'ready'; setPicTexture(picCache[url].t, picCache[url].a); return; }
    setPicTexture(placeholder(live ? 'Fetching from the sky archive…' : 'Loading…'), 1);
    picState.loading = true;
    var tryLoad = function (u, fallback) {
      texLoader.load(u, function (t) {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; var a = t.image.width / t.image.height;
        picCache[url] = { t: t, a: a }; if (picState.key === url) { picState.status = 'ready'; setPicTexture(t, a); }
      }, undefined, function () {
        if (fallback) { tryLoad(fallback, null); return; }
        if (picState.key === url) { picState.status = 'failed'; setPicTexture(placeholder(live ? 'Sky archive unreachable' : 'Picture missing'), 1); }
      });
    };
    var fb = live ? url.replace('alasky.cds', 'alaskybis.cds') : null;
    if (sp.globe) {   /* a lit 3D globe from an equirectangular map (+ optional bump map); the flat photo is the fallback */
      buildGlobe(sp.globe, function (cv) {
        var t = tex(cv); picCache[url] = { t: t, a: 1 };
        if (picState.key === url) { picState.status = 'ready'; setPicTexture(t, 1); }
      }, function () {
        if (picState.key !== url) return;
        if (sp.globe.fallbackCredit) sp.shownCredit = sp.globe.fallbackCredit;
        tryLoad('theatre-img/' + sp.img, null);
      });
      return;
    }
    tryLoad(url, fb);
  }

  /* Point at the dome: nearest planet, Moon, bright star or deep-sky object. */
  function pickAt(point3) {
    var dir = point3.clone().sub(CENTER).normalize(), best = null, bestA = 4.5;
    function test(o, v, k) { var a = dir.angleTo(v) * R2D * (k || 1); if (a < bestA) { bestA = a; best = o; } }
    F.bodies.forEach(function (b) { if (b.alt > -1 || !S.layers.ground) test({ kind: 'body', id: b.name }, altAzDir(b.alt, b.az), 0.7); });
    deep.forEach(function (d) { test({ kind: 'deep', id: d.id }, hv3(eqJ2000ToH(d.v)), 0.8); });
    var lim = S.layers.daylight ? skyLimit(F.sun.alt) : 99;
    stars.forEach(function (s) { if (s.mag < Math.min(lim, 4.5)) test({ kind: 'star', hr: s.hr }, hv3(eqJ2000ToH(s.v)), s.name ? 0.9 : 1.2); });
    if (!best) return null;
    if (best.kind === 'star') {
      var s = starByHR[best.hr], name = s.name || ((s.bayer || '') + ' ' + s.con).trim(), info = s.info;
      var line = (info ? info[2] + ' ' : '') + (info ? 'About ' + (info[3] ? 'roughly ' : '') + info[1].toLocaleString('en-US') + ' light-years away. ' : '') + 'Brightness: magnitude ' + s.mag.toFixed(1) + '.';
      openCard(best, name, line);
    } else if (spotById[best.id]) openSpot(best.id);
    else if (best.kind === 'deep') { var d = deepById[best.id]; openCard(best, d.name, d.note); }
    return best;
  }

  /* ================= per-update placement ================= */
  function sunFactor() { return S.layers.daylight ? F.sun.alt : -30; }
  function update() {
    compute();
    var f = F, T = f.M, Rr = DOME_R;
    starGroup.matrix.set(
      Rr * T[0], Rr * T[1], Rr * T[2], CENTER.x,
      Rr * T[6], Rr * T[7], Rr * T[8], CENTER.y,
      -Rr * T[3], -Rr * T[4], -Rr * T[5], CENTER.z,
      0, 0, 0, 1);
    starGroup.matrixWorldNeedsUpdate = true;
    var sunAlt = sunFactor(), sc = skyColor(sunAlt), lim = skyLimit(sunAlt);
    skyMat.uniforms.top.value.setRGB(sc[0] / 255, sc[1] / 255, sc[2] / 255);
    skyMat.uniforms.hor.value.setRGB(Math.min(1, (sc[0] * 1.6 + 14) / 255), Math.min(1, (sc[1] * 1.5 + 16) / 255), Math.min(1, (sc[2] * 1.3 + 22) / 255));
    var real = S.survey.on && !!surveyTex[S.survey.id] && surveyMat.uniforms.map.value;
    surveyMesh.visible = !!real;
    if (real) {
      var sv = surveyById(S.survey.id), dayK = Math.max(0.04, Math.min(1, (-sunAlt - 1) / 12));
      surveyMat.uniforms.gain.value = sv.gain * S.survey.gain * dayK; surveyMat.uniforms.black.value = sv.black || 0; surveyMat.uniforms.ground.value = S.layers.ground ? 1 : 0;
    }
    starPts.visible = S.layers.painted;
    starMat.uniforms.magLimit.value = lim; starMat.uniforms.ground.value = S.layers.ground ? 1 : 0; starMat.uniforms.dim.value = 1;
    consLines.visible = S.layers.lines; lineMat.opacity = sunAlt > -6 ? 0.25 : 0.55;
    gridLines.visible = S.layers.grid; compassGroup.visible = S.layers.compass;
    var vis = function (alt) { return !S.layers.ground || alt > -0.3; };
    f.bodies.forEach(function (b) {
      var dir = altAzDir(b.alt, b.az), lab = bodyLabels[b.name], show = vis(b.alt);
      if (b.kind === 'sun') { sunSprite.position.copy(onDome(dir, 0.985)); sunSprite.visible = show; placeLabel(lab, dir, 1.6); lab.visible = show && S.layers.planets; return; }
      if (b.kind === 'moon') {
        moonMesh.position.copy(onDome(dir, 0.98)); moonMesh.up.set(0, 1, 0); moonMesh.lookAt(CENTER); moonMesh.visible = show;
        var k = Math.round(b.phase.illuminated * 200) / 200;
        if (k !== moonDrawnK) { var mc = moonCanvas.getContext('2d'); mc.clearRect(0, 0, 256, 256); drawMoon(mc, 128, 128, 120, k, 0); moonTex.needsUpdate = true; moonDrawnK = k; }
        moonMesh.updateMatrix();
        var s = altAzDir(f.sun.alt, f.sun.az), st = s.clone().sub(dir.clone().multiplyScalar(s.dot(dir)));
        var ex = new THREE.Vector3().setFromMatrixColumn(moonMesh.matrix, 0).normalize(), ey = new THREE.Vector3().setFromMatrixColumn(moonMesh.matrix, 1).normalize();
        moonMesh.rotateZ(Math.atan2(st.dot(ey), st.dot(ex)));
        placeLabel(lab, dir, 1.35); lab.visible = show && S.layers.planets; return;
      }
      var sp = bodySprites[b.name]; sp.position.copy(onDome(dir, 0.98));
      var deg = Math.max(0.45, Math.min(1.35, 0.95 - 0.13 * b.mag)); sp.scale.setScalar(Rr * Math.tan(deg * D2R));
      var bright = b.mag < lim + 1; sp.visible = show && bright; placeLabel(lab, dir, 0.85); lab.visible = show && bright && S.layers.planets;
    });
    consLabels.forEach(function (m) { var v = eqJ2000ToH(m.userData.f.center), aa = A.vecToAltAz(v); m.visible = S.layers.cons && aa.alt > 2; if (m.visible) placeLabel(m, hv3(v), 0, 0.97); });
    starLabels.forEach(function (m) { var s = m.userData.s, v = eqJ2000ToH(s.v), aa = A.vecToAltAz(v); m.visible = S.layers.names && aa.alt > 0.5 && s.mag < Math.max(lim, 2.2); if (m.visible) placeLabel(m, hv3(v), 0.65); });
    deepSprites.forEach(function (sp) { var d = sp.userData.d, v = eqJ2000ToH(d.v), aa = A.vecToAltAz(v), on = S.layers.names && vis(aa.alt) && sunAlt < -12; sp.visible = on && !real; sp.userData.label.visible = on; if (on) { sp.position.copy(onDome(hv3(v), 0.98)); placeLabel(sp.userData.label, hv3(v), 0.6); } });
    var ea = eclLine.geometry.attributes.position, qa = eqLine.geometry.attributes.position;
    for (var i = 0; i < 360; i++) {
      var q = A.eclToEq(i, 0, f.d), v1 = hv3(A.applyMat(f.H, A.unitVector(q.ra * 15, q.dec))).multiplyScalar(Rr * 0.992).add(CENTER); ea.setXYZ(i, v1.x, v1.y, v1.z);
      var v2 = hv3(A.applyMat(f.H, A.unitVector(i, 0))).multiplyScalar(Rr * 0.992).add(CENTER); qa.setXYZ(i, v2.x, v2.y, v2.z);
    }
    ea.needsUpdate = true; qa.needsUpdate = true; eclLine.visible = S.layers.ecl; eqLine.visible = S.layers.eq;
    if (player) player.placeLabels();
    placeScreen();
    needUpdate = false;
  }
  function placePointer(now) {
    if (!point.target) { pointer.visible = false; return; }
    var g = targetOf(point.target); if (!g) { pointer.visible = false; return; }
    var k = point.dur ? Math.min(1, (now - point.t0) / point.dur) : 1, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    var d = point.from && k < 1 ? point.from.clone().lerp(g.dir, e).normalize() : g.dir.clone();
    if (point.from && k < 1 && point.from.angleTo(g.dir) > 3.0) d = g.dir.clone();          // opposite sides: just jump
    point.cur = d; point.moving = k < 1;
    pointer.position.copy(onDome(d, 0.965)); pointer.up.set(0, 1, 0); pointer.lookAt(CENTER);
    var size = point.target.kind === 'con' ? 6 : point.target.id === 'Moon' || point.target.id === 'Sun' ? 1.6 : 1.1; ringMesh.scale.setScalar(size); arrowMesh.position.y = -1.3 - 1.2 * size;
    pointer.visible = !S.layers.ground || g.alt > -1 || point.moving;
  }
  function placeScreen() {
    var showText = player && player.captionLines().length > 0;
    var sp = S.spot, hasPic = sp && !sp.noPic && picState.key && picState.key !== 'none';
    var tourText = S.tour && S.tour.active && S.tour.caption;
    var spText = sp && (sp.title || sp.line || hasPic);   // a bare pointer (a show's moveToRaDec) needs no empty card
    screenGroup.visible = !!(spText || showText || tourText);
    if (!screenGroup.visible) return;
    var alt = 28, az = 180, g = sp ? targetOf(sp) : null;
    if (g) { if (g.alt > -1 || !S.layers.ground) { alt = Math.max(20, Math.min(50, g.alt)); az = g.az + (g.alt > 62 ? 0 : 23 / Math.cos(Math.max(20, Math.min(50, g.alt)) * D2R)); if (g.alt > 62) alt = 40; } else { alt = 22; az = g.az; } }
    var dir = altAzDir(alt, az); screenGroup.position.copy(onDome(dir, 26 / DOME_R)); screenGroup.up.set(0, 1, 0); screenGroup.lookAt(CENTER);
    var H = 7.2, W = H * picState.aspect; if (W > 11) { W = 11; H = W / picState.aspect; }
    picMesh.visible = picFrame.visible = !!hasPic;
    if (hasPic) { picMesh.scale.set(W, H, 1); picFrame.scale.set(W + 0.5, H + 0.5, 1); }
    var capH = CAP_W * 520 / 1600;
    captionUI.holder.position.y = hasPic ? -(H / 2 + 0.45 + capH / 2) : 0;
    if (captionUI.dirty !== false || captionUI.lastKey !== captionKey()) { captionUI.lastKey = captionKey(); captionUI.render(); }
  }
  function captionKey() { return JSON.stringify([S.spot && S.spot.title, S.spot && S.spot.line, S.spot && S.spot.shownCredit, picState.status, player && player.captionLines(), S.tour && S.tour.active && S.tour.caption, S.spot && F && Math.round(targetOf(S.spot) ? targetOf(S.spot).alt : 0)]); }
  function drawCaption(c, ui) {
    var W = ui.cw, H = ui.ch;
    rr(c, 0, 0, W, H, 28); c.fillStyle = '#0b1426'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#b08a3e'; c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    var lines = player ? player.captionLines() : [];
    if (lines.length) {
      c.fillStyle = '#ffcf7d'; c.font = '800 34px ' + FONT; c.fillText('SHOW · ' + (player.current ? player.current.title.toUpperCase() : ''), 40, 52);
      var y = 122; lines.slice(-4).forEach(function (l) { c.fillStyle = l.color || '#ffffff'; c.font = '700 54px ' + FONT; y = wrap(c, l.text, 40, y, W - 80, 62, 3) + 8; });
      return;
    }
    var tourCap = S.tour && S.tour.active && S.tour.caption;
    var sp = S.spot;
    var title = sp ? sp.title : 'Guided tour', text = tourCap || (sp ? sp.line : '');
    c.fillStyle = '#ffcf7d'; c.font = '800 58px ' + FONT; c.fillText(title, 40, 74);
    if (sp) {
      var g = targetOf(sp); if (g) { c.textAlign = 'right'; c.fillStyle = g.alt > 0 ? '#9fe3b0' : '#ff9f8a'; c.font = '700 34px ' + FONT; c.fillText(g.alt > 0 ? Math.round(g.alt) + '° up, ' + compassWord(g.az) : 'below the horizon now', W - 40, 70); c.textAlign = 'left'; }
    }
    c.fillStyle = '#eef3ff'; c.font = '600 44px ' + FONT; wrap(c, text, 40, 146, W - 80, 54, 5);
    if (sp && sp.shownCredit) { c.fillStyle = '#9fb3d6'; c.font = '600 27px ' + FONT; wrap(c, 'Picture: ' + sp.shownCredit + (sp.live ? '' : sp.lic === 'PD' ? ' · NASA image (public domain)' : ' · CC BY 4.0'), 40, H - 46, W - 80, 30, 2); }
  }

  /* ================= the console ================= */
  var TABS = [['time', 'TIME'], ['place', 'PLACE'], ['sky', 'SKY'], ['spot', 'SPOTLIGHT'], ['tour', 'TOUR'], ['shows', 'SHOWS']];
  var TRANSPORT = [['c-', '◀◀\nCENTURY', 'century', -1], ['y-', '◀◀\nYEAR', 'year', -1], ['d-', '◀◀\nDAY', 'day', -1], ['h-', '◀\nHOUR', 'hour', -1], ['stop', '❚❚\nPAUSE', 'stop', 1],
    ['real', '▶\nREAL TIME', 'real', 1], ['h+', '▶\nHOUR', 'hour', 1], ['d+', '▶▶\nDAY', 'day', 1], ['y+', '▶▶\nYEAR', 'year', 1], ['c+', '▶▶\nCENTURY', 'century', 1]];
  var RATE_TEXT = { stop: 'paused', real: 'real time', hour: '1 hour per second', day: '4 days per second (same clock time)', year: '4 years per second (same date and time)', century: '1 century per second (same date and time)', custom: '' };
  function txt(c, size, color, weight, align) { c.font = (weight || '700') + ' ' + size + 'px ' + FONT; c.fillStyle = color; c.textAlign = align || 'left'; c.textBaseline = 'alphabetic'; }
  function drawConsole(c, ui) {
    var W = ui.cw, Hh = ui.ch;
    rr(c, 0, 0, W, Hh, 30); c.fillStyle = '#0a1120'; c.fill(); c.lineWidth = 8; c.strokeStyle = '#b08a3e'; c.stroke();
    txt(c, 46, '#ffcf7d', '800'); c.fillText('PLANETARIUM THEATRE', 40, 62);
    var tw = c.measureText('PLANETARIUM THEATRE').width; txt(c, 24, '#ffcf7d', '800'); c.fillText('BETA', 40 + tw + 14, 58);
    txt(c, 38, '#9fd8ff', '700', 'right'); c.fillText(S.place.name, W - 40, 62);
    ui.button(W / 2 - 430, 14, 420, 70, '\u2190 THE VR ZONE', function () { window.location.href = '../vr-zone/index.html'; }, { id: 'exit:zone', size: 30, color: '#a78bfa' });
    ui.button(W / 2 + 10, 14, 420, 70, 'THE SPECTRUM BENCH \u2192', function () { window.location.href = 'spectrum-bench-vr.html'; }, { id: 'exit:spectrum', size: 30, color: '#7ec8ff' });
    if (F) {
      txt(c, 44, '#ffffff', '700'); c.fillText(dateLine(S.t), 40, 122);
      txt(c, 30, '#c8d6ee', '600', 'right');
      c.fillText('Sun ' + Math.round(F.sun.alt) + '° (' + A.twilight(F.sun.alt) + ') · Moon ' + Math.round(F.moon.phase.illuminated * 100) + '% lit · ' + (S.rate.mode === 'custom' ? '×' + Math.round(S.rate.custom) : RATE_TEXT[S.rate.mode]), W - 40, 120);
    }
    var bw = 168, gap = 10, x = 40;
    TRANSPORT.forEach(function (b) {
      var on = S.rate.mode === b[2] && (b[2] === 'stop' || b[2] === 'real' || S.rate.dir === b[3]);
      ui.button(x, 150, bw, 92, b[1], function () { setRate(b[2], b[3]); }, { id: 'rate:' + b[0], on: on, size: 28 }); x += bw + gap;
    });
    ui.button(x, 150, W - 40 - x, 92, 'NOW', function () { setPlaceTimeNow(); }, { id: 'now', size: 34, color: '#9fe3b0' });
    var tw = (W - 80 - 5 * 12) / 6;
    TABS.forEach(function (t, i) { ui.button(40 + i * (tw + 12), 258, tw, 76, t[1], function () { S.tab = t[0]; }, { id: 'tab:' + t[0], on: S.tab === t[0], size: 34, color: '#9fd8ff' }); });
    c.strokeStyle = '#2b3d5e'; c.lineWidth = 3; c.beginPath(); c.moveTo(40, 348); c.lineTo(W - 40, 348); c.stroke();
    ({ time: pageTime, place: pagePlace, sky: pageSky, spot: pageSpot, tour: pageTour, shows: pageShows })[S.tab](c, ui, W);
    var foot = S.note || (S.survey.on ? 'Dome: ' + surveyById(S.survey.id).credit : 'Point the laser at a star, planet or seat and pull the trigger. B or Y: back to the console.');
    txt(c, 27, S.note ? '#ffcf7d' : '#8fa6cc', '600'); wrap(c, foot, 40, 1232, W - 80, 32, 2);
  }
  function wheel(ui, x, w, label, value, ups, downs) {
    var c = ui.ctx; txt(c, 30, '#7f9cc8', '800', 'center'); c.fillText(label, x + w / 2, 386);
    var n = ups.length, bw = (w - (n - 1) * 8) / n;
    ups.forEach(function (u, i) { ui.button(x + i * (bw + 8), 400, bw, 84, u[0], u[1], { id: 'w:' + label + ':' + u[0], size: 32 }); });
    rr(c, x, 494, w, 104, 16); c.fillStyle = '#05080f'; c.fill(); c.strokeStyle = '#b08a3e'; c.lineWidth = 3; c.stroke();
    txt(c, 60, '#ffffff', '800', 'center'); c.fillText(value, x + w / 2, 568);
    downs.forEach(function (u, i) { ui.button(x + i * (bw + 8), 608, bw, 84, u[0], u[1], { id: 'w:' + label + ':' + u[0], size: 32 }); });
  }
  function pageTime(c, ui, W) {
    var p = wallParts(S.t);
    wheel(ui, 40, 560, 'YEAR', yearText(p.y), [['+1', function () { addCal('y', 1); }], ['+10', function () { addCal('y', 10); }], ['+100', function () { addCal('y', 100); }]],
      [['−1', function () { addCal('y', -1); }], ['−10', function () { addCal('y', -10); }], ['−100', function () { addCal('y', -100); }]]);
    wheel(ui, 630, 300, 'MONTH', MON[p.mo - 1], [['▲', function () { addCal('mo', 1); }]], [['▼', function () { addCal('mo', -1); }]]);
    wheel(ui, 960, 300, 'DAY', String(p.d), [['▲', function () { addCal('d', 1); }]], [['▼', function () { addCal('d', -1); }]]);
    wheel(ui, 1290, 330, 'HOUR', clockText({ h: p.h, mi: 0 }).replace(':00', ''), [['▲', function () { addCal('h', 1); }]], [['▼', function () { addCal('h', -1); }]]);
    wheel(ui, 1650, 358, 'MINUTE', (p.mi < 10 ? '0' : '') + p.mi, [['+10', function () { addCal('mi', 10); }]], [['−10', function () { addCal('mi', -10); }]]);
    txt(c, 30, '#7f9cc8', '800'); c.fillText('TIME TRIPS', 40, 742);
    var bw = (W - 80 - 5 * 12) / 6;
    TD.TRIPS.forEach(function (t, i) { ui.button(40 + i * (bw + 12), 756, bw, 110, t[1], function () { timeTrip(t[0]); }, { id: 'trip:' + t[0], size: 32, on: S.trip === t[0], color: '#c9a7ff' }); });
    ui.button(40 + 5 * (bw + 12), 756, bw, 110, 'TONIGHT\n9 PM', function () { S.trip = null; S.note = ''; setTime(tonightAt(21)); }, { id: 'tonight', size: 32 });
    var trip = S.trip && TD.TRIPS.filter(function (t) { return t[0] === S.trip; })[0];
    txt(c, 34, '#eef3ff', '600'); var y = wrap(c, trip ? trip[8] : 'Spin the wheels to any date from 3000 BC to AD 3999, or press a time trip.', 40, 924, W - 80, 42, 3);
    txt(c, 27, '#8fa6cc', '600');
    wrap(c, 'Stars include precession (Earth\u2019s slow wobble), so the North Star changes over the centuries. Far from today the planets and Moon are only approximate, stars\u2019 own slow drift is not included, and dates before 1582 use today\u2019s calendar.', 40, Math.max(y + 8, 1060), W - 80, 34, 3);
  }
  function pagePlace(c, ui, W) {
    var rw = (1260 - 40 - 5 * 10) / 6;
    TD.REGIONS.forEach(function (r, i) { ui.button(40 + i * (rw + 10), 364, rw, 76, r.name.replace(' + ', '\n+ ').replace('NORTH ', 'NORTH\n').replace('SOUTH ', 'SOUTH\n'), function () { S.region = r.id; }, { id: 'region:' + r.id, size: 24, on: S.region === r.id, color: '#9fd8ff' }); });
    var reg = TD.REGIONS.filter(function (r) { return r.id === S.region; })[0], cw = (1260 - 40 - 3 * 12) / 4;
    reg.places.forEach(function (p, i) {
      var col = i % 4, row = Math.floor(i / 4);
      ui.button(40 + col * (cw + 12), 456 + row * 112, cw, 100, p.name.replace(', ', '\n').replace(' (', '\n('), function () { S.trip = null; setPlace(p.id); }, { id: 'city:' + p.id, size: 27, on: S.place.id === p.id });
    });
    var x0 = 1300, bw = (W - 40 - x0 - 5 * 8) / 6;
    function dial(y, label, val, fn) {
      txt(c, 30, '#7f9cc8', '800'); c.fillText(label, x0, y);
      txt(c, 52, '#ffffff', '800', 'right'); c.fillText(val, W - 40, y + 4);
      [-10, -1, -0.1, 0.1, 1, 10].forEach(function (d, i) { ui.button(x0 + i * (bw + 8), y + 22, bw, 84, (d > 0 ? '+' : '−') + Math.abs(d), function () { fn(d); }, { id: 'dial:' + label + ':' + d, size: 30 }); });
    }
    dial(400, 'LATITUDE', Math.abs(S.lat).toFixed(2) + '°' + (S.lat >= 0 ? 'N' : 'S'), function (d) { S.trip = null; setLatLon(S.lat + d, S.lon); });
    dial(560, 'LONGITUDE', Math.abs(S.lon).toFixed(2) + '°' + (S.lon >= 0 ? 'E' : 'W'), function (d) { S.trip = null; setLatLon(S.lat, S.lon + d); });
    txt(c, 30, '#c8d6ee', '600'); var y = wrap(c, S.place.name, x0, 760, W - 40 - x0, 38, 2);
    txt(c, 27, '#8fa6cc', '600'); wrap(c, 'Clock: ' + (S.place.custom ? 'local solar zone, ' : '') + zoneName(S.t) + ' (' + S.tz + ')', x0, y + 4, W - 40 - x0, 34, 2);
    wrap(c, 'Dials move you anywhere on Earth. The sky turns to match: at the poles the stars circle flat around you; on the equator they rise straight up.', x0, 900, W - 40 - x0, 34, 6);
  }
  function pageSky(c, ui, W) {
    ui.button(40, 364, 430, 120, 'REAL SKY PHOTO\n' + (S.survey.on ? 'ON' : 'OFF'), function () { setRealSky(!S.survey.on); S.layers.painted = !S.survey.on; }, { id: 'real', on: S.survey.on, size: 36, color: '#9fe3b0' });
    var sw = (W - 40 - 490 - 3 * 12) / 4;
    TD.SURVEYS.forEach(function (s, i) {
      var st = S.survey.status[s.id] || (s.live ? 'fetched when picked' : 'on the site');
      ui.button(490 + i * (sw + 12), 364, sw, 120, s.name + '\n' + s.sub + ' · ' + st, function () { S.survey.on = true; S.layers.painted = false; loadSurvey(s.id); }, { id: 'survey:' + s.id, size: 26, on: S.survey.on && S.survey.id === s.id, color: '#9fe3b0' });
    });
    txt(c, 30, '#7f9cc8', '800'); c.fillText('PHOTO BRIGHTNESS', 40, 540);
    ui.button(40, 556, 120, 84, '−', function () { S.survey.gain = Math.max(0.4, S.survey.gain / 1.3); }, { id: 'gain-', size: 44 });
    txt(c, 40, '#ffffff', '800', 'center'); c.fillText(Math.round(S.survey.gain * 100) + '%', 250, 612);
    ui.button(340, 556, 120, 84, '+', function () { S.survey.gain = Math.min(3, S.survey.gain * 1.3); }, { id: 'gain+', size: 44 });
    var toggles = [['painted', 'PAINTED STARS'], ['lines', 'CONSTELLATION LINES'], ['cons', 'CONSTELLATION NAMES'], ['names', 'STAR NAMES'], ['planets', 'PLANET LABELS'], ['daylight', 'DAYLIGHT'], ['ground', 'GROUND / HORIZON'], ['compass', 'COMPASS POINTS'], ['grid', 'ALT-AZ GRID'], ['eq', 'CELESTIAL EQUATOR'], ['ecl', 'ECLIPTIC']];
    var tw = (W - 80 - 3 * 12) / 4;
    toggles.forEach(function (t, i) {
      var col = (i + 1) % 4, row = Math.floor((i + 1) / 4);
      if (i === 0) col = 0;
      var x = 490 + ((i) % 3) * ((W - 40 - 490 - 2 * 12) / 3 + 12), y = 556 + Math.floor(i / 3) * 96;
      ui.button(x, y, (W - 40 - 490 - 2 * 12) / 3, 84, t[1] + (S.layers[t[0]] ? ' ✓' : ''), function () { S.layers[t[0]] = !S.layers[t[0]]; }, { id: 'layer:' + t[0], on: S.layers[t[0]], size: 27, color: '#ffcf7d' });
    });
    var sv = surveyById(S.survey.id);
    txt(c, 28, '#c8d6ee', '600'); var y = wrap(c, sv.name + ': ' + sv.note, 40, 690, 420, 34, 6);
    txt(c, 24, '#8fa6cc', '600'); wrap(c, 'Credit: ' + sv.credit, 40, y + 6, 420, 30, 6);
  }
  function pageSpot(c, ui, W) {
    var bw = (W - 80 - 6 * 12) / 7;
    TD.SPOT.forEach(function (sp, i) {
      var col = i % 7, row = Math.floor(i / 7), g = targetOf({ kind: sp.kind, id: sp.id }), up = g && g.alt > 0;
      var name = sp.kind === 'body' ? sp.id : (deepById[sp.id] ? deepById[sp.id].name : sp.id);
      name = name.replace(' Galaxy', '\nGalaxy').replace(' Nebula', '\nNebula').replace(' Cluster', '\nCluster').replace(' Centauri', '\nCentauri').replace(' Tucanae', '\nTucanae');
      if (name.indexOf('\n') < 0) name += '\n';
      ui.button(40 + col * (bw + 12), 364 + row * 120, bw, 108, name + (up ? '  ▲' + Math.round(g.alt) + '°' : '  (down)'), function () { openSpot(sp.id); }, { id: 'spot:' + sp.id, size: 26, on: S.spot && S.spot.id === sp.id, edge: up ? '#4fae6e' : '#46618c', fg: up ? '#eef3ff' : '#8fa0bb' });
    });
    ui.button(40, 736, 560, 96, 'LIVE SURVEY CLOSE-UP ' + (S.spotLive ? 'ON' : 'OFF'), function () { S.spotLive = !S.spotLive; if (S.spot && S.spot.kind === 'deep') showPicture(S.spot); }, { id: 'spotlive', on: S.spotLive, size: 30, color: '#9fe3b0' });
    ui.button(620, 736, 360, 96, 'CLOSE PICTURE', function () { closeSpot(); }, { id: 'spotclose', size: 30 });
    var sp = S.spot;
    txt(c, 40, '#ffcf7d', '800'); c.fillText(sp ? sp.title : 'Pick something to put its real picture on the dome', 40, 900);
    if (sp) { txt(c, 32, '#eef3ff', '600'); var y = wrap(c, sp.line, 40, 950, W - 80, 40, 4); if (sp.shownCredit) { txt(c, 25, '#8fa6cc', '600'); wrap(c, 'Picture: ' + sp.shownCredit + (sp.live ? ' (fetched live; needs internet)' : ''), 40, y + 4, W - 80, 30, 2); } }
    else { txt(c, 28, '#8fa6cc', '600'); wrap(c, 'Green edge = above the horizon now. Telescope pictures come from NASA, ESA/Hubble, ESA/Webb and ESO, kept small for the headset. LIVE SURVEY CLOSE-UP fetches a fresh cut-out of the real sky survey (Digitized Sky Survey) from the CDS archive in Strasbourg.', 40, 950, W - 80, 36, 5); }
  }
  function pageTour(c, ui, W) {
    var T = S.tour, bw = (W - 80 - 5 * 12) / 6;
    ui.button(40, 364, bw, 110, 'START\nTOUR', function () { startTour(); }, { id: 'tour:start', size: 34, color: '#9fe3b0', on: T && T.active && !T.paused });
    ui.button(40 + (bw + 12), 364, bw, 110, T && T.paused ? 'RESUME' : 'PAUSE', function () { if (S.tour) { S.tour.paused = !S.tour.paused; if (window.speechSynthesis) { if (S.tour.paused) speechSynthesis.pause(); else speechSynthesis.resume(); } } }, { id: 'tour:pause', size: 34 });
    ui.button(40 + 2 * (bw + 12), 364, bw, 110, '◀ BACK', function () { tourGo(-1); }, { id: 'tour:back', size: 34 });
    ui.button(40 + 3 * (bw + 12), 364, bw, 110, 'NEXT ▶', function () { tourGo(1); }, { id: 'tour:next', size: 34 });
    ui.button(40 + 4 * (bw + 12), 364, bw, 110, 'STOP', function () { stopTour(); }, { id: 'tour:stop', size: 34 });
    ui.button(40 + 5 * (bw + 12), 364, bw, 110, 'VOICE\n' + (S.voice ? 'ON' : 'OFF'), function () { S.voice = !S.voice; if (!S.voice && window.speechSynthesis) speechSynthesis.cancel(); }, { id: 'tour:voice', size: 32, on: S.voice, color: '#ffcf7d' });
    var stops = T ? T.stops : planTour();
    var x = 40, y = 500; txt(c, 26, '#7f9cc8', '800'); c.fillText('STOPS FOR ' + S.place.name.toUpperCase() + ', ' + dateLine(T ? T.t : S.t).split('·')[0].trim().toUpperCase(), 40, y + 20); y += 36;
    stops.forEach(function (s, i) {
      var label = (i + 1) + '. ' + s.title; c.font = '700 26px ' + FONT; var w = c.measureText(label).width + 28;
      if (x + w > W - 40) { x = 40; y += 52; }
      var cur = T && T.active && T.index === i;
      rr(c, x, y, w, 44, 12); c.fillStyle = cur ? '#ffcf7d' : '#132036'; c.fill(); c.fillStyle = cur ? '#0a0f18' : '#c8d6ee'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(label, x + 14, y + 23); c.textBaseline = 'alphabetic';
      x += w + 10;
    });
    y += 70;
    rr(c, 40, y, W - 80, 1185 - y, 18); c.fillStyle = '#05080f'; c.fill(); c.strokeStyle = '#2b3d5e'; c.lineWidth = 3; c.stroke();
    txt(c, 40, '#ffffff', '600');
    wrap(c, T && T.active ? T.caption : (T && T.done ? 'The tour is over. Change the place or time and start it again.' : 'Press START TOUR and the console will show you what is up in this sky: it points at each thing, puts its real picture on the dome and tells you about it' + (speechOK() ? ' out loud.' : '.') + ' If the Sun is up, the tour turns the daylight off for you, the way a real planetarium can.'), 70, y + 60, W - 140, 50, Math.max(1, Math.floor((1185 - y - 40) / 50)));
  }
  function pageShows(c, ui, W) {
    txt(c, 27, '#a78bfa', '800'); c.fillText('SHARED SESSION — ONE SKY, EVERY HEADSET', 40, 388);
    var sbw = (W - 80 - 2 * 12) / 3;
    ui.button(40, 404, sbw, 76, 'PRESENT', function () { sesSetMode('present'); }, { id: 'ses:present', size: 29, on: SES.mode === 'present', color: '#9fe3b0' });
    ui.button(40 + (sbw + 12), 404, sbw, 76, 'FOLLOW', function () { sesSetMode('follow'); }, { id: 'ses:follow', size: 29, on: SES.mode === 'follow', color: '#9fd8ff' });
    ui.button(40 + 2 * (sbw + 12), 404, sbw, 76, 'OFF', function () { sesSetMode('off'); }, { id: 'ses:off', size: 29, on: SES.mode === 'off' });
    txt(c, 23, '#8fa6cc', '600'); c.fillText(sesStatusLine(), 40, 506);
    var shows = player ? player.shows : [], bw = (W - 80 - 2 * 12) / 3;
    shows.forEach(function (s, i) {
      var col = i % 3, row = Math.floor(i / 3);
      ui.button(40 + col * (bw + 12), 514 + row * 112, bw, 100, s.title + '\n' + (s.mine ? 'loaded from your computer' : s.byline), function () { player.select(s.id); }, { id: 'show:' + s.id, size: 28, on: player.selected === s.id, color: '#c9a7ff' });
    });
    var y = 514 + Math.ceil(Math.max(shows.length, 1) / 3) * 112 + 6, b3 = (W - 80 - 3 * 12) / 4, st = player ? player.state : 'idle';
    ui.button(40, y, b3, 100, st === 'playing' ? '▶ PLAYING' : '▶ PLAY', function () { player.play(); }, { id: 'show:play', size: 34, on: st === 'playing', color: '#9fe3b0' });
    ui.button(40 + (b3 + 12), y, b3, 100, st === 'paused' ? 'RESUME' : '❚❚ PAUSE', function () { player.pause(); }, { id: 'show:pause', size: 34, on: st === 'paused' });
    ui.button(40 + 2 * (b3 + 12), y, b3, 100, '■ STOP', function () { player.stop(); }, { id: 'show:stop', size: 34 });
    ui.button(40 + 3 * (b3 + 12), y, b3, 100, 'SPEED ×' + (player ? player.speed : 1), function () { player.speed = player.speed >= 4 ? 1 : player.speed * 2; }, { id: 'show:speed', size: 34 });
    y += 130;
    var sel = player && player.info();
    rr(c, 40, y, W - 80, 1185 - y, 18); c.fillStyle = '#05080f'; c.fill(); c.strokeStyle = '#2b3d5e'; c.lineWidth = 3; c.stroke();
    if (!sel) return;
    txt(c, 36, '#ffcf7d', '800'); c.fillText(sel.title + (sel.author ? ' · ' + sel.author : ''), 70, y + 52);
    txt(c, 27, '#c8d6ee', '600'); var yy = wrap(c, sel.description || '', 70, y + 96, W - 140, 34, 2);
    txt(c, 26, '#8fa6cc', '600'); yy = wrap(c, sel.credit || '', 70, yy + 2, W - 140, 32, 2);
    txt(c, 30, '#ffffff', '700'); c.fillText('Status: ' + sel.status, 70, yy + 40);
    txt(c, 25, '#9fb3d6', '600'); yy = wrap(c, sel.lastCall ? 'Now: ' + sel.lastCall : '', 70, yy + 80, W - 140, 30, 1);
    if (sel.skipped.length) { txt(c, 25, '#ffb27a', '600'); wrap(c, 'Skipped (this dome has no such feature): ' + sel.skipped.join(', '), 70, yy + 6, W - 140, 30, Math.max(1, Math.floor((1170 - yy) / 30))); }
  }

  /* ================= time trips, now ================= */
  function timeTrip(id) {
    var t = TD.TRIPS.filter(function (q) { return q[0] === id; })[0]; if (!t) return false;
    setPlace(t[2]); S.trip = id; S.note = ''; setRate('stop', 1);
    setTime(wallToMs(t[3], t[4], t[5], t[6], t[7], S.tz)); return true;
  }
  function setPlaceTimeNow() { S.trip = null; S.note = ''; setTime(Date.now()); setRate('real', 1); }
  function advanceTime(dt) {
    var r = S.rate;
    if (r.mode === 'stop') return false;
    if (r.mode === 'real') { S.t += dt; return true; }
    if (r.mode === 'hour') { S.t += r.dir * 3600 * dt; return true; }
    if (r.mode === 'custom') { S.t += r.custom * dt; return true; }
    var per = r.mode === 'century' ? 100 : 4; S.stepAcc += dt / 1000 * per;
    var n = Math.floor(S.stepAcc); if (!n) return false; S.stepAcc -= n;
    if (!addCal(r.mode === 'day' ? 'd' : 'y', r.dir * n)) { setRate('stop', 1); S.note = 'That is as far as the theatre goes (3000 BC to AD 3999).'; }
    return true;
  }

  /* ================= the guided tour ================= */
  function speechOK() { return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function'; }
  var TOUR_DEEP = ['M31', 'M45', 'M42', 'N869', 'M13', 'M8', 'M33', 'N5139', 'N104', 'M44', 'M7', 'M41'];
  function planTour() {
    compute();
    var f = F, stops = [], when = dateLine(S.t).split('·'), sunAlt = f.sun.alt;
    var intro = 'Welcome to the planetarium theatre. This is the sky over ' + S.place.name + ' on ' + when[0].trim() + ', at ' + when[1].trim() + '. ';
    intro += sunAlt > -6 ? 'The Sun is ' + (sunAlt > 0 ? 'up' : 'only just down') + ', so the real sky would be bright. In here we can switch the daylight off and see the stars anyway.' : 'The Sun is ' + Math.round(-sunAlt) + ' degrees below the horizon, so the sky is ' + (sunAlt < -18 ? 'fully dark.' : 'getting dark.');
    stops.push({ title: 'Welcome', text: intro });
    var m = f.moon;
    if (m.alt > 3) stops.push({ title: 'The Moon', spot: 'Moon', target: { kind: 'body', id: 'Moon' }, text: 'Look ' + compassWord(m.az) + ', ' + Math.round(m.alt) + ' degrees up: the Moon. Tonight it is a ' + m.phase.name.toLowerCase() + ', ' + Math.round(m.phase.illuminated * 100) + ' percent lit. ' + spotById.Moon.line });
    f.bodies.filter(function (b) { return b.kind === 'planet' && b.alt > 3; }).sort(function (a, b) { return a.mag - b.mag; }).forEach(function (b) {
      var eye = b.mag < 5.5 ? 'You could see it with your own eyes.' : 'You would need binoculars or a telescope to see it.';
      stops.push({ title: b.name, spot: b.name, target: { kind: 'body', id: b.name }, text: b.name + ' is in the ' + compassWord(b.az) + ', ' + Math.round(b.alt) + ' degrees up. ' + eye + ' ' + spotById[b.name].line });
    });
    var dark = sunAlt < -12 || !S.layers.daylight || true;
    var ds = TOUR_DEEP.map(function (id) { var g = targetOf({ kind: 'deep', id: id }); return { id: id, g: g }; }).filter(function (o) { return o.g && o.g.alt > 15; })
      .sort(function (a, b) { return TOUR_DEEP.indexOf(a.id) - TOUR_DEEP.indexOf(b.id); }).slice(0, 3);
    if (dark) ds.forEach(function (o) { var d = deepById[o.id]; stops.push({ title: d.name, spot: o.id, target: { kind: 'deep', id: o.id }, text: 'Now look ' + compassWord(o.g.az) + ', ' + Math.round(o.g.alt) + ' degrees up, for the ' + d.name + '. ' + spotById[o.id].line }); });
    if (S.lat > 5) { var pg = targetOf({ kind: 'star', hr: 424 }); stops.push({ title: 'Polaris', target: { kind: 'star', hr: 424 }, card: true, text: 'Last, find north. Polaris, the North Star, sits ' + Math.round(pg.alt) + ' degrees up in the north, the same as how far north of the equator you are. All night, the other stars circle around it.' }); }
    else if (S.lat < -5) { var cg = targetOf({ kind: 'star', hr: 4730 }); if (cg && cg.alt > 3) stops.push({ title: 'Southern Cross', target: { kind: 'star', hr: 4730 }, card: true, text: 'Down here in the south there is no pole star, but the Southern Cross, in the ' + compassWord(cg.az) + ', points the way toward the south pole of the sky.' }); }
    stops.push({ title: 'Goodnight', text: 'That is the end of the tour. You can change the place or the time on the console and take the tour again.' });
    return stops;
  }
  function speak(text) {
    if (!S.voice || !speechOK()) return false;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text), vs = speechSynthesis.getVoices() || [];
      var v = vs.filter(function (q) { return /^en(-|_)?(US|GB)?/i.test(q.lang); })[0]; if (v) u.voice = v;
      u.rate = 0.95; var words = text.split(' ').length;
      /* If speech fails or ends impossibly fast (no voice installed), fall back to reading time so captions stay up. */
      u.onend = function () { var T = S.tour; if (!T) return; if (performance.now() - T.startedAt < words * 200) T.speaking = false; else T.spokenAt = performance.now(); };
      u.onerror = function () { if (S.tour) S.tour.speaking = false; };
      speechSynthesis.speak(u); return true;
    } catch (e) { return false; }
  }
  function startTour() {
    if (player) player.stop();
    S.tour = { active: true, paused: false, stops: planTour(), index: -1, t: S.t, done: false };
    if (F.sun.alt > -6 && S.layers.daylight) { S.layers.daylight = false; S.tour.restoreDaylight = true; }
    setRate('stop', 1); tourGo(1);
  }
  function tourGo(d) {
    var T = S.tour; if (!T || !T.active) return;
    T.index = Math.max(0, T.index + d);
    if (T.index >= T.stops.length) { finishTour(); return; }
    var st = T.stops[T.index]; T.caption = st.text; T.startedAt = performance.now(); T.spokenAt = 0;
    if (st.spot) openSpot(st.spot, { line: st.text }); else if (st.card) openCard(st.target, st.title, st.text); else closeSpot();
    T.speaking = speak(st.text);
    refresh();
  }
  function finishTour() { var T = S.tour; if (!T) return; T.active = false; T.done = true; if (T.restoreDaylight) S.layers.daylight = true; closeSpot(); refresh(); }
  function stopTour() { if (S.tour) { if (speechOK()) speechSynthesis.cancel(); finishTour(); S.tour.done = false; } }
  function tourTick(now) {
    var T = S.tour; if (!T || !T.active || T.paused) return;
    var st = T.stops[T.index], words = st.text.split(' ').length, el = now - T.startedAt;
    var minDur = 2400 + (T.speaking ? 1500 : words * 400 + 2500), spokenDone = !T.speaking || (T.spokenAt && now - T.spokenAt > 1500);
    if ((spokenDone && el > minDur) || el > words * 650 + 12000) tourGo(1);
  }

  /* ================= moving around: seats, console, stick, snap turn ================= */
  var rigEl, camEl;
  function camWorld() { var v = new THREE.Vector3(); camEl.object3D.getWorldPosition(v); return v; }
  function moveCamTo(x, z, yaw) {
    var r = rigEl.object3D; r.rotation.y = yaw; r.updateMatrixWorld(true);
    var c = camWorld(); r.position.x += x - c.x; r.position.z += z - c.z; r.updateMatrixWorld(true);
    var lc = camEl.components && camEl.components['look-controls']; if (lc && lc.yawObject) { lc.yawObject.rotation.y = 0; lc.pitchObject.rotation.x = 0; }
    refresh();
  }
  function sit(i) { var az = seatsEl.userData.az[i]; if (az === undefined) return false; var x = Math.sin(az * D2R) * (SEAT_R + 0.08), z = -Math.cos(az * D2R) * (SEAT_R + 0.08); moveCamTo(x, z, Math.atan2(x, z)); S.seat = i; return true; }
  function toConsole() { moveCamTo(OPERATOR.x, OPERATOR.z, Math.PI); S.seat = null; return true; }
  function blocked(x, z) { return Math.hypot(x, z) > WALK_R || (Math.abs(x) < 0.95 && z > -0.6 && z < 0.42); }
  function stickMove(sx, sy, delta) {
    if (!sx && !sy) return;
    var fwd = new THREE.Vector3(), sceneCam = camEl.sceneEl && camEl.sceneEl.camera;
    if (!sceneCam) return;
    sceneCam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); // scene camera = look direction (XR pose lands on it)
    var right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)), speed = 2.2 * (delta / 1000);
    var dx = (right.x * sx - fwd.x * sy) * speed, dz = (right.z * sx - fwd.z * sy) * speed, c = camWorld();
    if (!blocked(c.x + dx, c.z + dz)) { var p = rigEl.object3D.position; p.x += dx; p.z += dz; S.seat = null; }
  }
  function snapTurn(a) { var c = camWorld(), r = rigEl.object3D; r.rotation.y += a; r.updateMatrixWorld(true); var c2 = camWorld(); r.position.x += c.x - c2.x; r.position.z += c.z - c2.z; }
  AFRAME.registerComponent('theatre-stick', {
    init: function () { this.sx = 0; this.sy = 0; var s = this; this.el.addEventListener('thumbstickmoved', function (e) { s.sx = e.detail.x; s.sy = e.detail.y; }); this.el.addEventListener('ybuttondown', toConsole); this.el.addEventListener('xbuttondown', function () { if (player && player.state !== 'idle') player.pause(); }); },
    tick: function (t, dt) { if (rigEl && (Math.abs(this.sx) > 0.12 || Math.abs(this.sy) > 0.12)) stickMove(this.sx, this.sy, Math.min(dt, 50)); }
  });
  AFRAME.registerComponent('theatre-turn', {
    init: function () { var s = this; this.latch = false; this.el.addEventListener('thumbstickmoved', function (e) { var x = e.detail.x; if (Math.abs(x) > 0.75 && !s.latch) { s.latch = true; snapTurn(x > 0 ? -Math.PI / 6 : Math.PI / 6); } if (Math.abs(x) < 0.3) s.latch = false; }); this.el.addEventListener('bbuttondown', toConsole); }
  });

  /* ================= "More shows" board ================= */
  function buildInfoBoard(el) {
    var BW = 4.4, BH = BW * 800 / 1400, BY = 2.3;
    var ui = new UI('moreshows', 1400, 800, BW, BH, function (c, u) {
      rr(c, 0, 0, u.cw, u.ch, 30); c.fillStyle = '#0b1426'; c.fill(); c.lineWidth = 10; c.strokeStyle = '#b08a3e'; c.stroke();
      txt(c, 64, '#ffcf7d', '800'); c.fillText('MORE SHOWS', 50, 96);
      txt(c, 34, '#c8d6ee', '600'); var y = wrap(c, 'The SHOWS tab plays Stellarium show scripts (.ssc). These places have more, free. Their links are in the page\u2019s About box (outside VR).', 50, 150, u.cw - 100, 42, 3) + 6;
      (window.THEATRE_MORE || []).forEach(function (m) {
        txt(c, 40, '#ffffff', '800'); c.fillText('\u2022 ' + m.name, 50, y + 8);
        txt(c, 30, '#a9bddf', '600'); y = wrap(c, m.what + '  (' + m.short + ')', 90, y + 48, u.cw - 140, 35, 2) + 12;
      });
    }, true);
    var az = 0, r = 7.7, x = Math.sin(az * D2R) * r, z = -Math.cos(az * D2R) * r;
    ui.holder.position.set(x, BY, z); ui.holder.lookAt(0, BY, 0);
    var back = new THREE.Mesh(new THREE.BoxGeometry(BW + 0.12, BH + 0.12, 0.06), std(0x101827, { metalness: 0.3 })); back.position.z = -0.045; ui.holder.add(back);
    var post = new THREE.Mesh(new THREE.BoxGeometry(0.12, BY - BH / 2, 0.12), std(0x2b3344, { metalness: 0.4 })); post.position.set(x, (BY - BH / 2) / 2, z); root.add(post);
    ui.el.classList.remove('clickable'); el.appendChild(ui.el); ui.el.setObject3D('mesh', ui.holder); ui.render(); infoUI = ui;
  }
  var infoUI;

  /* ================= show player host: the theatre primitives the .ssc interpreter drives ================= */
  var player = null;
  function findObject(name) {
    if (name === undefined || name === null) return null;
    var n = String(name).trim(), low = n.toLowerCase().replace(/\s+/g, ' ');
    var bodies = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
    for (var i = 0; i < bodies.length; i++) if (bodies[i].toLowerCase() === low) return { kind: 'body', id: bodies[i], title: bodies[i] };
    var mm = low.match(/^(m|messier)\s*0*(\d+)$/); if (mm) { var did = 'M' + mm[2]; if (deepById[did]) return { kind: 'deep', id: did, title: deepById[did].name }; }
    var ng = low.match(/^ngc\s*0*(\d+)$/); if (ng && deepById['N' + ng[1]]) return { kind: 'deep', id: 'N' + ng[1], title: deepById['N' + ng[1]].name };
    for (var k in deepById) if (deepById[k].name.toLowerCase() === low) return { kind: 'deep', id: k, title: deepById[k].name };
    var hr = low.match(/^hr\s*(\d+)$/); if (hr && starByHR[+hr[1]]) { var s0 = starByHR[+hr[1]]; return { kind: 'star', hr: s0.hr, title: s0.name || n }; }
    for (var j = 0; j < stars.length; j++) { var s = stars[j]; if (s.name && (s.name.toLowerCase() === low || s.name.toLowerCase().split(' (')[0] === low)) return { kind: 'star', hr: s.hr, title: s.name.split(' (')[0] }; }
    for (var q = 0; q < figures.length; q++) { var f = figures[q]; if (f.info && (f.info.name.toLowerCase() === low || f.id.toLowerCase() === low)) return { kind: 'con', id: f.id, title: f.info.name }; }
    /* Last: loose deep-sky names ("Orion" alone is the constellation, found above; "Orion Nebula" or "Lagoon" land here). */
    var strip = function (x) { return x.replace(/ (galaxy|nebula|cluster)$/, ''); };
    for (var k2 in deepById) if (strip(deepById[k2].name.toLowerCase()) === strip(low)) return { kind: 'deep', id: k2, title: deepById[k2].name };
    return null;
  }
  function objectInfo(t) {
    var g = targetOf(t); if (!g) return null;
    var o = { name: t.title, altitude: g.alt, azimuth: g.az, 'above-horizon': g.alt > 0 };
    if (t.kind === 'body') { var b = F.byName[t.id]; o.ra = b.ra * 15; o.dec = b.dec; o.vmag = b.mag; o.distance = b.distanceKm / A.AU_KM; }
    if (t.kind === 'star') { var s = starByHR[t.hr]; o.ra = s.ra; o.dec = s.dec; o.vmag = s.mag; }
    if (t.kind === 'deep') { var d = deepById[t.id]; o.ra = d.ra; o.dec = d.dec; o.vmag = d.mag; }
    return o;
  }
  function makeHost() {
    return {
      A: A, S: S, layers: S.layers, cities: TD.CITIES,
      compute: function () { compute(); return F; }, frame: function () { return F; },
      getTime: function () { return S.t; }, setTime: setTime, wallParts: wallParts, wallToMs: wallToMs, tz: function () { return S.tz; },
      place: function () { return { name: S.place.name, lat: S.lat, lon: S.lon, tz: S.tz, id: S.place.id }; },
      setPlaceById: setPlace, setLatLon: setLatLon, setPlaceObj: setPlaceObj,
      setRate: setRate, setCustomRate: function (x) { if (Math.abs(x - 1) < 1e-6) setRate('real', 1); else if (x === 0) setRate('stop', 1); else { S.rate.custom = x; setRate('custom', 1); } },
      rate: function () { return S.rate.mode === 'custom' ? S.rate.custom : S.rate.mode === 'stop' ? 0 : S.rate.mode === 'real' ? 1 : S.rate.mode === 'hour' ? 3600 * S.rate.dir : 86400; },
      findObject: findObject, objectInfo: objectInfo, target: targetOf,
      select: function (t, line) { if (t.kind !== 'con' && t.kind !== 'radec' && t.kind !== 'altaz' && spotById[t.id]) { openSpot(t.id, { line: line }); closePicIfNotZoomed(); } else openCard(t, t.title, line || (t.kind === 'con' ? 'The constellation ' + t.title + '.' : '')); },
      point: function (t) { if (S.spot && !S.spot.pointerOnly) return; /* a view move doesn't drop the selected object */ S.spot = Object.assign({ title: t.title || '', line: '', noPic: true, pointerOnly: true }, t); picState.key = 'none'; aimPointer(S.spot); refresh(); },
      zoomPicture: function (on) { S.zoomed = on; if (S.spot && S.spot.id && spotById[S.spot.id]) { if (on) showPicture(S.spot); else { picState.key = 'none'; } } refresh(); },
      unselect: closeSpot, setRealSky: setRealSky,
      makeLabel: makeLabel, placeLabel: placeLabel, labelGroup: function () { return showLabelGroup; }, altAzDir: altAzDir, hv3: hv3,
      eqDir: function (raDeg, dec) { return hv3(eqJ2000ToH(A.unitVector(raDeg, dec))); },
      refresh: refresh, note: function (m) { S.note = m; refresh(); }, stopTour: stopTour,
      fetchText: function (url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }); }
    };
  }
  function closePicIfNotZoomed() { if (!S.zoomed) { picState.key = 'none'; refresh(); } }

  /* ================= shared sessions (wiring added 2026-12-04, Steven's order) =================
     The Save Agent pattern: the console's state is a small JSON document.
     Served by the Planetarium Session Server (projects/vr-zone/session-server.py),
     one headset PRESENTs — it saves its state to /state/planetarium whenever
     it changes — and every other headset FOLLOWs: it polls and applies.
     Each dome renders its own sky from the same engine; only the state
     travels. Inert when no session server answers (e.g. the public site). */
  var SES = { mode: 'off', name: 'planetarium', id: 'h' + Math.random().toString(36).slice(2, 9), seq: 0, status: 'off', started: false };
  function sesUrl() { return location.origin + '/state/' + SES.name; }
  function sesFactor(rate) {
    if (!rate) return 1;
    if (rate.mode === 'custom') return rate.custom;
    if (rate.mode === 'stop') return 0;
    if (rate.mode === 'real') return 1;
    if (rate.mode === 'hour') return 3600 * rate.dir;
    if (rate.mode === 'day') return 4 * 86400 * rate.dir;
    if (rate.mode === 'year') return 4 * 365.25 * 86400 * rate.dir;
    if (rate.mode === 'century') return 100 * 365.25 * 86400 * rate.dir;
    return 1;
  }
  function sesSnapshot() {
    var playing = player && (player.state === 'playing' || player.state === 'paused');
    return {
      v: 1, by: SES.id, at: Date.now(), showOnly: !!playing,
      place: { id: S.place.id, name: S.place.name, lat: S.lat, lon: S.lon, tz: S.tz },
      t: S.t, rate: { mode: S.rate.mode, dir: S.rate.dir, custom: S.rate.custom },
      layers: JSON.parse(JSON.stringify(S.layers)),
      survey: { on: S.survey.on, id: S.survey.id, gain: S.survey.gain },
      spot: (S.spot && S.spot.id) ? S.spot.id : null,
      show: player ? { selected: player.selected, state: player.state, speed: player.speed } : null
    };
  }
  function sesApply(st) {
    if (!st || st.by === SES.id) return;
    var show = st.show;
    if (show && player) {
      if (show.selected && player.selected !== show.selected && (show.state === 'playing' || show.state === 'paused')) player.select(show.selected);
      if (show.speed) player.speed = show.speed;
      if (show.state === 'playing' && player.state !== 'playing') player.play();
      else if (show.state === 'paused' && player.state === 'playing') player.pause();
      else if ((show.state === 'idle' || show.state === 'ended') && (player.state === 'playing' || player.state === 'paused')) player.stop();
      if (st.showOnly) { refresh(); return; }
    }
    if (st.place) {
      if (st.place.id === 'custom') { if (S.place.id !== 'custom' || Math.abs(S.lat - st.place.lat) > 1e-9 || Math.abs(S.lon - st.place.lon) > 1e-9) setLatLon(st.place.lat, st.place.lon); }
      else if (S.place.id !== st.place.id && !setPlace(st.place.id)) setLatLon(st.place.lat, st.place.lon);
    }
    if (typeof st.t === 'number' && st.rate) {
      S.rate.mode = st.rate.mode; S.rate.dir = st.rate.dir; S.rate.custom = st.rate.custom;
      setTime(st.t + (Date.now() - (st.at || Date.now())) * sesFactor(st.rate));
    }
    if (st.layers) for (var k in st.layers) S.layers[k] = st.layers[k];
    if (st.survey) {
      if (S.survey.id !== st.survey.id) S.survey.id = st.survey.id;
      if (S.survey.on !== st.survey.on) setRealSky(st.survey.on);
      S.survey.gain = st.survey.gain;
    }
    var want = st.spot || null, have = (S.spot && S.spot.id) ? S.spot.id : null;
    if (want !== have) { if (want) openSpot(want); else closeSpot(); }
    refresh();
  }
  function sesTick() {
    if (SES.mode === 'present') {
      fetch(sesUrl(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sesSnapshot()) })
        .then(function (r) { SES.status = r.ok ? 'presenting' : 'error'; }, function () { SES.status = 'noserver'; });
    } else if (SES.mode === 'follow') {
      fetch(sesUrl()).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
        .then(function (rec) {
          if (!rec || !rec.state) { SES.status = 'waiting'; return; }
          SES.status = 'following';
          if (rec.seq !== SES.seq) { SES.seq = rec.seq; sesApply(rec.state); }
        });
    }
  }
  function sesSetMode(m) {
    SES.mode = m; SES.status = m === 'off' ? 'off' : 'starting';
    if (!SES.started) { SES.started = true; setInterval(sesTick, 1300); }
    if (m === 'present') sesTick();
    if (window.Theatre) window.Theatre.sessionStatus = SES.status;
  }
  function sesStatusLine() {
    if (SES.mode === 'off') return 'Serve this theatre from the session server (the Dream Room has it) — then one headset presents, the others follow.';
    if (SES.mode === 'present') return SES.status === 'noserver' ? 'No session server answered at this address. Run session-server.py and open the theatre from it.' : 'You are presenting: your place, time, layers, spotlight and shows drive every following dome.';
    return SES.status === 'following' ? 'You are following the presenter. Your console will move with theirs; press OFF to take it back.' : 'You are following — waiting for the presenter\u2019s first save\u2026';
  }

  /* ================= the A-Frame component ================= */
  AFRAME.registerComponent('planetarium-theatre', {
    init: function () {
      sceneEl = this.el.sceneEl; rigEl = document.querySelector('#rig'); camEl = document.querySelector('#cam');
      buildRoom(this.el); buildInfoBoard(this.el);
      if (window.SSCPlayer) player = new window.SSCPlayer(makeHost());
      compute();
      if (F.sun.alt > -12) { S.t = tonightAt(21); S.note = 'It is still light in ' + S.place.name + ', so the theatre opens on tonight at 9 PM. Press NOW for the real time.'; S.rate.mode = 'stop'; }
      update(); consoleUI.render();
      var self = this;
      sceneEl.addEventListener('loaded', function () { toConsole(); });
      sceneEl.addEventListener('enter-vr', function () { setTimeout(toConsole, 300); });
      document.addEventListener('keydown', function (e) { if (e.code === 'KeyQ') snapTurn(Math.PI / 6); else if (e.code === 'KeyE') snapTurn(-Math.PI / 6); else if (e.code === 'KeyC') toConsole(); });
    },
    tick: function (time, dt) {
      ticks++; dt = Math.min(dt || 16, 100);
      var moved = advanceTime(dt);
      if (player) player.tick(dt);
      tourTick(performance.now());
      if (moved || needUpdate || (player && player.state === 'playing')) update();
      placePointer(performance.now()); if (point.moving) placeScreen();
      var now = performance.now();
      if (consoleUI.dirty || now - lastConsoleDraw > (moved ? 250 : 1000)) { consoleUI.render(); lastConsoleDraw = now; }
      var r = sceneEl.renderer; starMat.uniforms.pxScale.value = r && r.xr && r.xr.isPresenting ? 1.5 : Math.min(2, window.devicePixelRatio || 1);
    }
  });

  /* ================= test hooks (used by the headless checks; harmless otherwise) ================= */
  window.Theatre = {
    S: S, F: function () { return F; }, ticks: function () { return ticks; }, compute: compute, update: update,
    press: function (id) { var ok = consoleUI.press(id); consoleUI.render(); return ok; },
    hasButton: function (id) { return consoleUI.hits.some(function (h) { return h.id === id; }); },
    buttons: function () { return consoleUI.hits.map(function (h) { return h.id; }); },
    tab: function (t) { S.tab = t; consoleUI.render(); },
    session: { mode: function () { return SES.mode; }, set: sesSetMode, snapshot: sesSnapshot, apply: sesApply, status: function () { return SES.status; } },
    setPlace: setPlace, setLatLon: setLatLon, setTime: setTime, wallToMs: wallToMs, wallParts: wallParts, timeTrip: timeTrip,
    domeStar: function (hr) { update(); starGroup.updateMatrixWorld(true); var v = new THREE.Vector3().fromArray(starByHR[hr].v).applyMatrix4(starGroup.matrixWorld); return roomAltAz(v); },
    domeBody: function (name) { update(); var o = name === 'Moon' ? moonMesh : name === 'Sun' ? sunSprite : bodySprites[name]; return roomAltAz(o.position.clone()); },
    domeDeep: function (id) { update(); var s = deepSprites.filter(function (q) { return q.userData.d.id === id; })[0]; var v = hv3(eqJ2000ToH(s.userData.d.v)); return dirAltAz(v); },
    surveyUvAt: function (alt, az) {
      update(); starGroup.updateMatrixWorld(true); surveyMesh.updateMatrixWorld(true);
      var rc = new THREE.Raycaster(CENTER.clone(), altAzDir(alt, az).normalize(), 1, 100); var vis = surveyMesh.visible; surveyMesh.visible = true;
      var hit = rc.intersectObject(surveyMesh, false)[0]; surveyMesh.visible = vis; return hit ? { u: hit.uv.x, v: hit.uv.y, dist: hit.distance } : null;
    },
    survey: function () { return { on: S.survey.on, id: S.survey.id, status: S.survey.status, visible: surveyMesh.visible, frame: surveyById(S.survey.id).frame, gain: surveyMat.uniforms.gain.value, loadedFrom: S.survey.loadedFrom, hasTex: !!surveyMat.uniforms.map.value }; },
    spot: function () { var g = S.spot && targetOf(S.spot); return S.spot ? { title: S.spot.title, id: S.spot.id, kind: S.spot.kind, credit: S.spot.shownCredit, live: !!S.spot.live, pic: picState.key, status: picState.status, aspect: picState.aspect, screenVisible: screenGroup.visible, picVisible: picMesh.visible, pointerVisible: pointer.visible, target: g && { alt: g.alt, az: g.az }, pointerDir: point.cur && dirAltAz(point.cur) } : null; },
    openSpot: openSpot, closeSpot: closeSpot, pickDir: function (alt, az) { return pickAt(onDome(altAzDir(alt, az), 1)); },
    screenPose: function () { screenGroup.updateMatrixWorld(true); var p = new THREE.Vector3(); screenGroup.getWorldPosition(p); var n = new THREE.Vector3(0, 0, 1).applyQuaternion(screenGroup.getWorldQuaternion(new THREE.Quaternion())); return { pos: roomAltAz(p), facesCenter: n.dot(CENTER.clone().sub(p).normalize()), up: new THREE.Vector3(0, 1, 0).applyQuaternion(screenGroup.getWorldQuaternion(new THREE.Quaternion())).y }; },
    tour: function () { var T = S.tour; return T ? { active: T.active, paused: T.paused, index: T.index, done: T.done, n: T.stops.length, titles: T.stops.map(function (s) { return s.title; }), caption: T.caption, speaking: !!T.speaking } : null; },
    planTour: planTour, tourGo: tourGo, speechOK: speechOK,
    rig: function () { var c = camWorld(); return { x: c.x, z: c.z, yaw: rigEl.object3D.rotation.y, seat: S.seat }; },
    sit: sit, toConsole: toConsole, stickMove: stickMove, snapTurn: snapTurn, seats: function () { return seatsEl.userData.az.slice(); },
    player: function () { return player; }, findObject: findObject, labelCount: function () { return showLabelGroup.children.length; },
    surveyImg: function () { var t = surveyMat.uniforms.map.value; return t ? { img: t.image, flipY: t.flipY, offset: t.offset.x, repeat: t.repeat.x } : null; },
    pxProbe: function () { return { consoleCanvas: consoleUI.canvas, captionCanvas: captionUI.canvas }; }
  };
})();
