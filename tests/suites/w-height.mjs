// Live stage height (PAT-30d): dragging "Raise the stage on this screen" in Configure Settings moves the stage at once
// on that screen only; Save keeps it, closing without saving puts it back; with no stage showing, a faded example of
// the person's own character stands on the bar. Happy paths, edges (who the example is, the idle timeout, nothing
// saved or sent) and how it meets the rest (going live while the example shows, the GM's Sneak Peek).
import { test, suite } from "../lib/harness.mjs";
suite("w-height");

const KEY = "puppet-art-theater.stageRaise";
const R = `const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js");`;
const hstate = page => page.ev(`${R} return R.heightPreviewState()`);
const snap = page => page.ev(`${R} return R.stageSnapshot()`);
const feet = (s, id) => { const p = s.puppets.find(x => x.id === id && x.visible); return p ? Math.round(p.rect.y + p.rect.h) : null; };

/** Open Configure Settings on a page and wait for the stage raise slider. */
async function openSettings(t, page) {
  await page.ev(`window.__patCfg = new foundry.applications.settings.SettingsConfig(); await window.__patCfg.render({ force: true }); return true`);
  await t.waitFor(page, `!!window.__patCfg?.element?.querySelector('[name="${KEY}"]')`, 8000);
  await t.sleep(400);
}
/** Move the slider to a value the way dragging does: the range input changes and fires input events. */
const drag = (page, value) => page.ev(`const el = window.__patCfg.element.querySelector('[name="${KEY}"]');
  const range = el.matches("input") ? el : (el.querySelector('input[type="range"]') ?? el);
  range.value = ${value}; if ( el !== range ) el.value = ${value};
  range.dispatchEvent(new Event("input", { bubbles: true })); return true`);
const closeSettings = page => page.ev(`await window.__patCfg?.close(); window.__patCfg = null; return true`);
const saveSettings = page => page.ev(`const f = window.__patCfg.element.querySelector("form") ?? window.__patCfg.element; const b = f.querySelector('button[type="submit"]'); b.click(); return true`);
const saved = page => page.ev(`return game.settings.get("puppet-art-theater", "stageRaise")`);

/** A live stage with one puppet (spot 3) on everyone's screen. */
async function liveOne(t) {
  await t.set("activateOnFirst", false);
  const [id] = await t.addPuppets(1, { eye: true });
  await t.g(`await S.movePuppet(${JSON.stringify(id)}, 2, 0); await S.showStage(); return true`);
  await t.sleep(2200);
  return id;
}

/* ---------- happy paths ---------- */

test(["PAT-30d", "PAT-30c"], "stage Live: dragging the slider lifts this player's floor bar and puppets at once; the GM's screen doesn't move; nothing is saved yet", async t => {
  const id = await liveOne(t);
  const f0 = feet(await snap(t.pl), id), g0 = feet(await snap(t.gm), id);
  await openSettings(t, t.pl);
  await drag(t.pl, 150); await t.sleep(600);
  const s = await snap(t.pl);
  t.check("the player's puppet rose by 100 px as they dragged (50 → 150)", Math.abs((f0 - feet(s, id)) - 100) <= 3, `${f0} → ${feet(s, id)}`);
  t.check("…and the bar with it (still reaching the bottom)", Math.abs((s.floor.y + s.floor.h) - (await t.p(`return window.innerHeight`))) < 2 && Math.abs(s.floor.h - (64 + 150)) < 3, JSON.stringify(s.floor));
  t.check("the GM's screen didn't move", feet(await snap(t.gm), id) === g0);
  t.check("nothing saved yet (still 50); no example while a stage shows", (await saved(t.pl)) === 50 && !(await hstate(t.pl)).example);
  await drag(t.pl, 20); await t.sleep(500);
  t.check("dragging down lowers it again (to 20)", Math.abs((feet(await snap(t.pl), id) - f0) - 30) <= 3, String(feet(await snap(t.pl), id)));
  await closeSettings(t.pl);
});

test(["PAT-30d"], "Save keeps the dragged height; closing without saving puts it back", async t => {
  const id = await liveOne(t);
  const f0 = feet(await snap(t.pl), id);
  await openSettings(t, t.pl);
  await drag(t.pl, 200); await t.sleep(500);
  await closeSettings(t.pl); await t.sleep(700);
  t.check("closed without Save: back at 50", (await saved(t.pl)) === 50 && feet(await snap(t.pl), id) === f0 && (await hstate(t.pl)).override === null, JSON.stringify(await hstate(t.pl)));
  await openSettings(t, t.pl);
  await drag(t.pl, 120); await t.sleep(400);
  await saveSettings(t.pl); await t.sleep(1500);
  t.check("Save: 120 is kept", (await saved(t.pl)) === 120 && Math.abs((f0 - feet(await snap(t.pl), id)) - 70) <= 3, `${await saved(t.pl)} · ${feet(await snap(t.pl), id)}`);
  await t.pl.ev(`await game.settings.set("puppet-art-theater", "stageRaise", 50); return true`);   // a client setting: put the player's back
  await closeSettings(t.pl).catch(() => {});
});

test(["PAT-30d"], "stage Stopped: a faded example of the player's own character stands on the bar and rises with the slider, tagged; 4 s after the last move it goes", async t => {
  await openSettings(t, t.pl);
  await drag(t.pl, 100); await t.sleep(900);
  let h = await hstate(t.pl), s = await snap(t.pl);
  const ex = s.puppets.find(p => p.id === "pat-height-example");
  t.check("the example is their character, Hero One", h.example?.label === "Hero One" && h.drawn, JSON.stringify(h));
  t.check("…in the middle spot, with the 'Stage height preview' tag and a faded bar", ex?.spot === 2 && h.tag && h.floor === 0.55, JSON.stringify({ spot: ex?.spot, tag: h.tag, floor: h.floor }));
  const y1 = feet(s, "pat-height-example");
  await drag(t.pl, 180); await t.sleep(700);
  t.check("it rises with the slider (80 px more)", Math.abs((y1 - feet(await snap(t.pl), "pat-height-example")) - 80) <= 3, `${y1} → ${feet(await snap(t.pl), "pat-height-example")}`);
  await t.sleep(2500);
  t.check("(still there 2.5 s after the last move)", (await hstate(t.pl)).drawn);
  await t.sleep(2500);
  h = await hstate(t.pl);
  t.check("gone about 4 s after the last move; the bar hides again", !h.example && !h.tag && h.floor === 0, JSON.stringify(h));
  await closeSettings(t.pl);
});

/* ---------- edges ---------- */

test(["PAT-30d"], "edges: the GM's example is the selected token's character, a silhouette with none selected; it's only on that screen and never saved", async t => {
  await t.g(`canvas.tokens.releaseAll(); return true`);
  await openSettings(t, t.gm);
  await drag(t.gm, 90); await t.sleep(800);
  t.check("no token selected: a silhouette", /mystery-man/.test((await hstate(t.gm)).example?.img ?? ""), JSON.stringify(await hstate(t.gm)));
  await closeSettings(t.gm); await t.sleep(500);
  await t.g(`tokOf("NPC A").object.control({ releaseOthers: true }); return true`);
  await openSettings(t, t.gm);
  await drag(t.gm, 110); await t.sleep(800);
  t.check("NPC A selected: the example is NPC A", (await hstate(t.gm)).example?.label === "NPC A", JSON.stringify(await hstate(t.gm)));
  t.check("not on the player's screen", !(await hstate(t.pl)).drawn && !(await snap(t.pl)).puppets.some(p => p.id === "pat-height-example"));
  t.check("not in the saved stage", !Object.keys((await t.state()).puppets).length);
  await closeSettings(t.gm); await t.sleep(500);
  t.check("closing the settings removes it at once", !(await hstate(t.gm)).example && !(await hstate(t.gm)).tag);
  await t.g(`canvas.tokens.releaseAll(); return true`);
});

test(["PAT-30d"], "edges: other settings in the window don't trigger it; moving the slider back to the saved value keeps the example until the timeout", async t => {
  await openSettings(t, t.pl);
  await t.pl.ev(`const i = [...window.__patCfg.element.querySelectorAll('input[type="checkbox"]')].find(x => x.name !== "${KEY}"); i?.dispatchEvent(new Event("change", { bubbles: true })); return true`);
  await t.sleep(400);
  t.check("another setting changing: no example, no override", !(await hstate(t.pl)).example && (await hstate(t.pl)).override === null, JSON.stringify(await hstate(t.pl)));
  await drag(t.pl, 120); await t.sleep(300); await drag(t.pl, 50); await t.sleep(500);
  const h = await hstate(t.pl);
  t.check("back at the saved 50: the example still shows (until the timeout)", h.drawn && h.raise === 50, JSON.stringify(h));
  await closeSettings(t.pl);
});

/* ---------- interactions ---------- */

test(["PAT-30d", "PAT-35"], "the example shows on the GM's screen, then the GM goes live: it goes and the real stage shows at the dragged height", async t => {
  await t.set("activateOnFirst", false);
  const [id] = await t.addPuppets(1, { eye: true });
  await openSettings(t, t.gm);
  await drag(t.gm, 150); await t.sleep(800);
  t.check("(the example shows on the GM's screen)", (await hstate(t.gm)).drawn);
  await t.g(`await S.showStage(); return true`); await t.sleep(2200);
  const h = await hstate(t.gm), s = await snap(t.gm);
  t.check("going live: the example is gone; the tag too", !h.example && !h.tag && !s.puppets.some(p => p.id === "pat-height-example" && p.visible), JSON.stringify(h));
  t.check("…the real puppet stands at the dragged height (150)", Math.abs(feet(s, id) - ((await t.g(`return window.innerHeight`)) - 150 - 64)) <= 3, String(feet(s, id)));
  await closeSettings(t.gm);
});

test(["PAT-30d", "PAT-75a"], "GM with Sneak Peek on: dragging moves the previewed stage; no example (a stage is on screen)", async t => {
  await t.set("activateOnFirst", false);
  const [id] = await t.addPuppets(1, { eye: true });
  await t.g(`R.setPreview(true); return true`); await t.sleep(2000);
  const f0 = feet(await snap(t.gm), id);
  await openSettings(t, t.gm);
  await drag(t.gm, 130); await t.sleep(600);
  t.check("the previewed puppet rose 80 px", Math.abs((f0 - feet(await snap(t.gm), id)) - 80) <= 3, `${f0} → ${feet(await snap(t.gm), id)}`);
  t.check("no example while Sneak Peek shows the stage", !(await hstate(t.gm)).example);
  await closeSettings(t.gm);
  await t.g(`R.setPreview(false); return true`);
});
