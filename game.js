'use strict';
// Table Cast: the rules. One Game per room: tokens, dice, turns, fights, undo. No sockets, timers or files; messages are in docs/PROTOCOL.md.
//
// this.d    the whole game as plain JSON. Every action is compared with the state before it, and the difference is one undo step.
// this.c    roll counters. Outside undo, so a roll number is never used twice. Rolls that only the DM sees count on their own (from 1,000,001),
//           so heroes cannot notice a missing number.
// Hidden monsters: heroes must not notice them at all. They do not block a hero; one that is stood on, or shut in a door, slips to the nearest
// free square, and only the DM is told.
const S = require('./public/shared.js');
let MAPS = {}; try { MAPS = require('./public/maps.js'); } catch { /* not there yet: the small room below */ }

const TINY = { id: 'crypt', name: 'Small room', w: 12, h: 8, theme: 'crypt', props: [], monsters: [{ kind: 'goblin', x: 9, y: 2 }, { kind: 'skeleton', x: 9, y: 5 }],
  tiles: ['############', '#.....#....#', '#.....#....#', '#..~..+....#', '#..~..#....#', '#.....#....#', '#.....#....#', '############'],
  spawns: [[1, 1], [2, 1], [1, 2], [2, 2], [1, 3], [2, 3]] };
const MAX = { undo: 40, monsters: 40, spare: 8 /* squares kept free for heroes */, pending: 30, dice: 20, sides: 100, hp: 999 };
const SECRET = 1000000;

const has = (o, k) => (typeof k === 'string' || typeof k === 'number') && Object.hasOwn(o, k);
const copy = (o) => JSON.parse(JSON.stringify(o));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const key = (x, y) => x + ',' + y;
const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const isDown = (t) => t.hp <= 0;
const goodMap = (m) => !!m && Array.isArray(m.tiles) && m.tiles.length > 0 && m.tiles.every((r) => typeof r === 'string') && Array.isArray(m.spawns) && Array.isArray(m.monsters);
const kindOf = (t) => (t.side === 'hero' ? S.CLASSES : S.MONSTERS)[t.kind];
const speedOf = (t) => Math.max(0, kindOf(t).speed - (t.slow ? 2 : 0));
// What everybody may know about somebody in a fight.
const dying = (t) => t.side === 'hero' && isDown(t) && !t.stable && !t.dead;
const wake = (t) => { delete t.saves; delete t.stable; delete t.dead; delete t.rolled; };
const tagsOf = (t) => (isDown(t) ? (t.side === 'hero' ? [t.dead ? 'dead' : t.stable ? 'stable' : 'dying'] : []) : [t.slow && 'slow', t.lit && 'glow', t.helped && 'help', t.dodge && 'dodge', t.hid && 'hid', t.free && 'free', t.shield && 'shield', t.sap && 'sap', t.reacted && 'spent'].filter(Boolean));
const dexOf = (t) => S.MOD(t.side === 'hero' ? kindOf(t).abilities.dex : kindOf(t).dex);
const useKey = (a) => (a.slot ? 'slot' : a.key); // big spells share the slots
const usesOf = (k) => Object.fromEntries(k.actions.filter((a) => a.uses !== null).map((a) => [useKey(a), a.uses]));
const acOf = (t) => kindOf(t).ac + (t.shield ? 5 : 0);
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
const num = (id) => +id.slice(1);

// '2d6+1' -> { n, sides, plus }, or null.
function parseDice(s) {
  const m = typeof s === 'string' && s.length <= 16 && /^(\d{0,2})d(\d{1,3})([+-]\d{1,3})?$/i.exec(s.replace(/ /g, '')); if (!m) return null;
  const n = m[1] === '' ? 1 : +m[1], sides = +m[2], plus = +(m[3] || 0);
  return n >= 1 && n <= MAX.dice && sides >= 2 && sides <= MAX.sides ? { n, sides, plus } : null;
}

// What to put back to get from `now` to `was`: a list of [path, old value], without a value when it did not exist.
function difference(was, now) {
  const out = [], put = (p, o, k) => out.push(has(o, k) ? [[...p, k], o[k]] : [[...p, k]]);
  const each = (p, a, b, deeper) => {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (same(a[k], b[k])) continue;
      if (deeper && has(a, k) && has(b, k) && deeper(k)) deeper(k)([...p, k], a[k], b[k]); else put(p, a, k);
    }
  };
  const flat = (p, a, b) => each(p, a, b);
  each([], was, now, (k) => (k === 'tokens' ? (p, a, b) => each(p, a, b, () => flat) : k === 'rolls' ? flat : null));
  return out;
}

class Game {
  // maps: other maps than public/maps.js, for tests.
  constructor({ map = 'crypt', rand = Math.random, now = 0, maps = MAPS } = {}, bare = false) {
    Object.assign(this, { rand, now, maps, q: [], undo: [], c: { n: 0, secret: SECRET }, partial: null });
    this.d = { map: String(map), phase: 'explore', round: 0, turn: null, left: 0, acted: false, doors: {}, order: [], need: [], tokens: {}, rolls: {}, seen: [], bonus: false };
    this.setMap(); if (bare) return;
    for (const m of this.map.monsters) if (has(S.MONSTERS, m.kind) && this.roomForMonster()) {
      const t = this.addMonster(m.kind, ...(this.canStand(m.x, m.y) ? [m.x, m.y] : this.nearest(m.x, m.y))); if (m.lurk === true) t.hidden = t.lurk = true;
    }
  }
  setMap() {
    const m = this.maps && has(this.maps, this.d.map) && this.maps[this.d.map]; this.map = goodMap(m) ? m : TINY;
    this.h = this.map.tiles.length; this.w = Math.max(...this.map.tiles.map((r) => r.length));
    this.floor = this.map.tiles.join('').replace(/[^.~]/g, '').length;
  }

  // ---------------- tokens and squares ----------------
  get all() { return Object.values(this.d.tokens); }
  get heroes() { return this.all.filter((t) => t.side === 'hero'); }
  get monsters() { return this.all.filter((t) => t.side === 'monster'); }
  find(id) { return typeof id === 'string' && has(this.d.tokens, id) ? this.d.tokens[id] : null; }
  tile(x, y) { return (this.map.tiles[y] || '')[x] || ' '; }
  onMap(x, y) { return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < this.w && y < this.h; }
  open(x, y) { const c = this.tile(x, y); return c === '.' || c === '~' || (c === '+' && this.d.doors[key(x, y)] === true); }
  // Who takes up a square: every hero, and every monster that is still in the fight.
  at(x, y, not = null) { return this.all.filter((t) => t !== not && t.x === x && t.y === y && (t.side === 'hero' || !isDown(t))); }
  // seen: as a hero knows it, so hidden monsters do not count.
  canStand(x, y, { not = null, seen = false } = {}) { return this.onMap(x, y) && this.open(x, y) && !this.at(x, y, not).some((t) => !(seen && t.hidden)); }
  step(x, y, dx, dy) { return this.open(x + dx, y + dy) && (!dx || !dy || (this.open(x + dx, y) && this.open(x, y + dy))); }
  // The nearest square where somebody can stand: first by walking, else anywhere.
  nearest(x, y, o) {
    const seen = new Set([key(x, y)]), todo = [[x, y]];
    for (const [a, b] of todo) {
      if (this.canStand(a, b, o) && !(a === x && b === y)) return [a, b];
      for (const [dx, dy] of DIRS) if (this.step(a, b, dx, dy) && !seen.has(key(a + dx, b + dy))) { seen.add(key(a + dx, b + dy)); todo.push([a + dx, b + dy]); }
    }
    let best = null, far = Infinity;
    for (let b = 0; b < this.h; b++) for (let a = 0; a < this.w; a++) { const n = (a - x) ** 2 + (b - y) ** 2; if (n > 0 && n < far && this.canStand(a, b, o)) { best = [a, b]; far = n; } }
    if (!best) throw new Error('no free square on this map');
    return best;
  }
  put(t, x, y) { t.x = x; t.y = y; for (const o of this.at(x, y, t)) if (o.hidden) this.slip(o); }
  slip(t) { const from = [t.x, t.y]; [t.x, t.y] = this.nearest(t.x, t.y, { not: t }); this.emit({ e: 'move', id: t.id, path: [from, [t.x, t.y]] }, t); }

  // Shortest ways from a token to every square, at most `limit` far. Ties go to the way with fewer diagonals. Map of 'x,y' -> { x, y, cost, from }.
  ways(t, limit = Infinity) {
    const wall = new Set(this.all.filter((o) => o.side !== t.side && !isDown(o) && !(t.side === 'hero' && o.hidden)).map((o) => key(o.x, o.y)));
    const done = new Map(), todo = new Map([[key(t.x, t.y), { x: t.x, y: t.y, cost: 0, diag: 0, from: null }]]);
    while (todo.size) {
      let k = null, p = null; for (const [k2, q] of todo) if (!p || q.cost < p.cost || (q.cost === p.cost && q.diag < p.diag)) { k = k2; p = q; }
      todo.delete(k); done.set(k, p);
      for (const [dx, dy] of DIRS) {
        const x = p.x + dx, y = p.y + dy, k2 = key(x, y); if (done.has(k2) || wall.has(k2) || !this.step(p.x, p.y, dx, dy)) continue;
        const cost = p.cost + (this.tile(x, y) === '~' ? 2 : 1), diag = p.diag + (dx && dy ? 1 : 0), old = todo.get(k2);
        if (cost <= limit && (!old || cost < old.cost || (cost === old.cost && diag < old.diag))) todo.set(k2, { x, y, cost, diag, from: p });
      }
    }
    return done;
  }
  canGo(t) { return this.d.phase === 'battle' && this.d.turn === t.id ? this.d.left : speedOf(t); }
  reach(t) { return [...this.ways(t, this.canGo(t)).values()].filter((p) => p.cost > 0 && this.canStand(p.x, p.y, { not: t, seen: true })).map((p) => [p.x, p.y]); }

  // Is the straight line between the middles of two squares clear? Same answer both ways. Walls and closed doors block it, and so does the gap
  // between two walls that touch at a corner. Counted in half squares, so everything is a whole number.
  clear(a, b) {
    const ax = 2 * a.x + 1, ay = 2 * a.y + 1, bx = 2 * b.x + 1, by = 2 * b.y + 1, side = (x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), down = (b.x - a.x) * (b.y - a.y) > 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (x > x0 && y > y0 && side(2 * x, 2 * y) === 0) { // through the corner between four squares: look at the two beside the line
        const [p, q] = down ? [[x, y - 1], [x - 1, y]] : [[x, y], [x - 1, y - 1]]; if (!this.open(...p) && !this.open(...q)) return false;
      }
      if (this.open(x, y) || (x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
      const c = [side(2 * x, 2 * y), side(2 * x + 2, 2 * y), side(2 * x, 2 * y + 2), side(2 * x + 2, 2 * y + 2)];
      if (c.some((v) => v > 0) && c.some((v) => v < 0)) return false;
    }
    return true;
  }

  // ---------------- dice and events ----------------
  die(sides) { return Math.min(sides, 1 + Math.floor(this.rand() * sides)); }
  sum({ n, sides, plus }, times = 1) { let v = plus; for (let i = 0; i < n * times; i++) v += this.die(sides); return v; }
  // An event about a hidden token goes to the DM only.
  emit(ev, ...about) { this.q.push({ to: about.some((t) => t && t.hidden) ? 'dm' : null, ev }); }
  roll(o, secret) { const r = { n: secret ? ++this.c.secret : ++this.c.n, by: null, name: '', label: '', d20: null, mod: 0, total: 0, dmg: null, target: null, key: null, fx: null, ok: null, ...o }; this.q.push({ to: secret ? 'dm' : null, ev: { e: 'roll', ...r } }); return r; }

  // ---------------- who is in the game ----------------
  addHero(id, { name, cls, color } = {}) {
    if (typeof id !== 'string' || !/^h\d{1,9}$/.test(id) || !has(S.CLASSES, cls)) throw new Error('not a hero');
    if (this.find(id)) return;
    const k = S.CLASSES[cls], sp = this.map.spawns, o = { seen: true }, at = sp.find(([x, y]) => this.canStand(x, y, o)) || this.nearest(...(sp[0] || [1, 1]), o);
    const t = this.d.tokens[id] = { id, side: 'hero', kind: cls, name: String(name).slice(0, 40), color: Number.isInteger(color) ? color : 0, x: 0, y: 0, hp: k.hp, max: k.hp, hidden: false, dodge: false, uses: usesOf(k), queue: null };
    this.put(t, ...at); this.emit({ e: 'spawn', id });
    if (this.d.phase === 'battle') this.d.need.push(id); this.spot(); this.tidy();
  }
  removeHero(id) {
    const t = this.find(id); if (!t || t.side !== 'hero') return;
    delete this.d.tokens[id]; this.emit({ e: 'gone', id }); this.spot(); this.tidy();
  }
  roomForMonster() { return this.monsters.length < Math.min(MAX.monsters, this.floor - MAX.spare); }
  addMonster(kind, x, y) {
    const k = S.MONSTERS[kind]; let n = this.die(900) + 99; while (this.find('m' + n)) n = n === 999 ? 100 : n + 1; // not 1, 2, 3: a gap would give a hidden one away
    const t = this.d.tokens['m' + n] = { id: 'm' + n, side: 'monster', kind, name: k.name, color: null, x, y, hp: k.hp, max: k.hp, hidden: false, dodge: false, uses: usesOf(k), queue: null };
    this.nameIt(t); return t;
  }
  // Goblin 1, Goblin 2: numbered when heroes first see it.
  nameIt(t) {
    const base = S.MONSTERS[t.kind].name; if (t.name !== base) return;
    t.name = `${base} ${1 + Math.max(0, ...this.monsters.filter((o) => o.kind === t.kind).map((o) => +o.name.slice(base.length) || 0))}`;
  }
  // Drop everything that points to somebody who is gone (or, for the plans of heroes, hidden), then see whose turn it is.
  tidy() {
    for (const [n, r] of Object.entries(this.d.rolls)) if (!this.find(r.target)) delete this.d.rolls[n];
    for (const t of this.heroes) for (const k of ['use', 'bonus']) if (t.queue && t.queue[k] && t.queue[k].target) { const o = this.find(t.queue[k].target); if (!o || o.hidden) { const q = { ...t.queue, [k]: null }; if (!q.bonus) delete q.bonus; t.queue = q.move || q.use || q.bonus ? q : null; } }
    this.settle();
  }

  // ---------------- fog of war ----------------
  // What can be seen from a square: open squares with a clear line, found from the inside out, and the walls and doors around them.
  sight(x0, y0) {
    const doors = Object.keys(this.d.doors).sort().join(), k0 = key(x0, y0); if (!this.eyes || this.eyes.doors !== doors) this.eyes = { doors, from: new Map() };
    const had = this.eyes.from.get(k0); if (had) return had; const a = { x: x0, y: y0 }, out = new Set([k0]), no = new Set(), todo = [[x0, y0]];
    for (const [x, y] of todo) for (const [dx, dy] of DIRS) {
      const b = { x: x + dx, y: y + dy }, k = key(b.x, b.y); if (out.has(k) || no.has(k) || !this.onMap(b.x, b.y)) continue;
      if (!this.open(b.x, b.y)) out.add(k); else if (this.clear(a, b)) { out.add(k); todo.push([b.x, b.y]); } else no.add(k);
    }
    this.eyes.from.set(k0, out); return out;
  }
  // The heroes who look around: those who stand. When all are down, they all still see. Before anybody joined: the first square.
  get lookouts() { const up = this.heroes.filter((t) => !isDown(t)), [x, y] = this.map.spawns[0] || [1, 1]; return up.length ? up : this.heroes.length ? this.heroes : [{ x, y }]; }
  get inView() { const l = this.lookouts.map((t) => this.sight(t.x, t.y)); return l.length === 1 ? l[0] : new Set(l.flatMap((s) => [...s])); }
  remember(set) { this.d.seen = Array.from({ length: this.h }, (_, y) => { const row = this.d.seen[y] || ''; let r = ''; for (let x = 0; x < this.w; x++) r += row[x] === '1' || set.has(key(x, y)) ? '1' : '0'; return r; }); }
  // Heroes and the TV see a monster only while a hero sees it. Out of sight it lurks: hidden, until it is in view again.
  // One that the DM hides by hand stays hidden. One that the DM shows by hand stays (shown) until a hero has seen it.
  spot() {
    if (!this.heroes.length) return; const view = this.inView; this.remember(view);
    for (const t of this.monsters) {
      const seen = view.has(key(t.x, t.y)); if (seen) delete t.shown; else if (t.shown && !t.hidden) this.remember(new Set([[0, 0], ...DIRS].map(([x, y]) => key(t.x + x, t.y + y)))); // not on a black square
      if (t.hidden) { if (t.lurk && seen) this.show(t); } else if (!seen && !t.shown && !isDown(t)) { t.hidden = t.lurk = true; this.q.push({ to: null, ev: { e: 'gone', id: t.id } }); }
    }
  }
  show(t) {
    t.hidden = false; delete t.lurk; this.nameIt(t); this.q.push({ to: null, ev: { e: 'spawn', id: t.id } });
    if (this.d.phase === 'battle' && !isDown(t) && !this.d.order.some((o) => o.id === t.id)) this.rollInit(t); // it joins the fight
  }

  // ---------------- turns ----------------
  rollInit(t, low = false) { // low: surprised. Who starts out of hiding rolls twice as well.
    const d = this.d, mod = dexOf(t), a = this.die(20), roll = (low === !!t.hid ? a : Math[low ? 'min' : 'max'](a, this.die(20))) + mod;
    d.need = d.need.filter((id) => id !== t.id); d.order.push({ id: t.id, roll, mod });
    const hero = (o) => (o.id[0] === 'h' ? 0 : 1); d.order.sort((a, b) => (a.late || 0) - (b.late || 0) || b.roll - a.roll || b.mod - a.mod || hero(a) - hero(b) || num(a.id) - num(b.id));
    this.emit({ e: 'init', id: t.id, roll, name: t.name }, t);
  }
  awake(id) { const t = this.find(id); return !!t && !isDown(t); }
  acts(id) { const t = this.find(id); return !!t && (!isDown(t) || (dying(t) && !t.rolled)); } // who is dying has a turn too: for a death save
  // The next one in the order who is still standing. Counts a round when it starts from the top again.
  advance() { this.pass(this.d.order.findIndex((o) => o.id === this.d.turn)); }
  pass(at) { // the turn goes to the first one after this place
    const d = this.d, n = d.order.length, was = this.find(d.turn); d.light = d.cast = false; d.round = Math.max(1, d.round); if (was) { if (was.hid && !this.unseen(was)) delete was.hid; for (const x of this.all) if (x.vex && x.vex.by === was.id && x.vex.round < d.round) delete x.vex; delete was.free; delete was.rolled; } // it lasts until the end of the turn
    for (let i = 1; i <= n; i++) {
      const j = at + i, o = d.order[j % n], { id } = o; if (!this.acts(id)) continue;
      if (at >= 0 && j >= n) { d.round++; for (const x of d.order) delete x.held; } // what was held and not used is lost
      const t = this.find(id), { held } = o; delete o.held; d.turn = id; for (const x of this.all) { if (x.slow === id) delete x.slow; if (x.helped === id) delete x.helped; if (x.sap === id) delete x.sap; delete x.sneaked; }
      d.left = held ? held.left : speedOf(t); d.acted = held ? held.acted : false; d.bonus = held ? !!held.bonus : false; if (!held) { t.dodge = false; delete t.free; delete t.reacted; delete t.shield; } else if (held.free) t.free = true; // after a hold it is still the same turn
      this.emit({ e: 'turn', id, round: d.round }, t); return;
    }
    d.turn = null; d.left = 0; d.acted = d.bonus = false;
  }
  // Hold: the rest of this turn comes at the bottom of the list, and the hero stays there. Once a round, and only if somebody they can see comes after them.
  cantHold(t) {
    const d = this.d; if (d.phase !== 'battle') return 'no'; if (d.turn !== t.id) return 'turn'; if (isDown(t)) return 'down';
    const at = d.order.findIndex((o) => o.id === t.id); if (d.order[at].waited === d.round || (d.acted && !d.left)) return 'used';
    return d.order.slice(at + 1).some((o) => this.awake(o.id) && !this.find(o.id).hidden) ? null : 'no';
  }
  hold(t) {
    const no = this.cantHold(t); if (no) return no;
    const d = this.d, at = d.order.findIndex((o) => o.id === t.id), [o] = d.order.splice(at, 1);
    d.order.push({ ...o, late: 1 + Math.max(0, ...d.order.map((x) => x.late || 0)), waited: d.round, held: { left: d.left, acted: d.acted, bonus: d.bonus, ...(t.free ? { free: true } : {}) } });
    this.emit({ e: 'hold', id: t.id }, t); this.pass(at - 1); return null;
  }
  // After every change: a fight that can start does, and nobody who is gone or down keeps the turn.
  settle() {
    const d = this.d; if (d.phase !== 'battle') return;
    d.need = d.need.filter((id) => this.find(id));
    for (const id of [...d.need]) if (!this.awake(id)) this.rollInit(this.find(id)); // nobody waits for a hero who is down
    const ready = d.order.some((o) => this.acts(o.id));
    if (d.round === 0 ? !d.need.length && ready : !this.acts(d.turn) && (ready || d.turn !== null)) this.advance();
    d.order = d.order.filter((o) => this.find(o.id));
  }

  // ---------------- actions ----------------
  // Null, or an error code and then nothing has changed. One exception: 'go' does what it can, and the code says what it could not.
  act(who, msg, now) {
    if (Number.isFinite(now)) this.now = now;
    if (!msg || typeof msg !== 'object' || typeof msg.a !== 'string') return 'bad';
    const dm = who === 'dm', t = dm ? null : this.find(who); if (!dm && (!t || t.side !== 'hero')) return 'bad';
    if (dm && msg.a === 'undo') return this.back();
    const was = JSON.stringify(this.d), sent = this.q.length; this.partial = null;
    const code = dm ? this.dmAct(msg) : this.heroAct(t, msg);
    if (code) { this.d = JSON.parse(was); this.q.length = sent; return code; }
    this.spot(); this.tidy();
    if (msg.a !== 'queue') { // a plan alone is not a step, also when 'go' only clears it
      const step = difference(JSON.parse(was), this.d); if (step.some(([path]) => path[2] !== 'queue')) this.undo.push(step); if (this.undo.length > MAX.undo) this.undo.shift();
    }
    return this.partial;
  }
  myTurn(t) { return isDown(t) ? 'down' : this.d.phase === 'battle' && this.d.turn !== t.id ? 'turn' : null; }
  heroAct(t, m) {
    const d = this.d;
    switch (m.a) {
      case 'move': return this.myTurn(t) || this.walk(t, m.x, m.y);
      case 'door': return this.myTurn(t) || this.door(m.x, m.y, t);
      case 'use': return this.myTurn(t) || this.use(t, m.key, m.target);
      case 'end': if (d.phase !== 'battle') return 'no'; if (d.turn !== t.id) return 'turn'; if (dying(t) && !t.rolled) return this.deathSave(t); this.advance(); return null;
      case 'save': if (d.phase !== 'battle' || !dying(t)) return 'no'; if (d.turn !== t.id) return 'turn'; return t.rolled ? 'used' : this.deathSave(t);
      case 'hold': return this.hold(t);
      case 'cheer': if (d.phase !== 'battle' || !t.stable || !isDown(t) || t.cheered === d.round) return 'no'; if (!Number.isInteger(m.n) || !S.CHEERS[m.n]) return 'bad'; t.cheered = d.round; this.emit({ e: 'cheer', id: t.id, name: t.name, text: S.CHEERS[m.n] }); return null;
      case 'react': return this.react(t, m.roll);
      case 'init': if (d.phase !== 'battle') return 'no'; if (!d.need.includes(t.id)) return 'used'; this.rollInit(t); return null;
      case 'dice': return this.dice(m.d, t.id, t.name, false);
      case 'roll': return this.check(t, m);
      case 'queue': return this.plan(t, m);
      case 'go': return this.go(t);
      default: return 'bad';
    }
  }
  dmAct(m) {
    const d = this.d, t = this.find(m.id);
    switch (m.a) {
      case 'battle': return m.surprise != null && typeof m.surprise !== 'boolean' ? 'bad' : this.battle(m.surprise === true);
      case 'peace':
        if (d.phase !== 'battle') return 'no'; if (![undefined, null, 'won', 'flee', 'lost'].includes(m.why)) return 'bad';
        { const foes = this.monsters.filter((x) => !x.hidden && !isDown(x)), fell = [...new Set(d.fell || [])].map((id) => this.find(id)).filter((x) => x && isDown(x) && !x.hidden), why = m.why || (this.heroes.length && this.heroes.every(isDown) ? 'lost' : fell.some((x) => x.side === 'monster') && !foes.length ? 'won' : null); d.fell = [];
          this.emit({ e: 'peace', why, fell: fell.filter((x) => x.side === 'monster' || x.dead).map((x) => x.name), out: fell.filter((x) => x.side === 'hero' && !x.dead).map((x) => x.name), fled: why === 'flee' ? foes.map((x) => x.name) : [] }); if (why === 'flee') for (const x of foes) delete d.tokens[x.id]; }
        Object.assign(d, { phase: 'explore', round: 0, turn: null, left: 0, acted: false, bonus: false, order: [], need: [] }); for (const h of this.all) { h.dodge = false; h.queue = null; delete h.noisy; delete h.free; delete h.reacted; delete h.slow; delete h.shield; delete h.lit; delete h.helped; delete h.edge; delete h.hid; delete h.sneaked; delete h.sap; delete h.vex; delete h.edgeWhy; if (dying(h)) { wake(h); h.stable = true; } } // no more danger: friends look after who is down
        this.tidy(); return null;
      case 'next':
        if (d.phase !== 'battle') return 'no';
        // Before the first turn this starts the fight without the heroes who have not rolled; they can still roll later.
        if (d.round === 0 && !d.order.some((o) => this.awake(o.id))) for (const id of [...d.need]) this.rollInit(this.find(id));
        if (!d.order.some((o) => this.acts(o.id))) return 'no';
        { const o = this.find(d.turn); if (o && dying(o) && !o.rolled) return this.deathSave(o); } // the player did not roll: the dice do not wait
        this.advance(); return null;
      case 'init':
        if (!t) return 'bad'; if (d.phase !== 'battle') return 'no'; if (!d.need.includes(t.id)) return 'used';
        this.rollInit(t); return null;
      case 'move': if (m.free !== undefined && m.free !== null && typeof m.free !== 'boolean') return 'bad'; return t ? this.walk(t, m.x, m.y, true, m.free === true) : 'bad';
      case 'door': return this.door(m.x, m.y, null);
      case 'use': return !t || t.side !== 'monster' ? 'bad' : isDown(t) ? 'down' : this.use(t, m.key, m.target);
      case 'hp': return t ? this.changeHp(t, m.by) : 'bad';
      case 'spawn': {
        if (!has(S.MONSTERS, m.kind) || typeof m.kind !== 'string' || !this.onMap(m.x, m.y)) return 'bad';
        if (!this.canStand(m.x, m.y)) return 'blocked'; if (!this.roomForMonster()) return 'no';
        const n = this.addMonster(m.kind, m.x, m.y); if (this.heroes.length && !this.inView.has(key(m.x, m.y))) n.hidden = n.lurk = true;
        this.emit({ e: 'spawn', id: n.id }, n); if (d.phase === 'battle' && !n.lurk) this.rollInit(n); return null;
      }
      case 'remove': if (!t || t.side !== 'monster') return 'bad'; this.emit({ e: 'gone', id: t.id }, t); delete d.tokens[t.id]; return null; // heroes leave through the room
      case 'hide':
        if (!t || t.side !== 'monster' || typeof m.on !== 'boolean') return 'bad'; if (t.hidden === m.on && !(m.on && t.lurk)) return 'no';
        if (!m.on) { this.show(t); t.shown = true; return null; }
        if (!t.hidden) this.q.push({ to: null, ev: { e: 'gone', id: t.id } }); delete t.shown; delete t.lurk; t.hidden = true; return null;
      case 'decide': return this.decide(m.roll, m.ok);
      case 'edge': return this.edge(m.roll, m.on, m.why);
      case 'ask': { // the DM asks for a check: it waits on the phone of one hero, or of all
        const { stat, skill } = m; if ((stat != null) === (skill != null) || (stat != null ? typeof stat !== 'string' || !has(S.ABILITIES, stat) : typeof skill !== 'string' || !has(S.SKILLS, skill))) return 'bad';
        const l = m.id === 'all' ? this.heroes.filter((x) => !isDown(x)) : t && t.side === 'hero' && !isDown(t) ? [t] : []; if (!l.length) return 'bad';
        if (m.dc != null && (!Number.isInteger(m.dc) || m.dc < 1 || m.dc > 30)) return 'bad'; for (const x of this.heroes) delete x.ask; d.asked = { what: stat != null ? S.ABILITIES[stat] : skill, dc: m.dc || null, for: l.map((x) => x.id), list: [] };
        for (const x of l) { x.ask = stat != null ? { stat } : { skill }; this.emit({ e: 'ask', id: x.id, name: x.name, what: d.asked.what, ...(m.id === 'all' ? { all: true } : {}) }); } return null;
      }
      case 'answer': { const x = d.asked && d.asked.list.find((y) => y.id === m.id && y.ok === null); if (!x || typeof m.ok !== 'boolean') return 'bad'; this.answer(x, m.ok); return null; }
      case 'asked': if (!d.asked) return 'no'; d.asked = null; for (const x of this.heroes) delete x.ask; return null; // put it away
      case 'grant': // advantage or disadvantage on their next attack, given before the dice
        if (!t || ![null, 'adv', 'dis'].includes(m.on)) return 'bad'; if (d.phase !== 'battle' || ((t.edge || null) === m.on && !(m.on && m.why && m.why !== t.edgeWhy)) || (m.why != null && (typeof m.why !== 'string' || !m.why.trim() || m.why.length > 40))) return 'no'; delete t.edgeWhy; if (m.on) { t.edge = m.on; if (m.why) t.edgeWhy = m.why.trim(); } else delete t.edge; return null;
      case 'dice': return m.secret !== undefined && m.secret !== null && typeof m.secret !== 'boolean' ? 'bad' : this.dice(m.d, 'dm', 'DM', m.secret === true);
      default: return 'bad';
    }
  }

  battle(surprise = false) {
    const d = this.d; if (d.phase === 'battle' || !this.all.some((t) => !isDown(t))) return 'no';
    d.fell = []; Object.assign(d, { phase: 'battle', round: 0, turn: null, left: 0, acted: false, bonus: false, order: [], need: this.heroes.map((t) => t.id) });
    for (const t of this.all) delete t.noisy; this.emit({ e: 'battle', ...(surprise ? { surprise } : {}) }); for (const t of this.monsters) if (!isDown(t) && !t.lurk) this.rollInit(t, surprise); // those still waiting join when they are seen
    return null;
  }
  // free: the DM puts a token anywhere.
  walk(t, x, y, dm = false, free = false) {
    if (!this.onMap(x, y)) return 'bad'; if (t.x === x && t.y === y) return 'no';
    if (!this.canStand(x, y, { not: t, seen: t.side === 'hero' }) && !(t.side === 'monster' && isDown(t) && this.open(x, y))) return 'blocked';
    if (free) { const path = [[t.x, t.y], [x, y]]; this.put(t, x, y); this.went(t, path); return null; }
    if (isDown(t)) return 'down';
    let p = this.ways(t).get(key(x, y)); if (!p) return 'blocked'; if (p.cost > this.canGo(t)) return 'far';
    if (this.d.phase === 'battle' && this.d.turn === t.id) this.d.left -= p.cost;
    const path = []; for (; p; p = p.from) path.unshift([p.x, p.y]);
    const from = { x: t.x, y: t.y }; this.put(t, x, y); if (t.side === 'hero') for (const [a, b] of path) this.remember(this.sight(a, b)); // also what was seen on the way
    this.went(t, path); if (this.d.phase === 'battle' && this.d.round > 0) this.passBy(t, [[from.x, from.y], ...path.slice(1)]); return null;
  }
  // Opportunity attacks: whoever stands next to an enemy that walks away strikes once, unless that one disengaged. One reaction until their next turn.
  // Simplified: it happens by itself with the first melee weapon, and the walk goes on.
  passBy(t, path) {
    if (t.free || t.hidden) return;
    for (const o of this.all) {
      if (o.side === t.side || isDown(o) || o.hidden || o.reacted) continue; const a = kindOf(o).actions.find((q) => q.type === 'melee' && q.uses === null); if (!a || Object.keys(this.d.rolls).length >= MAX.pending) continue;
      if (path.some(([x, y], i) => path[i + 1] && dist(o, { x, y }) <= a.range && this.clear(o, { x, y }) && dist(o, { x: path[i + 1][0], y: path[i + 1][1] }) > a.range)) { o.reacted = true; this.swing(o, t, a, true); }
    }
  }
  // Tell about a move. When a monster goes out of sight, only the DM hears where to.
  went(t, path) {
    const [x, y] = path[path.length - 1], view = t.side === 'monster' && !t.hidden && !t.shown && this.heroes.length ? this.inView : null, n = view && !view.has(key(x, y)) ? path.findIndex(([a, b]) => !view.has(key(a, b))) : -1;
    if (n >= 0) { if (n > 1) this.emit({ e: 'move', id: t.id, path: path.slice(0, n) }); this.q.push({ to: 'dm', ev: { e: 'move', id: t.id, path: path.slice(Math.max(0, n - 1)) } }); } else this.emit({ e: 'move', id: t.id, path }, t);
  }
  // by: the hero at the door, or null for the DM.
  door(x, y, by) {
    if (!this.onMap(x, y) || this.tile(x, y) !== '+') return 'bad'; if (by && dist(by, { x, y }) > 1) return 'far';
    const k = key(x, y), open = this.d.doors[k] !== true;
    if (!open) {
      const here = this.all.filter((t) => t.x === x && t.y === y); if (here.some((t) => !(by && t.hidden))) return 'blocked';
      delete this.d.doors[k]; for (const t of here) this.slip(t); for (const t of this.monsters) delete t.shown; // what the DM had shown goes out of sight too, if nobody sees it
    } else this.d.doors[k] = true;
    this.emit({ e: 'door', x, y, open, ...(by ? { by: by.id } : {}) }); return null;
  }
  // Who an action is aimed at: { a, o } or an error code.
  aim(t, k, target) {
    const a = typeof k === 'string' && kindOf(t).actions.find((x) => x.key === k); if (!a) return 'bad';
    if (a.type === 'self' || a.range === 0) { if (target !== undefined && target !== null && target !== t.id) return 'bad'; } else if (target === undefined || target === null) { if (a.type !== 'heal') return 'bad'; }
    const o = a.type === 'self' || a.range === 0 || target === undefined || target === null ? t : this.find(target);
    if (!o || (o.hidden && t.side === 'hero') || (a.type !== 'help' && (o.side === t.side) !== (a.type === 'heal' || a.type === 'self'))) return 'bad';
    if (a.type === 'help' && o.side === t.side) return o === t ? 'bad' : dying(o) ? { a, o } : 'no'; if (a.type === 'heal' && o.dead) return 'no';
    if (a.react) return 'no'; if (a.uses !== null && !(t.uses[useKey(a)] > 0)) return 'used';
    if (isDown(o) && a.type !== 'heal') return 'down';
    return { a, o };
  }
  use(t, k, target) {
    const d = this.d, mine = d.phase === 'battle' && d.turn === t.id, aim = this.aim(t, k, target); if (typeof aim === 'string') return aim;
    const { a, o } = aim, hero = t.side === 'hero';
    // One action a turn. Outside a fight: one attack at a time, until the DM has decided. The DM may let a monster act again.
    if (hero && (mine ? (a.bonus ? d.bonus : d.acted) : Object.values(d.rolls).some((r) => r.by === t.id))) return 'used';
    if ((a.type === 'self' || a.type === 'help') && a.key !== 'hide' && d.phase !== 'battle') return 'no'; if (a.off && (!mine || !d.light)) return 'no'; if (mine && a.slot && d.cast) return 'used'; // one spell slot a turn
    if (dist(t, o) > a.range) return 'far'; if (!this.clear(t, o)) return 'blocked';
    const attack = !['self', 'heal', 'help'].includes(a.type);
    if (a.type === 'heal' && o.hp >= o.max) return 'no'; if (attack && Object.keys(d.rolls).length >= MAX.pending) return 'no';

    if (a.key === 'hide' && (t.hid || t.noisy || !this.unseen(t))) return 'no';
    if (mine) { if (a.bonus) d.bonus = true; else d.acted = true; if (a.light) d.light = true; if (a.slot) d.cast = true; } if (a.uses !== null) t.uses[useKey(a)]--;
    if (a.type === 'self') { if (a.key === 'dash') { if (mine) d.left += speedOf(t); } else if (a.key === 'disengage') t.free = true; else if (a.key === 'hide') { const d20 = this.die(20), mod = this.skillOf(t, 'Stealth'); this.roll({ by: t.id, name: t.name, label: 'Hide: Stealth, 15 or more', d20, mod, total: d20 + mod }); if (d20 + mod >= 15) t.hid = true; else if (d.phase !== 'battle') t.noisy = true; /* one try before a fight */ return null; } else t.dodge = true; this.emit({ e: 'self', id: t.id, key: a.key, name: a.name }, t); return null; }
    if (a.type === 'help') {
      if (o.side !== t.side) { o.helped = t.id; this.emit({ e: 'self', id: t.id, key: 'help', name: `Help against ${o.name}` }, t); return null; }
      const d20 = this.die(20), mod = this.skillOf(t, 'Medicine'); this.roll({ by: t.id, name: t.name, label: `First aid for ${o.name}: Medicine, 10 or more`, d20, mod, total: d20 + mod });
      if (d20 + mod >= 10) { wake(o); o.stable = true; this.emit({ e: 'save', id: o.id, end: 'stable' }, o); } return null;
    }
    if (a.type === 'heal') { const n = this.sum(parseDice(a.dmg)); this.heal(o, n, t, a.name); return null; }
    if (!a.cone) { this.swing(t, o, a); return null; }
    const dmg = Math.max(0, this.sum(parseDice(a.dmg))); // one roll of damage for everybody in the flames
    for (const x of this.all) if (x === o || (x !== t && !isDown(x) && S.cone(t, o, a.range, x) && this.clear(t, x))) if (Object.keys(d.rolls).length < MAX.pending) this.swing(t, x, a, false, dmg);
    return null;
  }
  // A hero at 0 hit points, on their turn: 10 or more is a success. Three of either decide. A 20 brings them back at once, a 1 counts twice.
  deathSave(t) {
    const d20 = this.die(20), s = { ok: 0, bad: 0, ...t.saves }; if (d20 >= 10) s.ok++; else s.bad += d20 === 1 ? 2 : 1;
    this.roll({ by: t.id, name: t.name, label: 'Death save', d20, total: d20 }); let end = null;
    if (d20 === 20) { end = 'up'; wake(t); t.hp = 1; } else if (s.ok >= 3) { end = 'stable'; wake(t); t.stable = true; } else if (s.bad >= 3) { end = 'dead'; wake(t); t.dead = true; } else t.saves = s;
    this.emit({ e: 'save', id: t.id, d20, ok: Math.min(3, s.ok), bad: Math.min(3, s.bad), end }, t); if (end !== 'up') { t.rolled = true; this.advance(); } return null;
  }
  skillOf(t, skill) { const k = kindOf(t); return S.skill(k, skill); }
  unseen(t, p = t) { return !this.all.some((x) => x.side !== t.side && !isDown(x) && !x.hidden && this.clear(x, p)); }
  // Sneak Attack: added or taken away again each time the dice of an attack change.
  sneak(r) {
    const by = this.find(r.by), o = this.find(r.target), a = by && kindOf(by).actions.find((x) => x.key === r.key); if (!a || !a.sneak) return;
    if (r.sneak) { r.dmg -= r.sneak; delete r.sneak; } if (by.sneaked || r.dis || (!r.adv && !this.all.some((x) => x !== by && x.side === by.side && !isDown(x) && dist(x, o) <= 1))) return;
    r.sneak = this.sum(parseDice(a.sneak), r.crit ? 2 : 1); r.dmg += r.sneak; if (r.adv) delete r.pal; else r.pal = this.all.find((x) => x !== by && x.side === by.side && !isDown(x) && dist(x, o) <= 1).name;
  }
  // Roll an attack. It waits for the DM. opp: an opportunity attack.
  swing(t, o, a, opp = false, dmg = null) {
    const d = this.d, dice = parseDice(a.dmg);
    const r = { by: t.id, name: t.name, label: a.name, target: o.id, key: a.key, fx: a.fx, ok: true, ...(opp ? { opp } : {}), ...(a.half ? { half: true } : {}), ...(a.save ? { save: true } : {}), ...(a.graze ? { graze: a.graze } : {}), ...(a.dmgType && kindOf(o).weak === a.dmgType ? { weak: true } : {}) }; let times = 1;
    if (a.hit !== null) {
      r.d20 = this.die(20); r.dice = [r.d20]; const close = a.range > 1 && this.all.some((x) => x.side !== t.side && !isDown(x) && !x.hidden && dist(x, t) <= 1);
      const ally = o.helped && o.helped !== t.id && t.side === 'hero' ? this.find(o.helped) : null, glow = !!o.lit, vex = !!o.vex && o.vex.by === t.id, sap = !!t.sap, lit = glow || !!ally || !!t.hid || vex; if (vex) delete o.vex; delete t.sap; delete o.lit; if (ally) delete o.helped; // both cancel out
      const wall = a.range > 1 && this.all.find((x) => x !== t && x !== o && !isDown(x) && !x.hidden && S.cover(t, o, x)); if (wall) r.cover = wall.name;
      const gift = t.edge, giftWhy = t.edgeWhy; delete t.edge; delete t.edgeWhy; const up = lit || gift === 'adv', low = !!(o.dodge || o.hid || close || sap || gift === 'dis'), hid = t.hid; delete t.hid;
      if (low !== up) { r.dice.push(this.die(20)); r.d20 = Math[up ? 'max' : 'min'](...r.dice); r[up ? 'adv' : 'dis'] = true; r.why = gift === (up ? 'adv' : 'dis') ? giftWhy || 'the DM gave it' : up ? (glow ? 'the target glows' : ally ? `${ally.name} helps` : hid ? 'out of hiding' : 'the last hit opened its guard') : o.dodge ? 'the target dodges' : o.hid ? 'the target hides' : sap && !close ? 'a hard blow just before' : 'an enemy is too close to aim well'; }
      r.mod = a.hit; r.total = r.d20 + r.mod; r.ok = r.d20 === 20 || (r.d20 !== 1 && r.total >= acOf(o) + (r.cover ? 2 : 0));
      if (r.d20 === 20) { r.crit = true; times = 2; }
    } else if (a.save) { // here the d20 is the target's
      const st = a.save.stat; r.d20 = this.die(20); r.mod = o.side === 'hero' ? S.MOD(kindOf(o).abilities[st]) : st === 'dex' ? dexOf(o) : 0;
      r.total = r.d20 + r.mod; r.ok = r.total < a.save.dc; r.label = `${a.name}: ${S.ABILITIES[st]} save, ${a.save.dc} or more`;
    }
    r.dmg = dmg ?? Math.max(0, this.sum(dice, times)); if (r.d20 == null) r.total = r.dmg;
    this.sneak(r); const done = this.roll(r, !!t.hidden || !!o.hidden); d.rolls[done.n] = done;
  }
  // The DM gives an attack that waits advantage ('adv') or disadvantage ('dis'), or takes it back (null). The second die is rolled once.
  edge(n, on, why) {
    if (typeof n !== 'number' || !has(this.d.rolls, n) || ![null, 'adv', 'dis'].includes(on) || (why !== undefined && why !== null && (typeof why !== 'string' || !why.trim() || why.length > 40))) return 'bad'; const r = this.d.rolls[n], by = this.find(r.by), o = this.find(r.target), a = by && kindOf(by).actions.find((x) => x.key === r.key);
    if (!r.dice || !a) return 'no'; if ((r.adv ? 'adv' : r.dis ? 'dis' : null) === on && !(on && why && why !== r.why)) return 'no';
    if (on && r.dice.length < 2) r.dice.push(this.die(20)); delete r.adv; delete r.dis; delete r.why; r.d20 = !on ? r.dice[0] : Math[on === 'adv' ? 'max' : 'min'](...r.dice); if (on) { r[on] = true; if (why) r.why = why.trim(); }
    if (r.sneak) { r.dmg -= r.sneak; delete r.sneak; } r.total = r.d20 + r.mod; r.ok = r.d20 === 20 || (r.d20 !== 1 && r.total >= acOf(o) + (r.cover ? 2 : 0)); const crit = r.d20 === 20;
    if (crit && !r.crit) { r.plain = r.dmg; r.dmg += this.sum({ ...parseDice(a.dmg), plus: 0 }); r.crit = true; } else if (!crit && r.crit) { r.dmg = r.plain ?? Math.max(0, this.sum(parseDice(a.dmg))); delete r.crit; }
    this.sneak(r); this.emit({ e: 'roll', ...r, again: on || 'plain' }, by, o); return null;
  }
  // Shield: the answer to an attack that would hit, before the DM has decided.
  react(t, n) {
    const r = typeof n === 'number' && has(this.d.rolls, n) ? this.d.rolls[n] : null, a = kindOf(t).actions.find((x) => x.react); if (!r || !a || r.target !== t.id) return 'bad';
    if (isDown(t)) return 'down'; if (t.reacted || !(t.uses[useKey(a)] > 0)) return 'used'; if (!r.dice || !r.ok || r.crit) return 'no';
    t.uses[useKey(a)]--; t.reacted = t.shield = true; for (const x of Object.values(this.d.rolls)) if (x.target === t.id && x.dice && !x.crit) x.ok = x.total >= acOf(t) + (x.cover ? 2 : 0);
    this.emit({ e: 'shield', id: t.id, ok: !r.ok }, t); return null;
  }
  decide(n, ok) {
    if (typeof n !== 'number' || typeof ok !== 'boolean' || !has(this.d.rolls, n)) return 'bad';
    const r = this.d.rolls[n], o = this.find(r.target), by = this.find(r.by), seen = by && !by.hidden ? by.id : null; delete this.d.rolls[n];
    const from = this.q.length;
    if (!ok && r.half && r.dmg > 1) this.hurt(o, Math.floor(r.dmg / 2), { by: seen, fx: r.fx, n, half: true });
    else if (!ok && r.graze) this.hurt(o, r.graze, { by: seen, fx: r.fx, n, graze: true });
    else if (!ok) this.emit({ e: 'miss', by: by ? by.id : null, target: o.id, fx: r.fx, n, ...(r.save ? { save: true } : {}) }, by, o);
    else { if (r.sneak && by) { if (by.sneaked) r.dmg -= r.sneak; by.sneaked = true; } const a = by && kindOf(by).actions.find((x) => x.key === r.key), slow = !!(a && a.slow && this.d.phase === 'battle' && o.hp > r.dmg); this.hurt(o, r.weak ? r.dmg * 2 : r.dmg, { by: seen, fx: r.fx, n, ...(slow ? { slow } : {}), ...(r.weak ? { weak: true } : {}) }); if (a && a.slow && !isDown(o) && this.d.phase === 'battle') o.slow = by.id; if (a && a.lit && !isDown(o)) o.lit = true; if (a && a.sap && !isDown(o) && this.d.phase === 'battle') o.sap = by.id; if (a && a.vex && !isDown(o) && this.d.phase === 'battle') o.vex = { by: by.id, round: this.d.round }; } // a hit shows in the hero's HP anyway, but not who did it
    if (n <= this.c.n && !this.q.slice(from).some((x) => x.to === null && x.ev.n === n)) this.q.push({ to: null, ev: { e: 'settled', n } }); // it went out of sight meanwhile: everybody saw the dice, so tell that it is over, not how
    return null;
  }
  hurt(o, dmg, { by, fx, ...more }) { // more: n, the roll this answers; slow, half: what else to tell
    const was = o.hp; o.hp = Math.max(0, o.hp - dmg); this.emit({ e: 'hit', by, target: o.id, fx, dmg, ...more }, o);
    if (was > 0 && isDown(o)) { o.dodge = false; if (o.side === 'hero') { wake(o); o.queue = null; if (this.d.phase !== 'battle') o.stable = true; else if (this.d.turn === o.id) o.rolled = true; } if (this.d.phase === 'battle') (this.d.fell = this.d.fell || []).push(o.id); this.emit({ e: 'down', id: o.id }, o); }
  }
  heal(o, n, by, label) {
    const was = o.hp; o.hp = Math.min(o.max, o.hp + n); if (o.side === 'hero') wake(o);
    this.emit({ e: 'heal', by: by && !by.hidden ? by.id : null, target: o.id, n: o.side === 'hero' ? o.hp - was : n, ...(label ? { label } : {}) }, o);
    if (was > 0 || o.side === 'hero') return;
    if (this.at(o.x, o.y, o).length || !this.open(o.x, o.y)) { const from = [o.x, o.y]; [o.x, o.y] = this.nearest(o.x, o.y, { not: o }); this.went(o, [from, [o.x, o.y]]); } // somebody stands where it fell
    if (this.d.phase === 'battle' && !this.d.order.some((x) => x.id === o.id)) this.rollInit(o);
  }
  changeHp(t, by) {
    if (!Number.isInteger(by) || !by || Math.abs(by) > MAX.hp) return 'bad'; if (by > 0 ? t.hp >= t.max : isDown(t)) return 'no';
    if (by > 0) this.heal(t, by, null); else this.hurt(t, -by, { by: null, fx: 'smash' });
    return null;
  }
  dice(s, by, name, secret) {
    const p = parseDice(s); if (!p) return 'bad';
    const total = this.sum(p), label = `${p.n}d${p.sides}${p.plus ? (p.plus > 0 ? '+' : '') + p.plus : ''}`;
    this.roll({ by, name, label, mod: p.plus, total, d20: p.n === 1 && p.sides === 20 ? total - p.plus : null }, secret); return null;
  }
  // The answer to a check that the DM asked for.
  answer(x, ok) { x.ok = ok; const h = this.find(x.id); if (ok && h && this.d.asked.what === 'Stealth' && this.d.phase !== 'battle') h.hid = true; this.emit({ e: 'answer', id: x.id, name: x.name, what: this.d.asked.what, total: x.total, ok }); }
  check(t, { stat, skill }) {
    const k = kindOf(t); if ((stat != null) === (skill != null)) return 'bad'; if (stat != null ? typeof stat !== 'string' || !has(S.ABILITIES, stat) : typeof skill !== 'string' || !has(S.SKILLS, skill)) return 'bad';
    const mod = stat != null ? S.MOD(k.abilities[stat]) : S.skill(k, skill), d20 = this.die(20);
    const q = t.ask && t.ask.stat == stat && t.ask.skill == skill; if (q) delete t.ask;
    this.roll({ by: t.id, name: t.name, label: stat != null ? S.ABILITIES[stat] : skill, d20, mod, total: d20 + mod });
    if (q && this.d.asked) { const x = { id: t.id, name: t.name, total: d20 + mod, ok: null }; this.d.asked.list.push(x); if (this.d.asked.dc) this.answer(x, x.total >= this.d.asked.dc); } return null;
  }
  plan(t, { move, use, bonus }) {
    const q = { move: null, use: null };
    if (move != null) { if (!Array.isArray(move) || move.length !== 2 || !this.onMap(...move)) return 'bad'; if (!'.~+'.includes(this.tile(...move))) return 'blocked'; q.move = [...move]; }
    for (const [k, u] of [['use', use], ['bonus', bonus]]) if (u != null) { if (typeof u !== 'object') return 'bad'; const aim = this.aim(t, u.key, u.target); if (typeof aim === 'string') return aim; if (k === 'bonus' && !aim.a.bonus) return 'bad'; q[k] = { key: aim.a.key, target: aim.o === t ? null : aim.o.id }; }
    t.queue = q.move || q.use || q.bonus ? q : null; return null;
  }
  // The part that could not be done stays in the plan.
  go(t) {
    if (this.d.phase !== 'battle' || this.d.turn !== t.id) return 'turn'; if (!t.queue) return 'no';
    const { move, use, bonus } = t.queue, there = move && t.x === move[0] && t.y === move[1];
    const c1 = move && !there ? this.walk(t, ...move) : null, c2 = use ? this.use(t, use.key, use.target) : null, c3 = bonus ? this.use(t, bonus.key, bonus.target) : null;
    if ((c1 || !move) && (c2 || !use) && (c3 || !bonus)) return c1 || c2 || c3;
    t.queue = c1 || c2 || c3 ? { move: c1 ? move : null, use: c2 ? use : null, ...(c3 ? { bonus } : {}) } : null; this.partial = c1 || c2 || c3; return null;
  }

  // Undo the last step. Heroes who joined or left since then stay as they are.
  back() {
    const step = this.undo.pop(); if (!step) return 'no';
    for (const [path, ...old] of step) {
      let o = this.d; for (const k of path.slice(0, -1)) o = o && has(o, k) ? o[k] : null; if (!o) continue; // that hero left
      const k = path[path.length - 1]; if (old.length) o[k] = copy(old[0]); else delete o[k];
    }
    this.q.push({ to: null, ev: { e: 'undo' } }); this.repair(); return null;
  }
  // Fit together what may not match: after an undo past somebody's arrival, or a save from before the map changed.
  repair() {
    const d = this.d; for (const k of Object.keys(d.doors)) if (this.tile(...k.split(',').map(Number)) !== '+') delete d.doors[k];
    const rank = (t) => (t.hidden ? 2 : t.side === 'hero' ? 1 : 0), done = [];
    for (const t of this.all.sort((a, b) => rank(a) - rank(b) || num(a.id) - num(b.id))) {
      const solid = t.side === 'hero' || !isDown(t);
      if (!this.open(t.x, t.y) || (solid && done.some((o) => o.x === t.x && o.y === t.y))) [t.x, t.y] = this.nearest(t.x, t.y, { not: t });
      if (solid) done.push(t);
    }
    if (d.phase === 'battle') for (const t of this.heroes) if (!d.need.includes(t.id) && !d.order.some((o) => o.id === t.id)) d.need.push(t.id);
    if (this.heroes.length) this.remember(this.inView); this.tidy();
  }

  tick(now) { if (Number.isFinite(now)) this.now = now; } // nothing happens by the clock yet

  // ---------------- what everybody sees ----------------
  view(who) {
    const d = this.d, dm = who === 'dm', me = !dm && this.find(who), sees = (id) => { const t = this.find(id); return !!t && (dm || !t.hidden); };
    const tokens = this.all.filter((t) => dm || !t.hidden).sort((a, b) => (a.side === b.side ? num(a.id) - num(b.id) : a.side === 'hero' ? -1 : 1)).map((t) => ({
      id: t.id, side: t.side, kind: t.kind, name: t.name, color: t.color, x: t.x, y: t.y, down: isDown(t), hurt: isDown(t) ? 3 : t.hp >= t.max ? 0 : t.hp > t.max / 2 ? 1 : 2,
      ...(dm || t.side === 'hero' ? { hp: t.hp, max: t.max } : {}), ...(dm && t.hidden ? { hidden: true } : {}), ...(dm && t.edge ? { edge: t.edge, ...(t.edgeWhy ? { edgeWhy: t.edgeWhy } : {}) } : {}), ...(tagsOf(t).length ? { tags: tagsOf(t) } : {}), ...(t.saves ? { saves: { ...t.saves } } : {}) }));
    const at = d.order.findIndex((o) => o.id === d.turn); let next = null;
    if (at >= 0) for (let i = 1; i < d.order.length && !next; i++) { const { id } = d.order[(at + i) % d.order.length]; if (this.acts(id) && sees(id)) next = id; }
    const v = { phase: d.phase, map: d.map, round: d.round, doors: { ...d.doors }, tokens, turn: sees(d.turn) ? d.turn : null, next, need: [...d.need],
      order: d.order.filter(({ id }) => sees(id) && (this.awake(id) || this.find(id).side === 'hero')).map(({ id, roll, late, held }) => ({ id, roll, ...(late ? { late: true } : {}), ...(held ? { held: true } : {}) })) };
    if (!dm) { const view = this.inView; v.fog = Array.from({ length: this.h }, (_, y) => { const row = d.seen[y] || ''; let r = ''; for (let x = 0; x < this.w; x++) r += view.has(key(x, y)) ? '2' : row[x] === '1' ? '1' : '0'; return r; }); }
    if (me && me.side === 'hero') {
      const can = !this.myTurn(me), battle = d.phase === 'battle', { held } = d.order.find((o) => o.id === me.id) || {};
      v.me = { moveLeft: can ? this.canGo(me) : 0, speed: speedOf(me), acted: battle && can && d.acted, bonus: battle && can && d.bonus, uses: { ...me.uses, ...Object.fromEntries(kindOf(me).actions.filter((a) => a.slot).map((a) => [a.key, me.uses.slot])) }, ask: me.ask || null, unseen: this.unseen(me), noisy: !!me.noisy, light: !!(can && d.light), cast: !!(battle && can && d.cast), hideAt: can && !me.hid && kindOf(me).actions.some((a) => a.key === 'hide') ? this.reach(me).filter(([x, y]) => v.fog[y][x] !== '0' && this.unseen(me, { x, y })) : [], cheered: battle && me.cheered === d.round, ac: acOf(me), canReact: !me.reacted, reach: can ? this.reach(me).filter(([x, y]) => v.fog[y][x] !== '0') : [], queue: copy(me.queue), conditions: [me.dodge && 'dodge', me.free && 'disengage', me.slow && 'slow', me.shield && 'shield', me.hid && 'hid', me.sap && 'sap'].filter(Boolean), canHold: !this.cantHold(me), held: held ? { ...held } : null };
    }
    if (dm) v.dm = { pending: copy(Object.values(d.rolls)), canUndo: this.undo.length > 0, acted: d.phase === 'battle' && d.acted, shields: this.heroes.filter((t) => t.shield).map((t) => t.id), guards: this.heroes.filter((t) => !isDown(t) && !t.reacted && t.uses.slot > 0 && kindOf(t).actions.some((a) => a.react)).map((t) => t.id) };
    const foe = dm && d.phase === 'battle' && this.find(d.turn); if (foe && foe.side === 'monster') Object.assign(v.dm, { left: d.left, bonus: d.bonus, reach: this.reach(foe), clear: this.all.filter((x) => x !== foe && this.clear(foe, x)).map((x) => x.id) }); if (dm) v.dm.asked = copy(d.asked || null); // what the monster can still do
    return v;
  }
  drain() { const q = this.q; this.q = []; return q; }

  // ---------------- saves ----------------
  save() { return copy({ v: 1, c: this.c, d: this.d, undo: this.undo }); }
  static load(o, { rand, now, maps } = {}) {
    const no = () => { throw new Error('not a saved game'); }, obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), int = Number.isInteger;
    if (!obj(o) || o.v !== 1 || !obj(o.c) || !int(o.c.n) || !int(o.c.secret) || !obj(o.d) || !Array.isArray(o.undo)) no();
    const g = new Game({ map: o.d.map, rand, now, maps }, true), d = copy(o.d); if (!Array.isArray(d.seen) || !d.seen.every((r) => typeof r === 'string')) d.seen = []; if (d.bonus === undefined) d.bonus = false; // saves from before the fog
    if (!Object.keys(g.d).every((k) => has(d, k)) || !['explore', 'battle'].includes(d.phase) || !Array.isArray(d.order) || !Array.isArray(d.need) || !obj(d.doors) || !obj(d.tokens) || !obj(d.rolls) || !int(d.round) || !int(d.left)) no();
    for (const [id, t] of Object.entries(d.tokens)) if (!obj(t) || t.id !== id || !/^[hm]\d+$/.test(id) || t.side !== (id[0] === 'h' ? 'hero' : 'monster') || !has(t.side === 'hero' ? S.CLASSES : S.MONSTERS, t.kind) || ![t.x, t.y, t.hp, t.max].every(int) || !obj(t.uses)) no();
    for (const t of Object.values(d.tokens)) if (t.side === 'hero' && !Number.isInteger(t.uses.slot) && usesOf(S.CLASSES[t.kind]).slot) t.uses.slot = 2; // from before the shared slots
    g.d = d; g.c = copy(o.c); g.undo = copy(o.undo); g.repair(); g.q = []; return g;
  }
}
module.exports = { Game };
