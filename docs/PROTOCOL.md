# The contract between the agents

Read this first. Build against it exactly. If it is wrong or missing something you need, do the smallest sensible thing, and say so in your final report: only the main session edits this file, `ROADMAP.md`, `test.html`, `test.js` and `test.css`.

## House rules
- Node 20, `ws` is the only dependency, no build step, vanilla JS, no frameworks, CDNs, web fonts or trackers.
- All art is drawn in code and all sound is synthesized live. No image or audio files. Everything original: no copying from D&D art, Roll20 or other games. Never say "D&D" in the game; it uses SRD 5.2.1 rules, with `S.CREDIT` shown on the join screen.
- Follow the hosting rules in `GAME-HOSTING.md` on the home server (read only). In short: `PORT`, `TC_DATA` for every write, relative URLs, survive a restart at any time.
- `server.js`, `rooms.js`, `game.js` never trust a page: check types, ranges, whose turn it is, and message size. Pages escape every name and text they show.
- Edit only the files you own. Do not commit or push. Do not stop the server on port 3700; test on your own port with a scratch `TC_DATA`, and stop only what you started.
- Read, but never change, the Flag Buddies and Risk of Evil projects: they are the models for rooms, QR and TV (Flag Buddies) and sprites, sound and music (Risk of Evil). Do not open their `data/` or `logs/` folders.
- Words on screen are plain and short. Contrast at least 4.5:1, touch targets at least 44 px, `prefers-reduced-motion` respected, `env(safe-area-inset-*)` used.

## Files and owners
| Agent | Files |
|---|---|
| Core | `server.js`, `rooms.js`, `room-tests.js`, `public/shared.js`, `public/net.js`, `public/qr.js`, `launch.ps1`, `Start Table Cast.cmd`, `package.json`, `package-lock.json` |
| Rules | `game.js`, `game-tests.js` |
| Map | `public/maps.js`, `public/map.js`, `public/tv.html`, `public/tv.js`, `public/tv.css`, `public/test-map.js` |
| Art | `public/sprites.js`, `public/splash.js`, `public/splash.css`, `public/test-art.js` |
| Sound | `public/audio.js`, `public/test-sound.js` |
| Phone | `public/index.html`, `public/phone.js`, `public/phone.css`, `public/test-phone.js` |
| DM | `public/dm.html`, `public/dm.js`, `public/dm.css`, `public/test-dm.js` |

Routes: `/` phone and tablet, `/tv`, `/dm`, `/test`, `/roadmap.md`, `/review`. `?code=1234` on `/`, `/tv` and `/dm` fills in the room (on `/dm`: only for the empty DM seat, so the TV may show that link); `/?home` is the front page, also for a device that has a seat; `/dm#key=ABC234` carries the DM key (after `#`, so it never reaches a log).

### The test page
`/test` has tabs and sub-tabs, listed in `TABS` at the top of `public/test.js`. Each `public/test-*.js` loads after all shared scripts and fills its own sub-tabs, working without a server:
`TEST.add('art/monsters', (el) => { ...; return stop; })`. It runs each time the sub-tab opens; `stop()` runs when it closes and must end animations and sounds. The notes box is already there.

| Agent | Sub-tabs to fill |
|---|---|
| Art | `art/splash` `art/players` `art/monsters` `art/map` `art/props` `art/effects` |
| Map | `map/board` `map/tv` |
| Sound | `sound/effects` `sound/music` |
| Phone | `phone/join` `phone/sheet` `phone/turn` |
| DM | `dm/table` `dm/invite` |

The Art tab is a gallery: one card for each kind, taken from `S.CLASSES`, `S.MONSTERS`, `ART.PROPS` and `S.FX`, so new ones appear by themselves. Players and monsters: buttons for idle, walk, attack, hurt and down that change every card at once, a left/right switch, hero colors, and a size switch (phone, tablet, TV). Tapping a card shows it large, with its portrait and all five moves side by side. Prefix your CSS classes and keep demo styles in your own file.

## Shared data: `public/shared.js` (global `S`, also `module.exports`)
```js
S.CLASSES = { fighter: { name, role, hp, ac, speed /* squares */, abilities: { str, dex, con, int, wis, cha }, skills: [..], bag: [{ name, n }], actions: [ACTION] }, rogue, wizard, cleric }
S.MONSTERS = { goblin: { name, hp, ac, speed, dex, actions: [ACTION] }, skeleton, ogre }
// ACTION: { key, name, type: 'melee'|'ranged'|'spell'|'heal'|'self', range /* squares */, hit: number|null, save: {stat,dc}|null, dmg: '1d8+3'|null, dmgType, uses: number|null, fx, text }
S.ABILITIES, S.FX = ['slash','stab','smash','arrow','fire','frost','magic','holy','heal','guard']
S.MOD(score), S.FEET = 5 /* per square */, S.COLORS = [6 of { name, hex }], S.CREDIT
```
Level 1 characters with 3 to 5 actions each. Numbers follow SRD 5.2.1; where a rule is too big for the MVP, simplify it and say so in `text`.

## Maps: `public/maps.js` (global `MAPS`, also `module.exports`)
`MAPS[id] = { id, name, w, h, tiles: [string per row], spawns: [[x,y] x 6], monsters: [{ kind, x, y, lurk /* true: unseen, and out of the turn order, until a hero can see it */ }], props: [{ kind, x, y }], theme }`. Tiles: `#` wall, `.` floor, `+` door (closed at the start), `~` rubble or water (costs 2), space = nothing. Props are decoration on floor and never block. The starter map is `crypt`, about 26 by 16, so squares are big on a TV.

## Rules engine: `game.js` (`module.exports = { Game }`)
No sockets, timers, files or DOM. `rand` (0..1) and `now` are given, for tests.
```js
const g = new Game({ map: 'crypt', rand, now });
g.addHero(id, { name, cls, color }) g.removeHero(id)
g.act(who, msg, now)   // who: hero id, or 'dm'. Returns null, or an error code: 'turn' 'far' 'blocked' 'used' 'down' 'bad' 'no'
g.tick(now)            // about 10 times a second
g.view(who)            // who: hero id, 'dm', or null for the TV: the state below
g.drain()              // [{ to: id | 'dm' | null, ev }] since the last call; null = everybody
g.save()               // plain JSON object, undo history included (keep it small)
Game.load(obj, { rand, now })
```
### State from `view()`
```js
{ phase: 'explore' | 'battle', map, round, doors: { 'x,y': true /* open */ },
  tokens: [{ id, side: 'hero'|'monster', kind, name, color, x, y, down, hurt: 0..3 /* how wounded */, hp, max }],
  // hp and max of a monster go to the DM only. Tokens the DM hid (hidden: true) go to the DM only.
  fog: ['0012...' for each row] /* 0 never seen, 1 seen before, 2 in view now. Not for the DM, who sees everything. A monster out of view is hidden for everybody else */,
  order: [{ id, roll, late /* moved to the bottom by Hold */, held /* still has the rest of a turn */ }], turn: id | null, next: id | null, need: [ids that still have to roll initiative],
  me: { ...hero only: moveLeft, speed, acted, bonus, ac, canReact, uses: { key: left } /* big spells share `slot` */, reach: [[x,y]...] /* squares I can move to now */, queue, conditions: [], canHold, held: { left, acted } | null },
  dm: { ...DM only: pending: [ROLL waiting for a decision], canUndo, acted, shields: [ids with Shield up], guards: [ids that may still cast it] } }
```
### Actions, `act(who, msg)`
Heroes: `{a:'save'}` (death save, on your turn at 0 HP) · `{a:'react',roll}` (Shield, against an attack that would hit and is not decided yet) · `{a:'move',x,y}` · `{a:'door',x,y}` (next to it) · `{a:'use',key,target}` · `{a:'roll',stat|skill}` · `{a:'dice',d:'2d6+1'}` · `{a:'init'}` · `{a:'end'}` · `{a:'hold'}` (once a round: the rest of the turn comes at the bottom of the order, and the hero stays there) · `{a:'queue',move:[x,y]|null,use:{key,target}|null}` (any time; replaces the last) · `{a:'go'}` (does the queue, on your turn, then keeps the turn open)
DM: `{a:'edge',roll,on:'adv'|'dis'|null}` (advantage on an attack that waits) · `{a:'battle'}` (asks everyone for initiative; monsters roll by themselves) · `{a:'peace',why:'won'|'flee'|'lost'|null}` · `{a:'grant',id,on}` (advantage on the next attack) · `{a:'next'}` · `{a:'undo'}` · `{a:'move',id,x,y,free}` · `{a:'door',x,y}` · `{a:'hp',id,by}` (minus hurts, plus heals) · `{a:'spawn',kind,x,y}` · `{a:'remove',id}` · `{a:'hide',id,on}` · `{a:'use',id,key,target}` (a monster acts) · `{a:'init',id}` (rolls for a missing hero) · `{a:'decide',roll,ok}` (applies or drops a pending roll) · `{a:'dice',d,secret}`

Fight rules: a hero at 0 HP is `dying` and rolls death saves (`saves: {ok,bad}`, then `stable` or `dead` in `tags`); `help` is first aid for them, or advantage against an enemy; somebody between a shooter and the target is half cover, +2; the event `settled` ends a roll whose target went out of sight; leaving the reach of an enemy gives it one melee attack (`opp` on the ROLL, one reaction a round) unless you used `disengage`; `dash` adds your speed; `bonus` actions are apart from the action; ranged attacks next to an enemy have disadvantage; a `cone` rolls a save for everybody in it, friends too, and `half` still hurts when it is made; `dis`/`adv` come with `why`. Rules for the MVP: movement is orthogonal and diagonal at 1 a square, never through walls, closed doors, corners or living monsters; heroes may pass each other but not stop on somebody. In `explore` heroes move freely within their speed per step and there are no turns. In `battle` only the hero whose turn it is acts: movement can be split, one action a turn. Range and a clear line are checked. An attack rolls to hit and damage and becomes a pending ROLL that suggests hit or miss; **the DM decides with one tap**, then HP changes. Healing a hero is applied at once. 0 HP is `down`: a hero stays on the map and turns skip them, a monster is out of the fight. All DM changes and hero actions can be undone, at least 20 steps.

### Events, `ev`
```js
{ e:'move', id, path:[[x,y]...] }  { e:'door', x, y, open }  { e:'battle' }  { e:'peace' }  { e:'turn', id, round }  { e:'init', id, roll }
{ e:'roll', ROLL }   // ROLL: { n, by, name, label, d20, mod, total, dmg, target, key, fx, ok /* suggested */ }; also ability checks and plain dice
{ e:'hit', by, target, fx, dmg }  { e:'miss', by, target, fx }  { e:'heal', by, target, n }  { e:'down', id }  { e:'spawn', id }  { e:'gone', id }  { e:'undo' }
```

## Rooms: `rooms.js`
4-digit codes. 1 to 6 heroes, one DM seat, up to 4 TVs. A room is made by a DM (`/dm`) or a TV (`/tv`); in a TV-made room, the first device to ask for the empty DM seat gets it. The DM gets a private **key**: 6 letters and digits without look-alikes. Anyone with the key can take the DM seat on another device. **The key is sent to the DM only**, and wrong tries are limited like wrong codes. Each device keeps a secret token in `localStorage` and comes back with it after sleep, a lost connection or a server restart. Heroes stay when their player is away; only the DM or the player removes one. Rooms are saved to `TC_DATA/rooms/<code>.json` (write, then rename) within 2 s of a change and on SIGTERM, loaded at start, and dropped after 30 days unused.

### Page to server
`{t:'host',as:'dm'|'tv',name}` (`name`: optional, up to 24) · `{t:'name',name}` (DM: names the game) · `{t:'games',toks:[up to 12]}` (without a seat: what is going on in the games this device has a seat in) · `{t:'watch',code}` · `{t:'peek',code}` (is there such a room, and which colors and classes are taken) · `{t:'join',code,name,cls,color}` · `{t:'dm',code}` (empty seat) or `{t:'dm',key}` · `{t:'back',tok}` · `{t:'act',...}` (an action above) · `{t:'kick',id}` (DM) · `{t:'leave'}`
### Server to page
`{t:'you',role:'hero'|'dm'|'tv',id,code,tok,key}` (`key`: DM only) · `{t:'games',list:[{ok,code,name,role,hero,cls,color,heroes,here,dm,battle}]}` in the order asked, or `{ok:false}` for a seat that is gone · `{t:'room',code,name,base,dm:bool,heroes:[{id,name,cls,color,away}],tvs}` · `{t:'s',...view}` after every change · `{t:'ev',ev}` before the state it led to · `{t:'peek',code,ok,name,colors,cls}` · `{t:'err',code}`: `room full key taken name slow` or an action's code · `{t:'bye'}`

`base` is the address for the QR code: the launcher's public link if there is one, else this server's Wi-Fi address if the page came from `localhost` or a home address, else null (use `location.origin`). The host at panta.wiki sets `cf-connecting-ip`; then `base` is null.

## Browser globals
```js
NET.connect({ role, on: { you, room, s, ev, err, bye, peek, open, lost } })  // net.js. Reconnects by itself, keeps the token per role
NET.send(o)  NET.leave()  NET.awake()   // awake: keep the screen on where the browser allows it
QR.svg(text)
ART.token(ctx, kind, x, y, size, { anim: 'idle'|'walk'|'attack'|'hurt'|'down', t /* seconds */, face: 1|-1, color, dim })   // x, y: top left of the square
ART.portrait(kind, px)  // a <canvas>
ART.tile(ctx, ch, x, y, size, { seed, open, below /* tile under it */, theme })  ART.prop(ctx, kind, x, y, size, t)  ART.PROPS /* kinds */
ART.fx(ctx, name, x0, y0, x1, y1, size, p /* 0..1 */)   // name: one of S.FX, plus 'miss'
SOUND.unlock() /* from a tap */  SOUND.play(name, { gain })  SOUND.step(kind)  SOUND.music('explore'|'battle'|null)  SOUND.volume('music'|'sound', 0..1)  SOUND.NAMES
// NAMES: step door dice hit miss down heal battle peace turn soon tap error, and every S.FX
SPLASH.show(el, { onJoin(code) })  // fills el with the splash page, returns stop(). TV and DM are links to /tv and /dm; joining calls onJoin with 4 digits
BOARD.create(canvas, { mode: 'tv'|'hero'|'dm', me, onTap(x, y, tokenId) })
// -> { state(s), event(ev), reach(cells|null), path(cells|null), mark(ids|null), focus(id|null), fit(), destroy() }
```
`BOARD` animates `move`, `hit`, `miss`, `heal` and `down` events and draws with `ART`. On a phone it can be panned and pinched. It makes no sound; the TV, phone and DM pages play sounds from the events. Music plays on the TV only; phones play only `turn`, `soon`, `tap`, `error` and their own dice.

## Settled while building Core
- `public/shared.js`, `public/net.js` and `rooms.js` are finished: read their header comments. Also there: `S.SKILLS`, `S.PROF`, `NET.forget()`, `NET.connect({code})`, `dmAway` in `room`.
- `color` is a number 0 to 5, the place in `S.COLORS`. `ART.token` takes that number too. Names and colors are unique in a room; classes may repeat.
- `NET` handlers get the whole message, except `ev(event)`, `err(code)`, `open({ seated })` and `bye({ other })`.
- `range` 0 means yourself. `hit` and `save` both null on an attack: it never misses. A save that succeeds means no damage. A monster's saves use its `dex` for dex and +0 for the rest.
- Taking the DM seat by key sends the old device `bye`.
- Hero ids are `h1`, `h2`... Undo must never bring back or remove a hero who left or joined.
- An ogre has 68 HP, too hard for a new party: it is not on the starter map, the DM can add it.
- `ART`, `SOUND`, `BOARD` and `MAPS` are built at the same time as your part. Until a file exists, test with a tiny stand-in in your scratch folder, never in the project. A page must not crash when one of them is missing.

## Screens
- **Splash**: what `/` shows without `?code=` and without a saved seat. Every CSS rule starts with `.splash`.
- **Phone** (from 320 px wide, one thumb): HP and turn always at the top; tabs Act, Sheet and Bag at the bottom. "You're next" and "Your turn" take over the top bar with a flash and a sound (iPhones cannot vibrate; others may). Off turn, the same buttons fill the queue; on your turn it is one tap to confirm.
- **Tablet** (from 700 px wide): the map beside the sheet.
- **TV**: read from 3 m. Before the game: QR code, code and who is in. Then the map, turn order, party HP and big rolls. The DM key never appears.
- **DM**: made for a tablet or laptop and usable on a phone. Map, next turn, undo, pending rolls, tokens and the private invite.
