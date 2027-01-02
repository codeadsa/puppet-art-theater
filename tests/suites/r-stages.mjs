// Saved stages (docs/stages.md, STG-01 to 24): storage, names, rehearsals, live is the new baseline, Copy, the running
// order and sub-stages, rename with stage links, delete, Go live / Load by state, Return to frozen, branching on Remove,
// matching characters and their emotions, missing things, the summary, the named buttons, Next stage, the journal widget.
import { test, suite, reloadPage } from "../lib/harness.mjs";
suite("r-stages");

/** Read again every `step` ms until `ok(value)` (up to `ms`); returns the last value read (the test browser is slow). */
async function until(t, read, ok, ms = 20000, step = 400) {
  const end = Date.now() + ms; let v = await read();
  while ( !ok(v) && (Date.now() < end) ) { await t.sleep(step); v = await read(); }
  return v;
}

const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stages.js");`;
const g = (t, code) => t.g(`${ST} ${code}`);
const settle = t => g(t, `await ST.settled(); return true`);
const names = async t => (await g(t, `return ST.listStages().map(x => (x.depth ? "  " : "") + x.number + " " + x.name)`));
const cur = t => g(t, `return ST.currentStage()?.name ?? null`);
const dirty = t => g(t, `return ST.hasRehearsal()`);
const savedOf = (t, name) => g(t, `const s = ST.stageByName(${JSON.stringify(name)}); return s ? JSON.parse(s.saved) : null`);
const seen = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().puppets.filter(p => p.visible && !p.cameo).map(p => p.id)`)).sort();
const notes = t => t.notes(t.gm);

/** Name the current stage (it starts as an automatic "Untitled"). */
const nameCurrent = async (t, name) => { await t.set("activateOnFirst", false); return g(t, `await ST.renameStage(ST.currentStage().id, ${JSON.stringify(name)}); await ST.settled(); return ST.currentStage().name`); };
/** A new stage with this name, made current (a Load), optionally with n puppets added. */
async function makeStage(t, name, n = 0, prefix = "P") {
  await g(t, `await ST.newStage(); await ST.settled(); return true`);
  await nameCurrent(t, name);
  if ( n ) await t.addPuppets(n, { prefix });
  await settle(t);
}
const byName = (t, name) => g(t, `return ST.stageByName(${JSON.stringify(name)})?.id ?? null`);
const goLive = async (t, name) => { await g(t, `await ST.switchTo(ST.stageByName(${JSON.stringify(name)}).id, { live: true }); await ST.settled(); return true`); await t.sleep(1800); await settle(t); };
const load = async (t, name) => { await g(t, `await ST.switchTo(ST.stageByName(${JSON.stringify(name)}).id, { live: false }); await ST.settled(); return true`); await t.sleep(600); };

test(["STG-03", "STG-12", "STG-24"], "storage: a hidden GM-only journal, one page per stage; the world starts on an automatic 'Untitled' stage; players never receive it", async t => {
  const j = await t.g(`const j = game.journal.find(j => j.getFlag(MOD, "stagesJournal")); return j ? { pages: j.pages.size, def: j.ownership.default, name: j.pages.contents[0]?.name } : null`);
  t.check("the stages journal exists with one page", !!j && j.pages === 1, JSON.stringify(j));
  t.check("nobody but the GM has access (default ownership: none)", j?.def === 0, String(j?.def));
  t.check("the current stage is a real saved stage called 'Untitled'", (await cur(t)) === "Untitled" && j?.name === "Untitled");
  t.check("the player can't see the journal (not listed for them)", (await t.p(`const j = game.journal.find(j => j.getFlag("puppet-art-theater", "stagesJournal")); return !j || !j.visible`)) === true);
  t.check("…nor the Stage Manager API working for them (it's GM only)", (await t.p(`const ST = await import("/modules/puppet-art-theater/scripts/stages.js"); return ST.listStages().length`)) === 0);
});

test(["STG-04"], "names: unique ignoring case, trimmed, at most 50 characters, none of [ ] { }", async t => {
  await nameCurrent(t, "Town");
  const r = await g(t, `return [ST.checkName(""), ST.checkName("x".repeat(51)), ST.checkName("a[b"), ST.checkName("a}b"), ST.checkName("  TOWN  "), ST.checkName("  The forest  ")]`);
  t.check("an empty name is refused", !r[0].ok);
  t.check("51 characters are refused", !r[1].ok);
  t.check("'[' is refused, naming the character", !r[2].ok && /\[/.test(r[2].error), r[2].error);
  t.check("'}' is refused", !r[3].ok);
  t.check("a name already used (in other capitals) is refused", !r[4].ok, r[4].error);
  t.check("spaces at the ends are trimmed", r[5].ok && r[5].name === "The forest", JSON.stringify(r[5]));
  t.check("renaming to a bad name does nothing", (await g(t, `return await ST.renameStage(ST.currentStage().id, "bad{name")`)) === false && (await cur(t)) === "Town");
  t.check("exactly 50 characters are fine", (await g(t, `return ST.checkName("y".repeat(50)).ok`)) === true);
});

test(["STG-12"], "automatic names: the lowest free number, no gaps; an empty new stage is kept when you switch away (no automatic cleanup); renaming frees the name", async t => {
  await t.set("activateOnFirst", false);
  await t.addPuppets(1);
  await settle(t);
  await g(t, `await ST.newStage(); await ST.settled(); return true`);
  t.check("a second new stage is 'Untitled (1)'", (await cur(t)) === "Untitled (1)", await cur(t));
  await g(t, `await ST.newStage(); await ST.settled(); return true`);
  let n = await names(t);
  t.check("leaving the empty 'Untitled (1)' keeps it: Untitled · Untitled (1) · Untitled (2)", JSON.stringify(n) === JSON.stringify(["1 Untitled", "2 Untitled (1)", "3 Untitled (2)"]), JSON.stringify(n));
  await g(t, `await ST.switchTo(ST.stageByName("Untitled").id, { live: false }); await ST.settled(); return true`);
  t.check("switching away from the empty 'Untitled (2)' keeps it too", (await names(t)).length === 3, JSON.stringify(await names(t)));
  await g(t, `await ST.renameStage(ST.stageByName("Untitled (1)").id, "Inn"); await ST.settled(); return true`);
  await g(t, `await ST.newStage(); await ST.settled(); return true`);
  t.check("renaming 'Untitled (1)' frees that name for the next new stage", (await cur(t)) === "Untitled (1)", await cur(t));
});

test(["STG-13"], "Stage Manager search: a compact box at the right of the toolbar with a spyglass inside on its right; clicking the spyglass searches", async t => {
  await nameCurrent(t, "Tavern");
  await makeStage(t, "Castle", 1, "Cas");
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr input[name=search]")`, 6000);
  const box = await t.g(`const i = document.querySelector(".pat-stagemgr input[name=search]").getBoundingClientRect(), b = document.querySelector(".pat-stagemgr .pat-sm-searchbtn").getBoundingClientRect(), bar = document.querySelector(".pat-stagemgr .pat-sm-bar").getBoundingClientRect();
    return { w: Math.round(i.width), barW: Math.round(bar.width), atRight: Math.abs(i.right - bar.right) < 4, glassInside: b.left >= i.left && b.right <= i.right + 1 && b.left > i.left + (i.width / 2) }`);
  t.check("the box is compact (about 200 px, not the whole toolbar) and at its right end", box.w <= 220 && box.w < box.barW / 2 && box.atRight, JSON.stringify(box));
  t.check("…with the spyglass inside it, on the right", box.glassInside, JSON.stringify(box));
  await t.g(`document.querySelector(".pat-stagemgr input[name=search]").value = "cas"; document.querySelector(".pat-stagemgr .pat-sm-searchbtn").click(); return true`); await t.sleep(400);
  const shown = await t.g(`return [...document.querySelectorAll(".pat-stagemgr .pat-sm-name")].map(n => n.textContent.replace("*", "").trim())`);
  t.check("clicking the spyglass searches ('cas' → Castle only) and leaves the cursor in the box", JSON.stringify(shown) === JSON.stringify(["Castle"]) && (await t.g(`return document.activeElement?.name === "search"`)), JSON.stringify(shown));
});

test(["STG-13"], "Stage Manager counts: a curtain column for backdrops and a person column for puppets (what Go live would show); empty stages read 'Empty'; both columns sort", async t => {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(3, { prefix: "Tav" });
  await t.g(`await S.addBackdrop("icons/svg/d20.svg"); await S.addBackdrop("icons/svg/sword.svg"); return true`);
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await makeStage(t, "Bare", 0);
  await makeStage(t, "Duo", 2, "Duo");
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr .pat-sm-table")`, 6000);
  const row = n => g(t, `const r = document.querySelector('.pat-stagemgr tr[data-id="' + ST.stageByName(${JSON.stringify(n)}).id + '"]'); const c = [...r.querySelectorAll(".pat-sm-count")].map(x => x.textContent.trim()); return { counts: c, empty: r.querySelector(".pat-sm-empty")?.textContent.trim() ?? null, tip: r.querySelector(".pat-sm-count")?.dataset.tooltip ?? null }`);
  const tav = await row("Tavern"), bare = await row("Bare"), duo = await row("Duo");
  t.check("Tavern: 2 backdrops · 3 puppets", JSON.stringify(tav.counts) === JSON.stringify(["2", "3"]) && /2 backdrop/.test(tav.tip), JSON.stringify(tav));
  t.check("Bare: 'Empty' across both columns", bare.empty === "Empty" && !bare.counts.length, JSON.stringify(bare));
  t.check("Duo (the current stage, as it is now): 0 · 2", JSON.stringify(duo.counts) === JSON.stringify(["0", "2"]), JSON.stringify(duo));
  const heads = await t.g(`return { curtain: !!document.querySelector(".pat-stagemgr th[data-sort=backdrops] svg.pat-sm-curtain"), person: !!document.querySelector(".pat-stagemgr th[data-sort=puppets] .fa-user"), tips: [...document.querySelectorAll(".pat-stagemgr th[data-sort=backdrops], .pat-stagemgr th[data-sort=puppets]")].map(h => h.dataset.tooltip) }`);
  t.check("headers: a curtain (Backdrops) and a person (Puppets)", heads.curtain && heads.person && JSON.stringify(heads.tips) === JSON.stringify(["Backdrops", "Puppets"]), JSON.stringify(heads));
  await t.g(`document.querySelector('.pat-stagemgr th[data-sort="puppets"]').click(); return true`); await t.sleep(300);
  const order = await t.g(`return [...document.querySelectorAll(".pat-stagemgr .pat-sm-name")].map(n => n.textContent.replace("*", "").trim())`);
  t.check("sorting by puppets: Bare (0), Duo (2), Tavern (3)", JSON.stringify(order) === JSON.stringify(["Bare", "Duo", "Tavern"]), JSON.stringify(order));
  t.check("the window opens wider (920 px)", (await t.g(`return Math.round(document.querySelector(".pat-stagemgr").getBoundingClientRect().width)`)) >= 910);
});

test(["STG-13", "STG-12"], "the broom removes empty stages after asking, but never the current stage, the live one, or one with sub-stages; with none, a notice", async t => {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1, { prefix: "Tav" });
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await makeStage(t, "Empty A", 0);
  await makeStage(t, "Empty Mother", 0);
  await g(t, `await ST.copyStage("Empty Mother – sub", { asSub: true }); await ST.settled(); return true`);
  await g(t, `await ST.renameStage(ST.currentStage().id, "Kid"); await ST.settled(); return true`);
  await t.addPuppets(1, { prefix: "Kid" }); await settle(t);
  await makeStage(t, "Empty Current", 0);
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr .pat-sm-broom")`, 6000);
  const broom = await t.g(`const b = document.querySelector(".pat-stagemgr .pat-sm-broom"); return { text: b.textContent.trim(), tip: b.dataset.tooltip, icon: !!b.querySelector(".fa-broom") }`);
  t.check("the toolbar button reads 'Remove empty' with a broom, like the others; its tooltip says what it keeps", broom.text === "Remove empty" && broom.icon && /^Remove empty stages/.test(broom.tip), JSON.stringify(broom));
  await t.g(`window.__confirmAnswer = true; document.querySelector(".pat-stagemgr .pat-sm-broom").click(); return true`); await t.sleep(1500); await settle(t);
  const n = (await names(t)).map(x => x.replace(/^\s*[\d.]+\s+/, ""));   // the # column: "3" for a stage, "2.1" for a sub-stage
  t.check("it asked first", (await t.confirms()).some(c => /empty stage/i.test(c)), JSON.stringify(await t.confirms()));
  t.check("Empty A is gone; Tavern, the empty mother with a sub-stage, its sub-stage and the empty current stage stay", !n.includes("Empty A") && ["Tavern", "Empty Mother", "Kid", "Empty Current"].every(x => n.includes(x)), JSON.stringify(n));
  await t.clearNotes(t.gm);
  await t.g(`document.querySelector(".pat-stagemgr .pat-sm-broom").click(); return true`); await t.sleep(800);
  t.check("nothing left to remove: a notice, no question", (await t.notes(t.gm)).some(x => /no empty stages/i.test(x)), (await t.notes(t.gm)).join(" | "));
});

test(["STG-01", "STG-02", "STG-07", "STG-08"], "a stage holds the scene, not the moment: save, change everything, Revert to saved brings back exactly the same; Hide puppets and a stopwatch's clock aren't held", async t => {
  await t.set("activateOnFirst", false);
  const ids = await t.addPuppets(3);
  await t.g(`const [a, b, c] = ${JSON.stringify(ids)};
    await S.toggleEye(a); await S.setPuppet(a, { emotion: "happy", mirror: true, label: "Ana" }); await S.toggleSpotlight(b);
    await S.setEmotionTimed(c, "smug"); await S.addBackdrop("pat-test-art/bd-wide.png", { show: true }); return true`);
  await settle(t);
  t.check("before saving there are unsaved changes (a rehearsal)", await dirty(t));
  await g(t, `await ST.saveCurrent(); return true`);
  t.check("Save clears them", !(await dirty(t)));
  const before = await g(t, `return ST.snapshotOf(St.getState())`);
  const sv = await savedOf(t, "Untitled");
  t.check("what's saved is the snapshot", JSON.stringify(Object.keys(sv.puppets).sort()) === JSON.stringify(Object.keys(before.puppets).sort()) && sv.backdrops.length === 1);
  t.check("a stopwatch emotion is saved as no emotion", sv.puppets[ids[2]].emotion === "", JSON.stringify(sv.puppets[ids[2]]));
  t.check("stage state, Hide puppets, played flags and clocks aren't in it", !("stage" in sv) && !("puppetsHidden" in sv) && !("played" in sv.puppets[ids[0]]) && !("until" in sv.puppets[ids[2]]));
  await t.g(`await S.togglePuppetsHidden(true); await S.removePuppet(${JSON.stringify(ids[1])}); await S.setPuppet(${JSON.stringify(ids[0])}, { mirror: false, emotion: "" }); return true`);
  await settle(t);
  t.check("changes make a rehearsal again", await dirty(t));
  await g(t, `await ST.revertCurrent(); return true`);
  const after = await g(t, `return ST.snapshotOf(St.getState())`);
  t.check("Revert to saved brings back exactly the saved stage", JSON.stringify(after.puppets[ids[0]]) === JSON.stringify(before.puppets[ids[0]]) && !!after.puppets[ids[1]] && JSON.stringify(after.spots) === JSON.stringify(before.spots), JSON.stringify(after.puppets[ids[0]]));
  t.check("…and no rehearsal is left", !(await dirty(t)));
  t.check("Hide puppets stayed as you set it (it isn't part of a stage)", (await t.state()).puppetsHidden === "all");
});

test(["STG-07", "STG-13", "STG-10"], "the title bar's New stage (right after Save): a blank stage with an automatic name becomes the current one; the stage left keeps its changes as a rehearsal", async t => {
  await nameCurrent(t, "The tavern");
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `/The tavern/.test(document.querySelector(".pat-backstage .pat-stagebar-name")?.textContent ?? "")`, 8000);
  const order = await t.g(`return [...document.querySelectorAll(".pat-backstage .pat-stagebar .pat-stagebar-btn")].map(b => b.dataset.action)`);
  t.check("icons in order: Save, New stage, Copy, Revert, Copy stage link, Stages", JSON.stringify(order) === JSON.stringify(["stageSave", "stageNew", "stageCopy", "stageRevert", "stageLink", "stageList"]), order.join(" · "));
  t.check("New stage is always available, with a tooltip", await t.g(`const b = document.querySelector(".pat-backstage [data-action=stageNew]"); return !b.disabled && /New stage/.test(b.dataset.tooltip)`));
  await t.addPuppets(1); await settle(t); await t.sleep(300);
  await t.g(`document.querySelector(".pat-backstage [data-action=stageNew]").click(); return true`);
  await t.sleep(1200); await settle(t);
  const now = await g(t, `return { name: ST.currentStage().name, auto: ST.currentStage().autoName, puppets: Object.keys(St.getState().puppets).length }`);
  t.check("a new blank stage is current, with an automatic name", now.name !== "The tavern" && now.auto && now.puppets === 0, JSON.stringify(now));
  t.check("The tavern kept its unsaved puppet as a rehearsal", !!(await g(t, `return ST.stageByName("The tavern").rehearsal`)));
});

test(["STG-06", "STG-07", "STG-07a"], "Backstage's title: '– name*' with Save, Copy, Revert, Stages; Save and Revert only with changes; the Go live button names the stage", async t => {
  await nameCurrent(t, "The tavern");
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `/The tavern/.test(document.querySelector(".pat-backstage .pat-stagebar-name")?.textContent ?? "")`, 8000);
  const bar = () => t.g(`const b = document.querySelector(".pat-backstage .pat-stagebar"); return { name: b.querySelector(".pat-stagebar-name").textContent.trim(), save: b.querySelector("[data-action=stageSave]").disabled, revert: b.querySelector("[data-action=stageRevert]").disabled, copy: !!b.querySelector("[data-action=stageCopy]"), list: !!b.querySelector("[data-action=stageList]") }`);
  let b = await bar();
  t.check("the title shows the stage's name, no *", b.name === "The tavern", b.name);
  t.check("Save and Revert are greyed out with nothing to save; Copy and Stages are there", b.save && b.revert && b.copy && b.list, JSON.stringify(b));
  await t.addPuppets(1);
  await settle(t);
  await t.sleep(400);
  b = await bar();
  t.check("a change shows the * and enables Save and Revert", b.name === "The tavern*" && !b.save && !b.revert, JSON.stringify(b));
  const label = await t.g(`return document.querySelector('.pat-bottom [data-action="showStage"]').textContent.replace(/\\s+/g, " ").trim()`);
  t.check("the Go live button names the stage, with its * (going live will save it)", /^Go live\s*The tavern\*$/.test(label) && (await t.g(`return document.querySelector('.pat-bottom [data-action="showStage"] .pat-btn-name')?.textContent`)) === "The tavern*", label);
  await t.g(`document.querySelector(".pat-backstage [data-action=stageList]").click(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr .pat-sm-table")`, 6000);
  t.check("☰ opens the Stage Manager", await t.g(`return !!document.querySelector(".pat-stagemgr .pat-sm-table")`));
});

test(["STG-09", "STG-10"], "switching never asks and never loses anything: each stage keeps its rehearsal, even across a reload", async t => {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1, { prefix: "T" });
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Castle", 1, "C");
  await g(t, `await ST.saveCurrent(); return true`);
  await load(t, "Tavern");
  await t.addPuppets(1, { prefix: "Extra" });
  await settle(t);
  t.check("Tavern has a change (rehearsal)", await dirty(t));
  await load(t, "Castle");
  t.check("switching to Castle asks nothing (no question was shown)", (await t.confirms()).length === 0);
  await t.addPuppets(1, { prefix: "C2" });
  await g(t, `await ST.saveCurrent(); return true`);
  await load(t, "Tavern");
  t.check("back on Tavern, the change is still there and still unsaved", (await dirty(t)) && Object.values((await t.state()).puppets).some(p => p.autoLabel === "Extra1"));
  t.check("Castle's save stuck", Object.keys((await savedOf(t, "Castle")).puppets).length === 2);
  await load(t, "Castle");
  await reloadPage(t.gm);
  await t.sleep(1500);
  t.check("after a reload the current stage comes back", (await cur(t)) === "Castle");
  t.check("…and Tavern's rehearsal survived it", (await g(t, `return !!ST.stageByName("Tavern").rehearsal`)) === true);
});

test(["STG-08", "STG-05"], "live is the new baseline: going live saves the rehearsal; every change while live is saved (grouped); Save and Revert are disabled; dates follow", async t => {
  await nameCurrent(t, "Market");
  const [a] = await t.addPuppets(2);
  await settle(t);
  const before = await g(t, `return ST.currentStage()`);
  t.check("stopped with changes: a rehearsal", await dirty(t));
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); await S.showStage(); return true`);
  await t.sleep(1500); await settle(t);
  const st = await g(t, `return ST.currentStage()`);
  t.check("going live saved it (no rehearsal left; the saved version has both puppets)", !(await dirty(t)) && Object.keys(JSON.parse(st.saved).puppets).length === 2);
  t.check("last played and last updated were set", st.played > 0 && st.updated >= before.updated, JSON.stringify({ played: st.played, updated: st.updated }));
  await t.g(`await S.setPuppet(${JSON.stringify(a)}, { mirror: true }); await S.setPuppet(${JSON.stringify(a)}, { label: "Live" }); return true`);
  await t.sleep(1800); await settle(t);
  const sv = await savedOf(t, "Market");
  t.check("changes while live are saved as they happen", sv.puppets[a].mirror === true && sv.puppets[a].label === "Live", JSON.stringify(sv.puppets[a]));
  t.check("a live stage never has a rehearsal", !(await dirty(t)));
});

test(["STG-08a"], "players' changes while live: a player's own emotion isn't saved (the GM's is kept); the GM's changes are", async t => {
  await nameCurrent(t, "Shop");
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); await S.setPuppet(id, { emotion: "sad" }); await S.showStage(); return id`);
  await t.sleep(1800); await settle(t);
  t.check("the GM's emotion (sad) is saved", (await savedOf(t, "Shop")).puppets[hero].emotion === "sad");
  await t.g(`await S.setPuppet(${JSON.stringify(hero)}, { emotion: "happy" }, { byPlayer: true }); return true`);   // what the player's own emotion change does
  await t.sleep(1800); await settle(t);
  t.check("the player's emotion shows on the live stage", (await t.state()).puppets[hero].emotion === "happy");
  t.check("…but the saved stage keeps the GM's (sad)", (await savedOf(t, "Shop")).puppets[hero].emotion === "sad", JSON.stringify((await savedOf(t, "Shop")).puppets[hero]));
  await t.g(`await S.setPuppet(${JSON.stringify(hero)}, { emotion: "mad" }); return true`);
  await t.sleep(1800); await settle(t);
  t.check("a GM change is saved", (await savedOf(t, "Shop")).puppets[hero].emotion === "mad");
});

test(["STG-11", "STG-13a", "STG-13b"], "Copy: as a sub-stage (default) or a new stage; it takes the unsaved changes and switches; the original goes back to saved; placed right after; while live nothing changes for players", async t => {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Town", 1);
  await g(t, `await ST.saveCurrent(); return true`);
  await load(t, "Tavern");
  await t.addPuppets(1, { prefix: "New" });
  await settle(t);
  const id = await g(t, `return await ST.copyStage("Tavern – dark", { asSub: true })`);
  await settle(t);
  t.check("Backstage switched to the copy", (await cur(t)) === "Tavern – dark");
  t.check("the copy holds the unsaved changes", Object.keys((await savedOf(t, "Tavern – dark")).puppets).length === 2);
  t.check("the original went back to its saved version (no rehearsal)", (await g(t, `return ST.stageByName("Tavern").rehearsal`)) === null && Object.keys((await savedOf(t, "Tavern")).puppets).length === 1);
  let n = await names(t);
  t.check("as a sub-stage, right under its mother, numbered 1.1", JSON.stringify(n) === JSON.stringify(["1 Tavern", "  1.1 Tavern – dark", "2 Town"]), JSON.stringify(n));
  await g(t, `await ST.copyStage("Tavern copy", { asSub: false, fromId: ST.stageByName("Tavern").id }); await ST.settled(); return true`);
  n = await names(t);
  t.check("a row's plain copy as a new stage goes right after the original's group, and doesn't switch", JSON.stringify(n) === JSON.stringify(["1 Tavern", "  1.1 Tavern – dark", "2 Tavern copy", "3 Town"]) && (await cur(t)) === "Tavern – dark", JSON.stringify(n));
  await g(t, `await ST.copyStage("Dark 2", { asSub: true }); await ST.settled(); return true`);
  t.check("a copy of a sub-stage as a sub-stage joins the same mother (one level only)", (await g(t, `return ST.stageByName("Dark 2").parent === ST.stageByName("Tavern").id`)) === true);
  // while live
  await goLive(t, "Town");
  const players = await seen(t.pl);
  await g(t, `await ST.copyStage("Town – night", { asSub: true }); await ST.settled(); return true`);
  await t.sleep(1500); await settle(t);
  t.check("live: the copy takes over as the live stage; players see no change", (await cur(t)) === "Town – night" && JSON.stringify(await seen(t.pl)) === JSON.stringify(players));
  await t.addPuppets(1, { prefix: "Night" });
  await t.sleep(1800); await settle(t);
  t.check("…further changes save into the copy, the original stays as it was", Object.keys((await savedOf(t, "Town – night")).puppets).length === 2 && Object.keys((await savedOf(t, "Town")).puppets).length === 1);
});

test(["STG-13a", "STG-13b"], "the running order: new at the end, drag (no ↑ / ↓ buttons); sub-stages move with their mother, reorder within it, promote; a stage is never adopted", async t => {
  await nameCurrent(t, "A");
  await t.addPuppets(1);
  for ( const n of ["B", "C"] ) await makeStage(t, n, 1);
  await load(t, "A");
  await g(t, `await ST.copyStage("A1", { asSub: true }); await ST.copyStage("A2", { asSub: true, fromId: ST.stageByName("A").id }); await ST.settled(); return true`);
  let n = await names(t);
  t.check("new stages at the end; sub-stages under their mother", JSON.stringify(n) === JSON.stringify(["1 A", "  1.1 A2", "  1.2 A1", "2 B", "3 C"]), JSON.stringify(n));
  await g(t, `await ST.dropStage(ST.stageByName("A").id, ST.stageByName("B").id, false); await ST.settled(); return true`);
  n = await names(t);
  t.check("dragging the mother moves its whole group", JSON.stringify(n) === JSON.stringify(["1 B", "2 A", "  2.1 A2", "  2.2 A1", "3 C"]), JSON.stringify(n));
  await g(t, `await ST.dropStage(ST.stageByName("A1").id, ST.stageByName("A2").id, true); await ST.settled(); return true`);
  n = await names(t);
  t.check("dragging reorders sub-stages within their group (they stay sub-stages)", JSON.stringify(n) === JSON.stringify(["1 B", "2 A", "  2.1 A1", "  2.2 A2", "3 C"]), JSON.stringify(n));
  await g(t, `await ST.dropStage(ST.stageByName("C").id, ST.stageByName("A1").id, true); await ST.settled(); return true`);
  t.check("dropping a stage on a sub-stage's row doesn't adopt it (it goes next to the mother)", (await g(t, `return ST.stageByName("C").parent`)) === null);
  await g(t, `await ST.dropStage(ST.stageByName("A2").id, ST.stageByName("B").id, true); await ST.settled(); return true`);
  n = await names(t);
  t.check("dragging a sub-stage out of its group promotes it", (await g(t, `return ST.stageByName("A2").parent`)) === null && n[0] === "1 A2", JSON.stringify(n));
  await g(t, `await ST.promoteStage(ST.stageByName("A1").id); await ST.settled(); return true`);
  n = await names(t);
  const ia = n.findIndex(x => / A$/.test(x)), i1 = n.findIndex(x => / A1$/.test(x));
  t.check("Make a stage puts it right after its mother's group", (await g(t, `return ST.stageByName("A1").parent`)) === null && (i1 === ia + 1), JSON.stringify(n));
  await g(t, `await ST.deleteStages([ST.stageByName("B").id]); await ST.settled(); return true`);
  n = await names(t);
  t.check("deleting closes the gap (numbers stay 1 to n)", n.map(x => x.trim().split(" ")[0]).join(",") === n.map((x, i) => String(i + 1)).join(","), JSON.stringify(n));
});

test(["STG-13", "STG-13a"], "the Stage Manager window: sortable columns, search, drag only while sorted by # with no search, the live mark", async t => {
  await nameCurrent(t, "Alpha");
  await t.addPuppets(1);
  await makeStage(t, "Beta", 1);
  await g(t, `await ST.copyStage("Beta – rain", { asSub: true }); await ST.settled(); return true`);
  await goLive(t, "Alpha");
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr tr[data-id]")`, 6000);
  const rows = () => t.g(`return [...document.querySelectorAll(".pat-stagemgr tbody tr[data-id]")].map(r => ({ name: r.querySelector(".pat-sm-name").textContent.trim(), sub: r.classList.contains("sub"), drag: r.draggable, live: !!r.querySelector(".pat-sm-live .pat-sm-dot") && /live/i.test(r.querySelector(".pat-sm-live")?.textContent ?? ""), from: r.querySelector(".pat-sm-from")?.textContent ?? "" }))`);
  let r = await rows();
  t.check("sorted by #: stages with their sub-stages indented", JSON.stringify(r.map(x => x.name)) === JSON.stringify(["Alpha", "Beta", "Beta – rain"]) && r[2].sub, JSON.stringify(r));
  t.check("rows can be dragged while sorted by #", r.every(x => x.drag));
  t.check("the stage players see carries the live mark", r.find(x => x.name === "Alpha")?.live && !r.find(x => x.name === "Beta")?.live);
  await t.g(`document.querySelector('.pat-stagemgr th[data-sort="name"]').click(); return true`);
  await t.sleep(400);
  r = await rows();
  t.check("sorted by name: no dragging, a hint says how to rearrange; sub-stages keep their indent and say where they're from", !r.some(x => x.drag) && r.find(x => x.name === "Beta – rain")?.sub && /from Beta/.test(r.find(x => x.name === "Beta – rain")?.from) && await t.g(`return !!document.querySelector(".pat-stagemgr .pat-sm-hint")`), JSON.stringify(r));
  await t.g(`document.querySelector('.pat-stagemgr th[data-sort="number"]').click(); const i = document.querySelector(".pat-stagemgr input[name=search]"); i.value = "rain"; i.dispatchEvent(new Event("input", { bubbles: true })); return true`);
  await t.sleep(400);
  r = await rows();
  t.check("search filters the list, and no dragging while searching", r.length === 1 && r[0].name === "Beta – rain" && !r[0].drag, JSON.stringify(r));
});

test(["STG-14"], "rename: offers (one question) to update stage links and rename sub-stages starting with the old name", async t => {
  await nameCurrent(t, "Town");
  await t.addPuppets(1);
  await g(t, `await ST.copyStage("Town – dark", { asSub: true }); await ST.copyStage("Rainy", { asSub: true, fromId: ST.stageByName("Town").id }); await ST.settled(); return true`);
  const jid = await t.g(`const j = await JournalEntry.create({ name: "PAT links", pages: [{ name: "p", type: "text", text: { content: "<p>@Stage[Town]{Go} and @Stage[Town – dark] and @Stage[Townsfolk]</p>" } }] }); return j.id`);
  let asked = null;
  const ok = await g(t, `return await ST.renameStage(ST.stageByName("Town").id, "Market", { confirmFn: async (q) => { window.__asked = q; return true; } })`);
  asked = await t.g(`return window.__asked ?? null`);
  t.check("one question, counting the links and sub-stages", ok && asked?.links === 1 && asked?.subs === 1, JSON.stringify(asked));
  const text = await t.g(`return game.journal.get(${JSON.stringify(jid)}).pages.contents[0].text.content`);
  t.check("the stage links were updated (an unrelated name untouched)", text.includes("@Stage[Market]{Go}") && text.includes("@Stage[Market – dark]") && text.includes("@Stage[Townsfolk]"), text);
  t.check("the sub-stage starting with the old name was renamed; the other kept its name", !!(await byName(t, "Market – dark")) && !!(await byName(t, "Rainy")));
  await g(t, `await ST.renameStage(ST.stageByName("Market").id, "Plaza", { confirmFn: async () => false }); await ST.settled(); return true`);
  const text2 = await t.g(`return game.journal.get(${JSON.stringify(jid)}).pages.contents[0].text.content`);
  t.check("saying no renames only the stage", !!(await byName(t, "Plaza")) && !!(await byName(t, "Market – dark")) && text2.includes("@Stage[Market]"));
  await t.g(`await game.journal.get(${JSON.stringify(jid)}).delete(); return true`);
});

test(["STG-15"], "delete: a mother's 'only' choice promotes its sub-stages in place; the current stage while stopped → a blank automatic stage; while live → what's on stage stays, under an automatic name", async t => {
  await nameCurrent(t, "Keep");
  await t.addPuppets(1);
  await makeStage(t, "Mother", 1);
  await g(t, `await ST.copyStage("Mother – a", { asSub: true }); await ST.copyStage("Mother – b", { asSub: true, fromId: ST.stageByName("Mother").id }); await ST.settled(); return true`);
  await makeStage(t, "Last", 1);
  await g(t, `await ST.deleteStages([ST.stageByName("Mother").id], { mode: "only" }); await ST.settled(); return true`);
  let n = await names(t);
  t.check("'Delete only Mother': its sub-stages became stages, in its place", JSON.stringify(n) === JSON.stringify(["1 Keep", "2 Mother – b", "3 Mother – a", "4 Last"]), JSON.stringify(n));
  await makeStage(t, "M2", 1);
  await g(t, `await ST.copyStage("M2 – x", { asSub: true }); await ST.settled(); await ST.deleteStages([ST.stageByName("M2").id], { mode: "all" }); await ST.settled(); return true`);
  t.check("'Delete all' takes the sub-stages too", !(await byName(t, "M2")) && !(await byName(t, "M2 – x")));
  t.check("…the current stage (deleted while stopped) became a blank stage with an automatic name", /^Untitled/.test(await cur(t)) && !Object.keys((await t.state()).puppets).length, await cur(t));
  await goLive(t, "Last");
  const players = await seen(t.pl);
  await g(t, `await ST.deleteStages([ST.stageByName("Last").id]); await ST.settled(); return true`);
  await t.sleep(800);
  t.check("deleting the live stage: what's on stage stays (players see no change), under a new automatic name", /^Untitled/.test(await cur(t)) && JSON.stringify(await seen(t.pl)) === JSON.stringify(players) && !(await byName(t, "Last")), await cur(t));
});

test(["STG-16", "STG-22", "STG-23"], "Go live and Load by state: Stopped, Live (Load freezes; players keep the old stage), Frozen (Go live unfreezes); the stage that's already current", async t => {
  await nameCurrent(t, "One");
  const [a] = await t.addPuppets(1, { prefix: "One" });
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); return true`);
  await makeStage(t, "Two", 1, "Two");
  await t.g(`const id = Object.keys(St.getState().puppets)[0]; await S.toggleEye(id); return true`);
  await g(t, `await ST.saveCurrent(); return true`);
  await load(t, "One");
  t.check("Stopped + Load: becomes the current backstage; nothing shows", (await cur(t)) === "One" && (await t.state()).stage === "stopped" && !(await seen(t.pl)).length);
  await goLive(t, "One");
  t.check("Stopped + Go live: it goes live", (await t.state()).stage === "showing" && (await seen(t.pl)).length === 1);
  const onPlayer = await seen(t.pl);
  await t.clearNotes(t.gm);
  await load(t, "Two");
  const s = await t.state();
  t.check("Live + Load: the stage freezes and Two is the current backstage; players keep One", s.paused === true && (await cur(t)) === "Two" && JSON.stringify(await seen(t.pl)) === JSON.stringify(onPlayer));
  t.check("…the summary says so", (await notes(t)).some(x => /Two loaded \(frozen; players still see One\)/.test(x)), JSON.stringify(await notes(t)));
  await t.g(`await api.openBackstage(); return true`);
  await t.sleep(800);
  t.check("frozen: the title says what players see", /players see: One/.test(await t.g(`return document.querySelector(".pat-backstage .pat-stagebar")?.textContent ?? ""`)));
  t.check("…and the buttons name the stages: Go live: Two, Return to frozen: One", await t.g(`const b = document.querySelector(".pat-bottom").textContent; const n = a => document.querySelector('.pat-bottom [data-action="' + a + '"] .pat-btn-name')?.textContent; return n("showStage") === "Two" && n("discardChanges") === "One"`));
  await goLive(t, "Two");
  t.check("Frozen + Go live: unfreezes and Two goes live", (await t.state()).paused === false && (await cur(t)) === "Two");
  // the stage that's already current
  await load(t, "Two");
  t.check("Load on the current stage while live changes nothing (no freeze)", (await t.state()).paused === false);
  const played = await g(t, `return ST.stageByName("Two").played`);
  await goLive(t, "Two");
  t.check("Go live on the stage that's already live with no rehearsal does nothing", (await g(t, `return ST.stageByName("Two").played`)) === played);
});

/* ---------- STG-28: peek at a stage from the Stage Manager ---------- */

const peekInfo = t => t.g(`return R.peekInfo()`);                       // t.g already has the renderer as R
/**
 * Tavern live with Tav1; Castle saved with Cas1 (both eyes open); the Stage Manager open at the top left.
 * `ghost`: Castle also gets an unsaved puppet ("Ghost1"), kept as its rehearsal when Backstage moves back to Tavern.
 */
async function peekSetup(t, { ghost = false } = {}) {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1, { prefix: "Tav", eye: true });
  await makeStage(t, "Castle", 1, "Cas");
  await g(t, `const s = St.getState(); for ( const p of Object.values(s.puppets) ) if ( !p.eye ) await S.toggleEye(p.id); await ST.saveCurrent(); await ST.settled(); return true`);
  if ( ghost ) { await t.addPuppets(1, { prefix: "Ghost", eye: true }); await settle(t); await load(t, "Tavern"); }
  await goLive(t, "Tavern");
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr .pat-sm-table")`, 6000);
  await t.g(`const a = [...foundry.applications.instances.values()].find(x => x.element?.classList?.contains("pat-stagemgr")); a?.setPosition({ left: 10, top: 10 }); return true`);
  await t.sleep(400);
  const ids = await t.g(`const s = St.getState(); return Object.values(s.puppets).map(p => p.id)`);
  const castle = await g(t, `return Object.keys(JSON.parse(ST.stageByName("Castle").saved).puppets)`);
  return { tavern: ids.sort(), castle: castle.sort() };
}
const peekBtn = (t, name) => g(t, `const id = ST.stageByName(${JSON.stringify(name)}).id; const b = document.querySelector('.pat-stagemgr tr[data-id="' + id + '"] [data-act="peek"]'); if ( !b ) return null; const r = b.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, disabled: b.disabled, tip: b.dataset.tooltip }`);

test(["STG-05", "STG-13"], "Stage Manager dates read as how long ago ('4 hours ago', '32 days ago'), with the full date and time on hover", async t => {
  const r = await t.g(`const M = await import("/modules/puppet-art-theater/scripts/stage-manager.js"); const now = Date.UTC(2026, 11, 30, 12, 0, 0);
    const H = 3600e3, D = 24 * H; return { now: M.ago(now - 10e3, now), mins: M.ago(now - 12 * 60e3, now), hours: M.ago(now - 4 * H, now), days: M.ago(now - 32 * D, now), year: M.ago(now - 400 * D, now), none: M.ago(null, now) }`);
  t.check("just now · 12 minutes ago · 4 hours ago · 32 days ago (not '1 month ago') · 1 year ago · — for none", r.now === "just now" && r.mins === "12 minutes ago" && r.hours === "4 hours ago" && r.days === "32 days ago" && r.year === "1 year ago" && r.none === "—", JSON.stringify(r));
  await nameCurrent(t, "Tavern");
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr .pat-sm-table")`, 6000);
  const cell = await t.g(`const w = document.querySelector(".pat-stagemgr .pat-sm-when"); return w ? { text: w.textContent.trim(), tip: w.dataset.tooltip } : null`);
  t.check("in the list: 'just now' (or minutes ago), the full date and time on hover", !!cell && /just now|minute/.test(cell.text) && /\d/.test(cell.tip) && cell.tip !== cell.text, JSON.stringify(cell));
});

test(["STG-13", "STG-13b"], "Stage Manager: the row players are seeing has no Go live or Replace (their places kept blank); every icon sits in one column across stage, sub-stage and live rows", async t => {
  await peekSetup(t);
  const cols = () => g(t, `const row = n => document.querySelector('.pat-stagemgr tr[data-id="' + ST.stageByName(n).id + '"]');
    const slots = n => [...row(n).querySelectorAll(".pat-sm-actrow > *")].map(c => ({ act: c.dataset.act ?? "", x: Math.round(c.getBoundingClientRect().x) }));
    return { tavern: slots("Tavern"), castle: slots("Castle"), sub: ST.stageByName("Castle – night") ? slots("Castle – night") : null }`);
  // 1) no sub-stages yet: no Make a stage slot anywhere
  let c = await cols();
  const acts = r => r.map(s => s.act).join(",");
  t.check("Tavern (live): blanks where Go live and Replace would be", acts(c.tavern) === ",load,,rename,copy,copyIn,peek,link,delete", acts(c.tavern));
  t.check("Castle: Go live and Replace are there; no Make a stage slot (no sub-stages)", acts(c.castle) === "live,load,replace,rename,copy,copyIn,peek,link,delete", acts(c.castle));
  const lined = (a, b) => a.length === b.length && a.every((s, i) => Math.abs(s.x - b[i].x) <= 1);
  t.check("every slot lines up between the live row and Castle (Go live, Load, Replace… each in one column)", lined(c.tavern, c.castle), JSON.stringify([c.tavern.map(s => s.x), c.castle.map(s => s.x)]));
  // 2) with a sub-stage: a Make a stage column appears, blank on the stage rows
  await g(t, `await ST.copyStage("Castle – night", { asSub: true, fromId: ST.stageByName("Castle").id }); await ST.settled(); return true`);
  await t.sleep(800);
  c = await cols();
  t.check("(the sub-stage row is listed)", !!c.sub);
  if ( !c.sub ) return;
  t.check("the sub-stage row has Make a stage before Delete", acts(c.sub) === "live,load,replace,rename,copy,copyIn,peek,link,promote,delete", acts(c.sub));
  t.check("…and the stage rows (live and not) get a blank in that place", acts(c.castle) === "live,load,replace,rename,copy,copyIn,peek,link,,delete" && acts(c.tavern) === ",load,,rename,copy,copyIn,peek,link,,delete", acts(c.castle) + " | " + acts(c.tavern));
  t.check("every slot lines up across the stage, sub-stage and live rows (all the ▶ in one column)", lined(c.castle, c.sub) && lined(c.tavern, c.castle), JSON.stringify([c.tavern.map(s => s.x), c.castle.map(s => s.x), c.sub.map(s => s.x)]));
});

test(["STG-28", "PAT-75a"], "peek, click: Castle shows on the GM's screen only for about 5 s, tagged with a countdown, then exactly the live Tavern again; players saw Tavern throughout", async t => {
  const { tavern, castle } = await peekSetup(t);
  t.check("(before: both screens show Tavern)", JSON.stringify(await seen(t.gm)) === JSON.stringify(tavern) && JSON.stringify(await seen(t.pl)) === JSON.stringify(tavern));
  const b = await peekBtn(t, "Castle");
  t.check("Castle's row has the Sneak Peek icon, with a tooltip about click and hold", !!b && !b.disabled && /hold/i.test(b.tip), JSON.stringify(b));
  await t.gm.click(b.cx, b.cy); await t.sleep(800);
  const info = await peekInfo(t);
  t.check("peeking: Castle on the GM's screen, faded (preview)", JSON.stringify(await seen(t.gm)) === JSON.stringify(castle) && (await t.snap()).mode === "preview", JSON.stringify(await seen(t.gm)));
  t.check("…tagged 'SNEAK PEEK: Castle (n)', a timed peek", /SNEAK PEEK: Castle \(\d\)/.test(await t.g(`return document.querySelector(".pat-preview-tag")?.textContent ?? ""`)) && info?.held === false && info.left > 3000, JSON.stringify(info));
  t.check("…players still see Tavern; nothing changed in the saved state", JSON.stringify(await seen(t.pl)) === JSON.stringify(tavern) && (await cur(t)) === "Tavern");
  const cd = await g(t, `const b = document.querySelector('.pat-stagemgr tr[data-id="' + ST.stageByName("Castle").id + '"] [data-act="peek"]'); const a = getComputedStyle(b, "::after");
    return { lit: b.classList.contains("pat-peeking"), timed: b.classList.contains("pat-peek-timed"), ms: b.style.getPropertyValue("--pat-cd-ms"), anim: a.animationName, others: document.querySelectorAll(".pat-stagemgr .pat-peeking").length }`);
  t.check("Castle's icon is lit with a 5 s radial cooldown running (only that icon)", cd.lit && cd.timed && cd.ms === "5000ms" && cd.anim === "pat-cooldown" && cd.others === 1, JSON.stringify(cd));
  await t.sleep(5000);
  t.check("after about 5 s: the peek is over and the GM sees the live Tavern again", !(await peekInfo(t)) && JSON.stringify(await seen(t.gm)) === JSON.stringify(tavern) && (await t.snap()).mode === "live", JSON.stringify(await seen(t.gm)));
  t.check("…and the icon is back to normal (no cooldown)", !(await t.g(`return !!document.querySelector(".pat-stagemgr .pat-peeking, .pat-stagemgr .pat-peek-timed")`)));
});

test(["STG-28"], "peek, hold: Castle shows while the mouse button is held (past 5 s), and goes the moment it's let go", async t => {
  const { tavern, castle } = await peekSetup(t);
  const b = await peekBtn(t, "Castle");
  await t.gm.move(b.cx, b.cy); await t.gm.mouse("mousePressed", b.cx, b.cy);
  await t.sleep(6500);
  t.check("held 6.5 s: still peeking (a held peek)", JSON.stringify(await seen(t.gm)) === JSON.stringify(castle) && (await peekInfo(t))?.held === true, JSON.stringify(await peekInfo(t)));
  t.check("…the icon is lit, with no cooldown (no timer while held)", await t.g(`const b = document.querySelector(".pat-stagemgr .pat-peeking"); return !!b && !b.classList.contains("pat-peek-timed")`));
  await t.gm.mouse("mouseReleased", b.cx, b.cy); await t.sleep(500);
  t.check("let go: back to Tavern at once", !(await peekInfo(t)) && JSON.stringify(await seen(t.gm)) === JSON.stringify(tavern));
});

test(["STG-28", "STG-10"], "peek edges: it shows the rehearsal (unsaved changes); Esc ends it; a second press ends it; peeking another stage switches; the current row's icon is greyed out", async t => {
  const { tavern } = await peekSetup(t, { ghost: true });
  const ghostId = await g(t, `const r = JSON.parse(ST.stageByName("Castle").rehearsal ?? "null"); return r ? Object.values(r.puppets).find(p => p.autoLabel === "Ghost1")?.id ?? Object.keys(r.puppets).find(k => r.puppets[k].autoLabel === "Ghost1") ?? null : null`);
  t.check("(Castle has a rehearsal with the unsaved Ghost1)", !!ghostId, String(ghostId));
  let b = await peekBtn(t, "Castle");
  await t.gm.click(b.cx, b.cy); await t.sleep(800);
  t.check("the peek shows the rehearsal: Ghost1 is there", (await seen(t.gm)).includes(ghostId), JSON.stringify(await seen(t.gm)));
  await t.gm.key("Escape"); await t.sleep(400);
  t.check("Esc ends it at once", !(await peekInfo(t)) && JSON.stringify(await seen(t.gm)) === JSON.stringify(tavern));
  b = await peekBtn(t, "Castle");
  await t.gm.click(b.cx, b.cy); await t.sleep(600);
  await t.gm.click(b.cx, b.cy); await t.sleep(400);
  t.check("a second press of its icon ends it, and the icon is back to normal at once", !(await peekInfo(t)) && !(await t.g(`return !!document.querySelector(".pat-stagemgr .pat-peeking")`)));
  await makeStage(t, "Forest", 1, "For");
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await goLive(t, "Tavern"); await t.sleep(400);
  b = await peekBtn(t, "Castle");
  await t.gm.click(b.cx, b.cy); await t.sleep(600);
  const f = await peekBtn(t, "Forest");
  await t.gm.click(f.cx, f.cy); await t.sleep(600);
  t.check("peeking Forest while peeking Castle: switches to Forest", (await peekInfo(t))?.name === "Forest", JSON.stringify(await peekInfo(t)));
  t.check("…the cooldown moves to Forest's icon (Castle's goes back to normal)", (await g(t, `const lit = [...document.querySelectorAll(".pat-stagemgr .pat-peeking")].map(b => b.closest("tr").dataset.id); return lit.length === 1 && lit[0] === ST.stageByName("Forest").id`)) === true);
  await t.g(`R.endPeek(); return true`);
  const curBtn = await peekBtn(t, "Tavern");
  t.check("the current stage's row: the icon is greyed out, its tooltip says why", curBtn?.disabled && /current/i.test(curBtn.tip), JSON.stringify(curBtn));
});

test(["STG-28", "STG-16"], "peek meets going live: if what players see changes during a peek, it ends at once and the new stage shows", async t => {
  await peekSetup(t);
  const b = await peekBtn(t, "Castle");
  await t.gm.click(b.cx, b.cy); await t.sleep(600);
  t.check("(peeking)", !!(await peekInfo(t)));
  await goLive(t, "Castle");
  t.check("Castle went live: the peek ended and the live Castle shows (not faded)", !(await peekInfo(t)) && (await t.snap()).mode === "live" && (await cur(t)) === "Castle", JSON.stringify(await peekInfo(t)));
});

test(["STG-16a"], "Return to frozen: another stage's unsaved changes stay as its rehearsal; changes to the stage players see are thrown away", async t => {
  await nameCurrent(t, "Tavern");
  await t.addPuppets(1, { prefix: "Tav" });
  await makeStage(t, "Castle", 1, "Cas");
  await g(t, `await ST.saveCurrent(); return true`);
  await goLive(t, "Tavern");
  await load(t, "Castle");
  await t.addPuppets(1, { prefix: "Guard" });
  await settle(t);
  await g(t, `await ST.backToLive(); await ST.settled(); return true`);
  t.check("Return to frozen: Backstage is on Tavern, not frozen", (await cur(t)) === "Tavern" && (await t.state()).paused === false);
  t.check("Castle kept the unsaved guard as its rehearsal", (await g(t, `const r = ST.stageByName("Castle").rehearsal; return !!r && Object.values(JSON.parse(r).puppets).some(p => p.autoLabel === "Guard1")`)) === true);
  // changes to the live stage while frozen are thrown away
  await t.g(`await S.pauseStage(); await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Temp" }); return true`);
  await g(t, `await ST.backToLive(); await ST.settled(); return true`);
  t.check("changes made to Tavern while frozen are gone", !Object.values((await t.state()).puppets).some(p => p.autoLabel === "Temp") && !(await g(t, `return ST.stageByName("Tavern").rehearsal`)));
});

test(["STG-16b"], "Remove while live branches: the saved stage stays; the stage continues as '<name> – removed (1)' (a sub-stage); Remove all's empty branch is kept (no automatic cleanup); nothing branches while stopped", async t => {
  await nameCurrent(t, "Town");
  await t.addPuppets(2);
  await t.g(`await S.addBackdrop("pat-test-art/bd-wide.png", { show: true }); return true`);
  await goLive(t, "Town");
  await t.clearNotes(t.gm);
  await t.g(`await S.clearPuppets(); return true`);
  await t.sleep(1800); await settle(t);
  t.check("the question said the saved stage stays and named the branch", (await t.confirms()).length === 1);
  t.check("the stage continues as 'Town – removed (1)', a sub-stage of Town", (await cur(t)) === "Town – removed (1)" && (await g(t, `return ST.currentStage().parent === ST.stageByName("Town").id`)) === true, await cur(t));
  t.check("Town is exactly as saved (its puppets are still there)", Object.keys((await savedOf(t, "Town")).puppets).length === 2);
  t.check("the branch saved the removal (live is the new baseline)", Object.keys((await savedOf(t, "Town – removed (1)")).puppets).length === 0);
  await t.g(`await S.clearSpotlights(); await S.clearEmotions(); return true`);
  t.check("Remove emotions / spotlights don't branch", (await cur(t)) === "Town – removed (1)");
  await goLive(t, "Town – removed (1)");
  await t.g(`await S.clearAll(); return true`);
  await t.sleep(800); await settle(t);
  t.check("Remove all branches again (a sibling '– removed (2)', not nested) and stops the stage", (await cur(t)) === "Town – removed (2)" && (await t.state()).stage === "stopped" && (await g(t, `return ST.currentStage().parent === ST.stageByName("Town").id`)) === true, await cur(t));
  await load(t, "Town");
  t.check("leaving the empty branch keeps it (the broom removes empty stages)", !!(await byName(t, "Town – removed (2)")));
  await t.g(`await S.clearPuppets(); return true`);
  await settle(t);
  t.check("while stopped a Remove is just a rehearsal: no branch, Town shows changes", (await cur(t)) === "Town" && (await dirty(t)));
});

test(["STG-18", "STG-19", "STG-20", "STG-22"], "matching characters: the same actor keeps its puppet (moves); emotions: new one plays; none → NPC switched off (or shown, by the setting), a player's character keeps showing", async t => {
  await t.set("activateOnFirst", false);
  await nameCurrent(t, "First");
  const ids = await t.g(`const npc = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); const hero = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); const other = await S.addPuppet(api.sourceFromToken(tokOf("NPC B")));
    for ( const id of [npc, hero, other] ) await S.toggleEye(id);
    await S.setPuppet(npc, { emotion: "happy" }); await S.setPuppet(hero, { emotion: "sad" }); await S.setPuppet(other, { emotion: "love" }); return { npc, hero, other }`);
  await g(t, `await ST.saveCurrent(); return true`);
  // Second: the same NPC A and Hero (no emotions), NPC B with a new emotion, in other spots; plus NPC C
  await g(t, `await ST.copyStage("Second", { asSub: false }); await ST.settled(); return true`);
  await t.g(`const s = St.getState(); for ( const id of Object.keys(s.puppets) ) await S.setPuppet(id, { emotion: "" });
    await S.setPuppet(${JSON.stringify(ids.other)}, { emotion: "shock" });
    await S.movePuppet(${JSON.stringify(ids.npc)}, 3, 0); const c = await S.addPuppet(api.sourceFromToken(tokOf("NPC C"))); await S.toggleEye(c); return true`);
  await g(t, `await ST.saveCurrent(); return true`);
  await goLive(t, "First");
  await t.sleep(3000);
  await t.clearNotes(t.gm);
  await goLive(t, "Second");
  const s = await t.state();
  t.check("matched characters kept their puppets (the same ids)", !!s.puppets[ids.npc] && !!s.puppets[ids.hero] && !!s.puppets[ids.other]);
  t.check("NPC A moved to its new spot", s.spots[3].includes(ids.npc));
  t.check("the NPC with no emotion in the new stage: its emotion kept but switched off (default setting)", s.puppets[ids.npc].emotion === "happy" && s.puppets[ids.npc].emotionOff === true, JSON.stringify(s.puppets[ids.npc]));
  t.check("the player's character keeps showing its emotion", s.puppets[ids.hero].emotion === "sad" && !s.puppets[ids.hero].emotionOff, JSON.stringify(s.puppets[ids.hero]));
  t.check("a new emotion in the new stage plays (NPC B: shock)", s.puppets[ids.other].emotion === "shock" && s.puppets[ids.other].played === false);
  t.check("the summary counts moved / entered / switched off", (await notes(t)).some(x => /Second live/.test(x) && /moved/.test(x) && /entered/.test(x) && /switched off/.test(x)), JSON.stringify(await notes(t)));
  // the other setting
  await t.set("npcEmotionCarry", "continue");
  await goLive(t, "First");
  await t.sleep(2500);
  await goLive(t, "Second");
  const s2 = await t.state();
  t.check("'Continue showing the emotion': the NPC's emotion keeps showing", s2.puppets[ids.npc].emotion === "happy" && !s2.puppets[ids.npc].emotionOff, JSON.stringify(s2.puppets[ids.npc]));
});

test(["STG-21"], "missing things: a picture that no longer exists leaves its puppet out, with a warning", async t => {
  await nameCurrent(t, "Broken");
  await t.addPuppets(1);
  await t.g(`await S.addPuppet({ img: "pat-test-art/no-such-picture.png", label: "Ghost" }); return true`);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Other", 1);
  await t.clearNotes(t.gm);
  await load(t, "Broken");
  t.check("the puppet with the missing picture was left out", !Object.values((await t.state()).puppets).some(p => p.autoLabel === "Ghost") && Object.keys((await t.state()).puppets).length === 1);
  t.check("…and a warning lists it", (await notes(t)).some(x => /Ghost/.test(x)), JSON.stringify(await notes(t)));
});

test(["STG-07b"], "Next stage: goes live with the next stage, skipping sub-stages; loads it while frozen; greyed at the end", async t => {
  await nameCurrent(t, "Castle");
  await t.addPuppets(1);
  await g(t, `await ST.copyStage("Castle – removed (1)", { asSub: true, fromId: ST.currentStage().id }); await ST.settled(); return true`);
  await makeStage(t, "Town", 1);
  await makeStage(t, "End", 1);
  await load(t, "Castle");
  await t.g(`await api.openBackstage(); return true`);
  await t.sleep(800);
  const label = await t.g(`return document.querySelector('.pat-bottom [data-action="nextStage"]').textContent.replace(/\\s+/g, " ").trim()`);
  t.check("on Castle (with a sub-stage) it reads 'Next ▶: Town'", /^\s*Next\b(?! stage).*Town/.test(label), label);
  await t.g(`document.querySelector('.pat-bottom [data-action="nextStage"]').click(); return true`);
  await t.sleep(2200); await settle(t);
  t.check("stopped: Next stage goes live with Town", (await cur(t)) === "Town" && (await t.state()).stage === "showing");
  await t.g(`await S.pauseStage(); return true`);
  await g(t, `await ST.goNext(); await ST.settled(); return true`);
  t.check("frozen: Next stage loads End (players keep Town)", (await cur(t)) === "End" && (await t.state()).paused === true);
  await t.sleep(500);
  t.check("at the end of the order it's greyed out", await t.g(`return document.querySelector('.pat-bottom [data-action="nextStage"]').disabled`));
});

test(["STG-07c", "STG-07b"], "Back: right before Next; goes live with the stage before, skipping sub-stages (from a sub-stage: the stage before its mother); loads it while frozen; greyed at the start", async t => {
  await nameCurrent(t, "First");
  await t.addPuppets(1);
  await makeStage(t, "Castle", 1);
  await g(t, `await ST.copyStage("Castle – removed (1)", { asSub: true, fromId: ST.currentStage().id }); await ST.settled(); return true`);
  await makeStage(t, "Town", 1);
  await load(t, "Town");
  await t.g(`await api.openBackstage(); return true`);
  await t.sleep(800);
  const bar = await t.g(`const kids = [...document.querySelector(".pat-bottom").children]; const b = document.querySelector('.pat-bottom [data-action="prevStage"]'), n = document.querySelector('.pat-bottom [data-action="nextStage"]');
    return { label: b?.textContent.replace(/\\s+/g, " ").trim(), beforeNext: kids.indexOf(b) === kids.indexOf(n) - 1, icon: !!b?.querySelector(".fa-backward-step") }`);
  t.check("on Town it reads 'Back' with 'Castle' (the sub-stage is skipped), right before Next", /^Back.*Castle/.test(bar.label) && !/removed/.test(bar.label) && bar.beforeNext && bar.icon, JSON.stringify(bar));
  await t.g(`document.querySelector('.pat-bottom [data-action="prevStage"]').click(); return true`);
  await t.sleep(2200); await settle(t);
  t.check("stopped: Back goes live with Castle", (await cur(t)) === "Castle" && (await t.state()).stage === "showing");
  await load(t, "Castle – removed (1)");
  t.check("from the sub-stage, Back points at First (the stage before its mother)", await g(t, `return ST.prevStage()?.name === "First"`));
  t.check("(loading the sub-stage while Castle is live froze the stage)", (await t.state()).paused === true);
  await g(t, `await ST.goBack(); await ST.settled(); return true`);
  t.check("frozen: Back loads First (players keep what they see)", (await cur(t)) === "First" && (await t.state()).paused === true);
  await t.sleep(500);
  const first = await t.g(`const b = document.querySelector('.pat-bottom [data-action="prevStage"]'); return { disabled: b.disabled, tip: b.dataset.tooltip }`);
  t.check("at the start of the order it's greyed out, saying so", first.disabled && /Start of the running order/.test(first.tip), JSON.stringify(first));
});

test(["STG-17", "STG-24"], "the journal widget: ▶ ⇩ label for the GM; ▶ and the label go live, ⇩ loads, Shift+click loads; a missing stage shows ⚠; players see nothing", async t => {
  await nameCurrent(t, "Shrine");
  const [a] = await t.addPuppets(1);
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); return true`);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Road", 1);
  const html = "<p>@Stage[Shrine]{To the shrine} then @Stage[Road] and @Stage[Nowhere]</p>";
  const jid = await t.g(`const j = await JournalEntry.create({ name: "PAT widget", ownership: { default: 2 }, pages: [{ name: "p", type: "text", text: { content: ${JSON.stringify(html)} } }] }); return j.id`);
  const render = page => page.ev(`const el = document.createElement("div"); el.innerHTML = await foundry.applications.ux.TextEditor.implementation.enrichHTML(${JSON.stringify(html)}); document.body.append(el); el.id = "pat-widget-test"; return [...el.querySelectorAll(".pat-stage-link")].map(s => ({ stage: s.dataset.stage, missing: s.classList.contains("missing"), acts: [...s.querySelectorAll(".pat-stage-act")].map(a => a.dataset.act), text: s.textContent.trim() }))`);
  const w = await render(t.gm);
  t.check("the GM gets a widget per link: ▶ (live), ⇩ (load) and the label", w.length === 3 && JSON.stringify(w[0].acts) === JSON.stringify(["live", "load", "live"]) && w[0].text === "To the shrine", JSON.stringify(w));
  t.check("without a label it shows the stage's name", w[1].text === "Road");
  t.check("a stage that doesn't exist: red, with ⚠ and no buttons", w[2].missing && !w[2].acts.length);
  const pw = await render(t.pl);
  t.check("the player sees nothing of them", pw.length === 0, JSON.stringify(pw));
  await t.g(`document.querySelector('#pat-widget-test .pat-stage-link[data-stage="Shrine"] [data-act="load"]').click(); return true`);
  await t.sleep(1200); await settle(t);
  t.check("⇩ loads it (stopped: nothing shows)", (await cur(t)) === "Shrine" && (await t.state()).stage === "stopped");
  await load(t, "Road");
  await t.g(`document.querySelector('#pat-widget-test .pat-stage-link[data-stage="Shrine"] .pat-stage-label').dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })); return true`);
  await t.sleep(1200); await settle(t);
  t.check("Shift+click on the label loads", (await cur(t)) === "Shrine" && (await t.state()).stage === "stopped");
  await load(t, "Road");
  await t.g(`document.querySelector('#pat-widget-test .pat-stage-link[data-stage="Shrine"] .pat-stage-label').click(); return true`);
  await t.sleep(2000); await settle(t);
  t.check("clicking the label goes live", (await cur(t)) === "Shrine" && (await t.state()).stage === "showing");
  await t.g(`document.getElementById("pat-widget-test")?.remove(); await game.journal.get(${JSON.stringify(jid)}).delete(); return true`);
  await t.p(`document.getElementById("pat-widget-test")?.remove(); return true`);
});

/* STG-27: copy a stage's puppets into the current stage */
/** Lay out the current backstage: six spots, each a list of [label, { eye, emotion }] (bottom of the queue first). */
const lay = (t, spots) => t.g(`const L = ${JSON.stringify(spots)}; await St.commit(n => {
  n.puppets = {}; n.spots = [[], [], [], [], [], []];
  L.forEach((q, i) => q.forEach(([label, o = {}]) => { const id = foundry.utils.randomID();
    n.puppets[id] = { id, img: "icons/svg/mystery-man.svg", actorUuid: null, tokenUuid: null, autoLabel: label, label: null, hideLabel: false, mirror: false,
      eye: !!o.eye, emotion: o.emotion ?? "", emotionOff: false, played: false, spotlight: false, halfBody: true, faceFeatures: true };
    n.spots[i].push(id); })); }); return true`);
/** The current backstage as labels per spot, e.g. [["Hana"], [], ...]; and each puppet's eye and emotion by label. */
const layout = t => t.g(`const s = St.getState(); return s.spots.map(q => q.map(id => s.puppets[id].label ?? s.puppets[id].autoLabel))`);
const who = t => t.g(`const s = St.getState(); const o = {}; for ( const p of Object.values(s.puppets) ) o[p.label ?? p.autoLabel] = { eye: !!p.eye, emotion: p.emotion }; return o`);
const copyIn = (t, name) => g(t, `const r = await ST.copyPuppetsFrom(ST.stageByName(${JSON.stringify(name)}).id); await ST.settled(); return r`);

test(["STG-27"], "copy puppets in: duplicates keep their place and emotion (filled only if none); inactive removed from the top; overflow to the nearest spot (left first); new ones arrive with eyes closed", async t => {
  await makeStage(t, "Src");
  await lay(t, [[["Hana", { emotion: "sad", eye: true }]], [["Kenji", { emotion: "happy", eye: true }]], [["C", { emotion: "smug", eye: true }], ["D"], ["E"]], [], [["Rin", { emotion: "sad", eye: true }]], []]);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Dst");
  await lay(t, [[["Hana", { eye: true }]], [], [["A", { eye: true }], ["B", { eye: true }], ["X"], ["Y"]], [], [], [["Rin", { emotion: "happy", eye: true }]]]);
  await t.g(`window.__notes = []; return true`);
  const r = await copyIn(t, "Src");
  const L = await layout(t), W = await who(t);
  t.check("still on Dst (copying doesn't switch stages)", (await cur(t)) === "Dst");
  t.check("spot 3: the inactive ones went from the top (Y, then X); C and D took their places", JSON.stringify(L[2]) === JSON.stringify(["A", "B", "C", "D"]), JSON.stringify(L));
  t.check("E didn't fit in spot 3 and went to the nearest spot with room, the left one first (spot 2, beside Kenji)", JSON.stringify(L[1]) === JSON.stringify(["Kenji", "E"]), JSON.stringify(L));
  t.check("Hana (already here, no emotion) stays in spot 1 and takes the copied emotion (Sad)", JSON.stringify(L[0]) === JSON.stringify(["Hana"]) && W.Hana.emotion === "sad" && W.Hana.eye === true, JSON.stringify(W.Hana));
  t.check("Rin (already here, Happy) stays in spot 6 and keeps Happy; nothing lands in spot 5", JSON.stringify(L[5]) === JSON.stringify(["Rin"]) && W.Rin.emotion === "happy" && !L[4].length, JSON.stringify({ L, rin: W.Rin }));
  t.check("new puppets arrive with their eye closed, with their saved emotion", !W.Kenji.eye && !W.C.eye && W.Kenji.emotion === "happy" && W.C.emotion === "smug", JSON.stringify(W));
  t.check("no duplicates: one Hana, one Rin; X and Y are gone", Object.keys(W).length === 8 && !W.X && !W.Y, Object.keys(W).join(","));
  t.check("the result counts", r && r.copied === 4 && r.kept === 2 && r.filled === 1 && r.removed.length === 2 && r.overflow.length === 1 && !r.skipped.length, JSON.stringify(r));
  const n = (await notes(t)).join(" | ");
  t.check("one notice says what happened", /Copied 4 puppet\(s\) from Src/.test(n) && /2 already here/.test(n) && /2 inactive removed/.test(n) && /E went to spot 2 \(spot 3 was full\)/.test(n), n);
  t.check("while Stopped it's a rehearsal of Dst (Revert to saved can undo it)", (await dirty(t)) === true);
});

test(["STG-27"], "copy puppets in while Live: asks before removing inactive puppets (no = nothing changes); players see no change; it doesn't branch", async t => {
  await makeStage(t, "Src2");
  await lay(t, [[], [], [["C"]], [], [], []]);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Live2");
  await lay(t, [[], [], [["A", { eye: true }], ["B", { eye: true }], ["X"], ["Y"]], [], [], []]);
  await goLive(t, "Live2");
  const before = await seen(t.pl);
  await t.g(`window.__confirms = []; window.__confirmAnswer = false; return true`);
  await copyIn(t, "Src2");
  t.check("it asks first, because inactive puppets must go", (await t.g(`return window.__confirms`)).some(x => /Copy puppets/.test(x)), JSON.stringify(await t.g(`return window.__confirms`)));
  t.check("answering no changes nothing", JSON.stringify((await layout(t))[2]) === JSON.stringify(["A", "B", "X", "Y"]));
  await t.g(`window.__confirmAnswer = true; return true`);
  await copyIn(t, "Src2");
  await t.sleep(1500); await settle(t);
  t.check("answering yes: Y (the top inactive) goes, C comes in", JSON.stringify((await layout(t))[2]) === JSON.stringify(["A", "B", "X", "C"]), JSON.stringify(await layout(t)));
  t.check("players see no change (only eye-closed puppets were removed and added)", JSON.stringify(await seen(t.pl)) === JSON.stringify(before));
  t.check("no branch: still on Live2, and it's saved (live is the new baseline)", (await cur(t)) === "Live2" && !(await names(t)).some(x => /removed/.test(x)) && Object.keys((await savedOf(t, "Live2")).puppets).length === 4);
  await t.g(`window.__confirmAnswer = true; return true`);
});

test(["STG-27"], "copy puppets in: every spot full → skipped and named; the icon is greyed out on the current stage's own row", async t => {
  await makeStage(t, "Src3");
  await lay(t, [[], [], [["Late"]], [], [], []]);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Full");
  await lay(t, Array.from({ length: 6 }, (_, i) => Array.from({ length: 4 }, (_, j) => [`F${i}${j}`, { eye: true }])));
  await t.g(`window.__notes = []; return true`);
  const r = await copyIn(t, "Src3");
  t.check("nothing is removed (all active) and Late is skipped", r && r.copied === 0 && r.skipped.length === 1 && !r.removed.length && !(await who(t)).Late, JSON.stringify(r));
  t.check("…and the notice names it", (await notes(t)).some(x => /Late didn't fit/.test(x)), (await notes(t)).join(" | "));
  await t.g(`await api.stages.openManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr tbody tr[data-id]")`, 8000);
  const icons = await t.g(`return [...document.querySelectorAll(".pat-stagemgr tbody tr[data-id]")].map(r => ({ cur: r.classList.contains("current"), off: !!r.querySelector('[data-act="copyIn"]')?.disabled, has: !!r.querySelector('[data-act="copyIn"]') }))`);
  t.check("every row has the copy-puppets icon; only the current stage's is greyed out", icons.every(x => x.has) && icons.every(x => x.off === x.cur) && icons.some(x => x.cur), JSON.stringify(icons));
});

test(["STG-07", "PAT-71", "PAT-70"], "title bar: a slightly shaky click (3 px of movement) on the stage name or any stage icon still clicks it and doesn't move Backstage; dragging the empty part of the bar still moves it", async t => {
  await t.set("activateOnFirst", false);
  await t.g(`await api.openBackstage(); foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 40, top: 30 }); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-stagebar [data-action=stageList]")`, 8000);
  await t.sleep(600);
  const pos = () => t.g(`const p = foundry.applications.instances.get(MOD + "-backstage").position; return { left: p.left, top: p.top }`);
  const home = await pos();
  /** Press on a title-bar control, wobble 3 px, release; true if Backstage stayed where it was. */
  const shaky = async sel => {
    const at = await t.g(`const e = document.querySelector(".pat-backstage .pat-stagebar " + ${JSON.stringify(sel)}); if ( !e ) return null; const r = e.getBoundingClientRect(); return { x: r.x + Math.min(r.width / 2, 30), y: r.y + r.height / 2 }`);
    if ( !at ) return false;
    await t.gm.mouse("mouseMoved", at.x, at.y);
    await t.gm.mouse("mousePressed", at.x, at.y);
    await t.gm.mouse("mouseMoved", at.x + 2, at.y + 1); await t.sleep(50);
    await t.gm.mouse("mouseMoved", at.x + 3, at.y + 2); await t.sleep(50);
    await t.gm.mouse("mouseReleased", at.x + 3, at.y + 2);
    await t.sleep(1200);
    const p = await pos();
    return p.left === home.left && p.top === home.top;
  };
  const dirty = () => g(t, `return ST.hasRehearsal(St.getState())`);
  const dialogs = () => t.g(`return [...foundry.applications.instances.values()].filter(a => a.rendered && a.constructor.name === "DialogV2").length`);
  const closeDialogs = () => t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.rendered && a.constructor.name === "DialogV2" ) await a.close(); return true`);
  // Save (needs changes)
  await t.addPuppets(1); await t.sleep(800);
  t.check("(a change: Save is on)", await dirty());
  let still = await shaky("[data-action=stageSave]");
  t.check("Save: clicked (no changes left) and Backstage didn't move", !(await dirty()) && still);
  // Revert (needs changes): a second puppet, with its own name (the same picture and name again is a duplicate, PAT-34)
  await t.addPuppets(1, { prefix: "Second" }); await t.sleep(800);
  const n = await until(t, async () => Object.keys((await t.state()).puppets).length, v => v >= 2, 6000, 200);   // the new puppet has arrived (the test browser is slow)
  still = await shaky("[data-action=stageRevert]");
  await until(t, dirty, d => !d, 6000, 300);                          // the test browser applies it slowly
  const rv = { clean: !(await dirty()), puppets: Object.keys((await t.state()).puppets).length, before: n, still };
  t.check("Revert: clicked (back to the saved stage) and Backstage didn't move", rv.clean && (rv.puppets === n - 1) && still, JSON.stringify(rv));
  // the stage name (Rename) and Copy open their dialogs
  let d0 = await dialogs();
  still = await shaky(".pat-stagebar-name");
  t.check("the stage name: clicked (the Rename dialog opened) and Backstage didn't move", (await dialogs()) === d0 + 1 && still);
  await closeDialogs(); await t.sleep(500);
  d0 = await dialogs();
  still = await shaky("[data-action=stageCopy]");
  t.check("Copy: clicked (its dialog opened) and Backstage didn't move", (await dialogs()) === d0 + 1 && still);
  await closeDialogs(); await t.sleep(500);
  // New stage
  const before = await cur(t);
  still = await shaky("[data-action=stageNew]");
  t.check("New stage: clicked (a new current stage) and Backstage didn't move", (await cur(t)) !== before && still, `${before} → ${await cur(t)}`);
  // Stages
  still = await shaky("[data-action=stageList]");
  t.check("Stages: clicked (the Stage Manager opened) and Backstage didn't move", await t.g(`return !!document.querySelector(".pat-stagemgr .pat-sm-table")`) && still);
  await t.g(`[...foundry.applications.instances.values()].find(a => a.element?.classList?.contains("pat-stagemgr"))?.close(); return true`); await t.sleep(600);
  // the empty part of the title bar (between the icons and the pill) still drags the window
  const gap = await t.g(`const h = document.querySelector("#puppet-art-theater-backstage > .window-header"); const a = h.querySelector(".pat-stagebar").getBoundingClientRect(), b = h.querySelector(".pat-pill").getBoundingClientRect(); return { x: (a.right + b.left) / 2, y: (b.top + b.bottom) / 2 }`);
  await t.gm.mouse("mouseMoved", gap.x, gap.y);
  await t.gm.mouse("mousePressed", gap.x, gap.y);
  for ( let i = 1; i <= 6; i++ ) { await t.gm.mouse("mouseMoved", gap.x + i * 5, gap.y + i * 3); await t.sleep(40); }
  await t.gm.mouse("mouseReleased", gap.x + 30, gap.y + 18);
  await t.sleep(600);
  const moved = await pos();
  t.check("dragging the empty part of the title bar moves Backstage", (moved.left - home.left) >= 20 && (moved.top - home.top) >= 10, JSON.stringify([home, moved]));
});

test(["STG-29", "STG-07", "STG-13", "STG-17"], "copy a stage link: the link icon on every Stage Manager row and in Backstage's title bar copies @Stage[name] at once, with no dialog (Shift+click the same)", async t => {
  await nameCurrent(t, "Castle gate");
  await makeStage(t, "The tavern", 1);
  // the clipboard is recorded (the test browser has no real clipboard permission)
  await t.g(`window.__clip = []; game.clipboard.copyPlainText = async text => { window.__clip.push(text); }; return true`);
  const clip = () => t.g(`return window.__clip.at(-1) ?? null`);
  const clips = () => t.g(`return window.__clip.length`);
  const at = sel => t.g(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find(x => x.getBoundingClientRect().width > 0); if ( !e ) return null; const b = e.getBoundingClientRect(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
  const press = async (sel, extra = {}) => { const r = await at(sel); if ( !r ) return false; await t.gm.click(r.cx, r.cy, extra); await t.sleep(800); return true; };
  const dialog = () => t.g(`return [...foundry.applications.instances.values()].some(a => a.rendered && a.constructor.name === "DialogV2")`);

  await t.g(`await api.stages.openManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr tr[data-id]")`, 8000);
  const counts = await t.g(`const rows = document.querySelectorAll(".pat-stagemgr tr[data-id]"); return { rows: rows.length, links: document.querySelectorAll(".pat-stagemgr tr[data-id] [data-act=link]").length }`);
  t.check("every row has the link icon (the live and current rows too)", counts.rows >= 2 && counts.links === counts.rows, JSON.stringify(counts));
  const row = `.pat-stagemgr tr[data-id="${await byName(t, "Castle gate")}"] [data-act=link]`;
  const tip = await t.g(`return document.querySelector(${JSON.stringify(row)})?.dataset.tooltip ?? ""`);
  t.check("its tooltip no longer mentions Shift+click", tip === "Copy a link to this stage for a journal page", tip);

  await t.clearNotes(t.gm);
  const n0 = await clips();
  await press(row);
  t.check("click: @Stage[Castle gate] is copied at once", (await clips()) === n0 + 1 && (await clip()) === "@Stage[Castle gate]", String(await clip()));
  t.check("…with no dialog", !(await dialog()));
  t.check("…and a notice says what was copied", (await notes(t)).some(n => /Copied: @Stage\[Castle gate\]/.test(n)), JSON.stringify(await notes(t)));
  await press(row, { modifiers: 8 });
  t.check("Shift+click does the same", (await clips()) === n0 + 2 && (await clip()) === "@Stage[Castle gate]" && !(await dialog()), String(await clip()));
  await t.g(`await foundry.applications.instances.get(MOD + "-stage-manager")?.close(); return true`); await t.sleep(500);

  // Backstage's title bar: the current stage (The tavern)
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage [data-action=stageLink]")`, 8000);
  await press(".pat-backstage [data-action=stageLink]");
  t.check("the title bar's link icon: @Stage[The tavern] at once, no dialog", (await clip()) === "@Stage[The tavern]" && !(await dialog()), String(await clip()));
  t.check("copying changed nothing: still on The tavern", (await cur(t)) === "The tavern");
});

test(["STG-29", "STG-17"], "a stage link with its own button text typed in the journal (@Stage[name]{text}) still works: the button reads the text and goes live with the stage", async t => {
  await nameCurrent(t, "Castle gate");
  await makeStage(t, "The tavern", 1);
  const html = await t.g(`const e = await foundry.applications.ux.TextEditor.implementation.enrichHTML("<p>@Stage[Castle gate]{Enter the castle}</p>"); return e`);
  t.check("the button's label reads 'Enter the castle', and the link points at Castle gate (found, not marked missing)", /class="pat-stage-act pat-stage-label"[^>]*>Enter the castle</.test(html) && /data-stage="Castle gate"/.test(html) && !/missing/.test(html), html.slice(0, 500));
});

/* ---------- Backdrop links (STG-30) and backdrop names (PAT-71m) ---------- */

/** A journal "STG-30 links" with these paragraphs, open; waits for its links to draw. */
async function linkJournal(t, lines) {
  await t.g(`const old = game.journal.getName("STG-30 links"); if ( old ) await old.delete();
    const j = await JournalEntry.create({ name: "STG-30 links", pages: [{ name: "Links", type: "text", text: { content: ${JSON.stringify(lines.map(l => `<p>${l}</p>`).join(""))} } }] });
    await j.sheet.render(true); j.sheet.bringToFront?.(); return true`);
  await t.waitFor(t.gm, `document.querySelectorAll(".pat-stage-link").length >= ${lines.length}`, 8000);
  await t.sleep(300);
}
const dropJournal = t => t.g(`for ( const j of game.journal.filter(j => j.name === "STG-30 links") ) await j.delete(); return true`);
const clickLink = async (t, i, act = "live", extra = {}) => {
  const r = await t.g(`const e = document.querySelectorAll(".pat-stage-link")[${i}]?.querySelector('.pat-stage-act[data-act="${act}"]'); if ( !e ) return null; const b = e.getBoundingClientRect(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
  if ( r ) await t.gm.click(r.cx, r.cy, extra);
  await t.sleep(1800); await settle(t);
  return !!r;
};
/** Forest, saved with two backdrops (skull.svg active, mystery-man.svg), then Cave made current. */
async function forestAndCave(t) {
  await nameCurrent(t, "Forest");
  await t.g(`await S.addBackdrop("icons/svg/skull.svg", { show: true }); await S.addBackdrop("icons/svg/mystery-man.svg"); return true`);
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  await makeStage(t, "Cave", 1);
}
const bdId = (t, name) => t.g(`return S.backdropIdByName(St.getState(), ${JSON.stringify(name)})`);

test(["PAT-71m"], "backdrop names: the file name, unique in the stage (ignoring case), a clash numbered 'night (2).jpg'; link-breaking characters swapped out; 'default' kept for the default backdrop; a new backdrop keeps its name", async t => {
  const names = await t.g(`const m = S.backdropNames({ backdrops: [
      { id: "a", img: "x/night.jpg" }, { id: "b", img: "y/night.jpg" }, { id: "c", img: "z/Night.JPG" }, { id: "d", img: "w/for[est]{1}:2.jpg" }, { id: "e", img: "q/default" } ] });
    return Object.fromEntries(m)`);
  t.check("night.jpg, then night (2).jpg, then Night (3).JPG", names.a === "night.jpg" && names.b === "night (2).jpg" && names.c === "Night (3).JPG", JSON.stringify(names));
  t.check("[ ] { } become round brackets and : a dash", names.d === "for(est)(1)-2.jpg", names.d);
  t.check("a picture called 'default' can't take the default backdrop's name", names.e === "default (2)", names.e);
  await t.set("activateOnFirst", false);
  await t.g(`await S.addBackdrop("icons/svg/skull.svg"); return true`);
  const stored = await t.g(`return St.getState().backdrops.at(-1)?.name`);
  t.check("a backdrop added now stores its name", stored === "skull.svg", String(stored));
});

test(["STG-30", "PAT-71m"], "the thumbnail's link icon: shown on hover (left edge, between Filters and the speaker); a click copies @Stage[stage:name] without selecting it; the default backdrop's link says 'default'", async t => {
  await nameCurrent(t, "Forest");
  await t.g(`await S.addBackdrop("icons/svg/skull.svg"); return true`);
  await t.g(`window.__clip = []; game.clipboard.copyPlainText = async text => { window.__clip.push(text); }; return true`);
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-bdthumb:not(.pinned)")`, 8000); await t.sleep(500);
  const id = await bdId(t, "skull.svg");
  const thumb = `.pat-backstage .pat-bdthumb[data-bd="${id}"]`;
  const box = await t.g(`const b = document.querySelector('${thumb}').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
  const away = await t.g(`const b = document.querySelector(".pat-backstage .window-title").getBoundingClientRect(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
  await t.gm.move(away.cx, away.cy); await t.sleep(200);
  t.check("not hovered: no link icon", await t.g(`return getComputedStyle(document.querySelector('${thumb} .pat-bd-link')).display === "none"`));
  t.check("the tooltip shows the backdrop's name", (await t.g(`return document.querySelector('${thumb}').dataset.tooltip`)) === "skull.svg");
  await t.gm.move(box.cx, box.cy); await t.sleep(300);
  const icon = await t.g(`const e = document.querySelector('${thumb} .pat-bd-link'); const b = e.getBoundingClientRect(); return { shown: getComputedStyle(e).display !== "none", cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
  t.check("hovered: it shows on the left edge, halfway down", icon.shown && Math.abs(icon.cx - box.x) < 4 && Math.abs(icon.cy - box.cy) < 4, JSON.stringify({ icon, box }));
  const before = (await t.state()).activeBackdrop;
  await t.gm.move(icon.cx, icon.cy); await t.gm.click(icon.cx, icon.cy); await t.sleep(600);
  t.check("click: @Stage[Forest:skull.svg] copied", (await t.g(`return window.__clip.at(-1) ?? null`)) === "@Stage[Forest:skull.svg]", String(await t.g(`return window.__clip.at(-1) ?? null`)));
  t.check("…and the backdrop wasn't selected", (await t.state()).activeBackdrop === before);
  const def = await t.g(`const m = await import("/modules/puppet-art-theater/scripts/stage-manager.js"); return await m.copyBackdropLink("default")`);
  t.check("the default backdrop's link: @Stage[Forest:default]", def === "@Stage[Forest:default]", String(def));
});

test(["STG-30", "STG-17"], "backdrop links in a journal: 'Forest: skull.svg', 'Forest: Default backdrop'; a backdrop the stage doesn't have is red with ⚠; a stage named with a colon still links whole", async t => {
  await forestAndCave(t);
  await g(t, `await ST.newStage(); await ST.settled(); await ST.renameStage(ST.currentStage().id, "Act 1: Tavern"); await ST.settled(); return true`);
  try {
    await linkJournal(t, ["@Stage[Forest:skull.svg]", "@Stage[Forest:default]", "@Stage[Forest:gone.jpg]", "@Stage[Act 1: Tavern]", "@Stage[Forest:skull.svg]{Night in the forest}"]);
    const r = await t.g(`return [...document.querySelectorAll(".pat-stage-link")].map(e => ({ stage: e.dataset.stage, bd: e.dataset.backdrop ?? null, label: e.querySelector(".pat-stage-label")?.textContent ?? e.textContent.trim(), missing: e.classList.contains("missing"), tip: e.dataset.tooltip ?? "" }))`);
    t.check("@Stage[Forest:skull.svg] → 'Forest: skull.svg', found", r[0].stage === "Forest" && r[0].bd === "skull.svg" && r[0].label === "Forest: skull.svg" && !r[0].missing, JSON.stringify(r[0]));
    t.check("@Stage[Forest:default] → 'Forest: Default backdrop', found (the module's curtain is set)", r[1].label === "Forest: Default backdrop" && !r[1].missing, JSON.stringify(r[1]));
    t.check("@Stage[Forest:gone.jpg] → red, its tooltip naming the missing backdrop", r[2].missing && /Forest has no backdrop called "gone\.jpg"/.test(r[2].tip), JSON.stringify(r[2]));
    t.check("@Stage[Act 1: Tavern] → the stage itself (the colon is part of its name)", r[3].stage === "Act 1: Tavern" && !r[3].bd && !r[3].missing, JSON.stringify(r[3]));
    t.check("{text} still sets the button's words", r[4].label === "Night in the forest" && r[4].bd === "skull.svg", JSON.stringify(r[4]));
  } finally { await dropJournal(t); }
});

test(["STG-30", "STG-16", "STG-08"], "▶ on a backdrop link from another stage: that stage goes live showing that backdrop, set in the same step (its own backdrop never active), and the save keeps it", async t => {
  await forestAndCave(t);
  try {
    await linkJournal(t, ["@Stage[Forest:mystery-man.svg]"]);
    await t.g(`window.__bdSeen = []; Hooks.on(St.STAGE_HOOK, () => { const s = St.getState(); window.__bdSeen.push([s.stageId, s.activeBackdrop, s.stage]); }); return true`);
    await clickLink(t, 0, "live");
    const s = await t.state(), man = await bdId(t, "mystery-man.svg"), skull = await bdId(t, "skull.svg");
    t.check("Forest is current and live, with mystery-man.svg active", (await cur(t)) === "Forest" && s.stage === "showing" && !s.paused && s.activeBackdrop === man, JSON.stringify([await cur(t), s.stage, s.activeBackdrop, man]));
    const forestId = await byName(t, "Forest");
    const seen = await t.g(`return window.__bdSeen`);
    t.check("skull.svg (Forest's saved backdrop) was never the active one on Forest", !seen.some(([id, bd]) => (id === forestId) && (bd === skull)), JSON.stringify(seen));
    const saved = await savedOf(t, "Forest");
    t.check("going live saved Forest with mystery-man.svg active", saved?.activeBackdrop === man, String(saved?.activeBackdrop));
  } finally { await dropJournal(t); }
});

test(["STG-30", "STG-16"], "⇩ on a backdrop link loads the stage with that backdrop (nothing goes live); on the stage already current, only the backdrop changes", async t => {
  await forestAndCave(t);
  try {
    await linkJournal(t, ["@Stage[Forest:mystery-man.svg]", "@Stage[Forest:skull.svg]"]);
    await clickLink(t, 0, "load");
    let s = await t.state();
    t.check("⇩: Forest loaded, mystery-man.svg active, still Stopped", (await cur(t)) === "Forest" && s.activeBackdrop === (await bdId(t, "mystery-man.svg")) && s.stage === "stopped", JSON.stringify([await cur(t), s.activeBackdrop, s.stage]));
    await t.g(`game.journal.getName("STG-30 links").sheet.bringToFront(); return true`); await t.sleep(300);
    const puppets = Object.keys(s.puppets).sort().join();
    await clickLink(t, 1, "load");
    s = await t.state();
    t.check("already on Forest: only the backdrop changed (skull.svg), the puppets untouched", (await cur(t)) === "Forest" && s.activeBackdrop === (await bdId(t, "skull.svg")) && Object.keys(s.puppets).sort().join() === puppets, JSON.stringify([s.activeBackdrop]));
  } finally { await dropJournal(t); }
});

test(["STG-30"], "a backdrop link whose backdrop is gone still brings the stage up, with its own backdrop and a notice; the default link counts as missing while the setting is empty", async t => {
  await forestAndCave(t);
  try {
    await linkJournal(t, ["@Stage[Forest:gone.jpg]"]);
    await t.clearNotes(t.gm);
    await clickLink(t, 0, "load");
    const s = await t.state();
    t.check("Forest loaded with its own backdrop (skull.svg)", (await cur(t)) === "Forest" && s.activeBackdrop === (await bdId(t, "skull.svg")), String(s.activeBackdrop));
    t.check("…and a notice that the backdrop wasn't found", (await notes(t)).some(n => /has no backdrop called "gone\.jpg"/.test(n)), JSON.stringify(await notes(t)));
    await t.set("defaultBackdrop", "");
    const gone = await t.g(`return S.backdropIdByName(St.getState(), "default")`);
    t.check("default backdrop turned off in the settings: the 'default' link finds nothing", gone === null, String(gone));
  } finally { await dropJournal(t); }
});

test(["STG-30", "STG-14"], "renaming a stage updates its backdrop links too (and leaves another stage whose name starts the same alone)", async t => {
  await forestAndCave(t);
  await g(t, `await ST.newStage(); await ST.settled(); await ST.renameStage(ST.currentStage().id, "Forest:Night"); await ST.settled(); return true`);
  try {
    await linkJournal(t, ["@Stage[Forest]", "@Stage[Forest:skull.svg]", "@Stage[Forest:Night]"]);
    await g(t, `await ST.renameStage(ST.stageByName("Forest").id, "Woods", { confirmFn: () => true }); await ST.settled(); return true`);
    const text = await t.g(`return game.journal.getName("STG-30 links").pages.contents[0].text.content`);
    t.check("@Stage[Forest] → @Stage[Woods], @Stage[Forest:skull.svg] → @Stage[Woods:skull.svg]", /@Stage\[Woods\]/.test(text) && /@Stage\[Woods:skull\.svg\]/.test(text), text);
    t.check("…but @Stage[Forest:Night] (a stage of its own) is untouched", /@Stage\[Forest:Night\]/.test(text), text);
  } finally { await dropJournal(t); }
});

test(["STG-17"], "stage link Load brings Backstage up on the loaded stage with its name flashing; Go live keeps the journal in view (Backstage stays closed)", async t => {
  await nameCurrent(t, "The tavern");
  await makeStage(t, "The castle", 1);
  await load(t, "The tavern");
  const bsOpen = () => t.g(`return !!foundry.applications.instances.get(MOD + "-backstage")?.rendered`);
  const closeBs = async () => { await t.g(`await foundry.applications.instances.get(MOD + "-backstage")?.close(); return true`); await t.sleep(500); };
  await t.g(`const old = game.journal.getName("STG-17 links"); if ( old ) await old.delete();
    const j = await JournalEntry.create({ name: "STG-17 links", pages: [{ name: "Links", type: "text", text: { content: "<p>@Stage[The castle]{To the castle}</p><p>@Stage[The tavern]{Back to the tavern}</p>" } }] });
    await j.sheet.render(true); return true`);
  await t.waitFor(t.gm, `document.querySelectorAll(".pat-stage-link").length >= 2`, 8000);
  const at = sel => t.g(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
  const press = async (sel, extra = {}) => { const r = await at(sel); if ( r ) await t.gm.click(r.cx, r.cy, extra); return !!r; };

  // Load (⇩) with Backstage closed
  await closeBs();
  t.check("(Backstage is closed)", !(await bsOpen()));
  await press('.pat-stage-link[data-stage="The castle"] .pat-stage-act[data-act="load"]');
  await t.waitFor(t.gm, `!!foundry.applications.instances.get(MOD + "-backstage")?.rendered`, 8000);
  await t.sleep(600);
  t.check("⇩ Load: Backstage opens", await bsOpen());
  t.check("…on the loaded stage (its title shows The castle)", (await cur(t)) === "The castle" && /The castle/.test(await t.g(`return document.querySelector(".pat-backstage .pat-stagebar-name")?.textContent ?? ""`)));
  t.check("…its name flashing", await t.g(`return !!document.querySelector(".pat-backstage .pat-stagebar-name.pat-name-flash")`));
  await t.sleep(2400);
  t.check("…once: the flash ends after about 2 s", !(await t.g(`return !!document.querySelector(".pat-backstage .pat-stagebar-name.pat-name-flash")`)));
  t.check("…and nothing went live", (await t.state()).stage !== "showing");

  // Shift+click the label (also a Load) with Backstage already open: it stays open on the loaded stage and flashes again.
  // Backstage opened on top of the journal, so bring the journal forward first (as a person would, by clicking it).
  await t.g(`game.journal.getName("STG-17 links").sheet.bringToFront(); return true`); await t.sleep(300);
  const hit = await t.g(`const e = document.querySelector('.pat-stage-link[data-stage="The tavern"] .pat-stage-label'), b = e.getBoundingClientRect();
    return e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))`);
  t.check("(the link is uncovered: the click reaches it)", hit);
  await press('.pat-stage-link[data-stage="The tavern"] .pat-stage-label', { modifiers: 8 });
  await t.sleep(1200);
  t.check("Shift+click the label: Backstage shows The tavern, its name flashing", (await cur(t)) === "The tavern" && await bsOpen() && await t.g(`return !!document.querySelector(".pat-backstage .pat-stagebar-name.pat-name-flash")`));
  await t.sleep(2400);

  // Go live (▶) with Backstage closed: it stays closed
  await closeBs();
  await press('.pat-stage-link[data-stage="The castle"] .pat-stage-act[data-act="live"]');
  await t.sleep(2500);
  t.check("▶ Go live: The castle is live", (await cur(t)) === "The castle" && (await t.state()).stage === "showing");
  t.check("…and Backstage stays closed (the journal stays in view)", !(await bsOpen()));
  await t.g(`await game.journal.getName("STG-17 links")?.delete(); return true`);
});
