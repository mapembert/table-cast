// Rings: Nature. The helpers are explained in rings.js.
// Two small tools do most of the work: `band` asks for every pixel near the ring what is there, `shape` does the same in the space of one leaf, claw or arrow.
(() => {
  'use strict';
  const TAU = Math.PI * 2, SQ = Math.SQRT1_2, INK = '#17111c', { sin, cos, abs, floor, hypot, min, max, sqrt, PI } = Math;
  const frac = (v) => v - floor(v), pick = (c, v) => c[max(0, min(c.length - 1, floor(v)))]; // pick: a shade from a list that goes from light to dark

  // fn(angle, d, lit): d is the distance from the creature's edge, lit is 1 where outward faces the light (top left) and -1 at the other side. Gives a color or nothing.
  function band(p, o, lo, hi, fn) {
    const R = Math.ceil(o.r + hi) + 0.5, a = (o.r + lo) ** 2, b = (o.r + hi) ** 2;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const q = x * x + y * y; if (q < a || q > b) continue; const f = sqrt(q), c = fn(Math.atan2(y, x), f - o.r, -(x + y) / f * SQ); if (c) p.dot(x, y, c); }
  }
  // A shape that starts at x, y and points to `an`. fn(u, v, lit): u along it (0..len), v across (-wid..wid), lit > 0 on the lighter side. `bend` curves the end sideways.
  // It gets a dark edge where it lies on something else.
  const buf = [];
  function shape(p, x, y, an, len, wid, fn, bend = 0, edge = 0.6) {
    const co = cos(an), si = sin(an), side = (si - co) * SQ, W = wid + abs(bend), mx = x + co * len / 2, my = y + si * len / 2, H = Math.ceil(abs(co) * len / 2 + abs(si) * W) + 1, V = Math.ceil(abs(si) * len / 2 + abs(co) * W) + 1, bx = floor(mx) + 0.5, by = floor(my) + 0.5, w = 2 * H + 1, h = 2 * V + 1;
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { const X = bx + i - H - x, Y = by + j - V - y, u = X * co + Y * si, v = Y * co - X * si - bend * (u / len) ** 2; buf[k] = u < 0 || u > len || abs(v) > wid ? null : fn(u, v, v * side); }
    for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { const c = buf[k]; if (c) p.dot(bx + i - H, by + j - V, c); else if (edge && ((i && buf[k - 1]) || (i < w - 1 && buf[k + 1]) || (j && buf[k - w]) || (j < h - 1 && buf[k + w]))) p.dot(bx + i - H, by + j - V, INK, edge); }
  }
  // c: light, mid, dark, vein
  const leaf = (p, x, y, an, len, wid, c, bend = 0) => shape(p, x, y, an, len, wid + 1, (u, v, lit) => {
    const f = u / len, w = wid * sin(PI * Math.pow(f, 0.7)) + 0.5, b = abs(v); if (b > w) return null;
    if (b < 0.6 && f < 0.86) return c[3]; const vein = frac((u - b * 1.1) / (len / 4.2)) < 0.24 && b < w - 0.8; return lit > 0 ? (vein ? c[1] : c[0]) : vein || b > w - 1 ? c[2] : c[1];
  }, bend);
  const spark = (p, x, y, k, c) => { if (k < 0.15) return; x = floor(x) + 0.5; y = floor(y) + 0.5; const l = Math.round(k * 4); p.dot(x, y, '#ffffff'); for (let q = 1; q <= l; q++) for (const [i, j] of [[q, 0], [-q, 0], [0, q], [0, -q]]) p.dot(x + i, y + j, q < l / 2 ? '#ffffff' : c, q < l ? 0.95 : 0.55); };

  // ---- druid ----
  const VINES = [['#d2f07c', '#9ccc52', '#649f3c', '#3f7434', '#27502d'], ['#e8c184', '#bd8b52', '#8f623a', '#65432d', '#432c25'], ['#8fe0a4', '#4fb07c', '#2f8461', '#1f6250', '#17453f']];
  const LEAF = [['#b9e86c', '#74bd45', '#47903a', '#2c6433'], ['#8bdc86', '#45a566', '#2a7a52', '#1a5341']];
  function flower(p, x, y, open, turn, c) { // open 0: a bud, 1: five wide petals
    const R = 3.6 + 4.2 * open;
    if (open < 0.2) { shape(p, x, y + 5, -PI / 2, 10.5, 4, (u, v) => { const w = u < 6 ? 1.2 + u * 0.38 : (10.8 - u) * 0.75; return abs(v) > w ? null : u < 2.5 + abs(v) * 1.3 ? (v < 0 ? '#74bd45' : '#2c6433') : abs(v - 0.8) < 0.5 && u < 8.5 ? c[2] : v < -0.6 ? c[0] : c[1]; }); return; }
    shape(p, x - R - 1, y, 0, 2 * R + 2, R + 1, (u, v) => {
      const X = u - R - 1, f = hypot(X, v), a = frac((Math.atan2(v, X) + turn) / TAU * 5) - 0.5, edge = R * (0.62 + 0.38 * sqrt(max(0, cos(a * PI)))); if (f > edge) return null;
      if (f < 1.3) return '#fff6c0'; if (f < 2.5) return X + v < 0 ? '#ffd95a' : '#e09a30'; if (abs(a) > 0.43 || (abs(a) < 0.07 && f < R * 0.62)) return c[2];
      return f > edge - 1.3 && X + v < 1 ? c[3] : X + v < 1.5 ? c[0] : c[1];
    });
  }
  RINGS.add('druid', {
    name: 'Twisting vines', group: 'Nature', about: 'Thick vines creep around each other, with flowers that open.',
    draw(p, o) {
      const { r, n, t, wake, color } = o, m = n > 2 ? 3 : 2, turn = t * 0.07, k = p.count(m > 2 ? 92 : 50), mid = m > 2 ? 10 : 8.4, amp = m > 2 ? 7.4 : 5.6, wid = 4.1, slope = amp * k / (r + mid), joints = 3 * p.count(39), petal = [...color, p.mix(color[0], '#ffffff', 0.55)];
      const wave = (q) => k * q + 0.45 * sin(2 * q + 1) + 0.18 * sin(t * 0.5 + 3 * q), off = (w, i) => mid + amp * sin(w + i * TAU / m), high = (w, i) => (m > 2 ? sin(2 * (w + i * TAU / m)) : cos(w + i * PI));
      const hot = p.count(42), N = p.count(0.5), spot = (i) => (i + 0.3 * p.rnd(i + 5)) / hot * TAU, S = [0, 0, 0], tab = new Float32Array(N * 9);
      for (let j = 0; j < N; j++) for (let i = 0, w = wave(j / N * TAU); i < m; i++) { tab[j * 9 + i] = off(w, i); tab[j * 9 + 3 + i] = 1 / hypot(1, slope * cos(w + i * TAU / m)); tab[j * 9 + 6 + i] = high(w, i); } // where each vine is, all the way around
      // leaves and curling ends that grow out from below
      for (let i = 0; i < hot; i++) {
        const a = spot(i) + PI / hot + turn, sway = 0.11 * sin(t * 1.1 + i * 2), s = i % 2 ? 1 : -1, root = r + (m > 2 ? 13 : 11), x = cos(a) * root, y = sin(a) * root;
        leaf(p, x, y, a + s * 1.12 + sway, 21, 5, LEAF[i % 2], -s * 4);
        if (i % 2) leaf(p, x, y, a - s * 0.75 + sway, 18, 4.6, LEAF[1 - i % 2], s * 3);
        else { const cx = cos(a - s * 0.1) * (r + 18.5), cy = sin(a - s * 0.1) * (r + 18.5); for (const back of [1, 0]) for (let j = 0; j <= 60; j++) { const f = j / 60, w = a + PI - s * f * (8 + 0.6 * sin(t * 0.7 + i)), z = 7.6 - 6.4 * sqrt(f), X = cx + cos(w) * z, Y = cy + sin(w) * z; if (back) for (const [e, g] of [[-1, 0], [2, 0], [0, -1], [0, 2]]) p.dot(X + e, Y + g, INK, 0.6); else { p.dot(X, Y, '#d2f07c'); p.dot(X + 1, Y, '#74bd45'); p.dot(X, Y + 1, '#47903a'); } } }
      }
      // thorns on the outer bends
      for (let i = 0; i < k * m; i++) { const q = (i + 0.45) / (k * m) * TAU, w = wave(q), a = q + turn; let b = off(w, 0); for (let j = 1; j < m; j++) b = max(b, off(w, j)); shape(p, cos(a) * (r + b + 2), sin(a) * (r + b + 2), a + 0.35, 7, 2.2, (u, v, lit) => (abs(v) > (7 - u) * 0.33 ? null : lit > 0 ? '#fff0c4' : '#c99a62'), 1.5); }
      band(p, o, -1, 22, (a, d, lit) => {
        const q = frac((a - turn) / TAU) * TAU, K = min(N - 1, floor(q / TAU * N)) * 9; let best = -1, top = -9, gap = 9;
        for (let i = 0; i < m; i++) { S[i] = (d - tab[K + i]) * tab[K + 3 + i]; if (abs(S[i]) <= wid && tab[K + 6 + i] > top) { top = tab[K + 6 + i]; best = i; } }
        if (best < 0) return null;
        for (let i = 0; i < m; i++) if (i !== best && tab[K + 6 + i] > top) gap = min(gap, abs(S[i]) - wid);
        if (gap < 1.1) return INK; // the edge of the vine that passes over this one
        const c = VINES[best], s = S[best] / wid, long = q / TAU * joints; let v = 2.35 - 2.1 * s * lit - 1.5 * (1 - s * s) + 0.5 * s * s;
        if (best === 1) { const g = frac(s * 1.35 + 0.35 * sin(long * TAU / 3) + long / 3); if (g < 0.22) v += 1.1; else if (g > 0.86) v -= 0.6; } // bark: long, wavy grooves
        else { const g = frac(long + s * s * 0.16); if (g < 0.07) v += 1.2; else if (g < 0.15) v -= 0.7; } // green stem: joints
        return pick(c, v + (gap < 3 ? 2 : gap < 5 ? 1 : 0));
      });
      for (let i = 0; i < hot; i++) { const a = spot(i) + turn, w = max(0, min(1, wake * 1.3 - 0.15 * (i % 3))); flower(p, floor(cos(a) * (r + 10)) + 0.5, floor(sin(a) * (r + 10)) + 0.5, w && w * (0.95 + 0.05 * sin(t * 2 + i)), 0.3 + i, petal); }
      if (wake) { const s = p.count(24); for (let i = 0; i < s; i++) { const f = frac(t * 0.3 + p.rnd(i)), a = i / s * TAU + turn * 2 + 0.08 * sin(t + i); p.at(a, r + 11 + f * 15, '#fff3a0', wake * sin(f * PI) * 0.95); } p.glow(r + 10, 18, '#b8f070', 0.55 * wake); }
    },
  });

  // ---- ranger ----
  const FALL = [['#f7bd5c', '#d98a38', '#a45a2a', '#6e3a20'], ['#b9d867', '#7eac45', '#547f34', '#365a2a'], ['#ee8d58', '#c65a38', '#8e3a2c', '#5e2726']], CORD = ['#e2ac72', '#bd8150', '#935c39', '#6b402b', '#472a20'], STEEL = ['#ffffff', '#d5e2ea', '#9fb2c1', '#66788b'];
  RINGS.add('ranger', {
    name: 'Arrows and feathers', group: 'Nature', about: 'Arrows and feathers on a leather cord, while leaves drift past.',
    draw(p, o) {
      const { r, n, t, wake, color } = o, k = n === 1 ? 3 : p.count(82), turn = t * 0.05, L = 62, far = r + (n === 1 ? 8 : 9.5), turns = p.count(9);
      band(p, o, -1, 7.5, (a, d, lit) => { const s = (d - 3.2) / 4.3, f = frac((a - turn) * turns / TAU + s * 0.42); return f < 0.13 ? CORD[4] : pick(CORD, 1.9 - 1.5 * s * lit - 1.2 * (1 - s * s) + 2.6 * abs(f - 0.5)); }); // twisted leather
      const s = 2 * p.count(n === 1 ? 68 : 100); // leaves drift past below the arrows, twice as many on its turn
      for (let i = 0; i < s; i += wake > 0.5 ? 1 : 2) { const a = (i + 0.4 * p.rnd(i)) / s * TAU + t * 0.32, d = 19.5 + 3.5 * sin(t * 0.9 + i * 2.4), h = a + PI / 2 + 0.9 * sin(t * 1.2 + i); leaf(p, cos(a) * (r + d) - cos(h) * 5, sin(a) * (r + d) - sin(h) * 5, h, 11, 2.9, FALL[i % 3], 2 * sin(t * 1.2 + i)); }
      for (let i = 0; i < k; i++) {
        const a = (i + 0.3) / k * TAU + turn, x = cos(a) * far + sin(a) * L / 2, y = sin(a) * far - cos(a) * L / 2;
        shape(p, x, y, a + PI / 2, L, 7, (u, v, lit) => {
          const b = abs(v), e = u + b * 1.2;
          if (u > L - 15) { const h = L - u, w = h < 12 ? h * 0.52 : 6.2 - (h - 12) * 1.2; if (b < w && !(h > 11 && b < 6.2 && b > 1.3 && h > 11 + (6.2 - b) * 0.5)) return b < 0.6 ? STEEL[1] : lit > 0 ? (b > w - 1.2 ? STEEL[0] : STEEL[1]) : b > w - 1.2 ? STEEL[3] : STEEL[2]; }
          if (u > 3 && u < 21 && b > 1.2) return b > 6 || e < 6 || e > 21.5 ? null : frac(e / 3) < 0.3 || frac(e / 10) < 0.12 ? color[lit > 0 ? 1 : 2] : color[lit > 0 ? 0 : 1];
          if (b > 1.6 || u > L - 11) return null;
          return u > L - 19 || (u > 21 && u < 25) ? (frac(u / 2.6) < 0.35 ? color[2] : color[lit > 0 ? 0 : 1]) : u < 2.5 ? '#6b402b' : lit > 0.4 ? '#ffe9b4' : lit > -0.5 ? '#dcb06c' : '#a2743e';
        });
        if (wake) spark(p, cos(a) * far - sin(a) * (L / 2 - 7), sin(a) * far + cos(a) * (L / 2 - 7), wake * max(0, sin(t * 2.6 + i * 2.1)), '#dff4ff');
      }
      for (let i = 0; i < k; i++) { // a feather tied over each arrow
        const a = (i + 0.24) / k * TAU + turn, x = cos(a) * (r + 3), y = sin(a) * (r + 3);
        shape(p, x, y, a + 0.6 + 0.08 * sin(t * 1.3 + i * 2), 29, 5, (u, v, lit) => {
          const b = abs(v), w = u < 6 ? 0.7 : min(4.6, (u - 4.5) * 1.1, sqrt(max(0, 29 - u)) * 1.65), e = u - b * 1.1; if (b > w || (lit < 0 && e > 13 && e < 14.4) || (lit > 0 && e > 18 && e < 19.2 && b > 1.5)) return null;
          if (b < 0.6 && u < 26) return '#a8917a'; const barb = frac(e / 3) < 0.28; return e > 20.5 ? (barb ? '#3c2f33' : lit > 0 ? '#75605a' : '#544145') : e > 16.5 && e < 18 ? '#a08876' : lit > 0 ? (barb ? '#e6d9c0' : '#fffcf0') : barb ? '#b5a48c' : '#d5c6ac';
        }, 5);
        shape(p, cos(a) * (r + 5.5) - 3.5, sin(a) * (r + 5.5), 0, 7, 3.5, (u, v) => { const X = u - 3.5, f = hypot(X, v); return f > 3.2 ? null : hypot(X + 1, v + 1) < 1 ? '#ffffff' : X + v < -0.5 ? color[0] : X + v > 2.4 ? color[2] : color[1]; });
      }
      p.glow(r + 10, 18, '#ffd98a', 0.55 * wake);
    },
  });

  // ---- beast ----
  const FUR = [['#7c4f34', '#5f3b2a', '#452a23'], ['#a87145', '#835436', '#5f3b2a'], ['#d29a5e', '#a87145', '#7c4f34']], CLAW = ['#ffffff', '#f6ecd0', '#d9c8a0', '#a8936f', '#6f5c48'];
  // a paw print on the ground. Thin coats make it solid without the dark edge that things above the ground get
  function print(p, an, far, dir, c, coats, a) {
    const x = cos(an) * far, y = sin(an) * far, co = cos(dir), si = sin(dir), bx = floor(x) + 0.5, by = floor(y) + 0.5;
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const X = bx + i - x, Y = by + j - y, u = X * co + Y * si, v = abs(Y * co - X * si), pad = hypot((u + 2.2) / 2.8, v / (3.9 - (u + 2.2) * 0.35)) < 1 && hypot(u + 5.4, v) > 1.5, toe = hypot((u - 3.6) / 2, (v - 1.6) / 1.25) < 1 || hypot((u - 1.4) / 1.8, (v - 4.7) / 1.2) < 1; if (pad || toe) for (let z = 0; z < coats; z++) p.dot(bx + i, by + j, c, a); }
  }
  RINGS.add('beast', {
    name: 'Claw and feather', group: 'Nature', about: 'Fur, feathers and claws, with paw prints that walk around.',
    draw(p, o) {
      const { r, n, t, wake, color } = o, k = n === 1 ? 2 : p.count(108), breath = sin(t * 1.2), steps = p.count(17), pairs = n === 1 ? 1 : k / 2 | 0, walk = t * 1.5, tufts = p.count(9), hi = p.mix(color[0], '#ffffff', 0.4), mud = p.mix(color[2], INK, 0.4);
      // someone walks around here: the newest prints are clear, the old ones fade
      for (let h = 0; h < pairs; h++) for (let i = 4; i >= 0; i--) { const s = floor(walk) - i, a = (s / steps + h / pairs) * TAU, old = (i + frac(walk)) / 5; print(p, a, r + (s % 2 ? 16.5 : 21.5), a + PI / 2, mud, old < 0.6 ? 3 : 1, old < 0.6 ? 0.6 : 0.6 * (1 - old) / 0.4); }
      for (const row of [0, 1, 2]) for (let i = 0; i < tufts; i++) { // fur: three rows of locks, combed to one side
        const a = (i + row * 0.37) / tufts * TAU, l = 15 - row * 3 + 3 * p.rnd(i + row * 50) + breath * 0.6, c = FUR[row];
        shape(p, cos(a) * (r - 2.5), sin(a) * (r - 2.5), a + 0.25 + 0.07 * sin(t * 1.4 + a * 3), l, 4.4, (u, v, lit) => (abs(v) > 4.2 * sqrt(1 - u / l) * (1 - u / l * 0.35) ? null : abs(v + 1.2) < 0.5 && u > 3 ? c[2] : lit > 0.6 ? c[0] : lit < -2 ? c[2] : c[1]), 5, 0.5);
      }
      for (let i = 0; i < k; i++) {
        const a0 = (i + 0.4) / k * TAU - PI / 2; // owl feathers, one over the other
        for (const s of [2, 1, 0]) { const a = a0 + (s * 9 - 9) / (r + 4), l = 27 - s * 2 + breath * 0.7;
          shape(p, cos(a) * (r - 1), sin(a) * (r - 1), a + 0.12 + s * 0.17 + 0.05 * sin(t * 1.4 + i), l, 5.6, (u, v, lit) => {
            const b = abs(v), w = min(5.2, 2.6 + u * 0.25, sqrt(max(0, l - u)) * 2.1), e = u + b * 0.55; if (b > w) return null; if (b < 0.6 && u < l - 3) return '#5f3b2a';
            if (e > l - 8) return b > w - 1.1 && lit > 0 ? hi : frac((u - b) / 3) < 0.2 ? color[2] : color[lit > 0 ? 0 : 1]; if (e > l - 9.6) return '#452a23';
            return frac(e / 6.4) < 0.36 ? (lit > 0 ? '#a0714c' : '#7c4f34') : lit > 0 ? (b > w - 1.1 ? '#fff8e2' : '#f3e2bd') : b > w - 1.1 ? '#b08d62' : '#d6ba8c';
          }, 3); }
        const b = i / k * TAU - PI / 2, reach = 19 + wake * (1 + sin(t * 2.4 + i)); // a paw with hooked claws
        for (const s of [-1.05, 1.05, 0]) { const a = b + s * 10 / r, x = cos(a) * (r + 6), y = sin(a) * (r + 6);
          shape(p, x, y, a - 0.28, reach, 4.6, (u, v, lit) => { const f = u / reach, w = 4 * Math.pow(1 - f, 0.6) + 0.3; return abs(v) > w ? null : u < 5 ? CLAW[lit > 0 ? 3 : 4] : abs(v * 2 - w * Math.sign(lit * v || 1) * 0.7) < 0.9 && f < 0.8 ? CLAW[0] : pick(CLAW, 1.9 - 1.6 * lit / w); }, 6.5);
          shape(p, cos(a) * (r - 2), sin(a) * (r - 2), a, 13, 5.4, (u, v, lit) => { const w = u < 8 ? 4.9 : sqrt(max(0, 25 - (u - 8) ** 2)); if (abs(v) > w - 0.9 * frac(u / 2.5)) return null; const hair = frac(v / 2.6 + u * 0.07) < 0.3 && u < 10; return pick(FUR[2].concat(FUR[0][1], FUR[0][2]), 1.5 - lit * 0.42 + (hair ? 1 : 0)); }); }
      }
      p.glow(r + 10, 18, color[1], 0.6 * wake);
    },
  });

  // ---- frost ----
  const ICE = ['#ffffff', '#dcf4ff', '#a6dcf8', '#6fb6e6', '#4486c6', '#2f5f9f'], FLAKE = ['  a  ', 'a a a', ' aaa ', 'a a a', '  a  '], BIG = ['   a   ', ' a a a ', '  aaa  ', 'aaa aaa', '  aaa  ', ' a a a ', '   a   '];
  RINGS.add('frost', {
    name: 'Ice crystals', group: 'Nature', about: 'Ice crystals grow outward and glint, while snow drifts by.',
    draw(p, o) {
      const { r, t, wake, color } = o, k = p.count(34), gem = [p.mix(color[0], '#ffffff', 0.7), color[0], p.mix(color[0], color[1], 0.6), color[1], p.mix(color[1], color[2], 0.6), color[2]];
      // one six-sided crystal: a wide front face, a lit side and a side in the shade, and a slanted point
      const shard = (a, tilt, l, w, c) => shape(p, cos(a) * (r - 2), sin(a) * (r - 2), a + tilt, l, w + 0.5, (u, v, lit) => {
        const h = l - u, b = abs(v); if (b > min(w, h * 0.62 + 0.3)) return null; const s = lit > 0 ? b : -b, tip = h < w * 1.6 + s * 0.8, deep = u < l * 0.36 + s * 0.6 ? 1 : 0;
        if (abs(s - w * 0.3) < 0.55) return c[0]; if (abs(h - w * 1.6 - s * 0.8) < 0.55) return c[1]; if (s > w * 0.3) return c[1 + deep]; if (s > -w * 0.4) return c[(tip ? 1 : 2) + deep]; return c[(tip ? 3 : 4) + deep];
      });
      for (let i = 0; i < k; i++) {
        const a = (i + 0.25 * p.rnd(i)) / k * TAU, g = 0.5 + 0.5 * sin(t * 0.6 + i * 2.2), l = 17 + 6 * g + wake * 3;
        shard(a + 17 / r, 0.12, 10 + 3 * g, 2.6, ICE); shard(a - 8 / r, -0.42, l * 0.68, 3, ICE); shard(a + 8 / r, 0.42, l * 0.76, 3.2, ICE); shard(a, 0.06 * (i % 3 - 1), l, 4.4, i % 2 ? ICE : gem);
      }
      band(p, o, -1, 4.5, (a, d, lit) => { const h = 2.4 + 1.1 * sin(a * k * 2) + 0.9 * sin(a * k * 5 + 1); return d > h ? null : d > h - 1 ? ICE[2] : pick(ICE, 0.9 - lit * 0.9); }); // rime at the foot
      const s = p.count(26);
      for (let i = 0; i < s; i++) { const a = p.rnd(i) * TAU + t * (0.08 + 0.06 * p.rnd(i + 9)), f = frac(t * 0.1 + p.rnd(i + 30)), far = r + 25 - 14 * f, e = min(1, sin(f * PI) * 2.5) * 0.6; if (i % 3) { p.at(a, far, '#ffffff', e); p.at(a + 1 / far, far, '#ffffff', e); } else for (const _ of [0, 1]) p.stamp(i % 2 ? BIG : FLAKE, { a: '#ffffff' }, a, far, false, e); }
      for (let i = 0; i < k; i++) { const f = frac(t * 0.35 + p.rnd(i + 3)), a = (i + 0.25 * p.rnd(i)) / k * TAU; if (f < 0.25 && (wake > 0.4 || i % 3 === 0)) spark(p, cos(a) * (r + 13) - 1, sin(a) * (r + 13) - 1, sin(f * 4 * PI) * (0.5 + 0.5 * wake), '#e4f7ff'); }
      p.glow(r + 10, 18, '#8fdcff', 0.7 * wake);
    },
  });

  // ---- tide ----
  const SEA = ['#c9f4fb', '#86dcef', '#4fb6e2', '#3190cc', '#2369ae', '#1b478a'];
  RINGS.add('tide', {
    name: 'Running tide', group: 'Nature', about: 'Waves with foam run around, and small fish leap.',
    draw(p, o) {
      const { r, n, t, wake, color } = o, k = p.count(50), run = t * 0.28, size = 13 + 2.4 * wake + (n > 1 ? 1.4 : 0), hi = p.mix(color[0], '#ffffff', 0.5);
      for (let i = 0; i < k; i += n > 1 ? 2 : 1) { // fish leap out of the hollow behind a crest and dive back in
        const f = min(1, frac(t * 0.24 + i * 0.37) / 0.8), a = (i - 0.06 + 0.42 * f) / k * TAU + run, d = r + 21 * sin(f * PI) - 3, h = a + PI / 2 - 0.8 * cos(f * PI), wag = 1.6 * sin(t * 9 + i);
        shape(p, cos(a) * d - cos(h) * 9, sin(a) * d - sin(h) * 9, h, 18, 6, (u, v, lit) => {
          const b = abs(v), body = 3.7 * sqrt(max(0, 1 - ((u - 11.5) / 6.6) ** 2)), up = -v; // its back is outward
          if (b < body) return hypot(u - 14.8, up - 0.8) < 1 ? INK : u > 12 && u < 13 && up < 1.8 ? color[2] : up < -1.6 ? '#fff6e6' : up > 1.9 ? color[1] : frac(u / 3) < 0.3 && u < 12 ? color[1] : lit > 0 ? hi : color[0];
          if (u < 6.6) return abs(v - wag * (1 - u / 7)) < 0.9 + (6 - u) * 0.7 && !(u < 2.5 && abs(v - wag) < 2.2 - u) ? (frac(u / 2.4) < 0.4 ? color[2] : color[1]) : null;
          return up > 0 && u > 8 && u < 13 && up < 3 + (13 - u) * 0.6 ? color[2] : null;
        });
      }
      band(p, o, -1, 26, (a, d, lit) => {
        const q = (a - run) * k / TAU, lean = 0.00108 * max(0, d - 4) ** 2, f = frac(q - lean), h = 6 + size * (f < 0.78 ? Math.pow(f / 0.78, 1.7) : max(0, 1 - (f - 0.78) / 0.1)), e = h - d; if (e < 0) return null;
        const foam = f > 0.3 ? 1.4 + 2 * f * abs(sin(q * 5 * PI + 1)) + (f > 0.62 ? 1.2 : 0) : 0.9; // the foam is scalloped
        if (e < foam) return f < 0.3 ? SEA[1] : e > foam - 1 ? SEA[0] : '#ffffff';
        if (d < 1.2) return SEA[5]; if (d < 3.6) return color[d < 2.2 ? (lit > 0 ? 1 : 2) : lit > 0 ? 0 : 1]; if (d < 4.6) return SEA[5];
        const s = frac(f * 1.5 + d * 0.085 + 0.05 * sin(q * TAU * 3)); return s < 0.1 ? SEA[0] : s < 0.24 ? SEA[1] : s < 0.5 ? SEA[2] : s < 0.78 ? SEA[3] : SEA[4]; // streaks that climb into the crest
      });
      const s = k * 6; for (let i = 0; i < s; i += wake > 0.5 ? 1 : 2) { const f = frac(t * 0.7 + p.rnd(i)), a = (floor(i / 6) + 0.85) / k * TAU + run + (p.rnd(i + 8) * 16 * f - 2) / r, d = r + 14 + 11 * sin(f * PI); p.at(a, d, '#ffffff', 0.6); p.at(a, d, '#ffffff', 0.6); if (i % 3 === 0) p.at(a, d + 1, '#c9f4fb', 0.6); }
      p.glow(r + 10, 18, '#7fe0ff', 0.6 * wake);
    },
  });
})();
