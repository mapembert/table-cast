// Rings: Elven and arcane. The helpers are explained in rings.js.
(() => {
  'use strict';
  const TAU = Math.PI * 2, group = 'Elven and arcane', INK = '#17111c', { sin, cos, abs, floor, round, max, min, hypot } = Math;
  const mod = (a, b) => ((a % b) + b) % b;
  const lit = (an) => cos(an + TAU * 3 / 8); // 1 where the outside of the ring faces the light (top left), -1 opposite
  const pick = (k, c) => c[k > 0.35 ? 0 : k > -0.45 ? 1 : 2];
  const mix = (p, a, b, k) => { k = round(max(0, min(1, k)) * 5) / 5; return k === 0 ? a : k === 1 ? b : p.mix(a, b, k); }; // in steps, so colors stay flat
  // every pixel around the ring with its angle and distance, worked out once for each size
  const grids = new Map(), grid = (r) => { let g = grids.get(r); if (g) return g; const m = r + 28, o = []; for (let y = 0.5 - m; y < m; y++) for (let x = 0.5 - m; x < m; x++) { const d = hypot(x, y); if (d >= r - 1 && d < m) o.push(x, y, Math.atan2(y, x), d); } grids.set(r, g = new Float32Array(o)); return g; };
  // band: fn(angle, far, x, y) gives a color or nothing for every pixel between two circles
  const band = (p, r, from, to, fn) => { const g = grid(r); for (let i = 0; i < g.length; i += 4) { const d = g[i + 3]; if (d >= from && d < to) { const c = fn(g[i + 2], d, g[i], g[i + 1]); if (c) p.dot(g[i], g[i + 1], c); } } };
  // shape: the same for a small thing at a place. v runs along `turn`, u to its right side, R is how far to look
  const shape = (p, an, far, turn, R, fn) => { const cx = cos(an) * far, cy = sin(an) * far, co = cos(turn), si = sin(turn); for (let y = floor(cy - R) + 0.5; y < cy + R; y++) for (let x = floor(cx - R) + 0.5; x < cx + R; x++) { const a = x - cx, b = y - cy, c = fn(b * co - a * si, a * co + b * si, a, b); if (c) p.dot(x, y, c); } };
  const seg = (x, y, a, b, c, d) => { const u = c - a, v = d - b, k = max(0, min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); return hypot(x - a - u * k, y - b - v * k); };
  // how far a place is from the lines [x, y, x, y, ...] of a rune
  const reach = (lines, x, y) => { let d = 99; for (const l of lines) for (let i = 0; i < l.length - 2; i += 2) d = min(d, seg(x, y, l[i], l[i + 1], l[i + 2], l[i + 3])); return d; };
  // a round gem in a setting
  const gem = (p, an, far, R, [light, mid, dark], rim, wake = 0) => shape(p, an, far, 0, R + 2, (u, v, x, y) => { const e = hypot(x, y); return e > R + 1 ? null : e > R - 0.4 ? pick(-(x + y) / e, rim) : hypot(x + R * 0.35, y + R * 0.35) < R * 0.3 + wake * 0.5 ? '#ffffff' : x + y < -R * 0.1 ? light : x + y < R * 0.75 ? mid : dark; });
  // a slender leaf: it starts at that place and points along `turn`; one half in the light, one in the shade. curl bends its tip
  const leaf = (p, an, far, turn, long, wide, [light, mid], curl = 0) => { const k = cos(turn + TAU / 4 + TAU * 3 / 8) > 0 ? 1 : -1; shape(p, an, far, turn, long + 1, (u, v) => { const s = v / long; if (s < 0 || s > 1) return null; u -= curl * s * s; const w = wide * sin(Math.PI * s ** 0.7) + 0.7; return abs(u) > w ? null : u * k > 0 ? light : mid; }); };
  const STAR = ['    a    ', '    a    ', '    a    ', '   aba   ', 'aaabbbaaa', '   aba   ', '    a    ', '    a    ', '    a    '], SPARK = ['  a  ', '  a  ', 'aabaa', '  a  ', '  a  '];

  // The elven hand, our own: [width, stems [x, from, to], fine curves [x, y, x, y, ...], mark above [x, y]]. In pixels: the feet stand on 0, small letters reach 6, tall ones 8, tails -2.7.
  const HAND = [
    [12, [[6, 0, 8]], [[6, 5.6, 3, 5.8, 0.6, 3, 3, 0.3, 6, 0.4], [6, 5.6, 9.5, 5.8, 11.5, 3.8, 10.2, 1.9]]],                      // tall, a full bowl and an open one
    [11, [[1, 0, 6], [8, -2.6, 6]], [[1, 1.6, 3, 0.3, 5.4, 0.4, 8, 2.4], [8, -2, 9.4, -2.5, 11, -1.4]]],                         // two stems, a hanging tail
    [11, [[10, 0, 7.4]], [[10, 7.3, 7.4, 8, 4.6, 7.2], [10, 0.4, 5, 0.1, 0.8, 2.4, 3, 5.4, 6.2, 4.6, 5.4, 2.8]]],                      // a tall stem that bends over a curl
    [13, [[6.5, -2.7, 5]], [[0.6, 5.8, 0.8, 1.8, 3.4, 0.3, 6.5, 1.8, 9.6, 0.3, 12.2, 1.8, 12.4, 5.8]], [6.5, 7.4]],                    // two cups on a hanging stem, a mark
    [11, [[1, 0, 6]], [[1, 4, 4.5, 5.8, 9, 5.2, 10.4, 2.6, 8, 0.4, 5.6, 1.6, 6.8, 3]], [5.6, 7.8]],                                       // an arch that rolls in, a mark
    [12, [[4, 0, 8]], [[4, 7.5, 1.8, 7.3, 0.4, 5.6], [4, 0.4, 8.6, 0.2, 11.4, 2.8, 8.8, 5.4, 6.8, 4]]],                                // a flag above, an open bowl below
    [12, [[11, -2.7, 6]], [[11, 5.6, 8, 5.7, 5.8, 3, 8, 0.4, 11, 0.6], [5.8, 3, 3.6, 2.6, 0.6, 5.4]]],                                 // a bowl with a wing, a hanging stem
    [12, [[1, 0, 6], [11, 0, 8]], [[1, 5.2, 3.4, 5.6, 6, 3, 8.4, 0.4, 11, 0.8], [11, 7.5, 9, 7.6, 7.6, 6.2]]],                       // two stems with a slanting bridge
  ];
  const HIGH = 14, FOOT = 4, Q = 4; // the white band is 14 pixels wide, the feet stand 4 above its inside; the writing is kept in quarter pixels
  // a smooth line through the points, as pieces [x, y, x, y, half the width], a little heavier where it goes down
  const penned = (l) => { const o = [], n = l.length / 2, q = (i, k) => l[max(0, min(n - 1, i)) * 2 + k]; let was = [q(0, 0), q(0, 1)]; for (let i = 0; i < n - 1; i++) for (let s = 1; s < 7; s++) { const f = s / 6, now = [0, 1].map((k) => { const a = q(i - 1, k), b = q(i, k), c = q(i + 1, k), d = q(i + 2, k); return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }); o.push([...was, ...now, 0.5 + 0.3 * abs(sin(Math.atan2(now[1] - was[1], now[0] - was[0])))]); was = now; } return o; };
  const LETTERS = HAND.map(([w, stems, curves, mark]) => [w, stems, curves.flatMap(penned), mark]), texts = new Map();
  const writing = (len) => { // the text for each length, worked out once: how much ink there is at every place, 0..4
    let T = texts.get(len); if (T) return T;
    const all = [], count = round(len / 20), W = floor(len * Q), ink = new Uint8Array(W * HIGH * Q); let used = 0;
    for (let i = 0; i < count; i++) { const g = LETTERS[(i * 3 + floor(i / 8)) % 8]; all.push(g); used += g[0]; }
    const gap = (len - used) / count; let at = gap / 2; // the same room between all letters
    for (const [w, stems, pieces, mark] of all) {
      for (let i = floor((at - 2) * Q); i < (at + w + 2) * Q; i++) for (let j = 0; j < HIGH * Q; j++) {
        const x = (i + 0.5) / Q - at, y = (j + 0.5) / Q - FOOT; let d = 9;
        for (const [c, from, to] of stems) d = min(d, max(abs(x - c) - 1, from - y, y - to));
        for (const [a, b, c, e, h] of pieces) d = min(d, seg(x, y, a, b, c, e) - h);
        if (mark) d = min(d, (abs(x - mark[0]) + abs(y - mark[1])) * 0.75 - 0.9);
        ink[j * W + mod(i, W)] = round(max(0, min(1, 0.58 - d)) * 4);
      }
      at += w + gap;
    }
    texts.set(len, T = { W, ink }); return T;
  };

  RINGS.add('elven', {
    name: 'Elven script', group, about: 'White and gold, with elven writing that slowly turns.',
    draw(p, { n, r, band: B, t, wake, color }) {
      const GOLD = ['#ffe894', '#e3aa35', '#96600f'], WHITE = '#fffaf0', len = floor(TAU * (r + 7)), T = writing(len), go = t * 4, inner = r + 0.6, out = inner + HIGH;
      const sprays = n * 4, step = TAU / sprays, long = B + 2 - HIGH;
      const warm = [0, 1, 2, 3, 4, 5].map((k) => { const c = p.mix('#80500a', '#d96a00', k / 5); return [WHITE, p.mix(WHITE, c, 0.25), p.mix(WHITE, c, 0.5), p.mix(WHITE, c, 0.8), c]; }); // the ink, from cool to glowing
      for (let i = 0; i < sprays; i++) { // three leaves, and a gem between every two of these
        const an = i * step, C = lit(an) > -0.5 ? GOLD : ['#f3c558', '#c98a22', GOLD[2]];
        for (const s of [-1, 1]) leaf(p, an + s * 1.5 / out, out, an + s * 0.9, long + 1, 1.5, C, s * 3);
        leaf(p, an, out, an, long + 0.5, 2.5, C);
      }
      band(p, r, r - 1, out + 1.3, (an, d) => {
        if (d < inner) return pick(-lit(an), GOLD);
        if (d >= out) return lit(an) > -0.3 ? GOLD[1] : '#b87a1c';
        const k = T.ink[min(HIGH * Q - 1, floor((d - inner) * Q)) * T.W + min(T.W - 1, floor(mod(an / TAU * len - go, len) * Q))];
        return k ? warm[wake ? round(max(0, min(1, wake * (cos(an - t * 1.2) * 4 - 2.6))) * 5) : 0][k] : WHITE;
      });
      for (let i = 0; i < sprays; i++) gem(p, (i + 0.5) * step, out + 2.4, 2.4, color, ['#96600f', '#5a3608', '#3d2406'], wake);
      if (wake) for (let i = 0; i < sprays; i++) if (sin(t * 2.2 + i * 2.4) > 0.6) p.stamp(SPARK, { a: '#ffe58a', b: '#ffffff' }, (i + 0.27) * step, r + B + 1, false); // sparks, on its turn
      p.glow(r + 10, 18, '#ffe08a', 0.1 + 0.7 * wake);
    },
  });

  // Angular runes, our own, in a box from -2 to 2
  const RUNES = [
    [[0, -2, 0, -0.6, 1.6, 0.7, 0, 2, -1.6, 0.7, 0, -0.6]], [[-2, 2, -2, 0, 2, 0, 2, 2], [0, 2, 0, -2]], [[-1, 2, 1, 0.8, -1, -0.7, 1, -2], [1, 0.8, 2, 1.8]], [[-2, 2, 2, 2, 2, -2, -2, -2, -2, 0.2, 0, 0.2]],
    [[-2, 0.2, 0, 2, 2, 0.2], [-2, -2, 0, -0.2, 2, -2]], [[-2, 2, 2, 2, -2, -2, 2, -2, -2, 2]], [[0, 2, 2, -0.2, -2, -0.2, 0, 2], [-1, -0.2, -1, -2], [1, -0.2, 1, -2]], [[-2, -2, -2, 1, 0, 2, 0, -1], [0, 0, 2, 1, 2, -2]],
  ];

  RINGS.add('wizard', {
    name: 'Arcane circle', group, about: 'Runes light up one by one while small stars orbit.',
    draw(p, { n, r, band: B, t, wake, color }) {
      const LINE = ['#d9c8ff', '#9672f5', '#5a38b8'], NIGHT = '#1c1444', count = round(p.len / 34), step = TAU / count, now = t * 1.6, mid = r + 9, chord = (mid + 1) * cos(step / 2), ticks = count * 8;
      band(p, r, r - 1, r + 12.5, (an, d) => { // the circle: lines of light, marks that turn, and a straight line from seal to seal
        if (d < r + 1 || d >= r + 11) return pick(d < r + 1 ? -lit(an) : lit(an), LINE);
        const a = mod(an + TAU / 4, step) - step / 2; if (abs(d * cos(a) - chord) < 0.75) return color[1];
        if (d > r + 8 && mod((an + t * 0.1) / TAU * ticks, 1) * TAU * d / ticks < 1.2) return LINE[1];
        return d < r + 2.2 || d > r + 9.8 ? '#33237a' : NIGHT;
      });
      for (let i = 0; i < count; i++) { // a round seal for every rune
        const a = i * step - TAU / 4, k = mod(now - i, count), on = max(0, k < 1 ? k : 1 - (k - 1) / 3), rune = RUNES[i * 3 % 8]; // up in one beat, then slowly out
        shape(p, a, mid, a, 10, (u, v, x, y) => {
          const e = hypot(u, v); if (e > 8.7) return null;
          if (e > 7.2) return mix(p, pick(-(x + y) * 0.7 / e, LINE), '#ffffff', on * 0.6);
          if (e > 6.3) return NIGHT;
          const q = reach(rune, u / 1.9, v / 1.9) * 1.9;
          if (q < 0.85) return mix(p, wake > 0.5 ? color[0] : color[1], '#ffffff', on);
          return q < 1.8 && on > 0.3 ? mix(p, '#4a2fa8', color[1], on * 0.6) : mix(p, '#2a1c62', '#6a40d8', on * 0.8 + wake * 0.2);
        });
      }
      const stars = n + 2;
      for (let i = 0; i < stars; i++) { const a = i / stars * TAU - t * 0.35; for (let k = 1; k < 7; k++) p.at(a + k * 2.6 / mid + 0.08, r + B - 3, k < 3 ? '#fff0b0' : '#e0a94a', 0.6 - k * 0.07); p.stamp(wake > 0.5 ? STAR : SPARK, { a: '#ffe27a', b: '#ffffff' }, a, r + B - 3, false); }
      p.glow(r + 9, 19, color[1], 0.1 + 0.65 * wake);
    },
  });

  RINGS.add('cleric', {
    name: 'Sunlight', group, about: 'A golden halo with sun rays that slowly breathe.',
    draw(p, { n, r, band: B, t, wake, color }) {
      const RAY = ['#fff2a8', '#ffcf4a', '#ec9a22', '#b8651a'], HALO = ['#fffbe2', '#ffe48a', '#f0b437', '#a8640f'], rays = n * 8 + 8, step = TAU / rays, foot = r + 5;
      band(p, r, foot, r + B + 1, (an, d) => { // straight rays and, between them, small waving flames
        const i = round(an / step), long = i % 2 === 0, breath = sin(t * 1.4 + (long ? 0 : 2.6)), tall = long ? B - 6 + breath : B - 9.5 + breath * 1.5, s = (d - foot) / tall; if (s > 1) return null;
        const u = (an - i * step) * d - (long ? 0 : sin(s * 5 - t * 1.4 + i) * 1.3 * s), w = (long ? 4.4 : 3.2) * (1 - s) ** (long ? 1 : 0.8) + 0.3; if (abs(u) > w) return null;
        const side = u * (cos(an) - sin(an) > 0 ? 1 : -1) > 0; // the half of a ray that is turned away from the light
        return long ? (side ? RAY[2] : wake > 0.5 && s < 0.6 ? RAY[0] : RAY[1]) : abs(u) < w * 0.45 ? RAY[wake > 0.5 ? 0 : 1] : RAY[2];
      });
      band(p, r, r - 1, r + 6.6, (an, d) => {
        const e = (d - r - 2.8) / 3.8, k = lit(an) * e, gleam = cos(an * 2 - t * 0.8) > 0.93 - wake * 0.25;
        return abs(e) > 0.82 ? HALO[3] : gleam && abs(e) < 0.4 ? '#ffffff' : k > 0.35 ? HALO[0] : k > -0.2 ? HALO[1] : HALO[2];
      });
      for (let i = 0; i < rays; i += 4) gem(p, i * step, r + 4, 3.8, color, ['#a8640f', '#7a430c', '#5a300a'], wake);
      p.glow(r + 8, 20, '#ffd873', 0.2 + 0.65 * wake + 0.06 * round(sin(t * 1.4) * 2) / 2);
    },
  });

  const NOTES = [[
    '    iii    ', '    iaii   ', '    iaaii  ', '    iaaaii ', '    iaiaai ', '    iaiiai ', '    iai iai', '    iai iai', ' iiiiai iii', 'iiaaaai    ', 'iaaaaai    ', 'iaaaabi    ', 'iiabbii    ', ' iiiii     '], [
    '   iiiiiiiii', '   iaaaaaaai', '   iaaaaaaai', '   iaiiiiiai', '   iai   iai', '   iai   iai', '   iai   iai', ' iiiai iiiai', 'iiaaaiiiaaai', 'iaaaaiiaaaai', 'iaaabiiaaabi', 'iiabiiiiabii', ' iiii  iiii ']];

  RINGS.add('bard', {
    name: 'Song ribbon', group, about: 'A ribbon weaves around a golden hoop while notes hop.',
    draw(p, { n, r, band: B, t, wake, color }) {
      const GOLD = ['#ffe89a', '#e0a236', '#8a5714'], waves = round(p.len / 40), go = t * 0.12, mid = r + 8, amp = 5, deep = p.mix(color[2], '#180c38', 0.12);
      const ribbon = (front) => band(p, r, r - 1, r + 17, (an, d) => {
        const k = waves * (an - go), turn = cos(k); if (turn > 0 !== front) return null;
        const q = (d - mid - amp * sin(k)) / hypot(1, amp * waves * turn / mid), w = 2 + 1.7 * abs(turn) ** 0.6, e = q / w; if (abs(e) > 1) return null; // narrow where it folds over
        if (!front) return e > 0.55 ? color[2] : deep;
        return abs(e) > 0.5 && abs(e) < 0.72 && w > 2.8 ? '#ffe89a' : e > 0.35 ? color[0] : e < -0.72 || turn < 0.3 ? color[2] : color[1]; // a gold thread along both edges
      });
      ribbon(false); band(p, r, mid - 1.6, mid + 1.6, (an, d) => pick((d - mid) / 1.6 * lit(an) * 1.3 + 0.1, GOLD)); ribbon(true);
      for (let i = 0; i < waves; i++) { const hop = max(0, sin(t * 3 - i * TAU / waves * 2)) * (2 + 3 * wake); p.stamp(NOTES[i % 2], { i: INK, a: wake > 0.5 ? '#ffffff' : '#fff0c4', b: '#dba94e' }, (i - 0.25) / waves * TAU + go, r + 9 + hop, false); }
      p.glow(r + 8, 20, color[0], 0.1 + 0.65 * wake);
    },
  });

  RINGS.add('dwarven', {
    name: 'Dwarven forge', group, about: 'Heavy blocks with cut runes, lit by the forge below.',
    draw(p, { n, r, band: B, t, wake, color }) {
      const STONE = ['#c9c5c0', '#8d8a90', '#55525e', '#a19da0', '#77747d'], BRONZE = ['#ffd08a', '#bd7a3c', '#6a3b1e', '#d99a55'], count = round(p.len / 50) * 2, step = TAU / count;
      const heat = (an) => 0.5 + 0.5 * sin(an * 2 - t * 1.3), fire = (k) => k > 0.95 ? '#fff0a0' : k > 0.7 ? '#ffc247' : k > 0.45 ? '#ff8f1f' : k > 0.2 ? '#e8571a' : '#a83412';
      band(p, r, r - 1, r + 8, (an, d) => { const k = heat(an) * 0.45 + wake * 0.45 - (d - r) * 0.05; return d > r + 6.5 ? '#3a2430' : fire(k + 0.12); }); // the fire behind the blocks
      for (let i = 0; i < count; i++) {
        const a = i * step, stone = i % 2 === 0, w = stone ? 9.8 : 6.6, h = stone ? B - 1 : B - 5, M = stone ? STONE : BRONZE, rune = RUNES[(i / 2 * 3 + 1) % 8], glow = heat(a) * 0.45 + wake * 0.5, side = lit(a + TAU / 4), top = lit(a);
        shape(p, a, r, a, h + 8, (u, v) => {
          if (abs(u) > w || v > h || v < -1 || abs(u) + v > w + h - 2.2) return null; // corners are knocked off
          const eu = w - abs(u), ev = h - v, edge = min(eu, ev, (eu + ev - 2.2) * 0.7);
          if (edge < 1.9) return pick(eu < ev ? side * (u > 0 ? 1 : -1) : top, M);
          if (!stone) return edge < 2.9 ? M[2] : M[u * side + v * top > 4 ? 3 : 1];
          const q = reach(rune, u / 2.6, (v - 7.6) / 2.6) * 2.6;
          if (q < 1) return fire(glow + 0.28); if (q < 1.9) return wake > 0.5 ? '#8a3a1c' : '#4a2c30';
          const s = p.rnd(floor(u / 2) * 7 + floor(v / 2) * 31 + i * 97); return s > 0.88 ? M[3] : s < 0.1 ? M[4] : M[1]; // rough stone
        });
        if (!stone) gem(p, a, r + 6.5, 3.6, color, ['#ffd08a', '#5a2f18', '#3a1c10'], wake);
      }
      if (wake) for (let i = 0; i < n * 5; i++) { const k = mod(t * 0.5 + p.rnd(i), 1), a = (p.rnd(i + 40) + floor(t * 0.5 + p.rnd(i)) * 0.382) * TAU; p.at(a, r + 8 + k * (B - 8), k < 0.5 ? '#fff0a0' : '#ffc247', 0.6); } // embers
      p.glow(r + 9, 19, '#ff7a1e', 0.1 + 0.6 * wake);
    },
  });
})();
