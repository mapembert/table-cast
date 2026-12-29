// The TV page: start a game with a QR code for everybody, or type a code and watch. It never plays, and it shows only what the whole table may know.
// /tv#demo is for the test page: no server, TV.hear(type, message) plays the server's part.
(function () {
  'use strict';
  const DEMO = location.hash === '#demo', $ = (s, e) => (e || document).querySelector(s), now = () => performance.now();
  const make = (cls, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html || ''; return e; }; // names never go in here, only through setText
  const setText = (e, t) => { if (e && e.textContent !== String(t)) e.textContent = t; };
  const hexOf = (c) => (S.COLORS[c] ? S.COLORS[c].hex : '#e0533d'), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let view = '', el = null, board = null, room = null, st = null, code = '', begun = false, show = null, timers = [], leaving = false; // show: what somebody chose with the remote, 'lobby' or 'game'
  const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };

  // ---- sound: nothing before the first key or tap, browsers do not allow it ----
  let awake = false, sound = true, music = true;
  const snd = (name, ...a) => { try { if (typeof SOUND !== 'undefined' && SOUND[name]) SOUND[name](...a); } catch (e) { console.error(e); } };
  const play = (name, ms) => { if (!sound || !awake) return; if (ms) later(() => { if (sound) snd('play', name); }, ms); else snd('play', name); };
  const tune = () => { if (awake) snd('music', music && view === 'game' && st ? (st.phase === 'battle' ? 'battle' : 'explore') : null); };
  function unlock() { if (awake) return; awake = true; document.body.classList.add('awake'); snd('unlock'); tune(); if (!DEMO) NET.awake(); }

  const HOUSE = '<svg class="home" viewBox="0 0 24 24" style="width:1.2em;height:1.2em;vertical-align:-.22em;margin-right:.35em;pointer-events:none" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5M6 9.5V20h12V9.5M10 20v-6h4v6"/></svg>', goHome = () => { if (!DEMO) location.href = './?home'; }; // /tv comes back to this game; the home page's button (/tv?pick) asks first
  const bar = make('bar', '<button data-b="show"></button><button data-b="sound"></button><button data-b="music"></button><button data-b="stop">Change game</button><button data-b="home">' + HOUSE + 'Home</button>');
  const drawBar = () => { setText(bar.children[0], view === 'game' ? 'Show the code' : 'Show the map'); bar.children[0].hidden = !st; setText(bar.children[1], sound ? 'Sound is on' : 'Sound is off'); setText(bar.children[2], music ? 'Music is on' : 'Music is off'); };
  bar.onclick = (e) => {
    const k = e.target.dataset.b; if (!k) return;
    if (k === 'home') return goHome(); if (k === 'show') { show = view === 'game' ? 'lobby' : 'game'; screens(); } else if (k === 'sound') { sound = !sound; play('tap'); } else if (k === 'music') { music = !music; tune(); } else if (k === 'stop') { if (DEMO) begin(); else { leaving = true; NET.leave(); } }
    drawBar();
  };
  document.body.append(bar, make('hint', 'Press OK for sound'), make('lost', 'Reconnecting'));
  $('.lost').setAttribute('role', 'status');
  // The buttons go away by themselves, so only the game is on the screen. The first key only brings them back.
  let restT = 0; const resting = () => document.body.classList.contains('rest');
  const wake = () => { document.body.classList.remove('rest'); clearTimeout(restT); restT = setTimeout(() => { if (seated()) { document.body.classList.add('rest'); if (bar.contains(document.activeElement)) document.activeElement.blur(); } }, 5000); };
  addEventListener('pointermove', wake); addEventListener('pointerdown', () => { unlock(); wake(); });
  const seated = () => view === 'lobby' || view === 'game' || view === 'wait';

  // ---- a remote control: arrows walk over the buttons, OK presses, number buttons work too ----
  const buttons = () => [...document.querySelectorAll('button')].filter((b) => b.offsetWidth && !b.disabled);
  const first = () => { const b = $('[data-first]') || buttons()[0]; if (b) b.focus({ preventScroll: true }); };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return; if (e.key !== 'Escape' && e.key !== 'Tab') unlock();
    const slept = resting(); wake();
    if ((view === 'pad' || view === 'begin') && /^\d$/.test(e.key)) { if (view === 'begin') pad(); return el.press(+e.key); }
    if (view === 'pad' && (e.key === 'Backspace' || e.key === 'Delete')) { e.preventDefault(); return el.press('Erase'); }
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!way && e.key !== 'Enter') return;
    const list = buttons(), on = document.activeElement; if (slept || !list.includes(on)) { e.preventDefault(); return first(); } if (!way) return;
    e.preventDefault(); const mid = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = mid(on); let best = null, least = Infinity;
    for (const b of list) { const [bx, by] = mid(b), ahead = (bx - x) * way[0] + (by - y) * way[1], off = Math.abs((bx - x) * way[1]) + Math.abs((by - y) * way[0]); if (ahead > 8 && ahead + off * 2 < least) { least = ahead + off * 2; best = b; } }
    if (best) best.focus({ preventScroll: true });
  });

  // ---- screens ----
  function screen(name, html) {
    timers.forEach(clearTimeout); timers = []; if (board) board.destroy(); board = null; card = null; cards = []; if (el) el.remove();
    view = name; document.body.dataset.view = name; el = make('screen ' + name, html); document.body.append(el); drawBar(); tune(); wake(); return el;
  }
  // A face for a hero or a monster, in a ring of the player's color. A letter until there is art.
  function face(box, kind, color, name) {
    const key = kind + color; if (box.dataset.k === key) return; box.dataset.k = key; box.textContent = ''; box.style.setProperty('--c', hexOf(color)); let c = null;
    try { if (typeof ART !== 'undefined' && ART.portrait) c = ART.portrait(kind, 160, color); } catch (e) { console.error(e); }
    if (c && c.nodeType) { c.setAttribute('aria-hidden', 'true'); box.append(c); } else box.append(Object.assign(document.createElement('i'), { textContent: String(name || kind)[0].toUpperCase() }));
  }
  function party(box) { for (const [k, c] of Object.entries(S.CLASSES)) { const f = make('face'); face(f, k, Object.keys(S.CLASSES).indexOf(k), c.name); box.append(f); } }

  // The game this TV showed last: one press goes back to it, but coming from the home page the choice is always there.
  const LAST = 'tc.tv.last', last = (v) => { if (DEMO) return ''; try { if (v !== undefined) { if (v) localStorage.setItem(LAST, v); else localStorage.removeItem(LAST); } const c = localStorage.getItem(LAST) || ''; return /^\d{4}$/.test(c) ? c : ''; } catch { return ''; } };
  function begin(msg) {
    st = room = null; code = ''; begun = false; show = null; if (!DEMO) history.replaceState(null, '', location.pathname);
    const old = last(); screen('begin', `<div class="row faces"></div><h1>Table Cast</h1><p class="note" role="status"></p>${old ? `<button data-first data-last>Keep showing game ${old}</button><button data-code>Show another game</button><button data-host>Start a new game</button>` : '<button data-first data-host>Start a new game</button><button data-code>Show a game that is on</button>'}<button data-home>${HOUSE}Home</button>`);
    el.classList.toggle('full', !!old);
    if (old) $('[data-last]', el).onclick = () => { play('tap'); ask({ t: 'watch', code: old }); };
    party($('.faces', el)); setText($('.note', el), msg || 'The map goes on this TV. Everyone plays on a phone or tablet.');
    $('[data-host]', el).onclick = () => { play('tap'); ask({ t: 'host', as: 'tv' }); }; $('[data-code]', el).onclick = () => { play('tap'); pad(); }; $('[data-home]', el).onclick = goHome; first();
  }
  function pad(msg) {
    let typed = ''; screen('pad', `<h1>Watch a game</h1><p class="note" role="status"></p><div class="code">${'<b></b>'.repeat(4)}</div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'Back', 0, 'Erase'].map((k) => `<button data-k="${k}"${k === 5 ? ' data-first' : ''}>${k}</button>`).join('')}</div>`);
    setText($('.note', el), msg || 'Type the 4 numbers of the game'); const boxes = el.querySelectorAll('.code b');
    el.press = (k) => { if (k === 'Back') return begin(); if (k === 'Erase') typed = typed.slice(0, -1); else if (typed.length < 4) typed += k; play('tap'); boxes.forEach((b, i) => setText(b, typed[i] || '')); if (typed.length === 4) ask({ t: 'watch', code: typed }); };
    el.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) el.press(b.dataset.k); }; first();
  }
  const wait = (text) => { screen('wait', '<h1></h1>'); setText($('h1', el), text); };

  // The host's address, for people who type. base is null on the public site.
  const address = () => ((room && room.base) || location.origin), plain = () => address().replace(/^https?:\/\//, '');
  function lobby() {
    if (view !== 'lobby') screen('lobby', `<div class="join"><div class="scan"></div><div class="how"><h1>Join the game</h1><p class="big">Point your phone's camera at the square</p><p class="where">or open <b></b> and type</p><div class="code"></div></div><div class="master"><div class="scan"></div><div class="how"><h1>Run the game</h1><p class="big">One person scans this to be the dungeon master</p><p class="where">or open <b></b> and type <b></b></p></div></div></div><div class="row heroes"></div><p class="dm" role="status"></p><p class="credit"></p>`);
    const master = $('.master', el); master.hidden = !!room.dm; $('.join', el).classList.toggle('two', !room.dm); // the DM's square goes away once somebody has the seat; it never holds the private key
    square(el, `${address()}/?code=${room.code}`); square(master, `${address()}/dm?code=${room.code}`); const [at, digit] = master.querySelectorAll('.where b'); setText(at, plain() + '/dm'); setText(digit, room.code);
    function square(box, link) { const scan = $('.scan', box); if (scan.dataset.link === link) return; scan.dataset.link = link; let svg = ''; try { svg = QR.svg(link); } catch (e) { console.error(e); } scan.innerHTML = svg; scan.hidden = $('.big', box).hidden = !svg; }
    setText($('.how h1', el), room.name ? `Join ${room.name}` : 'Join the game'); setText($('.where b', el), plain()); const digits = $('.code', el); if (digits.textContent !== String(room.code)) digits.innerHTML = [...String(room.code)].map((c) => `<b>${+c}</b>`).join('');
    const box = $('.heroes', el), list = room.heroes || []; box.style.setProperty('--n', Math.max(4, list.length)); box.classList.toggle('many', list.length > 4); while (box.children.length > Math.max(list.length, 1)) box.lastChild.remove();
    if (!list.length) { if (!box.querySelector('.none')) { box.innerHTML = '<p class="none">Who is first? Up to 6 heroes can join.</p>'; } }
    else { const none = $('.none', box); if (none) none.remove(); list.forEach((h, i) => { let c = box.children[i]; if (!c) { c = make('hero', '<div class="face"></div><div><b></b><span></span></div>'); box.append(c); } c.style.setProperty('--c', hexOf(h.color)); c.classList.toggle('off', !!h.away); face(c.firstChild, h.cls, h.color, h.name); setText($('b', c), h.name); setText($('span', c), h.away ? 'Away' : (S.CLASSES[h.cls] || {}).name || ''); }); }
    setText($('.dm', el), !room.dm ? 'Waiting for a dungeon master' : room.dmAway ? 'The dungeon master is away' : list.length ? 'The dungeon master is here. The map opens when a hero moves.' : 'The dungeon master is here');
    setText($('.credit', el), S.CREDIT);
  }

  // ---- the game ----
  const tok = (id) => (st && st.tokens.find((t) => t.id === id)) || null, nameOf = (id) => { const t = tok(id); return t ? t.name : ''; };
  // Real inches: this TV remembers how many of its own pixels make one. The DM measures a shape with a ruler (TV Control).
  const ppi = () => { try { const v = +localStorage.getItem('tc.ppi'); return v > 5 && v < 2000 ? v : 0; } catch { return ppi.v || 0; } };
  let rulerN = 0;
  function measure(m) {
    let box = $('.ruler'); if (!m) { if (box) box.remove(); rulerN = 0; return; } const px = Math.floor(Math.min(innerWidth, innerHeight) * 0.86 / m.n);
    if (m.inches) { ppi.v = px * m.n / m.inches * (devicePixelRatio || 1); try { localStorage.setItem('tc.ppi', ppi.v); } catch { /* until this page closes */ } return; }
    if (box && rulerN === m.n) return; if (box) box.remove(); rulerN = m.n; box = make('ruler', `<div style="width:${px * m.n}px;height:${px * m.n}px;background-size:${px}px ${px}px"></div><p>Measure one side: the edge of the yellow shape</p>`); document.body.append(box);
  }
  let toldScale = false;
  function game() {
    if (view !== 'game') {
      screen('game', '<main><header><div class="face"></div><div class="who"><h1></h1><p></p></div></header><div class="map"><canvas></canvas><div class="splash"></div><p class="feed" role="status"></p></div></main><aside><h2><span></span><b></b></h2><div class="list"></div><p class="more"></p><p class="at"></p></aside>');
      if (typeof BOARD !== 'undefined') try { board = BOARD.create($('canvas', el), { mode: 'tv' }); } catch (e) { console.error(e); }
    }
    const { party: people, title, look, fog } = { party: true, title: true, look: 'heroes', fog: true, ...(room && room.screen) }, { scale, at, turn, ring, words, flat, spin } = (room && room.screen) || {}, inch = ppi() / (devicePixelRatio || 1); el.classList.toggle('noparty', !people); el.classList.toggle('notitle', !title); // the DM chooses
    if (board) { board.show({ look, fog, ring: (ring ?? 40) / 100, words: words !== false, flat: flat ?? !!scale, spin: spin ?? 1, turn: turn || 0, ...(scale && inch ? { scale: scale * inch, at } : {}) }); board.state(st); } head(); list();
  }
  function head() {
    const fight = st.phase === 'battle', t = fight ? tok(st.turn) : null, n = fight ? tok(st.next) : null, need = (st.need || []).map(nameOf).filter(Boolean), h = $('header', el), f = $('.face', h), map = typeof MAPS !== 'undefined' && MAPS[st.map];
    f.hidden = !t; if (t) face(f, t.kind, t.side === 'hero' ? t.color : null, t.name); h.classList.toggle('foe', !!t && t.side !== 'hero'); h.classList.toggle('now', !!t);
    const up = st.tokens.filter((t) => t.side === 'hero' && !t.down), all = !fight && st.mode === 'together', still = !fight && st.mode === 'freeze', title = all || (!fight && st.mode === 'steps') ? 'What do you do?' : !fight ? 'Exploring' : t ? (/s$/i.test(t.name) ? `${t.name}' turn` : `${t.name}'s turn`) : need.length ? 'Roll initiative!' : 'Battle';
    if ($('h1', h).textContent !== title) { setText($('h1', h), title); if (!calm() && h.animate) h.animate([{ transform: 'scale(.97)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], 350); }
    setText($('p', h), all ? `${up.filter((t) => t.intent && t.intent.ready).length} of ${up.length} ready` : still ? 'Nobody moves right now' : !fight ? (map ? map.name : '') : need.length ? `Waiting for ${need.length > 2 ? `${need.length} players` : need.join(' and ')}` : n && n !== t ? `Next: ${n.name}` : '');
  }
  // A death save counts on the list only when its die has stopped.
  const pipsOf = new Map();
  function pips(t) { const v = t.saves || {}, w = '♥'.repeat(v.ok || 0) + '✗'.repeat(v.bad || 0), p = pipsOf.get(t.id); if (!w || !p) { pipsOf.set(t.id, { w }); return w; } if (p.w === w || p.next === w) return p.w; p.next = w; later(() => { pipsOf.set(t.id, { w }); if (view === 'game') list(); }, 1300); return p.w; }
  const WOUND = ['', 'Hurt', 'Badly hurt', 'Down'];
  function list() {
    const fight = st.phase === 'battle', heroes = st.tokens.filter((t) => t.side === 'hero' && !t.hidden), away = new Set(((room && room.heroes) || []).filter((h) => h.away).map((h) => h.id)); let rows = heroes, more = 0;
    if (fight) { // turn order, then whoever still has to roll. A monster that is out of the fight goes away. The heroes always stay.
      rows = (st.order || []).map((o) => tok(o.id)).filter((t) => t && !t.hidden && (t.side === 'hero' || !t.down)); for (const h of heroes) if (!rows.includes(h)) rows.push(h);
      const at = Math.max(0, rows.findIndex((t) => t.id === st.turn)), far = rows.map((t, i) => [(i - at + rows.length) % rows.length, t]).filter(([, t]) => t.side !== 'hero').sort((a, b) => b[0] - a[0]);
      while (rows.length > 11 && far.length) { const [, t] = far.shift(); rows = rows.filter((x) => x !== t); more++; }
    }
    setText($('aside h2 span', el), fight ? 'Turn order' : 'The party'); setText($('aside h2 b', el), fight && st.round ? `Round ${st.round}` : '');
    const box = $('.list', el); box.style.setProperty('--h', Math.min(fight ? 6 : 7.5, 44.5 / Math.max(1, rows.length) - 0.6).toFixed(2));
    while (box.children.length > rows.length) box.lastChild.remove();
    rows.forEach((t, i) => {
      let r = box.children[i]; if (!r) { r = make('unit', '<div class="face"></div><div class="mid"><b></b><small></small><i class="hp"><i></i></i></div><span></span>'); box.append(r); }
      const hero = t.side === 'hero', o = fight && (st.order || []).find((x) => x.id === t.id), left = hero && t.max ? Math.max(0, Math.min(1, t.hp / t.max)) : 1;
      r.className = `unit ${hero ? 'pal' : 'foe'}${t.down ? ' down' : ''}${fight && t.id === st.turn ? ' on' : ''}${fight && t.id === st.next && t.id !== st.turn ? ' next' : ''}${away.has(t.id) ? ' off' : ''}`; r.style.setProperty('--c', hero ? hexOf(t.color) : '#e0533d');
      face(r.firstChild, t.kind, hero ? t.color : null, t.name); setText($('.mid > b', r), t.name); $('.hp', r).hidden = !hero; r.classList.toggle('safe', (t.tags || []).includes('stable')); setText($('.mid small', r), hero ? (!fight && st.mode === 'together' && !t.down ? (t.intent && t.intent.ready ? '✓ ' : '') + ((t.intent && t.intent.say) || (t.intent && t.intent.ready ? 'Ready' : 'Deciding')) : fight && t.out && !t.down ? 'Not in this fight' : fight && t.sent ? 'Has a plan' : (t.tags || []).includes('hid') ? 'Hidden' : '') : [WOUND[t.hurt], (t.tags || []).includes('slow') && 'Slowed'].filter(Boolean).join(', ')); const f = $('.hp i', r); f.style.width = left * 100 + '%'; f.className = left > 0.5 ? '' : left > 0.26 ? 'mid2' : 'low';
      setText(r.lastChild, hero ? (fight && !o && (st.need || []).includes(t.id) ? 'Roll!' : t.down ? ((t.tags || []).includes('dead') ? 'Dead' : (t.tags || []).includes('stable') ? 'Stable' : `Dying ${pips(t)}`.trim()) : t.max ? `${t.hp}/${t.max}` : '') : '');
    });
    setText($('.more', el), more ? `and ${more} more` : ''); setText($('.at', el), code ? `Join: ${plain()}, code ${code}` : '');
  }
  // A long turn: say who is thinking, then what happened last.
  let fedAt = 0, recap = false, idle = 0; const past = [];
  setInterval(() => { if (view !== 'game' || !st || st.phase !== 'battle' || !st.round || card || words.length || now() - Math.max(fedAt, wordAt) < 17000) return; const t = tok(st.turn); if (!t) return; recap = true; feed(idle++ % 2 === 0 || !past.length ? `${t.name} is ${t.down ? 'fighting for life' : 'thinking'}…` : `Just now: ${past.slice(-2).join(' · ')}`, tint(t), 9000); recap = false; }, 1000);
  let feedT = 0; // one short line under the map: what just happened
  function feed(text, color, ms = 7000) { const f = view === 'game' && $('.feed', el); if (!f || !text) return; fedAt = now(); if (!recap) { past.push(text); if (past.length > 3) past.shift(); } setText(f, text); f.style.setProperty('--c', color || '#c9ccd6'); f.classList.add('up'); if (!calm() && f.animate) f.animate([{ transform: 'translateY(50%)', opacity: 0 }, { transform: 'none', opacity: 1 }], 250); clearTimeout(feedT); feedT = later(() => f.classList.remove('up'), ms); }
  // Large words, one after the other. A card that has said its say makes room.
  const words = []; let wordAt = 0, wordN = 0;
  function splash(text, ms = 1700) { words.push([text, ms]); if (now() >= wordAt) nextWord(); }
  function nextWord() { const s = view === 'game' && $('.splash', el), w = words.shift(); if (!s || !w) { words.length = 0; return; } wordAt = now() + w[1] + 200; if (card && (card.done || !card.r.target)) hide(0); setText(s, w[0]); s.classList.add('up'); const k = ++wordN; later(() => { if (k !== wordN) return; s.classList.remove('up'); later(nextWord, 200); }, w[1]); }

  // ---- the big dice. An attack stays until the DM has decided. The suggestion (ok) is for the DM and is not shown. ----
  let card = null, cards = [];
  // Of six places on the map, the one where the card hides the fewest figures. The two it is about count most.
  function spot(box, about) {
    const m = $('.map', el), W = m.clientWidth, H = m.clientHeight, w = box.offsetWidth, h = box.offsetHeight, gap = H * 0.025, low = H - h - H * 0.115, seen = board && st ? st.tokens.map((t) => [board.where(t.id), about.includes(t.id) ? 5 : t.down ? 0.5 : 1]).filter((q) => q[0]) : [], half = H * 0.09; let best = null;
    for (const [x, y] of [[(W - w) / 2, low], [(W - w) / 2, gap], [W - w - gap, low], [W - w - gap, gap], [gap, low], [gap, gap]]) { let n = 0; for (const [[a, b], k] of seen) { const dx = Math.max(x - a * W, 0, a * W - x - w), dy = Math.max(y - b * H, 0, b * H - y - h); if (dx < half && dy < half) n += k; } if (!best || n < best.n) best = { n, x, y }; }
    const right = best.x > (W - w) / 2 + 1; Object.assign(box.style, { left: right ? 'auto' : `${best.x}px`, right: right ? `${gap}px` : 'auto', top: `${best.y}px`, bottom: 'auto', transform: 'none' });
  }
  function dice(r) {
    const big = [r.total, r.dmg].find((n) => typeof n === 'number'); if (big === undefined || view !== 'game') return; if (r.again) { const i = cards.findIndex((c) => c.n === r.n); if (i >= 0) { cards[i] = r; return; } if (card && card.r.n === r.n) { card.box.remove(); card = null; } }
    if (card && !card.done && now() - card.at < (r.target ? 6000 : 1600) && cards.length < 6) { cards.push(r); return; } if (card) card.box.remove();
    const box = make('dice', '<p class="by"></p><div class="n"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 3 91 26.5v47L50 97 9 73.500v-47z"/><path class="in" d="M50 3 24 64h52zM9 26.5 24 64 50 97 76 64l15-37.5M9 73.500 24 64M91 73.500 76 64"/></svg><b></b></div><div class="txt"><p class="what"></p><p class="sum"></p><p class="end"></p></div>'), t = tok(r.by), aim = tok(r.target), save = !!aim && /save, \d+ or more$/.test(r.label || ''), n = $('.n b', box); // a save is rolled by the target
    box.style.setProperty('--c', t && t.side === 'hero' ? hexOf(t.color) : t ? '#ff8a75' : '#ffd35c'); setText($('.by', box), save ? aim.name : r.name || (t ? t.name : 'The dungeon master')); setText($('.what', box), (r.again ? `The DM ${r.again === 'plain' ? 'takes that back' : `gives ${r.again === 'adv' ? 'advantage' : 'disadvantage'}`}: ` : '') + (r.opp ? 'Opportunity attack: ' : '') + String(r.label || '') + (aim && aim !== t && !save ? ` on ${aim.name}` : ''));
    const mod = Number(r.mod) || 0; setText($('.sum', box), typeof r.d20 === 'number' ? `Rolled ${r.dice && r.dice.length > 1 && (r.adv || r.dis) ? r.dice.join(' and ') + ', keeps ' : ''}${r.d20}${mod ? (mod > 0 ? ' + ' : ' − ') + Math.abs(mod) : ''}${r.adv || r.dis ? `. ${r.adv ? 'Advantage' : 'Disadvantage'}${r.why ? ': ' + r.why : ''}` : ''}${r.sneak ? `. Sneak Attack${r.pal ? ` beside ${r.pal}` : ''}, ${r.sneak} more` : ''}${r.cover ? `. Half cover behind ${r.cover}` : ''}` : ''); const wait2 = !!aim && r.ok !== undefined && r.ok !== null; card = { r, box, at: now(), done: false };
    $('.map', el).append(box); spot(box, [r.by, r.target]); const end = () => { setText(n, big); box.classList.add('set'); setText($('.end', box), r.crit ? 'Critical hit!' : r.d20 === 20 ? 'Natural 20!' : r.d20 === 1 ? 'Natural 1' : wait2 ? 'The DM decides' : ''); };
    if (calm()) end(); else { let i = 0; const top = typeof r.d20 === 'number' ? 20 : Math.max(6, big), roll = () => { if (!box.isConnected) return; if (i++ > 8) return end(); setText(n, 1 + Math.floor(Math.random() * top)); later(roll, 45 + i * 9); }; roll(); }
    hide(wait2 ? 30000 : 4800); if (r.done) result(r.n, ...r.done);
  }
  let cardT = 0; function hide(ms) { clearTimeout(cardT); const c = card; cardT = later(() => { if (card !== c) return; c.box.remove(); card = null; if (cards.length) dice(cards.shift()); }, ms); }
  setInterval(() => { if (card && cards.length && !card.done && now() - card.at > (card.r.target ? 6000 : 1700)) { card.box.remove(); card = null; dice(cards.shift()); } }, 200);
  function result(n, text, good) { if (n == null) return; const q = cards.find((c) => c.n === n), r0 = q || (card && card.r.n === n ? card.r : null); if (r0 && r0.crit) text = text.replace(/^Hit!/, 'Critical hit!'); if (q) { q.done = [text, good]; return; } if (!card || card.r.n !== n) return; card.done = true; later(() => { if (!card || card.r.n !== n) return; card.box.classList.add('set', good === 'bad' ? 'bad' : good ? 'yes' : 'no'); setText($('.n b', card.box), [card.r.total, card.r.dmg].find((n) => typeof n === 'number')); setText($('.end', card.box), text); hide(2600); }, 60); }

  // Events about somebody this TV does not know are about somebody hidden: not a word, not a sound.
  const IMPACT = typeof BOARD !== 'undefined' ? BOARD.IMPACT : 400; let hitAt = 0;
  const EV = {
    move(ev, t) { if (!t || !Array.isArray(ev.path)) return; const n = Math.min(40, ev.path.length - 1), per = typeof BOARD !== 'undefined' ? BOARD.stepTime(Math.max(1, n)) : 170; for (let i = 0; i < n; i++) later(() => { if (sound && awake) snd('step', t.kind); }, i * per + 40); },
    door(ev) { play('door'); const w = tok(ev.by); feed(w ? `${w.name} ${ev.open ? 'opens' : 'shuts'} a door` : ev.open ? 'A door opens' : 'A door shuts', w ? tint(w) : null, 9000); },
    battle(ev) { play('battle'); splash(ev.surprise ? 'Enemies surprised!' : 'Battle!'); feed(ev.surprise ? 'The enemies are caught off guard' : 'Everyone rolls for initiative', '#ffd35c'); },
    cheer(ev, t) { if (t) { play('soon'); feed(`${t.name}: “${ev.text}”`, tint(t), 9000); } },
    peace(ev) { play('peace'); words.length = 0; wordAt = 0; // the end does not wait
      cards = []; if (card) hide(0); splash(ev.why === 'won' ? 'Victory!' : ev.why === 'lost' ? 'The heroes fall' : ev.why === 'flee' ? 'The enemies flee!' : 'The battle is over', 4500); const up = st ? st.tokens.filter((t) => t.side === 'hero' && !t.down).map((t) => `${t.name} ${t.hp}/${t.max}`) : []; feed([ev.fell && ev.fell.length && `Fallen: ${ev.fell.join(', ')}`, ev.out && ev.out.length && `Down, but alive: ${ev.out.join(', ')}`, ev.fled && ev.fled.length && `Fled: ${ev.fled.join(', ')}`, up.length && `Standing: ${up.join(', ')}`].filter(Boolean).join('. '), '#ffd35c', 14000); },
    ask(ev, t) { if (t) feed(`The DM asks ${ev.all ? 'everybody' : t.name}: ${ev.what}`, '#ffd35c', 12000); },
    answer(ev, t) { if (t) later(() => feed(`${t.name}, ${ev.what} ${ev.total}: ${ev.ok ? 'success!' : 'not this time'}`, ev.ok ? '#8ff0ae' : '#c9ccd6', 9000), 1300); },
    deed(ev, t) { if (t) { play('soon'); feed(`${t.name}: ${S.stepWords(t, { k: 'do', key: ev.key, text: ev.text }, () => '').text}`, tint(t), 14000); } },
    travel(ev) { splash(ev.name, 3500); feed(`The party is now in ${ev.name}`, '#ffd35c', 9000); play('door'); },
    trap(ev) { const w = tok(ev.id); splash(ev.name, 2600); feed(`${w ? w.name : 'Somebody'} sets off a trap: ${ev.name}${ev.dmg ? `, ${ev.dmg} damage` : ''}`, '#ff6b52', 9000); play('soon'); }, found(ev) { feed(`There is something here: ${ev.name}`, '#ffd35c', 9000); },
    rest(ev) { splash(ev.kind === 'long' ? 'A long rest' : 'A short rest', 3000); feed(ev.kind === 'long' ? '8 hours later the party feels new again' : 'One hour to catch your breath', '#ffd35c', 9000); },
    settled(ev) { result(ev.n, 'Out of sight', false); },
    save(ev, t) { if (!t) return; const w = { up: `${t.name} is back up!`, stable: `${t.name} will live`, dead: `${t.name} has died` }[ev.end]; later(() => { feed(w || `${t.name} ${ev.d20 >= 10 ? 'hangs on' : 'is slipping away'}: ${ev.ok} of 3 good, ${ev.bad} of 3 bad`, ev.end === 'dead' || (!w && ev.d20 < 10) ? '#ff8a75' : '#8ff0ae', 9000); if (w) { splash(w, 3000); play(ev.end === 'dead' ? 'down' : 'heal'); } }, 1700); },
    self(ev, t) { if (t) feed(`${t.name}: ${ev.name}`, tint(t)); },
    turn(ev) { if (tok(ev.id)) play('turn'); },
    init(ev, t) { if (t) { play('dice'); feed(`${t.name} rolls ${ev.roll} for initiative`, tint(t)); } },
    roll(ev) { const r = ev.ROLL || ev.roll || ev; if (typeof r.by === 'string' && r.by !== 'dm' && !tok(r.by)) return; play('dice'); dice(r); if (/^Hide:/.test(r.label || '')) later(() => feed(r.total >= 15 ? `${r.name} is hidden` : `${r.name} is still in sight`, r.total >= 15 ? '#b79bff' : '#c9ccd6', 9000), 1300); },
    hit(ev) { const a = tok(ev.by), b = tok(ev.target); if (!b) return; blow(ev, 'hit'); const n = Number.isFinite(ev.dmg) ? ` for ${ev.dmg}` : ''; if (!ev.trap) feed((a ? `${a.name} ${ev.graze ? 'grazes' : 'hits'} ${b.name}${n}` : `${b.name} loses ${ev.dmg} HP: the DM's call`) + (ev.slow ? ' and slows it' : ev.weak ? ', a weak spot' : ''), tint(a || b)); result(ev.n, ev.graze ? `Miss, but it grazes: ${ev.dmg}` : ev.half ? `Saved: half, ${ev.dmg}` : `Hit! ${ev.dmg} damage${ev.slow ? ', slowed' : ''}`, b.side === 'hero' ? 'bad' : true); },
    miss(ev) { const a = tok(ev.by), b = tok(ev.target); if (!b) return; blow(ev, 'miss'); feed(ev.save ? `${b.name} saves: no damage` : a ? `${a.name} misses ${b.name}` : `${b.name} is missed`, tint(a || b)); result(ev.n, ev.save ? 'Saved!' : 'Miss', ev.save && b.side === 'hero'); },
    heal(ev) { const a = tok(ev.by), b = tok(ev.target); if (!b) return; play('heal'); feed(a && a !== b ? `${a.name} heals ${b.name} for ${ev.n}${ev.label ? ` with ${ev.label}` : ''}` : `${b.name} heals ${ev.n}${ev.label ? ` with ${ev.label}` : ''}`, '#8ff0ae'); },
    shield(ev, t) { if (!t) return; play('guard'); feed(ev.ok ? `${t.name} casts Shield: the blow bounces off!` : `${t.name} casts Shield`, tint(t)); },
    hold(ev, t) { if (t) feed(`${t.name} waits, and acts last`, tint(t)); },
    down(ev, t) { if (!t) return; const ms = Math.max(0, hitAt + IMPACT + 250 - now()); play('down', ms); if (t.side === 'hero') later(() => splash(`${t.name} is down!`, 2600), ms + 500); later(() => (!st || st.phase === 'battle') && feed(t.side === 'hero' ? `${t.name} is down!` : `${t.name} is defeated`, tint(t)), ms + 700); },
    spawn(ev) { newcomers.add(ev.id); }, gone(ev, t) { if (t && t.side === 'hero') feed(`${t.name} left the game`, tint(t)); else if (t && !t.down) feed(`${t.name} is out of sight`); },
    step(ev) { if (ev.stop) later(() => { if (st && st.phase === 'explore') splash('Everybody stops!'); }, ev.n * (typeof BOARD !== 'undefined' ? BOARD.stepTime(ev.n) : 170)); },
    mode(ev) { feed({ free: 'Everybody may walk around', together: 'The party moves together: say what you do', freeze: 'The DM holds everybody still' }[ev.mode] || ''); },
    undo() { if (card) hide(0); cards = []; feed('The DM took back the last step'); },
  };
  const tint = (t) => (t.side === 'hero' ? hexOf(t.color) : '#ff8a75'), newcomers = new Set();
  function blow(ev, end) { hitAt = now(); if (ev.fx && S.FX.includes(ev.fx)) play(ev.fx); play(end, IMPACT); }

  // ---- which screen: the code until the first hero has done something, or what somebody chose ----
  function started() {
    if (!st) return false; if (st.phase === 'battle' || st.tokens.some((t) => t.intent) || Object.keys(st.doors || {}).length) return true;
    const m = typeof MAPS !== 'undefined' && MAPS[st.map]; return !!m && st.tokens.some((t) => t.side === 'hero' && (t.hurt > 0 || !m.spawns.some(([x, y]) => x === t.x && y === t.y)));
  }
  function screens() { if (!room) return; if (started()) begun = true; const want = st && (show || (begun && st.tokens.some((t) => t.side === 'hero') ? 'game' : 'lobby')) === 'game'; if (want) game(); else lobby(); drawBar(); tune(); }

  // ---- the server ----
  let wanted = null; // what we are asking for; asked again if the line drops before the answer
  function ask(m) { wanted = m; if (DEMO) return; if (view !== 'wait') wait(m.t === 'host' ? 'Starting a game' : 'Looking for the game'); NET.send(m); }
  const ERR = { room: 'No game with that code. Try again.', full: 'That game has enough TVs.', slow: 'Too many tries. Wait a minute.' };
  const on = {
    you(m) { wanted = null; last(String(m.code)); if (m.code !== code) { code = String(m.code); st = room = null; begun = false; show = null; wait('Getting the game'); } if (!DEMO) { history.replaceState(null, '', `${location.pathname}?code=${code}`); NET.awake(); } },
    room(m) { room = { code: m.code, name: typeof m.name === 'string' ? m.name : '', base: m.base, screen: m.screen, dm: m.dm, dmAway: m.dmAway, heroes: m.heroes || [] }; code = String(m.code); measure(room.screen && room.screen.measure); if (!(room.screen && room.screen.scale)) toldScale = false; screens(); if (view === 'game' && room.screen && room.screen.scale && !ppi() && !toldScale) { toldScale = true; feed('This TV is not measured yet. DM: TV Control, then Measure this TV', '#ffd35c', 12000); } },
    s(m) {
      if (!m || !Array.isArray(m.tokens)) return; const { phase, mode, map, round, doors, tokens, order, turn, next, need, fog, marks } = m; // nothing else is kept, whatever arrives
      st = { phase, mode, map, round, doors: doors || {}, fog, ...(Array.isArray(marks) ? { marks } : {}), tokens: tokens.filter((t) => !t.hidden).map((t) => (t.side === 'hero' ? t : { ...t, hp: undefined, max: undefined })), order: order || [], turn, next, need: need || [] }; if (view !== 'begin' && view !== 'pad') screens();
      for (const id of newcomers) { const t = tok(id); if (t) feed(t.side === 'hero' ? `${t.name} joins the party` : `${t.name} appears!`, tint(t)); } newcomers.clear();
    },
    ev(ev) {
      if (!ev || !st || !room) return; const t = tok(ev.id); if (ev.e === 'move' && t && t.side === 'hero' && show !== 'lobby') { begun = true; if (view !== 'game') screens(); } if (['battle', 'door', 'deed', 'rest', 'travel', 'ping'].includes(ev.e)) { begun = true; if (ev.e === 'battle') show = null; if (view !== 'game') screens(); }
      if (view !== 'game') return; if (board) board.event(ev); if (Object.prototype.hasOwnProperty.call(EV, ev.e)) EV[ev.e](ev, t);
    },
    open({ seated: yes }) { document.body.classList.remove('off'); if (yes) return; if (wanted) return void NET.send(wanted); if (view === '' || seated()) begin(); },
    lost() { if (view === '') wait('Finding the game'); document.body.classList.add('off'); },
    err(c) { if (!wanted) return; const was = wanted; wanted = null; if (was.t === 'watch' && c === 'room' && was.code === last()) { last(''); return begin('That game is over.'); } if (was.t === 'watch') pad(ERR[c] || 'That did not work. Try again.'); else begin(c === 'slow' ? ERR.slow : 'That did not work. Try again.'); },
    bye({ other }) { if (other) { screen('begin', '<h1>Open in another tab</h1><p class="note">This game is on another tab of this TV.</p><button data-first>Show it here</button>'); st = room = null; code = ''; $('button', el).onclick = () => { wait('Getting the game'); NET.connect(); }; return first(); } const mine = leaving; leaving = false; begin(mine ? '' : 'That game is over.'); },
  };

  if (DEMO) { window.TV = { hear(t, m) { on[t](m); }, begin, pad, lost(yes) { document.body.classList.toggle('off', yes); }, show(v) { show = v; screens(); }, reset() { st = room = null; code = ''; begun = false; show = null; document.body.classList.remove('off'); } }; begin(); return; }
  const asked = (new URLSearchParams(location.search).get('code') || '').replace(/\D/g, '').slice(0, 4), ok = asked.length === 4;
  if (ok) wanted = { t: 'watch', code: asked };
  if (new URLSearchParams(location.search).has('pick')) { try { const s = JSON.parse(localStorage.getItem('tc.seat.tv')); if (s && s.code) last(String(s.code)); localStorage.removeItem('tc.seat.tv'); } catch { /* nothing kept */ } } // from the home page: ask which game. A reload, or /tv itself, still goes straight back.
  wait('Finding the game'); NET.connect({ role: 'tv', code: ok ? asked : undefined, on });
})();
