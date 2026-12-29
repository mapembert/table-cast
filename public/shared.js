// Table Cast: characters, monsters and small facts that the server and every page share.
// Browser: global `S`. Node: require('./public/shared.js'). Frozen: copy before you change anything.
//
// How to read an ACTION: { key, name, type, range, hit, save, dmg, dmgType, uses, fx, text }
//   type   'melee' | 'ranged' | 'spell': against an enemy. 'heal': dmg is the hit points given back. 'self': on yourself, no target.
//   range  in squares. 1 = next to you (diagonals too), 0 = only yourself.
//   hit    added to a d20 against the target's armor. save: the target rolls instead, d20 + its modifier, and must reach dc to
//          avoid ALL damage. hit and save both null on an attack: it never misses.
//   bonus  true: a bonus action, one a turn besides the action. slow: a hit takes this many squares off the target's next move.
//   type 'help': no damage, on an enemy next to you or on a friend who is dying.
//   sneak  extra dice once a turn, with advantage or with a friend next to the target, never with disadvantage.
//   graze  damage even on a miss. sap: a hit gives the target's next attack disadvantage. vex: a hit gives me advantage on my next attack against it.
//   light  allows the second blade in the same turn. off: needs a light attack first.
//   uses   times until a rest, or null for no limit. slot: true: a big spell; all of them share the caster's 2 spell slots.
//   cone   everybody in S.cone() has to save. half: a save still means half the damage. react: only as an answer to an attack on you, +5 armor.
// `color` everywhere in the messages is a number, 0 to 5: the place in S.COLORS. `dex` of a monster is a score, like `abilities`.
(function (root) {
  'use strict';
  const act = (key, name, type, range, o) => ({ key, name, type, range, hit: null, save: null, dmg: null, dmgType: null, uses: null, ...o });
  const dodge = () => act('dodge', 'Dodge', 'self', 0, { fx: 'guard', text: 'Attacks against you have disadvantage until your next turn starts.' });
  const basics = () => [dodge(),
    act('dash', 'Dash', 'self', 0, { fx: 'guard', text: 'Use your action to run: you get your full speed again this turn.' }),
    act('disengage', 'Disengage', 'self', 0, { fx: 'guard', text: 'Step back with care: enemies cannot strike you as you walk away this turn.' }),
    act('help', 'Help', 'help', 1, { fx: 'guard', text: 'Next to an enemy: distract it, and the next friend who attacks it has advantage. Next to a friend who is dying: first aid. A Medicine check of 10 saves them.' })];
  const abilities = (str, dex, con, int, wis, cha) => ({ str, dex, con, int, wis, cha });
  const bag = (o) => Object.entries(o).map(([name, n]) => ({ name, n }));

  const S = {
    // Level 1, proficiency bonus +2, SRD 5.2.1 standard scores and starting gear, with a background's +2 and +1 added.
    CLASSES: {
      fighter: {
        name: 'Fighter', role: 'Tough front line', hp: 12, ac: 17 /* chain mail 16, Defense style 1 */, speed: 6,
        abilities: abilities(17, 14, 14, 8, 10, 12), skills: ['Athletics', 'Intimidation', 'Perception', 'Survival'],
        bag: bag({ 'Chain mail': 1, Greatsword: 1, Flail: 1, Javelin: 8, "Dungeoneer's pack": 1, 'Gold piece': 4 }),
        actions: [
          act('greatsword', 'Greatsword', 'melee', 1, { hit: 5, dmg: '2d6+3', dmgType: 'slashing', graze: 3, fx: 'slash', text: 'A heavy two-handed swing at someone next to you. Graze: even a miss does 3 damage.' }),
          act('flail', 'Flail', 'melee', 1, { hit: 5, dmg: '1d8+3', dmgType: 'bludgeoning', sap: true, fx: 'smash', text: 'A crushing blow at someone next to you. Sap: a hit gives its next attack disadvantage. Good for protecting a friend.' }),
          act('javelin', 'Javelin', 'ranged', 6, { hit: 5, dmg: '1d6+3', dmgType: 'piercing', uses: 8, slow: 2, fx: 'arrow', text: 'Throw it up to 30 feet. A hit slows the target by 2 squares. Longer throws are left out.' }),
          act('wind', 'Second Wind', 'heal', 0, { dmg: '1d10+1', uses: 2, bonus: true, fx: 'heal', text: 'Catch your breath and heal yourself. A bonus action: you can still attack.' }),
          ...basics(),
        ],
      },
      rogue: {
        name: 'Rogue', role: 'Quick and sneaky', hp: 10, ac: 14 /* leather 11, Dex 3 */, speed: 6,
        abilities: abilities(12, 17, 14, 14, 10, 8), skills: ['Acrobatics', 'Investigation', 'Perception', 'Persuasion', 'Sleight of Hand', 'Stealth'], expert: ['Sleight of Hand', 'Stealth'],
        bag: bag({ 'Leather armor': 1, Shortsword: 1, Shortbow: 1, Arrow: 20, Dagger: 2, "Thieves' tools": 1, "Burglar's pack": 1, 'Gold piece': 8 }),
        actions: [
          act('shortsword', 'Shortsword', 'melee', 1, { hit: 5, dmg: '1d6+3', dmgType: 'piercing', sneak: '1d6', fx: 'stab', vex: true, light: true, text: 'A quick stab at someone next to you. Vex: a hit gives you advantage on your next attack against it. Sneak Attack: 1d6 more, once a turn, when you have advantage or a friend is next to the target.' }),
          act('shortbow', 'Shortbow', 'ranged', 16, { hit: 5, dmg: '1d6+3', dmgType: 'piercing', sneak: '1d6', fx: 'arrow', vex: true, text: 'Shoot up to 80 feet. Vex and Sneak Attack work here too. Longer shots and counting arrows are left out.' }),
          act('dagger', 'Throw dagger', 'ranged', 4, { hit: 5, dmg: '1d4+3', dmgType: 'piercing', uses: 2, sneak: '1d6', fx: 'stab', light: true, text: 'Throw it up to 20 feet. Sneak Attack works here too.' }),
          act('second', 'Second blade', 'melee', 1, { hit: 5, dmg: '1d4', dmgType: 'piercing', sneak: '1d6', bonus: true, off: true, fx: 'stab', text: 'A bonus stab with a dagger, after an attack with the shortsword or a dagger. A second chance for Sneak Attack, if the first attack did not use it.' }),
          act('hide', 'Hide', 'self', 0, { bonus: true, fx: 'guard', text: 'Cunning Action, a bonus action. Where no enemy can see you: a Stealth check of 15. Then your next attack has advantage, and attacks on you have disadvantage. Hide before a fight, and you also roll for your turn with advantage.' }),
          ...basics().map((a) => (a.key === 'dash' || a.key === 'disengage' ? { ...a, bonus: true, text: 'Cunning Action: ' + (a.key === 'dash' ? 'use your bonus action to run. You get your full speed again this turn.' : 'use your bonus action to step back with care. Enemies cannot strike you as you walk away this turn.') } : a)),
        ],
      },
      wizard: {
        name: 'Wizard', role: 'Powerful but fragile', hp: 8, ac: 14 /* Mage Armor 13, Dex 1: cast this morning, slot back with Arcane Recovery */, speed: 6,
        abilities: abilities(8, 12, 14, 17, 14, 10), skills: ['Arcana', 'History', 'Insight', 'Investigation'],
        bag: bag({ 'Quarterstaff (focus)': 1, Dagger: 2, Robe: 1, Spellbook: 1, "Scholar's pack": 1, 'Gold piece': 5 }),
        actions: [
          act('firebolt', 'Fire Bolt', 'spell', 24, { hit: 5, dmg: '1d10', dmgType: 'fire', fx: 'fire', text: 'Hurl a streak of fire up to 120 feet.' }),
          act('frost', 'Ray of Frost', 'spell', 12, { hit: 5, dmg: '1d8', dmgType: 'cold', slow: 2, fx: 'frost', text: 'A freezing beam, up to 60 feet. A hit slows the target by 2 squares until your next turn.' }),
          act('missile', 'Magic Missile', 'spell', 24, { dmg: '3d4+3', dmgType: 'force', uses: 2, slot: true, fx: 'magic', text: 'Three darts that never miss, up to 120 feet. Simplified: all three hit one target.' }),
          act('hands', 'Burning Hands', 'spell', 3, { save: { stat: 'dex', dc: 13 }, dmg: '3d6', dmgType: 'fire', uses: 2, slot: true, cone: true, half: true, fx: 'fire', text: 'A cone of flame, 15 feet long, towards the target. Everybody in it burns, friends too! Half damage on a save.' }),
          act('shield', 'Shield', 'self', 0, { uses: 2, slot: true, react: true, fx: 'guard', text: 'When an attack would hit you, your phone asks: a wall of force gives +5 armor until your next turn.' }),
          act('dagger', 'Dagger', 'melee', 1, { hit: 3, dmg: '1d4+1', dmgType: 'piercing', fx: 'stab', text: 'For when someone gets too close.' }),
          ...basics(),
        ],
      },
      cleric: {
        name: 'Cleric', role: 'Heals and protects', hp: 9, ac: 14 /* chain shirt 13, Dex -1, shield 2 */, speed: 6,
        abilities: abilities(14, 8, 13, 10, 17, 13), skills: ['Insight', 'Medicine', 'Persuasion', 'Religion'],
        bag: bag({ 'Chain shirt': 1, Shield: 1, Mace: 1, 'Holy symbol': 1, "Priest's pack": 1, 'Gold piece': 7 }),
        actions: [
          act('mace', 'Mace', 'melee', 1, { hit: 4, dmg: '1d6+2', dmgType: 'bludgeoning', fx: 'smash', text: 'A solid hit on someone next to you.' }),
          act('flame', 'Sacred Flame', 'spell', 12, { save: { stat: 'dex', dc: 13 }, dmg: '1d8', dmgType: 'radiant', fx: 'holy', text: 'Holy fire falls on a target up to 60 feet away. No damage if it saves.' }),
          act('bolt', 'Guiding Bolt', 'spell', 24, { hit: 5, dmg: '4d6', dmgType: 'radiant', uses: 2, slot: true, lit: true, fx: 'holy', text: 'A bolt of light, up to 120 feet. A hit makes the target glow: the next attack on it has advantage.' }),
          act('cure', 'Cure Wounds', 'heal', 1, { dmg: '2d8+3', uses: 2, slot: true, fx: 'heal', text: 'Heal yourself or a friend next to you.' }),
          act('word', 'Healing Word', 'heal', 12, { dmg: '2d4+3', uses: 2, slot: true, bonus: true, fx: 'heal', text: 'Call out to a friend up to 60 feet away. A bonus action: you can still attack.' }),
          ...basics(),
        ],
      },
    },

    // Left out for now: Nimble Escape and extra damage with advantage (goblin).
    MONSTERS: {
      goblin: { name: 'Goblin', hp: 10, ac: 15, speed: 6, dex: 15, actions: [
        act('scimitar', 'Scimitar', 'melee', 1, { hit: 4, dmg: '1d6+2', dmgType: 'slashing', fx: 'slash', text: 'A curved blade.' }),
        act('shortbow', 'Shortbow', 'ranged', 16, { hit: 4, dmg: '1d6+2', dmgType: 'piercing', fx: 'arrow', text: 'Up to 80 feet.' }),
        act('disengage', 'Slip away', 'self', 0, { bonus: true, fx: 'guard', text: 'Nimble Escape: a bonus action, and nobody can strike it as it walks away.' })] },
      skeleton: { name: 'Skeleton', weak: 'bludgeoning', hp: 13, ac: 14, speed: 6, dex: 16, actions: [
        act('shortsword', 'Shortsword', 'melee', 1, { hit: 5, dmg: '1d6+3', dmgType: 'piercing', fx: 'stab', text: 'A rusty stab.' }),
        act('shortbow', 'Shortbow', 'ranged', 16, { hit: 5, dmg: '1d6+3', dmgType: 'piercing', fx: 'arrow', text: 'Up to 80 feet.' })] },
      ogre: { name: 'Ogre', hp: 68, ac: 11, speed: 8, dex: 8, actions: [
        act('greatclub', 'Greatclub', 'melee', 1, { hit: 6, dmg: '2d8+4', dmgType: 'bludgeoning', fx: 'smash', text: 'A tree trunk with a grip.' }),
        act('javelin', 'Javelin', 'ranged', 6, { hit: 6, dmg: '2d6+4', dmgType: 'piercing', uses: 3, fx: 'arrow', text: 'Up to 30 feet.' })] },
    },

    ABILITIES: { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }, // in sheet order
    // Every skill and the ability it uses. A hero adds PROF to the skills in their class's list.
    SKILLS: { Acrobatics: 'dex', 'Animal Handling': 'wis', Arcana: 'int', Athletics: 'str', Deception: 'cha', History: 'int', Insight: 'wis', Intimidation: 'cha', Investigation: 'int',
      Medicine: 'wis', Nature: 'int', Perception: 'wis', Performance: 'cha', Persuasion: 'cha', Religion: 'int', 'Sleight of Hand': 'dex', Stealth: 'dex', Survival: 'wis' },
    PROF: 2,
    // The two saving throws each class is good at (SRD 5.2.1), and what a hero adds to one.
    SAVES: { fighter: ['str', 'con'], rogue: ['dex', 'int'], wizard: ['int', 'wis'], cleric: ['wis', 'cha'] },
    save: (kind, k) => S.MOD(S.CLASSES[kind].abilities[k]) + (S.SAVES[kind].includes(k) ? S.PROF : 0),
    // What a class can do at level 1, for the character sheet: only what this game really does.
    FEATURES: {
      fighter: [['Fighting Style: Defense', '+1 armor in heavy mail. It is in your number already.'], ['Second Wind', 'Heal 1d10+1 as a bonus action.'], ['Weapon Mastery', 'Greatsword: Graze. Flail: Sap. Javelin: Slow.']],
      rogue: [['Expertise', 'Sleight of Hand and Stealth count your bonus twice.'], ['Sneak Attack', '1d6 more, once a turn, with advantage or with a friend next to the target.'], ['Weapon Mastery', 'Shortsword and shortbow: Vex.'], ['Cunning Action', 'Hide, Dash and Disengage are bonus actions here.']],
      wizard: [['Spellcasting', 'Intelligence. Big spells share your spell slots.'], ['Arcane Recovery', 'Once a day, a short rest gives a spell slot back.'], ['Mage Armor', 'Cast this morning. It is in your armor already.']],
      cleric: [['Spellcasting', 'Wisdom. Big spells share your spell slots.'], ['First aid', 'Good at Medicine: Help steadies a friend who is dying.']],
    },
    // What a hero or monster adds to a skill. Expertise counts the bonus twice.
    skill: (kind, k) => S.MOD(kind.abilities[S.SKILLS[k]]) + ((kind.skills || []).includes(k) ? S.PROF * ((kind.expert || []).includes(k) ? 2 : 1) : 0),
    MODES: ['free', 'steps', 'together', 'freeze'], // how the party moves while exploring. steps: everybody says it first, and the DM lets it happen a step at a time
    // What a hero can do besides fighting: the actions of SRD 5.2.1, with the player's own words. The DM decides what comes of it. skills: what the DM will most likely ask for.
    // What the DM puts on the map for themselves. Only a trap does something: a hero who walks onto it stops, and the DM decides.
    // The ring under a creature: every key of rings-*.js, the mist, or none. RINGFOR: what a class or monster starts with.
    PINGS: { look: ['Look here', '#ffd35c', ''], danger: ['Danger', '#ff5a45', '!'], go: ['Go here', '#58d68d', '+'], odd: ['Something odd', '#c79bff', '?'] }, // what the DM can point with: name, color, sign in the middle
    RINGS: ['elven', 'wizard', 'cleric', 'bard', 'dwarven', 'druid', 'ranger', 'beast', 'frost', 'tide', 'fighter', 'rogue', 'flame', 'bones', 'dragon', 'mist', 'none'],
    RINGFOR: { fighter: 'fighter', rogue: 'rogue', wizard: 'wizard', cleric: 'cleric', goblin: 'flame', skeleton: 'bones', ogre: 'beast' },
    // The badges of badges.js that somebody can put on a creature. SECRET: signs only the DM sees. The rest of them the game shows by itself, see game.js.
    BADGES: ['blinded', 'charmed', 'deafened', 'exhausted', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious', 'burning', 'bleeding', 'frozen', 'slowed', 'cursed', 'weakened', 'silenced', 'exposed', 'surprised', 'dying', 'dead', 'marked', 'blessed', 'shielded', 'dodging', 'hasted', 'helped', 'inspired', 'raging', 'healing', 'stable', 'resist', 'lucky', 'strong', 'sneaking', 'focused', 'waiting', 'flying', 'swimming', 'climbing', 'changed', 'torch', 'big', 'small', 'ready', 'talk', 'scratched', 'bloodied', 'nearly', 'leader', 'boss', 'quest', 'friend', 'loot', 'key'],
    SECRET: ['leader', 'boss', 'quest', 'friend', 'loot', 'key'], WOUNDS: ['nearly', 'bloodied', 'scratched'],
    MARKS: { trap: ['Trap', '#ff6b52'], secret: ['Secret', '#c08bff'], lever: ['Mechanism', '#4fd1c5'], note: ['Note', '#ffd35c'] },
    DEEDS: [
      { key: 'search', name: 'Search', hint: 'Look, listen or feel for something', skills: ['Perception', 'Insight', 'Medicine', 'Survival'] },
      { key: 'study', name: 'Study', hint: 'Work something out, or remember what you know', skills: ['Investigation', 'Arcana', 'History', 'Nature', 'Religion'] },
      { key: 'influence', name: 'Influence', hint: 'Talk somebody into something', skills: ['Persuasion', 'Deception', 'Intimidation', 'Performance', 'Animal Handling'] },
      { key: 'utilize', name: 'Utilize', hint: 'Use an object or a tool', skills: ['Sleight of Hand', 'Investigation', 'Athletics'] },
      { key: 'assist', name: 'Help', hint: 'Help a friend with what they are doing', skills: ['Perception', 'Investigation', 'Athletics', 'Medicine'] },
      { key: 'ready', name: 'Ready', hint: 'Wait for something, then act', skills: ['Perception'] },
      { key: 'other', name: 'Something else', hint: 'Anything you can think of', skills: ['Athletics', 'Acrobatics', 'Sleight of Hand', 'Stealth'] },
      { key: 'say', name: 'Say', hint: 'Only talk. It costs nothing', skills: ['Persuasion', 'Deception', 'Insight'], free: true }],
    // Quarter turns to the right. spin: a square of a map of w by h. spinRows: rows of characters. spinMask: the blackout of a map from a picture.
    spin(x, y, w, h, q) { for (; q > 0; q--) { [x, y] = [h - 1 - y, x]; [w, h] = [h, w]; } return [x, y]; },
    spinRows(rows, q) { for (; q > 0; q--) { const old = rows, h = old.length, w = Math.max(0, ...old.map((r) => r.length)); rows = Array.from({ length: w }, (_, y) => { let r = ''; for (let x = 0; x < h; x++) r += old[h - 1 - x][y] || ' '; return r; }); } return rows; },
    spinMask(mask, q) { return q ? this.spinRows(mask.map((r) => [...r].map((c) => parseInt(c, 16).toString(2).padStart(4, '0')).join('')), q).map((r) => r.replace(/.{4}/g, (c) => parseInt(c, 2).toString(16))) : mask; },
    // A map from a picture. mask: 4 rows for each square, a hex digit for each square in it: the 4 quarter squares from left to right, 1 is uncovered.
    // A square can be walked on when at least half of it is uncovered. marks: { 'x,y': '+' door or '~' slow ground }.
    picTiles(mask, w, h, marks = {}) {
      const bits = (c) => { const n = parseInt(c, 16); return (n & 1) + (n >> 1 & 1) + (n >> 2 & 1) + (n >> 3 & 1); };
      return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_2, x) => { let n = 0; for (let i = 0; i < 4; i++) n += bits(mask[y * 4 + i][x]); return n < 8 ? '#' : marks[x + ',' + y] || '.'; }).join(''));
    },
    // A round brush of `size` squares from a to b (in squares). hit(x, y) gets every quarter square under it.
    dab(w, h, a, b, size, hit) {
      const R = size * 2, m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4 / 0.7));
      for (let i = 0; i <= m; i++) { const px = (a[0] + (b[0] - a[0]) * i / m) * 4, py = (a[1] + (b[1] - a[1]) * i / m) * 4; for (let y = Math.max(0, Math.floor(py - R)); y <= Math.min(h * 4 - 1, py + R); y++) for (let x = Math.max(0, Math.floor(px - R)); x <= Math.min(w * 4 - 1, px + R); x++) if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= R || (x === Math.floor(px) && y === Math.floor(py))) hit(x, y); }
    },
    // Where the heroes begin: the squares closest to the start, by walking.
    picSpawns(tiles, start) {
      const at = (x, y) => (tiles[y] || '')[x], ok = (x, y) => at(x, y) === '.' || at(x, y) === '~'; let first = start && ok(...start) ? start : null;
      for (let y = 0; y < tiles.length && !first; y++) for (let x = 0; x < tiles[y].length && !first; x++) if (ok(x, y)) first = [x, y]; if (!first) return [];
      const seen = new Set([String(first)]), l = [first]; for (let i = 0; i < l.length && l.length < 6; i++) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = [l[i][0] + dx, l[i][1] + dy]; if (l.length < 6 && ok(...p) && !seen.has(String(p))) { seen.add(String(p)); l.push(p); } }
      return l;
    },
    HITDIE: { fighter: 10, rogue: 8, wizard: 6, cleric: 8 }, // one at level 1, spent in a short rest
    INTENTS: ['Look around', 'Listen', 'Sneak', 'Search', 'Guard'], // quick words for what a hero is up to
    // One step of a planned turn, in words, and its kind for the color.
    stepWords(t, x, name) {
      const a = x.k === 'use' && ((t.side === 'monster' ? this.MONSTERS : this.CLASSES)[t.kind].actions.find((q) => q.key === x.key) || { name: '?' });
      if (x.k === 'do') { const q = this.DEEDS.find((y) => y.key === x.key) || { name: '?' }; return { kind: 'do', text: q.free && x.text ? `“${x.text}”` : q.name + (x.text ? `: “${x.text}”` : '') }; }
      if (x.k === 'move') return { kind: 'walk', text: `Walk${x.cost ? ' ' + x.cost + (x.cost === 1 ? ' square' : ' squares') : ''}` }; if (x.k === 'door') return { kind: 'door', text: x.bad ? 'The door' : x.open ? 'Open the door' : 'Close the door' };
      return { kind: a.type === 'heal' || a.type === 'help' ? 'help' : a.type === 'self' ? 'self' : 'hit', text: a.name + (a.type === 'self' || a.range === 0 ? '' : a.type === 'heal' || a.type === 'help' ? ` on ${x.target ? name(x.target) : t.name}` : `: ${name(x.target)}`), bonus: !!a.bonus };
    },
    STEPBAD: { far: 'Too far', blocked: 'Something is in the way', used: 'Already used', down: 'Already down', path: 'That path does not work from here', hush: 'The DM is looking at something', no: 'Not possible', turn: 'Not possible', bad: 'Not possible' },
    // Why a planned step cannot work, said for that kind of step. It counts from where the step before it ends.
    stepWhy(x, code = x.bad) {
      const own = { move: { far: 'Not enough squares left', blocked: 'That square is taken, or there is no way to it', path: 'The chosen squares no longer join up', no: 'Already standing there' }, use: { far: 'Too far away from there', blocked: 'Something is in the way from there', used: 'Already used', down: 'They are already down' }, door: { far: 'Too far from the door', blocked: 'Somebody is in the doorway' }, do: { used: 'The action is already used' } }[x.k];
      return (own && own[code]) || this.STEPBAD[code] || 'Not possible';
    },
    // Walking, counted the same way by the server and the pages. o = { open(x, y), wall(x, y): an enemy stands there, price(x, y): 1, or 2 on rubble }.
    // One step from [x, y]: into an open square, never past a corner.
    canStep: (o, [x, y], [a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) === 1 && o.open(a, b) && !o.wall(a, b) && (a === x || b === y || (o.open(a, y) && o.open(x, b))),
    // The squares around [x, y] that can be the next one of a path, with `left` steps to go.
    around(o, [x, y], left) { const l = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && this.canStep(o, [x, y], [x + dx, y + dy]) && o.price(x + dx, y + dy) <= left) l.push([x + dx, y + dy]); return l; },
    // How much of a path chosen square by square works from `from`: { n: good squares, cost }.
    follow(o, from, via, left = Infinity) { let n = 0, cost = 0, at = from; for (const c of via) { if (!this.canStep(o, at, c) || cost + o.price(...c) > left) break; cost += o.price(...c); n++; at = c; } return { n, cost }; },
    // The most direct of the shortest ways from a to b, both included. cost(x, y): the least steps from a, or undefined. First the fewest diagonals, then the closest to the straight line.
    direct(o, a, b, cost) {
      if (cost(...b) === undefined) return []; const ux = b[0] - a[0], uy = b[1] - a[1], n = Math.hypot(ux, uy) || 1, off = (x, y) => Math.abs((x - a[0]) * uy - (y - a[1]) * ux) / n, best = new Map([[a.join(), { diag: 0, off: 0, from: null, at: a }]]), layers = new Map(), seen = new Set([b.join()]), todo = [b];
      while (todo.length) { const [x, y] = todo.pop(), c = cost(x, y); if (x === a[0] && y === a[1]) continue; if (!layers.has(c)) layers.set(c, []); layers.get(c).push([x, y]); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const p = [x + dx, y + dy], k = p.join(); if ((dx || dy) && !seen.has(k) && cost(...p) === c - o.price(x, y) && this.canStep(o, p, [x, y])) { seen.add(k); todo.push(p); } } }
      for (const c of [...layers.keys()].sort((p, q) => p - q)) for (const [x, y] of layers.get(c)) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const p = [x + dx, y + dy], from = (dx || dy) && best.get(p.join()); if (!from || cost(...p) !== c - o.price(x, y) || !this.canStep(o, p, [x, y])) continue;
        const w = { diag: from.diag + (dx && dy ? 1 : 0), off: from.off + off(x, y), from, at: [x, y] }, old = best.get(x + ',' + y); if (!old || w.diag < old.diag || (w.diag === old.diag && w.off < old.off - 1e-9)) best.set(x + ',' + y, w);
      }
      const way = []; for (let p = best.get(b.join()); p; p = p.from) way.unshift(p.at); return way;
    },
    CHEERS: ['You can do it!', 'Behind you!', 'Avenge me!'], // from a hero who is out of the fight
    FX: ['slash', 'stab', 'smash', 'arrow', 'fire', 'frost', 'magic', 'holy', 'heal', 'guard'],
    // Does somebody on square c stand between a and b? That is half cover: +2 armor.
    cover: (a, b, c) => { const ux = b.x - a.x, uy = b.y - a.y, n = Math.hypot(ux, uy), vx = c.x - a.x, vy = c.y - a.y; if (!n) return false; const along = (vx * ux + vy * uy) / n; return along > 0.3 && along < n - 0.3 && Math.abs(vx * uy - vy * ux) / n < 0.45; },
    // Is square c in the cone that starts at a, `range` squares long, towards b? As wide as it is far.
    cone: (a, b, range, c) => { const ux = b.x - a.x, uy = b.y - a.y, n = Math.hypot(ux, uy), vx = c.x - a.x, vy = c.y - a.y; if (!n || (!vx && !vy) || Math.max(Math.abs(vx), Math.abs(vy)) > range) return false; const along = (vx * ux + vy * uy) / n, side = Math.abs(vx * uy - vy * ux) / n; return along > 0.4 && side <= along / 2 + 0.3; },
    MOD: (score) => Math.floor((score - 10) / 2),
    FEET: 5,
    // Light enough to read as text on a dark background.
    COLORS: [{ name: 'Red', hex: '#ff6b6b' }, { name: 'Blue', hex: '#5aa9ff' }, { name: 'Gold', hex: '#ffc93c' }, { name: 'Green', hex: '#4fd18b' }, { name: 'Purple', hex: '#c08bff' }, { name: 'White', hex: '#eef2f7' }],
    // The exact statement that SRD 5.2.1 asks for on its first page. Do not reword it or add other credits to Wizards.
    CREDIT: 'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.',
  };
  const freeze = (o) => { if (o && typeof o === 'object') Object.values(Object.freeze(o)).forEach(freeze); return o; };
  freeze(S);
  if (typeof module === 'object' && module.exports) module.exports = S; else root.S = S;
})(typeof globalThis === 'object' ? globalThis : this);
