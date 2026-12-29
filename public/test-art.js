// The Art tab of the test page: a gallery of everything in sprites.js. Kinds come from S and ART, so new ones appear by themselves.
(() => {
  'use strict';
  if (!window.TEST) return;
  const MOVES = [['idle', 'Idle'], ['walk', 'Walk'], ['attack', 'Attack'], ['hurt', 'Hurt'], ['down', 'Down']], SIZES = [['40', 'Phone'], ['64', 'Tablet'], ['120', 'TV']];
  const title = (k) => k[0].toUpperCase() + k.slice(1);
  // What the buttons are set to. It stays while you look around the sub-tabs.
  const st = { move: 'idle', face: 1, color: 0, mix: true, size: innerWidth < 700 ? 64 : 120, theme: 'crypt', slow: false, play: !matchMedia('(prefers-reduced-motion: reduce)').matches };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  const css = el('style'); css.textContent = `
.ga-bar { display: flex; flex-wrap: wrap; gap: 12px 24px; margin-bottom: 18px; } .ga-set { border: 0; padding: 0; min-width: 0; } .ga-set legend { color: var(--soft); font-size: 15px; font-weight: 600; padding: 0; margin-bottom: 4px; } .ga-row { display: flex; flex-wrap: wrap; gap: 6px; }
.ga-row button, .ga-close { min-height: 44px; min-width: 44px; padding: 0 14px; border-radius: 8px; border: 2px solid var(--line); background: var(--panel); font-weight: 600; } .ga-row button:hover, .ga-close:hover { border-color: var(--soft); } .ga-row [aria-pressed=true], .ga-row [aria-pressed=true]:hover { background: var(--gold); border-color: var(--gold); color: #17191f; }
.ga-row .ga-dot { padding: 0; display: grid; place-items: center; } .ga-dot i { width: 24px; height: 24px; border-radius: 50%; background: var(--c); border: 2px solid #17191f; } .ga-row .ga-dot[aria-pressed=true] { background: var(--panel); border-color: var(--ink); box-shadow: 0 0 0 2px var(--ink); }
.ga-grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); } .ga-big { grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); }
.ga-card { display: flex; flex-direction: column; justify-content: flex-start; width: 100%; padding: 0; text-align: left; background: var(--panel); border: 2px solid var(--line); border-radius: 10px; overflow: hidden; } .ga-card:hover { border-color: var(--gold); } .ga-card canvas { display: block; width: 100%; } .ga-card b, .ga-card small { display: block; padding: 0 14px; } .ga-card b { font-size: 20px; padding-top: 8px; } .ga-card small { color: var(--soft); font-size: 15px; padding-bottom: 12px; }
.ga-room { display: block; width: 100%; border-radius: 10px; margin-bottom: 18px; } .ga-dlg { width: min(960px, calc(100vw - 16px)); max-width: none; max-height: calc(100dvh - 16px); margin: auto; padding: 18px; background: var(--bg); color: var(--ink); border: 2px solid var(--line); border-radius: 14px; } .ga-dlg::backdrop { background: rgba(5, 6, 10, .75); }
.ga-head { display: flex; align-items: center; gap: 16px; margin-bottom: 14px; } .ga-head h3 { margin: 0; font: 700 28px/1.2 Georgia, serif; } .ga-head p { line-height: 1.35; } .ga-head > div { flex: 1; min-width: 0; } .ga-head canvas { border-radius: 8px; flex: none; } .ga-close { align-self: flex-start; }
.ga-five { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 14px 0; } .ga-five figure { margin: 0; text-align: center; font-weight: 600; } .ga-five canvas, .ga-stage { display: block; width: 100%; border-radius: 8px; }
.ga-frames { display: grid; grid-template-columns: 2.6fr 1fr; gap: 20px; align-items: start; } .ga-frames figure { margin: 0; min-width: 0; } .ga-frames .ga-tv { grid-column: 1 / -1; } .ga-frames figcaption { margin-bottom: 6px; font-weight: 600; } .ga-frames figcaption span { color: var(--soft); font-weight: 400; } .ga-glass { position: relative; overflow: hidden; border: 8px solid #000; border-radius: 14px; background: #0b0914; } .ga-glass iframe { position: absolute; top: 0; left: 0; border: 0; transform-origin: 0 0; } .ga-did { min-height: 1.5em; margin-top: 4px; }
@media (max-width: 700px) { .ga-frames { grid-template-columns: 1fr; } .ga-bar { gap: 8px 14px; } .ga-set legend { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } .ga-row { gap: 2px; } .ga-row button { padding: 0 4px; font-size: 15px; } .ga-set:first-child:has(button:nth-child(5)) { width: 100%; } .ga-set:first-child:has(button:nth-child(5)) button { flex: 1; } .ga-grid:not(.ga-big) { gap: 8px; grid-template-columns: repeat(auto-fill, minmax(max(130px, 34%), 1fr)); } .ga-card small { font-size: 14px; } .ga-card b, .ga-card small { padding-left: 10px; padding-right: 10px; } .ga-dlg { padding: 12px; } .ga-five { grid-template-columns: repeat(3, 1fr); } .ga-head { gap: 10px; } .ga-head h3 { font-size: 23px; } .ga-head > canvas { width: 80px !important; height: 80px !important; } }`;
  document.head.append(css);

  // One running sub-tab: its canvases, one animation loop, and stop(), which ends all of it.
  function studio(box) {
    const views = new Set(); let raf = 0, last = 0, time = 0, dead = false, dlg = null;
    const seen = new IntersectionObserver((l) => { for (const e of l) if (e.target.view) { e.target.view.on = e.isIntersecting; } }, { rootMargin: '80px' });
    // draw(ctx, w, h, t): w and h in page pixels, t in seconds
    function view(cv, height, draw) {
      const v = { cv, draw, on: true, height, w: 0 }; cv.view = v; views.add(v); seen.observe(cv); return v;
    }
    function render(v, t) {
      const w = v.cv.clientWidth, h = Math.round(typeof v.height === 'function' ? v.height(w) : v.height), r = Math.min(3, devicePixelRatio || 1); if (!w || !h) return;
      const W = Math.round(w * r), H = Math.round(h * r); if (v.cv.width !== W || v.cv.height !== H) { v.cv.width = W; v.cv.height = H; v.cv.style.height = h + 'px'; }
      const g = v.cv.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = '#17191f'; g.fillRect(0, 0, w, h); v.draw(g, w, h, t);
    }
    function loop(ms) { if (dead) return; raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (ms - last) / 1000 || 0); last = ms; if (st.play) time += dt * (st.slow ? 0.25 : 1); for (const v of views) if (v.on) render(v, time); }
    raf = requestAnimationFrame(loop);
    const drop = (v) => { seen.unobserve(v.cv); views.delete(v); };
    // A large window over the page. fill(body, add) adds its own canvases; they end when it closes.
    function open(name, about, head, fill) {
      if (dlg) dlg.close(); const from = document.activeElement, mine = []; dlg = el('dialog', 'ga-dlg'); dlg.setAttribute('aria-label', name); const top = el('div', 'ga-head'), words = el('div'), x = el('button', 'ga-close', 'Close'), me = dlg; x.type = 'button'; x.onclick = () => me.close();
      words.append(el('h3', '', name), el('p', '', about)); if (head) top.append(head); top.append(words, x); me.append(top); box.append(me);
      me.onclose = () => { mine.forEach(drop); me.remove(); if (dlg === me) dlg = null; if (from && from.isConnected) from.focus(); }; me.onclick = (e) => { if (e.target === me) me.close(); };
      me.showModal(); fill(me, (cv, h, d) => { const v = view(cv, h, d); mine.push(v); return v; });
    }
    return { view, open, stop() { dead = true; cancelAnimationFrame(raf); seen.disconnect(); if (dlg) dlg.close(); views.clear(); } };
  }

  // ---- buttons ----
  function choice(label, list, get, set) {
    const f = el('fieldset', 'ga-set'), row = el('div', 'ga-row'); f.append(el('legend', '', label), row);
    const marks = () => { [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', String(get()) === String(list[i][0]))); };
    for (const [v, name, hex] of list) { const b = el('button', hex ? 'ga-dot' : '', hex ? null : name); b.type = 'button'; if (hex) { b.append(el('i')); b.style.setProperty('--c', hex); b.setAttribute('aria-label', name); b.title = name; } b.onclick = () => { set(v); marks(); }; row.append(b); }
    marks(); return f;
  }
  const bars = {
    move: () => choice('Move', MOVES, () => st.move, (v) => { st.move = v; }),
    face: () => choice('Facing', [[-1, 'Left'], [1, 'Right']], () => st.face, (v) => { st.face = v; }),
    color: () => choice('Hero color', [['mix', 'Mixed'], ...S.COLORS.map((c, i) => [i, c.name, c.hex])], () => (st.mix ? 'mix' : st.color), (v) => { st.mix = v === 'mix'; if (!st.mix) st.color = v; }),
    size: () => choice('Square size', SIZES, () => st.size, (v) => { st.size = +v; }),
    theme: () => choice('Place', (ART.THEMES || ['crypt']).map((k) => [k, title(k)]), () => st.theme, (v) => { st.theme = v; }),
    speed: () => choice('Animation', [['play', 'Play'], ['slow', 'Slow'], ['stop', 'Pause']], () => (!st.play ? 'stop' : st.slow ? 'slow' : 'play'), (v) => { st.play = v !== 'stop'; st.slow = v === 'slow'; }),
  };
  const bar = (box, ...which) => { const b = el('div', 'ga-bar'); b.append(...which.map((k) => bars[k]())); box.append(b); };
  const card = (grid, name, note, press) => { const b = el('button', 'ga-card'), cv = el('canvas'); b.type = 'button'; b.append(cv, el('b', '', name), el('small', '', note)); b.onclick = press; grid.append(b); return cv; };

  // ---- drawing helpers ----
  // Floor behind a square that sits at (x, y), out to every edge.
  function floor(g, w, h, x, y, s, seed) { const c0 = Math.ceil(x / s), r0 = Math.ceil(y / s); for (let r = -r0; y + r * s < h; r++) for (let c = -c0; x + c * s < w; c++) ART.tile(g, '.', x + c * s, y + r * s, s, { seed: seed + c * 7 + r * 31, theme: st.theme }); }
  // One-time moves play, rest a little, and start again.
  const REST = { attack: 0.7, hurt: 0.8, down: 1.6 }, moveT = (m, t) => (REST[m] ? t % ((ART.TIME && ART.TIME[m] || 0.6) + REST[m]) : t);
  const tall = (s) => s * 1.95, stand = (h, s) => h - s * 1.16;
  const figure = (kind, i, hero, opt) => (g, w, h, t) => { const s = opt.size(w), x = (w - s) / 2, y = stand(h, s), m = opt.move || st.move; floor(g, w, h, x, y, s, i * 5); ART.token(g, kind, x, y, s, { anim: m, t: moveT(m, t), face: st.face, color: hero ? (st.mix ? i % S.COLORS.length : st.color) : undefined }); };

  function people(path, list, hero) {
    TEST.add(path, (box) => {
      const go = studio(box); bar(box, 'move', 'face', ...(hero ? ['color'] : []), 'size', 'speed'); const grid = el('div', 'ga-grid'); box.append(grid);
      Object.entries(list()).forEach(([kind, d], i) => {
        const note = hero ? d.role : `${d.hp} hit points, armor ${d.ac}`;
        const cv = card(grid, d.name, note, () => go.open(d.name, note, ART.portrait(kind, 112, hero ? (st.mix ? i % S.COLORS.length : st.color) : undefined), (dlg, add) => {
          const stage = el('canvas', 'ga-stage'), five = el('div', 'ga-five');
          // the same figure at the sizes of a TV, tablet and phone, side by side
          dlg.append(stage, el('p', '', 'Large, then as on a tablet and on a phone.'), five); add(stage, (w) => Math.max(190, Math.min(300, w * 0.42)), (g, w, h, t) => {
            const S1 = Math.min(h / 1.95, w / 3.2), sizes = [S1, 64, 40]; let x = w < 500 ? S1 * 0.4 : w / 2 - S1 * 1.3; floor(g, w, h, x, stand(h, S1), S1, i * 5);
            for (const s of sizes) { ART.token(g, kind, x, stand(h, S1) + S1 - s, s, { anim: st.move, t: moveT(st.move, t), face: st.face, color: hero ? (st.mix ? i % S.COLORS.length : st.color) : undefined }); x += s + (w < 500 ? 22 : 60); } });
          for (const [m, label] of MOVES) { const f = el('figure'), c = el('canvas'); f.append(c, el('figcaption', '', label)); five.append(f); add(c, (w) => w * 1.12, figure(kind, i, hero, { move: m, size: (w) => w * 0.5 })); }
          const b = el('div', 'ga-bar'); b.style.marginBottom = 0; b.append(bars.move(), bars.face()); if (hero) { const c = bars.color(); c.addEventListener('click', () => { const p = dlg.querySelector('.ga-head canvas'); p.replaceWith(ART.portrait(kind, 112, st.mix ? i % S.COLORS.length : st.color)); }); b.append(c); } dlg.append(b);
          dlg.addEventListener('close', () => { box.querySelector('.ga-bar').replaceWith(again()); });
        }));
        go.view(cv, () => tall(Math.max(64, st.size)), figure(kind, i, hero, { size: () => st.size }));
      });
      const again = () => { const t = el('div'); bar(t, 'move', 'face', ...(hero ? ['color'] : []), 'size', 'speed'); return t.firstChild; }; // the large window has the same buttons: show what was picked there
      return go.stop;
    });
  }
  // ---- the splash page, in real screens: small pages of their own, so its phone and TV layouts are the true ones ----
  TEST.add('art/splash', (box) => {
    const grid = el('div', 'ga-frames'), frames = []; box.append(grid);
    const page = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Table Cast</title><link rel="stylesheet" href="splash.css"></head><body><div id="el"></div><script src="shared.js"></' + 'script><script src="sprites.js"></' + 'script><script src="splash.js"></' + 'script></body></html>';
    const fit = new ResizeObserver(() => frames.forEach((f) => { const k = f.glass.clientWidth / f.w; f.glass.style.height = f.h * k + 16 + 'px'; f.frame.style.transform = `scale(${k})`; }));
    for (const [name, w, h, cls] of [['TV', 1280, 720, 'ga-tv'], ['Tablet', 1024, 768, ''], ['Phone', 390, 844, '']]) {
      const fig = el('figure', cls), cap = el('figcaption', '', name + ' '), glass = el('div', 'ga-glass'), frame = el('iframe'), did = el('p', 'ga-did'); did.setAttribute('role', 'status'); cap.append(el('span', '', `${w} by ${h}`)); Object.assign(frame, { title: 'The splash page on a ' + name, width: w, height: h, srcdoc: page });
      frame.onload = () => { const win = frame.contentWindow, d = win.document; if (!win.SPLASH) { did.textContent = 'splash.js did not load.'; return; }
        d.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) { e.preventDefault(); did.textContent = `In the game this opens /${a.getAttribute('href')}`; } }); const shown = win.SPLASH.show(d.getElementById('el'), { onJoin: (code) => { did.textContent = `In the game this joins room ${code}`; } }); if (name !== 'TV') shown.games([{ code: '4821', name: 'The Lost Crypt', role: 'hero', hero: 'Robin', cls: 'fighter', color: 0, heroes: 4, here: 3, dm: true, battle: true }, { code: '7310', name: '', role: 'hero', hero: 'Oswin', cls: 'wizard', color: 4, heroes: 3, here: 0, dm: false, battle: false }, { code: '2266', name: 'Sunday table', role: 'dm', heroes: 2, here: 1, dm: false, battle: false }], (g) => { did.textContent = `In the game this opens ${g.name || g.code}`; }); };
      glass.append(frame); fig.append(cap, glass, did); grid.append(fig); frames.push({ glass, frame, w, h }); fit.observe(glass);
    }
    return () => { fit.disconnect(); frames.forEach((f) => f.frame.remove()); };
  });

  people('art/players', () => S.CLASSES, true);
  people('art/monsters', () => S.MONSTERS, false);

  // ---- map ----
  const ROOM = ['###########', '#...#.....#', '#...+..~~.#', '#...#..~~.#', '##+####...#', ' #.#  ###+#', ' #........#', ' ##########'], EXTRA = [['rug', 2, 2], ['torch', 1, 1], ['chest', 3, 1], ['tomb', 8, 1], ['candles', 7, 6], ['barrel', 9, 1]];
  const at = (m, x, y) => (m[y] || '')[x] || ' ';
  const plan = (g, m, x0, y0, s, open, t) => { for (let y = 0; y < m.length; y++) for (let x = 0; x < m[y].length; x++) ART.tile(g, m[y][x], x0 + x * s, y0 + y * s, s, { seed: x * 13 + y * 41, open, below: at(m, x, y + 1), theme: st.theme, t }); };
  TEST.add('art/map', (box) => {
    const go = studio(box); bar(box, 'theme', 'speed'); const room = el('canvas', 'ga-room'), grid = el('div', 'ga-grid'); box.append(room, grid);
    go.view(room, (w) => w / 11 * 8, (g, w, h, t) => { const s = w / 11; plan(g, ROOM, 0, 0, s, t % 5 > 2.5, t); const q = [...EXTRA.map(([k, x, y]) => [y - (k === 'rug' ? 1 : 0), () => ART.prop(g, k, x * s, y * s, s, t)]), [2, () => ART.token(g, 'fighter', 2 * s, 2 * s, s, { t, color: 0 })], [3, () => ART.token(g, 'wizard', 6 * s, 3 * s, s, { t, color: 1 })], [6, () => ART.token(g, 'skeleton', 4 * s, 6 * s, s, { t, face: -1 })]].sort((a, b) => a[0] - b[0]); q.forEach((x) => x[1]()); });
    const TILES = [['Floor', 'Open ground', ['...', '...', '...'], false], ['Wall', 'You see its front above a floor', ['###', '###', '...'], false], ['Door, closed', 'In a wall from left to right', ['...', '#+#', '...'], false], ['Door, open', 'The same door', ['...', '#+#', '...'], true], ['Side door, closed', 'In a wall that runs up and down', ['.#.', '.+.', '.#.'], false], ['Side door, open', 'The same door', ['.#.', '.+.', '.#.'], true], ['Rubble or water', 'Slow going: costs 2. Water in the sewer.', ['...', '.~~', '.~~'], false]];
    for (const [name, note, m, open] of TILES) {
      const draw = (g, w, h, t) => { const s = h / 3, off = Math.ceil(w / s / 2) + 1, wide = m.map((r) => r[0].repeat(off) + r + r[2].repeat(off)); plan(g, wide, w / 2 - (off + 1.5) * s, 0, s, open, t); };
      go.view(card(grid, name, note, () => go.open(name, note, null, (d, add) => { const c = el('canvas', 'ga-stage'); d.append(c); add(c, (w) => Math.min(w * 0.6, innerHeight * 0.65), draw); })), 200, draw);
    }
    return go.stop;
  });

  // ---- indicators: the rings of rings-*.js ----
  const ring = { n: 1, wake: 0, who: 'mini', fade: RINGS.FADE }; try { const v = parseFloat(localStorage.getItem('tc-ringfade')); if (v >= 0 && v <= 1) ring.fade = v; } catch { /* private mode */ }
  const HOLDS = [[1, '1 square'], [2, 'Large, 2'], [3, 'Huge, 3'], [4, 'Gargantuan, 4']];
  Object.assign(bars, {
    n: () => choice('Creature size', HOLDS, () => ring.n, (v) => { ring.n = +v; }),
    wake: () => choice('Shows', [[0, 'Waiting'], [1, 'Its turn'], ['both', 'Back and forth']], () => ring.wake, (v) => { ring.wake = v === 'both' ? v : +v; }),
    fade: () => { const f = el('fieldset', 'ga-set'), row = el('label', 'ga-row'), i = el('input'), out = el('output'); const say = () => { out.textContent = Math.round(ring.fade * 100) + '%'; }; Object.assign(i, { type: 'range', min: 0, max: 100, step: 5 }); i.value = Math.round(ring.fade * 100); i.setAttribute('aria-label', 'Strength while waiting'); i.style.cssText = 'width:200px;height:44px;accent-color:var(--gold)'; out.style.cssText = 'min-width:3.5ch;align-self:center;font-weight:700;font-size:20px';
      i.oninput = () => { ring.fade = i.value / 100; say(); try { localStorage.setItem('tc-ringfade', ring.fade); } catch { /* private mode */ } }; say(); row.append(i, out); const name = el('legend', '', 'Strength while waiting'); name.style.cssText = 'position:static;width:auto;height:auto;clip-path:none'; f.append(name, row); return f; },
    who: () => choice('Standing on it', [['mini', 'A mini'], ['figure', 'A figure'], ['none', 'Nothing']], () => ring.who, (v) => { ring.who = v; }),
  });
  TEST.add('art/indicators', (box) => {
    const go = studio(box), all = ['n', 'wake', 'fade', 'who', 'color', 'theme', 'speed']; bar(box, ...all);
    // one creature in the middle of the floor; `n` squares wide
    const draw = (key, i, size) => (g, w, h, t) => {
      const n = size || ring.n, s = Math.min(w, h) / (n + 1.7), x = (w - n * s) / 2, y = (h - n * s) / 2, color = st.mix ? i % S.COLORS.length : st.color; floor(g, w, h, x, y, s, i * 5);
      RINGS.draw(g, key, x, y, s, { squares: n, t, wake: ring.wake === 'both' ? Math.max(0, Math.min(1, 0.5 - Math.sin(t * Math.PI / 3) * 4)) : ring.wake, fade: ring.fade, color });
      if (ring.who === 'figure') ART.token(g, n > 1 ? 'ogre' : S.CLASSES[key] ? key : 'fighter', x, y, n * s, { t, color });
      else if (ring.who === 'mini') { const c = x + n * s / 2, d = y + n * s / 2; for (const [r, f] of [[0.5, '#0c0d12'], [0.46, '#2b2e38'], [0.36, '#383c49']]) { g.fillStyle = f; g.beginPath(); g.arc(c, d, n * s * r, 0, 7); g.fill(); } } // the round base of a real one
    };
    for (const group of [...new Set(Object.values(RINGS.LIST).map((d) => d.group))]) {
      const grid = el('div', 'ga-grid'); grid.style.marginBottom = '24px'; box.append(el('h3', '', group), grid);
      for (const [key, d] of Object.entries(RINGS.LIST)) if (d.group === group) { const i = Object.keys(RINGS.LIST).indexOf(key);
        go.view(card(grid, d.name, d.about, () => go.open(d.name, d.about, null, (dlg, add) => {
          const row = el('div', 'ga-grid'); for (const [n, label] of HOLDS) { const f = el('figure'), c = el('canvas'); f.style.margin = 0; f.append(c, el('figcaption', '', label)); row.append(f); add(c, (w) => w, draw(key, i, n)); }
          const b = el('div', 'ga-bar'); b.style.margin = '14px 0 0'; b.append(...all.slice(1).map((k) => bars[k]())); dlg.append(row, b); dlg.addEventListener('close', () => { const t = el('div'); bar(t, ...all); box.querySelector('.ga-bar').replaceWith(t.firstChild); });
        })), 220, draw(key, i));
      }
    }
    return go.stop;
  });

  // ---- badges ----
  const spin = { out: true, speed: 1, words: true }; Object.assign(bars, {
    words: () => choice('Words under badges', [[true, 'Shown'], [false, 'Hidden']], () => spin.words, (v) => { spin.words = v; }),
    orbit: () => choice('Badges circle', [[0, 'Not'], [0.5, 'Slow'], [1, 'Normal'], [2, 'Fast']], () => spin.speed, (v) => { spin.speed = +v; }),
    feet: () => choice('Badges made for', [[true, 'A table'], [false, 'A TV on the wall']], () => spin.out, (v) => { spin.out = v; }),
  });
  const worn = new Set(['sneaking', 'poisoned', 'hit']), NUM = { exhausted: 2, hit: 12, heal: 8, extra: 5 };
  TEST.add('art/badges', (box) => {
    const go = studio(box), all = ['words', 'n', 'orbit', 'feet', 'who', 'theme', 'speed']; bar(box, ...all); const stage = el('canvas', 'ga-room'); box.append(stage);
    go.view(stage, (w) => (w < 500 ? 230 : 300), (g, w, h, t) => { // the same creature on a TV, a tablet and a phone
      const n = ring.n, sizes = w < 500 ? [64, 40] : [120, 64, 40], k = Math.min(1, (h - 40) / ((n + 1.4) * sizes[0]), w / sizes.reduce((s, v) => s + v * (n + 1.4), 0)); floor(g, w, h, 0, 0, sizes[0] * k, 3); let x = (w - sizes.reduce((s, v) => s + v * k * (n + 1.4), 0)) / 2;
      const list = [...worn].map((b) => (NUM[b] ? [b, NUM[b]] : b)); sizes.forEach((v, i) => { const s = v * k, y = (h - n * s) / 2 + 8; x += s * 0.7; RINGS.draw(g, ['druid', 'elven', 'fighter'][i], x, y, s, { squares: n, t, fade: ring.fade, wake: i ? 0 : 1, color: i });
        if (ring.who === 'figure') ART.token(g, n > 1 ? 'ogre' : 'fighter', x, y, n * s, { t, color: i }); else if (ring.who === 'mini') { g.fillStyle = '#2b2e38'; g.beginPath(); g.arc(x + n * s / 2, y + n * s / 2, n * s * 0.48, 0, 7); g.fill(); }
        BADGES.around(g, list, x, y, s, n, t, { out: spin.out, speed: spin.speed, words: spin.words }); x += (n + 0.7) * s; });
    });
    const wipe = el('button', 'ga-close', 'Take all off'); wipe.type = 'button'; wipe.style.marginBottom = '18px'; box.append(wipe); const cards = []; const marks = () => cards.forEach(([k, b]) => { b.setAttribute('aria-pressed', worn.has(k)); b.style.borderColor = worn.has(k) ? 'var(--gold)' : ''; }); wipe.onclick = () => { worn.clear(); marks(); };
    for (const group of [...new Set(Object.values(BADGES.LIST).map((d) => d.group))]) {
      const grid = el('div', 'ga-grid'); grid.style.cssText = 'margin-bottom:24px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))'; box.append(el('h3', '', group), grid);
      for (const [key, d] of Object.entries(BADGES.LIST)) if (d.group === group) { go.view(card(grid, d.name, d.about, () => { if (!worn.delete(key)) worn.add(key); marks(); }), 116, (g, w, h, t) => { BADGES.draw(g, key, Math.round(w / 2 - 62), 10, 96, { t, n: NUM[key] }); BADGES.draw(g, key, Math.round(w / 2 + 44), 82, 24, { t, n: NUM[key] }); }); cards.push([key, grid.lastElementChild]); }
    }
    marks(); return go.stop;
  });

  // ---- props ----
  TEST.add('art/props', (box) => {
    const go = studio(box); bar(box, 'size', 'theme', 'speed'); const grid = el('div', 'ga-grid'); box.append(grid);
    (ART.PROPS || []).forEach((k, i) => {
      const draw = (size, friend) => (g, w, h, t) => { const s = size(w, h), x = w / 2 - s * (friend ? 1 : 0.5), y = stand(h, s); floor(g, w, h, x, y, s, i * 9); ART.prop(g, k, x, y, s, t); if (friend) ART.token(g, 'fighter', x + s, y, s, { t, color: st.color, face: -1 }); };
      go.view(card(grid, title(k), 'Decoration', () => go.open(title(k), 'Next to a hero, to show its size.', null, (d, add) => { const c = el('canvas', 'ga-stage'); d.append(c); add(c, (w) => Math.min(w * 0.6, innerHeight * 0.65), draw((w, h) => Math.min(h / 1.95, w / 2.6), true)); })), () => tall(Math.max(64, st.size)), draw(() => st.size, false));
    });
    return go.stop;
  });

  // ---- effects ----
  // Which actions use an effect, and how far it reaches there: read from the characters, so it stays right.
  function uses(fx) { const l = [...Object.values(S.CLASSES), ...Object.values(S.MONSTERS)].flatMap((c) => c.actions.filter((a) => a.fx === fx).map((a) => ({ who: c, a }))); return { words: [...new Set(l.map((x) => x.a.name))].join(', '), first: l.find((x) => x.a.type === 'melee') || l.sort((a, b) => b.a.range - a.a.range)[0] }; }
  TEST.add('art/effects', (box) => {
    const go = studio(box); bar(box, 'face', 'speed'); const grid = el('div', 'ga-grid ga-big'); box.append(grid);
    [...S.FX, 'miss'].forEach((name, i) => {
      const u = uses(name), kinds = { ...S.CLASSES, ...S.MONSTERS }, by = u.first ? Object.keys(kinds).find((k) => kinds[k] === u.first.who) : 'fighter', type = u.first ? u.first.a.type : 'melee', good = type === 'heal' || type === 'self', self = type === 'self', far = type === 'ranged' || type === 'spell', LONG = 2.3, HIT = 0.3, RUN = 0.75;
      const draw = (g, w, h, t0) => {
        const t = (t0 + i * 0.37) % LONG, s = Math.min(h / 1.95, w / (far ? 4.4 : 3)), gap = self ? 0 : far ? Math.max(2, Math.floor(w / s) - 1.6) : 1, x = (w - s * (gap + 1)) / 2, y = stand(h, s), f = st.face, ax = f > 0 ? x : x + gap * s, bx = f > 0 ? x + gap * s : x, p = (t - HIT) / RUN;
        floor(g, w, h, x, y, s, i * 3); const hit = p > (far ? 0.45 : 0.2) && !good && name !== 'miss';
        if (!self) ART.token(g, good ? 'rogue' : by === 'skeleton' ? 'goblin' : 'skeleton', bx, y, s, { anim: hit ? 'hurt' : 'idle', t: hit ? t - HIT - RUN * (far ? 0.45 : 0.2) : t0, face: -f, color: 3 });
        ART.token(g, by, ax, y, s, { anim: self ? 'idle' : 'attack', t: self ? t0 : t, face: f, color: 1 }); if (p > 0) ART.fx(g, name, ax + s / 2, y + s / 2, bx + s / 2, y + s / 2, s, p);
      };
      const note = u.words || (name === 'miss' ? 'The attack goes past' : 'Not used yet');
      go.view(card(grid, title(name), note, () => go.open(title(name), note, null, (d, add) => { const c = el('canvas', 'ga-stage'); d.append(c); add(c, (w) => Math.min(w * 0.55, innerHeight * 0.65), draw); const b = el('div', 'ga-bar'); b.style.margin = '14px 0 0'; b.append(bars.speed()); d.append(b); d.addEventListener('close', () => { const t = el('div'); bar(t, 'face', 'speed'); box.querySelector('.ga-bar').replaceWith(t.firstChild); }); })), 170, draw);
    });
    return go.stop;
  });
})();
