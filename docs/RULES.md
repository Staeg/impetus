# Impetus: current rules

The one rules document. Exact numbers are expected to change through play.

## Goal

Spirits (players, up to 5 including AI) steer six factions without owning them. Points come from idols standing on the land of factions that worship you. Reaching the goal in Era 1 (default 100 VP) ends the game, or begins Era 2 if it is enabled.

## The world

- 61 places in a hexagon of side 5. Each is either **void** or **land** owned by one faction.
- Six factions start with one land each, around the centre: Mountain, Mesa, Sand, Plains, River, Jungle. Each gets a random people: Elves, Orcs, Fae, Dwarves, Goblins or Elementals.
- **Power** is the number of lands a faction owns.
- **Regard** is how two factions feel about each other. It starts at 0.
- Starting modifiers: Mountain Trade+Steal, Mesa Trade x2, Sand Steal+Expand, Plains Expand x2, River Trade+Expand, Jungle Steal x2.
- Each spirit has an affinity for one biome and one people.
- **Genesis:** every faction plays one random agenda before Turn 1. Players watch it.

## A turn

### 1. Vagrant
Each spirit without a faction does both, secretly:
- **Guide** a faction nobody guides, unless it worships you or you were tied for it last turn. If several want the same one: a sole biome affinity wins, then a sole people affinity, otherwise nobody gets it and those tied are barred from it next turn.
- **Place an idol** (Era 1 only, once per vagrant spell) in the void: Battle, Affluence or Sprawl. One idol per spirit per place.

If nobody can be guided, a spirit may **Swell** for 10 VP.

### 2. Agenda
- Guided (Era 1): draw 1 + influence cards from the faction's pool, choose one, then influence drops by 1. It starts at 3.
- Unguided: plays a random card from its pool.
- **Expand:** the card and its target are chosen together.
- **Change:** choosing the card locks it in. Only then are the modifiers revealed (1 + influence of them), and one is picked.

Agendas resolve Trade, Steal, Expand, Change. The same type resolves simultaneously.

| Agenda | Effect | Each modifier adds |
|---|---|---|
| Trade | +1 gold, +1 per other trader, +1 per faction expanding. +1 Regard with each trader | +1 gold and +1 Regard per trader |
| Steal | Each neighbour loses 1 gold and 1 Regard; gain what they lose. Regard at -2 or lower means war | +1 gold stolen, -1 Regard |
| Expand | Pay gold equal to Power to raise land next to yours. If it fails, gain 1 gold instead. Two factions choosing the same place both fail | -1 cost, +1 gold on failure |
| Change | Gain one permanent modifier | - |

Unguided factions prefer to expand onto idols.

### 3. War
- **Era 1:** resolves the turn it is declared. With exactly one side guided, that spirit names the winner. Otherwise each side rolls a die and adds Power; a tie has no winner.
- **Spoils:** the winner draws an agenda card and plays it at once. A guiding spirit draws 1 + influence and chooses. Spoils Expand takes land from the loser.
- All wars resolve simultaneously.

### 4. Scoring
For each faction, idols on its land score for the spirit it worships:

| Idol | Scores |
|---|---|
| Battle | 5 VP per war won |
| Affluence | 2 VP per gold gained |
| Sprawl | 5 VP per land gained |

Points are whole numbers, rounded when scored.

### Ejection
At 0 influence the spirit swaps one card in the faction's pool for another, then becomes vagrant. The last Expand in the world cannot be swapped out.

### Worship
Only the guiding spirit can gain a faction's Worship. It is checked when guidance begins, when the faction's land changes, and just before guidance ends. The guide takes it if nobody holds it, or if they have at least as many idols on that land as the holder.

### Lost land
A faction with no land loses its gold and returns on a new land anywhere in the void, chosen by its guide or at random.

## Era 2: Dusk

- Every guide is ejected as it begins. The new goal is the highest score plus twice the lobby goal. If Era 1 is skipped, AI plays it as a time-lapse, scores reset, and the goal is twice the lobby goal.
- No new idols. Each idol pays half to its owner and half to the worshipped spirit. Affluence pays half.
- **Guidance is four turns:** Restrain (name one agenda type the faction will not play until its guide leaves, not even as spoils; three others from its pool follow in a secret order, and if the pool has too few, the gaps are filled with random other agendas), Shape (pick 1 of 3 cards for the faction), Adapt (pick 1 of 3 for yourself), Eject. Being dealt fewer than 2 cards gives 5 VP instead.
- **Wars** are declared one turn and resolved the next, on a chosen stretch of border. If exactly one side is guided, that spirit chooses it. Every guide involved adds one die to either side. Spoils Expand takes the loser's battleground land, and fails if the loser no longer has it.
- Shape and Adapt cards: `src/rules/cards.ts`, shown in the game's codex.

## Hidden information
Players never receive other players' hands, unrevealed choices, or a faction's secret agenda order.
