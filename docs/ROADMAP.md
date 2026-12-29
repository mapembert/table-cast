# Table Cast: roadmap

The TV shows the map, phones and tablets are the players, and the DM runs it from their own device. **1–24 and 52 are the MVP.**

**All art and sound is code**, like Risk of Evil: no image or audio files. The only pictures are the maps a DM adds, and they stay in the data folder.

Statuses: ⬜ Not started · 🟡 Building · 👀 Your review · ✅ Done

## Subagents

Each shows its work on the test page (`/test`).

| Step | Agent | Builds | Files |
|---|---|---|---|
| 1 | Core | Server, rooms, saves, message format | `server.js`, `rooms.js` |
| 2 | Rules | Dice, turns, combat, characters | `game.js` |
| 2 | Map | Board, movement, TV screen | `map.js`, `tv.js` |
| 2 | Art | Heroes, monsters, effects | `sprites.js` |
| 2 | Sound | Effects and music | `audio.js` |
| 2 | Phone | Player sheets and turns | `phone.js` |
| 2 | DM | Dungeon master screen | `dm.js` |
| 3 | Main session | Joins everything, tests, asks you to review | All |

## MVP: the table (from Flag Buddies)

| # | Agent | Feature | What it means | Status |
|---|---|---|---|---|
| 1 | Core | Home server | Node, `ws`, no build step; follows the home server's `GAME-HOSTING.md` | 👀 |
| 2 | Core | Rooms | 4-digit code, 1–6 players plus a DM | 👀 |
| 3 | Map | TV mode | Shows map, party and turn order; never plays | 👀 |
| 4 | Map | QR join | Scan the TV; no app or account | 👀 |
| 5 | DM | DM join | Separate private code and QR, never shown on TV | 👀 |
| 6 | Core | Reconnect | A sleeping phone returns to its character | 👀 |
| 7 | Core | Launcher | Double-click for local play; pushing `main` updates dell-server | 👀 |

## MVP: map, art and sound (from Risk of Evil)

| # | Agent | Feature | What it means | Status |
|---|---|---|---|---|
| 8 | Map | Starter map | One dungeon on a square grid | 👀 |
| 9 | Rules | Walls and doors | Block movement; doors open and close | 👀 |
| 10 | Art | Class art | Fighter, Rogue, Wizard, Cleric; idle, walk, attack | 👀 |
| 52 | Art | Splash page | Sends TV, DM and players to the right place | 👀 |
| 11 | Art | Monster art | Goblin, skeleton, ogre | 👀 |
| 12 | Map | Movement | Tap a square; token walks, speed limit enforced | 👀 |
| 13 | Sound | Movement sounds | Footsteps and doors | 👀 |
| 14 | Sound | Action sounds | Dice, hits, misses, spells | 👀 |
| 15 | Sound | Music | Exploring and battle tracks, on the TV | 👀 |

## MVP: phones, tablets and DM

| # | Agent | Feature | What it means | Status |
|---|---|---|---|---|
| 16 | Rules | Quick characters | Pick class, name and ready-made stats | 👀 |
| 17 | Phone | Phone sheet | Act, Sheet and Bag tabs; HP always visible | 👀 |
| 18 | Phone | Tablet sheet | Map and sheet side by side | 👀 |
| 19 | Rules | Dice | Server rolls; results appear on TV | 👀 |
| 20 | Phone | Initiative | Roll on your phone; everyone sees the order | 👀 |
| 21 | Phone | Turn alert | "You're next", then "Your turn" | 👀 |
| 22 | Phone | Action queue | Plan move and action early; confirm on your turn | 👀 |
| 23 | DM | DM controls | Move tokens, change HP, next turn, undo | 👀 |
| 24 | Core | Autosave | Rooms and characters survive a server restart | 👀 |

## Next: deeper combat

| # | Agent | Feature | What it means | Status |
|---|---|---|---|---|
| 51 | Rules | Robot DM | Built first, with 25. Easy, normal or tough; a person can take over | ⬜ |
| 25 | Rules | Auto attacks | Rolls against armor, applies damage | ⬜ |
| 26 | Map | Area spells | Cones, spheres and lines on the map | ⬜ |
| 27 | Rules | Conditions | Icons and timers on tokens | 🟡 |
| 28 | Phone | Death saves | Prompted on the player's phone | 👀 |
| 29 | Rules | Advantage | One-tap advantage or disadvantage | 👀 |
| 30 | Phone | Reactions | Off-turn prompts | 👀 |
| 31 | Phone | Smarter queue | Backup action if your target falls | ⬜ |
| 32 | Phone | Spellbook | Slots, concentration, search | ⬜ |
| 33 | Rules | Rests | Short and long recovery | 👀 |
| 34 | Art | All 12 classes | Adds the other eight, with art | ⬜ |
| 53 | Rules | Target anything | Attack or throw at a door, object or empty square; doors get armor and HP, items land there | ⬜ |
| 54 | Rules | Actions by the book | Search, Study, Influence, Utilize, Help, Ready or your own words; the DM says what comes of it | 👀 |
| 55 | DM | Step through a turn | The DM lets each step happen, talks about it, or asks for a roll; also while exploring | 👀 |
| 56 | Rules | Unarmed strikes | Grapple and shove | ⬜ |
| 57 | Rules | Objects | Pick up, drop, carry, hand over | ⬜ |
| 58 | Rules | Hazards | Locks, falling, hidden doors that open walls | ⬜ |

## Next: DM tools

| # | Agent | Feature | What it means | Status |
|---|---|---|---|---|
| 35 | DM | Fog of war | Dark until a hero looks | 👀 |
| 36 | Map | Line of sight | Automatic vision and torchlight | ⬜ |
| 37 | DM | Map editor | Paint floors, walls and props | ⬜ |
| 38 | Map | Map import | Your own pictures: line up the grid, black out by hand, many maps in a game | 👀 |
| 63 | DM | Fog by hand | On your own maps: reveal and cover with a box or brush | 👀 |
| 65 | Map | Rotate maps | Default rotation in the map maker, and a turn for the TV only | 👀 |
| 66 | DM | Layers | One button picks what taps do: play, monsters, traps, fog | 👀 |
| 67 | DM | Traps and notes | Only the DM sees them; a hero stops on a trap and the DM decides | 👀 |
| 68 | Art | Rings | 15 pixel rings; players pick their own, the DM anybody's | 👀 |
| 69 | Art | Badges | Conditions, wounds and more on the map; wounds by themselves | 👀 |
| 71 | DM | Ping | The DM and players point at a place on every screen; one point for now | 👀 |
| 72 | DM | Faster menus | Panel of who was tapped (done), panel over the map and dragging (done), top bar and windows | 🟡 |
| 74 | Map | Shared maps | Every game on the server can play every ready map; a map can be kept private | 👀 |
| 73 | Players | Character sheet | Looks like the paper sheet: scores, saves, skills, attacks, spells, features; tap a number to roll | 👀 |
| 70 | Map | Large creatures | A creature that really takes up 2, 3 or 4 squares | ⬜ |
| 64 | Map | Traced walls | Draw thin walls on a picture; the fog then clears by itself | ⬜ |
| 59 | Map | TV at scale | Measure the TV; squares of 1 or 1¼ inch | 👀 |
| 60 | Map | Miniatures | A circle shows where each mini stands; for one, some or all | 👀 |
| 61 | Map | Tilted grids | Rooms and tunnels at their own angle on one map | ⬜ |
| 62 | Map | PDF pages | Any PDF, also drawings without a picture inside | ⬜ |
| 39 | Rules | Monster library | Searchable stat blocks | ⬜ |
| 40 | DM | Encounter builder | Prepare fights and difficulty | ⬜ |
| 41 | DM | Secrets | Hidden rolls and private messages | ⬜ |
| 42 | DM | Handouts | Send pictures to phones or TV | ⬜ |

## Later: campaigns and polish

| # | Agent | Feature | What it means | Status |
|---|---|---|---|---|
| 43 | Rules | Leveling | Guided level-up on the phone | ⬜ |
| 44 | Phone | Loot | Items, gold and trading | ⬜ |
| 45 | Core | Campaigns | Several parties and saved sessions | ⬜ |
| 46 | Core | Session log | Every move and roll, saved with the game; story recap later | 🟡 |
| 47 | Art | Atmosphere | Weather, lighting, spell effects | ⬜ |
| 48 | Sound | Soundboard | DM plays ambience and stingers | ⬜ |
| 49 | Map | More maps | Forest, town, crypt | ⬜ |
| 50 | Phone | Accessibility | Large text, color-blind-safe tokens | ⬜ |
