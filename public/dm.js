// The dungeon master's screen. It draws what the server says and sends taps; the rules live in game.js.
// /dm?demo=table is the test page's pretend game: test-dm.js then takes the place of NET and nothing connects.
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s), lib = (n) => window[n];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEMO = new URLSearchParams(location.search).get('demo');
  let ASKED = (/^\d{4}$/.exec(new URLSearchParams(location.search).get('code') || '') || [''])[0]; // from the DM square on the TV
  const GAP = 600; // ms. After a big button did its work, or its meaning changed, a second tap this soon does nothing.
  let net = window.NET;

  let me = null, room = null, s = null, board = null, line = false;
  let sel = null, mode = null, sent = null; // the chosen token; what the next tap on the map does; the mode that was just used up, for when the server says no
  let ask = null, askAt = 0;                // a question in the page: { what: 'remove' | 'kick' | 'peace' | 'leave', id }
  let lastKey = null, wantKey = null, backKey = null, leaving = false, checking = null;
  let note = null, view = null, dice = { n: 1, d: 20, mod: 0, secret: false }, myRoll = null, mySecret = false, showKey = 0;
  const log = [];

  // ---- small tools ----
  const token = (id) => s && s.tokens.find((t) => t.id === id);
  const sheet = (t) => (t && (S.CLASSES[t.kind] || S.MONSTERS[t.kind])) || null;
  const nameOf = (id) => { const t = token(id), h = room && room.heroes.find((x) => x.id === id); return t ? t.name : h ? h.name : id === 'dm' ? 'You' : 'Somebody'; };
  const actionOf = (t, key) => { const k = sheet(t); return (k && k.actions.find((a) => a.key === key)) || null; };
  const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const awayOf = (id) => { const h = room && room.heroes.find((x) => x.id === id); return !!h && h.away; };
  const play = (name) => { try { if (lib('SOUND')) SOUND.play(name); } catch { /* sound is extra */ } };
  const act = (o) => net.send({ t: 'act', ...o });
  // Changes a part of the page only when it is different, and keeps what somebody is typing there.
  function put(el, html) {
    if (el._html === html) return false;
    const a = document.activeElement, k = el.contains(a) && a.dataset.k, val = k && a.value, typed = [...el.querySelectorAll('input[data-k]')].map((i) => [i.dataset.k, i.value]);
    el._html = html; el.innerHTML = html;
    for (const [n, v] of typed) { const i = el.querySelector(`input[data-k="${n}"]`); if (i && i.type !== 'checkbox') i.value = v; }
    if (k) { const n = el.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); if (val !== undefined && n.tagName === 'INPUT' && n.type !== 'checkbox') n.value = val; } }
    faces(el); return true;
  }
  function face(t) { return `<span class="face" data-kind="${esc(t.kind)}" data-color="${t.side === 'hero' ? +t.color : ''}" style="--c:${t.side === 'hero' && S.COLORS[t.color] ? S.COLORS[t.color].hex : '#8d93a1'}" aria-hidden="true">${esc([...String(t.name || '?')][0])}</span>`; }
  function faces(el) {
    if (!lib('ART') || !ART.portrait) return;
    for (const f of el.querySelectorAll('.face[data-kind]')) { try { const c = ART.portrait(f.dataset.kind, 64, f.dataset.color === '' ? undefined : +f.dataset.color); if (c) { f.replaceChildren(c); f.classList.add('drawn'); } } catch { /* the letter stays */ } }
  }
  let toastT = 0;
  function toast(text, bad) { const t = $('#toast'); t.textContent = text; t.className = bad ? 'on bad' : 'on'; clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, 3200); }
  const kbd = (k) => `<kbd>${k}</kbd>`;

  // ---- one tap, one thing ----
  // A gate belongs to one big button. It closes when tapped, and opens again GAP after the server's answer changed what the button means.
  const gates = {};
  function gate(name, sig) {
    const g = gates[name] || (gates[name] = { sig, busy: 0, from: 0 });
    if (g.sig !== sig) { g.sig = sig; g.busy = 0; g.from = Date.now() + GAP; setTimeout(paint, GAP + 20); }
    return g;
  }
  const shut = (g) => !line || Date.now() < g.from || (g.busy && Date.now() - g.busy < 6000);
  function press(name, o) {
    const g = gates[name]; if (!g || shut(g)) return false;
    if (!act(o)) return false;
    g.busy = Date.now(); g.from = Date.now() + GAP; setTimeout(paint, 6050); play('tap'); paint(); return true;
  }
  const free = () => { for (const g of Object.values(gates)) if (g.busy) { g.busy = 0; setTimeout(paint, GAP + 20); } };

  const turnSig = () => (s ? [s.phase, s.round, s.turn, s.need.length > 0].join('|') : '');
  // In the order they came in: secret rolls have high numbers, so the numbers do not tell.
  const came = new Map(); let arrivals = 0;
  const pending = () => { const l = (s && s.dm && s.dm.pending) || []; for (const r of l) if (!came.has(r.n)) came.set(r.n, arrivals++); return [...l].sort((a, b) => came.get(a.n) - came.get(b.n)); };
  function decide(ok) { const r = pending()[0]; if (r) press('roll', { a: 'decide', roll: r.n, ok }); }
  function next() {
    if (!s) return;
    if (s.phase !== 'battle') { if (s.tokens.some((t) => t.side === 'hero')) press('next', { a: 'battle' }); } else press('next', { a: 'next' });
  }
  function undo() { if (s && s.dm && s.dm.canUndo) press('undo', { a: 'undo' }); }

  // ---- drawing ----
  function paint() {
    const inside = !!me; $('#enter').hidden = inside; $('#table').hidden = !inside; $('#lost').hidden = line || !!(note && note.stop) || !started; document.body.classList.toggle('off', !line);
    if (!inside) return paintEnter();
    $('#code').textContent = me.code; const here = room ? room.heroes.filter((h) => !h.away).length : 0, all = room ? room.heroes.length : 0; $('#count').textContent = here === all ? all : `${here}/${all}`;
    if (!s) return;
    if (sel && !token(sel)) { sel = null; ask = null; } if (mode && mode.id && !token(mode.id)) mode = null;
    paintRoll(); paintPanel(); paintOrder(); paintFoot(); paintMode(); paintLog(); marks();
  }

  const canShield = (r) => !!(r.ok && r.dice && !r.crit && (s.dm.guards || []).includes(r.target));
  let shownRoll = null, rollAt = 0; // rollAt: an attack has just taken the place of the panel, so a tap was meant for that
  function rollWords(r) {
    const by = token(r.by), to = token(r.target), a = actionOf(by, r.key), who = by ? by.name : r.name || 'Somebody', k = sheet(to);
    return { by, to, a, who, whom: to ? to.name : r.target ? 'somebody' : '', what: (a && a.name) || r.label || 'Attack', ac: k ? k.ac + ((s.dm.shields || []).includes(r.target) ? 5 : 0) + (r.cover ? 2 : 0) : null, save: a && a.save, sure: a && !a.save && a.hit === null };
  }
  function paintRoll() {
    const list = pending(), r = list[0], g = gate('roll', r ? r.n : null), el = $('#roll');
    if (!r) { put(el, ''); put($('#queue'), ''); shownRoll = null; return; }
    const w = rollWords(r), mod = Number.isFinite(r.mod) ? (r.mod < 0 ? ` − ${-r.mod}` : ` + ${r.mod}`) : '';
    const math = w.sure ? `<b class="total">Sure</b><span class="vs">This one never misses</span>`
      : `<b class="total">${esc(r.total)}</b><span class="vs">${w.save ? `${esc(w.whom)} needs <b>${w.save.dc}</b> to avoid it` : `against armor <b>${w.ac ?? '?'}</b>`}<small>${r.cover ? `Half cover behind ${esc(r.cover)}: +2. ` : ''}${r.adv ? `Advantage, higher of two dice${r.why ? ': ' + esc(r.why) : ''}. ` : r.dis ? `Disadvantage, lower of two dice: ${esc(r.why || 'the target dodges')}. ` : ''}${Number.isFinite(r.d20) ? `Rolled ${r.dice && r.dice.length > 1 && (r.adv || r.dis) ? r.dice.join(' and ') + ', keeps ' : ''}${r.d20}${mod}${r.d20 === 20 && !w.save ? ', a natural 20' : r.d20 === 1 && !w.save ? ', a natural 1' : ''}` : ''}</small></span>`;
    const dmg = r.dmg != null ? `<p class="dmg"><b>${esc(typeof r.dmg === 'object' ? r.dmg.total : r.dmg)}</b> ${w.a && w.a.dmgType ? esc(w.a.dmgType) + ' ' : ''}damage if it ${w.save ? 'fails' : 'hits'}${r.sneak ? ` (${r.sneak} of it Sneak Attack${r.pal ? `, ${esc(r.pal)} is next to the target` : ''})` : ''}${r.weak ? ', and twice that: a weak spot' : ''}${r.crit ? ', dice doubled' : ''}</p>` : '';
    put(el, `<div class="card"><h2>${w.by ? face(w.by) : ''}<span><b>${esc(w.who)}</b> ${w.whom ? `attacks <b>${esc(w.whom)}</b>` : ''}<small>${r.opp ? 'Opportunity attack, as it walks away: ' : ''}${esc(w.what)}</small></span></h2><div class="math">${math}</div>${dmg}${canShield(r) && r.total < w.ac + 5 ? `<p class="wait4">${esc(w.whom)} may still cast Shield. Give them a moment.</p>` : ''}${r.dice ? `<div class="edge">${[['adv', 'Advantage'], ['dis', 'Disadvantage']].map(([k, w]) => `<button type="button" data-do="edge" data-on="${k}" data-k="e-${k}" aria-pressed="${!!r[k]}">${w}</button>`).join('')}</div>${r.adv || r.dis ? `<div class="why" role="group" aria-label="Tell the table why">${(r.adv ? ['Clever idea', 'From behind', 'Off balance'] : ['Bad footing', 'In the dark', 'Distracted']).map((w) => `<button type="button" data-do="why" data-why="${w}" data-k="w-${w}" aria-pressed="${r.why === w}">${w}</button>`).join('')}</div>` : ''}` : ''}
      <div class="verdict">${w.sure ? `<button type="button" class="hit yes only" data-do="hit" data-k="hit"><b>Deal ${esc(r.dmg)} damage ${kbd('H')}</b></button></div></div>` : `<button type="button" class="hit${r.ok ? ' yes' : ''}" data-do="hit" data-k="hit"><b>${w.save ? 'Fails' : 'Hit'} ${kbd('H')}</b><small>${r.ok ? 'Suggested' : '&nbsp;'}</small></button><button type="button" class="miss${r.ok ? '' : ' yes'}" data-do="miss" data-k="miss"><b>${w.save ? 'Saves' : 'Miss'} ${kbd('M')}</b><small>${r.half ? 'half damage' : r.graze ? `still ${r.graze} damage` : ''}${r.ok ? '&nbsp;' : (r.half || r.graze ? ', ' : '') + 'Suggested'}</small></button></div></div>`}`);
    if (shownRoll !== r.n) { if (shownRoll == null) rollAt = Date.now(); shownRoll = r.n; $('#tray').scrollTop = 0; $('#say').textContent = `${w.who} ${w.whom ? 'attacks ' + w.whom : ''}, ${w.what}. ${w.sure ? '' : r.total + '. '}Suggested: ${r.ok ? 'hit' : 'miss'}.`; }
    el.classList.toggle('wait', shut(g));
    put($('#queue'), list.length > 1 ? `<h3>${list.length - 1} more waiting</h3><ol>${list.slice(1).map((x) => { const q = rollWords(x); return `<li><b>${esc(q.who)}</b> ${q.whom ? `attacks <b>${esc(q.whom)}</b>, ` : ''}${esc(q.what)}${q.sure ? '' : `: ${esc(x.total)}`}</li>`; }).join('')}</ol>` : '');
  }

  let askWhat = 'skill:Perception', askDc = 0; document.addEventListener('change', (e) => { if (e.target.id === 'asked') askWhat = e.target.value; if (e.target.id === 'askdc') askDc = +e.target.value; });
  // The answers to a check, until the DM puts them away.
  function paintAsked() { const q = s.dm && s.dm.asked, still = q ? s.tokens.filter((t) => t.side === 'hero' && !t.down && !q.list.some((x) => x.id === t.id) && (q.for || []).includes(t.id)) : []; return q ? `<div class="card asked"><div class="head"><h3>${esc(q.what)}${q.dc ? `, ${q.dc} or more` : ''}</h3><button type="button" class="x" data-do="asked" data-k="qx" aria-label="Close">✕</button></div>${q.list.map((x) => `<div class="ans"><b>${esc(x.name)}: ${x.total}</b>${x.ok === null ? `<button type="button" data-do="answer" data-id="${esc(x.id)}" data-ok="1" data-k="y-${esc(x.id)}">Success</button><button type="button" data-do="answer" data-id="${esc(x.id)}" data-ok="" data-k="n-${esc(x.id)}">Fails</button>` : `<span class="${x.ok ? 'good' : 'poor'}">${x.ok ? 'Success' : 'Fails'}</span>`}</div>`).join('')}${still.length ? `<p>Waiting for ${esc(still.map((t) => t.name).join(', '))}</p>` : ''}</div>` : ''; }
  function paintPanel() {
    const t = token(sel), el = $('#panel'); put($('#answers'), `${s.phase === 'battle' && s.round && !pending().length && s.tokens.some((t) => t.side === 'monster' && t.down) && !s.tokens.some((t) => t.side === 'monster' && !t.down && (!t.hidden || s.order.some((o) => o.id === t.id))) ? '<button type="button" class="wonit" data-do="end" data-why="won" data-k="wonit">All enemies are down: the heroes win!</button>' : ''}` + paintAsked());
    if (!t) { put(el, ''); return; }
    const hero = t.side === 'hero', k = sheet(t), pct = t.max ? Math.max(0, Math.min(100, t.hp / t.max * 100)) : 0;
    const head = `<div class="who">${face(t)}<h2>${esc(t.name)}<small>${hero && k ? esc(k.name) + ', ' : ''}${k ? `armor ${k.ac}, speed ${k.speed * S.FEET} ft` : ''}${t.hidden ? ', hidden' : ''}${awayOf(t.id) ? ', away' : ''}</small></h2><button type="button" class="x" data-do="close" data-k="close" aria-label="Close">✕</button></div>`;
    if (ask && ask.id === t.id && (ask.what === 'remove' || ask.what === 'kick')) {
      put(el, `<div class="card">${head}${question(hero ? `Remove ${t.name} from the game?` : `Take ${t.name} off the map?`, hero ? 'The hero leaves for good. This cannot be undone.' : 'You can undo this.', hero ? 'Remove player' : 'Remove')}</div>`); return;
    }
    if (mode && mode.k === 'target' && mode.id === t.id) {
      const a = actionOf(t, mode.key), list = targets(t, a);
      put(el, `<div class="card">${head}<h3>${esc(a.name)}: at whom?</h3><div class="grid">${list.map((x) => { const d = dist(t, x), wall = s.turn === t.id && s.dm.clear && !s.dm.clear.includes(x.id); return `<button type="button" data-do="target" data-id="${esc(x.id)}" data-k="t-${esc(x.id)}" ${d > a.range || wall ? 'disabled' : ''}>${esc(x.name)}<small>${d > a.range ? 'Too far, ' : wall ? 'No clear line, ' : ''}${d * S.FEET} ft</small></button>`; }).join('') || '<p>Nobody to attack.</p>'}<button type="button" data-do="cancel" data-k="cancel">Cancel ${kbd('Esc')}</button></div></div>`); return;
    }
    const hp = `<div class="hp"><div class="hpbar" role="img" aria-label="${t.hp} of ${t.max} hit points"><i style="width:${pct}%" class="${pct <= 25 ? 'low' : pct <= 50 ? 'mid' : ''}"></i><b>${t.hp} / ${t.max} HP${t.down ? ', down' : ''}</b></div>
      <div class="steps">${[-5, -1, 1, 5].map((n) => `<button type="button" data-do="hp" data-by="${n}" data-k="hp${n}" aria-label="${n < 0 ? 'Lose' : 'Gain'} ${Math.abs(n)}">${n < 0 ? '−' : '+'}${Math.abs(n)}</button>`).join('')}</div>
      <div class="typed"><input data-k="amount" id="amount" inputmode="numeric" autocomplete="off" maxlength="3" placeholder="Amount" aria-label="Amount of hit points"><button type="button" data-do="hurt" data-k="hurt">Hurt</button><button type="button" data-do="heal" data-k="heal">Heal</button></div></div>`;
    const wait = s.phase === 'battle' && s.turn !== t.id;
    const acts = hero || t.down || !k ? '' : `<h3>Actions<small>${wait ? 'Not its turn' : [s.dm.acted ? 'Already acted' : '', s.phase === 'battle' && s.dm.left != null ? `${s.dm.left} square${s.dm.left === 1 ? '' : 's'} left to walk` : ''].filter(Boolean).join(', ')}</small></h3><div class="grid">${k.actions.map((a) => `<button type="button" class="action" data-do="use" data-key="${a.key}" data-k="u-${a.key}">${esc(a.name)}<small>${a.hit != null ? `+${a.hit} to hit, ` : ''}${a.dmg ? esc(a.dmg) + ', ' : ''}${a.type === 'self' ? ((t.tags || []).includes('free') ? 'Done: nobody can strike it' : 'Bonus action') : a.range * S.FEET + ' ft'}${a.uses ? `, ${a.uses} uses` : ''}</small></button>`).join('')}</div>`;
    const need = s.phase === 'battle' && s.need.includes(t.id) ? `<button type="button" class="wide" data-do="init" data-id="${esc(t.id)}" data-k="init">Roll for the turn order</button>` : '';
    const askFor = hero && !t.down ? `<div class="askfor"><select id="asked" data-k="asked" aria-label="Which roll">${[...Object.keys(S.SKILLS), ...Object.entries(S.ABILITIES).map(([k, w]) => [k, w])].map((x) => { const v = Array.isArray(x) ? 'stat:' + x[0] : 'skill:' + x, w = Array.isArray(x) ? x[1] : x; return `<option value="${v}"${v === askWhat ? ' selected' : ''}>${esc(w)}</option>`; }).join('')}</select><select id="askdc" data-k="askdc" aria-label="How hard">${[[0, 'I decide'], [10, 'Easy, 10'], [15, 'Medium, 15'], [20, 'Hard, 20']].map(([v, w]) => `<option value="${v}"${v === askDc ? ' selected' : ''}>${w}</option>`).join('')}</select><button type="button" data-do="askfor" data-id="${esc(t.id)}" data-k="a1">Ask ${esc(t.name)}</button><button type="button" data-do="askfor" data-id="all" data-k="a2">Ask all</button></div>` : '';
    put(el, `<div class="card">${head}${need}${hp}${askFor}${acts}${s.phase === 'battle' && !t.down ? `<div class="next2"><span>Next attack</span>${[['adv', 'Advantage'], ['dis', 'Disadvantage']].map(([k, w]) => `<button type="button" data-do="grant" data-on="${k}" data-k="g-${k}" aria-pressed="${t.edge === k}">${w}</button>`).join('')}</div>${t.edge ? `<div class="why">${(t.edge === 'adv' ? ['Clever idea', 'From behind', 'Off balance'] : ['Bad footing', 'In the dark', 'Distracted']).map((w) => `<button type="button" data-do="grantwhy" data-why="${w}" data-k="gw-${w}" aria-pressed="${t.edgeWhy === w}">${w}</button>`).join('')}</div>` : ''}` : ''}<div class="grid tools"><button type="button" data-do="move" data-k="move">Move</button><button type="button" data-do="place" data-k="place">Place anywhere</button>${hero ? '' : `<button type="button" data-do="hide" data-k="hide">${t.hidden ? 'Show' : 'Hide'}</button>`}<button type="button" class="danger" data-do="${hero ? 'kick' : 'remove'}" data-k="remove">${hero ? 'Remove player' : 'Remove'}</button></div></div>`);
  }
  // `yes` does nothing in the first moment, so a double tap on Remove is not an answer.
  const question = (title, text, yes) => `<div class="ask" role="alertdialog" aria-label="${esc(title)}"><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="grid"><button type="button" class="danger full" data-do="yes" data-k="yes">${esc(yes)}</button><button type="button" data-do="no" data-k="no">Keep</button></div></div>`;
  const targets = (t, a) => s.tokens.filter((x) => x.id !== t.id && !x.down && (a.type === 'heal' ? x.side === t.side : x.side !== t.side)).sort((p, q) => dist(t, p) - dist(t, q));

  function paintOrder() {
    const battle = s.phase === 'battle', el = $('#order'), rank = new Map(s.order.map((o) => [o.id, o.late ? '↓' : o.roll])), holds = new Set(s.order.filter((o) => o.held).map((o) => o.id));
    const list = battle ? [...s.order.map((o) => token(o.id)), ...s.tokens.filter((t) => !rank.has(t.id))].filter(Boolean).sort((a, b) => s.need.includes(b.id) - s.need.includes(a.id)) : [...s.tokens].sort((a, b) => (a.side === 'hero' ? 0 : 1) - (b.side === 'hero' ? 0 : 1));
    const none = !s.tokens.some((t) => t.side === 'hero');
    const row = (t) => {
      const need = battle && s.need.includes(t.id), now = battle && s.turn === t.id, nx = battle && s.next === t.id && !now;
      const st = [t.down ? ((t.tags || []).includes('dead') ? 'Dead' : (t.tags || []).includes('stable') ? 'Down, stable' : (t.tags || []).includes('dying') ? `Dying${t.saves ? `, ${t.saves.ok} good and ${t.saves.bad} bad` : ''}` : 'Down') : '', now ? 'Now' : nx ? 'Next' : '', need ? 'Has to roll' : '', battle && holds.has(t.id) ? 'Holding' : '', t.hidden ? 'Hidden' : '', awayOf(t.id) ? 'Away' : ''].filter(Boolean).join(', ');
      return `<li class="${now ? 'now' : ''}${t.down ? ' down' : ''}${t.hidden ? ' hid' : ''}${need ? ' need' : ''}"><button type="button" class="row" data-do="pick" data-id="${esc(t.id)}" data-k="o-${esc(t.id)}" aria-pressed="${sel === t.id}">${face(t)}<span class="n"><b>${esc(t.name)}</b>${st ? `<small>${esc(st)}</small>` : ''}</span><span class="h">${t.hp}<small>/${t.max}</small></span>${battle ? `<span class="r" title="Turn order roll">${rank.has(t.id) ? rank.get(t.id) : '–'}</span>` : ''}</button>${need ? `<button type="button" data-do="init" data-id="${esc(t.id)}" data-k="i-${esc(t.id)}" aria-label="Roll for ${esc(t.name)}">Roll</button>` : ''}</li>`;
    };
    const quit = ask && ask.what === 'peace';
    const was = el.scrollTop; const changed = put(el, `<div class="head"><h3>${battle ? (!s.round ? 'Rolling for turns' : `Round ${s.round}`) : 'On the map'}</h3>${battle ? '<button type="button" data-do="peace" data-k="peace">End battle</button>' : s.tokens.some((t) => t.side === 'hero' && !t.down) && s.tokens.some((t) => t.side === 'monster' && !t.down && !t.hidden) ? '<button type="button" data-do="ambush" data-k="ambush">Surprise attack</button>' : ''}</div>${quit ? `<div class="ask" role="alertdialog" aria-label="How does it end?"><h3>How does it end?</h3><p>The TV tells everybody. You can undo this.</p><div class="grid">${s.tokens.some((t) => t.side === 'hero' && !t.down) ? '<button type="button" data-do="end" data-why="won" data-k="e1">The heroes win</button>' : '<button type="button" data-do="end" data-why="lost" data-k="e1">The heroes fall<small>Captured, saved, or worse: you tell it</small></button>'}<button type="button" data-do="end" data-why="flee" data-k="e2">The enemies flee<small>They leave the map</small></button><button type="button" data-do="end" data-k="e3">Just stop</button><button type="button" data-do="no" data-k="no">Keep fighting</button></div></div>` : ''}
      ${none ? `<div class="empty"><b>No players yet</b><p>They scan the code, or type ${esc(me.code)}.</p><button type="button" class="gold" data-do="invite" data-k="inv">Show the code</button></div>` : ''}<ul>${list.map(row).join('')}</ul>`);
    if (changed) { el.scrollTop = was; const now = el.querySelector('.now'); if (now && el._turn !== s.turn) now.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } el._turn = s.turn;
  }

  function paintFoot() {
    const battle = s.phase === 'battle', g = gate('next', turnSig()), u = gate('undo', 0), heroes = s.tokens.some((t) => t.side === 'hero'), can = !!(s.dm && s.dm.canUndo), nx = token(s.next), early = battle && !s.round && s.need.length; // `next` then starts the fight without those who did not roll
    const word = !battle ? 'Start battle' : early ? 'Start anyway' : 'Next turn', sub = !battle ? (heroes ? 'Everybody rolls for a turn' : 'Needs a player') : early ? 'Not rolled: ' + s.need.map(nameOf).join(', ') : token(s.turn) && token(s.turn).down ? `Rolls the death save for ${token(s.turn).name}` : nx ? `Then: ${nx.name}` : '';
    put($('#foot'), `<button type="button" data-do="undo" data-k="undo" ${can ? '' : 'disabled'}><b>Undo ${kbd('U')}</b></button><button type="button" class="next" data-do="next" data-k="next" ${!battle && !heroes ? 'disabled' : ''}><b>${word} ${kbd('N')}</b><small>${esc(sub)}</small></button>`);
    $('#foot .next').classList.toggle('wait', !!shut(g)); $('#foot [data-do=undo]').classList.toggle('wait', !!shut(u));
  }

  function paintMode() {
    const el = $('#mode'); el.hidden = !mode; if (!mode) return;
    const t = token(mode.id), text = mode.k === 'spawn' ? `${S.MONSTERS[mode.kind].name}: tap a free square. Each tap adds one.` : mode.k === 'target' ? `${t.name}, ${actionOf(t, mode.key).name}: tap a target` : mode.free ? `Tap any free square for ${t.name}` : `Tap where ${t.name} walks to`;
    put(el, `<span role="status">${esc(text)}</span><button type="button" data-do="cancel" data-k="mode">${mode.k === 'spawn' ? 'Done' : 'Cancel'} ${kbd('Esc')}</button>`);
  }
  let marked = '';
  let walked = 'null';
  function marks() {
    if (!board) return;
    const r = pending()[0], t = token(sel); let ids = null;
    if (mode && mode.k === 'target') { const a = actionOf(t, mode.key); ids = targets(t, a).filter((x) => dist(t, x) <= a.range).map((x) => x.id); } else if (t) ids = [t.id]; else if (r) ids = [r.by, r.target].filter((id) => token(id));
    const k = JSON.stringify(ids); if (k !== marked) { marked = k; board.mark(ids); }
    const foe = token(s.turn), walk = (!mode || (mode.k === 'move' && !mode.free && mode.id === s.turn)) && !r && s.dm && s.dm.reach && foe && foe.side === 'monster' && (!sel || sel === s.turn) ? s.dm.reach : null, w = JSON.stringify(walk); if (w !== walked) { walked = w; board.reach(walk); } // where the monster whose turn it is can still go
  }

  // ---- the log ----
  function say(html) { log.unshift(html); if (log.length > 60) log.pop(); }
  const logHtml = () => (log.length ? `<ul>${log.map((x) => `<li>${x}</li>`).join('')}</ul>` : '<p>Rolls and events show up here.</p>');
  function paintLog() { put($('#log'), `<div class="head"><h3>Log</h3></div>${logHtml()}`); if (view === 'log') put($('#dlgbody'), logHtml()); }
  const coming = [];
  function heard(ev) {
    if (!ev || typeof ev !== 'object') return;
    if (board) try { board.event(ev); } catch (e) { console.error(e); }
    const n = (id) => `<b>${esc(nameOf(id))}</b>`;
    if (ev.e === 'roll') {
      const r = ev.ROLL || (ev.roll && typeof ev.roll === 'object' ? ev.roll : ev), what = esc(r.label || '');
      if (r.by === 'dm') { if (myRoll === 'wait') { myRoll = { ...r, secret: mySecret }; play('dice'); if (view === 'dice') paintDice(); } say(`<b>You</b> rolled ${what}: <b>${esc(r.total)}</b>${mySecret ? ' (secret)' : ''}`); mySecret = false; }
      else say(`${r.again ? `<b>You</b> ${r.again === 'plain' ? 'took that back' : `gave ${r.again === 'adv' ? 'advantage' : 'disadvantage'}`}: ` : ''}<b>${esc(token(r.by) ? nameOf(r.by) : r.name || 'Somebody')}</b> ${r.target ? `rolls on ${n(r.target)}, ` : 'rolled '}${what}${r.total != null ? `: <b>${esc(r.total)}</b>` : ''}${r.crit ? ', a critical hit: dice doubled' : ''}${r.dice && r.dice.length > 1 && (r.adv || r.dis) ? ` (dice ${r.dice.join(' and ')}, ${r.adv ? 'the higher' : 'the lower'})` : ''}`);
      if (r.target && r.by !== 'dm') play('soon');
    } else if (ev.e === 'hit') say(ev.by ? `${n(ev.by)} hit ${n(ev.target)} for <b>${esc(ev.dmg)}</b>` : `${n(ev.target)} lost <b>${esc(ev.dmg)}</b> HP`);
    else if (ev.e === 'miss') say(ev.by ? `${n(ev.by)} missed ${n(ev.target)}` : `${n(ev.target)} was missed`);
    else if (ev.e === 'heal') say(`${n(ev.target)} got <b>${esc(ev.n)}</b> HP back`);
    else if (ev.e === 'down') say(`${n(ev.id)} is down`);
    else if (ev.e === 'turn') say(`Round ${esc(ev.round)}: ${n(ev.id)}'s turn`);
    else if (ev.e === 'shield') say(`${n(ev.id)} casts Shield: armor +5`);
    else if (ev.e === 'save') say(ev.end ? `${n(ev.id)} ${{ up: 'rolled a 20 and is back up', stable: 'is stable', dead: 'has died' }[ev.end]}` : `${n(ev.id)}, death saves: ${ev.ok} good, ${ev.bad} bad`);
    else if (ev.e === 'answer') say(`<b>${esc(ev.name)}</b>, ${esc(ev.what)} ${ev.total}: ${ev.ok ? 'success' : 'fails'}`);
    else if (ev.e === 'ask') say(`<b>You</b> asked ${n(ev.id)} for ${esc(ev.what)}`);
    else if (ev.e === 'self') say(`${n(ev.id)}: ${esc(ev.name)}`);
    else if (ev.e === 'hold') say(`${n(ev.id)} holds, and acts at the bottom of the list`);
    else if (ev.e === 'init') say(`<b>${esc(token(ev.id) ? nameOf(ev.id) : ev.name || 'Somebody')}</b> rolled <b>${esc(ev.roll)}</b> for the turn order`);
    else if (ev.e === 'battle') say(ev.surprise ? 'A surprise attack! The enemies roll twice and keep the lower' : 'The battle starts'); else if (ev.e === 'cheer') { say(`<b>${esc(ev.name)}</b> calls: ${esc(ev.text)}`); toast(`${ev.name}: “${ev.text}”`); } else if (ev.e === 'peace') say(ev.why === 'flee' ? 'The enemies ran away. The battle is over' : ev.why === 'won' ? 'The heroes won the battle' : ev.why === 'lost' ? 'The heroes fell. The battle is over' : 'The battle is over');
    else if (ev.e === 'door') say(ev.open ? 'A door opened' : 'A door closed'); else if (ev.e === 'undo') say('You took back the last step');
    else if (ev.e === 'gone' || ev.e === 'spawn') coming.push({ id: ev.id, name: nameOf(ev.id), was: !!token(ev.id) }); // the next state tells what it was: hiding and showing look the same here
  }

  // ---- the first screen ----
  const ERR = { room: 'There is no game with that code.', key: 'That key does not work.', taken: 'Somebody already runs that game. Use the private key to take over.', slow: 'Too many tries. Wait a minute.', full: 'The server is full. Try again later.' };
  let started = false, failed = false, enterAt = 0; // failed: the server could not be reached yet
  function paintEnter() {
    if (!started) { put($('#enter'), `<div class="box"><h1>Table Cast</h1><p class="big">${failed ? 'Cannot reach the game. Trying again…' : 'Connecting…'}</p></div>`); return; }
    if (note && note.stop) { put($('#enter'), `<div class="box"><h1>${esc(note.title)}</h1><p class="big">${esc(note.text)}</p>${note.btns.map(([d, w], i) => `<button type="button" class="wide${i ? '' : ' gold'}" data-do="${d}">${esc(w)}</button>`).join('')}</div>`); return; }
    put($('#enter'), `<div class="box"><h1>Table Cast</h1><p class="big">Run the game as dungeon master</p>
      ${note ? `<p class="note" role="alert">${esc(note.text)}${note.back ? ' <button type="button" data-do="goback">Go back to my game</button>' : ''}</p>` : ''}
      ${ASKED ? `<form data-form="code"><input type="hidden" id="incode" value="${ASKED}"><button class="wide gold start">Run game ${ASKED}</button></form>` : `<form data-form="host" class="first"><button class="wide gold start" data-k="host">Start a new game</button><label for="gname">Its name, if you want one</label><input id="gname" data-k="gname" maxlength="24" autocomplete="off" placeholder="The Lost Crypt"></form>
      <form data-form="code"><h2><label for="incode">Is there a room code already?</label></h2><p>For example on the TV. You get the empty seat.</p><div class="line"><input id="incode" data-k="incode" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="1234"><button>Run this game</button></div></form>`}
      <form data-form="key"><h2><label for="inkey">Moving to this device?</label></h2><p>Type the private key from your other device.</p><div class="line"><input id="inkey" data-k="inkey" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234"><button>Take over</button></div></form>
      <p class="players"><button type="button" data-do="home"><svg class="home" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5M6 9.5V20h12V9.5M10 20v-6h4v6"/></svg> Home page</button></p></div>`);
  }
  const stop = (title, text, btns) => { note = { stop: true, title, text, btns }; };
  const cleanKey = (v) => { const m = /key=([a-z0-9]{6})/i.exec(v); return (m ? m[1] : v.replace(/[^a-z0-9]/gi, '')).toUpperCase(); };
  function out() { me = room = s = null; sel = mode = sent = ask = null; view = null; showKey = 0; log.length = 0; coming.length = 0; for (const k of Object.keys(gates)) delete gates[k]; for (const el of ['#roll', '#queue', '#panel', '#order', '#foot', '#log']) put($(el), ''); shownRoll = null; closeDlg(); if (board) { board.destroy(); board = null; } marked = ''; }
  const gone = () => stop('This game is gone', 'The server does not know it any more.', [['fresh', 'Start or join another game']]);
  const moved = () => stop('The DM seat moved', 'Another device runs the game now. The key still works here, so you can take the seat back.', lastKey ? [['retake', 'Take it back'], ['fresh', 'Do something else']] : [['fresh', 'Type the key or start a new game']]);

  // ---- talking to the server ----
  const on = {
    open({ seated }) {
      line = true; started = true;
      if (seated) { if (wantKey) { if (me && wantKey === me.key) wantKey = null; else { backKey = me && me.key; line = false; out(); net.forget(); return; } } } // another room's key was opened here
      else if (wantKey) { const k = wantKey; wantKey = null; checking = null; net.send({ t: 'dm', key: k }); }
      else if (checking) net.send({ t: 'peek', code: checking });
      free(); paint();
    },
    lost() { line = false; failed = true; paint(); },
    you(m) { if (ASKED) { ASKED = ''; history.replaceState(null, '', location.pathname); } const same = me && me.code === m.code; if (!same) { out(); note = null; } me = m; lastKey = m.key || lastKey; checking = null; note = null; if (!wantKey) backKey = null; const f = $('#enter'); f.innerHTML = ''; f._html = null; net.awake(); paint(); },
    room(m) { const was = room; room = m; if (was) for (const h of m.heroes) if (!was.heroes.some((x) => x.id === h.id)) say(`<b>${esc(h.name)}</b> joined`); if (view === 'invite' || view === 'people') paintDlg(); paint(); },
    s(m) {
      const was = s; s = m; sent = null; if (was && was.turn !== m.turn) { if (mode && mode.k !== 'spawn') mode = null; const now = token(m.turn), old = token(was.turn); if (sel && sel === was.turn && old && old.side === 'monster') sel = now && now.side === 'monster' ? now.id : null; } // the panel goes on to the next monster if (gates.undo) gates.undo.busy = 0;
      for (const c of coming.splice(0)) { const t = token(c.id); if (!t) say(`<b>${esc(c.name)}</b> left the map`); else if (t.side === 'monster') say(`<b>${esc(t.name)}</b> ${t.hidden ? 'is out of sight' : c.was ? 'can be seen now' : 'appeared'}`); }
      const t = token(s.turn); if (was && was.turn !== s.turn && t && t.side === 'monster' && !mode && !ask && !typing() && matchMedia('(min-width: 760px)').matches) sel = t.id; // its actions are ready
      paint(); // first: a hidden box has no size for the map
      if (!board && lib('BOARD')) try { board = BOARD.create($('#board'), { mode: 'dm', onTap }); } catch (e) { console.error(e); }
      $('#nomap').hidden = !!board; $('#zoom').hidden = !board; if (board) { try { board.state(s); } catch (e) { console.error(e); } marks(); }
    },
    ev: heard,
    peek(m) { if (!checking || m.code !== checking) return; checking = null; if (m.ok) moved(); else gone(); paint(); },
    err(code) {
      free();
      if (!me) { enterAt = 0; if (note && note.stop && code === 'key') gone(); else note = { text: ERR[code] || 'That did not work. Try again.', back: backKey && code === 'key' }; checking = null; paint(); return; }
      const was = mode && mode.k === 'spawn' ? mode : sent && sent.mode, square = code === 'blocked' && was && (was.free || was.k === 'spawn'), sight = code === 'blocked' && was && was.k === 'target';
      if (sent && Date.now() - sent.at < 3000) { if (!mode) mode = sent.mode; sent = null; }
      play('error'); toast(square ? 'Pick open floor with nobody on it. A door must be open.' : sight ? 'No clear line to that target' : { far: 'Too far', blocked: 'Something is in the way', used: 'Already used', down: 'Not while down', turn: 'Not their turn', slow: 'Slow down a little', no: 'Not possible now', bad: 'That did not work' }[code] || 'That did not work', true); paint();
    },
    bye({ other }) {
      const code = me && me.code, live = line;
      out();
      if (leaving) { leaving = false; lastKey = null; note = null; } else if (other) { line = false; stop('Open in another tab', 'This game runs in another tab of this browser.', [['again', 'Use this tab']]); }
      else if (live) moved(); else { checking = code; stop('Looking for your game', 'One moment.', []); } // open() comes next and asks which it is
      paint();
    },
  };

  // ---- taps on the map ----
  let mapAt = 0;
  function onTap(x, y, id) {
    if (!s || !line) return;
    if (Date.now() - mapAt < 350 || Date.now() - rollAt < 600) return; mapAt = Date.now(); // the second half of a double tap
    if (mode) {
      if (mode.k === 'target') { const t = token(id), a = actionOf(token(mode.id), mode.key); if (t && targets(token(mode.id), a).some((q) => q.id === t.id)) attack(id); else toast('Tap one of the marked targets'); return; }
      if (mode.k === 'spawn') act({ a: 'spawn', kind: mode.kind, x, y }); else use({ a: 'move', id: mode.id, x, y, free: !!mode.free });
      return;
    }
    const lit = walked !== 'null' && JSON.parse(walked).some(([a, b]) => a === x && b === y), who = id && token(id);
    if (lit && (!who || (who.down && who.side === 'monster'))) { act({ a: 'move', id: s.turn, x, y }); return; } // a lit square: the monster whose turn it is walks there, over a body or through a door too
    if (id && token(id)) { sel = id; ask = null; paint(); return; }
    const m = lib('MAPS') && MAPS[s.map];
    if (m && (m.tiles[y] || '')[x] === '+') { act({ a: 'door', x, y }); return; }
    sel = null; if (ask && ask.id) ask = null; paint();
  }
  // Sends what the mode was for. If the server says no, the mode comes back.
  function use(o) { sent = { mode, at: Date.now() }; mode = null; if (!act(o)) { mode = sent.mode; sent = null; } paint(); }
  const attack = (id) => { if (mode && mode.k === 'target') use({ a: 'use', id: mode.id, key: mode.key, target: id }); };

  // ---- windows over the page ----
  const dlg = $('#dlg'), inner = $('#dlgin');
  // An open window covers everything outside it, so messages move into it.
  function over() { (dlg.open ? dlg : document.body).append($('#lost'), $('#toast')); }
  function openDlg(name) { view = name; myRoll = null; showKey = 0; ask = null; inner._html = null; paintDlg(); if (!dlg.open) dlg.showModal(); over(); }
  function closeDlg() { view = null; showKey = 0; ask = null; if (dlg.open) dlg.close(); }
  dlg.addEventListener('close', () => { over(); if (!dlg.open) put(inner, ''); // the private key must not stay in the page
    if (view) { view = null; showKey = 0; if (ask) ask = null; paint(); } });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDlg(); });
  const base = () => ((room && room.base) || location.origin).replace(/\/$/, '');
  const qr = (text) => { try { return lib('QR') ? QR.svg(text) : ''; } catch { return ''; } };
  function paintDlg() {
    if (!view || !me) return;
    const title = { invite: 'Invite', people: 'Players', monster: 'Add a monster', dice: 'Dice', log: 'Log' }[view];
    let body = '';
    if (view === 'invite') {
      const url = `${base()}/?code=${me.code}`, dm = `${base()}/dm#key=${me.key}`, link = (u, k) => `<div class="line"><span class="url">${esc(u)}</span><button type="button" data-do="copy" data-copy="${esc(u)}" data-k="copy-${k}">Copy</button></div>`;
      body = `${showKey ? '' : `<form data-form="title" class="title"><label for="title">Name of this game</label><div class="line"><input id="title" data-k="title" maxlength="24" autocomplete="off" placeholder="No name yet" value="${esc(room ? room.name || '' : '')}"><button data-k="titlego">Save</button></div></form><section class="inv"><h3>For players</h3>${qr(url)}<b class="huge">${esc(me.code)}</b><p>Scan it, type the code on the home page, or send this link:</p>${link(url, 'p')}<h3>For the TV</h3>${link(`${base()}/tv?code=${me.code}`, 't')}</section>`}
        <section class="inv private"><h3>For the dungeon master</h3>${showKey ? `<p class="warn">Not for players. Whoever has this runs the game.</p>${qr(dm)}<b class="huge">${esc(me.key)}</b><p>Scan it with your other device, or open this link there. The game then moves to it.</p>${link(dm, 'd')}<button type="button" class="wide" data-do="hidekey" data-k="key">Hide it</button>` : `<p>Run the game from another device. Private: not for players or the TV.</p><button type="button" class="wide" data-do="showkey" data-k="key">Show the DM square and link</button>`}</section>`;
    } else if (view === 'people') {
      const list = room ? room.heroes : [];
      body = (list.length ? `<ul class="people">${list.map((h) => (ask && ask.id === h.id ? `<li>${question(`Remove ${h.name} from the game?`, 'The hero leaves for good. This cannot be undone.', 'Remove player')}</li>` : `<li>${face({ kind: h.cls, side: 'hero', color: h.color, name: h.name })}<span class="n"><b>${esc(h.name)}</b><small>${esc(S.CLASSES[h.cls] ? S.CLASSES[h.cls].name : '')}, ${h.away ? 'away' : 'here'}</small></span><button type="button" class="danger" data-do="kickhere" data-id="${esc(h.id)}" data-k="k-${esc(h.id)}">Remove</button></li>`)).join('')}</ul>` : '<p>No players yet.</p>')
        + `<p>${room && room.tvs ? `${room.tvs} TV${room.tvs > 1 ? 's' : ''} watching.` : 'No TV is watching.'}</p>` + (ask && ask.what === 'leave' ? question('Leave the DM seat?', 'The game stays. Anybody with the room code can then run it.', 'Leave the seat') : '<button type="button" class="wide" data-do="leave" data-k="leave">Leave the DM seat</button>');
    } else if (view === 'monster') body = `<p>Pick one, then tap a square.</p><div class="kinds">${Object.entries(S.MONSTERS).map(([k, m]) => `<button type="button" data-do="kind" data-kind="${k}" data-k="m-${k}">${face({ kind: k, name: m.name })}<b>${esc(m.name)}</b><small>${m.hp} HP, armor ${m.ac}</small></button>`).join('')}</div>`;
    else if (view === 'dice') body = '<div id="dicebox"></div>'; 
    put(inner, `<div class="top"><h2>${title}</h2><button type="button" class="x" data-do="closedlg" data-k="closedlg" aria-label="Close">✕</button></div><div id="dlgbody" class="v-${view}">${body}</div>`);
    if (view === 'dice') paintDice(); if (view === 'log') put($('#dlgbody'), logHtml());
  }
  // The clipboard needs https; on home Wi-Fi the old way still works.
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch { /* the old way */ }
    const a = document.createElement('textarea'); a.value = t; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;opacity:0'; (dlg.open ? dlg : document.body).append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not here */ } a.remove(); return ok;
  }
  const formula = () => `${dice.n}d${dice.d}${dice.mod ? (dice.mod > 0 ? '+' : '') + dice.mod : ''}`;
  function paintDice() {
    const el = $('#dicebox'); if (!el) return; const r = myRoll && myRoll !== 'wait' ? myRoll : null;
    const step = (k, name, v) => `<div class="step"><span>${name}</span><button type="button" data-do="step" data-f="${k}" data-by="-1" data-k="${k}-" aria-label="${name}: less">−</button><b>${v}</b><button type="button" data-do="step" data-f="${k}" data-by="1" data-k="${k}+" aria-label="${name}: more">+</button></div>`;
    put(el, `<div class="result" role="status">${r ? `<b>${esc(r.total)}</b><small>${esc(r.label || formula())}${r.secret ? ', only you see this' : ''}</small>` : `<b>${myRoll === 'wait' ? '…' : '?'}</b><small>${formula()}</small>`}</div>
      <div class="kindsd">${[4, 6, 8, 10, 12, 20, 100].map((d) => `<button type="button" data-do="die" data-d="${d}" data-k="d${d}" aria-pressed="${dice.d === d}">d${d}</button>`).join('')}</div>${step('n', 'How many', dice.n)}${step('mod', 'Add', dice.mod > 0 ? '+' + dice.mod : dice.mod)}
      <label class="check"><input type="checkbox" data-do="secret" data-k="secret" ${dice.secret ? 'checked' : ''}> Secret: only you see the result</label><button type="button" class="wide gold" data-do="roll" data-k="roll">Roll ${formula()}</button>`);
  }

  // ---- every button ----
  const setAsk = (what, id) => { ask = { what, id }; askAt = Date.now(); };
  function amount(sign) { const i = $('#amount'), n = Math.floor(+i.value.trim()); if (!i.value.trim() || !(n > 0)) { toast('Type a number first'); i.focus(); return; } if (act({ a: 'hp', id: sel, by: sign * Math.min(n, 999) })) i.value = ''; }
  const DO = {
    copy(el) { copyText(el.dataset.copy).then((ok) => toast(ok ? 'Link copied' : 'Could not copy. Press and hold the link instead.')); },
    home() { if (!DEMO) location.href = './?home'; }, // the DM seat stays: /dm comes back to it
    fresh() { note = null; lastKey = null; }, retake() { net.send({ t: 'dm', key: lastKey }); }, goback() { net.send({ t: 'dm', key: backKey }); }, again() { note = null; started = false; net.connect(); },
    invite() { openDlg('invite'); }, people() { openDlg('people'); }, monster() { openDlg('monster'); }, dice() { openDlg('dice'); }, log() { openDlg('log'); }, closedlg: closeDlg,
    why(b) { const r = pending()[0]; if (r) act({ a: 'edge', roll: r.n, on: r.adv ? 'adv' : 'dis', why: b.dataset.why }); }, askfor(b) { const [k, v] = askWhat.split(':'); act({ a: 'ask', id: b.dataset.id, [k]: v, dc: askDc || null }); sel = null; }, answer(b) { act({ a: 'answer', id: b.dataset.id, ok: !!b.dataset.ok }); }, asked() { act({ a: 'asked' }); }, grant(b) { const t = token(sel); if (t) act({ a: 'grant', id: t.id, on: t.edge === b.dataset.on ? null : b.dataset.on }); }, grantwhy(b) { const t = token(sel); if (t && t.edge) act({ a: 'grant', id: t.id, on: t.edge, why: b.dataset.why }); }, edge(b) { const r = pending()[0]; if (r) act({ a: 'edge', roll: r.n, on: r[b.dataset.on] ? null : b.dataset.on }); }, hit() { decide(true); }, miss() { decide(false); }, next, undo,
    pick(b) { const id = b.dataset.id; if (mode && mode.k === 'target' && token(id) && b.closest('#order')) { onTap(token(id).x, token(id).y, id); return; } sel = sel === id && !mode ? null : id; mode = null; ask = null; if (sel && board) board.focus(sel); if (sel) setTimeout(() => $('#panel').scrollIntoView({ block: 'nearest' }), 0); },
    close() { sel = null; mode = null; ask = null; }, cancel() { mode = null; }, zoom(b) { if (!board) return; if (b.dataset.by) board.zoom(+b.dataset.by); else board.fit(); },
    hp(b) { act({ a: 'hp', id: sel, by: +b.dataset.by }); }, hurt() { amount(-1); }, heal() { amount(1); },
    use(b) { const t = token(sel), a = t && actionOf(t, b.dataset.key); if (!a) return; if (a.range === 0 || a.type === 'self') act({ a: 'use', id: t.id, key: a.key, target: t.id }); else mode = { k: 'target', id: t.id, key: a.key }; },
    target(b) { attack(b.dataset.id); },
    move() { mode = { k: 'move', id: sel, free: false }; }, place() { mode = { k: 'move', id: sel, free: true }; },
    hide() { const t = token(sel); if (t) act({ a: 'hide', id: t.id, on: !t.hidden }); }, init(b) { act({ a: 'init', id: b.dataset.id }); },
    ambush() { act({ a: 'battle', surprise: true }); }, end(b) { if (Date.now() - askAt < 500) return; ask = null; act({ a: 'peace', why: b.dataset.why || null }); }, remove() { setAsk('remove', sel); }, kick() { setAsk('kick', sel); }, kickhere(b) { setAsk('kick', b.dataset.id); }, peace() { sel = null; setAsk('peace'); $('#order').scrollTop = 0; }, leave() { setAsk('leave'); },
    no() { ask = null; },
    yes() {
      if (!ask || !line || Date.now() - askAt < GAP) return; const q = ask; ask = null;
      if (q.what === 'remove') act({ a: 'remove', id: q.id }); else if (q.what === 'kick') net.send({ t: 'kick', id: q.id }); else if (q.what === 'peace') act({ a: 'peace' }); else if (q.what === 'leave') { leaving = true; net.leave(); }
    },
    kind(b) { mode = { k: 'spawn', kind: b.dataset.kind }; sel = null; closeDlg(); },
    showkey() { showKey = Date.now(); const at = showKey; setTimeout(() => { if (showKey === at) { showKey = 0; paintDlg(); } }, 60000); }, hidekey() { showKey = 0; },
    die(b) { dice.d = +b.dataset.d; myRoll = null; }, step(b) { const f = b.dataset.f, v = dice[f] + +b.dataset.by; dice[f] = f === 'n' ? Math.max(1, Math.min(10, v)) : Math.max(-20, Math.min(20, v)); myRoll = null; },
    secret(b) { dice.secret = b.checked; }, roll() { if (myRoll === 'wait' && Date.now() - askAt < 3000) return; askAt = Date.now(); mySecret = dice.secret; if (act({ a: 'dice', d: formula(), secret: dice.secret })) myRoll = 'wait'; },
  };
  const OFFLINE = new Set(['copy', 'home', 'close', 'cancel', 'closedlg', 'no', 'log', 'invite', 'people', 'showkey', 'hidekey', 'pick', 'zoom', 'again', 'fresh']);
  // Buttons move and change after a tap, so the second half of a double tap must not press what came in their place.
  const AGAIN = new Set(['hp', 'step', 'zoom']), ENTER = new Set(['host', 'retake', 'goback']);
  let tapAt = 0;
  const enterOnce = () => { if (Date.now() - enterAt < 1500) return false; enterAt = Date.now(); return true; };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-do]'); if (!b || b.disabled || !DO[b.dataset.do]) return;
    if (Date.now() - tapAt < 350 || (e.isTrusted && Date.now() - rollAt < 600)) return; if (!AGAIN.has(b.dataset.do)) tapAt = Date.now();
    try { if (lib('SOUND')) SOUND.unlock(); } catch { /* sound is extra */ }
    if (!line && !OFFLINE.has(b.dataset.do)) { toast('No connection yet'); return; }
    if (ENTER.has(b.dataset.do) && !enterOnce()) return;
    DO[b.dataset.do](b); if (view) paintDlg(); paint();
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target.dataset.form; if (!f) return; if (!line) { toast('No connection yet'); return; }
    if (f === 'title') { if (net.send({ t: 'name', name: $('#title').value })) toast($('#title').value.trim() ? 'Name saved' : 'Name removed'); return; }
    if (f === 'host') { if (enterOnce()) { note = null; net.send({ t: 'host', as: 'dm', name: $('#gname').value }); } }
    else if (f === 'code') { const c = $('#incode').value.trim(); if (!/^\d{4}$/.test(c)) note = { text: 'A room code has 4 digits.' }; else if (enterOnce()) { note = null; net.send({ t: 'dm', code: c }); } }
    else { const k = cleanKey($('#inkey').value); if (k.length !== 6) note = { text: 'The private key has 6 letters and digits.' }; else if (enterOnce()) { note = null; net.send({ t: 'dm', key: k }); } }
    paint();
  });
  const typing = () => { const a = document.activeElement; return !!a && (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && a.type !== 'checkbox')); };
  document.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !me || !s || dlg.open) return;
    if (e.key === 'Escape') { if (ask) ask = null; else if (mode) mode = null; else sel = null; paint(); return; }
    if (typing()) return;
    const f = { n: next, u: undo, h: () => decide(true), m: () => decide(false) }[e.key.toLowerCase()]; if (f) { e.preventDefault(); f(); }
  });

  // ---- start ----
  function takeKey() { const m = /[#&]key=([^&]*)/.exec(location.hash); if (!m) return null; history.replaceState(null, '', location.pathname + location.search); return cleanKey(m[1]).slice(0, 6) || null; } // so the key is not in the address bar or a screenshot
  wantKey = takeKey();
  addEventListener('hashchange', () => { const k = takeKey(); if (!k || DEMO) return; if (me && k === me.key) return; wantKey = k; if (me) { backKey = me.key; out(); note = null; net.forget(); } else net.connect(); });
  function start() { paint(); net.connect({ role: 'dm', code: ASKED || undefined, on }); }
  if (DEMO) { const x = document.createElement('script'); x.src = 'test-dm.js'; x.onload = () => { net = window.DM_DEMO(DEMO, { showKey() { DO.showkey(); paintDlg(); }, pick(id) { sel = id; paint(); }, open: openDlg }); start(); }; document.body.append(x); }
  else {
    try { const o = JSON.parse(localStorage.getItem('tc.seat.dm')); if (o && /^\d{4}$/.test(o.code) && !wantKey) checking = o.code; } catch { /* nothing kept */ }
    start();
  }
})();
