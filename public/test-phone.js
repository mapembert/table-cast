// The Phone tabs of the test page, and the pretend game behind /?demo=... that they show in frames the size of real devices.
// The real phone page runs in each frame. PHONE_DEMO stands in for NET, so a frame never connects to a server.
(function () {
  'use strict';
  const S = window.S;

  // ---------------- the pretend game: just enough rules to play one side ----------------
  // help: walk, isOpen and mapOf from phone.js. Names: see STATES and JOINS below. Options in the address: cls, tab, mute.
  window.PHONE_DEMO = (name, help) => {
    const { Q } = help, kind = S.CLASSES[Q.get('cls')] ? Q.get('cls') : 'fighter', cls = S.CLASSES[kind], timers = []; let on, s, room, playing = false, asDown = false;
    document.addEventListener('click', (e) => { if (e.target.closest('a[href]')) e.preventDefault(); }, true); // the ways to the TV and the DM would start a real game
    const later = (ms, fn) => timers.push(setTimeout(fn, ms)), d = (n) => 1 + Math.floor(Math.random() * n), tok = (id) => s.tokens.find((t) => t.id === id), ev = (e) => on.ev(e);
    const sum = (dice) => { const [, n, x, p] = /^(\d+)d(\d+)([+-]\d+)?$/.exec(dice); let v = +(p || 0); for (let i = 0; i < n; i++) v += d(+x); return v; };
    function seat() {
      const others = ['wizard', 'cleric', 'rogue', 'fighter'].filter((k) => k !== kind).slice(0, 2), m = (window.MAPS || {}).crypt, at = m ? [[11, 11], [10, 13], [9, 10], [14, 10], [12, 12], [15, 13]] : [[1, 1], [2, 1], [1, 2], [4, 1], [2, 2], [5, 3]];
      const hero = (id, k, n, color, p, hp) => ({ id, side: 'hero', kind: k, name: n, color, x: at[p][0], y: at[p][1], down: hp === 0, hurt: hp ? 1 : 3, hp, max: S.CLASSES[k].hp }), foe = (id, k, n, p, hurt) => ({ id, side: 'monster', kind: k, name: n, color: null, x: at[p][0], y: at[p][1], down: false, hurt });
      s = { phase: 'battle', map: 'crypt', round: 2, doors: {}, tokens: [hero('h1', kind, 'Robin', 1, 0, cls.hp - 3), hero('h2', others[0], 'Wren', 3, 1, 5), hero('h3', others[1], 'Bartholomew', 2, 2, 7), foe('m1', 'goblin', 'Goblin 1', 3, 1), foe('m2', 'goblin', 'Goblin 2', 4, 0), foe('m3', 'skeleton', 'Skeleton 1', 5, 2)],
        order: [{ id: 'm3', roll: 19 }, { id: 'h2', roll: 17 }, { id: 'h1', roll: 14 }, { id: 'm1', roll: 12 }, { id: 'h3', roll: 8 }, { id: 'm2', roll: 4 }], turn: 'm3', next: 'h2', need: [], me: { moveLeft: 0, speed: cls.speed, acted: false, uses: Object.fromEntries(cls.actions.filter((a) => a.uses).map((a) => [a.key, a.uses])), reach: [], queue: null, conditions: [] } };
      room = { t: 'room', code: '1234', base: null, dm: true, dmAway: false, heroes: s.tokens.slice(0, 3).map((t) => ({ id: t.id, name: t.name, cls: t.kind, color: t.color, away: t.id === 'h3' })), tvs: 1 };
    }
    function push() {
      const t = tok('h1'), can = !t.down && (s.phase === 'explore' || s.turn === 'h1'); if (s.phase === 'explore') s.me.moveLeft = s.me.speed; else if (!can) s.me.moveLeft = 0;
      const now = JSON.parse(JSON.stringify(s)); now.me.canHold = s.phase === 'battle' && can && s.order[s.order.length - 1].id !== 'h1' && (!s.me.acted || s.me.moveLeft > 0); now.me.reach = can ? [...help.walk(s, t.x, t.y, s.me.moveLeft, 'h1')].filter(([, v]) => v.c && !v.busy).map(([k]) => k.split(',').map(Number)) : []; on.s(now);
    }
    function turn(id) {
      s.turn = id; const i = s.order.findIndex((o) => o.id === id), up = (n) => s.order[(i + n) % s.order.length].id; let n = 1; while (tok(up(n)).down) n++; s.next = up(n); if (id === 'h1') { const { held } = s.me; Object.assign(s.me, { moveLeft: held ? held.left : s.me.speed, acted: held ? held.acted : false, bonus: held ? !!held.bonus : false, held: null, conditions: [] }); for (const o of s.order) delete o.held; }
      ev({ e: 'turn', id, round: s.round }); push(); if (playing && id !== 'h1') later(2200, () => { if (s.turn === id) turn(s.next); });
    }
    function hurt(t, n) { t.pain = (t.pain || 0) + n; const max = S.MONSTERS[t.kind].hp; t.hurt = t.pain >= max ? 3 : t.pain > max / 2 ? 2 : 1; if (t.hurt === 3) { t.down = true; ev({ e: 'down', id: t.id }); } }
    function use(key, target) {
      const a = cls.actions.find((x) => x.key === key), t = tok(target || 'h1'); const kind = a.bonus ? 'bonus' : 'acted'; if (s.me[kind]) return 'used'; for (const o of cls.actions) if ((o === a || (a.slot && o.slot)) && s.me.uses[o.key] !== undefined) s.me.uses[o.key]--; s.me[kind] = s.phase === 'battle';
      if (key === 'dash') s.me.moveLeft += s.me.speed; else if (a.type === 'self') s.me.conditions = [key];
      else if (a.type === 'heal') { const n = Math.min(t.max - t.hp, sum(a.dmg)); t.hp += n; t.hurt = t.hp < t.max ? 1 : 0; ev({ e: 'heal', by: 'h1', target: t.id, n }); }
      else { const d20 = d(20), mod = a.hit ?? 2, dmg = sum(a.dmg), ok = d20 + mod > 12; ev({ e: 'roll', n: 1, by: 'h1', name: 'Robin', label: a.name, d20, mod, total: d20 + mod, dmg, target, key, fx: a.fx, ok }); later(2600, () => { ev({ e: ok ? 'hit' : 'miss', by: 'h1', target, fx: a.fx, dmg }); if (ok) hurt(t, dmg); push(); }); }
    }
    function walkTo(x, y) {
      const t = tok('h1'), w = help.walk(s, t.x, t.y, s.me.moveLeft, 'h1'), to = w.get(x + ',' + y); if (!to || to.busy) return 'blocked'; const path = []; for (let k = x + ',' + y; k; k = w.get(k).from) path.unshift(k.split(',').map(Number));
      t.x = x; t.y = y; s.me.moveLeft -= to.c; ev({ e: 'move', id: 'h1', path });
    }
    function act(m) {
      const t = tok('h1'), check = (label, mod) => { const d20 = d(20); ev({ e: 'roll', n: 1, by: 'h1', name: 'Robin', label, d20, mod, total: d20 + mod, dmg: null, target: null }); };
      switch (m.a) {
        case 'move': return walkTo(m.x, m.y);
        case 'door': { const k = m.x + ',' + m.y; s.doors[k] = !s.doors[k]; return void ev({ e: 'door', x: m.x, y: m.y, open: s.doors[k] }); }
        case 'use': return use(m.key, m.target);
        case 'queue': s.me.queue = m.move || m.use || m.bonus ? { move: m.move, use: m.use, bonus: m.bonus } : null; return undefined;
        case 'go': { const q = s.me.queue; s.me.queue = null; return (q.move && walkTo(...q.move)) || (q.use && use(q.use.key, q.use.target)) || (q.bonus && use(q.bonus.key, q.bonus.target)) || undefined; }
        case 'hold': { const i = s.order.findIndex((o) => o.id === 'h1'), next = s.next, [o] = s.order.splice(i, 1); s.order.push({ ...o, late: true, held: true }); s.me.held = { left: s.me.moveLeft, acted: s.me.acted, bonus: s.me.bonus }; ev({ e: 'hold', id: 'h1' }); playing = true; return void turn(next); }
        case 'end': playing = true; return void turn(s.next);
        case 'roll': return void (m.stat ? check(S.ABILITIES[m.stat], S.MOD(cls.abilities[m.stat])) : check(m.skill, S.MOD(cls.abilities[S.SKILLS[m.skill]]) + (cls.skills.includes(m.skill) ? S.PROF : 0)));
        case 'dice': return void ev({ e: 'roll', n: 1, by: 'h1', name: 'Robin', label: m.d, d20: null, mod: 0, total: sum(m.d), dmg: null, target: null });
        case 'init': { const r = d(20) + S.MOD(cls.abilities.dex); s.need = ['h3']; s.order.push({ id: 'h1', roll: r }); s.order.sort((a, b) => b.roll - a.roll); ev({ e: 'init', id: 'h1', roll: r }); playing = true;
          return void later(3000, () => { s.need = []; s.order.push({ id: 'h3', roll: 3 }); s.round = 1; turn(s.order[0].id); }); }
      }
      return t ? undefined : 'bad';
    }
    const go = {
      explore() { Object.assign(s, { phase: 'explore', round: 0, order: [], turn: null, next: null }); s.tokens = s.tokens.slice(0, 3); Object.assign(tok('h1'), { x: 5, y: 11 }); Object.assign(tok('h2'), { x: 4, y: 13 }); Object.assign(tok('h3'), { x: 3, y: 11 }); s.doors = {}; },
      door() { go.explore(); Object.assign(tok('h1'), { x: 6, y: 12 }); },
      init() { Object.assign(s, { round: 0, turn: null, next: null, need: ['h1', 'h3'] }); s.order = s.order.filter((o) => !['h1', 'h3'].includes(o.id)); },
      order() { go.init(); s.need = ['h3']; s.order.splice(2, 0, { id: 'h1', roll: 14 }); },
      wait() {}, planned() { s.me.queue = { move: [12, 11], use: { key: cls.actions[0].key, target: 'm2' } }; }, next() { s.turn = 'h2'; s.next = 'h1'; }, turn() { s.turn = 'h1'; s.next = 'm1'; s.me.moveLeft = cls.speed; },
      go() { go.planned(); go.turn(); }, acted() { go.turn(); s.me.acted = s.me.bonus = true; s.me.moveLeft = 0; }, down() { asDown = true; Object.assign(tok('h1'), { hp: 0, down: true, hurt: 3 }); s.turn = 'h2'; s.next = 'm1'; }, nodm() { go.explore(); room.dm = false; }, dmaway() { room.dmAway = true; },
      lost() {}, kicked() {}, gone() {}, tab() {},
    };
    const enter = () => { on.you({ role: 'hero', id: 'h1', code: '1234', tok: '' }); on.room(room); push(); };
    const JOIN = { code: null, class: { colors: [], cls: [] }, taken: { colors: [0, 1, 3], cls: ['fighter', 'rogue', 'fighter'] }, full: { colors: [0, 1, 2, 3, 4, 5], cls: [] } };
    return {
      connect(o) {
        if (o) on = o.on; if (!s) seat();
        if (name in JOIN) return void later(0, () => on.open({ seated: false }));
        later(0, () => { if (go[name]) go[name](); else go.explore(); enter(); on.open({ seated: true }); if (name === 'lost' || name === 'gone') on.lost(); if (name === 'gone' || name === 'kicked') on.bye({ other: false }); if (name === 'tab') on.bye({ other: true }); if (asDown) later(6000, () => { Object.assign(tok('h1'), { hp: 4, down: false, hurt: 2 }); ev({ e: 'heal', by: 'h3', target: 'h1', n: 4 }); push(); }); });
      },
      send(m) {
        if (m.t === 'peek') { const p = JOIN[name] || JOIN.class; later(50, () => on.peek({ t: 'peek', code: m.code, ok: m.code !== '0000', ...p })); }
        if (m.t === 'join') later(300, () => { go.explore(); Object.assign(tok('h1'), { name: m.name, color: m.color }); room.heroes[0].color = m.color; enter(); });
        if (m.t === 'act') later(60, () => { const e = act(m); if (e) on.err(e); push(); });
        return true;
      },
      leave() { later(50, () => on.bye({ other: false })); }, forget() {}, awake() {},
    };
  };

  // ---------------- the tabs ----------------
  if (!window.TEST) return;
  const css = `.ph-row { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; align-items: center; } .ph-row > b { min-width: 5.5em; } .ph-row button { min-height: 44px; padding: 0 14px; border-radius: 8px; border: 2px solid var(--line); background: var(--panel); font-weight: 600; } .ph-row [aria-pressed=true] { background: var(--gold); border-color: var(--gold); color: #17191f; }
    .ph-frames { display: grid; gap: 26px; margin-top: 18px; } .ph-frames > div { max-width: 100%; overflow-x: auto; } .ph-frames p { margin-bottom: 6px; } .ph-frames iframe { display: block; border: 8px solid #000; border-radius: 26px; box-sizing: content-box; background: #17191f; }`;
  const SIZES = { small: ['Small phone', 320, 568], phone: ['Phone', 390, 844], side: ['Phone sideways', 844, 390] }, CLASSES = Object.entries(S.CLASSES).map(([k, c]) => [k, c.name]);
  // rows: [option, label, [[value, name]...]]. The first value of each is picked. The phone frame has sound, the tablet is silent.
  function frames(el, rows) {
    const st = Object.fromEntries(rows.map(([k, , l]) => [k, l[0][0]])); st.size = innerWidth < 500 ? 'small' : 'phone';
    el.innerHTML = `<style>${css}</style>`; const box = document.createElement('div'); box.className = 'ph-frames';
    const load = () => { const q = new URLSearchParams(Object.entries(st).filter(([k]) => k !== 'size')), [name, w, h] = SIZES[st.size], one = (n, a, b, more) => `<div><p>${n}, ${a} by ${b}</p><iframe title="${n}" width="${a}" height="${b}" src="/?${q}${more}"></iframe></div>`; box.innerHTML = one(name, w, h, '') + one('Tablet', 1024, 768, '&mute=1'); };
    for (const [k, label, list] of [...rows, ['size', 'Size', Object.entries(SIZES).map(([v, x]) => [v, x[0]])]]) {
      const row = document.createElement('div'); row.className = 'ph-row'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', label); row.innerHTML = `<b>${label}</b>`;
      for (const [v, n] of list) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.setAttribute('aria-pressed', st[k] === v); b.onclick = () => { st[k] = v; row.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); load(); }; row.append(b); }
      el.append(row);
    }
    el.append(box); load(); return () => { box.innerHTML = ''; };
  }
  const JOINS = [['class', 'From the QR code'], ['code', 'First page, no code'], ['taken', 'Colors taken'], ['full', 'Table full']];
  const STATES = [['turn', 'Your turn'], ['next', "You're next"], ['wait', 'Not your turn'], ['planned', 'Plan ready'], ['go', 'Your turn, planned'], ['acted', 'Action used'], ['init', 'Roll initiative'], ['order', 'Turn order'], ['explore', 'Exploring'], ['door', 'Next to a door'], ['down', 'Down'], ['dmaway', 'DM away'], ['nodm', 'No DM yet'], ['lost', 'Reconnecting'], ['kicked', 'Removed'], ['gone', 'Game over'], ['tab', 'Other tab']];
  TEST.add('phone/join', (el) => frames(el, [['demo', 'Show', JOINS]]));
  TEST.add('phone/sheet', (el) => frames(el, [['tab', 'Tab', [['sheet', 'Sheet'], ['bag', 'Bag'], ['act', 'Act']]], ['cls', 'Hero', CLASSES], ['demo', 'Moment', [['turn', 'In a fight'], ['explore', 'Exploring']]]]));
  TEST.add('phone/turn', (el) => frames(el, [['demo', 'Show', STATES], ['cls', 'Hero', CLASSES]]));
})();
