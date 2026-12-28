'use strict';
// Rules checks: `node game-tests.js`. No server and no files. A number changes the random games: `node game-tests.js 7`.
const assert = require('assert');
const S = require('./public/shared.js'), { Game } = require('./game.js');
let MAPS = {}; try { MAPS = require('./public/maps.js'); } catch { /* not there yet */ }
const SEED = +process.argv[2] || 1;

// ---------------- tools ----------------
function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Loaded dice: fixed(20, 15) makes a d20 give 15. After the list is used up, every die shows 1.
const fixed = (...list) => { const q = []; for (let i = 0; i < list.length; i += 2) q.push((list[i + 1] - 0.5) / list[i]); const f = () => (q.length ? q.shift() : 0); f.add = (sides, v) => q.push((v - 0.5) / sides); return f; };
const ROWS = {
  hall: ['##########', '#........#', '#........#', '#........#', '#........#', '##########'],
  rooms: ['###########', '#....#....#', '#....+....#', '#....#....#', '#.~~.#....#', '#.~~.######', '#.........#', '###########'],
  tiny: ['#####', '#...#', '#...#', '#...#', '#####'], corner: ['#####', '#.#.#', '#..##', '##..#', '#####'],
};
const maps = Object.fromEntries(Object.entries(ROWS).map(([id, tiles]) => [id, { id, name: id, w: tiles[0].length, h: tiles.length, tiles, spawns: [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2], [3, 2]], monsters: [], props: [], theme: 'crypt' }]));
const CLS = Object.keys(S.CLASSES), canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
function make(map, heroes = ['fighter'], rand = dice(5)) { const g = new Game({ map, maps, rand, now: 0 }); heroes.forEach((cls, i) => g.addHero('h' + (i + 1), { name: 'Hero ' + (i + 1), cls, color: i })); g.drain(); return g; }
const ok = (g, who, m) => assert.equal(g.act(who, m, 0), null, `${who} ${JSON.stringify(m)}`);
const no = (g, code, who, m) => { const was = JSON.stringify(g.save()), q = g.q.length; assert.equal(g.act(who, m, 0), code, `${who} ${JSON.stringify(m)}`); assert.equal(JSON.stringify(g.save()), was, 'an error changes nothing'); assert.equal(g.q.length, q); };
const tok = (g, id, who = 'dm') => g.view(who).tokens.find((t) => t.id === id), at = (g, id) => { const t = tok(g, id); return [t.x, t.y]; };
const put = (g, id, x, y) => { if (String(at(g, id)) !== String([x, y])) ok(g, 'dm', { a: 'move', id, x, y, free: true }); };
const spawn = (g, kind, x, y, hidden) => { const had = g.view('dm').tokens.map((t) => t.id); ok(g, 'dm', { a: 'spawn', kind, x, y }); const { id } = g.view('dm').tokens.find((t) => !had.includes(t.id)); if (hidden) ok(g, 'dm', { a: 'hide', id, on: true }); return id; };
const evs = (g, e) => g.drain().filter((x) => !e || x.ev.e === e);
const battle = (g, first) => { ok(g, 'dm', { a: 'battle' }); while (g.view('dm').need.length) ok(g, 'dm', { a: 'init', id: g.view('dm').need[0] }); for (let i = 0; first && g.view('dm').turn !== first && i < 60; i++) ok(g, 'dm', { a: 'next' }); if (first) assert.equal(g.view('dm').turn, first); };
const pend = (g) => g.view('dm').dm.pending;

// The slow, simple way to find every distance, to compare with. Written apart from game.js on purpose.
function distances(g, map, id, asHero) {
  const v = g.view('dm'), me = v.tokens.find((t) => t.id === id), T = (x, y) => { const c = (map.tiles[y] || '')[x] || ' '; return c === '+' ? (v.doors[x + ',' + y] ? '.' : '#') : c === ' ' ? '#' : c; };
  const foe = (x, y) => v.tokens.some((t) => t.x === x && t.y === y && t.side !== me.side && !t.down && !(asHero && t.hidden)), D = {}; D[me.x + ',' + me.y] = 0;
  for (const todo = [me.x + ',' + me.y]; todo.length;) {
    { const k = todo.shift(); const [x, y] = k.split(',').map(Number); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const a = x + dx, b = y + dy; if ((!dx && !dy) || T(a, b) === '#' || foe(a, b) || (dx && dy && (T(a, y) === '#' || T(x, b) === '#'))) continue;
      const c = D[k] + (T(a, b) === '~' ? 2 : 1), n = a + ',' + b; if (D[n] === undefined || c < D[n]) { D[n] = c; todo.push(n); }
    } }
  }
  return D;
}

const TESTS = [
  ['heroes start with their class, on their own squares', () => {
    const g = make('hall', [...CLS, 'rogue', 'wizard']), v = g.view(null); assert.equal(v.phase, 'explore'); assert.equal(new Set(v.tokens.map((t) => t.x + ',' + t.y)).size, 6);
    CLS.forEach((c, i) => { const t = v.tokens[i]; assert.deepEqual([t.kind, t.hp, t.max, t.hurt, t.down, t.color], [c, S.CLASSES[c].hp, S.CLASSES[c].hp, 0, false, i]); });
    assert.deepEqual(g.view('h1').me.uses, { javelin: 8, wind: 2 }); assert(!v.me && !v.dm); assert.throws(() => g.addHero('h9', { name: 'x', cls: '__proto__', color: 0 }));
    const f = new Game({ map: 'hall', maps, rand: dice(1) }); for (const [x, y] of maps.hall.spawns) spawn(f, 'goblin', x, y); f.addHero('h1', { name: 'Late', cls: 'rogue', color: 0 }); assert.deepEqual(at(f, 'h1'), [1, 3]);
    const w = new Game({ map: 'no such map', rand: dice(1) }); w.addHero('h1', { name: 'A', cls: 'rogue', color: 0 }); assert(w.view('dm').tokens.length > 1);
  }],
  ['walking: walls, corners, rubble, doors, speed', () => {
    const g = make('rooms'); no(g, 'blocked', 'h1', { a: 'move', x: 0, y: 0 }); no(g, 'blocked', 'h1', { a: 'move', x: 7, y: 1 }); no(g, 'bad', 'h1', { a: 'move', x: 99, y: 1 }); no(g, 'no', 'h1', { a: 'move', x: 1, y: 1 });
    put(g, 'h1', 1, 4); g.drain(); assert(!g.view('h1').me.reach.some(([x, y]) => x === 1 && y === 4)); ok(g, 'h1', { a: 'move', x: 4, y: 4 }); assert.deepEqual(evs(g, 'move')[0].ev.path, [[1, 4], [2, 3], [3, 3], [4, 4]]); // round the rubble
    no(g, 'far', 'h1', { a: 'door', x: 5, y: 2 }); ok(g, 'h1', { a: 'move', x: 4, y: 2 }); no(g, 'blocked', 'h1', { a: 'move', x: 5, y: 2 }); no(g, 'bad', 'h1', { a: 'door', x: 5, y: 1 }); g.drain();
    ok(g, 'h1', { a: 'door', x: 5, y: 2 }); assert.deepEqual(evs(g), [{ to: null, ev: { e: 'door', x: 5, y: 2, open: true, by: 'h1' } }]); assert.deepEqual(g.view(null).doors, { '5,2': true });
    ok(g, 'h1', { a: 'move', x: 6, y: 1 }); assert.deepEqual(evs(g, 'move')[0].ev.path, [[4, 2], [5, 2], [6, 2], [6, 1]]); // straight through the door, then up
    put(g, 'h1', 5, 2); no(g, 'blocked', 'dm', { a: 'door', x: 5, y: 2 }); put(g, 'h1', 1, 1); no(g, 'far', 'h1', { a: 'move', x: 9, y: 1 }); ok(g, 'dm', { a: 'door', x: 5, y: 2 }); assert.deepEqual(g.view(null).doors, {});
    const c = make('corner'); no(c, 'blocked', 'h1', { a: 'move', x: 3, y: 1 }); ok(c, 'h1', { a: 'move', x: 2, y: 3 });
    const m = make('hall', ['fighter', 'rogue']); put(m, 'h1', 1, 1); put(m, 'h2', 2, 1); no(m, 'blocked', 'h1', { a: 'move', x: 2, y: 1 }); for (let y = 1; y < 5; y++) spawn(m, 'goblin', 4, y); no(m, 'blocked', 'h1', { a: 'move', x: 6, y: 1 });
  }],
  ['a turn: split movement, one action, only your turn', () => {
    const g = make('hall', ['fighter', 'rogue']), m = spawn(g, 'ogre', 8, 4); battle(g, 'h1'); no(g, 'turn', 'h2', { a: 'move', x: 5, y: 1 }); no(g, 'turn', 'h2', { a: 'end' }); no(g, 'turn', 'h2', { a: 'go' }); assert.deepEqual(g.view('h2').me.reach, []);
    put(g, 'h1', 1, 1); ok(g, 'h1', { a: 'move', x: 1, y: 3 }); assert.equal(g.view('h1').me.moveLeft, 4); no(g, 'far', 'h1', { a: 'move', x: 6, y: 3 }); ok(g, 'h1', { a: 'move', x: 4, y: 4 }); assert.equal(g.view('h1').me.moveLeft, 1);
    ok(g, 'h1', { a: 'use', key: 'javelin', target: m }); assert.equal(g.view('h1').me.uses.javelin, 7); assert.equal(g.view('h1').me.acted, true); no(g, 'used', 'h1', { a: 'use', key: 'dodge' }); ok(g, 'h1', { a: 'move', x: 5, y: 4 }); no(g, 'far', 'h1', { a: 'move', x: 6, y: 4 });
    const { next } = g.view('h1'); ok(g, 'h1', { a: 'end' }); assert.equal(g.view(null).turn, next); no(g, 'turn', 'h1', { a: 'move', x: 4, y: 4 });
  }],
  ['attacks: hit, miss, critical, save, never miss; the DM decides', () => {
    const r = fixed(), g = make('hall', ['fighter', 'wizard'], r), m = spawn(g, 'skeleton', 3, 1); put(g, 'h2', 1, 2); put(g, 'h1', 2, 1);
    const shot = (who, key, list, want) => { for (let i = 0; i < list.length; i += 2) r.add(list[i], list[i + 1]); g.drain(); ok(g, who, { a: 'use', key, target: m }); const p = pend(g)[0]; assert.deepEqual(evs(g, 'roll')[0].ev, { e: 'roll', ...p }); for (const k in want) assert.equal(p[k], want[k], key + ' ' + k); assert.equal(tok(g, m).hp, 13); return p; };
    const drop = (p, yes = false) => ok(g, 'dm', { a: 'decide', roll: p.n, ok: yes });
    let p = shot('h1', 'greatsword', [20, 9, 6, 2, 6, 3], { by: 'h1', d20: 9, mod: 5, total: 14, dmg: 8, ok: true, target: m, fx: 'slash' }); no(g, 'used', 'h1', { a: 'use', key: 'flail', target: m }); no(g, 'bad', 'h1', { a: 'decide', roll: p.n, ok: true }); no(g, 'bad', 'dm', { a: 'decide', roll: p.n, ok: 1 }); no(g, 'bad', 'dm', { a: 'decide', roll: 'constructor', ok: true }); drop(p);
    assert.deepEqual(evs(g).map((x) => x.ev), [{ e: 'hit', target: m, dmg: 3, by: 'h1', fx: 'slash', n: p.n, graze: true }]); const mend = () => ok(g, 'dm', { a: 'hp', id: m, by: 3 }); mend(); drop(shot('h1', 'greatsword', [20, 8], { total: 13, ok: false })); mend(); drop(shot('h1', 'flail', [20, 20, 8, 5, 8, 6], { ok: true, crit: true, dmg: 14 })); drop(shot('h1', 'flail', [20, 1], { ok: false }));
    put(g, 'h1', 1, 1); drop(shot('h2', 'hands', [6, 6, 6, 1, 6, 1, 20, 9], { d20: 9, mod: 3, total: 12, ok: true, dmg: 8 })); assert.equal(tok(g, m).hp, 9); ok(g, 'dm', { a: 'hp', id: m, by: 4 }); /* it saved: half */ p = shot('h2', 'missile', [4, 4, 4, 4, 4, 4], { d20: null, dmg: 15, ok: true });
    no(g, 'used', 'h2', { a: 'use', key: 'hands', target: m }); put(g, 'h1', 2, 1); g.drain(); drop(p, true); assert.deepEqual(evs(g).map((x) => x.ev.e), ['hit', 'down']); assert.deepEqual([tok(g, m).hp, tok(g, m).down, tok(g, m, null).hp], [0, true, undefined]); no(g, 'down', 'h1', { a: 'use', key: 'flail', target: m }); no(g, 'bad', 'h1', { a: 'use', key: 'flail', target: 'h2' });
  }],
  ['range and a clear line', () => {
    const g = make('rooms', ['wizard']), m = spawn(g, 'ogre', 7, 2), show = () => ok(g, 'dm', { a: 'hide', id: m, on: false }); put(g, 'h1', 3, 2); no(g, 'bad', 'h1', { a: 'use', key: 'firebolt', target: m }); show(); no(g, 'blocked', 'h1', { a: 'use', key: 'firebolt', target: m }); no(g, 'far', 'h1', { a: 'use', key: 'dagger', target: m });
    ok(g, 'dm', { a: 'door', x: 5, y: 2 }); ok(g, 'h1', { a: 'use', key: 'firebolt', target: m }); put(g, 'h1', 4, 1); ok(g, 'dm', { a: 'decide', roll: pend(g)[0].n, ok: false }); put(g, m, 6, 1); show(); no(g, 'blocked', 'h1', { a: 'use', key: 'firebolt', target: m });
    for (const map of ['rooms', 'corner', 'hall']) { const h = make(map); for (let i = 0; i < 80; i++) for (let j = 0; j < 80; j++) { const a = { x: i % 11, y: i / 11 | 0 }, b = { x: j % 11, y: j / 11 | 0 }; if (h.open(a.x, a.y) && h.open(b.x, b.y)) assert.equal(h.clear(a, b), h.clear(b, a)); } }
    assert.equal(make('corner').clear({ x: 2, y: 2 }, { x: 3, y: 1 }), false);
  }],
  ['healing, down and up again', () => {
    const g = make('hall', ['cleric', 'fighter']); put(g, 'h1', 1, 1); put(g, 'h2', 2, 1); no(g, 'no', 'h1', { a: 'use', key: 'cure', target: 'h2' }); ok(g, 'dm', { a: 'hp', id: 'h2', by: -500 }); assert.deepEqual([tok(g, 'h2').hp, tok(g, 'h2').hurt], [0, 3]);
    no(g, 'down', 'h2', { a: 'move', x: 3, y: 3 }); no(g, 'down', 'h2', { a: 'use', key: 'wind' }); no(g, 'no', 'dm', { a: 'hp', id: 'h2', by: -1 }); g.drain(); ok(g, 'h1', { a: 'use', key: 'cure', target: 'h2' }); const [{ ev }] = evs(g, 'heal'); assert.equal(tok(g, 'h2').hp, ev.n); assert(ev.n > 4 && ev.n <= 12); ok(g, 'dm', { a: 'hp', id: 'h2', by: -5 }); ok(g, 'h1', { a: 'use', key: 'word', target: 'h2' }); ok(g, 'dm', { a: 'hp', id: 'h2', by: -5 }); no(g, 'used', 'h1', { a: 'use', key: 'cure', target: 'h2' });
    const m = spawn(g, 'goblin', 5, 3); ok(g, 'dm', { a: 'hp', id: m, by: -10 }); put(g, 'h1', 5, 3); ok(g, 'dm', { a: 'hp', id: m, by: 4 }); assert.notDeepEqual(at(g, m), [5, 3]); assert.equal(tok(g, m).hp, 4); // it fell where a hero now stands
  }],
  ['dodge lasts until that hero\'s next turn starts', () => {
    const r = fixed(), g = make('hall', ['fighter', 'rogue'], r), m = spawn(g, 'goblin', 3, 2); put(g, 'h1', 2, 2); no(g, 'no', 'h1', { a: 'use', key: 'dodge' }); battle(g, 'h1');
    const hit = (dis) => { r.add(20, 18); if (dis) r.add(20, 3); ok(g, 'dm', { a: 'use', id: m, key: 'scimitar', target: 'h1' }); const p = pend(g)[0]; assert.equal(p.d20, dis ? 3 : 18); assert.equal(!!p.dis, dis); ok(g, 'dm', { a: 'decide', roll: p.n, ok: false }); };
    hit(false); ok(g, 'h1', { a: 'use', key: 'dodge' }); assert.deepEqual(g.view('h1').me.conditions, ['dodge']); const saved = Game.load(g.save(), { rand: r, maps }); assert.deepEqual(saved.view('h1'), g.view('h1'));
    hit(true); ok(g, 'h1', { a: 'end' }); while (g.view('dm').turn !== 'h1') { hit(true); ok(g, 'dm', { a: 'next' }); } hit(false); assert.deepEqual(g.view('h1').me.conditions, []);
  }],
  ['checks and dice, and the DM\'s secret ones', () => {
    const r = fixed(20, 10, 20, 10, 6, 3, 6, 4), g = make('hall', ['rogue'], r); ok(g, 'h1', { a: 'roll', skill: 'Stealth' }); ok(g, 'h1', { a: 'roll', stat: 'str' }); ok(g, 'h1', { a: 'dice', d: '2d6+1' }); ok(g, 'dm', { a: 'dice', d: 'd20', secret: true }); const l = g.drain();
    assert.deepEqual(l.map((x) => [x.to, x.ev.total, x.ev.label]), [[null, 17, 'Stealth'], [null, 11, 'Strength'], [null, 8, '2d6+1'], ['dm', 1, '1d20']]); ok(g, 'h1', { a: 'dice', d: 'D4' }); assert.equal(g.drain()[0].ev.n, l[2].ev.n + 1); // no missing number
    for (const d of ['', 'd', '0d6', '21d6', '1d1', '1d101', '1d6+', '99999999d6', '1d6+1d6', null, 6, {}, ['1d6'], '1e9d6', '-1d6']) no(g, 'bad', 'h1', { a: 'dice', d }); no(g, 'bad', 'dm', { a: 'dice', d: '1d6', secret: 'yes' });
    for (const m of [{ stat: 'constructor' }, { stat: 'toString' }, { skill: '__proto__' }, { stat: ['str'] }, {}, { stat: 'str', skill: 'Stealth' }]) no(g, 'bad', 'h1', { a: 'roll', ...m }); assert.equal(g.view('dm').dm.canUndo, false);
  }],
  ['initiative: rolled, rolled by the DM, or skipped', () => {
    const g = make('hall', ['fighter', 'rogue', 'wizard']), m = spawn(g, 'goblin', 8, 4); g.drain(); no(g, 'no', 'h1', { a: 'init' }); no(g, 'no', 'dm', { a: 'next' }); no(g, 'no', 'dm', { a: 'peace' }); ok(g, 'dm', { a: 'battle' }); let v = g.view('h1'); assert.deepEqual([v.phase, v.round, v.turn, v.need, v.order.map((o) => o.id)], ['battle', 0, null, ['h1', 'h2', 'h3'], [m]]); no(g, 'turn', 'h1', { a: 'move', x: 5, y: 3 }); no(g, 'no', 'dm', { a: 'battle' });
    ok(g, 'h1', { a: 'init' }); no(g, 'used', 'h1', { a: 'init' }); ok(g, 'dm', { a: 'init', id: 'h2' }); no(g, 'used', 'dm', { a: 'init', id: 'h2' }); ok(g, 'dm', { a: 'next' }); v = g.view('h3'); assert.equal(v.round, 1); assert(v.turn); assert.deepEqual(v.need, ['h3']); ok(g, 'h3', { a: 'init' }); v = g.view(null);
    assert.equal(v.order.length, 4); assert.deepEqual(v.order.map((o) => o.roll), v.order.map((o) => o.roll).sort((a, b) => b - a)); const seen = new Set(); while (g.view('dm').round === 1) { seen.add(g.view('dm').turn); assert(g.view('dm').next); ok(g, 'dm', { a: 'next' }); } assert(seen.size >= 3);
    ok(g, 'dm', { a: 'peace' }); assert.deepEqual([g.view(null).order, g.view(null).turn], [[], null]); const e = make('hall', ['rogue', 'rogue']); ok(e, 'dm', { a: 'battle' }); ok(e, 'dm', { a: 'next' }); assert(e.view(null).turn); // nobody rolled: next rolls for them
    const w = make('hall', ['fighter', 'rogue']); ok(w, 'dm', { a: 'battle' }); ok(w, 'h1', { a: 'init' }); ok(w, 'dm', { a: 'hp', id: 'h2', by: -99 }); assert(w.view(null).turn); // a hero who is down keeps nobody waiting
  }],
  ['joining, leaving, falling and dying in the middle of a turn', () => {
    const g = make('hall', ['fighter', 'rogue', 'cleric']), a = spawn(g, 'goblin', 8, 4), b = spawn(g, 'goblin', 8, 3); battle(g, 'h1'); let { next } = g.view(null); g.removeHero('h1'); let v = g.view(null); assert.equal(v.turn, next); assert(!v.order.some((o) => o.id === 'h1')); assert(!tok(g, 'h1')); no(g, 'bad', 'h1', { a: 'end' });
    g.addHero('h4', { name: 'New', cls: 'wizard', color: 0 }); assert.deepEqual(g.view(null).need, ['h4']); ok(g, 'h4', { a: 'init' }); while (g.view(null).turn !== 'h2') ok(g, 'dm', { a: 'next' }); ({ next } = g.view(null)); ok(g, 'dm', { a: 'hp', id: 'h2', by: -99 }); assert.equal(g.view(null).turn, next); const die = (id) => { Object.assign(g.find(id), { dead: true }); g.settle(); }; die('h2'); for (let i = 0; i < 9; i++) { assert.notEqual(g.view(null).turn, 'h2'); ok(g, 'dm', { a: 'next' }); }
    ok(g, 'dm', { a: 'hp', id: a, by: -99 }); while (g.view(null).turn !== b) ok(g, 'dm', { a: 'next' }); ok(g, 'dm', { a: 'remove', id: b }); v = g.view(null); assert(['h3', 'h4'].includes(v.turn)); assert(!v.order.some((o) => o.id === a || o.id === b)); ok(g, 'dm', { a: 'next' });
    ok(g, 'dm', { a: 'hp', id: 'h3', by: -99 }); die('h3'); ok(g, 'dm', { a: 'hp', id: 'h4', by: -99 }); assert.equal(g.view(null).turn, 'h4'); die('h4'); assert.equal(g.view(null).turn, null); no(g, 'no', 'dm', { a: 'next' }); ok(g, 'dm', { a: 'hp', id: 'h3', by: 1 }); assert.equal(g.view(null).turn, 'h3'); const c = spawn(g, 'skeleton', 8, 1); assert(g.view(null).order.some((o) => o.id === c));
    ok(g, 'dm', { a: 'peace' }); ok(g, 'dm', { a: 'battle' }); for (const id of ['h2', 'h3', 'h4']) g.removeHero(id); assert.equal(g.view(null).turn, c); // the last one everybody waited for left
  }],
  ['hold: the rest of the turn comes at the bottom of the list', () => {
    const g = make('hall', ['fighter', 'rogue', 'cleric']), m = spawn(g, 'ogre', 8, 4), order = (x = g) => x.view(null).order.map((o) => o.id); no(g, 'no', 'h1', { a: 'hold' }); battle(g); while (g.view(null).turn !== order()[0]) ok(g, 'dm', { a: 'next' });
    while (g.view(null).turn[0] !== 'h') ok(g, 'dm', { a: 'next' }); const id = g.view(null).turn, was = order(), after = g.view(null).next, round = g.view(null).round, me = () => g.view(id).me; for (const x of ['h1', 'h2', 'h3']) if (x !== id) { no(g, 'turn', x, { a: 'hold' }); assert.equal(g.view(x).me.canHold, false); }
    put(g, id, 2, 3); ok(g, id, { a: 'use', key: 'dodge' }); const dodge = !!g.find(id).dodge; ok(g, id, { a: 'move', x: 3, y: 4 }); const left = me().moveLeft; assert(left > 0); assert.equal(me().canHold, true); const before = canon(g.save().d); g.drain();
    ok(g, id, { a: 'hold' }); assert.deepEqual(g.drain().map((e) => e.ev.e), ['hold', 'turn']); assert.deepEqual(order(), [...was.filter((x) => x !== id), id]); assert.equal(g.view(null).turn, after); assert.deepEqual([me().moveLeft, me().held, me().canHold], [0, { left, acted: true, bonus: false }, false]); no(g, 'turn', id, { a: 'move', x: 3, y: 3 });
    const h = Game.load(g.save(), { rand: dice(1), maps }); ok(h, 'dm', { a: 'undo' }); assert.equal(canon(h.save().d), before); g.addHero('h9', { name: 'Late', cls: 'rogue', color: 4 }); ok(g, 'h9', { a: 'init' }); assert.equal(order().pop(), id); // somebody new still comes before
    while (g.view(null).turn !== id) ok(g, 'dm', { a: 'next' }); assert.deepEqual([g.view(null).round, me().moveLeft, me().acted, me().held, !!g.find(id).dodge], [round, left, true, null, dodge]); no(g, 'used', id, { a: 'hold' }); ok(g, id, { a: 'end' }); assert.equal(g.view(null).round, round + 1);
    while (g.view(null).turn !== id) ok(g, 'dm', { a: 'next' }); assert.deepEqual([g.view(null).round, me().moveLeft, me().acted, order().pop()], [round + 1, me().speed, false, id]); no(g, 'no', id, { a: 'hold' }); // a full turn again, still last: nobody to wait for
    ok(g, 'dm', { a: 'next' }); while (g.view(null).turn[0] !== 'h') ok(g, 'dm', { a: 'next' }); const two = g.view(null).turn; ok(g, two, { a: 'hold' }); assert.equal(order().pop(), two); ok(g, 'dm', { a: 'hp', id: two, by: -99 }); const r = g.view(null).round; while (g.view(null).round === r) ok(g, 'dm', { a: 'next' }); assert.equal(g.view(two).me.held, null); // down when it came: lost
    const q = make('hall', ['fighter']), o = spawn(q, 'ogre', 8, 4, true); battle(q); while (q.view('dm').turn !== 'h1' || q.d.order[0].id !== 'h1') { if (q.d.order[0].id !== 'h1') { ok(q, 'dm', { a: 'peace' }); battle(q); } else ok(q, 'dm', { a: 'next' }); } assert.equal(q.view('h1').me.canHold, false); no(q, 'no', 'h1', { a: 'hold' }); assert(q.find(o)); // says nothing about a hidden monster
  }],
  ['a bonus action, dash, disengage, opportunity attacks, close shots, slow, advantage', () => {
    const g = make('hall', ['fighter', 'wizard'], dice(8)), m = spawn(g, 'ogre', 5, 2); put(g, 'h1', 4, 2); put(g, 'h2', 8, 4); battle(g, 'h1'); const me = () => g.view('h1').me, mine = () => { ok(g, 'dm', { a: 'next' }); while (g.view('dm').turn !== 'h1') ok(g, 'dm', { a: 'next' }); while (pend(g).length) ok(g, 'dm', { a: 'decide', roll: pend(g)[0].n, ok: false }); };
    ok(g, 'dm', { a: 'hp', id: 'h1', by: -5 }); ok(g, 'h1', { a: 'use', key: 'wind' }); assert.deepEqual([me().acted, me().bonus], [false, true]); ok(g, 'dm', { a: 'hp', id: 'h1', by: -5 }); no(g, 'used', 'h1', { a: 'use', key: 'wind' }); ok(g, 'h1', { a: 'use', key: 'dash' }); assert.equal(me().moveLeft, 12); no(g, 'used', 'h1', { a: 'use', key: 'flail', target: m });
    ok(g, 'h1', { a: 'move', x: 4, y: 3 }); assert.equal(pend(g).length, 0); ok(g, 'h1', { a: 'move', x: 2, y: 3 }); assert.deepEqual(pend(g).map((r) => [r.by, r.target, r.opp]), [[m, 'h1', true]]); ok(g, 'h1', { a: 'move', x: 4, y: 3 }); ok(g, 'h1', { a: 'move', x: 2, y: 3 }); assert.equal(pend(g).length, 1); // one reaction
    mine(); put(g, 'h1', 4, 2); ok(g, 'h1', { a: 'use', key: 'disengage' }); ok(g, 'h1', { a: 'move', x: 1, y: 2 }); assert.equal(pend(g).length, 0); mine(); put(g, 'h1', 4, 2); while (g.view('dm').turn !== m) ok(g, 'dm', { a: 'next' }); ok(g, 'dm', { a: 'move', id: m, x: 7, y: 2 }); assert.deepEqual(pend(g).map((r) => [r.by, r.opp]), [['h1', true]]);
    ok(g, 'dm', { a: 'decide', roll: pend(g)[0].n, ok: false }); put(g, m, 7, 3); while (g.view('dm').turn !== 'h2') ok(g, 'dm', { a: 'next' }); ok(g, 'h2', { a: 'use', key: 'frost', target: m }); const r = () => pend(g)[0]; assert.equal(r().dis, true); assert.equal(r().dice.length, 2); const { dice: d } = r();
    for (const [on, v] of [['adv', Math.max(...d)], [null, d[0]], ['dis', Math.min(...d)]]) { ok(g, 'dm', { a: 'edge', roll: r().n, on }); assert.deepEqual([r().d20, r().total], [v, v + 5]); assert.equal(!!r().crit, v === 20); } no(g, 'no', 'dm', { a: 'edge', roll: r().n, on: 'dis' }); no(g, 'bad', 'dm', { a: 'edge', roll: r().n, on: 'x' }); no(g, 'bad', 'h2', { a: 'edge', roll: r().n, on: 'adv' });
    ok(g, 'dm', { a: 'decide', roll: r().n, ok: true }); while (g.view('dm').turn !== m) ok(g, 'dm', { a: 'next' }); assert.equal(g.d.left, 6); while (g.view('dm').turn !== 'h2') ok(g, 'dm', { a: 'next' }); while (g.view('dm').turn !== m) ok(g, 'dm', { a: 'next' }); assert.equal(g.d.left, 8); // slow for one turn
  }],
  ['a cone burns everybody in it, Shield, glow, shared slots', () => {
    const g = make('hall', ['wizard', 'cleric', 'fighter'], dice(3)), a = spawn(g, 'ogre', 5, 2), b = spawn(g, 'ogre', 5, 3), far = spawn(g, 'ogre', 1, 4); put(g, 'h1', 3, 2); put(g, 'h2', 2, 3); put(g, 'h3', 4, 2); const done = (yes) => { while (pend(g).length) ok(g, 'dm', { a: 'decide', roll: pend(g)[0].n, ok: yes }); };
    ok(g, 'h1', { a: 'use', key: 'hands', target: a }); assert.deepEqual(pend(g).map((r) => r.target).sort(), [a, b, 'h3'].sort()); assert.equal(new Set(pend(g).map((r) => r.dmg)).size, 1); const { dmg } = pend(g)[0], hp = tok(g, a).hp; ok(g, 'dm', { a: 'decide', roll: pend(g).find((r) => r.target === a).n, ok: false }); assert.equal(tok(g, a).hp, hp - Math.floor(dmg / 2)); assert.equal(tok(g, far).hp, 68); done(false);
    assert.equal(g.view('h1').me.uses.missile, 1); no(g, 'no', 'h1', { a: 'use', key: 'shield' }); for (let i = 0; i < 40 && !pend(g).some((r) => r.ok && !r.crit); i++) { done(false); ok(g, 'dm', { a: 'use', id: a, key: kind(a), target: 'h1' }); } function kind() { return S.MONSTERS.ogre.actions.find((x) => x.range > 1 || x.type === 'ranged').key; }
    const r = pend(g)[0], ac = S.CLASSES.wizard.ac; no(g, 'bad', 'h2', { a: 'react', roll: r.n }); ok(g, 'h1', { a: 'react', roll: r.n }); assert.equal(pend(g)[0].ok, r.total >= ac + 5); assert.deepEqual([g.view('h1').me.ac, g.view('h1').me.uses.hands], [ac + 5, 0]); no(g, 'used', 'h1', { a: 'react', roll: r.n }); done(false);
    put(g, 'h2', 1, 1); ok(g, 'h2', { a: 'use', key: 'bolt', target: a }); done(true); ok(g, 'h3', { a: 'use', key: 'greatsword', target: a }); assert.equal(pend(g)[0].adv, true); done(false); ok(g, 'h3', { a: 'use', key: 'greatsword', target: a }); assert.equal(pend(g)[0].adv, undefined);
  }],
  ['a plan with a bonus action, Disengage ends with the turn, how a fight ends, what the monster can do', () => {
    const g = make('hall', ['fighter', 'cleric'], dice(4)), m = spawn(g, 'ogre', 6, 2), n = spawn(g, 'goblin', 8, 2); put(g, 'h1', 1, 2); put(g, 'h2', 1, 4); battle(g, 'h2'); ok(g, 'dm', { a: 'hp', id: 'h1', by: -6 });
    no(g, 'bad', 'h1', { a: 'queue', bonus: { key: 'flail', target: m } }); ok(g, 'h1', { a: 'queue', move: [5, 2], use: { key: 'flail', target: m }, bonus: { key: 'wind' } }); assert.deepEqual(g.view('h1').me.queue, { move: [5, 2], use: { key: 'flail', target: m }, bonus: { key: 'wind', target: null } });
    while (g.view('dm').turn !== 'h1') ok(g, 'dm', { a: 'next' }); const hp = tok(g, 'h1').hp; ok(g, 'h1', { a: 'go' }); const me = g.view('h1').me; assert.deepEqual([at(g, 'h1'), me.acted, me.bonus, me.queue], [[5, 2], true, true, null]); assert(tok(g, 'h1').hp > hp); while (pend(g).length) ok(g, 'dm', { a: 'decide', roll: pend(g)[0].n, ok: false });
    while (g.view('dm').turn !== 'h2') ok(g, 'dm', { a: 'next' }); ok(g, 'h2', { a: 'use', key: 'disengage' }); assert.deepEqual(tok(g, 'h2').tags, ['free']); ok(g, 'h2', { a: 'end' }); assert.equal(tok(g, 'h2').tags, undefined);
    while (g.view('dm').turn !== m) ok(g, 'dm', { a: 'next' }); const v = g.view('dm').dm; assert.equal(v.left, 8); assert(v.reach.length > 5); assert.equal(g.view('h1').dm, undefined);
    ok(g, 'dm', { a: 'hp', id: n, by: -50 }); no(g, 'bad', 'dm', { a: 'peace', why: 'x' }); g.drain(); ok(g, 'dm', { a: 'peace', why: 'flee' }); const [{ ev }] = evs(g, 'peace'); assert.deepEqual([ev.why, ev.fell, ev.fled], ['flee', ['Goblin 1'], ['Ogre 1']]); assert.equal(tok(g, m), undefined); ok(g, 'dm', { a: 'undo' }); assert(tok(g, m)); assert.equal(g.view('dm').phase, 'battle');
    ok(g, 'dm', { a: 'hp', id: m, by: -500 }); g.drain(); ok(g, 'dm', { a: 'peace' }); assert.equal(evs(g, 'peace')[0].ev.why, 'won');
  }],
  ['death saves, first aid, Help and half cover', () => {
    const r = fixed(), g = make('hall', ['fighter', 'cleric', 'wizard'], r), m = spawn(g, 'ogre', 7, 2); put(g, 'h1', 6, 2); put(g, 'h2', 5, 2); put(g, 'h3', 2, 2); battle(g, m); const until = (id) => { for (let i = 0; i < 9 && g.view('dm').turn !== id; i++) ok(g, 'dm', { a: 'next' }); assert.equal(g.view('dm').turn, id); }, tags = (id) => tok(g, id).tags;
    ok(g, 'dm', { a: 'hp', id: 'h1', by: -99 }); assert.deepEqual(tags('h1'), ['dying']); no(g, 'turn', 'h1', { a: 'save' }); until('h1'); no(g, 'down', 'h1', { a: 'move', x: 6, y: 3 }); no(g, 'down', 'h1', { a: 'hold' }); g.drain(); r.add(20, 10); ok(g, 'h1', { a: 'save' }); assert.deepEqual(evs(g, 'save')[0].ev, { e: 'save', id: 'h1', d20: 10, ok: 1, bad: 0, end: null }); assert.notEqual(g.view('dm').turn, 'h1');
    until('h1'); r.add(20, 1); ok(g, 'dm', { a: 'next' }); assert.deepEqual(tok(g, 'h1').saves, { ok: 1, bad: 2 }); until('h1'); r.add(20, 20); ok(g, 'h1', { a: 'save' }); assert.deepEqual([tok(g, 'h1').hp, tags('h1'), g.view('dm').turn, g.view('h1').me.acted], [1, undefined, 'h1', false]); // the next one by the DM; a 20 gets up at once
    ok(g, 'dm', { a: 'hp', id: 'h1', by: -9 }); until('h2'); r.add(20, 8); ok(g, 'h2', { a: 'use', key: 'help', target: 'h1' }); assert.deepEqual(tags('h1'), ['stable']); ok(g, 'dm', { a: 'next' }); assert.notEqual(g.view('dm').turn, 'h1'); // Medicine +5
    until('h2'); no(g, 'no', 'h2', { a: 'use', key: 'help', target: 'h1' }); ok(g, 'dm', { a: 'hp', id: 'h1', by: 5 }); assert.equal(tags('h1'), undefined); put(g, m, 6, 3); ok(g, 'h2', { a: 'use', key: 'help', target: m }); assert.deepEqual(tags(m), ['help']); until('h1'); ok(g, 'h1', { a: 'use', key: 'flail', target: m }); assert.equal(pend(g)[0].adv, true); ok(g, 'dm', { a: 'decide', roll: pend(g)[0].n, ok: false }); assert.equal(tags(m), undefined);
    put(g, m, 8, 2); until('h3'); const ac = S.MONSTERS.ogre.ac; r.add(20, ac + 1 - 5); ok(g, 'h3', { a: 'use', key: 'firebolt', target: m }); assert.deepEqual([pend(g)[0].total, !!pend(g)[0].cover, pend(g)[0].ok], [ac + 1, true, false]); ok(g, 'dm', { a: 'decide', roll: pend(g)[0].n, ok: false });
    ok(g, 'dm', { a: 'hp', id: 'h3', by: -99 }); assert.deepEqual(tags('h3'), ['dying']); for (let i = 0; i < 3; i++) { until('h3'); r.add(20, 5); ok(g, 'h3', { a: 'end' }); } assert.deepEqual(tags('h3'), ['dead']); until('h2'); no(g, 'no', 'h2', { a: 'use', key: 'word', target: 'h3' }); ok(g, 'dm', { a: 'hp', id: 'h3', by: 2 }); assert.equal(tags('h3'), undefined);
    put(g, m, 6, 3); put(g, 'h3', 8, 3); until('h1'); no(g, 'bad', 'dm', { a: 'grant', id: 'h1', on: 'x' }); ok(g, 'dm', { a: 'grant', id: 'h1', on: 'adv' }); assert.equal(tok(g, 'h1').edge, 'adv'); assert.equal(tok(g, 'h1', null).edge, undefined); ok(g, 'h1', { a: 'use', key: 'flail', target: m }); let p = pend(g)[0]; assert.deepEqual([p.adv, p.why, p.dice.length], [true, 'the DM gave it', 2]); assert.equal(tok(g, 'h1').edge, undefined);
    ok(g, 'dm', { a: 'edge', roll: p.n, on: 'adv', why: 'From behind' }); assert.equal(pend(g)[0].why, 'From behind'); no(g, 'bad', 'dm', { a: 'edge', roll: p.n, on: 'adv', why: 'x'.repeat(41) }); no(g, 'no', 'dm', { a: 'edge', roll: p.n, on: 'adv', why: 'From behind' });
    put(g, 'h1', 1, 1); g.drain(); ok(g, 'dm', { a: 'hide', id: m, on: true }); g.drain(); ok(g, 'dm', { a: 'decide', roll: p.n, ok: false }); assert.deepEqual(g.drain().filter((x) => x.to === null).map((x) => x.ev), [{ e: 'settled', n: p.n }]);
    for (const id of ['h1', 'h2', 'h3']) ok(g, 'dm', { a: 'hp', id, by: -99 }); g.drain(); ok(g, 'dm', { a: 'peace' }); assert.equal(evs(g, 'peace')[0].ev.why, 'lost'); assert.deepEqual(tags('h2'), ['stable']);
  }],
  ['Sneak Attack, Hide, and a check the DM asks for', () => {
    const r = fixed(), g = make('hall', ['rogue', 'fighter'], r), m = spawn(g, 'ogre', 5, 2); put(g, 'h1', 4, 2); put(g, 'h2', 1, 4); battle(g, 'h1'); const until = (id) => { for (let i = 0; i < 9 && g.view('dm').turn !== id; i++) ok(g, 'dm', { a: 'next' }); assert.equal(g.view('dm').turn, id); }, P = () => pend(g)[0], drop = (yes = false) => ok(g, 'dm', { a: 'decide', roll: P().n, ok: yes });
    r.add(20, 12); ok(g, 'h1', { a: 'use', key: 'shortsword', target: m }); assert.equal(P().sneak, undefined); r.add(20, 13); ok(g, 'dm', { a: 'edge', roll: P().n, on: 'adv' }); assert(P().sneak >= 1 && P().sneak <= 6); const all = P().dmg, plus = P().sneak; ok(g, 'dm', { a: 'edge', roll: P().n, on: 'dis' }); assert.deepEqual([P().sneak, P().dmg], [undefined, all - plus]); drop();
    put(g, 'h2', 5, 3); ok(g, 'dm', { a: 'next' }); until('h1'); r.add(20, 12); ok(g, 'h1', { a: 'use', key: 'shortsword', target: m }); assert(P().sneak); drop(true); // once a turn: an opportunity attack later in the same turn has none
    assert.equal(g.find('h1').sneaked, true); ok(g, 'dm', { a: 'next' }); assert.equal(g.find('h1').sneaked, undefined);
    until('h1'); assert.equal(g.view('h1').me.unseen, false); no(g, 'no', 'h1', { a: 'use', key: 'hide' }); ok(g, 'dm', { a: 'hide', id: m, on: true }); assert.equal(g.view('h1').me.unseen, true); r.add(20, 10); ok(g, 'h1', { a: 'use', key: 'hide' }); assert.deepEqual(tok(g, 'h1').tags, ['hid']); ok(g, 'dm', { a: 'hide', id: m, on: false }); // Stealth +5
    put(g, 'h2', 1, 4); ok(g, 'dm', { a: 'use', id: m, key: 'greatclub', target: 'h1' }); assert.deepEqual([P().dis, P().why], [true, 'the target hides']); drop(); ok(g, 'dm', { a: 'next' }); assert.equal(tok(g, 'h1').tags, undefined); // it ends the turn in plain sight
    no(g, 'bad', 'dm', { a: 'ask', id: 'h1', skill: 'Cooking' }); no(g, 'bad', 'dm', { a: 'ask', id: m, skill: 'Stealth' }); no(g, 'bad', 'h1', { a: 'ask', id: 'h1', skill: 'Stealth' }); ok(g, 'dm', { a: 'ask', id: 'all', skill: 'Perception' }); assert.deepEqual([g.view('h1').me.ask, g.view('h2').me.ask], [{ skill: 'Perception' }, { skill: 'Perception' }]); ok(g, 'h1', { a: 'roll', stat: 'str' }); assert(g.view('h1').me.ask); ok(g, 'h1', { a: 'roll', skill: 'Perception' }); assert.equal(g.view('h1').me.ask, null);
  }],
  ['weapon mastery: Graze, Sap, Slow, Vex; a reason for advantage; the answer to a check', () => {
    const r = fixed(), g = make('hall', ['fighter', 'rogue'], r), m = spawn(g, 'ogre', 5, 2); put(g, 'h1', 4, 2); put(g, 'h2', 5, 3); battle(g, 'h1'); const until = (id) => { for (let i = 0; i < 9 && g.view('dm').turn !== id; i++) ok(g, 'dm', { a: 'next' }); assert.equal(g.view('dm').turn, id); }, P = () => pend(g)[0], say = (yes) => ok(g, 'dm', { a: 'decide', roll: P().n, ok: yes }), hp = () => g.find(m).hp;
    let was = hp(); ok(g, 'h1', { a: 'use', key: 'greatsword', target: m }); assert.equal(P().graze, 3); say(false); assert.equal(hp(), was - 3); // Graze
    ok(g, 'dm', { a: 'next' }); until('h1'); ok(g, 'h1', { a: 'use', key: 'flail', target: m }); say(true); assert(tok(g, m).tags.includes('sap')); ok(g, 'dm', { a: 'use', id: m, key: 'greatclub', target: 'h1' }); assert.deepEqual([P().dis, P().why], [true, 'a hard blow just before']); say(false); assert(!(tok(g, m).tags || []).includes('sap'));
    g.find(m).hp = 50; g.find(m).max = 59; ok(g, 'dm', { a: 'next' }); until('h1'); ok(g, 'h1', { a: 'use', key: 'flail', target: m }); say(true); ok(g, 'dm', { a: 'next' }); until('h1'); assert(!(tok(g, m).tags || []).includes('sap')); // over at the start of my next turn
    g.find(m).hp = 50; until('h2'); ok(g, 'h2', { a: 'use', key: 'shortsword', target: m }); say(true); ok(g, 'dm', { a: 'next' }); until('h2'); ok(g, 'h2', { a: 'use', key: 'shortsword', target: m }); assert.deepEqual([P().adv, P().why], [true, 'the last hit opened its guard']); say(false);
    ok(g, 'dm', { a: 'grant', id: 'h1', on: 'adv' }); ok(g, 'dm', { a: 'grant', id: 'h1', on: 'adv', why: 'Clever idea' }); no(g, 'no', 'dm', { a: 'grant', id: 'h1', on: 'adv', why: 'Clever idea' }); ok(g, 'dm', { a: 'next' }); until('h1'); ok(g, 'h1', { a: 'use', key: 'flail', target: m }); assert.equal(P().why, 'Clever idea'); assert.equal(g.find('h1').edgeWhy, undefined); say(false);
    no(g, 'bad', 'dm', { a: 'ask', id: 'all', skill: 'Stealth', dc: 99 }); ok(g, 'dm', { a: 'ask', id: 'all', skill: 'Stealth', dc: 10 }); r.add(20, 19); ok(g, 'h2', { a: 'roll', skill: 'Stealth' }); assert.deepEqual(g.view('dm').dm.asked.list, [{ id: 'h2', name: g.find('h2').name, total: 26, ok: true }]); assert(!JSON.stringify(g.view('h1')).includes('asked'));
    ok(g, 'dm', { a: 'ask', id: 'h1', skill: 'Athletics' }); ok(g, 'h1', { a: 'roll', skill: 'Athletics' }); evs(g); no(g, 'bad', 'dm', { a: 'answer', id: 'h2', ok: true }); no(g, 'bad', 'h1', { a: 'answer', id: 'h1', ok: true }); ok(g, 'dm', { a: 'answer', id: 'h1', ok: false }); assert.equal(evs(g)[0].ev.e, 'answer'); ok(g, 'dm', { a: 'asked' }); assert.equal(g.view('dm').dm.asked, null);
  }],
  ['a surprise attack, hiding before it, the second blade, a call from who is out', () => {
    const r = fixed(), g = make('hall', ['rogue', 'fighter'], r), m = spawn(g, 'ogre', 5, 2); put(g, 'h1', 1, 1); put(g, 'h2', 5, 3); const until = (id) => { for (let i = 0; i < 9 && g.view('dm').turn !== id; i++) ok(g, 'dm', { a: 'next' }); assert.equal(g.view('dm').turn, id); }, P = () => pend(g)[0], say = (yes) => ok(g, 'dm', { a: 'decide', roll: P().n, ok: yes });
    no(g, 'no', 'h1', { a: 'use', key: 'hide' }); ok(g, 'dm', { a: 'hide', id: m, on: true }); r.add(20, 2); ok(g, 'h1', { a: 'use', key: 'hide' }); assert.equal(tok(g, 'h1').tags, undefined); no(g, 'no', 'h1', { a: 'use', key: 'hide' }); // 9: one try
    ok(g, 'dm', { a: 'ask', id: 'h1', skill: 'Stealth', dc: 15 }); r.add(20, 8); ok(g, 'h1', { a: 'roll', skill: 'Stealth' }); assert.deepEqual(tok(g, 'h1').tags, ['hid']); ok(g, 'dm', { a: 'hide', id: m, on: false }); // +7
    no(g, 'bad', 'dm', { a: 'battle', surprise: 1 }); r.add(20, 15); r.add(20, 4); ok(g, 'dm', { a: 'battle', surprise: true }); assert.equal(g.d.order[0].roll, 4 - 1); r.add(20, 3); r.add(20, 14); ok(g, 'h1', { a: 'init' }); assert.equal(g.d.order.find((o) => o.id === 'h1').roll, 17); ok(g, 'h2', { a: 'init' });
    until('h1'); put(g, 'h1', 4, 2); no(g, 'no', 'h1', { a: 'use', key: 'second', target: m }); g.find(m).hp = 50; ok(g, 'h1', { a: 'use', key: 'shortsword', target: m }); assert(P().sneak); say(false); ok(g, 'h1', { a: 'use', key: 'second', target: m }); assert(P().sneak); assert(P().dmg >= 2); say(true); assert.equal(g.view('h1').me.bonus, true);
    until('h2'); until('h1'); ok(g, 'h1', { a: 'use', key: 'shortsword', target: m }); ok(g, 'h1', { a: 'use', key: 'second', target: m }); const [a, b] = pend(g); assert(a.sneak && b.sneak); const was = g.find(m).hp; ok(g, 'dm', { a: 'decide', roll: a.n, ok: true }); ok(g, 'dm', { a: 'decide', roll: b.n, ok: true }); assert.equal(g.find(m).hp, was - a.dmg - b.dmg + b.sneak); // once a turn
    no(g, 'no', 'h2', { a: 'cheer', n: 0 }); ok(g, 'dm', { a: 'hp', id: 'h2', by: -50 }); g.find('h2').stable = true; delete g.find('h2').saves; no(g, 'bad', 'h2', { a: 'cheer', n: 9 }); ok(g, 'h2', { a: 'cheer', n: 0 }); no(g, 'no', 'h2', { a: 'cheer', n: 1 }); evs(g);
    ok(g, 'dm', { a: 'hp', id: m, by: -99 }); evs(g); ok(g, 'dm', { a: 'peace' }); const p = evs(g).find((x) => x.ev.e === 'peace').ev; assert.deepEqual([p.why, p.fell.length, p.out.length], ['won', 1, 1]);
  }],
  ['a shut door hides, a weak spot doubles, one spell slot a turn', () => {
    const r = fixed(), g = make('rooms', ['cleric', 'fighter'], r); put(g, 'h1', 4, 2); put(g, 'h2', 3, 2); ok(g, 'dm', { a: 'door', x: 5, y: 2 }); const m = spawn(g, 'skeleton', 7, 2); ok(g, 'dm', { a: 'hide', id: m, on: true }); ok(g, 'dm', { a: 'door', x: 5, y: 2 }); ok(g, 'dm', { a: 'hide', id: m, on: false }); assert(tok(g, m, null)); // the DM shows it behind the door
    ok(g, 'dm', { a: 'door', x: 5, y: 2 }); assert(tok(g, m, null)); ok(g, 'h1', { a: 'door', x: 5, y: 2 }); assert(!tok(g, m, null));
    ok(g, 'h1', { a: 'door', x: 5, y: 2 }); put(g, 'h1', 6, 2); battle(g, 'h1'); g.find('h2').hp = 3; ok(g, 'h1', { a: 'use', key: 'mace', target: m }); const [p] = pend(g); assert.equal(p.weak, true); const was = g.find(m).hp; ok(g, 'dm', { a: 'decide', roll: p.n, ok: true }); assert.equal(g.find(m).hp, Math.max(0, was - 2 * p.dmg));
    g.find(m).hp = 13; g.d.acted = false; ok(g, 'h1', { a: 'use', key: 'bolt', target: m }); no(g, 'used', 'h1', { a: 'use', key: 'word', target: 'h2' }); assert.equal(g.view('h1').me.cast, true);
  }],
  ['the queue', () => {
    const g = make('hall', ['fighter', 'rogue']), m = spawn(g, 'ogre', 6, 1); put(g, 'h1', 1, 1); put(g, 'h2', 1, 4); ok(g, 'dm', { a: 'move', id: m, x: 8, y: 1, free: true }); ok(g, 'dm', { a: 'move', id: m, x: 6, y: 1, free: true }); const plan = (o) => ok(g, 'h1', { a: 'queue', ...o }), back = () => { ok(g, 'dm', { a: 'next' }); while (g.view(null).turn !== 'h1') ok(g, 'dm', { a: 'next' }); };
    no(g, 'turn', 'h1', { a: 'go' }); battle(g, 'h2'); plan({ move: [5, 1], use: { key: 'flail', target: m } }); assert.deepEqual(g.view('h1').me.queue, { move: [5, 1], use: { key: 'flail', target: m } }); no(g, 'turn', 'h1', { a: 'go' }); back(); ok(g, 'h1', { a: 'go' }); assert.deepEqual(at(g, 'h1'), [5, 1]); assert.equal(pend(g).length, 1); assert.deepEqual([g.view('h1').me.queue, g.view(null).turn], [null, 'h1']); no(g, 'no', 'h1', { a: 'go' });
    plan({ move: [1, 1], use: { key: 'flail', target: m } }); back(); put(g, 'h2', 1, 1); assert.equal(g.act('h1', { a: 'go' }), 'blocked'); assert.equal(pend(g).length, 2); assert.deepEqual(g.view('h1').me.queue, { move: [1, 1], use: null }); // the way is taken: still attacks
    plan({ move: [4, 1], use: { key: 'flail', target: m } }); back(); assert.equal(g.act('h1', { a: 'go' }), 'far'); assert.deepEqual(at(g, 'h1'), [4, 1]); assert.deepEqual(g.view('h1').me.queue, { move: null, use: { key: 'flail', target: m } }); // walked, but now too far to hit
    back(); no(g, 'far', 'h1', { a: 'go' }); ok(g, 'dm', { a: 'hide', id: m, on: true }); assert.equal(g.view('h1').me.queue, null); no(g, 'bad', 'h1', { a: 'queue', use: { key: 'flail', target: m } }); ok(g, 'dm', { a: 'hide', id: m, on: false });
    for (const q of [{ move: 5 }, { move: [1] }, { move: ['1', 1] }, { move: [1, 1e99] }, { use: 'flail' }, { use: { key: 'constructor', target: m } }, { use: { key: 'flail', target: '__proto__' } }]) no(g, 'bad', 'h1', { a: 'queue', ...q }); no(g, 'blocked', 'h1', { a: 'queue', move: [0, 0] }); plan({ move: [2, 2] }); plan({ move: null, use: null }); assert.equal(g.view('h1').me.queue, null);
  }],
  ['hidden monsters and monster HP stay with the DM', () => {
    const run = (x, y) => { const g = make('rooms', ['fighter', 'rogue'], dice(3)), id = spawn(g, 'ogre', x, y, true); g.drain(); return { g, id }; };
    const seen = (g, id) => { const l = g.drain().filter((e) => e.to !== 'dm'), all = JSON.stringify([l, g.view(null), g.view('h1'), g.view('h2')]); assert(!all.includes(id), all); return all; };
    const a = run(3, 1), b = run(9, 3); a.g.d.tokens.h1.x = b.g.d.tokens.h1.x = 1; assert.equal(tok(a.g, a.id).hidden, true); for (const m of [{ a: 'move', x: 3, y: 1 }, { a: 'move', x: 4, y: 2 }, { a: 'door', x: 5, y: 2 }]) { ok(a.g, 'h1', m); ok(b.g, 'h1', m); assert.equal(seen(a.g, a.id), seen(b.g, b.id)); } // stands on it, walks on: no difference at all
    assert.notDeepEqual(at(a.g, a.id), [3, 1]); put(a.g, a.id, 5, 2); a.g.drain(); ok(a.g, 'h1', { a: 'door', x: 5, y: 2 }); assert.notDeepEqual(at(a.g, a.id), [5, 2]); assert.deepEqual(a.g.drain().map((e) => [e.to, e.ev.e]), [['dm', 'move'], [null, 'door']]); no(a.g, 'bad', 'h1', { a: 'use', key: 'javelin', target: a.id });
    const { g, id } = run(3, 3); put(g, 'h1', 2, 2); put(g, 'h2', 1, 1); battle(g, id); seen(g, id); assert.equal(g.view('h1').turn, null); assert.equal(g.view('dm').turn, id); ok(g, 'dm', { a: 'use', id, key: 'greatclub', target: 'h1' }); seen(g, id); ok(g, 'dm', { a: 'decide', roll: pend(g)[0].n, ok: true }); assert.equal(tok(g, 'h1').down, true); seen(g, id); ok(g, 'dm', { a: 'hp', id, by: -30 }); ok(g, 'dm', { a: 'move', id, x: 4, y: 3 }); seen(g, id);
    ok(g, 'dm', { a: 'hide', id, on: false }); assert.deepEqual(g.drain(), [{ to: null, ev: { e: 'spawn', id } }]); const t = tok(g, id, 'h1'); assert.deepEqual([t.hp, t.max, t.hidden, t.hurt, t.name], [undefined, undefined, undefined, 1, 'Ogre 1']);
  }],
  ['monsters of the map wait unseen until a hero can see them', () => {
    const den = { ...maps.rooms, id: 'den', monsters: [{ kind: 'goblin', x: 9, y: 3, lurk: true }, { kind: 'skeleton', x: 1, y: 4, lurk: false }] };
    const g = new Game({ map: 'den', maps: { den }, rand: dice(4), now: 0 }); g.addHero('h1', { name: 'A', cls: 'fighter', color: 0 }); const gob = g.monsters.find((t) => t.kind === 'goblin').id, sees = () => JSON.stringify([g.view('h1'), g.view(null)]).includes(gob); g.drain();
    assert(!sees()); assert.equal(tok(g, gob).hidden, true); ok(g, 'dm', { a: 'battle' }); ok(g, 'h1', { a: 'init' }); assert(!g.view('dm').order.some((o) => o.id === gob)); assert(!JSON.stringify(g.drain()).includes(gob)); // it has no turn yet
    put(g, 'h1', 4, 2); for (let i = 0; i < 3 && g.view('dm').turn !== 'h1'; i++) ok(g, 'dm', { a: 'next' }); g.drain(); const before = canon(g.save().d); ok(g, 'h1', { a: 'door', x: 5, y: 2 }); if (!sees()) { put(g, 'h1', 6, 2); ok(g, 'dm', { a: 'hp', id: 'h1', by: -1 }); }
    assert(sees()); assert(g.view('dm').order.some((o) => o.id === gob)); assert(g.drain().some((e) => e.to === null && e.ev.e === 'spawn' && e.ev.id === gob)); if (tok(g, 'h1').x === 4) { ok(g, 'dm', { a: 'undo' }); assert.equal(canon(g.save().d), before); assert(!sees()); }
    const h = new Game({ map: 'den', maps: { den }, rand: dice(4), now: 0 }), id = h.monsters.find((t) => t.kind === 'goblin').id; h.addHero('h1', { name: 'A', cls: 'fighter', color: 0 }); ok(h, 'dm', { a: 'hide', id, on: false }); ok(h, 'dm', { a: 'hide', id, on: true }); put(h, 'h1', 8, 3); ok(h, 'dm', { a: 'hp', id: 'h1', by: -1 }); assert.equal(tok(h, id).hidden, true); // hidden by the DM: stays so
  }],
  ['fog of war: dark, seen before, in view', () => {
    const g = make('rooms', []), far = spawn(g, 'ogre', 9, 3); g.drain(); g.addHero('h1', { name: 'A', cls: 'fighter', color: 0 }); const fog = (x, y) => g.view(null).fog[y][x], sees = (id) => !!tok(g, id, null); assert.equal(g.view('dm').fog, undefined); assert(sees('h1') && !sees(far) && tok(g, far).hidden);
    assert.deepEqual([fog(1, 1), fog(0, 0), fog(5, 2), fog(9, 3), fog(10, 3)], ['2', '2', '2', '0', '0']); assert(!g.view('h1').me.reach.some(([x, y]) => fog(x, y) === '0')); put(g, 'h1', 4, 2); g.drain(); ok(g, 'h1', { a: 'door', x: 5, y: 2 }); assert.equal(fog(9, 2), '2'); put(g, 'h1', 6, 2); assert(sees(far)); assert.equal(g.monsters.length, 1);
    put(g, 'h1', 6, 2); g.drain(); ok(g, 'dm', { a: 'move', id: far, x: 7, y: 3 }); assert(sees(far)); put(g, 'h1', 1, 4); assert(!sees(far)); assert.equal(fog(9, 3), '1'); assert.equal(tok(g, far).hidden, true); g.drain(); // seen before: the room is dim and the ogre is gone from sight, but not for the DM
    ok(g, 'dm', { a: 'move', id: far, x: 8, y: 3 }); assert(g.drain().every((e) => e.to === 'dm')); const h = Game.load({ ...g.save(), d: { ...g.save().d, seen: undefined } }, { rand: dice(1), maps }); assert.equal(h.view(null).fog[1][1], '2'); assert.equal(h.view(null).fog[3][9], '0'); // an old save
    put(g, 'h1', 7, 1); assert(sees(far)); g.drain(); ok(g, 'dm', { a: 'move', id: far, x: 3, y: 2, free: true }); assert(!sees(far)); assert(g.drain().filter((e) => e.to !== 'dm').every((e) => e.ev.e === 'gone')); // dragged into the dark: only the DM knows where
    ok(g, 'dm', { a: 'hide', id: far, on: false }); assert(sees(far)); ok(g, 'dm', { a: 'hp', id: 'h1', by: -1 }); assert(sees(far)); ok(g, 'dm', { a: 'hide', id: far, on: true }); put(g, 'h1', 2, 2); assert(!sees(far)); // shown or hidden by hand: so it stays
    put(g, 'h1', 1, 1); g.drain(); const n = spawn(g, 'goblin', 9, 1); assert(!sees(n)); assert(!JSON.stringify(g.drain().filter((e) => e.to !== 'dm')).includes(n));
  }],
  ['undo: many steps, and never who has joined', () => {
    const g = make('rooms', ['fighter', 'cleric']), m = spawn(g, 'ogre', 4, 3), past = [], strip = () => canon(g.save().d); const step = (who, o) => { past.push(strip()); ok(g, who, o); };
    put(g, 'h1', 3, 3); step('dm', { a: 'battle' }); step('h1', { a: 'init' }); step('h2', { a: 'init' }); while (g.view('dm').turn !== 'h1') step('dm', { a: 'next' }); step('h1', { a: 'use', key: 'flail', target: m }); step('dm', { a: 'decide', roll: pend(g)[0].n, ok: true }); step('h1', { a: 'move', x: 4, y: 2 }); step('h1', { a: 'door', x: 5, y: 2 }); step('dm', { a: 'hp', id: 'h1', by: -99 }); step('dm', { a: 'hide', id: m, on: true }); step('dm', { a: 'remove', id: m }); step('dm', { a: 'peace' }); for (let i = 0; i < 12; i++) step('dm', { a: 'hp', id: 'h2', by: i % 2 ? 1 : -1 });
    assert(past.length > 20); const h = Game.load(g.save(), { rand: dice(1), maps }); while (past.length) { const want = past.pop(); for (const x of [g, h]) { ok(x, 'dm', { a: 'undo' }); assert.equal(canon(x.save().d), want); } }
    const u = make('hall', ['fighter', 'rogue']); ok(u, 'dm', { a: 'move', id: 'h1', x: 5, y: 3 }); ok(u, 'dm', { a: 'hp', id: 'h2', by: -2 }); ok(u, 'dm', { a: 'battle' }); ok(u, 'h1', { a: 'init' }); u.removeHero('h2'); u.addHero('h3', { name: 'New', cls: 'wizard', color: 3 }); put(u, 'h3', 1, 1); // where h1 came from
    while (u.act('dm', { a: 'undo' }) === null) { const v = u.view('dm'); assert.deepEqual(v.tokens.map((t) => t.id), ['h1', 'h3']); assert(!JSON.stringify(v).includes('h2')); assert.equal(new Set(v.tokens.map((t) => t.x + ',' + t.y)).size, 2); if (v.phase === 'battle') assert.equal(new Set([...v.need, ...v.order.map((o) => o.id)]).size, 2); } no(u, 'no', 'dm', { a: 'undo' });
  }],
  ['the DM\'s own tools say no to nonsense', () => {
    const g = make('tiny', ['fighter']); no(g, 'bad', 'dm', { a: 'spawn', kind: 'constructor', x: 2, y: 2 }); no(g, 'bad', 'dm', { a: 'spawn', kind: ['goblin'], x: 2, y: 2 }); no(g, 'blocked', 'dm', { a: 'spawn', kind: 'goblin', x: 1, y: 1 }); no(g, 'bad', 'dm', { a: 'remove', id: 'h1' }); no(g, 'bad', 'dm', { a: 'hide', id: 'h1', on: true }); for (const by of [0, NaN, Infinity, 1.5, '3', null, 1e9]) no(g, 'bad', 'dm', { a: 'hp', id: 'h1', by });
    ok(g, 'dm', { a: 'spawn', kind: 'goblin', x: 3, y: 3 }); no(g, 'no', 'dm', { a: 'spawn', kind: 'goblin', x: 2, y: 3 }); for (let i = 2; i <= 6; i++) g.addHero('h' + i, { name: 'x', cls: 'rogue', color: 0 }); assert.equal(new Set(g.view('dm').tokens.map((t) => t.x + ',' + t.y)).size, 7); // a full room still has a square for everybody
    for (const m of [null, undefined, 5, 'move', [], {}, { a: 5 }, { a: 'constructor' }, { a: 'move' }, { a: 'move', x: 1e308, y: -1 }]) for (const who of ['dm', 'h1', 'h99', null, '__proto__', 'constructor', undefined, {}]) no(g, 'bad', who, m); const m = g.monsters[0].id; no(g, 'bad', m, { a: 'move', x: 2, y: 2 });
    assert.throws(() => Game.load({ d: { map: 'crypt', tokens: [] }, undo: [] })); assert.throws(() => Game.load(null));
  }],
  ...['hall', 'rooms', 'crypt'].map((map, i) => [`random game: ${map}${map === 'crypt' && !MAPS.crypt ? ' (the built-in room)' : ''}`, () => fuzz(map, SEED * 100 + i, 3000)]),
];

const stats = {};
function fuzz(name, seed, turns) {
  const r = dice(seed), all = { ...MAPS, ...maps }, opt = { map: name, maps: all, now: 0 }, R = (n) => Math.floor(r() * n), pick = (l) => l[R(l.length)]; let rand = dice(seed + 7), g = new Game({ ...opt, rand }), nextId = 1, past = []; const map = g.map, count = { ok: 0, no: 0, undo: 0, hits: 0 };
  const JUNK = [undefined, null, NaN, Infinity, -1, 1e308, 0.5, '', '1', 'x'.repeat(99), [], {}, [1, 2], true, '__proto__', 'constructor', 'hasOwnProperty', { key: '__proto__' }, { toString: 1 }];
  const core = () => { const d = g.save().d; for (const t of Object.values(d.tokens)) delete t.queue; return canon(d); }; // plans are not part of undo
  const ids = () => Object.keys(g.d.tokens), foes = () => g.monsters.map((t) => t.id), heroes = () => g.heroes.map((t) => t.id);
  // Events since the last look never name a monster that is hidden, or was until it was removed. Only 'gone' does, when it hides.
  const leaks = (before, moved = false) => { // moved: more happened than one step
    const hidden = g.monsters.filter((t) => t.hidden).map((t) => t.id), secret = [...hidden, ...before.filter((id) => !g.find(id))];
    // One that was in view may be named until it is gone, but never the squares it went to out of view.
    const inView = new Set(hidden.filter((id) => !before.includes(id))), view = g.inView;
    for (const { to, ev } of g.drain()) if (to !== 'dm') {
      if (ev.e === 'gone' && hidden.includes(ev.id)) { inView.delete(ev.id); continue; }
      if (ev.e === 'move' && inView.has(ev.id) && !moved) assert(ev.path.slice(1).every((c) => view.has(String(c))), 'walks in the dark ' + JSON.stringify(ev));
      for (const id of secret) assert(inView.has(id) || !JSON.stringify(ev).includes(`"${id}"`), 'leak ' + JSON.stringify(ev));
    }
    return secret;
  };
  const action = (who) => {
    const t = who === 'dm' ? null : g.find(who), xy = () => { const o = r() < 0.5 && ids().length ? g.find(pick(ids())) : null; return o ? { x: o.x + R(3) - 1, y: o.y + R(3) - 1 } : { x: R(g.w), y: R(g.h) }; }, door = () => { const l = []; map.tiles.forEach((row, y) => [...row].forEach((c, x) => { if (c === '+') l.push({ x, y }); })); return l.length ? pick(l) : xy(); };
    const use = (o) => { const a = pick((o.side === 'hero' ? S.CLASSES : S.MONSTERS)[o.kind].actions); return { key: a.key, target: a.range === 0 ? null : pick((a.type === 'heal') === (o.side === 'hero') ? heroes() : foes()) }; };
    if (t) { const reach = g.view(who).me.reach, go = reach.length && r() < 0.7 ? pick(reach) : null, p = go ? { x: go[0], y: go[1] } : xy(); return pick([{ a: 'move', ...p }, { a: 'move', ...p }, { a: 'use', ...use(t) }, { a: 'use', ...use(t) }, { a: 'use', ...use(t) }, { a: 'door', ...door() }, { a: 'end' }, { a: 'save' }, { a: 'hold' }, { a: 'init' }, { a: 'roll', skill: pick(Object.keys(S.SKILLS)) }, { a: 'dice', d: `${R(4)}d6` }, { a: 'queue', move: r() < 0.5 ? [p.x, p.y] : null, use: r() < 0.7 ? use(t) : null }, { a: 'go' }, { a: 'go' }]); }
    const id = pick(ids()), o = g.find(id), roll = Object.values(g.d.rolls)[0];
    return pick([{ a: r() < 0.5 ? 'battle' : 'next' }, { a: r() < 0.2 ? 'peace' : 'next' }, { a: 'move', id, ...xy(), free: r() < 0.5 }, { a: 'move', id: pick(foes()), ...xy() }, { a: 'door', ...door() }, { a: 'hp', id, by: R(25) - 12 }, { a: 'spawn', kind: pick(['goblin', 'skeleton', 'ogre']), ...xy() }, { a: r() < 0.4 ? 'remove' : 'hide', id: pick(foes()), on: r() < 0.5 }, { a: 'hide', id: pick(foes()), on: r() < 0.5 }, { a: 'use', id, ...(o ? use(o) : {}) }, { a: 'use', id, ...(o ? use(o) : {}) }, { a: 'init', id: pick(g.d.need) }, { a: 'decide', roll: roll ? roll.n : 1, ok: r() < 0.7 }, { a: 'decide', roll: roll ? roll.n : 1, ok: r() < 0.7 }, { a: 'dice', d: '1d20', secret: true }, { a: 'grant', id, on: pick(['adv', 'dis', null]) }, { a: 'ask', id: pick(['all', id]), skill: pick(Object.keys(S.SKILLS)) }, { a: 'edge', roll: roll ? roll.n : 1, on: pick(['adv', 'dis', null]) }]);
  };
  for (let i = 0; i < turns; i++) {
    const n = heroes().length; let hiddenBefore = g.monsters.filter((t) => t.hidden).map((t) => t.id), quiet = false, undone = false;
    if (r() < 0.01 || !n) {
      if (n && (n >= 6 || r() < 0.5)) g.removeHero(pick(heroes())); else g.addHero('h' + nextId++, { name: 'H' + nextId, cls: pick(CLS), color: R(6) }); past = [];
    } else {
      const who = r() < 0.45 ? 'dm' : g.d.turn && g.d.turn[0] === 'h' && r() < 0.7 ? g.d.turn : pick(heroes()), msg = action(who); if (r() < 0.12) { const k = pick(Object.keys(msg)); msg[k] = pick(JUNK); } // break one thing
      const was = core(), full = JSON.stringify(g.save()), from = g.q.length, steps = g.undo.length, D = {}; if (msg.a === 'move' || msg.a === 'go') for (const t of g.all) if (t.id === (who === 'dm' ? msg.id : who)) D[t.id] = distances(g, map, t.id, t.side === 'hero');
      const left = who !== 'dm' ? g.view(who).me.moveLeft : null, code = g.act(who, msg, i), evts = g.q.slice(from); assert(code === null || ['turn', 'far', 'blocked', 'used', 'down', 'bad', 'no'].includes(code), String(code)); count[code ? 'no' : 'ok']++;
      if (code && !(msg.a === 'go' && JSON.stringify(g.save()) !== full)) { assert.equal(JSON.stringify(g.save()), full, 'an error changes nothing: ' + JSON.stringify(msg)); assert.equal(evts.length, 0); quiet = true; }
      else if (core() !== was) past.push(was); else assert.equal(g.undo.length, steps, 'an undo step that does nothing');
      count.hits += evts.filter((x) => x.ev.e === 'hit').length;
      // Every walk is a real one, and the shortest.
      const walks = []; for (const { to, ev } of evts) if (ev.e === 'move') { const w = walks[walks.length - 1]; if (to === 'dm' && w && w.id === ev.id && String(w.path[w.path.length - 1]) === String(ev.path[0])) w.path = [...w.path, ...ev.path.slice(1)]; else walks.push({ ...ev }); } // in two parts when it goes out of sight
      for (const ev of walks) if (D[ev.id] && msg.free !== true) {
        const T = (x, y) => map.tiles[y][x]; let cost = 0; ev.path.slice(1).forEach(([x, y], j) => { const [a, b] = ev.path[j]; assert.equal(Math.max(Math.abs(a - x), Math.abs(b - y)), 1); assert(g.open(x, y)); if (a !== x && b !== y) assert(g.open(a, y) && g.open(x, b), 'cut a corner'); cost += T(x, y) === '~' ? 2 : 1; });
        assert.equal(cost, D[ev.id][ev.path[ev.path.length - 1]]); if (left !== null) assert(cost <= left);
      }
      if (r() < 0.15 && past.length && !(msg.a === 'go' && code)) { // undo some steps, in a loaded copy and sometimes for real
        const k = 1 + R(Math.min(past.length, 25, g.undo.length)), h = Game.load(g.save(), { rand: dice(1), maps: all }), plain = (x) => { const d = x.save().d; for (const t of Object.values(d.tokens)) delete t.queue; return canon(d); }; let same = g.undo.length >= past.length || g.undo.length === 40;
        for (let j = 1; j <= k && same; j++) { assert.equal(h.act('dm', { a: 'undo' }), null); assert.equal(plain(h), past[past.length - j], 'undo ' + j); count.undo++; }
        if (r() < 0.3) { leaks(hiddenBefore); undone = true; hiddenBefore = g.monsters.filter((t) => t.hidden).map((t) => t.id); assert.equal(g.act('dm', { a: 'undo' }), null); assert.equal(core(), past.pop()); }
      }
    }
    // ---- what must always be true ----
    const dv = g.view('dm'), solid = dv.tokens.filter((t) => t.side === 'hero' || !t.down); assert.equal(new Set(solid.map((t) => t.x + ',' + t.y)).size, solid.length, 'two on one square');
    for (const t of dv.tokens) { const c = map.tiles[t.y][t.x]; assert(c === '.' || c === '~' || (c === '+' && dv.doors[t.x + ',' + t.y]), 'in a wall'); assert(Number.isInteger(t.hp) && t.hp >= 0 && t.hp <= t.max); }
    if (dv.phase === 'battle') { const up = dv.order.filter((o) => g.acts(o.id) || (dv.tokens.find((t) => t.id === o.id).tags || []).includes('dying')); if (dv.round > 0) assert(up.length ? up.some((o) => o.id === dv.turn) : dv.turn === null, 'nobody has the turn'); else assert(dv.need.length || !up.length, 'should have started'); } else assert(!dv.turn && !dv.order.length && !dv.need.length);
    const secret = leaks(hiddenBefore, undone);
    for (const who of quiet && i % 10 ? [] : [null, ...heroes()]) {
      const v = g.view(who), s = JSON.stringify(v); for (const id of secret) assert(!s.includes(`"${id}"`), 'leak in view'); assert(!v.dm && !s.includes('hidden')); for (const t of v.tokens) if (t.side === 'monster') assert(!('hp' in t) && !('max' in t));
      if (!who || !v.me.reach.length) continue; const D = distances(g, map, who, true), taken = new Set(v.tokens.filter((t) => t.side === 'hero' || !t.down).map((t) => t.x + ',' + t.y)); assert.deepEqual(v.me.reach.map(String).sort(), Object.keys(D).filter((k) => D[k] > 0 && D[k] <= v.me.moveLeft && !taken.has(k) && v.fog[k.split(',')[1]][k.split(',')[0]] !== '0').sort(), 'reach');
    }
    if (i % 25 === 0) { // a restart in the middle changes nothing, and the same dice give the same game
      const save = JSON.parse(JSON.stringify(g.save())), size = JSON.stringify(save).length; stats.size = Math.max(stats.size || 0, size); assert(size < 100000, 'save is big: ' + size); const a = Game.load(save, { rand: dice(i), maps: all }), b = Game.load(save, { rand: dice(i), maps: all }); assert.deepEqual(a.save(), save); for (const who of [null, 'dm', ...heroes()]) assert.deepEqual(a.view(who), g.view(who));
      for (let j = 0; j < 5; j++) { const m = action('dm'); assert.equal(a.act('dm', m, 0), b.act('dm', m, 0)); } assert.deepEqual(a.save(), b.save()); assert.deepEqual(a.drain(), b.drain()); rand = dice(seed + i); g = Game.load(save, { rand, now: 0, maps: all });
    }
  }
  for (const k in count) stats[k] = (stats[k] || 0) + count[k]; assert(count.ok > turns / 10 && count.no > turns / 10 && count.undo > 100 && count.hits > 20, JSON.stringify(count));
}

const t0 = Date.now(); let bad = 0;
for (const [name, run] of TESTS) { const t = Date.now(); try { run(); console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { bad++; console.log(`FAIL  ${name}\n${e.stack}`); } }
console.log(`${bad ? `${bad} of ${TESTS.length} FAILED` : `All ${TESTS.length} rules checks passed`} (${((Date.now() - t0) / 1000).toFixed(1)} s). Random games: ${stats.ok} actions done, ${stats.no} refused, ${stats.undo} undone, biggest save ${Math.round((stats.size || 0) / 1024)} KB`);
process.exitCode = bad ? 1 : 0;
