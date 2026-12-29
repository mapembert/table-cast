// Table Cast: the first page everybody sees. Global `SPLASH`, styles in splash.css. Works without ART and S, only plainer.
//   const stop = SPLASH.show(el, { onJoin(code) })   fills el; stop() ends the animation and empties el.
//   stop.games(list, onOpen(game))   shows this device's own games (from NET.games) above the rest; call it again when they change.
// The scene is painted small, one canvas pixel for each art pixel, and enlarged by a whole number: sharp everywhere and very cheap.
window.SPLASH = (() => {
  'use strict';
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const hash = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

  // ---------------- the title and the icons ----------------
  const rep = (row, n) => Array(n).fill(row);
  const BIG = {
    T: ['.###########.', '#############', '###..###..###', '##...###...##', '#....###....#', ...rep('.....###.....', 9), '....#####....', '...#######...'],
    C: ['....######.##', '..##########.', '.####....####', '.###......###', '####.......##', '###.........#', ...rep('###..........', 4), '###.........#', '####.......##', '.###......###', '.####....###.', '..#########..', '....#####....'],
  };
  const SMALL = {
    A: ['.....##.....', '....####....', '....####....', '...#.###....', '...#..###...', '..##..###...', '..##...###..', '..########..', '.##....###..', '.##.....###.', '.##.....###.', '####...#####'],
    B: ['########..', '.###..###.', '.###...###', '.###...###', '.###..###.', '.#######..', '.###..###.', '.###...###', '.###...###', '.###...###', '.###..###.', '########..'],
    L: ['#####....', ...rep('.###.....', 8), '.###....#', '.###...##', '#########'],
    E: ['#########', '.###...##', '.###....#', '.###.....', '.###..#..', '.######..', '.###..#..', '.###.....', '.###.....', '.###....#', '.###...##', '#########'],
    S: ['..#####.#', '.##...###', '###....##', '###.....#', '####.....', '.######..', '..######.', '....#####', '#.....###', '##....###', '###...##.', '#.#####..'],
    T: ['###########', '##..###..##', '#...###...#', ...rep('....###....', 8), '..#######..'],
  };
  function lettering() {
    const c = canvas(128, 21), g = c.getContext('2d'), on = new Set(); let x = 2;
    for (const [set, ch] of [[BIG, 'T'], [SMALL, 'A'], [SMALL, 'B'], [SMALL, 'L'], [SMALL, 'E'], [null], [BIG, 'C'], [SMALL, 'A'], [SMALL, 'S'], [SMALL, 'T']]) {
      if (!set) { x += 6; continue; }
      const rows = set[ch]; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') on.add((x + i) + (2 + 16 - rows.length + j) * 200); }); x += rows[0].length + 1;
    }
    const dot = (q, dx, dy, col) => { g.fillStyle = col; g.fillRect(q % 200 + dx, (q / 200 | 0) + dy, 1, 1); };
    for (const q of on) for (let j = -1; j <= 2; j++) for (let i = -1; i <= 1; i++) dot(q, i, j, '#120c18');
    for (const q of on) { const y = q / 200 | 0, k = (y - 2) / 15; dot(q, 0, 0, !on.has(q - 200) ? '#fffbe0' : !on.has(q + 200) || !on.has(q + 1) ? '#a8641f' : k < 0.3 ? '#ffe88f' : k < 0.55 ? '#ffd35c' : k < 0.8 ? '#f2b43c' : '#d98d2a'); }
    const w = x + 1, out = canvas(w, 21); out.getContext('2d').drawImage(c, 0, 0); return out;
  }
  const PAL = { k: '#17111c', s: '#8d98ac', S: '#dfe7f0', b: '#2f5f86', B: '#5aa9ff', g: '#4fd18b', r: '#ff6b6b', y: '#ffc93c', o: '#c98a22', p: '#8a4ae8', P: '#c08bff', q: '#5a2bb0', L: '#a06cf0', w: '#ffffff', d: '#4d566b' };
  const ICON = {
    tv: ['kkkkkkkkkkkkkkkk', 'kSSSSSSSSSSSSSsk', 'kSbbbbbbbbbbbbsk', 'kSbBbbyyyybbrbsk', 'kSbbbbybbybbbbsk', 'kSbgbbybbyyybbsk', 'kSbbbbybbbbybbsk', 'kSbbyyybbBbybbsk', 'kSbbbbbbbbbbbbsk', 'kSssssssssssssdk', 'kkkkkkkkkkkkkkkk', '.....kssssk.....', '...kkSSSSsskk...', '...kkkkkkkkkk...'],
    dm: ['.......kk.......', '.....kkPPkk.....', '...kkPPkkPPkk...', '.kkPPPkLLkPPPkk.', 'kPPPPkLLLLkPPPPk', 'kpPPPkLLLLkPPPpk', 'kppPkLLwwLLkPppk', 'kpppkLwLLwLkpppk', 'kppkLLLLwLLLkppk', 'kppkLLLwLLLLkppk', 'kpkLLLwwwwLLLkpk', 'kkkkkkkkkkkkkkkk', '.kqqqqkqqkqqqqk.', '...kqqqkkqqqk...', '.....kqqqqk.....', '.......kk.......'],
    join: ['...kkkkkkkkkk...', '..kSSSSSSSSSsk..', '..kSkkkkkkkksk..', '..kSkbbbbbbksk..', '..kSkbyyyybksk..', '..kSkbyywybksk..', '..kSkbyyyybksk..', '..kSkbbbbbbksk..', '..kSkgggrrrksk..', '..kSkgggrrrksk..', '..kSkkkkkkkksk..', '..kSssskkssssk..', '..kdddddddddsk..', '...kkkkkkkkkk...'],
  };
  function icon(name) { const r = ICON[name], c = canvas(16, 16), g = c.getContext('2d'), o = (16 - r.length) >> 1; r.forEach((row, y) => { for (let x = 0; x < 16; x++) if (PAL[row[x]]) { g.fillStyle = PAL[row[x]]; g.fillRect(x, y + o, 1, 1); } }); c.className = 'splash-icon'; c.setAttribute('aria-hidden', 'true'); return c; }

  // ---------------- the scene: a crypt gate by torchlight. (0, 0) is the middle of the doorstep, y goes down ----------------
  const TORCH = [[-43, -33], [43, -33]], art = (name, ...a) => { try { if (window.ART) ART[name](...a); } catch { /* the scene is fine without */ } };
  const arch = (x, y, w, up) => (y > -up ? Math.abs(x) <= w : Math.hypot(x, (y + up) * 0.82) <= w); // a round-headed opening, a little pointed
  function stone(x, y, seed, w, h, tones) { // a wall of blocks
    const r = Math.floor(y / h), ox = x + (r & 1 ? w / 2 : 0) + 4000 * w, b = Math.floor(ox / w), i = Math.floor(ox) % w, j = ((y % h) + h) % h, k = hash(b * 7 + seed, r * 13);
    if (j === h - 1 || i === w - 1) return tones[3];
    let c = mix(tones[1], k < 0.5 ? tones[2] : tones[0], Math.abs(k - 0.5) * 0.9); if (j === 0) c = mix(c, tones[0], 0.7); if (j === h - 2) c = mix(c, tones[2], 0.7);
    const n = hash(x * 3 + 1, y * 5 + seed); return n > 0.955 ? mix(c, tones[3], 0.45) : n < 0.04 ? mix(c, tones[0], 0.6) : c;
  }
  const BRICK = [[150, 143, 160], [113, 106, 124], [88, 81, 100], [48, 42, 58]], GATE = [[196, 188, 190], [156, 147, 154], [118, 109, 122], [58, 50, 66]], SLAB = [[196, 187, 172], [166, 157, 142], [138, 129, 117], [84, 77, 76]], WOOD = [[176, 122, 72], [134, 87, 49], [92, 58, 34], [44, 27, 20]];
  const SKULL = ['..wwwwwww..', '.wWWWWWWWw.', 'wWWWWWWWWWw', 'wWWWWWWWWWw', 'wWkkkWkkkWw', 'wWkkkWkkkWw', '.wWWWkWWWw.', '..wWkkkWw..', '..wWWWWWw..', '..wkwkwkw..', '...w.w.w...'];
  function pixel(x, y) {
    if (y >= 0) { // the floor, its rows growing towards you
      if (y < 4 && Math.abs(x) < 37) return y === 0 ? GATE[0] : y === 3 ? GATE[3] : GATE[1];
      if (y < 8 && Math.abs(x) < 43) return y === 4 ? GATE[0] : y === 7 ? GATE[3] : stone(x, y - 4, 3, 21, 8, GATE);
      let top = 0, h = 7, r = 0; while (y >= top + h) { top += h; h += 2; r++; }
      const wide = 24 * (1 + (y + 8) / 80), q = x / wide + (r & 1 ? 0.5 : 0) + 500, b = Math.floor(q), i = (q - b) * wide, k = hash(b + 9, r + 5); if (y === top + h - 1 || i < 1) return SLAB[3]; let c = mix(SLAB[1], k < 0.5 ? SLAB[2] : SLAB[0], Math.abs(k - 0.5)); if (y === top || i < 2) c = mix(c, SLAB[0], 0.6);
      const n = hash(x + 77, y * 9); return n > 0.96 ? mix(c, SLAB[3], 0.35) : n < 0.04 ? SLAB[0] : c;
    }
    if (arch(x, y, 23, 42)) { // the way in, and its two doors standing open
      const a = Math.abs(x), edge = 15 + (y > -42 ? 0 : (-42 - y) * 0.1); if (a >= edge && y < -Math.round((a - 15) * 0.1)) { const i = Math.floor(a - edge); if ([-9, -27, -45].some((q) => y === q || y === q - 1)) return i === 3 ? [200, 206, 216] : [84, 88, 104]; return i === 0 ? WOOD[0] : i % 3 === 0 ? WOOD[3] : WOOD[i % 3]; }
      const deep = Math.max(0, 1 + y / 20); return y > -7 && (y & 1 || a < 11 + y) ? mix([20, 16, 30], [92, 76, 66], deep * 0.8) : [11, 8, 18];
    }
    if (arch(x, y, 33, 43)) { // the frame: wedge stones around the arch, blocks at the sides
      const up = y < -43, ang = Math.atan2(-(y + 43), x), r = up ? Math.hypot(x, (y + 43) * 0.82) : Math.abs(x), n = up ? ang / Math.PI * 11 : 0, f = up ? n - Math.floor(n) : 0; if (r < 24.5) return GATE[3]; if (r > 32) return GATE[2]; if (up ? f < 0.09 : ((-y) % 9) === 0) return GATE[3]; const k = up ? hash(Math.floor(n) + 3, 1) : hash(Math.floor(-y / 9), x > 0 ? 5 : 8); return mix(r < 26 ? GATE[0] : GATE[1], k < 0.5 ? GATE[2] : GATE[0], Math.abs(k - 0.5) * 0.7);
    }
    const s = ((Math.abs(x) - 88) % 92 + 92) % 92, off = s > 46 ? s - 92 : s; // columns along the hall
    if (Math.abs(x) > 60 && Math.abs(off) <= (y > -6 ? 11 : y > -9 ? 9 : 7)) { const w = y > -6 ? 11 : y > -9 ? 9 : 7, k = (off * Math.sign(x) + w) / (2 * w); return Math.abs(off) === w ? GATE[3] : y === -6 || y === -9 ? GATE[0] : ((-y) % 26) === 0 ? GATE[3] : k < 0.18 ? GATE[1] : k < 0.45 ? GATE[0] : k < 0.72 ? GATE[1] : GATE[2]; }
    return stone(x, y, 0, 18, 9, BRICK);
  }
  // Banners beside the gate, the torch holders and the carved skull.
  function trim(put, skull) {
    for (const m of [-1, 1]) {
      for (let y = -66; y < -22; y++) for (let i = -8; i <= 8; i++) { const hem = -30 + Math.abs(i) * 0.8 - (i * i % 5 === 1 ? 3 : 0); if (y > hem) continue; const f = Math.sin(i * 0.9 + 1) * 0.3; const a = Math.abs(i) * 1 + Math.abs(y + 49); put(m * 65 + i, y, y < -64 ? [120, 82, 40] : Math.abs(i) === 8 ? [196, 146, 58] : a < 7 && a > 4.6 ? [226, 176, 72] : a < 2 ? [226, 176, 72] : mix([146, 40, 52], [70, 18, 40], 0.4 + f)); }
      for (let y = -32; y < -18; y++) { const w = y < -29 ? 4 : y < -27 ? 3 : y < -20 ? 1 : 2; for (let i = -w; i <= w; i++) put(m * 43 + i, y, i === -w ? [214, 222, 232] : i < 1 ? [128, 138, 158] : [70, 78, 98]); }
    }
    if (skull) SKULL.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') put(i - 5, j - 79, r[i] === 'W' ? [236, 226, 200] : r[i] === 'w' ? [170, 156, 134] : [26, 16, 28]); });
  }
  const THINGS = [['bones', -88, 24], ['barrel', 80, 7], ['barrel', 97, 10], ['tomb', -132, 9], ['candles', 116, 22], ['chest', 136, 9], ['pillar', -176, 12], ['bones', 172, 26], ['tomb', 214, 9], ['barrel', -214, 8], ['candles', -196, 26], ['pillar', 260, 12], ['chest', -262, 10]];
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // The still part, painted once for a size. Light falls off in dithered steps; a few versions of it make the flicker.
  function still(W, H, cx, gy, skull) {
    const c = canvas(W, H), g = c.getContext('2d'), img = g.createImageData(W, H), d = img.data, put = (x, y, p) => { x = Math.round(x + cx); y = Math.round(y + gy); if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = 255; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x - cx, y - gy, pixel(x - cx, y - gy)); trim(put, skull); g.putImageData(img, 0, 0);
    for (const [k, x, y] of THINGS) if (Math.abs(x) < cx + 20) art('prop', g, k, cx + x - 12, gy + y - 20, 24, 0.1);
    const src = g.getImageData(0, 0, W, H).data;
    return [1, 0.95, 1.04].map((power) => {
      const o = g.createImageData(W, H), q = o.data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4, X = x - cx, Y = y - gy; let l = 0; for (const [tx, ty] of TORCH) { const dx = X - tx, dy = (Y - ty + 4) * (Y > 0 ? 1.15 : 1); l += 1.05 * power / (1 + (dx * dx + dy * dy) / 1500); }
        for (let n = 1; n < 4; n++) for (const m of [-1, 1]) { const dx = X - m * (43 + n * 92), dy = Y + 40; l += 0.42 * power / (1 + (dx * dx + dy * dy) / 700); }
        if (Y < -80) l *= Math.max(0.25, 1 - (-80 - Y) / 70); if (Y > 30) l *= Math.max(0.3, 1 - (Y - 30) / 90);
        l = Math.min(1.15, l); l = Math.max(0, Math.floor(l * 9 + (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16)) / 9; const inside = Y < 0 && Math.abs(X) < 15 && arch(X, Y, 23, 42); if (inside) l = Math.max(l, 0.8);
        q[i] = src[i] * l * 1.06 + 9; q[i + 1] = src[i + 1] * l * 0.88 + 7; q[i + 2] = src[i + 2] * l * 0.74 + 17; q[i + 3] = 255;
      }
      const out = canvas(W, H); out.getContext('2d').putImageData(o, 0, 0); return out;
    });
  }
  // Fire on a small grid: heat rises, cools and leans.
  const HEAT = [null, '#5a1a1e', '#8e2620', '#c23a22', '#e8562a', '#ff7d2c', '#ffa238', '#ffc650', '#ffe684', '#fffbd8'], FW = 13, FH = 26;
  function fire(seed) { const f = new Float32Array(FW * FH); let n = seed; const rnd = () => hash(n++, seed);
    return { step() { for (let x = 0; x < FW; x++) f[(FH - 1) * FW + x] = Math.abs(x - 6) < 4 ? 9.4 - Math.abs(x - 6) * 0.5 : 0; for (let y = 0; y < FH - 1; y++) for (let x = 0; x < FW; x++) { const from = Math.max(0, Math.min(FW - 1, x + Math.round((rnd() - 0.5) * 2.2))); f[y * FW + x] = Math.max(0, f[(y + 1) * FW + from] - rnd() * (0.62 + (FH - y) * 0.018) - Math.abs(x - 6) * 0.07); } },
      draw(g, x, y) { for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { const c = HEAT[Math.min(9, Math.round(f[j * FW + i]))]; if (c) { g.fillStyle = c; g.fillRect(x + i - 6, y + j - FH + 1, 1, 1); } } } }; }
  // What looks out of the dark: a horned head and two eyes that watch the heroes in turn.
  function watcher(g, cx, gy, t) {
    const near = 0.5 + 0.5 * Math.sin(t * 0.33 + 1.2), x = Math.round(cx + Math.sin(t * 0.21) * 2), y = Math.round(gy - 36 + Math.sin(t * 0.9) * 0.9 - near * 1.5), shape = near > 0.55 ? '#241a2e' : '#1c1426';
    g.fillStyle = shape; for (let j = -8; j <= 9; j++) { const w = Math.round(j < 0 ? 7 - j * j * 0.05 : 8 - j * 0.45); g.fillRect(x - w, y + j, w * 2 + 1, 1); } for (let j = 5; j < gy - y - 3; j++) { const w = Math.min(14, Math.round(3 + Math.sqrt(j - 4) * 4.4)); g.fillRect(x - w, y + j, w * 2 + 1, 1); }
    for (const m of [-1, 1]) for (let j = 0; j < 11; j++) g.fillRect(x + m * Math.round(6 + Math.sin(j / 10 * 2.3) * 4.6) - (m < 0 ? (j < 6 ? 2 : 1) : 0), y - 5 - j, j < 6 ? 3 : 2, 1);
    const b = t % 5.6, open = b < 0.1 || (b > 0.28 && b < 0.38) ? 1 : b < 0.28 ? 0 : 2, look = Math.round(Math.sin(t * 0.47) * 1.2); if (!open) return;
    for (const m of [-1, 1]) { // slanted, angry eyes: the outer end is the high one
      const ex = x + m * 4, row = (from, to, dy, c) => { g.fillStyle = c; for (let i = from; i <= to; i++) g.fillRect(ex + m * i, y + dy, 1, 1); };
      if (open > 1) { row(-2, 3, -2, 'rgba(255,110,30,.13)'); row(-3, 4, -1, 'rgba(255,110,30,.16)'); row(-3, 4, 0, 'rgba(255,110,30,.16)'); row(-3, 3, 1, 'rgba(255,110,30,.16)'); row(-2, 2, 2, 'rgba(255,110,30,.13)'); row(1, 3, -1, '#ff8a22'); row(-2, 1, 1, '#ff8a22'); }
      row(-2, 2, 0, '#ffd75e'); g.fillStyle = '#2a0a0a'; g.fillRect(ex + look, y, 1, open);
    }
  }
  const HEROES = [['fighter', -23, 17, 0], ['wizard', -50, 25, 1], ['cleric', 24, 18, 2], ['rogue', 50, 26, 3]];
  function paint(g, W, H, cx, gy, base, fires, t) {
    const n = Math.floor(t * 7); g.drawImage(base[hash(n, 4) < 0.55 ? 0 : hash(n, 5) < 0.5 ? 1 : 2], 0, 0); watcher(g, cx, gy, t);
    TORCH.forEach(([x, y], i) => fires[i].draw(g, cx + x, gy + y));
    for (let i = 0; i < 16; i++) { const life = 3 + hash(i, 1) * 3, q = (t / life + hash(i, 2)) % 1, x = TORCH[i & 1][0] + (hash(i, 3) - 0.5) * 8 + Math.sin(t * 1.3 + i * 2) * 5 * q, y = -46 - q * 46; g.globalAlpha = 1 - q; g.fillStyle = i % 3 ? '#ff9a3a' : '#ffe08a'; g.fillRect(Math.round(cx + x), Math.round(gy + y), 1, 1); } g.globalAlpha = 1;
    for (const [k, x, y, c] of HEROES) art('token', g, k, cx + x - 12, gy + y - 20, 24, { anim: 'idle', t: t + c * 0.45, face: x < 0 ? 1 : -1, color: [0, 1, 4, 3][c] });
    g.fillStyle = 'rgba(190,196,230,.07)'; for (let l = 0; l < 4; l++) { const y = gy + 9 + l * 9; for (let s = -1; s < W / 70 + 1; s++) { const x = s * 70 + ((t * (2.2 + l) * (l & 1 ? 1 : -1)) % 70) + l * 23, w = 40 + Math.sin(t * 0.3 + s * 2 + l) * 12; for (let j = 0; j < 4; j++) g.fillRect(Math.round(x + j * 4), y + j, Math.round(w - Math.abs(j - 1.5) * 10), 1); } } // low mist
  }

  // ---------------- the page ----------------
  function show(el, { onJoin } = {}) {
    const root = mk('div', 'splash'), scene = mk('canvas', 'splash-scene'), h1 = mk('h1', 'splash-title'), name = lettering(), stage = mk('div', 'splash-stage'), ways = mk('div', 'splash-ways'), start = mk('section', 'splash-start'), startSay = mk('h2', 'splash-say'), links = mk('div', 'splash-links'), join = mk('section', 'splash-join'), joinSay = mk('h2', 'splash-say');
    scene.setAttribute('aria-hidden', 'true'); h1.setAttribute('aria-label', 'Table Cast'); h1.append(name); start.append(startSay, links);
    const words = (title, text, id) => { const s = mk('span', 'splash-words'), b = mk('b', '', title), p = mk('span', '', text); if (id) { b.id = id; p.id = id + '-help'; } s.append(b, p); return s; };
    const way = (href, pic, title, text) => { const a = mk('a', 'splash-card'); a.href = href; a.append(icon(pic), words(title, text)); links.append(a); return a; };
    const tv = way('tv?pick', 'tv', 'This is the TV', 'Start a game here, or show one that is on.'), dm = way('dm', 'dm', 'Be the dungeon master', 'Runs the game from this device.');
    const form = mk('form', 'splash-card splash-form'), row = mk('div', 'splash-row'), input = mk('input', 'splash-code'), go = mk('button', 'splash-go', 'Join'), msg = mk('p', 'splash-msg'), id = 'splash-join';
    form.noValidate = true; Object.assign(input, { type: 'text', inputMode: 'numeric', maxLength: 4, autocomplete: 'off', name: 'code', placeholder: '––––', enterKeyHint: 'go' }); input.setAttribute('pattern', '[0-9]*'); input.setAttribute('aria-labelledby', id); input.setAttribute('aria-describedby', id + '-help'); msg.setAttribute('role', 'alert'); go.type = 'submit';
    const top = mk('div', 'splash-top'); top.append(icon('join'), words('Join a game', 'Type the 4 digits shown on the TV or by the dungeon master.', id)); row.append(input, go); form.append(top, row, msg); join.append(joinSay, form); ways.append(start, join);
    const back = mk('div', 'splash-back'); back.append(scene); const mine = mk('section', 'splash-mine'); mine.hidden = true; root.append(back, h1, stage, mine, ways); const credit = window.S && S.CREDIT; if (credit) root.append(mk('small', 'splash-credit', credit)); el.replaceChildren(root);
    input.oninput = () => { const v = input.value.replace(/\D/g, '').slice(0, 4); if (v !== input.value) input.value = v; msg.textContent = ''; };
    form.onsubmit = (e) => { e.preventDefault(); if (/^\d{4}$/.test(input.value)) { if (onJoin) onJoin(input.value); } else { msg.textContent = 'Type all 4 digits.'; input.focus(); } };

    // On a phone joining comes first, in the page itself too, so Tab and screen readers follow what you see.
    const phone = matchMedia('(max-width: 699px), (max-height: 500px)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
    function order() { const p = phone.matches, had = document.activeElement; root.classList.toggle('splash-phone', p); ways.prepend(p ? join : start); if (had && root.contains(had)) had.focus({ preventScroll: true }); startSay.textContent = p ? 'No game yet? Start one' : 'First, start a game'; joinSay.textContent = p ? 'Is a game on? Join it' : 'Then everybody joins'; }
    order(); phone.addEventListener('change', order);

    // Arrow keys, for a TV remote: to the nearest choice in that direction. Digits go to the code from anywhere.
    function keys(e) {
      if (e.ctrlKey || e.altKey || e.metaKey) return; const now = document.activeElement, all = [...mine.querySelectorAll('button'), tv, dm, input, go], dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
      if (/^\d$/.test(e.key) && now !== input) { input.focus(); return; } if (!dir) return;
      if (!all.includes(now)) { e.preventDefault(); (phone.matches ? input : tv).focus(); return; }
      if (now === input && dir[0] && input.value && (dir[0] > 0 ? input.selectionEnd < input.value.length : input.selectionStart > 0)) return; // still inside the digits
      const mid = (q) => { const r = q.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r]; }, a = mid(now); let best = null, far = 1e9;
      for (const q of all) { if (q === now) continue; const b = mid(q), gap = dir[0] ? (dir[0] > 0 ? b[2].left - a[2].right : a[2].left - b[2].right) : (dir[1] > 0 ? b[2].top - a[2].bottom : a[2].top - b[2].bottom), side = dir[0] ? Math.abs(b[1] - a[1]) : Math.abs(b[0] - a[0]); if (gap >= -2 && gap + side * 0.5 < far) { far = gap + side * 0.5; best = q; } }
      if (best) { e.preventDefault(); best.focus(); }
    }
    document.addEventListener('keydown', keys);

    // ---- size and animation ----
    const g = scene.getContext('2d'), fires = [fire(11), fire(57)]; let W = 0, H = 0, cx = 0, gy = 0, base = null, was = '', raf = 0, last = 0, t = 2, seen = true, dead = false; for (let i = 0; i < 60; i++) fires.forEach((f) => f.step());
    function fit() {
      if (dead) return; const w = root.clientWidth, h = root.clientHeight, dense = window.devicePixelRatio || 1, r = w < 700 && dense < 2 ? 3 : Math.min(3, dense); if (!w || !h) return; // a narrow window on a coarse screen: whole steps would be too big, so use thirds
      const tk = Math.max(1, Math.floor(Math.min(w * (w < 700 ? 0.86 : 0.62), 1100) * r / name.width)), tall = Math.max(1, Math.floor(h * (h < 500 ? 0.13 : 0.125)* r / 21)), k0 = Math.min(tk, tall); name.style.width = name.width * k0 / r + 'px'; name.style.height = 21 * k0 / r + 'px';
      const a = root.getBoundingClientRect(), s = stage.getBoundingClientRect(), room = Math.max(60, s.height), k = Math.max(2, Math.min(Math.floor(room * r / (h > 500 && w >= 700 ? 84 : 76)), Math.floor(w * r / 142)));
      const W1 = Math.ceil(w * r / k), H1 = Math.ceil(h * r / k), y1 = Math.round((s.bottom - a.top) * r / k) - 32, key = [W1, H1, y1, !!window.ART].join(); scene.style.width = W1 * k / r + 'px'; scene.style.height = H1 * k / r + 'px'; if (key === was) return;
      was = key; W = W1; H = H1; gy = y1; cx = Math.round(w * r / k / 2); scene.width = W; scene.height = H; g.imageSmoothingEnabled = false; base = still(W, H, cx, gy, (name.getBoundingClientRect().bottom - a.top) * r / k < gy - 79); paint(g, W, H, cx, gy, base, fires, t);
    }
    function loop(ms) { raf = requestAnimationFrame(loop); if (ms - last < 40) return; t += Math.min(0.1, (ms - last) / 1000); last = ms; if (base) { fires.forEach((f) => f.step()); paint(g, W, H, cx, gy, base, fires, t); } }
    const run = () => { cancelAnimationFrame(raf); raf = 0; if (!dead && seen && !document.hidden && !calm.matches) raf = requestAnimationFrame(loop); };
    const size = new ResizeObserver(fit), look = new IntersectionObserver((l) => { seen = l[l.length - 1].isIntersecting; run(); }); size.observe(root); size.observe(stage); look.observe(scene); document.addEventListener('visibilitychange', run); calm.addEventListener('change', run);
    fit(); run(); if (!phone.matches && window.top === window) tv.focus({ preventScroll: true }); // a remote can press Enter at once
    // ---- my games: who is there now, so it is easy to see which one to join ----
    let every = false, shown = '';
    function games(list, onOpen) {
      if (dead) return; const some = (g) => g.here + (g.dm ? 1 : 0), l = [...list].sort((a, b) => (some(b) > 0) - (some(a) > 0)), now = JSON.stringify([l, every]); if (now === shown) return; shown = now; // games with people in them first, then the last played
      const at = [...mine.querySelectorAll('button')].indexOf(document.activeElement), box = mk('div', 'splash-games'); mine.hidden = !l.length; mine.replaceChildren(mk('h2', 'splash-say', l.length === 1 ? 'My game' : 'My games'), box);
      for (const g of every ? l : l.slice(0, 3)) {
        const b = mk('button', 'splash-card splash-game'), pic = canvas(24, 24), w = mk('span', 'splash-words'), c = window.S && S.CLASSES[g.cls]; b.type = 'button'; let face = null;
        if (g.role === 'dm') face = icon('dm'); else { pic.className = 'splash-icon'; pic.setAttribute('aria-hidden', 'true'); art('token', pic.getContext('2d'), g.cls, 0, 0, 24, { anim: 'idle', t: 0, face: 1, color: g.color }); face = pic; }
        const people = g.heroes ? `${g.here} of ${g.heroes} player${g.heroes === 1 ? '' : 's'} here` : 'No players yet', live = mk('span', some(g) ? 'splash-live' : '', some(g) ? `${people}${g.dm ? ', DM here' : ''}${g.battle ? ', in battle' : ''}` : g.heroes > 0 ? `Nobody here now, ${g.heroes} player${g.heroes === 1 ? '' : 's'}` : people);
        w.append(mk('b', '', g.name || `Game ${g.code}`), mk('span', '', `${g.role === 'dm' ? 'You are the dungeon master' : `${g.hero}${c ? `, ${c.name}` : ''}`}${g.name ? ` · ${g.code}` : ''}`), live); b.append(face, w); b.onclick = () => onOpen(g); box.append(b);
      }
      if (l.length > 3 && !every) { const b = mk('button', 'splash-card splash-all', `Show all ${l.length}`); b.type = 'button'; b.onclick = () => { every = true; games(l, onOpen); }; box.append(b); }
      if (at >= 0) (mine.querySelectorAll('button')[at] || input).focus({ preventScroll: true });
    }
    const stop = () => { if (dead) return; dead = true; cancelAnimationFrame(raf); size.disconnect(); look.disconnect(); document.removeEventListener('visibilitychange', run); document.removeEventListener('keydown', keys); calm.removeEventListener('change', run); phone.removeEventListener('change', order); root.remove(); };
    stop.games = games; return stop;
  }
  return { show };
})();
