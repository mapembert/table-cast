// The review page. docs/ROADMAP.md is the one copy of the plan; this only draws it. Picks and notes save to data/review.json.
// Tabs and sub-tabs are listed here. An agent fills one with TEST.add('art/monsters', (el) => { ...; return stop; }):
// it runs each time the sub-tab opens, and stop() (optional) runs when it closes, to end animations and sounds.
const TABS = [
  ['plan', 'Plan', [
    ['agents', 'Subagents', 'Tap an agent to see its features and leave notes for it.'],
    ['roadmap', 'Roadmap', 'Every feature, and the agent that builds it.'],
    ['classes', 'Starting classes', 'Pick the four heroes the Art agent draws first. The other eight come with feature 34.']]],
  ['try', 'Try it', [
    ['devices', 'Try it', 'The real game on several devices at once. Start a game on one, bring the others in, and play everybody yourself.']]],
  ['play', 'Play tests', [
    ['comments', 'Comments', 'What the dungeon master, the players and the TV watcher said after each round.'],
    ['improved', 'Improvements', 'What changed because of it, round by round.']]],
  ['art', 'Art', [
    ['splash', 'Splash page', 'The first page everybody sees. It sends each person to the right place.', 'TV, Dungeon master, Player'],
    ['players', 'Players', 'Every hero class, standing, walking, attacking, hurt and down.', 'Fighter, Rogue, Wizard, Cleric'],
    ['monsters', 'Monsters', 'Every monster, with the same moves as the heroes.', 'Goblin, Skeleton, Ogre'],
    ['map', 'Map art', 'The ground the game is played on.', 'Floors, Walls, Doors open and closed, Rubble and water'],
    ['indicators', 'Indicators', 'The ring under a hero, a monster or a mini. Bigger creatures get a bigger ring.', 'Elven, Druid and more, in four sizes'],
    ['badges', 'Badges', 'What is going on with a creature. Tap a badge to put it on the creatures above, tap again to take it off.', 'Conditions, Sneaking, Wounds, Damage and more'],
    ['props', 'Props', 'Decoration placed on the map.', 'Torches, Chests, Barrels, Tombs and more'],
    ['effects', 'Effects', 'What an attack or spell looks like on the board.', 'Slash, Stab, Smash, Arrow, Fire, Frost, Magic, Holy, Heal, Guard, Miss']]],
  ['map', 'Map and TV', [
    ['board', 'Board', 'Tap a square to walk there.', 'The starter dungeon with moving heroes'],
    ['tv', 'TV screen', 'What the room sees on the TV.', 'Join screen with QR code, Exploring, Battle, Big dice']]],
  ['sound', 'Sound', [
    ['effects', 'Sound effects', 'Tap one to hear it.', 'Footsteps, Doors, Dice, Hits and misses, Spells, Turn alerts'],
    ['music', 'Music', 'The TV plays these.', 'Exploring, Battle']]],
  ['phone', 'Phone', [
    ['join', 'Joining', 'From scanning the code to having a hero.', 'Code, Class, Name and color'],
    ['sheet', 'Character sheet', 'Phone and tablet, side by side.', 'Act, Sheet, Bag'],
    ['turn', 'Your turn', 'Turn alerts and planning ahead.', "You're next, Your turn, Queue"]]],
  ['dm', 'DM', [
    ['table', 'Running the game', 'The dungeon master screen.', 'Map, Next turn, Undo, Hit or miss, Tokens'],
    ['invite', 'Invites', 'For players, and the private one for the DM.', 'Player code, DM code']]],
];
const TEST = window.TEST = (() => {
  const $ = (s) => document.querySelector(s), fills = {}, notes = { get: () => '', set() {}, flush: async () => true };
  // ---- what changed: a tab flashes when its files do, and says New until it is opened ----
  const FILES = { plan: ['ROADMAP.md', 'test.html', 'test.js', 'test.css'], try: ['test-table.js', 'device.js'], play: ['PLAYTESTS.md'], art: ['splash.js', 'splash.css', 'sprites.js', 'rings.js', 'rings-elves.js', 'rings-nature.js', 'rings-war.js', 'badges.js', 'test-art.js'], map: ['maps.js', 'map.js', 'tv.html', 'tv.js', 'tv.css', 'test-map.js'], sound: ['audio.js', 'test-sound.js'], phone: ['looks.js', 'index.html', 'phone.js', 'phone.css', 'ui.js', 'ui.css', 'test-phone.js'], dm: ['looks.js', 'dm.html', 'dm.js', 'dm.css', 'mapedit.js', 'ui.js', 'ui.css', 'test-dm.js'] };
  const SEEN = 'tc-seen', title = document.title; let loaded = null, live = null, before = null, seen = null, leaving = false;
  const read = async () => { const r = await fetch('/changes', { cache: 'no-store' }); if (!r.ok) throw 0; const o = await r.json(); return Object.fromEntries(Object.entries(FILES).map(([t, l]) => [t, l.map((f) => o[f] || 0).join()])); };
  const isNew = (t) => !!seen && !!live && live[t] !== seen[t];
  function look(t) { if (!loaded || seen[t] === loaded[t]) return; seen[t] = loaded[t]; try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* private mode: remembered until the page closes */ } }
  async function reload() { if (leaving) return; leaving = true; if (await notes.flush()) location.reload(); else leaving = false; } // never throw away a note that is not saved
  function badges(flash = []) {
    for (const b of document.querySelectorAll('#tabs button')) { const t = b.dataset.id; b.classList.toggle('new', isNew(t)); if (flash.includes(t)) { b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); } }
    const here = now && now.split('/')[0], b = $('#fresh'), stale = !!live && !!loaded && live[here] !== loaded[here]; b.hidden = !stale;
    if (stale) b.textContent = `${TABS.find((x) => x[0] === here)[1]} was updated. Show it`;
    document.title = TABS.some(([t]) => isNew(t)) ? '● ' + title : title;
  }
  async function check() {
    let v; try { v = await read(); } catch { return; } // the server is away: try again later
    if (!loaded) { loaded = live = before = v; try { seen = JSON.parse(localStorage.getItem(SEEN)); } catch { /* first visit */ } const first = !seen; seen = { ...v, ...seen }; if (first) try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* same */ } const l = TABS.map((x) => x[0]).filter(isNew); look(now.split('/')[0]); return badges(l); }
    const l = Object.keys(v).filter((t) => v[t] === before[t] && v[t] !== live[t]); before = v; // only once an agent has stopped saving for a moment
    if (l.length) { live = { ...live, ...Object.fromEntries(l.map((t) => [t, v[t]])) }; badges(l); }
  }
  let now = null, stop = null;
  const mk = (tag, o) => Object.assign(document.createElement(tag), o);
  const find = (path) => { const [a, b] = path.split('/'), t = TABS.find((x) => x[0] === a) || TABS[0], s = t[2].find((x) => x[0] === b) || t[2][0]; return { t, s, path: t[0] + '/' + s[0] }; };
  const last = {}; // the sub-tab each tab was left on
  function bar(box, list, on, go) {
    box.replaceChildren(...list.map(([id, name]) => { const b = mk('button', { type: 'button', textContent: name, tabIndex: id === on ? 0 : -1 }); b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'panel'); b.setAttribute('aria-selected', id === on); b.dataset.id = id; b.onclick = () => go(id, box); return b; }));
    box.onkeydown = (e) => { const i = list.findIndex((x) => x[0] === on), n = list.length, to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); go(list[to][0], box); };
    const cur = box.querySelector('[aria-selected=true]'); if (cur.offsetLeft < box.scrollLeft || cur.offsetLeft + cur.offsetWidth > box.scrollLeft + box.clientWidth) box.scrollLeft = cur.offsetLeft - 20;
  }
  function open(path, focus) {
    const { t, s, path: p } = find(path);
    if (loaded && live[t[0]] !== loaded[t[0]]) { history.replaceState(null, '', '#' + p); reload(); return; } // new files: load them
    if (stop) { try { stop(); } catch (e) { console.error(e); } stop = null; }
    now = p; last[t[0]] = s[0];
    if (location.hash !== '#' + p) history.replaceState(null, '', '#' + p);
    const go = (to, box) => open(to, box);
    bar($('#tabs'), TABS, t[0], (id, box) => go(id + '/' + (last[id] || ''), box)); bar($('#subs'), t[2], s[0], (id, box) => go(t[0] + '/' + id, box));
    look(t[0]); badges();
    if (focus) focus.querySelector('[aria-selected=true]').focus();
    $('#panel').setAttribute('aria-label', `${t[1]}: ${s[1]}`); $('#title').textContent = s[1]; $('#about').textContent = s[2];
    $('#notefor').textContent = `Notes about ${t[1]}: ${s[1]}`; $('#note').value = notes.get(p); $('.note').hidden = p === 'plan/agents';
    const el = mk('div', {}); $('#body').replaceChildren(el);
    if (fills[p]) { try { stop = fills[p](el) || null; if (typeof stop !== 'function') stop = null; } catch (e) { console.error(e); el.textContent = 'This part broke: ' + e.message; } }
    else if (s[3]) { const g = mk('div', { className: 'soon' }); g.append(...s[3].split(', ').map((x) => { const c = mk('div', {}); c.append(mk('b', { textContent: x }), mk('small', { textContent: 'Not built yet' })); return c; })); el.append(g); }
    else el.textContent = 'Loading…';
  }
  addEventListener('hashchange', () => { if (location.hash.slice(1) !== now) open(location.hash.slice(1)); });
  $('#note').oninput = (e) => notes.set(now, e.target.value);
  open(location.hash.slice(1));
  $('#fresh').onclick = reload; check(); setInterval(() => check(), 4000);
  return { add(path, fn) { if (find(path).path !== path) throw Error('No such sub-tab: ' + path); fills[path] = fn; if (now === path) open(path); }, notes, refresh() { $('#note').value = notes.get(now); } };
})();
(async function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const text = (s) => esc(s).replace(/`(.+?)`/g, '<code>$1</code>');
  const ALL = 'Fighter Rogue Wizard Cleric Barbarian Bard Druid Monk Paladin Ranger Sorcerer Warlock'.split(' ');
  const WORDS = { '⬜': 'Not started', '🟡': 'Building', '👀': 'Your review', '✅': 'Done' };

  let md, R = { picks: {}, notes: {} };
  try {
    const [a, b] = await Promise.all([fetch('/roadmap.md'), fetch('/review')]);
    if (!a.ok) throw 0;
    md = await a.text(); if (b.ok) { const r = await b.json(); R = { picks: r.picks || {}, notes: r.notes || {} }; }
  } catch { for (const k of ['agents', 'roadmap', 'classes']) TEST.add('plan/' + k, (el) => { el.textContent = 'Could not load the roadmap. Is the server running?'; }); return; }

  let timer, dirty = false;
  const save = () => { dirty = true; clearTimeout(timer); timer = setTimeout(post, 400); };
  const post = async () => {
    clearTimeout(timer); dirty = false; let ok = false; try { ok = (await fetch('/review', { method: 'POST', body: JSON.stringify(R) })).ok; } catch { /* shown below */ }
    if (!ok) { dirty = true; clearTimeout(timer); timer = setTimeout(post, 3000); }
    $('#saved').textContent = ok ? 'Saved' : 'Not saved yet, trying again'; if (ok) setTimeout(() => { $('#saved').textContent = ''; }, 2500);
  };

  TEST.notes.get = (k) => R.notes[k] || ''; TEST.notes.set = (k, v) => { R.notes[k] = v; save(); }; TEST.notes.flush = async () => { if (dirty) await post(); return !dirty; }; TEST.refresh();

  // ---- read the tables ----
  const secs = [], agents = []; let sec;
  for (const l of md.split('\n').map((x) => x.trim())) {
    if (l.startsWith('## ')) { sec = { name: l.slice(3), items: [] }; if (sec.name !== 'Subagents') secs.push(sec); continue; }
    if (!sec || !/^\| \d/.test(l)) continue;
    const c = l.split('|').slice(1, -1).map((x) => x.trim());
    if (sec.name === 'Subagents') agents.push({ step: c[0], name: c[1], builds: c[2], files: c[3] });
    else sec.items.push({ n: c[0], agent: c[1], name: c[2], what: c[3], st: c[4], mvp: sec.name.startsWith('MVP') });
  }
  const items = secs.flatMap((s) => s.items), of = (a) => items.filter((x) => x.agent === a);
  const tag = (a) => `<span class="tag a-${esc(a)}">${esc(a)}</span>`;
  const table = (list, who) => `<table><thead><tr><th>#</th>${who ? '<th>Agent</th>' : ''}<th>Feature</th><th class="what">What it means</th><th>Status</th></tr></thead><tbody>${list.map((x) => `<tr><td>${x.n}</td>${who ? `<td>${tag(x.agent)}</td>` : ''}<td><b>${text(x.name)}</b><small>${text(x.what)}</small></td><td class="what">${text(x.what)}</td><td>${esc(x.st)} <span class="stw">${WORDS[x.st] || ''}</span></td></tr>`).join('')}</tbody></table>`;

  // ---- subagents: three steps, tap one to open it ----
  const STEPS = { 1: ['First, alone', 'Everyone else builds on this'], 2: ['Then, side by side', 'Six subagents at the same time'], 3: ['Last', 'Not a subagent: it puts the pieces together'] };
  TEST.add('plan/agents', (el) => {
  el.innerHTML = '<div id="flow"></div><div id="agentpanel"></div>';
  $('#flow').innerHTML = Object.entries(STEPS).map(([k, [t, d]]) => `<div class="step"><h3><i>${k}</i>${t}</h3><p>${d}</p><div class="cards">${agents.filter((a) => a.step === k).map((a) => {
    const l = of(a.name), m = l.filter((x) => x.mvp).length;
    return `<button type="button" class="card a-${esc(a.name.split(' ')[0])}" data-agent="${esc(a.name)}" aria-pressed="false"><b>${esc(a.name)}</b><span>${text(a.builds)}</span><small>${l.length ? `${m} MVP + ${l.length - m} later` : 'After every step'}</small></button>`;
  }).join('')}</div></div>`).join('');
  const open = (name) => {
    const a = agents.find((x) => x.name === name), l = of(name);
    document.querySelectorAll('.card').forEach((b) => b.setAttribute('aria-pressed', b.dataset.agent === name));
    $('#agentpanel').innerHTML = `<h3>${esc(name)}</h3><p>Files: ${text(a.files)}</p>${l.length ? table(l) : `<p>${text(a.builds)}.</p>`}<label class="note">Notes for ${esc(name)}<textarea maxlength="2000" placeholder="Anything it should know or change?"></textarea></label>`;
    const box = $('#agentpanel textarea'); box.value = R.notes[name] || ''; box.oninput = () => { R.notes[name] = box.value; save(); };
  };
  document.querySelectorAll('.card').forEach((b) => { b.onclick = () => { open(b.dataset.agent); $('#agentpanel').scrollIntoView({ block: innerWidth <= 700 ? 'start' : 'nearest' }); }; });
  open(agents[0].name);
  });

  // ---- roadmap tabs ----
  const tabs = [{ name: 'All', items }, ...secs], KEY = 'tc-tab';
  const sub = (l) => { const n = (s) => l.filter((x) => x.st === s).length; return n('✅') === l.length ? '✅ All done' : n('👀') ? `👀 ${n('👀')} to review` : n('🟡') ? `🟡 ${n('🟡')} building` : n('✅') ? `${l.length - n('✅')} to go` : '⬜ Not started'; };
  TEST.add('plan/roadmap', (el) => {
  el.id = 'road'; el.innerHTML = `<div class="tabs" role="tablist" aria-label="Roadmap sections">${tabs.map((t, i) => `<button type="button" role="tab" id="rt${i}" aria-controls="roadpanel"><b>${esc(t.name)}</b><small>${t.items.filter((x) => x.st === '✅').length}/${t.items.length} · ${sub(t.items)}</small></button>`).join('')}</div><div id="roadpanel" role="tabpanel" tabindex="0"></div>`;
  const btns = [...el.querySelectorAll('[role=tab]')];
  const pick = (i) => {
    btns.forEach((b, k) => { b.setAttribute('aria-selected', k === i); b.tabIndex = k === i ? 0 : -1; });
    $('#roadpanel').setAttribute('aria-labelledby', 'rt' + i);
    $('#roadpanel').innerHTML = (i ? [tabs[i]] : secs).map((s) => `<h3>${esc(s.name)}</h3>${table(s.items, true)}`).join('');
    try { localStorage.setItem(KEY, tabs[i].name); } catch { /* private mode: just not remembered */ }
  };
  btns.forEach((b, i) => { b.onclick = () => pick(i); b.onkeydown = (e) => { const n = btns.length, to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); pick(to); btns[to].focus(); }; });
  let last = null; try { last = localStorage.getItem(KEY); } catch { /* same */ }
  const was = tabs.findIndex((t) => t.name === last); pick(was >= 0 ? was : 1);
  });

  // ---- the four starting classes ----
  const chosen = () => (R.picks.classes === undefined ? ALL.slice(0, 4) : R.picks.classes.split(',').filter(Boolean));
  TEST.add('plan/classes', (el) => {
  el.innerHTML = '<div id="classpick"></div><p id="classcount" role="status"></p>';
  $('#classpick').innerHTML = ALL.map((c) => `<button type="button" class="chip" data-c="${c}">${c}</button>`).join('');
  const marks = () => { const l = chosen(); document.querySelectorAll('.chip').forEach((b) => { const on = l.includes(b.dataset.c); b.setAttribute('aria-pressed', on); b.disabled = !on && l.length >= 4; }); $('#classcount').textContent = l.length === 4 ? `Your four: ${l.join(', ')}. Tap one to swap it out.` : `Pick ${4 - l.length} more.`; };
  document.querySelectorAll('.chip').forEach((b) => { b.onclick = () => { const l = chosen(), c = b.dataset.c; R.picks.classes = (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]).join(','); marks(); save(); }; });
  marks();
  });
})();

// ---- play tests: docs/PLAYTESTS.md, "## Round" with "### Who" under it ----
(async function () {
  'use strict';
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const line = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>');
  // Paragraphs, bold and lists: all that the comments use.
  function html(t) {
    let out = '', list = ''; const close = () => { if (list) out += `</${list}>`; list = ''; };
    for (const l of t.split('\n')) {
      const m = /^\s*(?:([-*])|\d+\.)\s+(.*)$/.exec(l); if (m) { const k = m[1] ? 'ul' : 'ol'; if (list !== k) { close(); out += `<${k}>`; list = k; } out += `<li>${line(m[2])}</li>`; } else if (l.trim()) { close(); out += `<p>${line(l)}</p>`; }
    } close(); return out;
  }
  let rounds; const IMP = 'Improvements made';
  try {
    const r = await fetch('/playtests.md'); if (!r.ok) throw 0;
    rounds = (await r.text()).replace(/\r/g, '').split(/^## /m).slice(1).map((x) => { const [head, ...parts] = x.split(/^### /m), cut = (p) => { const i = p.indexOf('\n'); return i < 0 ? [p.trim(), ''] : [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }, [name, about] = cut(head); return { name, about, parts: parts.map(cut) }; });
  } catch { for (const k of ['comments', 'improved']) TEST.add('play/' + k, (el) => { el.textContent = 'Could not load the play tests. Is the server running?'; }); return; }
  let at = null; // the round that is open
  TEST.add('play/comments', (el) => {
    const l = rounds.filter((r) => r.parts.some(([w]) => w !== IMP)); if (!l.length) { el.textContent = 'No comments yet.'; return; }
    el.innerHTML = '<div class="tabs" role="group" aria-label="Rounds"></div><div class="said"></div>'; const [bar, box] = el.children;
    bar.innerHTML = l.map((r) => `<button type="button"><b>${esc(r.name)}</b><small>${r.parts.filter(([w]) => w !== IMP).length} comments</small></button>`).join('');
    const pick = (r) => { at = r.name; [...bar.children].forEach((b, i) => { b.setAttribute('aria-selected', l[i] === r); b.setAttribute('aria-pressed', l[i] === r); }); box.innerHTML = (r.about ? html(r.about) : '') + r.parts.filter(([w]) => w !== IMP).map(([w, t]) => `<article><h3>${esc(w)}</h3>${html(t)}</article>`).join(''); };
    [...bar.children].forEach((b, i) => { b.onclick = () => pick(l[i]); }); pick(l.find((r) => r.name === at) || l[l.length - 1]);
  });
  TEST.add('play/improved', (el) => {
    const all = rounds.find((r) => r.name === 'Overall'), l = rounds.map((r) => [r.name, (r.parts.find(([w]) => w === IMP) || [])[1]]).filter((x) => x[1]);
    el.className = 'said one'; el.innerHTML = (all ? `<article><h3>Overall</h3>${html(all.about)}</article>` : '') + l.reverse().map(([n, t]) => `<article><h3>After ${n === 'Warm-up' ? 'the warm-up' : esc(n.toLowerCase())}</h3>${html(t)}</article>`).join('') || 'Nothing yet.';
  });
})();
