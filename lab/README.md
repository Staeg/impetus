# The lab

Where Impetus is balanced and its design questioned. An agent pilots it; the user looks in now and then.

The aim is **not** equal win rates. It is that what the game shows and says matches what happens: a triumph should pay, a disaster should cost, a bold name should do something bold. A weak option is fine if it looks weak.

## A round

1. **Set up.** `node lab/table.mjs new <round>/<game> --seats 4 --eras both --ai keen --seed N`. Three games, varied in seats and eras: one against `keen` AI, one against the gentle `calm`, one `mixed`. `--experiments off` gives a table without forced mistakes, to see how agents really fare. Two seats are agents, the rest AI.
2. **Play.** Two agents per game, each briefed with `lab/player.md` and nothing about earlier findings: seat 0 a Reckoner, who counts, and seat 1 a Believer, who trusts the story. If Believers are punished, the story lies. They bet on their decisions, are told on some to play what they think is worse, and must judge each bet when it falls due.
3. **Judge.** `node lab/judge.mjs <round>`. Every reasoned decision is rewound and replayed hundreds of times with the pick, the alternative and other options. This says whether the *decision* was good; the game itself only says whether it was lucky. It is scored twice, by lead six turns on and by who wins in the end.
4. **Widen.** `node lab/sim.mjs`, output kept in the round's `evidence/`. Agents' claims are guesses from a handful of games. Any claim worth reporting is tested in bulk, with choices made at random where cause matters.
5. **Report.** `lab/rounds/<round>/REPORT.md`: most surprising findings, then questions with no clean answer, then the evidence. Update `lab/JOURNAL.md`.

## A balancing pass

After about three rounds, or when the journal holds a mismatch seen in two rounds. Not before: one round is a hunch.

1. Take mismatches from the journal, worst first. A mismatch is a line of `lab/PROMISES.md` that the numbers contradict.
2. Write each candidate fix as `lab/variants/<name>.mjs`. It patches the rules in memory; the source stays as it is.
3. Compare with `--variant <name>` in `sim.mjs`. A fix must mend its mismatch without breaking another promise. Prefer the smallest change, and prefer changing the *presentation* when the rule is good and the look is wrong.
4. Test under `--ai keen` and `--ai calm`: a fix that only works against one of them is not done.
5. Apply the winners to `src/rules/`, update `docs/RULES.md`, the codex and tests, and raise `RULES_VERSION`. Leave it uncommitted for the user.
6. The next round is played on the new rules, by agents who are not told what changed.

## Now and in the end

A decision, a card or an approach is judged on **both** counts, never on early VP alone:

| Lead after six turns | Victory | Call it |
|---|---|---|
| better | better, or cannot be told | better |
| cannot be told | better | better: an investment |
| better | worse | now against later. Report it; this is often where the interesting design is |
| worse | worse, or cannot be told | worse |

Victory is noisier than lead, so many decisions show only in the first column. That is no proof they do not matter in the end. The judge prints how closely the two agree, and lists where they part. `survey` ends with *what goes with winning*: what winners did more of than others at the same table. That is a correlation: use it to ask questions, and a trial to answer them.

## What the numbers mean

- **Lead**: a player's VP minus the average of the others. **Gap**: how much more lead one option gives than another, six turns later. Win chance is in points: +5 means 30% becomes 35%.
- Replays are continued by the `keen` AI, which does not plan ahead. An option whose worth lies in a plan is **undervalued**. When agents and replays disagree, that is a question, not a verdict.
- Replays reshuffle secret agenda orders, and simultaneous choices by others are made anew, so an option is judged on what could be known.
- **Stakes** in a trial: how far apart the options of one decision typically are, luck removed. An average near zero with high stakes means "it depends", not "it does not matter". With few options use `--runs 40`, otherwise at least 16; four are too few to see stakes.
- Gaps carry a standard error. Under two of them, say "no measurable difference".
- `keen` always takes certain cards and hardly ever others. Never read a card's worth from how AI games went; use `sim.mjs trial`, which chooses at random.

## Files

`check.mjs` tests the lab itself; run it after changing any of these. `engine.mjs` loads the rules, `fork.mjs` rewinds a game, `pool.mjs` spreads work over cores, `table.mjs` is what players use, `judge.mjs` and `sim.mjs` measure. `variants/rules-1.mjs` brings back the rules round 1 was played with. `baseline/` is the current rules in bulk, to compare variants with. `PROMISES.md` is what the game's look promises. `JOURNAL.md` is the memory between rounds.
