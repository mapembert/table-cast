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

Bram the Fighter and Oswin the Wizard, with a TV watcher from here on.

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

## Round 2

The same heroes against a tougher enemy. They lost.

### Dungeon master

**Round 2, DM.** The heroes lost. Oswin and Bram both dropped to 0 HP late in round 2; I stopped in round 3 of the planned 4.

**Bugs**
1. The blue walking squares vanish when I tap **Move**, exactly when I need them.
2. Tapping a blue square without Move closes the monster panel instead of walking.
3. If I'm choosing a target when the turn changes, the old monster's panel stays. I nearly shot with Goblin 3 on Skeleton 4's turn.
4. On the chosen Advantage button, the dark text is unreadable.
5. "Actions" collides with "Already acted, 6 squares left to walk".

**What I wanted to do**
- Could: ambush with skeletons, attack from behind, hit and Slip away, give advantage twice.
- Could not: end with "The heroes fall" or "captured". The choices are win, flee or just stop.
- Could not: do anything for a dying hero except Heal.

**Rules**
- Right: Shield raised Oswin's armor to 19 and turned a hit into a miss.
- Right: Burning Hands gave three separate saves, half damage on a success.
- Missing: death saves. Downed heroes' turns were skipped; players could only roll ability checks.

**Fun: 9/10.** Oswin ran into the monsters, burned three, then fell while retreating; a natural 20 felled Bram. Real drama, but the ending fell flat. I caused part of it: Oswin fell only because I gave the skeleton advantage.

**Since last time**
- Better: danger, Shield prompt, both dice shown, Slip away marked, all panel buttons visible.
- Worse: walking monsters is more confusing.

**Top 3 small changes**
1. Keep squares lit during Move, and let a tap on one walk.
2. Death saves: one big button on a downed hero's turn.
3. Add the ending "The heroes fall".

### Bram, the Fighter

**Round 2 (Bram).** Four enemies in front, a goblin from behind. Oswin and I both fell in round 2. We lost.

**Bugs**
1. After my Greatsword miss was settled, my phone kept saying "The DM is deciding" for nearly a minute, with no Hold button, until I ended my turn. (I had used "Do it" with Second Wind.)
2. Second Wind healed me 2, but I never saw a heal card.
3. One blocked step ("You can no longer walk there") hid "Do it" for my whole plan. I had to delete the walk first.
4. With three plan parts, "Greatsword on Goblin 3" is cut off.
5. My planned walk line stayed on the map after I dropped.
6. My phone gave no message when Oswin fell.

**Wanted to do**
- Hold the doorway, heal after attacking, plan a rescue: yes.
- At 0 HP: nothing. No death saves, only "your turns are skipped".
- Dash and Dodge: not used.

**Rules**
Leaving Goblin 5's reach cost me a critical hit for 7, clearly announced: correct. Missing death saves is the biggest gap. The DM gave Skeleton 4 advantage on the hit that dropped Oswin; the TV showed both dice, but no reason.

**Fun: 7/10.** Tension 9: the ambush behind us was brilliant. Then I watched for two minutes with nothing to do. Between my two turns I waited three minutes.

**Better:** opportunity attacks on my phone, plans, hit messages. **Worse:** the stuck "deciding". The ending said only "The fight is over"; the TV listed the fallen, not who won.

**Top 3**
1. Death save button at 0 HP, shown on the TV.
2. "Do it" skips the blocked step and does the rest.
3. Tell every phone "Oswin is down!".

### Oswin, the Wizard

**Round 2, Oswin.** We lost: both heroes were down by round 3, then the DM ended the battle.

**Bugs**
1. Skeleton 4, three squares away with Bram between us, hit me with a shortsword for 8. The card said only "The DM gives advantage". I dropped from 8 to 0.
2. On my turn I tapped a square ("Walk here: 3 squares"), then Burning Hands. The walk silently vanished, and distances came from my old square.
3. The TV heading shows "Turn" and "Round"; "order" and the number are cut off.
4. My miss said "Goblin 5 is unharmed". It was badly hurt.

**Wanted to do**
- Could: Shield (16 against 14, bounced off). Burning Hands on two skeletons and a goblin; the list named everyone who burned.
- Could not: a death save. I rolled Constitution on my sheet instead, a natural 1, and nothing followed.
- Could not: help Bram, or see a next step with everybody down.

**Rules**
- Right: two shared slots, Shield ending on my turn, the cone, friends burning, both dice shown.
- Wrong: skipped turns at 0 HP instead of death saves. Melee reach was not enforced. No half cover from Bram.
- Not seen: slowed sign, disadvantage button.

**Fun: 8/10** (was 7). Shield, then running past Bram to burn three enemies, was the best turn so far. Being down was dull: two minutes with nothing to press.

**Better:** slots force real choices; the map stayed still.
**Worse:** long target lists squeeze the map.

**Top 3 small changes**
1. Give a downed hero one big "Death save" die each turn: three successes stable, three failures dead.
2. Warn the DM when a melee attack is out of reach.
3. Keep my chosen walk when I open a spell on my own turn.

### TV watcher

**Round 2, TV watcher: join screen to the end. Both heroes went down.**

**Bugs**
1. When Bram fell, the map suddenly shrank to about half size, in a corner. Labels became "D…" and "S 4". Unreadable at the biggest moment.
2. "Turn order / Round 1" wraps and is cut to "Turn" and "Round". I never saw the round number.
3. The turn order shows "Skelet… Badly hurt": which skeleton?
4. Burning Hands: the skeletons' and goblin's saves appear under "Oswin", and the first two cards vanished in 2 seconds, before their result.
5. The roll card sometimes covers the fighters.
6. The ending says "Fallen: Goblin 5, Oswin, Bram", but not who won.

**Understood**
Nearly every attack got its ending. Red hits, "Second Wind", "Slip away", both advantage dice and "Oswin casts Shield: the blow bounces off!" were excellent.

**Missed**
- Were the heroes dying? I saw no death saves, just unexplained Strength and Constitution rolls from downed heroes.
- I saw no slowed monster, so I can't judge that sign.

**True to D&D?**
Mostly. But twice "The DM gives advantage" came after a poor roll was already showing, without a reason. A total of 5 became 16; 10 became 17 and dropped Oswin. In 5e, advantage is decided before rolling. It looked like cheating.

**Fun: 8/10, better than round 1 (7)**
A goblin behind the wizard, Shield, Burning Hands, then two heroes down within 20 seconds: real tension! I was bored during two still monster turns of about 100 seconds, and again after both fell.

**Top 3 changes**
1. Keep the map large when heroes fall; label them "Bram, down".
2. Show death saves as three hearts and three skulls.
3. End with "The monsters win", and require a reason for DM advantage.

### Improvements made

- **Death saves:** at 0 HP you roll on your own turn with one big button. Three good ones and you live, three bad ones and you die, a 20 gets you up at once. The TV shows how it stands.
- **First aid and Help:** Help next to a dying friend is a Medicine check of 10. Next to an enemy it gives a friend advantage.
- **Everybody hears it:** all phones and the TV say when a hero falls.
- **Half cover:** somebody in the line of fire gives +2 armor. The phone says so before you shoot.
- **The end of a fight** can now be "The heroes fall", and the TV says it large.
- **The DM can give advantage before the dice roll,** and pick a reason that the TV shows. Afterwards is still possible.
- **Walking monsters:** the lit squares stay lit, and a tap on one walks there. The panel goes on to the next monster by itself.
- **The phone:** "Do it" does what is still possible and says what is not. A square you picked is kept when you open a spell. Only targets in reach are listed.
- **Fixed:** "The DM is deciding" could stay forever when the enemy slipped out of sight. The TV zoomed out when the last hero fell. The "Turn order" heading was cut off. An opportunity attack keeps its name when the DM gives advantage.

## Round 3

Bram the Fighter and Tansy the Cleric this time. Oswin's player is Tansy. The round was started twice: the first try was broken off early, and these comments are about the second.

### Dungeon master

**Round 3, DM.** Four rounds in one room. Two goblins died, Tansy fell, and on round 5 the last goblin and skeleton fled.

**Honest note:** the dice wouldn't drop anyone. Late in round 4 I took Tansy's last 4 HP myself, by tapping −5, to test dying.

**Bugs**
1. Shortbow offered Tansy as a normal target; only after tapping did it say "No clear line to that target".
2. I asked all for Perception. The answers (Tansy 22, Bram 13) appeared in my Log, not on my main screen.
3. The TV said only "The DM asks Tansy", though I had asked both.
4. After Slip away, the bottom button row is clipped.

**What I wanted to do**
- Could: walk by tapping lit squares, open a door the heroes had shut, and give advantage before the roll, with "From behind" on the TV.
- Could not: set a difficulty for the check.

**Rules**
- Right: one death save on Tansy's turn; 14 counted as a success. Healing plus a mace attack in one turn is fine.
- Fine for families: Tansy became stable when the enemies fled.
- Not seen: first aid (Bram used Help against the skeleton instead), healing a dying hero, cover.

**Fun: 8/10.** Shutting the door on my goblin was brilliant, and so was Tansy going from 1 HP back to 8. "Tansy hangs on: 1 of 3 good" is great TV. Points lost: many misses, and one player turn took over a minute.

**Since last time**
- Better: walking monsters, panel follows the turn, advantage, endings.
- Worse: nothing.

**Top 3 small changes**
1. Grey out targets without a clear line.
2. Show check results on my screen, with pass/fail against a difficulty.
3. When a hero is dying, suggest first aid to neighbours.

### Bram, the Fighter

**Round 3 (Bram).** I killed one goblin, Tansy one. She dropped in round 4, rolled a death save, and the enemies fled. I ended on 12/12.

**Bugs**
1. "The DM is deciding" is NOT fixed. My round 1 Greatsword missed (7), "Missed" appeared, but the line stayed over 30 seconds, until I ended my turn. My two hits cleared it, so look at misses.
2. Tansy went from 4 HP to dying right after the TV said "Skeleton 4 misses Tansy". I saw no attack or damage.
3. The map moved when Skeleton 4 appeared, just as I tapped a square; my tap did nothing.

**Wanted to do**
- Slam the door on the archer, then charge the other goblin: yes, brilliant.
- Protect Tansy: no. I stood beside her unhurt while everything attacked her. I had no way to step in.
- First aid: my mistake. I had planned Help on the skeleton before she fell, then tapped "Do it" without thinking.
- Death saves for me, Dodge, Dash, cover: not tested.

**Rules**
Help reads right (advantage, or Medicine 10). Tansy's 14 counted as a good save: right. Goblins kept getting "Advantage: the DM gave it", without a reason. Weapon mastery is still missing.

**Fun: 8/10.** The door slam felt like real D&D, and "Tansy is dying!" made me jump. Lost points: I felt like a spectator to her beating, and one turn of hers took 80 seconds.

**Better:** the Perception button, the wider battle map, the fallen-friend alert, "ran away. The fight is over!". **Worse:** nothing.

**Top 3**
1. Clear "deciding" after a miss.
2. A Fighter "Protect" reaction: an enemy attacking a friend next to me gets disadvantage.
3. When a friend starts dying, pause my plan and offer "First aid" first.

### Tansy, the Cleric

**Round 3, Tansy the Cleric.** Two goblins fell, I dropped in round 4, then the last two enemies fled. I ended stable.

**Bugs**
1. Sacred Flame (12 squares) showed only Goblin 2, plus "1 more out of reach". The other was Goblin 3, five squares away. A wall was the likely problem, not distance.
2. Goblin 2 rolled 20 + 2 on its save. My phone said "The attack misses"; the TV showed a big 22 and "Miss".
3. "Goblin 3 hit you for 8" stayed on my screen after I had healed.
4. On my phone, Goblin 3's name sat on a dead goblin while Goblin 3 itself was off screen.

**Wanted to do**
- Could: Mace plus Healing Word, planned together, done with one tap (6 damage, 7 healed, from 1 HP). Walk 2, then Sacred Flame.
- Could not: set Bram up. Guiding Bolt did 18 and killed its target.
- Not needed: Help, or saving Bram.
- I rolled 22 on Perception and saw no answer, not even "success".

**Rules**
- Right: shared slots, bonus action healing, +5 and DC 13, death saves (I rolled 14: 1 of 3).
- Fine: stable once the fight ended.
- Not tested: two slot spells in one turn, which 5e forbids; skeletons taking double mace damage.

**Fun: 8/10** (same). Fighting on from 1 HP was thrilling, and the death save had real tension.

**Better:** being down now matters; my chosen walk is kept.
**Worse:** the phone often hid enemies off screen.

**Top 3 small changes**
1. Say "no clear line" or "too far", whichever is true.
2. Say "saves" instead of "misses" for saving throws.
3. Give the DM a one-tap answer after a skill check: "You notice something" or "Nothing".

### TV watcher

**Round 3, TV watcher: join screen to "The enemies flee!" (round 5).**

**Bugs**
1. Skeleton 4 missed Tansy with 12. Twelve seconds later: "Tansy is hit for 5", and she was dying. By whom, and why, after a miss? The biggest moment looked unfair.
2. Goblin 2 saved against Sacred Flame with a natural 20, yet the card said a red "Miss", not "Saved".
3. Dice spoil themselves: "Rolled 14" and Tansy's heart appeared while the die was still spinning.
4. The "−5" for Goblin 2 floated over Bram's face, as if Bram was hurt.
5. With advantage, the card covers nearly half the map, sometimes the fighters.
6. A monster's health bar covers the name of whoever stands above it.

**Understood**
Turns, round number and "Badly hurt" are now easy to read. The map stayed large and Tansy kept her name when she fell. "Dying ♥" and "1 of 3 good" are great. The ending listed fallen, fled and standing.

**Missed**
- Five of six advantage attacks said only "the DM gave it". The other said "From behind", but Goblin 5 stood in front.
- Someone shut the door on Goblin 3: clever, but no caption.
- Tansy's Perception 22 led to nothing on TV.

**True to D&D?**
Mostly: Healing Word plus Mace, Help and death saves feel right. Constant unexplained advantage doesn't.

**Fun: 8/10, same as round 2, but clearer**
Tansy at 1 HP, healing herself and hitting back, was the best moment. Boring: about 100 still seconds before battle and 75 in Tansy's last turn. The enemies fled suddenly, while winning.

**Top 3 changes**
1. DM damage must name its source: "Skeleton 4 hits Tansy for 5".
2. Hide the roll details and hearts until the die stops.
3. Caption doors and check results.

### Improvements made

- **Fixed at last:** "The DM is deciding" stayed on the phone after a miss. It now goes away at once.
- **Skill checks:** the DM picks how hard it is, or decides afterwards. The answers wait on the DM's main screen, with Success and Fails. The phone and the TV tell the result.
- **Saving a friend:** when somebody is dying, "Save Tansy: first aid" (or the healing spell) comes first on the phone, before any plan.
- **Weapon mastery:** Greatsword grazes for 3 on a miss, Flail saps (a hit gives the enemy's next attack disadvantage, which protects a friend), Javelin slows, Shortsword and Shortbow vex (advantage on the next attack).
- **Reasons:** the DM can say why there is advantage before the roll: clever idea, from behind, off balance.
- **Honest words:** "Saved" instead of "Miss" for saving throws, "too far away" or "behind something" for targets, "the DM's call" when the DM takes HP by hand.
- **The TV:** the dice card moves to where it hides the fewest fighters. Details and hearts wait until the die stops. Doors say who shut them.
- **The DM:** a target without a clear line is grey, and the panel shows all its buttons.
- **Rogue, new for round 4:** Sneak Attack works by itself, and Hide is there.
- **Also found by the checks:** a healed monster could give away a square in the dark. Fixed.

## Round 4

Pip the Rogue plays for the first time, by Bram's player. Oswin the Wizard is back.

### Dungeon master

**Round 4, DM. Fun: 8/10**

Pip crept in and Oswin's natural 20 killed one goblin. Another dropped Oswin, Pip gave first aid, then won alone with two natural 20s. I never touched HP.

**Bugs**
- "Oswin may still cast Shield" appeared on a 23 against armor 14. Shield makes 19, so it could not help.
- Victory on TV lists Oswin under "Fallen", though stable.
- With every enemy down, the game went on to Round 6. Nothing suggested ending.

**Wanted**
- Could: judge a check on my main screen. "Pip, Perception 15: success!" reached the TV.
- Could: strike, Slip away and walk off with the goblin; put the skeleton behind Oswin, with "From behind" chosen before the roll.
- Could not: turn sneaking into surprise. I saw no such option at Start battle, and a goblin acted first with 21.
- Not tested: Stealth against 15. My test tool could not pick from the dropdowns, so I asked Perception with "I decide". I saw no sapped, slowed or vexed monster.

**Rules**
- Right: Sneak Attack added with advantage, not when Pip fought alone; critical dice doubled; Burning Hands halved on a save; first aid Medicine 10; "No clear line" greyed Pip out.
- Unclear: Pip's attack had advantage, but my card gave no reason.
- Odd wording: Burning Hands says "if it hits" on a saving throw.

**Since last time**
Better: grey targets and check answers fix two of my complaints. My turns took about 15 seconds. Still missing: a reward for stealth. One player turn took about 90 seconds; I saw no reason why.

**Top 3**
1. "Surprised" choice at Start battle: disadvantage on initiative.
2. When the last enemy falls, offer "The heroes win".
3. Show why a player has advantage.

### Oswin, the Wizard

**Round 4, Oswin.** We won in round 4, with me stable at 0 HP and Pip on 5.

**Bugs**
1. In round 1 my target, Goblin 5, was completely off my phone's map, without even a name at the edge. It was five squares away.
2. My critical Ray of Frost killed Goblin 5, but my phone said only "It is slowed: 2 squares less".
3. After the skeleton's save, my phone said "Looks like a miss". The later "Saved, half damage" was right.
4. The TV shouted "Oswin will live" while Pip's first aid die was still rolling.

**Wanted to do**
- Could: catch two enemies. From my square Burning Hands caught one; planning one step north showed both. One tap did it: 5 damage each.
- Could not: aim the cone between two enemies, only at one.
- Could: stay beside the goblin to keep Pip's Sneak Attack possible.
- Could: refuse Shield. It said 23 against 14, "not enough for this one". Honest, but "Shield!" was still the gold button.
- Not used: Help.

**Rules**
- Right: critical damage, 13 saving against DC 13, half damage, Pip's Medicine 14 making me stable.
- Harsh but right: one hit for 8 took me from full health to dying.

**Fun: 8/10** (same). Finding the square that burned both was my cleverest moment yet. But I lay stable from round 3 with nothing to press.

**Better:** save wording, first aid, target lists that reward planning.
**Worse:** enemies off screen on my own turn.

**Top 3 small changes**
1. When a spell is open, zoom until every listed target is visible.
2. When Shield cannot stop the hit, make "Take the hit" the gold button.
3. Give a stable hero something small each round, such as cheering a friend.

### Pip, the Rogue

**Round 4 (Pip the Rogue).** We won. Oswin killed one goblin and dropped; I saved him, then killed a goblin and a skeleton with two critical hits in a row, at 5/10 HP.

**Bugs**
1. None serious. "The DM is deciding" now clears after a miss.
2. Map placement: half the screen is empty black above me while the fight is cut off at the bottom.
3. Hidden shows only as a tiny mask beside my hero.

**Wanted to do**
- Sneak ahead before the fight: no. There is no Hide while exploring, and Stealth from my sheet changed nothing.
- Hide in battle: yes (20), but I needed two tries to find a square no enemy saw.
- Strike from hiding: yes. "Sneak Attack! advantage: you are hidden" is excellent. I rolled 6 and 3 and missed.
- Second stab with my other blade: no button.
- First aid: one tap, 14, "Oswin is safe now". Perfect.
- Never landed: Sneak Attack, Vex, a bow shot.

**Rules**
Right: Hide as an action at level 1, DC 15, bow disadvantage with an enemy adjacent, Sneak Attack conditions. Wrong: my Stealth is only +5; a level 1 Rogue has Expertise in two skills (+7). Missing: the two-weapon bonus attack, my normal second chance at Sneak Attack.

**Fun: 9/10.** Alone at 5 HP, standing over my friend, two natural 20s. Lost points: an 85 second wait for Oswin, and nothing to do with my bonus action.

**Better:** first aid button, reasons on target buttons, "Not all of it" warning. **Worse:** nothing.

**Top 3**
1. Mark squares where no enemy sees me when I look at Hide.
2. Add the second-blade bonus attack.
3. Allow Hide while exploring, so an ambush starts with advantage.

### TV watcher

**Round 4, TV watcher: join screen to "Victory!".**

**Bugs**
1. "Oswin will live" landed on top of the dice card and hid Pip's name.
2. Pip's hidden sign appeared while the Stealth die was still spinning. Afterwards no caption said "Pip is hidden", and the eye sign is tiny.
3. When Oswin fell, I saw no large "Oswin is down!", only "Goblin 3 hits Oswin for 8" and a "Dying" badge.
4. In the crowd Oswin became "Os…", and Goblin 3 became "Go 3".
5. The card completely hid Pip during Oswin's critical hit.
6. "Stable" is as red as "Dying".

**Understood**
Almost everything. "Advantage: out of hiding. Sneak Attack, 5 more", "Saved: half, 5", "Slip away" and "First aid for Oswin: Medicine, 10 or more" told me who, what and why. Damage numbers stayed on the right figure.

**Missed**
- "Pip, Perception 15: success!" But what did Pip notice?
- Sneak Attack was announced, then the attack missed.
- "Critical hit!" is replaced by a plain "Hit! 9 damage", so the doubled dice go unexplained.
- The ending puts Oswin among the dead monsters under "Fallen", though Oswin is stable.

**True to D&D?**
Yes, the best so far: hiding, Sneak Attack, half damage on a save, stabilizing with Medicine. "From behind" is the DM's own ruling, but at least it's explained.

**Fun: 9/10, better than round 3 (8)**
Oswin down, Pip at 5 HP and alone, then two natural 20s in a row: I'd have jumped off the couch! Boring: about 90 still seconds before Burning Hands.

**Top 3 changes**
1. Show big banners one at a time, always including "is down!".
2. Add "Pip is hidden", also in the turn order.
3. Keep "Critical hit! 13 damage" together.

### Improvements made

- **Sneaking pays off:** Hide works while exploring too, with one try before each fight. A Stealth check that the DM accepts also hides the hero. Whoever starts a fight hidden rolls initiative with advantage and strikes with advantage.
- **Surprise attack:** a new button for the DM. The enemies roll initiative twice and keep the lower.
- **Hide shows where:** the squares no enemy can see light up on the phone.
- **Second blade:** the Rogue has a bonus stab after a light weapon, a second chance for Sneak Attack. It still counts only once a turn.
- **Expertise:** the Rogue's Stealth and Sleight of Hand are now +7.
- **Out of the fight, but not bored:** a stable hero can call out to friends once a round. Phones and TV show it.
- **The phone:** on your turn, and when you open a spell, the map shows every enemy that matters. "Defeated!" when your hit finishes someone. "Take the hit" is the gold button when Shield cannot help.
- **The TV:** large words come one after the other, "is down!" is never lost, "Critical hit! Double dice: 13 damage" stays together, hidden heroes are named, "Stable" is green, and the ending says "Down, but alive".
- **The DM:** "The heroes win!" appears when the last enemy falls. The card says why a hero has advantage, and saving throws say "if it fails". Shield is mentioned only when it can help.

## Round 5

Pip the Rogue again, with everything new for sneaking, and Tansy the Cleric. One player also closes and opens the phone page in the middle of the fight.
One slip: Tansy's player saw a picture of the DM's screen once by accident, in round 2 of the fight, and says it changed no move.

### Dungeon master

**Round 5, DM. Fun: 9/10**

Pip rolled Stealth 17 against 15 and ambushed a goblin. Later Tansy fell, Pip gave first aid, then won a duel with 2 HP left. Dice decided everything.

**Bugs**
- "All enemies are down: the heroes win!" appeared during Skeleton 2's own turn, at 13/13 HP. A closed door had just hidden it. One tap would have ended the fight.
- Tapping a lit square with a dead goblin on it opened the goblin's panel. The skeleton walked there only after I tapped Move.
- Tapping an open door beside the skeleton closed it, though I wanted to step into the doorway.

**Wanted**
- Could: Surprise attack. The enemies rolled 12 and 4; Pip went first.
- Could: add a goblin mid-fight. It rolled its own initiative. "Show" brought a waiting skeleton in the same way.
- Could: open a door with the goblin. Tansy shut it again, which was lovely play.
- Not seen: a player leaving. The count stayed at 2 whenever I looked, and Players said "here" for both. I noticed no message.

**Rules**
- Right: hiding, Vex and Guiding Bolt gave advantage, each with its reason. Sneak Attack came once per turn, also with Tansy beside the target. Critical dice doubled. First aid worked.
- Unclear: Sneak Attack without advantage gives no reason.

**Since last time**
Better: stealth finally pays off, and reasons are clear. Victory lists Tansy as "Down, but alive". Her calls to Pip were charming, but I found them only in the Log.

**Top 3**
1. Offer the win only when every monster in the turn order is at 0 HP, hidden or not.
2. Let lit squares win over bodies and open doors when a monster walks.
3. Show a fallen hero's calls on my screen.

### Tansy, the Cleric

**Round 5, Tansy (Cleric) with Pip. Four enemies dead; I went down in round 3, was stabilised, and watched until round 8.**

**Bugs**
1. Guiding Bolt on my turn: Skeleton 4 was listed "6 squares →", but not on my map. "On the map" said "Tap an enemy" with no enemy visible. Planning Healing Word: Pip was off the map too. Next turn it zoomed out correctly.
2. I shut the north door. Skeleton 2 stayed visible on phone and TV, and planning Sacred Flame still listed it. (Not cast.)
3. Pip's first aid: my phone said "You're out, but safe" and the TV list "Stable" while the TV card showed no result yet.

**Wanted to do**
- Could: Guiding Bolt (hit, 7), step behind a wall, Healing Word on Pip plus Mace in one turn, flank for Pip, shut a door on a skeleton.
- Could not: act after round 2.
- Not seen: whether Pip got advantage from my glow. The skeleton died while I waited.

**Rules**
- Right: bonus-action heal plus attack, shared slots, free door, death save.
- Not tested: half cover, skeletons' bludgeoning weakness, two slot spells in one turn.

**Fun: 7/10** (was 8). Best moment: heal Pip, run up, swing, slam the door; then Pip killed that goblin beside me. But I got two turns and one death save in eleven minutes.

**Better:** the zoomed-out map with enemies is excellent. Calling out appears on the TV.
**Worse:** being stable is still mostly watching. My down screen didn't say what hit me.

**Top 3 small changes**
1. Always zoom to include every listed target.
2. Hide enemies behind shut doors.
3. On the down screen, say who dropped me and for how much.

### Pip, the Rogue

**Round 5 (Pip the Rogue).** Victory: I killed all four enemies and ended on 2/10 HP, with Tansy stable beside me.

**Bugs**
1. After Tansy shut the north door, Skeleton 2 behind it stayed visible on my phone and the TV, and was listed "5 squares" away for Second blade. In an earlier round, a goblin vanished when I shut a door.
2. With my big "moves" panel open, the lit hiding squares were partly off the bottom of the map. "Walk" gave me the full view.

**Reload:** perfect. During Goblin 5's turn I was back as Pip at once: same HP, square and daggers.

**Wanted to do**
- Scout, sneak, strike first: yes! Stealth 17, "Surprise!", initiative 18, Sneak Attack for 9, then a Vex critical with Second blade. Goblin dead before it moved.
- Get out: yes, behind a wall. Hiding again: planned, but I dropped it to help Tansy.
- Teamwork: her Guiding Bolt made a skeleton glow, and I got a critical for 17. She healed me. I gave her first aid (12).
- Shortbow, Disengage: not used.

**Rules**
Right: Stealth +7, Vex, Sneak Attack once a turn, second blade without the +3 damage, death save. Generous: I stayed hidden while walking four squares in the open. Keep it.

**Fun: 10/10.** At 2 HP, alone against the last skeleton, I hit, got Vex, and finished it with a Second blade Sneak Attack. Tansy's "Avenge me!" while down made me laugh. Small minus: the skeleton's turn took over a minute.

**Better:** everything a Rogue does. **Worse:** nothing.

**Top 3**
1. A shut door should hide who is behind it.
2. Show "Hidden" as a word on my phone, as the TV does.
3. When I look at Hide, move the map so all lit squares fit.

### TV watcher

**Round 5, TV watcher: join screen to "Victory!" (round 7).**

**Bugs**
1. The new critical line is cut off: "Critical hit! Double dice: …". The number, the best part, is missing. I saw it on both critical hits.
2. "Skeleton 2 appears!" but it was nowhere on the map: it stood beyond the top edge. Skeleton 4 was also half outside the picture when battle began.
3. After Tansy shut the door, Skeleton 2 stayed in the turn order. On its turn the TV showed it standing behind the closed door, in the dark. That gives away a hidden monster.
4. "Tansy heals Pip for 5" doesn't name the spell.
5. Tansy's name on the map stays dark red when stable, while the list is green.

**Understood**
Who, what and why, nearly always. "Hidden" under Pip's name works. "Surprise!", "Advantage: the target glows", "A door opens" and "Down, but alive: Tansy" are excellent. "Tansy is down!" was impossible to miss.

**Missed**
- "Vex, from the last hit" means nothing to a newcomer.
- "Surprise!" doesn't say who is surprised.

**True to D&D?**
Yes: ambush from hiding, Sneak Attack, Guiding Bolt helping the next attacker, healing and attacking in one turn, death saves.

**Fun: 9/10, as good as round 4, with better teamwork**
Tansy's bolt made the skeleton glow, and Pip answered with a natural 20 for 17. Later Pip fought alone at 2 HP while Tansy shouted "Avenge me!" from the floor. I loved that! Boring: Tansy's second turn (about 110 seconds) and Skeleton 2's first (about 85).

**Top 3 changes**
1. Shorten it: "Critical hit! 17 damage".
2. Move the camera to whatever "appears!", and hide it again behind closed doors.
3. During long turns, show something: "Tansy is thinking…", or the last three events.

### Improvements made

- **"The heroes win!"** is offered only when every monster in the turn order is down, also those out of sight.
- **A shut door hides** who is behind it, even a monster the DM had shown.
- **Walking for the DM:** a tap on a lit square walks there, over a body or into an open doorway.
- **Zoom:** when a spell or Hide is open, the phone moves the map until every target, or every hiding square, is in the picture.
- **Two rules more:** one spell slot a turn, and skeletons take double damage from mace and flail.
- **When you fall,** your phone says who did it and for how much. "Hidden" is a word on the phone too.
- **The TV:** "Critical hit! 17 damage" fits, the camera keeps every enemy nearby in the picture, healing names the spell, a stable hero's name turns green. In a long turn it says who is thinking and what just happened.
- **Plain words:** "the last hit opened its guard" instead of "Vex", and "Sneak Attack beside Tansy" when a friend makes it possible.
- **The DM** sees a fallen hero's call on the screen, not only in the log.
