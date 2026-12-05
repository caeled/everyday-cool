/* Everyday Physics — the VR Game Hall (physics-hall-vr.html).
   For Flynn and David.

   Every bench in this hall runs the flat Everyday Physics room's own rules: phys.js is loaded
   unchanged before this file, and nothing here re-implements a law.
   - The pool table IS the flat table, built life-size. The simulation runs in the flat table's own
     pixel coordinates (felt 760 × 360, balls of radius 16, pockets of radius 25, friction 0.012 per
     frame, 60 frames a second) through poolStep, collideEqualMass and angleToSurface, so a shot here
     ends where the same shot ends on the flat page, to the pixel. One flat-table pixel = 2.6 mm,
     which makes the felt 1.98 m × 0.94 m (a 7-foot table) with chunky 83 mm balls.
     You strike with a real swing of a real cue: the cue tip is tracked every frame, and when it
     sweeps into the cue ball the hit sends the ball along the cue at about 1.2 × the tip's speed
     (a cue is heavier than the ball), capped at the flat table's full power of 22.
     The ghost line, the equal in/out cushion angles, the struck ball's line of centres and the cue
     ball's leftover path are drawn on the felt exactly as the flat canvas draws them.
   - Paper planes: wingLoading() for the fold and paper you chose; the plane flies a glider's
     longitudinal model (lift = weight at its trim speed, drag = lift ÷ glide ratio, gravity g).
     The lift coefficients and glide ratios per fold are this hall's estimates, stated on the bench.
   - Pendulums: the swing is θ(t) = θ0 · cos(2πt / T) with T from pendulumPeriod(L, θ0), the same
     motion the flat pendulum draws, at real metres.
   - Seesaw: seesaw() and seesawBalanceDistance() decide the tip, one crate a side as on the flat bench.
   - Ballistics launcher: projectileFlight() and projectileAt(), real metres, g = 9.8, no air
     resistance, target crates at 45 m like the flat range, out through the big north doors.

   No iframes, no fullscreen requests, no typing. The only way out is the "Back to the VR Zone" door.
   Room axes: +X east, +Y up, -Z north. You start at the south end facing north. */
(() => {
  'use strict';
  /* ---------------- dimensions ---------------- */
  const HALL = { x0: -9, x1: 9, z0: -16, z1: 5, h: 5.2 };
  const DOORS = { x0: -3.8, x1: 3.8, h: 4.2 };            // the open north doors to the launch range
  const DECK = { x0: -8.9, x1: -4.7, z0: 0.4, z1: 4.9, h: 1.2 };   // the paper-plane throwing deck
  const RIG_START = { x: 0, z: 3.2 };
  const FONT = 'Arial, Helvetica, sans-serif';
  const COL = { ink: '#1c130b', panel: '#24180e', panel2: '#352414', line: '#c8964c', amber: '#ffc25c', cream: '#fff3e0', muted: '#d6bf9c', mint: '#7be3a6', rose: '#ff7b6b', sky: '#7ec8ff', felt: '#1f7a4a' };

  /* ---- the pool table: the flat table's own coordinates ---- */
  const PX = 0.0026;                                      // metres per flat-table pixel
  const TABLE = { left: 70, top: 70, right: 830, bottom: 430 };
  const BALL_R = 16, POCKET_R = 25, FRICTION = 0.012;
  const POCKETS = [
    { x: TABLE.left, y: TABLE.top }, { x: 450, y: TABLE.top - 4 }, { x: TABLE.right, y: TABLE.top },
    { x: TABLE.left, y: TABLE.bottom }, { x: 450, y: TABLE.bottom + 4 }, { x: TABLE.right, y: TABLE.bottom }];
  const STEP_MS = 1000 / 60, MAX_FRAME_MS = 100, MAX_STEPS = 6;
  const FELT_Y = 0.80;
  const TC = { x: 0, z: -0.6 };                           // table centre (flat pixel 450, 250)
  const R_M = BALL_R * PX;                                // 41.6 mm
  const CUE_TIP = 1.12;                                   // cue tip distance ahead of the hand holding it
  const CUE_BUTT = 0.36;
  const STRIKE_K = 1.2;                                   // ball speed ≈ 1.2 × cue-tip speed
  const MAX_POWER = 22;                                   // the flat table's full power
  const px2x = px => (px - 450) * PX, py2z = py => TC.z + (py - 250) * PX;
  const x2px = x => x / PX + 450, z2py = z => (z - TC.z) / PX + 250;

  const S = {
    ready: false, err: null, inVR: false,
    shots: 0, potted: [], lastEvent: 'Pick up the cue from the stand and swing it through the white ball.', lastStrike: null,
    lastBounceMark: null, collisions: [], arrows: true, rackKind: 'flat',
    fullscreenAsked: 0
  };

  /* ---------------- tiny helpers ---------------- */
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function wrap(c, text, x, y, maxW, lh, maxLines) {
    const words = String(text).split(' '); let line = '', n = 0;
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (c.measureText(t).width > maxW && line) { if (maxLines && n === maxLines - 1) { c.fillText(line + ' …', x, y); return y + lh; } c.fillText(line, x, y); y += lh; n++; line = w; } else line = t;
    }
    if (line) { c.fillText(line, x, y); y += lh; }
    return y;
  }
  const std = (color, rough, metal, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough === undefined ? 0.7 : rough, metalness: metal || 0 }, extra || {}));
  function box(w, h, d, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
  function cyl(rt, rb, h, mat, x, y, z, parent, seg) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
  function faceToward(obj, x, z) { obj.rotation.y = Math.atan2(x - obj.position.x, z - obj.position.z); }
  function makeLabel(text, color, worldH, bg, font) {
    const px = 72, cv = document.createElement('canvas'), x = cv.getContext('2d');
    x.font = (font || '700 ') + px + 'px ' + FONT; const w = Math.ceil(x.measureText(text).width) + 44;
    cv.width = w; cv.height = px + 36;
    x.font = (font || '700 ') + px + 'px ' + FONT; x.textBaseline = 'middle'; x.textAlign = 'center';
    if (bg) { x.fillStyle = bg; rr(x, 0, 0, w, cv.height, 24); x.fill(); }
    x.fillStyle = color; x.fillText(text, w / 2, cv.height / 2 + 3);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(worldH * w / cv.height, worldH), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    m.renderOrder = 12; return m;
  }
  /* a small text sprite whose words can change (ghost-line angle marks, distance flags) */
  function makeSpriteLabel(worldH, color, bg) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    sp.scale.set(worldH * 4, worldH, 1); sp.renderOrder = 20;
    sp.raycast = () => {};                                 // labels are never targets (and A-Frame's raycaster has no camera for sprites)
    let cur = null;
    sp.userData.set = (text) => {
      if (text === cur) return; cur = text;
      const x = cv.getContext('2d'); x.clearRect(0, 0, 512, 128);
      if (!text) { t.needsUpdate = true; return; }
      x.font = '700 64px ' + FONT; const w = Math.min(500, x.measureText(text).width + 40);
      if (bg) { x.fillStyle = bg; rr(x, 256 - w / 2, 14, w, 100, 22); x.fill(); }
      x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 66);
      t.needsUpdate = true;
    };
    return sp;
  }
  function woodTex(base, n, seed, w, h) {
    return canvasTex(w || 512, h || 512, (c, W, H) => {
      const r = rng(seed); c.fillStyle = 'rgb(' + base.map(v => Math.round(v * 255)).join(',') + ')'; c.fillRect(0, 0, W, H);
      const ph = H / n;
      for (let i = 0; i < n; i++) {
        const k = 0.86 + r() * 0.24; c.fillStyle = 'rgba(' + base.map(v => Math.round(Math.min(1, v * k) * 255)).join(',') + ',1)'; c.fillRect(0, i * ph, W, ph - 2);
        for (let g = 0; g < 26; g++) { c.strokeStyle = 'rgba(40,22,10,' + (0.05 + r() * 0.08) + ')'; c.lineWidth = 1 + r() * 2; c.beginPath(); const y = i * ph + r() * ph; c.moveTo(0, y); c.bezierCurveTo(W * 0.3, y + (r() - 0.5) * 10, W * 0.7, y + (r() - 0.5) * 10, W, y + (r() - 0.5) * 6); c.stroke(); }
        c.fillStyle = 'rgba(20,10,4,.55)'; c.fillRect(0, i * ph + ph - 2, W, 2);
        const jx = r() * W; c.fillRect(jx, i * ph, 2, ph);
      }
    });
  }

  /* ---------------- sound: synthesised, no files ---------------- */
  const Sfx = (() => {
    let ac = null, master = null;
    function ctx() {
      if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.55; master.connect(ac.destination); } catch (e) { return null; } }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }
    function tone(f0, f1, dur, type, vol, delay) {
      const a = ctx(); if (!a) return; const t = a.currentTime + (delay || 0);
      const o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol || 0.3), t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
    }
    function noise(dur, f0, f1, vol, q, delay) {
      const a = ctx(); if (!a) return; const t = a.currentTime + (delay || 0); const n = Math.max(1, Math.floor(a.sampleRate * dur));
      const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) { const e = i / n; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * Math.min(1, e * 8)) * (1 - e); }
      const s = a.createBufferSource(); s.buffer = buf; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = a.createGain(); g.gain.value = vol || 0.4; s.connect(f); f.connect(g); g.connect(master); s.start(t);
    }
    let lastClack = 0;
    return {
      unlock: ctx,
      strike(k) { tone(1900, 1200, 0.05, 'triangle', 0.25 + 0.3 * k); noise(0.05, 3500, 1500, 0.35 * k + 0.1, 2); },
      clack(k) { const n = performance.now(); if (n - lastClack < 25) return; lastClack = n; tone(2600, 2100, 0.045, 'sine', 0.08 + 0.45 * k); noise(0.035, 5000, 3000, 0.1 + 0.35 * k, 3); },
      cushion(k) { tone(140, 90, 0.09, 'sine', 0.06 + 0.25 * k); },
      pocket() { tone(320, 150, 0.12, 'triangle', 0.25); noise(0.4, 600, 200, 0.25, 1, 0.08); tone(220, 120, 0.2, 'sine', 0.2, 0.25); },
      pick() { tone(700, 950, 0.06, 'sine', 0.14); },
      click() { tone(1200, 900, 0.04, 'square', 0.05); },
      whoosh(k) { noise(0.35, 900, 2600, 0.15 + 0.25 * k, 0.8); },
      land() { noise(0.12, 1400, 500, 0.18, 1.5); },
      thunk(k) { tone(110, 60, 0.22, 'sine', 0.15 + 0.4 * k); noise(0.12, 400, 150, 0.2 * k + 0.05, 1); },
      tick() { tone(2200, 2200, 0.03, 'sine', 0.06); },
      boom() { noise(0.6, 900, 80, 0.7, 0.7); tone(90, 40, 0.5, 'sine', 0.5); },
      crash() { noise(0.7, 1200, 200, 0.5, 0.6); for (let i = 0; i < 4; i++) tone(180 - i * 20, 90, 0.15, 'triangle', 0.15, 0.05 + i * 0.09); },
      thud() { noise(0.25, 300, 90, 0.35, 0.9); },
      teleport() { tone(500, 1400, 0.14, 'sine', 0.12); },
      cheer() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.25, 'triangle', 0.12, i * 0.09)); }
    };
  })();
  function buzz(handEl, v, ms) {
    try { const tc = handEl && handEl.components['tracked-controls']; const gp = tc && tc.controller && tc.controller.gamepad; const h = gp && gp.hapticActuators && gp.hapticActuators[0]; if (h && h.pulse) h.pulse(v, ms); } catch (e) { /* no haptics */ }
  }

  /* ---------------- scene handles ---------------- */
  let sceneEl, rigEl, camEl, hallEl, root;
  const hands = {};                    // left / right / mouse: pose, history, grab
  const interactives = [];             // { root, onPress?, onGrab?, onDrag?, onRelease?, id }
  const panels = [];
  const raycaster = new THREE.Raycaster();

  function addInteractive(obj, spec) {
    const el = document.createElement('a-entity'); el.classList.add('clickable'); if (spec.id) el.id = spec.id;
    hallEl.appendChild(el); el.setObject3D('mesh', obj);
    const ia = Object.assign({ root: obj, el }, spec);
    obj.userData.ia = ia; obj.traverse(o => { o.userData.iaRoot = obj; });
    interactives.push(ia); return ia;
  }

  /* ---------------- panels: canvas boards with buttons you point at ---------------- */
  class Panel {
    constructor(name, wM, hM, cw, ch, draw, opts) {
      this.name = name; this.cw = cw; this.ch = ch; this.draw = draw; this.hits = []; this.dirty = true; this.live = opts && opts.live;
      this.cv = document.createElement('canvas'); this.cv.width = cw; this.cv.height = ch;
      this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
      this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
      this.group = new THREE.Group(); this.group.add(this.mesh);
      const back = new THREE.Mesh(new THREE.BoxGeometry(wM + 0.06, hM + 0.06, 0.04), std('#3b2615', 0.6)); back.position.z = -0.025; this.group.add(back);
      this.ia = addInteractive(this.group, { id: 'panel-' + name, onPress: (h, hit) => this.press(h, hit) });
      this.last = 0; panels.push(this);
    }
    redraw() {
      const c = this.cv.getContext('2d'); this.hits = [];
      c.fillStyle = COL.panel; c.fillRect(0, 0, this.cw, this.ch);
      c.strokeStyle = COL.line; c.lineWidth = 6; rr(c, 6, 6, this.cw - 12, this.ch - 12, 22); c.stroke();
      this.draw(c, this);
      this.tex.needsUpdate = true; this.dirty = false; this.last = performance.now();
    }
    btn(c, id, x, y, w, h, label, on, color) {
      c.fillStyle = on ? (color || COL.amber) : '#3d2a18'; rr(c, x, y, w, h, 14); c.fill();
      c.strokeStyle = on ? '#fff3e0' : COL.line; c.lineWidth = 3; c.stroke();
      c.fillStyle = on ? COL.ink : COL.cream; c.font = '700 ' + Math.round(h * 0.42) + 'px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(label, x + w / 2, y + h / 2 + 2); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      this.hits.push({ id, x, y, w, h });
    }
    press(hand, hit) {
      if (!hit || !hit.uv) return;
      this.pressUV(hit.uv.x, hit.uv.y, hand);
    }
    pressUV(u, v, hand) {
      const px = u * this.cw, py = (1 - v) * this.ch;
      const b = this.hits.find(q => px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h);
      if (!b) return false;
      Sfx.click(); if (hand && hands[hand] && hands[hand].el) buzz(hands[hand].el, 0.3, 25);
      this.onButton && this.onButton(b.id, hand); this.dirty = true; return true;
    }
  }
  const dirtyPanels = () => panels.forEach(p => { p.dirty = true; });
  function panelByName(n) { return panels.find(p => p.name === n); }

  /* ================================================================
     THE HALL
     ================================================================ */
  const lights = {};
  function buildHall() {
    // floor: warm wooden planks
    const floorTex = woodTex([0.55, 0.36, 0.2], 8, 11, 512, 512); floorTex.repeat.set(10, 13); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALL.x1 - HALL.x0, HALL.z1 - HALL.z0), std('#ffffff', 0.75, 0, { map: floorTex }));
    floor.rotation.x = -Math.PI / 2; floor.position.set((HALL.x0 + HALL.x1) / 2, 0, (HALL.z0 + HALL.z1) / 2);
    addInteractive(floor, { id: 'floor', floor: true, onPress: (h, hit) => teleportTo(hit.point.x, hit.point.z) });
    // walls: brick, with the big north doorway
    const brick = canvasTex(512, 512, (c, W, H) => {
      const r = rng(5); c.fillStyle = '#5a3324'; c.fillRect(0, 0, W, H);
      const bh = 32, bw = 96;
      for (let row = 0; row < H / bh; row++) for (let col = -1; col < W / bw + 1; col++) {
        const x = col * bw + (row % 2 ? bw / 2 : 0), y = row * bh, k = 0.75 + r() * 0.4;
        c.fillStyle = 'rgb(' + Math.round(150 * k) + ',' + Math.round(72 * k) + ',' + Math.round(50 * k) + ')'; c.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      }
    });
    const wallMat = (rx, ry) => { const t = brick.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return std('#ffffff', 0.9, 0, { map: t }); };
    const W = HALL.x1 - HALL.x0, D = HALL.z1 - HALL.z0, H = HALL.h;
    const wall = (w, h, x, y, z, ry, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m; };
    wall(D, H, HALL.x0, H / 2, (HALL.z0 + HALL.z1) / 2, Math.PI / 2, wallMat(D / 3, H / 3));
    wall(D, H, HALL.x1, H / 2, (HALL.z0 + HALL.z1) / 2, -Math.PI / 2, wallMat(D / 3, H / 3));
    wall(W, H, 0, H / 2, HALL.z1, Math.PI, wallMat(W / 3, H / 3));
    // north wall: two piers and a lintel around the open doors
    const pierW = DOORS.x0 - HALL.x0;
    wall(pierW, H, HALL.x0 + pierW / 2, H / 2, HALL.z0, 0, wallMat(pierW / 3, H / 3));
    wall(pierW, H, HALL.x1 - pierW / 2, H / 2, HALL.z0, 0, wallMat(pierW / 3, H / 3));
    wall(DOORS.x1 - DOORS.x0, H - DOORS.h, 0, (H + DOORS.h) / 2, HALL.z0, 0, wallMat((DOORS.x1 - DOORS.x0) / 3, (H - DOORS.h) / 3));
    // the two big doors, swung open
    const doorMat = std('#6b4a2c', 0.6, 0, { map: woodTex([0.45, 0.3, 0.17], 6, 41, 256, 256) });
    [-1, 1].forEach(s => { const d = box(0.08, DOORS.h - 0.1, (DOORS.x1 - DOORS.x0) / 2, doorMat, s * (DOORS.x1 + 0.05), (DOORS.h - 0.1) / 2, HALL.z0 + (DOORS.x1 - DOORS.x0) / 4 + 0.05, root); d.rotation.y = 0; });
    // ceiling with steel trusses
    const ceilTex = woodTex([0.62, 0.5, 0.36], 10, 17, 512, 512); ceilTex.wrapS = ceilTex.wrapT = THREE.RepeatWrapping; ceilTex.repeat.set(6, 8);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std('#ffffff', 0.9, 0, { map: ceilTex })); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, (HALL.z0 + HALL.z1) / 2); root.add(ceil);
    const steel = std('#3c3f45', 0.45, 0.7);
    const glow = new THREE.MeshBasicMaterial({ color: '#ffe7b8', toneMapped: false }), shadeM = std('#2b2b2b', 0.5, 0.6, { side: THREE.DoubleSide });
    for (let z = HALL.z0 + 2; z < HALL.z1; z += 4) {
      box(W, 0.25, 0.18, steel, 0, H - 0.2, z, root);
      // industrial pendant lamps along each truss
      [-6, 8.1].forEach(x => {
        if (x > 0 && (z === -10 || z === -14)) return;
        cyl(0.008, 0.008, 1.1, steel, x, H - 0.75, z, root, 6);
        const sh = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 20, 1, true), shadeM); sh.position.set(x, H - 1.35, z); root.add(sh);
        const bl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), glow); bl.position.set(x, H - 1.45, z); root.add(bl);
      });
    }
    // skirting + a dado rail of dark wood
    const dark = std('#3a2414', 0.6);
    box(W, 0.18, 0.04, dark, 0, 0.09, HALL.z1 - 0.02, root);
    box(0.04, 0.18, D, dark, HALL.x0 + 0.02, 0.09, (HALL.z0 + HALL.z1) / 2, root);
    box(0.04, 0.18, D, dark, HALL.x1 - 0.02, 0.09, (HALL.z0 + HALL.z1) / 2, root);

    // lights: a warm hall, plus the classic green lamp over the pool table
    lights.hemi = new THREE.HemisphereLight(0xfff1dd, 0x3a2a1c, 1.25); root.add(lights.hemi);
    lights.sun = new THREE.DirectionalLight(0xfff4e0, 1.4); lights.sun.position.set(-6, 14, 8); root.add(lights.sun);
    const amb = new THREE.AmbientLight(0xffffff, 0.25); root.add(amb);
    const lampLight = new THREE.PointLight(0xffe2b0, 2.2, 5.5, 0); lampLight.position.set(TC.x, FELT_Y + 1.1, TC.z); root.add(lampLight);
    // hanging lamps over each bench (bulb + shade, no extra lights needed)
    const shadeMat = std('#1d5a37', 0.4, 0.3, { side: THREE.DoubleSide }), bulb = new THREE.MeshBasicMaterial({ color: '#fff2c4', toneMapped: false });
    [-0.7, 0, 0.7].forEach(dx => {
      const sx = TC.x + dx;
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 0.2, 24, 1, true), shadeMat); shade.position.set(sx, FELT_Y + 1.05, TC.z); root.add(shade);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), bulb); b.position.set(sx, FELT_Y + 1.0, TC.z); root.add(b);
    });
    box(1.7, 0.05, 0.08, std('#2a2a2a', 0.4, 0.8), TC.x, FELT_Y + 1.17, TC.z, root);
    [-0.8, 0.8].forEach(dx => cyl(0.006, 0.006, H - FELT_Y - 1.17, std('#222', 0.5, 0.8), TC.x + dx, (H + FELT_Y + 1.17) / 2, TC.z, root, 6));

    // the outdoor launch range beyond the doors
    const grass = canvasTex(256, 256, (c, w, h) => { const r = rng(9); c.fillStyle = '#4f7a35'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1600; i++) { c.fillStyle = 'rgba(' + (60 + r() * 50 | 0) + ',' + (100 + r() * 60 | 0) + ',' + (40 + r() * 30 | 0) + ',.5)'; c.fillRect(r() * w, r() * h, 2, 5); } }, [40, 40]);
    const field = new THREE.Mesh(new THREE.PlaneGeometry(160, 130), std('#ffffff', 1, 0, { map: grass })); field.rotation.x = -Math.PI / 2; field.position.set(0, -0.01, HALL.z0 - 65); root.add(field);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(190, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, toneMapped: false, map: canvasTex(64, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2f6fc0'); g.addColorStop(0.48, '#9cc9ef'); g.addColorStop(0.52, '#dfeaf2'); g.addColorStop(1, '#5d7a43'); c.fillStyle = g; c.fillRect(0, 0, w, h); }) }));
    sky.position.set(0, 0, HALL.z0 - 40); root.add(sky);

    // signs: wall signs are single-faced (FrontSide). Hanging signs are a thin solid board
    // with the words painted on both faces, so a glancing view never shows mirror writing.
    const sign = (text, color, h, x, y, z, ry) => { const m = makeLabel(text, color, h, 'rgba(20,12,6,0.88)'); m.position.set(x, y, z); m.rotation.y = ry || 0; if (m.material) { m.material = m.material.clone(); m.material.side = THREE.FrontSide; } root.add(m); return m; };
    const hangingSign = (text, color, worldH, x, y, z) => {
      const px = 72, cv = document.createElement('canvas'), ctx = cv.getContext('2d');
      ctx.font = '700 ' + px + 'px ' + FONT;
      const w = Math.ceil(ctx.measureText(text).width) + 44;
      cv.width = w; cv.height = px + 36;
      ctx.font = '700 ' + px + 'px ' + FONT; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.fillStyle = '#140c08'; ctx.fillRect(0, 0, w, cv.height);
      ctx.fillStyle = color; ctx.fillText(text, w / 2, cv.height / 2 + 3);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const worldW = worldH * w / cv.height, thick = 0.045;
      const edge = new THREE.MeshStandardMaterial({ color: '#1a120c', roughness: 0.75 });
      // the same unflipped texture on +Z and -Z: BoxGeometry's back-face UVs already read correctly from outside
      const face = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(worldW, worldH, thick), [edge, edge, edge, edge, face, face]);
      mesh.position.set(x, y, z); root.add(mesh); return mesh;
    };
    sign('EVERYDAY PHYSICS GAME HALL', '#ffc25c', 0.5, 0, DOORS.h + 0.55, HALL.z0 + 0.05, 0);
    hangingSign('POOL', '#7be3a6', 0.36, TC.x, 3.2, TC.z - 1.41);
    hangingSign('PAPER PLANES', '#7ec8ff', 0.36, -6.8, 3.9, DECK.z0 + 0.09);
    // On the east wall, north of the gantry: from the entrance the whole word sits inside the frame, and no mast, lamp or bulb string crosses it.
    sign('PENDULUMS', '#ffc25c', 0.70, HALL.x1 - 0.05, 3.40, -12.2, -Math.PI / 2);  // east wall, clear of every gantry post from the entrance
    sign('SEESAW', '#ff9b8b', 0.36, HALL.x1 - 0.05, 3.1, 1.6, -Math.PI / 2);
    sign('LAUNCHER  →  60 m RANGE', '#fff3e0', 0.3, 0, DOORS.h - 0.35, HALL.z0 + 0.06, 0);
    // the plaque
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.38), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.6, map: canvasTex(660, 228, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#d9b061'); g.addColorStop(1, '#a07a35'); c.fillStyle = g; rr(c, 0, 0, w, h, 26); c.fill();
      c.strokeStyle = '#5b3f14'; c.lineWidth = 8; rr(c, 10, 10, w - 20, h - 20, 20); c.stroke();
      c.fillStyle = '#3d2a0e'; c.textAlign = 'center'; c.font = '700 64px Georgia, serif'; c.fillText('For Flynn and David', w / 2, 112); c.font = 'italic 34px Georgia, serif'; c.fillText('the rules the world plays by', w / 2, 170);
    }) }));
    plaque.position.set(0, 2.25, HALL.z1 - 0.04); plaque.rotation.y = Math.PI; root.add(plaque);
    buildSchoolDoor(); buildDeck(); buildWelcome(); buildAtmosphere();
  }
  function buildAtmosphere() {
    // the pool rug: the table's own patch of the hall
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.4), new THREE.MeshStandardMaterial({ roughness: 1, map: canvasTex(512, 380, (c, w, h) => {
      c.fillStyle = '#6e1f22'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d6a84a'; c.lineWidth = 10; c.strokeRect(18, 18, w - 36, h - 36);
      c.lineWidth = 3; c.strokeRect(36, 36, w - 72, h - 72); const r = rng(4);
      for (let i = 0; i < 4000; i++) { c.fillStyle = 'rgba(0,0,0,' + r() * 0.08 + ')'; c.fillRect(r() * w, r() * h, 2, 2); }
      c.fillStyle = '#d6a84a'; [[60, 60], [w - 60, 60], [60, h - 60], [w - 60, h - 60]].forEach(([x, y]) => { c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 14, y); c.lineTo(x, y + 14); c.lineTo(x - 14, y); c.fill(); });
    }) }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(TC.x, 0.004, TC.z); root.add(rug);
    // station floors: slate under the pendulums, a rubber play mat under the seesaw, concrete at the launcher
    const pad = (w, d, color, x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std(color, 0.95)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.003, z); root.add(m); return m; };
    pad(3.2, 4.4, '#3a4048', 6.9, -4.6); pad(2.2, 5.6, '#3f6b8c', 6.2, 1.6); pad(5.0, 3.6, '#77736b', 0, -12.9);
    // pools of warm light over each station
    [[6.4, 3.6, -4.6], [6.0, 3.2, 1.6], [-6.8, 3.9, 2.6], [0, 3.6, -12.4]].forEach(([x, y, z]) => { const l = new THREE.PointLight(0xffd9a0, 1.3, 7, 0); l.position.set(x, y, z); root.add(l); });
    // strings of party bulbs across the hall
    const N = 40, rows = [-12, -7.5, -3, 1.5], bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), N * rows.length);
    const cols = ['#ffd27a', '#ff8a6b', '#7be3a6', '#7ec8ff', '#ffe9b0'].map(c => new THREE.Color(c));
    let k = 0;
    rows.forEach((z, ri) => {
      const pts = [];
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1), x = HALL.x0 + 0.2 + t * (HALL.x1 - HALL.x0 - 0.4), y = HALL.h - 0.55 - Math.sin(t * Math.PI) * 0.7;
        _m4.makeTranslation(x, y - 0.05, z); bulbs.setMatrixAt(k, _m4); bulbs.setColorAt(k, cols[(i + ri) % cols.length]); k++;
        pts.push(new THREE.Vector3(x, y, z));
      }
      root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#222' })));
    });
    root.add(bulbs);
  }
  function buildSchoolDoor() {
    // the one exit on purpose: back to the VR School hall, in the south wall behind where you start
    const g = new THREE.Group();
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.06), std('#ffffff', 0.6, 0, { map: woodTex([0.42, 0.26, 0.14], 5, 77, 256, 256) }));
    door.position.y = 1.1; g.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), std('#e0b552', 0.25, 0.8)); knob.position.set(0.42, 1.05, 0.05); g.add(knob);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.36), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(700, 252, (c, w, h) => {
      c.fillStyle = '#1d3b33'; rr(c, 4, 4, w - 8, h - 8, 26); c.fill(); c.strokeStyle = '#7be3a6'; c.lineWidth = 8; c.stroke();
      c.fillStyle = '#eafff3'; c.font = '700 62px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Back to', w / 2, 82); c.fillText('VR Zone', w / 2, 166);
    }) }));
    sign.position.set(0, 1.55, 0.04); g.add(sign);
    g.position.set(2.6, 0, HALL.z1 - 0.04); g.rotation.y = Math.PI;
    addInteractive(g, { id: 'door-school', onPress: () => goSchool() });
  }
  function goSchool() { window.location.href = '../vr-zone/index.html'; }
  function buildDeck() {
    const top = std('#ffffff', 0.7, 0, { map: woodTex([0.5, 0.33, 0.19], 6, 21, 256, 256) });
    const w = DECK.x1 - DECK.x0, d = DECK.z1 - DECK.z0;
    const deck = box(w, DECK.h, d, top, (DECK.x0 + DECK.x1) / 2, DECK.h / 2, (DECK.z0 + DECK.z1) / 2, root);
    addInteractive(deck, { id: 'deck', floor: true, onPress: (h, hit) => teleportTo(hit.point.x, hit.point.z) });
    // three steps on the east side
    for (let i = 0; i < 3; i++) box(0.35, DECK.h * (i + 1) / 4, 1.4, top, DECK.x1 + 0.35 * (3 - i) - 0.175, DECK.h * (i + 1) / 8, DECK.z0 + 2.2, root);
    // a rail along the front edge with a gap in the middle is a throwing line
    const rail = std('#2b2b2b', 0.4, 0.8);
    const lineMat = new THREE.MeshBasicMaterial({ color: '#ffd166', toneMapped: false });
    box(w, 0.012, 0.06, lineMat, (DECK.x0 + DECK.x1) / 2, DECK.h + 0.006, DECK.z0 + 0.03, root);
    [DECK.x0 + 0.05, DECK.x1 - 0.05].forEach(x => cyl(0.025, 0.025, 1.0, rail, x, DECK.h + 0.5, DECK.z0 + 0.05, root, 8));
  }
  function buildWelcome() {
    // a small poster on an easel by the entrance: how the controls work, for the headset first
    const g = new THREE.Group();
    const wood = std('#4a2c16', 0.55);
    const W = 0.72, H = 0.98;
    const tex = canvasTex(720, 980, (c, w, h) => {
      c.fillStyle = '#f3e6c8'; c.fillRect(0, 0, w, h);
      const r = rng(8); for (let i = 0; i < 2500; i++) { c.fillStyle = 'rgba(120,90,50,' + (0.02 + r() * 0.04) + ')'; c.fillRect(r() * w, r() * h, 2, 2); }
      c.fillStyle = '#1f5a3a'; c.fillRect(0, 0, w, 120);
      c.fillStyle = '#ffe9b0'; c.font = '700 60px ' + FONT; c.textAlign = 'center'; c.fillText('HOW TO PLAY', w / 2, 82);
      c.textAlign = 'left';
      const rows = [
        ['GRAB', 'Point at it. Hold the TRIGGER (pointer-finger button).'],
        ['PLANES', 'Grab one from the stage on your left. Swing your arm and let go of the trigger.'],
        ['POOL', 'Grab the cue from its stand. Swing it through the white ball.'],
        ['STEADY', 'Squeeze the GRIP on your other hand to hold the cue still.'],
        ['CUE BACK', 'Press B (or Y on the left hand).'],
        ['WALK', 'Left stick. Turn with the right stick.'],
        ['JUMP', 'Point at the floor and pull the trigger.'],
        ['BUTTONS', 'Point at a board button and pull the trigger.']
      ];
      let y = 172;
      for (const [k, t] of rows) {
        c.fillStyle = '#b8461f'; c.font = '700 30px ' + FONT; c.fillText(k, 30, y);
        c.fillStyle = '#2a1a0c'; c.font = '29px ' + FONT; y = wrap(c, t, 196, y, 500, 34) + 12;
      }
      c.strokeStyle = 'rgba(42,26,12,.3)'; c.lineWidth = 2; c.beginPath(); c.moveTo(30, y - 6); c.lineTo(w - 30, y - 6); c.stroke();
      c.fillStyle = '#5a4630'; c.font = '24px ' + FONT;
      y = wrap(c, 'On a computer: drag to look, W A S D to walk, click to grab. At the pool table hold the mouse, then let go.', 30, y + 28, 660, 30);
      c.fillStyle = '#1f5a3a'; c.font = '700 26px ' + FONT; wrap(c, 'Way out: the green "Back to the VR Zone" door.', 30, y + 10, 660, 30);
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
    face.position.set(0, 1.42, 0.03); g.add(face);
    box(W + 0.07, H + 0.07, 0.03, wood, 0, 1.42, 0.0, g);               // frame
    // the easel: two front legs, a back leg and a ledge
    [-0.26, 0.26].forEach(x => { const l = box(0.04, 1.95, 0.04, wood, x, 0.95, -0.02, g); l.rotation.x = -0.08; });
    const back = box(0.04, 1.9, 0.04, wood, 0, 0.92, -0.32, g); back.rotation.x = 0.3;
    box(W + 0.12, 0.04, 0.08, wood, 0, 0.9, 0.04, g);
    g.position.set(-1.7, 0, 2.7); faceToward(g, 0.2, 4.0); g.rotation.x = 0;
    root.add(g); g.name = 'poster';
  }


  /* ================================================================
     THE POOL TABLE — the flat table, life-size
     ================================================================ */
  const BALL_COLORS = { 1: '#f2c230', 2: '#3e6fd9', 3: '#d94f3d', 4: '#7a4fd0', 5: '#f08a24', 6: '#2f9a55', 7: '#8b2c2c', 8: '#151515' };
  const ballColor = id => BALL_COLORS[id > 8 ? id - 8 : id] || '#f4f1e6';
  let poolBalls = [];
  const ballMeshes = {};               // id -> { mesh, shadow, arrow }
  let poolAcc = 0;
  let ghost = null, aimDir = { x: 1, y: 0 };
  const pool = { group: null, felt: null, trayN: 0 };
  function ballTexture(id) {
    return canvasTex(512, 256, (c, w, h) => {
      if (id === 0) { c.fillStyle = '#f4f1e6'; c.fillRect(0, 0, w, h); c.fillStyle = '#c0392b'; [0.25, 0.75].forEach(u => { c.beginPath(); c.arc(u * w, h / 2, 9, 0, Math.PI * 2); c.fill(); }); return; }
      const col = ballColor(id);
      if (id > 8) { c.fillStyle = '#f6f3ea'; c.fillRect(0, 0, w, h); c.fillStyle = col; c.fillRect(0, h * 0.28, w, h * 0.44); }
      else { c.fillStyle = col; c.fillRect(0, 0, w, h); }
      [0.25, 0.75].forEach(u => {
        c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(u * w, h / 2, 34, 34, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#14202b'; c.font = '700 40px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(id), u * w, h / 2 + 2);
      });
    });
  }
  function ballName(id) { return id === 0 ? 'cue ball' : 'Ball ' + id; }
  function rack(kind) {
    S.rackKind = kind || S.rackKind;
    if (S.rackKind === 'flat') {
      // exactly the flat table's rack
      poolBalls = [
        { id: 0, x: 250, y: 250 }, { id: 1, x: 570, y: 250 }, { id: 2, x: 645, y: 208 }, { id: 3, x: 645, y: 292 }, { id: 4, x: 720, y: 250 }];
    } else {
      const rows = [[1], [9, 2], [10, 8, 3], [11, 4, 12, 5], [6, 13, 14, 7, 15]], d = 2 * BALL_R + 0.4;
      poolBalls = [{ id: 0, x: 250, y: 250 }];
      rows.forEach((row, k) => row.forEach((id, j) => poolBalls.push({ id, x: 570 + k * d * Math.cos(Math.PI / 6), y: 250 + (j - k / 2) * d })));
    }
    poolBalls = poolBalls.map(b => ({ id: b.id, name: ballName(b.id), x: b.x, y: b.y, vx: 0, vy: 0, r: BALL_R, potted: false }));
    S.lastBounceMark = null; S.potted = []; S.shots = 0; S.collisions = []; pool.trayN = 0; poolAcc = 0;
    S.lastEvent = 'Fresh table. ' + (S.inVR ? 'Pick up the cue and swing it through the white ball.' : 'Point at the felt to aim, hold the mouse to draw the cue back, let go to strike.');
    for (const id in ballMeshes) { const m = ballMeshes[id]; pool.group.remove(m.mesh); pool.group.remove(m.shadow); pool.group.remove(m.arrow); }
    for (const b of poolBalls) makeBallMesh(b);
    syncBalls(); dirtyPanels();
  }
  const ballGeo = () => new THREE.SphereGeometry(R_M, 28, 18);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
  function makeBallMesh(b) {
    const mesh = new THREE.Mesh(ballGeo(), std('#ffffff', 0.12, 0, { map: ballTexture(b.id) }));
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(R_M * 1.05, 20), shadowMat); shadow.rotation.x = -Math.PI / 2;
    const arrow = new THREE.Group();
    const amat = new THREE.MeshBasicMaterial({ color: '#ffb84d', toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false });
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1, 3 * PX).rotateX(-Math.PI / 2).translate(0.5, 0, 0), amat); shaft.name = 'shaft';
    const headShape = new THREE.Shape(); headShape.moveTo(10 * PX, 0); headShape.lineTo(0, 6 * PX); headShape.lineTo(0, -6 * PX); headShape.closePath();
    const head = new THREE.Mesh(new THREE.ShapeGeometry(headShape).rotateX(-Math.PI / 2), amat); head.name = 'head';
    arrow.add(shaft); arrow.add(head); arrow.visible = false; arrow.renderOrder = 8;
    pool.group.add(mesh); pool.group.add(shadow); pool.group.add(arrow);
    ballMeshes[b.id] = { mesh, shadow, arrow, sink: 0 };
  }
  const allStopped = () => poolBalls.every(b => b.potted || (b.vx === 0 && b.vy === 0));
  const cueBall = () => poolBalls[0];

  /* The flat table's frame step, line for line: move every ball with poolStep (cushions mirror the
     velocity), pot anything over a pocket, then pairwise collideEqualMass (exchange along the line of
     centres). Only the sounds, the momentum log and the 3D sinking animation are new. */
  function stepPool() {
    if (allStopped()) return;
    for (const b of poolBalls) {
      if (b.potted || (b.vx === 0 && b.vy === 0)) continue;
      const before = { vx: b.vx, vy: b.vy };
      const s = poolStep({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: b.r }, TABLE, FRICTION);
      const m = ballMeshes[b.id]; if (m) rollBall(m.mesh, s.x - b.x, s.y - b.y);
      b.x = s.x; b.y = s.y; b.vx = s.vx; b.vy = s.vy;
      if (s.bounce) {
        const surf = (s.bounce === 'left' || s.bounce === 'right') ? 'vertical' : 'horizontal';
        const ang = angleToSurface(before.vx, before.vy, surf);
        S.lastBounceMark = { x: b.x, y: b.y, angle: ang };
        S.lastEvent = cap(b.name) + ' off the ' + s.bounce + ' cushion: ' + ang + '° in, ' + ang + '° out — the reflection rule. The cushion hands back the sideways part of the speed untouched and flips the part that ran into it.';
        Sfx.cushion(Math.min(1, Math.hypot(before.vx, before.vy) / 14));
      }
    }
    for (const b of poolBalls) {
      if (b.potted) continue;
      for (const p of POCKETS) {
        if (Math.hypot(b.x - p.x, b.y - p.y) < POCKET_R) {
          b.potted = true; b.vx = 0; b.vy = 0; b.pocket = p;
          S.lastEvent = b.id === 0 ? 'The cue ball is potted (a scratch). It will come back to the head spot once everything stops.' :
            b.name + ' is potted. Gone from the table — its momentum went into the pocket, not into another ball.';
          if (b.id !== 0) S.potted.push(b.id);
          Sfx.pocket(); dirtyPanels();
          break;
        }
      }
    }
    for (let i = 0; i < poolBalls.length; i++) for (let j = i + 1; j < poolBalls.length; j++) {
      const a = poolBalls[i], c = poolBalls[j];
      if (a.potted || c.potted) continue;
      const dx = c.x - a.x, dy = c.y - a.y, dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= 2 * BALL_R) continue;
      const nx = dx / dist, ny = dy / dist, overlap = (2 * BALL_R - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap; c.x += nx * overlap; c.y += ny * overlap;
      const before = totalMomentum([a, c]), keBefore = a.vx * a.vx + a.vy * a.vy + c.vx * c.vx + c.vy * c.vy;
      const va = { vx: a.vx, vy: a.vy }, vc = { vx: c.vx, vy: c.vy };
      const hit = collideEqualMass(a, c);
      if (hit) {
        a.vx = hit.a.vx; a.vy = hit.a.vy; c.vx = hit.b.vx; c.vy = hit.b.vy;
        const after = totalMomentum([a, c]), keAfter = a.vx * a.vx + a.vy * a.vy + c.vx * c.vx + c.vy * c.vy;
        S.collisions.push({ a: a.id, b: c.id, ax: a.x, ay: a.y, bx: c.x, by: c.y, nx, ny, va, vc, aAfter: { vx: a.vx, vy: a.vy }, bAfter: { vx: c.vx, vy: c.vy }, before, after, keBefore, keAfter, shot: S.shots });
        if (S.collisions.length > 200) S.collisions.shift();
        S.lastEvent = (a.id === 0 || c.id === 0)
          ? "The cue ball's hit: " + (a.id === 0 ? c.name : a.name) + " took the part of the cue ball's speed that pointed along the line between their centres; the cue ball kept the sideways part. Nothing was lost — the momentum just changed pockets."
          : a.name + ' and ' + c.name + ' swapped the parts of their speed that pointed along the line between their centres. Total momentum after the hit is exactly what it was before.';
        S.lastHit = { before, after };
        Sfx.clack(Math.min(1, Math.abs((va.vx - vc.vx) * nx + (va.vy - vc.vy) * ny) / 12));
      }
    }
    if (allStopped()) {
      if (cueBall().potted) { const cue = cueBall(); cue.potted = false; cue.x = 250; cue.y = 250; ballMeshes[0].sink = 0; }
      if (poolBalls.every(b => b.id === 0 || b.potted)) { S.lastEvent = 'Table cleared in ' + S.shots + (S.shots === 1 ? ' shot' : ' shots') + '! Rack them up again from the scoreboard.'; Sfx.cheer(); }
      dirtyPanels();
    }
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const _rq = new THREE.Quaternion(), _ax = new THREE.Vector3();
  function rollBall(mesh, dxPx, dyPx) {
    const d = Math.hypot(dxPx, dyPx); if (d === 0) return;
    _ax.set(dyPx / d, 0, -dxPx / d);               // up × velocity (room x = px, room z = py)
    _rq.setFromAxisAngle(_ax, d / BALL_R); mesh.quaternion.premultiply(_rq);
  }
  function syncBalls() {
    for (const b of poolBalls) {
      const m = ballMeshes[b.id]; if (!m) continue;
      if (b.potted) {
        if (m.sink < 1) {
          m.sink = Math.min(1, m.sink + 0.08);
          const p = b.pocket || b; m.mesh.position.set(px2x(b.x + (p.x - b.x) * m.sink), FELT_Y + R_M - m.sink * 0.12, py2z(b.y + (p.y - b.y) * m.sink));
          m.shadow.visible = false; m.arrow.visible = false;
          if (m.sink >= 1 && b.id !== 0) { const n = pool.trayN++; m.mesh.position.set(px2x(250) + n * 2.1 * R_M - 0.25, FELT_Y - 0.185, py2z(TABLE.bottom) + 0.23); }
          if (m.sink >= 1 && b.id === 0) m.mesh.visible = false;
        }
        continue;
      }
      m.mesh.visible = true; m.shadow.visible = true;
      m.mesh.position.set(px2x(b.x), FELT_Y + R_M, py2z(b.y));
      m.shadow.position.set(px2x(b.x) + 0.006, FELT_Y + 0.0012, py2z(b.y) + 0.006);
      const sp = Math.hypot(b.vx, b.vy);
      if (S.arrows && sp > 0) {
        const len = 26 + sp * 5;                    // the flat table's arrow length, in its pixels
        m.arrow.visible = true; m.arrow.position.set(px2x(b.x), FELT_Y + 0.004, py2z(b.y)); m.arrow.rotation.y = -Math.atan2(b.vy, b.vx);
        const shaft = m.arrow.getObjectByName('shaft'), head = m.arrow.getObjectByName('head');
        shaft.scale.x = len * PX; head.position.x = len * PX;
      } else m.arrow.visible = false;
    }
  }

  /* What the cue ball would do if shot along d now — the flat table's ghostPath, unchanged. */
  function ghostPath(d) {
    const cue = cueBall(); if (cue.potted) return null;
    let best = null;
    for (const b of poolBalls) {
      if (b.id === 0 || b.potted) continue;
      const ox = b.x - cue.x, oy = b.y - cue.y;
      const proj = ox * d.x + oy * d.y;
      if (proj <= 0) continue;
      const perp2 = ox * ox + oy * oy - proj * proj, rr2 = 2 * BALL_R;
      if (perp2 >= rr2 * rr2) continue;
      const t = proj - Math.sqrt(rr2 * rr2 - perp2);
      if (t > 0 && (!best || t < best.t)) best = { t, ball: b };
    }
    let tc = Infinity, surface = null;
    if (d.x > 0) { const t = (TABLE.right - BALL_R - cue.x) / d.x; if (t < tc) { tc = t; surface = 'vertical'; } }
    if (d.x < 0) { const t = (TABLE.left + BALL_R - cue.x) / d.x; if (t < tc) { tc = t; surface = 'vertical'; } }
    if (d.y > 0) { const t = (TABLE.bottom - BALL_R - cue.y) / d.y; if (t < tc) { tc = t; surface = 'horizontal'; } }
    if (d.y < 0) { const t = (TABLE.top + BALL_R - cue.y) / d.y; if (t < tc) { tc = t; surface = 'horizontal'; } }
    if (best && best.t < tc) return { kind: 'ball', ball: best.ball, t: best.t };
    if (tc < Infinity) return { kind: 'cushion', t: tc, surface };
    return null;
  }
  /* The ghost overlay: the same lines, lengths and labels the flat canvas draws, laid on the felt. */
  const GH = {};
  function buildGhost() {
    const mk = (color, opacity, n) => {
      const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false }), n);
      im.count = 0; im.renderOrder = 9; im.frustumCulled = false; pool.group.add(im); return im;
    };
    GH.cream = mk('#f5f0dc', 0.9, 160); GH.amber = mk('#f5c369', 0.95, 40); GH.pale = mk('#f5f0dc', 0.6, 30);
    GH.ring = new THREE.Mesh(new THREE.RingGeometry(R_M - 2.4 * PX, R_M, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f5f0dc', transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
    GH.ring.renderOrder = 9; pool.group.add(GH.ring);
    GH.inL = makeSpriteLabel(0.05, '#f5c369', 'rgba(10,30,18,.65)'); GH.outL = makeSpriteLabel(0.05, '#f5c369', 'rgba(10,30,18,.65)');
    GH.markL = makeSpriteLabel(0.05, '#f5c369', 'rgba(10,30,18,.65)');
    GH.markDot = new THREE.Mesh(new THREE.CircleGeometry(5 * PX, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f5c369', toneMapped: false })); GH.markDot.renderOrder = 9;
    [GH.inL, GH.outL, GH.markL, GH.markDot].forEach(o => pool.group.add(o));
  }
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
  function dashLine(im, x1, y1, x2, y2) {
    const L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.5) return;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, yaw = -Math.atan2(uy, ux);
    _q.setFromAxisAngle(_up, yaw);
    for (let s = 0; s < L && im.count < im.instanceMatrix.count; s += 14) {      // [7, 7] dashes
      const e = Math.min(L, s + 7), mx = x1 + ux * (s + e) / 2, my = y1 + uy * (s + e) / 2;
      _p.set(px2x(mx), FELT_Y + 0.0018, py2z(my)); _s.set((e - s) * PX, 1, 3 * PX);
      _m4.compose(_p, _q, _s); im.setMatrixAt(im.count++, _m4);
    }
  }
  function drawGhost() {
    [GH.cream, GH.amber, GH.pale].forEach(im => { im.count = 0; });
    GH.ring.visible = false; GH.inL.userData.set(''); GH.outL.userData.set('');
    ghost = null;
    const cue = cueBall();
    if (allStopped() && !cue.potted) {
      const d = aimDir, g = ghostPath(d); ghost = g ? Object.assign({ d: { x: d.x, y: d.y }, from: { x: cue.x, y: cue.y } }, g) : null;
      if (g) {
        const hx = cue.x + d.x * g.t, hy = cue.y + d.y * g.t;
        ghost.hx = hx; ghost.hy = hy;
        dashLine(GH.cream, cue.x, cue.y, hx, hy);
        if (g.kind === 'cushion') {
          const rd = g.surface === 'vertical' ? { x: -d.x, y: d.y } : { x: d.x, y: -d.y };
          dashLine(GH.cream, hx, hy, hx + rd.x * 130, hy + rd.y * 130);
          const ang = angleToSurface(d.x, d.y, g.surface);
          ghost.angle = ang; ghost.out = rd;
          GH.inL.userData.set('in ' + ang + '°'); GH.outL.userData.set('out ' + ang + '°');
          GH.inL.position.set(px2x(hx - d.x * 40), FELT_Y + 0.05, py2z(hy - d.y * 40));
          GH.outL.position.set(px2x(hx + rd.x * 150), FELT_Y + 0.05, py2z(hy + rd.y * 150));
        } else {
          const b = g.ball;
          const nx = (b.x - hx) / (2 * BALL_R), ny = (b.y - hy) / (2 * BALL_R);
          dashLine(GH.amber, b.x, b.y, b.x + nx * 74, b.y + ny * 74);
          const dot = d.x * nx + d.y * ny;
          const sx = d.x - dot * nx, sy = d.y - dot * ny, sl = Math.hypot(sx, sy);
          if (sl > 0.08) dashLine(GH.pale, hx, hy, hx + sx / sl * 58, hy + sy / sl * 58);
          ghost.n = { x: nx, y: ny }; ghost.tangent = sl > 0.08 ? { x: sx / sl, y: sy / sl } : null;
          GH.ring.visible = true; GH.ring.position.set(px2x(hx), FELT_Y + 0.0016, py2z(hy));
        }
      }
    }
    [GH.cream, GH.amber, GH.pale].forEach(im => { im.instanceMatrix.needsUpdate = true; });
    if (S.lastBounceMark) {
      const m = S.lastBounceMark; GH.markL.userData.set(m.angle + '° in = ' + m.angle + '° out');
      GH.markL.position.set(px2x(m.x + 12), FELT_Y + 0.07, py2z(m.y - 12)); GH.markDot.visible = true; GH.markDot.position.set(px2x(m.x), FELT_Y + 0.0017, py2z(m.y));
    } else { GH.markL.userData.set(''); GH.markDot.visible = false; }
  }

  function buildTable() {
    const g = pool.group = new THREE.Group(); root.add(g);
    const feltW = (TABLE.right - TABLE.left) * PX, feltD = (TABLE.bottom - TABLE.top) * PX;
    const feltTex = canvasTex(1024, 512, (c, w, h) => {
      c.fillStyle = '#2e7d4f'; c.fillRect(0, 0, w, h); const r = rng(3);
      for (let i = 0; i < 9000; i++) { c.fillStyle = 'rgba(' + (r() < 0.5 ? '255,255,255' : '0,0,0') + ',' + (0.02 + r() * 0.03) + ')'; c.fillRect(r() * w, r() * h, 2, 2); }
      // head string and the two spots (the cue ball's spot is the flat table's 250,250)
      const sx = px => (px - TABLE.left) / (TABLE.right - TABLE.left) * w, sy = py => (py - TABLE.top) / (TABLE.bottom - TABLE.top) * h;
      c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx(250), 0); c.lineTo(sx(250), h); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.4)'; [[250, 250], [570, 250]].forEach(([a, b]) => { c.beginPath(); c.arc(sx(a), sy(b), 5, 0, 7); c.fill(); });
    });
    const feltMat = std('#ffffff', 0.95, 0, { map: feltTex });
    const felt = new THREE.Mesh(new THREE.BoxGeometry(feltW + 0.12, 0.04, feltD + 0.12), [std('#2a6e46', 0.95), std('#2a6e46', 0.95), feltMat, std('#2a6e46', 0.95), std('#2a6e46', 0.95), std('#2a6e46', 0.95)]);
    felt.position.set(TC.x, FELT_Y - 0.02, TC.z);
    pool.felt = addInteractive(felt, { id: 'pool-felt', mouseOnly: true, onGrab: (h) => h === 'mouse' && beginDrawBack(), onRelease: (h) => h === 'mouse' && releaseDrawBack() });
    // cushions: green rubber noses, with gaps at the six pockets
    const cushMat = std('#2a7348', 0.85), railMat = std('#ffffff', 0.45, 0, { map: woodTex([0.4, 0.18, 0.08], 4, 31, 256, 256) });
    const cw = 0.05, ch = 0.04, gap = POCKET_R * PX * 1.15;
    const L = px2x(TABLE.left), Rr = px2x(TABLE.right), T = py2z(TABLE.top), B = py2z(TABLE.bottom);
    const seg = (x1, z1, x2, z2, nx, nz) => { const len = Math.hypot(x2 - x1, z2 - z1); const m = box(nx ? cw : len, ch, nz ? cw : len, cushMat, (x1 + x2) / 2 + nx * cw / 2, FELT_Y + ch / 2, (z1 + z2) / 2 + nz * cw / 2, g); return m; };
    seg(L + gap, T, -gap, T, 0, -1); seg(gap, T, Rr - gap, T, 0, -1);
    seg(L + gap, B, -gap, B, 0, 1); seg(gap, B, Rr - gap, B, 0, 1);
    seg(L, T + gap, L, B - gap, -1, 0); seg(Rr, T + gap, Rr, B - gap, 1, 0);
    // wooden rails with diamond sights
    const rw = 0.13, rh = 0.06, outW = feltW + 2 * (cw + rw), outD = feltD + 2 * (cw + rw);
    box(outW, rh, rw, railMat, TC.x, FELT_Y + rh / 2 - 0.01, T - cw - rw / 2, g); box(outW, rh, rw, railMat, TC.x, FELT_Y + rh / 2 - 0.01, B + cw + rw / 2, g);
    box(rw, rh, feltD + 2 * cw, railMat, L - cw - rw / 2, FELT_Y + rh / 2 - 0.01, TC.z, g); box(rw, rh, feltD + 2 * cw, railMat, Rr + cw + rw / 2, FELT_Y + rh / 2 - 0.01, TC.z, g);
    const pearl = std('#f3ecd8', 0.3);
    for (let i = 1; i < 8; i++) { if (i === 4) continue; const x = L + feltW * i / 8; [T - cw - rw / 2, B + cw + rw / 2].forEach(z => { const dmd = new THREE.Mesh(new THREE.CircleGeometry(0.009, 4).rotateX(-Math.PI / 2), pearl); dmd.position.set(x, FELT_Y + rh - 0.009, z); g.add(dmd); }); }
    for (let i = 1; i < 4; i++) { const z = T + feltD * i / 4; [L - cw - rw / 2, Rr + cw + rw / 2].forEach(x => { const dmd = new THREE.Mesh(new THREE.CircleGeometry(0.009, 4).rotateX(-Math.PI / 2), pearl); dmd.position.set(x, FELT_Y + rh - 0.009, z); g.add(dmd); }); }
    // pockets: black holes through felt, cushion and rail, with leather cups
    const hole = new THREE.MeshBasicMaterial({ color: '#07090b' }), leather = std('#2a1a10', 0.6);
    for (const p of POCKETS) {
      const x = px2x(p.x), z = py2z(p.y), r = POCKET_R * PX;
      const h1 = new THREE.Mesh(new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2), hole); h1.position.set(x, FELT_Y + 0.0012, z); g.add(h1);
      const h2 = new THREE.Mesh(new THREE.CircleGeometry(r * 1.05, 28).rotateX(-Math.PI / 2), hole); h2.position.set(x, FELT_Y + rh - 0.0085, z); g.add(h2);
      cyl(r * 1.2, r * 0.8, 0.12, leather, x, FELT_Y - 0.09, z, g, 16);
    }
    // the body, apron and legs
    const body = std('#ffffff', 0.5, 0, { map: woodTex([0.36, 0.16, 0.07], 5, 44, 256, 256) });
    box(outW - 0.04, 0.22, outD - 0.04, body, TC.x, FELT_Y - 0.15, TC.z, g);
    [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]].forEach(([sx, sz]) => { const leg = box(0.14, FELT_Y - 0.26, 0.14, body, TC.x + sx * (outW / 2 - 0.15), (FELT_Y - 0.26) / 2, TC.z + sz * (outD / 2 - 0.15), g); if (sx === 0) leg.visible = false; });
    // the ball-return tray on the south apron
    box(1.45, 0.05, 0.12, std('#2a1a10', 0.6), -0.13, FELT_Y - 0.21 - R_M, B + 0.23, g);
    buildGhost(); buildCue(); buildPoolPanel();
    rack('flat');
  }

  /* ---------------- the cue ---------------- */
  const cue = { group: null, holder: null, stand: null, prevTip: null, insideBall: false, draw: null, anim: null, tip: V3(0, 0, 0), axis: V3(0, 0, -1), aimHint: false };
  function buildCue() {
    const g = cue.group = new THREE.Group();
    const len = CUE_TIP + CUE_BUTT;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0105, len * 0.62, 16).rotateX(Math.PI / 2), std('#e8c98f', 0.45));
    shaft.position.z = -CUE_TIP + len * 0.31; g.add(shaft);
    const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0145, len * 0.38, 16).rotateX(Math.PI / 2), std('#3b1d0e', 0.35, 0.1));
    butt.position.z = CUE_BUTT - len * 0.19; g.add(butt);
    const wrapM = new THREE.Mesh(new THREE.CylinderGeometry(0.0128, 0.0135, 0.25, 16).rotateX(Math.PI / 2), std('#141414', 0.8)); wrapM.position.z = 0.02; g.add(wrapM);
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0066, 0.0066, 0.022, 14).rotateX(Math.PI / 2), std('#f4f1e6', 0.3)); ferrule.position.z = -CUE_TIP + 0.016; g.add(ferrule);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0064, 0.0066, 0.008, 14).rotateX(Math.PI / 2), std('#3a6fd8', 0.9)); tip.position.z = -CUE_TIP + 0.002; g.add(tip);
    root.add(g);
    // the floor stand the cue rests in, at the south-west corner of the table
    const st = new THREE.Group();
    const wood = std('#3b2414', 0.55);
    box(0.36, 0.04, 0.22, wood, 0, 0.02, 0, st); box(0.04, 1.2, 0.04, wood, -0.13, 0.6, 0, st); box(0.04, 1.2, 0.04, wood, 0.13, 0.6, 0, st);
    box(0.3, 0.04, 0.06, wood, 0, 1.15, 0, st);
    const lab = makeLabel('THE CUE', '#7be3a6', 0.07, 'rgba(20,12,6,0.85)'); lab.position.set(0, 1.32, 0.03); st.add(lab);
    // a fat invisible grab volume so the laser finds it easily
    const vol = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 0.4), new THREE.MeshBasicMaterial({ visible: false })); vol.position.y = 0.8; st.add(vol);
    st.position.set(px2x(TABLE.left) - 0.55, 0, py2z(TABLE.bottom) + 0.55); st.rotation.y = Math.PI / 4;
    cue.stand = addInteractive(st, { id: 'cue-stand', onPress: (h) => takeCue(h) });
    placeCueOnStand();
  }
  function placeCueOnStand() {
    const st = cue.stand.root; st.updateMatrixWorld(true);
    const base = V3(0, 0.08, 0.0).applyMatrix4(st.matrixWorld), top = V3(0, 1.15, 0.0).applyMatrix4(st.matrixWorld);
    const axis = top.clone().sub(base).normalize();        // tip up
    cue.group.position.copy(base).addScaledVector(axis, CUE_BUTT);
    cue.group.quaternion.setFromUnitVectors(V3(0, 0, -1), axis);
    cue.group.visible = true;
  }
  function takeCue(h) {
    if (h === 'mouse') { S.lastEvent = 'On a desktop the cue is always in your hand: point at the felt, hold the mouse, let go.'; dirtyPanels(); return; }
    if (cue.holder === h) return putCueBack();
    cue.holder = h; cue.prevTip = null; cue.insideBall = false; Sfx.pick(); buzz(hands[h].el, 0.5, 40);
    setLaser(h, false);
    const other = h === 'right' ? 'left' : 'right'; if (cue.holder !== other) setLaser(other, true);
    S.lastEvent = 'The cue is in your ' + h + ' hand. Line it up behind the white ball and swing through it. Squeeze your ' + other + ' grip to use that hand as the bridge.';
    dirtyPanels();
  }
  function putCueBack() { if (cue.holder) setLaser(cue.holder, true); cue.holder = null; placeCueOnStand(); Sfx.pick(); dirtyPanels(); }
  function setLaser(h, on) {
    const el = hands[h] && hands[h].el; if (!el) return;
    try { el.setAttribute('raycaster', 'enabled', on); el.setAttribute('raycaster', 'showLine', on); const l = el.getObject3D('line'); if (l) l.visible = on; } catch (e) { /* not yet */ }
  }
  const _ballC = new THREE.Vector3();
  /* A swing is a sweep: did the tip pass into the cue ball between last frame and this one? */
  function cueSweep(prevTip, tip, axis, dt, who) {
    if (!prevTip || !allStopped()) return false;
    const c = cueBall(); if (c.potted) return false;
    _ballC.set(px2x(c.x), FELT_Y + R_M, py2z(c.y));
    const R = R_M + 0.007;
    const prevIn = prevTip.distanceTo(_ballC) < R;
    if (prevIn) { cue.insideBall = true; return false; }
    if (cue.insideBall) cue.insideBall = false;
    const d = tip.clone().sub(prevTip), f = prevTip.clone().sub(_ballC);
    const a = d.dot(d); if (a < 1e-10) return false;
    if (a > 0.35 * 0.35) return false;                     // a jump (teleport, turn, tracking glitch), not a swing
    const b = 2 * f.dot(d), cc = f.dot(f) - R * R, disc = b * b - 4 * a * cc;
    if (disc < 0) return false;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t < 0 || t > 1) return false;
    const v = d.clone().divideScalar(Math.max(dt, 1e-4));
    const axial = v.dot(axis);
    if (axial < 0.15) return false;                        // a brush, not a stroke
    const hx = axis.x, hz = axis.z, hl = Math.hypot(hx, hz);
    if (hl < 0.2) return false;                            // straight down onto the ball: no shot
    const power = clamp(axial * STRIKE_K / PX / 60, 0.6, MAX_POWER);
    shoot({ x: hx / hl, y: hz / hl }, power, { tipSpeed: axial, who });
    return true;
  }
  function shoot(d, power, info) {
    if (!allStopped()) return false;
    const c = cueBall();
    c.vx = d.x * power; c.vy = d.y * power;
    S.lastEvent = ''; S.lastBounceMark = null; S.shots++;
    S.lastStrike = Object.assign({ power: Math.round(power * 10) / 10, dir: { x: d.x, y: d.y }, deg: Math.round(((Math.atan2(d.y, d.x) * 180 / Math.PI) + 360) % 360 * 10) / 10 }, info || {});
    S.lastEvent = 'The cue ball is away at power ' + S.lastStrike.power + (info && info.tipSpeed ? ' (cue tip ' + info.tipSpeed.toFixed(2) + ' m/s)' : '') + '. Watch the arrows: speed is a direction as well as a size.';
    Sfx.strike(Math.min(1, power / MAX_POWER));
    if (cue.holder && hands[cue.holder]) buzz(hands[cue.holder].el, 0.4 + 0.6 * power / MAX_POWER, 60);
    dirtyPanels(); return true;
  }
  /* Desktop: hold the mouse to draw the cue back, let go and it really travels into the ball. */
  function beginDrawBack() { if (S.inVR || !allStopped() || cue.anim) return; cue.draw = { pull: 0 }; Sfx.unlock(); }
  function releaseDrawBack() {
    if (!cue.draw) return; const pull = cue.draw.pull; cue.draw = null;
    const speed = 0.35 + (pull / 0.3) * 2.6;              // m/s at the tip
    cue.anim = { speed, pull, travelled: 0 };
  }
  function desktopCuePose(dt) {
    // aim along aimDir, tip just behind the ball, tilted 5° down, pulled back by the draw
    const c = cueBall(); if (c.potted) { cue.group.visible = false; return null; }
    cue.group.visible = true;
    const tilt = 5 * Math.PI / 180;
    const axis = V3(aimDir.x * Math.cos(tilt), -Math.sin(tilt), aimDir.y * Math.cos(tilt)).normalize();
    _ballC.set(px2x(c.x), FELT_Y + R_M, py2z(c.y));
    let back = R_M + 0.025;
    if (cue.draw) { cue.draw.pull = Math.min(0.3, cue.draw.pull + dt * 0.3); back += cue.draw.pull; }
    if (cue.anim) { cue.anim.pull -= cue.anim.speed * dt; back += cue.anim.pull; if (cue.anim.pull < -0.06) cue.anim = null; }
    const tip = _ballC.clone().addScaledVector(axis, -back);
    cue.group.position.copy(tip).addScaledVector(axis, -CUE_TIP);
    cue.group.quaternion.setFromUnitVectors(V3(0, 0, -1), axis);
    return { tip, axis };
  }
  function buildPoolPanel() {
    const p = new Panel('pool', 2.5, 1.25, 1300, 650, (c, P) => {
      c.fillStyle = COL.mint; c.font = '700 50px ' + FONT; c.fillText('THE POOL TABLE', 40, 74);
      c.fillStyle = COL.amber; c.font = '700 40px ' + FONT;
      c.fillText('Shots ' + S.shots + '     Potted ' + (S.potted.length ? S.potted.join(' · ') : '—'), 470, 72);
      c.fillStyle = COL.cream; c.font = '30px ' + FONT;
      let y = wrap(c, S.lastEvent || 'Everything is at rest. The ghost line shows where the shot goes.', 40, 134, 1220, 38, 4) + 6;
      c.fillStyle = COL.muted; c.font = '27px ' + FONT;
      if (S.lastHit) {
        const f = v => (Math.round(v * 1000) / 1000).toFixed(3);
        y = wrap(c, 'Last hit — momentum of the pair before: (' + f(S.lastHit.before.px) + ', ' + f(S.lastHit.before.py) + ')  after: (' + f(S.lastHit.after.px) + ', ' + f(S.lastHit.after.py) + ') in flat-table pixels per frame. Same before and after.', 40, y + 4, 1220, 34, 2);
      }
      if (S.lastStrike) y = wrap(c, 'Last stroke: ' + (S.lastStrike.tipSpeed ? 'cue tip ' + S.lastStrike.tipSpeed.toFixed(2) + ' m/s → ' : '') + 'power ' + S.lastStrike.power + ' of the flat table\'s ' + MAX_POWER + ', aimed at ' + S.lastStrike.deg + '°.', 40, y + 4, 1220, 34, 2);
      c.fillStyle = COL.muted; c.font = '24px ' + FONT;
      wrap(c, 'The same table as the flat Everyday Physics page: its pixels, its friction, its collision rule (equal balls swap the speed along the line of centres and keep the sideways part). 1 pixel = 2.6 mm.', 40, 512, 760, 30, 3);
      P.btn(c, 'rack-flat', 830, 478, 210, 66, 'Rack: 4 balls', S.rackKind === 'flat', COL.mint);
      P.btn(c, 'rack-full', 1055, 478, 210, 66, 'Rack: 15 balls', S.rackKind === 'full', COL.mint);
      P.btn(c, 'arrows', 830, 556, 210, 66, S.arrows ? 'Arrows: ON' : 'Arrows: OFF', S.arrows);
      P.btn(c, 'cue', 1055, 556, 210, 66, cue.holder ? 'Put cue back' : 'Cue on stand', !!cue.holder);
    }, { live: true });
    p.onButton = (id) => {
      if (id === 'rack-flat') rack('flat'); else if (id === 'rack-full') rack('full');
      else if (id === 'arrows') { S.arrows = !S.arrows; syncBalls(); }
      else if (id === 'cue' && cue.holder) putCueBack();
    };
    p.group.position.set(TC.x, 2.55, TC.z - 1.55); p.group.rotation.x = 0.12;
  }
  function tickPool(dt, ms) {
    // the cue: in a hand (VR), or the desktop cue that follows your aim
    let pose = null, sweepDt = dt;
    if (cue.holder && hands[cue.holder]) {
      const h = hands[cue.holder], other = hands[cue.holder === 'right' ? 'left' : 'right'];
      const axis = h.dir.clone();
      if (other && other.grip) { const v = other.pos.clone().sub(h.pos); if (v.length() > 0.12) axis.copy(v.normalize()); }
      cue.group.position.copy(h.pos); cue.group.quaternion.setFromUnitVectors(V3(0, 0, -1), axis); cue.group.visible = true;
      pose = { tip: h.pos.clone().addScaledVector(axis, CUE_TIP), axis };
      sweepDt = h.dt;
      // aim from the cue whenever its tip is near the white ball
      const c = cueBall();
      if (!c.potted) {
        const bx = px2x(c.x), bz = py2z(c.y), dx = bx - pose.tip.x, dz = bz - pose.tip.z, hl = Math.hypot(axis.x, axis.z);
        if (Math.hypot(dx, dz) < 0.5 && Math.abs(pose.tip.y - FELT_Y) < 0.3 && hl > 0.2 && (dx * axis.x + dz * axis.z) > -0.02) aimDir = { x: axis.x / hl, y: axis.z / hl };
      }
    } else if (!S.inVR) {
      // desktop: the mouse on the felt sets the aim, like the flat table's pointer
      if (hands.mouse.inside && !cue.draw && !cue.anim && allStopped()) {
        const r = hands.mouse.ray; if (r && Math.abs(r.dir.y) > 1e-4) {
          const t = (FELT_Y - r.origin.y) / r.dir.y;
          if (t > 0) {
            const px = x2px(r.origin.x + r.dir.x * t), py = z2py(r.origin.z + r.dir.z * t), c = cueBall();
            if (px > TABLE.left - 40 && px < TABLE.right + 40 && py > TABLE.top - 40 && py < TABLE.bottom + 40 && Math.hypot(px - c.x, py - c.y) > 3) { const L = Math.hypot(px - c.x, py - c.y); aimDir = { x: (px - c.x) / L, y: (py - c.y) / L }; }
          }
        }
      }
      if (allStopped() || cue.anim) pose = desktopCuePose(dt); else cue.group.visible = false;
    } else if (!cue.holder) placeCueOnStand();
    if (pose) {
      if (cue.prevTip) cueSweep(cue.prevTip, pose.tip, pose.axis, sweepDt, cue.holder || 'desktop');
      cue.prevTip = pose.tip.clone(); cue.tip.copy(pose.tip); cue.axis.copy(pose.axis);
    } else cue.prevTip = null;
    // the table: fixed 60 Hz frames, exactly as the flat page counts them
    if (!allStopped()) {
      const run = consumeSteps(poolAcc + Math.min(ms, MAX_FRAME_MS), STEP_MS, MAX_STEPS);
      poolAcc = run.acc;
      for (let i = 0; i < run.steps; i++) stepPool();
    } else poolAcc = 0;
    syncBalls(); drawGhost();
  }

  /* ================================================================
     PAPER PLANES — fold, throw, glide
     ================================================================ */
  /* Lift coefficient at the trim the fold flies at, and glide ratio (metres forward per metre of
     height). These are this hall's estimates for folded paper, stated on the bench; the wing area
     and paper weight come from phys.js (FLIGHT_PLANES, FLIGHT_PAPERS) through wingLoading(). */
  const AERO = { dart: { CL: 0.35, LD: 4.5 }, glider: { CL: 0.7, LD: 7 }, stunt: { CL: 0.95, LD: 4 } };
  const RHO = 1.2;
  const FLIGHT_CHARACTER = {
    floaty: 'Low loading: slow and floaty. It can fly slowly without stalling, so it stays up a long time.',
    steady: 'The steady middle: loaded enough to hold a line, light enough to arrive gently.',
    fast: 'High loading: fast and demanding. It has to keep its speed up to keep flying, and arrives hot.'
  };
  const PAPER_LOOK = { letter: '#f7f5ee', a4: '#eef3fb', cardstock: '#e8c98f' };
  const PL = { fold: 'glider', paper: 'letter', bench: {}, flights: [], log: [], held: null, desktopHold: null, maxFlights: 8 };
  function planeInfo(fold, paper) {
    const w = wingLoading(fold, paper); if (!w.ok) return w;
    const m = w.grams / 1000, Sa = w.areaDm2 / 100, a = AERO[fold];
    const vTrim = Math.sqrt(2 * m * GRAVITY / (RHO * Sa * a.CL));
    return Object.assign({}, w, { m, S: Sa, CL: a.CL, LD: a.LD, vTrim: Math.round(vTrim * 100) / 100 });
  }
  function planeGeometry(fold) {
    // folded-paper shapes, nose toward -Z, about real size for one sheet
    const tri = [];
    const T = (a, b, c) => tri.push(...a, ...b, ...c);
    if (fold === 'dart') {
      const n = [0, 0, -0.14], tl = [-0.085, 0.012, 0.13], tr = [0.085, 0.012, 0.13], k = [0, -0.03, 0.13], kc = [0, 0, 0.13];
      T(n, kc, tl); T(n, tr, kc); T(n, k, kc); T(n, kc, k);
    } else if (fold === 'glider') {
      const n = [0, 0, -0.1], wl = [-0.14, 0.015, 0.04], wr = [0.14, 0.015, 0.04], tl = [-0.12, 0.015, 0.1], tr = [0.12, 0.015, 0.1], tc = [0, 0, 0.11], k = [0, -0.025, 0.08];
      T(n, tc, wl); T(wl, tc, tl); T(n, wr, tc); T(wr, tr, tc); T(n, k, tc);
    } else {
      const n = [0, 0, -0.12], wl = [-0.1, 0.01, 0.1], wr = [0.1, 0.01, 0.1], fl = [-0.1, 0.03, 0.12], fr = [0.1, 0.03, 0.12], tc = [0, 0, 0.1], k = [0, -0.03, 0.1];
      T(n, tc, wl); T(n, wr, tc); T(wl, tc, fl); T(tc, wr, fr); T(n, k, tc);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); g.computeVertexNormals(); return g;
  }
  const FOLD_COLOR = { dart: '#ff5a4a', glider: '#2f8cff', stunt: '#ffa31a' };
  function makePlaneMesh(fold, paper) {
    const m = new THREE.Mesh(planeGeometry(fold), std(PAPER_LOOK[paper], 0.8, 0, { side: THREE.DoubleSide, emissive: '#302a20' }));
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 1), new THREE.LineBasicMaterial({ color: FOLD_COLOR[fold], toneMapped: false })); m.add(edges);
    // a fold-coloured stripe down each wing, so you can follow it across the hall
    const st = new THREE.Mesh(planeGeometry(fold), new THREE.MeshBasicMaterial({ color: FOLD_COLOR[fold], side: THREE.DoubleSide, toneMapped: false }));
    st.scale.set(0.45, 1, 0.75); st.position.set(0, 0.003, 0.02); m.add(st);
    m.scale.setScalar(1.35);                                  // a big sheet: easy to see in the air
    return m;
  }
  const BENCH = { x: -8.45, z0: DECK.z0 + 1.0, top: DECK.h + 0.85 };
  function buildPlanes() {
    const wood = std('#ffffff', 0.6, 0, { map: woodTex([0.48, 0.3, 0.16], 4, 61, 256, 256) });
    box(0.7, 0.06, 3.0, wood, BENCH.x, BENCH.top - 0.03, BENCH.z0 + 1.5, root);
    [[-0.3, 0.1], [0.3, 0.1], [-0.3, 2.9], [0.3, 2.9]].forEach(([dx, dz]) => box(0.05, 0.82, 0.05, wood, BENCH.x + dx, DECK.h + 0.41, BENCH.z0 + dz, root));
    ['dart', 'glider', 'stunt'].forEach((fold, i) => {
      const grp = new THREE.Group();
      const vol = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.5), new THREE.MeshBasicMaterial({ visible: false })); grp.add(vol);
      grp.position.set(BENCH.x + 0.05, BENCH.top + 0.06, BENCH.z0 + 0.55 + i * 0.95); grp.rotation.y = Math.PI / 2 + 0.3;
      const lab = makeLabel(FLIGHT_PLANES[fold].name, '#7ec8ff', 0.055, 'rgba(20,12,6,0.85)'); lab.position.set(0, 0.2, 0); lab.rotation.y = 0; grp.add(lab);
      PL.bench[fold] = { grp, mesh: null, ia: addInteractive(grp, { id: 'plane-' + fold, onGrab: (h) => grabPlane(h, fold), onRelease: (h) => releasePlane(h) }) };
    });
    refreshBenchPlanes();
    const p = new Panel('planes', 1.9, 1.35, 1140, 810, (c, P) => {
      c.fillStyle = COL.sky; c.font = '700 48px ' + FONT; c.fillText('PAPER PLANES', 36, 70);
      c.fillStyle = COL.muted; c.font = '26px ' + FONT; c.fillText('Pick a fold and a paper, then grab a plane and throw it.', 36, 112);
      ['dart', 'glider', 'stunt'].forEach((f, i) => P.btn(c, 'fold-' + f, 36 + i * 290, 136, 270, 64, FLIGHT_PLANES[f].name, PL.fold === f, COL.sky));
      [['letter', 'Letter paper'], ['a4', 'A4 paper'], ['cardstock', 'Cardstock']].forEach(([k, l], i) => P.btn(c, 'paper-' + k, 36 + i * 290, 214, 270, 64, l, PL.paper === k, COL.sky));
      const w = planeInfo(PL.fold, PL.paper);
      c.fillStyle = COL.amber; c.font = '700 34px ' + FONT;
      c.fillText('Wing loading ' + w.loading + ' g/dm² — ' + w.character, 36, 330);
      c.fillStyle = COL.cream; c.font = '27px ' + FONT;
      let y = wrap(c, w.paper + ' at about ' + w.grams + ' g over ' + w.plane + '\'s estimated ' + w.areaDm2 + ' dm² of wing. ' + FLIGHT_CHARACTER[w.band] + ' It glides level at about ' + w.vTrim + ' m/s, where its lift equals its weight.', 36, 372, 1070, 34, 4);
      c.fillStyle = COL.muted; c.font = '23px ' + FONT;
      y = wrap(c, 'This hall\'s estimates for the fold: lift coefficient ' + w.CL + ', glide ratio ' + w.LD + ' (it trades 1 m of height for about ' + w.LD + ' m forward). Throw harder than its glide speed and it climbs, slows, and swoops — or loops.', 36, y + 4, 1070, 30, 3);
      c.fillStyle = COL.amber; c.font = '700 28px ' + FONT; c.fillText('Last throws', 36, y + 30);
      c.font = '26px ' + FONT; c.fillStyle = COL.cream;
      let yy = y + 66;
      for (const f of PL.log.slice(-3).reverse()) { c.fillText(f.text, 36, yy); yy += 34; }
      if (!PL.log.length) { c.fillStyle = COL.muted; c.fillText('None yet — the flags on the runway will mark where they land.', 36, yy); }
      P.btn(c, 'clear', 830, 700, 270, 64, 'Clear runway', false);
    }, { live: true });
    p.onButton = (id) => {
      if (id.startsWith('fold-')) PL.fold = id.slice(5);
      else if (id.startsWith('paper-')) { PL.paper = id.slice(6); refreshBenchPlanes(); }
      else if (id === 'clear') clearRunway();
    };
    p.group.position.set(HALL.x0 + 0.06, DECK.h + 1.75, (DECK.z0 + DECK.z1) / 2); p.group.rotation.y = Math.PI / 2;
    // the runway: a metre scale on the floor, from the throwing line northward
    const lineMat = new THREE.MeshBasicMaterial({ color: '#ffd166', toneMapped: false, transparent: true, opacity: 0.8 });
    for (let m = 1; m <= 16; m++) {
      const z = DECK.z0 - m;
      box(m % 5 === 0 ? 3.0 : 1.2, 0.004, 0.03, lineMat, -6.8, 0.002, z, root);
      if (m % 2 === 0) { const l = makeLabel(m + ' m', '#ffd166', 0.22); l.rotation.x = -Math.PI / 2; l.position.set(-4.9, 0.005, z); root.add(l); }
    }
    PL.trail = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 0.85 }), 1200);
    PL.trail.count = 0; PL.trail.frustumCulled = false; root.add(PL.trail); PL.trailN = 0;
  }
  function refreshBenchPlanes() {
    for (const fold in PL.bench) {
      const b = PL.bench[fold];
      if (b.mesh) b.grp.remove(b.mesh);
      b.mesh = makePlaneMesh(fold, PL.paper); b.grp.add(b.mesh);
      b.mesh.visible = !(PL.held && PL.held.fold === fold);
    }
  }
  function grabPlane(h, fold) {
    if (PL.held) return;
    PL.fold = fold; Sfx.pick();
    const mesh = makePlaneMesh(fold, PL.paper); root.add(mesh);
    PL.held = { hand: h, fold, paper: PL.paper, mesh };
    PL.bench[fold].mesh.visible = false;
    if (h === 'mouse') PL.desktopHold = { t: 0, charging: false };
    else buzz(hands[h].el, 0.3, 30);
    dirtyPanels();
  }
  function releasePlane(h) {
    if (!PL.held || PL.held.hand !== h) return;
    if (h === 'mouse') { if (!PL.desktopHold.charging) { PL.desktopHold.armed = true; return; } }   // first click picks it up; the next hold-and-release throws
    const v = h === 'mouse' ? desktopThrowVelocity() : handVelocity(hands[h]);
    const pos = PL.held.mesh.position.clone();
    throwPlane(pos, v);
  }
  function desktopThrowVelocity() {
    const hold = Math.min(1.4, PL.desktopHold.t), speed = 2 + hold / 1.4 * 6.5;
    const dir = hands.mouse.ray ? hands.mouse.ray.dir.clone() : V3(0, 0, -1);
    return dir.multiplyScalar(speed);
  }
  function throwPlane(pos, v) {
    const held = PL.held; if (!held) return null;
    PL.held = null; PL.desktopHold = null; PL.bench[held.fold].mesh.visible = true;
    const speed = v.length();
    if (speed < 0.6) { root.remove(held.mesh); dirtyPanels(); return null; }   // just let go: it goes back on the bench
    const info = planeInfo(held.fold, held.paper);
    const hz = Math.hypot(v.x, v.z);
    const heading = hz > 0.05 ? V3(v.x / hz, 0, v.z / hz) : V3(0, 0, -1);
    const f = { mesh: held.mesh, fold: held.fold, paper: held.paper, info, pos: pos.clone(), start: pos.clone(), heading, V: speed, V0: speed, gamma: Math.atan2(v.y, hz), t: 0, landed: false, maxH: pos.y, trailT: 0, wall: false };
    PL.flights.push(f); Sfx.whoosh(Math.min(1, speed / 8));
    while (PL.flights.length > PL.maxFlights) { const o = PL.flights.shift(); root.remove(o.mesh); if (o.flag) root.remove(o.flag); }
    orientPlane(f); dirtyPanels();
    return f;
  }
  function orientPlane(f) {
    f.mesh.position.copy(f.pos);
    f.mesh.rotation.set(0, 0, 0, 'YXZ'); f.mesh.rotation.order = 'YXZ';
    f.mesh.rotation.y = Math.atan2(-f.heading.x, -f.heading.z); f.mesh.rotation.x = f.gamma;
  }
  /* The glider's longitudinal model: dV/dt = −D/m − g sinγ,  dγ/dt = (L/m − g cosγ)/V,
     with L = ½ρV²·S·CL (so L = weight exactly at the trim speed) and D = L ÷ glide ratio. */
  function stepPlane(f, dt) {
    const i = f.info, g = GRAVITY;
    if (f.wall) { f.pos.y -= 1.6 * dt; f.gamma = -1.2; if (f.pos.y <= 0.005) land(f); return; }
    const V = Math.max(0.25, f.V);
    const L = 0.5 * RHO * V * V * i.S * i.CL, D = L / i.LD;
    f.V = Math.max(0.05, f.V + (-D / i.m - g * Math.sin(f.gamma)) * dt);
    f.gamma += ((L / i.m - g * Math.cos(f.gamma)) / V) * dt;
    const c = Math.cos(f.gamma), s = Math.sin(f.gamma);
    f.pos.x += f.heading.x * V * c * dt; f.pos.z += f.heading.z * V * c * dt; f.pos.y += V * s * dt;
    f.t += dt; f.maxH = Math.max(f.maxH, f.pos.y);
    const floorY = inDeck(f.pos.x, f.pos.z) ? DECK.h : 0;
    if (f.pos.y <= floorY + 0.005) { f.pos.y = floorY + 0.005; land(f); return; }
    if (f.pos.y > HALL.h - 0.1) { f.pos.y = HALL.h - 0.1; f.gamma = -0.3; f.V *= 0.5; }
    const outside = f.pos.z < HALL.z0 && f.pos.x > DOORS.x0 && f.pos.x < DOORS.x1 && f.pos.y < DOORS.h;
    if (!outside && (f.pos.x < HALL.x0 + 0.05 || f.pos.x > HALL.x1 - 0.05 || f.pos.z > HALL.z1 - 0.05 || (f.pos.z < HALL.z0 + 0.05 && !(f.pos.x > DOORS.x0 && f.pos.x < DOORS.x1 && f.pos.y < DOORS.h)))) {
      f.pos.x = clamp(f.pos.x, HALL.x0 + 0.06, HALL.x1 - 0.06); f.pos.z = clamp(f.pos.z, HALL.z0 + 0.06, HALL.z1 - 0.06); f.wall = true; Sfx.land();
    }
    if (f.pos.z < HALL.z0 - 90) land(f);
  }
  function land(f) {
    f.landed = true; f.gamma = 0; orientPlane(f); f.mesh.rotation.z = 0.15;
    const dist = Math.hypot(f.pos.x - f.start.x, f.pos.z - f.start.z);
    f.dist = Math.round(dist * 10) / 10; f.time = Math.round(f.t * 10) / 10;
    const flag = new THREE.Group();
    cyl(0.006, 0.006, 0.5, std('#ddd', 0.4, 0.6), 0, 0.25, 0, flag, 6);
    const lab = makeSpriteLabel(0.12, '#ffd166', 'rgba(20,12,6,.8)'); lab.position.y = 0.6; lab.userData.set(f.dist + ' m'); flag.add(lab);
    flag.position.set(f.pos.x, f.pos.y, f.pos.z); root.add(flag); f.flag = flag;
    const w = f.info;
    PL.log.push({ fold: f.fold, paper: f.paper, dist: f.dist, time: f.time, text: w.plane + ' on ' + w.paper.replace(' copy paper', '') + ': ' + f.dist + ' m in ' + f.time + ' s' + (f.wall ? ' (hit the wall)' : '') });
    if (PL.log.length > 20) PL.log.shift();
    Sfx.land(); dirtyPanels();
  }
  function clearRunway() { for (const f of PL.flights) { root.remove(f.mesh); if (f.flag) root.remove(f.flag); } PL.flights = []; PL.trail.count = 0; PL.trailN = 0; PL.trail.instanceMatrix.needsUpdate = true; }
  function tickPlanes(dt) {
    if (PL.held) {
      const h = hands[PL.held.hand], m = PL.held.mesh;
      if (PL.held.hand === 'mouse') {
        const r = hands.mouse.camRay; m.position.copy(r.origin).addScaledVector(r.dir, 0.45).add(V3(0, -0.12, 0));
        m.quaternion.setFromUnitVectors(V3(0, 0, -1), r.dir);
        if (PL.desktopHold.charging) { PL.desktopHold.t += dt; m.position.addScaledVector(r.dir, -Math.min(0.12, PL.desktopHold.t * 0.1)); }
      } else { m.position.copy(h.pos).addScaledVector(h.dir, 0.06); m.quaternion.setFromUnitVectors(V3(0, 0, -1), h.dir); }
    }
    const sub = 4;
    for (const f of PL.flights) {
      if (f.landed) continue;
      for (let i = 0; i < sub && !f.landed; i++) stepPlane(f, dt / sub);
      if (!f.landed) orientPlane(f);
      f.trailT += dt;
      if (f.trailT > 0.03) { f.trailT = 0; _m4.makeTranslation(f.pos.x, f.pos.y, f.pos.z); PL.trail.setMatrixAt(PL.trailN % 1200, _m4); PL.trail.setColorAt(PL.trailN % 1200, new THREE.Color(FOLD_COLOR[f.fold])); if (PL.trail.instanceColor) PL.trail.instanceColor.needsUpdate = true; PL.trailN++; PL.trail.count = Math.min(1200, PL.trailN); PL.trail.instanceMatrix.needsUpdate = true; }
    }
  }
  const inDeck = (x, z) => x > DECK.x0 && x < DECK.x1 && z > DECK.z0 && z < DECK.z1;

  /* ================================================================
     PENDULUMS — pull back, let go
     ================================================================ */
  const PEN_LENGTHS = [0.5, 1, 2, 3];
  const PEN_BOBS = [{ kg: 0.1, r: 0.06, color: '#c99a5b', name: 'wood' }, { kg: 0.5, r: 0.085, color: '#e0b84e', name: 'brass' }, { kg: 2, r: 0.12, color: '#aab3bd', name: 'steel' }];
  const PEN_REST_Y = 1.05, PEN_MAX_DEG = 70;
  const pens = [];
  function buildPendulums() {
    const steel = std('#3c3f45', 0.45, 0.7), base = std('#2b2b2b', 0.6, 0.4);
    const X = 6.6, Zs = [-5.6, -3.6];
    // the gantry: two masts per pendulum and a top beam
    box(0.12, 0.12, 3.4, steel, X + 0.45, 4.45, -4.6, root);
    Zs.forEach(z => { box(0.1, 4.45, 0.1, steel, X + 0.45, 2.225, z - 0.75, root); box(0.1, 4.45, 0.1, steel, X + 0.45, 2.225, z + 0.75, root); box(0.9, 0.06, 1.8, base, X + 0.2, 0.03, z, root); });
    Zs.forEach((z, i) => {
      const P = { i, L: 1, bob: 1, piv: V3(X, PEN_REST_Y + 1, z), theta0: 0, az: 0, t: 0, swinging: false, held: null, crossings: [], measured: null, swings: 0, prevTh: 0, angleDeg: 0 };
      // carriage: slides up and down the rail so the bob always hangs at hand height
      P.carriage = new THREE.Group(); root.add(P.carriage);
      box(0.12, 0.14, 1.6, steel, 0.45, 0, 0, P.carriage); box(0.5, 0.05, 0.08, steel, 0.22, 0, 0, P.carriage);
      const hook = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), std('#e0b552', 0.3, 0.8)); P.carriage.add(hook);
      P.string = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 6).translate(0, -0.5, 0), std('#f2efe6', 0.8)); root.add(P.string);
      P.bobGrp = new THREE.Group();
      P.bobMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), std('#ffffff', 0.3, 0.6)); P.bobGrp.add(P.bobMesh);
      const vol = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); P.bobGrp.add(vol);
      P.angleLabel = makeSpriteLabel(0.11, '#ffc25c', 'rgba(20,12,6,.85)'); P.angleLabel.position.y = 0.24; P.bobGrp.add(P.angleLabel);
      P.ia = addInteractive(P.bobGrp, { id: 'pendulum-bob-' + i, onGrab: (h, hit) => grabBob(P, h, hit), onDrag: (h, pt) => dragBob(P, pt), onRelease: () => releaseBob(P) });
      // a glowing ring under the bob that flashes each time it passes the bottom
      P.ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffc25c', transparent: true, opacity: 0.25, toneMapped: false, depthWrite: false }));
      P.ring.position.set(X, 0.006, z); root.add(P.ring);
      const tag = makeLabel(i === 0 ? 'A' : 'B', '#ffc25c', 0.26, 'rgba(20,12,6,0.85)'); tag.position.set(X + 0.38, 4.2, z); tag.rotation.y = -Math.PI / 2; root.add(tag);
      pens.push(P); setPen(P);
    });
    const p = new Panel('pendulums', 2.2, 1.4, 1250, 795, (c, Pn) => {
      c.fillStyle = COL.amber; c.font = '700 48px ' + FONT; c.fillText('PENDULUMS', 36, 68);
      c.fillStyle = COL.muted; c.font = '26px ' + FONT; c.fillText('Grab a bob, pull it back, let go. Only the string\'s length sets the beat.', 330, 66);
      pens.forEach((P, k) => {
        const x0 = 36 + k * 600, y0 = 100;
        c.fillStyle = COL.amber; c.font = '700 38px ' + FONT; c.fillText('Pendulum ' + (k === 0 ? 'A' : 'B'), x0, y0 + 36);
        c.fillStyle = COL.cream; c.font = '25px ' + FONT; c.fillText('String', x0, y0 + 86);
        PEN_LENGTHS.forEach((L, j) => Pn.btn(c, 'len-' + k + '-' + L, x0 + 100 + j * 108, y0 + 52, 98, 54, L + ' m', P.L === L));
        c.fillText('Bob', x0, y0 + 152);
        PEN_BOBS.forEach((b, j) => Pn.btn(c, 'bob-' + k + '-' + j, x0 + 100 + j * 144, y0 + 118, 134, 54, b.kg + ' kg', P.bob === j));
        const ang = P.swinging ? P.theta0Deg : (P.held ? P.angleDeg : 20);
        const info = pendulumPeriod(P.L, Math.round(ang));
        c.fillStyle = COL.amber; c.font = '700 33px ' + FONT;
        c.fillText('Period ' + info.period + ' s', x0, y0 + 236);
        c.fillStyle = COL.cream; c.font = '25px ' + FONT;
        let y = wrap(c, 'T = 2 × π × √(' + P.L + ' ÷ 9.8) = ' + info.smallPeriod + ' s' + (info.factor > 1.005 ? ', and a ' + Math.round(ang) + '° swing stretches it to ' + info.period + ' s.' : ' for a small swing.'), x0, y0 + 276, 560, 32, 3);
        c.fillStyle = COL.mint; c.font = '700 28px ' + FONT;
        c.fillText(P.held ? 'Pulled back ' + Math.round(P.angleDeg) + '° — let go!' : P.swinging ? 'Swinging ' + Math.round(P.theta0Deg) + '° · swings ' + P.swings + (P.measured ? ' · stopwatch ' + P.measured.toFixed(2) + ' s' : '') : 'At rest', x0, y + 10);
        c.fillStyle = COL.muted; c.font = '23px ' + FONT;
        wrap(c, 'The ' + PEN_BOBS[P.bob].name + ' bob weighs ' + PEN_BOBS[P.bob].kg + ' kg — and the period does not care.', x0, y + 50, 560, 30, 2);
      });
      Pn.btn(c, 'race', 36, 700, 560, 66, 'Race: pull both to 20° and let go together', false, COL.mint);
      Pn.btn(c, 'stop', 636, 700, 280, 66, 'Stop both', false);
    }, { live: true });
    p.onButton = (id) => {
      const parts = id.split('-');
      if (parts[0] === 'len') { const P = pens[+parts[1]]; P.L = +parts[2]; stopPen(P); setPen(P); }
      else if (parts[0] === 'bob') { const P = pens[+parts[1]]; P.bob = +parts[2]; setPen(P); }
      else if (id === 'race') pens.forEach(P => startSwing(P, 20, 0));
      else if (id === 'stop') pens.forEach(stopPen);
    };
    p.group.position.set(5.2, 1.8, -7.0); faceToward(p.group, 3.2, -3.6);
  }
  function setPen(P) {
    P.piv.y = PEN_REST_Y + P.L;
    P.carriage.position.copy(P.piv);
    const b = PEN_BOBS[P.bob]; P.bobMesh.scale.setScalar(b.r); P.bobMesh.material.color.set(b.color);
    placePen(P, P.swinging ? currentTheta(P) : (P.held ? null : 0));
    dirtyPanels();
  }
  function stopPen(P) { P.swinging = false; P.held = null; P.t = 0; P.crossings = []; P.measured = null; P.swings = 0; placePen(P, 0); dirtyPanels(); }
  function startSwing(P, deg, az) {
    P.held = null; P.theta0Deg = clamp(deg, 0, PEN_MAX_DEG); P.theta0 = P.theta0Deg * Math.PI / 180; P.az = az; P.t = 0;
    P.period = pendulumPeriod(P.L, Math.round(P.theta0Deg)).period;
    P.swinging = P.theta0Deg > 0.5; P.crossings = []; P.measured = null; P.swings = 0; P.prevTh = P.theta0;
    placePen(P, P.theta0); dirtyPanels();
  }
  /* The flat bench's swing, at real metres: θ(t) = θ0 · cos(2πt / T), T = pendulumPeriod(L, θ0). */
  function currentTheta(P) { return P.theta0 * Math.cos(2 * Math.PI * P.t / P.period); }
  function placePen(P, theta) {
    if (theta !== null) {
      const dir = V3(Math.sin(theta) * Math.sin(P.az), -Math.cos(theta), Math.sin(theta) * Math.cos(P.az));
      P.bobPos = P.piv.clone().addScaledVector(dir, P.L);
    }
    P.bobGrp.position.copy(P.bobPos);
    if (P.angleLabel) { const deg = Math.round(Math.acos(clamp((P.piv.y - P.bobPos.y) / P.L, -1, 1)) * 180 / Math.PI); P.angleLabel.userData.set(P.held || (P.swinging && deg > 1) ? deg + '°' : ''); }
    const d = P.bobPos.clone().sub(P.piv); const len = d.length();
    P.string.position.copy(P.piv); P.string.scale.set(1, len - PEN_BOBS[P.bob].r * 0.9, 1);
    P.string.quaternion.setFromUnitVectors(V3(0, -1, 0), d.normalize());
  }
  function grabBob(P, h) { P.swinging = false; P.held = h; Sfx.pick(); if (hands[h] && hands[h].el) buzz(hands[h].el, 0.3, 30); dirtyPanels(); }
  function dragBob(P, pt) {
    if (!P.held) return;
    const d = pt.clone().sub(P.piv); if (d.length() < 1e-3) return;
    d.normalize();
    let th = Math.acos(clamp(-d.y, -1, 1)); const az = Math.atan2(d.x, d.z);
    th = Math.min(th, PEN_MAX_DEG * Math.PI / 180);
    P.angleDeg = th * 180 / Math.PI; P.az = az;
    placePen(P, th);
  }
  function releaseBob(P) { if (!P.held) return; const h = P.held; P.held = null; startSwing(P, P.angleDeg || 0, P.az); if (hands[h] && hands[h].el) buzz(hands[h].el, 0.2, 20); }
  function tickPendulums(dt) {
    for (const P of pens) {
      if (!P.swinging) { P.ring.material.opacity = Math.max(0.25, P.ring.material.opacity - dt * 2); continue; }
      const prev = currentTheta(P); P.t += dt; const th = currentTheta(P);
      if ((prev > 0) !== (th > 0)) {                    // passing the bottom: the light ring flashes
        P.ring.material.opacity = 1; Sfx.tick();
        P.crossings.push(P.t); if (P.crossings.length > 3) P.crossings.shift();
        if (P.crossings.length === 3) P.measured = P.crossings[2] - P.crossings[0];
        P.swings = Math.floor(P.t / P.period);
      }
      P.ring.material.opacity = Math.max(0.25, P.ring.material.opacity - dt * 2);
      placePen(P, th);
    }
  }

  /* ================================================================
     THE SEESAW — load it with crates
     ================================================================ */
  const SEE = { x: 6.2, z: 1.6, pivotY: 0.55, step: 0.5, halfLen: 2.3, tilt: 0, vel: 0, crates: [], sides: { north: null, south: null }, state: null };
  const SEE_MAX = Math.asin((SEE.pivotY - 0.06) / SEE.halfLen);
  const CRATE_KG = [10, 20, 30, 40];
  function crateSize(kg) { return 0.22 + kg * 0.0065; }
  function buildSeesaw() {
    const wood = std('#ffffff', 0.55, 0, { map: woodTex([0.55, 0.32, 0.16], 3, 71, 256, 128) }), red = std('#c0392b', 0.5), steel = std('#3c3f45', 0.45, 0.7);
    // the fulcrum
    const fShape = new THREE.Shape(); fShape.moveTo(-0.4, 0); fShape.lineTo(0.4, 0); fShape.lineTo(0, SEE.pivotY); fShape.closePath();
    const ful = new THREE.Mesh(new THREE.ExtrudeGeometry(fShape, { depth: 0.36, bevelEnabled: false }).translate(0, 0, -0.18).rotateY(Math.PI / 2), red);
    ful.position.set(SEE.x, 0, SEE.z); root.add(ful);
    SEE.beam = new THREE.Group(); SEE.beam.position.set(SEE.x, SEE.pivotY, SEE.z); root.add(SEE.beam);
    box(0.42, 0.07, SEE.halfLen * 2, wood, 0, 0.035, 0, SEE.beam);
    // pegs and step numbers, 1–4 each side, 0.5 m apart — the flat bench's "steps"
    for (let s = 1; s <= 4; s++) [-1, 1].forEach(side => {
      box(0.44, 0.012, 0.025, new THREE.MeshBasicMaterial({ color: '#ffe9b0', toneMapped: false }), 0, 0.076, side * s * SEE.step, SEE.beam);
      const l = makeLabel(String(s), '#ffe9b0', 0.1); l.rotation.x = -Math.PI / 2; l.position.set(0.3, 0.076, side * s * SEE.step); SEE.beam.add(l);
    });
    [-1, 1].forEach(side => { box(0.44, 0.14, 0.05, steel, 0, 0.1, side * (SEE.halfLen - 0.03), SEE.beam); });
    const nl = makeLabel('NORTH SIDE', '#ffe9b0', 0.09, 'rgba(20,12,6,0.8)'); nl.position.set(-0.4, 0.25, -SEE.halfLen + 0.2); nl.rotation.y = -Math.PI / 2; SEE.beam.add(nl);
    const sl = makeLabel('SOUTH SIDE', '#ffe9b0', 0.09, 'rgba(20,12,6,0.8)'); sl.position.set(-0.4, 0.25, SEE.halfLen - 0.2); sl.rotation.y = -Math.PI / 2; SEE.beam.add(sl);
    // a spirit level on the beam: its bubble runs to the high end
    const lvl = new THREE.Group(); lvl.position.set(-0.12, 0.09, 0); SEE.beam.add(lvl);
    box(0.08, 0.04, 0.5, std('#e0b552', 0.3, 0.7), 0, 0, 0, lvl);
    const vial = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.4), new THREE.MeshStandardMaterial({ color: '#9fe870', transparent: true, opacity: 0.75, roughness: 0.2 })); vial.position.y = 0.02; lvl.add(vial);
    SEE.bubble = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })); SEE.bubble.position.y = 0.035; lvl.add(SEE.bubble);
    // push arrows: how hard each side turns the beam (weight × distance)
    SEE.arrows = {};
    [['north', '#ff5a4a'], ['south', '#3e8cff']].forEach(([side, col]) => {
      const a = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 12).translate(0, 0.5, 0), mat); shaft.name = 'shaft'; a.add(shaft);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 16).rotateX(Math.PI), mat); head.position.y = -0.08; a.add(head);
      const lab = makeSpriteLabel(0.12, '#ffffff', 'rgba(20,12,6,.8)'); lab.name = 'lab'; a.add(lab);
      a.visible = false; root.add(a); SEE.arrows[side] = a;
    });
    // the crate shelf, south-east, low enough to reach
    box(2.6, 0.05, 0.6, wood, 7.55, 0.5, 4.45, root); [[-1.25, -0.25], [1.25, -0.25], [-1.25, 0.25], [1.25, 0.25]].forEach(([dx, dz]) => box(0.05, 0.5, 0.05, wood, 7.55 + dx, 0.25, 4.45 + dz, root));
    CRATE_KG.forEach((kg, i) => {
      const s = crateSize(kg), g = new THREE.Group();
      const tex = canvasTex(256, 256, (c, w, h) => {
        c.fillStyle = '#b07a3e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#6b4320'; c.lineWidth = 18; c.strokeRect(9, 9, w - 18, h - 18);
        c.beginPath(); c.moveTo(9, 9); c.lineTo(w - 9, h - 9); c.stroke();
        c.fillStyle = '#fff3e0'; c.fillRect(40, 88, w - 80, 80); c.fillStyle = '#1c130b'; c.font = '700 64px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(kg + ' kg', w / 2, 130);
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), std('#ffffff', 0.7, 0, { map: tex })); g.add(m);
      // steel corner brackets and a shadow: heavy things look heavy
      const br = std('#2d2f33', 0.4, 0.8), e = s / 2, t = 0.022;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => { box(t, s + 0.004, t, br, a * e, 0, b * e, g); box(s + 0.004, t, t, br, 0, a * e, b * e, g); box(t, t, s + 0.004, br, a * e, b * e, 0, g); });
      const sh = new THREE.Mesh(new THREE.CircleGeometry(s * 0.75, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })); sh.position.y = -s / 2 + 0.003; g.add(sh);
      const home = V3(6.55 + i * 0.66, 0.525 + s / 2, 4.45);
      const C = { kg, s, g, home, side: null, dist: 0, held: null };
      C.ia = addInteractive(g, { id: 'crate-' + kg, onGrab: (h) => grabCrate(C, h), onDrag: (h, pt) => dragCrate(C, pt), onRelease: () => dropCrate(C) });
      SEE.crates.push(C); g.position.copy(home);
    });
    const p = new Panel('seesaw', 2.0, 1.25, 1200, 750, (c) => {
      c.fillStyle = '#ff9b8b'; c.font = '700 48px ' + FONT; c.fillText('THE SEESAW', 36, 68);
      c.fillStyle = COL.muted; c.font = '26px ' + FONT; c.fillText('Grab a crate off the shelf and drop it on a step. One crate a side.', 36, 110);
      const st = seesawState();
      const n = SEE.sides.north, s = SEE.sides.south;
      c.fillStyle = COL.cream; c.font = '31px ' + FONT;
      c.fillText('North side: ' + (n ? n.kg + ' kg × ' + n.dist + (n.dist === 1 ? ' step' : ' steps') + ' = ' + st.heavyTorque : 'empty (0)'), 36, 176);
      c.fillText('South side: ' + (s ? s.kg + ' kg × ' + s.dist + (s.dist === 1 ? ' step' : ' steps') + ' = ' + st.lightTorque : 'empty (0)'), 36, 222);
      // a torque bar for each side
      const mx = Math.max(1, st.heavyTorque, st.lightTorque);
      c.fillStyle = '#d94f3d'; c.fillRect(36, 250, 620 * st.heavyTorque / mx, 26); c.fillStyle = '#3e6fd9'; c.fillRect(36, 286, 620 * st.lightTorque / mx, 26);
      c.fillStyle = COL.amber; c.font = '700 40px ' + FONT;
      c.fillText(!n && !s ? 'Empty — it sits level.' : st.balanced ? 'Balanced! The pushes match.' : (st.tips === 'heavy' ? 'The north side goes down.' : 'The south side goes down.'), 36, 372);
      c.fillStyle = COL.cream; c.font = '28px ' + FONT;
      let msg = 'Weight × distance is the whole story: a small weight far out can balance a big weight close in.';
      if (n && s && !st.balanced) {
        const bal = seesawBalanceDistance(n.kg, n.dist, s.kg);
        msg = 'To balance from the south side, the ' + s.kg + ' kg crate would need to sit at ' + bal + ' steps' + (bal > 4 ? ' — past the end of the beam, so try another crate.' : (Number.isInteger(bal) ? '. Move it there!' : ' — between the pegs, so try another crate.'));
      }
      wrap(c, msg, 36, 424, 1120, 36, 4);
      c.fillStyle = COL.muted; c.font = '24px ' + FONT; c.fillText('Steps are 0.5 m apart. Crates: 10, 20, 30, 40 kg.', 36, 700);
    }, { live: false });
    p.group.position.set(HALL.x1 - 0.06, 1.75, 1.6); p.group.rotation.y = -Math.PI / 2;
  }
  function seesawState() {
    const n = SEE.sides.north, s = SEE.sides.south;
    return seesaw(n ? n.kg : 0, n ? n.dist : 0, s ? s.kg : 0, s ? s.dist : 0);
  }
  function grabCrate(C, h) {
    if (C.side) { SEE.sides[C.side] = null; C.side = null; C.dist = 0; }
    C.held = h; Sfx.pick(); dirtyPanels(); SEE.state = seesawState();
  }
  function dragCrate(C, pt) { if (!C.held) return; C.g.position.set(pt.x, Math.max(C.s / 2, pt.y), pt.z); C.g.rotation.set(0, 0, 0); }
  function dropCrate(C) {
    if (!C.held) return; C.held = null;
    const p = C.g.position, dz = p.z - SEE.z;
    if (Math.abs(p.x - SEE.x) < 0.8 && Math.abs(dz) > 0.2 && Math.abs(dz) < SEE.halfLen + 0.4) {
      const side = dz < 0 ? 'north' : 'south', dist = clamp(Math.round(Math.abs(dz) / SEE.step), 1, 4);
      placeCrate(C, side, dist);
    } else { C.g.position.copy(C.home); C.g.rotation.set(0, 0, 0); Sfx.thud(); }
    dirtyPanels();
  }
  function placeCrate(C, side, dist) {
    const old = SEE.sides[side];
    if (old && old !== C) { old.side = null; old.dist = 0; old.g.position.copy(old.home); old.g.rotation.set(0, 0, 0); }
    if (C.side) SEE.sides[C.side] = null;
    SEE.sides[side] = C; C.side = side; C.dist = dist;
    C.g.rotation.set(0, 0, 0);
    Sfx.thud(); SEE.state = seesawState(); dirtyPanels();
  }
  function tickSeesaw(dt) {
    const st = seesawState(); SEE.state = st;
    const target = st.balanced ? 0 : (st.tips === 'heavy' ? -SEE_MAX : SEE_MAX);
    // a heavy beam swinging to its stop, with a little bump when it lands
    SEE.vel += ((target - SEE.tilt) * 9 - SEE.vel * 3.2) * dt;
    SEE.tilt += SEE.vel * dt;
    if (Math.abs(SEE.tilt) > SEE_MAX) { SEE.tilt = Math.sign(SEE.tilt) * SEE_MAX; if (Math.abs(SEE.vel) > 0.15) Sfx.thunk(Math.min(1, Math.abs(SEE.vel) / 1.5)); SEE.vel = -SEE.vel * 0.25; }
    SEE.beam.rotation.x = SEE.tilt;
    SEE.beam.updateMatrixWorld(true);
    SEE.bubble.position.z = clamp(-SEE.tilt / SEE_MAX * 0.17, -0.17, 0.17) * (Math.abs(SEE.tilt) > 0.003 ? 1 : 0);
    for (const side of ['north', 'south']) {
      const C = SEE.sides[side], a = SEE.arrows[side];
      if (!C || C.held) { a.visible = false; continue; }
      const torque = C.kg * C.dist, len = 0.15 + torque / 160 * 1.1;
      a.visible = true; a.getObjectByName('shaft').scale.y = len;
      a.getObjectByName('lab').userData.set(C.kg + ' × ' + C.dist + ' = ' + torque); a.getObjectByName('lab').position.y = len + 0.14;
    }
    for (const C of SEE.crates) {
      if (!C.side || C.held) continue;
      const local = V3(0, 0.07 + C.s / 2, (C.side === 'north' ? -1 : 1) * C.dist * SEE.step);
      C.g.position.copy(local.applyMatrix4(SEE.beam.matrixWorld)); C.g.rotation.set(SEE.tilt, 0, 0);
      SEE.arrows[C.side].position.set(C.g.position.x, C.g.position.y + C.s / 2 + 0.2, C.g.position.z);
    }
  }

  /* ================================================================
     THE BALLISTICS LAUNCHER — out through the big doors
     ================================================================ */
  const LA = { piv: V3(0, 0.0, -13.4), angle: 45, speed: 20, targetM: 45, flight: null, shots: [], targetHit: false, held: null, crates: [], lastMsg: 'Set the angle by grabbing the barrel, set the speed, and fire.' };
  const LA_COLORS = ['#f5c369', '#7fdddb', '#f28ba8', '#a8d97f'];
  const laXYZ = (xM, yM) => V3(LA.piv.x, Math.max(0, yM) + LA.piv.y, LA.piv.z - xM);
  function buildLauncher() {
    const steel = std('#3c3f45', 0.4, 0.75), dark = std('#1d1f22', 0.6, 0.5), brass = std('#c9a24a', 0.3, 0.8);
    // a sunken ring the barrel pivots in, so the ball starts at ground level like the flat range
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.62, 40).rotateX(-Math.PI / 2), dark); ring.position.set(LA.piv.x, 0.004, LA.piv.z); root.add(ring);
    const well = new THREE.Mesh(new THREE.CircleGeometry(0.3, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#050505' })); well.position.set(LA.piv.x, 0.003, LA.piv.z); root.add(well);
    [-1, 1].forEach(s => box(0.08, 0.5, 0.36, steel, LA.piv.x + s * 0.2, 0.25, LA.piv.z, root));
    cyl(0.04, 0.04, 0.5, brass, LA.piv.x, 0.0, LA.piv.z, root, 12).rotation.z = Math.PI / 2;
    LA.barrel = new THREE.Group(); LA.barrel.position.copy(LA.piv);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 1.3, 24, 1, true).translate(0, 0.65, 0), std('#2f4f6f', 0.35, 0.6, { side: THREE.DoubleSide })); LA.barrel.add(tube);
    const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.03, 10, 24).rotateX(Math.PI / 2), brass); muzzle.position.y = 1.3; LA.barrel.add(muzzle);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 10).rotateZ(Math.PI / 2), brass); handle.position.set(0, 0.95, 0.16); LA.barrel.add(handle);
    const vol = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.4, 10).translate(0, 0.7, 0), new THREE.MeshBasicMaterial({ visible: false })); LA.barrel.add(vol);
    LA.ia = addInteractive(LA.barrel, { id: 'launcher-barrel', onGrab: (h) => { LA.held = h; Sfx.pick(); }, onDrag: (h, pt) => aimBarrel(pt), onRelease: () => { LA.held = null; dirtyPanels(); } });
    // a big red fire button on a post
    const btn = new THREE.Group();
    cyl(0.05, 0.07, 0.95, steel, 0, 0.475, 0, btn, 12);
    const cap0 = cyl(0.11, 0.11, 0.06, std('#c0392b', 0.35, 0.1, { emissive: '#400000' }), 0, 1.0, 0, btn, 24);
    const fl = makeLabel('FIRE', '#ffffff', 0.08, 'rgba(120,20,10,0.9)'); fl.position.set(0, 1.15, 0); btn.add(fl);
    btn.position.set(LA.piv.x + 1.3, 0, LA.piv.z + 1.0); faceToward(btn, 0, -10);
    LA.button = addInteractive(btn, { id: 'launcher-fire', onPress: () => fire() }); LA.buttonCap = cap0;
    // the range: a metre scale every 5 m out to 90, and the target stack at 45 m
    const lineMat = new THREE.MeshBasicMaterial({ color: '#f2f2e6', toneMapped: false });
    for (let m = 5; m <= 90; m += 5) {
      const z = LA.piv.z - m; if (z > HALL.z0 - 0.3) continue;
      box(m % 10 === 0 ? 6 : 3, 0.01, 0.12, lineMat, LA.piv.x, 0.005, z, root);
      if (m % 10 === 0) { const l = makeLabel(m + ' m', '#ffffff', 1.0, 'rgba(20,32,43,0.6)'); l.position.set(LA.piv.x + 4.6, 0.9, z); root.add(l); }
    }
    const crateTex = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#b0824f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#5d4326'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); c.beginPath(); c.moveTo(4, 4); c.lineTo(w - 4, h - 4); c.stroke(); });
    const cw = 2.2, chh = 1.1;
    [[-cw / 2, chh / 2], [cw / 2, chh / 2], [0, chh * 1.5]].forEach(([ox, oy]) => {
      const m = box(cw, chh, cw * 0.7, std('#ffffff', 0.8, 0, { map: crateTex }), 0, 0, 0, root);
      const home = { x: LA.piv.x + ox, y: oy, z: LA.piv.z - (LA.targetM + 1.1) };
      m.position.set(home.x, home.y, home.z); LA.crates.push({ m, home, rot: 0 });
    });
    const tl = makeLabel('TARGET · 45 m', '#ffd166', 0.7, 'rgba(20,32,43,0.7)'); tl.position.set(LA.piv.x, 4.2, LA.piv.z - 46.1); root.add(tl);
    // dot trails, like the flat range
    LA.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 1600);
    LA.dots.count = 0; LA.dots.frustumCulled = false; root.add(LA.dots); LA.dotN = 0;
    LA.ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 12), std('#d94f3d', 0.4)); LA.ball.visible = false; root.add(LA.ball);
    const p = new Panel('launcher', 2.0, 1.3, 1200, 780, (c, P) => {
      c.fillStyle = COL.cream; c.font = '700 46px ' + FONT; c.fillText('THE BALLISTICS LAUNCHER', 36, 66);
      c.fillStyle = COL.muted; c.font = '25px ' + FONT; c.fillText('Real metres, g = 9.8 m/s², no air resistance. Target at 45 m.', 36, 106);
      c.fillStyle = COL.amber; c.font = '700 44px ' + FONT; c.fillText('Angle ' + LA.angle + '°', 36, 176); c.fillText('Speed ' + LA.speed + ' m/s', 560, 176);
      c.fillStyle = COL.muted; c.font = '25px ' + FONT; c.fillText('Grab the barrel and tip it', 36, 214);
      P.btn(c, 'ang-5', 36, 232, 110, 60, '−5°'); P.btn(c, 'ang-1', 156, 232, 110, 60, '−1°'); P.btn(c, 'ang+1', 276, 232, 110, 60, '+1°'); P.btn(c, 'ang+5', 396, 232, 110, 60, '+5°');
      P.btn(c, 'spd-5', 560, 232, 110, 60, '−5'); P.btn(c, 'spd-1', 680, 232, 110, 60, '−1'); P.btn(c, 'spd+1', 800, 232, 110, 60, '+1'); P.btn(c, 'spd+5', 920, 232, 110, 60, '+5');
      const info = projectileFlight(LA.speed, LA.angle);
      c.fillStyle = COL.cream; c.font = '28px ' + FONT;
      let y = wrap(c, 'The sums promise: highest point ' + info.apex + ' m, flight time ' + info.flightTime + ' s, range ' + info.range + ' m.', 36, 340, 1120, 36, 2);
      c.fillStyle = COL.mint; c.font = '28px ' + FONT;
      wrap(c, LA.lastMsg, 36, y + 12, 1120, 36, 5);
      P.btn(c, 'fire', 36, 680, 330, 70, 'FIRE', true, '#ff6b5b');
      P.btn(c, 'compare', 386, 680, 420, 70, 'Compare 30° · 45° · 60°', false);
      P.btn(c, 'clear', 826, 680, 330, 70, 'Clear range', false);
    }, { live: false });
    p.onButton = (id) => {
      if (id.startsWith('ang')) { LA.angle = clamp(LA.angle + Number(id.slice(3)), 5, 85); setBarrel(); }
      else if (id.startsWith('spd')) { LA.speed = clamp(LA.speed + Number(id.slice(3)), 5, 30); }
      else if (id === 'fire') fire(); else if (id === 'compare') compareShots(); else if (id === 'clear') clearRange();
    };
    p.group.position.set(LA.piv.x - 2.6, 1.7, LA.piv.z + 1.6); faceToward(p.group, 0, -10);
    setBarrel();
  }
  function setBarrel() { LA.barrel.rotation.set(-(90 - LA.angle) * Math.PI / 180, 0, 0); dirtyPanels(); }
  function aimBarrel(pt) {
    const dy = pt.y - LA.piv.y, dz = Math.abs(pt.z - LA.piv.z) + 1e-3;
    LA.angle = clamp(Math.round(Math.atan2(dy, dz) * 180 / Math.PI), 5, 85); setBarrel();
  }
  function fire() {
    if (LA.flight) return false;
    const info = projectileFlight(LA.speed, LA.angle); if (!info.ok) { LA.lastMsg = info.error; dirtyPanels(); return false; }
    resetCrates(); LA.targetHit = false;
    LA.flight = { speed: LA.speed, angle: LA.angle, t: 0, points: [{ x: 0, y: 0 }], color: LA_COLORS[LA.shots.length % LA_COLORS.length], acc: 0 };
    LA.lastMsg = 'Launched at ' + LA.angle + '° and ' + LA.speed + ' m/s. Watch whether the dots agree with the sums.';
    LA.ball.visible = true; LA.ball.position.copy(laXYZ(0, 0)); Sfx.boom();
    LA.buttonCap.position.y = 0.97; setTimeout(() => { LA.buttonCap.position.y = 1.0; }, 180);
    dirtyPanels(); return true;
  }
  function addDot(xM, yM, color) {
    if (LA.dotN >= 1600) return;
    const p = laXYZ(xM, yM); _m4.makeTranslation(p.x, p.y, p.z); LA.dots.setMatrixAt(LA.dotN, _m4); LA.dots.setColorAt(LA.dotN, new THREE.Color(color)); LA.dotN++;
    LA.dots.count = LA.dotN; LA.dots.instanceMatrix.needsUpdate = true; if (LA.dots.instanceColor) LA.dots.instanceColor.needsUpdate = true;
  }
  /* The flat range's flight, step for step: 60 Hz, projectileAt for each point, landing at the computed range. */
  function laAdvance(dtSec) {
    const f = LA.flight; if (!f) return;
    const info = projectileFlight(f.speed, f.angle);
    f.t += dtSec;
    const pos = projectileAt(f.speed, f.angle, f.t);
    if (pos.y <= 0 && f.t > 0) {
      f.points.push({ x: info.range, y: 0 }); addDot(info.range, 0, f.color);
      const hit = Math.abs(info.range - (LA.targetM + 1.1)) <= 1.6;
      if (hit) { LA.targetHit = true; knockCrates(); }
      else Sfx.thud();
      LA.shots.push({ speed: f.speed, angle: f.angle, range: info.range, hit, t: f.t }); if (LA.shots.length > 12) LA.shots.shift();
      LA.lastMsg = 'Landed at ' + info.range + ' m after ' + info.flightTime + ' s in the air, highest point ' + info.apex + ' m. ' +
        (hit ? 'Target hit! The stack is down — that arc threaded the whole range and arrived at the target\'s doorstep.' :
          'The target stands at ' + LA.targetM + ' m. ' + (info.range < LA.targetM ? 'Too short: more speed, or an angle closer to 45°.' : 'Too long: less speed, or a steeper angle to trade distance for height.'));
      LA.ball.position.copy(laXYZ(info.range, 0)).add(V3(0, 0.22, 0));
      LA.flight = null; dirtyPanels();
    } else {
      f.points.push(pos); if (f.points.length % 3 === 0) addDot(pos.x, pos.y, f.color);
      LA.ball.position.copy(laXYZ(pos.x, pos.y));
    }
  }
  function tickLauncher(ms) {
    if (LA.flight) {
      const run = consumeSteps(LA.flight.acc + Math.min(ms, MAX_FRAME_MS), STEP_MS, MAX_STEPS); LA.flight.acc = run.acc;
      for (let i = 0; i < run.steps && LA.flight; i++) laAdvance(STEP_MS / 1000);
    }
    for (const c of LA.crates) {
      if (c.fall) { c.fall.t = Math.min(1, c.fall.t + ms / 700); const e = 1 - Math.pow(1 - c.fall.t, 3);
        c.m.position.set(c.home.x + c.fall.dx * e, c.home.y + (c.fall.y - c.home.y) * e, c.home.z + c.fall.dz * e); c.m.rotation.x = c.fall.rx * e; c.m.rotation.z = c.fall.rz * e; }
    }
  }
  function knockCrates() {
    Sfx.crash();
    const plan = [{ dx: -0.6, dz: -1.2, y: 0.55, rx: -0.5, rz: 0.4 }, { dx: 0.9, dz: -0.6, y: 0.55, rx: 0.3, rz: -0.6 }, { dx: 0.4, dz: -2.6, y: 0.55, rx: -1.57, rz: 0.9 }];
    LA.crates.forEach((c, i) => { c.fall = Object.assign({ t: 0 }, plan[i]); });
  }
  function resetCrates() { LA.crates.forEach(c => { c.fall = null; c.m.position.set(c.home.x, c.home.y, c.home.z); c.m.rotation.set(0, 0, 0); }); }
  function compareShots() {
    LA.flight = null; resetCrates();
    [30, 45, 60].forEach((a, k) => {
      const info = projectileFlight(LA.speed, a);
      for (let t = 0; t <= info.flightTime; t += info.flightTime / 40) { const p = projectileAt(LA.speed, a, t); addDot(p.x, p.y, LA_COLORS[k]); }
      addDot(info.range, 0, LA_COLORS[k]);
    });
    const r = a => projectileFlight(LA.speed, a).range;
    LA.lastMsg = 'Same speed (' + LA.speed + ' m/s), three angles. 30° landed at ' + r(30) + ' m, 45° at ' + r(45) + ' m, 60° at ' + r(60) + ' m. 30° and 60° land together — partners around 45° always do — and 45° beats them both.';
    dirtyPanels();
  }
  function clearRange() { LA.dots.count = 0; LA.dotN = 0; LA.dots.instanceMatrix.needsUpdate = true; LA.flight = null; LA.ball.visible = false; resetCrates(); LA.lastMsg = 'Range cleared. Set the angle and speed, and fire.'; dirtyPanels(); }

  /* ================================================================
     HANDS, MOUSE, MOVING
     ================================================================ */
  const grabs = { left: null, right: null, mouse: null };
  const sticks = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
  const _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
  function newHand(id, el) { return { id, el, pos: V3(0, 1, 0), dir: V3(0, 0, -1), grip: false, hist: [], dt: 1 / 72, clock: 0, override: null, queue: [] }; }
  function setHandObj(h, pos, dir) {
    const o = h.el.object3D; rigEl.object3D.updateMatrixWorld(true);
    o.position.copy(rigEl.object3D.worldToLocal(V3(pos[0], pos[1], pos[2])));
    rigEl.object3D.getWorldQuaternion(_q3);
    _q2.setFromUnitVectors(V3(0, 0, -1), V3(dir[0], dir[1], dir[2]).normalize());
    o.quaternion.copy(_q3.invert().multiply(_q2));
  }
  function updateHand(h, dt) {
    let ev = null;
    if (h.queue.length) { const f = h.queue.shift(); setHandObj(h, f.pos, f.dir); dt = f.dt; ev = f.event || null; if (!h.queue.length) h.override = { pos: f.pos, dir: f.dir }; }
    else if (h.override) setHandObj(h, h.override.pos, h.override.dir);
    const o = h.el.object3D; o.updateMatrixWorld(true);
    o.getWorldPosition(h.pos);
    const rc = h.el.components.raycaster, ld = rc && rc.data && rc.data.direction ? rc.data.direction : { x: 0, y: 0, z: -1 };
    o.getWorldQuaternion(_q2); h.dir.set(ld.x, ld.y, ld.z).normalize().applyQuaternion(_q2);
    h.dt = dt; h.clock += dt;
    h.hist.push({ t: h.clock, p: h.pos.clone() }); while (h.hist.length > 2 && h.clock - h.hist[0].t > 0.25) h.hist.shift();
    if (ev === 'down') onHandDown(h.id); else if (ev === 'up') onHandUp(h.id);
  }
  function handVelocity(h) {
    let ref = null;
    for (const e of h.hist) { if (h.clock - e.t <= 0.1) { ref = e; break; } }
    if (!ref || h.clock - ref.t < 1e-4) { ref = h.hist[0]; if (!ref || h.clock - ref.t < 1e-4) return V3(0, 0, 0); }
    return h.pos.clone().sub(ref.p).divideScalar(h.clock - ref.t);
  }
  function pick(origin, dir, far, forHand) {
    raycaster.set(origin, dir); raycaster.far = far || 60;
    const hits = raycaster.intersectObjects(interactives.map(i => i.root), true);
    for (const hit of hits) {
      let o = hit.object, ia = null; while (o && !ia) { ia = o.userData.ia || null; o = o.parent; }
      if (ia && forHand && ia.mouseOnly) continue;          // the felt is the mouse's aiming surface; a laser passes over it
      if (ia) { hit.ia = ia; return hit; }
    }
    return null;
  }
  function onHandDown(id) {
    Sfx.unlock();
    const h = hands[id]; if (!h || cue.holder === id) return;
    const hit = pick(h.pos, h.dir, 40, true); if (!hit) return;
    const ia = hit.ia;
    if (ia.onGrab) { grabs[id] = { ia, dist: hit.distance }; ia.onGrab(id, hit); }
    else if (ia.onPress) { ia.onPress(id, hit); buzz(h.el, 0.25, 20); }
  }
  function onHandUp(id) {
    const g = grabs[id]; grabs[id] = null; if (!g) return;
    const h = hands[id]; g.ia.onRelease && g.ia.onRelease(id, h.pos.clone().addScaledVector(h.dir, g.dist));
  }
  function teleportTo(x, z) {
    const p = rigEl.object3D.position;
    // land where you point (the camera, not the rig origin, ends up there)
    const cam = V3(); camEl.object3D.getWorldPosition(cam);
    p.x += clamp(x, HALL.x0 + 0.4, HALL.x1 - 0.4) - cam.x; p.z += clamp(z, HALL.z0 + 0.4, HALL.z1 - 0.4) - cam.z;
    clampRig(); Sfx.teleport();
  }
  function clampRig() {
    const p = rigEl.object3D.position;
    p.x = clamp(p.x, HALL.x0 + 0.4, HALL.x1 - 0.4); p.z = clamp(p.z, HALL.z0 + 0.4, HALL.z1 - 0.4);
    const cam = V3(); camEl.object3D.getWorldPosition(cam);
    p.y = inDeck(cam.x, cam.z) ? DECK.h : 0;
  }
  function snapTurn(a) {
    const cam = V3(); camEl.object3D.getWorldPosition(cam);
    const r = rigEl.object3D; r.rotation.y += a; r.updateMatrixWorld(true);
    const cam2 = V3(); camEl.object3D.getWorldPosition(cam2);
    r.position.x += cam.x - cam2.x; r.position.z += cam.z - cam2.z;
  }
  /* Walking with the left stick: VR School's stick-move. Direction comes from the scene's
     active camera (three writes the XR pose onto it); the camera entity's Group never
     receives the pose in VR — reading it mirrored the walk (fixed 2026-12-05). */
  function stickMove(sx, sy, delta) {
    if (!sx && !sy) return;
    const fwd = new THREE.Vector3();
    const sceneCam = sceneEl.camera;
    if (!sceneCam) return;
    sceneCam.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const speed = 2.6 * (delta / 1000);
    const pos = rigEl.object3D.position;
    pos.x += (right.x * sx - fwd.x * sy) * speed;
    pos.z += (right.z * sx - fwd.z * sy) * speed;
    clampRig();
  }

  const mouse = { ndc: new THREE.Vector2(), inside: false, down: null };
  function mouseRay() {
    const r = new THREE.Raycaster(); r.setFromCamera(mouse.ndc, sceneEl.camera);
    return { origin: r.ray.origin.clone(), dir: r.ray.direction.clone() };
  }
  function setLook(on) { try { camEl.setAttribute('look-controls', 'enabled', on); } catch (e) { /* */ } }
  function wireInput(comp) {
    hands.left = newHand('left', document.getElementById('hand-left'));
    hands.right = newHand('right', document.getElementById('hand-right'));
    hands.mouse = { id: 'mouse', el: null, ray: null, camRay: { origin: V3(), dir: V3(0, 0, -1) }, inside: false };
    ['left', 'right'].forEach(id => {
      const el = hands[id].el;
      el.addEventListener('triggerdown', () => onHandDown(id));
      el.addEventListener('triggerup', () => onHandUp(id));
      el.addEventListener('gripdown', () => { hands[id].grip = true; });
      el.addEventListener('gripup', () => { hands[id].grip = false; });
      el.addEventListener('thumbstickmoved', e => { sticks[id].x = e.detail.x; sticks[id].y = e.detail.y; });
      el.addEventListener(id === 'right' ? 'bbuttondown' : 'ybuttondown', () => { if (cue.holder === id) putCueBack(); });
    });
    const canvas = sceneEl.canvas;
    const setNdc = e => { const r = canvas.getBoundingClientRect(); mouse.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); mouse.inside = true; hands.mouse.inside = true; };
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('mousemove', setNdc);
    canvas.addEventListener('mouseleave', () => { mouse.inside = false; hands.mouse.inside = false; });
    canvas.addEventListener('mousedown', e => {
      Sfx.unlock(); setNdc(e);
      const r = mouseRay(); hands.mouse.ray = r;
      if (PL.held && PL.held.hand === 'mouse' && PL.desktopHold && PL.desktopHold.armed) { PL.desktopHold.charging = true; PL.desktopHold.t = 0; grabs.mouse = { ia: { onRelease: () => releasePlane('mouse') }, dist: 0, throwing: true }; setLook(false); return; }
      const hit = pick(r.origin, r.dir, 120);
      if (hit && hit.ia.onGrab && e.button === 0) { grabs.mouse = { ia: hit.ia, dist: hit.distance }; hit.ia.onGrab('mouse', hit); setLook(false); }
      else mouse.down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    window.addEventListener('mouseup', e => {
      const g = grabs.mouse; grabs.mouse = null;
      if (g) { setLook(true); const r = hands.mouse.ray; g.ia.onRelease && g.ia.onRelease('mouse', r ? r.origin.clone().addScaledVector(r.dir, g.dist) : null); return; }
      const d = mouse.down; mouse.down = null; if (!d) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 700) return;   // that was a drag-to-look
      const r = mouseRay(); const hit = pick(r.origin, r.dir, 120);
      if (hit && hit.ia.onPress) hit.ia.onPress('mouse', hit);
    });
    comp.keys = {};
    window.addEventListener('keydown', e => {
      comp.keys[e.code] = true; Sfx.unlock();
      if (e.repeat) return;
      if (e.code === 'KeyQ') snapTurn(Math.PI / 4); else if (e.code === 'KeyE') snapTurn(-Math.PI / 4);
      else if (e.code === 'KeyR') rack();
    });
    window.addEventListener('keyup', e => { comp.keys[e.code] = false; });
  }

  /* ================================================================
     THE COMPONENT
     ================================================================ */
  AFRAME.registerComponent('physics-hall', {
    init() {
      hallEl = this.el; sceneEl = this.el.sceneEl; root = this.el.object3D;
      rigEl = document.getElementById('rig'); camEl = document.getElementById('cam');
      const start = () => {
        try {
          if (typeof poolStep !== 'function' || typeof collideEqualMass !== 'function' || typeof wingLoading !== 'function') throw new Error('phys.js did not load');
          buildHall(); buildTable(); buildPlanes(); buildPendulums(); buildSeesaw(); buildLauncher();
          wireInput(this);
          sceneEl.addEventListener('enter-vr', () => { S.inVR = sceneEl.is('vr-mode'); if (S.inVR) { cue.draw = null; cue.anim = null; placeCueOnStand(); } dirtyPanels(); });
          sceneEl.addEventListener('exit-vr', () => { S.inVR = false; if (cue.holder) putCueBack(); dirtyPanels(); });
          const lc = camEl.components['look-controls']; if (lc && lc.pitchObject) lc.pitchObject.rotation.x = -16 * Math.PI / 180;
          S.ready = true; const b = document.getElementById('boot'); if (b) b.remove();
        } catch (e) {
          S.err = String(e && e.message || e); console.error(e);
          const b = document.getElementById('boot'); if (b) { b.textContent = 'The hall could not open: ' + S.err; b.classList.add('err'); }
        }
      };
      if (sceneEl.renderStarted) start(); else sceneEl.addEventListener('renderstart', start, { once: true });
    },
    tick(time, delta) {
      if (!S.ready) return;
      S.ticks = (S.ticks || 0) + 1;
      const ms = Math.min(delta || 16, 100), dt = ms / 1000;
      // hands and pointer rays
      ['left', 'right'].forEach(id => updateHand(hands[id], dt));
      if (mouse.inside && sceneEl.camera) hands.mouse.ray = mouseRay();
      if (sceneEl.camera) { sceneEl.camera.getWorldPosition(hands.mouse.camRay.origin); sceneEl.camera.getWorldDirection(hands.mouse.camRay.dir); }
      // walking: left stick (VR), WASD / arrows (desktop); right stick snap-turns
      const k = this.keys || {};
      let sx = sticks.left.x, sy = sticks.left.y;
      if (k.KeyW || k.ArrowUp) sy = -1; if (k.KeyS || k.ArrowDown) sy = 1; if (k.KeyA || k.ArrowLeft) sx = -1; if (k.KeyD || k.ArrowRight) sx = 1;
      if (Math.abs(sx) > 0.12 || Math.abs(sy) > 0.12) stickMove(Math.abs(sx) > 0.12 ? sx : 0, Math.abs(sy) > 0.12 ? sy : 0, ms);
      const rx = sticks.right.x;
      if (Math.abs(rx) > 0.75 && !this.snapLatch) { this.snapLatch = true; snapTurn(rx > 0 ? -Math.PI / 4 : Math.PI / 4); }
      if (Math.abs(rx) < 0.3) this.snapLatch = false;
      // grabs follow their pointer
      for (const id of ['left', 'right', 'mouse']) {
        const g = grabs[id]; if (!g || !g.ia.onDrag) continue;
        const r = id === 'mouse' ? hands.mouse.ray : { origin: hands[id].pos, dir: hands[id].dir };
        if (r) g.ia.onDrag(id, r.origin.clone().addScaledVector(r.dir, g.dist));
      }
      tickPool(dt, ms); tickPlanes(dt); tickPendulums(dt); tickSeesaw(dt); tickLauncher(ms);
      // boards
      const now = performance.now();
      if (pens.some(P => P.swinging || P.held)) { const p = panelByName('pendulums'); if (now - p.last > 250) p.dirty = true; }
      for (const p of panels) if (p.dirty && (!p.live || now - p.last > 120)) p.redraw();
    }
  });

  /* ================================================================
     A small window for the headless checks (no effect on play)
     ================================================================ */
  window.PhysHall = {
    get ready() { return S.ready; }, error: () => S.err, ticks: () => S.ticks || 0,
    state: () => ({ inVR: S.inVR, shots: S.shots, potted: S.potted.slice(), lastEvent: S.lastEvent, lastStrike: S.lastStrike, rackKind: S.rackKind, stopped: allStopped(), cueHolder: cue.holder, rig: rigEl.object3D.position.toArray(), rigYaw: rigEl.object3D.rotation.y }),
    balls: () => poolBalls.map(b => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, potted: b.potted })),
    ghost: () => ghost ? JSON.parse(JSON.stringify({ kind: ghost.kind, t: ghost.t, ball: ghost.ball ? ghost.ball.id : null, hx: ghost.hx, hy: ghost.hy, n: ghost.n || null, tangent: ghost.tangent || null, angle: ghost.angle || null, out: ghost.out || null, d: ghost.d, from: ghost.from, dashes: GH.cream.count + GH.amber.count + GH.pale.count })) : null,
    aim: () => ({ x: aimDir.x, y: aimDir.y }),
    setAim(deg) { const a = deg * Math.PI / 180; aimDir = { x: Math.cos(a), y: Math.sin(a) }; drawGhost(); return this.ghost(); },
    shootLikeFlat(deg, power) { const a = deg * Math.PI / 180; return shoot({ x: Math.cos(a), y: Math.sin(a) }, power); },
    stepPool, runPoolUntilStopped(max) { let n = 0; while (!allStopped() && n < (max || 20000)) { stepPool(); n++; } syncBalls(); drawGhost(); return n; },
    rack, collisions: () => JSON.parse(JSON.stringify(S.collisions)), clearCollisions() { S.collisions = []; },
    ballRoom(id) { const b = poolBalls.find(q => q.id === id); return [px2x(b.x), FELT_Y + R_M, py2z(b.y)]; },
    pxToRoom: (px, py) => [px2x(px), FELT_Y, py2z(py)],
    cue: () => ({ holder: cue.holder, tip: cue.tip.toArray(), axis: cue.axis.toArray(), visible: cue.group.visible, drawing: !!cue.draw, anim: !!cue.anim }),
    CUE_TIP, FELT_Y, R_M, PX, TABLE,
    // hands: a scripted pose drives the real hand code path (pose -> sweep -> strike / grab -> throw)
    pose(id, pos, dir) { hands[id].override = pos ? { pos, dir } : null; },
    script(id, frames) { hands[id].queue.push(...frames); },
    queued: (id) => hands[id].queue.length,
    trigger(id, down) { hands[id].el.emit(down ? 'triggerdown' : 'triggerup'); },
    grip(id, down) { hands[id].el.emit(down ? 'gripdown' : 'gripup'); },
    handState: (id) => ({ pos: hands[id].pos.toArray(), dir: hands[id].dir.toArray(), grab: grabs[id] ? grabs[id].ia.id : null }),
    takeCue: (id) => takeCue(id), putCueBack,
    // views
    look(pitchDeg, yawDeg) { const lc = camEl.components['look-controls']; lc.pitchObject.rotation.x = pitchDeg * Math.PI / 180; lc.yawObject.rotation.y = yawDeg * Math.PI / 180; },
    setRig(x, z, yawDeg) { const r = rigEl.object3D; r.position.x = x; r.position.z = z; if (yawDeg !== undefined) r.rotation.y = yawDeg * Math.PI / 180; clampRig(); },
    lookAt(x, y, z) { const c = V3(); camEl.object3D.getWorldPosition(c); const d = V3(x, y, z).sub(c); const lc = camEl.components['look-controls']; lc.yawObject.rotation.y = Math.atan2(-d.x, -d.z) - rigEl.object3D.rotation.y; lc.pitchObject.rotation.x = Math.atan2(d.y, Math.hypot(d.x, d.z)); },
    worldToScreen(x, y, z) { const v = V3(x, y, z).project(sceneEl.camera); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, z: v.z }; },
    screenOf(elId) { const ia = interactives.find(i => i.id === elId); if (!ia) return null; const b = new THREE.Box3().setFromObject(ia.root); const c = b.getCenter(V3()); return this.worldToScreen(c.x, c.y, c.z); },
    centreOf(elId) { const ia = interactives.find(i => i.id === elId); if (!ia) return null; const b = new THREE.Box3().setFromObject(ia.root); return b.getCenter(V3()).toArray(); },
    panelButtonWorld(name, idv) { const p = panelByName(name); const h = p && p.hits.find(b => b.id === idv); if (!h) return null; const g = p.mesh.geometry.parameters; p.mesh.updateMatrixWorld(true); return V3(((h.x + h.w / 2) / p.cw - 0.5) * g.width, (0.5 - (h.y + h.h / 2) / p.ch) * g.height, 0).applyMatrix4(p.mesh.matrixWorld).toArray(); },
    panelNormal(name) { const p = panelByName(name); p.mesh.updateMatrixWorld(true); return V3(0, 0, 1).transformDirection(p.mesh.matrixWorld).toArray(); },
    panelButtonScreen(name, idv) { const w = this.panelButtonWorld(name, idv); return w ? this.worldToScreen(w[0], w[1], w[2]) : null; },
    pressPanel(name, idv) { const p = panelByName(name); const h = p && p.hits.find(b => b.id === idv); if (!h) return false; return p.pressUV((h.x + h.w / 2) / p.cw, 1 - (h.y + h.h / 2) / p.ch, null); },
    redrawPanels() { panels.forEach(p => p.redraw()); },
    // benches
    trailPoints: () => { const o = []; for (let i = 0; i < PL.trail.count; i++) { PL.trail.getMatrixAt(i, _m4); o.push([_m4.elements[12], _m4.elements[13], _m4.elements[14]]); } return o; },
    clearRunway: () => clearRunway(),
    planes: () => ({ fold: PL.fold, paper: PL.paper, held: PL.held ? { hand: PL.held.hand, fold: PL.held.fold } : null, flights: PL.flights.map(f => ({ fold: f.fold, paper: f.paper, landed: f.landed, dist: f.dist, time: f.time, pos: f.pos.toArray(), V: f.V, V0: f.V0, gamma: f.gamma, maxH: f.maxH, wall: f.wall, vTrim: f.info.vTrim, loading: f.info.loading })), log: PL.log.slice() }),
    planeInfo, setPlane(fold, paper) { if (fold) PL.fold = fold; if (paper) { PL.paper = paper; refreshBenchPlanes(); } dirtyPanels(); },
    throwPlaneDirect(fold, paper, pos, vel) { PL.held = { hand: 'test', fold, paper, mesh: makePlaneMesh(fold, paper) }; root.add(PL.held.mesh); const f = throwPlane(V3(...pos), V3(...vel)); return !!f; },
    finishPlanes(maxT) { let t = 0; while (PL.flights.some(f => !f.landed) && t < (maxT || 60)) { tickPlanes(1 / 60); t += 1 / 60; } return t; },
    pens: () => pens.map(P => ({ L: P.L, bob: PEN_BOBS[P.bob].kg, swinging: P.swinging, held: P.held, theta0Deg: P.theta0Deg, period: P.period, t: P.t, theta: P.swinging ? currentTheta(P) : null, measured: P.measured, swings: P.swings, bob3: P.bobPos.toArray(), piv: P.piv.toArray(), angleDeg: P.angleDeg })),
    stepPendulums(sec) { const n = Math.round(sec * 120); for (let i = 0; i < n; i++) tickPendulums(1 / 120); },
    seesaw: () => { const st = seesawState(); return { st, tilt: SEE.tilt, max: SEE_MAX, north: SEE.sides.north ? { kg: SEE.sides.north.kg, dist: SEE.sides.north.dist } : null, south: SEE.sides.south ? { kg: SEE.sides.south.kg, dist: SEE.sides.south.dist } : null }; },
    crateHome: (kg) => { const C = SEE.crates.find(c => c.kg === kg); return C.g.position.toArray(); },
    seesawPeg: (side, dist) => [SEE.x, SEE.pivotY + 0.3, SEE.z + (side === 'north' ? -1 : 1) * dist * SEE.step],
    settleSeesaw(sec) { const n = Math.round(sec * 120); for (let i = 0; i < n; i++) tickSeesaw(1 / 120); return SEE.tilt; },
    launcher: () => ({ angle: LA.angle, speed: LA.speed, flying: !!LA.flight, shots: LA.shots.slice(), targetHit: LA.targetHit, msg: LA.lastMsg, ball: LA.ball.position.toArray(), dots: LA.dotN }),
    setLauncher(a, s) { LA.angle = a; LA.speed = s; setBarrel(); }, fire,
    finishLauncher() { let n = 0; while (LA.flight && n < 5000) { laAdvance(STEP_MS / 1000); n++; } return n; },
    barrelTip() { LA.barrel.updateMatrixWorld(true); return V3(0, 1.0, 0).applyMatrix4(LA.barrel.matrixWorld).toArray(); },
    interactiveIds: () => interactives.map(i => i.id),
    pickFrom(pos, dir) { const h = pick(V3(...pos), V3(...dir).normalize(), 40, true); return h ? { id: h.ia.id, d: h.distance, obj: h.object.type } : null; }
  };
})();
