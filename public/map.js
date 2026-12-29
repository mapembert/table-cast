// The board: draws a map with its tokens and shows what happens on it. It knows no rules and makes no sound.
//
// const b = BOARD.create(canvas, { mode: 'tv'|'hero'|'dm', me, onTap(x, y, tokenId|null) })
//   The canvas fills its parent, so give the parent a size. It follows every change of size by itself.
//   b.state(s)      The state from the server. The first one places everything; later ones settle what the events showed.
//                   s.fog, a string for each row: 0 never seen (dark), 1 seen before (dim), 2 in view. Without it the whole map is light.
//   b.event(ev)     Shows move, hit, miss, heal, down, spawn, gone, door and undo. Send the event first, then the state it led to.
//   b.reach(cells)  Squares to walk to, [[x,y]...] or null.   b.path(cells)  A planned walk.   b.mark(ids)  Targets to pick from.
//   b.focus(id)     Move the view to a token. On a TV null means: follow the action again.
//   b.frame(ids)    Move the view so that these tokens, or squares [x, y], are all in it.
//   b.words(on)     DM: the words under the badges, when the map is large enough to read them.
//   b.show({ ring, words, flat, spin })  TV: how strong a ring is while it waits (0 to 1), words under the badges, whether the TV lies on a table, how fast the badges circle.
//   b.show({ look, fog })  TV: look 'heroes' (follow the action), 'seen' (every square seen so far) or 'all' (the whole map); fog false: no dark squares.
//                   scale: a square is this many page pixels, with the square position `at` in the middle, and the view stays there: for miniatures on a TV that lies flat.
//   b.veil({ monsters, traps, fog })  DM: what not to draw on this screen only. s.marks (players) and s.dm.marks (DM) are traps and notes.
//   b.brush(fn, cross)  DM: one finger goes to fn instead of moving the map, unless fn returns false for 'down': fn('down'|'move'|'up'|'cancel', x, y) in squares, with parts. null: off. b.shade(cells, on) shows what is being painted.
//                   turn: quarter turns of the map to the right, 0 to 3. Names and figures stay upright.
//                   s.mist: the fog of a map uncovered by hand, in quarter squares like the blackout; it is drawn instead of s.fog.
//   b.cover(r, b, id)  A panel lies over the map, so many css pixels at the right and at the bottom. The token stays in sight.   b.carry(id, x, y)  That figure under the finger; null: none.
//   b.seen()        On a phone: every square seen so far in one picture. b.focus(id) goes back.
//   b.near(id, r)   Zoom in on a token with r squares around it, when squares are small now. True if it did.
//   b.fit()         Show the whole map (TV: follow the action).
//   b.where(id)     Where a token is in the picture, [0..1, 0..1], or null.   b.zoom(1.3)  For + and - buttons.   b.destroy()
// mode tv: the camera follows the heroes, no touch. hero: starts close to `me`, drag and pinch. dm: starts with the whole map, drag and pinch,
// hidden tokens are drawn. With a keyboard: arrows move a square cursor, Enter taps it, + and - zoom.
// BOARD.STEP (ms for one square) and BOARD.IMPACT (ms from a hit event to the blow) help pages to time their sounds.
(function () {
  'use strict';
  const STEP = 170, WALK_MAX = 1700, IMPACT = 480, FX = 440, STRIKE = 520, HURT = 420, FALL = 700, PULSE = 1100;
  const FONT = "'Segoe UI', system-ui, Roboto, sans-serif", GOLD = '#ffd35c', FOE = '#ff8a75', VOID = '#0d0e13';
  const now = () => performance.now(), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(2 - 2 * p, 2) / 2);
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const hexOf = (c) => (typeof S !== 'undefined' && S.COLORS && S.COLORS[c] ? S.COLORS[c].hex : '#c9ccd6');
  const seedOf = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  // Art made by somebody else must never stop the board: a mistake there gives the plain shape.
  const told = {}, tryArt = (name, ...a) => {
    if (typeof ART === 'undefined' || typeof ART[name] !== 'function') return false;
    const ctx = a[0]; ctx.save();
    try { ART[name](...a); return true; } catch (e) { if (!told[name]) { told[name] = 1; console.error('ART.' + name, e); } return false; } finally { ctx.restore(); }
  };
  function round(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ---- the DM's own pictures ----
  const pics = new Map();
  function picOf(name, done) { // the picture once it is loaded; done() is called when it comes later
    let p = pics.get(name); if (!p) { const img = new Image(); p = { img, ok: false, wait: new Set() }; pics.set(name, p); img.onload = () => { p.ok = true; for (const f of p.wait) f(); p.wait.clear(); }; img.onerror = () => { pics.delete(name); setTimeout(() => { for (const f of p.wait) f(); }, 3000); }; img.src = 'mapimg/' + name; }
    if (!p.ok) p.wait.add(done); return p.ok ? p.img : null;
  }
  // Squares x0..x1, y0..y1 of a picture map: the picture, the blackout over it, and what the DM marked.
  function picTiles(c, map, img, z, x0, y0, x1, y1, doors) {
    const p = map.pic, k = z / p.s; c.fillStyle = VOID; c.fillRect(x0 * z, y0 * z, (x1 - x0 + 1) * z, (y1 - y0 + 1) * z);
    if (img) { c.save(); c.beginPath(); c.rect(x0 * z, y0 * z, (x1 - x0 + 1) * z, (y1 - y0 + 1) * z); c.clip(); c.imageSmoothingQuality = 'high'; if (p.turn) { c.translate(p.turn === 3 ? 0 : map.w * z, p.turn === 1 ? 0 : map.h * z); c.rotate(p.turn * Math.PI / 2); } c.drawImage(img, -p.x * k, -p.y * k, p.iw * k, p.ih * k); c.restore(); } else { c.fillStyle = '#c9c4b8'; c.fillRect(x0 * z, y0 * z, (x1 - x0 + 1) * z, (y1 - y0 + 1) * z); }
    if (p.lines) { c.strokeStyle = 'rgba(20,24,40,.26)'; c.lineWidth = Math.max(1, z / 45); c.beginPath(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((map.tiles[y] || '')[x] !== '#') c.rect(x * z, y * z, z, z); c.stroke(); }
    c.fillStyle = VOID; for (let r = Math.max(0, y0 * 4); r < Math.min(map.h, y1 + 1) * 4; r++) {
      const row = p.mask[r], a = Math.floor(r * z / 4), h = Math.ceil((r + 1) * z / 4) - a; let from = -1;
      for (let i = x0 * 4; i <= (x1 + 1) * 4; i++) { const dark = i < (x1 + 1) * 4 && !(parseInt(row[i >> 2] || '0', 16) >> (3 - (i & 3)) & 1); if (dark && from < 0) from = i; else if (!dark && from >= 0) { const l = Math.floor(from * z / 4); c.fillRect(l, a, Math.ceil(i * z / 4) - l, h); from = -1; } }
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const t = (map.tiles[y] || '')[x], X = x * z, Y = y * z;
      if (t === '~') { c.strokeStyle = 'rgba(140,84,30,.55)'; c.lineWidth = Math.max(1.5, z * 0.05); c.beginPath(); for (const d of [0.3, 0.55, 0.8]) { c.moveTo(X + z * 0.15, Y + z * d); c.quadraticCurveTo(X + z * 0.32, Y + z * (d - 0.16), X + z * 0.5, Y + z * d); c.quadraticCurveTo(X + z * 0.68, Y + z * (d + 0.16), X + z * 0.85, Y + z * d); } c.stroke(); }
      if (t === '+') { const flat = [(map.tiles[y] || '')[x - 1], (map.tiles[y] || '')[x + 1]].every((q) => q === '#' || !q), open = !!doors[x + ',' + y], [w, h] = flat ? [0.92, 0.3] : [0.3, 0.92]; c.lineWidth = Math.max(1.5, z * 0.05); c.strokeStyle = '#2b1608'; round(c, X + z * (1 - w) / 2, Y + z * (1 - h) / 2, z * w, z * h, z * 0.06); if (!open) { c.fillStyle = '#9a6433'; c.fill(); } else { c.setLineDash([z * 0.12, z * 0.08]); } c.stroke(); c.setLineDash([]); }
    }
  }

  // ---- a turned map: everything that comes in is turned, so all the drawing stays the same ----
  const spin = (...a) => S.spin(...a), spinRows = (...a) => S.spinRows(...a);
  const turnedMaps = new WeakMap();
  function turnMap(m, q) {
    if (!q) return m; let l = turnedMaps.get(m); if (!l) turnedMaps.set(m, l = {}); if (l[q]) return l[q]; const odd = q % 2 === 1, at = (x, y) => spin(x, y, m.w, m.h, q), o = { ...m, w: odd ? m.h : m.w, h: odd ? m.w : m.h, tiles: spinRows(m.tiles, q), spawns: (m.spawns || []).map(([x, y]) => at(x, y)), props: (m.props || []).map((p) => { const [x, y] = at(p.x, p.y); return { ...p, x, y }; }) };
    if (m.pic) o.pic = { ...m.pic, turn: ((m.pic.turn || 0) + q) % 4, mask: S.spinMask(m.pic.mask, q) }; // it may be turned already, by the DM
    return l[q] = o;
  }
  function turnState(s, m, q) {
    if (!q) return s; const at = (x, y) => spin(x, y, m.w, m.h, q);
    return { ...s, doors: Object.fromEntries(Object.entries(s.doors || {}).map(([k, v]) => [at(...k.split(',').map(Number)).join(), v])), ...(Array.isArray(s.fog) ? { fog: spinRows(s.fog, q) } : {}), ...(Array.isArray(s.mist) ? { mist: S.spinMask(s.mist, q) } : {}), ...(Array.isArray(s.marks) ? { marks: s.marks.map((k) => { const [x, y] = at(k.x, k.y); return { ...k, x, y }; }) } : {}), tokens: s.tokens.map((t) => { const [x, y] = at(t.x, t.y); return { ...t, x, y, ...(t.intent && t.intent.to ? { intent: { ...t.intent, to: at(...t.intent.to) } } : {}) }; }) };
  }

  // ---- plain shapes, until there is art ----
  function plainTile(g, ch, x, y, z, seed, open, below) {
    if (ch === ' ') return;
    if (ch === '#') { g.fillStyle = '#2b2e39'; g.fillRect(x, y, z, z); if (below && below !== '#' && below !== ' ') { g.fillStyle = '#4b4f5e'; g.fillRect(x, y + z * 0.45, z, z * 0.55); g.fillStyle = '#383b48'; g.fillRect(x, y + z * 0.7, z, Math.max(1, z * 0.04)); } return; }
    const c = 74 + seed % 9; g.fillStyle = `rgb(${c},${c - 2},${c - 6})`; g.fillRect(x, y, z, z);
    if (ch === '~') { g.fillStyle = '#8b857a'; for (let i = 0; i < 5; i++) { const s = (seed >> i * 4) & 15; g.beginPath(); g.ellipse(x + z * (0.18 + 0.16 * i), y + z * (0.25 + s / 28), z * 0.13, z * 0.09, s, 0, 7); g.fill(); } }
    if (ch === '+') {
      g.fillStyle = '#8a5a2c';
      if (open) { g.fillRect(x, y, z * 0.14, z); g.fillRect(x + z * 0.86, y, z * 0.14, z); } else { g.fillRect(x + z * 0.06, y + z * 0.06, z * 0.88, z * 0.88); g.fillStyle = '#5b3817'; for (const k of [0.33, 0.62]) g.fillRect(x + z * k, y + z * 0.06, z * 0.05, z * 0.88); g.fillStyle = '#e2c06a'; g.beginPath(); g.arc(x + z * 0.78, y + z * 0.52, z * 0.07, 0, 7); g.fill(); }
    }
  }
  function plainProp(g, kind, x, y, z) { g.fillStyle = kind === 'torch' ? '#e9923c' : '#8c7a5e'; round(g, x + z * 0.32, y + z * 0.32, z * 0.36, z * 0.36, z * 0.08); g.fill(); }
  function plainToken(g, kind, x, y, z, o) {
    const hero = typeof S === 'undefined' || !S.MONSTERS[kind], cx = x + z / 2, cy = y + z * 0.47; g.globalAlpha *= o.dim ? 0.5 : 1;
    g.fillStyle = hero ? hexOf(o.color) : '#a8503f'; g.strokeStyle = '#14161c'; g.lineWidth = z * 0.05; g.beginPath(); g.arc(cx, cy, z * 0.32, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#14161c'; g.font = `700 ${z * 0.36}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(((typeof S !== 'undefined' && (S.CLASSES[kind] || S.MONSTERS[kind] || {}).name) || kind || '?')[0].toUpperCase(), cx, cy + z * 0.02);
  }
  function plainFx(g, name, x0, y0, x1, y1, z, p) {
    const col = { fire: '#ff9b3d', frost: '#8fdcff', magic: '#c9a0ff', holy: '#ffe88a', heal: '#7dea9c', guard: '#a9c8ff', miss: '#d6d8de' }[name] || '#fff';
    g.strokeStyle = g.fillStyle = col; g.lineWidth = z * 0.09; g.lineCap = 'round'; g.globalAlpha = Math.min(1, 2.4 * (1 - p));
    if (['arrow', 'fire', 'frost', 'magic', 'holy'].includes(name) && p < 0.7) { const k = p / 0.7; g.globalAlpha = 1; g.beginPath(); g.arc(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, z * 0.14, 0, 7); g.fill(); }
    else if (['slash', 'stab', 'smash'].includes(name)) { g.beginPath(); g.arc(x1, y1, z * 0.42, -2.4 + p * 2, -1.2 + p * 3); g.stroke(); }
    else { g.beginPath(); g.arc(x1, y1, z * (0.15 + p * 0.4), 0, 7); g.stroke(); }
  }

  function create(canvas, { mode = 'hero', me = null, onTap = null } = {}) {
    const tv = mode === 'tv', dm = mode === 'dm', g = canvas.getContext('2d'), toks = new Map(), sprites = new Map();
    let st = null, map = null, doors = {}, W = 0, H = 0, dpr = 1, raf = 0, until = 0, dead = false, still = null; // still: the cached map picture
    let cam = { x: 0, y: 0, z: 0 }, glide = null, placed = false, follow = null, grabbed = false;
    let reach = null, path = null, steps = null, marks = null, fxs = [], floats = [], doorsAt = [], turnAt = 0, cursor = null, moved = null, movedAt = 0, movedT = 0, pings = []; // moved: who moved last, and when
    canvas.style.display = 'block'; canvas.style.width = canvas.style.height = '100%'; if (!tv) { canvas.style.touchAction = 'none'; canvas.style.userSelect = canvas.style.webkitUserSelect = 'none'; canvas.tabIndex = 0; }
    if (!canvas.hasAttribute('role')) canvas.setAttribute('role', tv ? 'img' : 'application'); if (!canvas.hasAttribute('aria-label')) canvas.setAttribute('aria-label', tv ? 'Map' : 'Map. Arrow keys move the square, Enter picks it.');

    let shows = { look: 'heroes', fog: true, ring: 0.4, words: true, flat: false, spin: 1 }, fog = null, fogWas = null, fogAt = 0; // small pictures, one pixel a square
    const draw = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };
    const alive = (t) => { until = Math.max(until, t); draw(); };
    const tileAt = (x, y) => (map && map.tiles[y] ? map.tiles[y][x] || ' ' : ' ');

    // ---- the camera: cam.x, cam.y is the middle of the picture in squares, cam.z the size of a square in real pixels ----
    let over = { r: 0, b: 0 }, pushed = null, carried = null; const wide = () => Math.max(60, W - over.r * dpr), high = () => Math.max(60, H - over.b * dpr); // over: what a panel covers at the right and the bottom. carried: the figure under a finger
    const whole = () => Math.max(4, Math.floor(Math.min(wide() / map.w, high() / map.h)));
    const drawn = () => Math.max(4, Math.floor(Math.sqrt(1.1e7 / (map.w * map.h)))), most = () => Math.max(whole(), Math.min(Math.round((tv ? 150 : 100) * dpr), map.pic ? 1e4 : drawn())); // the cached picture stays under 11 million pixels
    // The whole map: of a picture only what is uncovered, the rest is black.
    function entire() {
      if (map.pic) { if (!map.box) { const b = [1e9, 1e9, -1, -1]; map.tiles.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== '#') { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); } }); Object.defineProperty(map, 'box', { value: b }); }
        const [a, b, c, d] = map.box; if (c > a) { const z = clamp(Math.floor(Math.min(wide() / (c - a + 0.6), high() / (d - b + 0.6), Math.max(W / 12, H / 8))), whole(), most()); return { free: true, x: (a + c) / 2 + over.r * dpr / z / 2, y: (b + d) / 2 + over.b * dpr / z / 2, z }; } }
      const z = whole(); return { x: map.w / 2 + over.r * dpr / z / 2, y: map.h / 2 + over.b * dpr / z / 2, z };
    }
    const homeZ = () => clamp(Math.round(Math.max(48, Math.min(68, Math.min(W, H) / dpr / 8)) * dpr), whole(), most());
    function keep(c) {
      if (c.fixed) return c;
      if (c.free) return { ...c, z: clamp(c.z, whole(), most()) }; // really in the middle, also at the edge of the map
      const z = clamp(c.z, whole(), most()), edge = tv ? 0 : 0.6, one = (v, n, px, more, low = 0) => { const half = px / z / 2; return n + 2 * edge <= half * 2 ? clamp(v, n / 2, n / 2 + more) : clamp(v, half - edge, n - half + edge + more + low); }; // a TV keeps room below for its line of text
      return { x: one(c.x, map.w, W, over.r * dpr / z), y: one(c.y, map.h, H, over.b * dpr / z, tv ? 0.9 : 0), z };
    }
    function look(c, ms) {
      c = keep(c); if (Math.abs(c.x - cam.x) < 0.02 && Math.abs(c.y - cam.y) < 0.02 && c.z === cam.z) return;
      if (!ms || calm() || !placed) { cam = c; glide = null; return draw(); }
      glide = { a: { ...cam }, b: c, t0: now(), ms }; alive(now() + ms + 30);
    }
    const aim = () => (glide ? glide.b : cam);
    // TV: the party, whoever has the turn and the monsters close to a hero, as large as fits. It moves only when somebody would be near the edge.
    function auto(ms = 700) {
      if (!map || !W) return; if (shows.scale) { const a = (shows.at && plain ? spin(shows.at[0] - 0.5, shows.at[1] - 0.5, plain.w, plain.h, turn()).map((v) => v + 0.5) : null) || (map.spawns || [])[0] || [map.w / 2, map.h / 2]; return look({ fixed: true, x: a[0], y: a[1], z: shows.scale * dpr }, ms); } if (shows.look === 'all') return look(entire(), ms); if (shows.look === 'seen') { const c = known(); if (c) return look(c, ms); } if (follow) return center(follow, ms);
      const list = [...toks.values()].filter((t) => !t.gone && (!t.last.down || t.last.side === 'hero')), heroes = list.filter((t) => t.last.side === 'hero');
      if (!heroes.length) return look(known() || { x: map.w / 2, y: map.h / 2, z: whole() }, ms); // nobody to follow yet: the room where they will start
      const near = (t) => heroes.some((h) => Math.max(Math.abs(h.fx - t.fx), Math.abs(h.fy - t.fy)) <= (st.phase === 'battle' ? 7 : 3)), on = list.filter((t) => t.last.side === 'hero' || t.id === st.turn || near(t));
      for (const t of heroes) if (t.last.intent && t.last.intent.to) on.push({ fx: t.last.intent.to[0], fy: t.last.intent.to[1] }); // also where they want to go
      for (const p of pings) on.push({ fx: p.x, fy: p.y }); // what somebody points at
      const x0 = Math.min(...on.map((t) => t.fx)), x1 = Math.max(...on.map((t) => t.fx)) + 1, y0 = Math.min(...on.map((t) => t.fy)), y1 = Math.max(...on.map((t) => t.fy)) + 1.6; // room for the names
      const most15 = Math.floor(Math.max(W / 15, H / 10)), z = clamp(Math.floor(Math.min(W / (x1 - x0 + 3), H / (y1 - y0 + 3.4))), whole(), Math.min(most(), most15)), c = aim();
      const l = c.x - W / c.z / 2, r = c.x + W / c.z / 2, t = c.y - H / c.z / 2, b = c.y + H / c.z / 2, e = 1; // the edge of the map itself is fine
      const inside = (x0 - e >= l || l <= 0.1) && (x1 + e <= r || r >= map.w - 0.1) && (y0 - e >= t || t <= 0.1) && (y1 + e <= b || b >= map.h + 0.8) && x0 >= l && x1 <= r && y0 >= t && y1 <= b;
      if (inside && c.z >= z * 0.82) return;
      look({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z }, ms);
    }
    function known() { // the middle of all squares that are not dark
      const rows = Array.isArray(st.fog) ? st.fog : []; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] !== '0') { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } }); if (x1 < 0) return null;
      return { free: true, x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: Math.min(Math.floor(Math.min(W / (x1 - x0 + 0.6), H / (y1 - y0 + 0.6))), Math.floor(Math.max(W / 15, H / 10))) };
    }
    function center(id, ms = 450) { const t = toks.get(id); if (!t || !W) return; const z = tv ? Math.max(cam.z, Math.floor(W / 15)) : dm ? aim().z : Math.max(aim().z, homeZ()); look({ x: t.fx + 0.5 + over.r * dpr / z / 2, y: t.fy + 0.5 + over.b * dpr / z / 2, z }, ms); }
    // A panel covers a part of the map: the map stays where it is, and only slides when the chosen one would be behind it. It slides back when the panel closes.
    function cover(r, b, id) {
      const now1 = over.r !== r || over.b !== b; over = { r, b }; if (!placed || !map || tv) return; const c = aim(), same = pushed && ['x', 'y', 'z'].every((k) => Math.abs(pushed.to[k] - c[k]) < 0.02);
      if (id == null) { const back = same ? pushed.from : c; pushed = null; if (now1) look(back, 250); return; }
      const t = toks.get(id), m = Math.min(c.z * 1.3, wide() / 3, high() / 3); if (!t) return; const off = (v, room) => (v < m ? v - m : v > room - m ? v - room + m : 0), x = off((t.fx + 0.5 - c.x) * c.z + W / 2, wide()), y = off((t.fy + 0.5 - c.y) * c.z + H / 2, high()); if (!x && !y) return;
      const from = same ? pushed.from : c; look({ ...c, x: c.x + x / c.z, y: c.y + y / c.z }, 250); pushed = { from, to: { ...aim() } };
    }
    function place() { // the first look
      if (placed || !map || !W || !st) return; const t = toks.get(me);
      if (tv) auto(0); else if (mode === 'hero' && t) cam = keep({ x: t.fx + 0.5, y: t.fy + 0.5, z: homeZ() }); else cam = keep(entire());
      placed = true; draw();
    }
    function size() {
      if (dead) return; const r = canvas.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1), box = canvas.parentElement, w = Math.round((canvas.clientWidth || r.width) * d), h = Math.round(Math.min(canvas.clientHeight || r.height, box ? box.clientHeight || 1e9 : 1e9) * d);
      if (!w || !h || (w === W && h === H && d === dpr)) return;
      const was = W, tight = map && placed && cam.z <= whole(), k = d / dpr; W = canvas.width = w; H = canvas.height = h; dpr = d; if (glide) cam = { ...glide.b }; glide = null;
      if (map && placed && was) { if (tv) { cam = keep(cam); auto(0); cam = keep(cam); } else cam = keep({ ...cam, z: tight ? whole() : Math.round(cam.z * k) }); }
      place(); if (raf) cancelAnimationFrame(raf); raf = 0; frame(now()); // at once: a new size makes the canvas empty
    }

    // ---- the parts that stand still are drawn once ----
    const loaded = () => { if (dead || !map || !map.pic) return; still = null; draw(); };
    function paint(c, z, x0, y0, x1, y1) {
      if (map.pic) return picTiles(c, map, picOf(map.pic.img, loaded), z, Math.max(0, x0), Math.max(0, y0), Math.min(map.w - 1, x1), Math.min(map.h - 1, y1), doors);
      for (let y = Math.max(0, y0); y <= Math.min(map.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(map.w - 1, x1); x++) {
        const ch = tileAt(x, y); if (ch === ' ') continue; const seed = seedOf(x, y), open = !!doors[x + ',' + y], below = tileAt(x, y + 1);
        if (!tryArt('tile', c, ch, x * z, y * z, z, { seed, open, below, theme: map.theme })) plainTile(c, ch, x * z, y * z, z, seed, open, below);
        if (ch !== '#') { c.strokeStyle = 'rgba(255,255,255,.10)'; c.lineWidth = Math.max(1, Math.round(z / 60)); c.strokeRect(x * z + 0.5, y * z + 0.5, z - 1, z - 1); }
      }
      for (const p of map.props || []) if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && !tryArt('prop', c, p.kind, p.x * z, p.y * z, z, 0)) plainProp(c, p.kind, p.x * z, p.y * z, z);
    }
    function picture(sz) { // sz: how large the figures are drawn. A picture map itself stays smaller, it has no more detail to show
      const z = map.pic ? Math.min(sz, drawn()) : sz; if (still && still.z === z && still.map === map) { if (still.sz !== sz) { still.sz = sz; sprites.clear(); } return; } const c = still ? still.c : document.createElement('canvas'); c.width = map.w * z; c.height = map.h * z;
      still = { c, z, sz, map, g: c.getContext('2d') }; sprites.clear(); paint(still.g, z, 0, 0, map.w - 1, map.h - 1);
    }
    function redoor(x, y) {
      if (!still) return; const { g: c, z } = still; c.save(); c.beginPath(); c.rect((x - 1) * z, (y - 1) * z, 3 * z, 3 * z); c.clip(); c.clearRect((x - 1) * z, (y - 1) * z, 3 * z, 3 * z); paint(c, z, x - 2, y - 2, x + 2, y + 2); c.restore();
    }
    // A token that does not move is one picture as well, larger than its square so no head or weapon is cut off.
    function sprite(d, face, anim) {
      const z = still.sz, key = [d.kind, d.color, face, anim, !!d.down].join(); let c = sprites.get(key);
      if (!c) { c = document.createElement('canvas'); c.width = z * 3; c.height = Math.ceil(z * 2.9); figure(c.getContext('2d'), d, z, Math.ceil(z * 1.4), z, face, anim, anim === 'down' ? 9 : 0); if (sprites.size > 60) sprites.clear(); sprites.set(key, c); }
      return c;
    }
    function figure(c, d, x, y, z, face, anim, t) {
      const o = { anim, t, face, color: d.color, dim: !!d.down && d.side !== 'hero' }; if (tryArt('token', c, d.kind, x, y, z, o)) return;
      c.save(); if (anim === 'attack') c.translate(face * z * 0.18 * Math.sin(Math.min(1, t / 0.45) * Math.PI), 0); if (anim === 'walk') c.translate(0, -Math.abs(Math.sin(t * 11)) * z * 0.06); if (anim === 'hurt') c.translate(Math.sin(t * 50) * z * 0.05, 0); plainToken(c, d.kind, x, y, z, o); c.restore();
    }

    // ---- tokens. d: what is shown. last: the newest state. They differ while an event still plays. fx, fy: the square it ends on. ----
    const fresh = (d) => ({ id: d.id, d, last: d, x: d.x, y: d.y, fx: d.x, fy: d.y, face: d.side === 'monster' ? -1 : 1, walks: [], busy: 0, strike: 0, hurt: 0, fell: 0, born: 0, gone: 0 });
    let veil = {}; const seen = (d) => (dm ? !(veil.monsters && d.side === 'monster') : !d.hidden);
    function where(t, at) {
      while (t.walks.length) {
        const w = t.walks[0], n = w.path.length - 1, p = (at - w.t0) / w.per;
        if (p < 0) return [t.x, t.y, false];
        if (p < n) { const i = Math.floor(p), a = w.path[i], b = w.path[i + 1], k = p - i; if (a[0] !== b[0]) t.face = b[0] > a[0] ? 1 : -1; t.x = a[0] + (b[0] - a[0]) * k; t.y = a[1] + (b[1] - a[1]) * k; return [t.x, t.y, true]; }
        [t.x, t.y] = w.path[n]; t.walks.shift();
      }
      t.x = t.fx; t.y = t.fy; return [t.x, t.y, false];
    }
    // The ring of whoever moved last stays at full strength for a while, then fades to how the others wait.
    const MOVED = 30000, FADING = 1500, bright = (o, t) => (active(o) ? 1 : o.k.id === moved ? clamp((movedAt + MOVED + FADING - t) / FADING, 0, 1) : 0), ringOf = (o) => shows.ring + (1 - shows.ring) * (o.bright || 0);
    function justMoved(id) { moved = id; movedAt = now(); clearTimeout(movedT); movedT = setTimeout(() => alive(now() + FADING + 100), MOVED); }
    function walk(t, list) {
      const path1 = (Array.isArray(list) ? list : []).filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])); if (!path1.length) return;
      if (path1[0][0] !== t.fx || path1[0][1] !== t.fy) path1.unshift([t.fx, t.fy]); const n = path1.length - 1; [t.fx, t.fy] = path1[n]; if (!n) return;
      justMoved(t.id); t.went = { path: path1, t0: now() }; if (calm()) { t.walks = []; return draw(); }
      const t0 = Math.max(now(), t.busy), per = BOARD.stepTime(n); t.walks.push({ path: path1, t0, per }); t.busy = t0 + per * n; alive(t.busy + 50); 
    }
    const settle = (t, at) => { if (t.last === t.d || at < t.busy) return; if (t.last.down && !t.d.down) { t.fell = calm() ? 0 : at; alive(at + FALL); } if (!t.last.down) t.fell = 0; t.d = t.last; };
    function strike(ev, kind) { // kind: hit, miss or heal
      const a = toks.get(ev.by), b = toks.get(ev.target) || (kind === 'heal' ? a : null); if (!b) return;
      const fast = calm(), t0 = Math.max(now(), a ? a.busy : 0, b.busy), hit = t0 + (fast ? 0 : IMPACT), self = !a || a === b;
      if (!self && a.fx !== b.fx) a.aim = b.fx > a.fx ? 1 : -1;
      if (!fast) {
        if (!self) { a.strike = t0; a.busy = Math.max(a.busy, t0 + STRIKE); }
        fxs.push({ name: ev.fx || (kind === 'heal' ? 'heal' : 'slash'), a: self ? b : a, b, t0: t0 + (self ? 0 : 60), ms: FX }); if (kind === 'miss') fxs.push({ name: 'miss', a: self ? b : a, b, t0: hit, ms: FX });
        if (kind === 'hit') b.hurt = hit; b.busy = Math.max(b.busy, hit + (kind === 'hit' ? HURT * 0.6 : 0)); alive(hit + HURT);
      }
      const n = Number(kind === 'heal' ? ev.n : ev.dmg); floats.push({ b, text: kind === 'miss' ? 'Miss' : (kind === 'heal' ? '+' : '−') + (Number.isFinite(n) ? n : ''), color: { hit: '#ffb3a6', miss: '#ffffff', heal: '#8ff0ae' }[kind], t0: hit, ms: 1500 }); alive(hit + 1550);
    }

    let raw = null, plain = null; const turn = () => shows.turn || 0; // the state and the map as they came
    function event(ev) {
      if (ev && map && turn()) { const at = (p) => spin(p[0], p[1], plain.w, plain.h, turn()); if (Array.isArray(ev.path)) ev = { ...ev, path: ev.path.map((p) => (Array.isArray(p) ? at(p) : p)) }; if (Number.isInteger(ev.x) && Number.isInteger(ev.y)) { const [x, y] = at([ev.x, ev.y]); ev = { ...ev, x, y }; } }
      if (!ev || !map) return; const t = toks.get(ev.id);
      if (ev.e === 'move' && t) { walk(t, ev.path); if (tv) auto(Math.max(700, t.busy - now())); else if (t.id === me) chase(t); draw(); }
      else if (ev.e === 'hit' || ev.e === 'miss' || ev.e === 'heal') strike(ev, ev.e);
      else if (ev.e === 'down' && t) { t.last = { ...t.last, down: true, hurt: 3 }; alive(t.busy + FALL); }
      else if (ev.e === 'spawn' && t) { if (dm || calm()) return; t.born = now(); alive(now() + 500); }
      else if (ev.e === 'spawn') pendingSpawn.add(ev.id);
      else if (ev.e === 'gone' && t) { if (!dm) leave(t); } // the DM still sees what only went out of sight
      else if (ev.e === 'door') { setDoor(ev.x, ev.y, !!ev.open); if (!calm()) { doorsAt.push({ x: ev.x, y: ev.y, t0: now() }); alive(now() + 520); } }
      else if (ev.e === 'ping') ping(ev);
      else if (ev.e === 'undo') { fxs = []; floats = []; for (const x of toks.values()) { x.walks = []; x.busy = x.strike = x.hurt = 0; } draw(); }
    }
    // Somebody points at a square: rings that shrink onto it and blink, above everything. The TV moves so it is in the picture; other screens stay where they are and get an arrow at the edge.
    let pingT = 0, before = null; const PING = 1200; // one ring closes in this time
    function ping(ev) {
      if (!Number.isInteger(ev.x) || !Number.isInteger(ev.y)) return; const ms = clamp(+ev.secs || 5, 1, 30) * 1000; pings = [...pings.slice(-4), { x: ev.x, y: ev.y, look: ev.look, name: typeof ev.name === 'string' ? ev.name : '', t0: now(), ms }]; alive(now() + ms + 60);
      if (tv) { if (pings.length === 1) before = { map, c: { ...aim() } }; auto(); clearTimeout(pingT); pingT = setTimeout(() => { pings = pings.filter((p) => now() - p.t0 < p.ms); if (before && before.map === map) look(before.c, 700); before = null; auto(); }, Math.max(...pings.map((p) => p.t0 + p.ms)) - now() + 80); }
    }
    function pingRing(x, y, r, w, c, a) { g.globalAlpha = a; g.lineWidth = w * 1.9; g.strokeStyle = 'rgba(10,11,15,.8)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }
    function pingMark(p, t, z, X, Y) {
      const age = t - p.t0, c = ((typeof S !== 'undefined' && S.PINGS[p.look]) || ['', '#ffd35c'])[1], sign = (typeof S !== 'undefined' && S.PINGS[p.look] || [])[2], still0 = calm(), end = clamp((p.ms - age) / 300, 0, 1), px = X(p.x + 0.5), py = Y(p.y + 0.5), pad = Math.min(46 * dpr, W / 6, H / 6), x = clamp(px, pad, W - pad), y = clamp(py, pad, H - pad), off = px < 0 || py < 0 || px > W || py > H;
      const at = off ? [x, y] : [px, py], big = off ? pad * 0.9 : Math.max(z * 2.4, 70 * dpr), small = off ? pad * 0.42 : Math.max(z * 0.55, 16 * dpr), w = Math.max(z * 0.09, 4 * dpr); g.save(); g.lineCap = g.lineJoin = 'round';
      if (still0) pingRing(...at, small * 1.5, w, c, end); else for (const lag of [0, 0.5]) { const n = age / PING - lag; if (n < 0) continue; const k = n % 1; pingRing(...at, big + (small - big) * ease(k), w * (1.5 - 0.5 * k), c, end * Math.min(1, k * 5) * (0.55 + 0.45 * Math.cos(k * Math.PI * 4))); } // each ring blinks twice on its way in: under three flashes a second
      g.globalAlpha = end; if (off) { const a = Math.atan2(py - y, px - x); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(pad * 0.34, 0); g.lineTo(-pad * 0.2, -pad * 0.27); g.lineTo(-pad * 0.08, 0); g.lineTo(-pad * 0.2, pad * 0.27); g.closePath(); g.lineWidth = 5 * dpr; g.strokeStyle = 'rgba(10,11,15,.9)'; g.stroke(); g.fillStyle = c; g.fill(); }
      else if (sign) word(sign, px, py, Math.max(z * 0.8, 24 * dpr), c); else { g.beginPath(); g.arc(px, py, Math.max(z * 0.1, 4 * dpr), 0, 7); g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(10,11,15,.9)'; g.stroke(); g.fillStyle = c; g.fill(); }
      if (p.name && !off) { g.globalAlpha = end; word(p.name, px, py + small * 1.5 + 12 * dpr, Math.max(z * 0.26, 14 * dpr), c); }
      g.restore();
    }
    const pendingSpawn = new Set();
    function leave(t) { if (t.gone) return; if (calm()) { toks.delete(t.id); return draw(); } t.gone = Math.max(now(), t.busy); alive(t.gone + 450); }
    function setDoor(x, y, open) { const k = x + ',' + y; if (!!doors[k] === open) return; doors = { ...doors, [k]: open }; if (!open) delete doors[k]; redoor(x, y); draw(); }
    function chase(t) { // my own hero walked to the edge of the screen
      const c = aim(), mx = Math.min(2, W / c.z / 4), my = Math.min(2, H / c.z / 4); if (Math.abs(t.fx + 0.5 - c.x) > W / c.z / 2 - mx || Math.abs(t.fy + 0.5 - c.y) > H / c.z / 2 - my) center(t.id, 600);
    }

    function mist(rows, first, fine) {
      const key = Array.isArray(rows) ? (fine ? 'q' : '') + rows.join('/') : ''; if (key === (fog ? fog.key : '')) return; const was = fog; fog = null;
      if (key && fine) { const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = map.w * 4; c.height = map.h * 4; q.fillStyle = dm ? 'rgba(12,14,34,.68)' : VOID; for (let y = 0; y < map.h * 4; y++) for (let x = 0; x < map.w; x++) { const n = parseInt((rows[y] || '')[x] || '0', 16); if (!n) q.fillRect(x * 4, y, 4, 1); else if (n < 15) for (let i = 0; i < 4; i++) if (!(n >> (3 - i) & 1)) q.fillRect(x * 4 + i, y, 1, 1); } fog = { c, key }; }
      else if (key) { const c = document.createElement('canvas'); c.width = map.w; c.height = map.h; const q = c.getContext('2d'); for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) { const k = (rows[y] || '')[x]; if (dm ? k === '0' : k !== '2') { q.fillStyle = dm ? 'rgba(12,14,34,.68)' : k === '1' ? 'rgba(9,9,18,.62)' : VOID; q.fillRect(x, y, 1, 1); } } fog = { c, key }; }
      if (!first && was && fog && !calm()) { fogWas = was; fogAt = now(); alive(fogAt + 650); } else fogWas = null;
    }
    const fogOf = (s, first) => { const fine = Array.isArray(s.mist); mist(dm ? s.dm && s.dm.fog && (fine ? s.mist : s.dm.fog) : shows.fog ? (fine ? s.mist : s.fog) : null, first, fine); };
    function state(s) {
      if (!s || !Array.isArray(s.tokens)) return; let m = typeof s.map === 'object' && s.map ? s.map : typeof MAPS !== 'undefined' ? MAPS[s.map] : null; if (!m) return; raw = s; plain = m; s = turnState(s, m, turn()); m = turnMap(m, turn());
      const first = map !== m, turned = !st || st.turn !== s.turn; st = s;
      if (first) { map = m; still = null; toks.clear(); fxs = []; floats = []; pings = []; placed = false; doors = { ...(s.doors || {}) }; }
      else { const want = s.doors || {}; for (const k of new Set([...Object.keys(doors), ...Object.keys(want)])) if (!!doors[k] !== !!want[k]) { const [x, y] = k.split(',').map(Number); setDoor(x, y, !!want[k]); } }
      fogOf(s, first); const at = now(), here = new Set();
      for (const d of s.tokens) {
        if (!seen(d)) continue; here.add(d.id); let t = toks.get(d.id);
        if (!t || t.gone) { t = fresh(d); toks.set(d.id, t); if (pendingSpawn.has(d.id) && !calm()) { t.born = at; alive(at + 500); } }
        if (t.fx !== d.x || t.fy !== d.y) { if (!first) justMoved(d.id); t.fx = d.x; t.fy = d.y; t.walks = []; } // no event told us: just be there
        t.last = d; if (at >= t.busy) { if (d.down && !t.d.down && !first) settle(t, at); else t.d = d; } else alive(t.busy + 40);
      }
      pendingSpawn.clear(); for (const t of [...toks.values()]) if (!here.has(t.id)) leave(t);
      if (turned) { turnAt = calm() ? 0 : at; if (turnAt) alive(at + PULSE); }
      size(); place(); if (tv && !first) auto(); if (tv && s.tokens.some((d) => d.mini)) draw(); const mine = toks.get(me); if (mine && !tv && !first && !grabbed && turned && s.turn === me) chase(mine); draw();
    }

    // ---- a frame ----
    function frame(t) {
      raf = 0; if (dead || !W) return; t = now(); if (t - artAt < 250 && !calm()) artT += (t - artAt) / 1000; artAt = t; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = VOID; g.fillRect(0, 0, W, H); if (!map || !placed) return;
      if (glide) { const p = clamp((t - glide.t0) / glide.ms, 0, 1), k = ease(p), { a, b } = glide; cam = p === 1 ? b : { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }; if (p === 1) glide = null; }
      if (!still || (!glide && !pinch)) picture(Math.round(cam.z)); // while zooming the old picture is stretched
      const z = cam.z, ox = Math.round(W / 2 - cam.x * z), oy = Math.round(H / 2 - cam.y * z), X = (x) => ox + x * z, Y = (y) => oy + y * z;
      if (still.z === z) g.drawImage(still.c, ox, oy); else g.drawImage(still.c, ox, oy, map.w * z, map.h * z);
      if (fog && !veil.fog) { g.imageSmoothingEnabled = false; g.drawImage(fog.c, ox, oy, map.w * z, map.h * z); const p = (t - fogAt) / 600; if (fogWas && p < 1) { g.globalAlpha = 1 - p; g.drawImage(fogWas.c, ox, oy, map.w * z, map.h * z); g.globalAlpha = 1; } else fogWas = null; g.imageSmoothingEnabled = true; }
      if (painted) { g.fillStyle = painted.on ? 'rgba(255,211,92,.45)' : 'rgba(224,83,61,.45)'; g.beginPath(); const k = painted.fine ? 4 : 1; for (const [x, y] of painted.cells) g.rect(X(x / k), Y(y / k), z / k, z / k); g.fill(); }
      if (ring && brush && ring.at) { g.strokeStyle = ring.color; g.lineWidth = Math.max(2, 2 * dpr); g.beginPath(); g.arc(X(ring.at[0]), Y(ring.at[1]), ring.size * z / 2, 0, 7); g.stroke(); }
      if (reach && reach.length) area(z, X, Y);
      for (const d of doorsAt) { const p = (t - d.t0) / 500; if (p < 1) { g.globalAlpha = 1 - p; g.strokeStyle = GOLD; g.lineWidth = z * 0.08; round(g, X(d.x) - z * p * 0.3, Y(d.y) - z * p * 0.3, z * (1 + p * 0.6), z * (1 + p * 0.6), z * 0.15); g.stroke(); g.globalAlpha = 1; } }
      doorsAt = doorsAt.filter((d) => t - d.t0 < 500);
      if (path && path.length) route(z, X, Y);
      const pins = dm ? (!veil.traps && st.dm && st.dm.marks) || [] : st.marks || []; for (const k of pins) pin(k, X(k.x), Y(k.y), z);
      ghosts(z, X, Y);
      const list = []; for (const k of toks.values()) { if (k.gone && t > k.gone + 420) { toks.delete(k.id); continue; } settle(k, t); const [x, y, moving] = where(k, t); list.push({ k, d: k.d, x: X(x), y: Y(y), sx: x, sy: y, moving }); }
      const lying = (o) => (o.d.down && o.d.side !== 'hero' ? 0 : o.d.down ? 1 : 2); list.sort((a, b) => lying(a) - lying(b) || a.sy - b.sy || a.sx - b.sx);
      // On top, complete: whose turn it is, and above that whoever moved last. The rest share their layers.
      const top = [st.turn, moved].filter((id, i, l) => id && l.lastIndexOf(id) === i).map((id) => list.find((o) => o.k.id === id)).filter((o) => o && !(o.d.down && o.d.side !== 'hero')); for (const o of top) { o.top = true; o.bright = bright(o, t); }
      for (const l of [list.filter((o) => !o.top), ...top.map((o) => [o])]) {
        for (const o of l) if (asMini(o)) mini(o, z, t, X, Y); else base(o, z, t);
        for (const o of l) if (!asMini(o)) body(o, z, t);
        for (const o of l) if (marks && marks.has(o.k.id)) target(o, z);
        for (const o of l) worn(o, z, t);
        for (const o of l) tag(o, z, t, list);
      }
      if (steps) stepMarks(z, X, Y);
      for (const f of fxs) { const p = (t - f.t0) / f.ms; if (p < 0 || p > 1) continue; const a = [X(f.a.x + 0.5), Y(f.a.y + 0.5)], b = [X(f.b.x + 0.5), Y(f.b.y + 0.5)]; if (!tryArt('fx', g, f.name, a[0], a[1], b[0], b[1], z, p)) { g.save(); plainFx(g, f.name, a[0], a[1], b[0], b[1], z, p); g.restore(); } }
      fxs = fxs.filter((f) => t < f.t0 + f.ms);
      for (const f of floats) { const p = (t - f.t0) / f.ms; if (p < 0 || p > 1) continue; const up = calm() ? 0.15 : 0.35 * ease(Math.min(1, p * 1.6)); g.globalAlpha = p > 0.75 ? (1 - p) * 4 : 1; word(f.text, X(f.b.x + 0.5), Y(f.b.y + 0.35 - up), Math.max(z * 0.46, 18 * dpr), f.color); g.globalAlpha = 1; }
      floats = floats.filter((f) => t < f.t0 + f.ms);
      pings = pings.filter((p) => t - p.t0 < p.ms); for (const p of pings) pingMark(p, t, z, X, Y);
      const hand = carried && toks.get(carried.id); if (hand) { const x = X(carried.x) - z / 2, y = Y(carried.y) - z / 2; g.globalAlpha = 0.45; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x + z / 2, y + z * 0.95, z * 0.42, z * 0.16, 0, 0, 7); g.fill(); g.globalAlpha = 0.9; g.drawImage(sprite(hand.last, hand.face || 1, 'idle'), x - z, y - z * 1.6, z * 3, z * 2.9); g.globalAlpha = 1; }
      if (cursor && document.activeElement === canvas) { g.strokeStyle = '#fff'; g.lineWidth = Math.max(3, z * 0.07); g.setLineDash([z * 0.2, z * 0.12]); g.strokeRect(X(cursor[0]) + 2, Y(cursor[1]) + 2, z - 4, z - 4); g.setLineDash([]); }
      if (t < until || glide) draw(); else if (beats() && !beat) beat = setTimeout(() => { beat = 0; draw(); }, tv ? 80 : 50); // 12 to 20 pictures a second is enough for a slow pulse, and kind to a phone's battery
    }
    // A trap, a secret, a mechanism or a note. Dashed: only the DM sees it.
    function pin(k, x, y, z) {
      const c = ((typeof S !== 'undefined' && S.MARKS[k.kind]) || ['', '#ffd35c'])[1], cx = x + z / 2, cy = y + z / 2, r = z * 0.36, mine = dm && !k.shown; g.save(); g.lineJoin = g.lineCap = 'round'; if (k.done) g.globalAlpha = 0.6;
      round(g, x + z * 0.07, y + z * 0.07, z * 0.86, z * 0.86, z * 0.2); g.fillStyle = 'rgba(13,14,19,.8)'; g.fill(); g.lineWidth = Math.max(2, z * 0.06); g.strokeStyle = c; if (mine) g.setLineDash([z * 0.13, z * 0.11]); g.stroke(); g.setLineDash([]); g.lineWidth = Math.max(2, z * 0.075); g.fillStyle = c; g.beginPath();
      if (k.kind === 'trap') { g.moveTo(cx, cy - r * 0.72); g.lineTo(cx + r * 0.78, cy + r * 0.6); g.lineTo(cx - r * 0.78, cy + r * 0.6); g.closePath(); g.moveTo(cx, cy - r * 0.2); g.lineTo(cx, cy + r * 0.14); g.moveTo(cx, cy + r * 0.38); g.lineTo(cx, cy + r * 0.39); g.stroke(); }
      else if (k.kind === 'secret') { g.arc(cx, cy - r * 0.24, r * 0.36, Math.PI * 1.05, Math.PI * 2.4); g.lineTo(cx, cy + r * 0.32); g.moveTo(cx, cy + r * 0.68); g.lineTo(cx, cy + r * 0.69); g.stroke(); }
      else if (k.kind === 'lever') { g.moveTo(cx - r * 0.62, cy + r * 0.6); g.lineTo(cx + r * 0.62, cy + r * 0.6); g.moveTo(cx - r * 0.05, cy + r * 0.5); g.lineTo(cx + r * 0.42, cy - r * 0.42); g.stroke(); g.beginPath(); g.arc(cx + r * 0.47, cy - r * 0.52, r * 0.2, 0, 7); g.fill(); }
      else { for (const [d, w] of [[-0.48, 0.62], [0, 0.62], [0.48, 0.2]]) { g.moveTo(cx - r * 0.62, cy + r * d); g.lineTo(cx + r * w, cy + r * d); } g.stroke(); }
      if (k.done) { g.strokeStyle = '#f4efe2'; g.beginPath(); g.moveTo(cx - r, cy + r); g.lineTo(cx + r, cy - r); g.stroke(); }
      if (z >= 26 * dpr && (!dm || veil.names)) word([...k.name].length > 16 ? [...k.name].slice(0, 15).join('') + '…' : k.name, cx, y + z * 1.02, Math.max(12 * dpr, Math.min(z * 0.26, 24 * dpr)), c); g.restore();
    }
    function word(text, x, y, px, color) { g.font = `800 ${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = px * 0.24; g.strokeStyle = 'rgba(10,11,15,.92)'; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); }
    // Where the heroes want to go when the party moves together: a faint figure, a dotted line to it and a tick when they are ready.
    function ghosts(z, X, Y) {
      if (!st || st.phase !== 'explore') return; for (const k of toks.values()) {
        const w = k.last.intent, to = w && w.to; if (!to || k.gone || k.walks.length || !still) continue; const c = hexOf(k.last.color), x = X(to[0]), y = Y(to[1]);
        g.lineCap = 'round'; g.lineWidth = Math.max(2, z * 0.07); g.strokeStyle = c; g.globalAlpha = 0.85; g.setLineDash([z * 0.02, z * 0.2]); if (!(path && k.id === me)) { g.beginPath(); g.moveTo(X(k.fx + 0.5), Y(k.fy + 0.75)); g.lineTo(x + z / 2, y + z * 0.75); g.stroke(); } g.setLineDash([z * 0.16, z * 0.1]); round(g, x + z * 0.05, y + z * 0.05, z * 0.9, z * 0.9, z * 0.16); g.stroke(); g.setLineDash([]);
        g.globalAlpha = 0.6; g.drawImage(sprite(k.last, to[0] < k.fx ? -1 : 1, 'idle'), x - z, y - z * 1.4, z * 3, z * 2.9); g.globalAlpha = 1;
        if (w.ready) { const r = Math.max(z * 0.17, 7 * dpr), a = x + z - r * 0.8, b = y + r * 0.8; g.beginPath(); g.arc(a, b, r, 0, 7); g.fillStyle = '#58d68d'; g.fill(); g.lineWidth = r * 0.32; g.lineJoin = 'round'; g.strokeStyle = '#0d0e13'; g.beginPath(); g.moveTo(a - r * 0.45, b); g.lineTo(a - r * 0.1, b + r * 0.38); g.lineTo(a + r * 0.5, b - r * 0.38); g.stroke(); }
      }
    }
    // A planned turn: a number in the kind's color where each step happens.
    const KIND = { walk: '#6fb1ff', hit: '#ff8a7a', help: '#59c98a', self: '#e9b44c', door: '#d6a77a', do: '#c08bff' };
    function stepMarks(z, X, Y) {
      const n = new Map(), r = Math.max(z * 0.17, 8 * dpr); steps.forEach((q, i) => { const k = q.x + ',' + q.y, c = n.get(k) || 0; n.set(k, c + 1); const x = X(q.x) + r * (0.9 + c * 1.7), y = Y(q.y) + r * 0.9; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = q.bad ? '#5a5f6c' : KIND[q.kind] || GOLD; g.fill(); g.lineWidth = Math.max(1.5, r * 0.16); g.strokeStyle = '#0d0e13'; g.stroke(); g.fillStyle = '#0d0e13'; g.font = `700 ${Math.round(r * 1.35)}px 'Segoe UI', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x, y + r * 0.08); });
    }
    function area(z, X, Y) {
      const has = new Set(reach.map((c) => c[0] + ',' + c[1])); g.fillStyle = 'rgba(120,190,255,.24)'; g.beginPath(); for (const [x, y] of reach) g.rect(X(x), Y(y), z, z); g.fill();
      g.fillStyle = 'rgba(214,236,255,.8)'; g.beginPath(); for (const [x, y] of reach) { const cx = X(x) + z / 2, cy = Y(y) + z / 2, r = Math.max(1.5, z * 0.05); g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, 7); } g.fill();
      g.strokeStyle = '#a9d5ff'; g.lineWidth = Math.max(2, z * 0.05); g.lineCap = 'round'; g.beginPath();
      for (const [x, y] of reach) for (const [dx, dy, a, b, c, d] of [[0, -1, 0, 0, 1, 0], [0, 1, 0, 1, 1, 1], [-1, 0, 0, 0, 0, 1], [1, 0, 1, 0, 1, 1]]) if (!has.has((x + dx) + ',' + (y + dy))) { g.moveTo(X(x + a), Y(y + b)); g.lineTo(X(x + c), Y(y + d)); } g.stroke();
    }
    function route(z, X, Y) {
      g.lineCap = g.lineJoin = 'round'; for (const [w, c] of [[0.2, 'rgba(10,11,15,.75)'], [0.1, GOLD]]) { g.lineWidth = z * w; g.strokeStyle = c; g.beginPath(); path.forEach(([x, y], i) => (i ? g.lineTo(X(x + 0.5), Y(y + 0.5)) : g.moveTo(X(x + 0.5), Y(y + 0.5)))); g.stroke(); }
      const [x, y] = path[path.length - 1]; g.lineWidth = z * 0.08; g.strokeStyle = GOLD; round(g, X(x) + z * 0.1, Y(y) + z * 0.1, z * 0.8, z * 0.8, z * 0.2); g.stroke();
    }
    // Under the feet: a round disc in the player's color for a hero, a red diamond for a monster. The one whose turn it is stands on a bright square.
    // The square keeps pulsing while it is up to whoever looks here: a player's own turn, a monster's turn for the DM, every turn on the TV.
    // The rings of rings-*.js and the badges of badges.js. Their own clock only runs while the board is moving anyway, so a phone does not draw all day and nothing jumps.
    let artT = 0, artAt = 0; const artOf = (d) => (typeof RINGS !== 'undefined' && RINGS.LIST[d.ring] ? d.ring : null), tone = (d) => (d.side === 'hero' ? hexOf(d.color) : '#ff5a45');
    function glory(x, y, z, a) { const m = g.createRadialGradient(x, y, z * 0.4, x, y, z * 1.02); m.addColorStop(0, `rgba(255,211,92,${a})`); m.addColorStop(0.55, `rgba(255,211,92,${a * 0.7})`); m.addColorStop(1, 'rgba(255,211,92,0)'); g.fillStyle = m; g.beginPath(); g.arc(x, y, z * 1.02, 0, 7); g.fill(); } // whose turn it is
    const underfoot = (o, z, wake) => RINGS.draw(g, artOf(o.d), o.x, o.y, z, { t: wake ? artT : Math.floor(artT * 4) / 4, wake, color: tone(o.d), fade: ringOf(o) }); // who waits moves in fewer steps: less work for a TV
    function worn(o, z, t) {
      const l = o.d.badges; if (!l || !l.length || typeof BADGES === 'undefined') return;
      g.globalAlpha = fade(o, t); BADGES.around(g, l, o.x, o.y, z, 1, artT, tv ? { out: shows.flat, speed: shows.spin, words: shows.words } : { once: true, words: dm && shows.words && z >= 30 * dpr, least: 10 * dpr }); g.globalAlpha = 1;
    }
    let beat = 0; const beats = () => { if (!st || calm()) return false; if (tv && [...toks.values()].some((k) => (k.last.mini || artOf(k.last)) && !k.last.down)) return true; if (!st.turn) return false; if (tv) return true; if (!dm) return st.turn === me; const k = toks.get(st.turn); return !!k && k.last.side === 'monster'; };
    const active = (o) => !!st.turn && o.k.id === st.turn;
    function fade(o, t) { const k = o.k; let a = k.gone ? clamp(1 - (t - k.gone) / 400, 0, 1) : k.born ? clamp((t - k.born) / 400, 0, 1) : 1; if (o.d.hidden) a *= 0.55; return a; }
    function foot(o, z, k) { const cx = o.x + z / 2, cy = o.y + z * 0.8, rx = z * 0.43 * k, ry = z * 0.25 * k; g.beginPath(); if (o.d.side === 'hero') g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); else { g.moveTo(cx, cy - ry * 1.15); g.lineTo(cx + rx * 1.1, cy); g.lineTo(cx, cy + ry * 1.15); g.lineTo(cx - rx * 1.1, cy); g.closePath(); } }
    function base(o, z, t) {
      const d = o.d; g.globalAlpha = fade(o, t) * (d.down && d.side !== 'hero' ? 0.5 : 1); const c = d.side === 'hero' ? hexOf(d.color) : '#e0533d', key = !(d.down && d.side !== 'hero') && artOf(d);
      if (key || d.ring === 'none') {
        const on = active(o), q = !on ? 0 : beats() ? 0.5 - 0.5 * Math.cos((t - turnAt) / 1400 * Math.PI * 2) : 0.5; if (on) glory(o.x + z / 2, o.y + z / 2, z, 0.3 + 0.45 * q);
        if (key) underfoot(o, z, on ? 1 : 0); g.fillStyle = 'rgba(10,11,15,.4)'; foot(o, z, 0.9); g.fill();
      } else {
      if (active(o)) { const p = (t - turnAt) / PULSE; if (turnAt && p < 1) { g.globalAlpha = 1 - p; g.strokeStyle = '#fff'; g.lineWidth = z * 0.07; foot(o, z, 1.1 + p * 1.1); g.stroke(); g.globalAlpha = 1; } round(g, o.x + z * 0.03, o.y + z * 0.03, z * 0.94, z * 0.94, z * 0.12); const q = beats() ? 0.5 - 0.5 * Math.cos((t - turnAt) / 1400 * Math.PI * 2) : 0.4; g.fillStyle = `rgba(255,211,92,${0.35 + 0.45 * q})`; g.fill(); g.lineWidth = Math.max(3, z * 0.09); g.strokeStyle = '#14161c'; g.stroke(); g.lineWidth = Math.max(2, z * 0.055); g.strokeStyle = '#fff'; g.stroke();
        if (beats()) { const e = z * (0.03 + 0.11 * q); g.globalAlpha = 0.35 + 0.65 * q; g.lineWidth = Math.max(2, z * 0.06); g.strokeStyle = GOLD; round(g, o.x - e, o.y - e, z + 2 * e, z + 2 * e, z * 0.16); g.stroke(); g.globalAlpha = 1; } }
      g.fillStyle = 'rgba(10,11,15,.55)'; foot(o, z, 1); g.fill(); g.strokeStyle = c; g.lineWidth = Math.max(2, z * 0.07); foot(o, z, 0.94); g.stroke(); }
      if (d.hidden) { g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, z * 0.035); g.setLineDash([z * 0.1, z * 0.08]); round(g, o.x + z * 0.05, o.y + z * 0.05, z * 0.9, z * 0.9, z * 0.14); g.stroke(); g.setLineDash([]); } g.globalAlpha = 1;
    }
    // A miniature stands on the TV here, so nothing is drawn in its way: a ring of mist in its color, around the base. After a move the new place calls for it,
    // with a line from the old one, until somebody has had the time to move it.
    const tint = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
    const asMini = (o) => tv && o.d.mini && !(o.d.down && o.d.side !== 'hero'), MINIWAIT = 9000;
    function mini(o, z, t, X, Y) {
      const d = o.d, k = o.k, c = d.side === 'hero' ? hexOf(d.color) : '#ff5a45', on = active(o), age = k.went ? t - k.went.t0 : 1e9, fresh = age < MINIWAIT; [o.x, o.y, o.sx, o.sy] = [X(k.fx), Y(k.fy), k.fx, k.fy]; const x = o.x + z / 2, y = o.y + z / 2, slow = calm();
      g.globalAlpha = fade(o, t); g.lineCap = 'round';
      if (fresh && k.went.path.length > 1) { g.globalAlpha *= Math.min(1, (MINIWAIT - age) / 1500); const [a, b] = k.went.path[0]; g.setLineDash([z * 0.02, z * 0.2]); g.lineDashOffset = slow ? 0 : -t / 1000 * z * 0.5; for (const [w, s] of [[0.13, 'rgba(10,11,15,.8)'], [0.08, c]]) { g.lineWidth = z * w; g.strokeStyle = s; g.beginPath(); k.went.path.forEach(([px, py], i) => (i ? g.lineTo(X(px + 0.5), Y(py + 0.5)) : g.moveTo(X(px + 0.5), Y(py + 0.5)))); g.stroke(); } g.setLineDash([]); g.lineWidth = z * 0.05; g.strokeStyle = c; g.beginPath(); g.arc(X(a + 0.5), Y(b + 0.5), z * 0.3, 0, 7); g.stroke(); g.globalAlpha = fade(o, t); }
      if (d.ring === 'none' || artOf(d)) { const w = on ? 1 : fresh ? Math.min(1, (MINIWAIT - age) / 1500) : 0; if (w) glory(x, y, z, (on ? 0.3 + (slow ? 0.2 : 0.4 * (0.5 - 0.5 * Math.cos((t - turnAt) / 1400 * Math.PI * 2))) : 0.4) * w); if (artOf(d)) underfoot(o, z, w); g.globalAlpha = 1; return; }
      // Mist, mostly outside the square: a base of one inch covers the square itself. Faint while nothing happens, bright on its turn and after a move.
      const wake = on ? 1 : fresh ? Math.min(1, (MINIWAIT - age) / 1500) : 0, all = g.globalAlpha * Math.max(ringOf(o), shows.ring + (1 - shows.ring) * wake), time = slow ? 0 : t / 1000, way = d.side === 'hero' ? 1 : -1, breath = slow ? 0.5 : 0.5 + 0.5 * Math.sin(time * (1 + wake * 1.6) + k.fx), R = z * (0.57 + 0.03 * breath * (1 + wake));
      const puff = (px, py, size, color, a) => { const m = g.createRadialGradient(px, py, 0, px, py, size); m.addColorStop(0, tint(color, a)); m.addColorStop(0.45, tint(color, a * 0.45)); m.addColorStop(1, tint(color, 0)); g.fillStyle = m; g.beginPath(); g.arc(px, py, size, 0, 7); g.fill(); };
      const halo = (color, a, wide) => { const o1 = R + z * wide, m = g.createRadialGradient(x, y, z * 0.36, x, y, o1), at = (R - z * 0.36) / (o1 - z * 0.36); m.addColorStop(0, tint(color, 0)); m.addColorStop(at, tint(color, a)); m.addColorStop(at + (1 - at) * 0.4, tint(color, a * 0.4)); m.addColorStop(1, tint(color, 0)); g.fillStyle = m; g.beginPath(); g.arc(x, y, o1, 0, 7); g.fill(); };
      g.globalAlpha = all; halo('#0a0b14', 0.5, 0.3); halo(c, 0.8, 0.24 + 0.1 * wake); // the dark one first, so it shows on a bright map too
      for (let q = 0; q < 9; q++) { const a = way * time * (0.35 + 0.35 * wake) + q * Math.PI * 2 / 9 + 0.25 * Math.sin(time * 0.9 + q * 2), far = R + z * 0.07 * Math.sin(time * 0.7 + q * 1.7); puff(x + Math.cos(a) * far, y + Math.sin(a) * far, z * (0.17 + 0.06 * Math.sin(time + q * 2.3)), q % 3 ? c : '#ffffff', q % 3 ? 0.7 : 0.45); }
      if (wake) { halo(on ? GOLD : '#ffffff', 0.45 * wake * (0.5 + 0.5 * breath), 0.16); for (let q = 0; q < 7; q++) { const p = slow ? 0.3 : (time * 0.45 + q / 7) % 1, a = q * 2.4 + way * time * 0.6, far = R + z * 0.32 * p; g.globalAlpha = all * wake * Math.sin(p * Math.PI); puff(x + Math.cos(a) * far, y + Math.sin(a) * far, z * 0.06, '#ffffff', 1); } } // sparks drift away
      g.globalAlpha = 1;
    }
    function body(o, z, t) {
      const k = o.k, d = o.d; let anim = 'idle', at = 0; if (o.moving) { anim = 'walk'; at = t / 1000; }
      if (d.down) { anim = 'down'; at = k.fell ? (t - k.fell) / 1000 : 9; if (at * 1000 > FALL) at = 9; } else if (k.hurt && t >= k.hurt && t < k.hurt + HURT) { anim = 'hurt'; at = (t - k.hurt) / 1000; } else if (k.strike && t >= k.strike && t < k.strike + STRIKE) { anim = 'attack'; at = (t - k.strike) / 1000; k.face = k.aim || k.face; }
      g.globalAlpha = fade(o, t);
      if ((anim === 'idle' || (anim === 'down' && at === 9)) && still) { const s = sprite(d, k.face, anim); if (still.sz === z) g.drawImage(s, Math.round(o.x) - z, Math.round(o.y) - Math.ceil(z * 1.4)); else g.drawImage(s, o.x - z, o.y - z * 1.4, z * 3, z * 2.9); } else figure(g, d, o.x, o.y, z, k.face, anim, at);
      g.globalAlpha = 1;
    }
    function target(o, z) { // four corners and a dark edge, like a camera
      const a = z * 0.04, b = z * 0.96, n = z * 0.26; g.lineCap = 'round'; g.lineJoin = 'round'; for (const [w, c] of [[0.15, 'rgba(10,11,15,.9)'], [0.08, GOLD]]) { g.lineWidth = z * w; g.strokeStyle = c; g.beginPath(); for (const [x, y, dx, dy] of [[a, a, n, n], [b, a, -n, n], [b, b, -n, -n], [a, b, n, -n]]) { g.moveTo(o.x + x + dx, o.y + y); g.lineTo(o.x + x, o.y + y); g.lineTo(o.x + x, o.y + y + dy); } g.stroke(); }
    }
    // Name, wounds, "Down" and the arrow above whose turn it is.
    function tag(o, z, t, list) {
      const d = o.d, hero = d.side === 'hero', on = active(o); g.globalAlpha = fade(o, t);
      if (d.down && !(!hero && list.some((q) => q !== o && !q.d.down && Math.abs(q.sx - o.sx) < 0.6 && Math.abs(q.sy - o.sy) < 0.6))) { const s = z * 0.13, cx = o.x + z / 2, cy = o.y + z * 0.42; for (const [w, c] of [[0.13, 'rgba(10,11,15,.9)'], [0.065, hero ? '#ff9c8c' : '#c9ccd6']]) { g.lineCap = 'round'; g.lineWidth = z * w; g.strokeStyle = c; g.beginPath(); g.moveTo(cx - s, cy - s); g.lineTo(cx + s, cy + s); g.moveTo(cx + s, cy - s); g.lineTo(cx - s, cy + s); g.stroke(); } }
      if (d.down && !hero) { g.globalAlpha = 1; return; } // a beaten monster is only scenery
      const px = Math.max(z * (tv ? 0.31 : 0.25), Math.min(tv ? H / 33 : 11 * dpr, z * 0.42)), tight = !o.top && list.some((q) => q !== o && !(q.d.down && q.d.side !== 'hero') && Math.abs(q.sy - o.sy) < 0.6 && Math.abs(q.sx - o.sx) < 1.7), room = z * (tight ? 1.12 : 2.1);
      if (z >= 20 * dpr || on) {
        g.font = `700 ${px}px ${FONT}`; let name = d.hidden ? `${d.name} (hidden)` : String(d.name || ''); const pad = px * 0.36;
        if (g.measureText(name).width + pad * 2 > room) { const num = /^(.*\S) (\d+)$/.exec(name), end = num ? ' ' + num[2] : '…', a = [...(num ? num[1] : name)]; while (a.length > 1 && g.measureText(a.join('') + end).width + pad * 2 > room) a.pop(); name = a.join('') + end; } // the number stays: Gob 3
        const w = g.measureText(name).width + pad * 2, h = px * 1.32, mid = o.x + z / 2 - w / 2, x = o.x + z * 0.5 > 0 && o.x + z * 0.5 < W ? clamp(mid, 2, Math.max(2, W - w - 2)) : mid, y = asMini(o) ? o.y + z * (artOf(d) ? 1.34 : 1.1) : o.y + z * 1.02 - h * 0.5; round(g, x, y, w, h, hero ? h / 2 : h * 0.18); g.fillStyle = on ? '#fff' : d.down ? ((d.tags || []).includes('stable') ? '#235639' : '#7a2015') : 'rgba(13,14,19,.9)'; g.fill(); g.lineWidth = Math.max(1.5, px * 0.11); g.strokeStyle = hero ? hexOf(d.color) : '#e0533d'; g.stroke();
        g.fillStyle = on ? '#14161c' : hero ? '#fff' : '#ffd9d2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, x + w / 2, y + h * 0.53);
      }
      if (d.hurt > 0 && !d.down) { // heroes: the real part that is left. monsters: thirds, that is all a player may know
        const left = hero && d.max ? clamp(d.hp / d.max, 0, 1) : dm && d.max ? clamp(d.hp / d.max, 0, 1) : 1 - d.hurt / 3, w = z * 0.76, h = Math.max(5, z * 0.13), x = o.x + z * 0.12, y = asMini(o) ? (artOf(d) ? o.y + z * 1.32 - h : o.y - z * 0.1 - h) : o.y + z * 1.02 - px * 0.72 - h, c = left > 0.5 ? '#58d68d' : left > 0.26 ? '#ffc24a' : '#ff6e5c';
        round(g, x, y, w, h, h / 2); g.fillStyle = 'rgba(10,11,15,.95)'; g.fill(); const i = h * 0.2; round(g, x + i, y + i, Math.max(h * 0.6, (w - 2 * i) * left), h - 2 * i, h / 2); g.fillStyle = c; g.fill(); if (!hero) { g.fillStyle = 'rgba(10,11,15,.95)'; for (const q of [1 / 3, 2 / 3]) g.fillRect(x + w * q - i / 2, y, i, h); }
      }
      if (on) { const p = (t - turnAt) / PULSE, hop = turnAt && p < 1 ? Math.abs(Math.sin(p * Math.PI * 3)) * z * 0.16 * (1 - p) : 0, cx = o.x + z / 2, y = o.y - z * 0.16 - hop; g.beginPath(); g.moveTo(cx - z * 0.22, y - z * 0.26); g.lineTo(cx + z * 0.22, y - z * 0.26); g.lineTo(cx, y); g.closePath(); g.lineJoin = 'round'; g.lineWidth = z * 0.12; g.strokeStyle = '#14161c'; g.stroke(); g.fillStyle = GOLD; g.fill(); }
      g.globalAlpha = 1;
    }

    // ---- fingers, mouse, keys ----
    let brush = null, stroke = false, painted = null, ring = null; const fingers = new Map(); let tapAt = null, pinch = null, zoomT = 0;
    const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
    const world = (px, py) => [(px - W / 2) / cam.z + cam.x, (py - H / 2) / cam.z + cam.y];
    const anchor = (wx, wy, px, py, z) => { z = clamp(z, whole(), most()); cam = keep({ x: wx - (px - W / 2) / z, y: wy - (py - H / 2) / z, z }); glide = null; draw(); };
    const two = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
    function tap(px, py) {
      const [wx, wy] = world(px, py), x = Math.floor(wx), y = Math.floor(wy); if (!map || x < 0 || y < 0 || x >= map.w || y >= map.h) return;
      pick(x, y);
    }
    function pick(x, y) { const l = [...toks.values()].filter((t) => !t.gone && t.fx === x && t.fy === y).sort((a, b) => !!a.last.down - !!b.last.down); if (turn()) [x, y] = spin(x, y, map.w, map.h, 4 - turn()); if (onTap) onTap(x, y, l.length ? l[0].id : null); }
    const down = (e) => {
      if (!placed || (e.pointerType === 'mouse' && e.button)) return; try { canvas.setPointerCapture(e.pointerId); } catch { /* a made-up event in a test */ }
      const p = at(e); fingers.set(e.pointerId, p); glide = null; if (fingers.size === 1) tapAt = { p, t: now(), slack: (e.pointerType === 'mouse' ? 5 : 11) * dpr }; else tapAt = null; // two fingers are never a tap
      if (brush && fingers.size === 1 && brush('down', ...world(...p)) !== false) { tapAt = null; stroke = true; return; } if (stroke) { stroke = false; if (brush) brush('cancel', 0, 0); }
      if (fingers.size === 2) { const m = two(); pinch = { d: m.d, z: cam.z, w: world(m.x, m.y) }; }
    };
    const move = (e) => {
      if (ring) { ring.at = e.pointerType === 'mouse' || stroke ? world(...at(e)) : null; draw(); } const was = fingers.get(e.pointerId); if (!was) return; const p = at(e); if (stroke) { fingers.set(e.pointerId, p); if (brush) brush('move', ...world(...p)); return; }
      if (tapAt) { if (Math.hypot(p[0] - tapAt.p[0], p[1] - tapAt.p[1]) <= tapAt.slack) return; tapAt = null; fingers.set(e.pointerId, p); return; } // from here on it is a drag, without a jump
      fingers.set(e.pointerId, p); grabbed = true;
      if (fingers.size === 1) { cam = keep({ x: cam.x - (p[0] - was[0]) / cam.z, y: cam.y - (p[1] - was[1]) / cam.z, z: cam.z }); draw(); } else if (fingers.size === 2 && pinch) { const m = two(); anchor(pinch.w[0], pinch.w[1], m.x, m.y, pinch.z * m.d / pinch.d); }
    };
    const endPinch = () => { pinch = null; cam = keep({ ...cam, z: Math.round(cam.z) }); draw(); };
    const up = (e) => {
      if (!fingers.delete(e.pointerId)) return; if (stroke) { stroke = false; if (brush) brush(e.type === 'pointerup' ? 'up' : 'cancel', ...world(...at(e))); return; } if (pinch) { if (fingers.size < 2) endPinch(); return; }
      const t = tapAt; tapAt = null; if (e.type === 'pointerup' && t && now() - t.t < 900) tap(...t.p);
    };
    const wheel = (e) => { if (!placed) return; e.preventDefault(); const p = at(e), w = world(...p); grabbed = true; pinch = pinch || { wheel: true }; anchor(w[0], w[1], p[0], p[1], cam.z * Math.pow(1.0016, -clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240))); clearTimeout(zoomT); zoomT = setTimeout(() => { if (pinch && pinch.wheel) endPinch(); }, 160); };
    const zoom = (k) => { if (!placed) return; const c = aim(); grabbed = true; look({ ...c, z: Math.round(clamp(c.z * k, whole(), most())) }, 200); };
    const key = (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!map || e.ctrlKey || e.metaKey || e.altKey) return;
      if (d) { e.preventDefault(); const t = toks.get(me); cursor = cursor ? [clamp(cursor[0] + d[0], 0, map.w - 1), clamp(cursor[1] + d[1], 0, map.h - 1)] : t ? [t.fx, t.fy] : [Math.floor(cam.x), Math.floor(cam.y)]; const c = aim(); if (Math.abs(cursor[0] + 0.5 - c.x) > W / c.z / 2 - 1 || Math.abs(cursor[1] + 0.5 - c.y) > H / c.z / 2 - 1) look({ x: cursor[0] + 0.5, y: cursor[1] + 0.5, z: c.z }, 200); draw(); }
      else if ((e.key === 'Enter' || e.key === ' ') && cursor) { e.preventDefault(); pick(...cursor); } else if (e.key === '+' || e.key === '=') zoom(1.3); else if (e.key === '-') zoom(1 / 1.3);
    };
    const events = tv ? [] : [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['pointerleave', () => { if (ring && ring.at) { ring.at = null; draw(); } }], ['keydown', key], ['focus', draw], ['blur', draw], ['contextmenu', (e) => { if (fingers.size) e.preventDefault(); }]];
    for (const [n, f] of events) canvas.addEventListener(n, f); if (!tv) canvas.addEventListener('wheel', wheel, { passive: false });
    if (tv && onTap) canvas.addEventListener('click', (e) => { if (placed) tap(...at(e)); });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size); if (ro) ro.observe(canvas.parentElement || canvas); addEventListener('resize', size); size();

    return {
      state, event, zoom,
      show(o) { for (const k of ['ring', 'words', 'flat', 'spin']) if (o[k] !== undefined && o[k] !== shows[k]) { shows[k] = o[k]; draw(); } const same = (k) => String(o[k] || '') === String(shows[k] || ''); if (o.look === shows.look && o.fog === shows.fog && same('scale') && same('at') && same('turn')) return; const again = !same('turn'); shows = { look: o.look, fog: o.fog, scale: o.scale, at: o.at, turn: o.turn, ring: shows.ring, words: shows.words, flat: shows.flat, spin: shows.spin }; if (again && raw) return state(raw); if (!map || !st) return; fogOf(st); if (tv && placed) auto(); draw(); },
      cover, carry(id, x, y) { carried = id == null ? null : { id, x, y }; draw(); },
      words(on) { if (shows.words !== on) { shows.words = on; draw(); } },
      reach(c) { reach = c && c.length ? c : null; draw(); }, path(c) { path = c && c.length ? c : null; draw(); }, steps(l) { steps = l && l.length ? l : null; draw(); }, mark(ids) { marks = ids && ids.length ? new Set(ids) : null; draw(); },
      brush(f, cross, size, color) { brush = f; stroke = false; painted = null; ring = f && size ? { size, color, at: ring && ring.at } : null; canvas.style.cursor = f && cross ? 'crosshair' : ''; draw(); }, veil(v) { veil = v; if (raw) state(raw); draw(); }, shade(cells, on, fine) { painted = cells && cells.length ? { cells, on, fine } : null; draw(); },
      focus(id) { follow = id == null ? null : id; grabbed = false; if (!placed) return; if (tv) auto(); else { if (id != null) center(id); follow = null; } },
      seen() { const c = placed && known(); if (!c) return; follow = null; grabbed = true; look(c, 450); },
      frame(ids) { const l = ids.map((k) => (Array.isArray(k) ? { fx: k[0], fy: k[1] } : toks.get(k))).filter(Boolean); if (!l.length || !placed || tv) return; const xs = l.map((t) => t.fx), ys = l.map((t) => t.fy), a = Math.min(...xs), b = Math.max(...xs) + 1, c = Math.min(...ys), d = Math.max(...ys) + 1, v = aim(), w2 = W / v.z / 2, h2 = H / v.z / 2; if (a >= v.x - w2 && b <= v.x + w2 && c >= v.y - h2 && d <= v.y + h2) return false; look({ x: (a + b) / 2, y: (c + d) / 2, z: Math.floor(Math.min(aim().z, W / (b - a + 1.6), H / (d - c + 1.6))) }, 450); return true; },
      near(id, r) { size(); const t = toks.get(id), z = Math.floor(Math.min(W, H) / (2 * r + 1)); if (!t || !placed || aim().z >= Math.min(z, 34 * dpr)) return false; look({ x: t.fx + 0.5, y: t.fy + 0.5, z: clamp(z, whole(), most()) }, 300); return true; },
      fit() { size(); follow = null; if (!placed) return; if (tv) auto(); else look(entire(), 300); },
      where(id) { const t = toks.get(id), c = aim(); return t && placed ? [((t.fx + 0.5 - c.x) * c.z + W / 2) / W, ((t.fy + 0.5 - c.y) * c.z + H / 2) / H] : null; },
      destroy() { dead = true; if (raf) cancelAnimationFrame(raf); clearTimeout(zoomT); clearTimeout(beat); clearTimeout(movedT); clearTimeout(pingT); if (ro) ro.disconnect(); removeEventListener('resize', size); for (const [n, f] of events) canvas.removeEventListener(n, f); canvas.removeEventListener('wheel', wheel); toks.clear(); sprites.clear(); if (still) still.c.width = still.c.height = 0; still = null; },
    };
  }
  const BOARD = window.BOARD = { create, STEP, IMPACT, stepTime: (n) => (n * STEP > WALK_MAX ? WALK_MAX / n : STEP) };
})();
