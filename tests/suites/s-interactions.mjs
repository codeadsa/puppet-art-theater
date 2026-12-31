// Interactions between closely connected requirements, and edge cases: freeze × saved stages, cameos × autosave,
// the GM's stage controls (hover talk, emoji button, click to select) × hidden puppets, closed eyes, the held speaker,
// mutes, Sneak Peek; copy puppets in × labels, switched-off emotions, freezing, rehearsals, activation, edges; the
// bottom panel and title bar with long names and each state's colours.
import { test, suite } from "../lib/harness.mjs";
suite("s-interactions");

/* ---------- helpers ---------- */
const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stages.js");`;
const g = (t, code) => t.g(`${ST} ${code}`);
const settle = t => g(t, `await ST.settled(); return true`);
const cur = t => g(t, `return ST.currentStage()?.name ?? null`);
const names = async t => (await g(t, `return ST.listStages().map(x => (x.depth ? "  " : "") + x.number + " " + x.name)`));
const savedOf = (t, name) => g(t, `const s = ST.stageByName(${JSON.stringify(name)}); return s ? JSON.parse(s.saved) : null`);
const nameCurrent = async (t, name) => { await t.set("activateOnFirst", false); return g(t, `await ST.renameStage(ST.currentStage().id, ${JSON.stringify(name)}); await ST.settled(); return ST.currentStage().name`); };
async function makeStage(t, name) { await g(t, `await ST.newStage(); await ST.settled(); return true`); await nameCurrent(t, name); }
const copyIn = (t, name) => g(t, `const r = await ST.copyPuppetsFrom(ST.stageByName(${JSON.stringify(name)}).id); await ST.settled(); return r`);
const prect = (page, sel) => page.ev(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
const AWAY = { x: 40, y: 200 };                                    // an empty bit of map, clear of every spot
const hover = t => t.g(`return SP.hoverSpeaker()`);
const speaker = t => t.g(`return SP.currentSpeaker()`);
const closeApps = t => t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( String(a.id).startsWith("puppet-art-theater") ) await a.close(); return true`);

/** Lay out the current backstage: six spots of [label, { eye, emotion, emotionOff }] (bottom of the queue first). */
const lay = (t, spots) => t.g(`const L = ${JSON.stringify(spots)}; await St.commit(n => {
  n.puppets = {}; n.spots = [[], [], [], [], [], []];
  L.forEach((q, i) => q.forEach(([label, o = {}]) => { const id = foundry.utils.randomID();
    n.puppets[id] = { id, img: "icons/svg/mystery-man.svg", actorUuid: null, tokenUuid: null, autoLabel: label, label: null, hideLabel: false, mirror: false,
      eye: !!o.eye, emotion: o.emotion ?? "", emotionOff: !!o.emotionOff, played: false, spotlight: false, halfBody: true, faceFeatures: true };
    n.spots[i].push(id); })); }); return true`);
const layout = t => t.g(`const s = St.getState(); return s.spots.map(q => q.map(id => s.puppets[id].label ?? s.puppets[id].autoLabel))`);
const who = t => t.g(`const s = St.getState(); const o = {}; for ( const p of Object.values(s.puppets) ) o[p.label ?? p.autoLabel] = { eye: !!p.eye, emotion: p.emotion, off: !!p.emotionOff }; return o`);

/** Hero One (spot 1) and NPC A (spot 4) on the live stage, eyes open, no windows open; their centres on screen. */
async function liveTwo(t) {
  await t.set("activateOnFirst", false);
  await closeApps(t);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); return id`);
  const npc = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); await S.movePuppet(id, 3, 0); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(2600);
  const snap = await t.psnap();
  const at = id => { const p = snap.puppets.find(x => x.id === id).rect; return { x: p.x + p.w / 2, y: p.y + p.h * 0.5 }; };
  return { hero, npc, at };
}
/** Backstage open, pushed to the top of the screen so it doesn't cover the stage. */
async function backstageTop(t) {
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000);
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10, width: 760, height: 430 }); return true`);
  await t.sleep(600);
}
const emoBtn = page => prect(page, ".pat-player-emo:not([hidden]) .pat-emo-toggle");
async function openEmo(t, page, p) {
  await page.move(p.x + 3, p.y + 3); await t.sleep(500);
  const b = await emoBtn(page);
  if ( b ) { await page.click(b.cx, b.cy); await t.sleep(500); }
  return !!b;
}
async function modeRect(page, emotion, mode) {
  const sel = `.pat-player-emo .pat-emo-mode[data-emotion="${emotion}"][data-mode="${mode}"]`;
  await page.ev(`document.querySelector('${sel}')?.scrollIntoView({ block: "nearest" }); return true`);
  await new Promise(r => setTimeout(r, 150));
  return prect(page, sel);
}

/* ---------- freeze × saved stages ---------- */

test(["PAT-35f", "STG-16b", "PAT-35d"], "Remove all while Frozen: ends the freeze and stops the stage, doesn't branch, and the stage players saw stays saved (Revert brings it back)", async t => {
  await nameCurrent(t, "Town");
  await t.addPuppets(2, { eye: true });
  await t.g(`await S.showStage(); return true`);
  await t.sleep(1500); await settle(t);
  await t.g(`await S.pauseStage(); return true`);
  await t.addPuppets(1, { prefix: "Q" });
  await t.g(`await S.clearAll(); return true`);
  await t.sleep(1200); await settle(t);
  const s = await t.state();
  t.check("the freeze is over and the stage is Stopped", s.stage === "stopped" && !s.paused && !s.live, JSON.stringify({ stage: s.stage, paused: s.paused, live: !!s.live }));
  t.check("no branch: no '– removed' stage, still on Town", !(await names(t)).some(n => /removed/.test(n)) && (await cur(t)) === "Town", JSON.stringify(await names(t)));
  t.check("Town's saved version still holds the 2 puppets players saw", Object.keys((await savedOf(t, "Town")).puppets).length === 2);
  t.check("…so the empty backstage is a rehearsal of Town", (await g(t, `return ST.hasRehearsal()`)) === true);
  await g(t, `await ST.revertCurrent(); return true`);
  t.check("Revert to saved brings the 2 puppets back", Object.keys((await t.state()).puppets).length === 2);
});

/* ---------- cameos and the GM's stage emoji × live autosave ---------- */

test(["PAT-95", "STG-08", "PAT-44c"], "while Live (autosaving): a GM cameo is never saved into the stage; a GM pin from the stage's emoji button is (a real change)", async t => {
  await nameCurrent(t, "Hall");
  const { hero, at } = await liveTwo(t);
  await t.sleep(1500); await settle(t);
  await t.g(`api.showEmotion(tokOf("Hero One")); return true`);
  await t.sleep(500);
  await t.g(`document.querySelector('.pat-cameo-picker .pat-emo-item[data-emotion="rage"]')?.click(); return true`);
  await t.sleep(2500); await settle(t);
  t.check("the GM's cameo didn't touch the puppet", (await t.state()).puppets[hero].emotion === "");
  t.check("…nor the saved stage", ((await savedOf(t, "Hall")).puppets[hero]?.emotion ?? "") === "", JSON.stringify((await savedOf(t, "Hall")).puppets[hero]));
  await t.sleep(5000);                                                     // let the cameo leave
  const h = at(hero);
  t.check("(the emoji menu opened on Hero One)", await openEmo(t, t.gm, h));
  const pin = await modeRect(t.gm, "smug", "pin");
  if ( pin ) { await t.gm.click(pin.cx, pin.cy); await t.sleep(1800); }
  await settle(t);
  t.check("the GM's pin from the stage is a real change, saved into Hall (live is the new baseline)", (await savedOf(t, "Hall")).puppets[hero]?.emotion === "smug", JSON.stringify((await savedOf(t, "Hall")).puppets[hero]));
  await t.gm.move(AWAY.x, AWAY.y);
});

/* ---------- click to select × freeze × Sneak Peek ---------- */

test(["PAT-34g", "PAT-35f", "PAT-75a"], "click to select while Frozen: a queued-only puppet can't be clicked without Sneak Peek, can with it; Return to frozen clears a selection that's gone", async t => {
  await liveTwo(t);
  await backstageTop(t);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(900);
  const q = await t.g(`const id = await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Queued" }); await S.movePuppet(id, 5, 0); await S.toggleEye(id); return id`);
  await t.g(`R.setPreview(true); return true`); await t.sleep(2200);
  const r = (await t.snap()).puppets.find(p => p.id === q)?.rect;
  t.check("(Sneak Peek draws the queued puppet on the GM's screen)", !!r);
  const pt = r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : { x: 0, y: 0 };
  const sel = () => t.g(`return document.querySelector(".pat-backstage .pat-thumb.selected")?.dataset.id ?? null`);
  await t.g(`R.setPreview(false); return true`); await t.sleep(1200);
  await t.gm.click(pt.x, pt.y); await t.sleep(500);
  t.check("Sneak Peek off: the GM sees the live stage, where that puppet isn't, so a click there selects nothing", (await sel()) !== q, String(await sel()));
  await t.g(`R.setPreview(true); return true`); await t.sleep(1500);
  await t.gm.click(pt.x, pt.y); await t.sleep(500);
  t.check("Sneak Peek on: clicking it selects it in Backstage", (await sel()) === q, String(await sel()));
  await g(t, `await ST.backToLive(); return true`);
  await t.sleep(1200);
  t.check("Return to frozen: the queued puppet is gone and nothing is left selected", !(await t.state()).puppets[q] && (await sel()) === null, String(await sel()));
});

/* ---------- GM hover talk × hidden puppets, closed eyes, held speaker, other hovers, delays, mutes ---------- */

test(["PAT-51d", "PAT-35g", "PAT-51a"], "GM hover talk: nothing while Hide puppets is on, nothing on a closed-eye puppet", async t => {
  const { npc, at } = await liveTwo(t);
  const n = at(npc);
  await t.g(`await S.togglePuppetsHidden(true); return true`); await t.sleep(1500);
  await t.gm.move(n.x, n.y); await t.sleep(1300);
  t.check("puppets hidden: hovering where a puppet was does nothing", (await hover(t)) === null, String(await hover(t)));
  await t.gm.move(AWAY.x, AWAY.y);
  await t.g(`await S.togglePuppetsHidden(false); await S.toggleEye(${JSON.stringify(npc)}); return true`); await t.sleep(1800);
  await t.gm.move(n.x, n.y); await t.sleep(1300);
  t.check("closed eye (not drawn): hovering does nothing", (await hover(t)) === null, String(await hover(t)));
  await t.gm.move(AWAY.x, AWAY.y);
});

test(["PAT-51d", "PAT-51", "PAT-51a"], "GM hover talk with a held speaker: hovering another passes the talk, leaving gives it back; the stage hover never clears a hover it didn't start", async t => {
  const { hero, npc, at } = await liveTwo(t);
  await t.g(`SP.toggleHeld(${JSON.stringify(hero)}); return true`); await t.sleep(400);
  t.check("(Hero One holds the talk)", (await speaker(t)) === hero);
  const n = at(npc);
  await t.gm.move(n.x, n.y); await t.sleep(1300);
  t.check("hovering NPC A on the stage passes the talk to it", (await speaker(t)) === npc, String(await speaker(t)));
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(500);
  t.check("leaving gives it back to the held speaker", (await speaker(t)) === hero, String(await speaker(t)));
  await t.gm.move(n.x, n.y); await t.sleep(1300);
  t.check("(hovering NPC A again)", (await hover(t)) === npc);
  await t.g(`SP.setHover(${JSON.stringify(hero)}); return true`);       // something else (a Backstage thumbnail) takes the hover
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(500);
  t.check("leaving the stage puppet doesn't clear a hover something else set", (await hover(t)) === hero, String(await hover(t)));
  await t.g(`SP.setHover(null); return true`);
});

test(["PAT-51e", "PAT-51d"], "stage hover delay edges: 0 talks at once; 1500 doesn't at 900 ms but does after", async t => {
  const { npc, at } = await liveTwo(t);
  const n = at(npc);
  await t.set("stageHoverDelay", 0);
  await t.gm.move(n.x, n.y); await t.sleep(300);
  t.check("delay 0: talks at once", (await hover(t)) === npc, String(await hover(t)));
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(400);
  await t.set("stageHoverDelay", 1500);
  await t.gm.move(n.x, n.y); await t.sleep(900);
  t.check("delay 1500: nothing yet at 900 ms", (await hover(t)) === null, String(await hover(t)));
  await t.sleep(1000);
  t.check("…and it talks after 1.5 s", (await hover(t)) === npc, String(await hover(t)));
  await t.gm.move(AWAY.x, AWAY.y);
});

test(["PAT-51d", "PAT-44c", "PAT-65i", "PAT-51c", "PAT-44b"], "player mutes and player settings never limit the GM: hover talk and the emoji button still work", async t => {
  const { npc, at } = await liveTwo(t);
  await t.g(`SP.setPlayerMute("talk", true); SP.setPlayerMute("emotions", true); return true`);
  await t.set("playersHoverTalk", false); await t.set("playersSetEmotion", false);
  await t.sleep(600);
  const n = at(npc);
  await t.gm.move(n.x, n.y); await t.sleep(1300);
  t.check("GM hover talk still works", (await hover(t)) === npc, String(await hover(t)));
  t.check("the GM's emoji button still shows", !!(await emoBtn(t.gm)));
  await t.gm.move(AWAY.x, AWAY.y);
  await t.g(`SP.setPlayerMute("talk", false); SP.setPlayerMute("emotions", false); return true`);
});

/* ---------- the emoji menu ---------- */

test(["PAT-44c", "PAT-44b"], "regression: the emoji menu keeps its scroll place while the stage changes (an emotion playing), so the row you aim at is the one you get", async t => {
  const { npc, hero, at } = await liveTwo(t);
  const n = at(npc);
  await t.g(`await S.setPuppet(${JSON.stringify(npc)}, { emotion: "smug" }); return true`); await t.sleep(800);
  t.check("(menu open)", await openEmo(t, t.gm, n));
  const top = await t.g(`const l = document.querySelector(".pat-player-emo .pat-emo-list"); l.scrollTop = l.scrollHeight; await new Promise(r => setTimeout(r, 100)); return l.scrollTop`);
  t.check("(the list scrolls)", top > 0, String(top));
  await t.g(`await S.toggleSpotlight(${JSON.stringify(hero)}); return true`); await t.sleep(700);   // any stage change redraws
  const after = await t.g(`return document.querySelector(".pat-player-emo .pat-emo-list")?.scrollTop ?? -1`);
  t.check("after a stage change the list is still scrolled to the same place", Math.abs(after - top) < 2, `${top} → ${after}`);
  const last = await t.g(`const b = [...document.querySelectorAll(".pat-player-emo .pat-emo-list > .pat-emo-line .pat-emo-mode[data-mode=pin]")].pop(); return b?.dataset.emotion ?? null`);
  const r = last ? await modeRect(t.gm, last, "pin") : null;
  if ( r ) { await t.gm.click(r.cx, r.cy); await t.sleep(900); }
  t.check("clicking the last row's pin sets exactly that emotion", !!last && (await t.state()).puppets[npc].emotion === last, `${last} / ${(await t.state()).puppets[npc].emotion}`);
  await t.gm.move(AWAY.x, AWAY.y);
});

test(["PAT-44c"], "the emoji button: Esc closes its menu (not the Game Menu, not Backstage); it goes away cleanly when its puppet is removed", async t => {
  const { npc, at } = await liveTwo(t);
  await backstageTop(t);
  const n = at(npc);
  t.check("(menu open)", await openEmo(t, t.gm, n));
  await t.gm.key("Escape"); await t.sleep(400);
  t.check("Esc closes the emoji menu", await t.g(`return !document.querySelector(".pat-player-emo .pat-emo-menu.open")`));
  t.check("…and doesn't open Foundry's Game Menu", !(await t.g(`return [...foundry.applications.instances.values()].some(a => /Menu/.test(a.constructor.name) && a.rendered)`)));
  t.check("…and Backstage stays open", await t.g(`return !!foundry.applications.instances.get(MOD + "-backstage")?.rendered`));
  await openEmo(t, t.gm, n);
  await t.g(`await S.removePuppet(${JSON.stringify(npc)}); return true`); await t.sleep(1500);
  t.check("removing the puppet takes its button and menu away", !(await emoBtn(t.gm)) && (await t.g(`return !document.querySelector(".pat-player-emo .pat-emo-menu.open")`)));
  await t.gm.move(AWAY.x, AWAY.y);
});

test(["PAT-44c", "PAT-35i", "PAT-41b"], "the GM's emoji 1× while Frozen: queued with the notice; plays once for everyone on Go live, then clears", async t => {
  const { npc, at } = await liveTwo(t);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(900);
  await t.clearNotes(t.gm);
  t.check("(menu open)", await openEmo(t, t.gm, at(npc)));
  const once = await modeRect(t.gm, "smug", "once");
  if ( once ) { await t.gm.click(once.cx, once.cy); await t.sleep(800); }
  t.check("the 1× waits on the puppet (one slot)", (await t.state()).puppets[npc].once === "smug", String((await t.state()).puppets[npc].once));
  t.check("…and the GM is told it's queued", (await t.notes(t.gm)).some(x => /Queued/i.test(x)), (await t.notes(t.gm)).join(" | "));
  t.check("…players see nothing yet", (await t.psnap()).puppets.find(p => p.id === npc)?.playing !== "smug");
  await t.gm.move(AWAY.x, AWAY.y);
  await t.g(`await S.showStage(); return true`);
  const played = await t.waitFor(t.pl, `return R.stageSnapshot().puppets.find(p => p.id === ${JSON.stringify(npc)})?.playing === "smug"`, 6000);
  t.check("Go live: it plays once for everyone", !!played);
  const cleared = await t.waitFor(t.gm, `return St.getState().puppets[${JSON.stringify(npc)}].once === ""`, 12000);
  t.check("…then the waiting 1× clears", !!cleared);
});

/* ---------- copy puppets in (STG-27) × related rules ---------- */

test(["STG-27", "PAT-25", "PAT-41c"], "copy puppets in: the same picture with a different label is a different puppet; an emotion that's switched off still counts (kept, still off)", async t => {
  await makeStage(t, "Src");
  await lay(t, [[["Guard", { emotion: "sad" }], ["Guard 2", { emotion: "sad" }]], [], [], [], [], []]);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Dst");
  await lay(t, [[["Guard", { emotion: "happy", emotionOff: true }]], [], [], [], [], []]);
  await copyIn(t, "Src");
  const W = await who(t), L = await layout(t);
  t.check("Guard (already here) keeps Happy, still switched off", W.Guard?.emotion === "happy" && W.Guard?.off === true, JSON.stringify(W.Guard));
  t.check("Guard 2 (another label) is copied in as its own puppet", !!W["Guard 2"] && JSON.stringify(L[0]) === JSON.stringify(["Guard", "Guard 2"]), JSON.stringify(L));
});

test(["STG-27", "PAT-35e", "STG-16a"], "copy puppets in while Frozen: lands in the queued stage only; players keep the live stage; Return to frozen drops it", async t => {
  await makeStage(t, "Src2");
  await lay(t, [[], [], [["Copied"]], [], [], []]);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Live2");
  await lay(t, [[["Here", { eye: true }]], [], [], [], [], []]);
  await g(t, `await ST.switchTo(ST.currentStage().id, { live: true }); await ST.settled(); return true`);
  await t.sleep(1500);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(800);
  await copyIn(t, "Src2");
  const s = await t.state();
  const liveLabels = Object.values(s.live?.puppets ?? {}).map(p => p.autoLabel);
  t.check("the queued stage has the copied puppet", Object.values(s.puppets).some(p => p.autoLabel === "Copied"));
  t.check("the live stage (what players see) doesn't", !liveLabels.includes("Copied"), liveLabels.join(","));
  t.check("…and Live2's saved version doesn't either (frozen changes aren't saved)", !Object.values((await savedOf(t, "Live2")).puppets).some(p => p.autoLabel === "Copied"));
  await g(t, `await ST.backToLive(); return true`); await t.sleep(800);
  t.check("Return to frozen drops it", !Object.values((await t.state()).puppets).some(p => p.autoLabel === "Copied"));
});

test(["STG-27", "STG-09"], "copy puppets in uses the source's saved version, not its rehearsal", async t => {
  await makeStage(t, "Src3");
  await lay(t, [[["Saved one"]], [], [], [], [], []]);
  await g(t, `await ST.saveCurrent(); return true`);
  await lay(t, [[["Saved one"], ["Rehearsal only"]], [], [], [], [], []]);   // a rehearsal (not saved)
  await makeStage(t, "Dst3");                                                // Src3 keeps it as its rehearsal
  t.check("(Src3 has a rehearsal)", await g(t, `return !!ST.stageByName("Src3").rehearsal`));
  await copyIn(t, "Src3");
  const W = await who(t);
  t.check("only the saved puppet is copied", !!W["Saved one"] && !W["Rehearsal only"], Object.keys(W).join(","));
});

test(["STG-27", "PAT-32c", "PAT-32f"], "copying into an empty stage never starts it, even with 'Activate stage when first puppet is added' on", async t => {
  await makeStage(t, "Src4");
  await lay(t, [[["One", { eye: true }]], [], [], [], [], []]);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Empty4");
  await t.set("activateOnFirst", true);
  await copyIn(t, "Src4");
  await t.sleep(800);
  const s = await t.state();
  t.check("the stage stays Stopped", s.stage === "stopped", s.stage);
  t.check("the copied puppet arrives with its eye closed (it was open in Src4)", Object.values(s.puppets).every(p => !p.eye));
});

test(["STG-27"], "copy puppets in, overflow from the edge: spot 1 and spot 2 full of active puppets → the nearest spot with room (spot 3)", async t => {
  await makeStage(t, "Src5");
  await lay(t, [[["New"]], [], [], [], [], []]);
  await g(t, `await ST.saveCurrent(); return true`);
  await makeStage(t, "Dst5");
  const full = p => Array.from({ length: 4 }, (_, j) => [`${p}${j}`, { eye: true }]);
  await lay(t, [full("A"), full("B"), [], [], [], []]);
  await t.clearNotes(t.gm);
  await copyIn(t, "Src5");
  const L = await layout(t);
  t.check("New goes to spot 3 (nothing active was removed)", JSON.stringify(L[2]) === JSON.stringify(["New"]) && L[0].length === 4 && L[1].length === 4, JSON.stringify(L));
  t.check("the notice says where it went", (await t.notes(t.gm)).some(x => /New went to spot 3 \(spot 1 was full\)/.test(x)), (await t.notes(t.gm)).join(" | "));
});

/* ---------- bottom panel, title bar, Sneak Peek ---------- */

test(["STG-07a", "STG-07b", "PAT-71", "PAT-35h"], "long stage names: Go live / Return to frozen / Next show the name on a second line, cut with …, full name in the tooltip; the panel stays on one row (Frozen, Live, Stopped) at the minimum width", async t => {
  const L = "Lantern Festival at the Old Harbour Gate", M = "Midnight Duel on the Burning Rooftops", N = "Negotiations in the Jade Emperor's Court";
  await nameCurrent(t, L); await t.addPuppets(1, { eye: true }); await settle(t);
  await makeStage(t, M); await t.addPuppets(1, { eye: true }); await settle(t);
  await makeStage(t, N); await settle(t);
  await g(t, `await ST.switchTo(ST.stageByName(${JSON.stringify(L)}).id, { live: true }); await ST.settled(); return true`); await t.sleep(1500);
  await g(t, `await ST.switchTo(ST.stageByName(${JSON.stringify(M)}).id, { live: false }); await ST.settled(); return true`); await t.sleep(800);
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-bottom")`, 8000);
  await t.sleep(600);
  const info = await t.g(`const out = {}; for ( const a of ["showStage", "discardChanges", "nextStage"] ) { const b = document.querySelector('.pat-bottom [data-action="' + a + '"]'); const n = b?.querySelector(".pat-btn-name"); const l = b?.querySelector(".pat-btn-label");
    out[a] = n ? { title: n.title, cut: n.scrollWidth > n.clientWidth, below: l ? n.getBoundingClientRect().top >= l.getBoundingClientRect().bottom - 2 : false } : null; } return out`);
  t.check("Go live names M on its second line, cut, full name in the tooltip (with its * for unsaved changes)", (info.showStage?.title === M || info.showStage?.title === M + "*") && info.showStage.cut && info.showStage.below, JSON.stringify(info.showStage));
  t.check("Return to frozen names L the same way", info.discardChanges?.title === L && info.discardChanges.cut && info.discardChanges.below, JSON.stringify(info.discardChanges));
  t.check("Next names N the same way", info.nextStage?.title === N && info.nextStage.cut && info.nextStage.below, JSON.stringify(info.nextStage));
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ width: 900 }); return true`); await t.sleep(400);   // as narrow as it goes: the minimum (PAT-70)
  const rows = await t.g(`const f = document.querySelector(".pat-backstage .pat-bottom"); const ys = [...f.children].filter(c => !c.classList.contains("pat-sep") && c.offsetParent).map(c => Math.round(c.getBoundingClientRect().top)); return { ys, w: f.clientWidth }`);
  t.check("the bottom panel stays on one row while Frozen with all three names", rows.ys.every(y => Math.abs(y - rows.ys[0]) < 24), JSON.stringify(rows));
  const oneRow = async () => { const r = await t.g(`const f = document.querySelector(".pat-backstage .pat-bottom"); const ys = [...f.children].filter(c => !c.classList.contains("pat-sep") && c.offsetParent).map(c => Math.round(c.getBoundingClientRect().top)); return { ys, w: f.clientWidth }`); return { ok: r.ys.every(y => Math.abs(y - r.ys[0]) < 24), r }; };
  await t.g(`document.querySelector('.pat-bottom [data-action="showStage"]').click(); return true`); await t.sleep(2500);   // Live with M (Back and Next still name stages)
  let one = await oneRow();
  t.check("…and while Live", (await t.state()).stage === "showing" && one.ok, JSON.stringify(one.r));
  await t.g(`await S.hideStage(); return true`); await t.sleep(2500);                                                         // Stopped: Go live names M again
  one = await oneRow();
  t.check("…and while Stopped", (await t.state()).stage === "stopped" && one.ok, JSON.stringify(one.r));
});

test(["PAT-71", "STG-07", "STG-13"], "title bar colours by state: Stopped plain, Live green with white text, Frozen yellow with dark text and a dark-red *; the Stage Manager's X is at the far right", async t => {
  await t.set("activateOnFirst", false);
  await t.addPuppets(1, { eye: true });
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .window-header")`, 8000);
  const look = () => t.g(`const h = document.querySelector("#" + MOD + "-backstage > .window-header"); const title = h.querySelector(".window-title"); const star = h.querySelector(".pat-sm-star");
    return { bg: getComputedStyle(h).backgroundColor, title: getComputedStyle(title).color, star: star ? getComputedStyle(star).color : null }`);
  let L = await look();
  t.check("Stopped: not green, not yellow", !/46, 125, 50|249, 168, 37/.test(L.bg), JSON.stringify(L));
  await t.g(`await S.showStage(); return true`); await t.sleep(900);
  L = await look();
  t.check("Live: green bar, white title", /46, 125, 50/.test(L.bg) && /255, 255, 255/.test(L.title), JSON.stringify(L));
  await t.g(`await S.pauseStage(); return true`); await t.sleep(700);
  await t.addPuppets(1, { prefix: "Q" }); await t.sleep(900);
  L = await look();
  t.check("Frozen: yellow bar, dark title", /249, 168, 37/.test(L.bg) && /26, 26, 26/.test(L.title), JSON.stringify(L));
  t.check("…and the rehearsal * is dark red (not white)", /183, 28, 28/.test(L.star ?? ""), JSON.stringify(L));
  await t.g(`await api.stages.openManager(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-stagemgr .window-header")`, 8000);
  await t.sleep(500);
  const x = await t.g(`const w = document.querySelector(".pat-stagemgr"); const c = w.querySelector('.window-header [data-action="close"]'); return c ? { c: c.getBoundingClientRect().right, w: w.getBoundingClientRect().right } : null`);
  t.check("the Stage Manager's close X is at the far right of its title bar", !!x && (x.w - x.c) < 16, JSON.stringify(x));
  await closeApps(t);
});

test(["PAT-35h", "PAT-75a"], "Sneak Peek: on while Stopped; Go live switches it off and its button goes; Freeze brings the button back, off", async t => {
  await t.set("activateOnFirst", false);
  await t.addPuppets(1, { eye: true });
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector('.pat-bottom [data-action="togglePreview"]')`, 8000);
  const b = await prect(t.gm, '.pat-bottom [data-action="togglePreview"]');
  await t.gm.click(b.cx, b.cy); await t.sleep(700);
  t.check("Stopped: the Sneak Peek button turns it on", await t.g(`return R.isPreviewOn()`) === true);
  t.check("…with its masquerade mask icon", await t.g(`return !!document.querySelector('.pat-bottom [data-action="togglePreview"] .fa-mask')`));
  await t.g(`await S.showStage(); return true`); await t.sleep(900);
  t.check("Go live switches Sneak Peek off", await t.g(`return R.isPreviewOn()`) === false);
  t.check("…and the button is gone while Live", !(await prect(t.gm, '.pat-bottom [data-action="togglePreview"]')));
  await t.g(`await S.pauseStage(); return true`); await t.sleep(900);
  t.check("Freeze: the button is back, and off", !!(await prect(t.gm, '.pat-bottom [data-action="togglePreview"]')) && (await t.g(`return !document.querySelector('.pat-bottom [data-action="togglePreview"]').classList.contains("active")`)));
});
