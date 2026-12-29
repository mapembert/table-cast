// The gear on the player and DM pages: how big buttons and text are, on this device only. The map keeps its size.
// The pages' own CSS uses --ui (zoom) for the parts around the map. UI.scale is what is really used: a small screen has a limit, so nothing falls off it.
(function () {
  'use strict';
  const SIZES = [[0.75, 'Smallest', 'Most details at once'], [0.88, 'Small', 'For a laptop'], [1, 'Normal', ''], [1.2, 'Large', 'Easier to tap'], [1.4, 'Largest', 'Big buttons for a tablet']], KEY = 'tc.ui', root = document.documentElement, heard = [];
  let want = 1; try { const v = +localStorage.getItem(KEY); if (SIZES.some((s) => s[0] === v)) want = v; } catch { /* normal */ }
  const most = () => { const w = innerWidth, h = innerHeight; return Math.max(1, w < 700 ? w / 320 : h < 500 ? h / 340 : Math.min(w / 640, h / 540)); };
  const UI = window.UI = { scale: 1, open, on(f) { heard.push(f); }, repaint() { if (dlg && dlg.open) paint(); } }; // extra(): the page's own settings, above the sizes. onExtra(value): a tap on one. sub(): { title, html } of a page inside the window, onDo(button): a tap there
  function apply() {
    const now = Math.round(Math.min(want, most()) * 100) / 100, narrow = innerWidth / now < 372; root.classList.toggle('ui-narrow', narrow);
    if (now !== UI.scale) { UI.scale = now; root.style.setProperty('--ui', now); } for (const f of heard) f(now); if (dlg && dlg.open) paint();
  }
  let dlg = null;
  function paint() {
    const a = document.activeElement, was = dlg.contains(a) && [...a.attributes].filter((x) => x.name.startsWith('data-')).map((x) => `[${x.name}="${x.value}"]`).join(''), at = dlg.scrollTop; draw(); dlg.scrollTop = at; if (was) { const b = dlg.querySelector(was); if (b) b.focus({ preventScroll: true }); }
  }
  function draw() {
    const sub = UI.sub && UI.sub(); if (sub) { dlg.innerHTML = `<div class="ui-top"><h2>${sub.title}</h2><span><button type="button" class="ui-back" data-extra="back">Back</button><button type="button" data-size="x" aria-label="Close">✕</button></span></div>${sub.html}`; return; }
    const less = Math.min(want, most()) < want - 0.005;
    dlg.innerHTML = `<div class="ui-top"><h2>Settings</h2><button type="button" data-size="x" aria-label="Close">✕</button></div>${UI.extra ? UI.extra() : ''}<h3>Size</h3><p>How big the buttons and the text are. Only on this device.</p><div class="ui-sizes" role="radiogroup" aria-label="Size">${SIZES.map(([v, w, t]) => `<button type="button" role="radio" aria-checked="${v === want}" data-size="${v}"><i style="font-size:${Math.round(20 * v)}px" aria-hidden="true">Aa</i><span><b>${w}</b>${t ? `<small>${t}</small>` : ''}</span></button>`).join('')}</div>${less ? `<p>This screen is small, so it stops at ${Math.round(UI.scale * 100)}%.</p>` : ''}`;
  }
  function open() {
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.id = 'uidlg'; dlg.setAttribute('aria-label', 'Settings'); document.body.append(dlg); dlg.addEventListener('close', () => { if (UI.closed) UI.closed(); }); dlg.addEventListener('keydown', (e) => e.stopPropagation());
      dlg.addEventListener('click', (e) => {
        e.stopPropagation(); const b = e.target.closest('[data-size]'), x = e.target.closest('[data-extra]'), d = e.target.closest('[data-do]'); if (x) { UI.onExtra(x.dataset.extra); return; } if (d) { if (UI.onDo) UI.onDo(d); return; } if (e.target === dlg || (b && b.dataset.size === 'x')) return dlg.close(); if (!b) return;
        want = +b.dataset.size; try { localStorage.setItem(KEY, want); } catch { /* until the page closes */ } apply(); paint(); dlg.querySelector('[aria-checked=true]').focus();
      });
    }
    paint(); if (!dlg.open) dlg.showModal();
  }
  // Steps in a list that can be put in another order: by the grip, with a mouse by the whole row, or with the arrow keys on the grip.
  // done(from, to, list) gets the change, or null when nothing changed. A page must not repaint the list while UI.dragging is set.
  let drag = null; UI.dragging = null;
  const rows = (l) => [...l.children], stop = (n, t) => Math.max(0, Math.min(n - 1, t));
  function settle(l, from, to, done) {
    const li = rows(l)[from], had = li.contains(document.activeElement) && document.activeElement; l.insertBefore(li, rows(l)[to > from ? to + 1 : to] || null); l.style.pointerEvents = 'none'; // until the server's answer replaces it
    rows(l).forEach((x, i) => { x.querySelector('i').textContent = i + 1; const g = x.querySelector('.sgrip'); if (g) { if (g.dataset.k) g.dataset.k = 'grip' + i; if ('v' in g.dataset) g.dataset.v = i; } });
    if (had) had.focus({ preventScroll: true }); for (let e = l; e; e = e.parentElement) { if ('_html' in e) e._html = null; if ('was' in e) e.was = null; } done(from, to, l);
  }
  function shift() {
    const { l, li, from, y0, top0 } = drag, all = rows(l), d = (drag.y - y0 - (l.getBoundingClientRect().top - top0)) / UI.scale; if (!drag.moved && Math.abs(d) < 5) return;
    if (!drag.moved) { drag.moved = true; UI.dragging = li; li.classList.add('lift'); try { li.setPointerCapture(drag.id); } catch { /* an old browser */ } }
    const mid = li.offsetTop + d + li.offsetHeight / 2, step = li.offsetHeight + 5; let to = 0; all.forEach((x, i) => { if (i !== from && x.offsetTop + x.offsetHeight / 2 < mid) to++; }); drag.to = stop(all.length, to);
    all.forEach((x, i) => { x.style.transform = `translateY(${x === li ? d : i > from && i <= drag.to ? -step : i < from && i >= drag.to ? step : 0}px)`; });
    const b = drag.box && drag.box.getBoundingClientRect(); if (b) { const by = drag.y < b.top + 30 ? -7 : drag.y > b.bottom - 30 ? 7 : 0; if (by) drag.box.scrollTop += by; }
  }
  function drop(ok) {
    if (!drag) return; const { l, li, from, to, moved, timer, done } = drag; clearInterval(timer); drag = null; UI.dragging = null; for (const x of rows(l)) x.style.transform = ''; li.classList.remove('lift');
    if (ok && moved && to !== from && l.isConnected) settle(l, from, to, done); else if (moved) done(null, null, l);
  }
  UI.sortable = (q, done) => {
    document.addEventListener('pointerdown', (e) => {
      const li = !drag && !e.button && e.isPrimary && e.target.closest(`${q} > li`), grip = li && e.target.closest('.sgrip'); if (!li || !li.querySelector('.sgrip') || (!grip && (e.pointerType !== 'mouse' || e.target.closest('button')))) return;
      let box = li.parentElement; while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      const l = li.parentElement, from = rows(l).indexOf(li); drag = { l, li, from, to: from, y0: e.clientY, y: e.clientY, top0: l.getBoundingClientRect().top, id: e.pointerId, box, done, moved: false }; drag.timer = setInterval(() => { if (drag && drag.moved) shift(); }, 30);
    });
    document.addEventListener('keydown', (e) => {
      const by = { ArrowUp: -1, ArrowDown: 1 }[e.key], g = by && e.target.closest && e.target.closest(`${q} .sgrip`); if (!g || drag) return; e.preventDefault(); const l = g.closest(q), from = rows(l).indexOf(g.closest('li')), to = stop(l.children.length, from + by); if (to !== from) settle(l, from, to, done);
    });
  };
  document.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { drag.y = e.clientY; shift(); } });
  document.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) drop(true); }); document.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) drop(false); });
  document.addEventListener('click', (e) => { if (e.target.closest('[data-ui]')) open(); });
  addEventListener('resize', apply); apply();
})();
