// The player's page: join, then HP and turn on top, the map, and Act, Sheet and Bag. It only asks; the server decides.
// draw() makes each part's HTML from the last `room` and `s` messages and changes the page only where it differs. Taps come in through data-do.
// ?demo=name (made in test-phone.js) puts pretend data in place of NET, so nothing connects.
(function () {
  'use strict';
  const S = window.S, $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), DEMO = Q.get('demo'), HOME = !DEMO && (Q.has('home') || (!Q.has('code') && NET.count() > 1)); // ?home: the front page, although this phone has a hero somewhere
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SIDE = matchMedia('(min-width: 700px), (orientation: landscape) and (min-width: 480px)'), CALM = matchMedia('(prefers-reduced-motion: reduce)');
  // The other agents' parts. The page works without any of them, and a mistake in one never stops it.
  const part = { splash: () => SPLASH, art: () => ART, sound: () => SOUND, board: () => BOARD, maps: () => MAPS };
  const safe = (fn) => { try { return fn(); } catch (e) { if (!(e instanceof ReferenceError)) console.error(e); return undefined; } };
  const play = (name) => { if (!Q.has('mute')) safe(() => part.sound().play(name)); };
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
  const sign = (n) => (n < 0 ? '−' + -n : '+' + n), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, squares = (n) => plural(n, 'square');

  let net = null, code = (Q.get('code') || '').replace(/\D/g, '').slice(0, 4), peeked = null, joining = false, leaving = false, offline = false;
  let id = null, room = null, s = null, me = null, act = null, cls = null; // me: my token, act: s.me, cls: my class
  let tab = 'act', aim = null, big = false, sel = null, over = null, sure = 0, asked = null, goPlan = {}, waiting = null, was = null; // aim: a move's key or 'order'; sel: the square I may walk to; asked: the last thing I asked for

  // ---------------- drawing helpers ----------------
  const ICON = { home: 'M3 11.5 12 4l9 7.5M6 9.5V20h12V9.5M10 20v-6h4v6', sword: 'M9 16 19 6V4h-2L7 14M5 13l6 6M8 16l-4 4', bow: 'M6 4c9 1 13 5 14 14M6 4l14 14M4 20l9-9M4 15v5h5', spark: 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z', heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', boot: 'M8 4v9l-3 3v3h14v-2c0-2-3-3-6-4V4z', door: 'M6 21V4h12v17M4 21h16M14 12v1', sheet: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', bag: 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0', end: 'M5 12h13M13 6l6 6-6 6' };
  const icon = (n) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
  const iconOf = (a) => icon({ melee: 'sword', ranged: 'bow', spell: 'spark', heal: 'heart', self: 'shield' }[a.type] || 'spark');
  const faces = {};
  function face(kind, px, color) {
    const k = [kind, px, color].join(); if (!faces[k]) { const c = safe(() => part.art().portrait(kind, px, color)); if (c) faces[k] = safe(() => c.toDataURL()); }
    const st = `style="width:${px}px;height:${px}px;${S.COLORS[color] ? '--c:' + S.COLORS[color].hex : ''}"`;
    return faces[k] ? `<img class="face" alt="" src="${faces[k]}" ${st}>` : `<span class="face" aria-hidden="true" ${st}>${esc(String(kind || '?')[0].toUpperCase())}</span>`;
  }
  // Changes the page only if the HTML is new, and keeps the keyboard focus and the scroll place.
  function put(el, html) {
    if (el.was === html) return; const f = el.contains(document.activeElement) && document.activeElement.dataset, y = el.scrollTop; el.was = html; el.innerHTML = html; el.scrollTop = y;
    if (f && f.do) { const b = [...el.querySelectorAll('[data-do]')].find((x) => x.dataset.do === f.do && x.dataset.v === f.v); if (b) b.focus({ preventScroll: true }); }
  }
  const btn = (d, html, c = 'btn', v = '', more = '') => `<button type="button" class="${c}" data-do="${d}" data-v="${esc(v)}" ${more}>${html}</button>`;
  let toastT = 0;
  function toast(text, bad, ms) { const t = $('toast'); t.textContent = text; clearTimeout(toastT); toastT = setTimeout(() => { t.textContent = ''; }, ms || 2200 + text.length * 35); if (bad) play('error'); return false; }

  // ---------------- the map, as far as the phone must know it ----------------
  const mapOf = (st) => safe(() => part.maps()[st.map]);
  const tileAt = (st, x, y) => { const m = mapOf(st); return m && m.tiles[y] && m.tiles[y][x] || ' '; };
  const isOpen = (st, x, y) => { const c = tileAt(st, x, y); return c === '+' ? !!(st.doors || {})[x + ',' + y] : c !== '#' && c !== ' '; };
  // Every square within `max` steps: 'x,y' -> { c: cost, from }. Rubble costs 2, corners and living monsters block, friends can be passed.
  function walk(st, x0, y0, max, self) {
    const best = new Map([[x0 + ',' + y0, { c: 0, from: null }]]), todo = [[x0, y0, 0]], foe = new Set(st.tokens.filter((t) => t.side === 'monster' && !t.down).map((t) => t.x + ',' + t.y));
    while (todo.length) {
      todo.sort((a, b) => b[2] - a[2]); const [x, y, c] = todo.pop(); if (best.get(x + ',' + y).c < c) continue;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny, n = c + (tileAt(st, nx, ny) === '~' ? 2 : 1);
        if ((!dx && !dy) || n > max || !isOpen(st, nx, ny) || foe.has(k) || (dx && dy && !(isOpen(st, nx, y) && isOpen(st, x, ny)))) continue;
        if (!best.has(k) || best.get(k).c > n) { best.set(k, { c: n, from: x + ',' + y }); todo.push([nx, ny, n]); }
      }
    }
    for (const t of st.tokens) if (t.id !== self && !(t.side === 'monster' && t.down)) { const b = best.get(t.x + ',' + t.y); if (b) b.busy = true; }
    return best;
  }
  // Is the straight line between two squares clear? The same count as clear() in game.js, so the reason can be shown before asking.
  function clear(a, b) {
    if (!mapOf(s)) return true; const ax = 2 * a.x + 1, ay = 2 * a.y + 1, bx = 2 * b.x + 1, by = 2 * b.y + 1, side = (x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax), x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), down = (b.x - a.x) * (b.y - a.y) > 0;
    for (let y = y0; y <= Math.max(a.y, b.y); y++) for (let x = x0; x <= Math.max(a.x, b.x); x++) {
      if (x > x0 && y > y0 && side(2 * x, 2 * y) === 0) { const [p, q] = down ? [[x, y - 1], [x - 1, y]] : [[x, y], [x - 1, y - 1]]; if (!isOpen(s, ...p) && !isOpen(s, ...q)) return false; }
      if (isOpen(s, x, y) || (x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
      const c = [side(2 * x, 2 * y), side(2 * x + 2, 2 * y), side(2 * x, 2 * y + 2), side(2 * x + 2, 2 * y + 2)]; if (c.some((v) => v > 0) && c.some((v) => v < 0)) return false;
    }
    return true;
  }
  const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const arrow = (a, b) => (a.x === b.x && a.y === b.y ? '' : ' ' + ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8]);

  // ---------------- what is going on ----------------
  const battle = () => s.phase === 'battle', mine = () => battle() && s.turn === id, planning = () => battle() && !mine(), rolling = () => battle() && !s.round; // turn can be null in a fight too: something hidden acts
  const token = (i) => s.tokens.find((t) => t.id === i), nameOf = (i) => (token(i) || {}).name || 'Somebody', moveOf = (key) => cls.actions.find((a) => a.key === key);
  const spent = (a) => !!a && (a.bonus ? !!(act.held || act).bonus : !!(act.held || act).acted);
  const plan = () => { const q = act.queue || {}; return { move: q.move && !(q.move[0] === me.x && q.move[1] === me.y) ? q.move : null, use: q.use && !(mine() && spent(moveOf(q.use.key))) ? { key: q.use.key, target: q.use.target || id } : null, bonus: q.bonus && !(mine() && spent(moveOf(q.bonus.key))) ? { key: q.bonus.key, target: q.bonus.target || id } : null }; }, planned = () => { const p = plan(); return battle() && !!(p.move || p.use || p.bonus); };
  const standAt = () => { const p = battle() && plan().move; return p && !badWalk() ? { x: p[0], y: p[1] } : me; }; // targets are counted from where I will be
  const left = (a) => (a.uses == null ? null : (act.uses || {})[a.key] ?? a.uses);
  const speed = () => act.speed ?? cls.speed, steps = () => (planning() ? (act.held ? act.held.left : speed()) : act.moveLeft ?? speed());
  function reach() { // squares to light up: the server's own list when I may walk now, my own count for a plan
    if (me.down) return []; if (!planning()) return act.reach || [];
    return [...walk(s, me.x, me.y, steps(), id)].filter(([, v]) => v.c && !v.busy).map(([k]) => k.split(',').map(Number)).filter(([x, y]) => !s.fog || (s.fog[y] || '')[x] !== '0');
  }
  function way(x, y) { const w = walk(s, me.x, me.y, steps(), id), out = []; for (let k = x + ',' + y; w.has(k); k = w.get(k).from) out.unshift(k.split(',').map(Number)); return { path: out, cost: (w.get(x + ',' + y) || { c: dist(me, { x, y }) }).c }; }
  const doors = () => { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = me.x + dx, y = me.y + dy; if ((dx || dy) && tileAt(s, x, y) === '+') out.push({ x, y, open: isOpen(s, x, y) }); } return out; };
  const healthy = (t) => (t.hp != null ? `${t.hp}/${t.max} HP` : ['', 'hurt', 'badly hurt', 'down'][t.hurt || 0]);
  const is = (t, k) => (t.tags || []).includes(k);
  function targets(a) { // nearest first, with the reason when one cannot be chosen
    const at = standAt(), full = (t) => (a.type === 'heal' && !planning() && t.hp >= t.max ? `${t === me ? 'You are' : t.name + ' is'} not hurt.` : ''); if (a.range === 0 || a.type === 'self') return [{ t: me, d: 0, why: full(me) }];
    return s.tokens.filter((t) => (a.type === 'heal' ? t.side === 'hero' && !is(t, 'dead') : (t.side === 'monster' && !t.down) || (a.type === 'help' && is(t, 'dying')))).map((t) => { const d = t === me ? 0 : dist(at, t); return { t, d, why: d > a.range ? `${t.name} is ${squares(d)} away. ${a.name} reaches ${squares(a.range)}.` : t !== me && !clear(at, t) ? `Something is in the way of ${t.name}.` : full(t) }; }).sort((x, y) => x.d - y.d);
  }
  function whyNot(a) {
    if (me.down) return 'You are down. Someone has to heal you first.';
    if (left(a) === 0) return 'None left until you rest.'; if (mine() && a.slot && act.cast) return 'Only one spell from a slot each turn.'; const other = a.slot && (act.queue || {})[a.bonus ? 'use' : 'bonus']; if (other && (moveOf(other.key) || {}).slot) return 'Only one spell from a slot each turn, and you planned one.';
    if ((mine() || act.held) && spent(a)) return `You already used your ${a.bonus ? 'bonus action' : 'action'} this turn.`;
    if (rolling()) return 'Wait until everyone has rolled.'; if ((a.type === 'self' || a.type === 'help') && a.key !== 'hide' && !battle()) return 'This only helps in a fight.';
    if (a.key === 'hide') { if (is(me, 'hid')) return 'You are hidden already.'; if (act.noisy) return 'You made a noise. Try again in the fight.'; if (!planning() && !act.unseen) return (act.hideAt || []).length ? 'An enemy can see you here. The lit squares are out of sight: walk to one first.' : 'An enemy can see you here, and everywhere you can walk to.'; }
    if (a.off && (mine() ? !act.light : !planning())) return 'First attack with your shortsword or a dagger.';
    return !battle() && waiting ? 'The DM is still deciding your last one.' : '';
  }
  function planWrong() { // why the plan no longer works, or ''
    const p = plan(); return badWalk() || badUse(p.use) || badUse(p.bonus);
  }
  function badWalk() {
    const p = plan(); if (p.move && !walk(s, me.x, me.y, steps(), id).has(p.move.join(',')) && mapOf(s)) return 'You can no longer walk there.';
    if (p.move && s.tokens.some((o) => o.id !== id && !(o.side === 'monster' && o.down) && o.x === p.move[0] && o.y === p.move[1])) return 'Somebody is standing there now.'; return '';
  }
  function badUse(u) {
    const a = u && moveOf(u.key), t = u && token(u.target);
    if (!a) return ''; if (left(a) === 0) return `No ${a.name} left.`; if (a.range === 0) return mine() && a.type === 'heal' && me.hp >= me.max ? 'You are not hurt.' : '';
    if (!t) return 'Your target is gone.'; if (t.side === 'monster' && t.down) return `${t.name} is already down.`;
    const at = standAt(), d = t.id === id ? 0 : dist(at, t); return d > a.range ? `${t.name} is too far for ${a.name}.` : d && !clear(at, t) ? `Something is in the way of ${t.name}.` : mine() && a.type === 'heal' && t.hp >= t.max ? `${t.id === id ? 'You are' : t.name + ' is'} not hurt.` : '';
  }

  // ---------------- asking the server ----------------
  function ask(o) { asked = o; if (net.send({ t: 'act', ...o })) return true; return toast('No connection. Try again in a moment.', true); }
  const setPlan = (o) => ask({ a: 'queue', ...plan(), ...o });
  const drop = (o) => net.send({ t: 'act', a: 'queue', ...plan(), ...o }); // doing something by hand replaces that part of the plan
  const SAY = { turn: "It isn't your turn yet.", far: 'That is too far away.', blocked: 'Something is in the way.', used: 'You already used that.', down: 'You are down. Someone has to heal you first.', bad: "That didn't work. Try again.", no: "You can't do that right now.", slow: 'Too fast. Wait a second.' };
  function refused(c) {
    const o = asked || {};
    if (o.a === 'go') { // the state came first: what is still in the plan is what did not happen
      const p = plan(), why = { far: 'it is too far away', blocked: 'something is in the way', used: 'there is none left', down: 'that one is already down', no: 'it would do nothing' }[c] || 'it did not work', use = [p.use, p.bonus].filter(Boolean).map((u) => (moveOf(u.key) || {}).name).join(' and ');
      return toast(p.move && use ? `Nothing happened: ${why}.` : p.move ? `You could not walk there: ${why}.${goPlan.use ? ' The rest is done.' : ''}` : use ? `${goPlan.move ? 'You walked, but ' : ''}${use} is still to do: ${why}.` : SAY[c] || SAY.bad, true);
    }
    if (c === 'blocked' && o.a === 'use') return toast('No clear line: something is in the way.', true);
    if (c === 'blocked' && o.a === 'door') return toast('Someone is standing in the doorway.', true);
    if (c === 'far' && o.a === 'door') return toast('Stand next to the door first.', true);
    if (c === 'down' && !me.down) return toast('That one is already down.', true);
    if (c === 'used' && !battle()) return toast('The DM is still deciding your last one.', true);
    if (c === 'used' && o.a !== 'use') return toast('You already used that this turn.', true);
    toast(SAY[c] || SAY.bad, true);
  }
  function use(key, target) {
    const a = moveOf(key), no = whyNot(a), x = targets(a).find((y) => y.t.id === target); if (no) return toast(no, true); if (!x) return toast('Pick someone else.', true); if (x.why && !planning()) return toast(x.why, true); // a plan may still come true: they move too
    const part = a.bonus ? 'bonus' : 'use';
    if (mine() && plan().move) { aim = null; big = false; goPlan = { ...plan(), [part]: { key, target } }; if (setPlan(goPlan)) ask({ a: 'go' }); return draw(); } // distances were counted from the planned square, so walk there first
    if (!planning() && plan()[part]) drop({ [part]: null });
    if (planning() ? setPlan({ [part]: { key, target } }) : ask({ a: 'use', key, target })) { aim = null; big = false; }
    draw();
  }
  function goTo(x, y) {
    if (planning()) { if (setPlan({ move: [x, y] })) big = false; } else { if (plan().move) drop({ move: null }); if (ask({ a: 'move', x, y })) { sel = null; } }
    draw();
  }
  function door(x, y) { if (planning()) return toast('Doors have to wait for your turn.', true); ask({ a: 'door', x, y }); }

  // A tap on the map: a target while aiming, else a door next to me, else a square to walk to.
  let shift = 0; // the map has just moved by itself: a tap was meant for another square
  function tapMap(x, y, tid) {
    if (shift > Date.now()) return toast('The map just moved. Tap again.', true);
    const t = (tid && token(tid)) || s.tokens.find((o) => o.x === x && o.y === y && !o.down) || s.tokens.find((o) => o.x === x && o.y === y), a = aim && moveOf(aim);
    if (me.down) return toast(SAY.down, true);
    if (a && a.range === 0) aim = null; else if (a) return t && targets(a).some((o) => o.t === t) ? use(aim, t.id) : toast(a.type === 'heal' ? 'Tap a friend to heal.' : 'Tap an enemy.', true);
    if (t && t.side === 'monster' && !t.down) return toast(`${t.name}, ${squares(dist(me, t))} away${t.hurt ? ', ' + healthy(t) : ''}. Pick a move to use on it.`);
    if (tileAt(s, x, y) === '+' && !isOpen(s, x, y)) return dist(me, { x, y }) === 1 ? door(x, y) : toast('Stand next to the door to open it.', true);
    if (rolling()) return toast('Wait until everyone has rolled.', true);
    if (t === me) return undefined;
    if (sel && sel[0] === x && sel[1] === y) return goTo(x, y);
    if (!reach().some(([a2, b]) => a2 === x && b === y)) return toast(t && !(t.down && t.side === 'monster') ? `${t.name} is standing there.` : !isOpen(s, x, y) ? "You can't walk there." : battle() && !steps() ? 'You have no steps left this turn.' : `Too far, or no way there. You can walk ${squares(steps())}.`, true);
    play('tap'); if (mine()) { sel = [x, y]; return draw(); } // steps are precious in a fight: a second tap goes
    goTo(x, y);
  }

  // ---------------- the parts of the page ----------------
  function top() {
    const hp = me.hp ?? 0, max = me.max || 1, p = hp / max; let k = '', big = 'Exploring', small = !room || room.dm ? (room && room.dmAway ? 'The DM is away' : 'No turns now') : 'No DM yet';
    if (battle()) {
      const t = token(s.turn); small = `Round ${s.round || 1}`; if (room && (room.dmAway || !room.dm)) small = room.dm ? 'The DM is away' : 'No DM';
      if (rolling()) { big = 'Battle!'; small = 'Who goes first?'; } else if (mine()) { k = 'turn'; big = 'Your turn'; small = act.acted ? 'Action used' : small; } else if (s.next === id) { k = 'soon'; big = "You're next"; small = t ? `After ${t.name}` : 'Get ready'; } else big = t ? `${t.name}'s turn` : "The DM's turn";
    }
    if (me.down) { k = 'down'; big = "You're down"; }
    const el = $('top'), flash = el.classList.contains('flash'); el.className = k + (flash ? ' flash' : '');
    document.title = k === 'turn' ? 'Your turn! Table Cast' : k === 'soon' ? "You're next. Table Cast" : 'Table Cast';
    put(el, `${face(me.kind, 38, me.color)}<span class="hp"><b>${hp}</b><span>/${max} HP</span><span class="bar" style="--h:${p > .5 ? '#4fd18b' : p > .25 ? '#ffc93c' : '#ff6b6b'}"><i style="width:${Math.round(p * 100)}%"></i></span></span><span class="now"><b>${esc(big)}</b><small>${esc(small)}</small></span>`);
  }
  const awayHero = (i) => !!room && (room.heroes || []).some((h) => h.id === i && h.away);
  const seen = () => (s.order || []).filter((o) => token(o.id)); // a hidden monster is not listed
  function strip() {
    put($('order'), battle() && !rolling() ? btn('order', seen().map((o) => { const t = token(o.id), on = o.id === s.turn; return `<span class="who${on ? ' on' : ''}${t.down ? ' gone' : ''}">${face(t.kind, 34, t.color)}${on ? `<span>${esc(t.id === id ? 'You' : t.name)}</span>` : ''}</span>`; }).join(''), '', '', 'aria-label="Turn order"') : '');
    const on = $('order').querySelector('.on'); if (on) on.parentNode.scrollLeft = on.offsetLeft - 60;
  }
  function orderList() {
    return `<ol class="list">${seen().map((o) => { const t = token(o.id); return `<li class="${o.id === s.turn ? 'on' : ''}">${face(t.kind, 36, t.color)}<span><b>${esc(t.name)}</b>${t.id === id ? ' (you)' : ''}${awayHero(o.id) ? ' <span class="soft">away</span>' : ''}${t.down ? ' <span class="soft">down</span>' : ''}</span><b class="num">${o.late ? '<small>Held</small>' : esc(o.roll)}</b></li>`; }).join('')}</ol>`;
  }
  const reachWord = (a) => (a.range === 0 ? 'Yourself' : a.range === 1 ? 'Next to you' : squares(a.range));
  const quick = () => (act.bonus || me.hp >= me.max ? null : cls.actions.find((a) => a.bonus && a.type === 'heal' && left(a) !== 0)); // a bonus action worth telling about
  const CONDITION = { dodge: 'Dodging', disengage: 'Disengaged', slow: 'Slowed', shield: 'Shield: armor +5', hid: 'Hidden', sap: 'Sapped: your next attack has disadvantage' };
  // Enemies that get a strike when I walk this way.
  const strikes = (path) => { const all = [[me.x, me.y], ...path], far = (t, c) => dist(t, { x: c[0], y: c[1] }) > 1; return !battle() || (act.conditions || []).includes('disengage') ? [] : s.tokens.filter((t) => t.side === 'monster' && !t.down && !(t.tags || []).includes('spent') && all.some((c, i) => all[i + 1] && !far(t, c) && far(t, all[i + 1]))); };
  // A friend is dying: the best way to save them comes first.
  function rescue() {
    if (!battle() || me.down) return ''; const t = s.tokens.find((o) => o !== me && is(o, 'dying')); if (!t) return ''; const p = plan(); if ((p.use && p.use.target === t.id) || (p.bonus && p.bonus.target === t.id)) return '';
    const ok = (a) => a && !whyNot(a) && dist(standAt(), t) <= a.range, a = cls.actions.filter((x) => x.type === 'heal' && x.range > 0).sort((x, y) => !!y.bonus - !!x.bonus).concat(cls.actions.filter((x) => x.type === 'help')).find(ok);
    return `<div class="line">${a ? btn('rescue', `Save ${esc(t.name)}: ${a.type === 'help' ? 'first aid' : esc(a.name)}`, 'gold', a.key + ':' + t.id) : `<p class="why">${esc(t.name)} is dying! Get next to them for first aid.</p>`}</div>`;
  }
  function line() { return rescue() + lineIn(); }
  function lineIn() { // one line above the moves: what is planned, or what is still possible
    const p = plan(), a = p.use && moveOf(p.use.key), wrong = planned() && planWrong();
    const walkTo = p.move && `Walk ${way(...p.move).cost}${arrow(me, { x: p.move[0], y: p.move[1] })}`, words = (u) => { const q = u && moveOf(u.key); return q && (q.range === 0 || u.target === id ? q.name : `${q.name} on ${token(u.target) ? nameOf(u.target) : 'nobody'}`); }, hit = words(p.use), extra = words(p.bonus), hurtLine = hurts.length && battle() ? `<p class="hurts">${esc(hurts.slice(-3).join('. '))}.</p>` : '';
    if (sel && mine()) return `<div class="line">${btn('walk', `Walk here: ${squares(way(...sel).cost)} <span class="nb">(${steps() - way(...sel).cost} left after)</span>${strikes(way(...sel).path).length ? `<small class="risk">${esc(strikes(way(...sel).path).map((t) => t.name).join(' and '))} may strike as you leave</small>` : ''}`, 'gold')}${btn('unsel', '✕', 'btn x', '', 'aria-label="Not there"')}</div>`;
    const parts = [!badWalk() && walkTo, !badUse(p.use) && hit, !badUse(p.bonus) && extra].filter(Boolean);
    if (planned() && mine() && parts.length) return `${hurtLine}<div class="line">${btn('go', `Do it: ${esc(parts.join(', then '))}${wrong ? `<small class="risk">Not all of it: ${esc(wrong)}</small>` : ''}`, 'gold')}${btn('unplan', '✕', 'btn x', '', 'aria-label="Drop the plan"')}</div>`; // a plan that no longer works shows its parts, to change or drop one
    if (planned()) return `${hurtLine}<div class="line" role="group" aria-label="Your plan">${walkTo ? `<span class="chip${wrong && !badUse(p.use) && !badUse(p.bonus) ? ' warn' : ''}">${btn('map', esc(walkTo), '', '', 'aria-label="Change where you walk"')}${btn('nomove', '✕', '', '', 'aria-label="Don\'t walk"')}</span>` : ''}${a ? `<span class="chip${badUse(p.use) ? ' warn' : ''}">${btn('aim', esc(hit), '', a.key)}${btn('nouse', '✕', '', '', 'aria-label="Drop this move"')}</span>` : ''}${extra ? `<span class="chip${badUse(p.bonus) ? ' warn' : ''}">${btn('aim', esc(extra), '', p.bonus.key)}${btn('nobonus', '✕', '', '', 'aria-label="Drop the bonus action"')}</span>` : ''}</div>${wrong ? `<p class="why">${esc(wrong)}</p>` : ''}`;
    if (!battle() && doors().length) return `<div class="line end">${doorButtons()}</div>`; // in place of the text, so the map keeps its size while walking
    const cond = (act.conditions || []).map((c) => esc(CONDITION[c] || c)).filter(Boolean).join(', ');
    const say = act.held ? `<b>Holding.</b> You act last, with ${[act.held.acted ? '' : 'your action', act.held.left ? plural(act.held.left, 'step') : ''].filter(Boolean).join(' and ')}.` : planning() ? '<b>Plan ahead.</b> Pick a move or a square.' : mine() ? waiting ? '<b>The DM is deciding.</b>' : act.acted ? (steps() || quick() ? `Action used. ${[steps() && `<b>${plural(steps(), 'step')}</b>`, quick() && `<b>${esc(quick().name)}</b>`].filter(Boolean).join(' and ')} left.` : 'All done. End your turn.') : `<b>1 action</b>${quick() ? ', <b>1 bonus action</b>' : ''} and ${steps() ? `<b>${plural(steps(), 'step')}</b>` : 'no steps'} left.` : room && !room.dm ? 'Waiting for a DM. You can look around.' : 'Tap a lit square to walk there.';
    return `<div class="line"><p>${hurts.length && battle() ? `<span class="hurts">${esc(hurts.slice(-3).join('. '))}.</span> ` : ''}${say}${cond ? ` <span class="soft">${cond}</span>` : ''}</p></div>`;
  }
  function moves() {
    const st = steps(), can = !me.down && st > 0, basic = (a) => (a.type === 'self' || a.type === 'help') && !a.react;
    return `<div class="moves">${cls.actions.filter((a) => !basic(a) && !a.react).map((a) => { const no = whyNot(a), n = left(a); return btn('aim', `<b>${iconOf(a)}${esc(a.name)}</b><small>${n === 0 ? 'None left' : (a.bonus ? 'Bonus action' : reachWord(a)) + (n == null ? '' : `, <span class="nb">${n} ${a.slot ? `slot${n === 1 ? '' : 's'}` : 'left'}</span>`)}</small>`, `move${no || (a.range === 0 && targets(a)[0].why) ? ' off' : targets(a).some((x) => !x.why) && battle() && !(a.type === 'heal' && a.range === 0 && me.hp >= me.max) ? ' can' : ''}`, a.key); }).join('')}${btn('map', `<b>${icon('boot')}Walk</b><small>${!can ? 'No steps left' : mine() ? `${st} of ${squares(speed())} left` : battle() ? 'Up to ' + squares(st) : `${st} at a time, no limit`}</small>`, `move${!can ? ' off' : battle() ? ' can' : ''}`)}</div>${battle() || cls.actions.some((a) => a.key === 'hide') ? `<div class="trio">${cls.actions.filter((a) => basic(a) && (battle() || a.key === 'hide')).map((a) => btn('aim', esc(a.name), `btn${whyNot(a) ? ' off' : ''}`, a.key)).join('')}</div>` : ''}`;
  }
  const doorButtons = () => doors().map((d) => btn('door', `${icon('door')}${d.open ? 'Close' : 'Open'} door${arrow(me, d)}`, `btn${planning() ? ' off' : ''}`, d.x + ',' + d.y)).join('');
  const turnButtons = () => (mine() ? (act.canHold && !waiting ? btn('hold', holdSure ? 'Act last instead?' : 'Hold', 'btn', '', 'aria-label="Hold: do the rest at the bottom of the list"') : '') + btn('end', sure ? 'End without acting?' : `${icon('end')}End turn`, act.acted && !steps() ? 'gold' : 'btn') : '');
  function ends() {
    const b = battle() ? doorButtons() : '', e = turnButtons(); return b || e ? `<div class="end">${b}${e}</div>` : '';
  }
  // Why this attack rolls two dice, before it is chosen.
  function odds(a, t) {
    if (a.hit == null || t.side !== 'monster') return ''; const at = standAt(), tags = t.tags || [], near = a.range > 1 && s.tokens.find((o) => o.side === 'monster' && !o.down && dist(at, o) <= 1), bad = is(me, 'sap') ? 'you are sapped' : tags.includes('dodge') ? 'it dodges' : near ? `${near.name} is next to you` : '', good = is(me, 'hid') ? 'you are hidden' : tags.includes('glow') ? 'it glows' : tags.includes('help') ? 'a friend helps' : '', wall = a.range > 1 && s.tokens.find((o) => o !== t && o !== me && !o.down && S.cover(at, t, o)), hide = wall ? `<span class="soft"> half cover, +2 armor: behind ${esc(wall.name)}</span>` : '';
    const pal = a.sneak && !bad && (good || s.tokens.some((o) => o !== me && o.side === 'hero' && !o.down && dist(o, t) <= 1)) ? '<span class="nice"> Sneak Attack!</span>' : '';
    return pal + hide + (bad && good ? '' : bad ? `<span class="ouch"> disadvantage: ${esc(bad)}</span>` : good ? `<span class="nice"> advantage: ${good}</span>` : '');
  }
  // Who else a cone catches.
  function also(a, t) { if (!a.cone) return ''; const at = standAt(), l = s.tokens.filter((o) => o !== t && o !== me && !o.down && S.cone(at, t, a.range, o) && clear(at, o)); return l.length ? `<span class="${l.some((o) => o.side === 'hero') ? 'ouch' : ''}"> and ${esc(l.map((o) => o.name).join(', '))}${l.some((o) => o.side === 'hero') ? '!' : ''}</span>` : ''; }
  function aimPanel(a) {
    const every = targets(a), near = every.filter((x) => !x.why), list = near.length ? near : every.slice(0, 2), hid2 = every.filter((x) => x.why && !list.includes(x)), far = hid2.filter((x) => / away\./.test(x.why)).length, block = hid2.length - far, more = hid2.length, self = a.range === 0, no = whyNot(a) || (self ? list[0].why : ''), n = left(a);
    const facts = [reachWord(a), a.type === 'heal' ? `heals ${a.dmg}` : a.dmg ? `${a.dmg} ${a.dmgType || ''} damage` : '', a.hit != null ? `d20${sign(a.hit)} to hit` : a.save ? `they save with ${S.ABILITIES[a.save.stat]} ${a.save.dc}${a.half ? ', then half' : ''}` : a.dmg && a.type !== 'heal' ? 'never misses' : '', n == null ? '' : a.slot ? `${n} spell slot${n === 1 ? '' : 's'} left, for all big spells` : `${n} left`].filter(Boolean).join(' · ');
    const pick = self ? btn('use', planning() ? 'Plan it' : `Use ${esc(a.name)}`, `gold big${no ? ' off' : ''}`, id) : list.length ? `<div class="aims">${list.map(({ t, d, why }) => btn('use', `${face(t.kind, 34, t.color)}<span><b>${esc(t.id === id ? 'You' : t.name)}</b><small>${t.id === id ? '' : squares(d) + arrow(standAt(), t)}${healthy(t) ? (t.id === id ? '' : ', ') + healthy(t) : ''}${(t.tags || []).includes('slow') && t.side === 'monster' ? ', slowed' : ''}${also(a, t)}${odds(a, t)}</small></span>`, `aim${why || no ? ' far' : ''}`, t.id)).join('')}</div>` : `<p>${a.type === 'heal' ? 'Nobody to heal.' : 'No enemies in sight.'}</p>`, rest = more ? `<p class="soft">${[far && `${far} too far away`, block && `${block} behind something`].filter(Boolean).join(', ')}.</p>` : '';
    return `<div class="act"><div class="head"><h2>${planning() ? 'Plan: ' : ''}${esc(a.name)}</h2>${self || !list.length ? '' : btn('map', 'On the map', 'btn tomap')}${btn('back', 'Back')}</div><p>${esc(a.text)}</p><p class="facts">${esc(facts)}</p>${no ? `<p class="why">${esc(no)}</p>` : ''}${pick}${self ? '' : rest}</div>`;
  }
  function actTab() {
    if (act.ask && !me.down && !guard && !rolling()) { const w = act.ask.skill || S.ABILITIES[act.ask.stat], m2 = act.ask.skill ? S.skill(cls, w) : S.MOD(cls.abilities[act.ask.stat]); return `<div class="act"><h2>The DM asks: ${esc(w)}</h2><p>You add ${sign(m2)}${act.ask.skill && cls.skills.includes(w) ? ': you are good at this' : ''}.</p>${btn(act.ask.skill ? 'skill' : 'stat', `Roll ${esc(w)}`, 'gold big', act.ask.skill || act.ask.stat)}</div>`; }
    if (guard && !me.down) return `<div class="act"><h2>Cast Shield?</h2><p>${esc(guard.text)}</p><p>${guard.saves ? '+5 armor would stop it.' : '+5 armor is not enough for this one, but it lasts until your next turn.'} It costs a spell slot (${left(cls.actions.find((x) => x.react))} left).</p>${guard.saves ? btn('shield', 'Shield!', 'gold big') + btn('noshield', 'Take the hit') : btn('noshield', 'Take the hit', 'gold big') + btn('shield', 'Shield anyway')}</div>`;
    if (me.down) {
      const v = me.saves || { ok: 0, bad: 0 }, pips = (n, k, w) => `<p class="pips ${k}"><b>${w}</b>${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}<span class="sr">${n} of 3</span></p>`;
      if (is(me, 'dead')) return `<div class="act"><h2>${esc(me.name)} has died</h2><p>Three failed death saves. The DM decides what happens now: a miracle, or a new hero.</p></div>`;
      if (is(me, 'stable') || !battle()) return `<div class="act"><h2>You're out, but safe</h2>${fellBy ? `<p class="soft">${esc(fellBy)}.</p>` : ''}<p>You are stable: no more death saves. Any healing brings you back.</p>${battle() ? act.cheered ? '<p class="soft">They heard you. Again next round.</p>' : `<h3>Call out to your friends</h3>${S.CHEERS.map((c, i) => btn('cheer', c, 'btn', i)).join('')}` : ''}</div>`;
      return `<div class="act"><h2>${mine() ? 'Death save!' : "You're dying"}</h2>${fellBy ? `<p class="soft">${esc(fellBy)}.</p>` : ''}${pips(v.ok, 'good', 'Hanging on')}${pips(v.bad, 'poor', 'Slipping away')}${mine() ? btn('save', 'Roll the death save', 'gold big') : ''}<p class="soft">${mine() ? '10 or more is good. Three good ones and you live. A 20 gets you up at once.' : 'You roll a death save on your turn. A friend can heal you, or give first aid with Help.'}</p></div>`;
    }
    if (rolling()) { const w = (s.need || []).map(nameOf); return `<div class="act"><h2>Turn order</h2>${orderList()}<p class="soft">${w.length ? `Still to roll: ${esc(w.join(', '))}` : 'Starting…'}</p></div>`; }
    if (aim === 'order' && battle()) return `<div class="act"><div class="head"><h2>Turn order</h2>${btn('back', 'Back')}</div>${orderList()}</div>`;
    const a = aim && moveOf(aim); if (big && !SIDE.matches) return `<div class="act">${a ? `<div class="line"><p>Tap ${a.type === 'heal' ? 'a friend' : 'an enemy'} for <b>${esc(a.name)}</b>.</p></div>` : line()}${`<div class="end">${a || !battle() ? '' : doorButtons()}${btn('small', a ? 'Back to the list' : mine() ? 'Moves' : 'Your moves')}${a ? '' : turnButtons()}</div>`}</div>`;
    return a ? aimPanel(a) : `<div class="act fill"><div>${line()}</div>${moves()}${ends()}</div>`;
  }
  function sheetTab() {
    const know = (k) => cls.skills.includes(k), mod = (k) => S.skill(cls, k), all = Object.keys(S.SKILLS).sort((a, b) => know(b) - know(a) || a.localeCompare(b));
    return `<div class="act"><h2>${esc(me.name)} <span class="soft">${esc(cls.name)}</span></h2><div class="stats"><div class="stat"><b>${cls.ac}</b><small>Armor</small></div><div class="stat"><b>${speed()}</b><small>Speed</small></div><div class="stat"><b>${sign(S.MOD(cls.abilities.dex))}</b><small>Initiative</small></div></div></div>
      <h3>Tap to roll a check</h3><div class="stats">${Object.entries(S.ABILITIES).map(([k, n]) => btn('stat', `<b>${sign(S.MOD(cls.abilities[k]))}</b><small>${n}</small>`, 'stat', k)).join('')}</div>
      <h3>Skills (what you're good at comes first)</h3><div class="skills">${all.map((k) => btn('skill', `${esc(k)}<b>${sign(mod(k))}</b>`, `skill${know(k) ? ' good' : ''}`, k)).join('')}</div>
      <h3>Plain dice</h3><div class="dice">${[4, 6, 8, 10, 12, 20].map((n) => btn('dice', 'd' + n, 'btn', '1d' + n)).join('')}</div>
      <h3>The party</h3><ul class="list">${s.tokens.filter((t) => t.side === 'hero').map((t) => `<li>${face(t.kind, 36, t.color)}<span><b>${esc(t.name)}</b>${t.id === id ? ' (you)' : ''}${awayHero(t.id) ? ' <span class="soft">away</span>' : ''}</span>${esc(healthy(t))}</li>`).join('')}</ul>
      <div class="foot">${btn('leave', 'Leave the game')}</div>`;
  }
  const bagTab = () => `<h2>Your bag</h2>${cls.bag.map((b) => { const a = moveOf(b.name.toLowerCase()), n = a && a.uses != null ? left(a) : b.n; return `<div class="bagrow"><span>${esc(b.name)}</span><b>${n === b.n ? (n > 1 ? n : '') : `${n} of ${b.n} left`}</b></div>`; }).join('')}`;

  const DIE = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4 91 27v46L50 96 9 73V27z"/><path d="M50 4 26 62h48zM9 27l17 35-17 11M91 27 74 62l17 11M26 62l24 34 24-34" fill="none" stroke="#17191f" stroke-width="2" opacity=".45"/></svg>';
  const OVER = {
    init: () => [`Roll for your turn`, `<p>A fight starts! The highest roll goes first.</p>${btn('init', `${DIE}<span>Roll</span>`, 'die', '', 'aria-label="Roll initiative"')}`],
    lost: () => ['Reconnecting…', '<div class="wait"></div><p>Your hero is safe. This goes on by itself.</p>'],
    kicked: () => ['You were removed', `<p>The DM took your hero out of this game.</p>${btn('again', 'Back to the start', 'gold big')}`],
    gone: () => ['This game is over', `<p>The game is gone, or your hero was removed while you were away.</p>${btn('again', 'Back to the start', 'gold big')}`],
    tab: () => ['Open somewhere else', `<p>You are playing in another tab on this device.</p>${btn('here', 'Play here', 'gold big')}`],
    home: () => ['Go to the home page?', `<p>Your hero stays in the game and waits for you.</p>${btn('stay', 'Keep playing', 'gold big')}${btn('gohome', 'Home page')}${btn('leave', 'Leave this game for good')}`],
    leave: () => ['Leave the game?', `<p>Your hero is removed for good. To take a break, just close the page: your hero waits.</p>${btn('stay', 'Stay', 'gold big')}${btn('really', 'Leave')}`],
  };
  function drawOver() {
    const k = over || (s && me && !me.down && (s.need || []).includes(id) ? 'init' : null), el = $('over'); el.hidden = !k; el.className = k === 'init' || k === 'leave' || k === 'home' ? 'under' : ''; $('game').inert = !!k;
    if (k) { const [h, b] = OVER[k](); put(el, `<h2>${h}</h2>${b}`); } else put(el, '');
  }
  function draw() {
    drawOver(); const on = !!(id && s && me); $('game').hidden = !on; if (id) { closeSplash(); $('join').hidden = true; $('load').hidden = on; } if (!on) return;
    $('game').className = `on-${tab}${battle() ? ' battle' : ''}${big || me.down ? ' wide' : ''}`;
    top(); strip(); put($('right'), tab === 'act' ? actTab() : tab === 'sheet' ? sheetTab() : bagTab());
    put($('tabs'), [['act', 'Act', 'sword'], ['sheet', 'Sheet', 'sheet'], ['bag', 'Bag', 'bag']].map(([k, n, i]) => btn('tab', icon(i) + n, '', k, tab === k ? 'aria-current="page"' : '')).join('') + btn('home', icon('home') + 'Home')); board();
  }

  // ---------------- the board (map.js) ----------------
  let B = null, noBoard = false;
  function board(fresh) {
    if (noBoard || !$('map').clientHeight) return;
    if (!B) { B = safe(() => part.board().create($('board'), { mode: 'hero', me: id, onTap: (x, y, t) => { if (s && me) tapMap(x, y, t); } })); if (!B) { noBoard = true; $('nomap').hidden = false; return; } fresh = true; }
    if (fresh) { safe(() => B.state(s)); safe(() => B.focus(id)); }
    const a = aim && moveOf(aim), p = battle() && plan().move, to = sel || p;
    safe(() => B.reach(a && a.key === 'hide' && !act.unseen && !is(me, 'hid') ? act.hideAt || [] : a || me.down || rolling() ? null : reach())); safe(() => B.path(to ? way(...to).path : null)); safe(() => B.mark(a ? targets(a).filter((x) => !x.why).map((x) => x.t.id) : null));
  }
  // Bring my hero back into the picture, but only when it is near the edge or out of it: the map should not slide under a finger.
  let followT = 0;
  function follow(ms) { clearTimeout(followT); followT = setTimeout(() => { if (!B || !id || !$('map').clientHeight) return; const w = safe(() => B.where(id)); if (!w || w.some((v) => v < .22 || v > .78)) safe(() => B.focus(id)); }, ms); }
  const LOW = matchMedia('(max-height: 610px)'), room4map = () => { big = !battle() && LOW.matches && !SIDE.matches; }; // exploring on a low phone starts with the map; the moves are one tap away
  let seenMap = false;
  if (window.ResizeObserver) new ResizeObserver(() => { const on = $('map').clientHeight > 0; if (on && !seenMap && s && me) board(true); seenMap = on; }).observe($('map'));
  SIDE.addEventListener('change', draw);

  // ---------------- turn alerts ----------------
  const told = {}; let began = false;
  function alertTurn(again) { // again: back on this page, so say it once more
    const k = !s || !me || (me.down && !(mine() && is(me, 'dying'))) || !battle() ? null : mine() ? 'turn' : s.next === id && !rolling() ? 'soon' : null, now = Date.now();
    if (k && (k !== was || again) && now - (told[k] || 0) > (again ? 3000 : 0)) {
      told[k] = now; play(k); follow(60); if (k === 'turn') setTimeout(() => safe(() => { if (!sel && !aim && mine()) B.frame([id, ...s.tokens.filter((t) => t.side === 'monster' && !t.down && dist(t, me) <= 8).map((t) => t.id)]); }), 120); shift = now + 500; if (navigator.vibrate) safe(() => navigator.vibrate(k === 'turn' ? [220, 90, 220] : 120)); const el = $('top'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
      if (k === 'turn' && !again) { sel = null; big = false; aim = null; if (began) { tab = 'act'; still = Date.now() + 450; } }
    }
    was = k; began = true;
  }
  $('top').addEventListener('animationend', () => $('top').classList.remove('flash'));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { woke = false; alertTurn(true); } });

  // ---------------- dice ----------------
  let cardT = 0, spinT = 0;
  function card(num, title, text, keep) { const c = $('card'); c.hidden = false; c.innerHTML = `<span class="num"></span><span><b>${esc(title)}</b><span>${esc(text)}</span></span>`; c.firstChild.textContent = num ?? '✦'; clearTimeout(cardT); cardT = setTimeout(uncard, keep || 4500); }
  function uncard() { clearTimeout(cardT); clearInterval(spinT); $('card').hidden = true; }
  function roll(num, title, text, keep) {
    play('dice'); clearInterval(spinT); if (CALM.matches || num == null) return card(num, title, text, keep);
    let n = 0; card('?', title, 'Rolling…', keep); spinT = setInterval(() => { if (++n > 9) { clearInterval(spinT); return card(num, title, text, keep); } $('card').firstChild.textContent = 1 + Math.floor(Math.random() * 20); }, 65);
  }
  let waitN = 0; // the roll the DM still has to decide
  let guard = null; // an attack on me that I can answer with Shield
  let fellBy = ''; // what dropped me
  let hurts = []; // what hit me since my last turn ended
  // Once the page has its new shape: everything this move can reach, in the picture.
  const showAll = () => [160, 420].forEach((ms) => setTimeout(() => safe(() => {
    const a = aim && moveOf(aim); if (!a || !battle() || !B) return; if (a.key === 'hide') { if (!act.unseen) B.frame([id, ...(act.hideAt || [])]); return; } if (!a.range) return;
    const l = targets(a).filter((x) => x.t !== me), can = l.filter((x) => !x.why); B.frame([id, ...(plan().move ? [plan().move] : []), ...(can.length ? can : l.slice(0, 1)).map((x) => x.t.id)]);
  }), ms));
  let struck = null; // the last one I hit
  function onEv(e) {
    if (e.e === 'turn' && mine() && e.id !== id) hurts = [];
    if (B) safe(() => B.event(e));
    if (e.e === 'move' && e.id === id) follow(Math.min(1700, 170 * (e.path || []).length) + 80); if (e.e === 'undo') follow(300);
    if (e.e === 'roll' && e.target === id && e.dmg != null && e.by !== id) { const a = cls && cls.actions.find((x) => x.react); guard = a && e.ok && !e.crit && e.d20 != null && !/save/.test(e.label || '') && left(a) > 0 && act.canReact ? { n: e.n, text: `${e.name} would hit you: ${e.total} against armor ${act.ac + (e.cover ? 2 : 0)}, for ${e.dmg}.`, saves: e.total < act.ac + 5 + (e.cover ? 2 : 0) } : null; if (guard) { play('soon'); if (navigator.vibrate) safe(() => navigator.vibrate(150)); draw(); } }
    if (e.e === 'roll' && e.opp && e.target === id) toast(`${s ? nameOf(e.by) : 'Somebody'} strikes as you walk away: ${e.total} against armor ${act.ac ?? cls.ac}.`, false, 5000);
    if (e.e === 'settled' && waiting && e.n === waitN) { waiting = null; clearInterval(spinT); card('–', 'Decided', 'They slipped out of sight, so you cannot see how it ended.', 4000); }
    if (e.e === 'heal' && e.target === id) hurts = []; if (e.e === 'down' && e.id === id) fellBy = hurts[hurts.length - 1] || '';
    if (e.e === 'answer' && e.id === id) setTimeout(() => card(e.total, e.ok ? 'Success!' : 'Not this time', `${e.what}: ${e.ok ? 'it works. Listen to the DM.' : 'nothing comes of it.'}`, 6000), 1200);
    if (e.e === 'ask' && e.id === id) { tab = 'act'; aim = null; play('soon'); if (navigator.vibrate) safe(() => navigator.vibrate(150)); }
    if (e.e === 'save') { const who = e.id === id ? 'You' : nameOf(e.id), w = e.end === 'up' ? `${who} rolled a 20: back up with 1 hit point!` : e.end === 'stable' ? `${who} ${who === 'You' ? 'are' : 'is'} safe now.` : e.end === 'dead' ? `${who} ${who === 'You' ? 'have' : 'has'} died.` : ''; if (w) setTimeout(() => toast(w, false, 5000), 1200); }
    if (e.e === 'hit' && e.by === id) struck = e.target; if (e.e === 'down' && e.id === struck && e.id !== id) { struck = null; card('☠', 'Defeated!', `${nameOf(e.id)} is down.`, 5000); }
    if (e.e === 'cheer' && e.id !== id) toast(`${e.name}: “${e.text}”`, false, 5000);
    if (e.e === 'down' && e.id !== id && s && token(e.id) && token(e.id).side === 'hero') toast(`${nameOf(e.id)} is dying! Heal them, or use Help next to them.`, false, 6000);
    if (guard && ((['hit', 'miss'].includes(e.e) && e.target === id) || e.e === 'undo' || (e.e === 'shield' && e.id === id))) guard = null;
    if (e.e === 'shield' && e.id === id) toast(e.ok ? 'Shield! The attack bounces off.' : 'Shield! But this one is still strong enough.');
    if (e.e === 'roll' && e.by === id) {
      const sum = e.d20 == null ? '' : `${e.d20} ${e.mod < 0 ? '−' : '+'} ${Math.abs(e.mod || 0)} = ${e.total}`;
      if (e.target && e.dmg != null) { waiting = e.target; waitN = e.n; roll(e.total ?? null, (e.again ? `The DM ${e.again === 'plain' ? 'takes that back' : `gives ${e.again === 'adv' ? 'advantage' : 'disadvantage'}`}: ` : '') + (e.opp ? 'Free strike! ' : '') + (e.crit ? 'Critical! ' : '') + (e.label || 'Attack'), `${sum ? sum + '. ' : ''}${e.dice && e.dice.length > 1 && (e.dis || e.adv) ? `Dice ${e.dice.join(' and ')}, ${e.adv ? 'advantage' : 'disadvantage'}${e.why ? ': ' + e.why : ''}. ` : ''}${e.sneak ? `Sneak Attack: ${e.sneak} more damage. ` : ''}${e.cover ? `Half cover behind ${e.cover}, +2 armor. ` : ''}${e.save ? (e.ok ? `It fails to save: ${e.dmg}.` : 'It looks like a save.') : `Looks like a ${e.ok ? `hit for ${e.dmg}` : 'miss'}.`} The DM decides.`, e.opp ? 12000 : 7000); } else roll(e.total, e.label || 'Roll', sum && e.mod ? sum : `You rolled ${e.total}.`);
    } else if (e.e === 'init' && e.id === id) roll(e.roll, 'Initiative', `You rolled ${e.roll}. Highest goes first.`);
    else if ((e.e === 'hit' || e.e === 'miss') && e.by === id) { waiting = null; clearInterval(spinT); card(e.e === 'hit' ? e.dmg : '–', e.graze ? 'Missed, but grazed' : e.e === 'hit' ? (e.half ? 'Saved, half damage' : 'Hit!') : e.save ? 'Saved' : 'Missed', e.e === 'hit' ? `${e.dmg} damage to ${s ? nameOf(e.target) : 'it'}${e.half ? ', half of it' : e.weak ? ', doubled: a weak spot' : ''}.${e.slow ? ' It is slowed: 2 squares less.' : ''}` : e.save ? `${s ? nameOf(e.target) : 'It'} saves: no damage.` : `The attack misses ${s ? nameOf(e.target) : 'it'}.`, 3000); }
    else if (e.e === 'hit' && e.target === id && hurts.push(e.by && s ? `${nameOf(e.by)} hit you for ${e.dmg}` : `You lost ${e.dmg} HP`)) toast(e.by && s ? `${nameOf(e.by)} hits you: ${e.dmg} damage.` : `The DM takes ${e.dmg} HP from you.`);
    else if (e.e === 'miss' && e.target === id) toast(`${e.by && s ? nameOf(e.by) : 'Something'} misses you.`);
    else if (e.e === 'heal' && waiting && e.target === id) toast(`${e.label || 'Healed'}: you get ${e.n} HP back.`, false, 5000);
    else if (e.e === 'heal' && (e.target === id || e.by === id)) card('+' + e.n, 'Healed', e.target === id ? `You get ${e.n} HP back.` : `${s ? nameOf(e.target) : 'Your friend'} gets ${e.n} HP back.`, 3500);
    else if (e.e === 'gone' && e.id === waiting) { waiting = null; uncard(); } else if (e.e === 'undo') { waiting = null; sel = null; uncard(); toast('The DM took back the last step.'); } else if (e.e === 'turn') { waiting = null; sel = null; sure = 0; } else if (e.e === 'battle') { still = Date.now() + 700; hurts = []; aim = null; sel = null; big = false; tab = 'act'; } else if (e.e === 'peace') { aim = null; sel = null; waiting = null; toast(e.why === 'won' ? 'You won the fight!' : e.why === 'lost' ? 'The heroes have fallen. The DM tells what happens next.' : e.why === 'flee' ? `${(e.fled || []).join(', ') || 'The enemies'} ran away. The fight is over!` : 'The fight is over.', false, 6000); }
  }

  // ---------------- joining ----------------
  const msg = (t) => { $('joinmsg').textContent = t && !splash ? t : ''; if (t && splash) toast(t, false, 6000); };
  // The front page: SPLASH, or this plain one when it is missing or broken. splash is its stop() while it shows.
  let splash = null;
  function plain(el, { onJoin }) {
    el.innerHTML = '<form class="plain"><h1>Table Cast</h1><label for="code">Join a game</label><p>Type the 4-digit code from the TV or the DM\'s screen.</p><input id="code" inputmode="numeric" maxlength="4" autocomplete="off" enterkeyhint="go"><button class="gold big">Join</button><a class="btn" href="dm">Be the dungeon master</a><a class="btn" href="tv">Start on this TV</a><small></small></form>';
    el.querySelector('small').textContent = S.CREDIT; el.firstChild.onsubmit = (e) => { e.preventDefault(); const c = $('code').value.replace(/\D/g, ''); if (c.length === 4) onJoin(c); else msg('The code has four digits.'); };
    return () => { el.innerHTML = ''; };
  }
  // My games, with who is in them now. A tap opens the page at that game, and NET finds the seat again.
  function myGames() { if (splash && splash.games && !DEMO && !document.hidden) net.games((l) => { if (splash && splash.games) safe(() => splash.games(l, (g) => { location.href = `./${g.role === 'dm' ? 'dm' : ''}?code=${g.code}`; })); }); }
  setInterval(myGames, 4000); document.addEventListener('visibilitychange', myGames);
  function openSplash() {
    code = ''; peeked = null; $('join').hidden = true; if (splash) return; if (!DEMO) safe(() => history.replaceState(null, '', location.pathname)); // so a reload comes back here too
    const el = $('splash'), o = { onJoin(c) { wake(); code = String(c).replace(/\D/g, '').slice(0, 4); if (!DEMO && net.has(code)) { location.href = './?code=' + code; return; } toast(''); if (!net.send({ t: 'peek', code })) msg('No connection yet. Trying…'); } };
    el.hidden = false; splash = safe(() => part.splash().show(el, o)); if (typeof splash !== 'function') { el.innerHTML = ''; splash = plain(el, o); }
    myGames();
  }
  function closeSplash() { if (!splash) return; const stop = splash; splash = null; safe(stop); $('splash').innerHTML = ''; $('splash').hidden = true; toast(''); }
  const radios = (name) => $('join').querySelector(`input[name=${name}]:checked`);
  function joinScreen(text) {
    id = null; s = me = act = cls = room = null; was = null; if (B) { safe(() => B.destroy()); B = null; } $('order').was = $('right').was = undefined; uncard();
    $('load').hidden = true; joining = false; if (/^\d{4}$/.test(code)) { heroForm(); net.send({ t: 'peek', code }); } else openSplash(); msg(text); draw();
  }
  function heroForm() { closeSplash(); $('join').hidden = false; put($('table'), `<span id="tname">Table <b>${esc(code)}</b></span>${btn('code', 'Not this one?', '')}`); }
  function buildJoin() {
    $('credit').textContent = S.CREDIT; $('name').value = store.get('tc.name') || '';
    $('classes').lastElementChild.innerHTML = Object.entries(S.CLASSES).map(([k, c]) => `<label class="pick"><input type="radio" name="cls" value="${k}">${face(k, 46)}<span><b>${esc(c.name)}</b><small>${esc(c.role)}</small><small data-in="${k}"></small></span></label>`).join('');
    $('colors').lastElementChild.innerHTML = S.COLORS.map((c, i) => `<label class="dot" style="--c:${c.hex}"><input type="radio" name="color" value="${i}"><i></i><span>${esc(c.name)}</span></label>`).join('');
  }
  function onPeek(m) {
    if (id || m.code !== code) return; if (!m.ok) { const c = code; openSplash(); return msg(`There is no game with code ${c}. Check the TV or the DM's screen.`); }
    if (splash) heroForm();
    if (m.name) put($('tname'), `<b>${esc(m.name)}</b> <span class="nb">(${esc(code)})</span>`);
    const first = !peeked; peeked = m; if (m.colors.length >= 6) msg('This table is full: 6 heroes already.'); else if (/full/.test($('joinmsg').textContent)) msg('');
    $('join').querySelectorAll('[name=color]').forEach((r) => { const t = m.colors.includes(+r.value), l = r.closest('label'); if (t && r.checked) { r.checked = false; if (!first) msg('Somebody just took that color.'); } r.disabled = t; l.querySelector('i').textContent = t ? '✕' : ''; l.querySelector('span').textContent = t ? 'Taken' : S.COLORS[r.value].name; });
    if (!radios('color')) { const r = $('join').querySelector('[name=color]:not(:disabled)'); if (r) r.checked = true; }
    for (const k in S.CLASSES) { const n = m.cls.filter((c) => c === k).length, el = $('join').querySelector(`[data-in="${k}"]`); el.textContent = n ? `${n} playing` : ''; el.hidden = !n; }
  }
  setInterval(() => { if (!id && peeked && !document.hidden && !joining) net.send({ t: 'peek', code }); }, 5000); // colors get taken while you choose
  $('join').onsubmit = (e) => {
    e.preventDefault(); wake();
    const c = radios('cls'), k = radios('color'), name = $('name').value.trim();
    if (!c) return msg('Pick a hero first.'); if (!name) { msg('Give your hero a name.'); return $('name').focus(); } if (!k) return msg('Pick a color.');
    msg(''); store.set('tc.name', name); if (net.send({ t: 'join', code, name, cls: c.value, color: +k.value })) joining = true; else msg('No connection yet. Try again in a moment.');
  };
  $('join').addEventListener('change', () => { if (/first|name|color/i.test($('joinmsg').textContent)) msg(''); });
  const JOINERR = { room: 'That game is gone.', full: 'This table is full: 6 heroes already.', taken: 'Somebody just took that color. Pick another.', name: 'That name is taken, or has no letters. Try another.', slow: 'Too many tries. Wait a minute.', bad: "That didn't work. Try again." };

  // The keyboard makes the visible part smaller. The join form shrinks with it, and the field stays in sight.
  const vv = window.visualViewport, root = document.documentElement.style;
  const show = () => { const a = document.activeElement; if (a && a.matches('#splash input, #name')) a.scrollIntoView({ block: 'center' }); };
  if (vv) { const fit = () => { if (vv.scale > 1.02) return; root.setProperty('--vh', vv.height + 'px'); root.setProperty('--vt', vv.offsetTop + 'px'); show(); }; vv.addEventListener('resize', fit); vv.addEventListener('scroll', () => { if (vv.scale <= 1.02) root.setProperty('--vt', vv.offsetTop + 'px'); }); fit(); }
  for (const f of ['join', 'splash']) $(f).addEventListener('focusin', () => setTimeout(show, 320));

  // ---------------- taps ----------------
  let woke = false;
  function wake() { if (woke) return; woke = true; if (!Q.has('mute')) safe(() => part.sound().unlock()); safe(() => net.awake()); }
  const xy = (v) => v.split(',').map(Number);
  let holdSure = 0, still = 0; // still: the page has just changed by itself, so a tap was meant for what was there before
  const DO = {
    top() { tab = 'act'; aim = null; big = false; }, tab(v) { tab = v; aim = null; big = false; if (v === 'act') room4map(); sel = null; $('right').scrollTop = 0; }, order() { tab = 'act'; aim = aim === 'order' ? null : 'order'; big = false; },
    aim(v) { if (sel && mine() && moveOf(v) && moveOf(v).range) { setPlan({ move: sel }); act.queue = { ...(act.queue || {}), move: sel }; sel = null; } aim = v; showAll(); sel = null; big = false; $('right').scrollTop = 0; }, back() { aim = null; big = false; }, small() { big = false; sel = null; }, use(v) { use(aim, v); }, uncard,
    map() { if (!aim && (me.down || !steps())) return toast('You have no steps left this turn.', true); if (noBoard) return toast('The map could not load.', true); if (SIDE.matches) { aim = null; safe(() => B.focus(id)); return toast('Tap a lit square on the map.'); } big = true; if (aim) showAll(); else follow(60); },
    walk() { if (sel) goTo(...sel); }, unsel() { sel = null; }, go() { goPlan = plan(); ask({ a: 'go' }); }, unplan() { ask({ a: 'queue', move: null, use: null }); }, nobonus() { setPlan({ bonus: null }); }, rescue(v) { const [k, t] = v.split(':'); sel = null; use(k, t); }, center() { if (B) safe(() => B.center(id)); }, nomove() { setPlan({ move: null }); }, nouse() { setPlan({ use: null }); },
    door(v) { door(...xy(v)); }, end() { if (!act.acted && !sure) { sure = setTimeout(() => { sure = 0; draw(); }, 3500); return; } clearTimeout(sure); sure = 0; if (act.queue) drop({ move: null, use: null }); ask({ a: 'end' }); }, hold() { clearTimeout(sure); sure = 0; if (!holdSure) { holdSure = setTimeout(() => { holdSure = 0; draw(); }, 3500); toast('Hold: do the rest of your turn after everybody else.'); return; } clearTimeout(holdSure); holdSure = 0; if (ask({ a: 'hold' })) toast('Holding. You act again at the bottom of the list.'); },
    init() { ask({ a: 'init' }); }, shield() { if (guard) ask({ a: 'react', roll: guard.n }); guard = null; }, noshield() { guard = null; }, save() { ask({ a: 'save' }); }, cheer(v) { ask({ a: 'cheer', n: +v }); act.cheered = true; draw(); }, stat(v) { ask({ a: 'roll', stat: v }); }, skill(v) { ask({ a: 'roll', skill: v }); }, dice(v) { ask({ a: 'dice', d: v }); },
    home() { over = 'home'; }, gohome() { if (!DEMO) location.href = './?home'; }, leave() { over = 'leave'; }, stay() { over = null; }, really() { over = null; leaving = true; net.leave(); }, code() { msg(''); openSplash(); }, again() { over = null; code = ''; joinScreen(); }, here() { over = null; net.connect(); },
  };
  document.addEventListener('click', (e) => { wake(); const b = e.target.closest('[data-do]'); if (!b || (still > Date.now() && e.isTrusted)) return; if (b.id !== 'top' && b.id !== 'card') play('tap'); uncard(); DO[b.dataset.do](b.dataset.v); if (s && me) draw(); else drawOver(); });
  document.addEventListener('pointerup', wake, { passive: true }); document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input')) e.preventDefault(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && s && me && !over) { DO.back(); sel = null; draw(); } });

  // ---------------- the line ----------------
  let lostT = 0; const had = !!store.get('tc.seat.hero');
  const on = {
    open({ seated }) { clearTimeout(lostT); offline = false; if (over === 'lost') over = null; if (seated) return draw(); if (over === 'gone' || over === 'kicked') return drawOver(); if ($('join').hidden && !splash) joinScreen(had && !leaving && !HOME ? 'Your last game is over, or you joined another one.' : ''); else { joining = false; msg(''); if (/^\d{4}$/.test(code)) net.send({ t: 'peek', code }); } },
    lost() { offline = true; joining = false; if (id) { clearTimeout(lostT); lostT = setTimeout(() => { was = null; over = 'lost'; draw(); }, 700); } else if ($('join').hidden && !splash) $('load').textContent = "Can't reach the table. Trying again…"; else msg("Can't reach the table. Trying again…"); },
    you(m) { id = m.id; code = m.code; joining = leaving = false; over = null; msg(''); if (document.activeElement) document.activeElement.blur(); if (!DEMO) safe(() => history.replaceState(null, '', '?code=' + m.code)); draw(); },
    room(m) { room = m; draw(); },
    s(m) {
      const known = new Set(s ? s.tokens.map((t) => t.id) : []), came = s ? m.tokens.filter((t) => t.side === 'monster' && !t.down && !known.has(t.id)) : []; if (came.length && B) setTimeout(() => safe(() => { if (!sel && B.frame([id, ...came.map((t) => t.id)])) shift = Date.now() + 700; }), 700);
      const fresh = !s || s.phase !== m.phase; s = m; me = token(id) || null; act = m.me || {}; if (!me) return draw(); cls = S.CLASSES[me.kind]; if (me.down) { aim = null; sel = null; big = false; } if (!mine()) { sel = null; clearTimeout(sure); sure = 0; } if (!battle() && aim === 'order') aim = null; if (big && mine() && !aim && !steps()) big = false;
      if (fresh && !aim) room4map(); alertTurn(false); if (B) safe(() => B.state(s)); draw();
    },
    ev(e) { onEv(e); if (s && me && !['move', 'door'].includes(e.e)) draw(); }, peek: onPeek,
    err(c) { if (id) return refused(c); if (splash && !code) return; joining = false; if (c === 'room') openSplash(); msg(JOINERR[c] || JOINERR.bad); if (c === 'taken' || c === 'full') net.send({ t: 'peek', code }); else if (c === 'name') $('name').focus(); },
    bye({ other }) { clearTimeout(lostT); if (other) { over = 'tab'; return draw(); } if (leaving) { leaving = false; over = null; code = ''; return joinScreen('You left the game.'); } over = offline ? 'gone' : 'kicked'; id = null; s = me = null; uncard(); draw(); },
  };
  function start(n) { net = n; if (DEMO && DEMO !== 'code') code = '1234'; buildJoin(); if (DEMO && Q.get('tab')) tab = Q.get('tab'); net.connect({ role: 'hero', code: HOME ? 'home' : code || undefined, on }); }
  if (DEMO === null) return start(window.NET);
  const sc = document.createElement('script'); sc.src = 'test-phone.js'; sc.onload = () => start(window.PHONE_DEMO(DEMO, { walk, isOpen, mapOf, Q })); document.head.append(sc);
})();
