# CLAUDE.md

Guidance for coding agents working in this repository.

## Workflow rules

- **Never commit or push** unless the user explicitly asks. Do not proactively commit, tag or push after finishing a task.
- **Version tags**: when asked to commit and push as the "next version", check `git tag -l` and increment. Never overwrite a tag.
- The worktree may contain user edits. Do not revert unrelated work.

## What this is

Impetus, a static TypeScript + Three.js + Preact page for GitHub Pages. No server.

- `lab/`: the balancing and design lab. Start at `lab/README.md`; `lab/JOURNAL.md` says what comes next.
- `docs/RULES.md`: current game rules. `docs/archive/`: old design documents, not maintained.
- `REDESIGN_PLAN.md`: the plan the rebuild followed: visual rules, budgets, playtest checkpoints.

## Commands

```bash
npm run dev
npm test
npm run build                  # type-check and production build
npm run size                   # download budget, also checked before deploying
npm run playtest               # plays the built page in Chrome; add sections: -- size,speed,slow,layout,learn,rooms,offline
node tools/clarity.mjs         # photographs random boards, also in grey and as seen with colour blindness
node tools/online.mjs          # one room over the real public relays
node lab/check.mjs             # is the balance lab sound?
```

## Code map

- `src/rules/`: the game itself, pure and seeded. `game.ts` is one generator that yields decisions; a save is the setup plus the answers, replayed. Raise `RULES_VERSION` when a change breaks old saves. `scenes.ts` holds the codex's playable situations.
- `src/game/`: `table.ts` (where a player sits; the rules run in `rules.worker.ts`), `room.ts` (host and guest over WebRTC; the host runs the rules and sends each guest only their own view), `theatre.ts` (plays a turn's beats), `tell.ts` (beats as sentences).
- `src/world/`: the 3D world. `hex`, `noise`, `biomes` and `landgen` never import Three.js; they also run in the terrain worker. `world.ts` turns a state into islands, idols, spirits, people and wars. `stage.ts` owns renderer, camera, camera shots, light and quality steps.
- `src/ui/`: Preact. `app.ts` holds what is shown and picked. `lessons.tsx` is First Dawn, `friends.tsx` the rooms.
- `src/sw.js`: offline worker; `vite.config.ts` fills in its file list.
- `#peoples` in the address shows all 36 combinations of people and land.
- Anything that first appears during play must be warmed in `Stage.warm` or `World.rehearse`, or its shader compiles mid-game and stutters.

## Visual rules

1. Matter shows the faction. 2. Coloured light shows the player. 3. White light means "you can pick this". 4. Red light means war. Gilt belongs to the interface and the peoples' own signs.
