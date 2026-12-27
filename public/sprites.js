// Table Cast art: heroes, monsters, tiles, props, effects and portraits. All pixels are made here, no image files. Global `ART`.
//
//   ART.token(ctx, kind, x, y, size, { anim, t, face, color, dim })   x, y: top left of the square. Heads and weapons reach outside it.
//       anim 'idle' and 'walk' loop. 'attack', 'hurt' and 'down' play once from t = 0 (ART.TIME seconds) and stay on their last frame.
//       color: 0..5 (S.COLORS) or a hex string. dim: true, or 0..1 for how see-through.
//   ART.tile(ctx, ch, x, y, size, { seed, open, below, theme, t })    t only moves water. Theme 'sewer' has water for '~', all others rubble.
//   ART.prop(ctx, kind, x, y, size, t)
//   ART.fx(ctx, name, x0, y0, x1, y1, size, p)   the two points are the CENTERS of the squares of attacker and target. size: one square.
//       p from 0 to 1; 0.6 to 0.8 seconds looks right. Things that fly arrive at about p = 0.45, blows land at about p = 0.2.
//   ART.portrait(kind, px, color)   a new <canvas>, px wide on the page (sharp on dense screens).
//
// How it works: 24 art pixels to a square. A figure is painted once per frame into a small canvas, from hand-drawn parts (the text grids),
// posed limbs and an automatic dark outline. For drawing, that canvas is enlarged by a whole number (kept, up to KEEP bytes) and then
// fitted to the exact size, so pixels stay even and sharp at any zoom. Everything lands on whole screen pixels: tiles never show seams.
window.ART = (() => {
  'use strict';
  const G = 24, W = 64, H = 60, OX = 32, OY = 52, SX = OX - 12, SY = OY - 20; // frame size, where the feet stand, top left of the square
  const INK = '#17111c', SHADE = 'rgba(12,8,18,.42)', KEEP = 64e6;
  const COLORS = (window.S && S.COLORS || [{ hex: '#ff6b6b' }, { hex: '#5aa9ff' }]).map((c) => c.hex);

  // ---------------- colors ----------------
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), memo = new Map();
  function mix(a, b, k) {
    const key = a + b + k; let v = memo.get(key);
    if (!v) { const p = rgb(a), q = rgb(b); v = '#' + p.map((n, i) => Math.round(n + (q[i] - n) * k).toString(16).padStart(2, '0')).join(''); memo.set(key, v); }
    return v;
  }
  const hexOf = (c) => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : COLORS[c] || COLORS[1] || '#5aa9ff');
  const cloth = (c) => { const h = hexOf(c); return { A: mix(h, '#ffffff', 0.3), B: mix(h, '#201040', 0.1), C: mix(h, '#180c38', 0.4), D: mix(h, '#120828', 0.64) }; };
  const STEEL = ['#f4f8fc', '#b9c6d4', '#7d8a9e', '#4d566b'], BONE = ['#fffbe8', '#e6dcbc', '#b0a081', '#6f6150'], WOOD = ['#b98450', '#8a5a33', '#5f3b22', '#3c2416'], GOLD = ['#fff0a0', '#f0bd42', '#b27b22', '#6e4714'];

  // ---------------- the painter: a grid of colors that parts are drawn on ----------------
  let buf, bw = W, bh = H, late; // late: drawn after the outline (shadow, glow, blade trails)
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const set = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (c && x >= 0 && y >= 0 && x < bw && y < bh) buf[y * bw + x] = c; };
  const after = (x, y, c, over) => late.push([Math.round(x), Math.round(y), c, over]);
  // Paint a part by itself, then lay it on top with a thin dark contact edge, so arms and heads stand off the body behind them.
  function part(fn, edge = 0.5) {
    const under = buf, top = buf = new Array(bw * bh).fill(null); fn(); buf = under;
    if (edge) for (let i = 0; i < top.length; i++) if (!top[i] && under[i] && (top[i - 1] || top[i + 1] || top[i - bw] || top[i + bw])) under[i] = mix(under[i], INK, edge);
    for (let i = 0; i < top.length; i++) if (top[i]) under[i] = top[i];
  }
  // Rows of letters. (px, py) in the grid lands on (x, y); ang in degrees turns it around that point.
  function stamp(rows, x, y, pal, px = 0, py = 0, ang = 0, grow = 1) {
    if (!ang && grow === 1) { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') set(x + i - px, y + j - py, pal[r[i]]); }); return; }
    const a = ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), w = Math.max(...rows.map((r) => r.length)), R = Math.ceil(Math.hypot(w, rows.length) * grow) + 1;
    x = Math.round(x); y = Math.round(y);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const ch = (rows[Math.round((-i * s + j * c) / grow + py)] || '')[Math.round((i * c + j * s) / grow + px)]; if (ch && ch !== '.') set(x + i, y + j, pal[ch]); }
  }
  // A thick line, lit from the upper left. ramp: [light, mid, dark]
  function limb(x0, y0, x1, y1, w, ramp, w1 = w) {
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1, m = Math.max(w, w1) / 2 + 1;
    for (let y = Math.floor(Math.min(y0, y1) - m); y <= Math.max(y0, y1) + m; y++) for (let x = Math.floor(Math.min(x0, x1) - m); x <= Math.max(x0, x1) + m; x++) {
      const k = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L)), ex = x - x0 - dx * k, ey = y - y0 - dy * k, r = (w + (w1 - w) * k) / 2;
      if (ex * ex + ey * ey <= r * r) { const l = (ex + ey) / (r || 1); set(x, y, ramp[l < -0.45 ? 0 : l > 0.5 ? 2 : 1]); }
    }
  }
  function arm(x0, y0, x1, y1, bend, w, ramp, w1 = w) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, d = Math.hypot(x1 - x0, y1 - y0) || 1, ex = mx - (y1 - y0) / d * bend, ey = my + (x1 - x0) / d * bend; limb(x0, y0, ex, ey, w, ramp, (w + w1) / 2); limb(ex, ey, x1, y1, (w + w1) / 2, ramp, w1); }
  // A rounded shape, lit from the upper left. ramp from light to dark, any length.
  function blob(cx, cy, rx, ry, ramp, test) {
    for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
      const nx = (x - cx) / rx, ny = (y - cy) / ry, q = nx * nx + ny * ny; if (q > (rx > 5 ? 0.97 : 1) || (test && !test(x, y))) continue;
      const l = nx * -0.5 + ny * -0.62 + Math.sqrt(1 - q) * 0.6; set(x, y, ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor((0.92 - l) / 1.5 * ramp.length)))]);
    }
  }
  const tube = (x0, x1, y0, y1, ramp) => { for (let x = x0; x <= x1; x++) { const k = (x - x0) / (x1 - x0 || 1), i = Math.abs(k - 0.3) / 0.72 * ramp.length; for (let y = y0; y <= y1; y++) set(x, y, ramp[Math.min(ramp.length - 1, Math.floor(i))]); } };
  const box = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c); };
  function outline() { const o = buf.slice(); for (let i = 0; i < buf.length; i++) if (!buf[i]) { const x = i % bw; if ((x && buf[i - 1]) || (x < bw - 1 && buf[i + 1]) || buf[i - bw] || buf[i + bw]) o[i] = INK; } buf = o; }
  const shadow = (cx, cy, rx, ry) => { for (let y = Math.ceil(cy - ry); y <= cy + ry; y++) for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 0.94) after(x, y, SHADE); };
  // Run a painting function and give back its canvas.
  function paint(w, h, fn, line = true) {
    bw = w; bh = h; buf = new Array(w * h).fill(null); late = [];
    fn(); if (line) outline();
    const c = canvas(w, h), g = c.getContext('2d');
    for (const [x, y, col, over] of late) if (x >= 0 && y >= 0 && x < w && y < h && (over || !buf[y * w + x])) { if (over) buf[y * w + x] = null; g.fillStyle = col; g.clearRect(x, y, 1, 1); g.fillRect(x, y, 1, 1); }
    for (let i = 0; i < buf.length; i++) if (buf[i]) { let n = 1; while ((i + n) % w && buf[i + n] === buf[i]) n++; g.fillStyle = buf[i]; g.fillRect(i % w, i / w | 0, n, 1); i += n - 1; } // runs of one color at once
    return c;
  }

  // ---------------- heads, bodies and weapons, all facing right ----------------
  const HELM = ['....CBBA......', '..CBBBBBAA....', '.CBBBCCBBBA...', 'CBBCsllllsBA..', 'CBCsllmmmmsB..', 'CB.slmmmmmms..', 'CB.slmmmmmmd..', 'C..Gkkkkkkkkk.', '...smmmkkmmmd.', '...sdmmkkmmmd.', '...sdmmkkmmd..', '....ddmkkmd...'];
  const PLATE = ['.slls...slls.', 'slmmmAABmmmms', 'smmdAABBBdmmd', 'dmdAABGBBCdmd', '.d.ABGGGBC.d.', '...AABGBBC...', '...gGGyGGg...', '...ABBBBCC...', '..dABBBBBCd..', '..dAABBBCCd..', '...AB.BB.C...'];
  const HOOD = ['...AA........', '..CBBAAA.....', '..CBBBBBAA...', '.CBBBBBBBBA..', '.CBBBCCCCBBA.', 'CBBBCkkkkkCB.', 'CBBCkffffffC.', 'CBBCkwkffwkC.', 'CBBCkffffffC.', '.CBBnnnnnnC..', '..CBBnnnnC...', '...CCCCCC....'];
  const LEATHER = ['..CBBBBBC..', '.CBBAABBBC.', '.ltCBBBCtl.', '.lttCBCttd.', '..ltttttd..', '..lttgttd..', '..kkkGkkk..', '..tttdttd..', '..td.d.td..'];
  const HAT = ['..BAA..........', '.CBBBAA........', '.C.CBBBA.......', '....CBBBA......', '....CBBBBA.....', '...CBBBBBA.....', '...CBBBBBBA....', '..CgGGGyGGgA...', '.CCBBBBBBBBBAA.', 'CDDCCBBBBBBBBBA', '..DDDDDDDDDDD..'];
  const BEARD = ['..wfffffff...', '..wfkkffkkf..', '..wwfeffffef.', '..wWffffnff..', '..wWWWWWWWW..', '..wWWWWWWWw..', '...wWWWWWw...', '...wWWWWWw...', '....wWWWw....', '....wWWw.....', '.....ww......'];
  const PRIEST = ['...hhhhhh...', '..hHHhhhhh..', '.hHHhhhhhhh.', '.hhhhfffffh.', '.gGGGGyGGGg.', '.hhffffffff.', '.hhfkkffkkf.', '.hhffeffef..', '..hffffffn..', '..hfffnnff..', '...ffffff...'];
  const GOB = ['.......dggggd.......', '.....dgGGGGGGgd.....', 'g...dgGGGGGGGGgd...g', 'dg..gGGGGGGGGGGg..gd', 'dpggGGddGGGGddGGggpd', '.dppGGyyGGGGyyGGppd.', '..dpgGykGGGGykGgpd..', '....dgGGGLLGGGgd....', '....dgGGLLLLGGgd....', '.....dkwkkkkwkd.....', '......dggggggd......', '.......dddddd.......'];
  const SKULL = ['...wwwwwww...', '..wWWWWWWWw..', '.wWWWWWWWWWw.', '.wWWWWWWWWWW.', '.wWkkkWWkkkW.', '.dWkrkWWkrkW.', '.dWkkkWkWkkw.', '..dwWWkkWWw..', '...dwwwwww...', '...wkwkwkw...', '...dwwwwwd...'];
  const RIBS = ['.wwwwWwwww.', 'w.k.kWk.k.w', '..wwwWwww..', '..k.kwk.k..', '..wwwWwww..', '...k.wk.k..', '...wwWww...', '.....w.....', '...tttttt..', '...ttTttT..', '...t.TT.t..'];
  const BRUTE = ['....dmmmmmd....', '...dmMMMMMMd...', '..dmMMMMMMMMd..', 'md.mMMMMMMMMm.m', 'dmkkkkkkkkkkkmd', '.dmkyykmkyykMd.', '..dmMMmLLMMMm..', '..dmMMLLLLMMm..', '.dmkkkkkkkkkkd.', '.dwWkmmmmmkWwd.', '.dwdmmMMMmmdwd.', '..ddmmmmmmmdd..'];
  const SWORD = ['.....g..................', '.....Glllllllllllllll...', 'yhhhhGmmmmmmmmmmmmmmmml.', '.....Gddddddddddddddd...', '.....g..................'], KNIFE = ['...g.......', 'hhhGlllll..', '...gdddddl.'], RUSTY = ['...g...........', '...Gllllrllll..', 'hhhGldddrddddl.', '...Gddrddddrd..', '...g...........'];
  const SCIM = ['...............', '...g.....lll...', 'hhhGllllllmml..', '...gdmmmmmmmml.', '.....dddmmmmmd.', '.........ddd...'], MACE = ['..........l.m.d..', '..........lllmmd.', 'yhhhhhhhhgllmmddd', 'y22222222gmmmmddd', '..........mmmddd.', '..........m.d.d..'];
  const CLUB = ['..............nn.n....', '........1111111111....', '...11111111221111111n.', '11112222222222222222nn', '1222222232222232222222', '3333333333333333333332', '......3333333333333n..', '..........33333333.n..', '.............n..n.....'];
  const STAFF = ['....1.1.......', '..11...11.....', '.12.....21....', '.12.....22....', '..12...22.....', '...12122......'];
  const OGRE = ['#f0b98a', '#cd8a62', '#a3624a', '#754239', '#4e2b2e']; // his skin
  const BOOT = ['.12.', '1222', '2222'];

  const metal = { s: STEEL[1], l: STEEL[0], m: STEEL[1], d: STEEL[2], k: INK, g: GOLD[2], G: GOLD[1], y: GOLD[0], h: '#5a3322' };
  const skin = { f: '#eab78c', n: '#c98a62', k: INK, w: '#fff6d0' };
  const legs = (p, w, ramp, boot, hip, gap = 2) => { const f = (s, foot) => part(() => { arm(OX + s * gap, OY + hip + p.y, OX + foot[0], OY + foot[1] - 2, -1, w, ramp, w - 0.4); stamp(BOOT, OX + foot[0], OY + foot[1], boot, 1, 2); }, 0.35); f(-1, p.bf); f(1, p.ff); };
  // A cape from the shoulders down the back. sway moves the hem.
  function cape(x, y, len, w, sway, c) {
    for (let j = 0; j <= len; j++) { const k = j / len, back = -w * (0.35 + 0.65 * k) - sway * k * k, front = w * 0.35; for (let i = Math.round(back); i <= front; i++) { const f = Math.sin(i * 1.25 + j * 0.12 + sway); if (j > len - 2 && (i & 3) === (sway > 0 ? 1 : 3)) continue; set(x + i, y + j, i <= back + 1 ? c.C : f > 0.55 ? c.B : f < -0.6 ? c.D : c.C); } }
  }
  const star = (x, y, r, c, c2) => { for (let i = -r; i <= r; i++) { after(x + i, y, i ? c : c2, true); after(x, y + i, i ? c : c2, true); } };
  // The pale trail of a swinging weapon, from angle a to b (degrees) around the hand.
  function trail(x, y, a, b, r0, r1, c) { for (let r = r0; r <= r1; r += 0.7) for (let q = 0; q <= 1; q += 0.02) { const g = (a + (b - a) * q) * Math.PI / 180; if ((r - r0) / (r1 - r0) > 1 - q * 0.9) after(x + Math.cos(g) * r, y + Math.sin(g) * r, c[(r - r0) / (r1 - r0) > 0.72 ? 0 : 1]); } }

  // Every figure: how it stands, its attack poses, and how to paint it in a pose.
  // Pose: y (crouch), lean, hx hy (head), ff bf (feet), hf hb (hands), wa wb (weapon angles), sw (cape), tr [from, to] (blade trail), lit (glow)
  const FIG = {
    fighter: {
      stand: { ff: [4, 0], bf: [-4, 0], hf: [10, -7], hb: [-8, -6], wa: -76 },
      attack: [{ lean: -2, hf: [-2, -17], hb: [1, -16], wa: -140 }, { lean: -2, y: 1, hf: [-4, -18], hb: [0, -17], wa: -160 }, { lean: 2, ff: [7, 0], hf: [8, -17], hb: [6, -15], wa: -35, tr: [-150, -40] }, { lean: 3, y: 1, ff: [8, 0], bf: [-6, 0], hf: [10, -8], hb: [7, -9], wa: 22, tr: [-90, 18] }, { lean: 3, y: 1, ff: [8, 0], bf: [-6, 0], hf: [9, -6], hb: [6, -7], wa: 34 }, { lean: 1, ff: [6, 0], hf: [10, -8], hb: [7, -8], wa: -30 }],
      draw(p, c) {
        // both hands on the sword in a blow, else the far arm holds it and the color on the chest stays in view
        const pal = { ...metal, ...c }, x = OX + p.lean, y = OY + p.y, two = p.hb[0] > -5, dark = STEEL.slice(1), fist = (h) => blob(OX + h[0], OY + h[1] + p.y, 1.9, 1.9, STEEL.slice(1)), sword = () => part(() => stamp(SWORD, OX + p.hf[0], OY + p.hf[1] + p.y, pal, 2, 2, p.wa));
        part(() => cape(x - 1, y - 16, 14 - p.y, 10, p.sw, c), 0);
        legs(p, 4, STEEL.slice(1), { 1: STEEL[1], 2: STEEL[2] }, -7);
        if (two) part(() => arm(x + 4, y - 14, OX + p.hb[0], OY + p.hb[1] + p.y, 1, 3, dark)); else { sword(); part(() => { arm(x + 5, y - 13, OX + p.hf[0], OY + p.hf[1] + p.y, -1, 3.2, dark); fist(p.hf); }); }
        part(() => stamp(PLATE, x, y - 6, pal, 6, 8));
        part(() => stamp(HELM, x + p.hx, y - 14 + p.hy, pal, 7, 11));
        if (two) sword(); const h = two ? p.hf : p.hb;
        part(() => { arm(x - 5, y - 13, OX + h[0], OY + h[1] + p.y, two ? 2 : 1.5, 3.6, STEEL); fist(h); });
        if (p.tr) trail(OX + p.hf[0], OY + p.hf[1] + p.y, p.tr[0], p.tr[1], 9, 21, ['#ffffff', '#b9d2ea']);
      },
    },
    rogue: {
      stand: { y: 1, lean: 1, ff: [5, 0], bf: [-5, 0], hf: [9, -7], hb: [-8, -8], wa: -28, wb: 205 },
      attack: [{ lean: -2, y: 2, hf: [-3, -10], hb: [-7, -9], wa: 0 }, { lean: -2, y: 2, hf: [-4, -10], hb: [-7, -10], wa: 0 }, { lean: 4, y: 2, ff: [9, 0], bf: [-8, 0], hf: [15, -10], hb: [-6, -12], wa: 0, wb: 190, st: 1 }, { lean: 5, y: 3, ff: [10, 0], bf: [-9, 0], hf: [16, -10], hb: [-6, -12], wa: 0, wb: 190, st: 1 }, { lean: 3, y: 2, ff: [8, 0], bf: [-7, 0], hf: [11, -7], hb: [10, -13], wa: 20, wb: -35 }, { lean: 1, y: 1, hf: [9, -7], hb: [0, -10], wa: -10, wb: 200 }],
      draw(p, c) {
        const pal = { ...skin, ...c, l: '#8d6a4c', t: '#5d4334', d: '#3a2923', g: GOLD[1], G: GOLD[0], n: '#2c2434', f: '#8d6250' }, kn = { l: '#ffffff', d: '#8fa0b6', g: GOLD[2], G: GOLD[1], h: '#3a2923' }, x = OX + p.lean, y = OY + p.y, sleeve = ['#6b5a72', '#463a50', '#2c2434'];
        part(() => cape(x - 1, y - 15, 11 - p.y, 7, p.sw * 1.4 + 1, c), 0);
        part(() => { stamp(KNIFE, OX + p.hb[0], OY + p.hb[1] + p.y, kn, 1, 1, p.wb); arm(x - 3, y - 12, OX + p.hb[0], OY + p.hb[1] + p.y, 1.5, 2.6, sleeve); });
        legs(p, 3, sleeve, { 1: '#7a5a40', 2: '#4c3628' }, -6);
        part(() => stamp(LEATHER, x, y - 5, pal, 5, 8));
        part(() => stamp(HOOD, x + 1 + p.hx, y - 12 + p.hy, pal, 6, 11));
        part(() => { stamp(KNIFE, OX + p.hf[0], OY + p.hf[1] + p.y, kn, 1, 1, p.wa); arm(x + 2, y - 12, OX + p.hf[0], OY + p.hf[1] + p.y, 2, 2.8, sleeve); set(OX + p.hf[0], OY + p.hf[1] + p.y, skin.f); });
        if (p.st) for (let i = 0; i < 12; i++) { after(OX + p.hf[0] - 2 - i, OY + p.hf[1] + p.y - 3, '#cfe4f7'); if (i < 8) after(OX + p.hf[0] - 1 - i, OY + p.hf[1] + p.y + 3, '#9db8d2'); }
      },
    },
    wizard: {
      stand: { ff: [3, 0], bf: [-3, 0], hf: [9, -9], hb: [-6, -7], wa: 0 },
      attack: [{ lean: -1, y: 1, hf: [9, -11], hb: [-7, -10], wa: -4, lit: 1 }, { lean: -2, y: 1, hf: [9, -13], hb: [-9, -13], wa: -6, lit: 2 }, { lean: 2, hf: [12, -12], hb: [8, -14], wa: 30, lit: 4 }, { lean: 2, hf: [13, -12], hb: [9, -14], wa: 36, lit: 4 }, { lean: 1, hf: [12, -11], hb: [6, -12], wa: 24, lit: 2 }, { hf: [10, -10], hb: [-4, -9], wa: 8, lit: 1 }],
      draw(p, c) {
        const pal = { ...skin, ...c, W: '#ffffff', w: '#c3cad8', e: '#2a4a9a', g: GOLD[2], G: GOLD[1], y: GOLD[0], k: '#d9dfe9' }, x = OX + p.lean, y = OY + p.y, robe = ['#6a5c9e', '#473c76', '#302852', '#1f1938'];
        part(() => arm(x - 4, y - 13, OX + p.hb[0], OY + p.hb[1] + p.y, 1.5, 3, robe, 5));
        part(() => { set(OX + p.hb[0], OY + p.hb[1] + p.y + 2, skin.f); set(OX + p.hb[0] + 1, OY + p.hb[1] + p.y + 2, skin.f); }, 0);
        for (const f of [p.bf, p.ff]) stamp(BOOT, OX + f[0], OY + f[1], { 1: '#6a4a34', 2: '#432d20' }, 1, 2);
        part(() => { for (let j = 0; j <= 14 - p.y; j++) { const k = j / 14, w = 4.6 + k * 3.8, sh = p.sw * k * k * 0.8; for (let i = -Math.round(w); i <= w; i++) { const f = i / w + Math.sin(i * 1.4) * 0.22 * k; if (j > 13 - p.y && (i & 3) === 1) continue; set(x + i - sh - p.lean * k, y - 15 + j, j > 11.5 - p.y ? (f > 0.3 ? c.C : c.B) : Math.abs(i - 1) < 1.2 && j > 3 ? (i < 1 ? c.B : c.C) : f < -0.6 ? robe[0] : f < 0.15 ? robe[1] : f < 0.7 ? robe[2] : robe[3]); } } });
        part(() => { box(x - 5, y - 8, x + 5, y - 8, GOLD[2]); set(x + 1, y - 8, GOLD[0]); }, 0);
        part(() => stamp(BEARD, x + 1 + p.hx, y - 11 + p.hy, pal, 6, 6));
        part(() => stamp(HAT, x + 1 + p.hx, y - 17 + p.hy, pal, 7, 10));
        const hx = OX + p.hf[0], hy = OY + p.hf[1] + p.y, a = p.wa * Math.PI / 180, tx = hx + Math.sin(a) * 17, ty = hy - Math.cos(a) * 17;
        part(() => { limb(hx - Math.sin(a) * 9, hy + Math.cos(a) * 9, hx + Math.sin(a) * 12, hy - Math.cos(a) * 12, 1.9, WOOD); stamp(STAFF, hx + Math.sin(a) * 11, hy - Math.cos(a) * 11, { 1: WOOD[0], 2: WOOD[2] }, 5, 5, p.wa); });
        part(() => blob(tx, ty, 2.7, 2.7, p.lit > 1 ? ['#ffffff', '#ffffff', '#c8fbff'] : ['#ffffff', '#9df4ff', '#46b8e8', '#2a72b8']), 0.2);
        part(() => { arm(x + 3, y - 13, hx, hy, 2, 3, robe, 4.6); set(hx, hy, skin.f); set(hx + 1, hy, skin.f); set(hx, hy + 1, skin.n); });
        if (p.lit > 1) star(tx, ty, 2 + p.lit, '#8feaff', '#ffffff');
        for (let i = 0; i < 3 + p.lit * 3; i++) after(tx + Math.cos(i * 2.4 + p.sw * 2) * (5 + p.lit * 0.6 + (i % 3)), ty + Math.sin(i * 2.4 + p.sw * 2) * (4 + (i % 3) + p.lit * 0.6), i % 2 ? '#bff6ff' : '#58c4ee');
      },
    },
    cleric: {
      stand: { ff: [4, 0], bf: [-4, 0], hf: [-10, -8], hb: [7, -8], wa: -106 },
      attack: [{ lean: -1, hf: [-8, -16], hb: [8, -9], wa: -115 }, { lean: -2, y: 1, hf: [-8, -18], hb: [8, -9], wa: -130 }, { lean: 2, ff: [6, 0], hf: [4, -19], hb: [3, -9], wa: -45, tr: [-130, -50] }, { lean: 3, y: 1, ff: [7, 0], bf: [-6, 0], hf: [12, -10], hb: [0, -8], wa: 25, tr: [-90, 20] }, { lean: 3, y: 1, ff: [7, 0], bf: [-6, 0], hf: [11, -7], hb: [0, -8], wa: 40 }, { lean: 1, hf: [1, -10], hb: [5, -8], wa: -50 }],
      draw(p, c) {
        const pal = { ...c, f: '#b9764d', n: '#8c5236', k: '#3a1d14', e: INK, h: '#33201c', H: '#5b3a2c', g: GOLD[2], G: GOLD[1], y: GOLD[0] }, x = OX + p.lean, y = OY + p.y, white = ['#fffdf2', '#e4dcc8', '#b3a894', '#82786c'], front = p.hf[0] > -4;
        const mace = () => part(() => { stamp(MACE, OX + p.hf[0], OY + p.hf[1] + p.y, { ...metal, h: WOOD[0], 2: WOOD[2] }, 3, 2, p.wa); arm(x - 4, y - 13, OX + p.hf[0], OY + p.hf[1] + p.y, 2, 3.2, white, 3.6); blob(OX + p.hf[0], OY + p.hf[1] + p.y, 1.4, 1.4, ['#d6936a', '#b9764d', '#8c5236']); });
        part(() => { const cx = x + p.hx, cy = y - 20 + p.hy; for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) { const r = Math.hypot(i, j), ray = Math.abs(Math.sin(Math.atan2(j, i) * 4)) < 0.3; if ((r > 6.6 && r <= 8.3) || (r > 8 && r < 10.4 && ray)) set(cx + i, cy + j, r > 8.3 ? GOLD[1] : r < 7.3 ? GOLD[0] : GOLD[1]); } }, 0);
        for (const f of [p.bf, p.ff]) stamp(BOOT, OX + f[0], OY + f[1], { 1: '#7a5a40', 2: '#4c3628' }, 1, 2);
        if (!front) mace();
        part(() => { for (let j = 0; j <= 13 - p.y; j++) { const k = j / 13, w = 5.2 + k * 1.9; for (let i = -Math.round(w); i <= w; i++) { const f = i / w + Math.sin(i * 1.3) * 0.2 * k; set(x + i - p.sw * k * k * 0.6 - p.lean * k, y - 15 + j, j > 11 - p.y ? c.C : Math.abs(i - 1) <= 2 ? (i === -1 ? c.A : i === 3 ? c.C : c.B) : f < -0.45 ? white[0] : f < 0.35 ? white[1] : white[2]); } } });
        part(() => { box(x - 6, y - 7, x + 6, y - 7, '#6b4630'); box(x, y - 8, x + 2, y - 6, GOLD[1]); set(x, y - 8, GOLD[0]); }, 0);
        part(() => stamp(PRIEST, x + p.hx, y - 14 + p.hy, pal, 6, 10));
        part(() => { const sx = OX + p.hb[0], sy = OY + p.hb[1] + p.y; blob(sx, sy, 6.6, 7.4, STEEL); blob(sx, sy, 5.2, 6, [c.A, c.B, c.B, c.C]); for (let i = -4; i <= 4; i++) { set(sx, sy + i, GOLD[i < 0 ? 0 : 1]); if (Math.abs(i) < 4) set(sx + i, sy, GOLD[i < 0 ? 0 : 1]); } blob(sx, sy, 2, 2, GOLD); });
        if (front) mace();
        if (p.tr) trail(OX + p.hf[0], OY + p.hf[1] + p.y, p.tr[0], p.tr[1], 8, 15, ['#fff6cc', '#e8c874']);
      },
    },
    goblin: {
      stand: { y: 0, lean: 1, ff: [4, 0], bf: [-4, 0], hf: [9, -6], hb: [-7, -4], wa: -55 },
      attack: [{ lean: -2, y: 1, hf: [-5, -11], hb: [-6, -6], wa: -150 }, { lean: -2, y: 2, hf: [-6, -12], hb: [-6, -6], wa: -165 }, { lean: 3, y: -3, ff: [6, -3], bf: [-5, -2], hf: [9, -13], hb: [-6, -9], wa: -40, tr: [-150, -45] }, { lean: 4, y: 0, ff: [8, 0], bf: [-6, 0], hf: [12, -6], hb: [-5, -8], wa: 20, tr: [-90, 15] }, { lean: 3, y: 1, ff: [8, 0], bf: [-6, 0], hf: [10, -4], wa: 35 }, { lean: 1, hf: [9, -5], wa: -20 }],
      draw(p) {
        const g = ['#b4e35a', '#7cb83a', '#4a7f2b', '#2b5222'], pal = { G: g[1], g: g[2], d: g[3], L: g[0], p: '#c9705a', y: '#ffe95a', k: INK, w: '#fff6d8' }, x = OX + p.lean, y = OY + p.y;
        part(() => { arm(x - 3, y - 8, OX + p.hb[0], OY + p.hb[1] + p.y, 1.5, 2.4, g); blob(OX + p.hb[0], OY + p.hb[1] + p.y, 1.6, 1.6, g); });
        legs(p, 2.6, g.slice(1), { 1: g[1], 2: g[2] }, -4);
        part(() => { blob(x, y - 6, 5, 4.6, ['#a5744a', '#7a4f31', '#573522', '#3a2218']); for (let i = -4; i <= 4; i++) set(x + i, y - 3, i % 2 ? '#573522' : '#7a4f31'); for (let i = -4; i <= 4; i++) set(x + i, y - 7 + i * 0.7, '#d8b26a'); set(x + 1, y - 6, GOLD[0]); });
        part(() => stamp(GOB, x + p.hx, y - 8 + p.hy, pal, 10, 11));
        part(() => { stamp(SCIM, OX + p.hf[0], OY + p.hf[1] + p.y, { l: '#f0f4f4', m: '#a9b4b4', d: '#69757a', g: '#6e4714', G: GOLD[2], h: '#3a2218' }, 1, 2, p.wa); arm(x + 3, y - 8, OX + p.hf[0], OY + p.hf[1] + p.y, 1.5, 2.6, g); blob(OX + p.hf[0], OY + p.hf[1] + p.y, 1.6, 1.6, g); });
        if (p.tr) trail(OX + p.hf[0], OY + p.hf[1] + p.y, p.tr[0], p.tr[1], 7, 15, ['#ffffff', '#c3d2c0']);
      },
    },
    skeleton: {
      stand: { ff: [4, 0], bf: [-4, 0], hf: [9, -10], hb: [-8, -8], wa: -62 },
      attack: [{ lean: -2, hf: [-2, -14], hb: [-7, -10], wa: -10 }, { lean: -3, y: 1, hf: [-4, -14], hb: [-7, -11], wa: -5 }, { lean: 3, y: 1, ff: [8, 0], bf: [-6, 0], hf: [13, -13], hb: [-7, -13], wa: 0, st: 1 }, { lean: 4, y: 1, ff: [9, 0], bf: [-7, 0], hf: [15, -12], hb: [-7, -13], wa: 3, st: 1 }, { lean: 2, ff: [7, 0], hf: [12, -10], wa: 15 }, { lean: 1, hf: [10, -10], wa: -25 }],
      draw(p) {
        const pal = { W: BONE[0], w: BONE[1], d: BONE[2], k: '#2a1c2c', r: '#ff4a3a', t: '#5b4a68', T: '#3d3049' }, x = OX + p.lean, y = OY + p.y, b = BONE;
        const bone = (x0, y0, x1, y1, bend) => { arm(x0, y0, x1, y1, bend, 1.5, b); const mx = (x0 + x1) / 2 - (y1 - y0) / (Math.hypot(x1 - x0, y1 - y0) || 1) * bend, my = (y0 + y1) / 2 + (x1 - x0) / (Math.hypot(x1 - x0, y1 - y0) || 1) * bend; blob(mx, my, 1.3, 1.3, b); blob(x1, y1, 1.6, 1.6, b); };
        part(() => bone(x - 5, y - 15, OX + p.hb[0], OY + p.hb[1] + p.y, 2));
        part(() => { bone(x - 2, y - 7, OX + p.bf[0], OY + p.bf[1] - 1, -1.4); box(OX + p.bf[0], OY + p.bf[1], OX + p.bf[0] + 2, OY + p.bf[1], b[1]); });
        part(() => { bone(x + 2, y - 7, OX + p.ff[0], OY + p.ff[1] - 1, -1.4); box(OX + p.ff[0], OY + p.ff[1], OX + p.ff[0] + 2, OY + p.ff[1], b[1]); });
        part(() => stamp(RIBS, x, y - 5, pal, 5, 10));
        part(() => stamp(SKULL, x + 1 + p.hx, y - 15 + p.hy, pal, 6, 10));
        part(() => { stamp(RUSTY, OX + p.hf[0], OY + p.hf[1] + p.y, { l: '#d8cfc4', d: '#8b7f7c', r: '#b05a30', g: '#5a3a24', G: '#8a5a30', h: '#3a2218' }, 1, 2, p.wa); bone(x + 5, y - 15, OX + p.hf[0], OY + p.hf[1] + p.y, 2); });
        if (p.st) for (let i = 0; i < 12; i++) { after(OX + p.hf[0] - 2 - i, OY + p.hf[1] + p.y - 3, '#efe6d2'); if (i < 8) after(OX + p.hf[0] - i, OY + p.hf[1] + p.y + 3, '#c9bda2'); }
      },
    },
    ogre: {
      stand: { ff: [6, 0], bf: [-6, 0], hf: [-13, -16], hb: [12, -8], wa: -100, wide: 13 },
      attack: [{ lean: -2, hf: [-12, -21], hb: [10, -11], wa: -110 }, { lean: -3, y: 1, hf: [-10, -25], hb: [10, -12], wa: -140 }, { lean: -3, y: 1, hf: [-10, -26], hb: [10, -13], wa: -145 }, { lean: 3, hf: [9, -25], hb: [9, -12], wa: -30, tr: [-140, -40] }, { lean: 4, y: 2, hf: [14, -12], hb: [10, -9], wa: 38, tr: [-80, 30] }, { lean: 4, y: 2, hf: [14, -11], hb: [10, -9], wa: 42 }, { lean: 1, y: 1, hf: [6, -14], hb: [11, -8], wa: -40 }],
      draw(p) {
        const s = OGRE, pal = { M: s[1], m: s[2], d: s[3], L: s[0], k: '#2a1418', y: '#ffd84a', w: '#e6dcbc', W: '#fffbe8' }, x = OX + p.lean, y = OY + p.y, front = p.hf[0] > -8, hide = ['#8c7a66', '#655546', '#463a31', '#2e2522'];
        const club = () => part(() => { stamp(CLUB, OX + p.hf[0], OY + p.hf[1] + p.y, { 1: WOOD[0], 2: WOOD[1], 3: WOOD[2], n: STEEL[1] }, 3, 4, p.wa); arm(x - 8, y - 20, OX + p.hf[0], OY + p.hf[1] + p.y, 3, 7, s, 5); blob(OX + p.hf[0], OY + p.hf[1] + p.y, 3.2, 3, s); });
        if (!front) part(() => stamp(CLUB, OX + p.hf[0], OY + p.hf[1] + p.y, { 1: WOOD[0], 2: WOOD[1], 3: WOOD[2], n: STEEL[1] }, 3, 4, p.wa));
        for (const [q, f] of [[-1, p.bf], [1, p.ff]]) part(() => { limb(x + q * 4, y - 9, OX + f[0], OY + f[1] - 3, 7, s.slice(1), 5.6); blob(OX + f[0] + 1, OY + f[1] - 1, 4.4, 2.4, s.slice(1)); for (const i of [1, 3, 5]) set(OX + f[0] + i, OY + f[1], BONE[1]); });
        part(() => { blob(x, y - 19, 11, 7.6, s); blob(x + 1, y - 13, 9.6, 8.2, s); });
        part(() => { for (let i = -9; i <= 9; i++) { const n = 5 + ((i * 7 + 90) % 3) - Math.abs(i) * 0.12; for (let j = 0; j < n; j++) set(x + i, y - 9 + j, hide[j === 0 ? 0 : (i + 20) % 4 === 0 ? 3 : j > 3 ? 2 : 1]); } box(x - 9, y - 9, x + 9, y - 9, WOOD[3]); stamp(['.www.', 'wkwkw', 'wwwww', '.wkw.'], x + 1, y - 7, pal, 2, 2); });
        for (const [i, j] of [[1, -11], [2, -11], [-4, -17], [-5, -18], [6, -16]]) set(x + i, y + j, s[3]);
        part(() => { arm(x + 9, y - 19, OX + p.hb[0], OY + p.hb[1] + p.y, -2, 6.6, s, 5); blob(OX + p.hb[0], OY + p.hb[1] + p.y, 3, 3, s); });
        part(() => stamp(BRUTE, x + 3 + p.hx, y - 19 + p.hy, pal, 7, 9));
        if (front) club(); else part(() => { arm(x - 8, y - 20, OX + p.hf[0], OY + p.hf[1] + p.y, 3, 7, s, 5); blob(OX + p.hf[0], OY + p.hf[1] + p.y, 3.2, 3, s); });
        if (p.tr) trail(OX + p.hf[0], OY + p.hf[1] + p.y, p.tr[0], p.tr[1], 10, 21, ['#ffe9c0', '#cfa77c']);
      },
    },
  };
  // Nobody has drawn this one yet: a plain grey pawn with a pink question mark.
  const WHO = { stand: {}, attack: [], draw() { blob(OX, OY - 5, 7, 6, STEEL); blob(OX, OY - 14, 6, 6, STEEL); part(() => stamp(['.ppp.', 'p...p', '...p.', '..p..', '.....', '..p..'], OX, OY - 14, { p: '#ff4fd8' }, 2, 3)); } };
  const figure = (kind) => (Object.hasOwn(FIG, kind) ? FIG[kind] : WHO);

  // ---------------- moves ----------------
  const FRAMES = { idle: 4, walk: 8, attack: 0, hurt: 4, down: 6 }, TIME = { idle: 1.8, walk: 0.64, attack: 0.56, hurt: 0.4, down: 0.6 }, REST = { y: 0, lean: 0, hx: 0, hy: 0, ff: [4, 0], bf: [-4, 0], hf: [8, -8], hb: [-6, -8], wa: 0, wb: 180, sw: 0, lit: 0 };
  function pose(f, anim, i) {
    const s = { ...REST, ...f.stand }, big = f === FIG.ogre, up = (h, d) => [h[0], h[1] + d];
    if (anim === 'idle') { const b = [0, 0, 1, 1][i]; return { ...s, hy: b, hf: up(s.hf, b), hb: up(s.hb, b), wa: s.wa + b * 2, sw: [0, 0.6, 1, 0.4][i], lit: [0, 1, 1, 0][i] }; }
    if (anim === 'walk') { const a = i / 8 * Math.PI * 2, foot = (q, o) => [Math.round(o + Math.cos(q) * (big ? 4 : 5)), -Math.round(Math.max(0, Math.sin(-q)) * (big ? 2.4 : 3))], b = Math.round(Math.abs(Math.sin(a)) * -1.4), arm = Math.round(Math.cos(a) * 1.6); return { ...s, y: s.y + b, lean: s.lean + 1, ff: foot(a, 0.5), bf: foot(a + Math.PI, -0.5), hf: [s.hf[0] - arm, s.hf[1]], hb: [s.hb[0] + arm, s.hb[1]], wa: s.wa + Math.sin(a) * 5, sw: 2 + Math.sin(a * 2) }; }
    if (anim === 'attack') return { ...s, sw: 1, ...f.attack[i] };
    if (anim === 'hurt') return { ...s, lean: s.lean - [2, 4, 3, 1][i], y: s.y + [0, 1, 1, 0][i], hx: -[1, 2, 1, 0][i], hy: [0, 1, 1, 0][i], hf: [s.hf[0] - [0, 2, 1, 0][i], s.hf[1] - [2, 3, 2, 0][i]], hb: [s.hb[0] - 2, s.hb[1] - [2, 3, 2, 0][i]], sw: -2, flash: i === 0 };
    return { ...s, lean: -3, hx: -2, hy: 1, y: s.y + 1, sw: -1, flash: false };
  }
  // Lie the painted figure on its back: turn what is in buf around the feet and settle it in the middle of the square.
  function topple(deg, dx, dy) {
    const src = buf, a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), out = new Array(bw * bh).fill(null);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const i = x - OX - dx, j = y - OY - dy, u = Math.round(i * c + j * s + OX), v = Math.round(-i * s + j * c + OY); if (u >= 0 && v >= 0 && u < bw && v < bh) out[y * bw + x] = src[v * bw + u]; }
    buf = out;
  }
  const BONES = ['.........wwwwwww........', '....w...wWWWWWWWw.......', '...wWw.wWWWWWWWWWw..ww..', '....dw.wWkkkWWkkkW.wWd..', '..t..dwdWkkkWWkkkWwd....', '.tTtw..dWWWWkkWWWd..ww..', 'tTTTtwwwdwWWWWWWdwwwWWw.', '.wWwwwwd.wkwkwkw.dwwwwd.', 'wWdtTTtwwwwwwwwwwtTtdd..', '.dd.wwwwwddwWwddwwwwwww.', '...wWddddd..dd..dddddWw.', '....d.................d.'];
  function frame(kind, anim, i, color) {
    const f = figure(kind), c = cloth(color);
    return paint(W, H, () => {
      if (anim === 'down' && i > 1) {
        if (kind === 'skeleton') {
          const pal = { W: BONE[0], w: BONE[1], d: BONE[2], k: '#2a1c2c', t: '#5b4a68', T: '#3d3049' };
          if (i < 4) { const drop = i === 2 ? 5 : 9; stamp(RIBS, OX - 1, OY - 3, pal, 5, 10, i === 2 ? -15 : -40); part(() => stamp(SKULL, OX - 1, OY - 15 + drop, pal, 6, 10, -12 * i)); limb(OX - 9, OY - 6, OX - 4, OY - 1, 1.5, BONE); limb(OX + 5, OY - 1, OX + 11, OY - 5, 1.5, BONE); }
          else { stamp(RUSTY, OX - 1, OY + 1, { l: '#d8cfc4', d: '#8b7f7c', r: '#b05a30', g: '#5a3a24', G: '#8a5a30', h: '#3a2218' }, 1, 1, 12); stamp(BONES, OX, OY - (i === 4 ? 1 : 0), pal, 12, 10); }
          shadow(OX, OY, 12, 3.4); return;
        }
        if (kind === 'ogre' && i > 3) { // too round to lie down by turning: a hill of belly, head to the left, the club beside him
          const s = OGRE.map((q) => mix(q, '#3a3346', 0.16)), hide = ['#8c7a66', '#655546', '#463a31'], y = OY - (i === 4 ? 1 : 0);
          for (const q of [-4, 0]) part(() => { limb(OX + 9, y - 6 + q, OX + 17, y - 4 + q, 7, s.slice(1), 5.4); blob(OX + 19, y - 6 + q, 2.6, 4.6, s.slice(1)); for (const j of [-10, -8]) set(OX + 20, y + j + q, BONE[1]); });
          part(() => { blob(OX, y - 9, 12, 9, s); }); part(() => blob(OX + 9, y - 7, 5, 7, hide)); part(() => stamp(BRUTE, OX - 13, y - 8, { M: s[1], m: s[2], d: s[3], L: s[0], k: '#2a1418', y: '#5b3a3a', w: '#e6dcbc', W: '#fffbe8' }, 7, 6, -78));
          part(() => stamp(CLUB, OX + 1, OY + 2, { 1: WOOD[0], 2: WOOD[1], 3: WOOD[2], n: STEEL[1] }, 1, 4, 4)); part(() => { arm(OX - 6, y - 8, OX + 2, OY + 1, 2, 6.4, s, 5); blob(OX + 2, OY + 1, 3, 2.8, s); });
          shadow(OX, OY, 20, 5); return;
        }
        f.draw({ ...pose(f, 'down', 1), lean: 0, hx: 0, ...(kind === 'ogre' ? { hf: [-10, -9], wa: -60 } : kind === 'cleric' ? {} : { hf: [f === WHO ? 8 : 7, -9], hb: [-6, -7] }) }, c); late = [];
        const tall = { ogre: 28, goblin: 17 }[kind] || 24, a = i === 2 ? -45 : i === 3 ? -75 : -90, k = Math.min(1, (i - 1) / 3), bounce = i === 4 ? -1 : 0;
        topple(a, tall / 2 * k + (kind === 'ogre' ? 1 : 0), (kind === 'ogre' ? -11 : -8) * k + bounce);
        if (i > 3) buf = buf.map((q) => q && mix(q, '#3a3346', 0.22));
        shadow(OX, OY - 2, kind === 'ogre' ? 17 : 14, 5); return;
      }
      const p = pose(f, anim, i); f.draw(p, c); if (p.flash) buf = buf.map((q) => q && mix(q, '#ffffff', 0.78));
      shadow(OX, OY, (f.stand.wide || 9), f.stand.wide ? 4 : 3);
    });
  }

  // ---------------- keeping painted things, and putting them on screen ----------------
  const made = new Map(), big = new Map(); let bytes = 0;
  const once = (key, fn) => { let c = made.get(key); if (!c) made.set(key, c = fn()); return c; };
  function enlarged(img, k) {
    const all = img.big || (img.big = []); let c = all[k];
    if (c) { if (c.used !== tick) { c.used = tick; big.delete(c); big.set(c, true); } return c; }
    c = all[k] = canvas(img.width * k, img.height * k); const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, c.width, c.height);
    c.drop = () => { all[k] = null; c.width = c.height = 0; }; c.used = tick; big.set(c, true); bytes += c.width * c.height * 4;
    for (const old of big.keys()) { if (bytes <= KEEP || old === c) break; big.delete(old); bytes -= old.width * old.height * 4; old.drop(); }
    return c;
  }
  let tick = 0, calls = 0;
  // Draw img with its top left at (x, y); one art pixel is u wide. On whole screen pixels; both edges are rounded, so neighbors always touch.
  function blit(ctx, img, x, y, u, flip) {
    if (!(u > 0) || !isFinite(x + y + u)) return;
    if (++calls > 600) { calls = 0; tick++; }
    const m = ctx.getTransform(), s = m.a * u; let k = Math.ceil(s - 0.02); if (k < 1) k = 1;
    const fit = k <= 6 ? enlarged(img, k) : img, was = ctx.imageSmoothingEnabled, soft = k <= 6 && Math.abs(s - k) > 0.001; if (was !== soft) ctx.imageSmoothingEnabled = soft;
    if (m.b || m.c || m.a <= 0 || m.d <= 0) { ctx.save(); if (flip) { ctx.translate(2 * x + img.width * u, 0); ctx.scale(-1, 1); } ctx.drawImage(fit, x, y, img.width * u, img.height * u); ctx.restore(); if (was !== soft) ctx.imageSmoothingEnabled = was; return; }
    const x0 = Math.round(m.a * x + m.e), y0 = Math.round(m.d * y + m.f), x1 = Math.round(m.a * (x + img.width * u) + m.e), y1 = Math.round(m.d * (y + img.height * u) + m.f);
    if (x1 > 0 && y1 > 0 && x0 < ctx.canvas.width && y0 < ctx.canvas.height) {
      if (flip) { ctx.setTransform(-1, 0, 0, 1, x1, y0); ctx.drawImage(fit, 0, 0, x1 - x0, y1 - y0); ctx.setTransform(m); }
      else ctx.drawImage(fit, (x0 - m.e) / m.a, (y0 - m.f) / m.d, (x1 - x0) / m.a, (y1 - y0) / m.d); // a map has hundreds of tiles: leaving the transform alone is much cheaper
    }
    if (was !== soft) ctx.imageSmoothingEnabled = was;
  }

  // The first time somebody appears, paint the rest of their frames in small steps, so the first blow does not stutter.
  const met = new Set(), todo = [];
  const work = () => { const j = todo.shift(); if (j) j(); if (todo.length) setTimeout(work, 24); };
  const paintKey = (kind, a, i, hue) => once(`${kind}|${a}|${i}|${hue}`, () => frame(kind, a, i, hue || 0));
  function meet(kind, hue) { met.add(kind + hue); const idle = !todo.length; for (const a of ['walk', 'attack', 'hurt', 'down', 'idle']) for (let i = 0, n = FRAMES[a] || figure(kind).attack.length; i < n; i++) todo.push(() => paintKey(kind, a, i, hue)); if (idle) setTimeout(work, 60); }

  function token(ctx, kind, x, y, size, o) {
    o = o || {}; const f = figure(kind), anim = Object.hasOwn(FRAMES, o.anim) ? o.anim : 'idle', t = Math.max(0, +o.t || 0), n = anim === 'attack' ? f.attack.length + 1 : FRAMES[anim], loop = anim === 'idle' || anim === 'walk';
    let i = Math.floor(t / TIME[anim] * n + 1e-6), a = anim; i = loop ? i % n : Math.min(n - 1, i); if ((a === 'attack' && i >= f.attack.length)) { a = 'idle'; i = 0; }
    const hue = f === WHO || (window.S && S.MONSTERS && Object.hasOwn(S.MONSTERS, kind)) ? '' : hexOf(o.color), u = size / G, name = f === WHO ? '?' : kind, img = paintKey(name, a, i, hue), left = o.face === -1 || o.face < 0, al = ctx.globalAlpha;
    if (!met.has(name + hue)) meet(name, hue);
    if (o.dim) ctx.globalAlpha = al * (o.dim === true ? 0.45 : Math.max(0, Math.min(1, +o.dim || 0)));
    blit(ctx, img, x - (left ? W - SX - G : SX) * u, y - SY * u, u, left); ctx.globalAlpha = al;
  }

  // ---------------- tiles ----------------
  const THEMES = {
    crypt: { floor: ['#b9b0a2', '#aca394', '#9d9486', '#877e73'], cap: ['#5a5364', '#443e4e', '#393443'], brick: ['#8b8494', '#716a7c', '#5b5567', '#3c3747'] },
    sewer: { floor: ['#a9b2a3', '#9ba594', '#8c9686', '#747e71'], cap: ['#4c5a58', '#394745', '#303c3b'], brick: ['#7d8c86', '#65746f', '#515f5b', '#35403e'], water: true },
  };
  const hash = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const dotted = (v, n, fn) => { for (let i = 0; i < n; i++) fn(Math.floor(hash(v, i * 2) * 24), Math.floor(hash(v, i * 2 + 1) * 24), i); };
  function slabs(v, th) {
    const [hi, mid, lo, gap] = th.floor, cut = [[], [[12, 0, 12, 23]], [[0, 12, 23, 12]], [[0, 12, 23, 12], [12, 0, 12, 11]], [], [[0, 12, 23, 12], [12, 12, 12, 23]], [], []][v] || [];
    box(0, 0, 23, 23, mix(mid, v % 3 ? hi : lo, 0.12 * (v % 4)));
    dotted(v + 7, 16, (x, y, i) => { set(x, y, i % 2 ? mix(mid, lo, 0.5) : mix(mid, hi, 0.6)); });
    for (let i = 0; i < 24; i++) { set(i, 0, hi); set(0, i, hi); set(i, 23, gap); set(23, i, gap); }
    for (const [x0, y0, x1, y1] of cut) { box(x0, y0, x1, y1, mix(gap, lo, 0.65)); box(x0 + (x0 === x1 ? 1 : 0), y0 + (y0 === y1 ? 1 : 0), x1 + (x0 === x1 ? 1 : 0), y1 + (y0 === y1 ? 1 : 0), mix(hi, mid, 0.35)); }
    if (v === 6) { let x = 15, y = 5; for (let i = 0; i < 12; i++) { set(x, y, mix(gap, lo, 0.45)); if (i === 5) set(x + 1, y + 1, mix(gap, lo, 0.6)); const q = hash(i, 77); if (q < 0.7) y++; if (q > 0.45) x += i < 6 ? -1 : 1; } }
  }
  function wall(v, th, face) {
    const [hi, mid, lo] = th.cap, [b0, b1, b2, b3] = th.brick, top = face ? 7 : 23;
    box(0, 0, 23, 23, mid); dotted(v + 31, 22, (x, y, i) => set(x, y, i % 3 ? lo : mix(mid, hi, 0.4)));
    if (!face) return;
    box(0, top - 1, 23, top, hi); box(0, top + 1, 23, 23, b1);
    for (let r = 0; r < 3; r++) { const y = 9 + r * 5; box(0, y + 4, 23, y + 4, b3); box(0, y, 23, y, r ? b0 : mix(b0, b1, 0.5)); box(0, y + 3, 23, y + 3, b2); for (const x of r % 2 ? [5, 17] : [11, 23]) { box(x, y, x, y + 3, b3); } const d = Math.floor(hash(v, r + 5) * 4); if (d < 2) box(r % 2 ? 6 : 12, y + 1, r % 2 ? 16 : 22, y + 2, d ? mix(b1, b0, 0.35) : mix(b1, b2, 0.6)); }
    box(0, 8, 23, 8, b3); box(0, 23, 23, 23, '#231e2c'); box(0, 22, 23, 22, mix(b3, '#231e2c', 0.4));
  }
  function door(v, th, open, side) {
    const planks = (x0, y0, x1, y1) => { for (let x = x0; x <= x1; x++) box(x, y0, x, y1, WOOD[(x - x0) % 4 === 3 ? 3 : (x - x0) % 4 === 0 ? 0 : 1]); };
    if (side) { // in a wall that runs up and down: seen from above and in front
      slabs(0, th); const [hi, mid] = th.cap; box(7, 0, 16, 2, mid); box(7, 2, 16, 3, hi); box(7, 21, 16, 23, mid); box(7, 21, 16, 21, hi);
      if (open) { box(0, 4, 13, 8, INK); planks(0, 4, 12, 7); box(0, 5, 12, 5, GOLD[2]); set(1, 6, GOLD[0]); }
      else { box(8, 3, 15, 21, INK); box(9, 3, 14, 13, WOOD[1]); box(9, 3, 10, 13, WOOD[0]); box(9, 14, 14, 20, WOOD[2]); for (const y of [5, 10, 16]) box(9, y, 14, y, STEEL[3]); box(12, 12, 13, 14, GOLD[1]); }
      return;
    }
    wall(v, th, true); const [b0, b1, , b3] = th.brick;
    box(2, 2, 21, 23, b3); box(3, 2, 20, 23, b0); box(4, 3, 20, 23, b1); box(5, 4, 18, 23, INK); set(5, 4, b1); set(18, 4, b1);
    if (open) { // a dark way through, its two leaves folded to the sides, floor in front
      box(6, 5, 17, 23, '#2b2432'); box(6, 14, 17, 23, mix(th.floor[2], INK, 0.35)); box(6, 18, 17, 23, th.floor[2]);
      for (const [x, k] of [[5, 0], [16, 1]]) { box(x, 5, x + 2, 23, WOOD[2]); box(x + (k ? 0 : 2), 5, x + (k ? 0 : 2), 23, WOOD[0]); box(x, 9, x + 2, 9, STEEL[2]); box(x, 18, x + 2, 18, STEEL[2]); }
    } else { planks(6, 5, 17, 22); box(11, 5, 12, 22, WOOD[3]); for (const y of [8, 17]) { box(6, y, 17, y + 1, STEEL[3]); box(6, y, 17, y, STEEL[2]); for (const x of [7, 10, 13, 16]) set(x, y, STEEL[0]); } blob(9.5, 13, 1.6, 1.6, GOLD); blob(14.5, 13, 1.6, 1.6, GOLD); }
  }
  function rubble(v, th) {
    slabs(0, th); const r = [mix(th.floor[0], '#ffffff', 0.25), mix(th.floor[2], '#6a6470', 0.35), '#7a7280', '#544d5c'];
    dotted(v + 90, 14, (x, y) => { set(x, y, r[3]); set(x, y - 1, r[1]); });
    for (let i = 0; i < 7; i++) { const a = i * 2.4 + v, d = i ? 4 + (i % 3) * 2 : 0, w = 2.4 + hash(v, i + 3) * 2.6; part(() => { blob(12 + Math.cos(a) * d, 12 + Math.sin(a) * d * 0.9 + 1.2, w + 0.8, w * 0.8 + 0.4, ['#3e3846']); blob(12 + Math.cos(a) * d, 12 + Math.sin(a) * d * 0.9, w, w * 0.8, r); }, 0); }
  }
  function water(v, i) {
    box(0, 0, 23, 23, '#3f7f8e'); const T = Math.PI * 2 / 24, f = i / 4 * Math.PI * 2;
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { const q = Math.sin(x * T * 2 + Math.sin(y * T * 2 + f) * 1.4) + Math.sin(y * T * 3 + Math.sin(x * T + f)); if (q > 1.45) set(x, y, '#a5dde0'); else if (q > 1.05) set(x, y, '#5fa5ae'); else if (q < -1.1) set(x, y, '#336a7c'); }
  }
  const odd = () => { box(0, 0, 23, 23, '#3a2040'); for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (((x >> 2) + (y >> 2)) & 1) set(x, y, '#8a3a80'); stamp(['.ppp.', 'p...p', '...p.', '..p..', '.....', '..p..'], 10, 8, { p: '#ffffff' }, 0, 0, 0); };
  function tile(ctx, ch, x, y, size, o) {
    if (ch === ' ' || ch == null || ch === '') return;
    o = o || {}; const name = Object.hasOwn(THEMES, o.theme) ? o.theme : 'crypt', th = THEMES[name], v = Math.floor(hash(Math.floor(+o.seed || 0), 11) * 1e4) % 16, solid = o.below === '#' || o.below === ' ';
    let key, fn;
    if (ch === '.') { key = v; fn = () => slabs(v, th); }
    else if (ch === '#') { key = v % 4 + (solid ? 'c' : 'f'); fn = () => wall(v % 4, th, !solid); }
    else if (ch === '+') { key = (o.open ? 'o' : 's') + (o.below === '#'); fn = () => door(0, th, !!o.open, o.below === '#'); }
    else if (ch === '~') { const i = Math.floor(Math.max(0, +o.t || 0) * 3) % 4; if (th.water) { key = 'w' + i; fn = () => water(v, i); } else { key = v % 4; fn = () => rubble(v % 4, th); } }
    else { key = '?'; ch = '?'; fn = odd; }
    const kept = th.kept || (th.kept = {}), id = ch + key; blit(ctx, kept[id] || (kept[id] = paint(G, G, fn, false)), x, y, size / G);
  }

  // ---------------- props ----------------
  const FLAME = ['#fffbd0', '#ffd84a', '#ff9a2a', '#e8502a'];
  function flame(x, y, h, i) { for (let j = 0; j < h; j++) { const k = j / h, w = Math.sin((1 - k) ** 0.8 * Math.PI * 0.86 + 0.35) * h * 0.34, sway = Math.sin(j * 0.8 + i * 1.57) * k * h * 0.16; for (let q = -Math.round(w); q <= w; q++) { const r = Math.abs(q) / (w + 0.6) + k * 0.7; after(x + q + sway, y - j, FLAME[r < 0.42 ? 0 : r < 0.75 ? 1 : r < 1.1 ? 2 : 3], true); } } if (i & 1) after(x + (i > 1 ? 2 : -2), y - h - 1, FLAME[2]); }
  const CHEST = ['..1111111111111..', '.112222222222211.', '11233333333333211', '12322222222222321', '12322222222222321', '1gggggggGggggggg1', '14444444G44444441', '1g44444GyG44444g1', '12322222G22222321', '12322222222222321', '12322222222222321', '1ggggggggggggggg1', '.111111111111111.'];
  const PROP = {
    torch: { n: 4, glow: ['#ffb050', 1.7, -14], draw(i) { for (const q of [-4, 0, 4]) limb(OX, OY - 5, OX + q, OY, 1.6, STEEL.slice(1)); limb(OX, OY - 5, OX, OY - 14, 2.2, STEEL.slice(1)); part(() => { box(OX - 4, OY - 16, OX + 4, OY - 16, STEEL[1]); box(OX - 3, OY - 15, OX + 3, OY - 14, STEEL[2]); box(OX - 2, OY - 13, OX + 2, OY - 13, STEEL[3]); }); flame(OX, OY - 17, 11, i); shadow(OX, OY, 6, 2); } },
    chest: { draw() { stamp(CHEST, OX, OY, { 1: WOOD[3], 2: WOOD[1], 3: WOOD[0], 4: WOOD[2], g: GOLD[2], G: GOLD[1], y: INK }, 8, 12); shadow(OX, OY, 10, 3); } },
    barrel: { draw() { for (let y = -15; y <= 0; y++) { const w = Math.round(5 + Math.sin((y + 15) / 15 * Math.PI) * 1.8), hoop = y === -12 || y === -4; tube(OX - w, OX + w, OY + y, OY + y, hoop ? STEEL.slice(1) : WOOD); if (!hoop) for (const q of [-3, 1, 4]) set(OX + q, OY + y, WOOD[3]); } part(() => { blob(OX, OY - 15.5, 5.6, 2.4, [WOOD[2]]); blob(OX, OY - 15.5, 4.4, 1.5, [WOOD[0], WOOD[0], WOOD[1]]); }); shadow(OX + 1, OY, 8, 3); } },
    tomb: { draw() {
      const s = ['#e2dee6', '#bcb6c4', '#928b9e', '#6a6377']; box(OX - 10, OY - 6, OX + 10, OY + 1, s[2]); box(OX - 10, OY, OX + 10, OY + 1, s[3]); for (const q of [-8, -3, 3, 8]) box(OX + q, OY - 5, OX + q, OY - 1, s[3]);
      part(() => { box(OX - 11, OY - 21, OX + 11, OY - 7, s[1]); box(OX - 11, OY - 21, OX + 11, OY - 21, s[0]); box(OX - 11, OY - 21, OX - 11, OY - 7, s[0]); box(OX - 11, OY - 7, OX + 11, OY - 7, s[2]); box(OX - 9, OY - 19, OX + 9, OY - 9, mix(s[1], s[2], 0.5)); });
      part(() => { limb(OX - 7, OY - 14, OX + 7, OY - 14, 2.2, [s[0], s[0], s[1]]); limb(OX - 3, OY - 18, OX - 3, OY - 10, 2.2, [s[0], s[0], s[1]]); }, 0.4); for (const [x, y] of [[6, -20], [6, -19], [7, -18], [7, -17], [8, -16]]) set(OX + x, OY + y, s[3]); shadow(OX + 1, OY + 1, 13, 3); } },
    bones: { draw() { const b = BONE, bone = (x0, y0, x1, y1) => part(() => { limb(OX + x0, OY + y0, OX + x1, OY + y1, 1.8, b); blob(OX + x0, OY + y0, 1.7, 1.7, b); blob(OX + x1, OY + y1, 1.7, 1.7, b); }); bone(-9, -9, 5, 0); bone(-8, 0, 8, -6); part(() => stamp(SKULL, OX - 1, OY - 4, { W: b[0], w: b[1], d: b[2], k: '#2a1c2c', r: '#2a1c2c' }, 6, 10)); shadow(OX, OY - 1, 11, 4); } },
    pillar: { draw() { const s = ['#dcd7e0', '#b3adbc', '#8b8597', '#625c70']; tube(OX - 8, OX + 8, OY - 3, OY + 1, s); tube(OX - 6, OX + 6, OY - 30, OY - 4, s); for (const q of [-3, 0, 3]) box(OX + q, OY - 28, OX + q, OY - 5, mix(s[1], s[3], q === -3 ? 0.35 : 0.6)); part(() => { tube(OX - 8, OX + 8, OY - 34, OY - 30, s); box(OX - 8, OY - 35, OX + 8, OY - 34, s[0]); }); for (const [x, y] of [[3, -22], [4, -21], [4, -20], [5, -19]]) set(OX + x, OY + y, s[3]); shadow(OX + 1, OY + 1, 11, 3); } },
    rug: { flat: true, draw() { const r = ['#c24a52', '#93303e', '#661f30'], X = SX + 1, Y = SY + 3; box(X, Y, X + 21, Y + 17, r[1]); box(X + 1, Y + 1, X + 20, Y + 1, GOLD[2]); box(X + 1, Y + 16, X + 20, Y + 16, GOLD[2]); box(X + 1, Y + 1, X + 1, Y + 16, GOLD[2]); box(X + 20, Y + 1, X + 20, Y + 16, GOLD[2]); box(X + 3, Y + 3, X + 18, Y + 14, r[2]); for (let j = 0; j < 12; j++) for (let i = 0; i < 16; i++) { const d = Math.abs(i - 7.5) * 0.75 + Math.abs(j - 5.5); if (d < 6 && d > 4.4) set(X + 3 + i, Y + 3 + j, GOLD[1]); else if (d <= 4.4) set(X + 3 + i, Y + 3 + j, d < 1.8 ? GOLD[1] : r[0]); } for (let j = 0; j < 18; j += 2) { set(X - 1, Y + j, '#d9c08a'); set(X + 22, Y + j, '#d9c08a'); } } },
    candles: { n: 4, glow: ['#ffc060', 1.05, -8], draw(i) { blob(OX, OY, 8, 2.6, ['#f4ead0', '#dccfae', '#b5a684']); for (const [x, y, h, q] of [[-5, -1, 6, 1], [5, 0, 4, 2], [0, 0, 10, 0]]) { part(() => tube(OX + x - 1, OX + x + 1, OY + y - h, OY + y, ['#fffbe8', '#e9dcb8', '#bfae88'])); set(OX + x, OY + y - h - 1, INK); flame(OX + x, OY + y - h - 2, 5, (i + q) % 4); } shadow(OX, OY + 1, 9, 2.6); } },
  };
  const PROPS = Object.keys(PROP);
  const glow = (hex) => once('glow|' + hex, () => { const c = canvas(128, 128), g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, hex + '88'); q.addColorStop(0.4, hex + '3a'); q.addColorStop(1, hex + '00'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return c; });
  function prop(ctx, kind, x, y, size, t) {
    const d = Object.hasOwn(PROP, kind) ? PROP[kind] : null, u = size / G, T = Math.max(0, +t || 0); if (!(size > 0) || !isFinite(x + y)) return;
    if (!d) { blit(ctx, once('prop|?', () => paint(G, G, odd, false)), x + size * 0.2, y + size * 0.2, u * 0.6); return; }
    const off = Math.round(x / size * 7 + y / size * 3), i = d.n ? Math.floor(T * 9 + off) % d.n : 0; // neighbors do not flicker together
    if (d.glow) { const r = size * d.glow[1] * (1 + Math.sin(T * 11 + off) * 0.03 + Math.sin(T * 7.3 + off) * 0.03), cy = y + (20 + d.glow[2]) * u; ctx.drawImage(glow(d.glow[0]), x + size / 2 - r, cy - r, r * 2, r * 2); }
    blit(ctx, once(`prop|${kind}|${i}`, () => paint(W, H, () => d.draw(i), !d.flat)), x - SX * u, y - SY * u, u);
  }

  // ---------------- effects: painted live in art pixels, so they match the figures ----------------
  const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => 1 - (1 - clamp(v)) ** 3;
  function brush(ctx, x0, y0, u) { // art pixels, (0, 0) is the target's center
    const dot = (x, y, c, w = 1, h = 1) => { ctx.fillStyle = c; const a = Math.round(x) * u + x0, b = Math.round(y) * u + y0; ctx.fillRect(a, b, w * u + 0.4, h * u + 0.4); };
    const disc = (x, y, r, c) => { for (let j = -Math.floor(r); j <= r; j++) { const w = Math.floor(Math.sqrt(r * r - j * j)); dot(x - w, y + j, c, w * 2 + 1); } };
    const ring = (x, y, r, th, c, flat = 1, gap) => { const n = Math.max(8, Math.ceil(r * 7)); for (let i = 0; i < n; i++) { const a = i / n * 6.2832; if (!gap || gap(i, a)) dot(x + Math.cos(a) * r, y + Math.sin(a) * r * flat, c, th, th); } };
    const line = (xa, ya, xb, yb, c, w = 1) => { const n = Math.ceil(Math.max(Math.abs(xb - xa), Math.abs(yb - ya))) || 1; for (let i = 0; i <= n; i++) dot(xa + (xb - xa) * i / n - (w >> 1), ya + (yb - ya) * i / n - (w >> 1), c, w, w); };
    return { dot, disc, ring, line };
  }
  const spray = (b, n, p, far, cols, v, fall = 0, big = 2) => { for (let i = 0; i < n; i++) { const a = hash(v, i) * 6.2832, d = (0.4 + hash(v, i + 50) * 0.6) * far * ease(p), w = p < 0.45 ? big : p < 0.85 ? Math.max(1, big - 1) : 0; if (w) b.dot(Math.cos(a) * d, Math.sin(a) * d + fall * p * p, cols[Math.min(cols.length - 1, Math.floor(p * cols.length + i % 2 * 0.6))], w, w); } };
  const burst = (b, p, r, cols) => { if (p >= 1) return; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2, l = r * ease(p) * (i % 2 ? 0.62 : 1), s = Math.max(r * 0.3, r * ease(p * 1.5 - 0.5)); if (l > s) b.line(Math.cos(a) * s, Math.sin(a) * s, Math.cos(a) * l, Math.sin(a) * l, cols[i % cols.length], p < 0.5 ? 2 : 1); } };
  // An arc-shaped cut. side: where the blow comes from, in radians.
  function crescent(b, side, p, r, cols) { const head = ease(p * 1.7), tail = ease(p * 1.7 - 0.75), n = 46; for (let i = 0; i <= n; i++) { const k = i / n; if (k > head || k < tail) continue; const a = side - 2 + k * 3.6, w = Math.sin(k * Math.PI) * 5.5 * (1 - p * 0.5) + 0.6; for (let q = -1; q < w; q += 0.8) b.dot(Math.cos(a) * (r - q) + Math.cos(side) * -3, Math.sin(a) * (r - q) + Math.sin(side) * -3, cols[q < 1 ? 1 : q < w * 0.6 ? 0 : 2], 1.6, 1.6); } }
  const FX = {
    slash(b, p, dx, dy, side) { crescent(b, side, p, 13, ['#ffffff', '#ffd9a0', '#ff8a4a']); if (p > 0.22) spray(b, 12, (p - 0.22) / 0.78, 15, ['#ffffff', '#ffd06a', '#d8503a'], 3, 6); },
    stab(b, p, dx, dy, side) {
      const c = Math.cos(side), s = Math.sin(side), q = clamp(p / 0.3);
      if (p < 0.55) { const h = -16 + 20 * ease(q), t = -16 + 20 * ease((p - 0.18) / 0.37); b.line(c * t, s * t, c * h, s * h, '#bfe0ff', 3); b.line(c * t, s * t, c * (h + 2), s * (h + 2), '#ffffff', 1); }
      if (p > 0.22) { const k = (p - 0.22) / 0.78; burst(b, k * 1.5, 11, ['#ffffff', '#ffe08a']); spray(b, 9, k, 12, ['#ffffff', '#ff8a7a', '#b83244'], 9, 7); }
    },
    smash(b, p) {
      if (p < 0.2) { burst(b, p * 3, 15, ['#ffffff', '#fff3c0']); b.disc(0, 0, 3 + p * 14, '#ffffff'); return; } const k = (p - 0.2) / 0.8;
      burst(b, k * 1.7, 15, ['#fff3c0', '#ffb84a']); if (k < 0.9) b.ring(0, 7, 5 + 11 * ease(k), k < 0.5 ? 2 : 1, k < 0.5 ? '#f3e3c3' : '#b09a7c', 0.42);
      if (k < 0.8) for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; b.line(Math.cos(a) * 3, 7 + Math.sin(a) * 1.5, Math.cos(a) * 11, 7 + Math.sin(a) * 5, '#3a2f3c'); }
      for (let i = 0; i < 9; i++) { const x = (hash(4, i) - 0.5) * 30 * ease(k), y = 6 - Math.sin(clamp(k * 1.2) * Math.PI) * (6 + hash(5, i) * 12); if (k < 0.84) b.dot(x, y, i % 3 ? '#8b7c74' : '#d2c2ae', i % 2 + 1, i % 2 + 1); }
    },
    arrow(b, p, dx, dy, side) {
      const c = Math.cos(side), s = Math.sin(side), k = clamp(p / 0.5), L = 11, hx = -dx * (1 - k), hy = -dy * (1 - k) - Math.sin(k * Math.PI) * Math.min(6, Math.hypot(dx, dy) * 0.08);
      const at = (o, q, col, w = 1) => b.dot(hx + c * o - s * q, hy + s * o + c * q, col, w, w);
      if (p < 0.88) { if (k < 1) for (let i = 2; i < 12; i += 2) { at(-L - i, 0, i < 6 ? '#ffffff' : '#c8d6e6'); } for (let i = -L; i <= 0; i += 0.7) { at(i, 0, '#3a2416', 2); } for (let i = -L; i <= 0; i += 0.7) at(i, 0, '#c48a50'); for (let i = 0; i < 4; i++) { at(-L + i, 1.4, '#ff6a5a'); at(-L + i, -1.4, '#ffffff'); } for (let i = 0; i < 4; i += 0.7) for (let q = -(4 - i) / 2; q <= (4 - i) / 2; q += 0.7) at(i, q, '#eef6ff'); }
      if (p > 0.5) { const q = (p - 0.5) / 0.5; burst(b, q * 1.8, 9, ['#ffffff', '#ffe08a']); spray(b, 8, q, 11, ['#ffffff', '#ffc06a', '#c0483a'], 21, 6); }
    },
    fire(b, p, dx, dy) {
      const k = clamp(p / 0.42);
      if (k < 1) { for (let i = 9; i >= 0; i--) { const q = k - i * 0.035; if (q < 0) continue; b.disc(-dx * (1 - q) + Math.sin(i * 2 + p * 40) * i * 0.25, -dy * (1 - q) + Math.cos(i * 3 + p * 30) * i * 0.2, 4 - i * 0.36, i < 1 ? '#fff6b0' : i < 4 ? '#ffc23a' : i < 7 ? '#ff7a2a' : '#c8382a'); } b.disc(-dx * (1 - k), -dy * (1 - k), 2, '#ffffff'); return; }
      const q = (p - 0.42) / 0.58;
      for (let i = 0; i < 26; i++) { const a = hash(31, i) * 6.2832, d = 14 * ease(q * 1.3) * (0.3 + hash(32, i) * 0.7), r = (7 - i % 4) * (1 - q) ** 0.7 * (q < 0.12 ? 0.6 + q * 4 : 1), h = q + hash(33, i) * 0.25; if (r > 0.5) b.disc(Math.cos(a) * d, Math.sin(a) * d * 0.8 - q * 9, r, h > 0.92 ? '#5a4650' : h > 0.6 ? '#c8382a' : h > 0.34 ? '#ff7a2a' : '#ffc23a'); }
      if (q < 0.35) b.disc(0, 0, 7 * (1 - q * 2.4), '#fffbd8'); spray(b, 12, q, 19, ['#fff6b0', '#ffb03a', '#e04a2a'], 41, -5, 2);
    },
    frost(b, p, dx, dy) {
      const k = clamp(p / 0.3), d = Math.hypot(dx, dy) || 1, fade = p > 0.55;
      if (!fade) { const n = Math.min(900, Math.ceil(d / 1.6)); for (let i = 0; i <= n * k; i++) { const q = i / n, w = Math.sin(i * 0.55 - p * 50) * 2.2; b.dot(-dx * (1 - q) - dy / d * w, -dy * (1 - q) + dx / d * w, i % 2 ? '#7fd4ff' : '#4a9ae8', 2, 2); b.dot(-dx * (1 - q), -dy * (1 - q), '#ffffff', 2, 2); } }
      if (p < 0.24) return; const q = (p - 0.24) / 0.76, g = ease(q * 2.6), out = clamp((q - 0.72) / 0.28);
      if (!out) for (const [x, h, w] of [[-8, 8, 2], [8, 9, 2], [-4, 14, 3], [4, 13, 3], [0, 18, 4]]) { const H = Math.round(h * g); for (let j = 0; j < H; j++) { const r = Math.min(w, (H - j) * 0.55); for (let i = -Math.floor(r); i <= r; i++) b.dot(x + i + x * j * 0.03, 9 - j, i <= -r + 1 ? '#ffffff' : i < 1 ? '#b5ecff' : i < r - 0.9 ? '#6cc3f5' : '#2a66b4'); } }
      else spray(b, 22, out * 0.84, 17, ['#ffffff', '#b5ecff', '#6cc3f5'], 51, 8, 3);
      for (let i = 0; i < 8; i++) { const a = i * 0.785 + q * 1.5, r = 7 + 9 * ease(q); if (q < 0.9) b.dot(Math.cos(a) * r, Math.sin(a) * r * 0.8, '#eafaff'); }
    },
    magic(b, p, dx, dy) {
      const d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d;
      for (let m = 0; m < 3; m++) { const k = (p - m * 0.09) / 0.44, bow = (m - 1) * Math.min(16, 6 + d * 0.12) || 0; const at = (q) => { const w = Math.sin(q * Math.PI) * bow - (m === 1 ? Math.sin(q * 9) * 1.5 : 0); return [-dx * (1 - q) + nx * w, -dy * (1 - q) + ny * w]; };
        if (k > 0 && k < 1) { for (let i = 8; i >= 0; i--) { const q = k - i * 0.03; if (q > 0) { const [x, y] = at(q); b.disc(x, y, i < 2 ? 2 : i < 5 ? 1.2 : 0.5, i ? (i < 4 ? '#e08aff' : '#8a4ae8') : '#ffffff'); } } }
        if (k >= 1) { const q = (k - 1) * 0.95, ox = (m - 1) * 6, oy = m === 1 ? -5 : 4; if (q < 1) { const e = brush.last(ox, oy); burst(e, q * 1.4, 11, ['#ffffff', '#d58aff', '#8a5aff']); if (q < 0.75) e.ring(0, 0, 2 + 8 * ease(q), 1, '#b86aff'); spray(e, 6, q, 12, ['#ffffff', '#e2a6ff', '#7a4ae0'], 60 + m); } } }
    },
    holy(b, p) {
      const g = ease(p * 3.2), out = clamp((p - 0.55) / 0.35), w = Math.round(8 * (p < 0.12 ? p * 8 : 1) * (1 - out));
      if (w > 0) { const top = -52, end = top + (52 + 9) * g; for (let y = top; y < end; y += 2) { b.dot(-w, y, (y >> 1) % 2 ? '#ffd45a' : '#ffe48a', 2, 2); b.dot(w - 1, y, (y >> 1) % 2 ? '#ffd45a' : '#ffe48a', 2, 2); if (w > 2) b.dot(-w + 2, y, 'rgba(255,240,180,.6)', w * 2 - 3, 2); if (w > 5) b.dot(-w + 5, y, 'rgba(255,255,255,.65)', w * 2 - 9, 2); } }
      if (p > 0.2) { const q = (p - 0.2) / 0.8; if (q < 0.92) { b.ring(0, 8, 6 + 9 * ease(q), 2, '#ffd45a', 0.4); b.ring(0, 8, 3 + 7 * ease(q), 1, '#ffffff', 0.4); } for (let i = 0; i < 12; i++) { const x = (hash(71, i) - 0.5) * 26, y = 9 - q * (14 + hash(72, i) * 18); if (q < 0.95) { b.dot(x, y, i % 2 ? '#fff3bd' : '#ffc83a', 2, 2); } } if (q < 0.5) burst(b, q * 2, 16, ['#ffffff', '#ffd45a']); }
    },
    heal(b, p) {
      if (p < 0.8) b.ring(0, 9, 5 + 7 * ease(p * 1.6), 2, p < 0.4 ? '#c8ffd0' : '#4fd98a', 0.4);
      for (let s = 0; s < 2; s++) for (let i = 0; i < 9; i++) { const q = p * 1.35 - i * 0.03; if (q > 0 && q < 1) { const a = q * 9 + s * Math.PI; b.dot(Math.cos(a) * 9, 9 - q * 26 + Math.sin(a) * 3, i < 2 ? '#ffffff' : i < 5 ? '#a4ffbe' : '#3fc47a', i < 4 ? 2 : 1, i < 4 ? 2 : 1); } }
      for (const [x, d, r] of [[0, 0.12, 3], [-7, 0.28, 2], [7, 0.36, 2]]) { const q = (p - d) / 0.6; if (q > 0 && q < 1) { const y = 2 - q * 18, w = r > 2 ? 3 : 2, k = w === 3 ? 1 : 0; b.dot(x - r - 1, y - k - 1, '#1f6a48', r * 2 + 3, w + 2); b.dot(x - k - 1, y - r - 1, '#1f6a48', w + 2, r * 2 + 3); b.dot(x - r, y - k, '#d8ffe0', r * 2 + 1, w); b.dot(x - k, y - r, '#d8ffe0', w, r * 2 + 1); } }
    },
    guard(b, p) {
      const g = ease(p * 4), out = clamp((p - 0.72) / 0.28), shine = (p - 0.25) / 0.35 * 34 - 17;
      if (out < 1) for (let y = -11; y <= 12; y++) { const w = (y < 2 ? 9 : 9 * Math.sqrt(Math.max(0, 1 - ((y - 2) / 10.5) ** 2))) * g; if (w < 0.5) continue; for (let x = -Math.round(w); x <= w; x++) { const e = Math.abs(x) > w - 1.6 || y === -11 || y === 11 || y > 9; if (out && hash(x + 40, y + 40) < out) continue; if (!e && (x + y) % 2 && Math.abs(x + y * 0.5 - shine) > 3) continue; b.dot(x, y * g, Math.abs(x + y * 0.5 - shine) < 3 ? '#ffffff' : e ? '#d8f0ff' : Math.abs(x) < 1.5 || Math.abs(y + 2) < 1.5 ? '#ffffff' : '#5ab4ff'); } }
      if (p < 0.6) b.ring(0, 0, 11 + 7 * ease(p * 1.8), 1, '#a8dcff', 1, (i) => i % 3);
    },
    miss(b, p, dx, dy, side) {
      const c = Math.cos(side), s = Math.sin(side), k = ease(p * 1.5);
      if (p < 0.8) for (let l = 0; l < 4; l++) { const off = -12 + l * 4, h = -19 + 40 * ease(p * 1.7 - l * 0.08), t = -19 + 40 * ease(p * 1.7 - 0.5 - l * 0.08); for (let o = t; o < h - l * 2; o += 0.8) { const bow = off + Math.cos(o / 19 * 1.5) * -5 * (1 - l * 0.3); for (let w = 0; w < (l === 1 ? 3 : 2); w++) b.dot(c * o - s * (bow + w), s * o + c * (bow + w), w ? ['#cfd9e8', '#dfe8f4', '#aab6ca', '#8d99b0'][l] : '#ffffff', 1.4, 1.4); } }
      if (p > 0.15) { const q = (p - 0.15) / 0.85; for (let i = 0; i < 7; i++) { const r = (3.6 - i % 2) * (1 - q); if (r > 0.4) b.disc((i - 3) * 4 * (0.6 + q * 0.7), 10 - q * 5 - (i % 2) * 2, r, i % 2 ? '#f2eee6' : '#cfc8c0'); } }
    },
  };
  function fx(ctx, name, x0, y0, x1, y1, size, p) {
    if (!(size > 0) || !isFinite(x0 + y0 + x1 + y1) || !(p >= 0) || p >= 1) return;
    const u = size / G; ctx.save(); brush.last = (x, y) => brush(ctx, x1 + Math.round(x) * u, y1 + Math.round(y) * u, u);
    const b = brush(ctx, x1, y1, u), dx = (x1 - x0) / u, dy = (y1 - y0) / u, side = dx || dy ? Math.atan2(dy, dx) : 0;
    if (Object.hasOwn(FX, name)) FX[name](b, p, dx, dy, side);
    else { b.ring(0, 0, 4 + p * 8, 2, '#ff4fd8'); b.line(-3, -3, 3, 3, '#ff4fd8', 2); b.line(3, -3, -3, 3, '#ff4fd8', 2); }
    ctx.restore();
  }

  // ---------------- portraits ----------------
  // Busts on a 40 by 40 grid, looking right like the figures.
  const MUG = {
    fighter(c, C) {
      blob(17, 13, 15, 12, C); blob(7, 22, 6, 13, C.slice(1)); part(() => { blob(5, 40, 10, 9, STEEL); blob(36, 40, 9, 9, STEEL.slice(1)); }); part(() => { blob(21, 40, 11, 8, C); box(20, 34, 21, 39, GOLD[1]); box(18, 36, 23, 37, GOLD[1]); });
      part(() => { blob(22, 21, 12, 14, ['#ffffff', ...STEEL.slice(0, 3), '#65708a', STEEL[3]]); }); part(() => { for (let i = 0; i < 9; i++) limb(12 + i, 7 - Math.sin(i / 8 * 3) * 2, 13 + i * 1.6, 9 - Math.sin(i / 8 * 3) * 3, 3, C); }, 0.4);
      box(12, 18, 33, 18, GOLD[1]); box(13, 19, 33, 22, INK); box(24, 19, 26, 32, INK); box(12, 23, 22, 23, GOLD[2]); box(28, 23, 33, 23, GOLD[2]); box(23, 23, 23, 32, GOLD[1]); box(27, 23, 27, 32, GOLD[2]);
      for (const x of [18, 29]) { box(x, 20, x + 2, 20, '#fff6d0'); set(x + 1, 21, '#c9a25a'); } for (const [x, y] of [[14, 27], [17, 27], [20, 27], [15, 30], [18, 30], [30, 27], [30, 30]]) set(x, y, INK);
    },
    rogue(c, C) {
      blob(20, 42, 19, 11, C.slice(1)); limb(9, 3, 16, 9, 5, C, 10); part(() => blob(20, 19, 15, 17, C)); blob(23, 21, 11, 12, [mix(c.D, INK, 0.6)]);
      part(() => { blob(23, 21, 9, 10, ['#c08a68', '#a5714f', '#82533a', '#5d3a2c']); }, 0); blob(23, 13, 10, 4, [c.D]);
      for (const x of [17, 26]) { box(x, 19, x + 4, 21, '#fff6e0'); box(x + 2, 19, x + 3, 21, '#2f7a4c'); set(x + 3, 20, INK); box(x - 1, 18, x + 5, 18, INK); } box(16, 16, 21, 16, '#3a2420'); box(26, 16, 31, 16, '#3a2420');
      part(() => { for (let y = 24; y < 35; y++) for (let x = 12; x < 35; x++) if (((x - 23) / 10.5) ** 2 + ((y - 23) / 11) ** 2 < 1) set(x, y, (x + y * 2) % 9 < 1 ? '#231c2c' : x < 20 ? '#51465e' : '#3a3146'); });
      part(() => stamp(KNIFE, 28, 38, { l: '#ffffff', d: '#8fa0b6', g: GOLD[2], G: GOLD[1], h: '#3a2923' }, 1, 1, -62, 2.1));
    },
    wizard(c, C) {
      const robe = ['#7d6eb4', '#5a4c94', '#3d3268', '#2a2148'], hair = ['#ffffff', '#eef1f8', '#c9d0e0', '#98a2ba']; blob(20, 43, 19, 13, robe);
      part(() => blob(22, 20, 9, 10, ['#f6cba4', skin.f, skin.n, '#9a6446'])); part(() => { blob(12, 23, 3.4, 8, hair); blob(33, 22, 2, 6, hair.slice(1)); blob(22, 32, 9.5, 10, hair); limb(23, 26, 14, 29, 4, hair, 1.5); limb(25, 26, 32, 28, 4, hair, 1.5); }, 0.35); for (const x of [17, 21, 25]) limb(x, 31, x + 1, 38, 0.8, [hair[2], hair[2], hair[3]]);
      part(() => blob(25, 22, 2.6, 3, ['#ffd2ae', skin.f, skin.n])); for (const x of [17, 27]) { box(x, 19, x + 3, 20, '#ffffff'); box(x + 1, 19, x + 2, 20, '#2a5aa8'); } limb(15, 17, 21, 16.5, 2, hair); limb(26, 16.5, 32, 17, 2, hair);
      part(() => { for (let y = 1; y < 13; y++) { const k = (y - 1) / 12, m = 12 + k * 10, w = 2 + k * 9; for (let x = Math.round(m - w); x <= m + w; x++) { const q = (x - m) / w; set(x, y, C[q < -0.45 ? 0 : q < 0.25 ? 1 : q < 0.75 ? 2 : 3]); } } limb(12, 2, 7, 5, 3.4, C, 1.6); }); box(12, 11, 32, 13, GOLD[2]); box(12, 11, 32, 11, GOLD[1]); box(21, 10, 24, 14, GOLD[0]); box(22, 11, 23, 13, '#5ad0f0'); part(() => { blob(22, 15, 18, 2.6, C.slice(0, 3)); }); 
    },
    cleric(c, C) {
      const w = ['#fffdf2', '#e9e1cd', '#beb299', '#8c8070'], f = ['#dc9a70', '#bd7a50', '#96593a', '#6e3e2a'], hair = ['#6b4634', '#4a2f28', '#33201c', '#22140f'];
      for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) { const r = Math.hypot(x - 20, y - 18), ray = Math.abs(Math.sin(Math.atan2(y - 18, x - 20) * 6)) < 0.32; if (r > 14.2 && r < 16.8) set(x, y, GOLD[r < 15.4 ? 0 : 1]); else if (r > 16 && r < 19.6 && ray) set(x, y, GOLD[1]); }
      part(() => blob(20, 43, 18, 12, w)); part(() => { limb(11, 34, 14, 40, 5, C); limb(29, 34, 27, 40, 5, C); }); part(() => { blob(20, 18, 12.5, 13, hair); blob(10, 25, 4, 8, hair); blob(31, 25, 3.4, 8, hair.slice(1)); }); part(() => box(18, 28, 25, 34, f[2]), 0); part(() => blob(22, 21, 9, 10.5, f)); part(() => { blob(20, 11, 11, 4.6, hair); }, 0);
      box(11, 14, 32, 15, GOLD[1]); box(11, 14, 32, 14, GOLD[0]); part(() => blob(23, 14, 2, 2.4, C)); for (const x of [16, 25]) { box(x, 20, x + 4, 21, '#fff8ea'); box(x + 2, 20, x + 3, 21, '#4a2414'); box(x - 1, 19, x + 4, 19, INK); box(x, 17, x + 4, 17, hair[2]); } box(23, 21, 23, 25, f[2]); box(23, 25, 25, 25, f[2]); box(20, 28, 26, 28, '#7c3530'); box(21, 29, 25, 29, '#d08070');
      part(() => { limb(20, 34, 20, 39, 1.6, GOLD); limb(17, 36, 23, 36, 1.6, GOLD); }, 0.3);
    },
    goblin() {
      const g = ['#cdf07a', '#93cc48', '#639c34', '#3f7029', '#294c20']; blob(20, 44, 14, 10, ['#a5744a', '#7a4f31', '#573522']); 
      part(() => { limb(9, 20, 0, 11, 9, g, 1.5); limb(31, 20, 39, 11, 8, g.slice(1), 1.5); limb(9, 20, 2, 13, 4, ['#d98872', '#c9705a', '#96483e'], 1); limb(32, 20, 38, 13, 3.4, ['#c9705a', '#c9705a', '#96483e'], 1); }); part(() => { blob(20, 19, 13, 13, g); blob(21, 27, 10, 8, g); });
      for (const [x, r] of [[14, 3.6], [27, 3.4]]) { blob(x, 18, r, r - 0.4, ['#fffbc0', '#ffe95a', '#e0a82a']); box(x + 1, 17, x + 1, 20, INK); } limb(9, 13, 18, 16, 2.4, [g[3], g[3], g[4]]); limb(23, 16, 31, 13, 2.4, [g[3], g[3], g[4]]);
      box(12, 27, 30, 30, INK); for (let x = 12; x < 31; x += 3) { set(x, 27, '#fff6d8'); set(x + 1, 27, '#fff6d8'); set(x, 28, '#e6dcbc'); set(x + 1, 30, '#fff6d8'); } set(11, 26, INK); set(31, 26, INK); part(() => { limb(21, 18, 25, 24, 4, g, 7); }, 0.85); set(22, 26, INK); set(25, 26, INK); for (const [x, y] of [[13, 9], [15, 8], [28, 10]]) set(x, y, g[3]);
    },
    skeleton() {
      const b = ['#fffef4', '#f3ebd0', '#d6caa6', '#a99a7a', '#7a6b58'], red = ['#ffd0a0', '#ff5a3a', '#c02a2a']; part(() => { limb(20, 32, 20, 39, 4, b); for (const y of [35, 38]) { limb(20, y, 8, y + 2, 2, b); limb(20, y, 33, y + 2, 2, b.slice(1)); } }); part(() => blob(21, 29, 8, 7, b.slice(1))); part(() => blob(20, 16, 14, 13.5, b));
      for (const [x, r] of [[14, 4], [27, 3.8]]) { blob(x, 18, r, 4.2, ['#1c1220']); blob(x + 0.5, 18.5, 1.6, 1.6, red); } blob(21.5, 24, 1.8, 2.4, ['#1c1220']); box(14, 28, 29, 32, '#3a2a30'); for (let x = 14; x < 30; x += 3) { box(x, 27, x + 1, 29, b[0]); box(x, 31, x + 1, 33, b[1]); } for (const [x, y] of [[24, 4], [25, 5], [25, 6], [26, 7], [25, 8], [26, 9], [27, 9]]) set(x, y, b[4]);
    },
    ogre() {
      const s = ['#ffd0a4', '#e6a478', '#c4805a', '#9a5c47', '#6e3d38']; blob(3, 38, 13, 14, s); blob(37, 39, 12, 13, s.slice(1)); part(() => { blob(6, 19, 3, 4, s); blob(36, 19, 2.6, 4, s.slice(1)); }); part(() => { blob(21, 16, 14, 13, s); blob(21, 27, 15, 9.5, s); }); part(() => { limb(8, 14, 20, 16, 5, s); limb(22, 16, 34, 14, 5, s.slice(1)); }, 0.7);
      for (const x of [13, 25]) { box(x, 18, x + 5, 20, INK); box(x + 1, 18, x + 4, 19, '#ffd84a'); set(x + 3, 19, INK); set(x + 3, 18, INK); } part(() => { blob(22, 22, 4, 3, s); blob(19, 23, 1.8, 1.4, s); blob(25, 23, 1.8, 1.4, s); }); set(20, 24, INK); set(24, 24, INK); box(10, 28, 32, 30, INK); for (const x of [16, 20, 24]) box(x, 29, x + 1, 30, BONE[2]);
      part(() => { limb(11, 31, 10, 23, 4, BONE, 1.4); limb(31, 31, 32, 23, 4, BONE, 1.4); }); box(23, 34, 26, 34, s[3]); for (const [x, y] of [[29, 6], [28, 7], [28, 8], [27, 9], [26, 10]]) set(x, y, s[4]); part(() => { for (const [x, y] of [[36, 23], [35, 24], [38, 24], [35, 25], [38, 25], [36, 26], [37, 26]]) set(x, y, GOLD[1]); });
    },
  };
  function portrait(kind, px, color) {
    px = Math.max(1, Math.min(2000, +px || 96)); const n = Math.round(px * Math.min(3, window.devicePixelRatio || 1)), out = canvas(n, n), known = Object.hasOwn(MUG, kind), hero = window.S && S.CLASSES ? Object.hasOwn(S.CLASSES, kind) : true, hue = known && hero ? hexOf(color ?? { fighter: 0, rogue: 3, wizard: 1, cleric: 2 }[kind]) : '#7a6a8a';
    const img = once(`mug|${known ? kind : '?'}|${hue}`, () => {
      const c = cloth(hue), face = paint(40, 40, () => (known ? MUG[kind](c, [c.A, c.B, c.C, c.D]) : blob(20, 20, 14, 14, STEEL)));
      const a = mix(hue, '#191424', 0.62), b = '#191424', back = paint(40, 40, () => { for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) { const k = Math.hypot(x - 20, y - 15) / 27 + ((x + y) % 2 ? 0.06 : -0.06); set(x, y, k < 0.45 ? a : k < 0.75 ? mix(a, b, 0.4) : k < 0.95 ? mix(a, b, 0.7) : b); } }, false);
      back.getContext('2d').drawImage(face, 0, 0); if (!known) back.getContext('2d').drawImage(paint(40, 40, () => stamp(['.ppp.', 'p...p', '...p.', '..p..', '.....', '..p..'], 20, 20, { p: '#ff4fd8' }, 2, 3, 0, 3)), 0, 0);
      return back;
    });
    out.style.width = out.style.height = px + 'px'; blit(out.getContext('2d'), img, 0, 0, n / 40); return out;
  }

  return { token, tile, prop, fx, portrait, PROPS, TIME, THEMES: Object.keys(THEMES) };
})();
