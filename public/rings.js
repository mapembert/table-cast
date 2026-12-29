// Table Cast rings: the pixel art under a hero, a monster or a mini. Everything is drawn here in code, no image files. Global `RINGS`.
//
//   RINGS.draw(ctx, key, x, y, size, { squares, t, wake, color, fade })   x, y: top left of the creature's space. size: one square on the screen.
//       squares: 1 to 4, how many squares wide the creature is (Large 2, Huge 3, Gargantuan 4). t: seconds. wake: 0 quiet, 1 its turn. color: 0..5 or a hex string.
//       fade: 0..1, how strong the ring is while it waits (RINGS.FADE if left out). On its turn it is always full.
//   RINGS.LIST   { key: { name, group, about, draw } }, filled by the files rings-*.js with RINGS.add(key, def)
//
// 48 art pixels to a square, twice as fine as sprites.js. A larger creature gets a longer ring with MORE on it, never bigger pixels.
//
// def.draw(p, o) paints one frame. o = { n: squares, r: the radius of the creature's space (24 * n), band: how far the ring may reach outside it (18 to 24),
//       t: seconds, wake: 0..1, color: [light, mid, dark] of the player, len: 2 * PI * r }. Angles are in radians, 0 is right, clockwise. far: art pixels from the center.
//   p.dot(x, y, color, a)              one pixel; 0, 0 is the center of the creature
//   p.at(angle, far, color, a)         one pixel on a circle
//   p.arc(far, color, a, from, to)     a closed pixel circle, or a part of it
//   p.stamp(rows, colors, angle, far, turn)   small art from text rows (' ' is empty, colors maps each letter), its middle at that place. turn: false upright, true its top points outward, or an angle
//   p.glow(far, wide, color, a)        a soft band in steps, behind everything drawn so far
//   p.count(gap)                       how many things fit around the ring, `gap` pixels apart
//   p.rnd(i)                           0..1, always the same for the same i
// def.outline: false switches off the dark edge that is put around solid pixels.
window.RINGS = (() => {
  'use strict';
  const G = 48, EDGE = 28, FADE = 0.4, FPS = 12, INK = [23, 17, 28], LIST = {};
  const COLORS = (window.S && S.COLORS || [{ hex: '#ff6b6b' }]).map((c) => c.hex), memo = new Map();
  const rgb = (c) => { let v = memo.get(c); if (!v) memo.set(c, v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))); return v; };
  const mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return '#' + p.map((n, i) => Math.round(n + (q[i] - n) * k).toString(16).padStart(2, '0')).join(''); };
  const shades = (c) => { const h = typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : COLORS[c] || COLORS[0]; return [mix(h, '#ffffff', 0.45), h, mix(h, '#180c38', 0.45)]; };
  const rnd = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  function pen(W) {
    const C = W / 2, hard = new Uint8Array(W * W), px = new Float32Array(W * W * 4); // r, g, b, a (0..1), a painted "over" what is there
    const put = (x, y, c, a = 1) => { const i = Math.round(x + C - 0.5), j = Math.round(y + C - 0.5); if (!(a > 0) || i < 0 || j < 0 || i >= W || j >= W) return; if (a > 1) a = 1; if (a > 0.6) hard[j * W + i] = 1; const k = (j * W + i) * 4, [r, g, b] = rgb(c), was = px[k + 3], now = a + was * (1 - a); px[k] = (r * a + px[k] * was * (1 - a)) / now; px[k + 1] = (g * a + px[k + 1] * was * (1 - a)) / now; px[k + 2] = (b * a + px[k + 2] * was * (1 - a)) / now; px[k + 3] = now; };
    const under = (k, c, a) => { const was = px[k + 3], now = was + a * (1 - was); if (now <= was) return; for (let q = 0; q < 3; q++) px[k + q] = (px[k + q] * was + c[q] * a * (1 - was)) / now; px[k + 3] = now; };
    const p = {
      dot: put, rnd, mix, at: (an, far, c, a) => { far -= 0.01; put(Math.cos(an) * far, Math.sin(an) * far, c, a); },
      arc(far, c, a = 1, from = 0, to = Math.PI * 2) { far -= 0.01; const m = Math.ceil(far * Math.abs(to - from) * 2), seen = new Set(); for (let i = 0; i <= m; i++) { const an = from + (to - from) * i / m, x = Math.round(Math.cos(an) * far + C - 0.5), y = Math.round(Math.sin(an) * far + C - 0.5), k = y * W + x; if (!seen.has(k)) { seen.add(k); put(x - C + 0.5, y - C + 0.5, c, a); } } },
      stamp(rows, colors, an, far, turn = true, a = 1) {
        const h = rows.length, w = Math.max(...rows.map((r) => r.length)), rot = turn === false ? 0 : turn === true ? an + Math.PI / 2 : turn, co = Math.cos(rot), si = Math.sin(rot), cx = Math.cos(an) * far, cy = Math.sin(an) * far, R = Math.ceil(Math.hypot(w, h) / 2) + 1;
        const bx = Math.round(cx + C - 0.5) - C + 0.5, by = Math.round(cy + C - 0.5) - C + 0.5; // asks for every pixel of the picture which letter falls on it, so turning leaves no holes
        for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const u = Math.floor(x * co + y * si + w / 2), v = Math.floor(-x * si + y * co + h / 2), ch = (rows[v] || '')[u]; if (ch && ch !== ' ' && colors[ch]) put(bx + x, by + y, colors[ch], a); }
      },
      glow(far, wide, c, a = 0.5) { const q = rgb(c); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const d = 1 - Math.abs(Math.hypot(x + 0.5 - C, y + 0.5 - C) - far) / wide; if (d > 0) under((y * W + x) * 4, q, a * Math.ceil(d * 4) / 4); } },
      count: (gap) => Math.max(3, Math.round(p.len / gap)),
      outline() { for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!hard[i] && ((x && hard[i - 1]) || (x < W - 1 && hard[i + 1]) || (y && hard[i - W]) || (y < W - 1 && hard[i + W]))) { const k = i * 4; for (let q = 0; q < 3; q++) px[k + q] = INK[q]; px[k + 3] = 0.85; } } },
      out(g) { const im = g.createImageData(W, W); for (let i = 0; i < px.length; i += 4) { im.data[i] = px[i]; im.data[i + 1] = px[i + 1]; im.data[i + 2] = px[i + 2]; im.data[i + 3] = px[i + 3] * 255; } g.putImageData(im, 0, 0); },
    };
    return p;
  }

  const kept = new Map(); // the last pictures, by what is on them
  function frame(key, n, step, wake, color) {
    const id = [key, n, step, wake, color].join(); let c = kept.get(id); if (c) { kept.delete(id); kept.set(id, c); return c; }
    const W = n * G + EDGE * 2, p = pen(W), def = LIST[key], r = n * G / 2; p.len = Math.PI * 2 * (r + 8);
    def.draw(p, { n, r, band: Math.min(24, 16 + n * 2), t: step / FPS, wake, color: shades(color), len: p.len }); if (def.outline !== false) p.outline();
    c = document.createElement('canvas'); c.width = c.height = W; p.out(c.getContext('2d')); kept.set(id, c); if (kept.size > 80) kept.delete(kept.keys().next().value); return c;
  }
  return {
    LIST, G, EDGE, FADE,
    add(key, def) { LIST[key] = def; },
    draw(g, key, x, y, size, { squares = 1, t = 0, wake = 0, color = 0, fade = FADE } = {}) {
      if (!LIST[key]) return; const n = Math.max(1, Math.min(4, Math.round(squares))), c = frame(key, n, Math.floor(t * FPS + 1e-6), Math.round(wake * 4) / 4, color), e = EDGE * size / G, smooth = g.imageSmoothingEnabled, alpha = g.globalAlpha;
      g.globalAlpha = alpha * (fade + (1 - fade) * wake); g.imageSmoothingEnabled = size < G * 2; g.imageSmoothingQuality = 'high'; g.drawImage(c, x - e, y - e, n * size + e * 2, n * size + e * 2); g.imageSmoothingEnabled = smooth; g.globalAlpha = alpha;
    },
  };
})();
