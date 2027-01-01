# Puppet Art Theater: automated requirement tests

Tests that drive a **real Foundry** (a GM and a player, in two headless Edge browsers) against the module and check it against
`../docs/requirements.md` and `../docs/stages.md`. Each test names the requirement IDs it covers. They live in the module's repo
(`tests/`), are left out of release zips (`.gitattributes`), and their results (`out/`) aren't committed (`.gitignore`).

## Setup (once)
The tests run against a **separate copy** of Foundry's data, never your campaign world:

* Data folder `<test data folder> (e.g. %LOCALAPPDATA%\FoundryVTT_PAT_Test)` with the `pf2e` system, the module junction-linked in, and a world `pat-test`
  (users `Gamemaster` (no password) and `Player 1` (password `p1`, owns the actor "Hero One"), actors `NPC A`–`NPC F`, one scene with their tokens).
* `fixtures/*.png` are copied to `Data\pat-test-art\` (a tall, a wide and a rectangular picture, three backdrops of different shapes) plus
  `granny.webp` (a portrait with a detectable face; any portrait with a face will do).
* Start it on port 30011:
  `node "<Foundry install>\resources\app\main.js" --dataPath=<test data folder> --port=30011 --world=pat-test --noupnp --noupdate`

## Run
```
node run.mjs                  everything (about an hour)
node run.mjs c-stage d-render only those suites (suites/*.mjs)
node run.mjs --id PAT-32a     only tests that cover one requirement
node run.mjs --grep "emoji|lineup"   only tests whose title matches
node run.mjs b-settings --merge   re-run some suites and keep the earlier results of the rest
node run.mjs --list           what's there
node report.mjs               builds out/report.md from out/results.json (+ spec-map.json, findings.md)
```
Screenshots land in `out/shots/`. `lib/harness.mjs` resets the world (empty stopped stage, every module setting back to its default,
no mutes) before each test.

## Notes
* The headless browser has no GPU, so Foundry draws at ~5 frames a second: timing checks have a ±250 ms tolerance.
* The module exposes a read-only `stageSnapshot()` (in `stage-renderer.js`) so tests can see what's drawn.
* Not covered by automation (see `spec-map.json`): how effects, emotions and transitions *look*, a detached Backstage window, and the
  Axeom HUD / pf2e-hud / Theatre Inserts integrations (those modules aren't installed in the test world).
