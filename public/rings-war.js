// Rings: War and shadow. The helpers are explained in rings.js.
(() => {
  'use strict';
  const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, floor, round } = Math, UP = -Math.PI / 2, group = 'War and shadow', DARK = '#17111c';
  const mod = (a, b) => ((a % b) + b) % b, turnTo = (a, b) => mod(a - b + Math.PI, TAU) - Math.PI; // turnTo: the angle from b to a, -PI..PI
  const pick = (ramp, k) => ramp[max(0, min(ramp.length - 1, floor(k * ramp.length)))]; // 0..1 to a flat color, dark to light
  const each = (r, lo, hi, f) => { const e = Math.ceil(r + hi) - 0.5, a = (r + lo) ** 2, b = (r + hi) ** 2; for (let y = -e; y <= e; y++) for (let x = -e; x <= e; x++) { const d = x * x + y * y; if (d >= a && d < b) f(x, y, Math.atan2(y, x), Math.sqrt(d) - r); } }; // every pixel between two circles
  // A shape made by a rule instead of rows of text, so it stays smooth at any angle. f(u, v, lu, lv) gives the color at u (sideways) and v (up, or outward), or nothing.
  // lu, lv: where the light comes from, seen from the shape. It gets its own dark edge. size: half its box. bend: u and v follow the ring. k: scale of the drawing rule.
  const seen = new Uint8Array(10000);
  const carve = (p, an, far, size, rot, f, { bend = false, k = 1, ink = true } = {}) => {
    if (rot === true || bend) rot = an + TAU / 4;
    const X = floor(cos(an) * far) + 0.5, Y = floor(sin(an) * far) + 0.5, co = cos(rot), si = sin(rot), lu = -(co + si) * 0.7071, lv = (co - si) * 0.7071, e = 1 / k;
    const W = size * 2 + 3, near = far - size * 1.5, out = far + size * 1.5; seen.fill(0, 0, W * W); // the box, with an empty row around it
    for (let j = -size, q = W + 1; j <= size; j++, q += 2) for (let i = -size; i <= size; i++, q++) {
      const x = X + i, y = Y + j; let u, v; if (bend) { v = Math.sqrt(x * x + y * y); if (v < near || v > out) continue; v -= far; u = turnTo(Math.atan2(y, x), an) * far; } else { u = i * co + j * si; v = i * si - j * co; }
      const c = f(u * e, v * e, lu, lv); if (c) { p.dot(x, y, c); seen[q] = 1; }
    }
    if (ink) for (let j = -size, q = W + 1; j <= size; j++, q += 2) for (let i = -size; i <= size; i++, q++) if (!seen[q] && (seen[q - 1] || seen[q + 1] || seen[q - W] || seen[q + W])) { p.dot(X + i, Y + j, DARK, 0.6); p.dot(X + i, Y + j, DARK, 0.6); }
  };
  const line = (u, v, a, b, c, d) => { const x = c - a, y = d - b, k = max(0, min(1, ((u - a) * x + (v - b) * y) / (x * x + y * y))); return hypot(u - a - x * k, v - b - y * k); }; // how far a point is from a line piece
  const inside = (q, u, v) => { let is = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if (q[i + 1] > v !== q[j + 1] > v && u < (q[j] - q[i]) * (v - q[i + 1]) / (q[j + 1] - q[i + 1]) + q[i]) is = !is; return is; }; // q: corners as u, v, u, v
  const spark = (p, an, far, c, big) => { const x = cos(an) * far, y = sin(an) * far; for (let i = 1; i <= big; i++) for (const [a, b] of [[i, 0], [-i, 0], [0, i], [0, -i]]) p.dot(x + a, y + b, i > 1 ? c : '#ffffff', i > 2 ? 0.6 : 0.9); p.dot(x, y, '#ffffff'); };
  const STEEL = ['#39435a', '#5a667f', '#8390a8', '#adb9cc', '#dde6f1'], GOLD = ['#8a5a22', '#d29a38', '#ffe08a'];

  // ---- fighter ----
  const sword = (u, v, side, lu, lv, hit) => { // the hilt low, the point high, leaning to one side
    const a = side * 0.72, s = v * cos(a) + u * sin(a), q = u * cos(a) - v * sin(a), l = lu * cos(a) - lv * sin(a);
    if (s > -3 && s < 13) return abs(q) < min(1.7, (13 - s) * 0.5) ? hit ? '#ffffff' : abs(q) < 0.5 ? '#8c99b2' : q * l > 0 ? '#f7faff' : '#bcc8da' : 0;
    if (s <= -3 && s > -5) return abs(q) < 4.6 ? pick(GOLD, 0.5 + 0.5 * q * l / 4) : 0;
    if (s <= -5 && s > -9) return abs(q) < 1.2 ? mod(s, 2) < 1 ? '#5b3524' : '#8e5a38' : 0;
    return hypot(q, s + 10) < 1.8 ? GOLD[1] : 0;
  };
  RINGS.add('fighter', {
    name: 'Shield wall', group, about: 'Riveted steel with shields and crossed swords.',
    draw(p, { r, n, t, wake, color }) {
      const N = n < 2 ? 4 : p.count(54), step = TAU / N, run = t * 0.8, shade = p.mix(color[1], color[2], 0.45), glint = (an) => min(abs(turnTo(an, run)), abs(turnTo(an, run + Math.PI)));
      each(r, 0, 10, (x, y, an, d) => {
        const l = -(x + y) / (d + r) * 0.7071, g = (glint(an) * (r + 5) + d * 0.6) - 3, seam = mod(an - UP + step / 4, step / 2) * (r + 5);
        let k = d < 2 ? 0.55 - 0.4 * l : d >= 8 ? 0.6 + 0.4 * l : d < 3 || d >= 7 ? 0.12 : 0.5 + 0.22 * l; if (seam < 1 && d > 2) k = 0.05; else if (g < 3) k = 1; else if (g < 7) k += 0.25;
        p.dot(x, y, g < 3 && d >= 3 && d < 7 ? '#ffffff' : pick(STEEL, k));
      });
      for (let i = 0; i < N * 2; i++) for (const s of [-1, 1]) carve(p, UP + (i + 0.5) * step / 2 + s * 4 / (r + 5), r + 5, 2, 0, (u, v) => hypot(u, v) < 1.5 ? u - v < 0 ? '#eef4fb' : '#6d7a94' : 0);
      for (let i = 0; i < N; i++) {
        const a = UP + i * step, b = a + step / 2, hit = glint(b) < 0.12;
        for (const s of [-1, 1]) carve(p, b, r + 8, 15, true, (u, v, lu, lv) => sword(u, v, s, lu, lv, hit));
        carve(p, a, r + 9, 11, true, (u, v, lu, lv) => {
          const wide = (h) => h > 8.6 - abs(u) * 0.12 ? -1 : h > 1 ? 7.6 : 7.6 * (1 - ((1 - h) / 10.5) ** 2), w = wide(v), e = min(w - abs(u), v + 9.5, 8.6 - v); if (w < 0 || e < 0) return 0;
          if (e < 1.7) return pick(STEEL, 0.72 + 0.35 * (abs(u) > 5 || v < 1 ? Math.sign(u) * lu - (v < 1 ? lv * 0.7 : 0) : lv));
          const h = hypot(u, v - 1); if (h < 2.8) return h > 2.1 ? '#6b4318' : pick(GOLD, 0.5 + 0.22 * (u * lu + (v - 1) * lv)); if (h < 3.6) return color[2];
          return e < 2.6 ? color[2] : abs(abs(u) - (v + 4) * 0.7) < 1.1 && v < 6 ? color[0] : u * lu > 0 ? color[1] : shade;
        });
        if (wake) for (const s of [-1, 1]) { const f = mod(t * 1.1 + p.rnd(i * 2 + s), 1); if (f < 0.5) spark(p, b + s * 9 / (r + 17), r + 17.5, '#ffe08a', round(wake * 3 * sin(f * TAU))); }
      }
      p.glow(r + 10, 17, color[1], 0.25 + 0.5 * wake);
    },
  });

  // ---- rogue ----
  RINGS.add('rogue', {
    name: 'Daggers in the dark', group, about: 'Daggers on a dark cord, in curling smoke.',
    draw(p, { r, t, wake, color }) {
      const N = max(8, p.count(33)), twist = 3 * round((r + 4) / 5.1), edge = p.mix('#8f82ad', color[0], 0.35 * wake), core = p.mix('#cfc6e2', color[0], 0.35 * wake);
      for (let i = 0; i < N; i++) for (const back of [0, 1]) { // smoke runs along a path that ends in a curl, thick in the middle and thin at both ends
        const f = mod(t * 0.2 + p.rnd(i + back * 50) + back * 0.5, 1), side = (i + back) % 2 ? 1 : -1, head = f * 62, a0 = UP + (i + 0.5) * TAU / N; let u = -side * 5, v = 3, dir = TAU / 4 + side * 0.2;
        for (let k = 0; k < 44; k++) {
          const w = sin(max(0, min(1, (head - k) / 24)) * Math.PI) * (3.1 - k * 0.034 + wake * 0.5); u += cos(dir) * 0.85; v += sin(dir) * 0.85; dir -= side * (k < 10 ? 0.02 : 0.05 + (k - 10) * 0.007);
          if (w < 0.4) continue; const x = floor(cos(a0) * (r + v) - sin(a0) * u) + 0.5, y = floor(sin(a0) * (r + v) + cos(a0) * u) + 0.5; for (let q = -3; q <= 3; q++) for (let s = -3; s <= 3; s++) { const h = hypot(q, s); if (h < w) p.dot(x + q, y + s, q + s < 0 ? core : edge, 0.6); }
        }
      }
      each(r, 0, 7, (x, y, an, d) => { // two dark strands and a thread in the player's color
        const l = -(x + y) / (d + r) * 0.7071 * (d - 3.5) / 3.5, u = mod(an * twist / 3 - d * 0.42, TAU) / TAU, s = mod(u * 3, 1), thread = u > 0.667;
        p.dot(x, y, s < 0.16 ? '#120d1a' : thread ? s < 0.5 ? color[1] : color[2] : pick(['#1f1929', '#332a42', '#4c405e', '#6b5c80'], 0.45 + 0.3 * l + (s < 0.5 ? 0.2 : -0.1)));
      });
      for (let i = 0; i < N; i++) {
        const an = UP + i * TAU / N, f = mod(t * 0.4 - i / N * 2, 1) * 2.4; // f: the glint runs around, from blade to blade
        carve(p, an, r + 7, 16, true, (u, v, lu, lv) => {
          if (v > 1) { const w = v > 14.5 ? -1 : 2.9 * (1 - (max(0, v - 4) / 10.6) ** 1.7) - (v < 4 ? (4 - v) * 0.25 : 0); return abs(u) > w ? 0 : abs(v - f * 15) < 1.4 ? '#ffffff' : abs(u) < 0.6 && v < 10 ? '#6b7891' : u * lu > 0 || (abs(u) < 0.6 && lv > 0) ? '#f4f8ff' : '#a3afc5'; }
          if (v > -1.6 - abs(u) * -0.3 && v <= 1 + abs(u) * 0.3 && abs(u) < 5.6) return pick(GOLD, 0.5 + 0.09 * u * lu + 0.2 * lv);
          if (v > -6 && v <= -1) return abs(u) < 1.7 ? mod(v + u * 0.5, 2.4) < 0.9 ? color[2] : u * lu >= 0 ? color[0] : color[1] : 0;
          return hypot(u, v + 7) < 2.3 ? pick(GOLD, 0.5 + 0.25 * (u * lu + (v + 7) * lv)) : 0;
        });
        if (f > 0.75 && f < 1.15) spark(p, an, r + 7 + 13, color[0], 1 + round(wake * 2));
      }
      p.glow(r + 9, 18, p.mix('#3b2a5c', color[1], 0.25 + wake * 0.6), 0.4 + 0.25 * wake);
    },
  });

  // ---- flame ----
  const FIRE = ['#a81f1c', '#dc3f1a', '#f7701c', '#ffa02a', '#ffcf48', '#ffef9a', '#fffbe0'];
  RINGS.add('flame', {
    name: 'Living fire', group, about: 'Flames lick outward and embers rise.',
    draw(p, { r, n, t, wake, color }) {
      const N = 2 * p.count(23), grow = 20 + n * 0.8 + 5 * wake, E = p.count(wake ? 13 : 26), G = p.count(26);
      const H = Array.from({ length: N }, (_, i) => grow * (i % 2 ? 0.55 : 0.85 + 0.15 * p.rnd(i)) * (0.82 + 0.18 * sin(t * (2.2 + 1.8 * p.rnd(i + 40)) + i * 2.4)) + sin(t * 4.7 + i * 1.7));
      const lean = Array.from({ length: N }, (_, i) => sin(t * (1.3 + p.rnd(i + 7)) + i * 1.9) * 0.5 + 0.35);
      each(r, 0, 27, (x, y, an, d) => { // each tongue is a leaf that sways more toward its tip; heat is how deep a pixel lies inside it
        const u = an / TAU * N, c = floor(u); let heat = 0;
        for (let i = c - 1; i <= c + 2; i++) { const j = mod(i, N), h = H[j], q = d / h; if (q >= 1) continue; const w = (i % 2 ? 0.75 : 1.05) * (1 - q) ** 1.1 * (0.8 + 0.6 * q), m = 1 - abs(u - i - 0.5 - (lean[j] + 0.18 * sin(q * 5 - t * 6 + j)) * q * q * 1.5) / w; if (m > 0) heat = max(heat, min(1, m * 1.4) * (1 - q * 0.7)); }
        if (heat > 0.03) p.dot(x, y, pick(FIRE, heat * (0.98 + 0.06 * wake) + 0.05 * sin(d * 0.9 - t * 7 + c * 2)));
      });
      for (let i = 0; i < G; i++) carve(p, UP + i * TAU / G, r + 4, 5, true, (u, v, lu, lv) => { const e = abs(u) * 0.95 + abs(v) * 0.8; if (e > 3.6) return 0; const l = u * lu + v * lv; return l > 1.6 ? '#ffffff' : l > 0.3 ? color[0] : l > -1.4 ? color[1] : color[2]; });
      for (let i = 0; i < E; i++) {
        const q = t * (0.3 + 0.2 * p.rnd(i)) + p.rnd(i + 9), f = mod(q, 1), an = (i + p.rnd(i + floor(q) * 31)) / E * TAU + sin(t * 1.7 + i) * 0.04, far = r + 11 + f * 15, x = cos(an) * far, y = sin(an) * far, c = i % 2 ? f < 0.5 ? color[0] : color[1] : f < 0.5 ? '#ffe27a' : '#ff7a2a';
        p.dot(x, y, c); if (f < 0.6) { p.dot(x + 1, y, c); p.dot(x, y + 1, c); p.dot(x + 1, y + 1, c); }
      }
      p.glow(r + 8, 20, '#ff5a1e', 0.35 + 0.35 * wake);
    },
  });

  // ---- bones ----
  const BONE = ['#6f5c49', '#a08c6c', '#cdbb95', '#ebdfc0', '#fffaea'];
  RINGS.add('bones', {
    name: 'Restless bones', group, about: 'A spine with skulls whose eyes glow.',
    draw(p, { r, n, t, wake, color }) {
      const K = n < 2 ? 4 : p.count(72), gap = TAU / K, side = 10 / (r + 6), V = max(2, round((gap - 2 * side) * (r + 6) / 9.5));
      each(r, 3, 7, (x, y, an, d) => p.dot(x, y, d < 4 ? color[2] : mod(an * 3 - t * 0.8, TAU / K * 3) < 0.6 + wake ? color[0] : color[1])); // the light that holds the bones together
      for (let i = 0; i < K; i++) for (let v = 0; v < V; v++) {
        const an = UP + i * gap + side + (gap - 2 * side) * (v + 0.5) / V, far = r + 6 + sin(t * 1.4 - an * 3) * 1.3;
        carve(p, an, far, 12, true, (u, v, lu, lv) => {
          if (v > -5 && v <= 1) { const w = 3.1 + abs(v + 2) * 0.35; return abs(u) < w ? pick(BONE, 0.62 + 0.13 * u * lu + 0.1 * (v + 2) * lv - (abs(v + 2) < 0.6 ? 0.12 : 0)) : 0; }
          const q = u + (v - 1) * 0.35, w = v < 4 ? 4.6 - abs(v - 2.5) * 1.6 : 1.9 - (v - 4) * 0.16; return v > 1 && v < 10 && abs(q) < w ? pick(BONE, 0.6 + 0.16 * q * lu + 0.12 * lv) : 0;
        });
      }
      for (let i = 0; i < K; i++) { // skulls stay upright
        const a = UP + i * gap, X = cos(a) * (r + 9), Y = sin(a) * (r + 9), talk = wake > 0.4 ? max(0, sin(t * 7 + i * 2.1)) * 2.4 * (sin(t * 1.1 + i * 1.7) > 0 ? 1 : 0) : 0, beat = 0.5 + 0.5 * sin(t * 1.8 + i * 1.3);
        const at = (dy) => [Math.atan2(Y + dy, X), hypot(X, Y + dy)], eye = 1 + beat * 0.4 + wake * 0.3, L = (u, v) => 0.68 - u * 0.045 + v * 0.045;
        carve(p, ...at(7 + round(talk)), 7, 0, (u, v) => v > 2 || v < -3 || abs(u) > 5 + v * 0.5 ? 0 : v > 0.4 && abs(u) < 3.6 ? mod(u, 2) < 1 ? BONE[4] : BONE[1] : pick(BONE, 0.5 - u * 0.05));
        carve(p, ...at(-1), 11, 0, (u, v) => {
          const dome = hypot(u / 8, (v - 2) / 6.8), cheek = v < 0 && v > -5 && abs(u) < 6.6 + v * 0.35, teeth = v <= -4 && v > -7.5 && abs(u) < 4.3; if (dome > 1 && !cheek && !teeth) return 0;
          const s = hypot((abs(u) - 3.3) / 2.6, (v - 0.2 + abs(u) * 0.12) / 2.3); if (s < 1) { const g = hypot(abs(u) - 3.3, v + 0.3); return g < 0.8 && wake > 0.4 ? '#ffffff' : g < eye * 0.75 ? color[0] : g < eye + 0.3 ? color[1] : '#1c1220'; }
          if (v < -2 && v > -4.6 && abs(u) < (-1.6 - v) * 0.55) return '#3a2a2e'; if (v <= -5) return mod(u, 2) < 1 ? BONE[4] : BONE[1];
          return pick(BONE, L(u, v) - (s < 1.35 ? 0.16 : 0) - (dome > 0.86 && u - v > 0 ? 0.15 : 0));
        });
      }
      p.glow(r + 9, 17, color[1], 0.3 + 0.45 * wake);
    },
  });

  // ---- dragon ---- it faces along the ring, clockwise, its back outward. Its parts are drawn with u: forward, v: outward, bent along the ring
  const GREEN = ['#0c332e', '#14523c', '#1f7a48', '#36a457', '#66cc68', '#b0ee8e'], CREAM = ['#8f6430', '#c79a4c', '#ecca7c', '#fff0b8'], HORN = ['#8c7352', '#cbb486', '#f6ebc8'];
  const SKULL = [-9, 5, -4, 8, 2, 9, 6, 6.6, 11, 4.4, 15, 5.4, 18.5, 4.6, 20.5, 2, 19.5, -0.6, 12, 0, 6, -1.4, 0, -3, -9, -5], JAW = [-6, -2.5, 2, -2.6, 8, -3.4, 14, -2.6, 17, -1, 17.6, -3.4, 14, -6, 7, -7.4, 0, -7.6, -6, -6];
  const FRILL = [-3, 5, -15, 8.5, -10.5, 3, -17, 0.5, -10.5, -1.6, -14, -7.5, -4, -5.5], WING = [1, 0, -2, 9, -7, 14.5, -20, 15, -38, 11.5, -29, 7.8, -32, 2, -22, 3, -21, -4.5, -13.5, -0.5, -10, -6, -5, -3];
  RINGS.add('dragon', {
    name: 'Coiled dragon', group, about: 'A scaled dragon that chases its own tail.',
    draw(p, { r, n, t, wake, color }) {
      const face = t * 0.13 - 0.9, mid = r + 10, L = TAU * mid, k = n < 2 ? 0.8 : n < 4 ? 1 : 1.1, fat = n < 2 ? 6 : 7.2 + n * 0.2, end = L - 20 * k - (n < 2 ? 10 : 16), open = 0.06 + wake * 0.3, big = n < 2 ? 3.9 : 4.5, gap = big * 1.15, skin = p.mix(color[1], color[2], 0.5);
      const wave = (s) => sin(s / L * TAU * (n + 2) - t * 1.3) * (n < 2 ? 0.7 : 1.5) * max(0, min(1, (s - 12) / 30, (end - s) / 30)), wide = (s) => fat * min(1, 0.74 + s / 90, 0.1 + (end - s) / (L * 0.36)); // s: pixels behind the head
      const part = (s, f, size, scale = k) => carve(p, face - s / mid, mid + wave(s), size, true, f, { bend: true, k: scale });
      const fin = L / round(L / 9);
      each(r, -1, 27, (x, y, an, d) => {
        const s = mod(face - an, TAU) * mid, w = wide(s); if (s > end) return; const v = d - 10 - wave(s), l = -(x + y) / (d + r) * 0.7071;
        if (v > w) { const q = mod(s, fin) / fin, h = (n < 2 ? 5 : 6.5) * min(1, w / 5), top = h * (q < 0.75 ? (q / 0.75) ** 1.5 : (1 - q) * 4); if (v < w + top && s > 10) p.dot(x, y, q > 0.68 ? color[0] : v > w + top * 0.5 ? color[1] : color[2]); return; }
        if (v < -w) return; const b = v / w; // -1 is the belly, 1 the back
        if (b < -0.42) return p.dot(x, y, b > -0.52 && w > 3 ? GREEN[0] : mod(s, 5) < 1 && w > 2 ? CREAM[0] : pick(CREAM, 0.62 + 0.35 * l * b + (mod(s, 5) < 2.2 ? 0.2 : 0)));
        let h = 9; for (let m = Math.ceil((s - big) / gap); h > big && m * gap < s + big; m++) { const o = (m & 1) * big * 0.7; h = hypot(s - m * gap, v - o - round((v - o) / (big * 1.4)) * big * 1.4); } // round scales like roof tiles: the one closest to the head lies on top
        p.dot(x, y, pick(GREEN, 0.54 + 0.26 * l * b + 0.08 * (1 - b * b) + (w < 3 ? 0 : h > big - 1 ? -0.3 : h < 1.2 ? 0.14 : 0)));
      });
      part(end, (u, v) => inside([5, 0, 1, 5.5, -13, 0, 1, -5.5], u, v) ? abs(v) < 0.8 ? color[0] : v > 0 ? color[1] : color[2] : 0, 16); // the tip of the tail
      if (n > 1) {
        for (const at of n > 2 ? [0.2, 0.44, 0.64] : [0.24, 0.6]) { // paws that step as it turns
          const go = sin(t * 1.3 + at * 9) * 1.5; part(at * L, (u, v, lu, lv) => {
            for (const [a, b] of [[12, -9], [10.5, -11.5], [7, -12]]) if (line(u, v, 7 + go, -8.5, a + go, b) < 0.8) return HORN[2];
            const h = hypot((u + 2) / 7, (v + 0.5) / 5), a = line(u, v, 2, -4, 7 + go, -8.5); return h < 1 || a < 2.2 ? pick(GREEN, 0.62 + (h < 1 ? 0.05 * ((u + 1) * lu + (v + 1.5) * lv) : 0) - (h > 0.8 && a > 1.4 ? 0.15 : 0)) : 0;
          }, 16, 1);
        }
        for (const at of n > 3 ? [0.13, 0.36] : [n > 2 ? 0.15 : 0.18]) { // folded wings that breathe
          const flap = 0.96 + 0.06 * sin(t * 1.3 + at * 5) + wake * 0.05; part(at * L, (u, v, lu, lv) => {
            v = (v - 1) / flap; const arm = min(line(u, v, 0, 0, -2.5, 8), line(u, v, -2.5, 8, -7, 13.5)); if (arm < 1.6) return arm < 0.8 ? GREEN[4] : GREEN[3]; if (line(u, v, -7, 13.5, -4, 16) < 0.9) return HORN[2];
            if (!inside(WING, u, v)) return 0; const bone = min(line(u, v, -7, 13.5, -38, 11.5), line(u, v, -7, 13.5, -32, 2), line(u, v, -7, 13.5, -21, -4.5), line(u, v, -7, 13.5, -10, -6));
            return bone < 0.75 ? color[0] : bone < 1.7 ? color[2] : hypot(u + 7, v - 13.5) < 13 ? skin : color[1];
          }, 41, 1);
        }
      }
      const horn = (a, b, long) => (u, v, lu, lv) => { const q = (a - u) / long; if (q < 0 || q > 1) return 0; const e = v - b - 8.5 * q + 3.5 * q * q, w = 2.1 * (1 - q) + 0.3; return abs(e) < w ? mod(q * long, 3) < 0.8 ? HORN[0] : e * lv > 0 ? HORN[2] : HORN[1] : 0; };
      part(0, (u, v) => inside(FRILL, u, v) ? min(line(u, v, -3, 1, -15, 8.5), line(u, v, -3, 0, -17, 0.5), line(u, v, -3, -1, -14, -7.5)) < 0.8 ? color[0] : v > 1 ? color[1] : color[2] : 0, 20);
      part(0, horn(3, 6.5, 14), 22);
      const co = cos(open), si = sin(open), jaw = (f) => (u, v, lu, lv) => f((u + 2) * co - (v + 3) * si - 2, (u + 2) * si + (v + 3) * co - 3, lu, lv); // the jaw turns around its hinge
      if (wake) part(0, (u, v) => u > -1 && u < 13 && v < 1 && v > -3 - (u + 2) * si * 1.02 ? u > 3 && abs(v + 1.6 + u * si * 0.6 - sin(u * 0.6) * 0.5) < 0.9 ? '#f0607a' : '#5c1228' : 0, 24);
      part(0, jaw((u, v, lu, lv) => { for (const a of [15, 11, 7]) if (v > -3.4 && v < -0.2 && abs(u - a) < (-0.2 - v) * 0.45 && wake) return '#ffffff'; return inside(JAW, u, v) ? v < -5.4 ? CREAM[2] : v < -4.6 ? GREEN[1] : pick(GREEN, 0.6 + 0.1 * lv) : 0; }), 26);
      part(0, (u, v, lu, lv) => {
        const e = hypot((u - 5) / 2.9, (v - 3.4 - (u - 5) * -0.15) / 1.9); if (e < 1) return abs(u - 5.4) < 0.6 && n > 1 ? '#140c18' : v > 3.4 ? color[0] : color[1]; if (e < 1.5) return v > 5.2 ? GREEN[5] : GREEN[0];
        if (hypot(u - 17.6, v - 3) < 0.95) return GREEN[0]; for (const [a, h] of [[17.5, 4.6], [13.5, 3], [10, 3], [6.5, 2.4]]) if (v < 0.6 && v > 0.4 - h && abs(u - a) < (v - 0.4 + h) * 0.42) return '#ffffff';
        if (!inside(SKULL, u, v)) return 0; return v < 0.9 + min(0, (u - 9) * 0.2) && u > 0 ? GREEN[2] : pick(GREEN, 0.62 + (v > 4 ? 0.2 * lv : 0) + (v > 5.6 - u * 0.1 ? 0.1 : 0) - (u < 0 && mod(u + (floor(v / 3) & 1) * 2.5, 5) < 1 ? 0.25 : 0));
      }, 26);
      part(0, horn(0, 5, 17), 24);
      if (wake) { // breath: a widening cone of flames that flow away from the mouth
        const long = (n < 2 ? 22 : 34 + n * 3) * wake; carve(p, face + (18 * k + long / 2) / mid, mid - 1, Math.ceil(long / 2) + 9, true, (u, v) => {
          const q = (u + long / 2) / long; if (q < 0 || q > 1) return 0; const w = (1.8 + q * 8.5) * min(1, (1 - q) * 3.2) * (0.86 + 0.2 * sin(u * 0.55 - t * 9) + 0.12 * sin(u * 1.1 + v - t * 13)), e = 1 - abs(v + sin(u * 0.25 - t * 6) * q * 2) / w;
          return e > 0 ? pick(FIRE, 1.05 - q * 0.85 - (1 - e) * 0.35) : 0;
        }, { bend: true });
      }
      p.glow(mid, 17, p.mix(color[1], '#ff8a2a', wake * 0.3), 0.25 + 0.4 * wake);
    },
  });
})();
