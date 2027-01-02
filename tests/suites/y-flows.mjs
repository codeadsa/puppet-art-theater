// Interaction flows: how the newer logic meets the rest, happy paths and edge cases. Stage peeks (STG-28) against
// Stopped / Frozen / the GM's own Sneak Peek / edits / backdrops and filters / a reload / Back; Sneak Peek (PAT-75a)
// against every route to Live, Return to frozen and New stage; one-time effects (PAT-67a) in Sneak Peek, while Frozen and
// over the map; Add backdrop and uploads (PAT-71l) while Frozen or Live, duplicates, a full row, belonging to a stage;
// Add puppet (PAT-34h) while Live or Frozen; New stage with the broom and the dates (STG-07, STG-13, STG-05).
// The single-feature checks live in r-stages, s-interactions, f-backdrop and x-addpuppet; these are the crossings.
import { test, suite } from "../lib/harness.mjs";
suite("y-flows");

/** Read again every `step` ms until `ok(value)` (up to `ms`); returns the last value read (the test browser is slow). */
async function until(t, read, ok, ms = 20000, step = 400) {
  const end = Date.now() + ms; let v = await read();
  while ( !ok(v) && (Date.now() < end) ) { await t.sleep(step); v = await read(); }
  return v;
}

/* ---------- helpers ---------- */

const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stages.js");`;
const g = (t, code) => t.g(`${ST} ${code}`);
const settle = t => g(t, `await ST.settled(); return true`);
const IMG = n => `icons/svg/${n}.svg`;
const RND = `const R2 = await import("/modules/puppet-art-theater/scripts/stage-renderer.js");`;
/** The puppets drawn on a screen (ids, sorted), the drawing mode ("live" · "preview" · null), the backdrop drawn, the filters drawn. */
const seen = async page => (await page.ev(`${RND} return R2.stageSnapshot().puppets.filter(p => p.visible && !p.cameo).map(p => p.id)`)).sort();
/** The same, by puppet name (Tav1, Cas1, For1): loading a stage gives its puppets new ids, but their names stay. */
const seenNames = async page => (await page.ev(`${RND} return R2.stageSnapshot().puppets.filter(p => p.visible && !p.cameo).map(p => p.label?.text ?? "")`)).sort();
const mode = page => page.ev(`${RND} return R2.stageSnapshot().mode ?? null`);
const bdImg = page => page.ev(`${RND} return R2.stageSnapshot().backdrop?.current?.img ?? null`);
const fxKeys = page => page.ev(`${RND} return (R2.stageSnapshot().fx?.live ?? []).filter(l => !l.leaving).map(l => l.key).sort()`);
const mapfx = page => page.ev(`${RND} return R2.mapFxState()`);
const peekInfo = t => t.g(`return R.peekInfo()`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Name the current stage (it starts as an automatic "Untitled"). */
const nameCurrent = async (t, name) => { await t.set("activateOnFirst", false); return g(t, `await ST.renameStage(ST.currentStage().id, ${JSON.stringify(name)}); await ST.settled(); return ST.currentStage().name`); };
/** A new stage with this name, made current, with n puppets whose eyes are open. */
async function makeStage(t, name, n = 0, prefix = "P") {
  await g(t, `await ST.newStage(); await ST.settled(); return true`);
  await nameCurrent(t, name);
  if ( n ) await t.addPuppets(n, { prefix, eye: true });
  await settle(t);
}
const goLive = async (t, name) => { await g(t, `await ST.switchTo(ST.stageByName(${JSON.stringify(name)}).id, { live: true }); await ST.settled(); return true`); await t.sleep(1800); await settle(t); };
const load = async (t, name) => { await g(t, `await ST.switchTo(ST.stageByName(${JSON.stringify(name)}).id, { live: false }); await ST.settled(); return true`); await t.sleep(700); };
const idsNow = t => t.g(`return Object.keys(St.getState().puppets).sort()`);
const savedIds = (t, name) => g(t, `return Object.keys(JSON.parse(ST.stageByName(${JSON.stringify(name)}).saved).puppets).sort()`);

/**
 * Tavern (Tav1) and Castle (Cas1), eyes open, both saved; Tavern current. `live`: Tavern goes live (else Stopped).
 * `three`: also Forest (For1) after Castle. Returns each stage's puppet ids.
 */
async function stages(t, { live = true, three = false } = {}) {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1, { prefix: "Tav", eye: true });
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await makeStage(t, "Castle", 1, "Cas");
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  if ( three ) { await makeStage(t, "Forest", 1, "For"); await g(t, `await ST.saveCurrent(); await ST.settled(); return true`); }
  if ( live ) await goLive(t, "Tavern"); else await load(t, "Tavern");
  const out = { tavern: await savedIds(t, "Tavern"), castle: await savedIds(t, "Castle") };
  if ( three ) out.forest = await savedIds(t, "Forest");
  return out;
}
/** A held peek at a stage (until endPeek): the same peek the Stage Manager's icon starts, without the mouse. */
const peekHeld = (t, name) => g(t, `const s = ST.stageByName(${JSON.stringify(name)}); return R.peekStage(ST.peekStateOf(s.id), { name: s.name, id: s.id, held: true })`);
const openSM = async t => {
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr .pat-sm-table")`, 6000);
  await t.g(`const a = [...foundry.applications.instances.values()].find(x => x.element?.classList?.contains("pat-stagemgr")); a?.setPosition({ left: 10, top: 10 }); return true`);
  await t.sleep(400);
};
const peekBtn = (t, name) => g(t, `const id = ST.stageByName(${JSON.stringify(name)}).id; const b = document.querySelector('.pat-stagemgr tr[data-id="' + id + '"] [data-act="peek"]'); if ( !b ) return null; const r = b.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, disabled: b.disabled }`);
const preview = async (t, on) => { await t.g(`R.setPreview(${on}); const a = foundry.applications.instances.get(MOD + "-backstage"); if ( a?.rendered ) a.render(); return true`); await t.sleep(900); };

/* Backstage, the Add backdrop window and the Add puppet window (as f-backdrop / x-addpuppet drive them). */
const rect = (t, sel) => t.g(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
async function openBS(t) {
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-bd")`, 8000);
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`);
  await t.sleep(600);
}
const ADDW = ".pat-addbd-window";
async function openAddBackdrop(t) {
  const tile = await rect(t, ".pat-bd-addtile");
  await t.gm.click(tile.cx, tile.cy);
  await t.waitFor(t.gm, `!!document.querySelector("${ADDW}")`, 6000);
  await t.sleep(300);
}
const typeAddress = async (t, text) => { await t.g(`const i = document.querySelector("${ADDW} .pat-addbd-src"); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event("change", { bubbles: true })); return true`); await t.sleep(1500); };
const addBtn = async (t, which) => { await t.g(`document.querySelector('${ADDW} button[data-action="${which}"]').click(); return true`); await t.sleep(1000); };
const closeAdd = t => t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.element?.classList?.contains("pat-addbd-window") ) await a.close(); return true`);
/** Hand the hidden file input a small picture, as choosing one in the system file chooser does; resolves the uploaded path. */
async function upload(t, name) {
  const before = await t.g(`return document.querySelector("${ADDW} .pat-addbd-src").value`);
  await t.g(`const c = document.createElement("canvas"); c.width = 64; c.height = 36; const x = c.getContext("2d"); x.fillStyle = "#a63"; x.fillRect(0, 0, 64, 36);
    const blob = await new Promise(r => c.toBlob(r, "image/png")); const file = new File([blob], ${JSON.stringify(name)}, { type: "image/png" });
    const input = document.querySelector("${ADDW} .pat-addbd-file"); const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true })); return true`);
  await t.waitFor(t.gm, `document.querySelector("${ADDW} .pat-addbd-src").value !== ${JSON.stringify(before)} && /Ready/.test(document.querySelector("${ADDW} .pat-addbd-msg")?.textContent ?? "")`, 12000);
  return t.g(`return document.querySelector("${ADDW} .pat-addbd-src").value`);
}
const W = ".pat-addpup-window";
async function addActorToSpot(t, spot, query, actorName) {
  await t.g(`await api.openBackstage(); foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000); await t.sleep(400);
  const h = await rect(t, `.pat-backstage .pat-spot[data-spot="${spot}"] h3`);
  await t.gm.move(h.cx, h.cy); await t.sleep(300);
  const b = await rect(t, `.pat-backstage .pat-spot[data-spot="${spot}"] .pat-spot-add`);
  await t.gm.move(b.cx, b.cy); await t.sleep(150); await t.gm.click(b.cx, b.cy);
  await t.waitFor(t.gm, `!!document.querySelector("${W}")`, 6000); await t.sleep(300);
  await t.g(`const i = document.querySelector("${W} .pat-addpup-find"); i.value = ${JSON.stringify(query)}; i.dispatchEvent(new Event("input", { bubbles: true })); return true`); await t.sleep(300);
  await t.g(`[...document.querySelectorAll("${W} .pat-addpup-hit")].find(b => b.textContent.includes(${JSON.stringify(actorName)})).click(); return true`); await t.sleep(300);
  await t.g(`document.querySelector('${W} button[data-action="add"]').click(); return true`); await t.sleep(1000);
  return t.g(`return Object.values(St.getState().puppets).find(p => p.autoLabel === ${JSON.stringify(actorName)})?.id ?? null`);
}

/* =========================================================================================================== */
/*  Stage peeks (STG-28) meeting the rest                                                                      */
/* =========================================================================================================== */

test(["STG-28", "PAT-75a"], "peek while Stopped (nothing live): Castle shows faded on the GM's screen, then the empty stopped view comes back; clicking the tag ends it; players see nothing throughout", async t => {
  const { castle } = await stages(t, { live: false });
  await openSM(t);
  t.check("(before: Stopped, nothing drawn on either screen)", (await mode(t.gm)) === null && !(await seen(t.gm)).length && (await mode(t.pl)) === null);
  const b = await peekBtn(t, "Castle");
  await t.gm.click(b.cx, b.cy); await t.sleep(800);
  t.check("peeking: Castle on the GM's screen, faded (drawn like Sneak Peek)", same(await seen(t.gm), castle) && (await mode(t.gm)) === "preview", JSON.stringify(await seen(t.gm)));
  t.check("…players still see nothing (no stage)", (await mode(t.pl)) === null && !(await seen(t.pl)).length);
  await t.g(`document.querySelector(".pat-preview-tag")?.click(); return true`); await t.sleep(500);
  t.check("a click on its tag ends it: back to the empty stopped view (nothing drawn, not a preview)", !(await peekInfo(t)) && (await mode(t.gm)) === null && !(await seen(t.gm)).length, JSON.stringify({ mode: await mode(t.gm), seen: await seen(t.gm) }));
  t.check("…and Backstage is still on Tavern, Stopped, nothing saved", (await g(t, `return [ST.currentStage().name, St.getState().stage]`)).join() === "Tavern,stopped");
});

test(["STG-28", "PAT-75a"], "peek during the GM's own Sneak Peek: Castle replaces the preview of Tavern, then the preview of Tavern comes back, still on", async t => {
  await stages(t, { live: false });
  await preview(t, true);
  t.check("(Sneak Peek on: Tavern previewed)", same(await seenNames(t.gm), ["Tav1"]) && (await mode(t.gm)) === "preview", JSON.stringify(await seenNames(t.gm)));
  await peekHeld(t, "Castle"); await t.sleep(600);
  t.check("peeking Castle: Castle instead of Tavern", same(await seenNames(t.gm), ["Cas1"]), JSON.stringify(await seenNames(t.gm)));
  await t.gm.key("Escape"); await t.sleep(500);
  t.check("Esc: the preview of Tavern again, Sneak Peek still on", !(await peekInfo(t)) && same(await seenNames(t.gm), ["Tav1"]) && (await mode(t.gm)) === "preview" && await t.g(`return R.isPreviewOn()`), JSON.stringify(await seenNames(t.gm)));
  t.check("…the tag reads Sneak Peek's own again (not the peek's)", !/Castle/.test(await t.g(`return document.querySelector(".pat-preview-tag")?.textContent ?? ""`)));
});

test(["STG-28", "PAT-35e"], "peek while Frozen: Castle, then the frozen live stage (not Backstage's queued edits); the freeze carries on; players saw the frozen stage throughout", async t => {
  const { tavern, castle } = await stages(t);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(600);
  const [q] = await t.addPuppets(1, { prefix: "Queued", eye: true }); await t.sleep(600);
  t.check("(Frozen; a queued puppet added; the GM's screen shows the frozen Tavern without it)", same(await seen(t.gm), tavern) && !(await seen(t.gm)).includes(q), JSON.stringify(await seen(t.gm)));
  await peekHeld(t, "Castle"); await t.sleep(600);
  t.check("peeking: Castle", same(await seen(t.gm), castle));
  t.check("…players see the frozen Tavern", same(await seen(t.pl), tavern));
  await t.g(`R.endPeek(); return true`); await t.sleep(500);
  t.check("ended: the frozen Tavern again (no queued puppet), drawn live, not faded", same(await seen(t.gm), tavern) && (await mode(t.gm)) === "live", JSON.stringify(await seen(t.gm)));
  t.check("…still Frozen, the queued puppet still queued", await t.g(`const s = St.getState(); return s.paused === true && !!s.puppets[${JSON.stringify(q)}]`));
});

test(["STG-28", "STG-08"], "edits during a peek: a puppet added to the live stage reaches players at once; the GM's screen keeps the peek (it isn't cut short) and shows the new puppet once it's over", async t => {
  const { castle } = await stages(t);
  await peekHeld(t, "Castle"); await t.sleep(600);
  const [n] = await t.addPuppets(1, { prefix: "New", eye: true }); await t.sleep(1500);
  t.check("players see the new puppet at once", (await seen(t.pl)).includes(n), JSON.stringify(await seen(t.pl)));
  t.check("…the GM still sees Castle (the peek goes on: what players see is still Tavern)", !!(await peekInfo(t)) && same(await seen(t.gm), castle), JSON.stringify(await peekInfo(t)));
  await t.g(`R.endPeek(); return true`); await t.sleep(900);
  t.check("ended: the GM sees Tavern with the new puppet", (await seen(t.gm)).includes(n), JSON.stringify(await seen(t.gm)));
});

test(["STG-28", "PAT-35e", "STG-16a"], "what players see changes during a peek: freezing ends it at once; so does Return to frozen during a frozen peek", async t => {
  await stages(t);
  await peekHeld(t, "Castle"); await t.sleep(500);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(700);
  t.check("Freeze: the peek ended", !(await peekInfo(t)) && (await mode(t.gm)) === "live");
  await peekHeld(t, "Castle"); await t.sleep(500);
  t.check("(peeking again, while Frozen)", !!(await peekInfo(t)));
  await g(t, `await ST.backToLive(); await ST.settled(); return true`); await t.sleep(900);
  t.check("Return to frozen: the peek ended, Live again", !(await peekInfo(t)) && await t.g(`return St.getState().paused === false && St.getState().stage === "showing"`));
});

test(["STG-28", "PAT-60", "PAT-67"], "a peek shows the peeked stage's backdrop and filters, then puts the live ones back exactly; players keep the live backdrop and filters throughout", async t => {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1, { prefix: "Tav", eye: true });
  await t.g(`await S.addBackdrop("${IMG("d20")}", { show: true }); await S.toggleBackdropFx("rain", 2); return true`);
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await makeStage(t, "Castle", 1, "Cas");
  await t.g(`await S.addBackdrop("${IMG("sword")}", { show: true }); return true`);
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await goLive(t, "Tavern"); await t.sleep(800);
  const live = { bd: await bdImg(t.gm), fx: await fxKeys(t.gm) };
  t.check("(Tavern live: its backdrop and Rain on both screens)", live.bd === IMG("d20") && live.fx.some(k => k.startsWith("rain@")) && (await bdImg(t.pl)) === IMG("d20"), JSON.stringify(live));
  await peekHeld(t, "Castle"); await t.sleep(1000);
  t.check("peeking: Castle's backdrop, no Rain (Castle has no filters)", (await bdImg(t.gm)) === IMG("sword") && !(await fxKeys(t.gm)).some(k => k.startsWith("rain@")), JSON.stringify({ bd: await bdImg(t.gm), fx: await fxKeys(t.gm) }));
  t.check("…players keep Tavern's backdrop and Rain", (await bdImg(t.pl)) === IMG("d20") && (await fxKeys(t.pl)).some(k => k.startsWith("rain@")));
  await t.g(`R.endPeek(); return true`); await t.sleep(1000);
  t.check("ended: Tavern's backdrop and the same filters again", (await bdImg(t.gm)) === live.bd && same(await fxKeys(t.gm), live.fx), JSON.stringify({ bd: await bdImg(t.gm), fx: await fxKeys(t.gm) }));
});

test(["STG-28"], "a peek is the GM's alone and kept in memory only: nothing is saved; after a reload (F5) the GM sees the live stage, no tag, no peek", async t => {
  const { tavern } = await stages(t);
  const before = await g(t, `return { cur: ST.currentStage().name, dirty: ST.hasRehearsal(), saved: ST.stageByName("Castle").saved }`);
  await peekHeld(t, "Castle"); await t.sleep(600);
  const during = await g(t, `return { cur: ST.currentStage().name, dirty: ST.hasRehearsal(), saved: ST.stageByName("Castle").saved }`);
  t.check("during the peek: Backstage still on Tavern, no unsaved changes, Castle's saved version untouched", same(before, during), JSON.stringify({ before: { ...before, saved: before.saved.length }, during: { ...during, saved: during.saved.length } }));
  await t.reload(t.gm);
  t.check("after F5: no peek, the live Tavern drawn (not faded)", !(await peekInfo(t)) && same(await seen(t.gm), tavern) && (await mode(t.gm)) === "live", JSON.stringify(await seen(t.gm)));
  t.check("…and no peek tag", !/SNEAK PEEK: /.test(await t.g(`const e = document.querySelector(".pat-preview-tag"); return e && !e.hidden ? e.textContent : ""`)));
});

test(["STG-28", "STG-07c"], "Back while peeking: going live with the stage before ends the peek (what players see changed) and that stage shows", async t => {
  await stages(t, { live: false, three: true });
  await goLive(t, "Castle");
  await peekHeld(t, "Forest"); await t.sleep(500);
  t.check("(Castle live, peeking Forest)", (await peekInfo(t))?.name === "Forest");
  await g(t, `await ST.goBack(); await ST.settled(); return true`); await t.sleep(1800);
  t.check("Back: Tavern is live, the peek is over, the GM sees Tavern live", !(await peekInfo(t)) && (await g(t, `return ST.liveStage()?.name`)) === "Tavern" && same(await seenNames(t.gm), ["Tav1"]) && (await mode(t.gm)) === "live", JSON.stringify([await peekInfo(t), await g(t, `return ST.liveStage()?.name`), await seenNames(t.gm), await mode(t.gm)]));
  t.check("…players see Tavern too", same(await seenNames(t.pl), ["Tav1"]), JSON.stringify(await seenNames(t.pl)));
});

/* =========================================================================================================== */
/*  Sneak Peek (PAT-75a) meeting the rest                                                                      */
/* =========================================================================================================== */

test(["PAT-75a", "STG-16", "STG-07c", "STG-07b"], "Sneak Peek switches itself off whenever the stage goes live, by any route: the Stage Manager's Go live, Back, Next; it never comes back on at the next Freeze", async t => {
  await stages(t, { live: false, three: true });
  await load(t, "Forest");
  await preview(t, true);
  await goLive(t, "Castle");
  t.check("Go live (Stage Manager route) → Sneak Peek is off; Castle live, drawn live", !(await t.g(`return R.isPreviewOn()`)) && (await mode(t.gm)) === "live");
  await t.g(`await S.pauseStage(); return true`); await t.sleep(600);
  t.check("Freeze: Sneak Peek is still off (not back on)", !(await t.g(`return R.isPreviewOn()`)));
  await t.g(`await S.hideStage(); return true`); await t.sleep(700);
  await preview(t, true);
  await g(t, `await ST.goBack(); await ST.settled(); return true`); await t.sleep(1800);
  t.check("Back → Tavern live, Sneak Peek off", !(await t.g(`return R.isPreviewOn()`)) && (await g(t, `return ST.liveStage()?.name`)) === "Tavern");
  await t.g(`await S.hideStage(); return true`); await t.sleep(700);
  await preview(t, true);
  await g(t, `await ST.goNext(); await ST.settled(); return true`); await t.sleep(1800);
  t.check("Next → Castle live, Sneak Peek off", !(await t.g(`return R.isPreviewOn()`)) && (await g(t, `return ST.liveStage()?.name`)) === "Castle");
});

test(["PAT-75a", "PAT-35f", "STG-16a"], "Sneak Peek while Frozen shows Backstage's queued stage (edits included) on the GM's screen only; Return to frozen drops the edits, switches Sneak Peek off, the GM sees the live stage at once", async t => {
  const { tavern } = await stages(t);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(600);
  const [q] = await t.addPuppets(1, { prefix: "Queued", eye: true });
  await openBS(t);
  await preview(t, true);
  t.check("Sneak Peek (Frozen): the queued stage, with the queued puppet, faded", (await seen(t.gm)).includes(q) && (await mode(t.gm)) === "preview", JSON.stringify(await seen(t.gm)));
  t.check("…players: the frozen Tavern, no queued puppet", same(await seen(t.pl), tavern));
  await t.g(`document.querySelector('.pat-backstage [data-action="discardChanges"]').click(); return true`); await t.sleep(1200);
  t.check("Return to frozen: Sneak Peek off, Live again, the queued puppet gone", !(await t.g(`return R.isPreviewOn()`)) && await t.g(`const s = St.getState(); return !s.paused && !s.puppets[${JSON.stringify(q)}]`));
  t.check("…the GM sees the live Tavern, drawn live", same(await seen(t.gm), tavern) && (await mode(t.gm)) === "live", JSON.stringify(await seen(t.gm)));
});

test(["PAT-75a", "STG-07", "STG-10"], "Sneak Peek follows Backstage: New stage (blank) previews nothing but the floor, still on; loading Tavern again previews Tavern", async t => {
  await stages(t, { live: false });
  await preview(t, true);
  t.check("(previewing Tavern)", same(await seenNames(t.gm), ["Tav1"]), JSON.stringify(await seenNames(t.gm)));
  await g(t, `await ST.newStage(); await ST.settled(); return true`); await t.sleep(900);
  t.check("New stage: nothing previewed, Sneak Peek still on", !(await seen(t.gm)).length && await t.g(`return R.isPreviewOn()`) && (await mode(t.gm)) === "preview");
  await load(t, "Tavern"); await t.sleep(500);
  t.check("Tavern loaded again: previewed again", same(await seenNames(t.gm), ["Tav1"]), JSON.stringify(await seenNames(t.gm)));
  t.check("…players saw nothing throughout", (await mode(t.pl)) === null);
});

/* =========================================================================================================== */
/*  One-time effects (PAT-67a) meeting the rest                                                                */
/* =========================================================================================================== */

test(["PAT-67a", "PAT-75a"], "Effects in Sneak Peek while Stopped, no backdrop: Jiggle plays on the GM's screen and over the GM's map; players (no stage) see nothing, their map untouched", async t => {
  await openBS(t);
  await preview(t, true);
  await t.g(`R.triggerBackdropAction("jiggle", 1); return true`);
  // a one-time effect is short: look for it while it plays (its first frame can come late in the test browser)
  const gm = await until(t, () => mapfx(t.gm), m => m.warps >= 1, 3000, 100), pl = await mapfx(t.pl);
  t.check("the GM's map warps with it", gm.warps === 1, JSON.stringify(gm));
  t.check("…the player's doesn't (no stage on their screen)", pl.warps === 0 && (await mode(t.pl)) === null, JSON.stringify(pl));
  await t.sleep(1700);
  t.check("after: the GM's map is back as it was", (await mapfx(t.gm)).warps === 0);
});

test(["PAT-67a", "PAT-35e"], "Effects while Frozen play on the frozen stage players see: with no backdrop, Jiggle warps the player's map too; nothing replays on Go live", async t => {
  await t.g(`await S.showStage(); return true`); await t.sleep(900);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(600);
  await t.g(`R.triggerBackdropAction("jiggle", 1); return true`); await t.sleep(300);
  t.check("Frozen: the player's map warps", (await mapfx(t.pl)).warps >= 1, JSON.stringify(await mapfx(t.pl)));
  await t.sleep(1800);
  t.check("…then comes back", (await mapfx(t.pl)).warps === 0);
  await t.g(`await S.showStage(); return true`); await t.sleep(500);
  t.check("Go live: nothing replays (one-time effects aren't queued)", (await mapfx(t.pl)).warps === 0 && (await mapfx(t.gm)).warps === 0);
});

test(["PAT-67a", "PAT-60"], "edge: a backdrop shows in the middle of an effect over the map: the map's warp still comes off exactly when it ends, nothing left behind (GM and player)", async t => {
  await t.g(`await S.showStage(); return true`); await t.sleep(900);
  const b0 = await mapfx(t.gm), p0 = await mapfx(t.pl);
  await t.g(`R.triggerBackdropAction("jiggle", 3); return true`); await t.sleep(300);
  t.check("(the map warps)", (await mapfx(t.gm)).warps === 1);
  await t.g(`await S.addBackdrop("${IMG("d20")}", { show: true }); return true`);
  await t.sleep(4000);
  const b1 = await mapfx(t.gm), p1 = await mapfx(t.pl);
  t.check("after: no warp left on the GM's map, the canvas filters as before", b1.warps === 0 && b1.canvasFilters === b0.canvasFilters, JSON.stringify({ b0, b1 }));
  t.check("…nor on the player's", p1.warps === 0 && p1.canvasFilters === p0.canvasFilters, JSON.stringify({ p0, p1 }));
});

/* =========================================================================================================== */
/*  Add backdrop and uploads (PAT-71l) meeting the rest                                                        */
/* =========================================================================================================== */

test(["PAT-71l", "PAT-35e", "PAT-75a"], "Add backdrop while Frozen → Show now: it's the queued stage's backdrop (Sneak Peek shows it); players keep the old one until Go live, then they see it", async t => {
  await t.addPuppets(1, { prefix: "Tav", eye: true });
  await t.g(`await S.addBackdrop("${IMG("d20")}", { show: true }); await S.showStage(); return true`); await t.sleep(1500);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(600);
  await openBS(t);
  await openAddBackdrop(t);
  await typeAddress(t, IMG("sword"));
  await addBtn(t, "show");
  t.check("the queued stage shows the new backdrop", await t.g(`const s = St.getState(); return s.backdrops.find(b => b.id === s.activeBackdrop)?.img === "${IMG("sword")}"`));
  t.check("…players keep the old one (frozen)", (await bdImg(t.pl)) === IMG("d20"), String(await bdImg(t.pl)));
  await preview(t, true); await t.sleep(800);
  t.check("Sneak Peek shows the new one on the GM's screen", (await bdImg(t.gm)) === IMG("sword"), String(await bdImg(t.gm)));
  await t.g(`await S.showStage(); return true`); await t.sleep(2500);
  t.check("Go live: players see the new backdrop", (await bdImg(t.pl)) === IMG("sword"), String(await bdImg(t.pl)));
});

test(["PAT-71l", "STG-08", "STG-13"], "Upload while Live → Show now: players see the uploaded picture; it's saved with the live stage at once; the Stage Manager's backdrop count goes up", async t => {
  await nameCurrent(t, "Tavern");
  await t.g(`await S.showStage(); return true`); await t.sleep(900);
  const c0 = await g(t, `return ST.stageCounts(ST.currentStage().id).backdrops`);
  await openBS(t);
  await openAddBackdrop(t);
  const path = await upload(t, "pat-flow-upload.png");
  t.check("(uploaded into the world's pat-backdrops folder)", /\/pat-backdrops\/pat-flow-upload(-\d+)?\.png$/.test(path), path);
  await addBtn(t, "show"); await t.sleep(1500);
  t.check("players see the uploaded picture", (await bdImg(t.pl)) === path, String(await bdImg(t.pl)));
  await settle(t);
  t.check("…saved with the live stage (live autosave)", await g(t, `return JSON.parse(ST.currentStage().saved).backdrops.some(b => b.img === ${JSON.stringify(path)})`));
  t.check("…the backdrop count is one more", (await g(t, `return ST.stageCounts(ST.currentStage().id).backdrops`)) === c0 + 1, JSON.stringify({ c0 }));
});

test(["PAT-71l", "PAT-71f", "PAT-71b"], "edges: a file already in the row adds no copy (a notice, the row unchanged); closing after an upload adds nothing; row full → remove one → the tile comes back and the next add fits, then full again", async t => {
  await t.g(`await S.addBackdrop("${IMG("d20")}"); return true`);
  await openBS(t);
  const row = () => t.g(`return S.backdropRow().map(b => b.img)`);
  const r0 = await row();
  await t.clearNotes(t.gm);
  await openAddBackdrop(t);
  await typeAddress(t, IMG("d20"));
  await addBtn(t, "row");
  t.check("the same file again: no copy, a notice", same(await row(), r0) && (await t.notes(t.gm)).some(n => /already in the backdrop row/.test(n)), JSON.stringify(await t.notes(t.gm)));
  await closeAdd(t);
  await openAddBackdrop(t);
  await upload(t, "pat-flow-cancel.png");
  await closeAdd(t); await t.sleep(400);
  t.check("upload, then close the window: nothing added to the row", same(await row(), r0), JSON.stringify(await row()));
  for ( const n of ["skull", "sword", "shield", "lightning", "fire", "ice-aura", "explosion", "dice-target", "acid", "anchor", "angel", "aura", "barrel", "biohazard", "blind", "blood", "bones", "book", "bridge", "castle", "cave", "chest"] ) {
    if ( (await row()).length >= 20 ) break;                          // fill the row to its 20 places
    await t.g(`await S.addBackdrop("${IMG(n)}"); return true`);
  }
  await t.sleep(600);
  const tileOff = () => t.g(`return document.querySelector(".pat-bd-addtile")?.disabled ?? null`);
  t.check("(the row is full: 20, the tile greyed out)", (await row()).length === 20 && (await tileOff()) === true, JSON.stringify(await row()));
  await t.g(`await S.removeBackdrop(S.backdropRow().find(b => b.img === "${IMG("skull")}").id); return true`); await t.sleep(600);
  t.check("one removed: the tile is back", (await tileOff()) === false);
  await openAddBackdrop(t);
  await typeAddress(t, IMG("mystery-man"));
  await addBtn(t, "row"); await t.sleep(400);
  t.check("the next add fits; the row is full again and the tile greys out", (await row()).length === 20 && (await row()).includes(IMG("mystery-man")) && (await tileOff()) === true, JSON.stringify(await row()));
});

test(["PAT-71l", "STG-09", "STG-10"], "an added backdrop belongs to its stage: switching away and back keeps it (as the rehearsal); Revert to saved takes it away", async t => {
  await nameCurrent(t, "Tavern");
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await makeStage(t, "Castle");
  await load(t, "Tavern");
  await openBS(t);
  await openAddBackdrop(t);
  await typeAddress(t, IMG("sword"));
  await addBtn(t, "row");
  const has = () => t.g(`return S.backdropRow().some(b => b.img === "${IMG("sword")}")`);
  t.check("added to Tavern's row: Tavern has unsaved changes", (await has()) && await g(t, `return ST.hasRehearsal()`));
  await load(t, "Castle");
  t.check("Castle: not in its row", !(await has()));
  await load(t, "Tavern");
  t.check("back on Tavern: still there (its rehearsal)", await has());
  await g(t, `await ST.revertCurrent(); await ST.settled(); return true`); await t.sleep(500);
  t.check("Revert to saved: gone", !(await has()) && !(await g(t, `return ST.hasRehearsal()`)));
});

/* =========================================================================================================== */
/*  Add puppet (PAT-34h) meeting the rest                                                                      */
/* =========================================================================================================== */

test(["PAT-34h", "PAT-32c", "STG-08"], "Add puppet while Live: it arrives with its eye closed, so players don't see it until the eye opens; it's saved with the live stage", async t => {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1, { prefix: "Tav", eye: true });
  await t.g(`await S.showStage(); return true`); await t.sleep(1200);
  const hero = await addActorToSpot(t, 2, "hero", "Hero One");
  t.check("Hero One added to spot 3, eye closed", !!hero && await t.g(`const s = St.getState(); return s.spots[2].includes(${JSON.stringify(hero)}) && s.puppets[${JSON.stringify(hero)}].eye === false`));
  t.check("…players don't see it yet", !(await seen(t.pl)).includes(hero));
  await settle(t);
  t.check("…it's in the stage's saved version already (live autosave)", (await savedIds(t, "Tavern")).includes(hero));
  await t.g(`await S.toggleEye(${JSON.stringify(hero)}); return true`); await t.sleep(1500);
  t.check("eye opened: players see it", (await seen(t.pl)).includes(hero), JSON.stringify(await seen(t.pl)));
});

test(["PAT-34h", "PAT-35e", "PAT-35f"], "Add puppet while Frozen: it lands in the queued stage only (players keep the frozen stage, even with its eye opened); Return to frozen drops it", async t => {
  const { tavern } = await stages(t);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(600);
  const hero = await addActorToSpot(t, 2, "hero", "Hero One");
  await t.g(`await S.toggleEye(${JSON.stringify(hero)}); return true`); await t.sleep(1200);
  t.check("in the queued stage, eye open", await t.g(`return St.getState().puppets[${JSON.stringify(hero)}]?.eye === true`));
  t.check("…players: the frozen Tavern, without it", same(await seen(t.pl), tavern), JSON.stringify(await seen(t.pl)));
  t.check("…and it isn't in Tavern's saved version", !(await savedIds(t, "Tavern")).includes(hero));
  await g(t, `await ST.backToLive(); await ST.settled(); return true`); await t.sleep(900);
  t.check("Return to frozen: it's gone; Tavern as players saw it", !(await idsNow(t)).includes(hero) && same(await idsNow(t), tavern), JSON.stringify(await idsNow(t)));
});

/* =========================================================================================================== */
/*  New stage, the broom and the dates (STG-07, STG-12, STG-13, STG-05)                                         */
/* =========================================================================================================== */

test(["STG-07", "STG-13", "STG-12"], "New stage and the broom: the blank new stage is spared while it's current, removed once another is loaded; while Live, New stage leaves players on the live stage and the broom spares both", async t => {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1, { prefix: "Tav", eye: true });
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await g(t, `await ST.newStage(); await ST.settled(); return true`);
  const blank = await g(t, `return ST.currentStage().id`);
  t.check("(a blank stage is current)", await g(t, `const c = ST.stageCounts(${JSON.stringify(blank)}); return !c.backdrops && !c.puppets`));
  t.check("the broom spares it while it's current", !(await g(t, `return ST.emptyStageIds().includes(${JSON.stringify(blank)})`)));
  await load(t, "Tavern");
  t.check("Tavern loaded: now the broom would remove the blank one (and only it)", same(await g(t, `return ST.emptyStageIds()`), [blank]), JSON.stringify(await g(t, `return ST.emptyStageIds()`)));
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).confirmRemoveEmpty(); return true`); await settle(t); await t.sleep(400);
  t.check("Remove empty (yes): the blank stage is gone, Tavern stays", !(await g(t, `return !!ST.stageById(${JSON.stringify(blank)})`)) && !!(await g(t, `return ST.stageByName("Tavern")?.id`)));
  const tav = await idsNow(t);
  await goLive(t, "Tavern");
  await g(t, `await ST.newStage(); await ST.settled(); return true`); await t.sleep(800);
  const blank2 = await g(t, `return ST.currentStage().id`);
  t.check("while Live, New stage: players stay on Tavern", same(await seen(t.pl), tav) && (await g(t, `return ST.liveStage()?.name`)) === "Tavern", JSON.stringify(await seen(t.pl)));
  t.check("…the broom spares the new current stage and the live one", (await g(t, `return ST.emptyStageIds()`)).length === 0 && blank2 !== (await g(t, `return ST.stageByName("Tavern").id`)));
});

test(["STG-05", "STG-13"], "dates follow play: going live makes the stage's Last played read 'just now' in the open Stage Manager; a stage never played reads '—'", async t => {
  await stages(t, { live: false, three: true });
  await openSM(t);
  await goLive(t, "Castle"); await t.sleep(800);
  const row = name => g(t, `const id = ST.stageByName(${JSON.stringify(name)}).id; const r = document.querySelector('.pat-stagemgr tr[data-id="' + id + '"]');
    return r ? { whens: [...r.querySelectorAll(".pat-sm-when")].map(e => e.textContent.trim()), cells: [...r.querySelectorAll("td")].map(td => td.textContent.trim()) } : null`);
  const c = await row("Castle"), f = await row("Forest");
  const justNow = await t.g(`return game.i18n.localize("PAT.Stages.JustNow")`);
  t.check("Castle (just played): a date reads 'just now'", c?.whens.includes(justNow), JSON.stringify(c));
  t.check("Forest (never played): its Last played reads '—'", f?.cells.includes("—"), JSON.stringify(f));
});
