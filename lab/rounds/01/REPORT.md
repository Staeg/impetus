# Round 1

24 December 2026. Three games, six agents, 179 reasoned decisions (31 of them deliberately bad), each replayed up to 240 times. Beside them, thirteen trials and five surveys of 1,500 AI games. No rules were changed.

| Table | Seats | Winner | Agents |
|---|---|---|---|
| a | 4, both eras | Dune (AI) 349 | Reckoner 81, Believer 89 |
| b | 3, both eras | Cedar (AI) 321 | Reckoner 204, Believer 309 |
| c | 5, Dusk only | Dune (AI) 206 | Reckoner 3, Believer 24 |

## Most surprising

1. **The world can die.** In about 1 AI game in 1,300, ejection swaps remove every Expand card. No land rises, idols hang in the void for good, and nobody can score. Seed 764 stands at 0-0-0-0 on turn 150, with 3,475 gold in the Jungle.
2. **"Will not Steal" is a lie 39% of the time.** Restrain removes one *card*, not the agenda. If the pool holds two, the people do it anyway. `docs/RULES.md` says "remove one agenda type". All six agents ran into it. One paid for it with a lost plan.
3. **Loyalty does not pay.** Naming the winner of a war moves the lead by about 8 VP, so the choice is real. But choosing your own people is no better than betraying them: +0.5 ±0.6 against -0.5. In Dusk it is the same. The grandest moment in the game is, on average, neutral about whose side you are on.
4. **One Adapt card outweighs almost everything else.** Avatar of Affluence: +15 points of win chance against the other cards offered. Avatar of Battle and of Sprawl, its twins by name and picture, *cost* 4 each. Adapt has by far the highest stakes of any decision measured, and which cards you are dealt is luck.
5. **Losing your last land is not a disaster.** The guide of a fallen people *gained* on the table over the next six turns (+9.6 ±2.6). They return anywhere, even onto an idol, and Expand is cheap again. Three agents called it "a free relocation" or "a blessing".
6. **The story is a good guide, on the whole.** Moves the agents rated "ought to be strong" were worth +12 against other options, "ought to be weak" -7. At all three tables the Believer outscored the Reckoner. The mismatches here are exceptions in a game whose fiction mostly tells the truth.

## Where looks and results part

Numbers refer to `lab/PROMISES.md`.

| | Looks like | Is | Evidence |
|---|---|---|---|
| P1 | Three equal idols | Affluence is 83% of all VP. Placing one instead of Sprawl is worth 10 points of win chance | survey, trial |
| P1 | War is rare and momentous | 26 wars in 6.5 turns of Dawn, four every turn | survey |
| P1 | Land rising is the heart of the game | In Dawn more expansions shatter on a rival's claim (6.8) than succeed (4.0). Agents' bets on land came true 37% of the time; they expected 63% | survey, bets |
| P4 | A people's fall is tragic | Worth something to its guide | survey |
| P5 | The victor triumphs | Depends on who is worshipped, not on whose side you are | trial |
| P7 | Mesa are the traders, Jungle the thieves | Plains, the farmers, earn most (233 VP a game). Mesa earn least (68). Yet no people is measurably better to *guide* | survey, trial |
| P8 | Theft has consequences | Regard falls to -170 and nothing happens beyond -2. Steal brings four times the gold of Trade | survey, all tables |
| P11 | A bond with a land and a people | It settles ties. Guiding your own is not measurably better | trial |
| P12 | A tie is a small, shared loss | -21 VP of lead over six turns, against +3 for those who begin guiding | survey |
| P14 | Every card changes how you play | Unilateral Agreement, Globalization, Hellbound and Amplified Trade make no measurable difference | trial |

**Kept its promise:** Dusk is open but not blind (Dawn's leader wins 52% at four seats). Great peoples pay their worshipper as well per idol as small ones, no better. Bad moves are mostly bad: 17 of 31 experiments were measurably worse, by lead or by victory, and only 2 better.

## Scored again, by victory

Added the same day, at the user's request. Every decision was replayed to the end of the game as well.

- **Early lead and victory mostly agree.** Decisions that gain more lead also gain more win chance (r = 0.77 between decisions). But within the replays of one decision, being ahead six turns on only loosely foretells the winner (r = 0.33; Dawn 0.28, Dusk 0.38). A lead is a good sign, not a verdict.
- **Victory is harder to prove.** By lead, 40% of first choices were clearly better; by victory alone, 11%. Few single decisions settle a game. The ones that did were nearly all about *where to go* and *whose side wins*, not which agenda to play.
- **Two choices paid now and cost the game:** Usurper over Plains Devotion (a.0 #79: +11 VP, -8 points of win chance), and stacking Steal on the River on leaving it (b.1 #119: +6 VP, -12 points). With this many decisions, one or two could be chance.
- **The opening counts.** One first idol, placed on a quiet edge beside one people only, cost 18 points of win chance (a.0 #1). The agent chose it *because* nobody else could reach it.

## Questions without a clean answer

*The user's answers are in `lab/JOURNAL.md`. Findings 1 and 2 have since been fixed; this report describes the rules as they were, kept as the variant `rules-1`.*

1. **Is Affluence too strong, or do thieves make it so?** Nearly all its gold is stolen, not traded. Taming Steal might mend P1, P8 and P7 at once, or it might leave the game without an engine.
2. **What should a runaway fear?** Four agents asked how to stop a rich people that worships a rival. In Dusk no new idols can be placed, so only those who already have one there can contest it. Is that a siege worth having or a dead end?
3. **How do two like-minded players escape each other?** At table b both agents tied for the same people four turns running: both are barred together, both move on together, and both lost about four turns while the AI took 49 VP in one. Is this drama, or a trap for exactly the players who read the board well?
4. **Is the AI strong, or were the agents hobbled?** An AI won every table. But one agent decision in six was a forced mistake, and three games are three games.
5. **Is hatred meant to be free?** Regard below -2 has no further effect. Whether it *should* is a matter of taste, not numbers.

## How far to trust this

- Tied contests, falls and wars won are "what followed", not "what it caused". Strong players may simply tie more often. Trials and replays do not have this weakness.
- Replays are continued by the AI, which never plans. Combinations are undervalued: Avatar of Battle with Plains Devotion paid the Believer at table b 30 VP a war, though the replays called taking it a mistake, now (-38 VP) and for the game (-23 points of win chance).
- AI habits colour the surveys. It favours crowded places for idols, which feeds both ties and shattered land.
- 24 of 148 honest first choices were measurably worse than the alternative the agent had rejected. The agents play well, not perfectly.
- The first version of the trials averaged away the stakes of a choice, and would have reported "naming the winner makes no difference". They now measure how far apart the options truly are.

Evidence: `evidence/`, `judged.json`, and each table's `game.json`.
