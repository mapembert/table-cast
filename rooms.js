'use strict';
// Rooms: codes, seats, the DM key, reconnect, saves and the WebSocket. The rules live in game.js; messages are in docs/PROTOCOL.md.
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const S = require('./public/shared.js'), PICS = require('./pictures.js'), MAPS = require('./public/maps.js');
const STORY = require('./public/story.js');

const DAY = 86400000;
// Times in ms. Tests change these two with TC_TIMES='{"ping":300}' and TC_MAX='{"rooms":3}'.
const T = { tick: 100, save: 500, ping: 8000, keep: 30 * DAY, ...JSON.parse(process.env.TC_TIMES || '{}') };
const MAX = { log: 600, heroes: 6, tvs: 4, rooms: 500, sockets: 40, total: 1000, bytes: 4096, burst: 40, perSec: 15, floods: 200, name: 16, title: 24, mine: 12, maps: 30,
  wrong: 8, wrongMs: 60000, wrongIp: 40, wrongIpMs: 600000, hosts: 20, ...JSON.parse(process.env.TC_MAX || '{}') };
const MAP = 'crypt';
const DIR = path.join(process.env.TC_DATA || path.join(__dirname, 'data'), 'rooms');
const URL_FILE = process.env.TC_URL_FILE || path.join(__dirname, 'logs', 'public-url.txt');
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0 or 1: they look alike

const loadGame = () => require(process.env.TC_GAME ? path.resolve(process.env.TC_GAME) : './game.js').Game; // tests can put in another one
const newTok = () => crypto.randomBytes(16).toString('hex');
// What the DM lets the TV show, and where its camera looks: the heroes, all squares seen so far, or the whole map.
const SCREEN = { party: true, title: true, fog: true, look: 'heroes' }, LOOKS = ['heroes', 'seen', 'all'];
// Only there when they are used. scale: inches for one square, with `at` in the middle of the TV. measure: a test shape of n by n squares, and how long the DM's ruler says it is.
// words: false hides the words under the badges. flat: the TV lies on a table (true) or hangs on a wall (false); when it is not there, at scale means a table.
// spin: how fast the badges circle (1 when it is not there). ring: how strong a ring is while it waits, in percent (40 when it is not there).
const within = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
const EXTRA = { words: (v) => v === false, flat: (v) => typeof v === 'boolean', spin: (v) => [0, 0.5, 2].includes(v), ring: (v) => Number.isInteger(v) && within(v, 0, 100), turn: (v) => [1, 2, 3].includes(v), scale: (v) => within(v, 0.25, 4), at: (v) => Array.isArray(v) && v.length === 2 && v.every((n) => within(n, -20, 200)), measure: (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Number.isInteger(v.n) && within(v.n, 1, 12) && (v.inches === undefined || within(v.inches, 1, 200)) && Object.keys(v).every((k) => k === 'n' || k === 'inches') };
const merged = (a, b) => Object.fromEntries(Object.entries({ ...a, ...b }).filter(([, v]) => v !== null));
const screenOk = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length > 0 && Object.entries(o).every(([k, v]) => (k in EXTRA ? v === null || EXTRA[k](v) : k === 'look' ? LOOKS.includes(v) : ['party', 'title', 'fog'].includes(k) && typeof v === 'boolean'));
const isStr = (v, re) => typeof v === 'string' && re.test(v);
const isColor = (c) => Number.isInteger(c) && c >= 0 && c < S.COLORS.length;
const isClass = (c) => typeof c === 'string' && Object.hasOwn(S.CLASSES, c);
// Letters of any language, but nothing invisible. '' when nothing is left.
const cleanName = (v, max = MAX.name) => (typeof v === 'string' ? [...v.replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, max).join('').trim() : '');

// The launcher writes the Cloudflare address to a file. Read at most every 2 s.
let urlSeen = null, urlAt = 0, lanBase = () => null;
function publicUrl() {
  if (Date.now() - urlAt > 2000) {
    urlAt = Date.now(); urlSeen = null;
    try { const s = fs.readFileSync(URL_FILE, 'utf8').replace(/^\uFEFF/, '').trim(); if (/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(s)) urlSeen = s; } catch { /* no tunnel */ }
  }
  return urlSeen;
}

const rooms = new Map(); // code -> Room
const tokens = new Map(); // secret token -> { room, p }
const keys = new Map(); // DM key -> Room
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };

// Somebody with a seat, p: { role: 'hero'|'dm'|'tv', id, tok, ws, sent } and for heroes name, cls, color.
class Room {
  constructor(code) { Object.assign(this, { code, name: '', screen: { ...SCREEN }, key: null, mark: newTok() /* says which game made a map; never sent to a page */, dm: null, maps: [], tvs: [], heroes: [], nextId: 1, used: Date.now(), game: null, good: null, fails: 0, failAt: 0, timer: null, seen: '', log: [], names: {} }); this.newKey(); }

  get people() { return [...this.heroes, ...(this.dm ? [this.dm] : []), ...this.tvs]; }
  get busy() { return this.people.some((p) => p.ws); }
  newKey() { if (this.key) keys.delete(this.key); do this.key = Array.from({ length: 6 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); while (keys.has(this.key)); keys.set(this.key, this); }

  // ---- seats ----
  sit(p, ws) {
    p.tok = newTok(); tokens.set(p.tok, { room: this, p });
    if (p.role === 'hero') this.heroes.push(p); else if (p.role === 'dm') this.dm = p; else this.tvs.push(p);
    this.seat(p, ws);
  }
  seat(p, ws) {
    p.ws = ws; p.sent = ''; ws.seat = { room: this, p };
    send(ws, { t: 'you', role: p.role, id: p.id, code: this.code, tok: p.tok, ...(p.role === 'dm' ? { key: this.key } : {}) });
    if (p.role === 'dm') send(ws, { t: 'log', all: this.log });
    this.changed(); this.deliver();
  }
  // bye: the page is told that its seat is gone. It may ask for another one on the same line.
  unseat(p, bye = true) {
    tokens.delete(p.tok); const ws = p.ws; p.ws = null; if (ws) { ws.seat = null; if (bye) send(ws, { t: 'bye' }); }
    this.heroes = this.heroes.filter((x) => x !== p); this.tvs = this.tvs.filter((x) => x !== p); if (this.dm === p) this.dm = null;
  }
  join(ws, m) {
    if (this.heroes.length >= MAX.heroes) return 'full';
    const name = cleanName(m.name);
    if (!name || this.heroes.some((h) => h.name.toLowerCase() === name.toLowerCase())) return 'name';
    if (!isClass(m.cls) || !isColor(m.color)) return 'bad';
    if (this.heroes.some((h) => h.color === m.color)) return 'taken';
    const p = { role: 'hero', id: 'h' + this.nextId++, name, cls: m.cls, color: m.color };
    // If the rules refuse this hero, nobody gets a seat that does not work.
    if (!this.play((g) => { g.addHero(p.id, { name, cls: p.cls, color: p.color }); return true; })) return 'bad';
    this.sit(p, ws); return null;
  }
  watch(ws) {
    if (this.tvs.filter((p) => p.ws).length >= MAX.tvs) return 'full';
    while (this.tvs.length >= MAX.tvs) this.unseat(this.tvs.find((p) => !p.ws)); // a TV that went away makes room
    this.sit({ role: 'tv', id: null }, ws); return null;
  }
  takeDm(ws, withKey) {
    if (this.dm) { if (!withKey) return 'taken'; this.unseat(this.dm); } else if (!withKey) this.newKey(); // a new DM: an old invite no longer opens this seat
    this.sit({ role: 'dm', id: 'dm' }, ws); return null;
  }
  leave(p) {
    this.unseat(p);
    if (p.role === 'hero') { this.play((g) => g.removeHero(p.id)); this.deliver(); }
    this.changed();
  }
  lost(p) { p.ws = null; this.changed(); }
  back(p, ws) {
    if (p.ws) { const old = p.ws; old.seat = null; old.close(4000, 'opened again'); } // the same device on a newer page: the old page must not come back
    this.seat(p, ws);
  }

  // ---- who is here ----
  view(ws) {
    const base = ws.cf ? null : publicUrl() || (ws.home ? lanBase() : null);
    return { t: 'room', code: this.code, name: this.name, screen: this.screen, base, ...(ws.seat && ws.seat.p.role === 'dm' ? { maps: this.mapList() } : {}), dm: !!this.dm, dmAway: !!this.dm && !this.dm.ws, heroes: this.heroes.map(({ id, name, cls, color, ws: w }) => ({ id, name, cls, color, away: !w })), tvs: this.tvs.filter((p) => p.ws).length };
  }
  // One line of "My games": only for somebody who has a seat here.
  brief(p) {
    return { ok: true, code: this.code, name: this.name, role: p.role, hero: p.name || null, cls: p.cls || null, color: p.color ?? null, heroes: this.heroes.length, here: this.heroes.filter((h) => h.ws).length, dm: !!(this.dm && this.dm.ws), battle: !!this.game && this.play((g) => g.view(p.id).phase) === 'battle' };
  }
  changed() { this.used = Date.now(); this.tell(); this.save(); }
  tell() { for (const p of this.people) if (p.ws) { p.base = publicUrl(); send(p.ws, this.view(p.ws)); } }

  // ---- maps from pictures, see pictures.js ----
  mapSet() { const o = { ...MAPS }; for (const id of this.maps) { const m = PICS.get(id); if (m) o[id] = m; } return o; }
  mapList() { return [...Object.values(MAPS).map((m) => ({ id: m.id, name: m.name, w: m.w, h: m.h, ready: true })), ...this.maps.map((id) => PICS.get(id)).filter(Boolean).map((m) => ({ id: m.id, key: m.key, name: m.name, w: m.w, h: m.h, img: m.pic.img, ready: m.floor >= 12, ...(PICS.about(m.id).home === this.mark ? { mine: true, open: PICS.about(m.id).open } : {}) })), ...PICS.open().filter((id) => !this.maps.includes(id)).map((id) => PICS.get(id)).map((m) => ({ id: m.id, key: m.key, name: m.name, w: m.w, h: m.h, img: m.pic.img, ready: true, shared: true }))].map((m) => ({ ...m, ...(this.here === m.id ? { here: true } : {}) })); }
  get here() { return (this.game && this.game.d && this.game.d.map) || MAP; }
  // The DM changed a map of another game: this game goes on with its own copy.
  mapCopied(from, to) {
    if (this.here === from && !PICS.get(to).floor) return; this.maps = this.maps.map((x) => (x === from ? to : x)); this.play((g) => { if (g.d.map === from) g.d.map = to; if (g.d.away && g.d.away[from]) { g.d.away[to] = g.d.away[from]; delete g.d.away[from]; } });
  }
  mayAdd() { return this.maps.length < MAX.maps; }
  mapSaved(id, was) { // was: the map before it was changed
    const q = was ? ((PICS.get(id).pic.turn || 0) - (was.pic.turn || 0) + 4) % 4 : 0;
    if (!this.maps.includes(id)) this.maps.push(id); for (const r of rooms.values()) if (r.maps.includes(id)) { if (r.here === id) { if (q && r.screen.at) { const [x, y] = S.spin(r.screen.at[0] - 0.5, r.screen.at[1] - 0.5, was.w, was.h, q); r.screen = { ...r.screen, at: [x + 0.5, y + 0.5].map((v) => Math.max(0, Math.min(100, v))) }; } r.play((g) => { if (PICS.get(id).floor) g.redraw(r.mapSet()); }); r.deliver(); } r.changed(); }
    for (const r of rooms.values()) if (r !== this && r.dm && r.dm.ws) r.tell(); } // it is in their list too
  // The middle of the whole map ('all': of a picture, what is uncovered) or of what the heroes have seen ('seen'), in squares.
  middle(what) {
    const map = this.mapSet()[this.here]; if (!map) return null; const seen = (this.game && this.game.d && this.game.d.seen) || [], b = [1e9, 1e9, -1, -1];
    map.tiles.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (what === 'seen' ? (seen[y] || '')[x] === '1' : !map.pic || r[x] !== '#') { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); } });
    if (b[2] < 0) { const p = map.spawns[0]; return p ? [p[0] + 0.5, p[1] + 0.5] : null; } return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  }
  map(m) {
    if (m.do === 'add') { if (!PICS.get(m.id)) return 'bad'; if (!this.maps.includes(m.id)) { if (!this.mayAdd()) return 'full'; this.maps.push(m.id); } return void this.changed(); }
    if (m.do === 'remove') { if (!this.maps.includes(m.id)) return 'bad'; if (this.here === m.id) return 'no'; this.maps = this.maps.filter((x) => x !== m.id); this.play((g) => { if (g.d.away) delete g.d.away[m.id]; }); return void this.changed(); }
    if (m.do === 'share') { if (typeof m.on !== 'boolean' || !this.maps.includes(m.id) || PICS.about(m.id).home !== this.mark) return 'bad'; PICS.note(m.id, { open: m.on }); for (const r of rooms.values()) r.tell(); return; }
    if (m.do !== 'use') return 'bad'; const q = this.mapList().find((x) => x.id === m.id); if (!q || !q.ready) return 'bad';
    if (q.shared) { if (!this.mayAdd()) return 'full'; this.maps.push(m.id); }
    const code = this.play((g) => g.travel(m.id, this.mapSet()) || null); if (code || code === undefined) { if (q.shared) this.maps = this.maps.filter((x) => x !== m.id); return code || 'bad'; }
    if (this.screen.at) { const p = this.mapSet()[m.id].spawns[0]; this.screen = { ...this.screen, at: [p[0] + 0.5, p[1] + 0.5] }; } this.changed(); this.deliver(); return null;
  }

  // ---- the game: every call goes through play(), so a mistake in the rules can never stop the server ----
  play(fn) {
    if (!this.game && !this.start()) return undefined;
    try { return fn(this.game); } catch (e) { this.broke(e); return undefined; }
  }
  start() {
    try {
      const g = new (loadGame())({ map: MAP, rand: Math.random, now: Date.now() });
      for (const h of this.heroes) g.addHero(h.id, { name: h.name, cls: h.cls, color: h.color });
      if (g.d) g.d.approve = true; this.game = g; return true; // approve, at the table: a player says the whole turn first
    } catch (e) { this.oops('The game does not start', e); this.game = null; return false; }
  }
  oops(what, e) { if (this.fails < 5) console.error(`Room ${this.code}: ${what}:`, e && e.stack); }
  // Go back to the last state that worked; if that fails too, a new game with the same heroes.
  broke(e) {
    const now = Date.now(); if (now - this.failAt > 60000) this.fails = 0; this.failAt = now;
    this.oops('The rules made a mistake', e); this.fails++; this.game = null;
    if (this.good && this.fails <= 3) try { this.game = this.revive(JSON.parse(this.good.game), this.good.heroes); } catch (e2) { this.oops('The last good state does not load', e2); this.game = null; }
    if (!this.game && this.fails <= 5) this.start(); // after that it rests until somebody does something
  }
  revive(o, had) {
    const g = loadGame().load(o, { rand: Math.random, now: Date.now(), maps: this.mapSet() }); if (g.travel && !this.mapSet()[g.d.map]) { g.d.phase = 'explore'; g.travel(MAP); } // its picture is gone if (g.d && g.d.approve === undefined) g.d.approve = true; // a game from before this
    for (const h of this.heroes) if (!had.includes(h.id)) g.addHero(h.id, { name: h.name, cls: h.cls, color: h.color });
    for (const id of had) if (!this.heroes.some((h) => h.id === id)) g.removeHero(id);
    return g;
  }
  act(who, m) {
    const { t, ...msg } = m, was = this.tale((o) => STORY.before(msg, o.token(who === 'dm' ? msg.id : who), o)), code = this.play((g) => g.act(who, msg, Date.now()) || null);
    this.deliver(undefined, code === null && was ? { who, m: msg, was } : null); this.save(); return code === undefined ? 'bad' : code;
  }
  // ---- the log of the DM: what happened, in words. It is only told, so a mistake here never stops the game ----
  tale(f) {
    try {
      const d = (this.game && this.game.d) || {}, tok = d.tokens && typeof d.tokens === 'object' ? d.tokens : {}, token = (id) => (typeof id === 'string' && Object.hasOwn(tok, id) ? tok[id] : null);
      for (const id of Object.keys(tok)) this.names[id] = tok[id].name; return f({ token, name: (id) => (typeof id === 'string' && Object.hasOwn(this.names, id) ? this.names[id] : 'Somebody'), mark: (k) => (typeof k === 'string' && Object.hasOwn(d.marks || {}, k) ? d.marks[k] : null), strikers: (id) => Object.values(tok).filter((t) => t.offer && t.offer.id === id).map((t) => t.name), round: d.phase === 'battle' ? d.round : 0 });
    } catch (e) { this.oops('The log', e); return null; }
  }
  note(list, did) {
    const add = this.tale((o) => {
      const born = did && did.who === 'dm' && did.m.a === 'spawn' && list.find((x) => x.ev.e === 'spawn'), quiet = born ? born.ev.id : did && did.who === 'dm' && ['hide', 'remove'].includes(did.m.a) ? did.m.id : null, x = did && STORY.act(did.who, did.m, did.was, { ...o, added: born && born.ev.id });
      return [...(x ? [{ k: 'say', x }] : []), ...STORY.batch(list, { ...o, quiet })].map((l) => ({ n: 0, at: Date.now(), ...(o.round ? { r: o.round } : {}), k: l.k, x: l.x.slice(0, 600) }));
    }); if (!add || !add.length) return;
    const last = this.log[this.log.length - 1]; if (did && ['fog', 'badge'].includes(did.m.a) && add.length === 1 && last && last.x === add[0].x && add[0].at - last.at < 60000) return; // one stroke of the brush after the other
    for (const l of add) { l.n = this.logN = (this.logN || (last ? last.n : 0)) + 1; this.log.push(l); } if (this.log.length > MAX.log) this.log.splice(0, this.log.length - MAX.log);
    if (this.dm) send(this.dm.ws, { t: 'log', add });
  }
  // First the events, then the new state, to everybody whose own view changed.
  deliver(list = (this.game && this.play((g) => g.drain())) || [], did = null) {
    if (list.length || did) this.note(list, did);
    for (const x of list) { const s = JSON.stringify({ t: 'ev', ev: x.ev }); for (const p of this.people) if (x.to == null || p.id === x.to) send(p.ws, s); }
    if (!this.game) return;
    for (const p of this.people) {
      if (!p.ws) continue;
      const v = this.play((g) => JSON.stringify({ t: 's', ...g.view(p.id) })); if (!v || v === p.sent) continue;
      p.sent = v; send(p.ws, v);
    }
  }
  tick(now) {
    if (!this.game || !this.busy || (this.fails > 5 && now - this.failAt < 60000)) return;
    const list = this.play((g) => { g.tick(now); return g.drain(); }) || [];
    const seen = this.play((g) => JSON.stringify(g.view('dm'))); if (seen === undefined || (seen === this.seen && !list.length)) return;
    this.seen = seen; this.deliver(list); this.save();
  }

  // ---- saves ----
  get file() { return path.join(DIR, this.code + '.json'); }
  save(wait = T.save) { if (!this.timer) this.timer = setTimeout(() => this.write(), wait); }
  write() {
    clearTimeout(this.timer); this.timer = null; if (rooms.get(this.code) !== this) return;
    const game = this.play((g) => JSON.stringify(g.save())); if (game) this.good = { game, heroes: this.heroes.map((h) => h.id) };
    const o = { v: 1, code: this.code, name: this.name, screen: this.screen, maps: this.maps, mark: this.mark, key: this.key, log: this.log, used: this.used, nextId: this.nextId, dm: this.dm && this.dm.tok, tvs: this.tvs.map((p) => p.tok), heroes: this.heroes.map(({ id, name, cls, color, tok }) => ({ id, name, cls, color, tok })) };
    try {
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(this.file + '.tmp', JSON.stringify({ ...o, game: this.good ? { heroes: this.good.heroes, state: JSON.parse(this.good.game) } : null }));
      fs.renameSync(this.file + '.tmp', this.file); // a hard stop can never leave half a file
    } catch (e) { console.error(`Room ${this.code} is not saved:`, e.message); this.save(5000); }
  }
  drop() {
    for (const p of this.people) this.unseat(p);
    clearTimeout(this.timer); rooms.delete(this.code); keys.delete(this.key); try { fs.rmSync(this.file, { force: true }); } catch { /* tried again at the next start */ }
  }
  static read(file) {
    const o = JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8')), tok = /^[0-9a-f]{32}$/, no = () => { throw new Error('not a room'); };
    if (!o || o.v !== 1 || o.code + '.json' !== file || !isStr(o.key, /^[A-Z0-9]{6}$/) || keys.has(o.key) || !Number.isFinite(o.used) || !Number.isSafeInteger(o.nextId) || !Array.isArray(o.tvs) || !Array.isArray(o.heroes)) no();
    if (o.heroes.length > MAX.heroes || o.tvs.length > MAX.tvs || (o.dm !== null && !isStr(o.dm, tok)) || !o.tvs.every((t) => isStr(t, tok))) no();
    if (!o.heroes.every((h) => h && isStr(h.id, /^h\d+$/) && +h.id.slice(1) < o.nextId && isStr(h.tok, tok) && cleanName(h.name) === h.name && h.name && isClass(h.cls) && isColor(h.color))) no();
    const all = [o.dm, ...o.tvs, ...o.heroes.map((h) => h.tok)].filter(Boolean); if (new Set(all).size !== all.length || all.some((t) => tokens.has(t))) no();
    const r = new Room(o.code); keys.delete(r.key); keys.set(o.key, r);
    Object.assign(r, { name: cleanName(o.name, MAX.title), screen: { ...SCREEN, ...(screenOk(o.screen) ? o.screen : {}) }, maps: Array.isArray(o.maps) ? o.maps.filter((id) => PICS.get(id)).slice(0, MAX.maps) : [], key: o.key, used: o.used, nextId: o.nextId, dm: o.dm && { role: 'dm', id: 'dm', tok: o.dm, ws: null }, tvs: o.tvs.map((t) => ({ role: 'tv', id: null, tok: t, ws: null })), heroes: o.heroes.map(({ id, name, cls, color, tok: t }) => ({ role: 'hero', id, name, cls, color, tok: t, ws: null })) });
    if (isStr(o.mark, tok)) r.mark = o.mark; else r.unmarked = true;
    for (const p of r.people) tokens.set(p.tok, { room: r, p });
    if (Array.isArray(o.log)) r.log = o.log.filter((l) => l && Number.isSafeInteger(l.n) && Number.isFinite(l.at) && typeof l.x === 'string' && ['move', 'turn', 'say'].includes(l.k)).slice(-MAX.log);
    if (o.game) try { r.game = r.revive(o.game.state, o.game.heroes); r.good = { game: JSON.stringify(o.game.state), heroes: o.game.heroes }; } catch (e) {
      console.error(`Room ${r.code}: the saved game does not load, so it starts again with the same heroes (copy in ${file}.bad):`, e && e.message); r.game = null;
      try { fs.copyFileSync(path.join(DIR, file), path.join(DIR, file + '.bad')); } catch { /* only a copy */ }
    }
    return r;
  }
}

function loadAll() {
  let files = []; try { files = fs.readdirSync(DIR); } catch { return; } // nothing saved yet
  for (const f of files) {
    if (!/^\d{4}\.json$/.test(f)) continue;
    try { const r = Room.read(f); rooms.set(r.code, r); } catch (e) {
      console.error(`Skipped a damaged save, ${f}:`, e.message); try { fs.renameSync(path.join(DIR, f), path.join(DIR, f + '.bad')); } catch { /* still skipped */ }
    }
  }
  for (const r of rooms.values()) if (r.unmarked) { delete r.unmarked; for (const id of r.maps) if (!PICS.about(id).home) try { PICS.note(id, { home: r.mark }); } catch { /* then it counts as somebody else's */ } r.save(); } // from before maps were shared
  if (rooms.size) console.log(`${rooms.size} saved room${rooms.size > 1 ? 's' : ''}`);
}

// ---------------- safety ----------------
const socketIps = new Map(), wrongIps = new Map(), hostIps = new Map(); // address -> open sockets, address -> { n, at } twice. In memory only.
// Through the tunnel every visitor looks like this PC, so use the address Cloudflare gives. One home has a whole IPv6 /64, so that counts as one.
function addressOf(req) {
  const a = String(req.socket.remoteAddress || ''), cf = req.headers['cf-connecting-ip'], ip = (/^(::1$|(::ffff:)?127\.)/.test(a) && cf ? String(cf) : a).replace(/^::ffff:/i, '').slice(0, 60).toLowerCase();
  if (!ip.includes(':')) return ip;
  const [l, r] = ip.split('::'), head = l ? l.split(':') : [], tail = r ? r.split(':') : [];
  return [...head, ...Array(r === undefined ? 0 : Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).join(':');
}
const under = (r, max, ms) => { if (r.n && Date.now() - r.at > ms) r.n = 0; return r.n < max; };
const count = (r) => { if (!r.n) r.at = Date.now(); r.n++; };
const recOf = (map, ip) => { let r = map.get(ip); if (!r) map.set(ip, r = { n: 0, at: 0 }); return r; };
const mayGuess = (ws) => under(ws.wrong, MAX.wrong, MAX.wrongMs) && under(recOf(wrongIps, ws.ip), MAX.wrongIp, MAX.wrongIpMs);
const guessedWrong = (ws) => { count(ws.wrong); count(recOf(wrongIps, ws.ip)); };
// A bucket of messages that refills: true if this one may pass.
function allowed(ws) {
  const now = Date.now();
  ws.bucket = Math.min(MAX.burst, ws.bucket + (now - ws.bucketAt) / 1000 * MAX.perSec); ws.bucketAt = now;
  if (ws.bucket >= 1) { ws.bucket--; ws.slow = false; return true; }
  if (!ws.slow) { ws.slow = true; send(ws, { t: 'err', code: 'slow' }); }
  if (++ws.floods > MAX.floods) ws.terminate();
  return false;
}

// ---------------- messages ----------------
function host(ws, as, name) {
  if (as !== 'dm' && as !== 'tv') return 'bad';
  const made = recOf(hostIps, ws.ip); if (!under(made, MAX.hosts, MAX.wrongIpMs)) return 'slow';
  if (rooms.size >= MAX.rooms) { // rooms without heroes that nobody looks at go first
    const old = [...rooms.values()].filter((r) => !r.busy && !r.heroes.length).sort((a, b) => a.used - b.used)[0];
    if (!old) return 'full'; old.drop();
  }
  count(made);
  let code; do code = String(crypto.randomInt(1000, 10000)); while (rooms.has(code));
  const room = new Room(code); room.name = cleanName(name, MAX.title); rooms.set(code, room); room.start();
  return as === 'dm' ? room.takeDm(ws, true) : room.watch(ws);
}
function onMessage(ws, m) {
  if (m.t === 'hi') return send(ws, { t: 'hi' }); // net.js asks if the line is still alive
  const code = answer(ws, m); if (code) send(ws, { t: 'err', code });
}
function answer(ws, m) { // returns an error code or nothing
  if (ws.seat) {
    const { room, p } = ws.seat;
    if (m.t === 'leave') return void room.leave(p);
    if (m.t === 'act') return p.role === 'tv' || typeof m.a !== 'string' ? 'bad' : room.act(p.id, m); // a TV only looks
    if (m.t === 'name') { if (p.role !== 'dm' || typeof m.name !== 'string') return 'bad'; room.name = cleanName(m.name, MAX.title); return void room.changed(); }
    if (m.t === 'screen') { if (p.role === 'dm' && m.set && typeof m.set === 'object' && ['all', 'seen'].includes(m.set.at)) m.set = { ...m.set, at: room.middle(m.set.at) }; if (p.role !== 'dm' || !screenOk(m.set)) return 'bad'; room.screen = merged(room.screen, m.set); return void room.changed(); }
    if (m.t === 'map') return p.role !== 'dm' || typeof m.id !== 'string' ? 'bad' : room.map(m) || undefined;
    if (m.t === 'kick') { const h = p.role === 'dm' && room.heroes.find((x) => x.id === m.id); return h ? void room.leave(h) : 'bad'; }
    return 'bad';
  }
  if (m.t === 'host') return host(ws, m.as, m.name);
  if (m.t === 'games') { // the tokens this device kept: which of its games are still there, and who is in them
    if (!Array.isArray(m.toks) || m.toks.length > MAX.mine) return 'bad';
    return void send(ws, { t: 'games', list: m.toks.map((k) => { const s = typeof k === 'string' && tokens.get(k); return s ? s.room.brief(s.p) : { ok: false }; }) });
  }
  if (m.t === 'back') { const s = typeof m.tok === 'string' && tokens.get(m.tok); return s ? void s.room.back(s.p, ws) : 'room'; }
  if (!['watch', 'peek', 'join', 'dm'].includes(m.t)) return m.t === 'leave' ? undefined : 'bad';
  if (!mayGuess(ws)) return 'slow'; // even for a right code, so guessing on is useless
  if (m.t === 'dm' && m.key !== undefined) {
    const room = typeof m.key === 'string' && keys.get(m.key.trim().toUpperCase()); if (!room) { guessedWrong(ws); return 'key'; }
    return room.takeDm(ws, true);
  }
  const code = typeof m.code === 'string' || typeof m.code === 'number' ? String(m.code).trim().slice(0, 8) : '', room = rooms.get(code);
  if (!room) { guessedWrong(ws); return m.t === 'peek' ? void send(ws, { t: 'peek', code, ok: false, colors: [], cls: [] }) : 'room'; }
  if (m.t === 'peek') return void send(ws, { t: 'peek', code, ok: true, name: room.name, colors: room.heroes.map((h) => h.color), cls: room.heroes.map((h) => h.cls) });
  if (m.t === 'watch') return room.watch(ws);
  return m.t === 'join' ? room.join(ws, m) : room.takeDm(ws, false);
}

// ---------------- the socket ----------------
// lan(): this PC's address on the home network, like http://192.168.0.5:3700, or null.
// Returns { close() }: saves every room at once, then lets all pages go.
function attach(server, { lan } = {}) {
  if (lan) lanBase = lan;
  loadAll();
  const wss = new WebSocketServer({ server, maxPayload: MAX.bytes });
  wss.on('error', () => {}); // server.js handles the web server's errors
  wss.on('connection', (ws, req) => {
    ws.on('error', () => {}); // too-big or broken messages: ws closes the socket itself
    ws.ip = addressOf(req); ws.seat = null; ws.alive = true;
    const open = (socketIps.get(ws.ip) || 0) + 1; socketIps.set(ws.ip, open);
    ws.on('close', () => {
      const n = socketIps.get(ws.ip) - 1; if (n > 0) socketIps.set(ws.ip, n); else socketIps.delete(ws.ip);
      if (ws.seat) { const { room, p } = ws.seat; ws.seat = null; room.lost(p); }
    });
    if (open > MAX.sockets || wss.clients.size > MAX.total) return ws.close(1013, 'busy');
    Object.assign(ws, { bucket: MAX.burst, bucketAt: Date.now(), floods: 0, slow: false, wrong: { n: 0, at: 0 }, cf: !!req.headers['cf-connecting-ip'],
      home: /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(req.headers.host || '') });
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', (raw, binary) => {
      if (binary || !allowed(ws)) return;
      let m; try { m = JSON.parse(raw); } catch { return send(ws, { t: 'err', code: 'bad' }); }
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return send(ws, { t: 'err', code: 'bad' });
      try { onMessage(ws, m); } catch (e) { console.error('Message error:', e.stack); }
    });
  });
  const each = (fn) => { for (const r of [...rooms.values()]) try { fn(r); } catch (e) { console.error('Room error:', e.stack); } };
  const ticker = setInterval(() => { const now = Date.now(); each((r) => r.tick(now)); }, T.tick);
  // A sleeping phone does not answer the ping, and is counted as away by the next one.
  const pinger = setInterval(() => {
    const now = Date.now();
    for (const ws of wss.clients) { if (!ws.alive || ws.bufferedAmount > 1e6) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
    for (const map of [wrongIps, hostIps]) for (const [k, r] of map) if (now - r.at > MAX.wrongIpMs) map.delete(k);
    each((r) => {
      if (r.busy) { r.used = now; if (r.people.some((p) => p.ws && p.base !== publicUrl())) r.tell(); } // the tunnel came up: a new invite link
      else if (now - r.used > T.keep) r.drop();
    });
  }, T.ping);
  each((r) => { if (Date.now() - r.used > T.keep) r.drop(); });
  return { close() { clearInterval(ticker); clearInterval(pinger); each((r) => { if (r.timer || r.busy) r.write(); }); for (const ws of wss.clients) { ws.seat = null; ws.terminate(); } wss.close(); } };
}

// Whose DM key is in this request? Wrong ones count like wrong codes.
function dmRoom(req) { const ip = addressOf(req), k = String(req.headers['x-dm-key'] || ''); if (!under(recOf(wrongIps, ip), MAX.wrongIp, MAX.wrongIpMs)) return null; const r = keys.get(k); if (!r) count(recOf(wrongIps, ip)); return r || null; }
const web = (req, res, url) => PICS.http(req, res, url, dmRoom);

module.exports = { attach, web };
