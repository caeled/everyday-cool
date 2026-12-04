/* Robot Builders Lab, VR (vr.html).
   A reading screen shows the real course pages (parsed from course.html and module-1..9.html, so the VR room
   never drifts from the 2D lessons). Opening the Geometry Stage lights a full-size 200 x 200 cm field where a
   3D robot follows exactly the Geometry Bench rules: the same RobotGeometry.turn / drive / guidance / inField
   (assets/geometry.js), the same start (40, 40) heading 0, the same three missions, the same 5 cm goal and the
   same command notebook. Java is displayed for teaching, never evaluated: this is a JavaScript simulation.
   Room axes: +X = east, +Y = up, -Z = north. 1 cm on the field = 1 cm in the room.
   No iframes, no fullscreen requests, no per-frame page snapshots: every screen is a canvas that is redrawn
   only when something on it changes. */
(() => {
  'use strict';
  const G = window.RobotGeometry;
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const CM = 0.01;
  const FIELD_TOP = 0.40;                                        // stage height (m)
  const ORIGIN = new THREE.Vector3(-1.0, FIELD_TOP, -0.6);       // field (0, 0) = south-west corner
  const FIELD_C = new THREE.Vector3(0, FIELD_TOP, -1.6);
  const roomOf = (x, y, lift) => new THREE.Vector3(ORIGIN.x + x * CM, FIELD_TOP + (lift || 0), ORIGIN.z - y * CM);
  const START = { x: 40, y: 40, heading: 0 };
  const MISSIONS = [
    { id: 'diagonal', label: 'Across the field', target: { x: 140, y: 120 } },
    { id: 'north', label: 'Due north', target: { x: 40, y: 160 } },
    { id: 'west', label: 'Head back west', target: { x: 20, y: 40 } }
  ];
  const LIMITS = { turn: [-360, 360], drive: [-200, 200] };
  const FONT = 'Arial, Helvetica, sans-serif', MONO = '"DejaVu Sans Mono", Menlo, Consolas, monospace';
  const C = { ink: '#0f2a24', panel: '#132c26', panel2: '#1b3a33', line: '#3b9988', teal: '#5fd3bd', cream: '#fffdf7', paper: '#e9efe6', yellow: '#f5cc68', orange: '#e0713f', muted: '#a9c1b6', green: '#7be38f', red: '#ff7b6b' };
  const format = v => (Math.abs(v) < 0.05 ? 0 : v).toFixed(1);   // same as bench.js

  /* ---------------- lesson state: a faithful copy of bench.js ---------------- */
  const S = {
    mission: MISSIONS[0], pose: { ...START }, trail: [{ ...START }], commands: [], moves: [],
    feedback: 'Predict your first move, then test it.',
    input: { turn: '45', drive: '50' }, active: 'turn', fresh: true,
    stageLit: false, hint: false, model: 'robot', tab: 'course', page: 0
  };
  function resetMission() {
    S.pose = { ...START }; S.trail = [{ ...START }]; S.commands = []; S.moves = [];
    S.feedback = 'Predict your first move, then test it.';
    vis.queue = []; vis.cur = null; vis.pose = { ...START }; vis.trail = [{ ...START }]; vis.celebrated = false;
    placeTarget(); rebuildTrail(); applyRobotPose(); dirtyAll();
  }
  function execute(kind, value) {                      // bench.js execute(), line for line
    if (S.commands.length >= 100) { S.feedback = 'Your notebook is full. Reset this mission to start a new experiment.'; dirtyAll(); return false; }
    if (!Number.isFinite(value)) { S.feedback = 'Enter a finite number before moving.'; dirtyAll(); return false; }
    const next = G[kind](S.pose, value);
    if (!G.inField(next)) {
      S.feedback = `That move would end outside the field at (${format(next.x)}, ${format(next.y)}). No movement was made. Try a shorter distance or a different heading.`;
      fx.reject = 0.6; dirtyAll(); return false;
    }
    S.pose = next;
    if (kind === 'drive') S.trail.push({ ...S.pose });
    S.commands.push(kind === 'turn' ? `robot.turnLeft(${value});` : `robot.forward(${value});`);
    S.moves.push({ kind, value });
    const distance = G.guidance(S.pose, S.mission.target).distance;
    S.feedback = distance <= 5 ? `Target reached! You are ${format(distance)} cm away. What made your plan work?` : `${kind === 'turn' ? 'Turn' : 'Drive'} complete. You are ${format(distance)} cm from the target. Does that match your prediction?`;
    vis.queue.push({ kind, value, speed: 1 });
    dirtyAll(); return true;
  }
  function submit(kind) {                              // the form's reportValidity(): required, min, max
    const raw = S.input[kind].trim(), [lo, hi] = LIMITS[kind];
    const value = raw === '' || raw === '-' || raw === '.' ? NaN : Number(raw);
    if (!Number.isFinite(value)) { S.feedback = 'Enter a finite number before moving.'; dirtyAll(); return false; }
    if (value < lo || value > hi) {
      S.feedback = kind === 'turn' ? 'Turn angle must be from −360 to 360°. No movement was made.' : 'Drive distance must be from −200 to 200 cm. No movement was made.';
      dirtyAll(); return false;
    }
    return execute(kind, value);
  }
  function hintText() {                                 // bench.js hint, word for word
    const guide = G.guidance(S.pose, S.mission.target), t = S.mission.target;
    return guide.distance <= 5 ? 'You are within the 5 cm goal! Try another route or another mission.' : `From here: Δx = ${format(t.x - S.pose.x)} cm, Δy = ${format(t.y - S.pose.y)} cm. Face ${format(guide.heading)}° by turning ${format(guide.turn)}°, then drive about ${format(guide.distance)} cm. Rounded numbers may leave a tiny error.`;
  }

  /* ---------------- visual state: the 3D robot catches up with the lesson state ---------------- */
  const vis = { pose: { ...START }, trail: [{ ...START }], queue: [], cur: null, celebrated: false };
  const fx = { reject: 0, light: 0, celebrate: 0 };

  /* ---------------- canvas helpers + uv hit-tested screens (same pattern as Tonight's Sky vr.js) ---------------- */
  function tex(canvas) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function wrapLines(c, text, maxW) {
    const out = [];
    String(text).split('\n').forEach(par => {
      const words = par.split(' '); let line = '';
      for (const w of words) {
        const test = line ? line + ' ' + w : w;
        if (c.measureText(test).width > maxW && line) { out.push(line); line = w; } else line = test;
      }
      out.push(line);
    });
    return out;
  }
  function fillWrap(c, text, x, y, maxW, lh, maxLines) {
    let lines = wrapLines(c, text, maxW);
    if (maxLines && lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] += ' …'; }
    lines.forEach((ln, i) => c.fillText(ln, x, y + i * lh));
    return y + lines.length * lh;
  }
  function makeLabel(text, color, worldH, opts) {
    opts = opts || {};
    const px = 64, cv = document.createElement('canvas'), x = cv.getContext('2d');
    x.font = (opts.weight || '700') + ' ' + px + 'px ' + FONT;
    const w = Math.ceil(x.measureText(text).width) + 28;
    cv.width = w; cv.height = px + 28;
    x.font = (opts.weight || '700') + ' ' + px + 'px ' + FONT; x.textBaseline = 'middle'; x.textAlign = 'center';
    if (opts.bg) { x.fillStyle = opts.bg; rr(x, 0, 0, w, cv.height, 18); x.fill(); }
    x.fillStyle = color; x.fillText(text, w / 2, cv.height / 2 + 2);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(worldH * w / cv.height, worldH), new THREE.MeshBasicMaterial({ map: tex(cv), transparent: true, depthWrite: false }));
    m.renderOrder = 4;
    return m;
  }
  const uis = [];
  class UI {
    constructor(name, cw, ch, ww, wh, draw) {
      Object.assign(this, { name, cw, ch, draw, hits: [], hoverId: null, dirty: true });
      this.canvas = document.createElement('canvas'); this.canvas.width = cw; this.canvas.height = ch;
      this.ctx = this.canvas.getContext('2d'); this.texture = tex(this.canvas);
      this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: this.texture, transparent: true }));
      this.mesh.renderOrder = 10;
      const el = this.el = document.createElement('a-entity');
      el.classList.add('clickable'); el.id = 'ui-' + name;
      el.addEventListener('click', e => { const i = e.detail && e.detail.intersection; if (i && i.uv) this.click(i.uv); });
      uis.push(this);
    }
    render() { const c = this.ctx; this.hits = []; c.clearRect(0, 0, this.cw, this.ch); this.draw(c, this); this.texture.needsUpdate = true; this.dirty = false; }
    at(uv) { const x = uv.x * this.cw, y = (1 - uv.y) * this.ch; for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (h.action && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; }
    click(uv) { const h = this.at(uv); if (h) { h.action(); this.dirty = true; } }
    press(id) { const h = this.hits.find(k => k.id === id); if (!h) return false; this.click({ x: (h.x + h.w / 2) / this.cw, y: 1 - (h.y + h.h / 2) / this.ch }); return true; }
    hit(x, y, w, h, id, action) { this.hits.push({ x, y, w, h, id, action }); }
    button(x, y, w, h, label, action, o) {
      o = o || {}; const c = this.ctx, id = o.id || label, hov = this.hoverId === id;
      rr(c, x, y, w, h, Math.min(16, h / 4));
      c.fillStyle = o.on ? (o.color || C.yellow) : hov ? '#2c5a50' : (o.bg || C.panel2); c.fill();
      c.lineWidth = hov ? 6 : 3; c.strokeStyle = hov ? C.cream : o.on ? (o.color || C.yellow) : (o.border || C.line); c.stroke();
      c.fillStyle = o.on ? C.ink : (o.fg || C.cream);
      const size = o.size || 34; c.font = '700 ' + size + 'px ' + (o.mono ? MONO : FONT); c.textAlign = 'center'; c.textBaseline = 'middle';
      const lines = String(label).split('\n');
      lines.forEach((ln, i) => c.fillText(ln, x + w / 2, y + h / 2 + 2 + (i - (lines.length - 1) / 2) * size * 1.12));
      if (!o.disabled) this.hit(x, y, w, h, id, action);
      if (o.disabled) { c.fillStyle = 'rgba(10,20,18,.55)'; rr(c, x, y, w, h, Math.min(16, h / 4)); c.fill(); }
    }
  }
  const dirtyAll = () => uis.forEach(u => { u.dirty = true; });

  /* ---------------- the reading screen: real lesson pages, parsed once per page ---------------- */
  const TABS = [{ id: 'course', label: 'Course' }].concat([1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ id: 'm' + n, label: 'M' + n })), [{ id: 'stage', label: 'Geometry Stage' }]);
  const MODULE_TITLES = {};
  const docs = {};                                     // tab id -> { status, pages }
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
  function hrefAction(href) {
    if (!href) return null;
    const file = href.split('#')[0];
    if (file === 'geometry-bench.html') return () => openTab('stage');
    const m = /^module-(\d)\.html$/.exec(file); if (m) return () => openTab('m' + m[1]);
    if (file === 'course.html') return () => openTab('course');
    return null;
  }
  const SKIP_TAGS = new Set(['aside', 'nav', 'script', 'noscript', 'button', 'label', 'select', 'input', 'textarea']);
  function extractBlocks(doc, tabId) {
    const main = doc.querySelector('main'), out = []; let labNoted = false;
    if (!main) return out;
    const labNote = () => {
      if (labNoted || tabId === 'm4') return; labNoted = true;
      out.push({ t: 'labnote', text: 'This mission has a hands-on browser lab. Try it on the 2D page; the Geometry Stage in this room is the VR lab for robot position and moves.' });
    };
    const walk = el => {
      for (const n of el.children) {
        const tag = n.tagName.toLowerCase(), cls = n.classList;
        if (SKIP_TAGS.has(tag) || cls.contains('lesson-pagination') || cls.contains('badge')) continue;
        if (cls.contains('mini-bench') || tag === 'form') {
          const h = n.querySelector('h3'), p = n.querySelector(':scope > p:not([role])');
          if (h) out.push({ t: 'h3', text: clean(h.textContent) });
          if (p) out.push({ t: 'small', text: clean(p.textContent) });
          labNote(); continue;
        }
        if (tag === 'article') {
          const idx = n.querySelector('.course-index'), h = n.querySelector('h2'), p = n.querySelector('p'), a = n.querySelector('a');
          const title = clean(h && h.textContent), num = clean(idx && idx.textContent);
          if (num) MODULE_TITLES['m' + (+num)] = title;
          out.push({ t: 'courseItem', text: `${num}  ${title}`, sub: clean(p && p.textContent), action: hrefAction(a && a.getAttribute('href')) });
          continue;
        }
        if (tag === 'p' || (tag === 'div' && cls.contains('notice'))) {
          const kind = cls.contains('eyebrow') ? 'eyebrow' : cls.contains('lede') ? 'lede' : cls.contains('notice') ? 'notice' : cls.contains('small') ? 'small' : 'p';
          const text = clean(n.textContent); if (text) out.push({ t: kind, text }); continue;
        }
        if (tag === 'h1' || tag === 'h2' || tag === 'h3') { const d = n.cloneNode(true); d.querySelectorAll('br').forEach(b => b.replaceWith(' ')); out.push({ t: tag, text: clean(d.textContent) }); continue; }
        if (tag === 'pre') { out.push({ t: 'code', text: n.textContent.replace(/\s+$/, '') }); continue; }
        if (tag === 'ol' || tag === 'ul') { Array.from(n.children).forEach((li, i) => out.push({ t: 'li', mark: tag === 'ol' ? (i + 1) + '.' : '•', text: clean(li.textContent) })); continue; }
        if (tag === 'details') {
          const s = n.querySelector('summary'); if (s) out.push({ t: 'summary', text: clean(s.textContent) });
          const d = document.createElement('div'); Array.from(n.children).filter(k => k !== s).forEach(k => d.appendChild(k.cloneNode(true))); walk(d); continue;
        }
        if (tag === 'strong') { out.push({ t: 'bold', text: clean(n.textContent) }); continue; }
        if (tag === 'a') {
          const href = n.getAttribute('href'), action = hrefAction(href);
          if (action) out.push({ t: 'link', text: /geometry-bench/.test(href) ? 'Open the Geometry Stage in this room →' : clean(n.textContent), action });
          continue;
        }
        if (tag === 'div' || tag === 'section') walk(n);
      }
    };
    walk(main);
    return out;
  }
  function stageBlocks(benchDoc) {
    let experiments = ['Turn 90° and drive 20 cm. Which coordinate changes?', 'Reset. Drive 20 cm, then turn 90°. Did turning move your robot?', 'Reach a target. Reset and find a different route to the same spot.'];
    if (benchDoc) { const li = benchDoc.querySelectorAll('.mentor li'); if (li.length) experiments = Array.from(li).map(l => clean(l.textContent)); }
    const b = [
      { t: 'eyebrow', text: 'PRACTICE LAB 01 / THE GEOMETRY STAGE' },
      { t: 'h1', text: 'Find your way.' },
      { t: 'lede', text: 'Turn. Drive. Check. Can you get within 5 cm of the target?' },
      { t: 'p', text: 'This is the Geometry Bench, built full size on the stage: the field is 200 × 200 cm and 1 cm on the floor is 1 real centimeter. East is 0°, north is 90°, west is 180°, and south is 270°. Positive turns go left (counterclockwise). Motion is ideal: no wheel slip or sensor noise yet.' },
      { t: 'h2', text: 'Drive the robot' },
      { t: 'li', mark: '1.', text: 'Pick a mission on the console: across the field (140, 120), due north (40, 160), or head back west (20, 40). The robot starts at (40, 40) facing east.' },
      { t: 'li', mark: '2.', text: 'Set a Turn angle (−360 to 360°) with the keypad or the quick buttons, then press TURN. Negative turn = right.' },
      { t: 'li', mark: '3.', text: 'Set a Drive distance (−200 to 200 cm), then press DRIVE. Negative drive = reverse; the heading stays the same.' },
      { t: 'li', mark: '4.', text: 'Read x, y, heading and distance on the big board behind the stage. The gold pad is the 5 cm goal: its radius is exactly 5 cm.' },
      { t: 'h2', text: 'Try three experiments.' }
    ];
    experiments.forEach((e, i) => b.push({ t: 'li', mark: (i + 1) + '.', text: e }));
    b.push({ t: 'h2', text: 'Connect it to Java' },
      { t: 'p', text: 'The console notebook writes each accepted move as robot.turnLeft(...) or robot.forward(...), and the board shows the pose as the Java variables from Module 4 (xCm, yCm, headingDeg, Math.hypot, Math.atan2).' },
      { t: 'small', text: 'Illustrative teaching API only. This stage runs a JavaScript simulation, not a Java compiler.' },
      { t: 'link', text: '← Read Module 4: Position & Geometry', action: () => openTab('m4') });
    return b;
  }

  /* layout: blocks -> line units -> two columns per page (a book spread) */
  const R = { W: 2048, H: 1280, top: 150, bottom: 1150, colW: 900, colX: [80, 1068] };
  const STYLE = {
    eyebrow: { font: '700 25px ' + FONT, lh: 36, color: C.teal, gap: 22 },
    h1: { font: '700 70px ' + FONT, lh: 80, color: C.cream, gap: 4 },
    lede: { font: '400 37px ' + FONT, lh: 50, color: '#d5e8de', gap: 14 },
    notice: { font: '400 29px ' + FONT, lh: 41, color: C.yellow, gap: 16, bar: C.yellow },
    h2: { font: '700 47px ' + FONT, lh: 58, color: C.yellow, gap: 30, keep: true },
    h3: { font: '700 39px ' + FONT, lh: 50, color: C.cream, gap: 22, keep: true },
    p: { font: '400 33px ' + FONT, lh: 47, color: '#eef4ee', gap: 14 },
    small: { font: '400 28px ' + FONT, lh: 39, color: C.muted, gap: 12 },
    bold: { font: '700 33px ' + FONT, lh: 47, color: C.cream, gap: 16, keep: true },
    li: { font: '400 33px ' + FONT, lh: 47, color: '#eef4ee', gap: 10, indent: 48 },
    code: { font: '400 29px ' + MONO, lh: 40, color: '#a7f0d6', gap: 16, indent: 22, bg: '#07120f' },
    summary: { font: '700 33px ' + FONT, lh: 47, color: C.yellow, gap: 18, keep: true },
    link: { font: '700 32px ' + FONT, lh: 70, color: C.ink, gap: 22, button: true },
    labnote: { font: 'italic 400 29px ' + FONT, lh: 41, color: C.muted, gap: 16, bar: C.line },
    courseItem: { font: '700 37px ' + FONT, lh: 50, color: C.cream, gap: 18, keep: true },
    courseSub: { font: '400 31px ' + FONT, lh: 43, color: C.muted, gap: 4, indent: 48 },
    error: { font: '400 34px ' + FONT, lh: 48, color: C.red, gap: 10 }
  };
  const measure = document.createElement('canvas').getContext('2d');
  function layout(blocks) {
    const units = [];
    blocks.forEach((b, bi) => {
      const st = STYLE[b.t] || STYLE.p; measure.font = st.font;
      const indent = (st.indent || 0) + (st.bar ? 24 : 0), w = R.colW - indent - (st.bg ? 22 : 0);
      let lines;
      if (b.t === 'code') {
        lines = b.text.split('\n').map(l => l.replace(/\t/g, '    '))
          .flatMap(l => { if (measure.measureText(l).width <= w) return [l]; return wrapLines(measure, l, w - 60).map((p, i) => (i ? '    ' : '') + p); });
      } else if (b.t === 'link') lines = [b.text];
      else lines = wrapLines(measure, b.t === 'summary' ? '+ ' + b.text : b.text, w);
      lines.forEach((text, li) => units.push({ b, bi, st, text, first: li === 0, last: li === lines.length - 1, mark: li === 0 ? b.mark : null }));
      if (b.t === 'courseItem' && b.sub) {
        const s2 = STYLE.courseSub; measure.font = s2.font;
        const sub = wrapLines(measure, b.sub, R.colW - 48);
        sub.forEach((text, li) => units.push({ b, bi, st: s2, text, first: li === 0, last: li === sub.length - 1, sub: true }));
      }
    });
    const cols = [[]]; let y = R.top;
    units.forEach((u, i) => {
      const gap = u.first ? u.st.gap : 0;
      let need = gap + u.st.lh;
      if (u.st.keep && u.last) { const nx = units[i + 1]; if (nx) need += nx.st.gap + nx.st.lh * 2; }
      if (y + need > R.bottom && cols[cols.length - 1].length) { cols.push([]); y = R.top; }
      if (cols[cols.length - 1].length) y += gap;
      cols[cols.length - 1].push({ u, y });
      y += u.st.lh;
    });
    const pages = []; for (let i = 0; i < cols.length; i += 2) pages.push([cols[i], cols[i + 1] || []]);
    return pages;
  }
  function loadTab(id) {
    if (docs[id]) return;
    docs[id] = { status: 'loading', pages: layout([{ t: 'p', text: 'Loading the lesson…' }]) };
    const url = id === 'course' ? 'course.html' : id === 'stage' ? 'geometry-bench.html' : `module-${id.slice(1)}.html`;
    fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(txt => {
      const d = new DOMParser().parseFromString(txt, 'text/html');
      docs[id] = { status: 'ok', pages: layout(id === 'stage' ? stageBlocks(d) : extractBlocks(d, id)) };
      reader.dirty = true;
    }).catch(err => {
      const blocks = id === 'stage' ? stageBlocks(null) : [{ t: 'h2', text: 'This page could not be loaded.' }, { t: 'error', text: `The reading screen reads ${url} from the course folder (${err && err.message || err}). Open this room from a web server (the collection's Serve.cmd or the live site), not straight from a file.` }];
      docs[id] = { status: 'error', pages: layout(blocks) };
      reader.dirty = true;
    });
  }
  function openTab(id) {
    S.tab = id; S.page = 0; loadTab(id);
    if (id === 'stage') lightStage(true);
    reader.dirty = true;
  }
  function turnPage(d) { const doc = docs[S.tab]; if (!doc) return; S.page = Math.max(0, Math.min(doc.pages.length - 1, S.page + d)); reader.dirty = true; }

  const reader = new UI('reader', R.W, R.H, 2.7, 2.7 * R.H / R.W, (c, ui) => {
    c.fillStyle = '#0d211c'; rr(c, 0, 0, R.W, R.H, 28); c.fill();
    c.strokeStyle = C.line; c.lineWidth = 6; rr(c, 3, 3, R.W - 6, R.H - 6, 26); c.stroke();
    let x = 40;
    TABS.forEach(t => {
      const w = t.id === 'stage' ? 330 : t.id === 'course' ? 170 : 118;
      ui.button(x, 26, w, 84, t.label, () => openTab(t.id), { id: 'tab:' + t.id, on: S.tab === t.id, color: t.id === 'stage' ? C.yellow : C.teal, size: 32, bg: t.id === 'stage' && !S.stageLit ? '#5a3020' : undefined, border: t.id === 'stage' ? C.yellow : undefined });
      x += w + 14;
    });
    const doc = docs[S.tab]; if (!doc) return;
    const n = doc.pages.length, page = doc.pages[Math.min(S.page, n - 1)];
    page.forEach((col, ci) => col.forEach(({ u, y }) => {
      const st = u.st, cx = R.colX[ci], x0 = cx + (st.indent || 0) + (st.bar ? 24 : 0);
      if (st.bg) { c.fillStyle = st.bg; c.fillRect(cx + (st.indent || 0) - 12, y - (u.first ? 10 : 0), R.colW - (st.indent || 0) + 12, st.lh + (u.first ? 10 : 0) + (u.last ? 10 : 0)); }
      if (st.bar) { c.fillStyle = st.bar; c.fillRect(cx, y, 6, st.lh); }
      if (st.button) {
        c.font = st.font; const w = Math.min(R.colW, c.measureText(u.text).width + 56);
        ui.button(cx, y, w, st.lh - 8, u.text, u.b.action, { id: 'link:' + u.bi, bg: C.yellow, fg: C.ink, border: C.yellow, size: 32 });
        return;
      }
      c.font = st.font; c.fillStyle = st.color; c.textAlign = 'left'; c.textBaseline = 'top';
      if ('letterSpacing' in c) c.letterSpacing = u.b.t === 'eyebrow' ? '4px' : '0px';
      if (u.mark) { c.fillStyle = C.teal; c.fillText(u.mark, x0 - 44, y + 2); c.fillStyle = st.color; }
      c.fillText(u.text, x0 + (st.bg ? 10 : 0), y + 2);
      if (u.b.t === 'courseItem' && u.b.action && u.first && !u.sub) {
        const id = 'item:' + u.bi;
        if (ui.hoverId === id) { c.strokeStyle = C.yellow; c.lineWidth = 4; c.strokeRect(cx - 14, y - 6, R.colW + 28, st.lh + 8); }
        c.fillStyle = C.yellow; c.fillText('→', cx + R.colW - 36, y + 2);
        ui.hit(cx - 14, y - 6, R.colW + 28, st.lh + 8, id, u.b.action);
      }
    }));
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    c.fillStyle = 'rgba(95,211,189,.25)'; c.fillRect(R.colX[1] - 46, R.top, 2, R.bottom - R.top);
    const by = 1170, bh = 86;
    ui.button(40, by, 230, bh, '◀  Page', () => turnPage(-1), { id: 'page:prev', disabled: S.page <= 0 });
    c.fillStyle = C.muted; c.font = '700 30px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(`page ${Math.min(S.page, n - 1) + 1} / ${n}`, 395, by + bh / 2);
    ui.button(520, by, 230, bh, 'Page  ▶', () => turnPage(1), { id: 'page:next', disabled: S.page >= n - 1 });
    if (S.tab === 'm4' || S.tab === 'stage') {
      ui.button(790, by, 870, bh, S.stageLit ? 'Stage is lit: drive the robot from the console →' : '★  Light the Geometry Stage  ★', () => lightStage(true), { id: 'cta:stage', bg: S.stageLit ? C.panel2 : C.orange, border: C.yellow, size: 34 });
    } else {
      c.fillStyle = C.muted; c.font = '400 28px ' + FONT; c.textAlign = 'left';
      c.fillText(S.tab === 'course' ? 'Java for Young Robot Builders · pick a module' : `Module ${S.tab.slice(1)}${MODULE_TITLES[S.tab] ? ' · ' + MODULE_TITLES[S.tab] : ''}`, 800, by + bh / 2);
    }
    ui.button(1700, by, 308, bh, '← The VR Zone', () => { window.location.href = '../vr-zone/index.html'; }, { id: 'exit:school', size: 30 });
  });

  /* ---------------- the console: missions, turn/drive, keypad, notebook ---------------- */
  function selectField(kind) { S.active = kind; S.fresh = true; }
  function keypad(k) {                                 // a headset has no keyboard, so the console has one
    let v = S.input[S.active];
    if (S.fresh && /^[0-9.]$/.test(k)) v = '';         // first digit after selecting a field replaces it
    if (k === '⌫') v = v.slice(0, -1);
    else if (k === 'C') v = '';
    else if (k === '±') v = v.startsWith('-') ? v.slice(1) : '-' + v;
    else if (k === '.') { if (!v.includes('.')) v = (v === '' || v === '-' ? v + '0' : v) + '.'; }
    else if (v.replace(/[-.]/g, '').length < 6) v = (v === '0' ? '' : v === '-0' ? '-' : v) + k;
    S.input[S.active] = v; S.fresh = false;
  }
  function nudge(kind, d) {
    const [lo, hi] = LIMITS[kind], cur = Number(S.input[kind]);
    const v = Math.max(lo, Math.min(hi, Math.round(((Number.isFinite(cur) ? cur : 0) + d) * 1e6) / 1e6));
    S.input[kind] = String(v); S.active = kind; S.fresh = true;
  }
  const K = { W: 1800, H: 1100 };
  const konsole = new UI('console', K.W, K.H, 1.42, 1.42 * K.H / K.W, (c, ui) => {
    c.fillStyle = '#0d211c'; rr(c, 0, 0, K.W, K.H, 26); c.fill(); c.strokeStyle = C.line; c.lineWidth = 6; rr(c, 3, 3, K.W - 6, K.H - 6, 24); c.stroke();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = C.cream; c.font = '700 44px ' + FONT; c.fillText('GEOMETRY STAGE CONSOLE', 34, 66);
    c.font = '700 26px ' + FONT; c.fillStyle = S.stageLit ? C.green : C.yellow; c.textAlign = 'right';
    c.fillText(S.stageLit ? '● STAGE LIT' : '○ STAGE DARK: open Geometry Stage on the screen', 1266, 64); c.textAlign = 'left';
    const L = 34, lab = (t, y) => { c.fillStyle = C.teal; c.font = '700 24px ' + FONT; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; if ('letterSpacing' in c) c.letterSpacing = '3px'; c.fillText(t, L, y); if ('letterSpacing' in c) c.letterSpacing = '0px'; };
    const dark = !S.stageLit;
    lab('01 / PICK YOUR MISSION', 122);
    MISSIONS.forEach((m, i) => ui.button(L + i * 312, 138, 296, 96, `${m.label}\n(${m.target.x}, ${m.target.y})`, () => { S.mission = m; resetMission(); }, { id: 'mission:' + m.id, on: S.mission === m, size: 29, disabled: dark }));
    ui.button(L + 3 * 312, 138, 296, 96, 'Reset this\nmission', () => resetMission(), { id: 'reset', size: 29, disabled: dark });
    const row = (kind, y, title, deltas, go) => {
      lab(title, y - 14);
      const on = S.active === kind;
      rr(c, L, y, 280, 100, 14); c.fillStyle = on ? '#fff8e7' : '#dfe8e0'; c.fill(); c.lineWidth = on ? 8 : 3; c.strokeStyle = on ? C.yellow : C.line; c.stroke();
      c.fillStyle = C.ink; c.font = '700 52px ' + MONO; c.textAlign = 'right'; c.textBaseline = 'middle';
      c.fillText((S.input[kind] || ' ') + (on && !S.fresh ? '_' : ''), L + 250, y + 52);
      c.font = '700 26px ' + FONT; c.textAlign = 'left'; c.fillStyle = C.muted; c.fillText(kind === 'turn' ? '°' : 'cm', L + 288, y + 84);
      ui.hit(L, y, 280, 100, 'field:' + kind, () => selectField(kind));
      deltas.forEach((d, i) => ui.button(L + 330 + i * 92, y + 8, 84, 84, (d > 0 ? '+' : '−') + Math.abs(d), () => nudge(kind, d), { id: `nudge:${kind}:${d}`, size: 27, disabled: dark }));
      const gx = L + 330 + deltas.length * 92 + 8;
      ui.button(gx, y, 1232 - gx, 100, go, () => { S.active = kind; S.fresh = true; submit(kind); }, { id: 'go:' + kind, bg: '#245c50', border: C.teal, size: 40, disabled: dark });
    };
    row('turn', 300, '02 / TURN ANGLE (−360 TO 360°) · NEGATIVE = RIGHT', [-90, -45, -10, -1, 1, 10, 45, 90], 'TURN');
    row('drive', 460, '03 / DRIVE DISTANCE (−200 TO 200 CM) · NEGATIVE = REVERSE', [-50, -10, -5, -1, 1, 5, 10, 50], 'DRIVE');
    lab('KEYPAD → ' + (S.active === 'turn' ? 'TURN ANGLE' : 'DRIVE DISTANCE'), 612);
    const keys = [['7', '8', '9', '⌫'], ['4', '5', '6', 'C'], ['1', '2', '3', '±'], ['0', '.', 'TURN', 'DRIVE']];
    keys.forEach((r, ri) => r.forEach((k, ki) => {
      const x = L + ki * 132, y = 628 + ri * 104;
      if (k === 'TURN' || k === 'DRIVE') ui.button(x, y, 124, 94, k === 'TURN' ? 'type\nturn' : 'type\ndrive', () => selectField(k.toLowerCase()), { id: 'kp:' + k, size: 24, on: S.active === k.toLowerCase(), color: C.teal });
      else ui.button(x, y, 124, 94, k, () => keypad(k), { id: 'kp:' + k, size: 44, mono: true });
    }));
    const fx0 = 590, fw = 642;
    rr(c, fx0, 628, fw, 200, 14); c.fillStyle = '#0a1a16'; c.fill();
    c.strokeStyle = /reached/.test(S.feedback) ? C.green : /outside|must|finite|full/.test(S.feedback) ? C.red : C.line; c.lineWidth = 4; c.stroke();
    c.fillStyle = C.cream; c.font = '400 29px ' + FONT; c.textAlign = 'left'; c.textBaseline = 'top';
    fillWrap(c, S.feedback, fx0 + 20, 646, fw - 40, 38, 5);
    ui.button(fx0, 846, 310, 84, S.hint ? 'Hide the hint' : 'Show the geometry hint', () => { S.hint = !S.hint; }, { id: 'hint', size: 26, on: S.hint, color: C.yellow });
    ui.button(fx0 + 332, 846, 310, 84, S.model === 'robot' ? 'Model: Robot  ⇄  Rover' : 'Model: Rover  ⇄  Robot', () => setModel(S.model === 'robot' ? 'rover' : 'robot'), { id: 'model', size: 26 });
    ui.button(fx0, 948, 310, 84, 'Replay my route', () => replay(), { id: 'replay', size: 26, disabled: dark || !S.moves.length });
    ui.button(fx0 + 332, 948, 310, 84, dark ? 'Light the stage' : '2D Geometry Bench', dark ? () => lightStage(true) : () => { window.location.href = 'geometry-bench.html'; }, { id: dark ? 'light' : 'bench2d', size: 26, bg: dark ? C.orange : undefined, border: dark ? C.yellow : undefined });
    const nx = 1290, nw = 476;
    rr(c, nx, 96, nw, 974, 16); c.fillStyle = '#07120f'; c.fill(); c.strokeStyle = C.line; c.lineWidth = 3; c.stroke();
    c.fillStyle = C.teal; c.font = '700 24px ' + FONT; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText('04 / COMMAND NOTEBOOK', nx + 22, 138);
    c.fillStyle = C.muted; c.font = '400 21px ' + FONT; c.textBaseline = 'top';
    let ny = fillWrap(c, 'Illustrative teaching API only. This stage runs a JavaScript simulation, not a Java compiler.', nx + 22, 152, nw - 44, 28);
    if (S.hint) {
      c.fillStyle = C.yellow; c.font = '700 24px ' + FONT; c.fillText('GEOMETRY HINT', nx + 22, ny + 10);
      c.fillStyle = C.cream; c.font = '400 23px ' + FONT; ny = fillWrap(c, hintText(), nx + 22, ny + 42, nw - 44, 31, 8);
      c.fillStyle = '#a7f0d6'; c.font = '400 22px ' + MONO; c.fillText('distance = √(Δx² + Δy²)', nx + 22, ny + 6); c.fillText('heading  = atan2(Δy, Δx)', nx + 22, ny + 36); ny += 76;
    }
    const lines = ['// Start: (40, 40), heading 0°'].concat(S.commands), room = Math.floor((1030 - ny - 14) / 34);
    const shown = lines.length > room ? ['// … ' + (lines.length - room + 1) + ' earlier lines'].concat(lines.slice(lines.length - room + 1)) : lines;
    c.font = '400 25px ' + MONO;
    shown.forEach((ln, i) => { c.fillStyle = ln.startsWith('//') ? C.muted : '#a7f0d6'; c.fillText(ln, nx + 22, ny + 14 + i * 34); });
    c.fillStyle = C.muted; c.font = '400 20px ' + FONT; c.textBaseline = 'alphabetic';
    c.fillText(S.commands.length >= 100 ? 'Notebook full: reset the mission to record a new experiment.' : `${S.commands.length} / 100 commands. Reset for a fresh experiment.`, nx + 22, 1058);
  });

  /* ---------------- the board behind the stage: telemetry + the Module 4 Java pose, live ---------------- */
  const B = { W: 1800, H: 760 };
  const board = new UI('board', B.W, B.H, 2.6, 2.6 * B.H / B.W, c => {
    const moving = !!(vis.cur || vis.queue.length), p = moving ? vis.pose : S.pose, t = S.mission.target, g = G.guidance(p, t);
    const heading = G.normalize(p.heading);
    c.fillStyle = S.stageLit ? '#0d211c' : '#081310'; rr(c, 0, 0, B.W, B.H, 26); c.fill();
    c.strokeStyle = S.stageLit ? C.teal : '#24453d'; c.lineWidth = 6; rr(c, 3, 3, B.W - 6, B.H - 6, 24); c.stroke();
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillStyle = S.stageLit ? C.yellow : '#55716a'; c.font = '700 46px ' + FONT;
    c.fillText(`MISSION: ${S.mission.label.toUpperCase()}  ·  TARGET (${t.x}, ${t.y})`, 40, 74);
    const tiles = [['x position', format(p.x) + ' cm'], ['y position', format(p.y) + ' cm'], ['Heading', format(heading) + '°'], ['To target', format(g.distance) + ' cm']];
    tiles.forEach(([k, v], i) => {
      const x = 40 + (i % 2) * 450, y = 110 + Math.floor(i / 2) * 230;
      rr(c, x, y, 430, 210, 18); c.fillStyle = '#123029'; c.fill();
      c.fillStyle = C.muted; c.font = '700 32px ' + FONT; c.fillText(k, x + 26, y + 52);
      c.fillStyle = i === 3 && g.distance <= 5 ? C.green : C.cream; c.font = '700 84px ' + FONT; c.fillText(v, x + 26, y + 160);
    });
    const jx = 960; rr(c, jx, 110, 800, 440, 18); c.fillStyle = '#07120f'; c.fill();
    c.font = '400 31px ' + MONO;
    const code = [
      ['// Module 4: the pose, live', C.muted],
      [`double xCm = ${format(p.x)};`, '#a7f0d6'], [`double yCm = ${format(p.y)};`, '#a7f0d6'], [`double headingDeg = ${format(heading)};`, '#a7f0d6'],
      [`double dx = ${t.x} - xCm;  // ${format(t.x - p.x)}`, '#cfe3d8'], [`double dy = ${t.y} - yCm;  // ${format(t.y - p.y)}`, '#cfe3d8'],
      [`Math.hypot(dx, dy)  // ${format(g.distance)} cm`, C.yellow],
      [`toDegrees(atan2(dy, dx))  // ${format(g.distance < 0.05 ? heading : g.heading)}°`, C.yellow]];
    code.forEach(([s, col], i) => { c.fillStyle = col; c.fillText(s, jx + 26, 166 + i * 50); });
    const dist = G.guidance(S.pose, t).distance, reached = dist <= 5 && !moving;
    rr(c, 40, 584, 1720, 140, 18); c.fillStyle = reached ? '#1f5a35' : '#123029'; c.fill();
    c.fillStyle = reached ? C.green : C.cream; c.font = '700 42px ' + FONT;
    c.fillText(reached ? `TARGET REACHED: ${format(dist)} cm from (${t.x}, ${t.y}), inside the 5 cm goal!` : (S.stageLit ? 'Predict. Turn. Drive. Check. Get within 5 cm of the target.' : 'The stage is dark. Open the Geometry Stage page on the reading screen.'), 70, 650);
    c.fillStyle = C.muted; c.font = '400 26px ' + FONT; c.fillText('JavaScript simulation of an ideal point robot. The Java above is for reading, not compiled.', 70, 700);
  });

  /* ---------------- 3D: room, stage, robot ---------------- */
  const lambert = (color, o) => new THREE.MeshLambertMaterial(Object.assign({ color }, o || {}));
  const basic = (color, o) => new THREE.MeshBasicMaterial(Object.assign({ color }, o || {}));
  const spots = [], beams = [], lampHeads = [], ledStrips = [], confetti = [], wheels = { robot: { L: [], R: [] }, rover: { L: [], R: [] } }, robots = {};
  let targetGroup, targetPad, targetBeam, targetLabel, trailGroup, liveSeg, guideLine, guideTex, robotRoot, led, hemi, stageSign;

  function fieldTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const x = cv.getContext('2d'), s = 2048 / 200;
    x.fillStyle = C.paper; x.fillRect(0, 0, 2048, 2048);
    for (let i = 0; i <= 200; i += 10) {
      x.strokeStyle = i % 50 === 0 ? '#809e91' : '#c6d5cd'; x.lineWidth = i % 50 === 0 ? 5 : 2;
      x.beginPath(); x.moveTo(i * s, 0); x.lineTo(i * s, 2048); x.stroke();
      x.beginPath(); x.moveTo(0, 2048 - i * s); x.lineTo(2048, 2048 - i * s); x.stroke();
    }
    x.strokeStyle = '#17463e'; x.lineWidth = 14; x.beginPath(); x.moveTo(5, 0); x.lineTo(5, 2043); x.lineTo(2048, 2043); x.stroke();
    x.fillStyle = 'rgba(23,70,62,.6)'; x.font = '700 44px ' + FONT;
    for (let i = 50; i < 200; i += 50) { x.fillText(String(i), i * s + 8, 2024); x.fillText(String(i), 16, 2048 - i * s - 10); }
    x.fillText('x (cm) →', 1790, 2024);
    x.save(); x.translate(56, 240); x.rotate(-Math.PI / 2); x.fillText('y (cm) →', -170, 0); x.restore();
    return tex(cv);
  }
  function setRibbon(m, a, b, width) {
    const len = Math.hypot(b.x - a.x, b.z - a.z); m.scale.set(Math.max(len, 1e-4), width, 1);
    m.position.set((a.x + b.x) / 2, a.y, (a.z + b.z) / 2); m.rotation.set(-Math.PI / 2, 0, Math.atan2(-(b.z - a.z), b.x - a.x));
    return len;
  }
  const trailMat = basic('#2f8f7d'), dotMat = basic('#17463e'), unitPlane = new THREE.PlaneGeometry(1, 1), dotGeo = new THREE.CircleGeometry(0.012, 20);
  function rebuildTrail() {
    if (!trailGroup) return;
    while (trailGroup.children.length) trailGroup.remove(trailGroup.children[0]);
    const pts = vis.trail.map(p => roomOf(p.x, p.y, 0.003));
    pts.forEach((p, i) => {
      if (i) { const m = new THREE.Mesh(unitPlane, trailMat); setRibbon(m, pts[i - 1], p, 0.014); trailGroup.add(m); }
      const d = new THREE.Mesh(dotGeo, dotMat); d.rotation.x = -Math.PI / 2; d.position.copy(p); d.position.y += 0.001; trailGroup.add(d);
    });
  }
  function placeTarget() {
    if (!targetGroup) return;
    const t = S.mission.target; targetGroup.position.copy(roomOf(t.x, t.y));
    if (targetLabel) { targetGroup.remove(targetLabel); targetLabel.material.map.dispose(); targetLabel.geometry.dispose(); }
    targetLabel = makeLabel(`TARGET (${t.x}, ${t.y})`, C.cream, 0.075, { bg: 'rgba(160,76,38,.92)' }); targetLabel.position.set(0, 0.55, 0); targetGroup.add(targetLabel);
  }

  function buildRoom(g) {
    const floorTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#22332f'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#2e4640'; x.lineWidth = 4; x.strokeRect(0, 0, 256, 256); const t = tex(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(11, 9); return t; })();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 9), lambert('#ffffff', { map: floorTex })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -0.5); g.add(floor);
    const wallMat = lambert('#1a3d35'), H = 3.6;
    [[0, -5, 11, 0], [0, 4, 11, Math.PI], [-5.5, -0.5, 9, Math.PI / 2], [5.5, -0.5, 9, -Math.PI / 2]].forEach(([x, z, w, ry]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallMat); m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m);
    });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(11, 9), lambert('#0f201c')); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -0.5); g.add(ceil);
    const loop = makeLabel('SENSE  →  THINK  →  ACT  →  CHECK  →  CORRECT', C.yellow, 0.24); loop.position.set(0, 3.25, -4.97); g.add(loop);
    const title = makeLabel('ROBOT BUILDERS LAB', C.cream, 0.34); title.position.set(-5.47, 2.75, -0.8); title.rotation.y = Math.PI / 2; g.add(title);
    const t2 = makeLabel('Java for Young Robot Builders', C.teal, 0.16, { weight: '400' }); t2.position.set(-5.47, 2.42, -0.8); t2.rotation.y = Math.PI / 2; g.add(t2);
    const t3 = makeLabel('PREDICT · TRY · CHECK · CORRECT', C.teal, 0.2); t3.position.set(5.47, 2.7, -1.2); t3.rotation.y = -Math.PI / 2; g.add(t3);
    const shelf = new THREE.Group(); shelf.position.set(5.2, 0, -2.4); shelf.rotation.y = -Math.PI / 2;     // parts shelf (set dressing)
    [0.5, 1.1, 1.7].forEach(y => { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.45), lambert('#3c5a50')); b.position.y = y; shelf.add(b); });
    const bins = ['#d96632', '#f5cc68', '#3b9988', '#cfe3d8'];
    for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.3), lambert(bins[i % 4])); b.position.set(-0.85 + (i % 4) * 0.56, 0.62 + Math.floor(i / 4) * 0.6, 0); shelf.add(b); }
    g.add(shelf);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.06), lambert('#0b1512')); frame.position.set(-2.6, 1.15, 3.97); g.add(frame);
  }
  const doorUI = new UI('door', 640, 1100, 1.1, 1.1 * 1100 / 640, (c, ui) => {
    c.fillStyle = '#132c26'; rr(c, 0, 0, 640, 1100, 30); c.fill(); c.strokeStyle = C.yellow; c.lineWidth = 8; rr(c, 4, 4, 632, 1092, 28); c.stroke();
    ui.button(60, 420, 520, 260, '← Back to\nthe VR Zone', () => { window.location.href = '../vr-zone/index.html'; }, { id: 'school', size: 54, bg: '#245c50', border: C.yellow });
  });

  function buildStage(g) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(2.36, FIELD_TOP, 2.36), lambert('#22332f')); plat.position.set(FIELD_C.x, FIELD_TOP / 2, FIELD_C.z); g.add(plat);
    const field = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lambert('#ffffff', { map: fieldTexture() })); field.rotation.x = -Math.PI / 2; field.position.set(FIELD_C.x, FIELD_TOP + 0.001, FIELD_C.z); g.add(field);
    [[0, -1.01, 2.04, 0.02], [0, 1.01, 2.04, 0.02], [-1.01, 0, 0.02, 2.04], [1.01, 0, 0.02, 2.04]].forEach(([dx, dz, w, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), basic('#123a32')); m.position.set(FIELD_C.x + dx, FIELD_TOP + 0.006, FIELD_C.z + dz); g.add(m); ledStrips.push(m);
    });
    const rim = (text, x, z, rz, color, h) => { const m = makeLabel(text, color || C.cream, h || 0.07); m.rotation.set(-Math.PI / 2, 0, rz || 0); m.position.set(x, FIELD_TOP + 0.002, z); g.add(m); return m; };
    rim('N  90°', FIELD_C.x, FIELD_C.z - 1.09, 0, C.yellow, 0.08); rim('S  270°', FIELD_C.x, FIELD_C.z + 1.09, 0, C.yellow, 0.08);
    rim('E  0°', FIELD_C.x + 1.09, FIELD_C.z, Math.PI / 2, C.yellow, 0.08); rim('W  180°', FIELD_C.x - 1.09, FIELD_C.z, -Math.PI / 2, C.yellow, 0.08);
    rim('(0, 0)', ORIGIN.x - 0.02, ORIGIN.z + 0.075, 0, C.muted, 0.045); rim('200 × 200 cm field', FIELD_C.x + 0.62, ORIGIN.z + 0.09, 0, C.muted, 0.05);
    const start = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.036, 32), basic('#17463e')); start.rotation.x = -Math.PI / 2; start.position.copy(roomOf(40, 40, 0.002)); g.add(start);
    [[-1.75, 0.05], [1.75, -3.25]].forEach(([x, z]) => {                       // ceiling lamps + spots, no shadows (cheap on a Quest)
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 10), lambert('#3a4a46')); rod.position.set(x, 3.35, z); g.add(rod);   // hung from the ceiling: nothing blocks the screens
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.26, 18), lambert('#2a2f2e', { emissive: '#000000' }));
      head.position.set(x, 3.15, z); head.lookAt(FIELD_C); head.rotateX(-Math.PI / 2); g.add(head); lampHeads.push(head);
      const sp = new THREE.SpotLight('#fff4dc', 0, 0, 0.55, 0.45, 0); sp.position.set(x, 3.15, z); sp.target.position.copy(FIELD_C); g.add(sp); g.add(sp.target); spots.push(sp);
      const len = new THREE.Vector3(x, 3.15, z).distanceTo(FIELD_C);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 1.1, len, 28, 1, true), basic('#fff1c9', { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.set((x + FIELD_C.x) / 2, (3.15 + FIELD_C.y) / 2, (z + FIELD_C.z) / 2); beam.lookAt(FIELD_C); beam.rotateX(-Math.PI / 2); beam.renderOrder = 3; g.add(beam); beams.push(beam);
    });
    stageSign = makeLabel('GEOMETRY STAGE', '#ffffff', 0.2); stageSign.position.set(FIELD_C.x, 2.92, -3.17); g.add(stageSign);
    targetGroup = new THREE.Group(); g.add(targetGroup);                       // the gold pad IS the goal: radius 5 cm
    targetPad = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.006, 40), basic('#f8cd69')); targetPad.position.y = 0.003; targetGroup.add(targetPad);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.057, 48), basic('#a24c26')); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.0065; targetGroup.add(ring);
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.006), basic('#a24c26')); cross.rotation.x = -Math.PI / 2; cross.position.y = 0.007; targetGroup.add(cross);
    const cross2 = cross.clone(); cross2.rotation.z = Math.PI / 2; targetGroup.add(cross2);
    targetBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.9, 16, 1, true), basic('#ffd27a', { transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); targetBeam.position.y = 0.45; targetGroup.add(targetBeam);
    trailGroup = new THREE.Group(); g.add(trailGroup);
    liveSeg = new THREE.Mesh(unitPlane, trailMat); liveSeg.visible = false; g.add(liveSeg);
    const dc = document.createElement('canvas'); dc.width = 64; dc.height = 8; const dx = dc.getContext('2d'); dx.fillStyle = '#d96632'; dx.fillRect(0, 0, 36, 8);
    guideTex = tex(dc); guideTex.wrapS = THREE.RepeatWrapping;
    guideLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), basic('#ffffff', { map: guideTex, transparent: true, depthWrite: false })); guideLine.renderOrder = 2; g.add(guideLine);
    const cols = ['#f5cc68', '#5fd3bd', '#e0713f', '#fffdf7', '#7be38f'];
    for (let i = 0; i < 36; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 0.014), basic(cols[i % 5], { side: THREE.DoubleSide })); m.visible = false; g.add(m); confetti.push({ m, v: new THREE.Vector3(), s: new THREE.Vector3() }); }
  }

  const wheelsL = [], wheelsR = [];
  function buildRobot() {
    // Two-wheel differential-drive robot: the axle sits on the pose point, so a turn in place spins on the spot.
    // Local +X = forward (heading 0 = east), +Z = the robot's right side.
    const r = new THREE.Group(), teal = lambert('#3b9988'), dark = lambert('#163e36'), tire = lambert('#1d2321'), hub = lambert('#fff8e7');
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.13), teal); body.position.set(0.02, 0.055, 0); r.add(body);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.012, 0.12), dark); deck.position.set(0.02, 0.091, 0); r.add(deck);
    const shape = new THREE.Shape(); shape.moveTo(0.06, 0); shape.lineTo(-0.02, 0.035); shape.lineTo(-0.005, 0); shape.lineTo(-0.02, -0.035); shape.closePath();
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape), basic('#fff8e7')); arrow.rotation.x = -Math.PI / 2; arrow.position.set(0.03, 0.098, 0); r.add(arrow);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, 0.1), dark); head.position.set(0.125, 0.07, 0); r.add(head);
    [-0.026, 0.026].forEach(z => { const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 16), basic('#7ff6ff')); eye.rotation.z = Math.PI / 2; eye.position.set(0.145, 0.072, z); r.add(eye); });
    const caster = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), hub); caster.position.set(0.09, 0.014, 0); r.add(caster);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.09, 6), dark); mast.position.set(-0.045, 0.14, 0.03); r.add(mast);
    led = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), basic('#5fd3bd')); led.position.set(-0.045, 0.19, 0.03); r.add(led);
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 8), lambert('#d96632')); pen.position.set(0, 0.06, 0); r.add(pen);   // the trail pen, on the pose point
    [[-1, wheelsL], [1, wheelsR]].forEach(([side, list]) => {
      const w = new THREE.Group(); w.position.set(0, 0.045, side * 0.083);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.024, 28), tire); t.rotation.x = Math.PI / 2; w.add(t);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.026), hub); w.add(h);
      r.add(w); list.push(w);
    });
    return r;
  }
  function buildRover() {
    // Skid-steer rover: left and right wheel sets turn opposite ways, so it also turns in place, like the bench.
    const r = new THREE.Group(), orange = lambert('#d96632'), dark = lambert('#1f2a28'), glass = lambert('#9fe3e9'), tire = lambert('#1d2321'), hub = lambert('#f5cc68');
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.13), orange); body.position.set(0, 0.06, 0); r.add(body);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.11), glass); cab.position.set(-0.01, 0.105, 0); r.add(cab);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.008, 0.115), dark); roof.position.set(-0.01, 0.131, 0); r.add(roof);
    [-0.04, 0.04].forEach(z => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.016, 0.026), basic('#fff6c2')); l.position.set(0.122, 0.065, z); r.add(l); });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.002, 0.131), basic('#fff8e7')); stripe.position.set(0.08, 0.086, 0); r.add(stripe);
    [[-1, wheelsL], [1, wheelsR]].forEach(([side, list]) => [-0.075, 0.075].forEach(x => {
      const w = new THREE.Group(); w.position.set(x, 0.04, side * 0.078);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 24), tire); t.rotation.x = Math.PI / 2; w.add(t);
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.01, 0.032), hub); w.add(h);
      r.add(w); list.push(w);
    }));
    return r;
  }
  function setModel(m) { S.model = m; if (robots.robot) { robots.robot.visible = m === 'robot'; robots.rover.visible = m === 'rover'; } }
  const WHEEL_R = 0.045, TRACK = 0.166;
  function spinWheels(dLeft, dRight) { wheelsL.forEach(w => { w.rotation.z -= dLeft / WHEEL_R; }); wheelsR.forEach(w => { w.rotation.z -= dRight / WHEEL_R; }); }
  function applyRobotPose() { if (!robotRoot) return; const p = vis.pose; robotRoot.position.copy(roomOf(p.x, p.y, 0.001)); robotRoot.rotation.y = p.heading * D2R; }

  /* ---------------- stage lighting ---------------- */
  function lightStage(on) { if (S.stageLit === on) return; S.stageLit = on; fx.light = 0; dirtyAll(); }
  function updateLights(dt) {
    fx.light = Math.min(1, fx.light + dt / 1400);
    const k = S.stageLit ? fx.light : 1 - fx.light;
    const flick = S.stageLit && fx.light < 0.35 ? (Math.sin(fx.light * 90) > 0 ? 1 : 0.25) : 1;   // a theatre-lamp flicker on power-up
    spots.forEach(s => { s.intensity = 1.7 * k * flick; });
    beams.forEach(b => { b.material.opacity = 0.05 * k * flick; b.visible = k > 0.01; });
    lampHeads.forEach(h => h.material.emissive.setRGB(0.9 * k * flick, 0.8 * k * flick, 0.55 * k * flick));
    const rej = fx.reject > 0;
    ledStrips.forEach(m => m.material.color.set(rej ? (Math.sin(fx.reject * 40) > 0 ? '#ff5544' : '#401410') : k > 0.5 ? '#5ff2d0' : '#123a32'));
    stageSign.material.color.setRGB(0.2 + 0.8 * k, 0.3 + 0.6 * k, 0.27 + 0.4 * k);
    hemi.intensity = 0.95 + 0.35 * k;
  }

  /* ---------------- animation queue + replay ---------------- */
  function replay() {
    vis.queue = S.moves.map(m => ({ kind: m.kind, value: m.value, speed: 1.8 }));
    vis.cur = null; vis.pose = { ...START }; vis.trail = [{ ...START }]; vis.celebrated = false;
    S.feedback = `Replaying ${S.moves.length} command${S.moves.length === 1 ? '' : 's'} from (40, 40), heading 0°.`;
    rebuildTrail(); applyRobotPose(); dirtyAll();
  }
  function finishAll() { let n = 0; while ((vis.cur || vis.queue.length) && n++ < 1000) stepAnim(1e9); }
  function stepAnim(dt) {
    if (!vis.cur) {
      if (!vis.queue.length) return false;
      const q = vis.queue.shift(), from = { ...vis.pose, heading: G.normalize(vis.pose.heading) }, to = G[q.kind](from, q.value);
      const ms = q.kind === 'turn' ? Math.min(3000, Math.max(350, Math.abs(q.value) / 120 * 1000)) : Math.min(3200, Math.max(350, Math.abs(q.value) / 50 * 1000));
      vis.cur = { ...q, from, to, t: 0, dur: ms / q.speed, done: 0 };
      liveSeg.visible = q.kind === 'drive';
    }
    const a = vis.cur; a.t = Math.min(a.dur, a.t + dt);
    const u = a.t / a.dur, e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    const de = e - a.done; a.done = e;
    if (a.kind === 'turn') {
      vis.pose = { x: a.from.x, y: a.from.y, heading: a.from.heading + a.value * e };
      const arc = de * a.value * D2R * TRACK / 2; spinWheels(-arc, arc);
    } else {
      const d = a.value * e, h = a.from.heading * D2R;
      vis.pose = { x: a.from.x + d * Math.cos(h), y: a.from.y + d * Math.sin(h), heading: a.from.heading };
      const step = de * a.value * CM; spinWheels(step, step);
      setRibbon(liveSeg, roomOf(a.from.x, a.from.y, 0.003), roomOf(vis.pose.x, vis.pose.y, 0.003), 0.014);
    }
    if (a.t >= a.dur) {
      vis.pose = { ...a.to };
      if (a.kind === 'drive') { vis.trail.push({ ...a.to }); rebuildTrail(); }
      liveSeg.visible = false; vis.cur = null;
      if (!vis.queue.length && G.guidance(vis.pose, S.mission.target).distance <= 5 && !vis.celebrated) { vis.celebrated = true; fx.celebrate = 1; burst(); }
    }
    applyRobotPose();
    return true;
  }
  function burst() {
    const at = roomOf(S.mission.target.x, S.mission.target.y, 0.05);
    confetti.forEach(c => { c.m.visible = true; c.m.position.copy(at); c.v.set((Math.random() - 0.5) * 1.4, 1.4 + Math.random() * 1.4, (Math.random() - 0.5) * 1.4); c.s.set(Math.random() * 9, Math.random() * 9, Math.random() * 9); });
  }

  /* ---------------- hover (laser or mouse) ---------------- */
  let lastHover = 0;
  function hoverScan(time) {
    if (time - lastHover < 90) return; lastHover = time;
    const hov = {};
    document.querySelectorAll('[raycaster]').forEach(e => {
      const rc = e.components && e.components.raycaster; if (!rc || !rc.intersections || !rc.intersections.length) return;
      const it = rc.intersections[0]; if (!it.uv) return;
      uis.forEach(u => { if (it.object === u.mesh) { const h = u.at(it.uv); if (h) hov[u.name] = h.id; } });
    });
    uis.forEach(u => { const id = hov[u.name] || null; if (u.hoverId !== id) { u.hoverId = id; u.dirty = true; } });
  }

  AFRAME.registerComponent('stick-page', {                // right thumbstick pages the reading screen
    init() {
      this.last = 0;
      this.el.addEventListener('thumbstickmoved', e => {
        const { x, y } = e.detail, now = performance.now(); if (now - this.last < 450) return;
        const d = Math.abs(y) > 0.75 ? Math.sign(y) : Math.abs(x) > 0.75 ? Math.sign(x) : 0;
        if (d) { this.last = now; turnPage(d); }
      });
    }
  });

  AFRAME.registerComponent('robot-lab', {
    init() {
      const root = this.el.object3D;
      hemi = new THREE.HemisphereLight('#dfeee6', '#1b2a26', 0.55); root.add(hemi);
      const dir = new THREE.DirectionalLight("#ffffff", 0.6); dir.position.set(2, 4, 3); root.add(dir);
      buildRoom(root); buildStage(root);
      robotRoot = new THREE.Group(); robots.robot = buildRobot(); robots.rover = buildRover(); robotRoot.add(robots.robot, robots.rover); root.add(robotRoot); setModel('robot');
      const place = (ui, pos, ry, rx) => { ui.el.setObject3D('mesh', ui.mesh); ui.el.object3D.position.copy(pos); ui.el.object3D.rotation.set(rx || 0, ry || 0, 0, 'YXZ'); this.el.appendChild(ui.el); };
      place(reader, new THREE.Vector3(-1.85, 1.75, -0.55), 50 * D2R);
      place(konsole, new THREE.Vector3(1.4, 1.06, 0.4), -58 * D2R, -32 * D2R);
      place(board, new THREE.Vector3(0, 2.05, -3.15), 0);
      place(doorUI, new THREE.Vector3(-2.6, 1.2, 3.93), Math.PI);
      // furniture under the screens
      const add = (geo, color, pos, ry) => { const m = new THREE.Mesh(geo, lambert(color)); m.position.copy(pos); m.rotation.y = ry || 0; root.add(m); return m; };
      add(new THREE.BoxGeometry(2.82, 1.82, 0.05), '#0b1512', new THREE.Vector3(-1.85, 1.75, -0.55), 50 * D2R).translateZ(-0.035);
      add(new THREE.BoxGeometry(0.08, 0.9, 0.08), '#3a4a46', new THREE.Vector3(-1.85, 0.45, -0.55));
      add(new THREE.BoxGeometry(1.0, 0.04, 0.5), '#3a4a46', new THREE.Vector3(-1.85, 0.02, -0.55), 50 * D2R);
      const rsign = makeLabel('READING SCREEN', C.teal, 0.09); rsign.position.set(-1.85, 2.75, -0.55); rsign.rotation.y = 50 * D2R; root.add(rsign);
      add(new THREE.BoxGeometry(1.3, 0.78, 0.5), '#2c3f3a', new THREE.Vector3(1.58, 0.39, 0.5), -58 * D2R);
      add(new THREE.BoxGeometry(2.72, 1.22, 0.06), '#0b1512', new THREE.Vector3(0, 2.05, -3.2));
      [-1.2, 1.2].forEach(x => add(new THREE.BoxGeometry(0.06, 1.5, 0.06), '#3a4a46', new THREE.Vector3(x, 0.75, -3.2)));
      resetMission(); openTab('course'); loadTab('stage');
      // desktop typing into the console (in a headset, use the keypad)
      window.addEventListener('keydown', e => {
        if (e.target && /input|textarea/i.test(e.target.tagName)) return;
        if (/^[0-9]$/.test(e.key) || e.key === '.') keypad(e.key);
        else if (e.key === '-') keypad('±');
        else if (e.key === 'Backspace') keypad('⌫');
        else if (e.key === 'Enter') { if (S.stageLit) submit(S.active); }
        else if (e.key === 'Tab') { e.preventDefault(); selectField(S.active === 'turn' ? 'drive' : 'turn'); }
        else return;
        dirtyAll();
      });
      const sceneEl = this.el.sceneEl;
      window.RobotLabVR = {                                // test hooks (headless checks); not used by the room itself
        state: () => JSON.parse(JSON.stringify({ pose: S.pose, trail: S.trail, commands: S.commands, feedback: S.feedback, mission: S.mission.id, target: S.mission.target, stageLit: S.stageLit, tab: S.tab, page: S.page, input: S.input, active: S.active, hint: S.hint ? hintText() : null, model: S.model })),
        press: (ui, id) => { const u = uis.find(k => k.name === ui); if (u.dirty) u.render(); return u.press(id); },
        ids: ui => { const u = uis.find(k => k.name === ui); if (u.dirty) u.render(); return u.hits.map(h => h.id); },
        docStatus: id => docs[id] && docs[id].status, pages: id => docs[id] && docs[id].pages.length,
        pageText: () => { const d = docs[S.tab]; return d ? d.pages[Math.min(S.page, d.pages.length - 1)].flat().map(k => k.u.text).join('\n') : ''; },
        animating: () => !!(vis.cur || vis.queue.length), finish: () => { finishAll(); dirtyAll(); },
        robot3D: () => { const w = new THREE.Vector3(), q = new THREE.Quaternion(); robotRoot.updateMatrixWorld(true); robotRoot.getWorldPosition(w); robotRoot.getWorldQuaternion(q); const f = new THREE.Vector3(1, 0, 0).applyQuaternion(q); return { x: (w.x - ORIGIN.x) / CM, y: (ORIGIN.z - w.z) / CM, heading: G.normalize(Math.atan2(-f.z, f.x) * R2D), lift: w.y - FIELD_TOP }; },
        target3D: () => { const w = new THREE.Vector3(); targetGroup.getWorldPosition(w); return { x: (w.x - ORIGIN.x) / CM, y: (ORIGIN.z - w.z) / CM }; },
        lights: () => ({ spots: spots.map(s => +s.intensity.toFixed(3)), beam: +beams[0].material.opacity.toFixed(3), led: '#' + ledStrips[0].material.color.getHexString() }),
        trail3D: () => trailGroup.children.filter(m => m.geometry === dotGeo).map(m => ({ x: +((m.position.x - ORIGIN.x) / CM).toFixed(6), y: +((ORIGIN.z - m.position.z) / CM).toFixed(6) })),
        screenOf: (ui, id) => {
          const u = uis.find(k => k.name === ui); if (u.dirty) u.render(); const h = u.hits.find(k => k.id === id); if (!h) return null;
          const gp = u.mesh.geometry.parameters, p = new THREE.Vector3(((h.x + h.w / 2) / u.cw - 0.5) * gp.width, (0.5 - (h.y + h.h / 2) / u.ch) * gp.height, 0);
          u.mesh.updateMatrixWorld(true); u.mesh.localToWorld(p);
          const cam = sceneEl.camera; cam.updateMatrixWorld(true); p.project(cam); const cv = sceneEl.canvas.getBoundingClientRect();
          return { x: cv.left + (p.x + 1) / 2 * cv.width, y: cv.top + (1 - p.y) / 2 * cv.height };
        }
      };
    },
    tick(time, dt) {
      dt = Math.min(dt || 16, 100);
      updateLights(dt);
      const moving = stepAnim(dt);
      if (!moving) applyRobotPose();
      if (fx.reject > 0) { fx.reject -= dt / 1000; robotRoot.translateZ(Math.sin(time / 18) * 0.006); }   // a 'no' shake, undone next frame
      if (moving && (!fx.lastBoard || time - fx.lastBoard > 100)) { board.dirty = true; fx.lastBoard = time; }
      if (!moving && fx.wasMoving) dirtyAll();
      fx.wasMoving = moving;
      const a = roomOf(vis.pose.x, vis.pose.y, 0.004), b = roomOf(S.mission.target.x, S.mission.target.y, 0.004);
      const len = setRibbon(guideLine, a, b, 0.008); guideTex.repeat.x = len / 0.05; guideLine.visible = len > 0.06;
      const within = G.guidance(vis.pose, S.mission.target).distance <= 5;
      if (!moving && !within) vis.celebrated = false;
      const reached = within && !moving;
      led.material.color.set(moving ? (Math.sin(time / 90) > 0 ? '#f5cc68' : '#7a5d22') : reached ? '#7be38f' : S.stageLit ? '#5fd3bd' : '#24453d');
      targetPad.material.color.set(reached ? '#7be38f' : '#f8cd69'); targetBeam.material.color.set(reached ? '#9dffb0' : '#ffd27a');
      targetBeam.material.opacity = (S.stageLit ? 0.3 : 0.12) + 0.12 * Math.sin(time / 300);
      if (fx.celebrate > 0) {
        fx.celebrate -= dt / 1800; const s = dt / 1000;
        confetti.forEach(c => { c.v.y -= 3.2 * s; c.m.position.addScaledVector(c.v, s); c.m.rotation.x += c.s.x * s; c.m.rotation.y += c.s.y * s; if (c.m.position.y < FIELD_TOP + 0.005) { c.m.position.y = FIELD_TOP + 0.005; c.v.set(0, 0, 0); } });
        if (fx.celebrate <= 0) confetti.forEach(c => { c.m.visible = false; });
      }
      hoverScan(time);
      uis.forEach(u => { if (u.dirty) u.render(); });
      // keep walkers inside the room and off the stage platform (WASD and thumbstick alike)
      const cam = document.querySelector('#cam'), rig = document.querySelector('#rig');
      if (cam && rig) {
        const w = new THREE.Vector3(); cam.object3D.getWorldPosition(w);
        let nx = Math.max(-5.2, Math.min(5.2, w.x)), nz = Math.max(-4.7, Math.min(3.7, w.z));
        const hx = 1.38, z0 = FIELD_C.z - 1.38, z1 = FIELD_C.z + 1.38, rx = nx - FIELD_C.x;
        if (Math.abs(rx) < hx && nz > z0 && nz < z1) {
          const o = [[hx - rx, 'x+'], [hx + rx, 'x-'], [nz - z0, 'z-'], [z1 - nz, 'z+']].sort((p, q) => p[0] - q[0])[0][1];
          if (o === 'x+') nx = FIELD_C.x + hx; else if (o === 'x-') nx = FIELD_C.x - hx; else if (o === 'z-') nz = z0; else nz = z1;
        }
        rig.object3D.position.x += nx - w.x; rig.object3D.position.z += nz - w.z;
      }
    }
  });
})();
