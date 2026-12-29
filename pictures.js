'use strict';
// Maps made from the DM's own pictures. A picture and what the DM drew on it (grid, blackout, doors) are files in the data folder, never in the repo.
// Names are 32 random hex digits, so only somebody who was told one can open it. Uploads need the DM key of a room, in the x-dm-key header.
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const S = require('./public/shared.js');

const DIR = path.join(process.env.TC_DATA || path.join(__dirname, 'data'), 'maps');
const MAX = { image: 16e6, info: 600000, total: 1e9, side: 100, px: 20000, ...JSON.parse(process.env.TC_PICS || '{}') };
const HEX = /^[0-9a-f]{32}$/, IMG = /^[0-9a-f]{32}\.(jpg|png|webp)$/, TYPE = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const kindOf = (b) => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg' : b.length > 8 && b.toString('latin1', 1, 4) === 'PNG' && b[0] === 0x89 ? 'png' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null);
const newId = () => crypto.randomBytes(16).toString('hex');
const defs = new Map(); // id -> the map as the rules and the pages want it

function write(name, data) { fs.mkdirSync(DIR, { recursive: true }); const f = path.join(DIR, name); fs.writeFileSync(f + '.tmp', data); fs.renameSync(f + '.tmp', f); }
function used() { let n = 0; try { for (const f of fs.readdirSync(DIR)) n += fs.statSync(path.join(DIR, f)).size; } catch { /* none yet */ } return n; }

// From what the DM's page sends to a map, or null when something in it is wrong.
function build(o) {
  const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b, g = o && o.grid;
  if (!o || typeof o !== 'object' || !IMG.test(o.img) || !num(o.iw, 50, MAX.px) || !num(o.ih, 50, MAX.px) || !g || !num(g.s, 4, MAX.px) || !num(g.x, -g.s, 0) || !num(g.y, -g.s, 0)) return null;
  const w = Math.ceil((o.iw - g.x) / g.s - 0.01), h = Math.ceil((o.ih - g.y) / g.s - 0.01); if (w < 3 || h < 3 || w > MAX.side || h > MAX.side) return null;
  if (!Array.isArray(o.mask) || o.mask.length !== h * 4 || !o.mask.every((r) => typeof r === 'string' && r.length === w && /^[0-9a-f]*$/.test(r))) return null;
  const spot = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger) && p[0] >= 0 && p[1] >= 0 && p[0] < w && p[1] < h;
  const marks = {}; if (o.marks != null) { if (typeof o.marks !== 'object' || Object.keys(o.marks).length > 2000) return null; for (const [k, v] of Object.entries(o.marks)) { if (!/^\d+,\d+$/.test(k) || !spot(k.split(',').map(Number)) || !['+', '~'].includes(v)) return null; marks[k] = v; } }
  if (o.start != null && !spot(o.start)) return null;
  const name = typeof o.name === 'string' ? [...o.name.replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim()].slice(0, 40).join('').trim() : ''; if (!name) return null;
  const q = o.turn == null ? 0 : o.turn; if (![0, 1, 2, 3].includes(q)) return null; // the file keeps everything as it lies on the picture; the game and the pages get it turned
  const at = (p) => S.spin(p[0], p[1], w, h, q), mask = S.spinMask(o.mask, q), turned = Object.fromEntries(Object.entries(marks).map(([k, v]) => [at(k.split(',').map(Number)).join(), v])), start = o.start ? at(o.start) : null, [W, H] = q % 2 ? [h, w] : [w, h];
  const tiles = S.picTiles(mask, W, H, turned);
  return { name, w: W, h: H, theme: 'picture', tiles, floor: tiles.join('').replace(/[^.~]/g, '').length, spawns: S.picSpawns(tiles, start), monsters: [], props: [], pic: { img: o.img, iw: o.iw, ih: o.ih, x: g.x, y: g.y, s: g.s, lines: o.lines !== false, mask, marks: turned, start, ...(q ? { turn: q } : {}) } };
}
const finish = (id, rev, m) => ({ id, rev, key: `p${id}-${rev}`, ...m });

function get(id) {
  if (!HEX.test(String(id))) return null; if (defs.has(id)) return defs.get(id);
  try { const o = JSON.parse(fs.readFileSync(path.join(DIR, id + '.json'), 'utf8')), m = build(o); if (!m || !Number.isInteger(o.rev)) return null; const d = finish(id, o.rev, m); defs.set(id, d); return d; } catch { return null; }
}
function save(o) { // returns the map, or an error word
  const m = build(o); if (!m) return 'bad'; if (!fs.existsSync(path.join(DIR, o.img))) return 'picture';
  const old = o.id ? get(o.id) : null; if (o.id && !old) return 'bad'; const id = old ? old.id : newId(), rev = old ? old.rev + 1 : 1, p = m.pic;
  write(id + '.json', JSON.stringify({ rev, name: m.name, img: p.img, iw: p.iw, ih: p.ih, grid: { x: p.x, y: p.y, s: p.s }, lines: p.lines, mask: o.mask, marks: o.marks || {}, start: o.start || null, turn: p.turn || 0 }));
  const d = finish(id, rev, m); defs.set(id, d); return d;
}

const body = (req, max) => new Promise((ok, no) => {
  if (+req.headers['content-length'] > max) return no(new Error('size')); const l = []; let n = 0;
  req.on('data', (d) => { n += d.length; if (n > max) { no(new Error('size')); req.destroy(); } else l.push(d); }); req.on('end', () => ok(Buffer.concat(l))); req.on('error', no); req.on('aborted', () => no(new Error('gone')));
});
const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };

// The web part. door(req): the room whose DM key this is, or null. True when the address was one of ours.
function http(req, res, url, door) {
  let m;
  if (req.method === 'GET' && (m = /^\/mapimg\/([^/]+)$/.exec(url)) && IMG.test(m[1])) {
    fs.readFile(path.join(DIR, m[1]), (err, data) => { if (err) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'content-type': TYPE[m[1].split('.')[1]], 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' }); res.end(data); }); return true;
  }
  if (req.method === 'GET' && (m = /^\/mapdata\/p([0-9a-f]{32})-\d+$/.exec(url))) { const d = get(m[1]); json(res, d ? 200 : 404, d || {}); return true; } // always the newest one
  if (url !== '/mapimg' && url !== '/mapdata') return false;
  if (req.method !== 'POST') { json(res, 405, {}); return true; }
  const room = door(req); if (!room) { json(res, 403, { error: 'key' }); req.resume(); return true; }
  (async () => {
    if (url === '/mapimg') {
      const b = await body(req, MAX.image), kind = kindOf(b); if (!kind) return json(res, 400, { error: 'picture' }); if (used() + b.length > MAX.total) return json(res, 507, { error: 'full' });
      const img = `${newId()}.${kind}`; write(img, b); return json(res, 200, { img });
    }
    const o = JSON.parse(await body(req, MAX.info)); if (o.id && !room.maps.includes(o.id)) return json(res, 403, { error: 'key' }); if (!o.id && !room.mayAdd()) return json(res, 400, { error: 'many' });
    const was = o.id ? get(o.id) : null, d = save(o); if (typeof d === 'string') return json(res, 400, { error: d }); room.mapSaved(d.id, was); return json(res, 200, { id: d.id, key: d.key, floor: d.floor });
  })().catch((e) => { if (!res.headersSent && !res.destroyed) json(res, e.message === 'size' ? 413 : 400, { error: e.message === 'size' ? 'size' : 'bad' }); });
  return true;
}

module.exports = { get, http, HEX };
