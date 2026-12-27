// Draws a QR code for a short link (up to 106 letters). QR.svg(text) gives the picture, or '' when the text is too long.
(function (root) {
  'use strict';
  // for sizes 1 to 6, middle error correction: [data bytes in a block, repair bytes in a block, blocks]
  const SIZES = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]];
  const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x > 255) x ^= 285; }
  const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
  function repair(data, n) {
    let gen = [1]; for (let i = 0; i < n; i++) { const next = [...gen, 0]; gen.forEach((g, j) => { next[j + 1] ^= mul(g, EXP[i]); }); gen = next; }
    const rest = [...data, ...Array(n).fill(0)]; for (let i = 0; i < data.length; i++) { const k = rest[i]; if (k) gen.forEach((g, j) => { rest[i + j] ^= mul(g, k); }); } return rest.slice(data.length);
  }
  const MASK = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => (r * c) % 2 + (r * c) % 3, (r, c) => ((r * c) % 2 + (r * c) % 3) % 2, (r, c) => ((r + c) % 2 + (r * c) % 3) % 2];
  // how hard a pattern is to read; the mask with the lowest score wins
  function score(m) {
    const n = m.length; let s = 0, dark = 0;
    for (const at of [(i, j) => m[i][j], (i, j) => m[j][i]]) for (let i = 0; i < n; i++) {
      let run = 0, was = -1, line = ''; for (let j = 0; j < n; j++) { const v = at(i, j); line += v; if (v === was) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else { was = v; run = 1; } }
      for (let j = 0; j + 11 <= n; j++) { const p = line.slice(j, j + 11); if (p === '10111010000' || p === '00001011101') s += 40; }
    }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { dark += m[r][c]; if (r && c && m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1]) s += 3; }
    return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  }
  // rows of 0 and 1. mask: only for tests
  function make(text, mask) {
    const bytes = [...new TextEncoder().encode(text)], v = SIZES.findIndex(([d, , b]) => d * b - 2 >= bytes.length); if (v < 0) return null;
    const [D, E, B] = SIZES[v], n = 21 + v * 4, bits = []; const put = (x, k) => { for (let i = k - 1; i >= 0; i--) bits.push(x >> i & 1); };
    put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8)); put(0, 4); const all = []; for (let i = 0; i < bits.length; i += 8) all.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; all.length < D * B; i++) all.push(i % 2 ? 17 : 236);
    const data = Array.from({ length: B }, (_, i) => all.slice(i * D, i * D + D)), fix = data.map((d) => repair(d, E)), out = [];
    for (let i = 0; i < D; i++) data.forEach((d) => out.push(d[i])); for (let i = 0; i < E; i++) fix.forEach((d) => out.push(d[i]));
    const base = Array.from({ length: n }, () => Array(n).fill(null)), box = (r, c, size, f) => { for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) if (base[r + i] && base[r + i][c + j] !== undefined) base[r + i][c + j] = f(i, j); };
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) box(r - 1, c - 1, 9, (i, j) => { const d = Math.max(Math.abs(i - 4), Math.abs(j - 4)); return +(d !== 2 && d !== 4); });
    if (v) box(n - 9, n - 9, 5, (i, j) => +(Math.max(Math.abs(i - 2), Math.abs(j - 2)) !== 1));
    for (let i = 8; i < n - 8; i++) base[6][i] = base[i][6] = +(i % 2 === 0);
    const info = (m, k) => { let f = k << 10; for (let i = 14; i > 9; i--) if (f >> i & 1) f ^= 0x537 << (i - 10); f = (k << 10 | f) ^ 0x5412; // error correction M is 00
      for (let i = 0; i < 15; i++) { const b = f >> i & 1; m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = b; m[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = b; } m[n - 8][8] = 1; };
    info(base, 0); const free = base.map((r) => r.map((x) => x === null)); let i = 0, up = true;
    for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let k = 0; k < n; k++) { const r = up ? n - 1 - k : k; for (const x of [c, c - 1]) if (free[r][x]) { base[r][x] = i < out.length * 8 ? out[i >> 3] >> (7 - i % 8) & 1 : 0; i++; } } up = !up; }
    const all8 = MASK.map((f, k) => { const m = base.map((row, r) => row.map((x, c) => (free[r][c] ? x ^ +(f(r, c) === 0) : x))); info(m, k); return m; });
    if (mask !== undefined) return all8[mask]; const s = all8.map(score); return all8[s.indexOf(Math.min(...s))];
  }
  const svg = (text) => { const m = make(text); if (!m) return ''; const n = m.length + 8; return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code to join the game"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#101a40" d="${m.map((row, r) => row.map((x, c) => (x ? `M${c + 4} ${r + 4}h1v1h-1z` : '')).join('')).join('')}"/></svg>`; };
  if (typeof module !== 'undefined') module.exports = { make, svg }; else root.QR = { make, svg };
})(this);
