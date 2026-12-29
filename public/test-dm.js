// The DM's part of the test page: the real /dm screen in a tablet and a phone frame, on a pretend game.
// Loaded twice: by the test page (it fills the sub-tabs), and by /dm?demo=... inside the frames, where DM_DEMO takes the place of NET.
(function () {
  'use strict';
  const TABLE = [['explore', 'Exploring'], ['empty', 'No players yet'], ['init', 'Rolling for turns'], ['hero', "A hero's turn"], ['roll', 'One roll'], ['rolls', 'Three rolls'], ['crit', 'A critical hit'], ['save', 'A saving throw'], ['monster', "A monster's turn"], ['token', 'A token chosen'], ['lost', 'Reconnecting']];
  const INVITE = [['invite', 'Invite players'], ['key', 'Private DM code'], ['tv', 'TV Control'], ['mode', 'Mode'], ['together', 'Moving together'], ['enter', 'First screen'], ['wrong', 'Wrong key'], ['moved', 'Seat taken over'], ['tab', 'Open in another tab'], ['gone', 'Game gone']];

  // ---- on the test page ----
  if (window.TEST && !new URLSearchParams(location.search).has('demo')) {
    if (!document.getElementById('dmt-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'dmt-css', textContent: `
      .dmt-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; } .dmt-bar button { min-height: 44px; padding: 0 14px; border-radius: 8px; border: 2px solid var(--line); background: var(--panel); } .dmt-bar [aria-pressed=true] { background: var(--gold); border-color: var(--gold); color: #17191f; }
      .dmt-frame { margin: 0 0 26px; } .dmt-frame figcaption { color: var(--soft); margin-bottom: 6px; } .dmt-box { overflow: hidden; border: 2px solid var(--line); border-radius: 12px; box-sizing: content-box; max-width: 100%; } .dmt-box iframe { border: 0; display: block; transform-origin: 0 0; }` }));
    const fill = (list) => (el) => {
      const bar = document.createElement('div'), frames = [['Tablet, 1024 by 768', 1024, 768], ['Phone, 390 by 844', 390, 844]].map(([name, w, h]) => {
        const fig = document.createElement('figure'), box = document.createElement('div'), f = document.createElement('iframe'); fig.className = 'dmt-frame'; box.className = 'dmt-box'; f.title = 'DM screen on a ' + name; f.width = w; f.height = h;
        box.append(f); fig.append(Object.assign(document.createElement('figcaption'), { textContent: name }), box); return { fig, box, f, w, h };
      });
      const show = (id) => { for (const b of bar.children) b.setAttribute('aria-pressed', b.dataset.id === id); for (const { f } of frames) f.src = '/dm?demo=' + id; };
      const size = () => { for (const { box, f, w, h } of frames) { const k = Math.min(1, (el.clientWidth - 4) / w); f.style.transform = `scale(${k})`; box.style.width = w * k + 'px'; box.style.height = h * k + 'px'; } };
      bar.className = 'dmt-bar'; bar.append(...list.map(([id, name]) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name, onclick: () => show(id) }); b.dataset.id = id; return b; }));
      el.append(bar, ...frames.map((x) => x.fig)); size(); show(list[0][0]); addEventListener('resize', size);
      return () => { removeEventListener('resize', size); for (const { f } of frames) f.src = 'about:blank'; };
    };
    TEST.add('dm/table', fill(TABLE)); TEST.add('dm/invite', fill(INVITE));
    return;
  }

  // ---- in a frame: a tiny pretend server. Not the rules, just enough for the buttons to answer. ----
  window.DM_DEMO = (name, page) => {
    let on = {}, d = null, undo = [], n = 10, lines = 0, seated = false;
    const copy = (o) => JSON.parse(JSON.stringify(o)), later = (fn, ms = 60) => setTimeout(fn, ms), die = (k) => 1 + Math.floor(Math.random() * k);
    const map = window.MAPS && MAPS.crypt, spots = map ? map.spawns : [[1, 1], [2, 1], [1, 2]], foes = map ? map.monsters : [{ kind: 'goblin', x: 7, y: 2 }, { kind: 'skeleton', x: 8, y: 4 }];
    const heroes = [['h1', 'Mira', 'fighter', 0], ['h2', 'Tobias', 'wizard', 1], ['h3', 'June', 'cleric', 3]].map(([id, nm, cls, color]) => ({ id, name: nm, cls, color, away: id === 'h3' }));
    const find = (id) => d.tokens.find((t) => t.id === id), out = (ev) => { on.ev(ev); if (window.STORY) on.log({ add: STORY.batch([{ to: null, ev }], { token: find, name: (id) => (find(id) || { name: 'Somebody' }).name }).map((l) => ({ n: ++lines, at: Date.now(), ...l })) }); };
    function fresh() {
      const near = map ? [[13, 10], [12, 12], [10, 11]] : spots;
      d = { phase: 'explore', mode: 'free', map: 'crypt', round: 0, doors: {}, turn: null, next: null, need: [], order: [], pending: [],
        tokens: [...heroes.map((h, i) => ({ id: h.id, side: 'hero', kind: h.cls, name: h.name, color: h.color, x: near[i][0], y: near[i][1], hp: S.CLASSES[h.cls].hp - i * 3, max: S.CLASSES[h.cls].hp })),
          ...foes.map((m, i) => ({ id: 'm' + (i + 1), side: 'monster', kind: m.kind, name: `${S.MONSTERS[m.kind].name} ${foes.slice(0, i + 1).filter((x) => x.kind === m.kind).length}`, color: null, x: m.x, y: m.y, hp: S.MONSTERS[m.kind].hp, max: S.MONSTERS[m.kind].hp, ...(i === 1 ? { hidden: true } : {}) }))] };
    }
    const screen = { party: true, title: true, fog: true, look: 'heroes' }, room = () => ({ t: 'room', code: '4821', screen, base: 'https://example.com', dm: true, dmAway: false, heroes, tvs: 1 });
    function state() {
      const i = d.order.findIndex((o) => o.id === d.turn); let next = null;
      if (i >= 0) for (let k = 1; k <= d.order.length && !next; k++) { const t = find(d.order[(i + k) % d.order.length].id); if (t && t.hp > 0 && !t.out) next = t.id; }
      on.s({ t: 's', ...copy({ ...d, order: d.order.filter((o) => !(find(o.id) || {}).out), next, pending: undefined, tokens: d.tokens.map((t) => ({ ...t, down: t.hp <= 0, fights: t.out === undefined ? !t.hidden || d.order.some((o) => o.id === t.id) : !t.out, hurt: t.hp <= 0 ? 3 : t.hp >= t.max ? 0 : t.hp > t.max / 2 ? 1 : 2 })), dm: { pending: d.pending, canUndo: undo.length > 0, fixed: !!d.fixed } }) });
    }
    function attack(by, key, target, d20) {
      const t = find(by), o = find(target), a = (S.CLASSES[t.kind] || S.MONSTERS[t.kind]).actions.find((x) => x.key === key), ac = (S.CLASSES[o.kind] || S.MONSTERS[o.kind]).ac, mod = a.save ? 2 : a.hit || 0, total = d20 + mod;
      const m = /^(\d+)d(\d+)(\+\d+)?$/.exec(a.dmg); let dmg = +(m[3] || 0); for (let i = 0; i < +m[1]; i++) dmg += die(+m[2]);
      const r = { n: ++n, by, name: t.name, label: a.name, d20, mod, total, dmg, target, key, fx: a.fx, ...(d20 === 20 ? { crit: true, dis: true } : {}), ok: a.save ? total < a.save.dc : d20 === 20 || total >= ac }; d.pending.push(r); out({ e: 'roll', ...r });
    }
    const initiative = (id) => { d.need = d.need.filter((x) => x !== id); d.order.push({ id, roll: die(20) + 1 }); d.order.sort((a, b) => b.roll - a.roll); };
    function hurt(o, dmg, by, fx) { o.hp = Math.max(0, o.hp - dmg); out({ e: 'hit', by, target: o.id, fx, dmg }); if (!o.hp) out({ e: 'down', id: o.id }); }
    function turn() {
      const i = d.order.findIndex((o) => o.id === d.turn); d.round = d.round || 1;
      for (let k = 1; k <= d.order.length; k++) { const j = i + k, t = find(d.order[j % d.order.length].id); if (!t || t.hp <= 0 || t.out) continue; if (i >= 0 && j >= d.order.length) d.round++; d.turn = t.id; out({ e: 'turn', id: t.id, round: d.round }); return; }
    }
    const DO = {
      fight(m) { const t = find(m.id); t.out = !m.on; d.need = d.need.filter((x) => m.on || x !== m.id); if (m.on && d.phase === 'battle' && !d.order.some((o) => o.id === m.id)) initiative(m.id); if (!m.on && d.turn === m.id) turn(); }, foes(m) { d.fixed = m.fixed; }, order(m) { const i = d.order.findIndex((o) => o.id === m.id), [o] = d.order.splice(i, 1), j = d.order.findIndex((x) => x.id === m.before); d.order.splice(j < 0 ? d.order.length : j, 0, o); },
      ping(m) { out({ e: 'ping', x: m.x, y: m.y, look: m.look, secs: m.secs }); },
      mode(m) { d.mode = m.mode; d.tokens.forEach((t) => { delete t.intent; }); if (m.mode === 'together') { Object.assign(find('h1') || {}, { intent: { to: [15, 11], door: null, say: 'Look around', ready: true } }); Object.assign(find('h2') || {}, { intent: { to: null, door: null, say: null, ready: true } }); } }, step() { d.tokens.forEach((t) => { if (t.intent && t.intent.to) { out({ e: 'move', id: t.id, path: [[t.x, t.y], t.intent.to] }); [t.x, t.y] = t.intent.to; } delete t.intent; }); },
      battle() { d.phase = 'battle'; d.need = d.tokens.filter((t) => t.side === 'hero' && !t.out).map((t) => t.id); d.tokens.forEach((t) => { if (t.side === 'monster' && !t.out && !t.hidden) initiative(t.id); }); out({ e: 'battle' }); },
      peace() { Object.assign(d, { phase: 'explore', round: 0, turn: null, order: [], need: [] }); out({ e: 'peace' }); }, next: turn,
      init(m) { if (m.how) d.order = d.order.filter((o) => o.id !== m.id); initiative(m.id); if (!d.need.length && !d.round) turn(); },
      move(m) { const t = find(m.id), from = [t.x, t.y]; if (busy(m.x, m.y)) return 'blocked'; if (!m.free && Math.max(Math.abs(t.x - m.x), Math.abs(t.y - m.y)) > 6) return 'far'; t.x = m.x; t.y = m.y; out({ e: 'move', id: t.id, path: [from, [m.x, m.y]] }); },
      door(m) { const k = m.x + ',' + m.y; if (d.doors[k]) delete d.doors[k]; else d.doors[k] = true; out({ e: 'door', x: m.x, y: m.y, open: !!d.doors[k] }); },
      hp(m) { const t = find(m.id); if (m.by > 0) { if (t.hp >= t.max) return 'no'; t.hp = Math.min(t.max, t.hp + m.by); out({ e: 'heal', by: null, target: t.id, n: m.by }); } else hurt(t, -m.by, null, 'smash'); },
      spawn(m) { if (busy(m.x, m.y)) return 'blocked'; const k = S.MONSTERS[m.kind], id = 'm' + ++n; d.tokens.push({ id, side: 'monster', kind: m.kind, name: `${k.name} ${d.tokens.filter((t) => t.kind === m.kind).length + 1}`, color: null, x: m.x, y: m.y, hp: k.hp, max: k.hp }); if (d.phase === 'battle') initiative(id); out({ e: 'spawn', id }); },
      remove(m) { out({ e: 'gone', id: m.id }); d.tokens = d.tokens.filter((t) => t.id !== m.id); d.order = d.order.filter((o) => o.id !== m.id); d.pending = d.pending.filter((r) => r.target !== m.id); if (d.turn === m.id) { d.turn = null; turn(); } },
      hide(m) { find(m.id).hidden = m.on; out({ e: m.on ? 'gone' : 'spawn', id: m.id }); }, use(m) { const a = find(m.id), b = find(m.target), k = S.MONSTERS[a.kind].actions.find((x) => x.key === m.key); if (Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > k.range) return 'far'; attack(m.id, m.key, m.target, die(20)); },
      decide(m) { const r = d.pending.find((x) => x.n === m.roll); if (!r) return 'bad'; d.pending = d.pending.filter((x) => x !== r); if (m.ok) hurt(find(r.target), r.dmg, r.by, r.fx); else out({ e: 'miss', by: r.by, target: r.target, fx: r.fx }); },
      dice(m) { const x = /^(\d+)d(\d+)([+-]\d+)?$/.exec(m.d); let total = +(x[3] || 0); for (let i = 0; i < +x[1]; i++) total += die(+x[2]); out({ e: 'roll', n: ++n, by: 'dm', name: 'DM', label: m.d, total, dmg: null, target: null }); },
    };
    const busy = (x, y) => (map && !'.~+'.includes((map.tiles[y] || '')[x] || ' ')) || d.tokens.some((t) => t.x === x && t.y === y && t.hp > 0);
    function sit() { seated = true; on.you({ t: 'you', role: 'dm', id: 'dm', code: '4821', tok: '', key: 'ABC234' }); on.room(copy(room())); state(); }
    function send(m) {
      later(() => {
        if (m.t === 'act') {
          if (m.a === 'undo') { if (!undo.length) return on.err('no'); d = JSON.parse(undo.pop()); out({ e: 'undo' }); return state(); }
          const was = JSON.stringify(d), code = DO[m.a](m); if (code) return on.err(code); if (JSON.stringify(d) !== was) undo.push(was); state();
        } else if (m.t === 'screen') { Object.assign(screen, m.set); on.room(copy(room())); } else if (m.t === 'kick') { heroes.splice(heroes.findIndex((h) => h.id === m.id), 1); d.tokens = d.tokens.filter((t) => t.id !== m.id); d.order = d.order.filter((o) => o.id !== m.id); d.need = d.need.filter((x) => x !== m.id); d.pending = d.pending.filter((r) => r.target !== m.id); if (d.turn === m.id) turn(); on.room(copy(room())); state(); }
        else if (m.t === 'dm' && m.key && !['ABC234'].includes(m.key)) on.err('key'); else if (m.t === 'dm' && m.code && m.code !== '4821') on.err('room'); else if (m.t === 'dm' || m.t === 'host') sit();
      });
      return true;
    }
    function begin() {
      fresh(); if (name === 'empty') { heroes.length = 0; d.tokens = d.tokens.filter((t) => t.side !== 'hero'); }
      if (['init', 'hero', 'crit', 'roll', 'rolls', 'save', 'monster', 'lost'].includes(name)) {
        d.phase = 'battle'; d.order = [['m3', 19], ['h1', 17], ['m1', 14], ['h2', 11], ['m4', 9], ['h3', 6]].filter(([id]) => find(id)).map(([id, roll]) => ({ id, roll }));
        if (name === 'init') { d.need = ['h1', 'h3']; d.order = d.order.filter((o) => !d.need.includes(o.id)); } else { d.round = 2; d.turn = name === 'monster' ? 'm3' : 'h1'; }
      }
      const foe = find('m3') ? 'm3' : 'm1';
      if (['enter', 'wrong'].includes(name)) { on.open({ seated: false }); if (name === 'wrong') on.err('key'); return; }
      sit(); on.open({ seated: true });
      if (name === 'roll' || name === 'rolls') attack('h1', 'greatsword', foe, 14); if (name === 'rolls') { attack(foe, 'scimitar', 'h1', 6); attack('h2', 'missile', foe, 0); } if (name === 'crit') attack('h1', 'greatsword', foe, 20); if (name === 'save') attack('h2', 'hands', foe, 9);
      if (['crit', 'roll', 'rolls', 'save'].includes(name)) state();
      if (name === 'token' || name === 'monster') page.pick(foe); if (name === 'lost') on.lost();
      if (name === 'tv' || name === 'mode') page.open(name); if (name === 'together') { DO.mode({ mode: 'together' }); state(); }
      if (name === 'invite' || name === 'key') page.open('invite'); if (name === 'key') page.showKey();
      if (name === 'moved') on.bye({ other: false }); if (name === 'tab') on.bye({ other: true });
      if (name === 'gone') { on.lost(); on.bye({ other: false }); on.open({ seated: false }); }
    }
    return {
      connect(o) { if (o) on = o.on; if (seated) { sit(); on.open({ seated: true }); } else later(begin, 0); },
      send(m) { if (m.t === 'peek') { later(() => on.peek({ t: 'peek', code: m.code, ok: false })); return true; } return send(m); },
      leave() { later(() => on.bye({ other: false })); }, forget() {}, awake() {},
    };
  };
})();
