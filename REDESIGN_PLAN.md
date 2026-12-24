# Impetus: a world raised from the void

> Built, M0 to M11, in December 2026. The Python game is in the git history, tagged `python-final`. Kept as the record of the visual rules, budgets and checkpoints.

Six peoples cling to six shards of land in an endless void. Unseen spirits steer them, plant idols in the dark, and land rises to meet them.

A from-scratch browser version of Impetus: TypeScript, 3D, playable from GitHub Pages, with no server and no accounts.

Status: proposal, nothing implemented. It replaces the draft in `PLAN.md`.

## 1. What stays and what goes

**The core, kept:**
- Spirits steer factions indirectly, and never own them.
- Guidance, fading influence, ejection, and Worship won through idols.
- Four agendas (Trade, Steal, Expand, Change), chosen in secret and resolved simultaneously.
- Regard between factions, wars, spoils, and three idol types that score.
- Two playable eras with their own rules, and room for the third.

**Everything else is open.** The old game is a source of ideas, not a specification. Small rule differences are fine for now and get ironed out by playing.

### Quirks this redesign removes

| Today | Instead |
|---|---|
| The map starts as 55 blank grey hexes | There is no map, only void. Land exists where a faction has raised it |
| An automated turn happens before players see anything, so they start on "Turn 2" with a log to read | **Genesis:** the same opening, shown as a short skippable scene. Players start on Turn 1 |
| 15 separately built prompts | Three gestures: pick a place, pick a side, pick a card |
| Choosing Expand or Change opens a second prompt later | Expand and its target are chosen together, in one commit. Change is locked in the moment it is chosen, and only then are its modifiers revealed, in the same tray |
| Factions are chosen from a list of buttons beside the map | Click the island |
| Worship is not shown on the map; Regard is a list of numbers | Both are visible on the land itself |
| The board is the same size from first turn to last | The view starts intimate and widens as the world grows |
| Skipping Era 1 runs a hidden AI simulation | The same simulation plays as a few seconds of time-lapse: the world grows before your eyes |
| Era 2 scores can read "345.625 VP" | Whole numbers only, rounded when scored |
| Era 2's "hidden queue" is sent to every player | Players receive only what they may see |
| "Swell" (+10 VP when nobody can be guided) is missing from the rules document | Kept, explained on screen when it becomes available |
| Solo players must click Ready, then Start | One click from menu to game |
| The scrolling log cuts off its own text | A turn-by-turn chronicle that can replay any moment |
| Tooltips are frozen by right-click and nested | Hover to peek, click to pin, in one consistent codex |
| AI picks mostly at random | AI that plays to win, with an easy setting |
| Prompts with only one legal answer still wait for a click | The game takes it and shows that it did |

## 2. The world

### Land rises from the void

The void is a deep indigo sea of slow cloud and faint stars. It is dark but never flat black. Six islands float at its heart.

- **Expand:** the void churns, rock breaks through, and the new hex locks onto its island as its biome grows over it.
- **Failed expand:** land begins to rise, cracks, and falls back.
- **Two factions want the same spot:** two half-risen shards collide and shatter.
- **Conquest:** the ground crumbles and re-forms in the winner's biome.
- **Losing the last hex:** the winner takes the ground. The defeated drift into the void as a cluster of lanterns, then a new shard rises where they respawn.

**Same faction, one island. Different factions, a chasm.** A faction's neighbouring hexes fuse into one landmass. Between rivals there is always a narrow gap. Borders are therefore physical, and territory (which is also military Power) reads as the size of the island.

There are still 61 places where land can rise, because scarcity drives the late game. They are invisible until they matter: when a player may choose one, the legal ones appear as points of white light.

### Idols are beacons

Idols are placed on land that does not exist yet. An idol hangs in the void as a small light, and when land rises beneath it, it settles onto the ground and becomes a statue. This explains two existing rules without a word: idols do nothing until a faction reaches them, and unguided factions are drawn towards them.

| Idol | Form | Wakes when |
|---|---|---|
| Battle | Crossed blades | Its people win a war |
| Affluence | Stacked coins | Its people gain gold |
| Sprawl | Branching sprout | Its people gain land |

Several idols on one hex share a round plinth, one place per player.

### Six biomes

Colours now come from what the land is, not from the old flat palette.

| Faction | Land | Main colour (was) | Silhouette |
|---|---|---|---|
| Mountain | Snow and slate peaks, waterfalls into the void | Cold white (red) | Jagged and tall |
| Mesa | Banded terraces, rope bridges | Rust red (orange) | Flat tops, sheer sides |
| Sand | Dunes, half-buried ruins, sand spilling off the edge | Gold (yellow) | Long smooth waves |
| Plains | Meadow, wind in the grass, lone trees | Fresh green (green) | Low and open |
| River | Linked channels, reeds, falls at the rim | Clear blue (blue) | Cut by water |
| Jungle | Dark canopy, magenta blossom, hanging roots | Deep violet (purple) | Dense and rounded |

Each hex is generated from its biome, its neighbours and the match seed. Peaks join into ranges, channels into rivers, trees into canopy. Undersides are tapering rock with roots, strata or icicles to match.

### Six peoples

Race is random per habitat, so **race sets the silhouette and the biome sets the cloth**.

| Race | Silhouette | Fights with |
|---|---|---|
| Elves | Tall, slim, leaf hood | Bow volleys |
| Orcs | Broad, hunched, tusks | Heavy cleavers |
| Fae | Tiny, winged, hovering | Darting bolts |
| Dwarves | Squat, big beard, round shield | Shield wall and hammer |
| Goblins | Small, huge ears, larger packs | Swarming spears |
| Elementals | Floating rocks around a core | Ground slam |

They live on their islands between turns. Trade sends lantern-lit skyships between trading islands. Thieves cross the chasm at night. In war, both sides throw bridges over the gap and fight on them.

### Four rules that keep it readable

1. **Matter is faction.** Ground, rock and cloth show who owns the land.
2. **Coloured light is player.** Each spirit has one light colour and one sigil. Nothing else glows in those colours.
3. **White light is your choice.** If it shimmers white, you can pick it now.
4. **Red light is war.** Only war uses it.

| Question | What you see |
|---|---|
| Who guides this faction? | Their spirit hovers over the island, and its light runs along the island's rim |
| How long will they stay? | Era 1: 0 to 3 motes of influence circle the spirit, and one burns out each turn. Era 2: a four-part ring shows the step (Restrain, Shape, Adapt, Eject) |
| Who is worshipped? | A shrine carrying that player's sigil, with smaller marks across the island |
| Who is unattached? | Vagrant spirits drift at the edge of the world |
| Which idols pay out? | Light streams from the idol to the spirit that scores |
| How do neighbours feel about each other? | Good Regard: garlanded bridges. Bad: broken bridges and smoking edges. At war: red fire in the chasm |
| Where is an Era 2 war being fought? | One marked stretch of chasm, with both camps gathering |
| Can I guide them? | Barred gate: contested last turn. Closed shrine: they already worship you |

**Influence view** (hold `Tab`, or a button) mutes the land and shows only spirits: filled areas for guidance, sigil patterns for Worship.

### The sky is the clock

The eras are already named Dawn, Dusk and Midnight. Light follows the leader's progress towards the goal, so a glance at the sky says how close the end is. Era 1 moves from first light to late gold. Era 2 moves from dusk to nightfall. Midnight is reserved for Era 3. Contrast is checked at both ends, since pretty light must not hide information.

## 3. The interface

Every fact has exactly one home on screen, and the board fills the window.

```text
+--------------------------------------------------------------+
| Era, turn             goal and player race             menu  |
|                                                              |
| Crests                                          Inspector    |
|  six factions:                                  only when    |
|  gold, power,             THE WORLD             something    |
|  agenda, war                                    is selected  |
|                                                              |
|                                                              |
| Chronicle          tray: cards, idols, Confirm               |
+--------------------------------------------------------------+
```

- **Three gestures:**

| Gesture | Used for |
|---|---|
| Pick a place | Guide a faction, place an idol, Expand, conquer, choose a battleground, respawn |
| Pick a side | Choose a war's winner, support a side |
| Pick a card | Agenda, Change modifier, spoils, Restrain, Shape, Adapt, swap a card on ejection |

- **The tray** holds only what you can do now, with one Confirm. When there is nothing to do, it leaves.
- **Sensible defaults:** your own faction is preselected in wars. Everything can be changed until you confirm. Choosing Change is itself a confirmation: it asks first, because seeing the modifiers commits you.
- **Several choices at once** (such as three spoils) become a short row of steps in the same tray, never a stack of panels.
- **The chronicle** is a timeline. Hover an entry to light up where it happened; click to replay it.
- **The codex** replaces all tooltips: one entry per term, the same wording everywhere, reachable from any keyword.
- **Style:** text and thin gilt lines directly over the void, with glass only behind dense text. An engraved face for titles, a plain one for reading.
- Full keyboard and touch support. No action depends on hovering, dragging or right-clicking.

Nothing a player can do or look up today is lost, except where section 1 says so.

## 4. Technology

```text
 GitHub Pages: static files only

 Each player's browser
 +--------------------------------------------+
 | Three.js world  +  HTML interface          |
 |        ^ my view, events                   |
 |        v my decisions                      |
 | Connection:   local   |   direct to host   |
 +--------------------------------------------+
        | solo, learning      | multiplayer
        v                     v
   Rules worker          Rules worker in the
   in this browser       host's browser, saved
                         after every step
```

**Stack:** TypeScript, Vite, Three.js (WebGL2), Preact, Vitest, Playwright.

1. **Rules are one pure module.** State plus decisions gives a new state and a list of events. A seed drives all randomness, so replays and saves are nearly free.
2. **One kind of decision:** "this player must choose from these legal options". Interface, AI, learning and tests all use it.
3. **Events carry before, after and cause.** Animation, chronicle and camera read the same list.
4. **Rules, AI and terrain generation run in workers**, so they cannot drop a frame.
5. **Models are written as code and baked at build time** into one small file. No asset packs, no licences.

### Multiplayer without a server

- **Joining:** the host shares a short room code. Free public relays, through a library such as Trystero, introduce the browsers over WebRTC.
- **Playing:** guests send decisions to the host. The host checks them and sends each player only what that player may see.
- **Host refreshes or closes the tab:** the game is saved in the host's browser after every step. Reopening it resumes the same room, and guests reconnect on their own.
- **Guest drops out:** they rejoin with a private token, or the others vote to hand their seat to the AI.
- **Different versions:** a guest whose copy does not match the host's is asked to refresh.

Accepted limits, for games among friends:
- A technically minded host could inspect other players' secret choices.
- If the host never comes back, the game is lost.
- Some strict networks will block the connection. The game says so plainly instead of hanging.
- A relay outage stops new connections; solo play still works.
- Direct connections reveal players' IP addresses to each other. The join screen says so.

A real server is a much later option. The only preparation is keeping the rules free of browser code and all networking behind one small interface.

## 5. Budgets

Pass/fail at every checkpoint.

| Measure | Limit |
|---|---|
| Menu usable, first visit, 20 Mbps | 1.5 s |
| Whole game, compressed | 1 MB |
| Play to visible world | 300 ms |
| Joining a room, typical home connection | 5 s, with visible progress |
| Longest main-thread task during play | 50 ms |
| Frame rate at 1080p | 60 fps; worst 1% of frames under 25 ms |
| Draw calls / triangles, worst case | 150 / 400,000 |
| Playing back a whole turn | 8 s at normal speed, always skippable |

The worst case is real: in test games, late Era 2 reached 11 simultaneous wars, 26 idols and 59 of 61 hexes raised.

Freezing is avoided by design:
- The world starts with six hexes, so there is little to load. The rest is generated ahead of time during play.
- All shaders compile behind the menu, never on first use.
- People are drawn in batches and animated on the graphics card.
- New land is uploaded a piece at a time across frames.
- Quality steps down automatically if frames run long.

The menu background is the void itself with a small island turning in it.

## 6. Playtest checkpoints

Every milestone with a checkpoint ends with me playing the build in a real browser. If any line that applies so far fails, the next milestone waits.

1. **Play.** A complete game by hand through the visible interface, plus scripted games on fixed seeds.
2. **Buttons.** Every control has an ID. The run lists any that were never used or did nothing.
3. **Overlap.** An automated audit of every screen and decision at 1024x768, 1280x720, 1366x768, 1920x1080 and 2560x1440. It fails on overlapping elements, clipped text, off-screen controls, or a legal target hidden by the interface.
4. **Screen use.** At least 70% of the window is unobstructed world when nothing is selected.
5. **Speed.** A recorder checks section 5 throughout, also with the CPU slowed 4 times.
6. **Clarity.** From random screenshots **alone**, I write down who owns, guides and is worshipped where, plus every idol and war, then compare with the real state. Target: 95% correct, with no wrong wars or guides. Repeated in greyscale and simulated colour blindness.
7. **Beauty.** Side by side with the previous checkpoint, with a written critique and fixes.

You get the screenshots, the numbers and what I fixed. Rare situations are reached through prepared scenarios.

**Limits:** I can only measure on this PC. Slowing the CPU does not imitate a weak graphics card, so that needs someone's real device.

## 7. Milestones

The look is now the biggest risk, so it comes first.

### M0. Clean break
- Commit or set aside the seven modified files already in the working tree (with your OK).
- Fix the one-line respawn crash (`game_state.py`) so the last Python version is playable, then tag it `python-final`.
- Move the Python game into `legacy/` as reference, and old documents into `docs/archive/`. Write one current rules document covering what section 1 keeps and changes.
- Ignore `News Tower/` (1.6 GB, one `git add .` from being staged) and stop tracking `settings.json`. Moving or deleting the folder is yours to do.
- New project at the top level, with tests on every push and a page live on GitHub Pages.

**Done when:** a fresh clone builds, and an empty void is live at the public address.

### M1. The look
One small, finished-quality scene, with no rules behind it:
- The void, six starting islands, one per biome, and one people.
- Land rising, one idol settling, one spirit guiding, one war across a chasm.
- Dawn, dusk and night light.

**Checkpoint A, and yours:** you look at it and say yes, or what to change. Everything after this copies its style, so this is the cheapest moment to change direction. I also mock up the busiest late-game board, to prove it stays readable.

### M2. The rules
- Both eras in TypeScript, with decisions, events, seeds, saves and per-player views.
- AI at two strengths.
- 500 full AI games on fixed seeds finish, with no stalls and no impossible states (such as a hex with two owners or a view that leaks a secret).
- A comparison with the Python game on length and scores. In my sample of 32, games ending in Era 1 took 11 to 22 turns and games through Era 2 took 18 to 31. Similar is good enough; exact is not a goal.

### M3. Playable
- The three gestures, the tray, and a plain world of simple hexes.
- Overlap audit, button tracker and frame recorder.
- **Early connection test:** two browsers join by room code. You try it with a friend on another network, long before M9 depends on it.

**Checkpoint B:** complete games in both eras using only the interface. Is each decision obvious without instructions?

### M4. The living world
- All six biomes with fusing islands, chasms and undersides; rising, falling and conquest.
- Idols, spirits, influence, shrines, Regard on borders, Influence view.
- Camera pan, zoom, rotate and reset, and framing that widens as the world grows.
- The sky as clock.

**Checkpoint C:** the clarity test on early, middle and packed late worlds.

### M5. The peoples
- Six races in six biome colours: idle, march, attack, flee, cheer.
- A viewer page showing all 36 combinations.

**Checkpoint D:** races recognisable at normal zoom, on a full world within budget.

### M6. Turns as theatre
- Trade, Steal, Expand, Change, contested guidance, ejection, respawn, scoring and the change of era.
- War with bridges, dice and spoils. Same-type events play together, as the rules intend, so 11 wars are one scene and not 11.
- Genesis, and the Era 1 time-lapse.
- Speed control and skip.

**Checkpoint E:** can I explain what happened each turn without opening the chronicle?

### M7. The full interface
- Menu, game setup, crests, inspector with this turn's changes, chronicle with replay, codex, results.
- Settings: quality, speed, reduced motion, text size.

**Checkpoint F:** the largest. Every control, decision and window size, plus a side-by-side check that nothing useful from the old game was lost.

### M8. Learning to play
- **First Dawn:** one real game with a guide, introducing each idea when it first matters. It replaces 18 separate chapters with locked inputs.
- Rare rules become small playable scenes inside their codex entries, reusing the old tutorial set-ups.

**Checkpoint G:** played through twice, once trying to do everything wrong. Best final test: someone who has never played.

### M9. Multiplayer
- Host, join, spectate, ready up, and vote to replace a missing player with AI.
- Host save and resume, automatic guest reconnection.
- Clear messages for: room not found, connection blocked, host away, version mismatch.

**Checkpoint H:** full games across separate windows with refreshes, drop-outs mid-choice, and the host closing and reopening. You and a friend on different networks do the final check.

### M10. Release
- Automatic deploy from `master` to `https://staeg.github.io/impetus/`, only if tests and budgets pass.
- Offline solo play after the first visit, with clean updates.
- Delete `legacy/` and the `.exe` build, **only with your OK**. The tag keeps them.

**Checkpoint I:** first and repeat visits on the live site in Chrome, Edge and Firefox. Safari needs someone with a Mac.

### M11 (stretch). Camera director
**It makes sense for wars, Genesis and the change of era, but not for everything.** Most turns hold several events at once, and chasing each would make the world harder to follow.

- At most one shot per turn, for the biggest event or the best angle on several.
- At most 2.5 s, drifting up to 6 degrees, no cuts. Low angles across a chasm show off the depth.
- Never while the player has a choice to make. Any input returns control at once.
- Settings: Off, Subtle, Cinematic. Off when the system asks for reduced motion.

**Kept only if** the clarity test scores at least as well with it on. Otherwise it is used in chronicle replays only.

## 8. Your vetoes

These are my taste, not necessities. Each can be reversed on its own.

| Choice | Default | Latest easy moment to change |
|---|---|---|
| Biome colours | New palette: Mountain white, Mesa rust | M1 |
| Chasms between rival islands | Yes | M1 |
| Size of the world | 61 places, as today | M2 |
| Expand and target chosen together | Yes | M2 |
| Change locks in before its modifiers are shown | Decided | - |
| Whole-number scoring | Yes, rounded | M2 |
| Tutorial as one guided game | Yes | M7 |
| Phones | Tablets and up | After release |
| Sound | Not included, though this world would suit it | After M7 |
| Multiplayer through the host's browser | Decided | - |

## 9. Main risks

| Risk | Response |
|---|---|
| Beautiful but unreadable | The four rules in section 2, a late-game mock-up in M1, and clarity tests from M4 on |
| A dark void looks empty or gloomy | Colourful cloud, warm islands, and a close camera early on. Judged in M1 |
| Code-made models look crude | Few shapes, strong silhouettes, judged in M1 with one people before making six |
| Chasms and undersides cost too many triangles | Simpler far detail, no detail where nobody can see it, measured in M4 |
| New rules feel worse than the old | Fixed seeds make any odd game replayable. Tuning by playing, from M3 on |
| Relays or direct connections prove unreliable | Tested in M3. Fallbacks: another relay network, or pasting invite text by hand |
