// The "Try it" tab: the real pages on the real server, one frame for each device, so one person can play everybody.
// Each frame is as big inside as the real screen and is drawn smaller. device.js gives each its own storage, by the frame's name.
(function () {
  'use strict';
  if (!window.TEST) return;
  const KINDS = { // name, role, page, wide, high, can turn
    tv: ['TV', 'tv', '/tv', 1280, 720], dmtab: ['DM tablet', 'dm', '/dm', 1024, 768, true], phone: ['iPhone', 'hero', '/', 390, 844, true], tablet: ['Player tablet', 'hero', '/', 1024, 768, true], small: ['Small phone', 'hero', '/', 320, 568, true], dmphone: ['DM phone', 'dm', '/dm', 390, 844, true],
  };
  const FIRST = ['tv', 'dmtab', 'phone', 'phone'], WHO = { tv: 'TV', dm: 'DM', hero: 'Player' }, SEAT = { tv: 'tc.seat.tv', dm: 'tc.seat.dm', hero: 'tc.seat.hero' }, LIST = 'tc-devices', MOST = 12, HEAD = 46, GAP = 16, THIN = 224;
  const ZOOMS = [['fit', 'Fit all'], ['0.5', '50%'], ['0.75', '75%'], ['1', 'Real size']];
  const ICONS = { turn: ['Turn it', 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 2v5h-5M6 22v-5h5'], real: ['Real size on or off', 'M9 4H4v5M15 20h5v-5M4 4l6 6M20 20l-6-6'], again: ['Reload this device', 'M20 11a8 8 0 1 0-2 6M20 4v7h-7'], out: ['Remove this device', 'M6 6l12 12M18 6 6 18'] };
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode: not remembered */ } };
  const mk = (tag, o) => Object.assign(document.createElement(tag), o), fresh = (kind) => ({ id: Math.random().toString(36).slice(2, 10), kind, side: false, real: false });
  const roleOf = (d) => KINDS[d.kind][1], size = (d) => { const [, , , w, h] = KINDS[d.kind]; return d.side ? [h, w] : [w, h]; };
  const codeOf = (d) => { try { const s = JSON.parse(get(`tc-dev.${d.id}.${SEAT[roleOf(d)]}`)); return s && /^\d{4}$/.test(s.code) ? String(s.code) : ''; } catch { return ''; } };
  const wipe = (d) => { try { for (const k of Object.keys(localStorage)) if (k.startsWith(`tc-dev.${d.id}.`)) localStorage.removeItem(k); } catch { /* nothing kept */ } };
  const CSS = `main:has(.tbl) { max-width: none; } #subs:has(button:only-child) { display: none; }
    .tbl-bar { display: flex; flex-wrap: wrap; gap: 8px 22px; align-items: center; margin-bottom: 16px; } .tbl-bar > div { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; } .tbl-bar b { margin-right: 2px; }
    .tbl-bar button { min-height: 44px; padding: 0 14px; border-radius: 8px; border: 2px solid var(--line); background: var(--panel); } .tbl-bar button:hover { border-color: var(--soft); } .tbl-bar button:disabled { opacity: .45; cursor: default; } .tbl-bar .on, .tbl-bar [aria-pressed=true] { background: var(--gold); border-color: var(--gold); color: #17191f; font-weight: 600; }
    .tbl-all { display: flex; flex-wrap: wrap; gap: ${GAP}px; align-items: flex-start; } .tbl-one { min-width: ${THIN}px; } .tbl-one header { height: ${HEAD}px; display: flex; align-items: center; } .tbl-one header b { flex: 1; white-space: nowrap; }
    .tbl-one header button { width: 36px; height: 40px; padding: 0; border: 0; border-radius: 8px; background: none; color: var(--soft); display: grid; place-items: center; } .tbl-one header button:hover { background: var(--panel); color: var(--ink); } .tbl-one [aria-pressed=true] { color: var(--gold); }
    .tbl-one svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; pointer-events: none; } .tbl-one header .sure { width: auto; padding: 0 10px; background: #a5342a; color: #fff; font-weight: 600; } .tbl-one:focus-within header b { color: var(--gold); }
    .tbl-box { overflow: hidden; border-radius: 10px; outline: 2px solid var(--line); background: #000; } .tbl-one:focus-within .tbl-box { outline-color: var(--gold); } .tbl-box iframe { display: block; border: 0; transform-origin: 0 0; }`;

  TEST.add('try/devices', (el) => {
    let list = null, zoom = get('tc-zoom'); if (!ZOOMS.some(([z]) => z === zoom)) zoom = 'fit';
    try { list = JSON.parse(get(LIST)).filter((d) => d && KINDS[d.kind] && /^[a-z0-9]{1,12}$/.test(d.id)).slice(0, MOST).map(({ id, kind, side, real }) => ({ id, kind, side: !!side, real: !!real })); } catch { /* the first time */ }
    if (!list || !list.length) list = FIRST.map(fresh);
    const cards = new Map(), keep = () => set(LIST, JSON.stringify(list));
    const bar = mk('div', { className: 'tbl-bar tbl' }), adds = mk('div', {}), sizes = mk('div', {}), game = mk('div', {}), all = mk('div', { className: 'tbl-all' }); bar.append(game, adds, sizes); el.append(mk('style', { textContent: CSS }), bar, all);
    const button = (text, fn, to) => { const b = mk('button', { type: 'button', textContent: text }); b.onclick = () => fn(b); to.append(b); return b; };
    // The first tap asks, the second does it.
    const sure = (b, text, fn) => { if (b.dataset.sure) { clearTimeout(+b.dataset.sure); return fn(); } const was = [...b.childNodes]; b.classList.add('sure'); b.textContent = text; b.dataset.sure = setTimeout(() => { delete b.dataset.sure; b.classList.remove('sure'); b.replaceChildren(...was); }, 3000); };

    const say = mk('b', {}); say.setAttribute('role', 'status'); game.append(say);
    const bring = button('Bring the others in', () => { const c = theCode(); if (c) for (const d of list) if (!codeOf(d)) cards.get(d.id).frame.src = pageOf(d, c); }, game); bring.className = 'on';
    adds.append(mk('b', { textContent: 'Add' })); const plus = Object.entries(KINDS).map(([k, [name]]) => button(name, () => { const d = fresh(k); list.push(d); card(d, theCode()); keep(); names(); fit(); cards.get(d.id).box.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, adds));
    sizes.append(mk('b', { textContent: 'Size' })); for (const [z, name] of ZOOMS) { const b = button(name, () => { zoom = z; set('tc-zoom', z); for (const d of list) d.real = false; keep(); fit(); }, sizes); b.dataset.z = z; }
    button('Start over', (b) => sure(b, 'Everybody leaves?', () => { for (const d of [...list]) drop(d); list = FIRST.map(fresh); list.forEach((d) => card(d)); keep(); names(); fit(); delete b.dataset.sure; b.classList.remove('sure'); b.textContent = 'Start over'; }), sizes);

    const theCode = () => { for (const r of ['tv', 'dm', 'hero']) for (const d of list) { const c = roleOf(d) === r && codeOf(d); if (c) return c; } return ''; };
    const pageOf = (d, c) => KINDS[d.kind][2] + (c ? '?code=' + c : ''); // with a code it is like scanning the QR code
    function card(d, code) {
      const one = mk('section', { className: 'tbl-one' }), head = mk('header', {}), name = mk('b', {}), box = mk('div', { className: 'tbl-box' }), frame = mk('iframe', { name: 'tc-device-' + d.id, allow: 'autoplay; fullscreen; screen-wake-lock; clipboard-write' }), b = {};
      for (const [k, [title, path]] of Object.entries(ICONS)) { if (k === 'turn' && !KINDS[d.kind][5]) continue; b[k] = mk('button', { type: 'button', title, innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>` }); b[k].setAttribute('aria-label', title); }
      if (b.turn) b.turn.onclick = () => { d.side = !d.side; keep(); fit(); }; b.real.onclick = () => { d.real = !d.real; keep(); fit(); }; b.again.onclick = () => { try { frame.contentWindow.location.reload(); } catch { frame.src = pageOf(d); } };
      b.out.onclick = () => { const go = () => { drop(d); list = list.filter((x) => x !== d); keep(); names(); fit(); }; if (codeOf(d)) sure(b.out, 'Leave game?', go); else go(); };
      head.append(name, ...Object.values(b)); box.append(frame); one.append(head, box); cards.set(d.id, { one, name, box, frame, b }); frame.src = pageOf(d, codeOf(d) ? '' : code); all.append(one); // never moved after this: a frame that moves loads again
    }
    // The device gives its seat back, so no player without a device stays in the game.
    function drop(d) { const c = cards.get(d.id); cards.delete(d.id); c.one.hidden = true; try { c.frame.contentWindow.NET.leave(); } catch { /* it was not in a game, or still loading */ } setTimeout(() => { c.one.remove(); wipe(d); }, 400); }
    function names() { const n = {}; for (const d of list) { const r = roleOf(d), many = r === 'hero' || list.filter((x) => roleOf(x) === r).length > 1, c = cards.get(d.id); n[r] = (n[r] || 0) + 1; c.name.textContent = WHO[r] + (many ? ' ' + n[r] : ''); c.name.title = KINDS[d.kind][0]; c.frame.title = `${c.name.textContent}, ${KINDS[d.kind][0]}`; } for (const b of plus) b.disabled = list.length >= MOST; tell(); }
    function tell() { const c = theCode(); say.textContent = c ? `Game ${c}` : 'No game yet: start one on the TV or the DM tablet'; bring.hidden = !c || list.every(codeOf); }
    // Fit: the biggest size at which every device is on the screen at once.
    function high(z, wide) { let x = 0, row = 0, sum = 0; for (const d of list) { const [w, h] = size(d), k = d.real ? 1 : z, cw = Math.max(THIN, w * k); if (x && x + cw > wide) { sum += row + GAP; x = row = 0; } x += cw + GAP; row = Math.max(row, h * k + HEAD); } return sum + row; }
    function fit() {
      const wide = all.clientWidth, room = innerHeight - document.querySelector('.top').offsetHeight - bar.offsetHeight - 40; let z = +zoom; if (zoom === 'fit') for (z = 1; z > 0.35 && (high(z, wide) > room || list.some((d) => !d.real && size(d)[0] * z > wide)); ) z -= 0.01;
      for (const d of list) { const c = cards.get(d.id), [w, h] = size(d), k = d.real ? 1 : z; Object.assign(c.frame.style, { width: w + 'px', height: h + 'px', transform: `scale(${k})` }); Object.assign(c.box.style, { width: w * k + 'px', height: h * k + 'px' }); c.b.real.setAttribute('aria-pressed', d.real); if (c.b.turn) c.b.turn.setAttribute('aria-pressed', d.side); }
      for (const b of sizes.querySelectorAll('[data-z]')) b.setAttribute('aria-pressed', b.dataset.z === zoom);
    }
    list.forEach((d) => card(d)); keep(); names(); fit();
    const t = setInterval(tell, 700), see = new ResizeObserver(fit); see.observe(all.parentElement); addEventListener('resize', fit);
    return () => { clearInterval(t); see.disconnect(); removeEventListener('resize', fit); all.replaceChildren(); };
  });
})();
