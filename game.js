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
const MAX = { undo: 40, badges: 12, marks: 60, say: 60, steps: 12, deed: 100, via: 60 /* squares in a path chosen one by one */, monsters: 40, spare: 8 /* squares kept free for heroes */, pending: 30, dice: 20, sides: 100, hp: 999 };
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
// The badges of badges.js: first what the game knows, then what somebody put there, then the wound. wounds: whether the hit points show. A wound put there by hand goes before the real one.
const TAGBADGE = { dead: 'dead', stable: 'stable', dying: 'dying', hid: 'sneaking', shield: 'shielded', dodge: 'dodging', slow: 'slowed', sap: 'weakened', glow: 'exposed', help: 'helped' };
function badgesOf(t, wounds, dm) {
  const own = t.badges || {}, l = tagsOf(t).filter((k) => TAGBADGE[k]).map((k) => [TAGBADGE[k]]); if (isDown(t) && t.side !== 'hero') return [];
  for (const [k, n] of Object.entries(own)) if (!l.some(([x]) => x === k) && (dm || !S.SECRET.includes(k))) l.push(k === 'exhausted' ? [k, n] : [k]);
  if (wounds && !isDown(t) && t.hp < t.max && !S.WOUNDS.some((k) => own[k])) l.push([t.hp <= t.max / 4 ? 'nearly' : t.hp <= t.max / 2 ? 'bloodied' : 'scratched']);
  return l;
}
const conOf = (t) => S.MOD(kindOf(t).abilities.con), hdOf = (t) => (Number.isInteger(t.hd) ? t.hd : 1); // Hit Dice left, 1 at level 1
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
  each([], was, now, (k) => (k === 'tokens' ? (p, a, b) => each(p, a, b, () => flat) : k === 'rolls' || k === 'mist' ? flat : null));
  return out;
}

class Game {
  // maps: other maps than public/maps.js, for tests.
  constructor({ map = 'crypt', rand = Math.random, now = 0, maps = MAPS } = {}, bare = false) {
    Object.assign(this, { rand, now, maps, q: [], undo: [], c: { n: 0, secret: SECRET }, partial: null });
    this.d = { map: String(map), phase: 'explore', round: 0, turn: null, left: 0, acted: false, doors: {}, order: [], need: [], tokens: {}, rolls: {}, seen: [], bonus: false };
    this.setMap(); if (!bare) this.people();
  }
  people() { // the monsters that belong to this map
    for (const m of this.map.monsters) if (has(S.MONSTERS, m.kind) && this.roomForMonster()) {
      const t = this.addMonster(m.kind, ...(this.canStand(m.x, m.y) ? [m.x, m.y] : this.nearest(m.x, m.y))); if (m.lurk === true) t.hidden = t.lurk = true;
    }
  }
  // The party goes to another map. What was there stays as it was, for when they come back: doors, monsters and what they had seen. It cannot be undone.
  travel(id, maps = this.maps) {
    const d = this.d; if (d.phase === 'battle') return 'no'; if (!maps || !has(maps, id) || !goodMap(maps[id]) || !maps[id].spawns.length) return 'bad'; this.maps = maps; if (id === d.map) return 'no';
    const away = { ...(d.away || {}) }, mine = {}, foes = {}; for (const t of this.all) (t.side === 'hero' ? mine : foes)[t.id] = t; away[d.map] = { seen: d.seen, ...(d.mist ? { mist: d.mist } : {}), doors: d.doors, tokens: foes, ...(d.marks ? { marks: d.marks } : {}), ...(d.face ? { face: d.face } : {}) };
    const back = away[id]; delete away[id]; Object.assign(d, { map: id, away, seen: back ? back.seen : [], doors: back ? back.doors : {}, tokens: back ? { ...mine, ...back.tokens } : mine, rolls: {}, order: [], need: [], turn: null, face: back && back.face || 0 }); if (back && back.marks) d.marks = back.marks; else delete d.marks; if (back && back.mist) d.mist = back.mist; else delete d.mist; delete d.snares; delete d.walk; delete d.rest;
    for (const t of Object.values(mine)) for (const k of ['plan', 'intent', 'deed', 'rest', 'offer', 'roll', 'shown', 'hid']) delete t[k]; for (const t of Object.values(mine)) { t.queue = null; t.x = t.y = -1; }
    this.setMap(); const sp = this.map.spawns, o = { seen: true }; if (!back) this.people();
    for (const t of Object.values(mine)) [t.x, t.y] = sp.find(([x, y]) => this.canStand(x, y, o)) || this.nearest(...sp[0], o);
    this.undo = []; this.eyes = null; this.repair(); this.q = []; this.emit({ e: 'travel', name: this.map.name }); return null;
  }
  // The DM changed the map they are on.
  redraw(maps) { this.maps = maps; this.setMap(); this.undo = []; this.eyes = null; this.repair(); }
  // The DM turned the picture of this map: everybody and everything on it turns along. d.face: the turn the saved squares are for.
  face() {
    const d = this.d, to = (this.map.pic && this.map.pic.turn) || 0, q = (to - (d.face || 0) + 4) % 4; if (to) d.face = to; else delete d.face; if (!q) return;
    const nh = this.map.tiles.length, nw = Math.max(...this.map.tiles.map((r) => r.length)), [w, h] = q % 2 ? [nh, nw] : [nw, nh], at = (x, y) => S.spin(x, y, w, h, q);
    if (d.mist) d.mist = S.spinMask(Array.from({ length: h * 4 }, (_, y) => (d.mist[y] || '').padEnd(w, '0').slice(0, w)), q);
    d.seen = d.seen.length ? S.spinRows(Array.from({ length: h }, (_, y) => (d.seen[y] || '').padEnd(w, '0').slice(0, w)), q) : []; d.doors = Object.fromEntries(Object.entries(d.doors).map(([k, v]) => [key(...at(...k.split(',').map(Number))), v]));
    for (const k of Object.values(d.marks || {})) [k.x, k.y] = at(k.x, k.y);
    this.endWalk(); for (const t of this.all) { [t.x, t.y] = at(t.x, t.y); delete t.plan; delete t.intent; if (t.queue) t.queue = null; } this.undo = [];
  }
  // Who plays with a miniature: the TV shows a circle for it instead of a drawing.
  mini(t) { return typeof t.mini === 'boolean' ? t.mini : !!(this.d.minis && this.d.minis[t.side]); }
  setMini(t, on) { if (typeof on !== 'boolean') return 'bad'; if (this.mini(t) === on) return 'no'; t.mini = on; return null; }
  // The ring under a creature and the badges on it. Players choose for their own hero, the DM for one creature or a whole side.
  setRing(t, ring) { if (ring === null) { if (!t.ring) return 'no'; delete t.ring; return null; } if (!S.RINGS.includes(ring)) return 'bad'; if ((t.ring || S.RINGFOR[t.kind]) === ring) return 'no'; t.ring = ring; return null; }
  setBadge(t, m, dm) { // {clear:true} or {key, on} or, for exhaustion, {key, n: 1 to 6}
    if (m.clear === true) { if (!t.badges) return 'no'; delete t.badges; return null; } const { key: k, on, n } = m; if (typeof k !== 'string' || !S.BADGES.includes(k) || (!dm && S.SECRET.includes(k)) || typeof on !== 'boolean' || (n !== undefined && (k !== 'exhausted' || !Number.isInteger(n) || n < 1 || n > 6))) return 'bad';
    const now = t.badges || {}; if (on ? now[k] === (n || 1) : !now[k]) return 'no'; if (on && !now[k] && Object.keys(now).length >= MAX.badges) return 'full';
    t.badges = { ...now }; if (on) t.badges[k] = n || 1; else delete t.badges[k]; if (!Object.keys(t.badges).length) delete t.badges; return null;
  }
  // For one, or for {side}: it worked when it worked for anybody.
  dress(m, t, f) { if (t) return f(t); if (!['hero', 'monster'].includes(m.side)) return 'bad'; const l = this.all.filter((x) => x.side === m.side).map(f); return l.includes(null) ? null : l.includes('bad') ? 'bad' : l[0] || 'no'; }
  wounds(t) { const w = this.d.wounds || 'all'; return w === 'all' || (w === 'heroes' && t.side === 'hero'); }
  setMap() {
    const m = this.maps && has(this.maps, this.d.map) && this.maps[this.d.map]; this.map = goodMap(m) ? m : TINY; if (this.map === m) this.face();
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
  ways(t, limit = Infinity, only = null) { // only(x, y): the squares that may be used
    if (!only && this.byHand && t.side === 'hero') only = (x, y) => this.isKnown(x, y);
    const wall = new Set(this.all.filter((o) => o.side !== t.side && !isDown(o) && !(t.side === 'hero' && o.hidden)).map((o) => key(o.x, o.y)));
    const done = new Map(), first = { x: t.x, y: t.y, cost: 0, diag: 0, from: null, n: 0 }, best = new Map([[key(t.x, t.y), first]]), heap = [first]; let n = 0;
    const less = (a, b) => (a.cost - b.cost || a.diag - b.diag || a.n - b.n) < 0; // n: who was found first
    const push = (p) => { let i = heap.length; heap.push(p); while (i) { const j = (i - 1) >> 1; if (!less(p, heap[j])) break; heap[i] = heap[j]; i = j; } heap[i] = p; };
    const pop = () => { const top = heap[0], p = heap.pop(); if (heap.length) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && less(heap[j + 1], heap[j])) j++; if (!less(heap[j], p)) break; heap[i] = heap[j]; i = j; } heap[i] = p; } return top; };
    while (heap.length) {
      const p = pop(), k = key(p.x, p.y); if (done.has(k)) continue; done.set(k, p); // an older, longer way to the same square
      for (const [dx, dy] of DIRS) {
        const x = p.x + dx, y = p.y + dy, k2 = key(x, y); if (done.has(k2) || wall.has(k2) || !this.step(p.x, p.y, dx, dy) || (only && !only(x, y))) continue;
        const cost = p.cost + (this.tile(x, y) === '~' ? 2 : 1), diag = p.diag + (dx && dy ? 1 : 0), old = best.get(k2);
        if (cost <= limit && (!old || cost < old.cost || (cost === old.cost && diag < old.diag))) { const q = { x, y, cost, diag, from: p, n: old ? old.n : ++n }; best.set(k2, q); push(q); }
      }
    }
    return done;
  }
  // Ground as S.direct and S.follow want it, for this token.
  ground(t, only = null) { if (!only && this.byHand && t.side === 'hero') only = (x, y) => this.isKnown(x, y); const wall = new Set(this.all.filter((o) => o.side !== t.side && !isDown(o) && !(t.side === 'hero' && o.hidden)).map((o) => key(o.x, o.y))); return { open: (x, y) => this.open(x, y), wall: (x, y) => wall.has(key(x, y)) || !!(only && !only(x, y)), price: (x, y) => (this.tile(x, y) === '~' ? 2 : 1) }; }
  isVia(via, x, y) { return Array.isArray(via) && via.length > 0 && via.length <= MAX.via && via.every((p) => Array.isArray(p) && p.length === 2 && this.onMap(...p)) && same(via[via.length - 1], [x, y]); }
  // The squares to [x, y], as a chain { x, y, cost, from } from the last one back, or null. via: exactly these squares; else the most direct of the shortest ways.
  chain(t, [x, y], via = null, only = null) {
    const o = this.ground(t, only); let way; if (via) { if (S.follow(o, [t.x, t.y], via).n < via.length) return null; way = [[t.x, t.y], ...via]; }
    else { const w = this.ways(t, Infinity, only); if (!w.has(key(x, y))) return null; way = S.direct(o, [t.x, t.y], [x, y], (a, b) => (w.get(key(a, b)) || {}).cost); }
    let p = null; for (const [a, b] of way) p = { x: a, y: b, cost: p ? p.cost + o.price(a, b) : 0, from: p }; return p;
  }
  canGo(t) { return this.goesFar(t) ? 999 : this.d.phase === 'battle' && this.d.turn === t.id ? this.d.left : speedOf(t); }
  goesFar(t) { return t.side === 'hero' && this.d.phase === 'explore' && (this.steps || !!this.far); } // step by step there is no hurry: anywhere the party has seen
  reach(t) { return [...this.ways(t, this.canGo(t), this.goesFar(t) ? (x, y) => this.isKnown(x, y) : null).values()].filter((p) => p.cost > 0 && this.canStand(p.x, p.y, { not: t, seen: true })).map((p) => [p.x, p.y]); }

  // Is the straight line between the middles of two squares clear? Same answer both ways. Walls and closed doors block it, and so does the gap
  // between two walls that touch at a corner. Counted in half squares, so everything is a whole number.
  clear(a, b) {
    const ax = 2 * a.x + 1, ay = 2 * a.y + 1, bx = 2 * b.x + 1, by = 2 * b.y + 1, side = (x, y) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y), down = (b.x - a.x) * (b.y - a.y) > 0;
    const tilt = by === ay ? null : (bx - ax) / (by - ay), at = (y) => ax + tilt * (2 * y - ay); // only the squares the line can touch in each row
    for (let y = y0; y <= y1; y++) { const l = tilt === null ? x0 : Math.max(x0, Math.floor(Math.min(at(y), at(y + 1)) / 2) - 1), r = tilt === null ? x1 : Math.min(x1, Math.floor(Math.max(at(y), at(y + 1)) / 2) + 1); for (let x = l; x <= r; x++) {
      if (x > x0 && y > y0 && side(2 * x, 2 * y) === 0) { // through the corner between four squares: look at the two beside the line
        const [p, q] = down ? [[x, y - 1], [x - 1, y]] : [[x, y], [x - 1, y - 1]]; if (!this.open(...p) && !this.open(...q)) return false;
      }
      if (this.open(x, y) || (x === a.x && y === a.y) || (x === b.x && y === b.y)) continue;
      const c = side(2 * x, 2 * y), d = side(2 * x + 2, 2 * y), e = side(2 * x, 2 * y + 2), f = side(2 * x + 2, 2 * y + 2);
      if (Math.max(c, d, e, f) > 0 && Math.min(c, d, e, f) < 0) return false;
    } }
    return true;
  }

  // ---------------- dice and events ----------------
  // this.hand: what a player rolled with real dice (pool, by number of sides). In a trial, `want` collects the dice that are still missing.
  // npc: a die that the game rolls in any case.
  die(sides, npc = false) {
    const h = this.hand; if (h && !npc) { if (h.pool[sides] && h.pool[sides].length) return h.pool[sides].shift(); if (h.want) { h.want.push(sides); return Math.ceil((sides + 1) / 2); } }
    return Math.min(sides, 1 + Math.floor(this.rand() * sides));
  }
  sum({ n, sides, plus }, times = 1, npc = false) { let v = plus; for (let i = 0; i < n * times; i++) v += this.die(sides, npc); return v; }
  // Somebody points at a square. Everybody sees it for a while; it changes nothing in the game. t: the hero, or nobody for the DM.
  ping(m, t) {
    if (!Number.isInteger(m.x) || !Number.isInteger(m.y) || !this.onMap(m.x, m.y) || typeof m.look !== 'string' || !Object.hasOwn(S.PINGS, m.look) || !Number.isInteger(m.secs) || m.secs < 2 || m.secs > 20) return 'bad';
    this.emit({ e: 'ping', x: m.x, y: m.y, look: m.look, secs: m.secs, ...(t ? { by: t.id, name: t.name } : {}) }); return null;
  }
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
    if (this.d.snares) { const l = this.d.snares.filter((q) => this.find(q.id) && has(this.d.marks || {}, q.k)); if (!l.length) delete this.d.snares; else if (l.length !== this.d.snares.length) this.d.snares = l; }
    for (const [n, r] of Object.entries(this.d.rolls)) if (!this.find(r.target)) delete this.d.rolls[n];
    for (const t of this.heroes) for (const k of ['use', 'bonus']) if (t.queue && t.queue[k] && t.queue[k].target) { const o = this.find(t.queue[k].target); if (!o || o.hidden) { const q = { ...t.queue, [k]: null }; if (!q.bonus) delete q.bonus; t.queue = q.move || q.use || q.bonus ? q : null; } }
    for (const t of this.all) if (t.plan) {
      if (!this.plans(t)) { delete t.plan; continue; }
      const { steps, sent, go } = t.plan, l = steps.filter((x) => { const o = x.k === 'use' && x.target && this.find(x.target); return !(x.k === 'use' && x.target) || (o && !o.hidden); }); if (l.length !== steps.length) this.setSteps(t, l, { sent, go });
    }
    if (!this.together) { for (const t of this.heroes) delete t.intent; } else for (const t of this.heroes) if (t.intent) { // a walk that no longer works
      if (isDown(t)) { delete t.intent; continue; } const { to, door } = t.intent, i = t.intent; if (to && (!this.goals(t).some((p) => same(p, to)) || (i.via && !this.chain(t, to, i.via, (a, b) => this.isKnown(a, b))))) { delete i.via; Object.assign(i, { to: null, door: null, ready: false }); } else if (door && dist(to ? { x: to[0], y: to[1] } : t, { x: door[0], y: door[1] }) !== 1) Object.assign(i, { door: null, ready: false });
    }
    for (const t of this.heroes) { if (t.deed && isDown(t)) delete t.deed; if (t.rest && !this.d.rest) delete t.rest; } if (this.d.rest) this.rested(this.d.phase === 'battle');
    this.settle(); const { walk } = this.d, foe = walk && this.find(walk.id); if (walk && (!foe || isDown(foe) || foe.hidden || this.d.phase !== 'battle')) this.endWalk();
    for (const t of this.heroes) {
      if (t.offer && (isDown(t) || !this.d.walk)) delete t.offer; const r = t.roll; if (!r) continue; const { a } = r.act, up = this.d.phase !== 'battle' || this.d.turn === t.id; // a question about dice that is too late
      if (a === 'opp' ? !t.offer : a === 'init' ? !this.d.need.includes(t.id) : a === 'step' ? !(t.plan && t.plan.go && up) : a === 'hitdie' ? !(t.rest && hdOf(t) > 0 && t.hp < t.max) : a === 'save' || a === 'end' ? !(up && dying(t)) : isDown(t) || (a !== 'roll' && !up)) delete t.roll;
    }
  }

  // ---------------- fog of war ----------------
  // What can be seen from a square: open squares with a clear line, found from the inside out, and the walls and doors around them.
  // By hand: on a map from a picture the rules cannot see the walls, so the DM uncovers the fog. In view is then what is uncovered, from everywhere, and heroes stay inside it.
  get byHand() { return !!this.map.pic; }
  get bare() { const { seen } = this.d; if (!this.lit || this.lit.seen !== seen) { const set = new Set(); seen.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === '1') set.add(key(x, y)); }); this.lit = { seen, set }; } return this.lit.set; }
  // d.mist: the uncovered part in quarter squares, like the blackout (4 rows for each square, a hex digit for each square, 1 is uncovered). d.seen follows from it: a square counts when half of it is uncovered.
  get misty() { const { mist, seen } = this.d; return Array.from({ length: this.h * 4 }, (_, y) => (Array.isArray(mist) ? mist[y] || '' : Array.from(seen[y >> 2] || '', (c) => (c === '1' ? 'f' : '0')).join('')).padEnd(this.w, '0').slice(0, this.w)); }
  fog(m) { // {on, all:true} or {on, box:[x0,y0,x1,y1]} or {on, cells:[[x,y]...]} in squares, or a stroke of the brush {on, size, line:[[x,y]...]}. on: uncovered
    if (!this.byHand) return 'no'; const { on, all, box, cells, line, size } = m; if (typeof on !== 'boolean' || (all === true) + (box != null) + (cells != null) + (line != null) !== 1) return 'bad'; let hit = null;
    if (all === true) hit = () => true;
    else if (box != null) { if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isInteger)) return 'bad'; const [a, b, c, d] = box; hit = (x, y) => x >= Math.min(a, c) && x <= Math.max(a, c) && y >= Math.min(b, d) && y <= Math.max(b, d); }
    else if (cells != null) { if (!Array.isArray(cells) || !cells.length || cells.length > 400 || !cells.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger))) return 'bad'; const set = new Set(cells.map((p) => key(...p))); hit = (x, y) => set.has(key(x, y)); }
    else { if (!Array.isArray(line) || !line.length || line.length > 200 || !line.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && v >= -10 && v <= 110)) || !(size >= 0.25 && size <= 4)) return 'bad'; if (line.reduce((n, p, i) => n + (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0) > 600) return 'bad'; }
    const w = this.w, h = this.h, old = this.misty, rows = old.map((r) => Array.from(r, (c) => parseInt(c, 16)));
    if (hit) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (hit(x, y)) for (let q = 0; q < 4; q++) rows[y * 4 + q][x] = on ? 15 : 0; }
    else line.forEach((p, i) => { if (i || line.length === 1) S.dab(w, h, line[i - 1] || p, p, size, (x, y) => { const bit = 8 >> (x & 3), r = rows[y]; r[x >> 2] = on ? r[x >> 2] | bit : r[x >> 2] & ~bit; }); });
    const now = rows.map((r) => r.map((n) => n.toString(16)).join('')); if (now.join() === old.join()) return line ? null : 'no';
    this.d.mist = now; this.d.seen = S.picTiles(now, w, h).map((r) => r.replace(/[^.]/g, '0').replace(/\./g, '1')); return null;
  }
  sight(x0, y0) {
    if (this.byHand) return this.bare;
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
  remember(set) { if (this.byHand) return; this.d.seen = Array.from({ length: this.h }, (_, y) => { const row = this.d.seen[y] || ''; let r = ''; for (let x = 0; x < this.w; x++) r += row[x] === '1' || set.has(key(x, y)) ? '1' : '0'; return r; }); }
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
    if (this.d.phase === 'battle' && !isDown(t) && t.out !== true && !this.d.order.some((o) => o.id === t.id)) this.rollInit(t); // it joins the fight
  }

  // ---------------- how the party moves while exploring ----------------
  // free: everybody walks when they like. together: everybody says what they want (intent), and the DM moves them all at once. freeze: nobody moves.
  get mode() { return this.d.mode || 'free'; }
  get steps() { return this.d.phase === 'explore' && this.mode === 'steps'; }
  get together() { return this.d.phase === 'explore' && this.mode === 'together'; }
  held() { return this.d.phase !== 'explore' || this.mode === 'free' ? null : this.mode === 'freeze' ? 'frozen' : this.mode === 'steps' ? 'plan' : 'together'; } // why a hero may not walk alone
  isKnown(x, y) { return (this.d.seen[y] || '')[x] === '1'; }
  known(t) { return this.ways(t, Infinity, (x, y) => this.isKnown(x, y)); } // ways over squares somebody has seen
  goals(t) { return [...this.known(t).values()].filter((p) => p.cost > 0 && this.canStand(p.x, p.y, { not: t, seen: true })).map((p) => [p.x, p.y]); }
  intent(t, m) {
    if (!this.together) return 'no'; if (isDown(t)) return 'down'; const pair = (v) => v == null || (Array.isArray(v) && v.length === 2 && this.onMap(...v));
    if (!pair(m.to) || !pair(m.door) || typeof m.ready !== 'boolean' || (m.say != null && typeof m.say !== 'string')) return 'bad';
    let to = m.to == null || (m.to[0] === t.x && m.to[1] === t.y) ? null : [...m.to]; const door = m.door == null ? null : [...m.door], [x, y] = to || [t.x, t.y];
    if (to && (!this.goals(t).some((p) => same(p, to)) || this.heroes.some((o) => o !== t && o.intent && same(o.intent.to, to)))) return 'blocked';
    const via = to && m.via != null ? m.via : null; if (via && !this.isVia(via, ...to)) return 'bad'; if (via && !this.chain(t, to, via, (a, b) => this.isKnown(a, b))) return 'path';
    if (door && (this.tile(...door) !== '+' || (this.d.seen[door[1]] || '')[door[0]] !== '1')) return 'bad'; if (door && dist({ x, y }, { x: door[0], y: door[1] }) !== 1) return 'far';
    const say = m.say == null ? '' : [...m.say.replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, MAX.say).join('').trim(); t.intent = { to, door, say: say || null, ready: m.ready, ...(via ? { via: copy(via) } : {}) }; return null;
  }
  // Everybody walks at the same time, a square at a time. When a monster comes into view they all stop there.
  stepAll() {
    if (!this.together) return 'no'; const all = this.heroes.filter((t) => !isDown(t)); if (!all.some((t) => t.intent)) return 'no';
    const walks = all.map((t) => { let p = t.intent && t.intent.to && this.chain(t, t.intent.to, t.intent.via, (x, y) => this.isKnown(x, y)); const path = []; for (; p; p = p.from) path.unshift([p.x, p.y]); return { t, path: path.length ? path : [[t.x, t.y]] }; });
    const most = Math.max(...walks.map((w) => w.path.length - 1)), at = (w, i) => Math.min(i, w.path.length - 1); let n = 0, stop = false;
    while (n < most && !stop) { n++; const view = new Set(walks.flatMap((w) => [...this.sight(...w.path[at(w, n)])])); stop = this.monsters.some((m) => m.hidden && m.lurk && !isDown(m) && view.has(key(m.x, m.y))) || walks.some((w) => n < w.path.length && this.armed(...w.path[n])); }
    const full = new Set(this.all.filter((o) => !all.includes(o) && !o.hidden && (o.side === 'hero' || !isDown(o))).map((o) => key(o.x, o.y))), ends = new Map();
    for (const w of [...walks].sort((a, b) => at(a, n) - at(b, n))) { let i = at(w, n); while (i > 0 && full.has(key(...w.path[i]))) i--; ends.set(w.t, i); full.add(key(...w.path[i])); } // who walks least keeps the place; the others stop a square before
    for (const { t, path } of walks) [t.x, t.y] = path[ends.get(t)];
    for (const { t, path } of walks) { if (this.at(t.x, t.y, t).some((o) => !o.hidden)) [t.x, t.y] = this.nearest(t.x, t.y, { not: t }); this.put(t, t.x, t.y); }
    for (const { t, path } of walks) { const i = ends.get(t), way = path.slice(0, i + 1), [x, y] = way[i]; if (t.x !== x || t.y !== y) way.push([t.x, t.y]); for (const [a, b] of way) this.remember(this.sight(a, b)); if (way.length > 1) { this.went(t, way); this.snare(t); } }
    const doors = new Set(); if (!stop) for (const t of all) if (t.intent && t.intent.door && !doors.has(key(...t.intent.door)) && !this.door(...t.intent.door, t)) doors.add(key(...t.intent.door));
    this.emit({ e: 'step', stop, n }); for (const t of this.heroes) delete t.intent; return null;
  }

  // ---------------- traps, secrets and notes of the DM ----------------
  // d.marks[k] = { k, kind, name, note, dc, dmg, x, y, shown, done }. d.snares: which hero stopped on which trap, until the DM decides.
  mark(m) { // a new one, or a change when `k` is given
    const d = this.d, old = m.k != null ? (typeof m.k === 'string' && has(d.marks || {}, m.k) ? d.marks[m.k] : null) : undefined; if (old === null) return 'bad';
    const text = (v, n) => (v == null ? '' : typeof v !== 'string' ? null : [...v.replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, n).join('').trim()), name = text(m.name, 30), note = text(m.note, 200), dmg = text(m.dmg, 16);
    if (typeof m.kind !== 'string' || !has(S.MARKS, m.kind) || name === null || note === null || dmg === null || (dmg && !parseDice(dmg)) || (m.dc != null && (!Number.isInteger(m.dc) || m.dc < 1 || m.dc > 30))) return 'bad';
    const x = old && m.x == null ? old.x : m.x, y = old && m.y == null ? old.y : m.y; if (!this.onMap(x, y)) return 'bad'; if (Object.values(d.marks || {}).some((q) => q !== old && q.x === x && q.y === y) || (m.kind === 'trap' && !'.~+'.includes(this.tile(x, y)))) return 'blocked';
    if (!old && Object.keys(d.marks || {}).length >= MAX.marks) return 'no'; const k = old ? old.k : 'k' + (this.c.k = (this.c.k || 0) + 1);
    d.marks = { ...(d.marks || {}), [k]: { k, kind: m.kind, name: name || S.MARKS[m.kind][0], note, dc: m.dc || null, dmg, x, y, shown: !!(old && old.shown), done: !!(old && old.done && m.kind === 'trap') } }; return null;
  }
  markDo(m) { // move, show to the players or not, arm again, take away
    const d = this.d, k = typeof m.k === 'string' && has(d.marks || {}, m.k) ? d.marks[m.k] : null; if (!k) return 'bad'; const set = (o) => { d.marks = { ...d.marks, [k.k]: { ...k, ...o } }; return null; };
    if (m.do === 'move') return this.mark({ ...k, x: m.x, y: m.y }); if (m.do === 'arm') return k.done ? set({ done: false }) : 'no';
    if (m.do === 'show') { if (typeof m.on !== 'boolean') return 'bad'; if (k.shown === m.on) return 'no'; if (m.on) this.emit({ e: 'found', name: k.name, kind: k.kind }); return set({ shown: m.on }); }
    if (m.do === 'gone') { const { [k.k]: _, ...rest } = d.marks; if (Object.keys(rest).length) d.marks = rest; else delete d.marks; return null; } return 'bad';
  }
  armed(x, y) { return Object.values(this.d.marks || {}).find((k) => k.kind === 'trap' && !k.done && k.x === x && k.y === y); }
  snared(t) { return !!this.d.snares && this.d.snares.some((q) => q.id === t.id); }
  // A hero has just come to stand here. Only on a real walk: a rehearsal must not give the trap away.
  snare(t) {
    const k = !this.dry && t.side === 'hero' && this.armed(t.x, t.y); if (!k || this.snared(t)) return; this.d.snares = [...(this.d.snares || []), { k: k.k, id: t.id }];
    this.q.push({ to: 'dm', ev: { e: 'snare', id: t.id, name: k.name } }, { to: t.id, ev: { e: 'hush', id: t.id } });
  }
  // The DM decides: it goes off (full or half damage), the hero sees it in time (seen), or nothing happens (none).
  spring(m) {
    const d = this.d, q = (d.snares || []).find((x) => x.id === m.id && x.k === m.k), t = q && this.find(q.id), k = q && d.marks[q.k]; if (!q || !t || !k) return 'no'; if (!['full', 'half', 'seen', 'none'].includes(m.how)) return 'bad'; if (m.how === 'half' && !k.dmg) return 'bad';
    d.snares = d.snares.filter((x) => x !== q); if (m.how === 'none') return null; if (m.how === 'seen') { if (!k.shown) this.emit({ e: 'found', name: k.name, kind: k.kind, id: t.id }); d.marks = { ...d.marks, [k.k]: { ...k, shown: true } }; return null; }
    let dmg = k.dmg ? Math.max(0, this.sum(parseDice(k.dmg), 1, true)) : 0; if (m.how === 'half') dmg = Math.floor(dmg / 2);
    d.snares = d.snares.filter((x) => x.k !== k.k); d.marks = { ...d.marks, [k.k]: { ...k, shown: true, done: true } }; this.emit({ e: 'trap', id: t.id, name: k.name, dmg }); if (dmg && !isDown(t)) this.hurt(t, dmg, { by: null, fx: 'smash', trap: k.name }); return null;
  }

  // ---------------- turns ----------------
  // Who is in the fight. t.out is what the DM said: true = no, false = yes. Not said: every hero, and the monsters that are in sight when it starts or come into sight later.
  fights(t) { return typeof t.out === 'boolean' ? !t.out : t.side === 'hero' || (this.d.phase === 'battle' ? this.d.order.some((o) => o.id === t.id) : !t.hidden); }
  setFights(t, on) {
    const d = this.d; if (isDown(t) && t.side === 'monster') return 'down'; if (this.fights(t) === on) return 'no'; delete t.out;
    if (d.phase !== 'battle') { if (this.fights(t) !== on) t.out = !on; return null; }
    t.out = !on; if (!on) d.need = d.need.filter((id) => id !== t.id); else if (!d.order.some((o) => o.id === t.id)) { if (t.side === 'hero') { if (!d.need.includes(t.id)) d.need.push(t.id); } else this.rollInit(t); } // who was in it before comes back to the same place
    return null;
  }
  // low: surprised. Who starts out of hiding rolls twice as well. fixed: no dice, 10 + Dexterity (5 less when surprised, 5 more out of hiding).
  rollInit(t, low = false, fixed = t.side === 'monster' && !!this.d.fixed) {
    const d = this.d, mod = dexOf(t); let roll;
    if (fixed) roll = 10 + mod - (low ? 5 : 0) + (t.hid ? 5 : 0); else { const npc = t.side === 'monster', a = this.die(20, npc); roll = (low === !!t.hid ? a : Math[low ? 'min' : 'max'](a, this.die(20, npc))) + mod; }
    d.need = d.need.filter((id) => id !== t.id); const n = { id: t.id, roll, mod };
    // It goes before the first one that is lower, so an order the DM made by hand stays as it is.
    const hero = (o) => (o.id[0] === 'h' ? 0 : 1), at = d.order.findIndex((o) => o.late || (n.roll - o.roll || n.mod - o.mod || hero(o) - hero(n) || num(o.id) - num(n.id)) > 0); d.order.splice(at < 0 ? d.order.length : at, 0, n);
    this.emit({ e: 'init', id: t.id, roll, name: t.name }, t);
  }
  // Takes somebody out of the order and lets `put` bring them back. Who is up and comes later now waits: the next one goes, and the rest of the turn is kept.
  replace(t, put) {
    const d = this.d, at = d.order.findIndex((o) => o.id === t.id), [o] = d.order.splice(at, 1); put(o); const to = d.order.findIndex((x) => x.id === t.id);
    if (d.turn !== t.id || !d.order.slice(at, to).some((x) => this.acts(x.id))) return null;
    d.order[to].held = { left: d.left, acted: d.acted, bonus: d.bonus, ...(t.free ? { free: true } : {}) }; this.pass(at - 1); return null;
  }
  reorder(t, before) { // before: an id, or null for the end
    const d = this.d; if (d.phase !== 'battle') return 'no'; const listed = (id) => d.order.some((o) => o.id === id); if (!listed(t.id) || before === t.id || (before !== null && !listed(before))) return 'bad';
    const at = d.order.findIndex((o) => o.id === t.id), next = d.order[at + 1]; if ((next ? next.id : null) === before) return 'no';
    return this.replace(t, (o) => { const i = before === null ? d.order.length : d.order.findIndex((x) => x.id === before), after = d.order[i]; delete o.late; if (i > 0 && d.order[i - 1].late) o.late = after && after.late ? after.late : d.order[i - 1].late; d.order.splice(i, 0, o); });
  }
  awake(id) { const t = this.find(id); return !!t && !isDown(t); }
  acts(id) { const t = this.find(id); return !!t && t.out !== true && (!isDown(t) || (dying(t) && !t.rolled)); } // who is dying has a turn too: for a death save
  // The next one in the order who is still standing. Counts a round when it starts from the top again.
  advance() { this.pass(this.d.order.findIndex((o) => o.id === this.d.turn)); }
  pass(at) { // the turn goes to the first one after this place
    const d = this.d, n = d.order.length, was = this.find(d.turn); d.light = d.cast = false; d.round = Math.max(1, d.round); if (was) { delete was.plan; delete was.deed; if (was.hid && !this.unseen(was)) delete was.hid; for (const x of this.all) if (x.vex && x.vex.by === was.id && x.vex.round < d.round) delete x.vex; delete was.free; delete was.rolled; } // it lasts until the end of the turn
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
    const at = d.order.findIndex((o) => o.id === t.id); if (at < 0) return 'no'; if (d.order[at].waited === d.round || (d.acted && !d.left)) return 'used';
    return d.order.slice(at + 1).some((o) => this.awake(o.id) && this.acts(o.id) && !this.find(o.id).hidden) ? null : 'no';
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

  // ---------------- a turn that the DM approves ----------------
  // d.approve: in a battle a hero says the whole turn first, as a list of steps. The DM takes steps out, or lets it happen.
  // t.plan = { steps, sent, go, rev, why }. rev changes with every change, so nobody approves a list they have not seen.
  get asks() { return this.d.phase === 'battle' ? this.d.approve === true : this.steps; }
  // The DM can stack the turn of any monster in the fight in the same way. Only the DM hears about it.
  plans(t) { return !!t && t.out !== true && !isDown(t) && (t.side === 'hero' ? this.asks : this.d.phase === 'battle' && this.d.order.some((o) => o.id === t.id)); }
  tellPlan(t, what, code) { this.q.push({ to: t.side === 'hero' ? null : 'dm', ev: { e: 'plan', id: t.id, what, ...(code ? { code } : {}) } }); }
  setSteps(t, steps, o = {}) { if (!steps.length) { delete t.plan; return; } this.c.p = (this.c.p || 0) + 1; t.plan = { steps, sent: false, go: false, ...o, rev: this.c.p }; }
  planSteps(t, m) {
    if (isDown(t) && (t.side === 'monster' || this.asks) && (this.d.round || this.steps)) return 'down'; if (!this.plans(t) || (this.d.phase === 'battle' && !this.d.round)) return 'no'; if (t.plan && t.plan.go) return 'used';
    if (!Array.isArray(m.steps) || m.steps.length > MAX.steps || typeof m.sent !== 'boolean') return 'bad'; if (m.sent && !m.steps.length) return 'no';
    const old = new Set(((t.plan || {}).steps || []).map((x) => JSON.stringify(x))), steps = [], on = (p) => Array.isArray(p) && p.length === 2 && this.onMap(...p);
    for (const x of m.steps) {
      if (!x || typeof x !== 'object') return 'bad';
      if (x.k === 'move') { if (!on(x.to) || (x.via != null && !this.isVia(x.via, ...x.to))) return 'bad'; steps.push({ k: 'move', to: [...x.to], ...(x.via != null ? { via: copy(x.via) } : {}) }); }
      else if (x.k === 'do') { const text = this.words(x); if (text === null || t.side !== 'hero') return 'bad'; steps.push({ k: 'do', key: x.key, ...(text ? { text } : {}) }); }
      else if (x.k === 'door') { if (!on(x.at) || this.tile(...x.at) !== '+' || (t.side === 'hero' && (this.d.seen[x.at[1]] || '')[x.at[0]] !== '1')) return 'bad'; steps.push({ k: 'door', at: [...x.at] }); }
      else if (x.k === 'use') { const u = { k: 'use', key: x.key, target: x.target == null || x.target === t.id ? null : x.target }; if (!old.has(JSON.stringify(u))) { const aim = this.aim(t, u.key, u.target); if (typeof aim === 'string') return aim; } steps.push(u); } // one that was fine before may stay, also when it cannot work any more
      else return 'bad';
    }
    this.setSteps(t, steps, { sent: m.sent }); return null;
  }
  doStep(t, x) { return x.k === 'do' ? this.deed(t, x) : x.k === 'move' ? this.walk(t, ...x.to, false, false, [], x.via) : x.k === 'door' ? this.door(...x.at, t) : this.use(t, x.key, x.target); }
  // The plan on a copy: where each step ends, what no longer works, and what is left after it. Nothing new is seen and no real die is rolled.
  rehearse(t) {
    const g = new Game({ map: this.d.map, rand: () => 0.5, now: this.now, maps: this.maps }, true); g.d = copy(this.d); g.c = copy(this.c); g.eyes = this.eyes; g.remember = () => {}; g.d.approve = false; g.d.mode = 'free'; g.far = this.steps; g.dry = true; delete g.find(t.id).deed;
    delete g.d.walk; const d = g.d, me = g.find(t.id), mine = d.turn === t.id, { held } = d.order.find((o) => o.id === t.id) || {}; delete me.plan;
    if (!mine) { d.turn = t.id; d.left = held ? held.left : speedOf(me); d.acted = !!(held && held.acted); d.bonus = !!(held && held.bonus); d.light = d.cast = false; if (!held) { delete me.free; delete me.shield; } delete me.sneaked; }
    const steps = ((t.plan || {}).steps || []).map((x) => {
      d.rolls = {}; g.q = []; delete me.deed; const left = d.left, shut = x.k === 'door' && !g.open(...x.at), code = g.doStep(me, x); if (code) return { ...copy(x), bad: code };
      const w = g.q.filter((e) => e.ev.e === 'move' && e.ev.id === t.id).flatMap((e, i) => e.ev.path.slice(i ? 1 : 0)); return { ...copy(x), ...(x.k === 'move' ? { path: w, cost: left - d.left } : { from: [me.x, me.y] }), ...(x.k === 'door' ? { open: shut } : {}) };
    });
    d.rolls = {}; return { g, me, steps };
  }
  approve(t, m) {
    if (!t || !Number.isInteger(m.rev)) return 'bad'; if (!this.plans(t)) return 'no'; if (this.d.phase === 'battle' && this.d.turn !== t.id) return 'turn'; if (m.one != null && typeof m.one !== 'boolean') return 'bad'; if (t.deed) return 'wait'; if (!t.plan || !t.plan.sent || t.plan.go || t.plan.rev !== m.rev) return 'no';
    this.setSteps(t, t.plan.steps, { sent: true, go: true, ...(m.one ? { one: true } : {}) }); this.tellPlan(t, m.one ? 'step' : 'go'); return null;
  }
  // The DM takes out one step (n) or everything (null). Then the hero starts again from where they really are.
  trash(t, m) {
    if (!t || !Number.isInteger(m.rev) || (m.n !== null && !Number.isInteger(m.n))) return 'bad'; if (!t.plan || t.plan.rev !== m.rev) return 'no'; if (m.n !== null && !t.plan.steps[m.n]) return 'bad';
    const { steps, sent, go } = t.plan, rest = m.n === null ? [] : steps.filter((_, i) => i !== m.n); this.setSteps(t, rest, { sent, go }); this.tellPlan(t, rest.length ? 'cut' : 'no'); return null;
  }
  // An approved plan runs until a roll needs the DM, and goes on after the decision. It stops when a step fails or a new monster comes into view.
  // While exploring everybody has their own. With `one` it stops after a single step. A step in words waits until the DM is done with it (t.deed).
  runPlan() { if (this.d.phase === 'battle') this.runOne(this.d.turn); else for (const t of [...this.heroes]) this.runOne(t.id); }
  runOne(id) {
    for (let t; (t = this.find(id)) && t.plan && t.plan.go && !Object.keys(this.d.rolls).length && !this.d.walk && !t.roll && !t.deed && !this.snared(t);) {
      const fed = this.fed && this.fed.id === id ? this.fed : null;
      if (t.side === 'hero' && !fed && this.own(t) && this.needDice(t, { a: 'step' }, {})) return; // the player rolls first
      const { steps } = t.plan, known = new Set(this.monsters.filter((x) => !x.hidden).map((x) => x.id)), code = this.withHand(fed, () => this.doStep(t, steps[0])), { one } = t.plan; if (fed) this.fed = null;
      const stop = (what, l) => { this.setSteps(t, l, { sent: t.side === 'monster', ...(code ? { why: code } : {}) }); this.tellPlan(t, what, code); };
      if (code) { stop('stop', steps); return; }
      if (this.snared(t)) { stop('held', steps.slice(1)); return; }
      this.spot(); const rest = steps.slice(1); if (!rest.length) { delete t.plan; this.tellPlan(t, 'done'); } else if (t.side === 'hero' && this.monsters.some((x) => !x.hidden && !known.has(x.id))) stop('seen', rest); else if (one) this.setSteps(t, rest, { sent: true }); else t.plan = { ...t.plan, steps: rest };
      this.tidy();
    }
  }

  // ---------------- actions ----------------
  // Null, or an error code and then nothing has changed. One exception: 'go' does what it can, and the code says what it could not.
  act(who, msg, now) {
    if (Number.isFinite(now)) this.now = now;
    if (!msg || typeof msg !== 'object' || typeof msg.a !== 'string') return 'bad';
    const dm = who === 'dm', t = dm ? null : this.find(who); if (!dm && (!t || t.side !== 'hero')) return 'bad';
    if (dm && msg.a === 'undo') return this.back();
    const was = JSON.stringify(this.d), sent = this.q.length; this.partial = null;
    this.fed = null; const code = dm ? this.dmAct(msg) : this.heroDice(t, msg);
    if (code) { this.d = JSON.parse(was); this.q.length = sent; return code; }
    do { this.spot(); this.tidy(); } while (this.walkOn()); this.runPlan();
    // Plans, wishes and who rolls are not a step by themselves. Anything else is, whatever message made it go on.
    const step = difference(JSON.parse(was), this.d); if (step.some(([path]) => !['own', 'minis', 'wounds'].includes(path[0]) && !['queue', 'intent', 'plan', 'own', 'mini', 'ring', 'badges'].includes(path[2]))) { this.undo.push(step); if (this.undo.length > MAX.undo) this.undo.shift(); }
    return this.partial;
  }
  myTurn(t) { return isDown(t) ? 'down' : this.d.phase === 'battle' && this.d.turn !== t.id ? 'turn' : null; }
  heroAct(t, m) {
    const d = this.d; if (this.asks && ['move', 'door', 'use', 'queue', 'go', 'do'].includes(m.a)) return isDown(t) ? 'down' : 'plan'; // say it first
    switch (m.a) {
      case 'intent': return this.intent(t, m);
      case 'plan': return this.planSteps(t, m);
      case 'do': { const text = this.words(m); return text === null ? 'bad' : this.deed(t, { key: m.key, text }); }
      case 'hitdie': return this.hitDie(t);
      case 'arcane': if (!t.rest || !t.rest.arcane) return 'no'; t.rest.arcane = false; t.arcane = true; t.uses.slot = Math.min(2, t.uses.slot + 1); this.emit({ e: 'self', id: t.id, key: 'arcane', name: 'Arcane Recovery: one spell slot is back' }, t); this.rested(); return null;
      case 'rested': if (!t.rest) return 'no'; delete t.rest; this.rested(); return null;
      case 'move': return this.held() || this.myTurn(t) || this.walk(t, m.x, m.y, false, false, [], m.via);
      case 'door': return this.held() || this.myTurn(t) || this.door(m.x, m.y, t);
      case 'use': return this.myTurn(t) || this.use(t, m.key, m.target);
      case 'end': if (d.phase !== 'battle') return 'no'; if (d.turn !== t.id) return 'turn'; if (dying(t) && !t.rolled) return this.deathSave(t); this.advance(); return null;
      case 'save': if (d.phase !== 'battle' || !dying(t)) return 'no'; if (d.turn !== t.id) return 'turn'; return t.rolled ? 'used' : this.deathSave(t);
      case 'hold': return this.hold(t);
      case 'ping': return this.ping(m, t);
      case 'cheer': if (d.phase !== 'battle' || !t.stable || !isDown(t) || t.cheered === d.round) return 'no'; if (!Number.isInteger(m.n) || !S.CHEERS[m.n]) return 'bad'; t.cheered = d.round; this.emit({ e: 'cheer', id: t.id, name: t.name, text: S.CHEERS[m.n] }); return null;
      case 'react': return this.react(t, m.roll);
      case 'opp': return this.opp(t, m);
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
      case 'mode': if (!S.MODES.includes(m.mode)) return 'bad'; if (m.mode === this.mode) return 'no'; d.mode = m.mode; for (const x of this.heroes) { delete x.intent; if (d.phase === 'explore') delete x.plan; } this.emit({ e: 'mode', mode: m.mode }); return null;
      case 'step': return this.stepAll();
      case 'deed': return this.deedDone(t, m.ok);
      case 'rest': return this.rest(m.kind);
      case 'restend': if (!d.rest) return 'no'; this.rested(true); return null; // for who is away
      case 'mini': { // one, or a whole side
        if (t) return this.setMini(t, m.on); if (!['hero', 'monster'].includes(m.side) || typeof m.on !== 'boolean') return 'bad'; d.minis = { ...(d.minis || {}), [m.side]: m.on }; for (const x of this.all) if (x.side === m.side) delete x.mini; return null;
      }
      case 'ring': return this.dress(m, t, (x) => this.setRing(x, m.ring));
      case 'badge': return this.dress(m, t, (x) => this.setBadge(x, m, true));
      case 'ping': return this.ping(m);
      case 'wounds': if (!['all', 'heroes', 'none'].includes(m.on)) return 'bad'; if (m.on === (d.wounds || 'all')) return 'no'; d.wounds = m.on; return null;
      case 'own': if (typeof m.on !== 'boolean') return 'bad'; if (this.heroes.every((x) => this.own(x) === m.on) && !!d.own === m.on) return 'no'; d.own = m.on; for (const x of this.heroes) delete x.own; return null;
      case 'rollfor': return t && t.side === 'hero' && t.roll ? this.rolled(t, { n: t.roll.n, auto: true }) : 'no'; // the player is away
      case 'opp': return t && t.side === 'hero' && t.offer ? this.opp(t, { n: t.offer.n, yes: m.yes }) : 'no';
      case 'plans': if (typeof m.on !== 'boolean') return 'bad'; if (m.on === (d.approve === true)) return 'no'; d.approve = m.on; for (const x of this.heroes) x.queue = null; return null;
      case 'plan': return !t || t.side !== 'monster' ? 'bad' : this.planSteps(t, { steps: m.steps, sent: true });
      case 'approve': return this.approve(t, m);
      case 'trash': return this.trash(t, m);
      case 'battle': return m.surprise != null && typeof m.surprise !== 'boolean' ? 'bad' : this.battle(m.surprise === true);
      case 'peace':
        if (d.phase !== 'battle') return 'no'; if (![undefined, null, 'won', 'flee', 'lost'].includes(m.why)) return 'bad';
        { const foes = this.monsters.filter((x) => !x.hidden && !isDown(x) && x.out !== true), fell = [...new Set(d.fell || [])].map((id) => this.find(id)).filter((x) => x && isDown(x) && !x.hidden), why = m.why || (this.heroes.length && this.heroes.every(isDown) ? 'lost' : fell.some((x) => x.side === 'monster') && !foes.length ? 'won' : null); d.fell = [];
          this.emit({ e: 'peace', why, fell: fell.filter((x) => x.side === 'monster' || x.dead).map((x) => x.name), out: fell.filter((x) => x.side === 'hero' && !x.dead).map((x) => x.name), fled: why === 'flee' ? foes.map((x) => x.name) : [] }); if (why === 'flee') for (const x of foes) delete d.tokens[x.id]; }
        for (const h of this.all) { delete h.deed; delete h.plan; } this.endWalk(); Object.assign(d, { phase: 'explore', round: 0, turn: null, left: 0, acted: false, bonus: false, order: [], need: [] }); for (const h of this.all) { h.dodge = false; h.queue = null; delete h.out; delete h.noisy; delete h.free; delete h.reacted; delete h.slow; delete h.shield; delete h.lit; delete h.helped; delete h.edge; delete h.hid; delete h.sneaked; delete h.sap; delete h.vex; delete h.edgeWhy; if (dying(h)) { wake(h); h.stable = true; } } // no more danger: friends look after who is down
        this.tidy(); return null;
      case 'next':
        if (d.phase !== 'battle') return 'no'; if (d.walk) return 'wait';
        // Before the first turn this starts the fight without the heroes who have not rolled; they can still roll later.
        if (d.round === 0 && !d.order.some((o) => this.awake(o.id))) for (const id of [...d.need]) this.rollInit(this.find(id));
        if (!d.order.some((o) => this.acts(o.id))) return 'no';
        { const o = this.find(d.turn); if (o && dying(o) && !o.rolled) return this.deathSave(o); } // the player did not roll: the dice do not wait
        this.advance(); return null;
      case 'init':
        if (!t || ![undefined, null, 'roll', 'fixed'].includes(m.how)) return 'bad'; if (d.phase !== 'battle') return 'no';
        if (m.how && t.side === 'monster') { if (isDown(t)) return 'down'; return d.order.some((o) => o.id === t.id) ? this.replace(t, () => this.rollInit(t, false, m.how === 'fixed')) : 'no'; } // a monster again
        if (!d.need.includes(t.id)) return 'used'; this.rollInit(t); return null;
      case 'fight': return !t || typeof m.on !== 'boolean' ? 'bad' : this.setFights(t, m.on);
      case 'order': return !t || (m.before !== null && typeof m.before !== 'string') ? 'bad' : this.reorder(t, m.before);
      case 'foes': if (typeof m.fixed !== 'boolean') return 'bad'; if (m.fixed === !!d.fixed) return 'no'; d.fixed = m.fixed; return null;
      case 'move': if (m.free !== undefined && m.free !== null && typeof m.free !== 'boolean') return 'bad'; return t ? this.walk(t, m.x, m.y, true, m.free === true, [], m.via) : 'bad';
      case 'door': return this.door(m.x, m.y, null);
      case 'use': return !t || t.side !== 'monster' ? 'bad' : isDown(t) ? 'down' : d.walk && d.walk.id === t.id ? 'wait' : this.use(t, m.key, m.target);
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
      case 'fog': return this.fog(m);
      case 'mark': return this.mark(m);
      case 'markdo': return this.markDo(m);
      case 'spring': return this.spring(m);
      case 'decide': return this.decide(m.roll, m.ok);
      case 'edge': return this.edge(m.roll, m.on, m.why);
      case 'ask': { // the DM asks for a check: it waits on the phone of one hero, or of all
        const { stat, skill } = m; if ((stat != null) === (skill != null) || (stat != null ? typeof stat !== 'string' || !has(S.ABILITIES, stat) : typeof skill !== 'string' || !has(S.SKILLS, skill))) return 'bad';
        const l = m.id === 'all' ? this.heroes.filter((x) => !isDown(x)) : t && t.side === 'hero' && !isDown(t) ? [t] : []; if (!l.length) return 'bad';
        if (m.dc != null && (!Number.isInteger(m.dc) || m.dc < 1 || m.dc > 30)) return 'bad'; if (![undefined, null, 'adv', 'dis'].includes(m.on)) return 'bad'; const on = m.on ? { on: m.on } : {}; for (const x of this.heroes) delete x.ask; d.asked = { what: stat != null ? S.ABILITIES[stat] : skill, dc: m.dc || null, for: l.map((x) => x.id), list: [] };
        for (const x of l) { x.ask = { ...(stat != null ? { stat } : { skill }), ...on }; this.emit({ e: 'ask', id: x.id, name: x.name, what: d.asked.what, ...(m.id === 'all' ? { all: true } : {}) }); } return null;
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
    const d = this.d; if (d.phase === 'battle' || !this.all.some((t) => !isDown(t) && this.fights(t))) return 'no'; const foes = this.monsters.filter((t) => !isDown(t) && this.fights(t));
    d.fell = []; Object.assign(d, { phase: 'battle', round: 0, turn: null, left: 0, acted: false, bonus: false, order: [], need: this.heroes.filter((t) => t.out !== true).map((t) => t.id) });
    for (const t of this.all) { delete t.noisy; delete t.intent; delete t.plan; delete t.deed; } this.emit({ e: 'battle', ...(surprise ? { surprise } : {}) }); for (const t of foes) this.rollInit(t, surprise); // the others join when they are seen, or when the DM says so
    return null;
  }
  // free: the DM puts a token anywhere.
  // via: every square on the way, the last one is x, y. Without it the most direct way.
  walk(t, x, y, dm = false, free = false, no = [], via = null) { // no: heroes who let this one go
    if (this.d.walk) { if (this.d.walk.id === t.id && free) this.endWalk(); else if (t.side === 'monster' && !free) return 'wait'; }
    if (!this.onMap(x, y) || (via != null && !this.isVia(via, x, y))) return 'bad'; if (t.x === x && t.y === y) return 'no';
    if (!this.canStand(x, y, { not: t, seen: t.side === 'hero' }) && !(t.side === 'monster' && isDown(t) && this.open(x, y))) return 'blocked';
    if (free) { const path = [[t.x, t.y], [x, y]]; this.put(t, x, y); this.went(t, path); return null; }
    if (isDown(t)) return 'down'; if (t.side === 'hero' && this.snared(t)) return 'hush';
    const far = !dm && this.goesFar(t); let p = this.chain(t, [x, y], via, far ? (a, b) => this.isKnown(a, b) : null); if (!p) return via ? 'path' : 'blocked'; if (p.cost > this.canGo(t)) return 'far';
    if (t.side === 'monster' && this.d.phase === 'battle' && this.d.round > 0 && !this.dry) { const cut = this.leaving(t, p, no); if (cut) { let n = 0; for (let q = cut; q.from; q = q.from) n++; this.d.walk = { id: t.id, to: [x, y], no, ...(via ? { via: copy(via.slice(n)) } : {}) }; p = cut; [x, y] = [p.x, p.y]; } }
    if (far && !this.dry) { // a long walk stops where a new monster comes into view
      const l = []; for (let q = p; q; q = q.from) l.unshift(q); let i = l.findIndex((q, j) => { if (!j) return false; const v = this.sight(q.x, q.y); return this.monsters.some((o) => o.hidden && o.lurk && !isDown(o) && v.has(key(o.x, o.y))); });
      if (i > 0) { while (i > 0 && !this.canStand(l[i].x, l[i].y, { not: t, seen: true })) i--; p = l[i]; [x, y] = [p.x, p.y]; }
    }
    if (t.side === 'hero' && !this.dry && this.d.marks) { // a hidden trap on the way: they stop on it
      const l = []; for (let q = p; q; q = q.from) l.unshift(q); const i = l.findIndex((q, j) => j > 0 && this.armed(q.x, q.y) && this.canStand(q.x, q.y, { not: t, seen: true })); if (i > 0) { p = l[i]; [x, y] = [p.x, p.y]; }
    }
    if (this.d.phase === 'battle' && this.d.turn === t.id) this.d.left -= p.cost;
    const path = []; for (; p; p = p.from) path.unshift([p.x, p.y]);
    if (path.length < 2) return null; const from = { x: t.x, y: t.y }; this.put(t, x, y); if (t.side === 'hero' && !this.dry) for (const [a, b] of path) this.remember(this.sight(a, b)); // also what was seen on the way
    this.went(t, path); this.snare(t); if (this.d.phase === 'battle' && this.d.round > 0) this.passBy(t, [[from.x, from.y], ...path.slice(1)]); return null;
  }
  // Opportunity attacks: whoever stands next to an enemy that walks away strikes once, unless that one disengaged. One reaction until their next turn.
  // Simplified: it happens by itself with the first melee weapon, and the walk goes on.
  passBy(t, path) {
    if (t.free || t.hidden || t.side === 'monster') return; // heroes choose for themselves: leaving()
    for (const o of this.all) {
      if (o.side === t.side || isDown(o) || o.hidden || o.out === true || o.reacted) continue; const a = kindOf(o).actions.find((q) => q.type === 'melee' && q.uses === null); if (!a || Object.keys(this.d.rolls).length >= MAX.pending) continue;
      if (path.some(([x, y], i) => path[i + 1] && dist(o, { x, y }) <= a.range && this.clear(o, { x, y }) && dist(o, { x: path[i + 1][0], y: path[i + 1][1] }) > a.range)) { o.reacted = true; this.swing(o, t, a, true); }
    }
  }
  // A monster that walks out of reach of a hero stops on its last square there, and the player is asked: strike? Then it walks on (walkOn).
  // d.walk = { id, to, no }, and each hero who may strike has offer = { n, id, key }. Returns where to stop, or null.
  leaving(t, end, no) {
    if (t.free || t.hidden) return null; const way = []; for (let p = end; p; p = p.from) way.unshift(p); let first = Infinity, l = [];
    for (const o of this.heroes) {
      if (isDown(o) || o.out === true || o.reacted || no.includes(o.id)) continue; const a = kindOf(o).actions.find((q) => q.type === 'melee' && q.uses === null); if (!a) continue;
      const i = way.findIndex((p, j) => way[j + 1] && dist(o, p) <= a.range && this.clear(o, p) && dist(o, way[j + 1]) > a.range); if (i < 0 || i > first) continue; if (i < first) l = []; first = i; l.push([o, a]);
    }
    if (!l.length) return null; for (const [o, a] of l) { this.c.p = (this.c.p || 0) + 1; o.offer = { n: this.c.p, id: t.id, key: a.key }; }
    this.q.push({ to: 'dm', ev: { e: 'offer', id: t.id, who: l.map(([o]) => o.id) } });
    while (first > 0 && this.at(way[first].x, way[first].y, t).some((o) => !o.hidden)) first--; return way[first]; // not on top of a friend
  }
  endWalk() { delete this.d.walk; for (const o of this.heroes) { delete o.offer; if (o.roll && o.roll.act.a === 'opp') delete o.roll; } }
  walkOn() {
    const w = this.d.walk; if (!w || this.heroes.some((o) => o.offer) || Object.values(this.d.rolls).some((x) => x.target === w.id)) return false;
    this.endWalk(); this.walk(this.find(w.id), ...w.to, true, false, w.no, w.via); return true;
  }
  opp(t, m) {
    const o = t.offer; if (!o || typeof m.yes !== 'boolean' || m.n !== o.n) return 'no'; if (isDown(t)) return 'down'; delete t.offer;
    if (!m.yes) { this.d.walk.no = [...this.d.walk.no, t.id]; return null; }
    t.reacted = true; this.swing(t, this.find(o.id), kindOf(t).actions.find((a) => a.key === o.key), true); return null;
  }

  // ---------------- real dice ----------------
  // A hero with `own` rolls real dice. The action is tried on a copy to see which dice it needs; they wait in t.roll = { n, act, pool, need, ... }
  // until the player has typed them in, and only then does the action happen. A natural 20 asks for more dice.
  own(t) { return typeof t.own === 'boolean' ? t.own : !!this.d.own; }
  withHand(hand, f) { this.hand = hand || null; try { return f(); } finally { this.hand = null; } }
  doAct(t, act) { return act.a === 'step' ? this.doStep(t, t.plan.steps[0]) : this.heroAct(t, act); }
  // Puts the question on the phone and returns true when dice are missing.
  needDice(t, act, pool) {
    const g = new Game({ map: this.d.map, rand: () => 0.5, now: this.now, maps: this.maps }, true); g.d = copy(this.d); g.c = copy(this.c); g.eyes = this.eyes; g.remember = () => {}; g.dry = true;
    const me = g.find(t.id), hand = { pool: copy(pool), want: [] }, code = g.withHand(hand, () => g.doAct(me, act)); if (code || !hand.want.length) return false;
    const e = g.q.map((x) => x.ev).find((x) => x.e === 'roll' && x.by === t.id), use = act.a === 'step' ? t.plan.steps[0] : act.a === 'go' ? t.queue.use || t.queue.bonus || {} : act, a = kindOf(t).actions.find((x) => x.key === (e && e.key ? e.key : use.key)), heal = !e && a && a.type === 'heal', hit = !!e && e.dmg != null, aim = this.find(e && e.target ? e.target : use.target);
    this.c.p = (this.c.p || 0) + 1; t.roll = { n: this.c.p, act, pool, need: hand.want, kind: hit ? 'attack' : heal || act.a === 'hitdie' ? 'heal' : act.a === 'init' ? 'init' : 'check', label: act.a === 'hitdie' ? 'Hit Die' : act.a === 'init' ? 'Initiative' : hit || heal ? a.name : e ? e.label : 'Roll',
      mod: act.a === 'init' ? dexOf(t) : e && e.dice ? e.mod : e && !hit ? e.mod : 0, plus: act.a === 'hitdie' ? conOf(t) : hit || heal ? parseDice(a.dmg).plus : 0, ...(aim && aim !== t && !aim.hidden ? { target: aim.id } : {}), ...(act.a === 'opp' ? { opp: true } : {}), ...((e && e.adv) || (act.a === 'init' && t.hid) ? { adv: true } : e && e.dis ? { dis: true } : {}), ...(e && e.why ? { why: e.why } : {}), ...(e && e.sneak ? { sneak: true } : {}), ...(pool[20] && !hand.want.includes(20) ? { crit: true } : {}) };
    return true;
  }
  heroDice(t, m) {
    if (m.a === 'rolled') return this.rolled(t, m);
    if (m.a === 'mini') return this.setMini(t, m.on); if (m.a === 'ring') return this.setRing(t, m.ring); if (m.a === 'badge') return this.setBadge(t, m, false);
    if (m.a === 'own') { if (typeof m.on !== 'boolean') return 'bad'; if (this.own(t) === m.on) return 'no'; t.own = m.on; return null; }
    if (this.own(t) && ['use', 'go', 'init', 'save', 'end', 'roll', 'opp', 'hitdie'].includes(m.a) && this.needDice(t, Object.fromEntries(['a', 'key', 'target', 'stat', 'skill', 'n', 'yes'].filter((k) => m[k] !== undefined).map((k) => [k, m[k]])), {})) return null;
    return this.heroAct(t, m);
  }
  // v: what the dice show, in the order of `need`. auto: the game rolls after all. cancel: do something else.
  rolled(t, m) {
    const r = t.roll; if (!r || m.n !== r.n) return 'no'; if (m.cancel === true) { if (r.act.a === 'step') return 'no'; delete t.roll; return null; }
    const pool = copy(r.pool); if (m.auto !== true) { if (!Array.isArray(m.v) || m.v.length !== r.need.length || !m.v.every((v, i) => Number.isInteger(v) && v >= 1 && v <= r.need[i])) return 'bad'; m.v.forEach((v, i) => (pool[r.need[i]] = pool[r.need[i]] || []).push(v)); }
    delete t.roll; if (m.auto !== true && this.needDice(t, r.act, pool)) return null;
    if (r.act.a === 'step') { this.fed = { pool, id: t.id }; return null; } // runPlan does the step
    this.partial = this.withHand({ pool }, () => this.heroAct(t, r.act)) || this.partial; return null; // it may not work any more: then the question is gone too
  }
  // Tell about a move. When a monster goes out of sight, only the DM hears where to.
  went(t, path) {
    const [x, y] = path[path.length - 1], view = t.side === 'monster' && !t.hidden && !t.shown && this.heroes.length ? this.inView : null, n = view && !view.has(key(x, y)) ? path.findIndex(([a, b]) => !view.has(key(a, b))) : -1;
    if (n >= 0) { if (n > 1) this.emit({ e: 'move', id: t.id, path: path.slice(0, n) }); this.q.push({ to: 'dm', ev: { e: 'move', id: t.id, path: path.slice(Math.max(0, n - 1)) } }); } else this.emit({ e: 'move', id: t.id, path }, t);
  }
  // by: the hero at the door, or null for the DM.
  door(x, y, by) {
    if (!this.onMap(x, y) || this.tile(x, y) !== '+') return 'bad'; if (by && (dist(by, { x, y }) > 1 || (this.byHand && by.side === 'hero' && !this.isKnown(x, y)))) return 'far';
    const k = key(x, y), open = this.d.doors[k] !== true;
    if (!open) {
      const here = this.all.filter((t) => t.x === x && t.y === y); if (here.some((t) => !(by && t.hidden))) return 'blocked';
      delete this.d.doors[k]; for (const t of here) this.slip(t); for (const t of this.monsters) delete t.shown; // what the DM had shown goes out of sight too, if nobody sees it
    } else this.d.doors[k] = true;
    this.emit({ e: 'door', x, y, open, ...(by && !by.hidden ? { by: by.id } : {}) }); return null;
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
    const d = this.d, dice = parseDice(a.dmg), npc = t.side === 'monster';
    const r = { by: t.id, name: t.name, label: a.name, target: o.id, key: a.key, fx: a.fx, ok: true, ...(opp ? { opp } : {}), ...(a.half ? { half: true } : {}), ...(a.save ? { save: true } : {}), ...(a.graze ? { graze: a.graze } : {}), ...(a.dmgType && kindOf(o).weak === a.dmgType ? { weak: true } : {}) }; let times = 1;
    if (a.hit !== null) {
      r.d20 = this.die(20, npc); r.dice = [r.d20]; const close = a.range > 1 && this.all.some((x) => x.side !== t.side && !isDown(x) && !x.hidden && dist(x, t) <= 1);
      const ally = o.helped && o.helped !== t.id && t.side === 'hero' ? this.find(o.helped) : null, glow = !!o.lit, vex = !!o.vex && o.vex.by === t.id, sap = !!t.sap, lit = glow || !!ally || !!t.hid || vex; if (vex) delete o.vex; delete t.sap; delete o.lit; if (ally) delete o.helped; // both cancel out
      const wall = a.range > 1 && this.all.find((x) => x !== t && x !== o && !isDown(x) && !x.hidden && S.cover(t, o, x)); if (wall) r.cover = wall.name;
      const gift = t.edge, giftWhy = t.edgeWhy; delete t.edge; delete t.edgeWhy; const up = lit || gift === 'adv', low = !!(o.dodge || o.hid || close || sap || gift === 'dis'), hid = t.hid; delete t.hid;
      if (low !== up) { r.dice.push(this.die(20, npc)); r.d20 = Math[up ? 'max' : 'min'](...r.dice); r[up ? 'adv' : 'dis'] = true; r.why = gift === (up ? 'adv' : 'dis') ? giftWhy || 'the DM gave it' : up ? (glow ? 'the target glows' : ally ? `${ally.name} helps` : hid ? 'out of hiding' : 'the last hit opened its guard') : o.dodge ? 'the target dodges' : o.hid ? 'the target hides' : sap && !close ? 'a hard blow just before' : 'an enemy is too close to aim well'; }
      r.mod = a.hit; r.total = r.d20 + r.mod; r.ok = r.d20 === 20 || (r.d20 !== 1 && r.total >= acOf(o) + (r.cover ? 2 : 0));
      if (r.d20 === 20) { r.crit = true; times = 2; }
    } else if (a.save) { // here the d20 is the target's
      const st = a.save.stat; r.d20 = this.die(20, true); r.mod = o.side === 'hero' ? S.save(o.kind, st) : st === 'dex' ? dexOf(o) : 0;
      r.total = r.d20 + r.mod; r.ok = r.total < a.save.dc; r.label = `${a.name}: ${S.ABILITIES[st]} save, ${a.save.dc} or more`;
    }
    r.dmg = dmg ?? Math.max(0, this.sum(dice, times, npc)); if (r.d20 == null) r.total = r.dmg;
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
    if (this.d.phase === 'battle' && o.out !== true && !this.d.order.some((x) => x.id === o.id)) this.rollInit(o);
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
  // ---------------- anything else a hero can think of ----------------
  // An action by the book with the player's own words. It waits as t.deed = { key, text, cost } until the DM has told what comes of it: {a:'deed', id, ok}.
  words(x) { return !x || typeof x.key !== 'string' || !S.DEEDS.some((q) => q.key === x.key) || (x.text != null && typeof x.text !== 'string') ? null : [...(x.text || '').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, MAX.deed).join('').trim(); }
  deed(t, { key: k, text }) {
    const d = this.d, q = S.DEEDS.find((y) => y.key === k), cost = !q.free && d.phase === 'battle'; if (isDown(t)) return 'down'; if (t.deed) return 'wait'; if (q.free && !text) return 'bad';
    if (cost) { if (d.turn !== t.id) return 'turn'; if (d.acted) return 'used'; d.acted = true; }
    t.deed = { key: k, text: text || '', cost }; this.emit({ e: 'deed', id: t.id, name: t.name, key: k, text: text || '' }, t); return null;
  }
  // The DM is done with it. no: it does not happen, so the action is not spent and the rest goes back to the player.
  deedDone(t, ok) {
    if (!t || !t.deed) return 'no'; if (typeof ok !== 'boolean') return 'bad'; const { cost, key: k } = t.deed; delete t.deed;
    if (!ok) { if (cost && this.d.turn === t.id) this.d.acted = false; if (t.plan) this.setSteps(t, t.plan.steps, {}); }
    this.emit({ e: 'deeddone', id: t.id, name: t.name, key: k, ok }, t); return null;
  }

  // ---------------- rests, SRD 5.2.1 ----------------
  // short: an hour. Hit Dice, one Second Wind, a wizard's Arcane Recovery once a day; each hero chooses. long: 8 hours, everything is back.
  // Thrown weapons are picked up again in both. A hero at 0 HP gets nothing from a short rest, and wakes with 1 HP in a long one.
  rest(kind) {
    const d = this.d; if (!['short', 'long'].includes(kind)) return 'bad'; if (d.phase !== 'explore' || d.rest || !this.heroes.length || Object.keys(d.rolls).length) return 'no'; const fresh = (t) => usesOf(kindOf(t));
    if (kind === 'long' && !this.heroes.some((t) => !t.dead)) return 'no'; if (kind === 'short' && this.heroes.every(isDown)) return 'no'; this.emit({ e: 'rest', kind });
    for (const t of this.heroes) {
      if (t.dead) continue; delete t.deed; const full = fresh(t);
      if (kind === 'long') { if (isDown(t)) { t.hp = 1; wake(t); } else { t.hp = t.max; t.hd = 1; t.uses = full; delete t.arcane; } for (const k of ['slow', 'noisy', 'hid', 'sap', 'lit', 'helped', 'edge', 'edgeWhy']) delete t[k]; continue; }
      if (isDown(t)) continue; for (const a of kindOf(t).actions) if (a.uses !== null && !a.slot) t.uses[useKey(a)] = a.type === 'heal' ? Math.min(a.uses, t.uses[useKey(a)] + 1) : a.uses;
      t.rest = { arcane: t.kind === 'wizard' && !t.arcane && t.uses.slot < 2 };
    }
    if (kind === 'short') { d.rest = { kind }; this.rested(); } return null;
  }
  // Who has nothing left to choose is done; when everybody is, the rest is over.
  rested(end = false) {
    if (!this.d.rest) return; for (const t of this.heroes) if (t.rest && (end || isDown(t) || !((hdOf(t) > 0 && t.hp < t.max) || t.rest.arcane))) delete t.rest;
    if (!this.heroes.some((t) => t.rest)) { delete this.d.rest; this.emit({ e: 'rested' }); }
  }
  hitDie(t) { if (!t.rest || !(hdOf(t) > 0) || t.hp >= t.max || isDown(t)) return 'no'; t.hd = hdOf(t) - 1; this.heal(t, Math.max(1, this.sum({ n: 1, sides: S.HITDIE[t.kind], plus: conOf(t) })), t, 'Hit Die'); this.rested(); return null; }

  // The answer to a check that the DM asked for.
  answer(x, ok) { x.ok = ok; const h = this.find(x.id); if (ok && h && this.d.asked.what === 'Stealth' && this.d.phase !== 'battle') h.hid = true; this.emit({ e: 'answer', id: x.id, name: x.name, what: this.d.asked.what, total: x.total, ok }); }
  check(t, { stat, skill, save }) {
    const k = kindOf(t); if ((stat != null) === (skill != null)) return 'bad'; if (stat != null ? typeof stat !== 'string' || !has(S.ABILITIES, stat) : typeof skill !== 'string' || !has(S.SKILLS, skill)) return 'bad'; if (save != null && (typeof save !== 'boolean' || (save && stat == null))) return 'bad';
    const q = !save && t.ask && t.ask.stat == stat && t.ask.skill == skill, on = q ? t.ask.on : null, mod = save ? S.save(t.kind, stat) : stat != null ? S.MOD(k.abilities[stat]) : S.skill(k, skill), dice = [this.die(20)]; if (on) dice.push(this.die(20)); const d20 = Math[on === 'dis' ? 'min' : 'max'](...dice); if (q) delete t.ask;
    this.roll({ by: t.id, name: t.name, label: stat != null ? S.ABILITIES[stat] + (save ? ' save' : '') : skill, d20, mod, total: d20 + mod, ...(on ? { dice, [on]: true } : {}) });
    if (q && this.d.asked) { const x = { id: t.id, name: t.name, total: d20 + mod, ok: null }; this.d.asked.list.push(x); if (this.d.asked.dc) this.answer(x, x.total >= this.d.asked.dc); } return null;
  }
  plan(t, { move, use, bonus, via }) {
    const q = { move: null, use: null };
    if (move != null) { if (!Array.isArray(move) || move.length !== 2 || !this.onMap(...move)) return 'bad'; if (!'.~+'.includes(this.tile(...move))) return 'blocked'; if (via != null && !this.isVia(via, ...move)) return 'bad'; q.move = [...move]; if (via != null) q.via = copy(via); }
    for (const [k, u] of [['use', use], ['bonus', bonus]]) if (u != null) { if (typeof u !== 'object') return 'bad'; const aim = this.aim(t, u.key, u.target); if (typeof aim === 'string') return aim; if (k === 'bonus' && !aim.a.bonus) return 'bad'; q[k] = { key: aim.a.key, target: aim.o === t ? null : aim.o.id }; }
    t.queue = q.move || q.use || q.bonus ? q : null; return null;
  }
  // The part that could not be done stays in the plan.
  go(t) {
    if (this.d.phase !== 'battle' || this.d.turn !== t.id) return 'turn'; if (!t.queue) return 'no';
    const { move, use, bonus, via } = t.queue, there = move && t.x === move[0] && t.y === move[1];
    const c1 = move && !there ? this.walk(t, ...move, false, false, [], via) : null, caught = move && this.snared(t) ? 'hush' : null, c2 = use ? caught || this.use(t, use.key, use.target) : null, c3 = bonus ? caught || this.use(t, bonus.key, bonus.target) : null;
    if ((c1 || !move) && (c2 || !use) && (c3 || !bonus)) return c1 || c2 || c3;
    t.queue = c1 || c2 || c3 ? { move: c1 ? move : null, use: c2 ? use : null, ...(c1 && via ? { via } : {}), ...(c3 ? { bonus } : {}) } : null; this.partial = c1 || c2 || c3; return null;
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
    if (d.phase === 'battle') for (const t of this.heroes) if (t.out !== true && !d.need.includes(t.id) && !d.order.some((o) => o.id === t.id)) d.need.push(t.id);
    if (this.heroes.length) this.remember(this.inView); this.tidy();
  }

  tick(now) { if (Number.isFinite(now)) this.now = now; } // nothing happens by the clock yet

  // ---------------- what everybody sees ----------------
  view(who) {
    const d = this.d, dm = who === 'dm', me = !dm && this.find(who), sees = (id) => { const t = this.find(id); return !!t && (dm || !t.hidden); };
    const runs = {}, tokens = this.all.filter((t) => dm || !t.hidden).sort((a, b) => (a.side === b.side ? num(a.id) - num(b.id) : a.side === 'hero' ? -1 : 1)).map((t) => ({
      id: t.id, side: t.side, kind: t.kind, name: t.name, color: t.color, x: t.x, y: t.y, down: isDown(t), hurt: isDown(t) ? 3 : t.hp >= t.max ? 0 : t.hp > t.max / 2 ? 1 : 2,
      ...(dm || t.side === 'hero' ? { hp: t.hp, max: t.max } : {}), ...(dm && t.hidden ? { hidden: true } : {}), ...(dm ? { fights: this.fights(t) } : {}), ...(t.out === true && (dm || t.side === 'hero') ? { out: true } : {}), ...(dm && t.edge ? { edge: t.edge, ...(t.edgeWhy ? { edgeWhy: t.edgeWhy } : {}) } : {}), ...(tagsOf(t).length ? { tags: tagsOf(t) } : {}), ...(this.mini(t) ? { mini: true } : {}), ring: t.ring || S.RINGFOR[t.kind] || 'mist', ...((l) => (l.length ? { badges: l } : {}))(badgesOf(t, this.wounds(t), dm)), ...((dm || t === me) && t.badges ? { put: Object.keys(t.badges).filter((k) => dm || !S.SECRET.includes(k)) } : {}), ...(t.saves ? { saves: { ...t.saves } } : {}), ...(t.intent ? { intent: copy(t.intent) } : {}), ...(t.side === 'hero' && t.plan && t.plan.sent ? { sent: true } : {}), ...(dm && t.plan ? { plan: { ...copy(t.plan), steps: (runs[t.id] = this.rehearse(t)).steps } } : {}) }));
    const at = d.order.findIndex((o) => o.id === d.turn); let next = null;
    if (at >= 0) for (let i = 1; i < d.order.length && !next; i++) { const { id } = d.order[(at + i) % d.order.length]; if (this.acts(id) && sees(id)) next = id; }
    const v = { phase: d.phase, mode: this.mode, approve: d.approve === true, via: true /* takes exact paths */, ...(this.byHand ? { hand: true } : {}), map: this.map.key || d.map, round: d.round, doors: { ...d.doors }, tokens, turn: sees(d.turn) ? d.turn : null, next, need: [...d.need],
      order: d.order.filter(({ id }) => sees(id) && this.find(id).out !== true && (this.awake(id) || this.find(id).side === 'hero')).map(({ id, roll, late, held }) => ({ id, roll, ...(late ? { late: true } : {}), ...(held ? { held: true } : {}) })) };
    if (!dm) { const view = this.inView; v.fog = Array.from({ length: this.h }, (_, y) => { const row = d.seen[y] || ''; let r = ''; for (let x = 0; x < this.w; x++) r += view.has(key(x, y)) ? '2' : row[x] === '1' ? '1' : '0'; return r; }); }
    // Traps and notes: the DM has all of it, the others only where one that was shown to them is.
    if (!dm) { const l = Object.values(d.marks || {}).filter((k) => k.shown && v.fog[k.y][k.x] !== '0').map(({ kind, name, x, y, done }) => ({ kind, name, x, y, ...(done ? { done } : {}) })); if (l.length) v.marks = l; }
    if (me && me.side === 'hero') {
      const can = !this.myTurn(me), battle = d.phase === 'battle', { held } = d.order.find((o) => o.id === me.id) || {};
      const stay = this.held(); v.me = { moveLeft: can && !stay ? this.canGo(me) : 0, speed: speedOf(me), acted: battle && can && d.acted, bonus: battle && can && d.bonus, uses: { ...me.uses, ...Object.fromEntries(kindOf(me).actions.filter((a) => a.slot).map((a) => [a.key, me.uses.slot])) }, ask: me.ask || null, unseen: this.unseen(me), noisy: !!me.noisy, light: !!(can && d.light), cast: !!(battle && can && d.cast), hideAt: can && !me.hid && kindOf(me).actions.some((a) => a.key === 'hide') ? this.reach(me).filter(([x, y]) => v.fog[y][x] !== '0' && this.unseen(me, { x, y })) : [], cheered: battle && me.cheered === d.round, ac: acOf(me), canReact: !me.reacted, reach: !can || stay === 'frozen' ? [] : stay ? this.goals(me).filter((p) => !this.heroes.some((o) => o !== me && o.intent && same(o.intent.to, p))) : this.reach(me).filter(([x, y]) => v.fog[y][x] !== '0'), queue: copy(me.queue), own: this.own(me), roll: me.roll ? (({ act, pool, target, ...q }) => ({ ...copy(q), ...(sees(target) ? { target } : {}), fixed: act.a === 'step' }))(me.roll) : null, offer: me.offer ? copy(me.offer) : null, conditions: [me.dodge && 'dodge', me.free && 'disengage', me.slow && 'slow', me.shield && 'shield', me.hid && 'hid', me.sap && 'sap'].filter(Boolean), canHold: !this.cantHold(me), held: held ? { ...held } : null };
    }
    if (me && me.side === 'hero') Object.assign(v.me, { deed: me.deed ? copy(me.deed) : null, rest: me.rest ? { ...me.rest, die: S.HITDIE[me.kind], con: conOf(me) } : null, hd: hdOf(me) });
    if (me && this.asks && (d.round || this.steps) && !isDown(me) && me.out !== true) { // what is left after the plan, as if it had happened; the fog stays the real one
      const r = this.rehearse(me), lit = ([x, y]) => v.fog[y][x] !== '0', after = r.g.view(who).me; v.me = { ...after, canReact: v.me.canReact, ask: v.me.ask, deed: v.me.deed, rest: v.me.rest, canHold: v.me.canHold, reach: after.reach.filter(lit), hideAt: (after.hideAt || []).filter(lit), queue: null, at: [r.me.x, r.me.y], doors: r.g.d.doors, plan: me.plan ? { ...copy(me.plan), steps: r.steps } : null };
    }
    if (dm) v.dm = { pending: copy(Object.values(d.rolls)), canUndo: this.undo.length > 0, fixed: !!d.fixed, wounds: d.wounds || 'all', minis: d.minis && d.minis.monster ? 'all' : d.minis && d.minis.hero ? 'heroes' : 'none', acted: d.phase === 'battle' && d.acted, shields: this.heroes.filter((t) => t.shield).map((t) => t.id), guards: this.heroes.filter((t) => !isDown(t) && !t.reacted && t.uses.slot > 0 && kindOf(t).actions.some((a) => a.react)).map((t) => t.id) };
    const foe = dm && d.phase === 'battle' && this.find(d.turn); if (foe && foe.side === 'monster') Object.assign(v.dm, { left: d.left, bonus: d.bonus, reach: this.reach(foe), clear: this.all.filter((x) => x !== foe && this.clear(foe, x)).map((x) => x.id) }); if (dm && d.phase === 'battle' && d.round) v.dm.drafts = Object.fromEntries(this.monsters.filter((t) => this.plans(t)).map((t) => { const { g, me: x } = runs[t.id] || this.rehearse(t); return [t.id, { at: [x.x, x.y], doors: { ...g.d.doors }, left: g.d.left, acted: g.d.acted, reach: g.reach(x), clear: g.all.filter((o) => o !== x && g.clear(x, o)).map((o) => o.id) }]; })); // where each monster is after its stack
    if (dm) { v.dm.own = !!d.own; v.dm.walk = d.walk ? d.walk.id : null; v.dm.waiting = this.heroes.filter((x) => x.offer || x.roll).map((x) => ({ id: x.id, ...(x.roll ? { roll: x.roll.label } : {}), ...(x.offer ? { foe: x.offer.id } : {}) })); }
    if (me && me.side === 'hero' && this.snared(me)) Object.assign(v.me, { hush: true, reach: [], moveLeft: 0 });
    if (dm) { v.dm.marks = copy(Object.values(d.marks || {})); v.dm.snares = copy(d.snares || []); }
    if (dm && this.byHand) v.dm.fog = Array.from({ length: this.h }, (_, y) => (d.seen[y] || '').padEnd(this.w, '0').slice(0, this.w));
    if (this.byHand) v.mist = this.misty; // what to draw; `fog` says which squares count
    if (dm) { v.dm.deeds = this.heroes.filter((x) => x.deed).map((x) => ({ id: x.id, ...copy(x.deed) })); v.dm.rest = d.rest ? { kind: d.rest.kind, waiting: this.heroes.filter((x) => x.rest).map((x) => x.id) } : null; }
    if (dm) v.dm.asked = copy(d.asked || null); // what the monster can still do
    return v;
  }
  drain() { const q = this.q; this.q = []; return q; }

  // ---------------- saves ----------------
  save() { return copy({ v: 1, c: this.c, d: this.d, undo: this.undo }); }
  static load(o, { rand, now, maps } = {}) {
    const no = () => { throw new Error('not a saved game'); }, obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x), int = Number.isInteger;
    if (!obj(o) || o.v !== 1 || !obj(o.c) || !int(o.c.n) || !int(o.c.secret) || !obj(o.d) || !Array.isArray(o.undo)) no();
    const g = new Game({ map: o.d.map, rand, now, maps }, true), d = copy(o.d); if (!Array.isArray(d.seen) || !d.seen.every((r) => typeof r === 'string')) d.seen = []; if (d.mist && (!Array.isArray(d.mist) || !d.mist.every((r) => typeof r === 'string' && /^[0-9a-f]*$/.test(r)))) delete d.mist; if (d.bonus === undefined) d.bonus = false; // saves from before the fog
    if (!Object.keys(g.d).every((k) => k === 'face' || has(d, k)) || !['explore', 'battle'].includes(d.phase) || !Array.isArray(d.order) || !Array.isArray(d.need) || !obj(d.doors) || !obj(d.tokens) || !obj(d.rolls) || !int(d.round) || !int(d.left)) no();
    for (const [id, t] of Object.entries(d.tokens)) if (!obj(t) || t.id !== id || !/^[hm]\d+$/.test(id) || t.side !== (id[0] === 'h' ? 'hero' : 'monster') || !has(t.side === 'hero' ? S.CLASSES : S.MONSTERS, t.kind) || ![t.x, t.y, t.hp, t.max].every(int) || !obj(t.uses)) no();
    for (const t of Object.values(d.tokens)) if (t.side === 'hero' && !Number.isInteger(t.uses.slot) && usesOf(S.CLASSES[t.kind]).slot) t.uses.slot = 2; // from before the shared slots
    g.d = d; g.c = copy(o.c); g.undo = copy(o.undo); g.face(); g.repair(); g.q = []; return g;
  }
}
module.exports = { Game };
