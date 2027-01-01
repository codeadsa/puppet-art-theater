## Findings that need your decision

### A. The module doesn't do what the spec says, or misbehaves (A1–A5 fixed; A8 accepted as is; A6 and A7 are notes)

| # | Severity | Finding | Requirement |
|---|---|---|---|
| A1 | ~~High~~ **FIXED** | **(Fixed 2026-12-26.) The stage stopped animating after a puppet is removed while its dimming is still running.** A spotlight or talk change dims the other puppets over 0.3 s. If one of those puppets is destroyed *instantly* in that window (Cut transition, or a puppet that hasn't finished appearing, e.g. a quick Show stage → Hide stage), the dimming animation touches a destroyed picture and throws `Cannot read properties of null (reading 'scale')` in `#applyDim` ([stage-renderer.js](../../modules/puppet-art-theater/scripts/stage-renderer.js)). That one exception kills the module's single animation loop on that screen: a puppet that enters afterwards stays stuck at its starting offset (checked: a Slide-in stayed at x = 480 for 2.5 s on **both** the GM's and the player's screens) and nothing new animates until F5. Reproduced on demand with Transition = Cut: spotlight A, then disable B straight away. In the full test run this error appeared in about half of all tests. | PAT-37, 53, 34b |
| A2 | ~~Medium~~ **FIXED** | **(Fixed 2026-12-26: Esc now closes only the open menu, on a page-level key listener that runs before Foundry's; the next Esc is Foundry's. Also covers the players' emoji menu and the cameo list, which used to open the Game Menu.)** **Esc while a Backstage menu is open closes the whole Backstage window**, not just the menu (the spec says the menu closes on Esc). Foundry's own "dismiss" key handling closes the window as well. | PAT-35d, 35g |
| A3 | ~~Medium~~ **FIXED** | **(Fixed 2026-12-26: the thumbnail picture flips with Mirror.)** **Mirror doesn't flip the Backstage thumbnail** (the spec: "The Backstage thumbnail flips too, so you can see it"). The stage flips; the thumbnail's `transform` is `none`. | PAT-24 |
| A4 | ~~Low–medium~~ **FIXED** | **(Fixed 2026-12-26: the second click of a double-click on a ⓧ is ignored, for backdrops and for puppets.)** **Double-clicking a backdrop's ⓧ removes two backdrops**: the first click removes it, the row closes up, and the next thumbnail's ⓧ is under the pointer for the second click (4 → 2 in the test). There's no confirmation, and the spec expects double-clicks on ⓧ (PAT-71c). | PAT-71c, 71g |
| A5 | ~~Low~~ **FIXED** | **(Fixed 2026-12-26: the setting now redraws Backstage.)** **The "Talk" mute box doesn't appear or disappear** when "Players can talk by hovering their puppet" is switched until Backstage next redraws (that setting has no refresh hook; the other three mute boxes update live). | PAT-65i |
| A6 | Low | Backstage's dropdown choices are saved by reading the saved choices, changing one, and writing them back, so two changes in the same instant lose one. Only a script can do that; two human clicks are far enough apart. | PAT-39 |
| A8 | **Fixed 2026-12-31** (was Low, accepted) | **Puppets can settle off-centre after the sidebar opens or closes.** The stage re-measures the sidebar only twice (straight away, and 400 ms later) and never again, so if the sidebar is still moving at 400 ms the spots end up in the wrong place until something else redraws the stage (checked: the right-hand puppet stopped 22 px from where it belongs, and a window resize snapped it into place; in the loaded test run it stopped about 270 px away). On a quick machine it's probably invisible. | PAT-30b |
| A7 | Info | On PF2e's NPC sheet the Add to stage icon is the *second* header button (after PF2e's own "configure sheet"); on character, vehicle, hazard, loot and familiar sheets it's the first. These sheets are the older window style with no ⋮ menu, which the spec assumes. | PAT-15b |

**Fix for A8 (done 2026-12-31):** the spots are also re-placed whenever the sidebar's size actually changes (a resize observer on it, once it has been still for 150 ms), not only at two fixed times.

**A1 fix, as built:** the dimming animation now does nothing once its puppet is destroyed, and the shared animation loop catches an error in any one animation, drops just that one (with a console warning) and carries on, so one bad animation can no longer stop the stage. A regression test reproduces the exact case (Cut, spotlight, instant removal): it fails on the old code and passes now, and the full run raised no page errors at all (before: about half the tests).

### B. The spec was out of date or contradicted itself: **all of B1–B10 are now fixed in the spec** (2026-12-26)

The table lists what was wrong; the numbers it checks are now read from the spec itself, so the spec-lint tests all pass. Cry and Bawling rows were added to the §9a table, with wording based on their art and data, so please read them over. The old copy of the spec is in the scratchpad (`requirements.before-lint-fix.md`).

| # | Where | What's stale |
|---|---|---|
| B1 | PAT-65i | The ID was used **twice** (the HUD row is now PAT-65k); the mutes row said "three checkboxes" but listed four (now "four"). |
| B2 | PAT-30a, PAT-37, §9a Slide row, Phase 1.6 checklist | Still describe **4 spots** (Spot 1–4; Slide "spots 1–2 from the left, 3–4 from the right"; centres at 1/8, 3/8…). The code uses 6 spots and slides in from the nearer side (spots 1–3 from the left, 4–6 from the right). |
| B3 | PAT-81, PAT-88 | Playbill spots `1:` to `4:` and "a spot other than 1–4" (Playbills aren't built, but the rule needs 1–6 before they are). |
| B4 | PAT-45, §9a table | "starting with 17 (now 22)": the data has **34** emotions. The §9a table has no rows for **Cry** and **Bawling**, and its "Sad" row still describes the old combined Sad. |
| B5 | PAT-70 vs PAT-71 | PAT-70: Backstage opens "about 720 × 680"; PAT-71: 1000 px wide. It opens 1000 × 780. |
| B6 | PAT-71, PAT-71d, PAT-71f | The Hide menu is described as "Puppets · Backdrop · Hide stage" and "Hide backdrop is in the Hide menu". It's now **Hide puppets · Hide all** (PAT-35g); Hide backdrop is the double-click. |
| B7 | PAT-35g | "Players' raise hands come back while hidden": it's now Request spotlight (a lightbulb). |
| B8 | PAT-18 | The Axeom row says "(theater-mask icon)"; it's the person-with-a-plus now. |
| B9 | §9b | "28 entries in total" (37 are listed) and "seven groups … Extras" (6 headings; Extras was removed). |
| B10 | PAT-15a, PAT-15b | Assume a ⋮ menu on every sheet (see A7). |

### C. Not built yet (planned, so not failures)
Phase 4: **Playbills** (PAT-80 to 85, 87, 88), **Copy as Playbill** (PAT-86) and **Pause / Unpause / Discard changes** (PAT-35e, 35f). Phase 5: **ambient audio** (PAT-90 to 92). Phase 6: the user guide. The spec's Backstage layout (PAT-71) already lists the Pause, Discard and Copy as Playbill controls; they aren't in the window yet. The tests confirm they're absent.

### Also added with the A2–A5 fixes (2026-12-26)
Mouse over the **Emotion** or **Effects** dropdown, then click: the list that just opened by hover now stays open (a click within about 1 s of it opening is ignored), so it no longer closes on the click you meant as "open". The Hide and Clear menus are left alone (their rest-and-click shortcut depends on that first click).

### Also added (2026-12-26): emotion duration buttons (PAT-41b)
Every emotion in the Backstage list, the players' menu and the acting Show emotion list has **pin · stopwatch · 1×**. Tested: all 34 emotions get the three buttons (not <clear>, not the group rows); the order on both sides (1× next to the parent list); pin; the stopwatch (counts from first seen, shows the time left, ends at <clear>, waits while the puppet isn't on screen, restarts or ends on any other pick); 1× (plays once on every screen, then back exactly as it was, nothing saved, countdown unaffected, says so when the puppet isn't on screen); and the players' side (shared 10 s timer, Emotions mute). How the buttons *look* is for your eyes.

### D. Not covered by automation
- How things **look**: each emotion's art and animation, each of the 24 backdrop effects and the 7 one-time actions, the face drawings on a real face, transition smoothness, the blur quality. The tests check that they run without errors, appear when they should and match the spec's lists; whether they look right needs eyes. (`spec-map.json` marks each as "partly automated".)
- A **detached** (pop-out) Backstage window (PAT-74).
- **Axeom HUD**, **pf2e-hud** and **Theatre Inserts** integrations: those modules aren't installed in the test world, so only Foundry's own token HUD, the Actor Lineup, the macro and the API were exercised (PAT-5, 18, 65i, 95d).
- The headless browser draws at about 5 frames a second, so timing checks allow ±250 ms.
