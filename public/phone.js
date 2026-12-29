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
  let raw = null; // the state as it came, for the map
  let tab = 'act', aim = null, big = false, sel = null, over = null, sure = 0, asked = null, goPlan = {}, waiting = null, was = null; // aim: a move's key or 'order'; sel: the square I may walk to; asked: the last thing I asked for

  // ---------------- drawing helpers ----------------
  const ICON = { talk: 'M4 5h16v11H11l-5 4v-4H4z', back: 'M9 7 4 12l5 5M4 12h10a5 5 0 0 1 5 5v1', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', home: 'M3 11.5 12 4l9 7.5M6 9.5V20h12V9.5M10 20v-6h4v6', sword: 'M9 16 19 6V4h-2L7 14M5 13l6 6M8 16l-4 4', bow: 'M6 4c9 1 13 5 14 14M6 4l14 14M4 20l9-9M4 15v5h5', spark: 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z', heart: 'M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', boot: 'M8 4v9l-3 3v3h14v-2c0-2-3-3-6-4V4z', door: 'M6 21V4h12v17M4 21h16M14 12v1', sheet: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', bag: 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0', end: 'M5 12h13M13 6l6 6-6 6' };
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
    if (window.UI && UI.dragging && el.contains(UI.dragging)) return; // a step is being dragged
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
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (self === id && s && s.fog && (s.hand || together() || stepwise()) && (s.fog[ny] || '')[nx] === '0') continue; // the party keeps to what it has seen
        const n = c + (tileAt(st, nx, ny) === '~' ? 2 : 1);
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
  const battle = () => s.phase === 'battle', up = () => battle() && s.turn === id, stepwise = () => !battle() && s.mode === 'steps', drafts = () => (stepwise() || (battle() && !!s.approve)) && !!act.at && !me.down, mine = () => up() || drafts(), planning = () => battle() && !mine(), rolling = () => battle() && !s.round, together = () => !battle() && s.mode === 'together', out = () => battle() && !!me.out && !me.down, frozen = () => !battle() && s.mode === 'freeze', wish = () => me.intent || { to: null, door: null, say: null, ready: false }, from = () => { const w = together() && wish().to; return w ? { x: w[0], y: w[1] } : me; }; // turn can be null in a fight too: something hidden acts
  const token = (i) => s.tokens.find((t) => t.id === i), nameOf = (i) => (token(i) || {}).name || 'Somebody', moveOf = (key) => cls.actions.find((a) => a.key === key);
  const steps0 = () => (act.plan ? act.plan.steps : []), bare = ({ k, to, via, at, key, target, text }) => (k === 'do' ? { k, key, ...(text ? { text } : {}) } : k === 'move' ? { k, to, ...(via ? { via } : {}) } : k === 'door' ? { k, at } : { k, key, target }); // a step as the server wants it
  const planBusy = () => drafts() && !!act.plan && (act.plan.sent || act.plan.go);
  const spent = (a) => !!a && (a.bonus ? !!(act.held || act).bonus : !!(act.held || act).acted);
  const plan = () => { const q = act.queue || {}; const walks = q.move && !(q.move[0] === me.x && q.move[1] === me.y); return { move: walks ? q.move : null, via: (walks && q.via) || null, use: q.use && !(mine() && spent(moveOf(q.use.key))) ? { key: q.use.key, target: q.use.target || id } : null, bonus: q.bonus && !(mine() && spent(moveOf(q.bonus.key))) ? { key: q.bonus.key, target: q.bonus.target || id } : null }; }, planned = () => { const p = plan(); return battle() && !!(p.move || p.use || p.bonus); };
  const standAt = () => { const p = battle() && plan().move; return p && !badWalk() ? { x: p[0], y: p[1] } : me; }; // targets are counted from where I will be
  const left = (a) => (a.uses == null ? null : (act.uses || {})[a.key] ?? a.uses);
  const speed = () => act.speed ?? cls.speed, steps = () => (together() ? 999 : planning() ? (act.held ? act.held.left : speed()) : act.moveLeft ?? speed());
  function reach() { // squares to light up: the server's own list when I may walk now, my own count for a plan
    if (me.down) return []; if (!planning()) return act.reach || [];
    return [...walk(s, me.x, me.y, steps(), id)].filter(([, v]) => v.c && !v.busy).map(([k]) => k.split(',').map(Number)).filter(([x, y]) => !s.fog || (s.fog[y] || '')[x] !== '0');
  }
  // The way that will be walked: the squares I chose one by one, else the most direct one, the same as the server takes.
  function way(x, y) {
    const here = [me.x, me.y], ends = (v) => v && v.length && v[v.length - 1][0] === x && v[v.length - 1][1] === y, set = ends(trail) ? trail : sel ? null : battle() ? plan().via : together() ? wish().via : null; if (ends(set)) return { path: [here, ...set], cost: set.reduce((n, c) => n + price(...c), 0) };
    const w = walk(s, me.x, me.y, steps(), id), path = S.direct(ground(), here, [x, y], (a, b) => (w.get(a + ',' + b) || {}).c); return { path, cost: (w.get(x + ',' + y) || { c: dist(me, { x, y }) }).c };
  }
  // ---- my own path, square by square ----
  let exact = store.get('tc.path') === 'own', trail = [], began0 = ''; // trail: the squares chosen so far, sel is the last one. began0: where and when it started
  const price = (x, y) => (tileAt(s, x, y) === '~' ? 2 : 1), ground = () => { const foe = new Set(s.tokens.filter((t) => t.side === 'monster' && !t.down).map((t) => t.x + ',' + t.y)); return { open: (x, y) => isOpen(s, x, y), wall: (x, y) => foe.has(x + ',' + y), price }; };
  const canWalk = () => !me.down && !rolling() && !frozen() && !out() && !planBusy() && steps() > 0, stepsLeft = () => steps() - trail.reduce((n, c) => n + price(...c), 0), tip = () => trail[trail.length - 1] || [me.x, me.y];
  const nextTo = () => (canWalk() ? S.around(ground(), tip(), stepsLeft()).filter(([x, y]) => (!s.fog || (s.fog[y] || '')[x] !== '0') && !(x === me.x && y === me.y) && !trail.some((c) => c[0] === x && c[1] === y)) : []);
  const inWay = (x, y) => s.tokens.find((t) => t !== me && t.id !== id && !(t.side === 'monster' && t.down) && t.x === x && t.y === y); // I may pass a friend, not stop there
  function keepTrail() { // after news from the server: what still works of it
    const now = [me.x, me.y, s.phase, s.map, steps0().length].join(); if (now !== began0 || !canWalk()) { if (trail.length) { trail = []; sel = null; } began0 = now; return; }
    if (!trail.length) return; trail = trail.slice(0, S.follow(ground(), [me.x, me.y], trail, steps()).n); sel = trail.length ? tip() : null;
  }
  function tapPath(x, y) {
    if (!canWalk()) return toast('You have no steps left this turn.', true); const i = trail.findIndex((c) => c[0] === x && c[1] === y);
    if (i >= 0 && i === trail.length - 1) return DO.walk(); if (i >= 0) trail = trail.slice(0, i + 1);
    else if (nextTo().some((c) => c[0] === x && c[1] === y)) trail = [...trail, [x, y]];
    else return toast(!nextTo().length ? 'No steps left for more squares.' : `Tap a lit square next to ${trail.length ? 'the end of your path' : 'you'}.`, true);
    sel = tip(); play('tap'); return draw();
  }
  function trailLine() {
    const { cost, path } = way(...sel), who = inWay(...sel), rest = steps() - cost, risk = strikes(path), word = together() ? 'Take this path' : drafts() ? 'Add this path' : planning() ? 'Plan this path' : 'Walk this path';
    return `<div class="line">${who ? `<p class="why">You can pass ${esc(who.name)}, but not stop there.</p>` : btn('walk', `${word}: ${cost}${together() || stepwise() ? '' : ` <span class="nb">(${rest} left)</span>`}${risk.length ? `<small class="risk">${esc(risk.map((t) => t.name).join(' and '))} may strike as you leave</small>` : ''}`, 'gold')}${btn('pathback', icon('back'), 'btn x', '', 'aria-label="Take back the last square"')}${btn('unsel', '✕', 'btn x', '', 'aria-label="Drop this path"')}</div>`;
  }
  const doors = () => { const out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = from().x + dx, y = from().y + dy; if ((dx || dy) && tileAt(s, x, y) === '+' && !(s.hand && ((s.fog || [])[y] || '')[x] === '0')) out.push({ x, y, open: isOpen(s, x, y) }); } return out; };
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
    const p = plan(); if (p.via) { if (S.follow(ground(), [me.x, me.y], p.via, steps()).n < p.via.length) return 'Your path no longer works.'; } else if (p.move && !walk(s, me.x, me.y, steps(), id).has(p.move.join(',')) && mapOf(s)) return 'You can no longer walk there.';
    if (p.move && s.tokens.some((o) => o.id !== id && !(o.side === 'monster' && o.down) && o.x === p.move[0] && o.y === p.move[1])) return 'Somebody is standing there now.'; return '';
  }
  function badUse(u) {
    const a = u && moveOf(u.key), t = u && token(u.target);
    if (!a) return ''; if (left(a) === 0) return `No ${a.name} left.`; if (a.range === 0) return mine() && a.type === 'heal' && me.hp >= me.max ? 'You are not hurt.' : '';
    if (!t) return 'Your target is gone.'; if (t.side === 'monster' && t.down) return `${t.name} is already down.`;
    const at = standAt(), d = t.id === id ? 0 : dist(at, t); return d > a.range ? `${t.name} is too far for ${a.name}.` : d && !clear(at, t) ? `Something is in the way of ${t.name}.` : mine() && a.type === 'heal' && t.hp >= t.max ? `${t.id === id ? 'You are' : t.name + ' is'} not hurt.` : '';
  }

  // ---------------- asking the server ----------------
  const sendSteps = (steps, sent) => ask({ a: 'plan', steps: steps.map(bare), sent: !!sent });
  function ask(o) {
    if (drafts() && ['move', 'use', 'door', 'do'].includes(o.a)) { // the DM sees it first: it becomes a step of the plan
      if (planBusy()) return toast(act.plan.go ? 'Your turn is happening right now.' : 'The DM is looking at your turn. Press Change first.', true); if (steps0().length >= 12) return toast('That is enough for one turn.', true); showSteps = true;
      return ask({ a: 'plan', steps: [...steps0().map(bare), o.a === 'do' ? { k: 'do', key: o.key, ...(o.text ? { text: o.text } : {}) } : o.a === 'move' ? { k: 'move', to: [o.x, o.y], ...(o.via ? { via: o.via } : {}) } : o.a === 'door' ? { k: 'door', at: [o.x, o.y] } : { k: 'use', key: o.key, target: o.target === id ? null : o.target }], sent: false });
    }
    asked = o; if (net.send({ t: 'act', ...o })) return true; return toast('No connection. Try again in a moment.', true); }
  const want = (o) => ask({ a: 'intent', ...wish(), ready: false, ...o }); // together: what I would like to do. A change means I am not ready any more.
  const setPlan = (o) => ask({ a: 'queue', ...plan(), ...o });
  const drop = (o) => net.send({ t: 'act', a: 'queue', ...plan(), ...o }); // doing something by hand replaces that part of the plan
  const SAY = { full: 'That is a lot of badges. Take one off first.', hush: 'Wait a moment. The DM is looking at something.', path: 'That path does not work any more. Choose it again.', frozen: 'The DM holds everybody still for now.', together: 'The party moves together. Pick a square and press Ready.', turn: "It isn't your turn yet.", far: 'That is too far away.', blocked: 'Something is in the way.', used: 'You already used that.', down: 'You are down. Someone has to heal you first.', bad: "That didn't work. Try again.", no: "You can't do that right now.", slow: 'Too fast. Wait a second.' };
  let showSteps = false;
  function refused(c) {
    if (c === 'plan') return toast('Say your whole turn first, then send it to the DM.', true);
    const o = asked || {}; if (o.a === 'intent') return toast(c === 'blocked' ? 'You cannot get there, or a friend goes there already.' : c === 'far' ? 'Go next to the door first.' : SAY[c] || SAY.bad, true);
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
    const via = trail.length ? trail : null; if (via && s.via !== true) return toast('The game server is an older version: press "Restart game" on the computer.', true); if (via && inWay(x, y)) return toast(`You cannot stop on ${inWay(x, y).name}.`, true);
    if (together()) { if (want({ to: [x, y], via, door: null })) sel = null; return draw(); }
    if (planning()) { if (setPlan({ move: [x, y], via })) { big = false; sel = null; } } else { if (plan().move) drop({ move: null, via: null }); if (ask({ a: 'move', x, y, ...(via ? { via } : {}) })) { sel = null; } }
    draw();
  }
  function door(x, y) { if (frozen()) return toast(SAY.frozen, true); if (together()) { const d = wish().door; return want({ door: d && d[0] === x && d[1] === y ? null : [x, y] }); } if (planning()) return toast('Doors have to wait for your turn.', true); ask({ a: 'door', x, y }); }

  // A tap on the map: a target while aiming, else a door next to me, else a square to walk to.
  let shift = 0; // the map has just moved by itself: a tap was meant for another square
  function tapMap(x, y, tid) {
    if (shift > Date.now()) return toast('The map just moved. Tap again.', true);
    if (pinging && pinging !== 'pick') { ask({ a: 'ping', x, y, look: pinging, secs: LOOKS.ping.secs }); pinging = null; return draw(); } pinging = null;
    const t = (tid && token(tid)) || s.tokens.find((o) => o.x === x && o.y === y && !o.down) || s.tokens.find((o) => o.x === x && o.y === y), a = aim && moveOf(aim);
    if (me.down) return toast(SAY.down, true);
    if (a && a.range === 0) aim = null; else if (a) return t && targets(a).some((o) => o.t === t) ? use(aim, t.id) : toast(a.type === 'heal' ? 'Tap a friend to heal.' : 'Tap an enemy.', true);
    if (t && t.side === 'monster' && !t.down) return toast(`${t.name}, ${squares(dist(me, t))} away${t.hurt ? ', ' + healthy(t) : ''}. Pick a move to use on it.`);
    if (tileAt(s, x, y) === '+' && !isOpen(s, x, y)) return dist(from(), { x, y }) === 1 ? door(x, y) : toast('Stand next to the door to open it.', true);
    if (rolling()) return toast('Wait until everyone has rolled.', true);
    if (frozen() || out()) return toast(out() ? 'You are not in this fight.' : SAY.frozen, true);
    if (exact && t === me && trail.length) { sel = null; return draw(); }
    if (t === me) { if (together() && wish().to) { want({ to: null, door: null }); draw(); } return undefined; }
    if (exact) return tapPath(x, y);
    if (sel && sel[0] === x && sel[1] === y) return goTo(x, y);
    if (!reach().some(([a2, b]) => a2 === x && b === y)) return toast(t && !(t.down && t.side === 'monster') ? `${t.name} is standing there.` : !isOpen(s, x, y) ? "You can't walk there." : together() ? 'You cannot get there from what the party has seen.' : battle() && !steps() ? 'You have no steps left this turn.' : `Too far, or no way there. You can walk ${squares(steps())}.`, true);
    play('tap'); if (mine()) { sel = [x, y]; return draw(); } // steps are precious in a fight: a second tap goes
    goTo(x, y);
  }

  // ---------------- the parts of the page ----------------
  const t0 = () => { const t = token(s.turn); return t ? `${t.name}'s turn` : `Round ${s.round || 1}`; };
  function top() {
    const hp = me.hp ?? 0, max = me.max || 1, p = hp / max; let k = '', big = 'Exploring', small = !room || room.dm ? (room && room.dmAway ? 'The DM is away' : 'No turns now') : 'No DM yet';
    if (together()) { big = wish().ready ? 'Ready' : 'What do you do?'; small = readyWords(); } else if (stepwise()) { big = act.deed ? 'Tell the table' : 'What do you do?'; small = act.deed ? 'The DM answers' : planBusy() ? 'The DM is looking' : 'Say it step by step'; } else if (frozen()) small = 'The DM holds everybody still';
    if (battle()) {
      const t = token(s.turn); small = `Round ${s.round || 1}`; if (room && (room.dmAway || !room.dm)) small = room.dm ? 'The DM is away' : 'No DM';
      if (rolling()) { big = 'Battle!'; small = 'Who goes first?'; } else if (up()) { k = 'turn'; big = 'Your turn'; small = drafts() ? (planBusy() ? (act.plan.go ? 'Here you go!' : 'The DM is looking') : 'Say what you do') : act.acted ? 'Action used' : small; } else if (s.next === id) { k = 'soon'; big = "You're next"; small = t ? `After ${t.name}` : 'Get ready'; } else big = t ? `${t.name}'s turn` : "The DM's turn";
    }
    if (out()) { big = 'Not in this fight'; small = t0(); }
    if (me.down) { k = 'down'; big = "You're down"; } if (act.roll) { k = 'turn'; big = 'Roll!'; small = 'Type what your dice show'; } else if (act.offer && !me.down) { k = 'turn'; big = 'Strike?'; small = 'Yes or no'; }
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
  const party = () => s.tokens.filter((t) => t.side === 'hero' && !t.down), readyWords = () => { const l = party(); return `${l.filter((t) => t.intent && t.intent.ready).length} of ${l.length} ready`; };
  let more = false, typed = null; // more: my moves are open under the wish. typed: the player's own words, while they type
  function togetherLine() {
    const w = wish(), cost = w.to && way(...w.to).cost, chip = (d, text, x, v) => `<span class="chip">${btn(d, text, '', v || '')}${btn(x, '✕', '', v || '', 'aria-label="Not this"')}</span>`, wait = party().filter((t) => t !== me && !(t.intent && t.intent.ready)).map((t) => t.name);
    if (w.ready) return `<div class="line"><p><b>${esc([w.to ? `Walk ${cost}${arrow(me, from())}` : 'Stay here', w.door && 'use the door', w.say].filter(Boolean).join(', '))}</b><br><span class="soft">${wait.length ? `Waiting for ${esc(wait.join(' and '))}` : 'Everybody is ready. The DM starts it.'}</span></p>${btn('unready', 'Change')}</div>`;
    const own = esc(typed ?? (S.INTENTS.includes(w.say) ? '' : w.say || ''));
    return `<div class="line">${w.to ? chip('map', `Walk ${cost}${arrow(me, from())}`, 'staywish') : `<p>${$('map').clientHeight > 90 || SIDE.matches ? exact ? 'Tap your path, or stay here.' : 'Tap a square, or stay here.' : 'Stay here, or'}</p>`}${w.to || $('map').clientHeight > 90 || SIDE.matches ? '' : btn('map', 'Pick a square')}${doorButtons()}</div><div class="says">${S.INTENTS.map((t) => btn('say', t, `btn${w.say === t ? ' on' : ''}`, t, `aria-pressed="${w.say === t}"`)).join('')}</div><div class="line"><input id="saying" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="Or say it yourself" aria-label="What you want to do" value="${own}">${btn('ready', 'Ready', 'gold big')}</div>${btn('more', more ? 'Hide my moves' : 'My moves', 'btn more', '', `aria-expanded="${more}"`)}`;
  }
  // My turn as a list of steps. Each can go, or move up; then the whole list goes to the DM.
  if (window.UI) UI.sortable('.steps', (from, to, ol) => {
    if (from == null || planBusy() || !act.plan || act.plan.rev !== +ol.dataset.rev) { if (from != null) toast('Your steps changed. Try again.', true); return draw(); }
    const l = [...steps0()], [x] = l.splice(from, 1); l.splice(to, 0, x); sendSteps(l, false); setTimeout(() => { if (s && me) draw(); }, 1500);
  });
  function stepList() {
    const p = act.plan, l = steps0(), lock = planBusy(), wrong = l.find((x) => x.bad);
    return `<ol class="steps" data-rev="${p.rev}">${l.map((x, i) => { const w = S.stepWords(me, x, nameOf); return `<li class="k-${w.kind}${x.bad ? ' bad' : ''}">${lock || l.length < 2 ? '' : btn('stepgrip', '', 'sgrip', i, `aria-label="Move step ${i + 1}: drag it, or use the arrow keys"`)}<i>${i + 1}</i><span><b>${esc(w.text)}</b>${x.bad ? `<small>${S.stepWhy(x)}</small>` : w.bonus ? '<small>Bonus action</small>' : ''}</span>${lock ? '' : `${btn('stepoff', icon('trash'), 'btn', i, `aria-label="Take out step ${i + 1}"`)}`}</li>`; }).join('')}</ol>
      ${lock ? `<div class="line"><p>${p.go ? '<b>The DM said yes.</b> Here you go!' : up() || stepwise() ? `<b>The DM is looking at ${stepwise() ? 'it' : 'your turn'}.</b>` : '<b>Sent.</b> It waits for your turn.'}</p>${p.go ? '' : btn('unsend', 'Change')}</div>` : `<div class="line">${btn('sendplan', wrong ? `Send anyway<small class="risk">Step ${l.indexOf(wrong) + 1} cannot work</small>` : 'Send to the DM', 'gold')}${btn('trashall', icon('trash'), 'btn x', '', 'aria-label="Take out everything"')}</div>`}`;
  }
  function draftLine() {
    if (sel && !planBusy()) return `<div class="line">${btn('walk', `Add: walk ${way(...sel).cost}${strikes(way(...sel).path).length ? `<small class="risk">${esc(strikes(way(...sel).path).map((t) => t.name).join(' and '))} may strike as you leave</small>` : ''}`, 'gold')}${btn('unsel', '✕', 'btn x', '', 'aria-label="Not there"')}</div>`;
    const why = act.plan && act.plan.why ? `<p class="why">It stopped here: ${(S.STEPBAD[act.plan.why] || 'not possible').toLowerCase()}. Change it and send it again.</p>` : '';
    return steps0().length ? why + stepList() + (planBusy() ? '' : btn('addstep', showSteps ? 'Add another step' : 'Hide my moves', 'btn more')) : lineIn();
  }
  // What I said I do, while the DM thinks about it.
  const deedWords = (q) => S.stepWords(me, { k: 'do', key: q.key, text: q.text }, nameOf).text, deedLine = () => (act.deed && !me.down ? `<p class="deed"><b>${esc(deedWords(act.deed))}</b><br>Tell the table. The DM says what comes of it.</p>` : '');
  function line() { return deedLine() + line0(); }
  function line0() { if (trail.length && sel && canWalk()) return rescue() + trailLine(); return drafts() && !out() ? rescue() + draftLine() : together() && !me.down ? togetherLine() : rescue() + lineIn(); }
  function lineIn() { // one line above the moves: what is planned, or what is still possible
    const p = plan(), a = p.use && moveOf(p.use.key), wrong = planned() && planWrong();
    const walkTo = p.move && `Walk ${way(...p.move).cost}${arrow(me, { x: p.move[0], y: p.move[1] })}`, words = (u) => { const q = u && moveOf(u.key); return q && (q.range === 0 || u.target === id ? q.name : `${q.name} on ${token(u.target) ? nameOf(u.target) : 'nobody'}`); }, hit = words(p.use), extra = words(p.bonus), hurtLine = hurts.length && battle() ? `<p class="hurts">${esc(hurts.slice(-3).join('. '))}.</p>` : '';
    if (sel && mine()) return `<div class="line">${btn('walk', `Walk here: ${squares(way(...sel).cost)} <span class="nb">(${steps() - way(...sel).cost} left after)</span>${strikes(way(...sel).path).length ? `<small class="risk">${esc(strikes(way(...sel).path).map((t) => t.name).join(' and '))} may strike as you leave</small>` : ''}`, 'gold')}${btn('unsel', '✕', 'btn x', '', 'aria-label="Not there"')}</div>`;
    const parts = [!badWalk() && walkTo, !badUse(p.use) && hit, !badUse(p.bonus) && extra].filter(Boolean);
    if (planned() && mine() && parts.length) return `${hurtLine}<div class="line">${btn('go', `Do it: ${esc(parts.join(', then '))}${wrong ? `<small class="risk">Not all of it: ${esc(wrong)}</small>` : ''}`, 'gold')}${btn('unplan', '✕', 'btn x', '', 'aria-label="Drop the plan"')}</div>`; // a plan that no longer works shows its parts, to change or drop one
    if (planned()) return `${hurtLine}<div class="line" role="group" aria-label="Your plan">${walkTo ? `<span class="chip${wrong && !badUse(p.use) && !badUse(p.bonus) ? ' warn' : ''}">${btn('map', esc(walkTo), '', '', 'aria-label="Change where you walk"')}${btn('nomove', '✕', '', '', 'aria-label="Don\'t walk"')}</span>` : ''}${a ? `<span class="chip${badUse(p.use) ? ' warn' : ''}">${btn('aim', esc(hit), '', a.key)}${btn('nouse', '✕', '', '', 'aria-label="Drop this move"')}</span>` : ''}${extra ? `<span class="chip${badUse(p.bonus) ? ' warn' : ''}">${btn('aim', esc(extra), '', p.bonus.key)}${btn('nobonus', '✕', '', '', 'aria-label="Drop the bonus action"')}</span>` : ''}</div>${wrong ? `<p class="why">${esc(wrong)}</p>` : ''}`;
    if (!battle() && !frozen() && doors().length) return `<div class="line end">${doorButtons()}</div>`; // in place of the text, so the map keeps its size while walking
    const cond = (act.conditions || []).map((c) => esc(CONDITION[c] || c)).filter(Boolean).join(', ');
    const say = act.hush ? '<b>You stop.</b> The DM is looking at something.' : drafts() && !out() ? `${up() || stepwise() ? '' : '<b>Plan ahead.</b> '}${exact ? 'Tap the squares of your path one by one, or a move' : 'Tap a square or a move'} to add a step. The DM sees ${stepwise() ? 'it' : 'your whole turn'} before it happens.` : out() ? '<b>You are not in this fight.</b> The DM can bring you in.' : act.held ? `<b>Holding.</b> You act last, with ${[act.held.acted ? '' : 'your action', act.held.left ? plural(act.held.left, 'step') : ''].filter(Boolean).join(' and ')}.` : planning() ? '<b>Plan ahead.</b> Pick a move or a square.' : mine() ? waiting ? '<b>The DM is deciding.</b>' : act.acted ? (steps() || quick() ? `Action used. ${[steps() && `<b>${plural(steps(), 'step')}</b>`, quick() && `<b>${esc(quick().name)}</b>`].filter(Boolean).join(' and ')} left.` : 'All done. End your turn.') : `<b>1 action</b>${quick() ? ', <b>1 bonus action</b>' : ''} and ${steps() ? `<b>${plural(steps(), 'step')}</b>` : 'no steps'} left.` : room && !room.dm ? 'Waiting for a DM. You can look around.' : frozen() ? '<b>Hold still.</b> The DM lets you walk again soon.' : exact ? 'Tap the lit squares one by one. That is your path.' : 'Tap a lit square to walk there.';
    return `<div class="line"><p>${hurts.length && battle() ? `<span class="hurts">${esc(hurts.slice(-3).join('. '))}.</span> ` : ''}${say}${cond ? ` <span class="soft">${cond}</span>` : ''}</p></div>`;
  }
  function moves() {
    const st = steps(), can = !me.down && st > 0 && !frozen(), basic = (a) => (a.type === 'self' || a.type === 'help') && !a.react;
    return `<div class="moves">${cls.actions.filter((a) => !basic(a) && !a.react).map((a) => { const no = whyNot(a), n = left(a); return btn('aim', `<b>${iconOf(a)}${esc(a.name)}</b><small>${n === 0 ? 'None left' : (a.bonus ? 'Bonus action' : reachWord(a)) + (n == null ? '' : `, <span class="nb">${n} ${a.slot ? `slot${n === 1 ? '' : 's'}` : 'left'}</span>`)}</small>`, `move${no || (a.range === 0 && targets(a)[0].why) ? ' off' : targets(a).some((x) => !x.why) && battle() && !(a.type === 'heal' && a.range === 0 && me.hp >= me.max) ? ' can' : ''}`, a.key); }).join('')}${btn('map', `<b>${icon('boot')}Walk</b><small>${frozen() ? 'Not now' : together() ? 'Pick a square' : !can ? 'No steps left' : stepwise() ? 'Anywhere you have seen' : mine() ? `${st} of ${squares(speed())} left` : battle() ? 'Up to ' + squares(st) : `${st} at a time, no limit`}</small>`, `move${!can ? ' off' : battle() ? ' can' : ''}`)}${btn('aim', `<b>${icon('talk')}Say what you do</b><small>${battle() && mine() && act.acted ? 'Talking is free' : 'Search, talk, help'}</small>`, `move${act.deed ? ' off' : ''}`, 'deed')}</div>${battle() || cls.actions.some((a) => a.key === 'hide') ? `<div class="trio">${cls.actions.filter((a) => basic(a) && (battle() || a.key === 'hide')).map((a) => btn('aim', esc(a.name), `btn${whyNot(a) ? ' off' : ''}`, a.key)).join('')}</div>` : ''}`;
  }
  const doorButtons = () => doors().map((d) => btn('door', `${icon('door')}${d.open ? 'Close' : 'Open'} door${arrow(from(), d)}`, `btn${planning() || frozen() ? ' off' : ''}${together() && wish().door && wish().door[0] === d.x && wish().door[1] === d.y ? ' on' : ''}`, d.x + ',' + d.y)).join('');
  const turnButtons = () => (up() && !steps0().length ? (act.canHold && !waiting ? btn('hold', holdSure ? 'Act last instead?' : 'Hold', 'btn', '', 'aria-label="Hold: do the rest at the bottom of the list"') : '') + btn('end', sure ? 'End without acting?' : `${icon('end')}End turn`, act.acted && !steps() ? 'gold' : 'btn') : '');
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
    const pick = self ? btn('use', planning() ? 'Plan it' : `${drafts() ? 'Add' : 'Use'} ${esc(a.name)}`, `gold big${no ? ' off' : ''}`, id) : list.length ? `<div class="aims">${list.map(({ t, d, why }) => btn('use', `${face(t.kind, 34, t.color)}<span><b>${esc(t.id === id ? 'You' : t.name)}</b><small>${t.id === id ? '' : squares(d) + arrow(standAt(), t)}${healthy(t) ? (t.id === id ? '' : ', ') + healthy(t) : ''}${(t.tags || []).includes('slow') && t.side === 'monster' ? ', slowed' : ''}${also(a, t)}${odds(a, t)}</small></span>`, `aim${why || no ? ' far' : ''}`, t.id)).join('')}</div>` : `<p>${a.type === 'heal' ? 'Nobody to heal.' : 'No enemies in sight.'}</p>`, rest = more ? `<p class="soft">${[far && `${far} too far away`, block && `${block} behind something`].filter(Boolean).join(', ')}.</p>` : '';
    return `<div class="act"><div class="head"><h2>${planning() ? 'Plan: ' : ''}${esc(a.name)}</h2>${self || !list.length ? '' : btn('map', 'On the map', 'btn tomap')}${btn('back', 'Back')}</div><p>${esc(a.text)}</p><p class="facts">${esc(facts)}</p>${no ? `<p class="why">${esc(no)}</p>` : ''}${pick}${self ? '' : rest}</div>`;
  }
  // ---- real dice, and the strike at somebody who walks away ----
  const SHAPE = { 4: '50,8 95,88 5,88', 6: '12,12 88,12 88,88 12,88', 8: '50,3 94,50 50,97 6,50', 10: '50,3 95,42 95,60 50,97 5,60 5,42', 12: '50,3 95,36 78,92 22,92 5,36', 20: '50,3 92,26 92,74 50,97 8,74 8,26' };
  const dieIcon = (n) => `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="${SHAPE[n] || SHAPE[20]}"/><text x="50" y="${n === 4 ? 76 : 63}" text-anchor="middle">${n}</text></svg>`;
  function dicePanel() {
    const r = act.roll, a = cls.actions.find((x) => x.name === r.label), who = r.target ? nameOf(r.target) : '', d20 = r.need.filter((n) => n === 20).length, rest = r.need.filter((n) => n !== 20), names = Object.entries(rest.reduce((o, n) => ({ ...o, [n]: (o[n] || 0) + 1 }), {})).map(([n, c]) => `${c}d${n}`).join(' + ');
    const boxes = (is20) => `<div class="faces">${r.need.map((n, i) => ((n === 20) === is20 ? `<label>${dieIcon(n)}<input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" enterkeyhint="${i === r.need.length - 1 ? 'done' : 'next'}" data-die="${n}" aria-label="What your d${n} shows, 1 to ${n}"></label>` : '')).join('')}</div>`;
    const first = d20 ? `<section data-sum="hit"><h3>${r.kind === 'attack' ? 'To hit' : esc(r.label)}: ${d20}d20</h3><p>Take the die with 20 sides. ${d20 > 1 ? `Roll it twice: ${r.adv ? 'you have advantage, so the higher one counts' : 'you have disadvantage, so the lower one counts'}${r.why ? ` (${esc(r.why)})` : ''}. ` : ''}${r.mod ? `The game ${r.mod > 0 ? 'adds' : 'takes off'} ${Math.abs(r.mod)}.` : ''}</p>${boxes(true)}<output></output></section>` : '';
    const second = rest.length ? `<section data-sum="more"><h3>${r.kind === 'heal' ? 'Healing' : r.crit ? 'More damage' : d20 ? 'Damage, if it hits' : 'Damage'}: ${names}</h3><p>${rest.length > 1 ? 'Type each die in its own box.' : `Take the die with ${rest[0]} sides.`} ${r.sneak && !r.crit ? 'Your Sneak Attack dice are in here. ' : ''}${r.plus && !r.crit ? `The game adds ${r.plus}.` : ''}</p>${boxes(false)}<output></output></section>` : '';
    return `<div class="act real"><h2>${r.crit ? 'A natural 20! Roll the damage dice again' : r.opp ? 'Strike! Roll your dice' : 'Roll your dice'}</h2>${r.kind === 'init' ? '<p>The highest total goes first.</p>' : r.kind === 'check' ? '' : `<p><b>${esc(r.label)}</b>${who ? ` ${a && a.type === 'heal' ? 'on' : 'at'} <b>${esc(who)}</b>` : ''}</p>`}${first}${second}${btn('typed', 'That is what I rolled', 'gold big', r.n)}<div class="trio">${btn('autoroll', 'Roll for me', 'btn', r.n)}${r.fixed || r.kind === 'init' ? '' : btn('noroll', 'Cancel', 'btn', r.n)}</div></div>`;
  }
  const typedDice = () => [...document.querySelectorAll('.real input')].map((i) => ({ i, n: +i.dataset.die, v: /^\d+$/.test(i.value.trim()) ? +i.value : null })), goodDie = (x) => x.v !== null && x.v >= 1 && x.v <= x.n;
  function sums() { // the arithmetic, so everybody can follow it
    const r = act && act.roll; if (!r) return; for (const el of document.querySelectorAll('.real section')) {
      const l = typedDice().filter((x) => el.contains(x.i)), hit = el.dataset.sum === 'hit', out = el.querySelector('output'); for (const x of l) x.i.classList.toggle('wrong', x.i.value !== '' && !goodDie(x)); if (!l.every(goodDie)) { const w = l.find((x) => x.i.value !== '' && !goodDie(x)); out.textContent = w ? `A d${w.n} shows 1 to ${w.n}.` : ''; continue; }
      const v = l.map((x) => x.v), n = hit ? (v.length > 1 ? Math[r.adv ? 'max' : 'min'](...v) : v[0]) : v.reduce((a, b) => a + b, 0), plus = hit ? r.mod : r.crit ? 0 : r.plus, left = !hit && v.length > 1 ? v.join(' + ') : n; out.textContent = plus || (!hit && v.length > 1) ? `${left}${plus ? ` ${plus < 0 ? '−' : '+'} ${Math.abs(plus)}` : ''} = ${n + plus}` : `${n}`; if (hit && n === 20 && r.kind === 'attack') out.textContent += ', a natural 20!';
    }
  }
  function offerPanel() {
    const o = act.offer, a = cls.actions.find((x) => x.key === o.key), n = esc(nameOf(o.id));
    return `<div class="act"><h2>${n} walks away from you!</h2><p>Do you want to make an opportunity attack?</p><p class="facts">${esc(a.name)}: d20${sign(a.hit)} to hit, ${a.dmg} ${esc(a.dmgType || '')} damage</p>${btn('strike', act.own ? 'Yes, I roll' : 'Yes, strike!', 'gold big', o.n)}${btn('letgo', 'No, let it go', 'btn', o.n)}<p class="soft">This is your reaction. You have one, and it comes back when your next turn starts.</p></div>`;
  }
  const DICE = [['', 'The game rolls'], ['1', 'My own dice']];
  const dicePick = (d) => `<div class="ui-pair" role="radiogroup" aria-label="Dice">${DICE.map(([v, w]) => `<button type="button" class="btn" role="radio" aria-checked="${!!act.own === !!v}" ${d}="${d === 'data-do' ? 'owndice' : v}" data-v="${v}">${w}</button>`).join('')}</div><p>${act.own ? 'You roll real dice. The game says which ones and does the adding.' : 'The game rolls for you.'}</p>`;
  // The gear: how my hero looks, my miniature, my dice, and the size of everything.
  let looking = false;
  if (window.UI) {
    const mine2 = () => !!(id && s && me && act);
    UI.extra = () => (!mine2() ? '' : `${window.LOOKS && me.ring ? `<button type="button" class="ui-wide" data-extra="looks">${LOOKS.ringPic(me.ring, me.color)}<span>Ring and badges<small>How everybody sees you on the map</small></span></button>` : ''}<button type="button" class="ui-wide" data-extra="mini" aria-pressed="${!!me.mini}"><span>${me.mini ? 'I have a miniature' : 'I have no miniature'}<small>${me.mini ? 'The TV shows only your ring' : 'The TV draws your hero'}. Tap to change</small></span></button>${typeof act.own === 'boolean' ? `<h3>Dice</h3><p>For attacks, damage, healing and checks.</p>${dicePick('data-extra')}` : ''}`);
    UI.onExtra = (v) => { if (v === 'looks' || v === 'back') { looking = v === 'looks'; $('uidlg').scrollTop = 0; UI.repaint(); $('uidlg').scrollTop = 0; } else if (v === 'mini') ask({ a: 'mini', on: !me.mini }); else DO.owndice(v); };
    UI.sub = () => (looking && mine2() && window.LOOKS && me.ring ? { title: 'Ring and badges', html: lookHtml() } : null); UI.onDo = (b) => { if (['ring', 'badge'].includes(b.dataset.do)) DO[b.dataset.do](b.dataset.v); }; UI.closed = () => { looking = false; };
  }
  // ---- point at a place on the map ----
  let pinging = null; // 'pick', or the kind that the next tap on the map places
  const pingPanel = () => (pinging === 'pick' ? `<div class="act"><div class="head"><h2>Ping</h2>${btn('ping', 'Back')}</div>${LOOKS.pings()}<p>Pick one, then tap the place. Everybody sees it.</p></div>` : `<div class="act"><div class="head"><h2>${S.PINGS[pinging][0]}</h2>${btn('ping', 'Cancel')}</div><p>Tap the place on the map.</p></div>`);
  function actTab() {
    if (pinging) return pingPanel();
    if (act.roll) return dicePanel(); if (act.offer && !me.down) return offerPanel(); if (act.rest && !me.down) return restPanel();
    if (act.ask && !me.down && !guard && !rolling()) { const w = act.ask.skill || S.ABILITIES[act.ask.stat], m2 = act.ask.skill ? S.skill(cls, w) : S.MOD(cls.abilities[act.ask.stat]); return `<div class="act"><h2>The DM asks: ${esc(w)}</h2><p>You add ${sign(m2)}${act.ask.skill && cls.skills.includes(w) ? ': you are good at this' : ''}.${act.ask.on ? ` You have ${act.ask.on === 'adv' ? 'advantage: two dice, the higher counts' : 'disadvantage: two dice, the lower counts'}.` : ''}</p>${btn(act.ask.skill ? 'skill' : 'stat', `Roll ${esc(w)}`, 'gold big', act.ask.skill || act.ask.stat)}</div>`; }
    if (guard && !me.down) return `<div class="act"><h2>Cast Shield?</h2><p>${esc(guard.text)}</p><p>${guard.saves ? '+5 armor would stop it.' : '+5 armor is not enough for this one, but it lasts until your next turn.'} It costs a spell slot (${left(cls.actions.find((x) => x.react))} left).</p>${guard.saves ? btn('shield', 'Shield!', 'gold big') + btn('noshield', 'Take the hit') : btn('noshield', 'Take the hit', 'gold big') + btn('shield', 'Shield anyway')}</div>`;
    if (me.down) {
      const v = me.saves || { ok: 0, bad: 0 }, pips = (n, k, w) => `<p class="pips ${k}"><b>${w}</b>${[1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}<span class="sr">${n} of 3</span></p>`;
      if (is(me, 'dead')) return `<div class="act"><h2>${esc(me.name)} has died</h2><p>Three failed death saves. The DM decides what happens now: a miracle, or a new hero.</p></div>`;
      if (is(me, 'stable') || !battle()) return `<div class="act"><h2>You're out, but safe</h2>${fellBy ? `<p class="soft">${esc(fellBy)}.</p>` : ''}<p>You are stable: no more death saves. Any healing brings you back.</p>${battle() ? act.cheered ? '<p class="soft">They heard you. Again next round.</p>' : `<h3>Call out to your friends</h3>${S.CHEERS.map((c, i) => btn('cheer', c, 'btn', i)).join('')}` : ''}</div>`;
      return `<div class="act"><h2>${mine() ? 'Death save!' : "You're dying"}</h2>${fellBy ? `<p class="soft">${esc(fellBy)}.</p>` : ''}${pips(v.ok, 'good', 'Hanging on')}${pips(v.bad, 'poor', 'Slipping away')}${mine() ? btn('save', 'Roll the death save', 'gold big') : ''}<p class="soft">${mine() ? '10 or more is good. Three good ones and you live. A 20 gets you up at once.' : 'You roll a death save on your turn. A friend can heal you, or give first aid with Help.'}</p></div>`;
    }
    if (rolling()) { const w = (s.need || []).map(nameOf); return `<div class="act"><h2>Turn order</h2>${orderList()}<p class="soft">${w.length ? `Still to roll: ${esc(w.join(', '))}` : 'Starting…'}</p></div>`; }
    if (aim === 'order' && battle()) return `<div class="act"><div class="head"><h2>Turn order</h2>${btn('back', 'Back')}</div>${orderList()}</div>`;
    if (aim === 'deed') return deedPanel();
    const a = aim && moveOf(aim); if (big && !SIDE.matches) return `<div class="act">${a ? `<div class="line"><p>Tap ${a.type === 'heal' ? 'a friend' : 'an enemy'} for <b>${esc(a.name)}</b>.</p></div>` : line()}${`<div class="end">${a || !battle() ? '' : doorButtons()}${btn('small', a ? 'Back to the list' : mine() ? 'Moves' : 'Your moves')}${a ? '' : turnButtons()}</div>`}</div>`;
    return a ? aimPanel(a) : `<div class="act fill"><div>${line()}</div>${out() || planBusy() || (drafts() && steps0().length && showSteps) || (together() && !wish().ready && !more) ? '' : moves()}${out() ? '' : ends()}</div>`;
  }
  // Anything a hero can think of: one of the actions by the book, in my own words.
  let deedKey = 'search', deedText = '';
  function deedPanel() {
    const q = S.DEEDS.find((x) => x.key === deedKey), used = battle() && !q.free && (mine() ? act.acted : !up()), no = act.deed ? 'First the DM answers what you said before.' : used ? (mine() ? 'You already used your action this turn.' : 'That has to wait for your turn. You can still talk.') : '';
    return `<div class="act"><div class="head"><h2>Say what you do</h2>${btn('back', 'Back')}</div><div class="deeds" role="radiogroup" aria-label="What kind of thing">${S.DEEDS.map((x) => btn('deedkey', esc(x.name), 'btn', x.key, `role="radio" aria-checked="${x.key === deedKey}"`)).join('')}</div><p>${esc(q.hint)}.${battle() && !q.free ? ' It takes your action.' : ''}</p>
      <input id="deedtext" maxlength="100" autocomplete="off" enterkeyhint="done" aria-label="In your own words" placeholder="${esc({ search: 'I search these two chests', study: 'I read the signs on the wall', influence: 'I ask the guard to let us in', utilize: 'I pick the lock', assist: 'I help the wizard, and check for traps', ready: 'When it opens the door, I shoot', other: 'I push the table over', say: 'Who goes there?' }[q.key])}" value="${esc(deedText)}">${no ? `<p class="why">${esc(no)}</p>` : ''}${btn('dodeed', drafts() ? 'Add this step' : 'Tell the DM', `gold big${no ? ' off' : ''}`)}</div>`;
  }
  function restPanel() {
    const r = act.rest, die = act.hd > 0 && me.hp < me.max; return `<div class="act"><h2>A short rest</h2><p>You have ${me.hp} of ${me.max} hit points.</p>${die ? btn('hitdie', `Spend your Hit Die: d${r.die}${r.con ? sign(r.con) : ''}`, 'gold big') + '<p class="soft">You get that many hit points back. You have one Hit Die, and a long rest brings it back.</p>' : ''}${r.arcane ? btn('arcane', 'Arcane Recovery: one spell slot back', 'gold big') + '<p class="soft">Once a day.</p>' : ''}${btn('rested', 'No, I am done resting')}</div>`;
  }
  function lookHtml() { const auto = (me.badges || []).filter(([k]) => !(me.put || []).includes(k)); return `<p>Everybody sees these on the map. Tap a badge again to take it off.</p>${auto.length ? `<p>The game shows by itself: ${esc(auto.map(([k]) => BADGES.LIST[k].name).join(', '))}.</p>` : ''}${LOOKS.html({ ring: me.ring, color: me.color, on: LOOKS.level(me) })}`; }
  // ---- the character sheet: laid out like the paper one. Numbers can be tapped to roll, attacks to use them ----
  const BASICS = ['dodge', 'dash', 'disengage', 'help'], dots = (n, max, w) => `<span class="dots" role="img" aria-label="${n} of ${max} ${w}">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  const inBag = (b) => { const a = moveOf(b.name.toLowerCase()), n = a && a.uses != null ? left(a) : b.n; return n === b.n ? (n > 1 ? n : '') : `${n} of ${b.n} left`; };
  function sheetTab() {
    const hd = S.HITDIE[me.kind], good = S.SAVES[me.kind], sv = me.saves || { ok: 0, bad: 0 }, blue = (k, n = 0) => `<i class="dot2${k ? ' on' : ''}${n > 1 ? ' two' : ''}" aria-hidden="true"></i>`, row = (d, k, n, w, has, sub = '') => btn(d, `${blue(has, has === 2 ? 2 : 1)}<b>${sign(n)}</b><span>${esc(w)}${sub ? ` <small>${sub}</small>` : ''}</span>`, 'srow', k, `aria-label="Roll ${esc(w)}${d === 'saveroll' ? ' save' : ''}, ${sign(n)}"`);
    const hits = cls.actions.filter((a) => a.range > 0 && !BASICS.includes(a.key)), arms = hits.filter((a) => a.type === 'melee' || a.type === 'ranged'), spells = cls.actions.filter((a) => a.type === 'spell' || (a.slot && !arms.includes(a))), slots = spells.find((a) => a.slot), others = cls.actions.filter((a) => !BASICS.includes(a.key) && !arms.includes(a) && !spells.includes(a));
    const line = (a) => btn('sheetact', `<span>${esc(a.name)}${a.bonus ? ' <small>bonus action</small>' : a.react ? ' <small>reaction</small>' : ''}${a.uses != null && !a.slot ? ` <small>${left(a)} left</small>` : ''}</span><b>${a.hit != null ? sign(a.hit) : a.save ? `${a.save.stat.toUpperCase()} ${a.save.dc}` : '–'}</b><span>${a.dmg ? esc(a.dmg) : a.react ? '+5 armor' : '–'}${a.type === 'heal' ? ' <small>healing</small>' : a.dmgType ? ` <small>${esc(a.dmgType)}</small>` : ''}</span>`, 'arow', a.key), table = (l, w) => `<div class="ahead" aria-hidden="true"><span>Name</span><span>${w}</span><span>Damage</span></div>${l.map(line).join('')}`;
    const state = [...new Set([...(act.conditions || []).map((c) => CONDITION[c] || c), ...(window.BADGES ? (me.badges || []).map(([k, n]) => BADGES.LIST[k] && BADGES.LIST[k].name + (k === 'exhausted' && n ? ` ${n}` : '')) : [])])].filter(Boolean);
    return `<div class="paper"><header>${face(me.kind, 62, me.color)}<div class="sname"><b>${esc(me.name)}</b><small>Character name</small></div><dl><div><dd>${esc(cls.name)} 1</dd><dt>Class and level</dt></div><div><dd>${esc(cls.role)}</dd><dt>In the party</dt></div></dl></header>
      <section class="trow"><div class="shield"><b>${cls.ac}</b><small>Armor class</small></div>${btn('stat', `<b>${sign(S.MOD(cls.abilities.dex))}</b><small>Initiative</small>`, 'sbox', 'dex', 'aria-label="Initiative: roll Dexterity"')}<div class="sbox"><b>${speed() * S.FEET}<em> ft</em></b><small>Speed</small></div></section>
      <section class="trow hprow"><div class="sbox hpbox"><small>Hit point maximum ${me.max}</small><b>${me.hp}</b><i class="life" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, me.hp / me.max * 100))}%"></i></i><small>Current hit points</small></div><div class="sbox"><b>${Number.isInteger(act.hd) ? act.hd : 1}d${hd}</b><small>Hit Dice</small></div><div class="sbox death"><span>Good ${dots(sv.ok, 3, 'good death saves')}</span><span>Bad ${dots(sv.bad, 3, 'bad death saves')}</span><small>Death saves</small></div></section>
      <p class="tip">Tap a number to roll it.</p>
      <div class="cols"><section class="abils">${Object.entries(S.ABILITIES).map(([k, n]) => btn('stat', `<small>${n}</small><b>${sign(S.MOD(cls.abilities[k]))}</b><em>${cls.abilities[k]}</em>`, 'abil', k, `aria-label="Roll ${n}, ${sign(S.MOD(cls.abilities[k]))}"`)).join('')}<div class="abil plain"><small>Passive Perception</small><b>${10 + S.skill(cls, 'Perception')}</b></div></section>
      <div><div class="prof"><b>+${S.PROF}</b><span>Proficiency bonus</span></div><section class="block"><h3>Saving throws</h3>${Object.entries(S.ABILITIES).map(([k, n]) => row('saveroll', k, S.save(me.kind, k), n, good.includes(k))).join('')}</section>
      <section class="block"><h3>Skills</h3>${Object.keys(S.SKILLS).sort().map((k) => row('skill', k, S.skill(cls, k), k, (cls.expert || []).includes(k) ? 2 : cls.skills.includes(k), S.SKILLS[k])).join('')}</section></div></div>
      ${state.length ? `<section class="block"><h3>Conditions</h3><p>${esc(state.join(', '))}</p></section>` : ''}<section class="block"><h3>Attacks</h3>${table(arms, 'Bonus')}</section>
      ${spells.length ? `<section class="block"><h3>Spells${slots ? `<span>Level 1 slots ${dots(left(slots), slots.uses, 'spell slots left')}</span>` : ''}</h3>${table(spells, 'Bonus or save')}</section>` : ''}
      <section class="block"><h3>Features</h3>${S.FEATURES[me.kind].map(([n, t]) => `<p><b>${esc(n)}.</b> ${esc(t)}</p>`).join('')}${others.map((a) => btn('sheetact', `<span>${esc(a.name)}</span><small>${a.bonus ? 'bonus action' : ''}${a.uses != null ? `, ${left(a)} left` : ''}</small>`, 'arow use2', a.key)).join('')}</section>
      <section class="block"><h3>Equipment</h3><ul class="gear2">${cls.bag.map((b) => `<li>${esc(b.name)}${inBag(b) ? ` <b>${inBag(b)}</b>` : ''}</li>`).join('')}</ul></section>
      <section class="block"><h3>Dice</h3><div class="dice">${[4, 6, 8, 10, 12, 20].map((n) => btn('dice', 'd' + n, 'die2', '1d' + n)).join('')}</div></section>
      <section class="block"><h3>The party</h3><ul class="gear2 party">${s.tokens.filter((t) => t.side === 'hero').map((t) => `<li>${face(t.kind, 32, t.color)}<span>${esc(t.name)}${t.id === id ? ' (you)' : ''}${awayHero(t.id) ? ', away' : ''}</span>${esc(healthy(t))}</li>`).join('')}</ul></section></div>`;
  }
  const bagTab = () => `<h2>Your bag</h2>${cls.bag.map((b) => `<div class="bagrow"><span>${esc(b.name)}</span><b>${inBag(b)}</b></div>`).join('')}`;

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
    const k = over || (s && me && !me.down && (s.need || []).includes(id) && !(act && act.roll) ? 'init' : null), el = $('over'); el.hidden = !k; el.className = k === 'init' || k === 'leave' || k === 'home' ? 'under' : ''; $('game').inert = !!k;
    if (k) { const [h, b] = OVER[k](); put(el, `<h2>${h}</h2>${b}`); } else put(el, '');
  }
  function draw() {
    if (!sel) trail = []; drawOver(); const on = !!(id && s && me); $('game').hidden = !on; if (id) { closeSplash(); $('join').hidden = true; $('load').hidden = on; } if (!on) return;
    $('game').className = `on-${tab}${battle() ? ' battle' : ''}${big || pinging || me.down || (drafts() && steps0().length && !aim && (showSteps || planBusy())) ? ' wide' : ''}`;
    const field = document.activeElement && ['saying', 'deedtext'].includes(document.activeElement.id) ? document.activeElement.id : 'saying', pen = document.activeElement && document.activeElement.id === field ? document.activeElement.selectionStart : null; if (!together()) typed = null;
    const pb = $('path'); pb.setAttribute('aria-pressed', exact); $('ping').setAttribute('aria-pressed', !!pinging); $('pathword').textContent = exact ? 'My path' : 'Auto path'; top(); strip(); put($('right'), tab === 'act' ? actTab() : tab === 'sheet' ? sheetTab() : bagTab());
    put($('tabs'), [['sheet', 'Sheet', 'sheet'], ['act', 'Act', 'sword'], ['bag', 'Bag', 'bag']].map(([k, n, i]) => btn('tab', icon(i) + n, '', k, tab === k ? 'aria-current="page"' : '')).join('') + btn('home', icon('home') + 'Home')); if (pen !== null) { const i = $(field); if (i && document.activeElement !== i) { i.focus({ preventScroll: true }); i.setSelectionRange(pen, pen); } } board();
  }

  // ---------------- the board (map.js) ----------------
  let B = null, noBoard = false;
  function board(fresh) {
    if (noBoard || !$('map').clientHeight) return;
    if (!B) { B = safe(() => part.board().create($('board'), { mode: 'hero', me: id, onTap: (x, y, t) => { if (s && me) tapMap(x, y, t); } })); if (!B) { noBoard = true; $('nomap').hidden = false; return; } fresh = true; }
    if (fresh) { safe(() => B.state(raw)); safe(() => B.focus(id)); }
    const a = aim && moveOf(aim), p = battle() ? plan().move : together() ? wish().to : null, to = sel || p, l = drafts() ? steps0() : [];
    safe(() => B.steps(l.map((x) => { const t = x.k === 'use' && x.target && token(x.target), [a1, b1] = x.k === 'move' ? x.to : x.k === 'door' ? x.at : t ? [t.x, t.y] : x.from || [me.x, me.y]; return { x: a1, y: b1, kind: S.stepWords(me, x, nameOf).kind, bad: x.bad }; })));
    safe(() => B.reach(a && a.key === 'hide' && !act.unseen && !is(me, 'hid') ? act.hideAt || [] : a || me.down || rolling() || out() || planBusy() ? null : exact ? nextTo() : reach())); safe(() => B.path([...l.flatMap((x) => x.path || []), ...(to ? way(...to).path : [])])); safe(() => B.mark(a ? targets(a).filter((x) => !x.why).map((x) => x.t.id) : null));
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
    const k = !s || !me || (me.down && !(mine() && is(me, 'dying'))) || !battle() ? null : up() ? 'turn' : s.next === id && !rolling() ? 'soon' : null, now = Date.now();
    if (k && (k !== was || again) && now - (told[k] || 0) > (again ? 3000 : 0)) {
      told[k] = now; play(k); follow(60); if (k === 'turn') setTimeout(() => safe(() => { if (!sel && !aim && mine()) B.frame([id, ...s.tokens.filter((t) => t.side === 'monster' && !t.down && dist(t, me) <= 8).map((t) => t.id)]); }), 120); shift = now + 500; if (navigator.vibrate) safe(() => navigator.vibrate(k === 'turn' ? [220, 90, 220] : 120)); const el = $('top'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
      if (k === 'turn' && !again) { showSteps = false; if (!trail.length) sel = null; big = false; aim = null; if (began) { tab = 'act'; still = Date.now() + 450; } }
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
    if (e.e === 'turn' && up() && e.id !== id) hurts = [];
    if (B) safe(() => B.event(e));
    if (e.e === 'move' && e.id === id) follow(Math.min(1700, 170 * (e.path || []).length) + 80); if (e.e === 'undo') follow(300);
    if (e.e === 'roll' && e.target === id && e.dmg != null && e.by !== id) { const a = cls && cls.actions.find((x) => x.react); guard = a && e.ok && !e.crit && e.d20 != null && !/save/.test(e.label || '') && left(a) > 0 && act.canReact ? { n: e.n, text: `${e.name} would hit you: ${e.total} against armor ${act.ac + (e.cover ? 2 : 0)}, for ${e.dmg}.`, saves: e.total < act.ac + 5 + (e.cover ? 2 : 0) } : null; if (guard) { play('soon'); if (navigator.vibrate) safe(() => navigator.vibrate(150)); draw(); } }
    if (e.e === 'roll' && e.opp && e.target === id) toast(`${s ? nameOf(e.by) : 'Somebody'} strikes as you walk away: ${e.total} against armor ${act.ac ?? cls.ac}.`, false, 5000);
    if (e.e === 'settled' && waiting && e.n === waitN) { waiting = null; clearInterval(spinT); card('–', 'Decided', 'They slipped out of sight, so you cannot see how it ended.', 4000); }
    if (e.e === 'heal' && e.target === id) hurts = []; if (e.e === 'down' && e.id === id) fellBy = hurts[hurts.length - 1] || '';
    if (e.e === 'answer' && e.id === id) setTimeout(() => card(e.total, e.ok ? 'Success!' : 'Not this time', `${e.what}: ${e.ok ? 'it works. Listen to the DM.' : 'nothing comes of it.'}`, 6000), 1200);
    if (e.e === 'mode') { typed = null; toast({ free: 'Walk around as you like.', steps: 'Say what you do, step by step. The DM lets it happen.', together: 'The party moves together. Say what you do, then press Ready.', freeze: SAY.frozen }[e.mode] || '', false, 4500); }
    if (e.e === 'step') { typed = null; more = false; if (e.stop) setTimeout(() => toast('Everybody stops! Something is there.', false, 4500), Math.min(1700, 170 * e.n)); }
    if (e.e === 'hush' && e.id === id) { play('soon'); sel = null; trail = []; toast(SAY.hush, false, 5000); } if (e.e === 'trap') toast(`${e.id === id ? 'You set off' : `${(token(e.id) || { name: 'Somebody' }).name} sets off`} a trap: ${e.name}!${e.dmg ? ` ${e.dmg} damage.` : ''}`, e.id === id, 6000); if (e.e === 'found') toast(`You can see something now: ${e.name}`, false, 5000);
    if (e.e === 'plan' && e.id === id && e.what !== 'done') { const w = { go: 'The DM said yes!', cut: 'The DM took out a step.', no: 'The DM said no to this turn. Try something else.', stop: 'One step did not work. Look at your plan.', seen: 'Somebody new comes into view! Look at your plan again.' }[e.what]; if (w) toast(w, false, 4500); if (e.what !== 'go' && e.what !== 'step') { play('soon'); tab = 'act'; aim = null; sel = null; showSteps = e.what !== 'no'; } }
    if (e.e === 'deed' && e.id !== id) toast(`${e.name}: ${deedWords(e)}`, false, 6000); if (e.e === 'deeddone' && e.id === id && !e.ok) toast('The DM says that does not happen.', false, 5000);
    if (e.e === 'rest') { tab = 'act'; aim = null; sel = null; toast(e.kind === 'long' ? 'A long rest: 8 hours later you feel new again.' : 'A short rest: one hour to catch your breath.', false, 6000); } if (e.e === 'travel') { sel = null; trail = []; aim = null; toast(`You are now in ${e.name}.`, false, 5000); } if (e.e === 'rested') toast('The rest is over.', false, 4000);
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
    else if (e.e === 'hit' && e.target === id && hurts.push(e.by && s ? `${nameOf(e.by)} hit you for ${e.dmg}` : e.trap ? `${e.trap}: you lost ${e.dmg} HP` : `You lost ${e.dmg} HP`) && !e.trap) toast(e.by && s ? `${nameOf(e.by)} hits you: ${e.dmg} damage.` : `The DM takes ${e.dmg} HP from you.`);
    else if (e.e === 'miss' && e.target === id) toast(`${e.by && s ? nameOf(e.by) : 'Something'} misses you.`);
    else if (e.e === 'heal' && waiting && e.target === id) toast(`${e.label || 'Healed'}: you get ${e.n} HP back.`, false, 5000);
    else if (e.e === 'heal' && (e.target === id || e.by === id)) card('+' + e.n, 'Healed', e.target === id ? `You get ${e.n} HP back.` : `${s ? nameOf(e.target) : 'Your friend'} gets ${e.n} HP back.`, 3500);
    else if (e.e === 'gone' && e.id === waiting) { waiting = null; uncard(); } else if (e.e === 'undo') { waiting = null; sel = null; uncard(); toast('The DM took back the last step.'); } else if (e.e === 'turn') { waiting = null; if (!trail.length) sel = null; sure = 0; } else if (e.e === 'battle') { still = Date.now() + 700; hurts = []; aim = null; sel = null; big = false; tab = 'act'; } else if (e.e === 'peace') { aim = null; sel = null; waiting = null; toast(e.why === 'won' ? 'You won the fight!' : e.why === 'lost' ? 'The heroes have fallen. The DM tells what happens next.' : e.why === 'flee' ? `${(e.fled || []).join(', ') || 'The enemies'} ran away. The fight is over!` : 'The fight is over.', false, 6000); }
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
    ping() { pinging = pinging ? null : 'pick'; tab = 'act'; aim = null; $('right').scrollTop = 0; }, pinglook(v) { pinging = v; },
    top() { pinging = null; tab = 'act'; aim = null; big = false; }, tab(v) { pinging = null; tab = v; aim = null; big = false; if (v === 'act') room4map(); sel = null; $('right').scrollTop = 0; }, order() { tab = 'act'; aim = aim === 'order' ? null : 'order'; big = false; },
    aim(v) { const via = trail.length ? trail : null; if (via && inWay(...sel)) sel = null; if (sel && drafts()) { goTo(...sel); } else if (sel && (mine() || (via && battle())) && moveOf(v) && moveOf(v).range) { setPlan({ move: sel, via }); act.queue = { ...(act.queue || {}), move: sel, via }; sel = null; } aim = v; showAll(); sel = null; big = false; $('right').scrollTop = 0; }, back() { aim = null; big = false; }, small() { big = false; sel = null; }, use(v) { use(aim, v); }, uncard,
    ready() { const t = (typed ?? '').trim(); want({ ready: true, ...(typed !== null && (t || !S.INTENTS.includes(wish().say)) ? { say: t || null } : {}) }); typed = null; if (document.activeElement) document.activeElement.blur(); }, unready() { want({}); }, more() { more = !more; }, staywish() { want({ to: null, via: null, door: null }); }, say(v) { typed = null; want({ say: wish().say === v ? null : v }); },
    map() { if (frozen()) return toast(SAY.frozen, true); if (!aim && (me.down || !steps())) return toast('You have no steps left this turn.', true); if (noBoard) return toast('The map could not load.', true); if (SIDE.matches) { aim = null; safe(() => B.focus(id)); return toast('Tap a lit square on the map.'); } big = true; if (aim) showAll(); else follow(60); },
    sendplan() { sendSteps(steps0(), true); }, unsend() { sendSteps(steps0(), false); }, trashall() { sendSteps([], false); }, stepoff(v) { sendSteps(steps0().filter((_, i) => i !== +v), false); }, stepgrip() {}, addstep() { showSteps = !showSteps; },
    walk() { if (sel) goTo(...sel); }, unsel() { sel = null; }, pathback() { trail = trail.slice(0, -1); sel = trail.length ? tip() : null; }, path() { exact = !exact; store.set('tc.path', exact ? 'own' : 'auto'); sel = null; toast(exact ? 'My path: tap each square, one after the other.' : 'Auto path: tap where you want to go. The most direct way is taken.'); }, go() { goPlan = plan(); ask({ a: 'go' }); }, unplan() { ask({ a: 'queue', move: null, use: null }); }, nobonus() { setPlan({ bonus: null }); }, rescue(v) { const [k, t] = v.split(':'); sel = null; use(k, t); }, center() { if (B) safe(() => B.focus(id)); }, seen() { if (B) safe(() => B.seen()); }, nomove() { setPlan({ move: null, via: null }); }, nouse() { setPlan({ use: null }); },
    door(v) { door(...xy(v)); }, end() { if (!act.acted && !sure) { sure = setTimeout(() => { sure = 0; draw(); }, 3500); return; } clearTimeout(sure); sure = 0; if (act.queue) drop({ move: null, via: null, use: null }); ask({ a: 'end' }); }, hold() { clearTimeout(sure); sure = 0; if (!holdSure) { holdSure = setTimeout(() => { holdSure = 0; draw(); }, 3500); toast('Hold: do the rest of your turn after everybody else.'); return; } clearTimeout(holdSure); holdSure = 0; if (ask({ a: 'hold' })) toast('Holding. You act again at the bottom of the list.'); },
    deedkey(v) { deedKey = v; }, dodeed() { const q = S.DEEDS.find((x) => x.key === deedKey), text = deedText.trim(); if (act.deed) return toast('First the DM answers what you said before.', true); if (q.free && !text) return toast('Type what you say.', true); if (battle() && !q.free && !mine()) return toast(SAY.turn, true); if (battle() && !q.free && act.acted) return toast('You already used your action this turn.', true); if (ask({ a: 'do', key: q.key, text })) { deedText = ''; aim = null; if (document.activeElement) document.activeElement.blur(); } },
    ring(v) { if (v !== me.ring) ask({ a: 'ring', ring: v }); }, badge(v) { ask({ a: 'badge', ...LOOKS.next(v, LOOKS.level(me)[v]) }); }, hitdie() { ask({ a: 'hitdie' }); }, arcane() { ask({ a: 'arcane' }); }, rested() { ask({ a: 'rested' }); }, init() { ask({ a: 'init' }); }, strike(v) { ask({ a: 'opp', n: +v, yes: true }); }, letgo(v) { ask({ a: 'opp', n: +v, yes: false }); }, owndice(v) { if (!!act.own !== !!v) ask({ a: 'own', on: !!v }); }, autoroll(v) { ask({ a: 'rolled', n: +v, auto: true }); }, noroll(v) { ask({ a: 'rolled', n: +v, cancel: true }); },
    typed(v) { const l = typedDice(), x = l.find((q) => !goodDie(q)); if (x) { x.i.focus(); return toast(x.v === null ? `Type what your d${x.n} shows.` : `A d${x.n} shows 1 to ${x.n}.`, true); } if (document.activeElement) document.activeElement.blur(); ask({ a: 'rolled', n: +v, v: l.map((q) => q.v) }); }, shield() { if (guard) ask({ a: 'react', roll: guard.n }); guard = null; }, noshield() { guard = null; }, save() { ask({ a: 'save' }); }, cheer(v) { ask({ a: 'cheer', n: +v }); act.cheered = true; draw(); }, stat(v) { ask({ a: 'roll', stat: v }); }, saveroll(v) { ask({ a: 'roll', stat: v, save: true }); }, sheetact(v) { DO.tab('act'); DO.aim(v); }, skill(v) { ask({ a: 'roll', skill: v }); }, dice(v) { ask({ a: 'dice', d: v }); },
    home() { over = 'home'; }, gohome() { if (!DEMO) location.href = './?home'; }, leave() { over = 'leave'; }, stay() { over = null; }, really() { over = null; leaving = true; net.leave(); }, code() { msg(''); openSplash(); }, again() { over = null; code = ''; joinScreen(); }, here() { over = null; net.connect(); },
  };
  document.addEventListener('click', (e) => { wake(); const b = e.target.closest('[data-do]'); if (!b || (still > Date.now() && e.isTrusted)) return; if (b.id !== 'top' && b.id !== 'card') play('tap'); uncard(); DO[b.dataset.do](b.dataset.v); if (s && me) draw(); else drawOver(); });
  document.addEventListener('input', (e) => { if (e.target.id === 'saying') typed = e.target.value; if (e.target.id === 'deedtext') deedText = e.target.value; if (e.target.dataset.die) sums(); });
  document.addEventListener('pointerup', wake, { passive: true }); document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input')) e.preventDefault(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'saying') { e.preventDefault(); DO.ready(); return draw(); } if (e.key === 'Enter' && e.target.dataset && e.target.dataset.die) { e.preventDefault(); const l = typedDice(), i = l.findIndex((x) => x.i === e.target), next = l.slice(i + 1).find((x) => !goodDie(x)); if (next) next.i.focus(); else DO.typed(act.roll.n); return; } if (e.key === 'Escape' && s && me && !over) { DO.back(); sel = null; draw(); } });

  // ---------------- the line ----------------
  let question = ''; // the last one that came to the front
  let lostT = 0; const had = !!store.get('tc.seat.hero');
  const on = {
    open({ seated }) { clearTimeout(lostT); offline = false; if (over === 'lost') over = null; if (seated) return draw(); if (over === 'gone' || over === 'kicked') return drawOver(); if ($('join').hidden && !splash) joinScreen(had && !leaving && !HOME ? 'Your last game is over, or you joined another one.' : ''); else { joining = false; msg(''); if (/^\d{4}$/.test(code)) net.send({ t: 'peek', code }); } },
    lost() { offline = true; joining = false; if (id) { clearTimeout(lostT); lostT = setTimeout(() => { was = null; over = 'lost'; draw(); }, 700); } else if ($('join').hidden && !splash) $('load').textContent = "Can't reach the table. Trying again…"; else msg("Can't reach the table. Trying again…"); },
    you(m) { id = m.id; code = m.code; joining = leaving = false; over = null; msg(''); if (document.activeElement) document.activeElement.blur(); if (!DEMO) safe(() => history.replaceState(null, '', '?code=' + m.code)); draw(); },
    room(m) { room = m; draw(); },
    s(m) {
      const known = new Set(s ? s.tokens.map((t) => t.id) : []), came = s ? m.tokens.filter((t) => t.side === 'monster' && !t.down && !known.has(t.id)) : []; if (came.length && B) setTimeout(() => safe(() => { if (!sel && B.frame([id, ...came.map((t) => t.id)])) shift = Date.now() + 700; }), 700);
      const fresh = !s || s.phase !== m.phase; s = m; raw = m; me = token(id) || null; act = m.me || {};
      const q = me && ((act.roll && 'r' + act.roll.n) || (act.offer && 'o' + act.offer.n)); if (q && q !== question) { tab = 'act'; aim = null; big = false; if (q[0] === 'o' || (act.roll && act.roll.fixed)) { play('soon'); if (navigator.vibrate) safe(() => navigator.vibrate(150)); } } question = q || ''; if (window.UI && UI.repaint) setTimeout(UI.repaint);
      if (me && act.at && act.plan && !act.plan.go) { me = { ...me, x: act.at[0], y: act.at[1] }; s = { ...m, doors: act.doors || m.doors, tokens: m.tokens.map((t) => (t.id === id ? me : t)) }; } // the next step starts where the plan ends; the map keeps showing where I really am
      if (!me) return draw(); cls = S.CLASSES[me.kind]; if (me.down) { aim = null; sel = null; big = false; } keepTrail(); if (!mine()) { if (!trail.length) sel = null; clearTimeout(sure); sure = 0; } if (!battle() && aim === 'order') aim = null; if (aim === 'deed' && act.deed && me.down) aim = null; if (big && mine() && !aim && !steps()) big = false;
      if (fresh && !aim) room4map(); alertTurn(false); if (B) safe(() => B.state(raw)); draw();
    },
    ev(e) { onEv(e); if (s && me && !['move', 'door'].includes(e.e)) draw(); }, peek: onPeek,
    err(c) { if (id) return refused(c); if (splash && !code) return; joining = false; if (c === 'room') openSplash(); msg(JOINERR[c] || JOINERR.bad); if (c === 'taken' || c === 'full') net.send({ t: 'peek', code }); else if (c === 'name') $('name').focus(); },
    bye({ other }) { clearTimeout(lostT); if (other) { over = 'tab'; return draw(); } if (leaving) { leaving = false; over = null; code = ''; return joinScreen('You left the game.'); } over = offline ? 'gone' : 'kicked'; id = null; s = me = null; uncard(); draw(); },
  };
  function start(n) { net = n; if (DEMO && DEMO !== 'code') code = '1234'; buildJoin(); if (DEMO && Q.get('tab')) tab = Q.get('tab'); net.connect({ role: 'hero', code: HOME ? 'home' : code || undefined, on }); }
  if (DEMO === null) return start(window.NET);
  const sc = document.createElement('script'); sc.src = 'test-phone.js'; sc.onload = () => start(window.PHONE_DEMO(DEMO, { walk, isOpen, mapOf, Q })); document.head.append(sc);
})();
