# Browser Client + Python Backend Plan

The goal is a seamless browser-playable Impetus while keeping the existing Python server and rules as the authoritative source of truth.

## Target Architecture

- Transport: WebSocket.
- Backend: new browser-facing Python backend module that reuses existing server rules and room logic instead of rewriting gameplay.
- Protocol: neutral JSON Schema contracts, used to validate Python messages and generate TypeScript types.
- Client: Vite + React + TypeScript app with React DOM for lobby, HUD, prompts, cards, settings, results, and accessibility-sensitive UI.
- Board renderer: Phaser for the tactical hex map, camera, selection, highlights, markers, and map-space animation.
- Client state: Zustand.
- Runtime model: browser client receives per-player snapshots plus domain events. The server never sends one player another player's private hand or prompt data.
- Single-player: private hosted backend room with AI seats. No account or manual server setup, but still server-authoritative.
- Identity: anonymous room code plus local reconnect token.
- Hosting target: static browser client plus Python backend on Render, with in-memory rooms for the first release.
- Verification posture: trace-first. Browser work should be driven by recorded real Python server traffic and live local backend checks.

## Milestone 1: Browser Backend Boundary

Goal: add a browser-specific backend entrypoint without changing game rules.

Implementation:

- Add `server/browser_server.py`.
- Reuse `server/game_state.py`, `server/server.py`, and `server/pending_choices.py` where practical.
- Keep `server/server.py` working for the current PyGame client.
- Define browser room/session objects only where the browser needs different lifecycle behavior.
- Add CLI support such as `python main.py browser-server <host> <port>`.
- Keep rooms in memory.

Tests:

- Existing `python -m pytest tests/` still passes.
- New backend unit tests can create a room, join a seat, mark ready, and start a match.
- A smoke test can open a WebSocket connection and receive a valid connection/session response.

Exit criteria:

- The browser backend can run locally without breaking the PyGame server path.
- A basic room lifecycle works over WebSocket.

## Milestone 2: Protocol Envelope and JSON Schema Foundation

Goal: create stable neutral message contracts before building much UI.

Implementation:

- Add schema files under `shared/schema/`.
- Define a common message envelope:
  - `type`
  - `payload`
  - optional `request_id`
  - optional `protocol_version`
- Define initial client-to-server schemas:
  - create room
  - join room
  - reconnect
  - ready/unready
  - start game
  - submit choice
- Define initial server-to-client schemas:
  - connected/session info
  - room state
  - game start
  - game snapshot
  - phase start
  - waiting for
  - phase result
  - error
- Add Python schema validation helpers for tests and optional dev-mode runtime validation.

Tests:

- Schema tests validate example messages for every initial message type.
- Existing Python server messages used by the browser backend validate against schemas.
- Invalid payload examples fail validation.

Exit criteria:

- Every browser backend message crosses one schema-validated boundary in tests.

## Milestone 3: Public Snapshot and Private Player View

Goal: separate public game state from player-private data.

Implementation:

- Define `PublicSnapshot` schema:
  - phase and turn
  - board ownership
  - faction state
  - visible idols
  - public scores
  - public waiting state
  - public room/player status
- Define `PlayerPrivateView` schema:
  - player id
  - reconnect/session seat info
  - private hand or private choices
  - current targeted prompt, if any
- Ensure the browser backend sends per-player messages, not one universal full state blob.
- Add a test helper that asserts private fields are absent from other players' payloads.

Tests:

- Multi-player snapshot test confirms each player receives only their own private view.
- Reconnect snapshot test restores the correct private view for the reconnecting token.
- Existing game-state tests continue to pass.

Exit criteria:

- A browser client can safely render public state and its own private choices without seeing other players' hidden data.

## Milestone 4: Domain Events for Browser Animation

Goal: explain state changes to the browser without making events the source of truth.

Implementation:

- Define `DomainEvent` schema.
- Start with events needed for visible UX:
  - phase advanced
  - choice requested
  - choice submitted
  - agenda changed
  - idol placed/moved/changed
  - faction worship/guidance changed
  - war resolved
  - victory points awarded
  - game ended
- Send full snapshot plus events after accepted commands and phase results.
- Keep snapshots authoritative; the client must remain correct if it ignores events.

Tests:

- Unit tests verify that key phase results include both a current snapshot and event list.
- Replay-style tests confirm applying the final snapshot gives correct renderable state even if events are ignored.

Exit criteria:

- Browser-facing phase results carry enough event information for animation/logging while remaining snapshot-safe.

## Milestone 5: Trace Recording and Replay Fixtures

Goal: make browser work trace-first.

Implementation:

- Add a trace recorder for browser backend messages.
- Store traces as JSONL under a test fixture directory.
- Generate initial traces:
  - room creation and start
  - single-player AI room start
  - normal phase start
  - one sub-phase prompt
  - one phase result with events
  - reconnect during an active prompt
- Add a small trace validator that checks every line against JSON Schema.

Tests:

- Trace fixtures validate against schemas.
- Trace generation tests can produce deterministic traces from seeded or controlled game setup.

Exit criteria:

- The browser client can be developed and tested against real server message streams instead of invented mock data.

## Milestone 6: Browser Client Scaffold

Goal: create the browser app shell and typed protocol client.

Implementation:

- Add a new browser client app.
- Use Vite + React + TypeScript.
- Add generated TypeScript types from JSON Schema.
- Add WebSocket client wrapper:
  - connect
  - create room
  - join room
  - reconnect
  - send command with optional request id
  - receive typed messages
  - expose connection state
- Add Zustand store with separate slices:
  - connection/session
  - room
  - public snapshot
  - private view
  - prompt
  - events
  - local UI state

Tests:

- Typecheck passes.
- Unit tests cover WebSocket message reducer behavior.
- Trace replay test feeds fixture messages into the client store and checks resulting state.

Exit criteria:

- The browser app can consume trace fixtures and represent connection, room, phase, and prompt state in Zustand.

## Milestone 7: Lobby, Room, and Reconnect UI

Goal: make browser room lifecycle usable.

Implementation:

- Build React DOM screens for:
  - create private single-player room
  - create multiplayer room
  - join by room code
  - ready/unready
  - start game
  - reconnect from local token
  - disconnected/error states
- Store reconnect token in local storage.
- Treat anonymous identity as room-scoped name plus reconnect token, not an account.

Tests:

- Component tests cover create/join/reconnect state transitions.
- Browser E2E test creates a room against local browser backend.
- Browser E2E test reloads and reconnects to the same seat.

Exit criteria:

- A user can create, join, start, disconnect, and reconnect from the browser.

## Milestone 8: Choice Prompt System

Goal: make server-driven choices playable in the browser with invalid choices prevented client-side.

Implementation:

- Define `ChoicePrompt` schema with:
  - choice id
  - phase/sub-phase id
  - target player
  - legal options or structured constraints
  - submit command shape
  - display metadata
- Implement prompt components for current interactive sub-phases:
  - change choice
  - ejection choice
  - expand choice
  - winner choice
  - spoils choice
  - spoils change choice
  - spoils expand choice
  - respawn choice
- Disable invalid actions in the browser.
- Keep server-side validation authoritative.

Tests:

- Schema tests cover every prompt type.
- Client reducer tests confirm prompts enable only legal actions.
- Backend tests reject invalid or stale choices.
- E2E tests submit at least one legal choice from the browser.

Exit criteria:

- Every current server interactive sub-phase has a browser prompt path and matching validation.

## Milestone 9: Phaser Tactical Board

Goal: render the actual game board from server snapshots.

Implementation:

- Add Phaser board scene embedded in React.
- Render:
  - hex grid
  - faction ownership
  - idols
  - war/battleground markers
  - selected/hovered hex
  - legal targets from active prompts
- Add camera pan/zoom.
- Map Phaser clicks to semantic browser actions, then to prompt selection state.
- Keep Phaser as a renderer/input surface only; Zustand and server snapshots remain the state source.

Tests:

- Unit tests cover coordinate conversion and selection mapping.
- Trace replay test confirms expected board entities are present after fixture messages.
- Browser E2E smoke test verifies the Phaser canvas renders nonblank content.

Exit criteria:

- The browser shows a real tactical board driven by authoritative snapshots.

## Milestone 10: HUD, Cards, Event Log, and Results

Goal: make the browser version understandable and pleasant to play.

Implementation:

- Build React DOM surfaces for:
  - phase/turn HUD
  - player status
  - faction status
  - current prompt
  - hand/card display
  - agenda/idol details
  - event log
  - scoring breakdown
  - game-over results
- Use domain events for log entries and animation hints.
- Keep all gameplay decisions routed through prompt actions, not ad hoc UI commands.

Tests:

- Component tests cover HUD rendering from trace-backed snapshots.
- Trace replay tests cover scoring/result display.
- E2E test reaches at least one animated/result state from a live local backend.

Exit criteria:

- A browser user can understand the current state, act on prompts, and see why state changed.

## Milestone 11: Single-Player Private AI Rooms

Goal: make single-player feel seamless while still using the authoritative Python backend.

Implementation:

- Add a one-click single-player flow.
- Browser sends create-room request with AI seat settings.
- Backend creates a private room, fills AI seats, starts or readies as appropriate.
- Same WebSocket, snapshot, prompt, and event path as multiplayer.
- Clearly handle backend connection failure with retry/error UI.

Tests:

- Backend test creates an AI-backed private room and advances into gameplay.
- E2E test starts a single-player browser game from the first screen.
- Trace fixture validates a single-player AI room start.

Exit criteria:

- A user can start playing solo from the browser without manually configuring a server or room.

## Milestone 12: Hosting on Render

Goal: deploy a usable browser build with a hosted Python backend.

Implementation:

- Add backend start command for Render.
- Add environment configuration for host, port, allowed origins, and dev/prod validation mode.
- Add static client build configuration.
- Configure frontend to use the hosted backend WebSocket URL.
- Add app-level room expiry:
  - lobby idle expiry
  - in-progress idle expiry
  - completed-game expiry
- Document that first release rooms are in-memory and can be lost on backend restart or redeploy.

Tests:

- Local production-mode backend smoke test.
- Local production client build succeeds.
- Deployed smoke test can create a room and receive a snapshot.

Exit criteria:

- The browser client and Python backend are deployed and playable through the hosted URL.

## Milestone 13: Multiplayer Hardening

Goal: make real multiplayer resilient enough for public play.

Implementation:

- Harden:
  - disconnect detection
  - reconnect token restoration
  - stale command rejection
  - duplicate connection handling
  - room not found / seat taken errors
  - server restart messaging
  - spectator behavior, if included
- Add heartbeat or ping/pong handling if needed by hosting behavior.
- Keep per-player private views covered by tests.

Tests:

- E2E reconnect test during an active prompt.
- Backend tests for stale choice id, wrong player choice, and duplicate reconnect.
- Manual multiplayer pass with two browser sessions.

Exit criteria:

- Browser multiplayer survives refresh, temporary disconnect, and common invalid-command cases.

## Milestone 14: Full Gameplay Coverage Pass

Goal: ensure all implemented Python gameplay is playable through the browser.

Implementation:

- Walk every current phase and sub-phase:
  - lobby
  - automated setup/opening turn
  - vagrant phase
  - agenda phase
  - war phase
  - scoring
  - cleanup
  - Era 1 to Era 2 transition behavior, where implemented
- Add missing prompt adapters, event mappings, and display surfaces.
- Expand trace fixtures for each gameplay path.

Tests:

- Trace validation covers every interactive sub-phase.
- E2E tests cover one normal full game or shortened deterministic game.
- Existing Python tests continue to pass.

Exit criteria:

- The browser client can play the same currently implemented game as the PyGame client.

## Milestone 15: Accessibility and UX Polish

Goal: make the browser version feel like a real web game, not a debug shell.

Implementation:

- Add keyboard-accessible controls for menus, prompts, and critical actions.
- Ensure DOM prompts/cards have readable labels and focus behavior.
- Add responsive layout for common desktop and laptop sizes.
- Add loading, reconnecting, and error states.
- Add settings for audio/animation speed/reduced motion if relevant.

Tests:

- Component tests cover important accessible labels and disabled states.
- Browser viewport checks for common desktop/laptop sizes.
- Manual pass with keyboard-only prompt submission.

Exit criteria:

- The browser client is usable without relying only on canvas clicks.

## Milestone 16: Release Candidate Verification

Goal: verify the whole browser path before cleanup.

Implementation:

- Freeze message schemas for the first browser release.
- Run all automated tests.
- Run manual passes:
  - single-player start to scoring
  - multiplayer room create/join/start
  - at least one sub-phase choice
  - at least one animated phase result
  - reconnect during active prompt
  - hosted Render smoke pass

Tests:

- `python -m pytest tests/`
- Browser client unit tests.
- Browser client E2E tests.
- Schema validation tests.
- Trace validation tests.

Exit criteria:

- No known blocking browser gameplay issues remain.

## Milestone 17: Final Cleanup

Goal: remove scaffolding, dead code, and temporary migration aids after the browser path is working.

Implementation:

- Delete unused temporary trace fixtures, debug-only scenarios, and throwaway scripts.
- Remove duplicated protocol helpers that schemas replaced.
- Prune obsolete comments and docs.
- Update `README.md` with the new browser run/deploy instructions.
- Update `AGENTS.md` if source-of-truth or workflow guidance changed.
- Confirm `.gitignore` includes only active generated outputs.
- Ensure no obsolete browser implementation plans or experiment references remain except in historical notes if explicitly desired.

Tests:

- Full automated test suite still passes.
- Fresh clone/run instructions work.
- Search audit confirms no obsolete web-port plan references remain.

Exit criteria:

- The repository describes and contains only the current supported architecture plus intentional legacy PyGame support.
