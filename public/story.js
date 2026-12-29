// The words of the DM's log. The server writes it down, so it is complete also when no DM page is open; the demo pages use it too.
// Browser: global `STORY`. Node: require('./public/story.js').
//   STORY.batch(list, o)   list: [{ to, ev }] of one change, in order. o = { token(id), name(id), mark(k), strikers(id), quiet: id }: quiet, whom the action itself already told about.
//   STORY.before(m, t, o) and STORY.act(who, m, was, o)   what somebody did that no event tells. before: called before the change, was: what it gave back.
// A line is { k, x }. k: 'move' | 'turn' | 'say'. x: text, with names between \u0001 and \u0002; the page makes those bold.
(function (root) {
  'use strict';
  const S = typeof module === 'object' && module.exports ? require('./shared.js') : root.S;
  const b = (v) => '\u0001' + String(v == null ? '' : v).replace(/[\u0001\u0002]/g, '') + '\u0002', many = (n, w = 'square') => `${n} ${w}${n === 1 ? '' : 's'}`;
  const way = (dx, dy) => { const a = Math.abs(dx), c = Math.abs(dy); return [c * 2 > a && dy ? (dy < 0 ? 'north' : 'south') : '', a * 2 > c && dx ? (dx < 0 ? 'west' : 'east') : ''].filter(Boolean).join('-'); };
  const BADGE = { nearly: 'Nearly down', loot: 'Has loot', key: 'Has the key', strong: 'Strong' }, badge = (k) => BADGE[k] || String(k).charAt(0).toUpperCase() + String(k).slice(1);
  const MODE = { free: 'everybody walks freely', steps: 'the players go step by step', together: 'the party moves together', freeze: 'nobody can move' }, whom = (m, n) => (m.side === 'hero' ? 'all players' : m.side === 'monster' ? 'all monsters' : n(m.id));

  function walked(path, n, hidden) {
    const [x0, y0] = path[0], [x, y] = path[path.length - 1], dx = x - x0, dy = y - y0, far = Math.max(Math.abs(dx), Math.abs(dy)), len = path.length - 1, out = hidden ? ' (out of sight)' : '';
    if (len === 1 && far > 1) return `${n} was put ${many(far)} ${way(dx, dy)}${out}`; // not a walk: the DM moved the figure
    return `${n} walks ${many(len)}${far ? ' ' + way(dx, dy) : ' and is back in the same place'}${out}`;
  }
  function line(ev, o, secret) {
    const n = (id) => b(o.name(id)), who = n(ev.id);
    switch (ev.e) {
      case 'move': return Array.isArray(ev.path) && ev.path.length > 1 ? walked(ev.path, who, (o.token(ev.id) || {}).hidden) : null;
      case 'roll': {
        const by = ev.by === 'dm' ? b('You') : b(ev.by && o.token(ev.by) ? o.name(ev.by) : ev.name || 'Somebody'), two = ev.dice && ev.dice.length > 1 && (ev.adv || ev.dis);
        return `${ev.again ? `${b('You')} ${ev.again === 'plain' ? 'took that back' : `gave ${ev.again === 'adv' ? 'advantage' : 'disadvantage'}`}: ` : ''}${by} ${ev.target ? `rolls on ${n(ev.target)}, ` : 'rolled '}${ev.label || ''}${ev.total != null ? `: ${b(ev.total)}` : ''}${ev.opp ? ', as they walk away' : ''}${ev.crit ? ', a critical hit: dice doubled' : ''}${two ? ` (dice ${ev.dice.join(' and ')}, ${ev.adv ? 'the higher' : 'the lower'})` : ''}${secret ? ' (secret)' : ''}`;
      }
      case 'hit': return ev.trap ? null : ev.by ? `${n(ev.by)} hit ${n(ev.target)} for ${b(ev.dmg)}${ev.half ? ', half the damage' : ev.graze ? ', a graze' : ''}` : `${n(ev.target)} lost ${b(ev.dmg)} HP`;
      case 'miss': return ev.by ? `${n(ev.by)} missed ${n(ev.target)}` : `${n(ev.target)} was missed`;
      case 'heal': return `${n(ev.target)} got ${b(ev.n)} HP back${ev.label ? `: ${ev.label}` : ''}`;
      case 'down': return `${who} is down`;
      case 'turn': return `Round ${ev.round}: ${who}'s turn`;
      case 'shield': return `${who} casts Shield: armor +5`;
      case 'save': return ev.end ? `${who} ${{ up: 'rolled a 20 and is back up', stable: 'is stable', dead: 'has died' }[ev.end]}` : `${who}, death saves: ${ev.ok} good, ${ev.bad} bad`;
      case 'snare': return `${who} stepped on ${b(ev.name)}`;
      case 'trap': return `${b(ev.name)} goes off under ${who}${ev.dmg ? `: ${b(ev.dmg)} damage` : ''}`;
      case 'found': return ev.id ? null : `The players can see ${b(ev.name)} now`;
      case 'ask': return `${b('You')} asked ${who} for ${ev.what}`;
      case 'answer': return `${b(ev.name)}, ${ev.what} ${ev.total}: ${ev.ok ? 'success' : 'fails'}`;
      case 'deed': return `${who}: ${S.stepWords(o.token(ev.id) || { side: 'hero' }, { k: 'do', key: ev.key, text: ev.text }, o.name).text}`;
      case 'deeddone': return ev.ok ? `${who} is done with that` : `${b('You')} said no to that, so ${who} can choose again`;
      case 'rest': return ev.kind === 'long' ? 'A long rest: 8 hours' : 'A short rest: 1 hour';
      case 'rested': return 'The rest is over';
      case 'travel': return `The party is now in ${b(ev.name)}`;
      case 'self': return `${who}: ${ev.name}`;
      case 'hold': return `${who} holds, and acts at the bottom of the list`;
      case 'init': return `${b(o.token(ev.id) ? o.name(ev.id) : ev.name || 'Somebody')} rolled ${b(ev.roll)} for the turn order`;
      case 'battle': return ev.surprise ? 'A surprise attack! The enemies roll twice and keep the lower' : 'The battle starts';
      case 'peace': return { flee: 'The enemies ran away. The battle is over', won: 'The heroes won the battle', lost: 'The heroes fell. The battle is over' }[ev.why] || 'The battle is over';
      case 'cheer': return `${b(ev.name)} calls: ${ev.text}`;
      case 'door': return ev.by ? `${n(ev.by)} ${ev.open ? 'opens' : 'closes'} a door` : ev.open ? 'A door opened' : 'A door closed';
      case 'mode': return `${b('You')} changed the mode: ${MODE[ev.mode] || ev.mode}`;
      case 'step': return ev.stop ? 'The party stops: something is there' : null;
      case 'undo': return `${b('You')} took back the last step`;
      case 'plan': return ev.what === 'held' ? `${who} stopped on a trap, so the rest waits` : ev.what === 'seen' ? `${who}: somebody new came into view, so the rest waits` : ev.what === 'stop' ? `${who}: a step did not work (${(S.STEPBAD[ev.code] || 'not possible').toLowerCase()})` : null;
      default: return null;
    }
  }
  function batch(list, o) {
    const evs = [], out = [], had = (e, id) => list.some((x) => x.ev.e === e && x.ev.id === id);
    for (const { to, ev } of list) {
      if (!ev || typeof ev !== 'object' || (to !== null && to !== undefined && to !== 'dm')) continue; const p = evs[evs.length - 1], a = p && p.ev;
      if (ev.e === 'move' && a && a.e === 'move' && a.id === ev.id && Array.isArray(ev.path) && ev.path.length && String(a.path[a.path.length - 1]) === String(ev.path[0])) { p.ev = { ...a, path: [...a.path, ...ev.path.slice(1)] }; continue; } // one walk, of which the players saw only the first part
      evs.push({ to, ev });
    }
    for (const { to, ev } of evs) {
      if (ev.e === 'spawn' || ev.e === 'gone') { // coming and going, by themselves
        if (ev.id === o.quiet || (had('spawn', ev.id) && had('gone', ev.id))) continue; const t = o.token(ev.id), n = b(o.name(ev.id));
        out.push({ k: 'say', x: ev.e === 'spawn' ? (t && t.side === 'hero' ? `${n} joins the game` : `The players see ${n}`) : t ? `${n} is out of sight` : `${n} left the game` }); continue;
      }
      const x = line(ev, o, to === 'dm' && ev.by === 'dm'); if (x) out.push({ k: ev.e === 'move' ? 'move' : ev.e === 'turn' ? 'turn' : 'say', x });
    }
    return out;
  }

  const words = (t, steps, o) => steps.map((x) => S.stepWords(t, x, o.name).text).join(', ');
  // What has to be looked up while it is still there.
  function before(m, t, o) {
    const w = { name: t ? o.name(t.id) : null, steps: t && t.plan ? t.plan.steps.map((x) => words(t, [x], o)) : [], foe: t && t.offer ? o.name(t.offer.id) : null }, k = o.mark && (m.a === 'mark' || m.a === 'markdo' || m.a === 'spring') ? o.mark(m.k) : null; if (k) w.mark = k.name; return w;
  }
  function act(who, m, was, o) {
    const n = (id) => b(was.name || o.name(id)), dm = who === 'dm', me = b(dm ? 'You' : was.name), t = o.token(dm ? m.id : who), verb = (a, c) => `${me} ${dm ? a : c}`;
    switch (m.a) {
      case 'badge': return m.clear ? `${verb('took', 'took')} all badges off${dm ? ` ${whom(m, n)}` : ''}` : `${verb(m.on ? 'put' : 'took', m.on ? 'put' : 'took')} the badge ${badge(m.key)}${m.on && m.n ? ` ${m.n}` : ''} ${m.on ? 'on' : 'off'}${dm ? ` ${whom(m, n)}` : ''}`;
      case 'opp': return m.yes ? null : `${dm ? n(m.id) : me} lets ${b(was.foe || 'them')} walk away`;
      case 'plan': return m.sent && Array.isArray(m.steps) && t ? `${dm ? `${me} planned for ${n(m.id)}` : `${me} wants to`}: ${words(t, t.plan ? t.plan.steps : m.steps, o)}` : null;
      case 'intent': return m.ready ? `${me} is ready${m.say ? `: “${m.say.slice(0, 100)}”` : ''}` : null;
      case 'ping': return `${me} pointed at the map: ${(S.PINGS[m.look] || ['Look here'])[0]}`;
    }
    if (!dm) return null;
    switch (m.a) {
      case 'approve': return m.one ? `${me} let ${n(m.id)} do one step: ${was.steps[0] || ''}` : `${me} approved ${n(m.id)}: ${was.steps.join(', ')}`;
      case 'trash': return m.n === null || was.steps.length < 2 ? `${me} dropped the plan of ${n(m.id)}` : `${me} took a step out of the plan of ${n(m.id)}: ${was.steps[m.n] || ''}`;
      case 'hide': return m.on ? `${me} hid ${n(m.id)}` : `${me} showed ${n(m.id)} to the players`;
      case 'remove': return `${me} took ${n(m.id)} off the map`;
      case 'spawn': return `${me} added ${b(o.added ? o.name(o.added) : (S.MONSTERS[m.kind] || {}).name)}`;
      case 'fight': return `${n(m.id)} ${m.on ? 'is in the fight' : 'stays out of the fight'}`;
      case 'order': return `${me} moved ${n(m.id)} in the turn order`;
      case 'grant': return m.on ? `${me} gave ${n(m.id)} ${m.on === 'adv' ? 'advantage' : 'disadvantage'} on the next attack${m.why ? `: ${m.why}` : ''}` : `${me} took back what you gave ${n(m.id)} for the next attack`;
      case 'move': { const l = o.strikers ? o.strikers(m.id) : []; return l.length ? `${n(m.id)} is about to walk away from ${l.map(b).join(' and ')}, who may strike` : null; }
      case 'foes': return m.fixed ? 'Enemies take the usual number for the turn order now' : 'Enemies roll for the turn order now';
      case 'plans': return m.on ? 'Players say their turn first now' : 'Players act by themselves now';
      case 'mark': return m.k != null ? `${me} changed ${b(was.mark || m.name || 'a mark')}` : `${me} placed ${b(m.name || (S.MARKS[m.kind] || ['a mark'])[0])}`;
      case 'markdo': return m.do === 'show' && m.on ? null : `${me} ${{ move: 'moved', arm: 'set again:', show: 'hid', gone: 'took away' }[m.do]} ${b(was.mark || 'a mark')}`;
      case 'spring': return m.how === 'seen' ? `${n(m.id)} sees ${b(was.mark || 'the trap')} in time` : m.how === 'none' ? `Nothing happens to ${n(m.id)} at ${b(was.mark || 'the trap')}` : null;
      case 'fog': return `${me} ${m.on ? 'uncovered' : 'covered'} ${m.all ? 'the whole map' : 'a part of the map'}`;
      default: return null;
    }
  }
  const api = { batch, before, act };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.STORY = api;
})(typeof globalThis === 'object' ? globalThis : this);
