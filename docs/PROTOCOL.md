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

Scripts and styles in the pages get a stamp of their content from the server (`dm.js?v=…`), because Cloudflare makes browsers keep them for 4 hours.
Routes: `/` phone and tablet, `/tv` (goes straight back to its last game; `/tv?pick`, from the home page, asks which game), `/dm`, `/test`, `/roadmap.md`, `/review`. `?code=1234` on `/`, `/tv` and `/dm` fills in the room (on `/dm`: only for the empty DM seat, so the TV may show that link); `/?home` is the front page, also for a device that has a seat; `/dm#key=ABC234` carries the DM key (after `#`, so it never reaches a log).

### The test page
`/test` has tabs and sub-tabs, listed in `TABS` at the top of `public/test.js`. Each `public/test-*.js` loads after all shared scripts and fills its own sub-tabs, working without a server:
`TEST.add('art/monsters', (el) => { ...; return stop; })`. It runs each time the sub-tab opens; `stop()` runs when it closes and must end animations and sounds. The notes box is already there.

`try/devices` (`test-table.js`) is the exception: it shows the real pages on the real server, one frame for each device. `device.js`, the first script of every page, gives a frame named `tc-device-<id>` its own part of `localStorage`; outside such a frame it does nothing.

`ui.js` and `ui.css` are the gear on the player and DM pages. The size is kept in `localStorage` (`tc.ui`) on that device; the CSS variable `--ui` scales everything around the map with `zoom`, never the map itself. `UI.scale` is the size really used: small screens have a limit. On the DM page `#drawer` holds whoever is chosen: beside the turn order, under the map when there is no room for both (`#table.under`), or in place of the turn order on a phone on its side. `UI.sortable(list, done)` lets planned steps be dragged; a page must not repaint a list while `UI.dragging` is inside it. `S.stepWhy(step)` says why a step cannot work.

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
{ phase: 'explore' | 'battle', mode: 'free' | 'steps' | 'together' | 'freeze' /* heroes in tokens have `intent` when together */, map, round, doors: { 'x,y': true /* open */ },
  tokens: [{ id, side: 'hero'|'monster', kind, name, color, x, y, down, hurt: 0..3 /* how wounded */, hp, max }],
  // hp and max of a monster go to the DM only. Tokens the DM hid (hidden: true) go to the DM only.
  fog: ['0012...' for each row] /* 0 never seen, 1 seen before, 2 in view now. Not for the DM, who sees everything. A monster out of view is hidden for everybody else */,
  order: [{ id, roll, late /* moved to the bottom by Hold */, held /* still has the rest of a turn */ }], turn: id | null, next: id | null, need: [ids that still have to roll initiative],
  me: { ...hero only: moveLeft, speed, acted, bonus, ac, canReact, uses: { key: left } /* big spells share `slot` */, reach: [[x,y]...] /* squares I can move to now */, queue, conditions: [], canHold, held: { left, acted } | null },
  dm: { ...DM only: pending: [ROLL waiting for a decision], canUndo, acted, shields: [ids with Shield up], guards: [ids that may still cast it] } }
```
### Actions, `act(who, msg)`
Heroes: `{a:'roll',stat,save:true}` rolls a saving throw, with the bonus of the class. `{a:'save'}` (death save, on your turn at 0 HP) · `{a:'react',roll}` (Shield, against an attack that would hit and is not decided yet) · `{a:'move',x,y}` · `{a:'intent',to,door,say,ready}` (only when the party moves together: a square, a door next to it, up to 60 letters; any may be null) · `{a:'door',x,y}` (next to it) · `{a:'use',key,target}` · `{a:'roll',stat|skill}` · `{a:'dice',d:'2d6+1'}` · `{a:'init'}` · `{a:'end'}` · `{a:'hold'}` (once a round: the rest of the turn comes at the bottom of the order, and the hero stays there) · `{a:'queue',move:[x,y]|null,use:{key,target}|null}` (any time; replaces the last) · `{a:'go'}` (does the queue, on your turn, then keeps the turn open)
A turn the DM approves (`approve: true` in the state; a new game starts with it): in a battle a hero sends `{a:'plan',steps:[{k:'move',to}|{k:'use',key,target}|{k:'door',at}],sent}` in place of move, use and door (those answer `plan`). `me.at`, `reach`, `moveLeft`, `acted` and the rest are then as they would be after the plan, `me.plan` is `{steps,sent,go,rev,why}`, and a step that cannot work has `bad`. Only the DM and that hero see it.

Exact paths: a move may carry `via: [[x,y], ...]`, every square on the way in order without the first one; the last one is the goal (at most 60). It is in `{a:'move',x,y,via}` (heroes and the DM), in a plan step `{k:'move',to,via}`, in `{a:'queue',move,via}` and in `{a:'intent',to,via}`. It costs what is walked, may pass a friend, and answers `path` when the squares do not join up or an enemy or wall is there. Without `via` the server takes the most direct of the shortest ways: `S.direct()` in shared.js, which the pages use too, so the line on the map is the way that is walked. `S.around()` gives the squares that can come next, `S.follow()` how much of a path works. `via: true` in the state says that the server knows this. `dm.drafts[id].doors` are the doors after that stack.

The event `{e:'offer',id,who:[ids]}` (DM only) says that a monster is about to walk away from heroes who may strike.
Opportunity attacks: a hero who leaves an enemy's reach is struck by itself (the DM decides the roll). A monster that leaves a hero's reach stops on its last square there: `me.offer = {n,id,key}`, and `dm.walk` is the monster's id. The hero answers `{a:'opp',n,yes}`, or the DM for them `{a:'opp',id,yes}`; after the answer, and the decision on the roll, the monster walks on by itself. Until then `next`, and moves and actions of monsters, answer `wait`.

Real dice: `{a:'own',on}` from a hero (this hero) or the DM (everybody); no undo step. `me.own` says who rolls. When an action of such a hero needs dice, nothing happens yet: `me.roll = {n,need:[20,6],kind:'attack'|'heal'|'init'|'check',label,mod,plus,target?,adv?,dis?,why?,sneak?,crit?,opp?,fixed}`. The hero answers `{a:'rolled',n,v:[...]}` in the order of `need`, or `{…,auto:true}` (the game rolls) or `{…,cancel:true}` (not when `fixed`: part of an approved turn). A natural 20 asks once more for the extra dice. The DM can `{a:'rollfor',id}`. `dm.waiting = [{id,roll?,foe?}]` lists who still has to answer; `dm.own` is the setting for everybody. Dice of monsters, saves of targets, and a second die for advantage that the DM gives after the roll come from the game.

In words: `{a:'do',key,text}` or the plan step `{k:'do',key,text}`; `key` is one of `S.DEEDS`, `text` up to 100 letters. In a battle it costs the action, except `say`. Event `{e:'deed',id,name,key,text}` to everybody. It waits as `me.deed` and in `dm.deeds = [{id,key,text,cost}]`, and the plan waits with it, until the DM sends `{a:'deed',id,ok}` (event `deeddone`). `ok: false` gives the action back and the rest of the plan to the player. `{a:'ask',…,on:'adv'|'dis'}` asks for a check with two dice.

Step by step: `{a:'approve',id,rev,one:true}` does only the first step; the rest stays sent. With `mode: 'steps'` heroes send plans while exploring too, several at once, and anywhere the party has seen; a long walk stops where a monster comes into view.

Rests, only while exploring: DM `{a:'rest',kind:'short'|'long'}`, `{a:'restend'}`; `dm.rest = {kind,waiting:[ids]}`. In a short rest `me.rest = {arcane,die,con}`, and the hero sends `{a:'hitdie'}`, `{a:'arcane'}` or `{a:'rested'}`; `me.hd` is the Hit Dice left. Events `{e:'rest',kind}` and `{e:'rested'}`.

Miniatures: `{a:'mini',on}` from a hero, `{a:'mini',id,on}` or `{a:'mini',side:'hero'|'monster',on}` from the DM; `mini: true` on a token, `dm.minis` is `'none'|'heroes'|'all'`. Only the TV draws them differently. No undo step.

Monsters in the fight have the same: the DM sends `{a:'plan',id,steps}`, and `dm.drafts[id]` is `{at,left,acted,reach,clear}` after that stack. Only the DM sees or hears of it, and it works with `approve: false` too.

DM: `{a:'plans',on}` · `{a:'approve',id,rev}` · `{a:'trash',id,rev,n:index|null}` (null: everything) · event `{e:'plan',id,what:'go'|'cut'|'no'|'stop'|'seen'|'done'}` · `{a:'fight',id,on}` (in the fight or not, before or during it; not said: every hero, and monsters once they are in sight) · `{a:'order',id,before:id|null}` (moves somebody in the turn order; who is up and goes later waits with the rest of the turn) · `{a:'init',id,how:'roll'|'fixed'}` (a monster again; fixed is 10 + Dexterity) · `{a:'foes',fixed:bool}` (how monsters get their place) · `{a:'mode',mode:'free'|'together'|'freeze'}` (how heroes move while exploring; errors `frozen` and `together`) · `{a:'step'}` (together: all move at once, and stop when a monster comes into view; event `{e:'step',stop,n}`) · `{a:'edge',roll,on:'adv'|'dis'|null}` (advantage on an attack that waits) · `{a:'battle'}` (asks the heroes in the fight for initiative; monsters roll by themselves or take the fixed number) · `{a:'peace',why:'won'|'flee'|'lost'|null}` · `{a:'grant',id,on}` (advantage on the next attack) · `{a:'next'}` · `{a:'undo'}` · `{a:'move',id,x,y,free}` · `{a:'door',x,y}` · `{a:'hp',id,by}` (minus hurts, plus heals) · `{a:'spawn',kind,x,y}` · `{a:'remove',id}` · `{a:'hide',id,on}` · `{a:'use',id,key,target}` (a monster acts) · `{a:'init',id}` (rolls for a missing hero) · `{a:'decide',roll,ok}` (applies or drops a pending roll) · `{a:'dice',d,secret}`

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
`{t:'host',as:'dm'|'tv',name}` (`name`: optional, up to 24) · `{t:'name',name}` (DM: names the game) · `{t:'screen',set:{party,title,fog,look}}` (DM: what the TV shows; any of them; `look`: `'heroes'|'seen'|'all'`. The room keeps it; hidden monsters stay hidden with `fog:false`) · `{t:'games',toks:[up to 12]}` (without a seat: what is going on in the games this device has a seat in) · `{t:'watch',code}` · `{t:'peek',code}` (is there such a room, and which colors and classes are taken) · `{t:'join',code,name,cls,color}` · `{t:'dm',code}` (empty seat) or `{t:'dm',key}` · `{t:'back',tok}` · `{t:'act',...}` (an action above) · `{t:'kick',id}` (DM) · `{t:'leave'}`
### Server to page
`{t:'you',role:'hero'|'dm'|'tv',id,code,tok,key}` (`key`: DM only) · `{t:'games',list:[{ok,code,name,role,hero,cls,color,heroes,here,dm,battle}]}` in the order asked, or `{ok:false}` for a seat that is gone · `{t:'room',code,name,screen,base,dm:bool,heroes:[{id,name,cls,color,away}],tvs}` · `{t:'s',...view}` after every change · `{t:'ev',ev}` before the state it led to · `{t:'peek',code,ok,name,colors,cls}` · `{t:'err',code}`: `room full key taken name slow` or an action's code · `{t:'bye'}`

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

## Maps from pictures (`pictures.js`, `public/mapedit.js`)
Files in the data folder under `maps/`, never in the repo: `<id>.jpg|png|webp` and `<id>.json`. Uploads need the DM key of the room in the header `x-dm-key`.

- `POST /mapimg` with the picture → `{img}`. At most 16 MB. The page makes it a JPEG of at most 4096 pixels first, without the camera's data.
- `POST /mapdata` with `{id?, name, img, iw, ih, grid:{x,y,s}, lines, turn?, mask, marks, start}` → `{id, key, floor}`. `grid`: the picture position of the first square's corner (0 or less) and the size of a square, in picture pixels. `mask`: 4 rows for each square, a hex digit for each square: its quarters, 1 is uncovered. A square can be walked on when half of it is uncovered (`S.picTiles`). `marks`: `{'x,y':'+'|'~'}`. At most 100 by 100 squares. `turn` (0 to 3): the rotation the DM set, in quarters to the right. What is sent and kept lies as the picture lies; the map in `GET /mapdata` (`w`, `h`, `tiles`, `pic.mask`, `pic.marks`, `pic.start`) is turned already, and so are all squares in the game. When it changes, the party, monsters, doors and fog turn along (`Game.face`). `screen.turn` comes on top of it, on the TV only.
- `GET /mapimg/<img>` and `GET /mapdata/<key>` for everybody who knows the name. `map` in the state is the `key`, `p<id>-<revision>`; `net.js` fetches it into `MAPS` before it passes the state on.
- Shared by default: every map that is ready is in `room.maps` of every game on the server, with `shared: true` until that game uses it. The file keeps `home` (a mark of the game that made it, never sent to a page) and `open`. `{t:'map',do:'share',id,on}` from the game that made it (`mine`) changes `open`. Saving a map of another game makes an own copy, and a party that is on it goes on there.
- Socket, DM only: `{t:'map',do:'use'|'add'|'remove',id}`. `room.maps` (DM only) lists them. `use` takes the party there (not in a battle; event `{e:'travel',name}`), starts the undo list again, and keeps doors, monsters and fog of the map they leave.

The blackout hides the picture on the screens, but the whole picture is sent to them: somebody who looks for it in the browser's tools can find it.

Fog of war on these maps is by hand (`hand: true` in the state): all dark at first, and only the DM changes it with `{a:'fog',on,all:true}`, `{a:'fog',on,box:[x0,y0,x1,y1]}` or `{a:'fog',on,cells:[[x,y]...]}` (at most 400); or a stroke of the brush `{a:'fog',on,size,line:[[x,y]...]}` (size 0.25 to 4 squares, at most 200 points, fractions allowed); `on: true` uncovers. It is kept in quarter squares: `mist` in the state, the same form as `mask`, is what to draw. In `fog` a square counts when half of it is uncovered. One undo step each. `dm.fog` has the rows, 1 is uncovered. Heroes walk only on uncovered squares, and hidden monsters are shown when their square is uncovered. The blackout is something else: what nobody ever sees.

## Traps, secrets, mechanisms and notes
The DM's own marks on the map (`S.MARKS`: trap, secret, lever, note). DM: `{a:'mark',k?,kind,x,y,name,note,dc,dmg}` (a new one, or a change with `k`; one for each square, 60 for each map; a trap needs floor or a door), `{a:'markdo',k,do:'move',x,y}`, `do:'show',on`, `do:'arm'`, `do:'gone'`. All of them are in `dm.marks`. Others get `marks: [{kind,name,x,y,done?}]`: only what was shown, on squares they know, never the note, difficulty or damage.
A hero who walks (alone, in a plan, together, or moved by the DM along a path) stops on an armed trap; placing a token freely does not count. The DM hears `snare`, the player `hush`; `dm.snares` has `{k,id}` and `me.hush` is true, and walking is refused with `hush`. The DM then sends `{a:'spring',id,k,how}`: `full`, `half` (damage; the trap is shown and done, event `trap`), `seen` (shown, still armed, event `found`) or `none`. A rehearsal of a plan ignores traps, so that it does not give one away. Marks stay with their map.

## Rings and badges
The drawings are in `rings.js` (with `rings-*.js`) and `badges.js`; the names both sides may use are `S.RINGS`, `S.BADGES`, `S.SECRET` and `S.RINGFOR` (what a class or monster starts with). Every token has `ring`, and `badges: [[key] or ['exhausted',n]...]` when there are any: first what the game knows (sneaking, dodging, slowed, dying...), then what somebody put there, then the wound. `put` (for the DM, and for a player on the own hero) lists what was put there by hand.
A hero sends `{a:'ring',ring}` (`null`: the usual one) and `{a:'badge',key,on}`, for exhaustion with `n` 1 to 6, or `{a:'badge',clear:true}`. The DM sends the same with `id`, or `side:'hero'|'monster'` for all of them. At most 12 by hand (`full`). The keys in `S.SECRET` are only for the DM and only sent to the DM. `{a:'wounds',on:'all'|'heroes'|'none'}` (DM): whether hit points put on Scratched, Bloodied (half) and Nearly down (a quarter); `dm.wounds`. A wound put there by hand goes before the real one. None of this is a step to undo.
On the TV: `{t:'screen',set}` with `words:false` (no words under badges), `spin` 0, 0.5 or 2 (how fast badges circle), `flat` true or false (on a table or a wall; left out, at scale means a table), and `ring`. `null` takes each back to normal. On every board whoever moved last is drawn above all others, and right below that the one whose turn it is. The ring of the last mover stays at full strength for 30 seconds. `looks.js` is the picker on the phone and the DM page.

## The log of the DM
The room writes down what happens, in words, with `public/story.js`: from the events, and from actions that have no event (badges, plans, traps, hiding). Only the DM gets it: `{t:'log',all:[line]}` when the seat is taken, then `{t:'log',add:[line]}`. A line is `{n,at,r?,k,x}`: `at` a time in ms, `r` the round, `k` `move`, `turn` or `say`, `x` the text with names between \u0001 and \u0002. The last 600 are kept and saved with the room; an undo adds a line and removes none. A new action or event needs its words in `story.js`: the random games in `game-tests.js` fail when a change says nothing.

## Ping
DM or hero: `{a:'ping',x,y,look,secs}` points at a square; `look` is a key of `S.PINGS`, `secs` a whole number from 2 to 20. Event `{e:'ping',x,y,look,secs}`, from a hero also `by` and `name`, to everybody, also when the square is in the fog. Nothing is saved and there is nothing to undo. The TV moves so the square is in the picture; where it cannot, and on phones, an arrow at the edge points to it.

## The TV at scale
`{t:'screen',set:{measure:{n}}}` shows n by n squares; `{measure:{n,inches}}` tells how long one side is, and the TV keeps its own pixels per inch (`tc.ppi`). `{scale:1|1.25,at:[x,y]}` shows squares of that many inches with `at` in the middle, and the view stays there. `at` may also be `'all'` or `'seen'`: the server puts in the middle of the whole map, or of what was seen. `{ring:0..100}` is how strong a ring is while it waits, in percent (40 when left out). `{turn:1|2|3}` turns the map on the TV by quarters to the right; `at` stays in squares of the map as it is. `null` takes a part away.
