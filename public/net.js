// The line to the server. It reconnects by itself and keeps this device's secret token, one per role.
//
// NET.connect({ role: 'hero'|'dm'|'tv', code, on })   Call it once when the page opens. `code` (optional, from ?code=): a seat in another room is not used.
//   on.open({ seated })  The line is ready. seated true: this device got its old seat back (`you` came just before, `room` and `s` follow).
//                        seated false: show the first screen, then send host, watch, peek, join or dm.
//   on.lost()            The line dropped. NET keeps trying; open() comes when it is back. Show "Reconnecting".
//   on.you(m) on.room(m) on.s(m) on.peek(m)   The whole message, see docs/PROTOCOL.md.
//   on.ev(ev)            The event itself.
//   on.err(code)         'room' 'full' 'key' 'taken' 'name' 'slow', or an action's code.
//   on.bye({ other })    This seat is gone: back to the first screen. other true: the game was opened in another tab here; NET.connect() again takes it back.
// NET.send(o)   False when the line is down (nothing is kept for later).
// NET.leave()   Give up the seat for good (a hero is removed from the game).   NET.forget()   Stop using the seat here; it stays in games().
// NET.games(fn)   This device's games as hero or DM, last played first: fn([{ code, name, role, hero, cls, color, heroes, here, dm, battle }]). They open at ./?code= or ./dm?code=
// NET.awake()   Keep the screen on, where the browser allows it.
(function () {
  'use strict';
  const HEARD = 10000, ANSWER = 5000;
  let ws = null, opts = null, on = {}, seat = null, seated = false, trying = false, ready = false, told = false, parked = false;
  let tries = 0, retryT = 0, openT = 0, askT = 0, heard = 0, hidAt = 0, wantAwake = false, lock = null;

  const call = (name, ...a) => { if (on[name]) on[name](...a); };
  const key = () => 'tc.seat.' + opts.role;
  function load() { try { const s = JSON.parse(localStorage.getItem(key())); return s && typeof s.tok === 'string' ? s : null; } catch { return null; } }
  function keep(s) { seat = s; try { if (s) localStorage.setItem(key(), JSON.stringify(s)); else localStorage.removeItem(key()); } catch { /* private mode: remembered until the page closes */ } }

  // Every seat this device has, not only the last one, so more than one game can go on.
  const LIST = 'tc.games', MOST = 12; let asked = [], tell = null;
  function games() { try { const l = JSON.parse(localStorage.getItem(LIST)); return Array.isArray(l) ? l.filter((g) => g && typeof g.tok === 'string' && typeof g.code === 'string' && (g.role === 'hero' || g.role === 'dm')) : []; } catch { return []; } }
  function put(l) { try { if (l.length) localStorage.setItem(LIST, JSON.stringify(l.slice(0, MOST))); else localStorage.removeItem(LIST); } catch { /* private mode */ } }
  function note(role, tok, code) { if (role !== 'tv') put([{ role, tok, code }, ...games().filter((g) => g.tok !== tok && !(g.role === role && g.code === code))]); }
  function lose() { if (seat) put(games().filter((g) => g.tok !== seat.tok)); keep(null); } // the seat is gone for good
  // Seats from before there was a list.
  for (const role of ['dm', 'hero']) try { const s = JSON.parse(localStorage.getItem('tc.seat.' + role)); if (s && typeof s.tok === 'string' && !games().some((g) => g.tok === s.tok)) note(role, s.tok, String(s.code)); } catch { /* nothing kept */ }
  function askGames(fn) { tell = fn; asked = games(); if (!asked.length) return fn([]); if (!seated) send({ t: 'games', toks: asked.map((g) => g.tok) }); }

  function connect(o) {
    if (o) { opts = o; on = o.on || {}; seat = load(); if (seat && o.code && String(o.code) !== seat.code) seat = null; if (!seat && o.code) seat = games().find((g) => g.role === o.role && g.code === String(o.code)) || null; seated = false; }
    if (opts) { parked = false; tries = 0; dial(); }
  }
  function drop() { clearTimeout(retryT); clearTimeout(openT); clearTimeout(askT); askT = 0; ready = false; line = null; const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { /* already gone */ } } }
  function dial() {
    drop();
    const w = ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    openT = setTimeout(() => lost(), 8000); // also covers a server that never answers our token
    w.onopen = () => { heard = Date.now(); if (seat) { trying = true; raw({ t: 'back', tok: seat.tok }); } else up(false); };
    w.onmessage = (e) => { if (w === ws) hear(e.data); };
    w.onclose = (e) => { if (w === ws) lost(e.code); };
    w.onerror = () => { if (w === ws) lost(); };
  }
  function up(yes) { clearTimeout(openT); trying = false; ready = true; told = false; tries = 0; call('open', { seated: yes }); }
  function lost(code) {
    drop(); trying = false;
    if (code === 4000) { parked = true; return call('bye', { other: true }); } // opened again on this device
    retryT = setTimeout(dial, ([300, 800, 1500, 2500][tries++] || 3000) + Math.random() * 300);
    if (!told) { told = true; call('lost'); }
  }
  // A map made from a picture is fetched once, before the state that needs it is passed on. Everything after it waits in line.
  let line = null;
  function fetchMap(k, w, n = 0) {
    fetch('mapdata/' + k).then((r) => (r.ok ? r.json() : r.status === 404 ? null : Promise.reject(new Error('later')))).then((d) => { if (w !== ws) return; MAPS[k] = d; const l = line; line = null; for (const x of l) hear(x); }) // null: it is gone, the page says so
      .catch(() => { if (w === ws) setTimeout(() => { if (w === ws) fetchMap(k, w, n + 1); }, Math.min(5000, 500 * (n + 1))); });
  }
  function hear(data) {
    heard = Date.now(); clearTimeout(askT); askT = 0;
    let m; try { m = JSON.parse(data); } catch { return; }
    if (line) { if (m.t !== 'hi') line.push(data); return; }
    if (m.t === 's' && /^p[0-9a-f]{32}-\d+$/.test(m.map) && typeof MAPS !== 'undefined' && !(m.map in MAPS)) { line = [data]; return fetchMap(m.map, ws); }
    if (m.t === 'hi') return;
    if (m.t === 'you') { keep({ tok: m.tok, code: m.code }); note(m.role, m.tok, m.code); seated = true; call('you', m); if (trying) up(true); return; }
    if (trying && m.t === 'err') { const had = seated; lose(); seated = false; if (had) call('bye', { other: false }); return up(false); } // the room or our seat is gone
    if (m.t === 'games') { if (tell && m.list.length === asked.length) tell(m.list.filter((g) => g.ok)); return; }
    if (m.t === 'bye') { lose(); seated = false; return call('bye', { other: false }); }
    if (m.t === 'ev') return call('ev', m.ev);
    if (m.t === 'err') return call('err', m.code);
    if (m.t === 'room' || m.t === 's' || m.t === 'peek' || m.t === 'log') call(m.t, m);
  }
  function raw(o) { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(o)); return true; }
  const send = (o) => ready && raw(o);
  function leave() { const told = send({ t: 'leave' }); lose(); if (!told) { const had = seated; seated = false; if (had) call('bye', { other: false }); } }
  function forget() { keep(null); seated = false; if (opts) connect(); }

  // A phone that slept often has a dead line that still looks open.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hidAt = Date.now(); return; }
    if (wantAwake) awake();
    if (opts && !parked && (!ready || Date.now() - hidAt > 8000)) { tries = 0; dial(); }
  });
  // Going to another page: hang up at once, so nobody counts as here who is not. The browser may bring this page back as it was.
  addEventListener('pagehide', () => { if (opts && !parked) drop(); });
  addEventListener('pageshow', (e) => { if (e.persisted && opts && !parked) { tries = 0; dial(); } });
  addEventListener('online', () => { if (opts && !parked && !ready) { tries = 0; dial(); } });
  setInterval(() => { if (ready && !askT && !document.hidden && Date.now() - heard > HEARD && raw({ t: 'hi' })) askT = setTimeout(() => lost(), ANSWER); }, 1000);

  async function awake() { wantAwake = true; try { if (navigator.wakeLock && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch { /* not allowed here, or the battery is low */ } }

  window.NET = { connect, send, leave, forget, awake, games: askGames, count: () => games().length, has: (code) => games().some((g) => g.role === 'hero' && g.code === String(code)) };
})();
