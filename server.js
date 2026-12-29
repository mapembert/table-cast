'use strict';
// Table Cast web server: the pages, the /test review page with the roadmap it draws, saving your picks and notes, and the rooms (rooms.js).
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path'), os = require('os');
const ROOMS = require('./rooms.js');

const PORT = +process.env.PORT || 3700;
const PUB = path.join(__dirname, 'public'), DATA = process.env.TC_DATA || path.join(__dirname, 'data');
const REVIEW = path.join(DATA, 'review.json'), ROADMAP = path.join(__dirname, 'docs', 'ROADMAP.md'), PLAYTESTS = path.join(__dirname, 'docs', 'PLAYTESTS.md');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const PAGES = { '/test': 'test.html', '/tv': 'tv.html', '/dm': 'dm.html' };
const home = () => (fs.existsSync(path.join(PUB, 'index.html')) ? 'index.html' : 'test.html'); // the test page until there is a game
const pageOf = (url) => (url === '/' ? home() : PAGES[url.replace(/\/$/, '')] || url);

// Real network cards first; the made-up ones (WSL, virtual machines, VPN) last.
const lanIPs = () => Object.entries(os.networkInterfaces()).flatMap(([name, list]) => (list || []).filter((a) => a.family === 'IPv4' && !a.internal)
  .map((a) => ({ ip: a.address, far: /vEthernet|WSL|Virtual|VMware|Docker|Tailscale|VPN/i.test(name) || a.address.startsWith('169.254.') }))).sort((a, b) => a.far - b.far).map((a) => a.ip);

const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
// Cloudflare tells browsers to keep scripts and styles for hours, whatever we say. So a page asks for them with a stamp of what is in them: dm.js?v=1a2b3c4d. A new version is a new address.
const stamps = new Map(); // file -> { at, v }
function stamp(name) {
  try { const f = path.join(PUB, name), { mtimeMs: at, size } = fs.statSync(f), had = stamps.get(name); if (had && had.at === at && had.size === size) return had.v;
    const v = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 10); stamps.set(name, { at, size, v }); return v; } catch { return ''; }
}
const stamped = (html) => html.replace(/((?:src|href)=")(\/?)([\w-]+\.(?:js|css))"/g, (all, a, root, name) => { const v = stamp(name); return v ? `${a}${root}${name}?v=${v}"` : all; });
// { picks: { classes: 'Fighter,Rogue' }, notes: { Art: '...' } }. Short plain strings only.
const tidy = (o, max) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).slice(0, 40).map(([k, v]) => [String(k).slice(0, 40), String(v).slice(0, max)]));

// When each file of the site was last changed: { 'sprites.js': 1766... }
function changes() {
  const o = {}, add = (name, file) => { try { o[name] = Math.round(fs.statSync(file).mtimeMs); } catch { /* being replaced right now */ } };
  add('ROADMAP.md', ROADMAP); add('PLAYTESTS.md', PLAYTESTS); for (const f of fs.readdirSync(PUB)) add(f, path.join(PUB, f)); return o;
}

function review(req, res) {
  if (req.method === 'GET') { let r = {}; try { r = JSON.parse(fs.readFileSync(REVIEW, 'utf8')); } catch { /* nothing saved yet */ } return json(res, 200, r); }
  if (req.method !== 'POST') return json(res, 405, {});
  let body = '';
  req.setEncoding('utf8');
  req.on('data', (d) => { body += d; if (body.length > 50000) req.destroy(); });
  req.on('end', () => {
    try {
      const m = JSON.parse(body); fs.mkdirSync(DATA, { recursive: true });
      fs.writeFileSync(REVIEW + '.tmp', JSON.stringify({ at: new Date().toISOString(), picks: tidy(m.picks, 200), notes: tidy(m.notes, 2000) }, null, 2));
      fs.renameSync(REVIEW + '.tmp', REVIEW); // a hard stop can never leave half a file
      json(res, 200, { ok: true });
    } catch { json(res, 400, { ok: false }); }
  });
}

const server = http.createServer((req, res) => {
  let url; try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (url.includes('\0')) { res.writeHead(400); return res.end(); }
  if (url === '/review') return req.headers['cf-connecting-ip'] ? json(res, 403, {}) : review(req, res); // this house only, never the public link
  if (url === '/changes') return req.headers['cf-connecting-ip'] ? json(res, 403, {}) : json(res, 200, changes()); // the test page flashes what changed
  if (ROOMS.web(req, res, url)) return; // maps from pictures
  const file = url === '/roadmap.md' ? ROADMAP : url === '/playtests.md' ? PLAYTESTS : path.join(PUB, pageOf(url));
  if (file !== ROADMAP && file !== PLAYTESTS && !file.startsWith(PUB + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'text/plain; charset=utf-8', 'cache-control': 'no-cache' }); res.end(path.extname(file) === '.html' ? stamped(data.toString('utf8')) : data);
  });
});
const live = ROOMS.attach(server, { lan: () => { const ip = lanIPs()[0]; return ip ? `http://${ip}:${PORT}` : null; } });
server.on('error', (e) => { console.error(`Table Cast cannot start on port ${PORT}: ${e.message}`); process.exit(1); });
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Table Cast on http://localhost:${PORT} (test page: /test), data in ${DATA}`);
  for (const ip of lanIPs()) console.log(`  On this network: http://${ip}:${PORT}`);
});

// The host may stop the game at any time (see GAME-HOSTING.md on the home server). Rooms are saved before anything else.
let closing = false;
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {
  if (closing) return; closing = true;
  live.close(); server.close(() => process.exit(0)); server.closeAllConnections(); setTimeout(() => process.exit(0), 3000).unref();
});
