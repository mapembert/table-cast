// Maps from the DM's own pictures: loading them, lining up the grid, and the blackout.
//
// MAPEDIT.add(files, key, say)   Sends pictures (or a PDF that holds one) to the game. Resolves to the new maps [{ id, key }]. say(text) tells how it goes.
// MAPEDIT.open(map, key, done)   The editor over the whole page. map: as in MAPS. done(id, go) after Save; go: the DM wants to play there now.
(function () {
  'use strict';
  const MAXPX = 4096, MAXAREA = 16e6, SIDE = 100; // what a tablet can still draw
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const WHY = { key: 'This page is no longer the dungeon master.', picture: 'This is not a picture that works here.', size: 'The picture is too large.', full: 'There is no room for more pictures on the server.', many: 'A game can have 30 maps. Remove one first.', bad: 'That did not work. Try again.' };
  async function post(url, key, body) { let r, o = {}; try { r = await fetch(url, { method: 'POST', headers: { 'x-dm-key': key }, body }); } catch { throw new Error('No connection to the game.'); } try { o = await r.json(); } catch { /* no words */ } if (!r.ok) throw new Error(WHY[o.error] || (r.status === 404 ? 'The game server is an older version. Press "Restart game".' : r.status === 413 ? WHY.size : WHY.bad)); return o; }

  // ---- loading ----
  // The largest JPEG inside a PDF. Scans and exported map pictures are kept like that; a drawing made of lines is not a picture.
  function fromPdf(buf) {
    const b = new Uint8Array(buf), txt = new TextDecoder('latin1').decode(b); let best = null, at = 0;
    while ((at = txt.indexOf('/DCTDecode', at)) >= 0) { const s = txt.indexOf('stream', at), e = s < 0 ? -1 : txt.indexOf('endstream', s); at += 10; if (e < 0 || s - at > 2000) continue; let i = s + 6; while (i < e && (b[i] === 13 || b[i] === 10)) i++; if (b[i] === 0xff && b[i + 1] === 0xd8 && (!best || e - i > best[1] - best[0])) best = [i, e]; }
    return best && new Blob([b.slice(...best)], { type: 'image/jpeg' });
  }
  async function load(file) { // as a JPEG that is not too large, without what a camera or program wrote into the file
    let blob = file; if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) { blob = fromPdf(await file.arrayBuffer()); if (!blob) throw new Error('This PDF has no picture that can be taken out. Save the page as a JPG or PNG first.'); }
    const url = URL.createObjectURL(blob), img = new Image(); try { img.src = url; await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error(WHY.picture); }
    const W = img.naturalWidth, H = img.naturalHeight, k = Math.min(1, MAXPX / Math.max(W, H), Math.sqrt(MAXAREA / (W * H))), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)); const o = { blob: out, iw: c.width, ih: c.height }; c.width = 0; if (!out) throw new Error(WHY.size); return o;
  }
  const size = (g, iw, ih) => [Math.ceil((iw - g.x) / g.s - 0.01), Math.ceil((ih - g.y) / g.s - 0.01)];
  async function add(files, key, say) {
    const l = [...files], out = []; let n = 0; for (const f of l) {
      say(`Loading ${l.length > 1 ? `${++n} of ${l.length}: ` : ''}${f.name}`); const { blob, iw, ih } = await load(f), { img } = await post('mapimg', key, blob), g = { x: 0, y: 0, s: Math.max(iw, ih) / 40 }, [w, h] = size(g, iw, ih);
      out.push(await post('mapdata', key, JSON.stringify({ name: f.name.replace(/\.[^.]*$/, '').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase()), img, iw, ih, grid: g, lines: true, mask: Array(h * 4).fill('0'.repeat(w)), marks: {}, start: null })));
    } return out;
  }

  // ---- the editor ----
  const TOOLS = [['erase', 'Uncover', 'Paint where the players can walk. The blackout goes away there.'], ['room', 'Room', 'Drag over a room: whole squares are uncovered.'], ['black', 'Black out', 'Paint the darkness back.'], ['door', 'Door', 'Tap a square: a closed door. Tap again to take it away.'], ['slow', 'Slow ground', 'Tap squares with rubble or water. They cost double.'], ['start', 'Start', 'Tap where the heroes begin.'], ['move', 'Move', 'Drag the map. Two fingers or the wheel always do that too.']];
  const SIZES = [[0.25, '¼'], [1, '1'], [2, '2'], [4, '4']];
  let dlg = null;
  // The map comes turned the way the DM set it. The editor works on the picture as it is, and only turns what is on the screen.
  function flat(map) { const p = map.pic, q = (4 - (p.turn || 0)) % 4, at = (x, y) => S.spin(x, y, map.w, map.h, q); return { ...p, mask: S.spinMask(p.mask, q), marks: Object.fromEntries(Object.entries(p.marks).map(([k, m]) => [at(...k.split(',').map(Number)).join(), m])), start: p.start && at(...p.start) }; }
  function open(map, key, done) {
    if (dlg) dlg.remove(); const p = flat(map), box = dlg = document.createElement('dialog'); box.className = 'mapedit'; box.setAttribute('aria-label', 'Map editor');
    let step = p.mask.some((r) => /[^0]/.test(r)) ? 'paint' : 'grid', g = { x: p.x, y: p.y, s: p.s }, [w, h] = size(g, p.iw, p.ih), bits = new Uint8Array(w * h * 16), marks = { ...p.marks }, start = p.start, lines = p.lines, turn = p.turn || 0, name = map.name, n = 5, tool = 'erase', brush = 1, gridTool = 'box', dirty = false, past = [], busy = '', wrong = '';
    p.mask.forEach((r, y) => { for (let x = 0; x < w * 4; x++) if (parseInt(r[x >> 2], 16) >> (3 - (x & 3)) & 1) bits[y * w * 4 + x] = 1; });
    box.innerHTML = '<div class="me"><header><div class="tabs" role="tablist"><button type="button" role="tab" data-m="step" data-v="grid">1. Grid</button><button type="button" role="tab" data-m="step" data-v="paint">2. Blackout</button><button type="button" role="tab" data-m="step" data-v="save">3. Save</button></div><button type="button" class="un" data-m="undo" title="Undo (Ctrl+Z)">Undo</button><button type="button" class="x" data-m="close" aria-label="Close">✕</button></header><div class="mc"><canvas></canvas></div><footer></footer></div>';
    document.body.append(box); const cv = box.querySelector('canvas'), c = cv.getContext('2d'), foot = box.querySelector('footer'), img = new Image(); let W = 0, H = 0, dpr = 1, v = null, raf = 0, drag = null, over = null, shade = null;
    const draw = () => { if (!raf) raf = requestAnimationFrame(paint); }; img.onload = () => { fit(); draw(); }; img.src = 'mapimg/' + p.img;
    function fit() { const W0 = W, H0 = H, r = cv.parentElement.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); W = cv.width = Math.round(r.width * dpr); H = cv.height = Math.round(r.height * dpr); if (turn % 2) [W, H] = [H, W]; if (v) { if (turn > 1) v.x += W - W0; if (turn === 1 || turn === 2) v.y += H - H0; } if (!v && W && H) { const k = Math.min(W / p.iw, H / p.ih) * 0.97; v = { k, x: (W - p.iw * k) / 2, y: (H - p.ih * k) / 2 }; } draw(); }
    // W, H, v and every point are for the picture as it lies; the canvas itself is turned.
    const toPic = (q) => [(q[0] - v.x) / v.k, (q[1] - v.y) / v.k], cell = (q) => { const [x, y] = toPic(q); return [Math.floor((x - g.x) / g.s), Math.floor((y - g.y) / g.s)]; }, inside = ([x, y]) => x >= 0 && y >= 0 && x < w && y < h;
    function cover() { if (shade) return shade; const k = document.createElement('canvas'); k.width = w * 4; k.height = h * 4; const q = k.getContext('2d'), d = q.createImageData(k.width, k.height); for (let i = 0; i < bits.length; i++) if (!bits[i]) d.data[i * 4 + 3] = 205; q.putImageData(d, 0, 0); return shade = k; }
    function paint() {
      raf = 0; if (!v) return; const S1 = (x) => v.x + x * v.k, S2 = (y) => v.y + y * v.k, z = g.s * v.k, X = (x) => S1(g.x + x * g.s), Y = (y) => S2(g.y + y * g.s); c.setTransform(...[[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, H, 0], [-1, 0, 0, -1, W, H], [0, -1, 1, 0, 0, W]][turn]); c.fillStyle = '#0d0e13'; c.fillRect(0, 0, W, H); c.imageSmoothingEnabled = true; c.drawImage(img, S1(0), S2(0), p.iw * v.k, p.ih * v.k);
      if (step !== 'grid') { c.imageSmoothingEnabled = false; c.drawImage(cover(), X(0), Y(0), w * z, h * z); }
      const net = (x0, y0, nx, ny, s, color, wide) => { c.strokeStyle = color; c.lineWidth = wide; c.beginPath(); for (let i = 0; i <= nx; i++) { c.moveTo(x0 + i * s, y0); c.lineTo(x0 + i * s, y0 + ny * s); } for (let i = 0; i <= ny; i++) { c.moveTo(x0, y0 + i * s); c.lineTo(x0 + nx * s, y0 + i * s); } c.stroke(); };
      if (z > 3 * dpr && !(step === 'grid' && drag && drag.box)) net(X(0), Y(0), w, h, z, step === 'grid' ? 'rgba(214,30,120,.8)' : 'rgba(80,150,255,.45)', step === 'grid' ? 1.4 * dpr : dpr);
      if (step !== 'grid') {
        for (const [k, m] of Object.entries(marks)) { const [x, y] = k.split(',').map(Number); c.fillStyle = m === '+' ? 'rgba(154,100,51,.95)' : 'rgba(190,120,50,.45)'; c.fillRect(X(x) + z * 0.12, Y(y) + z * (m === '+' ? 0.3 : 0.12), z * 0.76, z * (m === '+' ? 0.4 : 0.76)); }
        if (start) { c.fillStyle = '#58d68d'; c.strokeStyle = '#0d0e13'; c.lineWidth = 2 * dpr; c.beginPath(); c.arc(X(start[0] + 0.5), Y(start[1] + 0.5), Math.max(7 * dpr, z * 0.38), 0, 7); c.fill(); c.stroke(); c.fillStyle = '#0d0e13'; c.font = `800 ${Math.max(10 * dpr, z * 0.45)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(X(start[0] + 0.5), Y(start[1] + 0.5)); c.rotate(-turn * Math.PI / 2); c.fillText('S', 0, z * 0.02); c.restore(); }
      }
      if (drag && drag.box) { const [a, b] = [drag.box, toPic(drag.at)], s = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])), x = b[0] < a[0] ? a[0] - s : a[0], y = b[1] < a[1] ? a[1] - s : a[1]; c.fillStyle = 'rgba(214,30,120,.14)'; c.fillRect(S1(x), S2(y), s * v.k, s * v.k); net(S1(x), S2(y), n, n, s * v.k / n, '#e0247f', 2 * dpr); }
      if (drag && drag.room) { const [a, b] = [drag.room, cell(drag.at)], x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]); c.strokeStyle = '#ffd35c'; c.lineWidth = 3 * dpr; c.strokeRect(X(x), Y(y), (Math.abs(a[0] - b[0]) + 1) * z, (Math.abs(a[1] - b[1]) + 1) * z); }
      if (over && step === 'paint' && (tool === 'erase' || tool === 'black')) { c.strokeStyle = tool === 'erase' ? '#ffd35c' : '#ff8a75'; c.lineWidth = 2 * dpr; c.beginPath(); c.arc(...over, brush * z / 2, 0, 7); c.stroke(); }
    }
    // ---- changes ----
    const keep = () => { past.push({ bits: bits.slice(), marks: { ...marks }, start, g: { ...g }, w, h, turn, lines }); if (past.length > 60) past.shift(); dirty = true; };
    const undo = () => { const l = past.pop(); if (!l) return; if (l.turn !== turn) v = null; ({ bits, marks, start, g, w, h, turn, lines } = l); shade = null; drag = null; wrong = ''; };
    function regrid(q) { // the same places stay uncovered under the new grid
      keep();
      q.s = clamp(q.s, Math.max(p.iw, p.ih) / (SIDE - 1.01), Math.min(p.iw, p.ih) / 3.2); for (const k of ['x', 'y']) { q[k] = ((q[k] % q.s) + q.s) % q.s; if (q[k] > 0) q[k] -= q.s; } const [w2, h2] = size(q, p.iw, p.ih), b2 = new Uint8Array(w2 * h2 * 16);
      const to = ([x, y]) => [Math.floor((g.x + (x + 0.5) * g.s - q.x) / q.s), Math.floor((g.y + (y + 0.5) * g.s - q.y) / q.s)], fits = ([x, y]) => x >= 0 && y >= 0 && x < w2 && y < h2;
      if (bits.some(Boolean)) for (let y = 0; y < h2 * 4; y++) for (let x = 0; x < w2 * 4; x++) { const a = Math.floor(((q.x + (x + 0.5) * q.s / 4) - g.x) / g.s * 4), b = Math.floor(((q.y + (y + 0.5) * q.s / 4) - g.y) / g.s * 4); if (a >= 0 && b >= 0 && a < w * 4 && b < h * 4 && bits[b * w * 4 + a]) b2[y * w2 * 4 + x] = 1; }
      marks = Object.fromEntries(Object.entries(marks).map(([k, m]) => [to(k.split(',').map(Number)), m]).filter(([k]) => fits(k)).map(([k, m]) => [k.join(), m])); start = start && fits(to(start)) ? to(start) : null; g = q; [w, h, bits, shade, dirty] = [w2, h2, b2, null, true]; draw();
    }
    function dab(a, b) { // the brush, from one point of the picture to the next
      const on = tool === 'erase' ? 1 : 0, sq = (p) => [(p[0] - g.x) / g.s, (p[1] - g.y) / g.s]; S.dab(w, h, sq(a), sq(b), brush, (x, y) => { bits[y * w * 4 + x] = on; });
      shade = null; draw();
    }
    const whole = ([x, y], on) => { for (let b = y * 4; b < y * 4 + 4; b++) bits.fill(on, b * w * 4 + x * 4, b * w * 4 + x * 4 + 4); shade = null; };
    function tapCell(q) { const k = q.join(); if (!inside(q)) return; keep(); if (tool === 'start') { start = q; whole(q, 1); delete marks[k]; } else { const m = tool === 'door' ? '+' : '~'; if (marks[k] === m) delete marks[k]; else { marks[k] = m; whole(q, 1); } } draw(); }
    // ---- fingers ----
    const at = (e) => { const r = cv.getBoundingClientRect(); const x = (e.clientX - r.left) * dpr, y = (e.clientY - r.top) * dpr; return [[x, y], [y, H - x], [W - x, H - y], [W - y, x]][turn]; }, fingers = new Map(); let pinch = null;
    const two = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])) }; }, zoom = (k, x, y) => { k = clamp(k, Math.min(W / p.iw, H / p.ih) * 0.5, 8 * dpr); v = { k, x: x - (x - v.x) * k / v.k, y: y - (y - v.y) * k / v.k }; draw(); };
    cv.addEventListener('pointerdown', (e) => {
      if (!v || (e.pointerType === 'mouse' && e.button > 1)) return; try { cv.setPointerCapture(e.pointerId); } catch { /* a made-up event */ } const q = at(e); fingers.set(e.pointerId, q);
      if (fingers.size === 2) { if (drag && drag.brush) { undo(); bar(); } drag = null; pinch = two(); return draw(); } if (fingers.size > 2) return;
      const t = step === 'grid' ? gridTool : step === 'paint' ? tool : 'move'; if (t === 'move' || e.button === 1) drag = { pan: q }; else if (t === 'box') drag = { box: toPic(q), at: q }; else if (t === 'room') drag = { room: cell(q), at: q }; else if (t === 'erase' || t === 'black') { keep(); drag = { brush: toPic(q) }; dab(drag.brush, drag.brush); } else drag = { tap: cell(q) }; draw();
    });
    cv.addEventListener('pointermove', (e) => {
      const q = at(e); over = e.pointerType === 'mouse' ? q : null; if (!fingers.has(e.pointerId)) return draw(); const was = fingers.get(e.pointerId); fingers.set(e.pointerId, q);
      if (pinch && fingers.size === 2) { const m = two(); v.x += m.x - pinch.x; v.y += m.y - pinch.y; zoom(v.k * m.d / pinch.d, m.x, m.y); pinch = m; return; } if (!drag) return;
      if (drag.pan) { v.x += q[0] - was[0]; v.y += q[1] - was[1]; } else if (drag.brush) { const b = toPic(q); dab(drag.brush, b); drag.brush = b; } else drag.at = q; draw();
    });
    const up = (e) => {
      if (!fingers.delete(e.pointerId)) return; const d = drag, q = at(e); drag = null; if (pinch) { if (fingers.size < 2) pinch = null; return; } if (!d || e.type === 'pointercancel') return draw();
      if (d.box) { const b = toPic(q), s = Math.max(Math.abs(b[0] - d.box[0]), Math.abs(b[1] - d.box[1])); if (s / n * v.k < 4 * dpr) { wrong = 'Drag further: over the whole box.'; bar(); } else { wrong = ''; regrid({ x: b[0] < d.box[0] ? d.box[0] - s : d.box[0], y: b[1] < d.box[1] ? d.box[1] - s : d.box[1], s: s / n }); bar(); } }
      else if (d.room) { const b = cell(q); keep(); for (let y = Math.max(0, Math.min(d.room[1], b[1])); y <= Math.min(h - 1, Math.max(d.room[1], b[1])); y++) for (let x = Math.max(0, Math.min(d.room[0], b[0])); x <= Math.min(w - 1, Math.max(d.room[0], b[0])); x++) whole([x, y], 1); bar(); }
      else if (d.tap) { const b = cell(q); if (b.join() === d.tap.join()) tapCell(b); bar(); } else if (d.brush) bar(); draw();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { over = null; draw(); }); cv.addEventListener('wheel', (e) => { e.preventDefault(); if (v) zoom(v.k * Math.pow(1.0016, -clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240)), ...at(e)); }, { passive: false });
    // ---- the buttons ----
    const mask = () => Array.from({ length: h * 4 }, (_, y) => { let r = ''; for (let x = 0; x < w; x++) { const i = y * w * 4 + x * 4; r += (bits[i] * 8 + bits[i + 1] * 4 + bits[i + 2] * 2 + bits[i + 3]).toString(16); } return r; }), floor = () => S.picTiles(mask(), w, h, marks).join('').replace(/[^.~]/g, '').length;
    const b1 = (m, val, text, on, more = '') => `<button type="button" data-m="${m}" data-v="${esc(val)}"${on == null ? '' : ` aria-pressed="${on}"`}${more}>${text}</button>`;
    const turner = () => `<div class="r rot"><span>Rotation</span>${b1('turn', 3, '↺ Left', null, ' aria-label="Turn the map a quarter to the left"')}${b1('turn', 1, '↻ Right', null, ' aria-label="Turn the map a quarter to the right"')}<small>${turn ? `Turned ${turn * 90}°` : 'Not turned'}</small></div>`;
    function bar() {
      for (const t of box.querySelectorAll('[data-m=step]')) t.setAttribute('aria-selected', t.dataset.v === step); box.querySelector('.un').disabled = !past.length; const f = step === 'save' ? floor() : 0;
      foot.innerHTML = step === 'grid' ? `<p>${wrong ? `<b class="bad">${esc(wrong)}</b>` : `Find printed squares on the map and drag a box over <b>${n} by ${n}</b> of them. The pink grid must lie on the printed one, also far away from the box.`}</p>
          <div class="r"><span>Box</span>${[1, 3, 5, 10].map((k) => b1('n', k, `${k}×${k}`, gridTool === 'box' && n === k)).join('')}${b1('gt', 'move', 'Move', gridTool === 'move')}${turner()}</div>
          <div class="r"><span>Fine</span>${[...[['←', 'Grid to the left'], ['↑', 'Grid up'], ['→', 'Grid to the right'], ['↓', 'Grid down']].map((t, i) => [...[['x', -1], ['y', -1], ['x', 1], ['y', 1]][(i - turn + 4) % 4], ...t]), ['s', -1, '−', 'Smaller squares'], ['s', 1, '+', 'Larger squares']].map(([k, d, t, l]) => `<button type="button" data-m="fine" data-v="${k}" data-d="${d}" aria-label="${l}" title="${l}">${t}</button>`).join('')}<small>${w} by ${h} squares</small>${b1('step', 'paint', 'Next', null, ' class="gold"')}</div>`
        : step === 'paint' ? `<p>${esc(TOOLS.find((t) => t[0] === tool)[2])}</p><div class="r">${TOOLS.map(([k, t]) => b1('tool', k, t, tool === k)).join('')}</div>
          <div class="r">${tool === 'erase' || tool === 'black' ? `<span>Brush</span>${SIZES.map(([k, t]) => b1('brush', k, t, brush === k, ` aria-label="${t} square${k > 1 ? 's' : ''} wide"`)).join('')}` : ''}${b1('all', '0', 'Black out everything')}${b1('all', '1', 'Uncover everything')}${b1('step', 'save', 'Next', null, ' class="gold"')}</div>`
          : `<label>Name<input id="mename" maxlength="40" autocomplete="off" value="${esc(name)}"></label><div class="r"><label class="ck"><input type="checkbox" id="melines"${lines ? ' checked' : ''}> Show grid lines on the map</label>${turner()}</div><p>${f < 12 ? `<b class="bad">Players can walk on ${f} squares. Uncover at least 12 before you play here.</b>` : `Players can walk on ${f} squares.${start ? '' : ' No start is marked, so the heroes begin at the top.'}`} ${busy ? esc(busy) : wrong ? `<b class="bad">${esc(wrong)}</b>` : ''}</p><div class="r">${b1('save', '', 'Save', null, busy ? ' disabled' : '')}${b1('save', 'go', 'Save and play here', null, ` class="gold"${busy || f < 12 ? ' disabled' : ''}`)}</div>`;
      requestAnimationFrame(fit);
    }
    let sure = false; const shut = () => { if (box.open) box.close(); box.remove(); removeEventListener('resize', fit); if (dlg === box) dlg = null; }, leave = () => { if (dirty && !sure) { sure = true; step = 'save'; wrong = 'Not saved yet. Press ✕ again to throw your changes away.'; return bar(); } shut(); };
    box.addEventListener('cancel', (e) => { e.preventDefault(); leave(); }); box.addEventListener('input', (e) => { if (e.target.id === 'mename') { name = e.target.value; dirty = true; } if (e.target.id === 'melines') { keep(); lines = e.target.checked; bar(); } });
    box.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && e.target.id !== 'mename') { e.preventDefault(); if (!busy && !drag) { undo(); bar(); } } });
    box.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; const { m, v: val } = b.dataset; if (m !== 'close') { sure = false; wrong = ''; }
      if (m === 'close') return leave(); if (m === 'step') step = val; if (m === 'n') { n = +val; gridTool = 'box'; } if (m === 'gt') gridTool = 'move'; if (m === 'tool') tool = val; if (m === 'brush') brush = +val; if (m === 'fine') { const d = +b.dataset.d; regrid(val === 's' ? { ...g, s: g.s + d * g.s / 1000 } : { ...g, [val]: g[val] + d * Math.max(0.5, g.s / 50) }); }
      if (m === 'undo') undo(); if (m === 'turn') { keep(); turn = (turn + +val) % 4; v = null; } if (m === 'all') { keep(); bits.fill(+val); if (val === '0') { marks = {}; start = null; } shade = null; }
      if (m === 'save') { busy = 'Saving…'; bar(); try { const o = await post('mapdata', key, JSON.stringify({ id: map.id, name: name.trim() || 'Map', img: p.img, iw: p.iw, ih: p.ih, grid: g, lines, turn, mask: mask(), marks: Object.fromEntries(Object.entries(marks).filter(([k]) => inside(k.split(',').map(Number)))), start })); shut(); return done(o.id, val === 'go'); } catch (err) { busy = ''; wrong = err.message; } }
      bar();
    });
    addEventListener('resize', fit); box.showModal(); bar();
  }
  window.MAPEDIT = { add, open, fromPdf };
})();
