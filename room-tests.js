'use strict';
// Room checks with real sockets: `node room-tests.js`. A few run side by side, each with its own server on a free port from 3711 to 3719
// and a scratch data folder. Never touches the game on 3700. One check alone: `node room-tests.js one <number> <port>`.
const S = require('./public/shared.js');

// ---------------- inside the test server: a stand-in game (TC_GAME), and SIGTERM by message, because Windows cannot send one ----------------
if (require.main !== module) {
  if (process.send) process.on('message', (m) => { if (m === 'term') process.emit('SIGTERM'); });
  module.exports = { Game: class { // counts taps. Some actions are mistakes in the rules, on purpose
    constructor() { this.d = { heroes: {}, n: 0 }; this.q = []; }
    addHero(id, o) { if (o.name === 'Crash') throw new Error('on purpose: addHero'); this.d.heroes[id] = o; }
    removeHero(id) { delete this.d.heroes[id]; }
    act(who, m) {
      if (m.a === 'crash') { this.d.n = 999; throw new Error('on purpose: act'); }
      if (m.a === 'tickcrash') { this.boom = true; return null; }
      if (m.a === 'viewcrash') { this.blind = true; return null; }
      if (m.a === 'far') return 'far';
      this.d.n++; this.q.push({ to: null, ev: { e: 'all', who, m } }, { to: who, ev: { e: 'mine', who } }, { to: 'dm', ev: { e: 'dmonly' } }); return null;
    }
    tick() { if (this.boom) throw new Error('on purpose: tick'); }
    view(who) { if (this.blind) throw new Error('on purpose: view'); return { n: this.d.n, who, heroes: Object.keys(this.d.heroes) }; }
    drain() { const q = this.q; this.q = []; return q; }
    save() { return this.d; }
    static load(o) { const g = new this(); g.d = o; return g; }
  } };
  return;
}

const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), vm = require('vm'), { spawn } = require('child_process'), WebSocket = require('ws');
const MAPS = require('./public/maps.js');
const PORT = +process.argv[4] || 3711;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let DIR = '', URLF = '', child = null, socks = [], errors = '', lastEnv = {};
const roomFile = (code) => path.join(DIR, 'rooms', code + '.json');

async function serve(env = lastEnv) {
  lastEnv = env; errors = '';
  child = spawn(process.execPath, ['-r', __filename, 'server.js'], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: { ...process.env, PORT, TC_DATA: DIR, TC_URL_FILE: URLF, ...env } });
  child.stderr.on('data', (d) => { errors += d; });
  await new Promise((ok, no) => { child.stdout.on('data', (d) => { if (String(d).includes('localhost:' + PORT)) ok(); }); child.once('exit', () => no(new Error('server did not start: ' + errors))); });
}
// 'term': a clean SIGTERM. Otherwise a hard kill.
async function stop(how) {
  let code = null;
  if (child && child.exitCode === null && child.signalCode === null) { const gone = new Promise((r) => child.once('exit', r)); if (how === 'term') child.send('term'); else child.kill('SIGKILL'); code = await gone; }
  for (const c of socks) c.ws.terminate(); socks = []; child = null; return code;
}

// A pretend page. need(type, test) waits for the next message like that, in order.
class Page {
  constructor(o) {
    this.log = []; this.at = 0; this.all = []; socks.push(this);
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`, o); this.ws.on('error', () => {});
    this.ws.on('message', (d) => { this.log.push(JSON.parse(d)); this.all.push(String(d)); if (this.wake) this.wake(); });
    this.closed = new Promise((r) => this.ws.on('close', (code) => { this.code = code; r(code); }));
    this.open = new Promise((r) => this.ws.on('open', r));
  }
  send(o) { this.ws.send(typeof o === 'string' || Buffer.isBuffer(o) ? o : JSON.stringify(o)); return this; }
  async need(t, test = () => true, ms = 5000) {
    const end = Date.now() + ms;
    for (;;) {
      while (this.at < this.log.length) { const m = this.log[this.at++]; if (m.t === t && test(m)) return m; }
      const left = end - Date.now(); if (left <= 0) throw new Error(`no '${t}' came (last: ${this.all.slice(-4).map((m) => m.slice(0, 150)).join(' ')})`);
      await new Promise((r) => { const k = setTimeout(r, left); this.wake = () => { clearTimeout(k); r(); }; });
    }
  }
  async err(code, o) { if (o !== undefined) this.send(o); assert.equal((await this.need('err')).code, code); return this; }
  async settle() { this.send({ t: 'hi' }); await this.need('hi'); return this; } // everything sent before this has been handled
}
async function page(first, o) { const p = new Page(o); await p.open; if (first) { p.send(first); p.you = await p.need('you'); p.room = await p.need('room'); } return p; }
const NAMES = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fin', 'Gus'], CLS = Object.keys(S.CLASSES);
const join = (code, i = 0, more) => page({ t: 'join', code, name: NAMES[i], cls: CLS[i % 4], color: i, ...more });
const get = (url, o = {}, body) => new Promise((ok, no) => { const r = http.request({ port: PORT, host: '127.0.0.1', path: url, ...o }, (s) => { let d = ''; s.on('data', (x) => { d += x; }); s.on('end', () => ok({ code: s.statusCode, body: d, type: s.headers['content-type'] })); }); r.on('error', no); r.end(body); });
const from = (ip) => ({ headers: { 'cf-connecting-ip': ip } });

const stub = { TC_GAME: __filename, TC_TIMES: '{"ping":400}' };
const TESTS = [
  ['web pages', stub, async () => {
    const pub = (f) => fs.readFileSync(path.join(__dirname, 'public', f), 'utf8'), has = (f) => fs.existsSync(path.join(__dirname, 'public', f));
    const bare = (r) => r.body.replace(/\?v=[0-9a-f]{10}"/g, '"'); assert.equal(bare(await get('/')), pub(has('index.html') ? 'index.html' : 'test.html')); assert.equal((await get('/?code=1234')).code, 200);
    assert.equal(bare(await get('/test')), pub('test.html')); assert.equal((await get('/test/')).code, 200);
    for (const f of ['tv', 'dm']) { const r = await get('/' + f); assert.equal(r.code, has(f + '.html') ? 200 : 404); if (r.code === 200) { assert.equal(bare(r), pub(f + '.html')); const l = r.body.match(/(?:src|href)="[\w-]+\.(?:js|css)[^"]*"/g) || []; assert(l.length && l.every((x) => /\?v=[0-9a-f]{10}"$/.test(x)), 'every script and style has a stamp'); const one = /src="([^"]+)"/.exec(r.body)[1]; assert.equal((await get('/' + one)).code, 200); } }
    assert.equal((await get('/playtests.md')).body, fs.readFileSync(path.join(__dirname, 'docs', 'PLAYTESTS.md'), 'utf8')); assert.equal((await get('/roadmap.md')).body, fs.readFileSync(path.join(__dirname, 'docs', 'ROADMAP.md'), 'utf8'));
    assert.equal((await get('/review', { method: 'POST' }, '{"picks":{"name":"x"},"notes":{}}')).code, 200);
    assert.equal(JSON.parse((await get('/review')).body).picks.name, 'x'); assert(fs.existsSync(path.join(DIR, 'review.json')));
    assert.equal((await get('/review', from('9.9.9.9'))).code, 403); assert.equal((await get('/review', { method: 'POST', ...from('9.9.9.9') }, '{}')).code, 403);
    assert.equal((await get('/%00')).code, 400); assert.equal((await get('/%zz')).code, 400); assert.equal((await get('/nope')).code, 404);
    for (const u of ['/..%5cserver.js', '/../server.js', '/..%2f..%2fpackage.json', '/%2e%2e/rooms.js']) assert.equal((await get(u)).code, 403, u);
    for (const u of ['/rooms.js', '/data/review.json', '/package.json']) assert([403, 404].includes((await get(u)).code), u);
  }],
  ['shared.js is complete and matches the contract', stub, async () => {
    assert.deepEqual(CLS, ['fighter', 'rogue', 'wizard', 'cleric']); assert.deepEqual(Object.keys(S.MONSTERS), ['goblin', 'skeleton', 'ogre']);
    const stats = Object.keys(S.ABILITIES); assert.deepEqual(stats, ['str', 'dex', 'con', 'int', 'wis', 'cha']);
    const ACT = ['key', 'name', 'type', 'range', 'hit', 'save', 'dmg', 'dmgType', 'uses', 'fx', 'text'].sort(), MORE = ['bonus', 'slow', 'slot', 'cone', 'half', 'react', 'lit', 'sneak', 'graze', 'sap', 'vex', 'light', 'off'], int = Number.isInteger;
    const check = (a) => {
      assert.deepEqual(Object.keys(a).filter((k) => !MORE.includes(k)).sort(), ACT, a.key); for (const k of MORE) assert([undefined, true].includes(a[k]) || (k === 'slow' && int(a[k])) || (k === 'sneak' && a[k] === '1d6') || (k === 'graze' && a[k] === 3), a.key + ' ' + k); assert(['melee', 'ranged', 'spell', 'heal', 'self', 'help'].includes(a.type)); assert(int(a.range)); assert(S.FX.includes(a.fx)); assert(a.text && a.name);
      assert(a.hit === null || int(a.hit)); assert(a.uses === null || a.uses > 0); assert(a.save === null || (stats.includes(a.save.stat) && int(a.save.dc))); assert(a.dmg === null || /^\d+d\d+([+-]\d+)?$/.test(a.dmg));
      assert.equal(a.dmg === null, ['self', 'help'].includes(a.type)); assert.equal(a.dmgType !== null, ['melee', 'ranged', 'spell'].includes(a.type)); assert(!(a.hit && a.save));
    };
    for (const c of Object.values(S.CLASSES)) {
      assert.deepEqual(Object.keys(c).filter((k) => k !== 'expert').sort(), ['name', 'role', 'hp', 'ac', 'speed', 'abilities', 'skills', 'bag', 'actions'].sort()); assert.deepEqual(Object.keys(c.abilities), stats);
      assert(c.actions.length >= 3 && c.actions.length <= 11); c.actions.forEach(check); assert.equal(new Set(c.actions.map((a) => a.key)).size, c.actions.length);
      assert(c.skills.every((s) => S.SKILLS[s])); assert(c.bag.every((b) => b.name && b.n > 0)); assert.equal(c.hp, { Fighter: 10, Rogue: 8, Wizard: 6, Cleric: 8 }[c.name] + S.MOD(c.abilities.con));
    }
    for (const m of Object.values(S.MONSTERS)) { assert.deepEqual(Object.keys(m).filter((k) => k !== 'weak').sort(), ['name', 'hp', 'ac', 'speed', 'dex', 'actions'].sort()); m.actions.forEach(check); }
    assert.deepEqual([S.MOD(8), S.MOD(10), S.MOD(17), S.FEET, S.COLORS.length], [-1, 0, 3, 5, 6]); assert(S.COLORS.every((c) => c.name && /^#[0-9a-f]{6}$/.test(c.hex))); assert.match(S.CREDIT, /creativecommons\.org\/licenses\/by\/4\.0\/legalcode\.$/);
    const w = vm.createContext({}); vm.runInContext(fs.readFileSync(path.join(__dirname, 'public', 'shared.js'), 'utf8'), w); assert.equal(vm.runInContext('S.CREDIT', w), S.CREDIT, 'works in a browser too');
  }],
  ['join by code, peek, names, colors, six heroes', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), code = dm.you.code; assert.match(code, /^\d{4}$/); assert.match(dm.you.key, /^[A-HJ-KMNP-Z2-9]{6}$/); assert.match(dm.you.tok, /^[0-9a-f]{32}$/);
    assert.deepEqual([dm.you.role, dm.you.id, dm.room.dm, dm.room.heroes, dm.room.tvs], ['dm', 'dm', true, [], 0]); await dm.need('s', (m) => m.who === 'dm');
    const a = await join(+code, 0, { name: '  <b>Ann\u202e\n </b>  Long name here' }); assert.deepEqual([a.you.role, a.you.id], ['hero', 'h1']); assert.equal((await a.need('s')).who, 'h1');
    const seen = (await dm.need('room', (m) => m.heroes.length === 1)).heroes[0]; assert.deepEqual(seen, { id: 'h1', name: '<b>Ann </b> Long', cls: 'fighter', color: 0, away: false });
    const x = await page(); x.send({ t: 'peek', code }); assert.deepEqual(await x.need('peek'), { t: 'peek', code, ok: true, name: '', colors: [0], cls: ['fighter'] });
    const j = (o) => ({ t: 'join', code, name: 'Bob', cls: 'rogue', color: 1, ...o });
    await x.err('taken', j({ color: 0 })); for (const name of ['', ' \u200b ', 7, null, '<B>ann </b> long']) await x.err('name', j({ name }));
    for (const o of [{ cls: '__proto__' }, { cls: 'bard' }, { cls: null }, { color: 6 }, { color: '1' }, { color: 1.5 }, { color: undefined }]) await x.err('bad', j(o));
    await x.err('room', j({ code: '0000' })); await x.err('room', j({ code: {} }));
    for (let i = 1; i < 6; i++) await join(code, i, { cls: 'wizard' }); // the same class twice is fine
    assert.equal((await dm.need('room', (m) => m.heroes.length === 6)).heroes.length, 6); await x.err('full', j({ name: 'Gus' }));
    x.send({ t: 'peek', code: '0001' }); assert.equal((await x.need('peek')).ok, false);
    assert.equal(errors, '');
  }],
  ['TV-made room, DM seat, a second DM device, the key stays private', stub, async () => {
    const tv = await page({ t: 'host', as: 'tv' }), code = tv.you.code; assert.deepEqual([tv.you.role, tv.you.id, tv.room.dm, tv.room.tvs], ['tv', null, false, 1]); assert.equal((await tv.need('s')).who, null);
    const a = await join(code), tv2 = await page({ t: 'watch', code }), x = await page();
    const dm = await page({ t: 'dm', code }), key = dm.you.key; await tv.need('room', (m) => m.dm);
    await x.err('taken', { t: 'dm', code }); await x.err('key', { t: 'dm', key: 'AAAAAA' }); await x.err('key', { t: 'dm', key: 5 }); await x.err('key', { t: 'dm', key: null, code });
    const dm2 = await page({ t: 'dm', key: ` ${key.toLowerCase()} ` }); assert.deepEqual([dm2.you.role, dm2.you.code, dm2.you.key], ['dm', code, key]); await dm.need('bye');
    await dm.err('bad', { t: 'act', a: 'tap' }); await dm.err('room', { t: 'back', tok: dm.you.tok }); dm2.send({ t: 'act', a: 'tap' }); await a.need('ev');
    await a.err('bad', { t: 'kick', id: 'h1' }); await tv.err('bad', { t: 'act', a: 'tap' }); await tv.err('bad', { t: 'host', as: 'dm' });
    const b = await join(code, 1); dm2.send({ t: 'kick', id: b.you.id }); await b.need('bye'); await tv.need('room', (m) => m.heroes.length === 1); await b.err('room', { t: 'back', tok: b.you.tok });
    dm2.send({ t: 'leave' }); await dm2.need('bye'); await tv.need('room', (m) => !m.dm);
    const dm3 = await page({ t: 'dm', code }); assert.notEqual(dm3.you.key, key, 'a new DM gets a new key'); await x.err('key', { t: 'dm', key });
    for (const p of [tv, tv2, a, b, x]) { await p.settle(); for (const m of p.all) { assert(!m.includes(key) && !m.includes(dm3.you.key), 'the key leaked'); assert(!m.includes(dm3.you.tok) && !m.includes(dm.you.tok) && !m.includes(dm2.you.tok)); } }
    for (const p of [tv, a]) for (const q of [tv, a]) if (p !== q) assert(!p.all.some((m) => m.includes(q.you.tok)), 'a token leaked');
    for (let i = 0; i < 2; i++) await page({ t: 'watch', code }); await x.err('full', { t: 'watch', code });
    assert.equal(errors, '');
  }],
  ['game messages reach the right pages, in order', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), code = dm.you.code, a = await join(code), b = await join(code, 1), tv = await page({ t: 'watch', code });
    for (const p of [dm, a, b, tv]) { await p.settle(); p.from = p.log.length; }
    a.send({ t: 'act', a: 'tap', x: 3 }); await a.need('s', (m) => m.n === 1); await tv.need('s', (m) => m.n === 1); for (const p of [dm, a, b, tv]) await p.settle();
    const kinds = (p) => p.log.slice(p.from).filter((m) => m.t !== 'hi').map((m) => (m.t === 'ev' ? m.ev.e : m.t));
    assert.deepEqual(kinds(a), ['all', 'mine', 's']); assert.deepEqual(kinds(b), ['all', 's']); assert.deepEqual(kinds(tv), ['all', 's']); assert.deepEqual(kinds(dm), ['all', 'dmonly', 's']);
    assert.deepEqual(b.log.slice(b.from).find((m) => m.t === 'ev').ev, { e: 'all', who: a.you.id, m: { a: 'tap', x: 3 } }); await a.err('far', { t: 'act', a: 'far' });
  }],
  ['reconnect by token, away, newer page, leave', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), code = dm.you.code, a = await join(code), tv = await page({ t: 'watch', code });
    a.ws.terminate(); assert.equal((await dm.need('room', (m) => m.heroes[0] && m.heroes[0].away)).heroes[0].name, 'Ann');
    const a2 = await page({ t: 'back', tok: a.you.tok }); assert.deepEqual([a2.you.id, a2.you.tok, a2.you.key], [a.you.id, a.you.tok, undefined]); await a2.need('s'); await dm.need('room', (m) => !m.heroes[0].away);
    const a3 = await page({ t: 'back', tok: a.you.tok }); assert.equal(await a2.closed, 4000); await a3.settle(); assert.equal(a3.log.filter((m) => m.t === 'room').pop().heroes[0].away, false);
    dm.ws.terminate(); await tv.need('room', (m) => m.dm && m.dmAway); const x = await page(); await x.err('taken', { t: 'dm', code }); const dm2 = await page({ t: 'back', tok: dm.you.tok }); assert.equal(dm2.you.key, dm.you.key);
    tv.ws.terminate(); await dm2.need('room', (m) => m.tvs === 0); const tv2 = await page({ t: 'back', tok: tv.you.tok }); assert.equal(tv2.you.role, 'tv');
    for (const tok of ['', 'x', null, 5, '__proto__', {}]) await x.err('room', { t: 'back', tok });
    a3.send({ t: 'leave' }); await a3.need('bye'); await dm2.need('room', (m) => !m.heroes.length); await x.err('room', { t: 'back', tok: a.you.tok }); a3.send({ t: 'join', code, name: 'Ann', cls: 'cleric', color: 0 }); assert.equal((await a3.need('you')).id, 'h2');
    a3.ws._socket.pause(); await dm2.need('room', (m) => m.heroes[0] && m.heroes[0].away, 4000); // asleep: no answer to pings
    assert.equal(errors, '');
  }],
  ['restart: SIGTERM saves at once, a hard kill keeps what is older than a second', { ...stub, TC_TIMES: '{"save":60000}' }, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), code = dm.you.code, a = await join(code), b = await join(code, 1), tv = await page({ t: 'watch', code });
    a.send({ t: 'act', a: 'tap' }); await a.need('s', (m) => m.n === 1); b.ws.terminate(); await dm.need('room', (m) => m.heroes[1] && m.heroes[1].away); assert(!fs.existsSync(roomFile(code)), 'not saved yet: only SIGTERM can do it');
    assert.equal(await stop('term'), 0); assert(fs.existsSync(roomFile(code))); await serve(stub);
    const a2 = await page({ t: 'back', tok: a.you.tok }), dm2 = await page({ t: 'back', tok: dm.you.tok }), tv2 = await page({ t: 'back', tok: tv.you.tok });
    assert.equal((await a2.need('s')).n, 1); assert.deepEqual([a2.you.id, a2.you.code, dm2.you.key, tv2.you.role], [a.you.id, code, dm.you.key, 'tv']); assert.deepEqual(dm2.room.heroes.map((h) => [h.name, h.away]), [['Ann', false], ['Bob', true]]);
    a2.send({ t: 'act', a: 'tap' }); await a2.need('s', (m) => m.n === 2); await sleep(1000); await stop(); await serve();
    const a3 = await page({ t: 'back', tok: a.you.tok }); assert.equal((await a3.need('s')).n, 2); const c = await join(code, 2); assert.equal(c.you.id, 'h3'); const dm3 = await page({ t: 'dm', key: dm.you.key }); assert.equal(dm3.you.code, code);
    assert(!fs.readdirSync(path.join(DIR, 'rooms')).some((f) => f.endsWith('.tmp'))); assert.equal(errors, '');
  }],
  ['damaged and old saves', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), code = dm.you.code; await join(code); await sleep(900); await stop('term');
    const good = JSON.parse(fs.readFileSync(roomFile(code), 'utf8')), put = (c, o) => fs.writeFileSync(roomFile(c), typeof o === 'string' ? o : JSON.stringify({ ...good, code: c, key: 'QQQQ' + c.slice(2).replace(/[01]/g, '2'), dm: null, tvs: [], heroes: [], ...o }));
    put('0002', '{"v":1,'); put('0003', ''); put('0004', 'null'); put('0005', { heroes: [{ id: 'h1', name: 'X', cls: 'dragon', color: 0, tok: 'x' }] }); put('0006', { code: '0007' }); put('9999', { key: good.key }); // a key that another room has
     put('0009', { heroes: 'x' });
    put('0022', { used: Date.now() - 31 * 864e5 }); put('0023', { used: Date.now() - 29 * 864e5 }); put('0024', { heroes: [{ ...good.heroes[0], tok: 'ab'.repeat(16) }], game: { heroes: ['h1'], state: null } });
    fs.writeFileSync(path.join(DIR, 'rooms', 'notes.txt'), 'hi'); fs.mkdirSync(roomFile('0033'));
    await serve(); const x = await page(), ok = async (c) => { x.send({ t: 'peek', code: c }); return (await x.need('peek')).ok; };
    assert.deepEqual([await ok(code), await ok('0023'), await ok('0024')], [true, true, true]); assert(!fs.existsSync(roomFile('0022')), 'unused for a month: gone');
    for (const c of ['0002', '0005', '0006', '0022', '0033']) assert.equal(await ok(c), false, c);
    for (const c of ['0002', '0003', '0004', '0005', '0006', '9999', '0009']) { assert(fs.existsSync(roomFile(c) + '.bad'), c); assert(errors.includes(c)); }
    const h = await page({ t: 'back', tok: 'ab'.repeat(16) }); assert.deepEqual((await h.need('s')).heroes, ['h1'], 'the game did not load: a new one with the same hero');
  }],
  ['bad, huge and too many messages', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), code = dm.you.code, a = await join(code), x = await page();
    for (const m of ['', '{', 'null', '5', '[]', '"hi"', '{"t":5}', '{"t":"nope"}', '{"t":"host"}', '{"t":"host","as":"hero"}', '{"t":"__proto__"}', '{"t":"act","a":"tap"}', '{"t":"kick"}']) await x.err('bad', m);
    x.send(Buffer.from([1, 2, 3])); for (const m of ['{"t":"act"}', '{"t":"act","a":5}', '{"t":"act","a":null}']) await a.err('bad', m); await x.settle();
    x.send(JSON.stringify({ t: 'peek', code, pad: 'x'.repeat(5000) })); assert.equal(await x.closed, 1009);
    for (let i = 0; i < 100; i++) a.send({ t: 'act', a: 'tap' }); await a.err('slow'); await sleep(1500); await a.settle(); const n = a.log.filter((m) => m.t === 's').pop().n; assert(n >= 30 && n < 60, 'passed: ' + n);
    for (let i = 0; i < 400; i++) a.send({ t: 'act', a: 'tap' }); await a.closed; await dm.need('room', (m) => m.heroes[0] && m.heroes[0].away);
    assert.equal(errors, '');
  }],
  ['wrong codes and keys are limited', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm' }, from('7.7.7.7')), code = dm.you.code, one = from('8.8.8.8'), x = await page(null, one);
    for (let i = 0; i < 4; i++) { await x.err('room', { t: 'join', code: '0' + i }); await x.err('key', { t: 'dm', key: 'AAAAA' + i }); }
    for (const m of [{ t: 'join', code, name: 'Bob', cls: 'rogue', color: 1 }, { t: 'dm', key: dm.you.key }, { t: 'peek', code }, { t: 'watch', code }]) await x.err('slow', m); // right ones too
    for (let k = 0; k < 4; k++) { const y = await page(null, one); for (let i = 0; i < 8; i++) await y.err('key', { t: 'dm', key: 'BBBBBB' }); }
    await (await page(null, one)).err('slow', { t: 'peek', code }); const y = await page(null, from('8.8.4.4')); y.send({ t: 'peek', code }); assert((await y.need('peek')).ok, 'another home is not blocked');
    for (let k = 0; k < 5; k++) { const z = await page(null, from(`2001:db8:1:2::${k + 1}`)); for (let i = 0; i < 8; i++) await z.err('room', { t: 'watch', code: '1' }); } // one IPv6 home
    await (await page(null, from('2001:db8:1:2:ffff::9'))).err('slow', { t: 'peek', code }); const w = await page(null, from('2001:db8:1:3::1')); w.send({ t: 'peek', code }); assert((await w.need('peek')).ok);
  }],
  ['limits on rooms and sockets', { ...stub, TC_MAX: '{"rooms":3,"hosts":4,"sockets":9}' }, async () => {
    const a = await page({ t: 'host', as: 'dm' }), b = await page({ t: 'host', as: 'tv' }), c = await page({ t: 'host', as: 'dm' }), x = await page(); await x.err('full', { t: 'host', as: 'dm' });
    const code = b.you.code; b.ws.terminate(); await sleep(200); x.send({ t: 'host', as: 'dm' }); await x.need('you'); // the empty one nobody looks at made room
    const y = await page(); if (x.log.find((m) => m.t === 'you').code !== code) await y.err('room', { t: 'join', code }); await y.err('slow', { t: 'host', as: 'dm' });
    for (let i = 0; i < 5; i++) await page(); assert.equal(await new Page().closed, 1013); a.send({ t: 'leave' }); c.send({ t: 'leave' }); await c.need('bye');
  }],
  ['names, and the games of one device', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm', name: '  The\u200b Lost   Crypt and a lot more words ' }), code = dm.you.code; assert.equal(dm.room.name, 'The Lost Crypt and a lot'); const a = await join(code), b = await join(code, 1), tv = await page({ t: 'watch', code }); await a.err('bad', { t: 'name', name: 'Mine' }); await tv.err('bad', { t: 'name', name: 'Mine' }); await dm.err('bad', { t: 'name', name: 5 });
    dm.send({ t: 'name', name: 'Sunday <b>' }); await tv.need('room', (m) => m.name === 'Sunday <b>'); const other = await page({ t: 'host', as: 'dm' }), c = await join(other.you.code, 2); b.ws.close(); other.ws.close(); await dm.need('room', (m) => m.heroes.some((h) => h.away)); await c.need('room', (m) => m.dmAway);
    const x = await page(), ask = async (toks) => { x.send({ t: 'games', toks }); return (await x.need('games')).list; }, l = await ask([b.you.tok, c.you.tok, dm.you.tok, 'f'.repeat(32), null]);
    assert.deepEqual(l[0], { ok: true, code, name: 'Sunday <b>', role: 'hero', hero: 'Bob', cls: CLS[1], color: 1, heroes: 2, here: 1, dm: true, battle: false }); assert.deepEqual([l[1].name, l[1].heroes, l[1].here, l[1].dm], ['', 1, 1, false]); assert.deepEqual([l[2].role, l[2].hero], ['dm', null]); assert.deepEqual(l.slice(3), [{ ok: false }, { ok: false }]); assert(![dm.you.key, a.you.tok, dm.you.tok].some((k) => JSON.stringify(l).includes(k)));
    await x.err('bad', { t: 'games', toks: Array(13).fill('x') }); await x.err('bad', { t: 'games' }); x.send({ t: 'back', tok: b.you.tok }); assert.equal((await x.need('you')).id, b.you.id); x.send({ t: 'peek', code }); assert.equal((await x.need('err')).code, 'bad');
  }],
  ['TV control: only the DM, only real choices, kept after a restart', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), { code, tok } = dm.you, a = await join(code), tv = await page({ t: 'watch', code }); assert.deepEqual(tv.room.screen, { party: true, title: true, fog: true, look: 'heroes' });
    await a.err('bad', { t: 'screen', set: { fog: false } }); await tv.err('bad', { t: 'screen', set: { fog: false } }); for (const set of [undefined, null, {}, [], 'fog', { fog: 1 }, { look: 'up' }, { key: true }, { fog: false, x: 1 }, { ring: 101 }, { ring: -1 }, { ring: 2.5 }, { ring: '40' }, { words: true }, { flat: 1 }, { spin: 3 }]) await dm.err('bad', { t: 'screen', set });
    dm.send({ t: 'screen', set: { ring: 70 } }); await tv.need('room', (m) => m.screen.ring === 70); dm.send({ t: 'screen', set: { ring: null } }); await tv.need('room', (m) => m.screen.ring === undefined);
    dm.send({ t: 'screen', set: { fog: false, look: 'all' } }); await tv.need('room', (m) => !m.screen.fog && m.screen.look === 'all' && m.screen.party); dm.send({ t: 'screen', set: { party: false } }); await tv.need('room', (m) => !m.screen.party && !m.screen.fog);
    await stop('term'); await serve(); const back = await page({ t: 'back', tok }); assert.deepEqual(back.room.screen, { party: false, title: true, fog: false, look: 'all' });
  }],
  ['maps from pictures: only with the DM key, only pictures, kept after a restart', { TC_PICS: '{"image":5000}' }, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), { code, key, tok } = dm.you, a = await join(code), other = await page({ t: 'host', as: 'dm' }), jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
    const post = async (url, body, k = key) => { const r = await get(url, { method: 'POST', headers: { 'x-dm-key': k, 'content-length': Buffer.byteLength(body) } }, body); let o = {}; try { o = JSON.parse(r.body); } catch { /* none */ } return { code: r.code, ...o, status: r.code }; };
    assert.deepEqual(dm.room.maps.map((m) => m.id), ['crypt']); assert(!('maps' in a.room)); assert.equal((await post('/mapimg', jpg, 'WRONG1')).status, 403); assert.equal((await post('/mapimg', jpg, '')).status, 403); assert.equal((await post('/mapimg', '<svg onload=alert(1)>')).status, 400); assert.equal((await post('/mapimg', Buffer.concat([jpg, Buffer.alloc(6000)]))).status, 413); assert.equal((await get('/mapimg')).code, 405);
    const { img } = await post('/mapimg', jpg); assert(/^[0-9a-f]{32}\.jpg$/.test(img)); const pic = await get('/mapimg/' + img); assert.equal(pic.type, 'image/jpeg'); for (const u of ['/mapimg/..%2f..%2freview.json', '/mapimg/' + 'a'.repeat(32) + '.jpg', '/mapdata/p' + 'a'.repeat(32) + '-1', '/mapdata/..%2fx']) assert([403, 404].includes((await get(u)).code), u);
    const good = { name: ' My \u200b cave ', img, iw: 100, ih: 80, grid: { x: 0, y: 0, s: 10 }, lines: true, mask: Array(32).fill('0'.repeat(10)), marks: {}, start: null }, put = (o, k) => post('/mapdata', JSON.stringify({ ...good, ...o }), k);
    for (const o of [{ img: 'x' }, { img: 'b'.repeat(32) + '.jpg' }, { grid: { x: 1, y: 0, s: 10 } }, { grid: { x: 0, y: 0, s: 0 } }, { grid: null }, { iw: 1e9 }, { mask: ['0'] }, { mask: Array(32).fill('z'.repeat(10)) }, { name: '' }, { marks: { '1,1': '#' } }, { marks: { '99,1': '+' } }, { start: [99, 1] }, { grid: { x: 0, y: 0, s: 0.5 } }, { id: 'nope' }]) assert((await put(o)).status >= 400, JSON.stringify(o)); assert((await post('/mapdata', 'no json')).status === 400);
    const m = await put({}); assert.equal(m.floor, 0); let r = await dm.need('room', (x) => x.maps.length === 2); assert.deepEqual([r.maps[1].name, r.maps[1].ready], ['My cave', false]); await dm.err('bad', { t: 'map', do: 'use', id: m.id }); assert.equal((await put({ id: m.id }, other.you.key)).status, 403);
    const open = Array(32).fill('f'.repeat(10)), m2 = await put({ id: m.id, mask: open, start: [4, 4] }); assert.equal(m2.id, m.id); assert.notEqual(m2.key, m.key); await a.err('bad', { t: 'map', do: 'use', id: m.id }); await dm.need('room', (x) => x.maps[1] && x.maps[1].ready); dm.send({ t: 'map', do: 'use', id: m.id }); let st = await a.need('s', (x) => x.map === m2.key); assert.deepEqual([st.tokens[0].x, st.tokens[0].y], [4, 4]); await dm.need('room', (x) => x.maps[1].here);
    const def = JSON.parse((await get('/mapdata/' + m2.key)).body); assert.deepEqual([def.w, def.h, def.tiles[0], def.spawns[0], def.pic.img], [10, 8, '.'.repeat(10), [4, 4], img]); await dm.err('no', { t: 'map', do: 'remove', id: m.id }); const m3 = await put({ id: m.id, mask: open.map((x, y) => (y < 24 ? x : '0'.repeat(10))) }); st = await a.need('s', (x) => x.map === m3.key); // changed while they are on it
    await stop('term'); await serve(); const back = await page({ t: 'back', tok }); assert.equal((await back.need('s')).map, m3.key); assert(back.room.maps[1].here); back.send({ t: 'map', do: 'use', id: 'crypt' }); await back.need('s', (x) => x.map === 'crypt'); back.send({ t: 'map', do: 'remove', id: m.id }); r = await back.need('room', (x) => x.maps[1] && x.maps[1].shared); back.send({ t: 'map', do: 'add', id: m.id }); await back.need('room', (x) => x.maps[1] && !x.maps[1].shared); for (const id of ['x', 'f'.repeat(32), '../x']) await back.err('bad', { t: 'map', do: 'add', id }); await back.err('bad', { t: 'map' });
    // turned: the file stays as the picture lies, everybody gets it turned, and who stands on it turns along
    { const p2 = await put({ mask: open, marks: { '7,2': '+' }, start: [4, 1] }); await back.need('room', (x) => x.maps.length === 3 && x.maps[2].ready); back.send({ t: 'map', do: 'use', id: p2.id }); let s1 = await back.need('s', (x) => x.map === p2.key), was = [s1.tokens[0].x, s1.tokens[0].y]; back.send({ t: 'act', a: 'fog', on: true, box: [0, 0, 1, 0] }); await back.need('s', (x) => x.dm.fog[0].startsWith('11')); back.send({ t: 'act', a: 'door', x: 7, y: 2 }); await back.need('s', (x) => x.doors['7,2']); back.send({ t: 'screen', set: { at: [4.5, 1.5] } }); await back.need('room', (x) => x.screen.at);
      assert((await put({ id: p2.id, turn: 4 })).status >= 400); const p3 = await put({ id: p2.id, mask: open, marks: { '7,2': '+' }, start: [4, 1], turn: 1 }); s1 = await back.need('s', (x) => x.map === p3.key); assert.deepEqual([s1.tokens[0].x, s1.tokens[0].y], [7 - was[1], was[0]]); assert.deepEqual([s1.dm.fog[0], s1.dm.fog[1], s1.dm.fog.length], ['00000001', '00000001', 10]); assert(s1.doors['5,7']);
      const d3 = JSON.parse((await get('/mapdata/' + p3.key)).body); assert.deepEqual([d3.w, d3.h, d3.pic.turn, d3.tiles[7][5], d3.pic.start, d3.pic.marks], [8, 10, 1, '+', [6, 4], { '5,7': '+' }]); r = await back.need('room', (x) => x.maps[2].w === 8); assert.deepEqual(r.screen.at, [6.5, 4.5]);
      const file = JSON.parse(fs.readFileSync(path.join(DIR, 'maps', p2.id + '.json'))); assert.deepEqual([file.marks, file.start, file.turn], [{ '7,2': '+' }, [4, 1], 1]); back.send({ t: 'screen', set: { at: null } }); back.send({ t: 'map', do: 'use', id: 'crypt' }); await back.need('s', (x) => x.map === 'crypt'); back.send({ t: 'map', do: 'remove', id: p2.id }); await back.need('room', (x) => x.maps.filter((q) => !q.shared).length === 2); }
    // the middle of the map, for a view at scale
    { const want = async (at, b) => { back.send({ t: 'screen', set: { at: null } }); await back.need('room', (x) => !x.screen.at); back.send({ t: 'screen', set: { at } }); const q = await back.need('room', (x) => x.screen.at); assert.deepEqual(q.screen.at, b); }, c = require('./public/maps.js').crypt; await want('all', [Math.max(...c.tiles.map((x) => x.length)) / 2, c.tiles.length / 2]); await back.err('bad', { t: 'screen', set: { at: 'x' } });
      back.send({ t: 'screen', set: { at: 'seen' } }); await back.need('room', (x) => x.screen.at); await (await join(code, 1)).err('bad', { t: 'screen', set: { at: 'all' } }); back.send({ t: 'screen', set: { at: null } }); await back.need('room', (x) => !x.screen.at); }
    // real inches
    for (const set of [{ turn: 4 }, { turn: 0 }, { turn: '1' }, { scale: 9 }, { scale: '1' }, { at: [1] }, { at: [1, 'x'] }, { measure: { n: 0 } }, { measure: { n: 4, inches: 0 } }, { measure: { n: 4, x: 1 } }, { measure: [] }]) await back.err('bad', { t: 'screen', set }); back.send({ t: 'screen', set: { scale: 1.25, at: [3, 4.5], measure: { n: 8, inches: 12.5 }, turn: 3 } }); r = await back.need('room', (x) => x.screen.scale); assert.deepEqual([r.screen.scale, r.screen.at, r.screen.measure], [1.25, [3, 4.5], { n: 8, inches: 12.5 }]); assert.equal(r.screen.turn, 3); back.send({ t: 'screen', set: { scale: null, at: null, measure: null, turn: null } }); r = await back.need('room', (x) => !x.screen.scale); assert.deepEqual(Object.keys(r.screen).sort(), ['fog', 'look', 'party', 'title']);
  }],
  ['maps are shared: every game may play them, and a change makes an own copy', {}, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), two = await page({ t: 'host', as: 'dm' }), a = await join(two.you.code), jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]);
    const post = async (url, body, k) => { const r = await get(url, { method: 'POST', headers: { 'x-dm-key': k, 'content-length': Buffer.byteLength(body) } }, body); return { status: r.code, ...JSON.parse(r.body) }; }, { img } = await post('/mapimg', jpg, dm.you.key), open = Array(32).fill('f'.repeat(10));
    const put = (o, k) => post('/mapdata', JSON.stringify({ name: 'Cave', img, iw: 100, ih: 80, grid: { x: 0, y: 0, s: 10 }, lines: true, mask: Array(32).fill('0'.repeat(10)), marks: {}, start: [4, 4], ...o }), k), here = (x) => x.maps.find((q) => q.here), of = (x, id) => x.maps.find((q) => q.id === id);
    const m = await put({}, dm.you.key), m1 = await put({ id: m.id, mask: open }, dm.you.key); let r = await two.need('room', (x) => of(x, m.id)); assert.equal(of(r, m.id).shared, true); assert(!('mine' in of(r, m.id))); r = await dm.need('room', (x) => of(x, m.id) && of(x, m.id).ready); assert.deepEqual([of(r, m.id).mine, of(r, m.id).open], [true, true]);
    assert.equal((await put({ id: m.id, name: 'Mine now' }, two.you.key)).status, 403); two.send({ t: 'map', do: 'use', id: m.id }); await a.need('s', (x) => x.map === m1.key); two.send({ t: 'act', a: 'fog', on: true, box: [0, 0, 1, 0] }); await two.need('s', (x) => x.dm.fog[0].startsWith('11')); await two.err('bad', { t: 'map', do: 'share', id: m.id, on: false });
    const c = await put({ id: m.id, name: 'My copy', mask: open }, two.you.key); assert.notEqual(c.id, m.id); await a.need('s', (x) => x.map === c.key); r = await two.need('room', (x) => here(x) && here(x).id === c.id); assert.deepEqual([here(r).mine, here(r).name, of(r, m.id).name, of(r, m.id).shared], [true, 'My copy', 'Cave', true]); assert.equal(JSON.parse((await get('/mapdata/' + m1.key)).body).name, 'Cave'); assert(!/"(home|mark|open)"/.test((await get('/mapdata/' + m1.key)).body));
    dm.send({ t: 'map', do: 'share', id: m.id, on: false }); await two.need('room', (x) => !of(x, m.id)); await two.err('bad', { t: 'map', do: 'use', id: m.id }); for (const on of [undefined, 1]) await dm.err('bad', { t: 'map', do: 'share', id: m.id, on });
    await stop('term'); await serve(); const back = await page({ t: 'back', tok: dm.you.tok }); assert.deepEqual([of(back.room, m.id).mine, of(back.room, m.id).open, of(back.room, c.id).shared], [true, false, true]); const again = await put({ id: m.id, mask: open }, dm.you.key); assert.equal(again.id, m.id); assert.equal(of(await back.need('room', (x) => of(x, m.id).key === again.key), m.id).open, false);
  }],
  ['the address for the QR code', stub, async () => {
    const home = await page({ t: 'host', as: 'tv' }), code = home.you.code; assert(home.room.base === null || /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/.test(home.room.base)); if (home.room.base) assert(home.room.base.endsWith(':' + PORT));
    assert.equal((await page({ t: 'watch', code }, { headers: { host: '192.168.0.9:3700' } })).room.base, home.room.base);
    assert.equal((await page({ t: 'watch', code }, { headers: { host: 'game.example.com' } })).room.base, null); const cf = await page({ t: 'watch', code }, from('9.9.9.9')); assert.equal(cf.room.base, null);
    fs.writeFileSync(URLF, '\uFEFFhttps://some-words.trycloudflare.com\r\n'); await home.need('room', (m) => m.base === 'https://some-words.trycloudflare.com', 6000); await cf.settle(); assert(cf.log.filter((m) => m.t === 'room').every((m) => m.base === null));
    fs.writeFileSync(URLF, 'javascript:alert(1)'); await home.need('room', (m) => m.base !== 'https://some-words.trycloudflare.com' && !/java/.test(m.base), 6000);
  }],
  ['mistakes in the rules never stop the server', stub, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), code = dm.you.code, a = await join(code); a.send({ t: 'act', a: 'tap' }); await a.need('s', (m) => m.n === 1); await sleep(900);
    const b = await join(code, 1); await a.err('bad', { t: 'act', a: 'crash' }); a.send({ t: 'act', a: 'tap' }); assert.deepEqual((await a.need('s', (m) => m.n === 2)).heroes, [a.you.id, b.you.id], 'back to the last good state, with everybody');
    const x = await page(); await x.err('bad', { t: 'join', code, name: 'Crash', cls: 'rogue', color: 4 }); await x.err('room', { t: 'back', tok: 'x' });
    a.send({ t: 'act', a: 'tickcrash' }); await sleep(500); a.send({ t: 'act', a: 'viewcrash' }); await sleep(500); await a.settle(); a.send({ t: 'act', a: 'tap' }); const at = await a.need('s'); assert.equal(at.heroes.length, 2);
    for (let i = 0; i < 12; i++) a.send({ t: 'act', a: 'viewcrash' }); await sleep(300); await a.settle(); const other = await page({ t: 'host', as: 'dm' }); other.send({ t: 'act', a: 'tap' }); await other.need('s', (m) => m.n === 1);
    assert(errors.includes('on purpose')); assert.equal(child.exitCode, null);
  }],
  ['a rules file that does not even load', { TC_GAME: path.join(__dirname, 'no-such-game.js') }, async () => { const dm = await page({ t: 'host', as: 'dm' }), a = await join(dm.you.code).catch(() => null); assert.equal(a, null); assert.equal((await get('/')).code, 200); }],
  ['the game in game.js: join, state for each role, restart', {}, async () => {
    const dm = await page({ t: 'host', as: 'dm' }), code = dm.you.code, a = await join(code), tv = await page({ t: 'watch', code });
    const s = await a.need('s', (m) => m.tokens.some((t) => t.id === a.you.id)), d = await dm.need('s', (m) => m.tokens.some((t) => t.id === a.you.id)), t = await tv.need('s');
    for (const v of [s, d, t]) { assert(['explore', 'battle'].includes(v.phase)); assert(Array.isArray(v.tokens) && v.doors && Array.isArray(v.order) && Array.isArray(v.need)); }
    assert(s.me && !s.dm); assert(d.dm && !d.me); assert(!t.me && !t.dm); assert(d.tokens.filter((k) => k.side === 'monster').every((k) => k.max > 0)); assert(t.tokens.filter((k) => k.side === 'monster').every((k) => k.hp === undefined && k.max === undefined));
    dm.send({ t: 'act', a: 'hp', id: a.you.id, by: -3 }); const hp = S.CLASSES.fighter.hp - 3; await a.need('s', (m) => m.tokens.find((k) => k.id === a.you.id).hp === hp);
    // the log: walking too, only for the DM, and still there after a restart
    const lines = (p) => p.log.filter((m) => m.t === 'log').flatMap((m) => m.all || m.add).map((l) => l.x.replace(/[\u0001\u0002]/g, '')), has = async (p, re) => { for (let i = 0; i < 100 && !lines(p).some((x) => re.test(x)); i++) await sleep(20); assert(lines(p).some((x) => re.test(x)), re + ' in ' + JSON.stringify(lines(p))); };
    const me = d.tokens.find((k) => k.id === a.you.id), to = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => [me.x + x, me.y + y]).find(([x, y]) => MAPS.crypt.tiles[y][x] === '.'); a.send({ t: 'act', a: 'move', x: to[0], y: to[1] }); dm.send({ t: 'act', a: 'badge', id: a.you.id, key: 'prone', on: true });
    await has(dm, /joins the game/); await has(dm, /lost 3 HP/); await has(dm, /walks 1 square (north|south|east|west)$/); await has(dm, /^You put the badge Prone on Ann/); assert(!a.log.some((m) => m.t === 'log') && !tv.log.some((m) => m.t === 'log')); const all = lines(dm);
    assert.equal(await stop('term'), 0); await serve(); const a2 = await page({ t: 'back', tok: a.you.tok }); assert.equal((await a2.need('s')).tokens.find((k) => k.id === a.you.id).hp, hp); const dm2 = await page({ t: 'back', tok: dm.you.tok }); await has(dm2, /joins/); assert.deepEqual(lines(dm2), all); assert.equal(errors, '');
  }],
  ['net.js: joins, comes back after a restart, leaves', stub, async () => {
    const box = {}, seen = [], doc = { hidden: false, addEventListener() {} }, store = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = String(v); }, removeItem: (k) => { delete box[k]; } };
    const open = () => { const w = { WebSocket, location: { protocol: 'http:', host: '127.0.0.1:' + PORT }, localStorage: store, document: doc, navigator: {}, addEventListener() {}, setTimeout, clearTimeout, setInterval: (f, n) => setInterval(f, n).unref(), Date, JSON, Math }; w.window = w; vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'public', 'net.js'), 'utf8'), w); return w.NET; };
    const on = (tag) => Object.fromEntries(['you', 'room', 's', 'ev', 'err', 'bye', 'peek', 'open', 'lost'].map((k) => [k, (v) => seen.push([tag + k, v])]));
    let at = 0; const until = async (k, test = () => true) => { for (let i = 0; i < 500; i++) { while (at < seen.length) { const [n, v] = seen[at++]; if (n === k && test(v)) return v; } await sleep(20); } throw new Error(`net.js never called ${k}: ${seen.map((x) => x[0])}`); };
    const dm = await page({ t: 'host', as: 'dm' }), N = open(); assert.equal(N.send({ t: 'hi' }), false); N.connect({ role: 'hero', on: on('') }); assert.equal((await until('open')).seated, false);
    N.send({ t: 'join', code: '1', name: 'Ann' }); assert.equal(await until('err'), 'room'); N.send({ t: 'join', code: dm.you.code, name: 'Ann', cls: 'rogue', color: 2 }); const you = await until('you'); await until('s');
    assert.deepEqual(Object.keys(box), ['tc.seat.hero', 'tc.games']); N.send({ t: 'act', a: 'tap' }); assert.equal((await until('ev')).e, 'all'); await sleep(900);
    await stop(); await until('lost'); await serve(); assert.equal((await until('you')).id, you.id); assert.equal((await until('open')).seated, true); assert.equal((await until('s')).n, 1);
    const M = open(); M.connect({ role: 'hero', on: on('2') }); assert.equal((await until('bye')).other, true); await sleep(200); M.leave(); assert.equal((await until('2bye')).other, false); assert.deepEqual(box, {});
    M.send({ t: 'peek', code: dm.you.code }); assert.equal((await until('2peek')).colors.length, 0);
    M.send({ t: 'join', code: dm.you.code, name: 'Zoe', cls: 'rogue', color: 2 }); await until('2s'); await stop(); fs.rmSync(path.join(DIR, 'rooms'), { recursive: true }); await serve(); await until('2bye'); assert.equal((await until('2open')).seated, false);
  }],
  ['qr.js draws a picture', stub, async () => { const Q = require('./public/qr.js'); assert.match(Q.svg('https://some-long-words-here.trycloudflare.com/dm#key=ABC234'), /^<svg/); assert.equal(Q.svg('x'.repeat(500)), ''); }],
];

// One check, in its own process.
async function one([name, env, run]) {
  const t = Date.now(); let bad = 0; DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-')); URLF = path.join(DIR, 'public-url.txt');
  try { await serve(env); await run(); assert(child && child.exitCode === null, 'server still running'); console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); }
  catch (e) { bad = 1; console.log(`FAIL  ${name}\n${e.stack}\n${errors}`); }
  await stop(); fs.rmSync(DIR, { recursive: true, force: true }); process.exit(bad);
}
const isFree = (port) => new Promise((r) => { const s = http.createServer().once('error', () => r(false)).listen(port, '0.0.0.0', () => s.close(() => r(true))); });
async function everything() {
  const t = Date.now(), ports = []; for (let p = 3711; p <= 3719 && ports.length < 4; p++) if (await isFree(p)) ports.push(p);
  assert(ports.length, 'no free port from 3711 to 3719');
  const todo = TESTS.map((_, i) => i); let bad = 0;
  await Promise.all(ports.map(async (port) => {
    while (todo.length) { const i = todo.shift(), code = await new Promise((r) => spawn(process.execPath, [__filename, 'one', i, port], { stdio: 'inherit' }).on('exit', r)); if (code !== 0) bad++; }
  }));
  console.log(`${bad ? `${bad} of ${TESTS.length} FAILED` : `All ${TESTS.length} room checks passed`} (${((Date.now() - t) / 1000).toFixed(0)} s)`); process.exitCode = bad ? 1 : 0;
}
if (process.argv[2] === 'one') one(TESTS[+process.argv[3]]); else everything();
