// Freeze (PAT-35e, 35f, 35h, 35i): the three stage states and their buttons, the frozen live stage, the queued stage, Go live,
// Return to frozen, Hide all and Hide puppets while paused, players acting while paused, the talk freeze, and saving both copies.
import { test, suite, reloadPage } from "../lib/harness.mjs";
suite("q-pause");

const MACRO = `await game.macros.find(m => m.flags?.["puppet-art-theater"]?.cameoMacro).execute(); return true`;
const click = (t, sel) => t.g(`const b = document.querySelector(${JSON.stringify(sel)}); if ( !b ) return false; b.click(); return true`);
const bottom = t => t.g(`return [...document.querySelectorAll(".pat-backstage .pat-bottom > button, .pat-backstage .pat-bottom > .pat-menu > .pat-menu-toggle")].map(b => b.textContent.replace(/\\s+/g, " ").trim())`);
const pill = t => t.g(`return document.querySelector(".pat-backstage .pat-pill")?.textContent.trim()`);
/** Who each screen draws (visible, not a cameo). */
const seen = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().puppets.filter(p => p.visible && !p.cameo && p.alpha > 0.5).map(p => p.id)`)).sort();
const bubbles = page => page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().puppets.filter(p => p.bubble).map(p => p.id)`);
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

/** n puppets; those in `eyes` (indexes) open; the stage Showing with Backstage open. */
async function live(t, { n = 3, eyes = [0] } = {}) {
  await t.set("activateOnFirst", false);
  const ids = await t.addPuppets(n);
  await t.g(`for ( const i of ${JSON.stringify(eyes.map(e => ids[e]))} ) await S.toggleEye(i); await S.showStage(); await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000);
  await t.sleep(2800);
  return ids;
}
const pause = async t => { t.check("(Pause pressed)", await click(t, '.pat-bottom [data-action="pauseStage"]')); await t.sleep(1200); };

test(["PAT-35h", "PAT-35e", "PAT-35a"], "buttons by state: Stopped, Showing, Paused (Resume replaces Show stage), and Hide all from a pause leaves Go live and the Hide menu (no Hide all)", async t => {
  const ids = await live(t);
  let b = await bottom(t);
  t.check("Showing: Pause and Hide are there; Show stage is not", b.some(x => x.startsWith("Freeze")) && b.some(x => x.startsWith("Hide")) && !b.some(x => /^Go live/.test(x)), b.join(" · "));
  await pause(t);
  b = await bottom(t);
  t.check("Paused: Resume, Return to frozen and Hide are there; Pause is not", b.some(x => x.startsWith("Go live")) && b.some(x => x.startsWith("Return to frozen")) && b.some(x => x.startsWith("Hide")) && !b.some(x => x.startsWith("Freeze")), b.join(" · "));
  t.check("the pill reads 'Paused'", (await pill(t)) === "Frozen", await pill(t));
  const st = await t.state();
  t.check("the stage is still Showing, flagged paused, with a frozen live copy", st.stage === "showing" && st.paused === true && !!st.live && Object.keys(st.live.puppets).length === 3);
  t.check("Preview did not switch itself on", (await t.g(`return R.isPreviewOn()`)) === false);
  t.check("Go live (while frozen) has a play arrow", await t.g(`return !!document.querySelector('.pat-bottom [data-action="showStage"] .fa-play')`));
  // Hide all while paused → Stopped: only Show stage
  await click(t, '.pat-menu[data-menu="hide"] [data-action="hideStage"]');
  await t.sleep(1200);
  b = await bottom(t);
  const s2 = await t.state();
  t.check("Hide all from a pause: Stopped, no longer paused, no frozen copy", s2.stage === "stopped" && s2.paused === false && s2.live === null, JSON.stringify([s2.stage, s2.paused, s2.live]));
  t.check("…and Go live is offered with the Hide menu (no Pause, no Return to frozen, no Resume)", b.some(x => x.startsWith("Go live")) && b.some(x => x.startsWith("Hide")) && !b.some(x => /^(Freeze|Return to frozen)/.test(x)), b.join(" · "));
  t.check("…the Hide menu has no Hide all while Stopped", !(await t.g(`return !!document.querySelector('.pat-menu[data-menu="hide"] [data-action="hideStage"]')`)));
  t.check("the pill reads 'Stopped'", (await pill(t)) === "Stopped");
});

test(["PAT-35e", "PAT-35f"], "while paused players (and the GM, unless previewing) keep seeing the live stage; the GM's edits wait in the queued one; Preview shows it", async t => {
  const [a, b, c] = await live(t);                                       // only A is on stage
  t.check("before the pause both screens show A", same(await seen(t.pl), [a]) && same(await seen(t.gm), [a]));
  await pause(t);
  await t.g(`await S.toggleEye(${JSON.stringify(b)}); await S.toggleEye(${JSON.stringify(a)}); await S.setPuppet(${JSON.stringify(b)}, { emotion: "happy" }); return true`);   // queued: B in, A out
  await t.sleep(2500);
  const q = await t.state();
  t.check("the queued stage has the edits (A closed, B open) and the live copy doesn't", q.puppets[a].eye === false && q.puppets[b].eye === true && q.live.puppets[a].eye === true && q.live.puppets[b].eye === false);
  t.check("the player still sees only A", same(await seen(t.pl), [a]), JSON.stringify(await seen(t.pl)));
  t.check("the GM's own screen shows the live stage too (A only)", same(await seen(t.gm), [a]), JSON.stringify(await seen(t.gm)));
  // Preview shows the queued stage on the GM's screen only
  await click(t, '.pat-bottom [data-action="togglePreview"]');
  await t.sleep(2500);
  t.check("Preview: the GM sees the queued stage (B, not A)", same(await seen(t.gm), [b]) && (await t.snap()).mode === "preview", JSON.stringify(await seen(t.gm)));
  t.check("…the player still sees the live one (A)", same(await seen(t.pl), [a]));
  await click(t, '.pat-bottom [data-action="togglePreview"]');
  await t.sleep(2500);
  t.check("Preview off: the GM sees the live, paused stage again (A)", same(await seen(t.gm), [a]) && (await t.snap()).mode === "live", JSON.stringify(await seen(t.gm)));
});

test(["PAT-35e"], "Go live (while frozen) puts the queued stage on stage for everyone, animating the differences; Freeze comes back", async t => {
  const [a, b] = await live(t);
  await pause(t);
  await t.g(`await S.toggleEye(${JSON.stringify(b)}); await S.toggleEye(${JSON.stringify(a)}); return true`);
  await t.sleep(800);
  await click(t, '.pat-bottom [data-action="showStage"]');
  await t.sleep(600);
  t.check("Go live: the stage is Live and no longer frozen", await t.g(`return St.getState().stage === "showing" && St.getState().paused === false && St.getState().live === null`));
  t.check("the pill reads 'Showing', and Pause is back, Resume gone", (await pill(t)) === "Live" && (await bottom(t)).some(x => x.startsWith("Freeze")) && !(await bottom(t)).some(x => /^Go live/.test(x)));
  await t.sleep(3500);
  t.check("the player's stage changed over: B in, A out", same(await seen(t.pl), [b]), JSON.stringify(await seen(t.pl)));
  t.check("…and so did the GM's", same(await seen(t.gm), [b]));
});

test(["PAT-35f"], "Return to frozen (no question): the queued work is lost, Backstage is back at the live stage and the pause ends", async t => {
  const [a, b] = await live(t);
  await pause(t);
  await t.g(`await S.toggleEye(${JSON.stringify(b)}); await S.toggleEye(${JSON.stringify(a)}); await S.setPuppet(${JSON.stringify(a)}, { label: "Renamed" }); return true`);
  await t.sleep(600);
  await t.clearNotes(t.gm);
  await click(t, '.pat-bottom [data-action="discardChanges"]');
  await t.sleep(1500);
  const s = await t.state();
  t.check("no question was asked", (await t.confirms()).length === 0);
  t.check("Backstage is back at the live stage: A open, B closed, the old label", s.puppets[a].eye === true && s.puppets[b].eye === false && s.puppets[a].label !== "Renamed", JSON.stringify([s.puppets[a].eye, s.puppets[b].eye, s.puppets[a].label]));
  t.check("the pause is over and the stage is Showing", s.paused === false && s.live === null && s.stage === "showing");
  t.check("players never saw any of it (still A only)", same(await seen(t.pl), [a]));
  t.check("Pause is offered again, Return to frozen is gone", (await bottom(t)).some(x => x.startsWith("Freeze")) && !(await bottom(t)).some(x => x.startsWith("Return to frozen")));
});

test(["PAT-35f", "PAT-35g"], "Hide all while paused hides the stage at once, and the queued edits become the stage (the next Show stage shows them)", async t => {
  const [a, b] = await live(t);
  await pause(t);
  await t.g(`await S.toggleEye(${JSON.stringify(b)}); return true`);              // queued: A and B
  await t.sleep(600);
  await click(t, '.pat-menu[data-menu="hide"] [data-action="hideStage"]');
  await t.sleep(2500);
  t.check("players see nothing at once (Stopped)", (await seen(t.pl)).length === 0);
  const s = await t.state();
  t.check("the queued edits are kept as the stage (B open), Stopped, no pause", s.stage === "stopped" && s.paused === false && s.puppets[b].eye === true && s.puppets[a].eye === true);
  await click(t, '.pat-bottom [data-action="showStage"]');
  await t.sleep(3500);
  t.check("Show stage then shows the edited version: A and B", same(await seen(t.pl), [a, b]), JSON.stringify(await seen(t.pl)));
});

test(["PAT-35f", "PAT-35g"], "Hide puppets (and Show puppets) act on the live stage at once, even while paused; Remove all ends a pause", async t => {
  const [a] = await live(t);
  await pause(t);
  await click(t, '.pat-menu[data-menu="hide"] [data-action="togglePuppetsHidden"]');
  await t.sleep(2000);
  const s = await t.state();
  t.check("Hide puppets: hidden in the queued and in the live copy", s.puppetsHidden === "all" && s.live.puppetsHidden === "all");
  t.check("…and the player's puppets are gone at once", (await seen(t.pl)).length === 0, JSON.stringify(await seen(t.pl)));
  await click(t, '.pat-menu[data-menu="hide"] [data-action="togglePuppetsHidden"]');
  await t.sleep(2500);
  t.check("Show puppets: A is back for the player (still paused)", same(await seen(t.pl), [a]) && (await t.state()).paused === true);
  await t.g(`await S.clearAll(); return true`);                                   // the confirm is answered yes by the test page
  await t.sleep(1500);
  const e = await t.state();
  t.check("Remove all: everything cleared, Stopped, and the pause is over", e.stage === "stopped" && e.paused === false && e.live === null && Object.keys(e.puppets).length === 0, JSON.stringify([e.stage, e.paused, e.live, Object.keys(e.puppets).length]));
});

test(["PAT-35e", "PAT-51a"], "talk while paused: the live speaker keeps talking for everyone; changes only show in Preview until Resume", async t => {
  const [a, b] = await live(t, { n: 2, eyes: [0, 1] });
  await t.g(`SP.toggleHeld(${JSON.stringify(a)}); return true`);
  await t.sleep(1500);
  t.check("before the pause A talks, on both screens", same(await bubbles(t.gm), [a]) && same(await bubbles(t.pl), [a]));
  await pause(t);
  await t.g(`SP.toggleHeld(${JSON.stringify(b)}); return true`);                  // the GM moves the talk to B while paused
  await t.sleep(2000);
  t.check("paused: A keeps talking for the player (B doesn't start)", same(await bubbles(t.pl), [a]), JSON.stringify(await bubbles(t.pl)));
  t.check("…and on the GM's live view too", same(await bubbles(t.gm), [a]), JSON.stringify(await bubbles(t.gm)));
  await click(t, '.pat-bottom [data-action="togglePreview"]');
  await t.sleep(2500);
  t.check("Preview: the GM sees B talking (the queued stage)", (await bubbles(t.gm)).includes(b), JSON.stringify(await bubbles(t.gm)));
  await click(t, '.pat-bottom [data-action="togglePreview"]');
  await t.sleep(1500);
  await click(t, '.pat-bottom [data-action="showStage"]');
  await t.sleep(2500);
  t.check("Go live: the player now sees B talking, not A", same(await bubbles(t.pl), [b]), JSON.stringify(await bubbles(t.pl)));
});

test(["PAT-35e", "PAT-51a"], "talk while paused, late joiner: a player who reloads while frozen sees the frozen speaker, not the queued one; Go live switches it", async t => {
  const [a, b] = await live(t, { n: 2, eyes: [0, 1] });
  await t.g(`SP.toggleHeld(${JSON.stringify(a)}); return true`);
  await t.sleep(1500);
  await pause(t);
  await t.g(`SP.toggleHeld(${JSON.stringify(b)}); return true`);                  // the queued stage now has B talking
  await t.sleep(1500);
  t.check("(before the reload the player sees A talking)", same(await bubbles(t.pl), [a]), JSON.stringify(await bubbles(t.pl)));
  await reloadPage(t.pl);
  await t.sleep(4000);
  t.check("after the reload the player still sees A talking (the frozen speaker), not B", same(await bubbles(t.pl), [a]), JSON.stringify(await bubbles(t.pl)));
  // a talk change after the reload still doesn't reach the player
  await t.g(`SP.toggleHeld(${JSON.stringify(b)}); return true`);                  // B off: nobody talks in the queued stage
  await t.sleep(1500);
  t.check("…and a later talk change while frozen still doesn't reach them", same(await bubbles(t.pl), [a]), JSON.stringify(await bubbles(t.pl)));
  await t.g(`SP.toggleHeld(${JSON.stringify(b)}); return true`);                  // B on again
  await click(t, '.pat-bottom [data-action="showStage"]');
  await t.sleep(2500);
  t.check("Go live: the reloaded player now sees B talking", same(await bubbles(t.pl), [b]), JSON.stringify(await bubbles(t.pl)));
});

test(["PAT-35f", "PAT-95", "PAT-44b"], "players while paused: acting on their own puppet gets a notice and is ignored; cameos still play", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.movePuppet(id, 5, 0); await S.setActiveBackdrop(S.DEFAULT_BACKDROP_ID); await S.toggleEye(id); await S.showStage(); return id`);
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000);
  await t.sleep(2800);
  await pause(t);
  await t.clearNotes(t.pl);
  await t.p(MACRO);
  await t.sleep(500);
  await t.p(`document.querySelector('.pat-cameo-picker .pat-emo-mode[data-emotion="smug"][data-mode="pin"]')?.click(); return true`);
  await t.sleep(1500);
  t.check("the player is told the stage is paused", (await t.notes(t.pl)).some(n => /frozen/i.test(n)), JSON.stringify(await t.notes(t.pl)));
  t.check("…and the change was ignored (nothing queued, nothing live)", (await t.state()).puppets[hero].emotion === "" && (await t.state()).live.puppets[hero].emotion === "");
  // a cameo (the GM's, which isn't saved) still plays while paused
  await t.g(`api.showEmotion(tokOf("Hero One")); return true`);
  await t.sleep(500);
  await t.g(`document.querySelector('.pat-cameo-picker .pat-emo-item[data-emotion="rage"]')?.click(); return true`);
  await t.sleep(1500);
  const cameos = await t.pl.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.activeCameos()`);
  t.check("a cameo still plays for the player while paused", cameos.some(x => x.emotion === "rage"), JSON.stringify(cameos));
});

test(["PAT-35f", "PAT-35e"], "both stages are saved: a GM reload keeps the pause and the queued edits, and a player who joins late sees the live stage", async t => {
  const [a, b] = await live(t);
  await pause(t);
  await t.g(`await S.toggleEye(${JSON.stringify(b)}); await S.toggleEye(${JSON.stringify(a)}); return true`);
  await t.sleep(1500);
  await reloadPage(t.pl);                                               // a late joiner
  await t.sleep(3500);
  t.check("the late joiner sees the live stage (A), not the queued edits", same(await seen(t.pl), [a]), JSON.stringify(await seen(t.pl)));
  await reloadPage(t.gm);
  await t.g(`await api.openBackstage(); return true`);
  await t.sleep(3000);
  const s = await t.state();
  t.check("after the GM's reload it's still paused, with the queued edits and the live copy", s.paused === true && s.puppets[b].eye === true && s.puppets[a].eye === false && s.live.puppets[a].eye === true, JSON.stringify([s.paused, s.puppets[b].eye, s.puppets[a].eye]));
  t.check("Backstage shows Resume and 'Paused'", (await pill(t)) === "Frozen" && (await bottom(t)).some(x => x.startsWith("Go live")));
});

/* ---------------- one emotion slot per puppet while paused; a 1× waits (PAT-35i) ---------------- */

const ONCE = (id, e) => `const m = await import("/modules/puppet-art-theater/scripts/emotion-once.js"); return await m.playEmotionOnce(${JSON.stringify(id)}, ${JSON.stringify(e)})`;
const playingOf = async (page, id) => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().puppets.find(p => p.id === ${JSON.stringify(id)})?.playing ?? null`));
/** Sample a screen for up to `ms`: did this puppet ever play this emotion? */
async function sawPlaying(t, page, id, emotion, ms = 12000) {
  const end = Date.now() + ms;
  while ( Date.now() < end ) { if ( (await playingOf(page, id)) === emotion ) return true; await t.sleep(300); }
  return false;
}
const slot = (t, id) => t.g(`const p = St.getState().puppets[${JSON.stringify(id)}]; return { emotion: p.emotion, once: p.once ?? "", off: !!p.emotionOff }`);

test(["PAT-35i", "PAT-35e"], "a 1× while paused waits: nothing reaches players, the badge shows the emotion, and it plays once on Resume (a new puppet: after it has entered), then clears", async t => {
  const [a, b] = await live(t);                                           // A on stage; B is added to the queued stage below
  await pause(t);
  await t.g(`await S.toggleEye(${JSON.stringify(b)}); return true`);
  await t.sleep(600);
  await t.g(`api.openBackstage(); return true`);
  await t.sleep(400);
  t.check("1× on a puppet that's only in the queued stage: queued (not 'not on screen')", (await t.g(ONCE(b, "surprise"))) === "queued");
  t.check("1× on a puppet that is on the live stage: queued too", (await t.g(ONCE(a, "shock"))) === "queued");
  await t.sleep(1500);
  const sb = await slot(t, b), sa = await slot(t, a);
  t.check("each puppet has its one waiting 1×, and nothing is saved as its emotion", sb.once === "surprise" && sb.emotion === "" && sa.once === "shock" && sa.emotion === "", JSON.stringify([sa, sb]));
  t.check("nothing was played for the player (the live puppet A isn't touched)", (await playingOf(t.pl, a)) === "" && same(await seen(t.pl), [a]), String(await playingOf(t.pl, a)));
  const badge = await t.g(`return [...document.querySelectorAll('.pat-thumb[data-id="${b}"] .pat-badge img')].map(i => i.getAttribute("src"))`);
  t.check("B's badge shows the queued emotion (Surprise), with no stopwatch or 1× mark", badge.length === 1 && /surprise/.test(badge[0]) && !(await t.g(`return !!document.querySelector('.pat-thumb[data-id="${b}"] .pat-badge-timer')`)), JSON.stringify(badge));
  await click(t, '.pat-bottom [data-action="showStage"]');                // Resume
  t.check("A (already on stage) plays its queued 1× for the player after Resume", await sawPlaying(t, t.pl, a, "shock", 12000));
  t.check("B (entering) plays its queued 1× for the player once it has arrived", await sawPlaying(t, t.pl, b, "surprise", 12000));
  await t.sleep(6500);
  const after = [await slot(t, a), await slot(t, b)];
  t.check("the waiting 1×s are cleared and the puppets are back to no emotion", after.every(x => x.once === "" && x.emotion === "") && (await playingOf(t.pl, a)) === "" && (await playingOf(t.pl, b)) === "", JSON.stringify(after));
});

test(["PAT-35i"], "one slot: pin, stopwatch, 1× and <clear> replace each other; a 1× after a queued pin returns to what it showed when paused", async t => {
  const [a, b] = await live(t, { n: 2, eyes: [0, 1] });
  await t.g(`await S.setPuppet(${JSON.stringify(a)}, { emotion: "happy" }); return true`);       // A shows Happy before the pause
  await t.sleep(3000);
  await pause(t);
  await t.g(`await S.setPuppet(${JSON.stringify(a)}, { emotion: "love" }); return true`);          // queued pin
  t.check("a queued pin shows in the queued stage", (await slot(t, a)).emotion === "love");
  await t.g(ONCE(a, "mad"));
  let s = await slot(t, a);
  t.check("a 1× replaces the queued pin: the puppet goes back to what it showed when paused (Happy), with the 1× waiting", s.emotion === "happy" && s.once === "mad", JSON.stringify(s));
  await t.g(`await S.setPuppet(${JSON.stringify(a)}, { emotion: "sad" }); return true`);
  s = await slot(t, a);
  t.check("a pin after a queued 1× drops the 1×", s.emotion === "sad" && s.once === "", JSON.stringify(s));
  await t.g(ONCE(a, "mad"));
  await t.g(`await S.setEmotionTimed(${JSON.stringify(a)}, "smug"); return true`);
  s = await slot(t, a);
  t.check("a stopwatch after a queued 1× drops the 1×", s.emotion === "smug" && s.once === "", JSON.stringify(s));
  await t.g(ONCE(b, "shock"));
  await t.g(`await S.setPuppet(${JSON.stringify(b)}, { emotion: "" }); return true`);
  t.check("<clear> after a queued 1× drops it", (await slot(t, b)).once === "");
  t.check("the player's stage is still as it was (Happy on A, nothing changed)", (await playingOf(t.pl, a)) === "happy" && (await slot(t, a)).emotion === "smug");
});

test(["PAT-35i", "PAT-35f"], "Pause, queue a 1× and a pin, Return to frozen → exactly as if nothing happened: the pause ends, nothing queued remains, nothing plays; a plain Pause then Resume changes nothing", async t => {
  const [a, b] = await live(t, { n: 2, eyes: [0] });
  await pause(t);
  await t.g(ONCE(a, "mad"));
  await t.g(`await S.setPuppet(${JSON.stringify(b)}, { emotion: "love" }); await S.toggleEye(${JSON.stringify(b)}); return true`);
  await click(t, '.pat-bottom [data-action="discardChanges"]');
  await t.sleep(1500);
  const st = await t.state();
  t.check("Return to frozen: the pause is over, nothing is waiting, B's pin and eye are back to what they were", st.paused === false && !st.puppets[a].once && st.puppets[b].emotion === "" && st.puppets[b].eye === false, JSON.stringify([st.paused, st.puppets[a].once, st.puppets[b].emotion, st.puppets[b].eye]));
  await t.sleep(5000);
  t.check("nothing ever played for the player", (await playingOf(t.pl, a)) === "" && same(await seen(t.pl), [a]));
  // a plain Pause then Resume changes nothing and replays nothing
  await pause(t);
  await click(t, '.pat-bottom [data-action="showStage"]');
  await t.sleep(4000);
  t.check("Pause then Resume with nothing queued: nothing plays, A is still the only puppet, it never left", (await playingOf(t.pl, a)) === "" && same(await seen(t.pl), [a]) && (await t.state()).paused === false);
});

test(["PAT-35i", "PAT-35f"], "Hide all while paused drops the queued 1×s (the stage becomes the Stopped one without them)", async t => {
  const [a] = await live(t);
  await pause(t);
  await t.g(ONCE(a, "mad"));
  t.check("a 1× is waiting", (await slot(t, a)).once === "mad");
  await click(t, '.pat-menu[data-menu="hide"] [data-action="hideStage"]');
  await t.sleep(1200);
  const s = await t.state();
  t.check("after Hide all there is no waiting 1×", s.stage === "stopped" && s.puppets[a].once === "", JSON.stringify([s.stage, s.puppets[a].once]));
});

test(["PAT-35i", "PAT-41c"], "a waiting 1× behind an off emotion icon: nothing plays on Resume; it plays when the icon is turned on, or is replaced by another choice", async t => {
  const [a, b] = await live(t, { n: 2, eyes: [0, 1] });
  await pause(t);
  await t.g(ONCE(b, "surprise"));
  await t.g(`await S.toggleEmotion(${JSON.stringify(b)}); return true`);        // the icon can be turned off while a 1× waits
  t.check("the icon is off and the 1× waits", (await slot(t, b)).off === true && (await slot(t, b)).once === "surprise", JSON.stringify(await slot(t, b)));
  await click(t, '.pat-bottom [data-action="showStage"]');                      // Resume
  await t.sleep(7000);
  t.check("after Resume nothing played for B, and the 1× is still waiting", (await playingOf(t.pl, b)) === "" && (await slot(t, b)).once === "surprise", JSON.stringify([await playingOf(t.pl, b), await slot(t, b)]));
  await t.g(`await S.toggleEmotion(${JSON.stringify(b)}); return true`);        // icon on
  t.check("turning the icon on plays it for the player", await sawPlaying(t, t.pl, b, "surprise", 12000));
  await t.sleep(5500);
  t.check("then it's cleared", (await slot(t, b)).once === "");
  // another emotion chosen for the puppet replaces a waiting one
  await t.g(`await St.commit(n => { n.puppets[${JSON.stringify(b)}].emotionOff = true; }); return true`);   // the icon off again (there's no emotion left to toggle)
  await t.sleep(600);
  await t.g(ONCE(b, "shock"));
  t.check("a 1× is waiting behind the off icon again", (await slot(t, b)).once === "shock");
  await t.g(`await S.setPuppet(${JSON.stringify(b)}, { emotion: "happy" }); return true`);
  t.check("choosing another emotion for that puppet replaces it", (await slot(t, b)).once === "" && (await slot(t, b)).emotion === "happy");
});

test(["PAT-35i", "PAT-35e"], "with Preview on, a 1× pressed while paused plays at once in the Preview on the GM's screen only", async t => {
  const [a, b] = await live(t);
  await pause(t);
  await t.g(`await S.toggleEye(${JSON.stringify(b)}); return true`);
  await click(t, '.pat-bottom [data-action="togglePreview"]');
  await t.sleep(3000);
  t.check("Preview shows the queued stage (B)", (await t.snap()).mode === "preview" && (await seen(t.gm)).includes(b));
  await t.g(ONCE(b, "surprise"));
  t.check("the GM sees B play the 1× in Preview at once", await sawPlaying(t, t.gm, b, "surprise", 4000));
  t.check("the player sees nothing at all (B isn't there, A doesn't play)", same(await seen(t.pl), [a]) && (await playingOf(t.pl, a)) === "" && (await playingOf(t.pl, b)) === null);
  t.check("and it is still waiting for Resume", (await slot(t, b)).once === "surprise");
});
