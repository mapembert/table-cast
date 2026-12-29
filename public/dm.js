// The dungeon master's screen. It draws what the server says and sends taps; the rules live in game.js.
// /dm?demo=table is the test page's pretend game: test-dm.js then takes the place of NET and nothing connects.
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s), lib = (n) => window[n];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEMO = new URLSearchParams(location.search).get('demo');
  let ASKED = (/^\d{4}$/.exec(new URLSearchParams(location.search).get('code') || '') || [''])[0]; // from the DM square on the TV
  const GAP = 600; // ms. After a big button did its work, or its meaning changed, a second tap this soon does nothing.
  let net = window.NET;

  let me = null, room = null, s = null, board = null, line = false;
  let sel = null, mode = null, sent = null; // the chosen token; what the next tap on the map does; the mode that was just used up, for when the server says no
  let ask = null, askAt = 0;                // a question in the page: { what: 'remove' | 'kick' | 'peace' | 'leave', id }
  let lastKey = null, wantKey = null, backKey = null, leaving = false, checking = null;
  let note = null, view = null, dice = { n: 1, d: 20, mod: 0, secret: false }, myRoll = null, mySecret = false, showKey = 0;
  const log = [];

  // ---- small tools ----
  const token = (id) => s && s.tokens.find((t) => t.id === id);
  const sheet = (t) => (t && (S.CLASSES[t.kind] || S.MONSTERS[t.kind])) || null;
  const nameOf = (id) => { const t = token(id), h = room && room.heroes.find((x) => x.id === id); return t ? t.name : h ? h.name : id === 'dm' ? 'You' : 'Somebody'; };
  const actionOf = (t, key) => { const k = sheet(t); return (k && k.actions.find((a) => a.key === key)) || null; };
  const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const awayOf = (id) => { const h = room && room.heroes.find((x) => x.id === id); return !!h && h.away; };
  const play = (name) => { try { if (lib('SOUND')) SOUND.play(name); } catch { /* sound is extra */ } };
  const act = (o) => net.send({ t: 'act', ...o });
  // In a battle the DM stacks a monster's turn first, like the players do; then one button does it all. Or right away, if the DM likes that better.
  let stack = true; try { stack = localStorage.getItem('tc.dm.stack') !== '0'; } catch { /* stays on */ }
  const draftOf = (t) => (stack && s && s.phase === 'battle' && t && t.side === 'monster' && !t.down && !(t.plan && t.plan.go) && s.dm && s.dm.drafts && s.dm.drafts[t.id]) || null;
  const posed = (t) => { const d = draftOf(t); return d ? { ...t, x: d.at[0], y: d.at[1] } : t; }; // where it stands after its stack
  const bareSteps = (t) => (t.plan ? t.plan.steps : []).map(({ k, to, via, at, key, target }) => (k === 'move' ? { k, to, ...(via ? { via } : {}) } : k === 'door' ? { k, at } : { k, key, target }));
  const addStep = (t, x) => { if (bareSteps(t).length >= 12) { toast('That is enough for one turn'); return true; } return act({ a: 'plan', id: t.id, steps: [...bareSteps(t), x] }); };
  const doOrStack = (o) => { const t = s && token(o.id); return draftOf(t) && !o.free && (o.a === 'move' || o.a === 'use') ? addStep(t, o.a === 'move' ? { k: 'move', to: [o.x, o.y], ...(o.via ? { via: o.via } : {}) } : { k: 'use', key: o.key, target: o.target === t.id ? null : o.target }) : act(o); };
  // ---- a path chosen square by square ----
  let exact = false, trail = [], root = ''; try { exact = localStorage.getItem('tc.path') === 'own'; } catch { /* auto */ } // trail: the squares so far. root: who walks, and from where
  // Who would walk now: the token that Move was pressed for, else the monster whose stack or turn it is.
  function walker() {
    if (!s || !lib('MAPS') || !MAPS[s.map] || pending()[0] || (s.dm && s.dm.walk)) return null; const c = token(sel), foe = token(s.turn), t = mode ? (mode.k === 'move' && !mode.free ? token(mode.id) : null) : draftOf(c) ? c : foe && foe.side === 'monster' && (!c || c === foe) ? foe : null; if (!t || t.down) return null;
    const d = draftOf(t), left = d ? d.left : s.phase === 'battle' && s.turn === t.id && s.dm && Number.isInteger(s.dm.left) ? s.dm.left : Math.max(0, sheet(t).speed - ((t.tags || []).includes('slow') ? 2 : 0)), at = d ? d.at : [t.x, t.y], doors = (d && d.doors) || s.doors, m = MAPS[s.map], foes = new Set(s.tokens.filter((o) => o.side !== t.side && !o.down && !(t.side === 'hero' && o.hidden)).map((o) => o.x + ',' + o.y));
    const tile = (x, y) => (m.tiles[y] || '')[x] || ' ', o = { open: (x, y) => { const k = tile(x, y); return k === '+' ? !!doors[x + ',' + y] : k !== '#' && k !== ' '; }, wall: (x, y) => foes.has(x + ',' + y), price: (x, y) => (tile(x, y) === '~' ? 2 : 1) }, { n, cost } = S.follow(o, at, trail, left), tip = n ? trail[n - 1] : at;
    return { t, at, o, left, n, cost, tip, root: [t.id, at, s.phase, s.map, d ? bareSteps(t).length : ''].join(), next: S.around(o, tip, left - cost).filter(([x, y]) => !(x === at[0] && y === at[1]) && !trail.some((c2) => c2[0] === x && c2[1] === y)), taken: s.tokens.find((q) => q !== t && !(q.side === 'monster' && q.down) && q.x === tip[0] && q.y === tip[1]) };
  }
  function keepTrail() { const w = exact ? walker() : null; if (!w || w.root !== root) { trail = []; root = w ? w.root : ''; } else if (w.n < trail.length) trail = trail.slice(0, w.n); }
  function tapPath(x, y, id) { // true: the tap was for the path
    const w = walker(); if (!w) return false; const i = trail.findIndex((c) => c[0] === x && c[1] === y), who = id && token(id);
    if (i >= 0 && i === trail.length - 1) goPath(); else if (i >= 0) trail = trail.slice(0, i + 1);
    else if (w.next.some((c) => c[0] === x && c[1] === y) && (trail.length || mode || !who || (who.down && who.side === 'monster'))) { trail = [...trail, [x, y]]; root = w.root; play('tap'); }
    else if (mode || trail.length) toast(w.next.length ? `Tap a lit square next to ${trail.length ? 'the end of the path' : w.t.name}` : 'No squares left to walk'); else return false;
    paint(); return true;
  }
  function goPath() {
    const w = walker(); if (!w || !trail.length) return; if (s.via !== true) { toast('The game server is an older version. Press "Restart game" on the computer.'); return; } if (w.taken) { toast(`${w.t.name} can pass ${w.taken.name}, but not stop there`); return; }
    const o = { a: 'move', id: w.t.id, x: w.tip[0], y: w.tip[1], via: trail }; if (mode) use(o); else if (!doOrStack(o)) return; trail = [];
  }
  // Changes a part of the page only when it is different, and keeps what somebody is typing there.
  function put(el, html) {
    if (window.UI && UI.dragging && el.contains(UI.dragging)) return false; // a step is being dragged
    if (el._html === html) return false;
    const a = document.activeElement, k = el.contains(a) && a.dataset.k, val = k && a.value, typed = [...el.querySelectorAll('input[data-k]')].map((i) => [i.dataset.k, i.value]);
    el._html = html; el.innerHTML = html;
    for (const [n, v] of typed) { const i = el.querySelector(`input[data-k="${n}"]`); if (i && i.type !== 'checkbox' && i.type !== 'range') i.value = v; }
    if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); if (val !== undefined && n.tagName === 'INPUT' && n.type !== 'checkbox' && n.type !== 'range') n.value = val; } }
    faces(el); return true;
  }
  function face(t) { return `<span class="face" data-kind="${esc(t.kind)}" data-color="${t.side === 'hero' ? +t.color : ''}" style="--c:${t.side === 'hero' && S.COLORS[t.color] ? S.COLORS[t.color].hex : '#8d93a1'}" aria-hidden="true">${esc([...String(t.name || '?')][0])}</span>`; }
  function faces(el) {
    if (!lib('ART') || !ART.portrait) return;
    for (const f of el.querySelectorAll('.face[data-kind]')) { try { const c = ART.portrait(f.dataset.kind, 64, f.dataset.color === '' ? undefined : +f.dataset.color); if (c) { f.replaceChildren(c); f.classList.add('drawn'); } } catch { /* the letter stays */ } }
  }
  let toastT = 0;
  function toast(text, bad) { const t = $('#toast'); t.textContent = text; t.className = bad ? 'on bad' : 'on'; clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, 3200); }
  const kbd = (k) => `<kbd>${k}</kbd>`;

  // ---- one tap, one thing ----
  // A gate belongs to one big button. It closes when tapped, and opens again GAP after the server's answer changed what the button means.
  const gates = {};
  function gate(name, sig) {
    const g = gates[name] || (gates[name] = { sig, busy: 0, from: 0 });
    if (g.sig !== sig) { g.sig = sig; g.busy = 0; g.from = Date.now() + GAP; setTimeout(paint, GAP + 20); }
    return g;
  }
  const shut = (g) => !line || Date.now() < g.from || (g.busy && Date.now() - g.busy < 6000);
  function press(name, o) {
    const g = gates[name]; if (!g || shut(g)) return false;
    if (!act(o)) return false;
    g.busy = Date.now(); g.from = Date.now() + GAP; setTimeout(paint, 6050); play('tap'); paint(); return true;
  }
  const free = () => { for (const g of Object.values(gates)) if (g.busy) { g.busy = 0; setTimeout(paint, GAP + 20); } };

  const turnSig = () => (s ? [s.mode, exploring('together') && party().some((t) => t.intent), waits() && waits().plan.rev, !!running(), s.phase, s.round, s.turn, s.need.length > 0].join('|') : '');
  // In the order they came in: secret rolls have high numbers, so the numbers do not tell.
  const came = new Map(); let arrivals = 0;
  const pending = () => { const l = (s && s.dm && s.dm.pending) || []; for (const r of l) if (!came.has(r.n)) came.set(r.n, arrivals++); return [...l].sort((a, b) => came.get(a.n) - came.get(b.n)); };
  function decide(ok) { const r = pending()[0]; if (r) press('roll', { a: 'decide', roll: r.n, ok }); }
  function stepGo() { if (exploring('together') && party().some((t) => t.intent)) press('next', { a: 'step' }); }
  function next() {
    if (!s) return; if (exploring('together')) return stepGo();
    if (running() || undecided()) return; const w = waits(); if (w) return press('next', { a: 'approve', id: w.id, rev: w.plan.rev, ...(exploring('steps') ? { one: true } : {}) });
    if (exploring('steps')) return;
    if (s.phase !== 'battle') { if (s.tokens.some((t) => t.side === 'hero')) press('next', { a: 'battle' }); } else press('next', { a: 'next' });
  }
  function undo() { if (s && s.dm && s.dm.canUndo) press('undo', { a: 'undo' }); }

  // ---- drawing ----
  // ---- the drawer between the map and the turn order, and a bar that always fits ----
  const TALL = matchMedia('(min-width: 760px)'), scale = () => (window.UI ? UI.scale : 1); let drawer = '', barKey = '';
  function openDrawer() {
    const at = TALL.matches && $('#panel').childElementCount ? sel : null, side = $('#side').offsetWidth; $('#table').classList.toggle('under', TALL.matches && innerHeight >= 500 && innerWidth - side - 312 * scale() < 370);
    const under = $('#table').classList.contains('under'), box = at && innerHeight >= 500 ? $('#drawer').getBoundingClientRect() : null, r = box && !under ? Math.round(box.width) : 0, b = box && under ? Math.round(box.height) : 0, map = $('#map'), key = [at, r, b, map.clientWidth].join(); // the drawer lies over the map
    if (key === drawer) return; drawer = key; map.style.setProperty('--right', r / scale() + 'px'); map.style.setProperty('--low', b / scale() + 'px'); map.classList.toggle('slim', map.clientWidth - r <= 470 * scale()); map.classList.toggle('thin', map.clientWidth - r <= 380 * scale()); if (board && board.cover) board.cover(r, b, at);
  }
  function fitBar() {
    const bar = $('#bar'), key = [innerWidth, scale(), $('#modeword').textContent, $('#count').textContent, bar.offsetWidth].join(); if (key === barKey) return; barKey = key; bar.classList.remove('t1', 't2'); if (!TALL.matches) return;
    const full = () => $('#bargear').getBoundingClientRect().right > bar.getBoundingClientRect().right + 1 || bar.scrollWidth > bar.clientWidth + 1; if (full()) bar.classList.add('t1'); if (full()) bar.classList.add('t2');
  }
  if (window.UI) UI.on(() => { if (me && s) paint(); }); else addEventListener('resize', () => { if (me && s) paint(); });
  function paint() {
    const inside = !!me; $('#enter').hidden = inside; $('#table').hidden = !inside; $('#lost').hidden = line || !!(note && note.stop) || !started; document.body.classList.toggle('off', !line);
    if (!inside) return paintEnter();
    $('#code').textContent = me.code; const here = room ? room.heroes.filter((h) => !h.away).length : 0, all = room ? room.heroes.length : 0; $('#count').textContent = here === all ? all : `${here}/${all}`;
    if (!s) return;
    if (sel && !token(sel)) { sel = null; ask = null; } if (mode && mode.id && !token(mode.id)) mode = null;
    keepTrail(); const pb = $('#pathbtn'); pb.setAttribute('aria-pressed', exact); pb.lastElementChild.textContent = exact ? 'My path' : 'Auto path'; pb.setAttribute('aria-label', pb.lastElementChild.textContent); paintRoll(); paintPanel(); fitBar(); openDrawer(); paintOrder(); paintFoot(); paintMode(); paintLayer(); paintLog(); marks();
  }

  const canShield = (r) => !!(r.ok && r.dice && !r.crit && (s.dm.guards || []).includes(r.target));
  let shownRoll = null, rollAt = 0; // rollAt: an attack has just taken the place of the panel, so a tap was meant for that
  function rollWords(r) {
    const by = token(r.by), to = token(r.target), a = actionOf(by, r.key), who = by ? by.name : r.name || 'Somebody', k = sheet(to);
    return { by, to, a, who, whom: to ? to.name : r.target ? 'somebody' : '', what: (a && a.name) || r.label || 'Attack', ac: k ? k.ac + ((s.dm.shields || []).includes(r.target) ? 5 : 0) + (r.cover ? 2 : 0) : null, save: a && a.save, sure: a && !a.save && a.hit === null };
  }
  function paintRoll() {
    const list = pending(), r = list[0], g = gate('roll', r ? r.n : null), el = $('#roll');
    if (!r) { put(el, ''); put($('#queue'), ''); shownRoll = null; return; }
    const w = rollWords(r), mod = Number.isFinite(r.mod) ? (r.mod < 0 ? ` − ${-r.mod}` : ` + ${r.mod}`) : '';
    const math = w.sure ? `<b class="total">Sure</b><span class="vs">This one never misses</span>`
      : `<b class="total">${esc(r.total)}</b><span class="vs">${w.save ? `${esc(w.whom)} needs <b>${w.save.dc}</b> to avoid it` : `against armor <b>${w.ac ?? '?'}</b>`}<small>${r.cover ? `Half cover behind ${esc(r.cover)}: +2. ` : ''}${r.adv ? `Advantage, higher of two dice${r.why ? ': ' + esc(r.why) : ''}. ` : r.dis ? `Disadvantage, lower of two dice: ${esc(r.why || 'the target dodges')}. ` : ''}${Number.isFinite(r.d20) ? `Rolled ${r.dice && r.dice.length > 1 && (r.adv || r.dis) ? r.dice.join(' and ') + ', keeps ' : ''}${r.d20}${mod}${r.d20 === 20 && !w.save ? ', a natural 20' : r.d20 === 1 && !w.save ? ', a natural 1' : ''}` : ''}</small></span>`;
    const dmg = r.dmg != null ? `<p class="dmg"><b>${esc(typeof r.dmg === 'object' ? r.dmg.total : r.dmg)}</b> ${w.a && w.a.dmgType ? esc(w.a.dmgType) + ' ' : ''}damage if it ${w.save ? 'fails' : 'hits'}${r.sneak ? ` (${r.sneak} of it Sneak Attack${r.pal ? `, ${esc(r.pal)} is next to the target` : ''})` : ''}${r.weak ? ', and twice that: a weak spot' : ''}${r.crit ? ', dice doubled' : ''}</p>` : '';
    put(el, `<div class="card"><h2>${w.by ? face(w.by) : ''}<span><b>${esc(w.who)}</b> ${w.whom ? `attacks <b>${esc(w.whom)}</b>` : ''}<small>${r.opp ? 'Opportunity attack, as it walks away: ' : ''}${esc(w.what)}</small></span></h2><div class="math">${math}</div>${dmg}${canShield(r) && r.total < w.ac + 5 ? `<p class="wait4">${esc(w.whom)} may still cast Shield. Give them a moment.</p>` : ''}${r.dice ? `<div class="edge">${[['adv', 'Advantage'], ['dis', 'Disadvantage']].map(([k, w]) => `<button type="button" data-do="edge" data-on="${k}" data-k="e-${k}" aria-pressed="${!!r[k]}">${w}</button>`).join('')}</div>${r.adv || r.dis ? `<div class="why" role="group" aria-label="Tell the table why">${(r.adv ? ['Clever idea', 'From behind', 'Off balance'] : ['Bad footing', 'In the dark', 'Distracted']).map((w) => `<button type="button" data-do="why" data-why="${w}" data-k="w-${w}" aria-pressed="${r.why === w}">${w}</button>`).join('')}</div>` : ''}` : ''}
      <div class="verdict">${w.sure ? `<button type="button" class="hit yes only" data-do="hit" data-k="hit"><b>Deal ${esc(r.dmg)} damage ${kbd('H')}</b></button></div></div>` : `<button type="button" class="hit${r.ok ? ' yes' : ''}" data-do="hit" data-k="hit"><b>${w.save ? 'Fails' : 'Hit'} ${kbd('H')}</b><small>${r.ok ? 'Suggested' : '&nbsp;'}</small></button><button type="button" class="miss${r.ok ? '' : ' yes'}" data-do="miss" data-k="miss"><b>${w.save ? 'Saves' : 'Miss'} ${kbd('M')}</b><small>${r.half ? 'half damage' : r.graze ? `still ${r.graze} damage` : ''}${r.ok ? '&nbsp;' : (r.half || r.graze ? ', ' : '') + 'Suggested'}</small></button></div></div>`}`);
    if (shownRoll !== r.n) { if (shownRoll == null) rollAt = Date.now(); shownRoll = r.n; $('#tray').scrollTop = 0; $('#say').textContent = `${w.who} ${w.whom ? 'attacks ' + w.whom : ''}, ${w.what}. ${w.sure ? '' : r.total + '. '}Suggested: ${r.ok ? 'hit' : 'miss'}.`; }
    el.classList.toggle('wait', shut(g));
    put($('#queue'), list.length > 1 ? `<h3>${list.length - 1} more waiting</h3><ol>${list.slice(1).map((x) => { const q = rollWords(x); return `<li><b>${esc(q.who)}</b> ${q.whom ? `attacks <b>${esc(q.whom)}</b>, ` : ''}${esc(q.what)}${q.sure ? '' : `: ${esc(x.total)}`}</li>`; }).join('')}</ol>` : '');
  }

  let askWhat = 'skill:Perception', askDc = 0; document.addEventListener('change', (e) => { if (e.target.id === 'asked') askWhat = e.target.value; if (e.target.id === 'askdc') askDc = +e.target.value; });
  // A player has to answer or to type in dice. When they are away, the DM does it for them.
  const paintWaiting = () => ((s.dm && s.dm.waiting) || []).map((w) => { const n = esc(nameOf(w.id)); return `<div class="card waitfor"><h3>${w.foe ? `${esc(nameOf(w.foe))} walks away from ${n}` : `${n} rolls real dice`}</h3><p>${w.roll ? `Waiting for the numbers: ${esc(w.roll)}` : `${n} decides: an opportunity attack?`}</p><div class="grid">${w.roll ? `<button type="button" data-do="rollfor" data-id="${esc(w.id)}" data-k="rf-${esc(w.id)}">Roll for ${n}</button>` : `<button type="button" data-do="strike" data-id="${esc(w.id)}" data-on="1" data-k="so-${esc(w.id)}">Strike for ${n}</button>`}${w.foe ? `<button type="button" data-do="strike" data-id="${esc(w.id)}" data-on="" data-k="sn-${esc(w.id)}">No strike</button>` : ''}</div></div>`; }).join('');
  // The answers to a check, until the DM puts them away.
  function paintAsked() { const q = s.dm && s.dm.asked, still = q ? s.tokens.filter((t) => t.side === 'hero' && !t.down && !q.list.some((x) => x.id === t.id) && (q.for || []).includes(t.id)) : []; return q ? `<div class="card asked"><div class="head"><h3>${esc(q.what)}${q.dc ? `, ${q.dc} or more` : ''}</h3><button type="button" class="x" data-do="asked" data-k="qx" aria-label="Close">✕</button></div>${q.list.map((x) => `<div class="ans"><b>${esc(x.name)}: ${x.total}</b>${x.ok === null ? `<button type="button" data-do="answer" data-id="${esc(x.id)}" data-ok="1" data-k="y-${esc(x.id)}">Success</button><button type="button" data-do="answer" data-id="${esc(x.id)}" data-ok="" data-k="n-${esc(x.id)}">Fails</button>` : `<span class="${x.ok ? 'good' : 'poor'}">${x.ok ? 'Success' : 'Fails'}</span>`}</div>`).join('')}${still.length ? `<p>Waiting for ${esc(still.map((t) => t.name).join(', '))}</p>` : ''}</div>` : ''; }
  // What a player wants to do this turn, step by step. The DM takes steps out, or approves the lot with the big button.
  const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/></svg>';
  const planOf = () => { if (exploring('steps')) { const c0 = token(sel); return c0 && c0.plan ? c0 : wanting()[0] || null; } const t = s && s.phase === 'battle' && s.approve ? token(s.turn) : null, c = token(sel), foe = s && s.phase === 'battle' ? token(s.turn) : null; return c && c.plan ? c : t && t.side === 'hero' ? t : foe && foe.plan ? foe : null; }, waits = () => { const t = s && token(s.turn); return exploring('steps') ? wanting().find((h) => !deedOf(h.id)) || null : t && t.plan && t.plan.sent && !t.plan.go && s.phase === 'battle' ? t : null; };
  const wanting = () => s.tokens.filter((t) => t.side === 'hero' && t.plan && t.plan.sent && !t.plan.go), deeds = () => (s && s.dm && s.dm.deeds) || [], deedOf = (id) => deeds().find((q) => q.id === id);
  const undecided = () => !!s && s.phase === 'battle' && !!pending().length; // the turn does not go on over an attack that waits for Hit or Miss
  const running = () => { const t = s && s.phase === 'battle' && token(s.turn); return t && t.plan && t.plan.go ? t : null; }; // an approved turn that waits for a decision
  // Lets the first step happen, or, while exploring, all of them.
  const stepBtns = (t) => { const p = t.plan; if (!p || !p.sent || p.go || t.side !== 'hero' || deedOf(t.id) || (s.phase === 'battle' && (s.turn !== t.id || p.steps.length < 2))) return ''; return `<div class="grid stepgo"><button type="button" class="gold" data-do="onestep" data-id="${esc(t.id)}" data-rev="${p.rev}" data-one="1" data-k="one-${esc(t.id)}">Only step 1</button>${p.steps.length > 1 && exploring('steps') ? `<button type="button" data-do="onestep" data-id="${esc(t.id)}" data-rev="${p.rev}" data-one="" data-k="allof-${esc(t.id)}">All ${p.steps.length} steps</button>` : ''}</div>`; };
  // Something said in words: the DM tells what happens, asks for a roll, or says no.
  const deedAsk = {}, askOf = (q) => deedAsk[q.id + q.key + q.text] || (deedAsk[q.id + q.key + q.text] = { what: S.DEEDS.find((x) => x.key === q.key).skills[0], dc: 0, on: '' });
  document.addEventListener('change', (e) => { const el = e.target.closest('[data-deed]'), q = el && deedOf(el.dataset.deed); if (q) askOf(q)[el.dataset.part] = el.dataset.part === 'dc' ? +el.value : el.value; });
  const options = (l, now) => l.map(([v, w]) => `<option value="${v}"${v === now ? ' selected' : ''}>${esc(w)}</option>`).join(''), DCS = [[0, 'I decide'], [5, 'Very easy, 5'], [10, 'Easy, 10'], [15, 'Medium, 15'], [20, 'Hard, 20'], [25, 'Very hard, 25'], [30, 'Nearly impossible, 30']], ONS = [['', 'Normal roll'], ['adv', 'Advantage'], ['dis', 'Disadvantage']];
  const deedHtml = () => deeds().map((q) => {
    const t = token(q.id), k = S.DEEDS.find((x) => x.key === q.key), a = askOf(q), first = k.skills, rest = Object.keys(S.SKILLS).filter((x) => !first.includes(x)), pick = (part, l, now, name) => `<select data-deed="${esc(q.id)}" data-part="${part}" data-k="da-${part}-${esc(q.id)}" aria-label="${name}">${l || options(part === 'dc' ? DCS : ONS, now)}</select>`; if (!t) return '';
    return `<div class="card waitfor deed"><div class="head">${face(t)}<h3>${esc(t.name)}<small>${esc(k.name)}${q.cost ? ', takes the action' : ''}</small></h3></div>${q.text ? `<p class="quote">“${esc(q.text)}”</p>` : ''}<p>Talk about it. Then:</p>
      <div class="grid"><button type="button" class="gold" data-do="deed" data-id="${esc(q.id)}" data-ok="1" data-k="dy-${esc(q.id)}">Done, go on</button><button type="button" data-do="deed" data-id="${esc(q.id)}" data-ok="" data-k="dn-${esc(q.id)}">No, not possible</button></div>
      <div class="askfor">${pick('what', `<optgroup label="By the book">${options(first.map((x) => [x, x]), a.what)}</optgroup><optgroup label="Other skills">${options(rest.map((x) => [x, x]), a.what)}</optgroup>`, a.what, 'Which roll')}${pick('dc', '', a.dc, 'How hard')}${pick('on', '', a.on, 'Advantage')}<button type="button" data-do="deedask" data-id="${esc(q.id)}" data-k="dr-${esc(q.id)}">Ask for a roll</button></div></div>`;
  }).join('');
  const restHtml = () => (s.dm && s.dm.rest ? `<div class="card waitfor"><h3>A short rest</h3><p>${esc(s.dm.rest.waiting.map(nameOf).join(' and '))} can still get something back.</p><div class="grid"><button type="button" data-do="restend" data-k="restend">The rest is over</button></div></div>` : '');
  function planHtml() {
    if (exploring('steps')) return wanting().map((t) => `<div class="card plan">${stackHtml(t)}${stepBtns(t)}</div>`).join('');
    const t = planOf(); if (!t || t.down || (t.side === 'monster' && t.id === sel)) return ''; // a chosen monster has its stack on its own card
    return `<div class="card plan">${stackHtml(t)}${stepBtns(t)}</div>`;
  }
  function stackHtml(t) {
    const p = t.plan, up = s.turn === t.id, foe = t.side === 'monster', edit = foe && !!draftOf(t);
    if (!p) return `<h3>${esc(t.name)} is choosing what to do</h3>`;
    return `<div class="head">${foe && t.id === sel ? '' : face(t)}<h3>${foe && !p.go ? (up ? 'This turn' : 'Its next turn') + (p.why ? `<small class="poor">Stopped: ${S.stepWhy(p.steps[0], p.why).toLowerCase()}</small>` : '') : p.go ? `${esc(t.name)}: still to do` : p.sent ? `${esc(t.name)} wants to${up || s.phase !== 'battle' ? '' : ', next turn'}` : `${esc(t.name)} is still choosing`}</h3>${p.sent ? `<button type="button" class="trashall" data-do="trash" data-id="${esc(t.id)}" data-rev="${p.rev}" data-n="" data-k="trashall">${TRASH}All</button>` : ''}</div><ol class="psteps" data-id="${esc(t.id)}" data-rev="${p.rev}">${p.steps.map((x, i) => { const w = S.stepWords(t, x, nameOf); return `<li class="k-${w.kind}${x.bad ? ' bad' : ''}">${edit && p.steps.length > 1 ? `<button type="button" class="sgrip" data-k="grip${i}" aria-label="Move step ${i + 1}: drag it, or use the arrow keys"></button>` : ''}<i>${i + 1}</i><span><b>${esc(w.text)}</b>${x.bad ? `<small>${S.stepWhy(x)}</small>` : w.bonus ? '<small>Bonus action</small>' : ''}</span>${p.sent ? `<button type="button" class="trash" data-do="trash" data-id="${esc(t.id)}" data-rev="${p.rev}" data-n="${i}" data-k="trash${i}" aria-label="Take out step ${i + 1}">${TRASH}</button>` : ''}</li>`; }).join('')}</ol>`;
  }
  let drew = '';
  function paintPlan() { // the same steps on the map
    const t = planOf(), l = t && t.plan ? t.plan.steps : [], w = trail.length ? walker() : null, own = w ? [w.at, ...trail] : [], key = JSON.stringify([l, t && t.x, t && t.y, own]); if (!board || key === drew || !board.steps) return; drew = key;
    board.path([...(w && t && w.t !== t ? [] : l.flatMap((x) => x.path || [])), ...own]); board.steps(l.map((x) => { const o = x.k === 'use' && x.target && token(x.target), [a, b] = x.k === 'move' ? x.to : x.k === 'door' ? x.at : o ? [o.x, o.y] : x.from || [t.x, t.y]; return { x: a, y: b, kind: S.stepWords(t, x, nameOf).kind, bad: x.bad }; }));
  }
  function paintPanel() {
    const t = token(sel), el = $('#panel'); put($('#answers'), snareHtml() + deedHtml() + restHtml() + paintWaiting() + `${s.phase === 'battle' && s.round && !pending().length && s.tokens.some((t) => t.side === 'monster' && t.down) && !s.tokens.some((t) => t.side === 'monster' && !t.down && (!t.hidden || s.order.some((o) => o.id === t.id))) ? '<button type="button" class="wonit" data-do="end" data-why="won" data-k="wonit">All enemies are down: the heroes win!</button>' : ''}` + planHtml() + paintAsked()); paintPlan();
    if (!t) { put(el, ''); return; }
    const hero = t.side === 'hero', k = sheet(t), pct = t.max ? Math.max(0, Math.min(100, t.hp / t.max * 100)) : 0;
    const head = `<div class="who">${face(t)}<h2>${esc(t.name)}<small>${''}${k ? `armor ${k.ac}, ${k.speed * S.FEET} ft` : ''}${t.hidden ? ', hidden' : ''}${awayOf(t.id) ? ', away' : ''}</small></h2><button type="button" class="x" data-do="close" data-k="close" aria-label="Close">✕</button></div>`;
    if (ask && ask.id === t.id && (ask.what === 'remove' || ask.what === 'kick')) {
      put(el, `<div class="card">${head}${question(hero ? `Remove ${t.name} from the game?` : `Take ${t.name} off the map?`, hero ? 'The hero leaves for good. This cannot be undone.' : 'You can undo this.', hero ? 'Remove player' : 'Remove')}</div>`); return;
    }
    if (mode && mode.k === 'target' && mode.id === t.id) {
      const a = actionOf(t, mode.key), list = targets(t, a);
      put(el, `<div class="card">${head}<h3>${esc(a.name)}: at whom?</h3><div class="grid">${list.map((x) => { const d = dist(posed(t), x), df = draftOf(t), wall = df ? !df.clear.includes(x.id) : s.turn === t.id && s.dm.clear && !s.dm.clear.includes(x.id); return `<button type="button" data-do="target" data-id="${esc(x.id)}" data-k="t-${esc(x.id)}" ${d > a.range || wall ? 'disabled' : ''}>${esc(x.name)}<small>${d > a.range ? 'Too far, ' : wall ? 'No clear line, ' : ''}${d * S.FEET} ft</small></button>`; }).join('') || '<p>Nobody to attack.</p>'}<button type="button" data-do="cancel" data-k="cancel">Cancel ${kbd('Esc')}</button></div></div>`); return;
    }
    // Always in the same order: hit points right under the name, then what one does most, and what is rare behind More.
    if (openFor !== t.id) { openFor = t.id; opened = {}; } const battle = s.phase === 'battle', wait = battle && s.turn !== t.id, df = draftOf(t), group = (html, cls = '') => (html ? `<section class="pg${cls ? ' ' + cls : ''}">${html}</section>` : ''), B = (what, word, more = '') => `<button type="button" data-do="${what}" data-k="${what}" ${more}>${word}</button>`, fold = (key, word) => `<button type="button" class="wide fold" data-do="openup" data-v="${key}" data-k="open-${key}" aria-expanded="${!!opened[key]}">${word}</button>`;
    const line = (word, sign) => `<div class="hpline ${sign < 0 ? 'lose' : 'gain'}"><span>${word}</span>${[1, 5, 10].map((n) => `<button type="button" data-do="hp" data-by="${sign * n}" data-k="hp${sign * n}" aria-label="${sign < 0 ? 'Lose' : 'Gain'} ${n}">${n}</button>`).join('')}${sign < 0 ? `<button type="button" data-do="openup" data-v="pad" data-k="pad" aria-expanded="${!!opened.pad}" aria-label="Another number">…</button>` : ''}</div>`;
    const pad = opened.pad ? `<div class="pad"><input data-k="amount" id="amount" inputmode="none" autocomplete="off" maxlength="3" placeholder="Number" aria-label="Amount of hit points">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-do="digit" data-v="${n}" data-k="n${n}">${n}</button>`).join('')}<button type="button" data-do="digit" data-v="back" data-k="nb" aria-label="Take back a digit">⌫</button><button type="button" data-do="digit" data-v="0" data-k="n0">0</button><button type="button" class="hurt" data-do="hurt" data-k="hurt">Hurt</button><button type="button" class="heal" data-do="heal" data-k="heal">Heal</button></div>` : '';
    const hp = `<div class="hpbar" role="img" aria-label="${t.hp} of ${t.max} hit points"><i style="width:${pct}%" class="${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"></i><b>${t.hp} / ${t.max} HP${t.down ? ', down' : ''}</b></div>${t.down && !hero ? '' : line('Hurt', -1)}${line('Heal', 1)}${pad}`;
    const acts = hero || t.down || !k ? '' : `<h3>${df ? (wait ? 'Its next turn' : 'Its turn') : 'Actions'}<small>${df ? `${df.left} square${df.left === 1 ? '' : 's'} left${df.acted ? ', has an action' : ''}` : wait ? 'Not its turn' : [s.dm.acted ? 'Already acted' : '', battle && s.dm.left != null ? `${s.dm.left} square${s.dm.left === 1 ? '' : 's'} left to walk` : ''].filter(Boolean).join(', ')}</small></h3><div class="grid">${k.actions.map((a) => `<button type="button" class="action" data-do="use" data-key="${a.key}" data-k="u-${a.key}">${esc(a.name)}<small>${a.hit != null ? `+${a.hit} to hit, ` : ''}${a.dmg ? esc(a.dmg) + ', ' : ''}${a.type === 'self' ? ((t.tags || []).includes('free') ? 'Done: nobody can strike it' : 'Bonus action') : a.range * S.FEET + ' ft'}${a.uses ? `, ${a.uses} uses` : ''}</small></button>`).join('')}</div>`;
    const own = !hero && !t.down && t.plan ? `<div class="plan own">${stackHtml(t)}</div>` : df && !wait ? '<p class="soft">Tap lit squares and actions. Nothing happens until you press Go.</p>' : '', turn = wait && acts && !own && !opened.turn ? fold('turn', df ? 'Plan its next turn' : 'Act out of turn') : own + acts;
    const askNow = askWhat.startsWith('stat:') ? S.ABILITIES[askWhat.slice(5)] : askWhat.slice(6), asks = hero && !t.down ? `<div class="grid"><button type="button" data-do="askfor" data-id="${esc(t.id)}" data-k="a1"><small>Ask for</small>${esc(askNow)}${askDc ? `<small>Difficulty ${askDc}</small>` : ''}</button><button type="button" data-do="openup" data-v="ask" data-k="open-ask" aria-expanded="${!!opened.ask}">Another roll…</button></div>${opened.ask ? `<div class="askfor"><select id="asked" data-k="asked" aria-label="Which roll">${[...Object.keys(S.SKILLS), ...Object.entries(S.ABILITIES).map(([k, w]) => [k, w])].map((x) => { const v = Array.isArray(x) ? 'stat:' + x[0] : 'skill:' + x, w = Array.isArray(x) ? x[1] : x; return `<option value="${v}"${v === askWhat ? ' selected' : ''}>${esc(w)}</option>`; }).join('')}</select><select id="askdc" data-k="askdc" aria-label="How hard">${[[0, 'I decide'], [10, 'Easy, 10'], [15, 'Medium, 15'], [20, 'Hard, 20']].map(([v, w]) => `<option value="${v}"${v === askDc ? ' selected' : ''}>${w}</option>`).join('')}</select><button type="button" data-do="askfor" data-id="${esc(t.id)}" data-k="a3">Ask ${esc(t.name)}</button><button type="button" data-do="askfor" data-id="all" data-k="a2">Ask everybody</button></div>` : ''}` : '';
    const looks = t.ring && window.LOOKS && !(t.down && !hero), on = looks ? LOOKS.level(t) : {}, chips = Object.keys(on).length ? `<div class="chips">${Object.keys(on).map((b) => `<button type="button" data-do="unbadge" data-v="${b}" data-k="chip-${b}" aria-label="Take off ${esc(BADGES.LIST[b].name)}">${LOOKS.badgePic(b, b === 'exhausted' ? on[b] : 0)}${esc(BADGES.LIST[b].name)}${b === 'exhausted' ? ' ' + on[b] : ''}<i aria-hidden="true">✕</i></button>`).join('')}</div>` : '';
    const does = t.down && !hero ? '' : `<div class="grid">${B('move', 'Walk<small>or drag it</small>')}${looks ? B('cond', 'Condition') : ''}</div>${chips}`, showing = hero || (t.down && !t.hidden) ? '' : B('hide', t.hidden ? 'Show to the players' : 'Hide from the players', `class="wide${t.hidden ? ' gold' : ''}"`);
    const edge = battle && !t.down ? `<h3>Next attack</h3><div class="grid">${[['adv', 'Advantage'], ['dis', 'Disadvantage']].map(([k, w]) => `<button type="button" class="edgebtn" data-do="grant" data-on="${k}" data-k="g-${k}" aria-pressed="${t.edge === k}">${w}</button>`).join('')}</div>${t.edge ? `<div class="why">${(t.edge === 'adv' ? ['Clever idea', 'From behind', 'Off balance'] : ['Bad footing', 'In the dark', 'Distracted']).map((w) => `<button type="button" data-do="grantwhy" data-why="${w}" data-k="gw-${w}" aria-pressed="${t.edgeWhy === w}">${w}</button>`).join('')}</div>` : ''}` : '';
    const need = battle && s.need.includes(t.id) ? `<button type="button" class="wide" data-do="init" data-id="${esc(t.id)}" data-k="init">Roll for the turn order</button>` : '', place = !hero && !t.down && battle && s.order.some((o) => o.id === t.id) ? `<h3>Turn order</h3><div class="grid"><button type="button" data-do="reroll" data-how="roll" data-k="ir">Roll again</button><button type="button" data-do="reroll" data-how="fixed" data-k="if">Take ${10 + S.MOD(k.dex)}</button></div>` : '';
    const more = `${fold('more', opened.more ? 'Less' : 'More…')}${opened.more ? `<div class="grid">${B('place', 'Put anywhere')}${B('mini', 'Mini', `aria-pressed="${!!t.mini}"`)}${looks ? B('looks', 'Ring and badges') : ''}${battle && !t.hidden && showing ? B('hide', 'Hide') : ''}</div>${place}<button type="button" class="danger wide away" data-do="${hero ? 'kick' : 'remove'}" data-k="remove">${hero ? 'Remove player' : 'Remove from the map'}</button>` : ''}`;
    put(el, `<div class="card who2">${head}${group(hp, 'hp')}${group(need)}${battle && !t.hidden ? '' : group(showing)}${group(battle ? turn : '')}${group(asks)}${group(does)}${group(battle ? edge : acts)}${group(more, 'more')}</div>`);
  }
  let openFor = null, opened = {}; // what is unfolded in the panel; closed again for the next one
  // `yes` does nothing in the first moment, so a double tap on Remove is not an answer.
  const question = (title, text, yes) => `<div class="ask" role="alertdialog" aria-label="${esc(title)}"><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="grid"><button type="button" class="danger full" data-do="yes" data-k="yes">${esc(yes)}</button><button type="button" data-do="no" data-k="no">Keep</button></div></div>`;
  const targets = (t, a) => s.tokens.filter((x) => x.id !== t.id && !x.down && (a.type === 'heal' ? x.side === t.side : x.side !== t.side)).sort((p, q) => dist(posed(t), p) - dist(posed(t), q));

  // Drag a row by its grip, or use the arrow keys on it. The list stays as it is until the row is let go.
  if (window.UI) UI.sortable('#drawer .psteps', (from, to, ol) => {
    const t = token(ol.dataset.id); if (from == null || !t || !t.plan || t.plan.rev !== +ol.dataset.rev) { if (from != null) toast('The steps changed. Try again.', true); return paint(); }
    const l = bareSteps(t), [x] = l.splice(from, 1); l.splice(to, 0, x); act({ a: 'plan', id: t.id, steps: l }); setTimeout(() => { if (me && s) paint(); }, 1500);
  });
  let drag = null; const listed = () => [...document.querySelectorAll('#order li[data-place]')], placed = () => listed().map((l) => l.dataset.place);
  const putBefore = (id, before) => { const l = placed(), i = l.indexOf(id); if (i < 0 || before === id || (l[i + 1] || null) === before) return; act({ a: 'order', id, before }); };
  // Where a part of the scaled list is on the screen. Older Safari answers in sizes from before the scaling.
  const place = (el) => { const r = el.getBoundingClientRect(), k = el.offsetWidth ? scale() / (r.width / el.offsetWidth) : 1, f = Math.abs(k - 1) < 0.03 ? 1 : k; return { left: r.left * f, top: r.top * f, right: r.right * f, bottom: r.bottom * f, width: r.width * f, height: r.height * f }; };
  function dragTo(x, y) {
    drag.x = x; drag.y = y; const across = getComputedStyle($('#order ul')).flexDirection === 'row', el = across ? $('#order ul') : $('#order'), box = place(el), p = across ? x : y, a = across ? box.left : box.top, z = across ? box.right : box.bottom, by = p < a + 44 ? -9 : p > z - 44 ? 9 : 0;
    if (by) el[across ? 'scrollLeft' : 'scrollTop'] += by;
    const now = across ? el.scrollLeft : el.scrollTop, u = scale(), d = (p - drag.from) / u + now - drag.scroll, all = listed(), li = all.find((l) => l.dataset.place === drag.id); if (!li) return;
    li.style.transform = across ? `translateX(${d}px)` : `translateY(${d}px)`; li.classList.add('drag'); let before = null, last = null;
    for (const l of all) { l.classList.remove('above', 'below'); if (l === li) continue; const r = place(l); if (before === null && p < (across ? r.left + r.width / 2 : r.top + r.height / 2)) before = l; last = l; }
    if (before) before.classList.add('above'); else if (last) last.classList.add('below'); drag.before = before ? before.dataset.place : null; drag.moved = drag.moved || Math.abs(d) > 6;
  }
  function dragEnd(ok) { if (!drag) return; const { id, before, moved, timer } = drag; clearInterval(timer); drag = null; for (const l of listed()) { l.classList.remove('drag', 'above', 'below'); l.style.transform = ''; } if (ok && moved) putBefore(id, before); paint(); }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.grip'); if (!b || drag || e.button) return; const ul = $('#order ul'), across = getComputedStyle(ul).flexDirection === 'row'; e.preventDefault(); b.focus({ preventScroll: true }); try { b.setPointerCapture(e.pointerId); } catch { /* an old browser */ }
    drag = { id: b.dataset.id, pointer: e.pointerId, from: across ? e.clientX : e.clientY, scroll: across ? ul.scrollLeft : $('#order').scrollTop, before: undefined, moved: false, x: e.clientX, y: e.clientY }; drag.timer = setInterval(() => { if (drag && drag.moved) dragTo(drag.x, drag.y); }, 30);
  });
  document.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.pointer) dragTo(e.clientX, e.clientY); });
  document.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.pointer) dragEnd(true); }); document.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.pointer) dragEnd(false); });
  document.addEventListener('keydown', (e) => {
    const b = e.target.closest && e.target.closest('.grip'); if (!b) return; const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]; if (!by) return; e.preventDefault(); const l = placed(), i = l.indexOf(b.dataset.id);
    if (i + by >= 0 && i + by < l.length) putBefore(b.dataset.id, by < 0 ? l[i - 1] : l[i + 2] || null);
  });
  function paintOrder() {
    if (drag) return; $('#order').classList.toggle('turns', !!s && s.phase === 'battle');
    const battle = s.phase === 'battle', el = $('#order'), rank = new Map(s.order.map((o) => [o.id, o.late ? '↓' : o.roll])), holds = new Set(s.order.filter((o) => o.held).map((o) => o.id));
    const list = battle ? [...s.order.map((o) => token(o.id)), ...s.tokens.filter((t) => !rank.has(t.id))].filter(Boolean).sort((a, b) => s.need.includes(b.id) - s.need.includes(a.id)) : [...s.tokens].sort((a, b) => (a.side === 'hero' ? 0 : 1) - (b.side === 'hero' ? 0 : 1));
    const none = !s.tokens.some((t) => t.side === 'hero');
    const row = (t) => {
      const need = battle && s.need.includes(t.id), now = battle && s.turn === t.id, nx = battle && s.next === t.id && !now;
      const st = [t.down ? ((t.tags || []).includes('dead') ? 'Dead' : (t.tags || []).includes('stable') ? 'Down, stable' : (t.tags || []).includes('dying') ? `Dying${t.saves ? `, ${t.saves.ok} good and ${t.saves.bad} bad` : ''}` : 'Down') : '', now ? 'Now' : nx ? 'Next' : '', need ? 'Has to roll' : '', battle && t.plan && t.plan.sent && !now ? 'Plan ready' : '', battle && holds.has(t.id) ? 'Holding' : '', t.hidden ? 'Hidden' : '', battle && t.fights && !need && !rank.has(t.id) && !t.down ? 'Waiting' : '', exploring('together') && t.side === 'hero' && !t.down ? wishOf(t) : '', awayOf(t.id) ? 'Away' : ''].filter(Boolean).join(', ');
      return `<li class="${now ? 'now' : ''}${t.down ? ' down' : ''}${t.hidden ? ' hid' : ''}${need ? ' need' : ''}${t.fights === false ? ' out' : ''}"${battle && rank.has(t.id) ? ` data-place="${esc(t.id)}"` : ''}>${battle && rank.has(t.id) ? `<button type="button" class="grip" data-id="${esc(t.id)}" data-k="d-${esc(t.id)}" aria-label="Move ${esc(t.name)} in the turn order" title="Drag to change the turn order"><i></i></button>` : ''}<button type="button" class="row" data-do="pick" data-id="${esc(t.id)}" data-k="o-${esc(t.id)}" aria-pressed="${sel === t.id}">${face(t)}<span class="n"><b>${esc(t.name)}</b>${st ? `<small>${esc(st)}</small>` : ''}</span><span class="h">${t.hp}<small>/${t.max}</small></span>${battle ? `<span class="r" title="Turn order roll">${rank.has(t.id) ? rank.get(t.id) : '–'}</span>` : ''}</button>${need ? `<button type="button" data-do="init" data-id="${esc(t.id)}" data-k="i-${esc(t.id)}" aria-label="Roll for ${esc(t.name)}">Roll</button>` : ''}${typeof t.fights !== 'boolean' || (t.down && t.side !== 'hero') ? '' : `<button type="button" class="infight" role="switch" aria-checked="${t.fights}" data-do="active" data-id="${esc(t.id)}" data-k="f-${esc(t.id)}" aria-label="${esc(t.name)} is in the fight" title="${t.fights ? 'In the fight' : 'Not in the fight'}"><i></i></button>`}</li>`;
    };
    const quit = ask && ask.what === 'peace';
    const was = el.scrollTop; const changed = put(el, `<div class="head"><h3>${battle ? (!s.round ? 'Rolling for turns' : `Round ${s.round}`) : exploring('together') ? 'What they want to do' : exploring('freeze') ? 'On the map: frozen' : 'On the map'}</h3>${!battle && s.tokens.some((t) => t.side === 'hero') && !(s.dm && s.dm.rest) ? '<button type="button" data-do="rest" data-k="rest">Rest</button>' : ''}${battle ? '<button type="button" data-do="peace" data-k="peace">End battle</button>' : s.tokens.some((t) => t.side === 'hero' && !t.down) && s.tokens.some((t) => t.side === 'monster' && !t.down && !t.hidden) ? '<button type="button" data-do="ambush" data-k="ambush">Surprise attack</button>' : ''}</div>${quit ? `<div class="ask" role="alertdialog" aria-label="How does it end?"><h3>How does it end?</h3><p>The TV tells everybody. You can undo this.</p><div class="grid">${s.tokens.some((t) => t.side === 'hero' && !t.down) ? '<button type="button" data-do="end" data-why="won" data-k="e1">The heroes win</button>' : '<button type="button" data-do="end" data-why="lost" data-k="e1">The heroes fall<small>Captured, saved, or worse: you tell it</small></button>'}<button type="button" data-do="end" data-why="flee" data-k="e2">The enemies flee<small>They leave the map</small></button><button type="button" data-do="end" data-k="e3">Just stop</button><button type="button" data-do="no" data-k="no">Keep fighting</button></div></div>` : ''}
      ${none ? `<div class="empty"><b>No players yet</b><p>They scan the code, or type ${esc(me.code)}.</p><button type="button" class="gold" data-do="invite" data-k="inv">Show the code</button></div>` : ''}${list.length && s.tokens.some((t) => typeof t.fights === 'boolean') ? `<p class="cap">${battle ? 'Drag to change the order' : ''}<span>In the fight</span></p>` : ''}<ul>${list.map((t, i) => (battle && !rank.has(t.id) && !s.need.includes(t.id) && (!i || rank.has(list[i - 1].id) || s.need.includes(list[i - 1].id)) ? '<li class="sep">Not in the fight</li>' : '') + row(t)).join('')}</ul>`);
    if (changed) { el.scrollTop = was; const now = el.querySelector('.now'); if (now && el._turn !== s.turn) now.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } el._turn = s.turn;
  }

  // What a hero wants to do, when the party moves together.
  function wishOf(t) { const w = t.intent; if (!w) return 'Deciding'; const l = [w.to ? `Walks ${dist(t, { x: w.to[0], y: w.to[1] })}` : w.ready ? 'Stays' : '', w.door && 'uses the door', w.say && `“${w.say}”`].filter(Boolean).join(', '); return (w.ready ? 'Ready: ' : 'Deciding: ') + (l || '…'); }
  const whoFights = () => { if (!s.tokens.some((t) => typeof t.fights === 'boolean')) return 'Everybody rolls for a turn'; const n = (side) => s.tokens.filter((t) => t.side === side && t.fights && !t.down).length, h = n('hero'), m = n('monster'); return `${h} player${h === 1 ? '' : 's'}, ${m || 'no'} ${m === 1 ? 'enemy' : 'enemies'}`; };
  function paintFoot() {
    const m = s.mode || 'free'; $('#modeword').textContent = ': ' + (MODES.find((x) => x[0] === m) || MODES[0])[1]; $('#modebtn').classList.toggle('on', m !== 'free'); $('#modebtn').setAttribute('aria-label', 'Mode: ' + m);
    if (view === 'mode' || view === 'look' || view === 'cond') paintDlg(); $('#foot').classList.toggle('three', exploring('together') || exploring('steps')); $('#foot').classList.toggle('steps', exploring('steps'));
    if (exploring('steps')) {
      const w = waits(), d1 = deeds()[0], g3 = gate('next', turnSig()), u3 = gate('undo', 0), n = party().length;
      put($('#foot'), `<button type="button" data-do="undo" data-k="undo" ${s.dm && s.dm.canUndo ? '' : 'disabled'}><b>Undo</b></button><button type="button" class="calm" data-do="fight" data-k="fight" ${n ? '' : 'disabled'}><b>Start battle</b><small>${whoFights()}</small></button><button type="button" class="next" data-do="next" data-k="next" ${w ? '' : 'disabled'}><b>Next step ${kbd('N')}</b><small>${w ? `${esc(w.name)}: ${esc(S.stepWords(w, w.plan.steps[0], nameOf).text)}` : d1 ? `Answer ${esc(nameOf(d1.id))} first` : n ? 'The players are thinking' : 'Needs a player'}</small></button>`);
      $('#foot .next').classList.toggle('wait', !!shut(g3)); $('#foot [data-do=undo]').classList.toggle('wait', !!shut(u3)); return;
    }
    if (exploring('together')) {
      const l = party(), n = l.filter(ready).length, some = l.some((t) => t.intent), g2 = gate('next', turnSig()), u2 = gate('undo', 0);
      put($('#foot'), `<button type="button" data-do="undo" data-k="undo" ${s.dm && s.dm.canUndo ? '' : 'disabled'}><b>Undo</b></button><button type="button" class="calm" data-do="fight" data-k="fight" ${l.length ? '' : 'disabled'}><b>Start battle</b><small>${whoFights()}</small></button><button type="button" class="next" data-do="stepgo" data-k="stepgo" ${some ? '' : 'disabled'}><b>Go ${kbd('N')}</b><small>${!l.length ? 'Needs a player' : n === l.length ? 'Everybody is ready' : `${n} of ${l.length} ready`}</small></button>`);
      $('#foot .next').classList.toggle('wait', !!shut(g2)); $('#foot [data-do=undo]').classList.toggle('wait', !!shut(u2)); return;
    }
    const battle = s.phase === 'battle', g = gate('next', turnSig()), u = gate('undo', 0), heroes = s.tokens.some((t) => t.side === 'hero'), can = !!(s.dm && s.dm.canUndo), nx = token(s.next), early = battle && !s.round && s.need.length; // `next` then starts the fight without those who did not roll
    const held = s.dm && s.dm.walk && token(s.dm.walk), ask4 = waits(), busy = held || running(), first = !busy && undecided(), word = first ? 'Next turn' : held ? 'Waiting' : busy ? `${busy.name}'s turn` : ask4 ? (ask4.side === 'monster' ? 'Go' : 'Approve') : !battle ? 'Start battle' : early ? 'Start anyway' : 'Next turn', sub = first ? 'Hit or miss? Decide first' : held ? (pending().length ? 'Decide the roll, then it walks on' : `Does ${(s.dm.waiting.find((w) => w.foe) ? nameOf(s.dm.waiting.find((w) => w.foe).id) : 'the hero')} strike?`) : busy ? (deedOf(busy.id) ? 'Say what happens, then it goes on' : pending().length ? 'Decide the roll, then it goes on' : `${busy.name} rolls the dice`) : ask4 ? `${ask4.name}: ${ask4.plan.steps.length} step${ask4.plan.steps.length === 1 ? '' : 's'}${(() => { const n = ask4.plan.steps.findIndex((x) => x.bad); return n < 0 ? '' : `, stops at step ${n + 1}`; })()}` : !battle ? (heroes ? whoFights() : 'Needs a player') : early ? 'Not rolled: ' + s.need.map(nameOf).join(', ') : token(s.turn) && token(s.turn).down ? `Rolls the death save for ${token(s.turn).name}` : nx ? `Then: ${nx.name}` : '';
    put($('#foot'), `<button type="button" data-do="undo" data-k="undo" ${can ? '' : 'disabled'}><b>Undo ${kbd('U')}</b></button><button type="button" class="next" data-do="next" data-k="next" ${busy || first || (!battle && !heroes) ? 'disabled' : ''}><b>${esc(word)} ${kbd('N')}</b><small>${esc(sub)}</small></button>`);
    $('#foot .next').classList.toggle('wait', !!shut(g)); $('#foot [data-do=undo]').classList.toggle('wait', !!shut(u));
  }

  function paintMode() {
    const el = $('#mode'), w = trail.length ? walker() : null; el.hidden = !mode && !w;
    if (w) { put(el, `<span role="status">${w.taken ? `${esc(w.t.name)} can pass ${esc(w.taken.name)}, not stop there` : `${esc(w.t.name)}: ${w.cost} of ${w.left} squares`}</span><button type="button" class="gold" data-do="pathgo" data-k="pathgo" ${w.taken ? 'disabled' : ''}>${draftOf(w.t) ? 'Add to stack' : 'Walk'}</button><button type="button" data-do="pathback" data-k="pathback">Back 1</button><button type="button" data-do="pathoff" data-k="pathoff" aria-label="Drop this path">✕</button>`); return; } if (!mode) return;
    const t = token(mode.id), text = mode.k === 'ping' ? `Ping, ${S.PINGS[mode.look][0]}: tap a place on the map` : mode.k === 'spawn' ? `${S.MONSTERS[mode.kind].name}: tap a free square. Each tap adds one.` : mode.k === 'target' ? `${t.name}, ${actionOf(t, mode.key).name}: tap a target` : mode.free ? `Tap any free square for ${t.name}` : exact ? `Tap the squares of ${t.name}'s path one by one` : `Tap where ${t.name} walks to`;
    put(el, `<span role="status">${esc(text)}</span><button type="button" data-do="cancel" data-k="mode">${mode.k === 'spawn' ? 'Done' : 'Cancel'} ${kbd('Esc')}</button>`);
  }
  let marked = '';
  let walked = 'null';
  function marks() {
    if (!board) return;
    const r = pending()[0], t = token(sel); let ids = null;
    if (mode && mode.k === 'target') { const a = actionOf(t, mode.key); ids = targets(t, a).filter((x) => dist(posed(t), x) <= a.range).map((x) => x.id); } else if (t) ids = [t.id]; else if (r) ids = [r.by, r.target].filter((id) => token(id));
    const k = JSON.stringify(ids); if (k !== marked) { marked = k; board.mark(ids); }
    const chosen = t && !r && (!mode || (mode.k === 'move' && !mode.free && mode.id === t.id)) ? draftOf(t) : null, foe = token(s.turn), walk = chosen ? chosen.reach : draftOf(foe) && !t && !mode && !r ? draftOf(foe).reach : (!mode || (mode.k === 'move' && !mode.free && mode.id === s.turn)) && !r && s.dm && s.dm.reach && foe && foe.side === 'monster' && (!sel || sel === s.turn) ? s.dm.reach : null, own = exact && (!mode || mode.k === 'move') ? walker() : null, w = JSON.stringify(own ? own.next : walk); if (w !== walked) { walked = w; board.reach(own ? own.next : walk); } // where the monster whose turn it is can still go
  }

  // ---- the log ----
  // The server writes it, see story.js. Newest first; the window has all of it, the box beside the map the last 60 lines.
  let walks = true; try { walks = localStorage.getItem('tc.logwalks') !== 'no'; } catch { /* only for now */ }
  const clock = (at) => { const d = new Date(at); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; }, logText = (x) => esc(x).replace(/\u0001/g, '<b>').replace(/\u0002/g, '</b>');
  const logHtml = (max = Infinity) => { const l = log.filter((x) => walks || x.k !== 'move').slice(0, max); return l.length ? `<ul>${l.map((x) => `<li${x.k === 'turn' ? ' class="turn"' : ''}><time>${clock(x.at)}</time><span>${logText(x.x)}</span></li>`).join('')}</ul>` : '<p>Moves, rolls and events show up here.</p>'; };
  const logBody = () => `<div class="seg n2 logseg" role="radiogroup" aria-label="What the log shows">${[[true, 'Everything'], [false, 'Without walking']].map(([v, w]) => `<button type="button" role="radio" aria-checked="${walks === v}" data-do="logwalks" data-v="${v}" data-k="lw-${v}">${w}</button>`).join('')}</div>${logHtml()}`;
  function paintLog() { put($('#log'), `<div class="head"><h3>Log</h3></div>${logHtml(60)}`); if (view === 'log') put($('#dlgbody'), logBody()); }
  function heard(ev) {
    if (!ev || typeof ev !== 'object') return;
    if (ev.e === 'plan') { if (ev.what === 'stop' || ev.what === 'seen' || ev.what === 'held') toast(`${nameOf(ev.id)}: ${ev.what === 'held' ? 'stopped on a trap, so the rest waits' : ev.what === 'seen' ? 'somebody new came into view, so the rest waits' : `a step did not work (${(S.STEPBAD[ev.code] || 'not possible').toLowerCase()})`}`, ev.what === 'stop'); return; }
    if (board) try { board.event(ev); } catch (e) { console.error(e); }
    if (ev.e === 'roll') {
      const r = ev.ROLL || (ev.roll && typeof ev.roll === 'object' ? ev.roll : ev); if (r.by === 'dm') { if (myRoll === 'wait') { myRoll = { ...r, secret: mySecret }; play('dice'); if (view === 'dice') paintDice(); } mySecret = false; } else if (r.target) play('soon');
    } else if (ev.e === 'snare') { play('soon'); toast(`${nameOf(ev.id)} stepped on: ${ev.name}`); } else if (ev.e === 'deed') play('soon'); else if (ev.e === 'travel') toast(`The party is now in ${ev.name}`); else if (ev.e === 'cheer') toast(`${ev.name}: “${ev.text}”`);
  }

  // ---- the first screen ----
  const ERR = { room: 'There is no game with that code.', key: 'That key does not work.', taken: 'Somebody already runs that game. Use the private key to take over.', slow: 'Too many tries. Wait a minute.', full: 'The server is full. Try again later.' };
  let started = false, failed = false, enterAt = 0; // failed: the server could not be reached yet
  function paintEnter() {
    if (!started) { put($('#enter'), `<div class="box"><h1>Table Cast</h1><p class="big">${failed ? 'Cannot reach the game. Trying again…' : 'Connecting…'}</p></div>`); return; }
    if (note && note.stop) { put($('#enter'), `<div class="box"><h1>${esc(note.title)}</h1><p class="big">${esc(note.text)}</p>${note.btns.map(([d, w], i) => `<button type="button" class="wide${i ? '' : ' gold'}" data-do="${d}">${esc(w)}</button>`).join('')}</div>`); return; }
    put($('#enter'), `<div class="box"><h1>Table Cast</h1><p class="big">Run the game as dungeon master</p>
      ${note ? `<p class="note" role="alert">${esc(note.text)}${note.back ? ' <button type="button" data-do="goback">Go back to my game</button>' : ''}</p>` : ''}
      ${ASKED ? `<form data-form="code"><input type="hidden" id="incode" value="${ASKED}"><button class="wide gold start">Run game ${ASKED}</button></form>` : `<form data-form="host" class="first"><button class="wide gold start" data-k="host">Start a new game</button><label for="gname">Its name, if you want one</label><input id="gname" data-k="gname" maxlength="24" autocomplete="off" placeholder="The Lost Crypt"></form>
      <form data-form="code"><h2><label for="incode">Is there a room code already?</label></h2><p>For example on the TV. You get the empty seat.</p><div class="line"><input id="incode" data-k="incode" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="1234"><button>Run this game</button></div></form>`}
      <form data-form="key"><h2><label for="inkey">Moving to this device?</label></h2><p>Type the private key from your other device.</p><div class="line"><input id="inkey" data-k="inkey" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234"><button>Take over</button></div></form>
      <p class="players"><button type="button" data-do="home"><svg class="home" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5M6 9.5V20h12V9.5M10 20v-6h4v6"/></svg> Home page</button></p></div>`);
  }
  const stop = (title, text, btns) => { note = { stop: true, title, text, btns }; };
  const cleanKey = (v) => { const m = /key=([a-z0-9]{6})/i.exec(v); return (m ? m[1] : v.replace(/[^a-z0-9]/gi, '')).toUpperCase(); };
  function out() { me = room = s = null; sel = mode = sent = ask = null; view = null; showKey = 0; log.length = 0; for (const k of Object.keys(gates)) delete gates[k]; for (const el of ['#roll', '#queue', '#panel', '#order', '#foot', '#log']) put($(el), ''); shownRoll = null; closeDlg(); if (board) { board.destroy(); board = null; } marked = ''; brushing = veiled = ''; layer = 'play'; layOpen = false; veil = {}; }
  const gone = () => stop('This game is gone', 'The server does not know it any more.', [['fresh', 'Start or join another game']]);
  const moved = () => stop('The DM seat moved', 'Another device runs the game now. The key still works here, so you can take the seat back.', lastKey ? [['retake', 'Take it back'], ['fresh', 'Do something else']] : [['fresh', 'Type the key or start a new game']]);

  // ---- talking to the server ----
  const on = {
    open({ seated }) {
      line = true; started = true;
      if (seated) { if (wantKey) { if (me && wantKey === me.key) wantKey = null; else { backKey = me && me.key; line = false; out(); net.forget(); return; } } } // another room's key was opened here
      else if (wantKey) { const k = wantKey; wantKey = null; checking = null; net.send({ t: 'dm', key: k }); }
      else if (checking) net.send({ t: 'peek', code: checking });
      free(); paint();
    },
    lost() { line = false; failed = true; paint(); },
    you(m) { if (ASKED) { ASKED = ''; history.replaceState(null, '', location.pathname); } const same = me && me.code === m.code; if (!same) { out(); note = null; } me = m; lastKey = m.key || lastKey; checking = null; note = null; if (!wantKey) backKey = null; const f = $('#enter'); f.innerHTML = ''; f._html = null; net.awake(); paint(); },
    room(m) { room = m; if (view === 'invite' || view === 'people' || view === 'tv' || view === 'maps') paintDlg(); keepMaps(); if (board) board.words(screenNow().words); paint(); },
    s(m) {
      const was = s; s = m; sent = null; if (was && was.phase !== 'battle' && m.phase === 'battle') { if (layer !== 'play') setLayer('play'); veil = {}; } if (was && was.map !== m.map && layer !== 'play') setLayer('play'); if (was && was.turn !== m.turn) { if (mode && mode.k !== 'spawn' && mode.k !== 'ping') mode = null; const now = token(m.turn), old = token(was.turn); if (sel && sel === was.turn && old && old.side === 'monster') sel = now && now.side === 'monster' ? now.id : null; } /* the panel goes on to the next monster */ if (gates.undo) gates.undo.busy = 0;
      const t = token(s.turn); if (was && was.turn !== s.turn && t && t.side === 'monster' && !mode && !ask && !typing() && matchMedia('(min-width: 760px)').matches) sel = t.id; // its actions are ready
      paint(); // first: a hidden box has no size for the map
      if (!board && lib('BOARD')) try { board = BOARD.create($('#board'), { mode: 'dm', onTap }); } catch (e) { console.error(e); }
      $('#nomap').hidden = !!board; $('#zoom').hidden = !board; if (board) { try { board.words(screenNow().words); board.state(s); } catch (e) { console.error(e); } marks(); }
    },
    ev: heard,
    log(m) { if (Array.isArray(m.all)) { log.length = 0; log.push(...m.all.slice().reverse()); } else for (const l of m.add || []) if (!log.length || l.n > log[0].n) log.unshift(l); if (log.length > 600) log.length = 600; paintLog(); },
    peek(m) { if (!checking || m.code !== checking) return; checking = null; if (m.ok) moved(); else gone(); paint(); },
    err(code) {
      free();
      if (!me) { enterAt = 0; if (note && note.stop && code === 'key') gone(); else note = { text: ERR[code] || 'That did not work. Try again.', back: backKey && code === 'key' }; checking = null; paint(); return; }
      const was = mode && mode.k === 'spawn' ? mode : sent && sent.mode, square = code === 'blocked' && was && (was.free || was.k === 'spawn'), sight = code === 'blocked' && was && was.k === 'target';
      if (sent && Date.now() - sent.at < 3000) { if (!mode) mode = sent.mode; sent = null; }
      if (code === 'bad' && Date.now() - pinged < 3000) { pinged = 0; play('error'); toast('The game server is an older version. Press "Restart game" in the Table Cast window, then reload this page.'); paint(); return; }
      play('error'); toast(code === 'full' ? 'That is a lot of badges. Take one off first.' : square ? 'Pick open floor with nobody on it. A door must be open.' : sight ? 'No clear line to that target' : { far: 'Too far', blocked: 'Something is in the way', used: 'Already used', down: 'Not while down', turn: 'Not their turn', slow: 'Slow down a little', wait: 'First the player decides about the strike', path: 'That path does not work any more', hush: 'First decide about the trap', no: 'Not possible now', bad: 'That did not work' }[code] || 'That did not work', true); paint();
    },
    bye({ other }) {
      const code = me && me.code, live = line;
      out();
      if (leaving) { leaving = false; lastKey = null; note = null; } else if (other) { line = false; stop('Open in another tab', 'This game runs in another tab of this browser.', [['again', 'Use this tab']]); }
      else if (live) moved(); else { checking = code; stop('Looking for your game', 'One moment.', []); } // open() comes next and asks which it is
      paint();
    },
  };

  // ---- taps on the map ----
  let mapAt = 0;
  // ---- fog of war by hand, on the DM's own maps ----
  let fogAdd = true, fogBox = false, fogSize = 1, dab = null; // dab: what is being painted. The brush paints quarter squares, like the blackout; the box takes whole squares
  const FOGSIZES = [[0.25, '¼'], [1, '1'], [2, '2'], [4, '4']];
  function fogBrush(what, wx, wy) {
    const m = s && lib('MAPS') && MAPS[s.map]; if (!m) return; const x = Math.floor(wx), y = Math.floor(wy), clip = (v, n) => Math.max(0, Math.min(n - 1, v));
    if (what === 'cancel') { dab = null; board.shade(null); return; } if (what === 'down') dab = { from: [x, y], last: [wx, wy], line: [[wx, wy]], cells: new Map() }; if (!dab) return;
    if (fogBox) { const [a, b, c, d] = dab.box = [clip(Math.min(x, dab.from[0]), m.w), clip(Math.min(y, dab.from[1]), m.h), clip(Math.max(x, dab.from[0]), m.w), clip(Math.max(y, dab.from[1]), m.h)]; dab.cells = new Map(); for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) dab.cells.set(i + ',' + j, [i, j]); }
    else if (what === 'down' || Math.hypot(wx - dab.last[0], wy - dab.last[1]) >= (what === 'up' ? 0.01 : 0.12)) { S.dab(m.w, m.h, dab.last, [wx, wy], fogSize, (i, j) => { dab.cells.set(j * m.w * 4 + i, [i, j]); }); if (what !== 'down') dab.line.push([wx, wy]); dab.last = [wx, wy]; }
    if (what !== 'up') { board.shade([...dab.cells.values()], fogAdd, !fogBox); return; } const { box, line, cells } = dab; dab = null; board.shade(null); if (!cells.size) return;
    if (fogBox) act({ a: 'fog', on: fogAdd, box }); else { const l = line.map((p) => p.map((v) => Math.round(Math.max(-9, Math.min(109, v)) * 100) / 100)); for (let i = 0; i < l.length; i += 119) { if (i && i === l.length - 1) break; act({ a: 'fog', on: fogAdd, size: fogSize, line: l.slice(i, i + 120) }); } } // the parts of a long stroke share a point
  }
  // ---- layers: what a tap on the map does, and what this screen draws ----
  let layer = 'play', layOpen = false, veil = {}, mark = null; // veil: hidden on this screen only. mark: the trap or note in the window
  const LAYERS = [['play', 'Play', 'Move, fight, open doors'], ['monsters', 'Monsters', 'Add, drag, hide'], ['traps', 'Traps & notes', 'Only you see them'], ['fog', 'Fog of war', 'Reveal and cover']];
  const layersNow = () => LAYERS.filter(([k]) => (k !== 'fog' || s.hand) && (k !== 'traps' || (s.dm && s.dm.marks))), marksNow = () => (s && s.dm && s.dm.marks) || [], markAt = (x, y) => marksNow().find((k) => k.x === x && k.y === y), myMap = () => room && (room.maps || []).find((m) => m.here && m.key);
  function setLayer(k) { layer = k; layOpen = false; mode = null; trail = []; ask = null; if (k !== 'play') sel = null; if (veil[k]) veil = { ...veil, [k]: false }; }
  // One finger drags what belongs to the layer; everywhere else it moves the map as always.
  // In the Play layer only the chosen one, so nobody moves by accident: to a lit square it walks, anywhere else it is put there.
  let held = null; const litAt = (x, y) => walked !== 'null' && JSON.parse(walked).some(([a, b]) => a === x && b === y);
  const freeAt = (x, y, id) => { const k = (MAPS[s.map].tiles[y] || '')[x] || ' '; return k !== '#' && k !== ' ' && (k !== '+' || !!s.doors[x + ',' + y]) && !s.tokens.some((t) => t.id !== id && t.x === x && t.y === y && !(t.side === 'monster' && t.down)); };
  function dragBrush(what, wx, wy) {
    const x = Math.floor(wx), y = Math.floor(wy), m = s && lib('MAPS') && MAPS[s.map];
    if (what === 'down') { if (mode || !m || !line) return false; const l = layer === 'play' ? [token(sel)].find((t) => t && t.x === x && t.y === y) : layer === 'monsters' ? s.tokens.filter((t) => t.side === 'monster' && t.x === x && t.y === y).sort((a, b) => !!a.down - !!b.down)[0] : markAt(x, y); if (!l) return false; held = { id: l.id || l.k, at: [wx, wy], far: false }; return true; }
    if (!held) return; const inside = x >= 0 && y >= 0 && x < m.w && y < m.h, still = !(held.far = held.far || Math.hypot(wx - held.at[0], wy - held.at[1]) > 0.6), who = layer !== 'traps' && token(held.id), home = who && who.x === x && who.y === y;
    if (what === 'move') { board.shade(inside && !still && !home ? [[x, y]] : null, !who || freeAt(x, y, who.id)); if (who && board.carry) board.carry(still ? null : who.id, wx, wy); return; } const h = held; held = null; board.shade(null); if (board.carry) board.carry(null); if (what !== 'up' || !inside) return;
    if (still) onTap(Math.floor(h.at[0]), Math.floor(h.at[1]), who ? h.id : null); else if (home) return; else if (layer === 'play' && who && litAt(x, y)) doOrStack({ a: 'move', id: h.id, x, y }); else if (who) { if (act({ a: 'move', id: h.id, x, y, free: true }) && s.phase === 'battle' && layer === 'play') toast('Put there. It costs no steps'); } else act({ a: 'markdo', k: h.id, do: 'move', x, y });
  }
  let brushing = '', veiled = '';
  function paintLayer() {
    if (!layersNow().some(([k]) => k === layer) || (layer === 'fog' && mode)) layer = 'play'; const el = $('#fogbar'), b = $('#laybtn'), want = board ? layer + (layer === 'fog' ? [fogBox, fogSize, fogAdd] : '') : '';
    b.lastElementChild.textContent = LAYERS.find(([k]) => k === layer)[1]; b.setAttribute('aria-expanded', layOpen); b.classList.toggle('on', layer !== 'play'); b.classList.toggle('blind', Object.values(veil).some(Boolean));
    if (board && brushing !== want) { brushing = want; dab = held = null; if (board.carry) board.carry(null); board.brush(layer === 'fog' ? fogBrush : dragBrush, layer === 'fog', layer === 'fog' && !fogBox ? fogSize : 0, fogAdd ? '#ffd35c' : '#ff8a75'); }
    const v = JSON.stringify({ ...veil, names: layer === 'traps' }); if (board && board.veil && v !== veiled) { veiled = v; board.veil(JSON.parse(v)); }
    el.hidden = layer === 'play' || !!mode; const t = (k, v2, on, w) => `<button type="button" data-do="fogset" data-f="${k}" data-v="${v2}" data-k="f-${k}${v2}" aria-pressed="${on}">${w}</button>`, done = '<button type="button" class="gold" data-do="layer" data-v="play" data-k="ldone">Done</button>';
    if (layer === 'fog') put(el, `<div>${t('add', 1, fogAdd, 'Reveal')}${t('add', '', !fogAdd, 'Cover')}</div><div>${t('box', '', !fogBox, 'Brush')}${t('box', 1, fogBox, 'Box')}</div>${fogBox ? '' : `<div role="group" aria-label="Size of the brush in squares">${FOGSIZES.map(([v, w]) => t('size', v, fogSize === v, w)).join('')}</div>`}<div><button type="button" data-do="fogall" data-v="1" data-k="fa1">Reveal all</button><button type="button" data-do="fogall" data-v="" data-k="fa0">Cover all</button></div>${done}`);
    else if (layer === 'monsters') put(el, `<p>Drag one to move it, tap it for more</p><button type="button" data-do="monster" data-k="ladd">Add</button>${done}`); else if (layer === 'traps') put(el, `<p>Tap a square to add, drag to move</p>${done}`);
    const box = $('#layers'); box.hidden = !layOpen; if (!layOpen) return;
    const EYE = (off) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>${off ? '<path d="M4 20L20 4"/>' : ''}</svg>`;
    put(box, `<ul>${layersNow().map(([k, n, hint]) => `<li${k === layer ? ' class="on"' : ''}>${k === 'play' ? '<span class="noeye"></span>' : `<button type="button" class="eye" data-do="eye" data-v="${k}" data-k="eye-${k}" aria-pressed="${!veil[k]}" aria-label="${n}: ${veil[k] ? 'show' : 'hide'} on this screen">${EYE(veil[k])}</button>`}<button type="button" class="lay" data-do="layer" data-v="${k}" data-k="lay-${k}" aria-pressed="${k === layer}"><b>${n}</b><small>${hint}</small></button></li>`).join('')}${myMap() ? `<li><span class="noeye"></span><button type="button" class="lay" data-do="laymap" data-k="lay-map"><b>Map</b><small>Blackout, doors: opens the map maker</small></button></li>` : ''}</ul><p>The eye only changes your own screen.</p>`);
  }
  // ---- the window for a trap or a note ----
  function markHtml() {
    const k = mark, old = k.k && marksNow().find((q) => q.k === k.k), trap = k.kind === 'trap';
    return `<form data-form="mark" class="markform"><div class="seg n4" role="radiogroup" aria-label="What is it">${Object.entries(S.MARKS).map(([q, [n]]) => `<button type="button" role="radio" aria-checked="${q === k.kind}" data-do="markkind" data-v="${q}" data-k="mk-${q}">${n}</button>`).join('')}</div>
      <p>${{ trap: 'A hero who walks onto it stops there. Then you decide what happens.', secret: 'A hidden door or a stash. Show it when they find it. It does not open a wall by itself.', lever: 'A lever, a riddle or a machine. You say what it does.', note: 'Anything you want to remember here.' }[k.kind]}</p>
      <label>Name<input data-k="mname" id="mname" maxlength="30" autocomplete="off" placeholder="${{ trap: 'Pit trap', secret: 'Secret door', lever: 'Rusty lever', note: 'Read this aloud' }[k.kind]}" value="${esc(k.name || '')}"></label><label>Note, only for you<input data-k="mnote" id="mnote" maxlength="200" autocomplete="off" value="${esc(k.note || '')}"></label>
      <div class="two"><label>Difficulty<input data-k="mdc" id="mdc" inputmode="numeric" maxlength="2" autocomplete="off" placeholder="13" value="${esc(k.dc || '')}"></label>${trap ? `<label>Damage<input data-k="mdmg" id="mdmg" maxlength="12" autocomplete="off" autocapitalize="none" placeholder="2d6" value="${esc(k.dmg || '')}"></label>` : ''}</div>
      ${old ? `<div class="grid"><button type="button" data-do="markdo" data-v="show" data-k="mshow">${old.shown ? 'Hide from the players' : 'Show to the players'}</button>${old.done ? '<button type="button" data-do="markdo" data-v="arm" data-k="marm">Arm it again</button>' : ''}<button type="button" class="danger" data-do="markdo" data-v="gone" data-k="mgone">Take away</button></div>` : ''}<button class="wide gold" data-k="msave">Save</button></form>`;
  }
  function saveMark() {
    const v = (id) => ($(id) ? $(id).value.trim() : ''), dc = v('#mdc'), dmg = v('#mdmg').replace(/ /g, ''); if (dc && !(/^\d+$/.test(dc) && +dc >= 1 && +dc <= 30)) { toast('Difficulty is a number from 1 to 30', true); return; } if (dmg && !/^([1-9]|1\d|20)?d(\d|[1-9]\d|100)([+-]\d{1,3})?$/i.test(dmg)) { toast('Write damage as dice, like 2d6 or 1d8+2', true); return; }
    if (act({ a: 'mark', ...(mark.k ? { k: mark.k } : { x: mark.x, y: mark.y }), kind: mark.kind, name: v('#mname'), note: v('#mnote'), dc: dc ? +dc : null, dmg: dmg.toLowerCase() })) closeDlg();
  }
  // A hero stands on a trap: what happens is up to the DM.
  const snAsk = {}, snOf = (q, k) => snAsk[q.id + q.k] || (snAsk[q.id + q.k] = { what: 'stat:dex', dc: k.dc || 0, on: '' });
  document.addEventListener('change', (e) => { const el = e.target.closest('[data-snare]'), a = el && snAsk[el.dataset.snare]; if (a) a[el.dataset.part] = el.dataset.part === 'dc' ? +el.value : el.value; });
  const snareHtml = () => ((s.dm && s.dm.snares) || []).map((q) => {
    const t = token(q.id), k = marksNow().find((x) => x.k === q.k); if (!t || !k) return ''; const a = snOf(q, k), id = esc(q.id + q.k), dcs = DCS.some(([n]) => n === k.dc) || !k.dc ? DCS : [...DCS, [k.dc, `This trap, ${k.dc}`]].sort((x, y) => x[0] - y[0]), first = ['Perception', 'Acrobatics', 'Investigation'];
    const b = (how, w, more = '') => `<button type="button" ${more}data-do="spring" data-id="${esc(q.id)}" data-m="${esc(q.k)}" data-how="${how}" data-k="sp-${how}-${id}">${w}</button>`, pick = (part, inner, name) => `<select data-snare="${id}" data-part="${part}" data-k="sn-${part}-${id}" aria-label="${name}">${inner}</select>`;
    return `<div class="card waitfor snare"><div class="head">${face(t)}<h3>${esc(t.name)} stepped on: ${esc(k.name)}<small>${[k.dc && `Difficulty ${k.dc}`, k.dmg && `${esc(k.dmg)} damage`, 'only you know'].filter(Boolean).join(', ')}</small></h3></div>${k.note ? `<p class="quote">${esc(k.note)}</p>` : ''}
      <div class="askfor">${pick('what', `<optgroup label="Often used">${options([['stat:dex', 'Dexterity'], ...first.map((x) => ['skill:' + x, x])], a.what)}</optgroup><optgroup label="Abilities">${options(Object.entries(S.ABILITIES).filter(([x]) => x !== 'dex').map(([x, w]) => ['stat:' + x, w]), a.what)}</optgroup><optgroup label="Other skills">${options(Object.keys(S.SKILLS).filter((x) => !first.includes(x)).map((x) => ['skill:' + x, x]), a.what)}</optgroup>`, 'Which roll')}${pick('dc', options(dcs, a.dc), 'How hard')}${pick('on', options(ONS, a.on), 'Advantage')}<button type="button" data-do="snareask" data-id="${esc(q.id)}" data-m="${esc(q.k)}" data-k="sa-${id}">Ask for a roll</button></div>
      <div class="grid">${b('full', k.dmg ? 'It goes off' : 'It goes off, no damage', 'class="danger" ')}${k.dmg ? b('half', 'Half damage') : ''}${b('seen', 'They see it in time')}${b('none', 'Nothing happens')}</div></div>`;
  }).join('');
  function onTap(x, y, id) {
    if (!s || !line) return;
    if (Date.now() - mapAt < (exact ? 150 : 350) || Date.now() - rollAt < 600) return; mapAt = Date.now(); // the second half of a double tap
    if (layOpen) { layOpen = false; paint(); return; }
    if (mode && mode.k === 'ping') { pinged = Date.now(); if (act({ a: 'ping', x, y, look: mode.look, secs: LOOKS.ping.secs })) mode = null; paint(); return; }
    if (layer === 'monsters' && !mode) { const t = token(id); sel = t && t.side === 'monster' ? id : null; ask = null; paint(); return; }
    if (layer === 'traps') { const k = markAt(x, y); mark = k ? { ...k } : { x, y, kind: (mark && mark.kind) || 'trap' }; openDlg('mark'); return; }
    if (exact && (!mode || (mode.k === 'move' && !mode.free)) && tapPath(x, y, id)) return;
    if (mode) {
      if (mode.k === 'target') { const t = token(id), a = actionOf(token(mode.id), mode.key); if (t && targets(token(mode.id), a).some((q) => q.id === t.id)) attack(id); else toast('Tap one of the marked targets'); return; }
      if (mode.k === 'spawn') act({ a: 'spawn', kind: mode.kind, x, y }); else use({ a: 'move', id: mode.id, x, y, free: !!mode.free });
      return;
    }
    const lit = walked !== 'null' && JSON.parse(walked).some(([a, b]) => a === x && b === y), who = id && token(id);
    if (lit && (!who || (who.down && who.side === 'monster'))) { doOrStack({ a: 'move', id: draftOf(token(sel)) ? sel : s.turn, x, y }); return; } // a lit square: the monster whose turn it is walks there, over a body or through a door too
    if (id && token(id)) { sel = id; ask = null; paint(); return; }
    const m = lib('MAPS') && MAPS[s.map];
    if (m && (m.tiles[y] || '')[x] === '+') { const t = token(sel); if (draftOf(t) && dist(posed(t), { x, y }) === 1) addStep(t, { k: 'door', at: [x, y] }); else act({ a: 'door', x, y }); return; }
    const pin = !sel && !veil.traps && markAt(x, y); if (pin) toast(`${pin.name}${pin.note ? ': ' + pin.note : ''}`);
    sel = null; if (ask && ask.id) ask = null; paint();
  }
  // Sends what the mode was for. If the server says no, the mode comes back.
  function use(o) { sent = { mode, at: Date.now() }; mode = null; if (!doOrStack(o)) { mode = sent.mode; sent = null; } paint(); }
  const attack = (id) => { if (mode && mode.k === 'target') use({ a: 'use', id: mode.id, key: mode.key, target: id }); };

  // ---- windows over the page ----
  const dlg = $('#dlg'), inner = $('#dlgin');
  // An open window covers everything outside it, so messages move into it.
  function over() { (dlg.open ? dlg : document.body).append($('#lost'), $('#toast')); }
  function openDlg(name) { view = name; myRoll = null; showKey = 0; ask = null; inner._html = null; paintDlg(); if (!dlg.open) dlg.showModal(); over(); }
  function closeDlg() { view = null; showKey = 0; ask = null; if (dlg.open) dlg.close(); }
  dlg.addEventListener('close', () => { if (ruler) DO.unruler(); over(); if (!dlg.open) put(inner, ''); // the private key must not stay in the page
    if (view) { view = null; showKey = 0; if (ask) ask = null; paint(); } });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDlg(); });
  const base = () => ((room && room.base) || location.origin).replace(/\/$/, '');
  const qr = (text) => { try { return lib('QR') ? QR.svg(text) : ''; } catch { return ''; } };
  // How the game runs. Each part is a heading with its choices, so there is room for more.
  const MODES = [['free', 'Free', 'Everybody walks and opens doors when they like.'], ['steps', 'Steps', 'Each player says what they do: walk there, search this, ask that. You let it happen one step at a time, talk about it, and ask for a roll when you want one.'], ['together', 'Together', 'Each player picks a square, says what they do and presses Ready. You press Go and they all move at once. They stop when a monster comes into view.'], ['freeze', 'Freeze', 'Nobody can walk or open doors. You can still move everybody.']];
  const exploring = (k) => !!s && s.phase !== 'battle' && (s.mode || 'free') === k, party = () => s.tokens.filter((t) => t.side === 'hero' && !t.down), ready = (t) => !!(t.intent && t.intent.ready);
  // Nothing changes until Save: `picks` holds what was tapped. A part that was not tapped keeps following the game.
  let picks = {}; const yes = (v) => v === true || v === 'true';
  function modeParts() {
    const l = [{ k: 'mode', name: 'Moving around', now: s.mode, options: MODES, note: s.phase === 'battle' ? 'In a battle the turns decide who moves, so this counts again after it.' : '', save: (v) => act({ a: 'mode', mode: v }) }]; if (!s.dm || typeof s.dm.fixed !== 'boolean') return l;
    l.push({ k: 'minis', name: 'Figures on the TV', now: s.dm.minis || 'none', options: [['none', 'Drawn', 'The TV draws everybody.'], ['heroes', 'Hero minis', 'Players put their own miniatures on the TV. It shows only the ring where each one stands. Enemies are drawn.'], ['all', 'All minis', 'Heroes and enemies are miniatures.']], note: 'You can change it for one hero or enemy: tap them, then Mini.', save: (v) => { for (const [side, on] of [['hero', v !== 'none'], ['monster', v === 'all']]) act({ a: 'mini', side, on }); } });
    if (s.dm.wounds) l.push({ k: 'wounds', name: 'Wound badges', now: s.dm.wounds, options: [['all', 'All', 'Players and monsters. Hit points put them on by themselves: Scratched, Bloodied at half, Nearly down at a quarter.'], ['heroes', 'Players', 'Only players get them. Monsters keep their secret.'], ['none', 'Off', 'Nobody gets them. You and the players can still put them on by hand.']], save: (v) => act({ a: 'wounds', on: v }) });
    l.push({ k: 'plans', name: "A player's turn in battle", now: !!s.approve, options: [[true, 'Plan first', 'The player shows you the whole turn. You approve it, or take steps out.'], [false, 'Right away', 'Each step happens when the player taps it.']], save: (v) => act({ a: 'plans', on: v }) });
    l.push({ k: 'stack', name: "An enemy's turn in battle", now: stack, options: [[true, 'Plan first', 'You stack its steps, also ahead of its turn. Go does them all.'], [false, 'Right away', 'Each step happens when you tap it.']], save: (v) => { stack = v; try { localStorage.setItem('tc.dm.stack', v ? '1' : '0'); } catch { /* only for now */ } } });
    if (typeof s.dm.own === 'boolean') l.push({ k: 'own', name: "The players' dice", now: s.dm.own, options: [[false, 'The game rolls', 'The game rolls for every player.'], [true, 'Real dice', 'The phone says which dice to roll, and the player types in the numbers.']], note: 'Each player can change this with their gear.', save: (v) => act({ a: 'own', on: v }) });
    l.push({ k: 'foes', name: 'Turn order of the enemies', now: s.dm.fixed, options: [[false, 'Roll', 'Every enemy rolls a d20 plus Dexterity when it joins the fight.'], [true, 'Default', 'No dice: 10 plus Dexterity. A goblin is always 12.']], save: (v) => act({ a: 'foes', fixed: v }) }); return l;
  }
  const chosen = (x) => (x.k in picks ? picks[x.k] : x.now), changed = (x) => chosen(x) !== x.now;
  function modeHtml() {
    if (!s || !s.mode) return '<p><b>The game server is an older version.</b></p><p>Press "Restart game" in the Table Cast window on the computer, then reload this page. Your game is saved.</p>';
    const list = modeParts(), dirty = list.some((x) => changed(x));
    return `${list.map((x) => { const v = chosen(x), o = x.options.find((q) => q[0] === v) || x.options[0]; return `<section><h3 id="mh-${x.k}">${x.name}</h3><div class="seg n${x.options.length}" role="radiogroup" aria-labelledby="mh-${x.k}" aria-describedby="mt-${x.k}">${x.options.map(([q, w]) => `<button type="button" role="radio" aria-checked="${q === v}" data-do="option" data-part="${x.k}" data-v="${q}" data-k="opt-${x.k}-${q}">${w}</button>`).join('')}</div><p id="mt-${x.k}">${o[2]}${x.note ? ` ${x.note}` : ''}</p></section>`; }).join('')}<div class="savebar"><span role="status">${dirty ? 'Not saved yet' : ''}</span><button type="button" data-do="closedlg" data-k="modeno">Cancel</button><button type="button" class="gold" data-do="savemode" data-k="savemode" ${dirty ? '' : 'disabled'}>Save</button></div>`;
  }
  // What the TV shows. The room keeps it, so it is the same after a reload, and Undo does not touch it.
  // ---- maps ----
  let mapSay = '', mapBad = false; const MINE = 'tc.maps', kept = () => { try { const l = JSON.parse(localStorage.getItem(MINE)); return Array.isArray(l) ? l.filter((m) => m && /^[0-9a-f]{32}$/.test(m.id)) : []; } catch { return []; } }; // this device remembers its pictures, also for the next game
  function keepMaps() { const l = ((room && room.maps) || []).filter((m) => m.key && !m.shared), old = kept(); if (!l.length) return; const now = [...l.map(({ id, name, img }) => ({ id, name, img })), ...old.filter((m) => !l.some((x) => x.id === m.id))].slice(0, 60); if (JSON.stringify(now) !== JSON.stringify(old)) try { localStorage.setItem(MINE, JSON.stringify(now)); } catch { /* private mode */ } }
  function mapsHtml() {
    const all = room && room.maps, l = all && all.filter((m) => !m.shared), others = (all || []).filter((m) => m.shared); if (!all) return '<p>The game server is an older version. Press "Restart game" in the Table Cast window, then reload this page.</p>'; const battle = s && s.phase === 'battle', more = kept().filter((m) => !all.some((x) => x.id === m.id));
    const pic = (m) => (m.img ? `<img src="mapimg/${esc(m.img)}" alt="" loading="lazy">` : '<span class="nopic" aria-hidden="true">#</span>');
    return `<label class="wide gold upload">Add your own maps<input type="file" id="mapfile" accept="image/*,application/pdf,.pdf" multiple></label><p role="status"${mapBad ? ' class="warn"' : ''}>${esc(mapSay) || 'JPG or PNG, or a PDF with one map picture. You can pick many at once.'}</p>
      <ul class="maps">${l.map((m) => (ask && ask.id === m.id ? `<li>${question(`Take ${m.name} out of this game?`, m.open === false || !m.ready ? 'You can add it again from this device.' : 'It stays in the list below, for every game.', 'Take out')}</li>` : `<li>${pic(m)}<div><b>${esc(m.name)}</b><small>${m.here ? 'You are here' : m.ready ? `${m.w} by ${m.h} squares` : 'Not ready: set the grid and uncover the rooms'}</small><div class="row2">${m.here ? '' : m.ready ? `<button type="button" data-do="gomap" data-id="${esc(m.id)}" data-k="gm-${esc(m.id)}" ${battle ? 'disabled' : ''}>Go there</button>` : ''}${m.key ? `<button type="button" ${m.ready ? '' : 'class="gold" '}data-do="editmap" data-id="${esc(m.id)}" data-k="em-${esc(m.id)}">${m.ready ? 'Change' : 'Set up'}</button>${m.here ? '' : `<button type="button" data-do="dropmap" data-id="${esc(m.id)}" data-k="dm-${esc(m.id)}">Take out</button>`}${m.mine ? `<button type="button" data-do="sharemap" data-id="${esc(m.id)}" data-v="${m.open ? '' : 1}" data-k="sm-${esc(m.id)}" aria-pressed="${m.open}">${m.open ? 'Shared with every game' : 'Only this game'}</button>` : ''}` : ''}</div></div></li>`)).join('')}</ul>${battle ? '<p>End the battle before the party goes to another map.</p>' : ''}
      ${others.length ? `<h3>Shared maps, ready to play</h3><ul class="maps">${others.map((m) => `<li>${pic(m)}<div><b>${esc(m.name)}</b><small>${m.w} by ${m.h} squares</small><div class="row2"><button type="button" data-do="gomap" data-id="${esc(m.id)}" data-k="gm-${esc(m.id)}" ${battle ? 'disabled' : ''}>Go there</button></div></div></li>`).join('')}</ul>` : ''}
      ${more.length ? `<h3>From your other games</h3><ul class="maps">${more.map((m) => `<li>${pic(m)}<div><b>${esc(m.name)}</b><div class="row2"><button type="button" data-do="addmap" data-id="${esc(m.id)}" data-k="am-${esc(m.id)}">Add to this game</button></div></div></li>`).join('')}</ul>` : ''}`;
  }
  async function editMap(id) {
    const m = ((room && room.maps) || []).find((x) => x.id === id); if (!m || !lib('MAPEDIT')) return; let def = null; try { const r = await fetch('mapdata/' + m.key); if (r.ok) def = await r.json(); } catch { /* said below */ } if (!def) { toast('The map does not load. Try again.'); return; }
    MAPEDIT.open(def, me.key, (id2, go) => { toast('Map saved'); if (go) { net.send({ t: 'map', do: 'use', id: id2 }); closeDlg(); } else if (view) paintDlg(); });
  }
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'mapfile' || !e.target.files.length) return; const files = [...e.target.files]; e.target.value = ''; mapBad = false; const say = (t) => { mapSay = t; if (view === 'maps') paintDlg(); };
    try { const l = await MAPEDIT.add(files, me.key, say); say(`${l.length > 1 ? l.length + ' maps are' : 'The map is'} in. Next: set the grid and uncover the rooms.`); if (l.length === 1) setTimeout(() => editMap(l[0].id), 300); } catch (err) { mapBad = true; say(err.message); }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'ringfade') e.target.nextElementSibling.textContent = e.target.value + '%'; });
  document.addEventListener('change', (e) => { if (e.target.id === 'ringfade') net.send({ t: 'screen', set: { ring: +e.target.value } }); }); // when the finger lets go
  // ---- the TV as a table: squares of a real size ----
  let ruler = null, shape = 4, unit = 'in'; try { if (localStorage.getItem('tc.unit') === 'cm') unit = 'cm'; } catch { /* inches */ }
  const middle = () => { const l = s ? s.tokens.filter((t) => t.side === 'hero') : [], c = (k) => l.reduce((n, t) => n + t[k], 0) / l.length + 0.5; return l.length ? [Math.round(c('x') * 2) / 2, Math.round(c('y') * 2) / 2] : ((lib('MAPS') && s && MAPS[s.map] && MAPS[s.map].spawns[0]) || [5, 5]).map((v) => v + 0.5); };
  const spotOf = (l) => (l === 'heroes' ? middle() : l); // at scale; the server knows the middle of the rest
  function scaleHtml(c) {
    if (ruler) return `<h3>Measure the TV</h3><p>The TV shows a shape of ${shape} by ${shape} squares. Hold a ruler on the screen and measure one whole side, from edge to edge.</p><div class="looks" role="radiogroup" aria-label="Size of the shape">${[1, 4, 8].map((n) => `<button type="button" role="radio" aria-checked="${shape === n}" data-do="shape" data-n="${n}" data-k="sh-${n}">${n} by ${n}</button>`).join('')}</div>
      <form data-form="ruler" class="title"><label for="rulerin">One side is</label><div class="line"><input id="rulerin" data-k="rulerin" inputmode="decimal" autocomplete="off" placeholder="0"><button type="button" data-do="unit" data-k="unit">${unit === 'in' ? 'inches' : 'cm'}</button><button class="gold" data-k="rsave">Save</button></div></form><p>A larger shape measures better. Do this for one TV at a time. The TV remembers it.</p><button type="button" class="plain" data-do="unruler" data-k="unruler">Cancel</button>`;
    return `<h3>Size of the squares</h3><div class="looks" role="radiogroup" aria-label="Size of the squares">${[[0, 'Fit the TV'], [1, '1 inch'], [1.25, '1¼ inch']].map(([v, w]) => `<button type="button" role="radio" aria-checked="${(c.scale || 0) === v}" data-do="scale" data-v="${v}" data-k="sc-${v}">${w}</button>`).join('')}</div>${c.scale ? `<p>At scale, for miniatures. The view stays where you put it. A large map does not fit: choose Fit the TV to see all of it.</p><div class="pan">${[['←', -1, 0, 'left'], ['↑', 0, -1, 'up'], ['↓', 0, 1, 'down'], ['→', 1, 0, 'right']].map(([t, x, y, w]) => `<button type="button" data-do="pan" data-x="${x}" data-y="${y}" data-k="pan${w}" aria-label="Move the view ${w}">${t}</button>`).join('')}</div>` : ''}<button type="button" class="plain" data-do="ruler" data-k="ruler">Measure this TV</button>`;
  }
  const NORMAL = { party: true, title: true, fog: true, look: 'heroes', ring: 40, words: true }, screenNow = () => ({ ...NORMAL, ...(room && room.screen) });
  // ---- ping: point at a place on the map ----
  let pinged = 0; const pingHtml = () => `${LOOKS.pings()}<p>Pick one, then tap the place on the map. The TV and all players see it, also where there is still fog.</p>`;
  // ---- rings and badges: for one creature, all players or all monsters ----
  let lookAt = 'hero'; const lookAll = () => (['hero', 'monster'].includes(lookAt) ? s.tokens.filter((t) => t.side === lookAt) : s.tokens.filter((t) => t.id === lookAt)), lookTo = () => (['hero', 'monster'].includes(lookAt) ? { side: lookAt } : { id: lookAt });
  function lookOn() { const l = lookAll().map((t) => LOOKS.level(t)), on = {}; if (l.length) for (const k of Object.keys(l[0])) if (l.every((x) => x[k])) on[k] = Math.max(...l.map((x) => x[k])); return on; } // what all of them have
  function lookHtml() {
    if (!s || !window.LOOKS || !s.tokens.every((t) => t.ring)) return '<p><b>The game server is an older version.</b></p><p>Press "Restart game" in the Table Cast window on the computer, then reload this page. Your game is saved.</p>';
    const l = lookAll(), t = token(sel), who = [...(t && !(t.down && t.side !== 'hero') ? [[t.id, t.name]] : []), ['hero', 'All players'], ['monster', 'All monsters']], same = l.length && l.every((x) => x.ring === l[0].ring) ? l[0].ring : null, seg = (v, w) => `<button type="button" role="radio" aria-checked="${lookAt === v}" data-do="lookat" data-v="${esc(v)}" data-k="la-${esc(v)}">${esc(w)}</button>`;
    return `<div class="seg n${who.length}" role="radiogroup" aria-label="For whom">${who.map(([v, w]) => seg(v, w)).join('')}</div>${l.length ? `<p>Tap to put it on, tap again to take it off. Everybody sees it, except the last group.</p><div class="row2"><button type="button" data-do="ring" data-v="" data-k="ring-own">Their usual rings</button><button type="button" data-do="nobadges" data-k="nobadges">Take all badges off</button></div>${LOOKS.html({ ring: same, color: l[0].side === 'hero' ? l[0].color : '#ff5a45', on: lookOn(), dm: true })}` : `<p>${lookAt === 'hero' ? 'No players yet.' : 'No monsters on this map.'}</p>`}`;
  }
  function tvHtml() {
    if (room && !room.screen) return '<p><b>The game server is an older version.</b></p><p>Press "Restart game" in the Table Cast window on the computer, then reload this page. Your game is saved.</p>'; // the pages are new, the server is not
    const c = screenNow(), n = (room && room.tvs) || 0, sw = (k, name, on, off, text) => `<button type="button" role="switch" aria-checked="${c[k]}" data-do="screen" data-set="${k}" data-k="tv-${k}"><span><b>${name}</b><small>${text}</small></span><span class="sw">${c[k] ? on : off}</span></button>`;
    const pickOne = (k, name, l, now) => `<h3>${name}</h3><div class="looks" role="radiogroup" aria-label="${name}">${l.map(([v, w]) => `<button type="button" role="radio" aria-checked="${v === now}" data-do="tvset" data-set="${k}" data-v="${v}" data-k="tv-${k}-${v}">${w}</button>`).join('')}</div>`;
    if (ruler) return scaleHtml(c); return `<p>${n ? `${n} TV${n > 1 ? 's' : ''} watching.` : 'No TV is watching yet. It will start with these choices.'}</p><h3>Map</h3><div class="looks" role="radiogroup" aria-label="Where the TV looks">${[['heroes', c.scale ? 'Center the heroes' : 'Follow the heroes'], ['seen', 'Center visible map'], ['all', 'Center entire map']].map(([k, w]) => `<button type="button" role="radio" aria-checked="${!c.scale && c.look === k}" data-do="look" data-look="${k}" data-k="look-${k}">${w}</button>`).join('')}</div>`
      + `<h3>Turn the map</h3><div class="pan"><button type="button" data-do="turntv" data-by="3" data-k="tl" aria-label="Turn the map a quarter to the left">↺ Left</button><button type="button" data-do="turntv" data-by="1" data-k="tr" aria-label="Turn the map a quarter to the right">↻ Right</button><span>${c.turn ? `Turned ${c.turn * 90}°` : 'Not turned'}</span></div>`
      + scaleHtml(c) + '<h3>Shown</h3>' + sw('fog', 'Fog of war', 'On', 'Off', c.fog ? 'Places nobody has seen are dark' : 'The TV shows every room. Hidden monsters stay hidden.') + sw('party', 'Party', 'Shown', 'Hidden', 'The list at the side, also the turn order') + sw('title', 'Title bar', 'Shown', 'Hidden', 'Whose turn it is, above the map')
      + `<h3 id="ringname">Rings while waiting</h3><div class="ringset"><input type="range" id="ringfade" data-k="ringfade" min="0" max="100" step="5" value="${c.ring}" aria-labelledby="ringname"><output>${c.ring}%</output></div><p>A ring is always at full strength on its turn.</p><h3>Badges</h3>` + sw('words', 'Words under badges', 'Shown', 'Hidden', 'What each badge means, on the TV and on your map when it is zoomed in enough') + pickOne('spin', 'Badges circle', [[0, 'Not'], [0.5, 'Slow'], [1, 'Normal'], [2, 'Fast']], c.spin ?? 1) + pickOne('flat', 'The TV is', [[false, 'On a wall'], [true, 'Flat on a table']], c.flat ?? !!c.scale) + '<button type="button" class="wide" data-do="looks" data-k="looks">Change rings and badges</button>'
      + (c.scale || c.turn || c.spin !== undefined || c.flat !== undefined || Object.keys(NORMAL).some((k) => c[k] !== NORMAL[k]) ? '<button type="button" class="plain" data-do="tvnormal" data-k="tvnormal">Back to normal</button>' : '');
  }
  function paintDlg() {
    if (!view || !me) return;
    const title = { invite: 'Invite', people: 'Players', maps: 'Maps', monster: 'Add a monster', dice: 'Dice', log: 'Log', tv: 'TV Control', mode: 'Mode', look: 'Rings and badges', ping: 'Ping', cond: `Condition${lookAll()[0] ? ': ' + lookAll()[0].name : ''}`, rest: 'Rest', mark: mark && mark.k ? 'Change it' : 'Put something here' }[view];
    let body = '';
    if (view === 'invite') {
      const url = `${base()}/?code=${me.code}`, dm = `${base()}/dm#key=${me.key}`, link = (u, k) => `<div class="line"><span class="url">${esc(u)}</span><button type="button" data-do="copy" data-copy="${esc(u)}" data-k="copy-${k}">Copy</button></div>`;
      body = `${showKey ? '' : `<form data-form="title" class="title"><label for="title">Name of this game</label><div class="line"><input id="title" data-k="title" maxlength="24" autocomplete="off" placeholder="No name yet" value="${esc(room ? room.name || '' : '')}"><button data-k="titlego">Save</button></div></form><section class="inv"><h3>For players</h3>${qr(url)}<b class="huge">${esc(me.code)}</b><p>Scan it, type the code on the home page, or send this link:</p>${link(url, 'p')}<h3>For the TV</h3>${link(`${base()}/tv?code=${me.code}`, 't')}</section>`}
        <section class="inv private"><h3>For the dungeon master</h3>${showKey ? `<p class="warn">Not for players. Whoever has this runs the game.</p>${qr(dm)}<b class="huge">${esc(me.key)}</b><p>Scan it with your other device, or open this link there. The game then moves to it.</p>${link(dm, 'd')}<button type="button" class="wide" data-do="hidekey" data-k="key">Hide it</button>` : `<p>Run the game from another device. Private: not for players or the TV.</p><button type="button" class="wide" data-do="showkey" data-k="key">Show the DM square and link</button>`}</section>`;
    } else if (view === 'people') {
      const list = room ? room.heroes : [];
      body = (list.length ? `<ul class="people">${list.map((h) => (ask && ask.id === h.id ? `<li>${question(`Remove ${h.name} from the game?`, 'The hero leaves for good. This cannot be undone.', 'Remove player')}</li>` : `<li>${face({ kind: h.cls, side: 'hero', color: h.color, name: h.name })}<span class="n"><b>${esc(h.name)}</b><small>${esc(S.CLASSES[h.cls] ? S.CLASSES[h.cls].name : '')}, ${h.away ? 'away' : 'here'}</small></span><button type="button" class="danger" data-do="kickhere" data-id="${esc(h.id)}" data-k="k-${esc(h.id)}">Remove</button></li>`)).join('')}</ul>` : '<p>No players yet.</p>')
        + `<p>${room && room.tvs ? `${room.tvs} TV${room.tvs > 1 ? 's' : ''} watching.` : 'No TV is watching.'}</p>` + (ask && ask.what === 'leave' ? question('Leave the DM seat?', 'The game stays. Anybody with the room code can then run it.', 'Leave the seat') : '<button type="button" class="wide" data-do="leave" data-k="leave">Leave the DM seat</button>');
    } else if (view === 'monster') body = `<p>Pick one, then tap a square.</p><div class="kinds">${Object.entries(S.MONSTERS).map(([k, m]) => `<button type="button" data-do="kind" data-kind="${k}" data-k="m-${k}">${face({ kind: k, name: m.name })}<b>${esc(m.name)}</b><small>${m.hp} HP, armor ${m.ac}</small></button>`).join('')}</div>`;
    else if (view === 'tv') body = tvHtml(); else if (view === 'mode') body = modeHtml(); else if (view === 'look') body = lookHtml(); else if (view === 'ping') body = pingHtml(); else if (view === 'cond') body = `<p>Tap one to put it on, or to take it off.</p>${LOOKS.html({ on: lookOn(), only: 'Conditions' })}<button type="button" class="wide" data-do="looks" data-k="looks">All badges and rings</button>`; else if (view === 'maps') body = mapsHtml(); else if (view === 'mark') body = markHtml(); else if (view === 'rest') body = `<div class="rests"><button type="button" data-do="dorest" data-kind="short" data-k="r1"><b>Short rest, 1 hour</b><small>Each player may spend their Hit Die to heal. One Second Wind comes back, and a wizard can get back one spell slot once a day.</small></button><button type="button" data-do="dorest" data-kind="long" data-k="r2"><b>Long rest, 8 hours</b><small>All hit points, spell slots, Hit Dice and Second Wind come back. A hero who is down wakes up with 1 hit point.</small></button></div><p>Both bring back thrown javelins and daggers. If a fight starts, a short rest is over. You can undo a rest.</p>`;
    else if (view === 'dice') body = '<div id="dicebox"></div>'; 
    put(inner, `<div class="top"><h2>${title}</h2><button type="button" class="x" data-do="closedlg" data-k="closedlg" aria-label="Close">✕</button></div><div id="dlgbody" class="v-${view}">${body}</div>`);
    if (view === 'dice') paintDice(); if (view === 'log') put($('#dlgbody'), logBody());
  }
  // The clipboard needs https; on home Wi-Fi the old way still works.
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch { /* the old way */ }
    const a = document.createElement('textarea'); a.value = t; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;opacity:0'; (dlg.open ? dlg : document.body).append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not here */ } a.remove(); return ok;
  }
  const formula = () => `${dice.n}d${dice.d}${dice.mod ? (dice.mod > 0 ? '+' : '') + dice.mod : ''}`;
  function paintDice() {
    const el = $('#dicebox'); if (!el) return; const r = myRoll && myRoll !== 'wait' ? myRoll : null;
    const step = (k, name, v) => `<div class="step"><span>${name}</span><button type="button" data-do="step" data-f="${k}" data-by="-1" data-k="${k}-" aria-label="${name}: less">−</button><b>${v}</b><button type="button" data-do="step" data-f="${k}" data-by="1" data-k="${k}+" aria-label="${name}: more">+</button></div>`;
    put(el, `<div class="result" role="status">${r ? `<b>${esc(r.total)}</b><small>${esc(r.label || formula())}${r.secret ? ', only you see this' : ''}</small>` : `<b>${myRoll === 'wait' ? '…' : '?'}</b><small>${formula()}</small>`}</div>
      <div class="kindsd">${[4, 6, 8, 10, 12, 20, 100].map((d) => `<button type="button" data-do="die" data-d="${d}" data-k="d${d}" aria-pressed="${dice.d === d}">d${d}</button>`).join('')}</div>${step('n', 'How many', dice.n)}${step('mod', 'Add', dice.mod > 0 ? '+' + dice.mod : dice.mod)}
      <label class="check"><input type="checkbox" data-do="secret" data-k="secret" ${dice.secret ? 'checked' : ''}> Secret: only you see the result</label><button type="button" class="wide gold" data-do="roll" data-k="roll">Roll ${formula()}</button>`);
  }

  // ---- every button ----
  const setAsk = (what, id) => { ask = { what, id }; askAt = Date.now(); };
  function amount(sign) { const i = $('#amount'), n = Math.floor(+i.value.trim()); if (!i.value.trim() || !(n > 0)) { toast('Type a number first'); i.focus(); return; } if (act({ a: 'hp', id: sel, by: sign * Math.min(n, 999) })) i.value = ''; }
  const DO = {
    copy(el) { copyText(el.dataset.copy).then((ok) => toast(ok ? 'Link copied' : 'Could not copy. Press and hold the link instead.')); },
    home() { if (!DEMO) location.href = './?home'; }, // the DM seat stays: /dm comes back to it
    fresh() { note = null; lastKey = null; }, retake() { net.send({ t: 'dm', key: lastKey }); }, goback() { net.send({ t: 'dm', key: backKey }); }, again() { note = null; started = false; net.connect(); },
    invite() { openDlg('invite'); }, people() { openDlg('people'); }, monster() { openDlg('monster'); }, dice() { openDlg('dice'); }, log() { openDlg('log'); }, tv() { openDlg('tv'); }, mode() { picks = {}; openDlg('mode'); }, option(b) { const k = b.dataset.part; picks[k] = ['mode', 'minis', 'wounds'].includes(k) ? b.dataset.v : yes(b.dataset.v); }, savemode() { for (const x of modeParts().filter(changed)) if (x.save(chosen(x)) === false) return; picks = {}; closeDlg(); toast('Saved'); }, stepgo: stepGo, fight() { press('next', { a: 'battle' }); }, trash(b) { act({ a: 'trash', id: b.dataset.id, rev: +b.dataset.rev, n: b.dataset.n === '' ? null : +b.dataset.n }); }, active(b) { const t = token(b.dataset.id); if (t) act({ a: 'fight', id: t.id, on: !t.fights }); }, rollfor(b) { act({ a: 'rollfor', id: b.dataset.id }); }, strike(b) { act({ a: 'opp', id: b.dataset.id, yes: !!b.dataset.on }); }, reroll(b) { act({ a: 'init', id: sel, how: b.dataset.how }); }, closedlg: closeDlg,
    onestep(b) { act({ a: 'approve', id: b.dataset.id, rev: +b.dataset.rev, one: !!b.dataset.one }); }, deed(b) { act({ a: 'deed', id: b.dataset.id, ok: !!b.dataset.ok }); }, deedask(b) { const q = deedOf(b.dataset.id); if (!q) return; const a = askOf(q); if (act({ a: 'ask', id: q.id, skill: a.what, dc: a.dc || null, ...(a.on ? { on: a.on } : {}) })) toast(`Asked ${nameOf(q.id)} for ${a.what}`); }, rest() { openDlg('rest'); }, dorest(b) { act({ a: 'rest', kind: b.dataset.kind }); closeDlg(); }, restend() { act({ a: 'restend' }); },
    why(b) { const r = pending()[0]; if (r) act({ a: 'edge', roll: r.n, on: r.adv ? 'adv' : 'dis', why: b.dataset.why }); }, askfor(b) { const [k, v] = askWhat.split(':'); act({ a: 'ask', id: b.dataset.id, [k]: v, dc: askDc || null }); sel = null; }, answer(b) { act({ a: 'answer', id: b.dataset.id, ok: !!b.dataset.ok }); }, asked() { act({ a: 'asked' }); }, grant(b) { const t = token(sel); if (t) act({ a: 'grant', id: t.id, on: t.edge === b.dataset.on ? null : b.dataset.on }); }, grantwhy(b) { const t = token(sel); if (t && t.edge) act({ a: 'grant', id: t.id, on: t.edge, why: b.dataset.why }); }, edge(b) { const r = pending()[0]; if (r) act({ a: 'edge', roll: r.n, on: r[b.dataset.on] ? null : b.dataset.on }); }, hit() { decide(true); }, miss() { decide(false); }, next, undo,
    pick(b) { const id = b.dataset.id; if (mode && mode.k === 'target' && token(id) && b.closest('#order')) { onTap(token(id).x, token(id).y, id); return; } sel = sel === id && !mode ? null : id; mode = null; ask = null; if (sel && board && !TALL.matches) board.focus(sel); if (sel) setTimeout(() => $('#panel').scrollIntoView({ block: 'nearest' }), 0); },
    close() { sel = null; mode = null; ask = null; }, cancel() { mode = null; trail = []; }, pathgo: goPath, pathback() { trail = trail.slice(0, -1); }, pathoff() { trail = []; }, path() { exact = !exact; trail = []; try { localStorage.setItem('tc.path', exact ? 'own' : 'auto'); } catch { /* only for now */ } toast(exact ? 'My path: tap each square, one after the other' : 'Auto path: tap where to go, the most direct way is taken'); }, zoom(b) { if (!board) return; if (b.dataset.by) board.zoom(+b.dataset.by); else board.fit(); },
    screen(b) { const k = b.dataset.set, on = !screenNow()[k]; net.send({ t: 'screen', set: { [k]: k === 'words' && on ? null : on } }); }, tvset(b) { const k = b.dataset.set, v = JSON.parse(b.dataset.v); net.send({ t: 'screen', set: { [k]: k === 'spin' && v === 1 ? null : v } }); },
    logwalks(b) { walks = b.dataset.v === 'true'; try { localStorage.setItem('tc.logwalks', walks ? 'yes' : 'no'); } catch { /* only for now */ } }, ping() { openDlg('ping'); }, pinglook(b) { closeDlg(); setLayer('play'); mode = { k: 'ping', look: b.dataset.v }; },
    looks() { const t = token(sel); lookAt = t ? t.id : 'hero'; openDlg('look'); }, lookat(b) { lookAt = b.dataset.v; }, ring(b) { act({ a: 'ring', ...lookTo(), ring: b.dataset.v || null }); }, nobadges() { act({ a: 'badge', clear: true, ...lookTo() }); }, badge(b) { const k = b.dataset.v; act({ a: 'badge', ...lookTo(), ...LOOKS.next(k, lookOn()[k]) }); if (view === 'cond' && k !== 'exhausted') closeDlg(); },
    cond() { lookAt = sel; openDlg('cond'); }, unbadge(b) { act({ a: 'badge', id: sel, key: b.dataset.v, on: false }); }, openup(b) { const k = b.dataset.v; opened = { ...opened, [k]: !opened[k] }; },
    digit(b) { const i = $('#amount'), v = b.dataset.v; if (i) i.value = v === 'back' ? i.value.slice(0, -1) : (i.value + v).slice(0, 3).replace(/^0+(?=.)/, ''); }, look(b) { const l = b.dataset.look; net.send({ t: 'screen', set: { look: l, ...(screenNow().scale ? { at: spotOf(l) } : {}) } }); }, tvnormal() { net.send({ t: 'screen', set: { ...NORMAL, ring: null, words: null, spin: null, flat: null, scale: null, at: null, turn: null } }); },
    hp(b) { act({ a: 'hp', id: sel, by: +b.dataset.by }); }, hurt() { amount(-1); }, heal() { amount(1); },
    use(b) { const t = token(sel), a = t && actionOf(t, b.dataset.key); if (!a) return; if (a.range === 0 || a.type === 'self') doOrStack({ a: 'use', id: t.id, key: a.key, target: t.id }); else mode = { k: 'target', id: t.id, key: a.key }; },
    target(b) { attack(b.dataset.id); },
    move() { mode = { k: 'move', id: sel, free: false }; }, place() { mode = { k: 'move', id: sel, free: true }; },
    mini() { const t = token(sel); if (t) act({ a: 'mini', id: t.id, on: !t.mini }); },
    layers() { layOpen = !layOpen; }, layer(b) { setLayer(b.dataset.v); }, eye(b) { const k = b.dataset.v; veil = { ...veil, [k]: !veil[k] }; if (veil[k] && layer === k) layer = 'play'; }, laymap() { layOpen = false; const m = myMap(); if (m) editMap(m.id); },
    markkind(b) { mark.kind = b.dataset.v; }, markdo(b) { const k = marksNow().find((q) => q.k === mark.k); if (k) act({ a: 'markdo', k: k.k, do: b.dataset.v, ...(b.dataset.v === 'show' ? { on: !k.shown } : {}) }); closeDlg(); },
    spring(b) { act({ a: 'spring', id: b.dataset.id, k: b.dataset.m, how: b.dataset.how }); }, snareask(b) { const a = snAsk[b.dataset.id + b.dataset.m]; if (!a) return; const [k, v] = a.what.split(':'); if (act({ a: 'ask', id: b.dataset.id, [k]: v, dc: a.dc || null, ...(a.on ? { on: a.on } : {}) })) toast(`Asked ${nameOf(b.dataset.id)} for ${k === 'stat' ? S.ABILITIES[v] : v}`); },
    fogset(b) { if (b.dataset.f === 'add') fogAdd = !!b.dataset.v; else if (b.dataset.f === 'size') fogSize = +b.dataset.v; else fogBox = !!b.dataset.v; }, fogall(b) { act({ a: 'fog', on: !!b.dataset.v, all: true }); },
    sharemap(b) { net.send({ t: 'map', do: 'share', id: b.dataset.id, on: !!b.dataset.v }); }, maps() { mapSay = ''; mapBad = false; openDlg('maps'); }, gomap(b) { net.send({ t: 'map', do: 'use', id: b.dataset.id }); sel = null; mode = null; closeDlg(); }, editmap(b) { editMap(b.dataset.id); }, dropmap(b) { setAsk('dropmap', b.dataset.id); }, addmap(b) { net.send({ t: 'map', do: 'add', id: b.dataset.id }); },
    scale(b) { const v = +b.dataset.v; net.send({ t: 'screen', set: v ? { scale: v, at: screenNow().at || spotOf(screenNow().look) } : { scale: null, at: null } }); }, turntv(b) { net.send({ t: 'screen', set: { turn: ((screenNow().turn || 0) + +b.dataset.by) % 4 || null } }); }, pan(b) { const [x, y] = screenNow().at || middle(); let [dx, dy] = [2 * b.dataset.x, 2 * b.dataset.y]; for (let q = screenNow().turn || 0; q > 0; q--) [dx, dy] = [dy, -dx]; net.send({ t: 'screen', set: { at: [x + dx, y + dy] } }); },
    ruler() { ruler = true; net.send({ t: 'screen', set: { measure: { n: shape } } }); }, shape(b) { shape = +b.dataset.n; net.send({ t: 'screen', set: { measure: { n: shape } } }); }, unit() { unit = unit === 'in' ? 'cm' : 'in'; try { localStorage.setItem('tc.unit', unit); } catch { /* only for now */ } }, unruler() { ruler = null; net.send({ t: 'screen', set: { measure: null } }); },
    hide() { const t = token(sel); if (t) act({ a: 'hide', id: t.id, on: !t.hidden }); }, init(b) { act({ a: 'init', id: b.dataset.id }); },
    ambush() { act({ a: 'battle', surprise: true }); }, end(b) { if (Date.now() - askAt < 500) return; ask = null; act({ a: 'peace', why: b.dataset.why || null }); }, remove() { setAsk('remove', sel); }, kick() { setAsk('kick', sel); }, kickhere(b) { setAsk('kick', b.dataset.id); }, peace() { sel = null; setAsk('peace'); $('#order').scrollTop = 0; }, leave() { setAsk('leave'); },
    no() { ask = null; },
    yes() {
      if (!ask || !line || Date.now() - askAt < GAP) return; const q = ask; ask = null;
      if (q.what === 'remove') act({ a: 'remove', id: q.id }); else if (q.what === 'kick') net.send({ t: 'kick', id: q.id }); else if (q.what === 'dropmap') { net.send({ t: 'map', do: 'remove', id: q.id }); const l = kept().filter((m) => m.id !== q.id), m = room.maps.find((x) => x.id === q.id); if (m) try { localStorage.setItem(MINE, JSON.stringify([{ id: m.id, name: m.name, img: m.img }, ...l])); } catch { /* private mode */ } } else if (q.what === 'peace') act({ a: 'peace' }); else if (q.what === 'leave') { leaving = true; net.leave(); }
    },
    kind(b) { mode = { k: 'spawn', kind: b.dataset.kind }; sel = null; closeDlg(); },
    showkey() { showKey = Date.now(); const at = showKey; setTimeout(() => { if (showKey === at) { showKey = 0; paintDlg(); } }, 60000); }, hidekey() { showKey = 0; },
    die(b) { dice.d = +b.dataset.d; myRoll = null; }, step(b) { const f = b.dataset.f, v = dice[f] + +b.dataset.by; dice[f] = f === 'n' ? Math.max(1, Math.min(10, v)) : Math.max(-20, Math.min(20, v)); myRoll = null; },
    secret(b) { dice.secret = b.checked; }, roll() { if (myRoll === 'wait' && Date.now() - askAt < 3000) return; askAt = Date.now(); mySecret = dice.secret; if (act({ a: 'dice', d: formula(), secret: dice.secret })) myRoll = 'wait'; },
  };
  const OFFLINE = new Set(['copy', 'home', 'close', 'cancel', 'closedlg', 'no', 'log', 'logwalks', 'invite', 'people', 'maps', 'tv', 'mode', 'showkey', 'hidekey', 'pick', 'zoom', 'again', 'fresh']);
  // Buttons move and change after a tap, so the second half of a double tap must not press what came in their place.
  const AGAIN = new Set(['digit', 'openup', 'logwalks', 'active', 'eye', 'turntv', 'fogset', 'pan', 'pathback', 'option', 'hp', 'step', 'zoom']), ENTER = new Set(['host', 'retake', 'goback']);
  let tapAt = 0;
  const enterOnce = () => { if (Date.now() - enterAt < 1500) return false; enterAt = Date.now(); return true; };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b || b.disabled || !DO[b.dataset.do]) return;
    if (Date.now() - tapAt < 350 || (e.isTrusted && Date.now() - rollAt < 600)) return; if (!AGAIN.has(b.dataset.do)) tapAt = Date.now();
    try { if (lib('SOUND')) SOUND.unlock(); } catch { /* sound is extra */ }
    if (!line && !OFFLINE.has(b.dataset.do)) { toast('No connection yet'); return; }
    if (ENTER.has(b.dataset.do) && !enterOnce()) return;
    DO[b.dataset.do](b); if (view) paintDlg(); paint();
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target.dataset.form; if (!f) return; if (!line) { toast('No connection yet'); return; }
    if (f === 'ruler') { const v = parseFloat($('#rulerin').value.replace(',', '.')), inches = unit === 'cm' ? v / 2.54 : v; if (!(inches >= 1 && inches <= 200)) { toast(`Type how many ${unit === 'cm' ? 'cm' : 'inches'} you measured`); return; } net.send({ t: 'screen', set: { measure: { n: shape, inches } } }); net.send({ t: 'screen', set: { measure: null } }); ruler = null; toast('Measured. Now pick 1 inch or 1¼ inch.'); paintDlg(); return; }
    if (f === 'mark') { saveMark(); return; }
    if (f === 'title') { if (net.send({ t: 'name', name: $('#title').value })) toast($('#title').value.trim() ? 'Name saved' : 'Name removed'); return; }
    if (f === 'host') { if (enterOnce()) { note = null; net.send({ t: 'host', as: 'dm', name: $('#gname').value }); } }
    else if (f === 'code') { const c = $('#incode').value.trim(); if (!/^\d{4}$/.test(c)) note = { text: 'A room code has 4 digits.' }; else if (enterOnce()) { note = null; net.send({ t: 'dm', code: c }); } }
    else { const k = cleanKey($('#inkey').value); if (k.length !== 6) note = { text: 'The private key has 6 letters and digits.' }; else if (enterOnce()) { note = null; net.send({ t: 'dm', key: k }); } }
    paint();
  });
  const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox')); };
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !me || !s || dlg.open || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { if (layOpen) layOpen = false; else if (mode && layer !== 'play') mode = null; else if (layer !== 'play') setLayer('play'); else if (ask) ask = null; else if (trail.length) trail = []; else if (mode) mode = null; else sel = null; paint(); return; }
    if (typing()) return;
    const f = { n: next, u: undo, h: () => decide(true), m: () => decide(false) }[e.key.toLowerCase()]; if (f) { e.preventDefault(); f(); }
  });

  // ---- start ----
  function takeKey() { const m = /[#&]key=([^&]*)/.exec(location.hash); if (!m) return null; history.replaceState(null, '', location.pathname + location.search); return cleanKey(m[1]).slice(0, 6) || null; } // so the key is not in the address bar or a screenshot
  wantKey = takeKey();
  addEventListener('hashchange', () => { const k = takeKey(); if (!k || DEMO) return; if (me && k === me.key) return; wantKey = k; if (me) { backKey = me.key; out(); note = null; net.forget(); } else net.connect(); });
  function start() { paint(); net.connect({ role: 'dm', code: ASKED || undefined, on }); }
  if (DEMO) { const x = document.createElement('script'); x.src = 'test-dm.js'; x.onload = () => { net = window.DM_DEMO(DEMO, { showKey() { DO.showkey(); paintDlg(); }, pick(id) { sel = id; paint(); }, open: openDlg }); start(); }; document.body.append(x); }
  else {
    try { const o = JSON.parse(localStorage.getItem('tc.seat.dm')); if (o && /^\d{4}$/.test(o.code) && !wantKey) checking = o.code; } catch { /* nothing kept */ }
    start();
  }
})();
