# Impetus

A turn-based strategy game about unseen spirits steering six peoples on islands raised from the void. It runs entirely in the browser: alone against the computer, or with friends by room code. There is no server. After the first visit it also works offline.

The rules are in [docs/RULES.md](docs/RULES.md), and in the game's own codex.

```bash
npm install
npm run dev       # local page with live reload
npm test          # unit tests
npm run build     # production build in dist/
npm run playtest  # plays the build in Chrome and checks layout, buttons, speed and rooms
```

Every push to `master` that passes the tests and the size budget is published to GitHub Pages. This needs Settings > Pages > Source set to "GitHub Actions" once.

The earlier Python version is in the git history, tagged `python-final`.
