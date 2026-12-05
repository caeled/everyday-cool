/* Voxel Builder — the VR Block Workshop (voxel-builder-vr.html).
   For Flynn and David.

   The world on the workbench is the SAME world as the flat Voxel Builder:
   - the rules (place, break, fences, faces, save code) are the flat page's own <script id="vx-core">,
     fetched from voxel-builder.html at load and run as-is, so the two can never drift apart;
   - the world lives in the same save slot (localStorage 'voxelBuilderSaveV1', the VX1 code), so a
     castle built on the flat page is waiting on the table, and a castle built here opens there.

   What the VR room adds on top of the core, all in this file:
   - a toy-scale diorama (1 block = 4.5 cm) on a turntable you can grab and spin;
   - "Shrink me": the whole workshop grows 22x around you until 1 block = 1 metre and you are
     standing inside your own build; "Grow me" puts it back on the table;
   - real block light: Glow Blocks flood-fill light outward one step dimmer per block, sunlight
     pours down open columns, corners get soft ambient-occlusion shadows; Night mode shows it off;
   - walking with steps (one block up, falls down), teleport onto block tops, snap turning. No flying.

   No iframes, no fullscreen requests, no typing. The only link that leaves the room is the
   "Back to the VR Zone" door.
   Room axes: +X east, +Y up, -Z north. You start south of the table, facing north. */
(() => {
  'use strict';
  const SAVE_KEY = 'voxelBuilderSaveV1';
  const S0 = 0.045;                 // one block on the table = 4.5 cm
  const LIFE_K = 1 / S0;            // shrink factor: ~22x
  const TABLE_TOP = 0.74;
  const TABLE_R = 1.28;
  const TURN_R = 1.08;
  const BASE_H = 0.07;              // diorama soil slab under the grass
  const TABLE_C = new THREE.Vector3(0, TABLE_TOP, -1.25);
  const RIG_START = new THREE.Vector3(0, 0, 0.75);
  const ROOM = { x0: -6, x1: 6, z0: -6.5, z1: 4.5, h: 4.2 };
  const FONT = 'Arial, Helvetica, sans-serif';
  const COL = { ink: '#21140b', panel: '#2b1d12', panel2: '#3a2716', line: '#b88a4a', amber: '#ffbe5c', cream: '#fff6e6', muted: '#d2bb98', mint: '#7be3a6', rose: '#ff7b6b', sky: '#7ec8ff' };

  let C = null;                     // VoxelCore, loaded from the flat page
  let world = null;
  let coreErr = null;

  const S = {
    mode: 'table',                  // 'table' | 'shrinking' | 'life' | 'growing'
    block: 5,                       // Planks
    dayTarget: 1, day: 1,
    tableAngle: 0, tableAngleTarget: null,
    aim: false,                     // choosing where to land
    pawn: { x: 15, y: 0, z: 28 },   // block whose TOP you land on
    undo: [],
    wipeArm: 0,
    status: 'Loading your world…',
    statusTime: 0,
    firstVisit: false,
    loadedFrom: '',
    lastSave: '',
    edits: 0,
    shrinks: 0,
    inVR: false
  };
  const hands = { left: null, right: null };
  const sticks = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } };
  const connected = { left: false, right: false };
  const grip = { left: null, right: null };

  /* ---------------- tiny helpers ---------------- */
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function srgb(c) { return new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); }
  function css(c, k) { k = k === undefined ? 1 : k; return 'rgb(' + Math.round(Math.min(1, c[0] * k) * 255) + ',' + Math.round(Math.min(1, c[1] * k) * 255) + ',' + Math.round(Math.min(1, c[2] * k) * 255) + ')'; }
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function wrap(c, text, x, y, maxW, lh) {
    const words = String(text).split(' '); let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > maxW && line) { c.fillText(line, x, y); y += lh; line = w; } else line = t; }
    if (line) { c.fillText(line, x, y); y += lh; }
    return y;
  }
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  function setStatus(s) { S.status = s; S.statusTime = performance.now(); dirtyPanels(); }

  /* ---------------- sound: synthesised, no files ---------------- */
  const Sfx = (() => {
    let ac = null, master = null;
    function ctx() {
      if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination); } catch (e) { return null; } }
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }
    function tone(f0, f1, dur, type, vol, delay) {
      const a = ctx(); if (!a) return; const t = a.currentTime + (delay || 0);
      const o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
    }
    function noise(dur, f0, f1, vol, q) {
      const a = ctx(); if (!a) return; const t = a.currentTime; const n = Math.floor(a.sampleRate * dur);
      const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) { const e = i / n; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * Math.min(1, e * 6)) * (1 - e); }
      const s = a.createBufferSource(); s.buffer = buf; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q || 1;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const g = a.createGain(); g.gain.value = vol || 0.4; s.connect(f); f.connect(g); g.connect(master); s.start(t);
    }
    return {
      unlock: ctx,
      place(glass) { if (glass) { tone(1800, 1500, 0.12, 'sine', 0.14); tone(2700, 2300, 0.1, 'sine', 0.06); } else { tone(420, 210, 0.09, 'triangle', 0.35); noise(0.05, 2200, 900, 0.18, 2); } },
      brk() { noise(0.2, 1600, 260, 0.55, 0.8); tone(170, 80, 0.12, 'square', 0.06); },
      select() { tone(880, 1180, 0.07, 'sine', 0.14); },
      click() { tone(1200, 900, 0.04, 'square', 0.05); },
      bonk() { tone(150, 110, 0.16, 'sine', 0.3); },
      undo() { tone(700, 420, 0.12, 'sine', 0.2); },
      shrink() { tone(980, 120, 2.3, 'sine', 0.22); noise(2.3, 3200, 200, 0.22, 0.7); tone(1320, 1320, 0.25, 'sine', 0.08, 2.1); },
      grow() { tone(120, 980, 2.3, 'sine', 0.22); noise(2.3, 200, 3200, 0.22, 0.7); },
      night(on) { const n = on ? [660, 494, 392] : [392, 494, 660]; n.forEach((f, i) => tone(f, f, 0.5, 'sine', 0.12, i * 0.12)); },
      land() { noise(0.12, 500, 200, 0.25, 1); },
      teleport() { tone(500, 1400, 0.14, 'sine', 0.12); }
    };
  })();
  function buzz(handEl, v, ms) {
    try { const tc = handEl && handEl.components['tracked-controls']; const gp = tc && tc.controller && tc.controller.gamepad; const h = gp && gp.hapticActuators && gp.hapticActuators[0]; if (h && h.pulse) h.pulse(v, ms); } catch (e) { /* no haptics */ }
  }

  /* ---------------- the world: load, save, starter build ---------------- */
  async function loadCore() {
    const res = await fetch('voxel-builder.html', { cache: 'no-cache' });
    if (!res.ok) throw new Error('voxel-builder.html answered ' + res.status);
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
    const el = doc.getElementById('vx-core');
    if (!el) throw new Error('vx-core script not found in voxel-builder.html');
    // eslint-disable-next-line no-new-func
    return new Function(el.textContent + '\nreturn VoxelCore;')();
  }
  function id(name) { for (let i = 1; i < C.BLOCKS.length; i++) if (C.BLOCKS[i].name === name) return i; return 1; }

  /* The starter village, only for a first visit with an empty save slot. It is never written to the
     save slot until you change something, so a world saved on the flat page is never overwritten. */
  function starterWorld() {
    const w = C.createWorld();
    const G = id('Grass'), ST = id('Stone'), WO = id('Wood'), PL = id('Planks'), LE = id('Leaves'), BR = id('Brick'), GL = id('Glass'), SA = id('Sand'), GW = id('Glow Block');
    const s = (x, y, z, t) => C.set(w, x, y, z, t);
    const box = (x0, x1, y0, y1, z0, z1, t) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) s(x, y, z, t); };
    // a sand path from the cottage door to the front of the plot, hedges either side
    box(14, 16, 0, 0, 19, 31, SA);
    for (let z = 22; z <= 29; z++) { s(12, 1, z, LE); s(18, 1, z, LE); }
    // the cottage: stone footing, plank floor, wood corner posts, plank walls, glass windows
    box(11, 19, 1, 1, 12, 18, ST); box(12, 18, 1, 1, 13, 17, PL);
    for (let y = 2; y <= 5; y++) for (let x = 11; x <= 19; x++) for (let z = 12; z <= 18; z++) {
      const edgeX = x === 11 || x === 19, edgeZ = z === 12 || z === 18;
      if (edgeX || edgeZ) s(x, y, z, edgeX && edgeZ ? WO : PL);
    }
    for (let y = 3; y <= 4; y++) {
      for (let z = 14; z <= 16; z++) { s(11, y, z, GL); s(19, y, z, GL); }
      for (let x = 13; x <= 17; x++) s(x, y, 12, GL);
      [12, 13, 17, 18].forEach(x => s(x, y, 18, GL));
    }
    s(15, 2, 18, 0); s(15, 3, 18, 0);                  // the doorway
    // a stepped brick roof you can stand on, with a stone chimney
    [[6, 10, 20, 11, 19], [7, 11, 19, 12, 18], [8, 12, 18, 13, 17], [9, 13, 17, 14, 16], [10, 14, 16, 15, 15]].forEach(r => box(r[1], r[2], r[0], r[0], r[3], r[4], BR));
    box(18, 18, 7, 11, 13, 13, ST);
    // inside: a hanging glow lantern and a little plank table
    s(15, 5, 15, GW); s(13, 2, 14, PL); s(17, 2, 16, WO);
    // lantern posts either side of the path
    [13, 17].forEach(x => { s(x, 1, 20, WO); s(x, 2, 20, WO); s(x, 3, 20, GW); });
    // the watchtower, north-west: hollow stone, a door, slit windows, a glow beacon on top
    for (let y = 1; y <= 9; y++) for (let x = 3; x <= 7; x++) for (let z = 3; z <= 7; z++) if (x === 3 || x === 7 || z === 3 || z === 7) s(x, y, z, ST);
    s(5, 1, 7, 0); s(5, 2, 7, 0);
    [[5, 3], [3, 5], [7, 5]].forEach(p => { s(p[0], 5, p[1], GL); s(p[0], 6, p[1], GL); });
    s(5, 1, 5, GW);
    box(3, 7, 10, 10, 3, 7, ST);
    for (let x = 3; x <= 7; x++) for (let z = 3; z <= 7; z++) if ((x === 3 || x === 7 || z === 3 || z === 7) && (x + z) % 2 === 0) s(x, 11, z, ST);
    s(5, 11, 5, GW);
    // trees
    const tree = (tx, tz, h) => {
      for (let y = 1; y <= h; y++) s(tx, y, tz, WO);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) {
        const d = dx * dx + dz * dz + dy * dy * 1.6; if (d <= 5.2 && !(dx === 0 && dz === 0 && dy <= 0)) s(tx + dx, h + dy, tz + dz, LE);
      }
    };
    tree(25, 23, 5); tree(24, 7, 4); tree(5, 25, 4);
    // a campfire ring with a glow ember
    s(9, 1, 25, GW); [[8, 25], [10, 25], [9, 24], [9, 26]].forEach(p => s(p[0], 1, p[1], ST));
    // F and D, standing letters in Glow Blocks: they light up the night
    for (let y = 1; y <= 5; y++) { s(22, y, 15, GW); s(26, y, 15, GW); }
    s(23, 5, 15, GW); s(24, 5, 15, GW); s(23, 3, 15, GW);
    s(27, 5, 15, GW); s(27, 1, 15, GW); s(28, 2, 15, GW); s(28, 3, 15, GW); s(28, 4, 15, GW);
    return w;
  }

  let saveTimer = 0;
  function save(now) {
    clearTimeout(saveTimer);
    const go = () => {
      try { const code = C.serialize(world); localStorage.setItem(SAVE_KEY, code); S.lastSave = code; setStatus('Saved. The flat Voxel Builder opens this same world.'); }
      catch (e) { setStatus('This browser would not let the world save.'); }
    };
    if (now) go(); else saveTimer = setTimeout(go, 350);
  }
  function loadWorld() {
    let code = null;
    try { code = localStorage.getItem(SAVE_KEY); } catch (e) { /* storage blocked */ }
    const parsed = code && C.parse(code);
    if (parsed) { S.loadedFrom = 'save'; S.lastSave = code; return parsed; }
    S.firstVisit = true; S.loadedFrom = code ? 'damaged-save-starter' : 'starter';
    return starterWorld();
  }

  /* ---------------- lighting + mesh ---------------- */
  // Two light fields, 0..15 per cube: sky light pours down open columns and spreads one step dimmer
  // per block; glow light floods out from every Glow Block the same way. Solid blocks stop light;
  // glass and air let it through.
  function computeLight(w) {
    const { W, D, H } = C, N = W * D * H;
    const sky = new Uint8Array(N), glow = new Uint8Array(N);
    const solid = new Uint8Array(N);
    for (let i = 0; i < N; i++) solid[i] = C.isOpaque(w[i]) ? 1 : 0;
    const q = new Int32Array(N * 2); let qh = 0, qt = 0;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) for (let y = H - 1; y >= 0; y--) {
      const i = C.idx(x, y, z); if (solid[i]) break; sky[i] = 15; q[qt++] = i;
    }
    const spread = (L) => {
      while (qh < qt) {
        const i = q[qh++], v = L[i] - 1; if (v <= 0) continue;
        const x = i % W, z = Math.floor(i / W) % D, y = Math.floor(i / (W * D));
        const nb = [[x - 1, y, z], [x + 1, y, z], [x, y - 1, z], [x, y + 1, z], [x, y, z - 1], [x, y, z + 1]];
        for (const n of nb) {
          if (!C.inBounds(n[0], n[1], n[2])) continue; const j = C.idx(n[0], n[1], n[2]);
          if (solid[j] || L[j] >= v) continue; L[j] = v; if (qt < q.length) q[qt++] = j;
        }
      }
    };
    spread(sky);
    qh = 0; qt = 0;
    const GW = id('Glow Block');
    for (let i = 0; i < N; i++) if (w[i] === GW) { glow[i] = 15; q[qt++] = i; }
    // a glow block is itself solid, so seed its open neighbours directly
    const seeds = q.slice(0, qt); qh = 0; qt = 0;
    for (const i of seeds) {
      const x = i % W, z = Math.floor(i / W) % D, y = Math.floor(i / (W * D));
      [[x - 1, y, z], [x + 1, y, z], [x, y - 1, z], [x, y + 1, z], [x, y, z - 1], [x, y, z + 1]].forEach(n => {
        if (!C.inBounds(n[0], n[1], n[2])) return; const j = C.idx(n[0], n[1], n[2]);
        if (solid[j] || glow[j] >= 14) return; glow[j] = 14; q[qt++] = j;
      });
    }
    spread(glow);
    return { sky, glow, solid };
  }
  function buildGeometry(w) {
    const L = computeLight(w);
    const { W, D, H } = C;
    const out = { op: { p: [], c: [], l: [], i: [] }, gl: { p: [], c: [], l: [], i: [] } };
    const solidAt = (x, y, z) => C.inBounds(x, y, z) ? L.solid[C.idx(x, y, z)] === 1 : false;
    const lightAt = (x, y, z) => {
      if (!C.inBounds(x, y, z)) return y >= 0 ? [15, 0] : [6, 0];
      const i = C.idx(x, y, z); return [L.sky[i], L.glow[i]];
    };
    let faces = 0;
    for (let y = 0; y < H; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const t = w[C.idx(x, y, z)]; if (t === C.AIR) continue;
      const b = C.BLOCKS[t], isGlass = t === C.GLASS, tgt = isGlass ? out.gl : out.op;
      for (let fi = 0; fi < 6; fi++) {
        const f = C.FACES[fi]; if (!C.faceVisible(w, x, y, z, f.dir)) continue;
        faces++;
        const base = f.dir[1] === 1 ? b.top : (f.dir[1] === -1 ? b.bottom : b.side);
        const shade = b.bright ? 0.8 + 0.2 * f.shade : f.shade, alpha = b.alpha !== undefined ? b.alpha : 1;
        const ax = f.dir[0] ? 0 : (f.dir[1] ? 1 : 2), u = (ax + 1) % 3, v = (ax + 2) % 3;
        const n = [x + f.dir[0], y + f.dir[1], z + f.dir[2]];
        const vi = tgt.p.length / 3, ao = [];
        for (let ci = 0; ci < 4; ci++) {
          const co = f.corners[ci];
          tgt.p.push(x + co[0], y + co[1], z + co[2]);
          const ou = [0, 0, 0], ov = [0, 0, 0]; ou[u] = co[u] ? 1 : -1; ov[v] = co[v] ? 1 : -1;
          const a = [n[0] + ou[0], n[1] + ou[1], n[2] + ou[2]], bb = [n[0] + ov[0], n[1] + ov[1], n[2] + ov[2]], cc = [n[0] + ou[0] + ov[0], n[1] + ou[1] + ov[1], n[2] + ou[2] + ov[2]];
          const s1 = solidAt(a[0], a[1], a[2]) ? 1 : 0, s2 = solidAt(bb[0], bb[1], bb[2]) ? 1 : 0, sc = solidAt(cc[0], cc[1], cc[2]) ? 1 : 0;
          const o = (s1 && s2) ? 0 : 3 - (s1 + s2 + sc); ao.push(o);
          let sky = 0, gl = 0, k = 0;
          [[n, 1], [a, !s1], [bb, !s2], [cc, !sc && !(s1 && s2)]].forEach(pair => { if (!pair[1]) return; const l = lightAt(pair[0][0], pair[0][1], pair[0][2]); sky += l[0]; gl += l[1]; k++; });
          sky /= k; gl /= k;
          const aoF = isGlass || b.bright ? 1 : [0.52, 0.68, 0.84, 1][o];
          tgt.c.push(base[0] * shade * aoF, base[1] * shade * aoF, base[2] * shade * aoF, alpha);
          tgt.l.push(b.bright ? 1 : sky / 15, b.bright ? 1 : gl / 15, b.bright ? 1 : 0);
        }
        if (ao[0] + ao[3] > ao[1] + ao[2]) tgt.i.push(vi, vi + 1, vi + 3, vi, vi + 3, vi + 2);
        else tgt.i.push(vi, vi + 1, vi + 2, vi + 2, vi + 1, vi + 3);
      }
    }
    const geo = part => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(part.p, 3));
      g.setAttribute('aCol', new THREE.Float32BufferAttribute(part.c, 4));
      g.setAttribute('aLight', new THREE.Float32BufferAttribute(part.l, 3));
      g.setIndex(part.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(part.i, 1) : new THREE.Uint16BufferAttribute(part.i, 1));
      g.computeBoundingSphere();
      return g;
    };
    return { opaque: geo(out.op), glass: geo(out.gl), faces, light: L };
  }
  const worldUniforms = { uDay: { value: 1 } };
  const VSH = 'attribute vec4 aCol; attribute vec3 aLight; varying vec4 vCol; varying vec3 vLight;\n' +
    'void main(){ vCol = aCol; vLight = aLight; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  // Day outdoors (sky = 1) reproduces the flat page's colours exactly; shade inside comes from the
  // sky field; Glow light adds warm lamp colour. Glow Blocks themselves are self-lit.
  const FSH = 'precision mediump float; uniform float uDay; varying vec4 vCol; varying vec3 vLight;\n' +
    'void main(){\n' +
    '  vec3 base = vCol.rgb;\n' +
    '  if (vLight.z > 0.5) { gl_FragColor = vec4(min(base * (1.0 + 0.25 * (1.0 - uDay)), vec3(1.0)), vCol.a); return; }\n' +
    '  float s = vLight.x, g = vLight.y;\n' +
    '  vec3 skyTint = mix(vec3(0.20, 0.26, 0.50), vec3(1.0), uDay);\n' +
    '  float skyAmt = mix(0.42, 1.0, uDay);\n' +
    '  vec3 light = skyTint * skyAmt * (0.16 + 0.84 * s * s) + vec3(1.0, 0.74, 0.40) * (g * g) * mix(1.45, 0.6, uDay);\n' +
    '  gl_FragColor = vec4(base * light, vCol.a);\n' +
    '}';

  /* ---------------- canvas panels (the vr-lab pattern: a canvas, hit boxes, redraw only when dirty) ---------------- */
  const panels = [];
  function dirtyPanels() { panels.forEach(p => { p.dirty = true; }); }
  class Panel {
    constructor(parentEl, name, cw, ch, ww, wh, draw, opts) {
      opts = opts || {};
      Object.assign(this, { name, cw, ch, draw, hits: [], dirty: true, flash: null, flashT: 0 });
      this.canvas = document.createElement('canvas'); this.canvas.width = cw; this.canvas.height = ch;
      this.ctx = this.canvas.getContext('2d');
      this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8;
      this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: this.texture, transparent: true, depthTest: opts.depthTest !== false, toneMapped: false }));
      this.mesh.renderOrder = opts.renderOrder || 10;
      const el = this.el = document.createElement('a-entity');
      el.classList.add('clickable'); el.id = 'panel-' + name;
      parentEl.appendChild(el); el.setObject3D('mesh', this.mesh);
      el.addEventListener('click', e => { const i = e.detail && e.detail.intersection; if (i && i.uv) this.click(i.uv); });
      panels.push(this);
    }
    render() { const c = this.ctx; this.hits = []; c.clearRect(0, 0, this.cw, this.ch); this.draw(c, this); this.texture.needsUpdate = true; this.dirty = false; }
    btn(idv, x, y, w, h, label, o) {
      o = o || {}; const c = this.ctx; const on = !!o.on, flash = this.flash === idv && performance.now() - this.flashT < 220;
      c.fillStyle = flash ? '#fff1c9' : (o.bg || (on ? COL.amber : COL.panel2)); rr(c, x, y, w, h, o.r || 18); c.fill();
      c.lineWidth = on ? 5 : 3; c.strokeStyle = on ? '#fff3d0' : COL.line; c.stroke();
      if (o.swatch) {
        const sw = o.swatch, sx = x + 14, sy = y + (h - 54) / 2;
        c.fillStyle = css(sw.top); c.fillRect(sx, sy, 54, 18); c.fillStyle = css(sw.side); c.fillRect(sx, sy + 18, 54, 36);
        if (sw.alpha) { c.strokeStyle = '#e8fbff'; c.lineWidth = 3; c.strokeRect(sx + 2, sy + 2, 50, 50); }
        if (sw.bright) { c.shadowColor = '#ffd36a'; c.shadowBlur = 18; c.fillStyle = css(sw.side); c.fillRect(sx, sy, 54, 54); c.shadowBlur = 0; }
      }
      c.fillStyle = on || flash ? COL.ink : (o.fg || COL.cream);
      c.font = (o.weight || '700') + ' ' + (o.size || 34) + 'px ' + FONT; c.textBaseline = 'middle';
      if (o.swatch) { c.textAlign = 'left'; c.fillText(label, x + 82, y + h / 2 + 1); }
      else { c.textAlign = 'center'; const lines = String(label).split('\n'); const lh = (o.size || 34) * 1.1; lines.forEach((ln, k) => c.fillText(ln, x + w / 2, y + h / 2 + 1 + (k - (lines.length - 1) / 2) * lh)); }
      this.hits.push({ id: idv, x, y, w, h });
    }
    click(uv) {
      const px = uv.x * this.cw, py = (1 - uv.y) * this.ch;
      const h = this.hits.find(b => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
      if (!h) return;
      this.flash = h.id; this.flashT = performance.now(); this.dirty = true;
      setTimeout(() => { this.dirty = true; }, 240);
      press(h.id);
    }
  }
  function panelBg(c, w, h, title) {
    c.fillStyle = 'rgba(33,22,13,0.94)'; rr(c, 6, 6, w - 12, h - 12, 34); c.fill();
    c.lineWidth = 8; c.strokeStyle = '#c99a52'; c.stroke();
    c.lineWidth = 2; c.strokeStyle = 'rgba(255,214,150,0.35)'; rr(c, 20, 20, w - 40, h - 40, 26); c.stroke();
    if (title) { c.fillStyle = COL.amber; c.font = '700 44px ' + FONT; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText(title, 44, 78); }
  }

  /* ---------------- input actions (panels, buttons, keys all funnel here) ---------------- */
  function press(idv) {
    Sfx.unlock(); Sfx.click();
    if (idv.indexOf('block:') === 0) return selectBlock(+idv.slice(6));
    switch (idv) {
      case 'shrink': return S.mode === 'table' ? (S.aim ? shrinkAtPawn() : startAim()) : null;
      case 'grow': return S.mode === 'life' ? startGrow() : null;
      case 'undo': return undo();
      case 'night': return toggleNight();
      case 'turnL': return turnTable(Math.PI / 4);
      case 'turnR': return turnTable(-Math.PI / 4);
      case 'starter': return armWipe('starter');
      case 'fresh': return armWipe('fresh');
      case 'school': return goSchool();
      case 'cancelAim': S.aim = false; setStatus('Okay, staying big.'); return;
      default: return null;
    }
  }
  function selectBlock(t) {
    if (!C || t < 1 || t >= C.BLOCKS.length) return;
    S.block = t; Sfx.select(); dirtyPanels(); updatePaletteCubes();
  }
  function cycleBlock(d) { if (!C) return; const n = C.BLOCKS.length - 1; selectBlock(((S.block - 1 + d + n) % n) + 1); }
  function toggleNight() { S.dayTarget = S.dayTarget > 0.5 ? 0 : 1; Sfx.night(S.dayTarget < 0.5); setStatus(S.dayTarget < 0.5 ? 'Night. Every Glow Block lights the blocks around it.' : 'Good morning!'); }
  function turnTable(a) { if (S.mode !== 'table') return; S.tableAngleTarget = (S.tableAngleTarget === null ? S.tableAngle : S.tableAngleTarget) + a; }
  function armWipe(kind) {
    const now = performance.now();
    if (S.wipeArm && S.wipeArm.kind === kind && now - S.wipeArm.t < 4000) {
      S.wipeArm = 0;
      pushUndoSnapshot();
      world = kind === 'starter' ? starterWorld() : C.createWorld();
      afterEdit(); setStatus(kind === 'starter' ? 'The starter village is back. (Undo brings your world back.)' : 'A fresh grass plot. (Undo brings your world back.)');
      return;
    }
    S.wipeArm = { kind, t: now };
    setStatus(kind === 'starter' ? 'Press STARTER VILLAGE again to swap your world for the village.' : 'Press FRESH PLOT again to clear everything to grass.');
    setTimeout(() => dirtyPanels(), 4100);
  }
  function goSchool() { window.location.href = '../vr-zone/index.html'; }

  /* ---------------- scene graph handles ---------------- */
  let sceneEl, universeEl, universe, turntable, worldGroup, opaqueMesh, glassMesh, rigEl, camEl;
  let ghost, ghostEdges, hoverBox, breakBox, pawn, pawnRing, particles = [], popBox, popT = 0;
  let paletteCubes = [], paletteLabel, lights = {}, windowDay, windowNight, cloudTex, hintPanel, consolePanel, boardPanel, wristPanel, pocketPanel;
  let laserLines = {}, arcLine, arcRing, faceCount = 0;
  let stats = { blocks: 0 };

  function rebuild() {
    const g = buildGeometry(world);
    if (opaqueMesh.geometry) opaqueMesh.geometry.dispose();
    if (glassMesh.geometry) glassMesh.geometry.dispose();
    opaqueMesh.geometry = g.opaque; glassMesh.geometry = g.glass;
    faceCount = g.faces; stats.blocks = C.countBlocks(world);
    updateHalos();
    dirtyPanels();
  }
  function afterEdit() { S.edits++; rebuild(); save(); }
  // Night halos: a soft additive glow sprite on every Glow Block, fading in after sunset.
  let halos = null;
  function updateHalos() {
    const GW = id('Glow Block'), pts = [];
    for (let y = 0; y < C.H; y++) for (let z = 0; z < C.D; z++) for (let x = 0; x < C.W; x++) if (world[C.idx(x, y, z)] === GW) pts.push(x + 0.5, y + 0.5, z + 0.5);
    if (!halos) {
      const tex = canvasTex(128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,220,140,0.9)'); g.addColorStop(0.25, 'rgba(255,190,90,0.45)'); g.addColorStop(1, 'rgba(255,160,60,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
      halos = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: tex, size: 1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, toneMapped: false }));
      halos.frustumCulled = false; halos.renderOrder = 7; worldGroup.add(halos);
    }
    halos.geometry.dispose(); halos.geometry = new THREE.BufferGeometry(); halos.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }
  const _ws = V3(0, 0, 0);
  function tickHalos() {
    if (!halos) return;
    halos.material.opacity = Math.max(0, 1 - S.day * 1.4) * 0.9;
    halos.visible = halos.material.opacity > 0.01;
    worldGroup.getWorldScale(_ws); halos.material.size = 3.2 * _ws.x;
  }

  /* ---------------- the workshop room ---------------- */
  function woodTex(base, rows, seed, opts) {
    opts = opts || {};
    return canvasTex(512, 512, (c, w, h) => {
      const r = rng(seed); const rh = h / rows;
      for (let i = 0; i < rows; i++) {
        const k = 0.86 + r() * 0.22, off = r() * w;
        c.fillStyle = css(base, k); c.fillRect(0, i * rh, w, rh);
        for (let g = 0; g < 9; g++) { c.strokeStyle = 'rgba(40,22,8,' + (0.06 + r() * 0.1) + ')'; c.lineWidth = 1 + r() * 2; c.beginPath(); const y = i * rh + r() * rh; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 10, w * 0.7, y + (r() - 0.5) * 10, w, y + (r() - 0.5) * 6); c.stroke(); }
        c.fillStyle = 'rgba(20,10,4,0.55)'; c.fillRect(0, i * rh, w, 3);
        if (!opts.noJoints) { c.fillRect((off) % w, i * rh, 3, rh); }
      }
    }, opts.repeat);
  }
  function buildRoom(U) {
    const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.82, metalness: 0.0 }, o));
    const add = (geo, mat, x, y, z, ry) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (ry) m.rotation.y = ry; U.add(m); return m; };
    const W = ROOM.x1 - ROOM.x0, Dp = ROOM.z1 - ROOM.z0, cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2;
    // floor: warm oak boards
    const floor = add(new THREE.PlaneGeometry(W, Dp), std({ map: woodTex([0.55, 0.36, 0.2], 10, 7, { repeat: [3, 3] }) }), cx, 0, cz);
    floor.rotation.x = -Math.PI / 2;
    // a braided rag rug under the table
    const rug = add(new THREE.CircleGeometry(2.05, 64), std({ map: canvasTex(512, 512, (c, w) => {
      c.fillStyle = '#3c4a5a'; c.fillRect(0, 0, w, w);
      const cols = ['#4f6378', '#7a4a3a', '#3c4a5a', '#8a6a3a', '#56708a', '#6a3a32'];
      for (let r = w / 2, k = 0; r > 4; r -= 11, k++) { c.strokeStyle = cols[k % cols.length]; c.lineWidth = 9; c.beginPath(); c.arc(w / 2, w / 2, r - 6, 0, Math.PI * 2); c.stroke(); }
    }) }), TABLE_C.x, 0.004, TABLE_C.z);
    rug.rotation.x = -Math.PI / 2;
    // walls: cream plaster above, plank wainscot below
    const wallTex = canvasTex(1024, 512, (c, w, h) => {
      c.fillStyle = '#e9dcc3'; c.fillRect(0, 0, w, h);
      const r = rng(3); for (let i = 0; i < 2600; i++) { c.fillStyle = 'rgba(120,90,50,' + r() * 0.05 + ')'; c.fillRect(r() * w, r() * h, 2, 2); }
      const wy = h * 0.72; c.fillStyle = '#6b4325'; c.fillRect(0, wy, w, h - wy);
      for (let x = 0; x < w; x += 64) { c.fillStyle = 'rgba(30,15,5,0.5)'; c.fillRect(x, wy, 3, h - wy); }
      c.fillStyle = '#c99a52'; c.fillRect(0, wy - 8, w, 10);
    }, [3, 1]);
    const wallMat = std({ map: wallTex });
    const wall = (wid, x, z, ry) => add(new THREE.PlaneGeometry(wid, ROOM.h), wallMat, x, ROOM.h / 2, z, ry);
    wall(W, cx, ROOM.z1, Math.PI);           // south (behind you)
    wall(Dp, ROOM.x1, cz, -Math.PI / 2);     // east
    wall(Dp, ROOM.x0, cz, Math.PI / 2);      // west
    // north wall with a big window cut out: build it from four strips
    const winW = 4.2, winY0 = 1.0, winY1 = 3.1;
    const nz = ROOM.z0;
    const strip = (w, h, x, y) => { const m = add(new THREE.PlaneGeometry(w, h), std({ map: wallTex.clone() }), x, y, nz); m.material.map.repeat.set(w / W * 3, h / ROOM.h); m.material.map.offset.set((x - w / 2 - ROOM.x0) / W * 3, y / ROOM.h - h / ROOM.h / 2); m.material.map.needsUpdate = true; return m; };
    strip((W - winW) / 2, ROOM.h, ROOM.x0 + (W - winW) / 4, ROOM.h / 2);
    strip((W - winW) / 2, ROOM.h, ROOM.x1 - (W - winW) / 4, ROOM.h / 2);
    strip(winW, winY0, cx, winY0 / 2);
    strip(winW, ROOM.h - winY1, cx, (ROOM.h + winY1) / 2);
    // the view outside: day sky and night sky, cross-faded
    const hills = (c, w, h, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.72 - Math.sin(x / 90) * 26 - Math.sin(x / 37) * 9); c.lineTo(w, h); c.fill(); };
    const blockyTrees = (c, w, h, col, seed) => { const r = rng(seed); for (let i = 0; i < 12; i++) { const x = r() * w, y = h * 0.7 - r() * 20, s = 16 + r() * 18; c.fillStyle = col[0]; c.fillRect(x, y - s * 1.6, s, s * 1.2); c.fillStyle = col[1]; c.fillRect(x + s * 0.4, y - s * 0.4, s * 0.22, s * 0.6); } };
    const dayTex = canvasTex(1024, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5fb3ff'); g.addColorStop(0.7, '#cdeeff'); g.addColorStop(1, '#e9f7ff'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff6c8'; c.fillRect(w * 0.78, h * 0.12, 54, 54);
      hills(c, w, h, '#77b45a'); blockyTrees(c, w, h, ['#3f8a35', '#6b4a2a'], 4);
    });
    const nightTex = canvasTex(1024, 512, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#050a24'); g.addColorStop(0.75, '#1b2a5c'); g.addColorStop(1, '#2a3870'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      const r = rng(11); for (let i = 0; i < 420; i++) { const s = r() < 0.08 ? 3 : (r() < 0.4 ? 2 : 1); c.fillStyle = 'rgba(255,255,255,' + (0.4 + r() * 0.6) + ')'; c.fillRect(r() * w, r() * h * 0.7, s, s); }
      c.fillStyle = '#f4f1d8'; c.fillRect(w * 0.2, h * 0.14, 46, 46); c.fillStyle = '#1b2a5c'; c.fillRect(w * 0.2 + 16, h * 0.14 - 6, 40, 40);
      hills(c, w, h, '#0d1b2a'); blockyTrees(c, w, h, ['#0a1622', '#0a1622'], 4);
      const r2 = rng(5); for (let i = 0; i < 5; i++) { c.fillStyle = '#ffcc66'; c.fillRect(r2() * w, h * 0.78 + r2() * 30, 5, 5); }
    });
    const winGeo = new THREE.PlaneGeometry(winW + 0.4, winY1 - winY0 + 0.4);
    windowDay = add(winGeo, new THREE.MeshBasicMaterial({ map: dayTex, toneMapped: false }), cx, (winY0 + winY1) / 2, nz - 0.6);
    windowNight = add(winGeo, new THREE.MeshBasicMaterial({ map: nightTex, transparent: true, opacity: 0, toneMapped: false }), cx, (winY0 + winY1) / 2, nz - 0.59);
    cloudTex = canvasTex(1024, 256, (c, w, h) => {
      const r = rng(21); for (let i = 0; i < 9; i++) { const x = r() * w, y = 30 + r() * 90; c.fillStyle = 'rgba(255,255,255,0.92)'; for (let k = 0; k < 4; k++) c.fillRect(x + k * 26 - (k % 2) * 10, y - (k % 2) * 14, 60 + r() * 30, 26); }
    }, [1, 1]);
    cloudTex.wrapS = THREE.RepeatWrapping;
    const clouds = add(new THREE.PlaneGeometry(winW + 0.4, 0.9), new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, toneMapped: false }), cx, winY1 - 0.35, nz - 0.5);
    lights.clouds = clouds;
    // window frame + mullions
    const frameMat = std({ color: '#7a4b26', roughness: 0.6 });
    const bar = (w, h, x, y) => add(new THREE.BoxGeometry(w, h, 0.12), frameMat, x, y, nz + 0.02);
    bar(winW + 0.2, 0.12, cx, winY0); bar(winW + 0.2, 0.12, cx, winY1); bar(0.12, winY1 - winY0, cx - winW / 2, (winY0 + winY1) / 2); bar(0.12, winY1 - winY0, cx + winW / 2, (winY0 + winY1) / 2);
    bar(0.07, winY1 - winY0, cx - winW / 6, (winY0 + winY1) / 2); bar(0.07, winY1 - winY0, cx + winW / 6, (winY0 + winY1) / 2); bar(winW, 0.06, cx, (winY0 + winY1) / 2 + 0.2);
    const sill = add(new THREE.BoxGeometry(winW + 0.5, 0.06, 0.32), frameMat, cx, winY0 - 0.06, nz + 0.12);
    // ceiling + beams
    const ceil = add(new THREE.PlaneGeometry(W, Dp), std({ map: woodTex([0.36, 0.23, 0.13], 14, 9, { repeat: [2, 2] }) }), cx, ROOM.h, cz); ceil.rotation.x = Math.PI / 2;
    for (let i = -2; i <= 2; i++) add(new THREE.BoxGeometry(W, 0.22, 0.18), std({ color: '#4a2d17' }), cx, ROOM.h - 0.11, TABLE_C.z + i * 1.8);
    // the sign over the window
    const sign = add(new THREE.PlaneGeometry(4.0, 0.62), new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTex(1600, 248, (c, w, h) => {
      c.fillStyle = '#3b2412'; rr(c, 4, 4, w - 8, h - 8, 30); c.fill(); c.strokeStyle = '#d9a55a'; c.lineWidth = 10; c.stroke();
      c.fillStyle = '#ffd27a'; c.font = '700 96px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText("FLYNN & DAVID'S BLOCK WORKSHOP", w / 2, h / 2 + 4);
    }) }), cx, 3.6, nz + 0.03);
    // shelves of blocks on the east and west walls (decor, made of the real palette colours)
    const shelf = (x, z, ry, seed) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; U.add(g);
      const r = rng(seed);
      for (let s = 0; s < 3; s++) {
        const y = 0.9 + s * 0.55; const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.05, 0.36), frameMat); b.position.set(0, y, 0.18); g.add(b);
        for (let k = 0; k < 7; k++) {
          const t = 1 + Math.floor(r() * 10), bl = C ? C.BLOCKS[t] : null; if (!bl) continue;
          const sz = 0.16 + r() * 0.08; const m = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), blockMaterials(t));
          m.position.set(-0.95 + k * 0.31 + (r() - 0.5) * 0.06, y + 0.025 + sz / 2, 0.18); m.rotation.y = (r() - 0.5) * 0.6; g.add(m);
        }
      }
    };
    lights.shelves = () => { shelf(ROOM.x1 - 0.02, -1.2, -Math.PI / 2, 31); shelf(ROOM.x0 + 0.02, -3.4, Math.PI / 2, 32); };
    // pendant lamps
    const lampMat = std({ color: '#2f6f5e', roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide });
    lights.bulbs = [];
    [[-0.9, 0], [0.9, 0], [0, -0.9]].forEach(p => {
      const lx = TABLE_C.x + p[0], lz = TABLE_C.z + p[1], ly = 2.55;
      add(new THREE.CylinderGeometry(0.008, 0.008, ROOM.h - ly, 6), std({ color: '#111' }), lx, (ROOM.h + ly) / 2, lz);
      add(new THREE.CylinderGeometry(0.05, 0.3, 0.24, 24, 1, true), lampMat, lx, ly, lz);
      const bulb = add(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff0c8', toneMapped: false }), lx, ly - 0.08, lz);
      lights.bulbs.push(bulb);
    });
    // the table: thick round top, pedestal, feet
    const topMat = std({ map: woodTex([0.62, 0.42, 0.24], 7, 15), roughness: 0.55 });
    add(new THREE.CylinderGeometry(TABLE_R, TABLE_R, 0.07, 72), topMat, TABLE_C.x, TABLE_TOP - 0.035, TABLE_C.z);
    add(new THREE.TorusGeometry(TABLE_R, 0.025, 10, 72), std({ color: '#5b3518', roughness: 0.5 }), TABLE_C.x, TABLE_TOP - 0.035, TABLE_C.z).rotation.x = Math.PI / 2;
    add(new THREE.CylinderGeometry(0.22, 0.3, TABLE_TOP - 0.07, 24), std({ color: '#5b3518' }), TABLE_C.x, (TABLE_TOP - 0.07) / 2, TABLE_C.z);
    for (let k = 0; k < 4; k++) { const f = add(new THREE.BoxGeometry(1.4, 0.08, 0.16), std({ color: '#4a2a12' }), TABLE_C.x, 0.04, TABLE_C.z); f.rotation.y = k * Math.PI / 4; }
    // dedication plaque on the table edge, facing you
    const plaque = add(new THREE.PlaneGeometry(0.62, 0.06), new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.35, map: canvasTex(1024, 100, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f0cf7e'); g.addColorStop(1, '#a87a2c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#3b2412'; c.font = '700 54px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('For Flynn and David', w / 2, h / 2 + 3);
    }) }), TABLE_C.x, TABLE_TOP - 0.035, TABLE_C.z + TABLE_R + 0.027);
    // lights: they live inside the universe so they grow with it. No distance falloff, so scale is harmless.
    lights.hemi = new THREE.HemisphereLight(0xfff1dd, 0x4a2c1a, 1.6); U.add(lights.hemi);
    lights.sun = new THREE.DirectionalLight(0xfff4e0, 1.4); lights.sun.position.set(-2, 6, -8); U.add(lights.sun); U.add(lights.sun.target);
    lights.lamp = new THREE.PointLight(0xffd59a, 1.2, 0, 0); lights.lamp.position.set(TABLE_C.x, 2.45, TABLE_C.z); U.add(lights.lamp);
  }
  const matCache = {};
  function blockMaterials(t) {
    if (matCache[t]) return matCache[t];
    const b = C.BLOCKS[t];
    const mk = (col) => b.bright ? new THREE.MeshBasicMaterial({ color: srgb(col), toneMapped: false })
      : new THREE.MeshStandardMaterial({ color: srgb(col), roughness: 0.75, transparent: !!b.alpha, opacity: b.alpha || 1, depthWrite: !b.alpha });
    const side = mk(b.side), top = mk(b.top), bottom = mk(b.bottom);
    return (matCache[t] = [side, side, top, bottom, side, side]);
  }

  /* ---------------- the turntable, diorama, world meshes, helpers ---------------- */
  function buildTable(U) {
    turntable = new THREE.Group(); turntable.position.set(TABLE_C.x, TABLE_TOP, TABLE_C.z); U.add(turntable);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(TURN_R, TURN_R, 0.02, 72), new THREE.MeshStandardMaterial({ map: woodTex([0.46, 0.3, 0.17], 9, 41), roughness: 0.5 }));
    disc.position.y = 0.01; turntable.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(TURN_R, 0.014, 10, 96), new THREE.MeshStandardMaterial({ color: '#d4a548', metalness: 0.8, roughness: 0.3 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.02; turntable.add(rim);
    // little brass compass letters so turning the table is easy to read
    ['N', 'E', 'S', 'W'].forEach((L, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshStandardMaterial({ transparent: true, metalness: 0.5, roughness: 0.4, map: canvasTex(128, 128, (c, w) => { c.fillStyle = '#e6bf62'; c.font = '700 100px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(L, w / 2, w / 2 + 6); }) }));
      const a = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][k];
      m.position.set(Math.sin(a) * (TURN_R - 0.07), 0.021, Math.cos(a) * (TURN_R - 0.07)); m.rotation.x = -Math.PI / 2; m.rotation.z = a; turntable.add(m);
    });
    // the soil slab under the grass: a diorama cut-away (dirt, then stone)
    const side = canvasTex(1024, 96, (c, w, h) => {
      c.fillStyle = '#6e4b2c'; c.fillRect(0, 0, w, h * 0.55); c.fillStyle = '#7d7f86'; c.fillRect(0, h * 0.55, w, h * 0.45);
      const r = rng(8); for (let i = 0; i < 500; i++) { c.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.12)'; c.fillRect(r() * w, r() * h, 6, 6); }
      for (let x = 0; x < w; x += 32) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(x, 0, 2, h); }
    });
    const sideMat = new THREE.MeshStandardMaterial({ map: side, roughness: 0.9 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(32 * S0, BASE_H, 32 * S0), [sideMat, sideMat, new THREE.MeshStandardMaterial({ color: '#3d2a18' }), sideMat, sideMat, sideMat]);
    slab.position.y = 0.02 + BASE_H / 2; turntable.add(slab);
    worldGroup = new THREE.Group(); worldGroup.position.set(-16 * S0, 0.02 + BASE_H, -16 * S0); worldGroup.scale.setScalar(S0); turntable.add(worldGroup);
    const opaqueMat = new THREE.ShaderMaterial({ uniforms: worldUniforms, vertexShader: VSH, fragmentShader: FSH, side: THREE.FrontSide });
    // Glass: no depth writes and drawn after everything solid, so panes never fight each other
    // (all panes share one colour, so blending order does not change the picture: no flicker).
    const glassMat = new THREE.ShaderMaterial({ uniforms: worldUniforms, vertexShader: VSH, fragmentShader: FSH, side: THREE.FrontSide, transparent: true, depthWrite: false });
    opaqueMesh = new THREE.Mesh(new THREE.BufferGeometry(), opaqueMat); opaqueMesh.frustumCulled = false; worldGroup.add(opaqueMesh);
    glassMesh = new THREE.Mesh(new THREE.BufferGeometry(), glassMat); glassMesh.frustumCulled = false; glassMesh.renderOrder = 5; worldGroup.add(glassMesh);
    // pointer feedback, in block units inside the world group
    const unit = new THREE.BoxGeometry(1, 1, 1);
    ghost = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false })); ghost.visible = false; ghost.renderOrder = 6; worldGroup.add(ghost);
    ghostEdges = new THREE.LineSegments(new THREE.EdgesGeometry(unit), new THREE.LineBasicMaterial({ color: 0xffd27a })); ghostEdges.scale.setScalar(1.02); ghost.add(ghostEdges);
    hoverBox = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.04, 1.04), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }));
    hoverBox.add(new THREE.LineSegments(new THREE.EdgesGeometry(unit), new THREE.LineBasicMaterial({ color: 0xffffff }))); hoverBox.children[0].scale.setScalar(1.05); hoverBox.visible = false; worldGroup.add(hoverBox);
    breakBox = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.06, 1.06), new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.28, depthWrite: false }));
    breakBox.add(new THREE.LineSegments(new THREE.EdgesGeometry(unit), new THREE.LineBasicMaterial({ color: 0xff8a6a }))); breakBox.children[0].scale.setScalar(1.07); breakBox.visible = false; worldGroup.add(breakBox);
    popBox = new THREE.Mesh(unit, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); popBox.visible = false; worldGroup.add(popBox);
    // mini-me: the little figure that marks where "Shrink me" will drop you
    pawn = new THREE.Group();
    const pm = new THREE.MeshStandardMaterial({ color: '#58dcff', emissive: '#1a6f8a', roughness: 0.4 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.75, 4, 12), pm); body.position.y = 0.66; pawn.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffd9b0', roughness: 0.6 })); head.position.y = 1.5; pawn.add(head);
    const eyeM = new THREE.MeshBasicMaterial({ color: '#1b1b1b' });
    [-0.1, 0.1].forEach(x => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeM); e.position.set(x, 1.55, -0.24); pawn.add(e); });
    pawnRing = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.5, 32), new THREE.MeshBasicMaterial({ color: '#58dcff', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
    pawnRing.rotation.x = -Math.PI / 2; pawnRing.position.y = 0.02; pawn.add(pawnRing);
    worldGroup.add(pawn);
    // break shards
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: 0xffffff })); m.visible = false; worldGroup.add(m); particles.push({ m, v: V3(0, 0, 0), life: 0 }); }
  }

  /* ---------------- palette cubes on the table rim, labels, door ---------------- */
  function makeLabel(text, color, worldH, bg) {
    const px = 72, cv = document.createElement('canvas'), x = cv.getContext('2d');
    x.font = '700 ' + px + 'px ' + FONT; const w = Math.ceil(x.measureText(text).width) + 44;
    cv.width = w; cv.height = px + 36;
    x.font = '700 ' + px + 'px ' + FONT; x.textBaseline = 'middle'; x.textAlign = 'center';
    if (bg) { x.fillStyle = bg; rr(x, 0, 0, w, cv.height, 24); x.fill(); }
    x.fillStyle = color; x.fillText(text, w / 2, cv.height / 2 + 3);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(worldH * w / cv.height, worldH), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
    m.renderOrder = 12; return m;
  }
  function buildPalette() {
    const n = C.BLOCKS.length - 1;
    for (let t = 1; t <= n; t++) {
      const a = (-55 + (t - 1) * 110 / (n - 1)) * Math.PI / 180;
      const x = TABLE_C.x + Math.sin(a) * 1.185, z = TABLE_C.z + Math.cos(a) * 1.185;
      const el = document.createElement('a-entity'); el.classList.add('clickable'); el.id = 'palette-' + t;
      universeEl.appendChild(el);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.075), blockMaterials(t));
      el.setObject3D('mesh', m); el.object3D.position.set(x, TABLE_TOP + 0.0375, z); el.object3D.rotation.y = a;
      el.addEventListener('click', () => { Sfx.unlock(); selectBlock(t); });
      paletteCubes.push({ el, t, x, z, a });
    }
    paletteLabel = new THREE.Group(); universe.add(paletteLabel);
    updatePaletteCubes();
  }
  function updatePaletteCubes() {
    if (!paletteCubes.length) return;
    paletteCubes.forEach(p => { if (p.t !== S.block) { p.el.object3D.position.y = TABLE_TOP + 0.0375; p.el.object3D.rotation.set(0, p.a, 0); p.el.object3D.scale.setScalar(1); } });
    while (paletteLabel.children.length) paletteLabel.remove(paletteLabel.children[0]);
    const p = paletteCubes.find(q => q.t === S.block); if (!p) return;
    const lab = makeLabel(C.BLOCKS[S.block].name, '#ffe6b0', 0.05, 'rgba(33,22,13,0.85)');
    lab.position.set(p.x, TABLE_TOP + 0.2, p.z); paletteLabel.add(lab); paletteLabel.userData.lab = lab;
    // the block in your right hand shows what you're holding
    if (handBlock) { handBlock.material = blockMaterials(S.block); }
  }
  let handBlock = null;
  function buildDoor() {
    // the one exit on purpose: back to the VR School hall, on the west wall
    const el = document.createElement('a-entity'); el.classList.add('clickable'); el.id = 'door-school';
    universeEl.appendChild(el);
    const g = new THREE.Group();
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.06), new THREE.MeshStandardMaterial({ map: woodTex([0.42, 0.26, 0.14], 5, 77), roughness: 0.6 }));
    door.position.y = 1.1; g.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), new THREE.MeshStandardMaterial({ color: '#e0b552', metalness: 0.8, roughness: 0.25 })); knob.position.set(0.42, 1.05, 0.05); g.add(knob);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.36), new THREE.MeshBasicMaterial({ toneMapped: false, map: canvasTex(700, 252, (c, w, h) => {
      c.fillStyle = '#1d3b33'; rr(c, 4, 4, w - 8, h - 8, 26); c.fill(); c.strokeStyle = '#7be3a6'; c.lineWidth = 8; c.stroke();
      c.fillStyle = '#eafff3'; c.font = '700 62px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Back to', w / 2, 82); c.fillText('VR Zone', w / 2, 166);
    }) }));
    sign.position.set(0, 1.55, 0.04); g.add(sign);
    el.setObject3D('mesh', g);
    el.object3D.position.set(ROOM.x0 + 0.04, 0, 1.6); el.object3D.rotation.y = Math.PI / 2;
    el.addEventListener('click', goSchool);
  }

  /* ---------------- panels ---------------- */
  function drawPalette(c, p, x0, y0, colW, rowH, cols, size) {
    for (let t = 1; t < C.BLOCKS.length; t++) {
      const k = t - 1, col = k % cols, row = Math.floor(k / cols);
      p.btn('block:' + t, x0 + col * colW, y0 + row * rowH, colW - 14, rowH - 14, C.BLOCKS[t].name, { swatch: C.BLOCKS[t], on: S.block === t, size: size || 30 });
    }
  }
  function statusLine() { return S.status; }
  function buildPanels() {
    // the console, right of the table, angled at you
    consolePanel = new Panel(universeEl, 'console', 1300, 900, 1.3, 0.9, (c, p) => {
      panelBg(c, p.cw, p.ch, 'BLOCK WORKSHOP');
      c.fillStyle = COL.muted; c.font = '400 26px ' + FONT; c.textAlign = 'right'; c.fillText(stats.blocks.toLocaleString('en-US') + ' blocks  ·  ' + faceCount.toLocaleString('en-US') + ' faces drawn', p.cw - 44, 76);
      c.fillStyle = COL.cream; c.font = '700 26px ' + FONT; c.textAlign = 'left'; c.fillText('PICK A BLOCK', 44, 128);
      drawPalette(c, p, 40, 146, 244, 96, 5, 30);
      const big = S.mode === 'life' ? ['grow', 'GROW ME'] : (S.aim ? ['shrink', 'LAND BY THE\nLITTLE FIGURE'] : ['shrink', 'SHRINK ME']);
      p.btn(big[0], 40, 356, 560, 170, big[1], { on: S.aim, bg: '#7a3d8f', size: big[1].length > 12 ? 44 : 64 });
      p.btn('undo', 620, 356, 300, 80, 'UNDO', { size: 34 });
      p.btn('night', 940, 356, 320, 80, S.dayTarget > 0.5 ? 'NIGHT MODE' : 'DAY MODE', { bg: S.dayTarget > 0.5 ? '#24305e' : '#a8742a', size: 34 });
      p.btn('turnL', 620, 446, 300, 80, 'TURN TABLE <', { size: 32 });
      p.btn('turnR', 940, 446, 320, 80, '> TURN TABLE', { size: 32 });
      const armed = S.wipeArm && performance.now() - S.wipeArm.t < 4000 ? S.wipeArm.kind : '';
      p.btn('starter', 40, 546, 420, 70, armed === 'starter' ? 'PRESS AGAIN TO SWAP' : 'STARTER VILLAGE', { size: 28, bg: armed === 'starter' ? '#8a3a2a' : null });
      p.btn('fresh', 480, 546, 380, 70, armed === 'fresh' ? 'PRESS AGAIN TO WIPE' : 'FRESH PLOT', { size: 28, bg: armed === 'fresh' ? '#8a3a2a' : null });
      // the status line + how-to
      c.fillStyle = 'rgba(0,0,0,0.25)'; rr(c, 40, 636, p.cw - 80, 222, 18); c.fill();
      c.fillStyle = COL.amber; c.font = '700 30px ' + FONT; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      wrap(c, statusLine(), 64, 680, p.cw - 130, 36);
      c.fillStyle = COL.muted; c.font = '400 25px ' + FONT;
      const how = S.inVR || connected.right
        ? 'RIGHT trigger places · LEFT trigger breaks · squeeze a grip and swing to spin the table · A: shrink where you point · B: undo · X / Y: change block · right stick: turn the table (big) or teleport + snap turn (small)'
        : 'Click places · right-click (or Shift-click) breaks · drag to look · W A S D walk · 1-9, 0 pick a block · Q / E spin the table · G shrink / grow · Z undo · N night';
      wrap(c, how, 64, 760, p.cw - 130, 31);
    });
    const cp = consolePanel.el.object3D; cp.position.set(1.95, 1.12, -0.3);
    cp.rotation.set(-0.18, Math.atan2(RIG_START.x - 1.95, RIG_START.z + 0.3), 0, 'YXZ');

    // the chalkboard: how the world works, with live numbers
    boardPanel = new Panel(universeEl, 'board', 1200, 800, 1.5, 1.0, (c, p) => {
      c.fillStyle = '#5b3518'; c.fillRect(0, 0, p.cw, p.ch);
      c.fillStyle = '#1f3a30'; c.fillRect(24, 24, p.cw - 48, p.ch - 48);
      const r = rng(2); for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(255,255,255,' + r() * 0.05 + ')'; c.fillRect(r() * p.cw, r() * p.ch, 3, 2); }
      c.fillStyle = '#fff7e0'; c.font = '700 48px "Comic Sans MS", ' + FONT; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.fillText('How your world works', 60, 96);
      c.font = '400 31px "Comic Sans MS", ' + FONT; c.fillStyle = '#e8f5ea';
      let y = 156;
      const n = stats.blocks, f = faceCount;
      const lines = [
        'Your world is 32 x 32 x 16 = 16,384 boxes. Each box holds ONE number: 0 is air, 1 is grass ... 10 is a Glow Block.',
        'Right now ' + n.toLocaleString('en-US') + ' boxes hold a block. Drawing every side of every block would take ' + (n * 6).toLocaleString('en-US') + ' squares. The computer only draws the ' + f.toLocaleString('en-US') + ' you could ever see, and skips sides pressed against another block.',
        'Glow Blocks really shine here: light spreads out one step dimmer per block (15, 14, 13 ...), and solid blocks stop it. Try Night mode.',
        'On the table 1 block = 4.5 cm. SHRINK ME makes 1 block = 1 metre: you get ' + LIFE_K.toFixed(1) + ' times smaller.'
      ];
      lines.forEach(t => { y = wrap(c, t, 60, y, p.cw - 120, 40) + 18; });
      c.fillStyle = '#ffd27a'; c.font = '700 28px "Comic Sans MS", ' + FONT; c.fillText('Same world as the flat Voxel Builder: build here, open it there.', 60, p.ch - 60);
    });
    const bp = boardPanel.el.object3D; bp.position.set(-2.25, 1.45, -0.6);
    bp.rotation.set(0, Math.atan2(RIG_START.x + 2.25, RIG_START.z + 0.6), 0, 'YXZ');

    // first-visit hint floating over the far side of the table
    hintPanel = new Panel(universeEl, 'hint', 1400, 300, 1.4, 0.3, (c, p) => {
      c.fillStyle = 'rgba(33,22,13,0.82)'; rr(c, 4, 4, p.cw - 8, p.ch - 8, 40); c.fill(); c.strokeStyle = '#c99a52'; c.lineWidth = 6; c.stroke();
      c.fillStyle = COL.amber; c.font = '700 54px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(S.firstVisit ? 'Welcome to the Block Workshop!' : 'Your world is on the table!', p.cw / 2, 82);
      c.fillStyle = COL.cream; c.font = '400 38px ' + FONT;
      c.fillText('Point at the world and build. Then press SHRINK ME', p.cw / 2, 160);
      c.fillText('and walk around inside it.', p.cw / 2, 214);
    }, { renderOrder: 11 });
    hintPanel.el.classList.remove('clickable');
    const hp = hintPanel.el.object3D; hp.position.set(TABLE_C.x, 1.75, TABLE_C.z - 0.9); hp.rotation.x = -0.12;

    // the pocket panel: on your left wrist in a headset; in the corner of the screen on a desktop when tiny
    const pocketDraw = (c, p) => {
      panelBg(c, p.cw, p.ch, null);
      drawPalette(c, p, 26, 26, 150, 84, 5, 21);
      p.btn(S.mode === 'life' ? 'grow' : 'shrink', 26, 200, 300, 90, S.mode === 'life' ? 'GROW ME' : (S.aim ? 'LAND BY FIGURE' : 'SHRINK ME'), { bg: '#7a3d8f', size: S.aim ? 26 : 34 });
      p.btn('undo', 340, 200, 200, 90, 'UNDO', { size: 30 });
      p.btn('night', 554, 200, 200, 90, S.dayTarget > 0.5 ? 'NIGHT' : 'DAY', { bg: S.dayTarget > 0.5 ? '#24305e' : '#a8742a', size: 30 });
      c.fillStyle = COL.amber; c.font = '700 22px ' + FONT; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      wrap(c, S.status, 30, 330, p.cw - 60, 26);
    };
    wristPanel = new Panel(hands.left, 'wrist', 780, 390, 0.24, 0.12, pocketDraw);
    wristPanel.el.object3D.position.set(0, 0.07, 0.07); wristPanel.el.object3D.rotation.set(-1.0, 0, 0);
    wristPanel.el.object3D.visible = false;
    pocketPanel = new Panel(camEl, 'pocket', 780, 390, 0.3, 0.15, pocketDraw, { depthTest: false, renderOrder: 30 });
    pocketPanel.el.object3D.position.set(-0.36, -0.27, -0.62); pocketPanel.el.object3D.rotation.set(0.2, 0.35, 0);
    pocketPanel.el.object3D.visible = false;
  }
  function setPanelActive(p, on) {
    if (!p) return; p.el.object3D.visible = on;
    if (on) p.el.classList.add('clickable'); else p.el.classList.remove('clickable');
  }

  /* ---------------- rays → voxel hits ---------------- */
  const _inv = new THREE.Matrix4(), _o = V3(0, 0, 0), _p = V3(0, 0, 0);
  // Turn a world-space ray into the world's block grid, then let the flat page's own raycast walk it.
  function voxelHit(ray, maxWorld) {
    if (!C || !world) return null;
    worldGroup.updateMatrixWorld(true);
    _inv.copy(worldGroup.matrixWorld).invert();
    _o.copy(ray.origin).applyMatrix4(_inv);
    _p.copy(ray.origin).add(ray.direction).applyMatrix4(_inv).sub(_o);
    const perMetre = _p.length(); if (!perMetre) return null;
    const hit = C.raycast(world, _o.x, _o.y, _o.z, _p.x, _p.y, _p.z, maxWorld * perMetre);
    if (!hit || (hit.nx === 0 && hit.ny === 0 && hit.nz === 0)) return null;
    hit.worldDist = hit.dist / perMetre;
    return hit;
  }
  function reach() { return S.mode === 'life' ? 9 : 4.5; }
  const mouse = { ndc: new THREE.Vector2(), inside: false, down: null, ray: new THREE.Raycaster() };
  function pointerRay(which) {
    if (which === 'mouse') {
      if (!mouse.inside || !sceneEl.camera) return null;
      mouse.ray.setFromCamera(mouse.ndc, sceneEl.camera); return mouse.ray.ray;
    }
    const h = hands[which]; if (!connected[which] || !h) return null;
    const rc = h.components.raycaster; if (!rc || !rc.raycaster) return null;
    return rc.raycaster.ray;
  }
  function panelDistance(which) {
    if (which === 'mouse') {
      const cur = sceneEl.components.cursor; if (!cur || !cur.intersectedEl) return Infinity;
      const rc = sceneEl.components.raycaster; const i = rc && rc.getIntersection(cur.intersectedEl);
      return i ? i.distance : 0;
    }
    const rc = hands[which] && hands[which].components.raycaster;
    if (!rc || !rc.intersections || !rc.intersections.length) return Infinity;
    return rc.intersections[0].distance;
  }
  function pointerHit(which) {
    const ray = pointerRay(which); if (!ray) return null;
    const hit = voxelHit(ray, reach());
    if (!hit) return null;
    if (panelDistance(which) < hit.worldDist) return null;
    return hit;
  }

  /* ---------------- edits ---------------- */
  function bodyCells() {
    if (S.mode !== 'life') return [];
    const f = feetLocal(); const x = Math.floor(f.x), z = Math.floor(f.z), y = Math.floor(f.y + 0.01);
    return [[x, y, z], [x, y + 1, z]];
  }
  function placeAt(hit, handEl) {
    if (!hit) return false;
    const c = C.placeTarget(hit);
    if (bodyCells().some(b => b[0] === c.x && b[1] === c.y && b[2] === c.z)) { Sfx.bonk(); setStatus("That's where you're standing!"); return false; }
    if (!C.tryPlace(world, hit, S.block)) { Sfx.bonk(); if (c.y >= C.H) setStatus('The sky ceiling: the world is 16 blocks high.'); return false; }
    S.undo.push({ x: c.x, y: c.y, z: c.z, prev: C.AIR }); if (S.undo.length > 400) S.undo.shift();
    afterEdit(); Sfx.place(S.block === C.GLASS); buzz(handEl, 0.35, 25); pop(c.x, c.y, c.z);
    hideHint();
    return true;
  }
  function breakAt(hit, handEl) {
    if (!hit) return false;
    const prev = C.get(world, hit.x, hit.y, hit.z);
    if (!C.tryBreak(world, hit)) return false;
    S.undo.push({ x: hit.x, y: hit.y, z: hit.z, prev }); if (S.undo.length > 400) S.undo.shift();
    afterEdit(); Sfx.brk(); buzz(handEl, 0.6, 40); shards(hit.x, hit.y, hit.z, prev);
    hideHint();
    return true;
  }
  function pushUndoSnapshot() { S.undo.push({ snap: new Uint8Array(world) }); }
  function undo() {
    const u = S.undo.pop(); if (!u) { Sfx.bonk(); setStatus('Nothing to undo.'); return; }
    if (u.snap) world = u.snap; else C.set(world, u.x, u.y, u.z, u.prev);
    afterEdit(); Sfx.undo(); setStatus('Undone.');
  }
  function pop(x, y, z) { popBox.position.set(x + 0.5, y + 0.5, z + 0.5); popBox.visible = true; popT = 1; }
  function shards(x, y, z, t) {
    const b = C.BLOCKS[t]; if (!b) return; const r = Math.random;
    particles.forEach((p, i) => {
      p.m.visible = true; p.life = 0.8 + r() * 0.4;
      p.m.material.color.copy(srgb(i % 3 ? b.side : b.top));
      p.m.position.set(x + 0.2 + r() * 0.6, y + 0.2 + r() * 0.6, z + 0.2 + r() * 0.6);
      p.v.set((r() - 0.5) * 6, 2 + r() * 5, (r() - 0.5) * 6);
    });
  }
  function hideHint() { if (hintPanel && hintPanel.el.object3D.visible && S.edits > 0) hintPanel.el.object3D.visible = false; }

  /* ---------------- shrink + grow ---------------- */
  let anim = null, rigSaved = null;
  function camWorld(out) { const v = out || V3(0, 0, 0); (camEl.getObject3D('camera') || camEl.object3D).getWorldPosition(v); return v; }
  function feetWorld() { const c = camWorld(); return V3(c.x, rigEl.object3D.position.y, c.z); }
  function feetLocal() { worldGroup.updateMatrixWorld(true); return worldGroup.worldToLocal(feetWorld()); }
  function startAim() {
    if (S.mode !== 'table') return;
    S.aim = true; setStatus('Point at a block top and pull the trigger (or click) to land there. Press again to land by the little blue figure.');
  }
  function standable(x, y, z) {   // can you stand on top of block (x,y,z)?
    if (!C.inBounds(x, y, z) || C.get(world, x, y, z) === C.AIR) return false;
    return C.get(world, x, y + 1, z) === C.AIR && C.get(world, x, y + 2, z) === C.AIR;
  }
  function shrinkAtPawn() { const p = S.pawn; if (!standable(p.x, p.y, p.z)) { const t = topOf(p.x, p.z); if (t < 0) return; p.y = t; } startShrink(p.x, p.y, p.z); }
  function topOf(x, z) { for (let y = C.H - 1; y >= 0; y--) if (C.get(world, x, y, z) !== C.AIR) return y; return -1; }
  function startShrink(x, y, z) {
    if (S.mode !== 'table' || anim) return false;
    if (!standable(x, y, z)) { Sfx.bonk(); setStatus('No room to stand there. Pick a block top with open sky above it.'); return false; }
    S.pawn = { x, y, z }; S.aim = false;
    universe.updateMatrixWorld(true);
    const P = worldGroup.localToWorld(V3(x + 0.5, y + 1, z + 0.5));   // universe is identity at table scale
    const P0 = universe.worldToLocal(P.clone());
    rigSaved = rigEl.object3D.position.clone();
    anim = { kind: 'shrink', t: 0, dur: 2.4, P: P0, from: P.clone(), to: feetWorld(), k0: 1, k1: LIFE_K };
    S.mode = 'shrinking'; Sfx.shrink(); setPanelActive(hintPanel, false); hintPanel.el.object3D.visible = false;
    pawn.visible = false; dirtyPanels();
    return true;
  }
  function startGrow() {
    if (S.mode !== 'life' || anim) return false;
    const rig = rigEl.object3D;
    const delta = (rigSaved || RIG_START).clone().sub(rig.position);
    rig.position.add(delta); universe.position.add(delta);
    universe.updateMatrixWorld(true);
    const feet = feetWorld();
    const P = universe.worldToLocal(feet.clone());
    anim = { kind: 'grow', t: 0, dur: 2.4, P, from: feet, to: P.clone(), k0: LIFE_K, k1: 1 };
    S.mode = 'growing'; Sfx.grow(); dirtyPanels();
    return true;
  }
  function stepAnim(dt) {
    if (!anim) return;
    anim.t = Math.min(1, anim.t + dt / anim.dur);
    const e = ease(anim.t);
    const k = anim.k0 * Math.pow(anim.k1 / anim.k0, e);
    const F = anim.from.clone().lerp(anim.to, e);
    universe.scale.setScalar(k);
    universe.position.copy(F).addScaledVector(anim.P, -k);
    if (anim.t >= 1) {
      const kind = anim.kind; anim = null;
      if (kind === 'shrink') {
        S.mode = 'life'; S.shrinks++; groundY = rigEl.object3D.position.y; Sfx.land();
        setStatus('You are 1 block tall... well, 2. Walk with the left stick (or W A S D). Teleport with the right stick. GROW ME takes you back.');
      } else {
        S.mode = 'table'; universe.position.set(0, 0, 0); universe.scale.setScalar(1);
        rigEl.object3D.position.y = 0; pawn.visible = true;
        setStatus('Back at the workbench.');
      }
      dirtyPanels();
    }
  }

  /* ---------------- moving: walk, step, fall, teleport, snap turn ---------------- */
  let groundY = 0;
  function moveRig(dx, dz) {
    const rig = rigEl.object3D;
    if (S.mode === 'table') {
      const c = camWorld();
      let nx = c.x + dx, nz = c.z + dz;
      nx = Math.max(ROOM.x0 + 0.4, Math.min(ROOM.x1 - 0.4, nx)); nz = Math.max(ROOM.z0 + 0.4, Math.min(ROOM.z1 - 0.4, nz));
      const rx = nx - TABLE_C.x, rz = nz - TABLE_C.z, d = Math.hypot(rx, rz), minD = TABLE_R + 0.22;
      if (d < minD) { nx = TABLE_C.x + rx / d * minD; nz = TABLE_C.z + rz / d * minD; }
      rig.position.x += nx - c.x; rig.position.z += nz - c.z;
      return;
    }
    if (S.mode !== 'life') return;
    // life size: walk on block tops, step up one block, fall down holes, walls stop you
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
    for (let s = 0; s < steps; s++) {
      const fw = feetWorld(); const tw = fw.clone().add(V3(dx / steps, 0, dz / steps));
      const fl = worldGroup.worldToLocal(fw.clone()), tl = worldGroup.worldToLocal(tw.clone());
      if (tl.x < 0.25 || tl.x > C.W - 0.25 || tl.z < 0.25 || tl.z > C.D - 0.25) return;
      const top = groundAt(tl.x, tl.z, fl.y);
      if (top === null) return;
      rig.position.x += tw.x - fw.x; rig.position.z += tw.z - fw.z;
      groundY = worldGroup.localToWorld(V3(tl.x, top, tl.z)).y;
    }
  }
  function groundAt(x, z, footY) {
    const cx = Math.floor(x), cz = Math.floor(z);
    for (let yy = Math.min(C.H - 1, Math.floor(footY + 0.5)); yy >= -1; yy--) {
      const solid = yy < 0 ? true : C.get(world, cx, yy, cz) !== C.AIR;
      if (!solid) continue;
      const top = yy + 1;
      if (C.get(world, cx, top, cz) !== C.AIR || C.get(world, cx, top + 1, cz) !== C.AIR) return null;
      return top;
    }
    return 0;
  }
  function settleGround(dt) {
    if (S.mode !== 'life') return;
    // re-check what's under your feet (you may have broken it)
    const fl = feetLocal();
    const cx = Math.floor(fl.x), cz = Math.floor(fl.z);
    let top = 0; for (let y = Math.min(C.H - 1, Math.floor(fl.y + 0.5)); y >= 0; y--) if (C.get(world, cx, y, cz) !== C.AIR) { top = y + 1; break; }
    const want = worldGroup.localToWorld(V3(fl.x, top, fl.z)).y;
    const rig = rigEl.object3D;
    groundY = want;
    const d = groundY - rig.position.y;
    if (Math.abs(d) < 0.002) { rig.position.y = groundY; return; }
    rig.position.y += d > 0 ? Math.min(d, dt * 6) : Math.max(d, -dt * 9);
  }
  function snapTurn(a) {
    const rig = rigEl.object3D, c0 = camWorld();
    rig.rotation.y += a; rig.updateMatrixWorld(true);
    const c1 = camWorld(); rig.position.x += c0.x - c1.x; rig.position.z += c0.z - c1.z;
  }
  let arc = { on: false, target: null };
  function updateArc() {
    const ray = pointerRay('right');
    arc.target = null;
    if (!ray) { arcLine.visible = false; arcRing.visible = false; return; }
    const pts = []; const p = ray.origin.clone(), v = ray.direction.clone().multiplyScalar(9); const g = V3(0, -9.8, 0); const dt = 0.035;
    let found = null;
    for (let i = 0; i < 70 && !found; i++) {
      pts.push(p.clone());
      const np = p.clone().addScaledVector(v, dt); v.addScaledVector(g, dt);
      const seg = np.clone().sub(p); const len = seg.length();
      const h = voxelHit({ origin: p, direction: seg.clone().normalize() }, len);
      if (h) { if (h.ny === 1 && standable(h.x, h.y, h.z)) found = h; else break; }
      p.copy(np);
      if (p.y < -50) break;
    }
    const pos = arcLine.geometry.attributes.position;
    for (let i = 0; i < 70; i++) { const q = pts[Math.min(i, pts.length - 1)]; pos.setXYZ(i, q.x, q.y, q.z); }
    pos.needsUpdate = true; arcLine.geometry.setDrawRange(0, pts.length); arcLine.visible = true;
    arcLine.material.color.set(found ? '#7be3a6' : '#ff7b6b');
    if (found) {
      arc.target = found;
      const w = worldGroup.localToWorld(V3(found.x + 0.5, found.y + 1.02, found.z + 0.5));
      arcRing.position.copy(w); arcRing.visible = true;
    } else arcRing.visible = false;
  }
  function teleportTo(h) {
    if (!h) return;
    const w = worldGroup.localToWorld(V3(h.x + 0.5, h.y + 1, h.z + 0.5));
    const c = camWorld(), rig = rigEl.object3D;
    rig.position.x += w.x - c.x; rig.position.z += w.z - c.z; rig.position.y = w.y; groundY = w.y;
    Sfx.teleport(); buzz(hands.right, 0.3, 30);
  }

  /* ---------------- per-frame pointer feedback ---------------- */
  function showFeedback() {
    const usingHands = connected.right || connected.left;
    const placer = usingHands ? 'right' : 'mouse';
    const hp = S.mode === 'table' || S.mode === 'life' ? pointerHit(placer) : null;
    ghost.visible = false; hoverBox.visible = false; breakBox.visible = false;
    if (S.aim) {
      if (hp && hp.ny === 1 && standable(hp.x, hp.y, hp.z)) { pawn.position.set(hp.x + 0.5, hp.y + 1, hp.z + 0.5); pawnRing.material.color.set('#7be3a6'); }
      else pawnRing.material.color.set('#58dcff');
    } else if (hp) {
      const c = C.placeTarget(hp);
      hoverBox.position.set(hp.x + 0.5, hp.y + 0.5, hp.z + 0.5); hoverBox.visible = true;
      if (C.inBounds(c.x, c.y, c.z)) {
        ghost.position.set(c.x + 0.5, c.y + 0.5, c.z + 0.5); ghost.visible = true;
        const b = C.BLOCKS[S.block]; ghost.material.color.copy(srgb(b.side)); ghost.material.opacity = b.alpha ? 0.35 : 0.55;
      }
    }
    if (usingHands && !S.aim) {
      const hb = pointerHit('left');
      if (hb) { breakBox.position.set(hb.x + 0.5, hb.y + 0.5, hb.z + 0.5); breakBox.visible = true; }
    }
    if (!S.aim && S.mode === 'table') pawn.position.set(S.pawn.x + 0.5, S.pawn.y + 1, S.pawn.z + 0.5);
  }
  const _end = V3(0, 0, 0);
  function updateLasers() {
    ['left', 'right'].forEach(w => {
      const L = laserLines[w]; const ray = pointerRay(w);
      const h = hands[w]; if (h && h.getObject3D('line')) h.getObject3D('line').visible = false;   // we draw our own, cut at the block
      if (!ray || (w === 'right' && arc.on)) { L.visible = false; L.userData.dot.visible = false; return; }
      let d = Math.min(panelDistance(w), 12);
      const vh = voxelHit(ray, reach()); if (vh && vh.worldDist < d) d = vh.worldDist;
      _end.copy(ray.origin).addScaledVector(ray.direction, d);
      const pos = L.geometry.attributes.position; pos.setXYZ(0, ray.origin.x, ray.origin.y, ray.origin.z); pos.setXYZ(1, _end.x, _end.y, _end.z); pos.needsUpdate = true;
      L.geometry.computeBoundingSphere(); L.visible = true; L.userData.dot.visible = true;
      L.userData.dot.position.copy(_end); L.userData.dot.scale.setScalar(Math.max(0.6, d * 0.6));
    });
  }

  /* ---------------- the A-Frame component ---------------- */
  AFRAME.registerComponent('voxel-workshop', {
    init() {
      sceneEl = this.el.sceneEl; universeEl = this.el; universe = this.el.object3D;
      rigEl = document.querySelector('#rig'); camEl = document.querySelector('#cam');
      hands.left = document.querySelector('#hand-left'); hands.right = document.querySelector('#hand-right');
      window.VoxelVR = api;
      const boot = document.getElementById('boot');
      loadCore().then(core => {
        C = core; world = loadWorld();
        buildRoom(universe); buildTable(universe); lights.shelves(); buildPalette(); buildDoor(); buildPanels();
        buildPointers();
        rebuild();
        S.block = id('Planks');
        updatePaletteCubes();
        setStatus(S.loadedFrom === 'save' ? 'Your saved world is on the table. Build, then SHRINK ME to walk inside it.' : 'Welcome! A little village is waiting. Change anything and it saves for the flat Voxel Builder too.');
        if (S.firstVisit) S.pawn = { x: 15, y: 0, z: 28 }; else { const t = topOf(16, 30); S.pawn = { x: 16, y: Math.max(0, t), z: 30 }; }
        this.bindInput();
        if (boot) boot.style.display = 'none';
        if (!sceneEl.is('vr-mode')) { const lc = camEl.components['look-controls']; if (lc && lc.pitchObject) lc.pitchObject.rotation.x = -24 * Math.PI / 180; }
        api.ready = true;
      }).catch(err => {
        coreErr = String(err && err.message || err);
        if (boot) { boot.textContent = 'The workshop could not load the Voxel Builder rules (' + coreErr + '). Open this page from the site (http), not as a file.'; boot.classList.add('err'); }
        console.error('voxel-vr:', coreErr);
      });
      sceneEl.addEventListener('enter-vr', () => { S.inVR = sceneEl.is('vr-mode'); dirtyPanels(); });
      sceneEl.addEventListener('exit-vr', () => { S.inVR = false; dirtyPanels(); });
      // Storage changes from the flat page in another tab: pick them up
      window.addEventListener('storage', e => {
        if (e.key !== SAVE_KEY || !C || !e.newValue || e.newValue === S.lastSave) return;
        const w = C.parse(e.newValue); if (!w) return;
        world = w; S.lastSave = e.newValue; rebuild(); setStatus('Updated from the flat Voxel Builder.');
      });
    },
    bindInput() {
      // ---- controllers ----
      ['left', 'right'].forEach(w => {
        const h = hands[w];
        h.addEventListener('controllerconnected', () => { connected[w] = true; S.inVR = true; dirtyPanels(); if (w === 'left') setPanelActive(wristPanel, true); });
        h.addEventListener('controllerdisconnected', () => { connected[w] = false; if (w === 'left') setPanelActive(wristPanel, false); });
        h.addEventListener('thumbstickmoved', e => { sticks[w].x = e.detail.x; sticks[w].y = e.detail.y; });
        h.addEventListener('triggerdown', () => { Sfx.unlock(); trigger(w, h); });
        h.addEventListener('gripdown', () => {
          if (S.mode !== 'table') return;
          const p = V3(0, 0, 0); h.object3D.getWorldPosition(p);
          grip[w] = { a0: Math.atan2(p.x - TABLE_C.x, p.z - TABLE_C.z), t0: S.tableAngle }; S.tableAngleTarget = null; buzz(h, 0.2, 20);
        });
        h.addEventListener('gripup', () => { grip[w] = null; });
      });
      hands.right.addEventListener('abuttondown', () => {
        if (S.mode === 'life') return startGrow();
        if (S.mode !== 'table') return;
        const hit = pointerHit('right');
        if (hit && hit.ny === 1 && standable(hit.x, hit.y, hit.z)) startShrink(hit.x, hit.y, hit.z); else if (S.aim) shrinkAtPawn(); else startAim();
      });
      hands.right.addEventListener('bbuttondown', undo);
      hands.left.addEventListener('xbuttondown', () => cycleBlock(-1));
      hands.left.addEventListener('ybuttondown', () => cycleBlock(1));
      // ---- mouse ----
      const canvas = sceneEl.canvas;
      canvas.addEventListener('contextmenu', e => e.preventDefault());
      canvas.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); mouse.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); mouse.inside = true; });
      canvas.addEventListener('mouseleave', () => { mouse.inside = false; });
      canvas.addEventListener('mousedown', e => { Sfx.unlock(); mouse.down = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button, shift: e.shiftKey }; });
      canvas.addEventListener('mouseup', e => {
        const d = mouse.down; mouse.down = null; if (!d) return;
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 700) return;   // that was a drag-to-look
        const r = canvas.getBoundingClientRect(); mouse.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); mouse.inside = true;
        act('mouse', d.b === 2 || d.shift ? 'break' : 'place', null);
      });
      // ---- keys ----
      this.keys = {};
      window.addEventListener('keydown', e => {
        if (e.repeat && !/^(Key[WASD]|Arrow)/.test(e.code)) return;
        this.keys[e.code] = true; Sfx.unlock();
        if (/^Digit[0-9]$/.test(e.code)) { const n = +e.code.slice(5); selectBlock(n === 0 ? 10 : n); }
        else if (e.code === 'KeyQ') turnTable(Math.PI / 4);
        else if (e.code === 'KeyE') turnTable(-Math.PI / 4);
        else if (e.code === 'KeyZ') undo();
        else if (e.code === 'KeyN') toggleNight();
        else if (e.code === 'KeyG') {
          if (S.mode === 'life') startGrow();
          else if (S.mode === 'table') { const h = pointerHit('mouse'); if (h && h.ny === 1 && standable(h.x, h.y, h.z)) startShrink(h.x, h.y, h.z); else shrinkAtPawn(); }
        } else if (e.code === 'KeyT' && S.mode === 'life') { const h = pointerHit('mouse'); if (h && h.ny === 1 && standable(h.x, h.y, h.z)) teleportTo(h); }
        else if (e.code === 'Escape' && S.aim) { S.aim = false; setStatus('Okay, staying big.'); }
      });
      window.addEventListener('keyup', e => { this.keys[e.code] = false; });
    },
    tick(time, delta) {
      if (!C || !world) return;
      const dt = Math.min(0.05, delta / 1000);
      stepAnim(dt);
      // day / night fade
      if (Math.abs(S.day - S.dayTarget) > 0.001) {
        S.day += Math.sign(S.dayTarget - S.day) * Math.min(Math.abs(S.dayTarget - S.day), dt / 1.4);
        worldUniforms.uDay.value = S.day;
        windowNight.material.opacity = 1 - S.day;
        lights.hemi.intensity = 0.16 + 1.44 * S.day; lights.sun.intensity = 0.03 + 1.37 * S.day; lights.lamp.intensity = 0.75 + 0.45 * S.day;
        lights.hemi.color.set(S.day > 0.5 ? 0xfff1dd : 0x9fb0ff);
        lights.clouds.material.opacity = S.day;
      }
      cloudTex.offset.x += dt * 0.004;
      tickHalos();
      // table turning: grip-and-swing, right stick, Q/E, panel buttons
      if (S.mode === 'table') {
        ['left', 'right'].forEach(w => {
          if (!grip[w]) return; const p = V3(0, 0, 0); hands[w].object3D.getWorldPosition(p);
          S.tableAngle = grip[w].t0 + (Math.atan2(p.x - TABLE_C.x, p.z - TABLE_C.z) - grip[w].a0);
        });
        if (Math.abs(sticks.right.x) > 0.25 && !grip.left && !grip.right) { S.tableAngle -= sticks.right.x * dt * 1.6; S.tableAngleTarget = null; }
        if (S.tableAngleTarget !== null) {
          const d = S.tableAngleTarget - S.tableAngle; S.tableAngle += d * Math.min(1, dt * 7);
          if (Math.abs(d) < 0.002) { S.tableAngle = S.tableAngleTarget; S.tableAngleTarget = null; }
        }
        turntable.rotation.y = S.tableAngle;
      }
      // walking: left stick + keys, direction from the real view camera
      const view = camEl.getObject3D('camera') || camEl.object3D;
      const fwd = V3(0, 0, 0); view.getWorldDirection(fwd); fwd.multiplyScalar(-1); fwd.y = 0; // negated: the entity Group's +Z points behind the view if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
      const right = V3(0, 0, 0).crossVectors(fwd, V3(0, 1, 0));
      const k = this.keys || {};
      let mx = sticks.left.x, my = sticks.left.y;
      if (k.KeyW || k.ArrowUp) my -= 1; if (k.KeyS || k.ArrowDown) my += 1; if (k.KeyA || k.ArrowLeft) mx -= 1; if (k.KeyD || k.ArrowRight) mx += 1;
      if (Math.abs(mx) > 0.12 || Math.abs(my) > 0.12) {
        const sp = (S.mode === 'life' ? 2.6 : 1.8) * dt;
        moveRig((right.x * mx - fwd.x * my) * sp, (right.z * mx - fwd.z * my) * sp);
      }
      settleGround(dt);
      // right stick at life size: push forward to aim a teleport arc, release to go; flick sideways to snap-turn 45°
      if (S.mode === 'life' && connected.right) {
        const sx = sticks.right.x, sy = sticks.right.y;
        if (sy < -0.6) { arc.on = true; updateArc(); }
        else if (arc.on && sy > -0.3) { arc.on = false; arcLine.visible = false; arcRing.visible = false; if (arc.target) teleportTo(arc.target); }
        if (Math.abs(sx) > 0.75 && !this.snapLatch) { this.snapLatch = true; snapTurn(sx > 0 ? -Math.PI / 4 : Math.PI / 4); }
        if (Math.abs(sx) < 0.3) this.snapLatch = false;
      } else if (arc.on) { arc.on = false; arcLine.visible = false; arcRing.visible = false; }
      // pointer feedback, lasers, effects
      showFeedback(); updateLasers();
      if (popT > 0) { popT -= dt * 4; popBox.scale.setScalar(1 + 0.25 * (1 - popT)); popBox.material.opacity = Math.max(0, popT) * 0.7; if (popT <= 0) popBox.visible = false; }
      particles.forEach(p => { if (!p.m.visible) return; p.life -= dt; p.v.y -= 18 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 8; p.m.rotation.z += dt * 6; if (p.life <= 0) p.m.visible = false; });
      // the selected palette cube floats and spins; the mini-me bobs
      const sel = paletteCubes.find(p => p.t === S.block);
      if (sel) { sel.el.object3D.position.y = TABLE_TOP + 0.075 + Math.sin(time / 400) * 0.012; sel.el.object3D.rotation.y = time / 900; sel.el.object3D.scale.setScalar(1.25); }
      if (paletteLabel.userData.lab && sceneEl.camera) paletteLabel.userData.lab.lookAt(camWorld());
      if (pawn.visible) { pawn.children[0].position.y = 0.66 + Math.sin(time / 300) * 0.05; pawnRing.material.opacity = 0.55 + 0.35 * Math.sin(time / 250); }
      lights.bulbs.forEach(b => { b.material.color.set(S.day < 0.5 ? '#ffe2a8' : '#fff0c8'); });
      // panels: wrist in VR; pocket on desktop when tiny
      const showPocket = !connected.left && S.mode === 'life';
      if (pocketPanel.el.object3D.visible !== showPocket) setPanelActive(pocketPanel, showPocket);
      if (S.wipeArm && performance.now() - S.wipeArm.t > 4000) { S.wipeArm = 0; dirtyPanels(); }
      panels.forEach(p => { if (p.dirty && (p.el.object3D.visible || p === hintPanel)) p.render(); });
    }
  });
  function trigger(w, h) {
    if (S.mode !== 'table' && S.mode !== 'life') return;
    if (panelDistance(w) < Infinity) {
      const vh = pointerRay(w) && voxelHit(pointerRay(w), reach());
      if (!vh || panelDistance(w) < vh.worldDist) return;     // the panel gets this click
    }
    act(w, w === 'left' ? 'break' : 'place', h);
  }
  function act(which, kind, handEl) {
    if (S.mode !== 'table' && S.mode !== 'life') return false;
    const hit = pointerHit(which);
    if (S.aim) {
      if (hit && hit.ny === 1) return startShrink(hit.x, hit.y, hit.z);
      Sfx.bonk(); return false;
    }
    if (!hit) return false;
    return kind === 'break' ? breakAt(hit, handEl) : placeAt(hit, handEl);
  }
  function buildPointers() {
    ['left', 'right'].forEach(w => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, -1], 3));
      const L = new THREE.Line(g, new THREE.LineBasicMaterial({ color: w === 'right' ? '#ffd27a' : '#ff8a6a', transparent: true, opacity: 0.85 }));
      L.frustumCulled = false; L.visible = false;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), new THREE.MeshBasicMaterial({ color: w === 'right' ? '#fff3c4' : '#ffb59e' }));
      dot.visible = false; sceneEl.object3D.add(L); sceneEl.object3D.add(dot); L.userData.dot = dot; laserLines[w] = L;
    });
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(new Array(70 * 3).fill(0), 3));
    arcLine = new THREE.Line(ag, new THREE.LineBasicMaterial({ color: '#7be3a6' })); arcLine.frustumCulled = false; arcLine.visible = false; sceneEl.object3D.add(arcLine);
    arcRing = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 32), new THREE.MeshBasicMaterial({ color: '#7be3a6', side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }));
    arcRing.rotation.x = -Math.PI / 2; arcRing.visible = false; sceneEl.object3D.add(arcRing);
    // the block you're holding, on the right controller
    handBlock = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035), blockMaterials(S.block));
    handBlock.position.set(0, 0.035, 0.02); hands.right.object3D.add(handBlock);
  }

  /* ---------------- test + debug hooks (used by the headless checks) ---------------- */
  const api = {
    ready: false,
    error: () => coreErr,
    state: () => ({ mode: S.mode, block: S.block, blockName: C && C.BLOCKS[S.block].name, day: S.day, dayTarget: S.dayTarget, tableAngle: S.tableAngle, aim: S.aim, pawn: S.pawn,
      blocks: stats.blocks, faces: faceCount, coreFaces: C && C.buildMesh(world).faceCount, undo: S.undo.length, status: S.status, loadedFrom: S.loadedFrom, firstVisit: S.firstVisit,
      universeScale: universe.scale.x, rig: rigEl.object3D.position.toArray(), feetLocal: C ? feetLocal().toArray() : null, edits: S.edits, shrinks: S.shrinks }),
    get: (x, y, z) => C.get(world, x, y, z),
    serialize: () => C.serialize(world),
    // aim the desktop camera at a block-space point and act through the real mouse path
    worldToScreen(x, y, z) { worldGroup.updateMatrixWorld(true); const p = worldGroup.localToWorld(V3(x, y, z)).project(sceneEl.camera); return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, z: p.z }; },
    lookAt(x, y, z) {   // turn the desktop view so the block-space point is dead ahead
      worldGroup.updateMatrixWorld(true); const target = worldGroup.localToWorld(V3(x, y, z)); const c = camWorld();
      const d = target.sub(c); const lc = camEl.components['look-controls'];
      const yaw = Math.atan2(-d.x, -d.z) - rigEl.object3D.rotation.y, pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      lc.yawObject.rotation.y = yaw; lc.pitchObject.rotation.x = pitch; camEl.object3D.updateMatrixWorld(true);
    },
    screenOf(elId) { const el = document.getElementById(elId); if (!el) return null; const v = V3(0, 0, 0); el.object3D.getWorldPosition(v); v.project(sceneEl.camera); return { x: (v.x + 1) / 2, y: (1 - v.y) / 2, z: v.z }; },
    panelButtonScreen(name, idv) {
      const p = panels.find(q => q.name === name); const h = p && p.hits.find(b => b.id === idv); if (!h) return null;
      const g = p.mesh.geometry.parameters; const u = (h.x + h.w / 2) / p.cw, v = (h.y + h.h / 2) / p.ch;
      p.mesh.updateMatrixWorld(true); const w = V3((u - 0.5) * g.width, (0.5 - v) * g.height, 0).applyMatrix4(p.mesh.matrixWorld).project(sceneEl.camera);
      return { x: (w.x + 1) / 2, y: (1 - w.y) / 2, z: w.z };
    },
    roomOf(x, y, z) { worldGroup.updateMatrixWorld(true); return worldGroup.localToWorld(V3(x, y, z)).toArray(); },
    rigRotationDeg: () => rigEl.object3D.rotation.y * 180 / Math.PI,
    look(pitchDeg, yawDeg) { const lc = camEl.components['look-controls']; lc.pitchObject.rotation.x = pitchDeg * Math.PI / 180; lc.yawObject.rotation.y = yawDeg * Math.PI / 180; },
    setRig(x, z) { rigEl.object3D.position.x = x; rigEl.object3D.position.z = z; },
    rayAct(ox, oy, oz, dx, dy, dz, kind) {   // a controller-style ray in room space
      const ray = new THREE.Ray(V3(ox, oy, oz), V3(dx, dy, dz).normalize()); const hit = voxelHit(ray, reach());
      if (!hit) return false; return kind === 'break' ? breakAt(hit, null) : placeAt(hit, null);
    },
    press, selectBlock, undo, toggleNight, startShrink, startGrow, shrinkAtPawn, teleportTo: (x, y, z) => teleportTo({ x, y, z }),
    move: (dx, dz) => moveRig(dx, dz), snapTurn,
    finishAnim() { let n = 0; while (anim && n++ < 400) stepAnim(0.05); },
    panelHits: (name) => { const p = panels.find(q => q.name === name); return p ? p.hits.map(h => ({ id: h.id, u: (h.x + h.w / 2) / p.cw, v: 1 - (h.y + h.h / 2) / p.ch })) : []; },
    clickPanel(name, idv) { const p = panels.find(q => q.name === name); const h = p && p.hits.find(b => b.id === idv); if (!h) return false; p.click({ x: (h.x + h.w / 2) / p.cw, y: 1 - (h.y + h.h / 2) / p.ch }); return true; },
    lightAt: (x, y, z) => { const L = computeLight(world); const i = C.idx(x, y, z); return { sky: L.sky[i], glow: L.glow[i] }; },
    proofs: () => C.runProofs ? C.runProofs('', '').filter(r => r.result !== 'PASS').map(r => r.name) : null
  };
})();
