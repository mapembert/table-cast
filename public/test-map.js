// The Map and TV tab: a board to play with and the TV's screens, both with pretend data and without a server.
(function () {
  'use strict';
  const mk = (tag, o, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
  const style = mk('style', { textContent: `
    .mt-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; align-items: center; } .mt-row > b { min-width: 74px; }
    .mt-row button { min-height: 44px; padding: 0 14px; border-radius: 8px; border: 2px solid var(--line); background: var(--panel); font-weight: 600; } .mt-row button:hover { border-color: var(--soft); } .mt-row button[aria-pressed=true] { background: var(--gold); border-color: var(--gold); color: #17191f; }
    .mt-board { height: min(68vh, 640px); max-width: 100%; border-radius: 10px; overflow: hidden; background: #0d0e13; border: 2px solid var(--line); } .mt-board.phone { width: 360px; height: 520px; }
    .mt-say { min-height: 1.6em; color: var(--ink); } .mt-tv { position: relative; overflow: hidden; border-radius: 10px; border: 2px solid var(--line); background: #000; } .mt-tv iframe { border: 0; position: absolute; top: 0; left: 0; transform-origin: 0 0; }` });
  document.head.append(style);
  const button = (text, fn) => { const b = mk('button', { type: 'button', textContent: text }); b.onclick = () => fn(b); return b; };
  const row = (title, ...kids) => mk('div', { className: 'mt-row' }, mk('b', { textContent: title }), ...kids);
  const choice = (title, list, fn, start) => { const bs = list.map(([v, t]) => { const b = button(t, () => { bs.forEach((x) => x.setAttribute('aria-pressed', x === b)); fn(v); }); b.setAttribute('aria-pressed', v === start); return b; }); return row(title, ...bs); };
  const snd = (f, ...a) => { try { if (typeof SOUND !== 'undefined') { SOUND.unlock(); SOUND[f](...a); } } catch (e) { console.error(e); } };

  // ---- pretend heroes and monsters ----
  const NAMES = { fighter: 'Bram', rogue: 'Mira', wizard: 'Oswin', cleric: 'Tansy' };
  const hero = (i, cls, name) => { const [x, y] = MAPS.crypt.spawns[i], hp = S.CLASSES[cls].hp; return { id: 'h' + (i + 1), side: 'hero', kind: cls, name, color: i, x, y, down: false, hurt: 0, hp, max: hp }; };
  const foes = () => MAPS.crypt.monsters.map((m, i) => { const k = S.MONSTERS[m.kind], n = MAPS.crypt.monsters.slice(0, i + 1).filter((x) => x.kind === m.kind).length; return { id: 'm' + (i + 1), side: 'monster', kind: m.kind, name: `${k.name} ${n}`, color: null, x: m.x, y: m.y, down: false, hurt: 0, hp: k.hp, max: k.hp }; });
  const fresh = () => ({ phase: 'explore', map: 'crypt', round: 0, doors: {}, tokens: [...Object.keys(S.CLASSES).map((c, i) => hero(i, c, NAMES[c])), ...foes()], order: [], turn: null, next: null, need: [] });
  const wound = (t, hp) => { t.hp = Math.max(0, Math.min(t.max, hp)); t.hurt = t.hp === t.max ? 0 : t.hp > t.max / 2 ? 1 : t.hp > 0 ? 2 : 3; t.down = !t.hp; };

  // ---- just enough of the movement rules to walk around ----
  function walks(s, me) { // square -> { d, from }, cheapest first
    const m = MAPS.crypt, at = (x, y) => (m.tiles[y] || '')[x] || ' ', open = (x, y) => at(x, y) === '.' || at(x, y) === '~' || (at(x, y) === '+' && s.doors[x + ',' + y]);
    const foe = (x, y) => s.tokens.some((t) => t.side === 'monster' && !t.down && t.x === x && t.y === y), best = { [me.x + ',' + me.y]: { d: 0, x: me.x, y: me.y, from: null } }, todo = [best[me.x + ',' + me.y]];
    while (todo.length) {
      todo.sort((a, b) => a.d - b.d); const c = todo.shift(); if (c.done) continue; c.done = true;
      for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) { const x = c.x + dx, y = c.y + dy, k = x + ',' + y; if (!open(x, y) || foe(x, y) || !open(c.x, y) || !open(x, c.y)) continue; const d = c.d + (at(x, y) === '~' ? 2 : 1) + (dx && dy ? 0.001 : 0); if (!best[k] || d < best[k].d) { best[k] = { d, x, y, from: c }; todo.push(best[k]); } }
    }
    return best;
  }
  const taken = (s, x, y) => s.tokens.some((t) => !t.down && t.x === x && t.y === y);

  TEST.add('map/board', (el) => {
    let s = fresh(), who = 'h1', foe = 'm3', mode = 'hero', board = null, phone = false, free = false, marked = false, fxBy = 'melee', n = 0;
    const box = mk('div', { className: 'mt-board' }), say = mk('p', { className: 'mt-say' }), tok = (id) => s.tokens.find((t) => t.id === id); say.setAttribute('role', 'status');
    const tell = (t) => { say.textContent = t; };
    const send = () => board.state(JSON.parse(JSON.stringify({ ...s, tokens: s.tokens.filter((t) => mode === 'dm' || !t.hidden) })));
    const show = () => { const me = tok(who), l = me && !me.down ? Object.values(walks(s, me)).filter((c) => c.d && (free || c.d < 7) && !taken(s, c.x, c.y)).map((c) => [c.x, c.y]) : null; board.reach(mode === 'hero' && !free ? l : null); board.path(null); board.mark(marked ? s.tokens.filter((t) => t.side === 'monster' && !t.down).map((t) => t.id) : null); };
    const ev = (e) => board.event(e);
    function tap(x, y, id) {
      const t = id && tok(id), me = tok(who), door = MAPS.crypt.tiles[y][x] === '+';
      if (door && !t && Math.max(Math.abs(me.x - x), Math.abs(me.y - y)) <= 1 && !s.doors[x + ',' + y]) { s = { ...s, doors: { ...s.doors, [x + ',' + y]: true } }; ev({ e: 'door', x, y, open: true }); snd('play', 'door'); send(); show(); return tell('The door opens'); }
      if (t && t.side === 'hero') { who = id; if (mode === 'hero') make(); show(); return tell(`You are ${t.name} now`); }
      if (t) { foe = id; board.mark([id]); return tell(`${t.name} is the target for the buttons below`); }
      let c = walks(s, me)[x + ',' + y]; if (!c || me.down) return tell(me.down ? `${me.name} is down` : door ? 'Go next to the door to open it' : 'There is no way to that square'); if (!free && c.d >= 7) return tell('Too far: 6 squares at most, water and rubble count double');
      const path = []; for (; c; c = c.from) path.unshift([c.x, c.y]); me.x = x; me.y = y; ev({ e: 'move', id: who, path }); path.slice(1).forEach((_, i) => setTimeout(() => { if (box.isConnected) snd('step', me.kind); }, i * BOARD.stepTime(path.length - 1))); send(); show(); tell(`${me.name} walks ${path.length - 1}`);
    }
    function make() { if (board) board.destroy(); box.replaceChildren(mk('canvas', {})); box.classList.toggle('phone', phone); board = BOARD.create(box.firstChild, { mode, me: mode === 'hero' ? who : null, onTap: tap }); send(); show(); }
    const strike = (fx, kind) => { const a = tok(who), b = tok(foe); if (!b || b.down) { const next = s.tokens.find((t) => t.side === 'monster' && !t.down); if (!next) return tell('No monsters left: start again'); foe = next.id; return strike(fx, kind); } snd('play', fx); if (kind === 'miss') { ev({ e: 'miss', by: who, target: foe, fx }); snd('play', 'miss'); } else { const dmg = 4; ev({ e: 'hit', by: who, target: foe, fx, dmg }); wound(b, b.hp - dmg); if (b.down) ev({ e: 'down', id: foe }); } send(); show(); tell(`${a.name} ${kind === 'miss' ? 'misses' : 'hits'} ${b.name}: ${fx}`); };
    const heal = (fx) => { const a = tok(who); ev({ e: 'heal', by: who, target: who, n: 5, fx }); wound(a, a.hp + 5); snd('play', 'heal'); send(); show(); };
    const turn = (id) => { const l = s.order.map((o) => o.id); s.turn = id; s.next = l[(l.indexOf(id) + 1) % l.length]; };
    el.append(
      choice('Seen by', [['hero', 'Player'], ['dm', 'DM'], ['tv', 'TV']], (v) => { mode = v; make(); }, mode), choice('Size', [[false, 'Wide'], [true, 'Phone']], (v) => { phone = v; make(); }, phone), choice('Walk', [[false, '6 squares'], [true, 'Anywhere']], (v) => { free = v; show(); }, free), say, box,
      row('View', button('Whole map', () => board.fit()), button('Go to me', () => board.focus(who)), button('Closer', () => board.zoom(1.35)), button('Further', () => board.zoom(1 / 1.35))),
      row('Hit', ...S.FX.filter((f) => f !== 'heal' && f !== 'guard').map((f) => button(f[0].toUpperCase() + f.slice(1), () => strike(f, 'hit')))),
      row('More', button('Miss', () => strike('slash', 'miss')), button('Monster hits me', () => { const a = tok(who); if (a.down) return; ev({ e: 'hit', by: foe, target: who, fx: 'slash', dmg: 5 }); snd('play', 'hit'); wound(a, a.hp - 5); if (a.down) ev({ e: 'down', id: who }); send(); show(); }), button('Heal me', () => heal('heal')), button('Mark targets', (b) => { marked = !marked; b.setAttribute('aria-pressed', marked); show(); }),
        button('Show a path', () => { const me = tok(who), all = Object.values(walks(s, me)).filter((c) => c.d < 7).sort((a, b) => b.d - a.d); let c = all[0]; const p = []; for (; c; c = c.from) p.unshift([c.x, c.y]); board.path(p); })),
      row('Game', button('Battle', () => { s.phase = 'battle'; s.round = 1; s.order = s.tokens.filter((t) => !t.down).map((t, i) => ({ id: t.id, roll: 20 - i })); turn(who); ev({ e: 'battle' }); send(); snd('play', 'battle'); }), button('Next turn', () => { if (s.phase !== 'battle') return tell('Start a battle first'); do turn(s.next); while (tok(s.turn) && tok(s.turn).down); ev({ e: 'turn', id: s.turn, round: 1 }); send(); snd('play', 'turn'); }), button('Peace', () => { Object.assign(s, { phase: 'explore', order: [], turn: null, next: null }); ev({ e: 'peace' }); send(); snd('play', 'peace'); }),
        button('All doors', () => { const open = !Object.keys(s.doors).length, d = {}; MAPS.crypt.tiles.forEach((r, y) => [...r].forEach((c, x) => { if (c === '+') { ev({ e: 'door', x, y, open }); if (open) d[x + ',' + y] = true; } })); s.doors = d; send(); show(); snd('play', 'door'); }),
        button('Add an ogre', () => { const spot = [[9, 12], [13, 13], [10, 8], [13, 8], [21, 9]].find(([x, y]) => !taken(s, x, y)); if (!spot) return; const id = 'x' + ++n; s.tokens.push({ id, side: 'monster', kind: 'ogre', name: 'Ogre', color: null, x: spot[0], y: spot[1], down: false, hurt: 0, hp: 68, max: 68 }); ev({ e: 'spawn', id }); send(); show(); foe = id; }),
        button('Remove target', () => { ev({ e: 'gone', id: foe }); s.tokens = s.tokens.filter((t) => t.id !== foe); const m = s.tokens.find((t) => t.side === 'monster'); foe = m ? m.id : null; send(); show(); }), button('Hide target', () => { const t = tok(foe); if (t) t.hidden = !t.hidden; send(); tell(t && t.hidden ? 'Hidden: only the DM view still shows it' : 'Seen by everyone'); }), button('Start again', () => { s = fresh(); who = 'h1'; foe = 'm3'; make(); tell('Back at the start'); })));
    make(); tell('Tap a square to walk, a door next to you to open it, a hero to be them, a monster to aim at it. Drag and pinch to look around.');
    return () => board.destroy();
  });

  // ---- the TV: the real page in a frame, told what to show ----
  TEST.add('map/tv', (el) => {
    let w = 1280, h = 720, gone = false, timers = []; const frame = mk('iframe', { title: 'The TV page with pretend data', src: '/tv#demo' }), box = mk('div', { className: 'mt-tv' }, frame);
    const fit = () => { frame.style.width = w + 'px'; frame.style.height = h + 'px'; const k = box.clientWidth / w; frame.style.transform = `scale(${k})`; box.style.height = h * k + 'px'; }, tv = () => frame.contentWindow && frame.contentWindow.TV;
    const stopAll = () => { timers.forEach(clearTimeout); timers = []; }, soon = (f, ms) => timers.push(setTimeout(() => { if (!gone && tv()) f(tv()); }, ms));
    const PEOPLE = [['Bram', 'fighter'], ['Mira', 'rogue'], ['Oswin', 'wizard'], ['Tansy', 'cleric'], ['Maximiliana Rose', 'fighter'], ['Jo', 'wizard']];
    const room = (n, o) => ({ code: '4821', base: 'http://192.168.0.20:3700', dm: true, dmAway: false, tvs: 1, heroes: PEOPLE.slice(0, n).map(([name, cls], i) => ({ id: 'h' + (i + 1), name, cls, color: i, away: false })), ...o });
    const party = (n) => PEOPLE.slice(0, n).map(([name, cls], i) => hero(i, cls, name));
    function scene(n, fight) {
      const s = { ...fresh(), tokens: [...party(n), ...foes()] }, spots = [[12, 11], [10, 13], [9, 12], [11, 14], [8, 10], [10, 8]]; s.doors = { '7,12': true }; s.tokens.slice(0, n).forEach((t, i) => { [t.x, t.y] = spots[i]; }); const g = s.tokens.find((t) => t.id === 'm3'); [g.x, g.y] = [13, 12];
      if (fight) { wound(s.tokens[0], 5); wound(s.tokens[n - 1], 2); wound(g, 5); s.phase = 'battle'; s.round = 2; const l = ['h1', 'm3', 'h2', 'm1', 'h3', 'm2', 'h4', 'm4', 'h5', 'm5', 'h6', 'm6', 'm7'].filter((id) => s.tokens.some((t) => t.id === id)); s.order = l.map((id, i) => ({ id, roll: 21 - i })); s.turn = 'h1'; s.next = 'm3'; } return s;
    }
    const start = (n, s, o) => { stopAll(); const t = tv(); if (!t) return null; t.reset(); t.hear('you', { role: 'tv', code: '4821' }); t.hear('room', room(n, o)); t.hear('s', s); return t; };
    const both = (t, e, s) => { t.hear('ev', e); if (s) t.hear('s', JSON.parse(JSON.stringify(s))); };
    const attack = { by: 'h1', name: 'Bram', label: 'Greatsword', d20: 14, mod: 5, total: 19, dmg: 9, target: 'm3', key: 'greatsword', fx: 'slash', ok: true };
    const VIEWS = {
      first: () => { stopAll(); tv().reset(); tv().begin(); }, pad: () => { stopAll(); tv().reset(); tv().pad(); }, empty: () => start(0, { ...fresh(), tokens: foes() }, { dm: false }), lobby: () => start(4, { ...fresh(), tokens: [...party(4), ...foes()] }),
      full: () => start(6, { ...fresh(), tokens: [...party(6), ...foes()] }, { heroes: room(6).heroes.map((x, i) => ({ ...x, away: i === 2 })) }), explore: () => start(4, scene(4)), fog: () => { const s = scene(4); s.fog = MAPS[s.map].tiles.map((r, y) => [...r].map((c, x) => (x <= 7 && y >= 7 ? '2' : x <= 17 && y >= 7 ? '1' : '0')).join('')); s.tokens = s.tokens.filter((t) => t.side === 'hero' || s.fog[t.y][t.x] === '2'); start(4, s); }, init: () => { const s = scene(4, true); s.turn = s.next = null; s.round = 0; s.order = s.order.filter((o) => o.id[0] === 'm' || o.id === 'h1'); s.need = ['h2', 'h3', 'h4']; const t = start(4, scene(4)); both(t, { e: 'battle' }, s); },
      battle: () => start(4, scene(4, true)), foe: () => { const s = scene(4, true); s.turn = 'm3'; s.next = 'h2'; start(4, s); }, big: () => { const s = scene(6, true); wound(s.tokens[2], 0); start(6, s); },
      dice: () => { const t = start(4, scene(4, true)); soon(() => t.hear('ev', { e: 'roll', n: 1, ...attack }), 200); },
      check: () => { const t = start(4, scene(4)); soon(() => t.hear('ev', { e: 'roll', n: 1, by: 'h2', name: 'Mira', label: 'Stealth', d20: 20, mod: 5, total: 25, dmg: null, target: null, key: null, fx: null }), 200); },
      lost: () => tv() && tv().lost(true),
    };
    const EVENTS = {
      walk: () => { const s = scene(4), t = start(4, s); soon(() => { s.tokens[1].x = 14; s.tokens[1].y = 9; both(t, { e: 'move', id: 'h2', path: [[10, 13], [11, 12], [12, 11], [13, 10], [14, 9]] }, s); }, 300); },
      hit: () => { const s = scene(4, true), t = start(4, s); soon(() => t.hear('ev', { e: 'roll', n: 2, ...attack }), 200); soon(() => { wound(s.tokens.find((x) => x.id === 'm3'), 0); t.hear('ev', { e: 'hit', by: 'h1', target: 'm3', fx: 'slash', dmg: 9 }); both(t, { e: 'down', id: 'm3' }, s); }, 2600); },
      miss: () => { const s = scene(4, true); s.turn = 'm3'; s.next = 'h2'; const t = start(4, s); soon(() => t.hear('ev', { e: 'roll', n: 3, by: 'm3', name: 'Goblin 3', label: 'Scimitar', d20: 3, mod: 4, total: 7, dmg: 5, target: 'h1', fx: 'slash', ok: false }), 200); soon(() => both(t, { e: 'miss', by: 'm3', target: 'h1', fx: 'slash' }, s), 2600); },
      heal: () => { const s = scene(4, true), t = start(4, s); soon(() => { wound(s.tokens[0], 11); both(t, { e: 'heal', by: 'h4', target: 'h1', n: 6 }, s); }, 300); },
      down: () => { const s = scene(4, true); s.turn = 'm3'; s.next = 'h2'; const t = start(4, s); soon(() => { wound(s.tokens[0], 0); t.hear('ev', { e: 'hit', by: 'm3', target: 'h1', fx: 'slash', dmg: 5 }); both(t, { e: 'down', id: 'h1' }, s); }, 300); },
      door: () => { const s = scene(4), t = start(4, s); soon(() => { s.doors['12,7'] = true; both(t, { e: 'door', x: 12, y: 7, open: true }, s); }, 300); }, peace: () => { const t = start(4, scene(4, true)); soon(() => both(t, { e: 'peace' }, scene(4)), 300); },
      turn: () => { const s = scene(4, true), t = start(4, s); soon(() => { s.turn = 'm3'; s.next = 'h2'; both(t, { e: 'turn', id: 'm3', round: 2 }, s); }, 400); },
    };
    const go = (set) => (v) => { if (!tv()) return; try { frame.contentWindow.dispatchEvent(new Event('pointerdown')); } catch { /* no sound then */ } tv().lost(false); set[v](); };
    el.append(choice('Screen', [['first', 'First screen'], ['pad', 'Type a code'], ['empty', 'Join, empty'], ['lobby', 'Join, 4 heroes'], ['full', 'Join, 6 heroes'], ['explore', 'Exploring'], ['fog', 'Fog of war'], ['init', 'Roll initiative'], ['battle', 'Battle'], ['foe', "Monster's turn"], ['big', 'Battle, 6 heroes'], ['dice', 'Attack roll'], ['check', 'Skill check'], ['lost', 'Reconnecting']], go(VIEWS), 'lobby'), box,
      row('Watch', ...[['walk', 'Walk'], ['door', 'Door'], ['hit', 'Hit'], ['miss', 'Miss'], ['heal', 'Heal'], ['down', 'Hero down'], ['turn', 'Next turn'], ['peace', 'Peace']].map(([k, t]) => button(t, () => go(EVENTS)(k)))), choice('TV size', [['720', '1280 × 720'], ['1080', '1920 × 1080']], (v) => { [w, h] = v === '720' ? [1280, 720] : [1920, 1080]; fit(); }, '720'),
      mk('p', {}, 'On a real TV: ', Object.assign(mk('a', { href: '/tv', target: '_blank', textContent: 'open /tv' }), { style: 'color:var(--gold)' }), '. The buttons on it hide after 5 seconds.'));
    addEventListener('resize', fit); fit(); const want = { first: 'lobby' }; frame.onload = () => { if (!gone && tv()) VIEWS[want.first](); };
    window.TC_TVDEMO = (k) => { if (VIEWS[k]) go(VIEWS)(k); else if (EVENTS[k]) go(EVENTS)(k); };
    return () => { gone = true; stopAll(); removeEventListener('resize', fit); delete window.TC_TVDEMO; frame.remove(); };
  });
})();
