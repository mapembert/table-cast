// Table Cast badges: small pixel art signs for what is going on with a creature. Drawn here in code, no image files. Global `BADGES`.
//
//   BADGES.draw(ctx, key, x, y, size, { t, n })      x, y: top left, size on the screen. t: seconds, some badges move. n: a number in the corner, or the number itself for 'hit', 'heal' and 'extra'
//   BADGES.around(ctx, list, x, y, size, squares, t, { words, out, speed, once })   badges circle a creature against the way most rings turn. The same ones are at three places, like the tips of a triangle,
//       so everybody around a table sees them. (x, y, size: its square, as in RINGS.draw.) Up to three; with more, the third is a +number. An item is a key or [key, n].
//       once: only one group, at the upper right, for the screen of one person.
//       words: the effect in small letters under each badge (above it in the upper half on a wall, so the creature stays free). When they need more room, the badges stand at two places or one instead of three. least: the smallest letters.
//       out: their feet point outward, so whoever sits on that side reads them upright (a table). Left out, all stand upright (a TV on the wall). speed: 1 is once around in 39 seconds
//   BADGES.LIST   { key: { name, group, about, plate, draw } }
//
// 32 art pixels to a badge, 0, 0 in the middle. The plate says what kind it is, by shape as well as color: red eight sides is bad for you, green round is good for you,
// gold square is a state or a sign, steel six sides is a kind of damage. Light edges come by themselves: every shape gets a bright top left and a dark bottom right.
window.BADGES = (() => {
  'use strict';
  const N = 32, FPS = 8, LIST = {}, W = '#f6f2e4', G = '#ffcf4d', R = '#ff6656', B = '#69b4ff', E = '#66d98a', P = '#bd8cff', K = '#17111c', S = '#b6c3d2', O = '#ff9436', T = '#b07a45', Y = '#7f889c', I = '#ff94b8', L = '#e8c39a', C = '#9fe8ff';
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), memo = new Map();
  const mix = (a, b, k) => { const id = a + b + k; let v = memo.get(id); if (!v) { const q = rgb(b); memo.set(id, v = '#' + rgb(a).map((n, i) => Math.round(n + (q[i] - n) * k).toString(16).padStart(2, '0')).join('')); } return v; };
  const PLATES = {
    bad: { rim: '#e0503f', in: '#43151f', far: (x, y) => Math.max(Math.abs(x), Math.abs(y), (Math.abs(x) + Math.abs(y)) * 0.74) },
    good: { rim: '#3fc492', in: '#0f3532', far: (x, y) => Math.hypot(x, y) },
    sign: { rim: '#e2a93a', in: '#2a2444', far: (x, y) => Math.max(Math.abs(x), Math.abs(y), (Math.abs(x) + Math.abs(y)) * 0.6) },
    kind: { rim: '#93a2b8', in: '#1f2634', far: (x, y) => Math.max(Math.abs(y) * 1.02, Math.abs(x) * 0.87 + Math.abs(y) * 0.5) },
  };
  const DIGITS = { 0: '0e11111111110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202', 5: '1f101e0101110e', 6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c', '+': '0004041f040400', '-': '0000001f000000' };

  function pen() {
    const px = new Array(N * N).fill(null), p = {
      px, put(x, y, c) { if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = c; },
      each(c, inside) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (inside(x - 15.5, y - 15.5)) px[y * N + x] = c; },
      d: (x, y, r, c) => p.each(c, (a, b) => Math.hypot(a - x, b - y) <= r), // disc
      e: (x, y, rx, ry, c) => p.each(c, (a, b) => ((a - x) / rx) ** 2 + ((b - y) / ry) ** 2 <= 1), // oval
      o(x, y, r, w, c, from = 0, to = 360) { p.each(c, (a, b) => { const h = Math.hypot(a - x, b - y); if (Math.abs(h - r) > w / 2) return false; const an = (Math.atan2(b - y, a - x) * 180 / Math.PI - from) % 360; return (an + 360) % 360 <= to - from; }); }, // part of a ring, in degrees, clockwise from the right
      l(c, w, ...q) { for (let i = 0; i + 3 < q.length; i += 2) { const [x0, y0, x1, y1] = q.slice(i), dx = x1 - x0, dy = y1 - y0, m = dx * dx + dy * dy || 1; p.each(c, (a, b) => { const k = Math.max(0, Math.min(1, ((a - x0) * dx + (b - y0) * dy) / m)); return Math.hypot(a - x0 - k * dx, b - y0 - k * dy) <= w / 2; }); } }, // line through points
      f(c, ...q) { p.each(c, (a, b) => { let in_ = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > b) !== (q[j + 1] > b) && a < (q[j] - q[i]) * (b - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) in_ = !in_; return in_; }); }, // filled corners
      star(x, y, r, c, k = 5, turn = -90, thin = 0.42) { const q = []; for (let i = 0; i < k * 2; i++) { const a = (turn + i * 180 / k) * Math.PI / 180, h = i % 2 ? r * thin : r; q.push(x + Math.cos(a) * h, y + Math.sin(a) * h); } p.f(c, ...q); },
      heart(x, y, r, c) { p.d(x - r * 0.5, y - r * 0.3, r * 0.56, c); p.d(x + r * 0.5, y - r * 0.3, r * 0.56, c); p.f(c, x - r * 1.02, y, x + r * 1.02, y, x, y + r); },
      drop(x, y, r, c) { p.d(x, y + r * 0.3, r * 0.7, c); p.f(c, x - r * 0.66, y + r * 0.1, x + r * 0.66, y + r * 0.1, x, y - r * 1.1); },
      skull(x, y, r, c, eye = K) { p.e(x, y - r * 0.15, r, r * 0.85, c); p.f(c, x - r * 0.55, y, x + r * 0.55, y, x + r * 0.5, y + r, x - r * 0.5, y + r); p.d(x - r * 0.42, y, r * 0.27, eye); p.d(x + r * 0.42, y, r * 0.27, eye); p.l(K, 1, x - r * 0.18, y + r * 0.7, x - r * 0.18, y + r); p.l(K, 1, x + r * 0.2, y + r * 0.7, x + r * 0.2, y + r); },
      man(x, y, c) { p.d(x, y - 5.5, 3, c); p.f(c, x - 4, y - 2, x + 4, y - 2, x + 3, y + 4, x + 3, y + 9, x + 0.6, y + 9, x, y + 5, x - 0.6, y + 9, x - 3, y + 9, x - 3, y + 4); },
      flame(c0, c1, c2, t) { const s = Math.sin(t * 9) * 1.2; p.f(c0, -7, 3, -6, -3, -3, -1, s - 1, -11, 3, -5, 5, -6 + s, 7, 2, 5, 8, 0, 10, -5, 8); p.f(c1, -4, 4, -2, 0, s * 0.6, -5, 3, 0, 4, 4, 2, 8, -2, 8); p.e(0, 6, 2, 3, c2); },
      flake(c) { for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3 + Math.PI / 6, x = Math.cos(a), y = Math.sin(a); p.l(c, 2, -x * 9, -y * 9, x * 9, y * 9); for (const s of [-1, 1]) for (const g of [-0.75, 0.75]) p.l(c, 1.2, s * x * 5.5, s * y * 5.5, s * (x * 5.5 + Math.cos(a + g) * 3.6), s * (y * 5.5 + Math.sin(a + g) * 3.6)); } },
      no: () => p.l(R, 3, -8, 8, 8, -8), // crossed out
      num(str, x, y, c, big = 1) { str = String(str); let at = x - (str.length * 6 - 1) * big / 2; for (const ch of str) { const g = DIGITS[ch]; if (g) for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (parseInt(g.slice(r * 2, r * 2 + 2), 16) >> (4 - q) & 1) for (let i = 0; i < big; i++) for (let j = 0; j < big; j++) p.put(Math.round(at + q * big + i + 15.5), Math.round(y - 3.5 * big + r * big + j + 16), c); at += 6 * big; } },
    };
    return p;
  }

  const add = (group, plate, list) => { for (const [key, name, about, draw] of list) LIST[key] = { name, about, group, plate, draw }; };
  add('Conditions', 'bad', [
    ['blinded', 'Blinded', 'Cannot see', (p) => { p.f(W, -10, 0, -5, -5, 0, -6.5, 5, -5, 10, 0, 5, 5, 0, 6.5, -5, 5); p.d(0, 0, 4, B); p.d(0, 0, 1.8, K); p.no(); }],
    ['charmed', 'Charmed', 'Will not attack the charmer', (p, t) => { p.heart(0, 0, 9 + 0.6 * Math.sin(t * 4), I); p.l(W, 2, -5, -4, -4, -5); }],
    ['deafened', 'Deafened', 'Cannot hear', (p) => { p.e(0, -2, 6.5, 7.5, L); p.f(L, -3, 2, 4, 3, 1, 9, -3, 8); p.o(0, -2, 3.6, 1.8, '#8a5a3a', 170, 400); p.l('#8a5a3a', 1.6, 2, 0, 0, 4); p.no(); }],
    ['exhausted', 'Exhausted', 'Worn out, with its level', (p) => { p.d(-1, 0, 8.5, G); p.l(K, 1.6, -6, -1, -3, 0); p.l(K, 1.6, 1, 0, 4, -1); p.e(-1, 5, 3, 1.8, K); p.drop(7, -4, 3.6, B); }],
    ['frightened', 'Frightened', 'Afraid of what it sees', (p) => { p.e(0, 0, 7, 9.5, '#d9e6ff'); p.e(-3, -3, 1.8, 2.6, K); p.e(3, -3, 1.8, 2.6, K); p.e(0, 4.5, 2.2, 3.4, K); p.d(-7.5, 3, 2.4, L); p.d(7.5, 3, 2.4, L); }],
    ['grappled', 'Grappled', 'Held tight, cannot move', (p) => { p.f(T, -10, 6, -10, -1, -4, -1, -4, 6); p.f(L, -5, 7, -6, -3, 6, -5, 8, 3, 3, 8); for (let i = 0; i < 4; i++) p.l(i % 2 ? '#f0cfa8' : L, 3.4, -2 + i * 3, -7, -2 + i * 3.1, 0); p.l('#f0cfa8', 3, -3, 4, 5, 3); }],
    ['incapacitated', 'Incapacitated', 'No actions at all', (p) => { p.l(T, 2.4, -9, 9, -6, 6); p.l(G, 2.4, -9, 3, -3, 9); p.f(S, -6, 4, 0, -3, 1, 0, 3, 0, -4, 6); p.f(S, 3, -4, 9, -10, 10, -6, 6, -2, 5, -4); }],
    ['invisible', 'Invisible', 'Nobody can see it', (p, t) => { const m = pen(); m.d(0, -5.5, 4.2, C); m.f(C, -6, -1.5, 6, -1.5, 5, 4, 4.5, 10, -4.5, 10, -5, 4); const has = (x, y) => m.px[y * N + x], k = Math.floor(t * 4); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (has(x, y) && !(has(x - 1, y) && has(x + 1, y) && has(x, y - 1) && has(x, y + 1)) && (x + y + k) % 6 < 4) p.put(x, y, W); else if (has(x, y)) p.put(x, y, (x + y) % 2 ? '#4a7f9c' : '#5d9dbd'); }],
    ['paralyzed', 'Paralyzed', 'Cannot move or act', (p, t) => { p.man(0, 0, Y); const b = Math.floor(t * 4) % 2 ? G : W; p.f(b, -7, -9, -4, -9, -6, -3, -4, -3, -10, 6, -8, -1, -10, -1); p.f(b, 8, -9, 5, -9, 6, -3, 4, -3, 9, 6, 9, -1, 11, -1); }],
    ['petrified', 'Petrified', 'Turned to stone', (p) => { p.f('#9aa0aa', -8, -7, -3, -10, 6, -9, 9, -2, 7, 8, -5, 9, -9, 3); p.l(K, 1.4, -5, -3, -2, -2); p.l(K, 1.4, 2, -2, 5, -3); p.l(K, 1.4, -3, 4, 3, 4); p.l('#565d6a', 1.4, 3, -9, 1, -5, 4, -2, 2, 2, 5, 7); }],
    ['poisoned', 'Poisoned', 'Sick from poison', (p, t) => { p.f(W, -2.5, -10, 2.5, -10, 2.5, -3, -2.5, -3); p.l(T, 3, -2, -10, 2, -10); p.d(0, 3, 7.5, W); p.d(0, 3, 6, E); p.f('#d9f5e2', -5.5, -3, 5.5, -3, 6, 0, -6, 0); p.skull(0, 4, 3.6, W); p.d(3, 0 - Math.floor(t * 3) % 3, 1, W); }],
    ['prone', 'Prone', 'Lying on the ground', (p) => { p.l('#7a5a44', 2, -8, 9, 8, 9); p.l(T, 3, 3, 5.5, 10, 6); p.f(B, -4, 2, 4, 3.4, 4, 7.6, -4, 7.6); p.l(L, 2.2, -3, 6.6, -10.5, 6.8); p.d(-6.5, 2, 3.4, L); p.f('#6b4426', -10, 2, -9.4, -1.6, -5, -2, -3, 0.6, -6, 0); p.l(G, 2.6, -5, -9, 1, -5, 7, -9); }],
    ['restrained', 'Restrained', 'Tied up', (p) => { for (const [x, y] of [[-6, -6], [0, 0], [6, 6]]) p.o(x, y, 3.6, 2.4, S); p.l(Y, 2.4, -4, -4, -2, -2); p.l(Y, 2.4, 2, 2, 4, 4); }],
    ['stunned', 'Stunned', 'Seeing stars', (p, t) => { p.d(0, 4, 6, L); p.l(K, 1.4, -4, 2, -2, 5); p.l(K, 1.4, -2, 2, -4, 5); p.l(K, 1.4, 2, 2, 4, 5); p.l(K, 1.4, 4, 2, 2, 5); for (let i = 0; i < 3; i++) { const a = t * 2.5 + i * 2.1; p.star(Math.cos(a) * 8, -6 + Math.sin(a) * 2.6, 3.6, G); } }],
    ['unconscious', 'Unconscious', 'Out cold', (p) => { p.d(0, 0, 9.5, L); for (const x of [-4.5, 4.5]) { p.l(K, 1.5, x - 2.4, -4.4, x + 2.4, 0.4); p.l(K, 1.5, x + 2.4, -4.4, x - 2.4, 0.4); } p.l(K, 1.6, -4, 5, 4, 5); p.e(2.4, 7, 1.7, 2.4, I); }],
  ]);
  add('Bad for you', 'bad', [
    ['burning', 'Burning', 'On fire, hurts every turn', (p, t) => p.flame(R, O, G, t)],
    ['bleeding', 'Bleeding', 'Losing blood', (p, t) => { p.drop(-2, -1, 8, R); p.d(-4, 2, 1.5, '#ffc4bb'); p.drop(7, 4 + Math.floor(t * 4) % 3, 3.2, R); }],
    ['frozen', 'Chilled', 'Slowed by cold', (p) => p.flake(C)],
    ['slowed', 'Slowed', 'Moves less far', (p, t) => { const s = Math.floor(t * 2) % 2; p.f(L, -9, 8, 9 + s, 8, 10 + s, 1, 7 + s, 1, 6, 5, -6, 5); p.l(L, 1.2, 8 + s, 2, 7 + s, -3); p.l(L, 1.2, 10 + s, 2, 10 + s, -3); p.d(-1, 0, 6.8, O); p.o(-1, 0, 4, 1.6, '#8c4a14', 0, 270); p.d(-1, 0, 1.3, '#8c4a14'); }],
    ['cursed', 'Cursed', 'Under a curse', (p) => { p.f(P, -8, -10, -7, -3, 0, -6, 7, -3, 8, -10, 11, -2, 6, 3, -6, 3, -11, -2); p.skull(0, 1, 7, '#e6d6ff', '#7a2fd0'); }],
    ['weakened', 'Weakened', 'Hits less well', (p) => { p.f(S, -8, -5, -5.5, -10, -3, -5, -3, 3, -8, 3); p.l(G, 2.4, -9.5, 4, -1.5, 4); p.l(T, 2.6, -5.5, 5, -5.5, 9); p.f(R, 3, -8, 8, -8, 8, 0, 11, 0, 5.5, 8, 0, 0, 3, 0); }],
    ['silenced', 'Silenced', 'Cannot speak or cast with words', (p) => { p.e(0, -2, 9.5, 7, W); p.f(W, -6, 2, 0, 3, -6, 10); p.no(); }],
    ['exposed', 'Exposed', 'Easier to hit', (p, t) => { p.o(0, 0, 8.5, 1.8, G); p.o(0, 0, 4.5, 1.8, G); p.d(0, 0, 1.8 + (Math.floor(t * 3) % 2) * 0.8, R); }],
    ['surprised', 'Surprised', 'Caught off guard', (p) => { p.f(G, -3.2, -10, 3.2, -10, 1.8, 3, -1.8, 3); p.d(0, 7.5, 2.8, G); }],
    ['dying', 'Dying', 'At 0 hit points', (p, t) => { p.heart(0, 0, 9.5, '#a8283a'); const k = Math.floor(t * 6) % 12 - 6; p.l(W, 1.6, -10, 0, -4, 0, -2, -5, 1, 5, 3, 0, 10, 0); p.d(k * 1.6, 0, 1.4, G); }],
    ['dead', 'Dead', 'Gone, for now', (p) => p.skull(0, -1, 9, W)],
  ]);
  add('Good for you', 'good', [
    ['blessed', 'Blessed', 'Luck from above', (p, t) => { p.star(0, 0, 10.5, G, 8, -90 + (Math.floor(t * 2) % 2) * 22.5, 0.6); p.d(0, 0, 4.6, W); }],
    ['shielded', 'Shielded', 'Harder to hit', (p) => { p.f(S, -8, -9, 8, -9, 8, 1, 0, 10, -8, 1); p.f(B, -5.5, -6.5, 5.5, -6.5, 5.5, 0, 0, 6.5, -5.5, 0); p.star(0, -1.5, 4.4, W); }],
    ['dodging', 'Dodging', 'Ready to jump aside', (p, t) => { p.man(3, 0, W); const s = Math.floor(t * 3) % 2; p.o(1, 0, 9, 2.2, E, 130, 230); p.f(E, -8 - s, -9, -1 - s, -8, -5 - s, -3); }],
    ['hasted', 'Hasted', 'Faster than normal', (p) => { p.f(T, -3, -9, 4, -9, 4, 2, 10, 5, 10, 9, -4, 9); p.l('#5f3b22', 2, -4, 9, 10, 9); p.f(W, -2, -4, -11, -8, -9, -4, -11, -3, -8, -1, -9, 1, -2, 1); }],
    ['helped', 'Helped', 'A friend gives a hand', (p) => { p.d(-5, -4, 3, W); p.f(W, -9, 0, -1, 0, -2, 9, -8, 9); p.d(5, -4, 3, G); p.f(G, 1, 0, 9, 0, 8, 9, 2, 9); p.l(L, 2.4, -3, 3, 3, 3); }],
    ['inspired', 'Inspired', 'An extra die to use', (p, t) => { const s = Math.floor(t * 3) % 2; p.d(-5, 6 - s, 3.4, G); p.d(5, 4 - s, 3.4, G); p.l(G, 2, -2.6, 6 - s, -2.6, -7 - s); p.l(G, 2, 7.4, 4 - s, 7.4, -9 - s); p.l(G, 3.4, -2.4, -7 - s, 7.2, -9 - s); }],
    ['raging', 'Raging', 'Hits harder, hurts less', (p) => { p.d(0, 0, 9, R); p.l(K, 2.2, -7, -5, -2, -2); p.l(K, 2.2, 7, -5, 2, -2); p.d(-4, 0, 1.4, G); p.d(4, 0, 1.4, G); p.f(W, -5, 3.5, 5, 3.5, 5, 7, -5, 7); for (const x of [-2.5, 0, 2.5]) p.l(K, 0.9, x, 4, x, 7); }],
    ['healing', 'Healing', 'Gets hit points every turn', (p, t) => { p.heart(0, 0, 9.5, R); const s = 1.4 + (Math.floor(t * 3) % 2) * 0.4; p.f(W, -s, -5, s, -5, s, 5, -s, 5); p.f(W, -5, -s, 5, -s, 5, s, -5, s); }],
    ['stable', 'Stable', 'Down, but safe', (p) => { p.heart(0, 0, 9.5, R); p.l(L, 5, -7, 5, 7, -5); p.l(W, 3.2, -2, 1.5, 2, -1.5); }],
    ['resist', 'Resistant', 'Takes half the damage', (p) => { p.f(Y, -8, -9, 0, -9, 0, 10, -8, 1); p.f(S, 0, -9, 8, -9, 8, 1, 0, 10); p.l(K, 1, 0, -9, 0, 9); p.l(W, 1.6, 2.5, -3, 5.5, -3); p.l(W, 1.6, -5.5, -3, -2.5, -3); }],
    ['lucky', 'Lucky', 'May roll again', (p) => { for (const [x, y] of [[-4, -5], [4, -5], [-4, 2], [4, 2]]) p.d(x, y, 4, E); p.d(0, -1.5, 2, '#2f8f55'); p.l('#2f8f55', 2, 0, 1, 2, 9); }],
    ['strong', 'Strong', 'More power in every blow', (p) => { p.l(W, 2.4, -10.5, 0, 10.5, 0); for (const k of [-1, 1]) { p.f(S, k * 3.5, -7.5, k * 6.5, -7.5, k * 6.5, 7.5, k * 3.5, 7.5); p.f(O, k * 6.8, -5, k * 9.2, -5, k * 9.2, 5, k * 6.8, 5); } }],
  ]);
  add('What it is doing', 'sign', [
    ['sneaking', 'Sneaking', 'Hidden, moves quietly', (p, t) => { p.f('#6b4fa8', 0, -11, 7, -5, 9, 9, -9, 9, -7, -5); p.e(0, 0, 5, 6, K); if (t % 4 > 0.25) { p.e(-2.2, -0.5, 1.4, 1.1, G); p.e(2.2, -0.5, 1.4, 1.1, G); } }],
    ['focused', 'Concentrating', 'Keeps a spell going', (p, t) => { p.o(0, 0, 9, 1.8, P); p.o(0, 0, 5.6, 1.4, C, 0, 250); const a = t * 2; p.d(Math.cos(a) * 9, Math.sin(a) * 9, 2.2, W); p.star(0, 0, 4.4, W, 4, -90, 0.4); }],
    ['waiting', 'Holding', 'Waits to act later', (p, t) => { p.f(C, -6, -8, 6, -8, 1, 0, 6, 8, -6, 8, -1, 0); const k = Math.floor(t * 2) % 4; p.f(G, -4.5 + k * 0.7, -5 + k, 4.5 - k * 0.7, -5 + k, 0, 0); p.f(G, -5, 8, 5, 8, 2, 6 - k, -2, 6 - k); p.l(T, 2.6, -7, -9, 7, -9); p.l(T, 2.6, -7, 9, 7, 9); }],
    ['flying', 'Flying', 'Up in the air', (p, t) => { const s = Math.floor(t * 4) % 2 ? 3 : 0; for (const k of [-1, 1]) { p.f(W, k, 2, k * 4, -5 + s, k * 11, -8 + s, k * 10, -3 + s, k * 9, 1, k * 6, 3, k * 3, 6); p.l(S, 1.2, k * 4, 0, k * 9, -3 + s); } p.e(0, 2, 2, 5, G); }],
    ['swimming', 'Swimming', 'In the water', (p, t) => { p.d(2, -5, 3.6, L); p.l(L, 2.6, -1, 0, -7, -3); for (let j = 0; j < 3; j++) p.each(j % 2 ? C : B, (x, y) => Math.abs(x) < 10.5 && Math.abs(y - 1.5 - j * 3.4 - Math.sin(x * 0.7 + Math.floor(t * 4) + j * 2) * 1.2) < 1.3); }],
    ['climbing', 'Climbing', 'On a wall or a rope', (p) => { for (const x of [-6, 6]) p.l(T, 2.4, x, -10, x, 10); for (const y of [-7, -1, 5]) p.l('#d9a566', 2.2, -6, y, 6, y); }],
    ['changed', 'Shape changed', 'Now a beast', (p) => { p.e(0, 4, 5.6, 4.8, T); for (const [x, y] of [[-7.4, -1], [-2.8, -5.6], [2.8, -5.6], [7.4, -1]]) { p.e(x, y, 2.2, 3, T); p.d(x, y - 3.6, 1, W); } }],
    ['torch', 'Carries light', 'Lights up the dark', (p, t) => { p.l(T, 3, 0, 10, 0, 1); p.d(0, -4, 5, O); const s = Math.floor(t * 6) % 2; p.f(O, -4, -5, 0 + s, -11, 4, -5); p.d(0, -3, 2.8, G); }],
    ['big', 'Enlarged', 'Bigger than normal', (p) => { p.f(E, -10, -10, -3, -10, -10, -3); p.f(E, 10, 10, 3, 10, 10, 3); p.l(E, 2.6, -7, -7, 7, 7); p.man(0, 0, W); }],
    ['small', 'Reduced', 'Smaller than normal', (p) => { p.l(O, 2.4, -10, -10, -5, -5); p.f(O, -3, -9, -3, -3, -9, -3); p.l(O, 2.4, 10, 10, 5, 5); p.f(O, 3, 9, 3, 3, 9, 3); p.d(4, -5, 2, W); p.d(-4, 5, 2, W); }],
    ['ready', 'Ready', 'The plan is made', (p) => p.l(E, 4, -8, 1, -3, 6, 8, -6)],
    ['talk', 'Wants to talk', 'Has something to say', (p, t) => { p.e(0, -2, 9.5, 7, W); p.f(W, -6, 2, 0, 3, -6, 10); const k = Math.floor(t * 3) % 4; for (let i = 0; i < 3; i++) p.d(-4.5 + i * 4.5, -2, i < k ? 1.7 : 1.1, i < k ? K : Y); }],
  ]);
  add('Bad for you', 'bad', [
    ['marked', 'Marked', 'Somebody is after this one', (p) => { p.o(0, 0, 7, 2, R); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.l(R, 2, x * 5, y * 5, x * 10.5, y * 10.5); p.d(0, 0, 1.4, W); }],
  ]);
  add('Only the DM sees these', 'sign', [
    ['leader', 'Leader', 'The one in charge', (p) => { p.f(G, -9, 7, -10, -6, -5, -1, 0, -9, 5, -1, 10, -6, 9, 7); p.l('#b27b22', 2, -8, 6, 8, 6); p.d(0, 1.5, 1.8, R); p.d(-5, 2, 1.3, B); p.d(5, 2, 1.3, B); }],
    ['boss', 'Boss', 'Beware', (p) => { p.f(R, -10, -10, -5, -7, 5, -7, 10, -10, 8, -2, -8, -2); p.skull(0, 1, 8, W, R); }],
    ['quest', 'Quest', 'Ask this one', (p) => { p.o(0, -4, 4.6, 3.2, G, 170, 420); p.l(G, 3.2, 2.4, -0.4, 0, 3); p.d(0, 8, 2.2, G); }],
    ['friend', 'Friend', 'Not an enemy', (p) => { p.d(0, 0, 9, E); p.e(-3.5, -2.5, 1.4, 2.2, K); p.e(3.5, -2.5, 1.4, 2.2, K); p.o(0, 1, 5, 1.8, K, 15, 165); }],
    ['loot', 'Has loot', 'Worth a look', (p) => { p.e(0, 3, 8.5, 7, T); p.f(T, -4, -9, 4, -9, 2, -3, -2, -3); p.l(G, 2, -4, -4, 4, -4); p.d(0, 3.5, 3.4, G); p.l('#b27b22', 1.4, 0, 2, 0, 5); }],
    ['key', 'Has the key', 'Opens something', (p) => { p.o(-5, -4, 4, 2.6, G); p.l(G, 2.4, -2, -1.5, 8, 7); p.l(G, 2.2, 5, 4.4, 2.5, 7.4); p.l(G, 2.2, 8, 7, 5.5, 10); }],
  ]);
  add('Wounds', 'bad', [
    ['scratched', 'Scratched', 'Lost a little', (p) => { p.l(L, 7, -5, 5, 5, -5); p.l(W, 4, -1.5, 1.5, 1.5, -1.5); for (const [x, y] of [[-5, 4], [-4, 6], [5, -4], [4, -6]]) p.d(x, y, 0.8, '#a8713f'); }],
    ['bloodied', 'Bloodied', 'Half its hit points or less', (p) => { p.f(R, -10, -9, 10, -9, 10, -3, 7, -1, 6, 5, 4, 5, 3, -1, 1, 0, 0, 9, -2, 9, -3, 0, -5, -1, -6, 3, -8, 3, -9, -2); }],
    ['nearly', 'Nearly down', 'One more blow', (p, t) => { const s = Math.floor(t * 3) % 2; p.heart(-1.2 - s, 0, 9, R); p.f(null, -1, -10, 2, -4, -2, 0, 2, 4, -1, 11, 11, 11, 11, -11); p.each(R, (x, y) => { const h = 9, a = x - 1.6 - s, edge = y < -4 ? -1 + (y + 10) * 0.5 : y < 0 ? 2 - (y + 4) : y < 4 ? -2 + y : 2 - (y - 4) * 0.43; if (a < edge) return false; return Math.hypot(Math.abs(a) - h * 0.5, y + h * 0.3) <= h * 0.56 || (y >= 0 && Math.abs(a) <= h * 1.02 * (1 - y / h)); }); }],
  ]);
  add('Kinds of damage', 'kind', [
    ['acid', 'Acid', 'Eats through armor', (p, t) => { p.f('#c6e83a', -10, -8, 10, -8, 10, -3, 6, -2, 5, 3, 3, 3, 2, -2, -2, -1, -3, 6, -5, 6, -6, -2, -10, -3); p.d(4, 7, 2, '#c6e83a'); p.d(-4, 9 - Math.floor(t * 3) % 2, 1.4, '#c6e83a'); p.d(-6, -5, 1.4, W); p.d(3, -5, 1, W); }],
    ['bludgeoning', 'Bludgeoning', 'Hammers, clubs, a fall', (p) => { p.l(T, 3, -8, 9, 3, -2); p.f(S, -3, -6, 3, -11, 10, -3, 5, 3); }],
    ['cold', 'Cold', 'Ice and frost', (p) => p.flake(C)],
    ['fire', 'Fire', 'Burns', (p, t) => p.flame(R, O, G, t)],
    ['force', 'Force', 'Pure magic', (p, t) => { p.star(0, 0, 10, P, 6, Math.floor(t * 4) * 15, 0.5); p.d(0, 0, 4, W); }],
    ['lightning', 'Lightning', 'Strikes in a flash', (p) => p.f(G, 2, -11, -7, 2, -1, 2, -4, 11, 8, -3, 1, -3, 6, -11)],
    ['necrotic', 'Necrotic', 'Withers the living', (p) => { p.skull(0, -1, 8.5, '#9fc987', '#5a1f8a'); p.l('#4d7a45', 1.2, 2, -8, 4, -5, 2, -3); }],
    ['piercing', 'Piercing', 'Arrows, spears, teeth', (p) => { p.l(T, 2.2, -8, 8, 4, -4); p.f(S, 10, -10, 7, 0, 0, -7); p.l(R, 2, -9, 4, -5, 5); p.l(R, 2, -4, 9, -5, 5); }],
    ['poison', 'Poison', 'Venom and foul air', (p, t) => { p.drop(-1, 0, 9, E); p.d(-3, 4, 1.8, W); p.d(6, -5 - Math.floor(t * 3) % 3, 2, E); p.d(8, 0, 1.3, E); }],
    ['psychic', 'Psychic', 'Attacks the mind', (p) => { for (const [x, y, r] of [[-5, -3, 4.6], [0, -5, 4.8], [5, -3, 4.6], [-5, 2, 4.4], [5, 2, 4.4], [0, 2, 5]]) p.d(x, y, r, I); p.l('#b04a78', 1.3, 0, -9, 0, 6); p.l('#b04a78', 1.3, -7, -2, -4, 0, -3, -4); p.l('#b04a78', 1.3, 7, -2, 4, 0, 3, -4); p.l(I, 3, 1, 6, 3, 9); }],
    ['radiant', 'Radiant', 'Holy light', (p, t) => { p.star(0, 0, 10.5, G, 8, -90 + (Math.floor(t * 2) % 2) * 22.5, 0.6); p.d(0, 0, 4.6, W); }],
    ['slashing', 'Slashing', 'Swords, axes, claws', (p) => { p.l(T, 2.6, -9, 9, -6, 6); p.l(G, 2.4, -9, 2, -2, 9); p.f(S, -6, 3, 5, -9, 10, -10, 9, -5, -3, 6); p.l(W, 1, -3, 3, 7, -7); }],
    ['thunder', 'Thunder', 'A crash of sound', (p, t) => { p.f(B, -10, -3, -6, -3, -2, -8, -2, 8, -6, 3, -10, 3); const k = Math.floor(t * 4) % 4; for (let i = 0; i < 3; i++) if (i <= k) p.o(-3, 0, 5 + i * 3.6, 1.9, i % 2 ? C : W, -45, 45); }],
  ]);
  const popped = (c, sign) => (p, t, n) => { p.star(0, 0, 15.5, c, 11, -90, 0.8); const v = String(n == null ? 7 : n), s = (v.length < 2 ? sign : '') + v; // the color says it too, so two digits stay large
    p.num(s, 1, 1, K, s.length < 3 ? 2 : 1); p.num(s, 0, 0, W, s.length < 3 ? 2 : 1); };
  add('Numbers', null, [
    ['hit', 'Damage', 'How much was lost', popped('#c92f2f', '')],
    ['heal', 'Healed', 'How much came back', popped('#1f9a5a', '+')],
    ['extra', 'Extra hit points', 'They go first', popped('#2f6fc9', '')],
  ]);

  const kept = new Map();
  function picture(key, step, n) {
    const id = [key, step, n].join(); let c = kept.get(id); if (c) { kept.delete(id); kept.set(id, c); return c; }
    const d = LIST[key], p = pen(), px = p.px, look = PLATES[d.plate], out = new Array(N * N).fill(null); d.draw(p, step / FPS, n);
    const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? null : px[y * N + x]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, h = look ? look.far(x - 15.5, y - 15.5) : 99, v = px[i];
      if (look && h <= 15.6) out[i] = h > 14.6 ? K : h > 12.6 ? mix(look.rim, x + y < 31 ? '#ffffff' : K, x + y < 31 ? 0.3 : 0.3) : h > 11.8 ? K : mix(look.in, '#ffffff', y < 12 ? 0.08 : 0);
      if (v) out[i] = v === K ? K : (at(x, y - 1) !== v && at(x - 1, y) !== v) || (at(x, y - 1) !== v && at(x - 1, y) === v && at(x, y + 1) === v) ? mix(v, '#ffffff', 0.35) : at(x, y + 1) !== v && at(x, y - 1) === v ? mix(v, K, 0.3) : v;
      else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) out[i] = K; }
    if (look && n != null) { const s = String(n), q = pen(); q.num(s, 9 - (s.length - 1) * 3, 9, W); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let near = false; for (let j = -2; j < 3 && !near; j++) for (let i = -2; i < 3; i++) if ((q.px[(y + j) * N + x + i]) && x + i >= 0 && x + i < N) near = true; if (q.px[y * N + x]) out[y * N + x] = W; else if (near) out[y * N + x] = K; } }
    c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N); out.forEach((v, i) => { if (v) { const [r, a, b] = rgb(v); im.data.set([r, a, b, 255], i * 4); } }); g.putImageData(im, 0, 0);
    kept.set(id, c); if (kept.size > 400) kept.delete(kept.keys().next().value); return c;
  }
  // The frames of a badge that never moves are all the same picture: look once, then keep one.
  const moves = new Map(), turning = (key) => { if (!moves.has(key)) moves.set(key, LIST[key].draw.length > 1 && LIST[key].plate !== null); return moves.get(key); };
  // What a badge says when it is written out.
  const says = (key, n) => (n == null ? LIST[key].name : key === 'hit' ? n + ' damage' : key === 'heal' ? n + ' healed' : key === 'extra' ? n + ' extra HP' : LIST[key].name + ' ' + n);
  // The word at a badge, small, dark on a white glow, bent along with the circle. far: how far from the middle of the creature. up: the letters stand the other way, for the upper half on a wall.
  const font = (px) => `800 ${px}px system-ui, "Segoe UI", sans-serif`, wide = (g, c, px) => g.measureText(c).width + px * 0.03;
  function caption(g, text, a, cx, cy, far, room, px, small, up) {
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; let ws, long; const l = Array.from(text), dir = up ? 1 : -1;
    for (;;) { g.font = font(px); ws = l.map((c) => wide(g, c, px)); long = ws.reduce((m, v) => m + v, 0); if (long <= room || px <= small) break; px = Math.max(small, px * 0.93); }
    const each = (f) => { let at = a - dir * long / far / 2; l.forEach((c, i) => { const mid = at + dir * ws[i] / far / 2; at += dir * ws[i] / far; g.save(); g.translate(cx + Math.cos(mid) * far, cy + Math.sin(mid) * far); g.rotate(mid + dir * Math.PI / 2); f(c); g.restore(); }); };
    for (const [w, o] of [[0.95, 0.3], [0.62, 0.5], [0.36, 1]]) { g.lineWidth = px * w; g.strokeStyle = `rgba(255,255,255,${o})`; each((c) => g.strokeText(c, 0, 0)); } g.fillStyle = K; each((c) => g.fillText(c, 0, 0)); g.restore();
  }
  const api = {
    LIST, N,
    draw(g, key, x, y, size, { t = 0, n } = {}) { if (!LIST[key]) return; const c = picture(key, turning(key) ? Math.floor(t * FPS) % (FPS * 12) : 0, n), was = g.imageSmoothingEnabled; g.imageSmoothingEnabled = size < N * 2; g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, size, size); g.imageSmoothingEnabled = was; },
    around(g, list, x, y, size, squares = 1, t = 0, { out = false, speed = 1, words = false, once = false, least = 9 } = {}) {
      const MAX = 3, more = list.length > MAX ? list.length - MAX + 1 : 0, l = more ? list.slice(0, MAX - 1) : list.slice(), k = l.length + (more ? 1 : 0); if (!k) return;
      const b = Math.max(once ? 17 : 14, size * (k > 2 ? 0.37 : 0.42) * (1 + (squares - 1) * 0.25)), r = squares * size / 2 + b * 0.46, cx = x + squares * size / 2, cy = y + squares * size / 2, px = Math.max(least, size * 0.15 * (1 + (squares - 1) * 0.2)), far = r + b * 0.5 + px * 0.55, go = once ? -Math.PI / 4 : -Math.PI / 2 - t * 0.16 * speed, spots = [], name = (v) => says(...(Array.isArray(v) ? v : [v])), long = (v) => { g.save(); g.font = font(8); const n = Array.from(name(v)).reduce((m, c) => m + wide(g, c, 8), 0); g.restore(); return n; }, small = Math.max(Math.min(least, 9), px * 0.62), need = words && l.length ? Math.max(...l.map(long)) / 8 : 0, arc = (n) => Math.PI * 2 / n / k * far * 0.94;
      // With words they spread out, so the words have room. Long words or many badges: first the letters get smaller, then two places instead of three, then one.
      const tips = once ? 1 : !need || need * small <= arc(3) ? 3 : need * small <= arc(2) ? 2 : 1, step = !need ? b * 1.1 / r : once ? Math.min(Math.PI * 2 / k, Math.max(b * 1.1 / r, need * px * 1.08 / far)) : Math.PI * 2 / tips / k, room = Math.max(1, step * far * 0.94);
      for (let tip = 0; tip < tips; tip++) for (let i = 0; i < k; i++) { const a = go + tip * Math.PI * 2 / tips + (i - (k - 1) / 2) * step; spots.push({ a, x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, item: i < l.length ? (Array.isArray(l[i]) ? l[i] : [l[i]]) : null }); }
      // A white glow first, under all of them, so they stand out on any ring or map: bright right around the badge, then soft.
      for (const { x: gx, y: gy } of spots) { const m = g.createRadialGradient(gx, gy, b * 0.4, gx, gy, b * 0.7); m.addColorStop(0, 'rgba(255,255,255,1)'); m.addColorStop(0.42, 'rgba(255,255,255,.95)'); m.addColorStop(0.58, 'rgba(255,255,255,.45)'); m.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = m; g.beginPath(); g.arc(gx, gy, b * 0.7, 0, 7); g.fill(); }
      for (const p of spots) {
        g.save(); g.translate(p.x, p.y); if (out) g.rotate(p.a - Math.PI / 2);
        if (p.item) api.draw(g, p.item[0], -b / 2, -b / 2, b, { t, n: p.item[1] });
        else { g.fillStyle = K; g.beginPath(); g.arc(0, 0, b / 2, 0, 7); g.fill(); g.fillStyle = W; g.font = `700 ${Math.round(b * 0.6)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+' + more, 0, b * 0.03); }
        g.restore();
      }
      if (need) for (const p of spots) if (p.item) caption(g, says(...p.item), p.a, cx, cy, far, room, px, small, !out && Math.sin(p.a) < 0);
    },
  };
  return api;
})();
