# Play tests

The testers are AI agents, each playing on a real page of its own: phone, DM screen or TV. They comment as experienced D&D players, 300 words at most per round. The words are theirs, unedited.

## Warm-up

One DM and three players, before the six rounds. It does not count as a round. Counted strictly, three of these comments run a little over 300 words (up to 337).

### Dungeon master

The battle ended at the start of round 3, and I'm still in the DM seat. Two goblins died; nobody dropped. Lowest HP: Bram 4/12, Tansy 2/9.

**Bugs**
1. An arriving attack card pushes the monster panel down about 235 px. My "Show to players" tap hit nothing.
2. With a monster panel open, End battle's confirm buttons are cut off at the bottom. I had to close the panel first.
3. I placed hidden Goblin 4 in the heroes' room. It revealed itself, so "Show to players" had become "Hide", and my tap hid it.
4. The log said Goblin 4 was "out of sight", yet Shortbow offered all three heroes, with no warning.
5. Magic Missile "never misses" but still asks Hit/Miss, and logs "0".

**Could not do**
- Give advantage or disadvantage, or change damage on the attack card.
- See a monster's reach before moving (only "Too far" afterwards).
- Find a goblin Hide/Disengage, or any way to narrate a scene.
- Tell crowded goblins apart: labels shrink to "G…".

**Rules**
- **Opportunity attacks:** Bram and Goblin 3 both left melee with no prompt. Should change.
- **One action:** after Goblin 3 attacked, its Shortbow was still offered, unwarned. Add a warning.
- **Ranged attack next to an enemy:** Tansy's Guiding Bolt showed no disadvantage. Fine for families, but mention it.
- **Hold:** heroes attacked, held, then got a second turn. I saw no second attack. 5e has no such split; confusing.
- **Not tested:** crits, saves, dodge, 0 HP, cover, difficult terrain cost.

**Fun: 7/10.** Goblin 3's hits made it tense; Bram and Oswin finishing it together felt great. Lost points: waiting (a minute for one initiative roll, partly agent speed) and monsters with few tricks.

**Top 3 changes**
1. Give the attack card a fixed place, so nothing moves.
2. Prompt "Opportunity attack?" when someone leaves melee.
3. Add Advantage/Disadvantage buttons to the attack card.

**Worked well:** undo, HP changes, secret roll, adding monsters, suggested hit/miss.

### Bram, the Fighter

**Warm-up report (Bram).** Killed two goblins in two rounds. I dropped 12→4 HP; Tansy healed me to 12.

**Bugs**
1. **Goblins off my phone's map:** I opened the east door and the TV showed two goblins; my phone showed neither, with no alert. Javelin > "On the map" said "Tap an enemy" with none visible. The map recentred only after I walked. (I couldn't test dragging.)
2. **Corpse X drawn over a living hero:** on Goblin 5's square I looked dead, on phone and TV.
3. **Mis-tap:** my turn started as I tapped "Back"; the panel closed and the tap opened Flail.
4. **Second Wind** glows as plannable at full HP, then is refused on your turn.
5. **Labels:** "Close door →" overflows its button; my HP bar hides the name of the goblin above.

**Couldn't do**
- No buttons for Dash, Disengage, Help, Ready, shove or grapple.
- I left the goblin's reach at 4 HP: no warning, no opportunity attack.

**Rules**
- Second Wind costs an action; it should be a bonus action. At 4 HP, having attacked, I couldn't heal.
- My Greatsword and Javelin cards show no weapon mastery.
- Hold delays your turn; Ready is a triggered reaction. Fine simplification, but I stayed last in round 2.
- Javelin stops at 30 ft: fine.
- AC, HP, attacks and skills look right.
- Not tested: 0 HP, crits, Dodge.

**Fun: 7/10.** Best: planning "Walk 5, then Greatsword" and firing it with one button for 8. Tension was real at 4 HP. Lost points: waits of about 90 seconds, and most turns are just "attack".

**Top 3 changes**
1. When an enemy appears or a target list opens, pan the phone to fit hero and enemies.
2. Make Second Wind a bonus action with its own "bonus" marker.
3. Add Dash and Disengage, plus a "Goblin may strike you" warning on the walk button.

### Oswin, the Wizard

**Result:** we won in two rounds. My Magic Missile killed the last goblin. I ended on 8/8 HP and am still in the game.

**Bugs**
1. On my turn, with "Walk 2" planned but not walked, Fire Bolt offered "Goblin 3, 9 squares". Tapping it gave "No clear line". It measured from the planned square but fired from my real one.
2. The TV announced "Goblin 4 is gone". I never saw a Goblin 4 on the map or in the turn order.
3. Magic Missile shows a huge "0" beside "Hit! 9 damage".
4. A dead goblin's X is drawn over a living hero on its square, so Bram looked dead.
5. The same goblin is "Hurt" on the TV and "scratched" on my phone.

**Worked:** step counts, including rubble (5 planned, 4 walked). Hold put me last with 5 steps and my action kept. Impossible plans explained why.

**Could not do:** choose spells, or find Shield, Mage Armor or Ready. Area spells hit one target. No cover was shown.

**Rules (SRD 5.2.1)**
- **Slots:** one use per spell; should be two shared slots.
- **Burning Hands** (card text, not cast): one target, nothing on a save. Should be a cone, half damage on a save.
- **Ray of Frost:** no slow, so it is strictly worse than Fire Bolt.
- **Correct:** +5 to hit, DC 13, 8 HP, ranges, difficult terrain. AC 14 fits only if Mage Armor is already on; the sheet doesn't say.
- **Hold instead of Ready:** good simplification.
- **Not tested:** ranged attacks beside an enemy, opportunity attacks, concentration.

**Fun: 6/10.** Planning during others' turns is excellent, and the finishing missile felt great. But I waited over three minutes between my first two turns, and my best choice was usually obvious.

**Top 3 changes**
1. Measure targets from where I stand, or make the tap do walk plus spell.
2. Share two slots across all levelled spells, and add Shield as a "Use it?" pop-up when hit.
3. Make Ray of Frost slow by 2 squares, and Burning Hands a real cone with half damage.

### Tansy, the Cleric

**Tansy (p3): stopped in round 3 on the DM's turn, still in the game. I killed Goblin 5 and healed Bram +8.**

**Bugs**
1. Home during battle, then retyping 6712: I got "Pick your hero" with "Tansy" prefilled and my gold "Taken". Expected my hero back. The "My game" card works.
2. A dead goblin's ✕ draws over a hero on that square, so Bram looked dead (phone and TV). Bram's HP bar also covered Goblin 3's name.
3. With Dodge open, every map tap (wall, friend, self) says "Tap an enemy."
4. Battle started as I tapped the map, and I had rolled initiative without seeing any prompt (probably my tap hit it).
5. "Pick a hero first." stays after picking one.
6. The join-code error moves the field and button, so my next tap missed.

**Unclear**
- Hold acts instantly, with no explanation or undo. It sits where "Moves" was; I hit it by mistake.
- I dropped 9→2 HP; when my turn came, my phone didn't say who hit me.
- Tapping a goblin says "Pick a move", but the moves were hidden behind "Moves".

**Couldn't do**
No Healing Word, Bless, Help or stabilize button. Medicine rolled 12, with no visible result.
Not tested: exploring, resting, dying, Turn Undead.

**Rules**
- Guiding Bolt and Cure Wounds have one use each; 5e has two shared slots. Change it.
- Guiding Bolt at an adjacent goblin showed one d20; 5e gives disadvantage.
- Cure Wounds 2d8+3, touch: correct.

**Fun: 7/10**
At 2 HP, I chose to heal Bram (4/12), and my planned heal survived both our moves. But then my healing was gone.

**Top 3 changes**
1. Code re-entry returns your hero.
2. Two shared slots, plus Healing Word.
3. "Goblin 3 hit you for 7" on the phone until your next turn.

**TV:** Turns, HP and "Tansy heals Bram for 8" were clear, but captions vanish, so I missed who hit me.

### Improvements made

- **Opportunity attacks** happen by themselves when somebody walks away from an enemy, and the Walk button warns first.
- **Bonus actions:** Second Wind no longer costs the action.
- **Dash and Disengage** for everybody. Goblins can slip away.
- **Ray of Frost** slows the target by 10 feet. Shooting next to an enemy has disadvantage.
- **The phone** moves its map to enemies that appear or can be hit, says who hit you, and asks twice before Hold.
- **Aiming with a planned walk** now walks first, then attacks. Before, it said "No clear line".
- **The DM** gets Advantage and Disadvantage buttons, and the attack card has a fixed place.
- **Typing the game code again** brings back your own hero.
- **Fixed:** the X of a dead goblin over a living hero, the big "0" for Magic Missile, and "is gone" on the TV for monsters that only went out of sight.

## Round 1

### Dungeon master

**Round 1, DM.** I ran three rounds with Bram and Oswin. Two goblins died, two were left on 1 HP, and Bram's lowest was 8/12.

**Bugs**
1. The log says "Somebody rolled 20 for the turn order" when I added Goblin 6 mid-battle.
2. Slip away gives no feedback: the button looks unchanged and the log says nothing.
3. As I tapped "Show to players", Oswin's attack card replaced the panel. My tap selected Skeleton 2 and shifted the map.
4. Magic Missile "never misses" but still asks Hit/Miss.
5. After I gave Advantage, the log showed two plain rolls (12, then 23) with no reason.

**What I wanted to do**
- Could: give Bram advantage because Oswin's frost had slowed the goblin. A miss became a kill.
- Could: hit and run.
- Could not: see how far a goblin can still walk.
- Could not: see both dice.

**Rules**
- Right: walking away without Slip away gave Bram an opportunity attack (9 damage); with it, none.
- Right: Oswin's Fire Bolt beside a goblin got disadvantage. Bram's natural 20 doubled the dice.
- "Already acted this turn" is a note, not a block. Good: the DM decides.
- Not tested: saves, 0 HP, cover.

**Fun: 8/10.** Bram's critical hit and the advantage kill were real table moments. Points lost: my goblins rarely hit, so nobody was in danger.

**Since last time**
- Better: opportunity attacks, advantage, End battle's confirmation is fully visible, faster pace.
- Worse: "Hide from players" and "Remove" are now half cut off in the monster panel.

**Top 3 small changes**
1. Mark Slip away as used, and log it.
2. Ignore taps for half a second when an attack card appears.
3. Shade the squares a monster can reach.

### Bram, the Fighter

**Round 1 (Bram).** I killed two goblins, held the door for Oswin and finished at 12/12.

**Bugs**
1. I planned Greatsword, then added Second Wind: it silently replaced the attack. "Do it" offered only Second Wind.
2. My phone never mentioned Goblin 6's opportunity attack on me; only the TV did (12, "The DM decides").
3. "Disengaged" still showed after my turn ended, into round 4.
4. "Goblin 3 hit you for 4" vanished while I had a plan.
5. My phone said 12, "Looks like a miss", then "Hit! 9 damage". The TV showed a new roll (23), unexplained.
6. Second Wind still glows as plannable at full HP.

**Wanted to do**
- Attack, heal, walk: yes, great.
- Leave with and without Disengage: both worked. The warning "Goblin 6 may strike as you leave" is perfect.
- My own opportunity attack: the TV showed 21 on Goblin 6. I saw no prompt or result on my phone, but may have missed one between checks.
- Shove, Help, Ready: no buttons.

**Rules**
Right: bonus-action Second Wind, Disengage costing an action, opportunity attacks, crit (17 damage). Missing: weapon mastery on my cards. Not tested: Dash, Dodge, 0 HP.

**Fun: 8/10.** The crit that dropped a goblin in one swing, then a real choice between striking and retreating. Lost points: about 90 seconds waiting for the first goblin, and "The fight is over" with Goblin 4 still standing two squares away.

**Better:** the map shows enemies when the door opens; Hold asks "Act last instead?". **Worse:** nothing.

**Top 3**
1. Let a plan hold walk + action + bonus action.
2. Show opportunity attacks, by and against me, on my phone with the result.
3. When the DM ends a fight, say why: "The goblins flee".

### Oswin, the Wizard

**Round 1, Oswin.** Three rounds, 8/8 HP. The DM stopped with Goblin 4 alive.

**Bugs**
1. Goblin 4 stood on black, unexplored floor, 5 squares away. My spells had no line to it, yet phone and TV drew it, even after Bram retreated beside me.
2. The phone map jumps when a monster appears or a turn starts. Two taps hit wrong squares: one planned a 5-square walk, one said "You can't walk there". My screenshot delay made this worse.
3. Ray of Frost hit for 4, but nothing showed the goblin was slowed.

**Wanted to do**
- Could: walk 1 and cast Ray of Frost with one tap; shoot beside a goblin; retreat.
- Could not: Shield, Mage Armor, choose spells.
- Not used: Dodge, Dash, Disengage, Burning Hands.

**Rules**
- Right: disadvantage beside an enemy, with the reason. But it appears only after the roll; the card still said "d20+5". Only one die is shown.
- Right: "Goblin 6 may strike as you leave". It didn't. It had already struck Bram, so its reaction was probably spent, but nothing said so.
- Wrong: one use per spell instead of shared slots; no half cover when shooting past Bram.
- Ray of Frost says "10 feet"; everything else says squares.

**Fun: 7/10** (was 6). Goblin 6 landing on my planned square forced a real decision. I still waited 2.5 minutes for my first turn.

**Better:** walk-then-cast, useful Ray of Frost, Magic Missile showing 9 instead of 0.
**Worse:** more buttons leave less map on my turn.

**Top 3 small changes**
1. Keep the map still while I'm planning; add a "centre" button.
2. Show "disadvantage" on the target button before I tap, then both dice.
3. Put a "Slowed" badge on the goblin and in the hit message.

### TV watcher

**Round 1, TV watcher. I watched from the join screen to "The battle is over" (round 4).**

**Bugs**
1. The result can stay hidden. Goblin 6's opportunity attack on Bram, Oswin's Fire Bolt and Bram's opportunity attack all stopped at "The DM decides". I never saw hit or miss. Goblin 6 simply returned "Badly hurt".
2. Bram's 21 stayed up about 30 seconds, into the next turn, covering the map.
3. "Opportunity attack: Greatsword o…" cuts off the target.
4. A goblin hitting Bram shows a cheerful green "Hit! 4 damage".
5. Goblin 3's name was cut at the map edge; beside Bram it became "Gob…".
6. Fog looks odd: Goblin 4 stood on a black, unexplored square and stayed visible after both heroes went back behind the wall.

**Understood**
Whose turn, who is next, HP and dice: large and clear. Fire Bolt said "disadvantage", but not why.

**Missed**
- Ray of Frost hit, but nothing showed the goblin was slowed.
- Bram rolled 12, then 23 in the same turn. Extra attack or reroll?
- "Bram heals 4": how?
- The battle ended with Goblin 4 badly hurt and Goblin 6 out of sight. Did they flee?

I saw one QR code, not two. I noticed no hidden goblin given away.

**True to D&D?**
Mostly: initiative, natural 1, critical, opportunity attacks and automatic Magic Missile feel right.

**Fun: 7/10**
Bram's natural 20 for 17 was a couch-cheer moment. But his first turn left the picture unchanged for about 85 seconds, and the ending fell flat.

**Top 3 changes**
1. Always finish the card: "Hit, 7" or "Miss", then remove it.
2. Say why: "Slowed", "Disadvantage: enemy close", "Second Wind".
3. End with a short card: who won, who fell, who fled.

### Improvements made

- **Plans hold three parts:** a walk, an action and a bonus action, done with one button.
- **Every roll gets its ending on the TV:** hit, miss, half damage or slowed. Results used to get lost when two attacks came together.
- **Two dice are shown as two dice,** with the reason: "Rolled 7 and 4, keeps 7. Disadvantage: an enemy is too close".
- **Signs on the map** for slowed, glowing, dodging and Shield. The phone shows advantage or disadvantage before you tap a target.
- **A fight ends with a story:** the DM picks "The heroes win" or "The enemies flee", and the TV lists who fell, fled and still stands.
- **The DM sees** how far a monster can still walk, and Slip away and Dash appear in the log. Taps are ignored for a moment when an attack card arrives. Magic Missile has one button.
- **The phone** tells you about free strikes by you and against you, keeps the map still while enemies are already in view, and has a button to find your hero.
- **Spells:** two shared slots, Burning Hands as a real cone, Shield as a question on the phone, Healing Word and a glow from Guiding Bolt.
- **Fixed:** Disengage now ends with the turn, and names in a crowd keep their number.
