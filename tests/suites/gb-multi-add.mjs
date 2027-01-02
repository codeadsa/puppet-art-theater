// Several tokens at once from the token HUD (PAT-18a–d), "nobody showing" (PAT-32c/f) and the Fill order setting (PAT-32g).
import { test, suite } from "../lib/harness.mjs";
suite("gb-multi-add");

const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stages.js");`;
const g = (t, code) => t.g(`${ST} ${code}`);
const MULTI = ".pat-multi-window";
const where = t => t.g(`const s = St.getState(); return Object.fromEntries(Object.values(s.puppets).map(p => [p.autoLabel || p.label || p.id, s.spots.findIndex(q => q.includes(p.id)) + 1]))`);
const addLabelled = (t, labels) => t.g(`const out = {}; for ( const l of ${JSON.stringify(labels)} ) out[l] = await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: l }); return out`);
const eyes = s => Object.values(s.puppets).filter(p => p.eye).length;

/** n tokens named "Multi 1…n" in a row on the scene (from NPC A's actor), left to right; any earlier ones removed. */
async function makeTokens(t, n) {
  return t.g(`const old = canvas.scene.tokens.filter(d => /^Multi /.test(d.name)).map(d => d.id); if ( old.length ) await canvas.scene.deleteEmbeddedDocuments("Token", old);
    const a = game.actors.find(x => x.name === "NPC A"); const gs = canvas.grid.size;
    const data = Array.from({ length: ${n} }, (_, i) => ({ name: "Multi " + (i + 1), actorId: a.id, actorLink: false, x: gs * (2 + 2 * i), y: gs * 2, texture: { src: a.prototypeToken.texture.src } }));
    const docs = await canvas.scene.createEmbeddedDocuments("Token", data);
    await new Promise(r => setTimeout(r, 600));
    return data.map(w => docs.find(d => (d.x === w.x) && (d.y === w.y)).id)`);   // in the order asked for (Foundry returns them in any order)
}
const dropTokens = t => t.g(`const old = canvas.scene.tokens.filter(d => /^Multi /.test(d.name)).map(d => d.id); if ( old.length ) await canvas.scene.deleteEmbeddedDocuments("Token", old); return true`);
/** Select these tokens (by index into ids), then open the HUD on the token at hudIndex. */
async function selectAndHud(t, ids, pick, hudIndex) {
  await t.g(`canvas.tokens.releaseAll(); const ids = ${JSON.stringify(ids)};
    for ( const i of ${JSON.stringify(pick)} ) canvas.tokens.get(ids[i]).control({ releaseOthers: false });
    canvas.hud.token.bind(canvas.tokens.get(ids[${hudIndex}])); await new Promise(r => setTimeout(r, 700)); return true`);
}
const clickHudAdd = (t, shift = false) => t.g(`const b = document.querySelector("#token-hud .pat-add-to-stage"); if ( !b ) return false;
  b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: ${shift} })); return true`);
const prompt = t => t.g(`const w = document.querySelector("${MULTI}"); if ( !w ) return null;
  const r = sel => w.querySelector(sel)?.getBoundingClientRect(); const ex = r('.form-footer [data-action="existing"]'), nw = r('.form-footer [data-action="new"]'), text = w.querySelector(".dialog-content")?.textContent.trim() ?? "";
  return { layout: ex && nw ? { sideBySide: Math.abs(ex.top - nw.top) < 2 && nw.left > ex.right, text, width: Math.round(w.getBoundingClientRect().width) } : null, title: w.querySelector(".window-title")?.textContent?.trim(), buttons: [...w.querySelectorAll(".form-footer button")].map(b => b.textContent.trim()),
    box: !!w.querySelector('input[type="checkbox"]') }`);
const choose = async (t, action) => { await t.g(`document.querySelector('${MULTI} .form-footer [data-action="${action}"]')?.click(); return true`); await t.sleep(1800); };

test(["PAT-32g", "PAT-32a"], "Fill order setting: both edges first (1, 6, 2, 3, 4, 5) by default; Left to right fills 1 to 6", async t => {
  await t.set("activateOnFirst", false);
  const reg = await t.g(`const s = game.settings.settings.get(MOD + ".fillOrder"); return s ? { def: s.default, choices: Object.keys(s.choices), config: s.config, scope: s.scope, name: game.i18n.localize(s.name) } : null`);
  t.check("a world setting 'Fill order' in Configure Settings, default both edges first", reg?.def === "edges" && reg.choices.join() === "edges,ltr" && reg.config && reg.scope === "world" && reg.name === "Fill order", JSON.stringify(reg));
  const labels = await t.g(`return ["edges", "ltr"].map(k => game.i18n.localize("PAT.Settings.fillOrder.Choices." + k))`);
  t.check("the choices read 'Both edges first, then the middle fills in' and 'Left to right'", labels[0] === "Both edges first, then the middle fills in" && labels[1] === "Left to right", labels.join(" | "));
  await addLabelled(t, ["A", "B", "C", "D", "E", "F"]);
  let w = await where(t);
  t.check("default: A–F go to spots 1, 6, 2, 3, 4, 5", JSON.stringify(["A", "B", "C", "D", "E", "F"].map(k => w[k])) === "[1,6,2,3,4,5]", JSON.stringify(w));
  await t.g(`await St.commit(n => { n.puppets = {}; n.spots = n.spots.map(() => []); n.pointer = null; }); return true`);
  await t.set("fillOrder", "ltr");
  await addLabelled(t, ["A", "B", "C", "D", "E", "F", "G"]);
  w = await where(t);
  t.check("Left to right: A–F go to spots 1 to 6", JSON.stringify(["A", "B", "C", "D", "E", "F"].map(k => w[k])) === "[1,2,3,4,5,6]", JSON.stringify(w));
  t.check("…and the queues still fill left to right: G queues in spot 1", w.G === 1, JSON.stringify(w));
});

test(["PAT-32c", "PAT-32f", "PAT-32e"], "nobody showing: a stage whose puppets are all disabled shows the next puppet added (Stopped: without the backdrop; Live: the backdrop stays); someone showing: it arrives disabled", async t => {
  const name = await t.g(`const s = game.settings.settings.get(MOD + ".activateOnFirst"); return { name: game.i18n.localize(s.name), def: s.default }`);
  t.check("the setting reads 'Show newly added puppets when nobody is showing', default on", name.name === "Show newly added puppets when nobody is showing" && name.def === true, JSON.stringify(name));
  await t.set("activateOnFirst", false);
  await addLabelled(t, ["Off1", "Off2"]);
  await t.set("activateOnFirst", true);
  await t.g(`await S.addBackdrop("icons/svg/skull.svg", { show: true }); return true`);
  await addLabelled(t, ["New1"]);
  let s = await t.state(); const n1 = Object.values(s.puppets).find(p => p.autoLabel === "New1");
  t.check("Stopped, two puppets both disabled: the new one opens its eye and the stage goes live", n1?.eye === true && s.stage === "showing", `${n1?.eye} ${s.stage}`);
  t.check("…without the old backdrop (hidden first, as on an empty stage)", s.activeBackdrop === null, String(s.activeBackdrop));
  t.check("…and the disabled ones stay disabled", Object.values(s.puppets).filter(p => /^Off/.test(p.autoLabel)).every(p => !p.eye));
  await addLabelled(t, ["New2"]);
  s = await t.state();
  t.check("someone showing now: the next one arrives with its eye closed", Object.values(s.puppets).find(p => p.autoLabel === "New2")?.eye === false);
  // Live with a backdrop up, every puppet disabled (a slideshow): the backdrop stays.
  await t.g(`await St.commit(n => { for ( const p of Object.values(n.puppets) ) p.eye = false; n.activeBackdrop = n.backdrops[0].id; n.stage = "showing"; }); return true`);
  await addLabelled(t, ["New3"]);
  s = await t.state();
  t.check("Live, nobody showing: the new one shows and the backdrop on screen stays", Object.values(s.puppets).find(p => p.autoLabel === "New3")?.eye === true && s.activeBackdrop === s.backdrops[0].id, `active ${s.activeBackdrop}`);
  // Setting off: added disabled.
  await t.set("activateOnFirst", false);
  await t.g(`await St.commit(n => { for ( const p of Object.values(n.puppets) ) p.eye = false; n.stage = "stopped"; }); return true`);
  await addLabelled(t, ["New4"]);
  s = await t.state();
  t.check("setting off: eye closed, the stage stays Stopped", Object.values(s.puppets).find(p => p.autoLabel === "New4")?.eye === false && s.stage === "stopped");
});

test(["PAT-32c", "PAT-35e"], "nobody showing while Paused: the new puppet opens its eye in the queued stage only; the pause stays", async t => {
  await t.set("activateOnFirst", false);
  await addLabelled(t, ["Off1"]);
  await t.g(`await S.showStage(); await S.pauseStage(); return true`); await t.sleep(400);
  await t.set("activateOnFirst", true);
  await addLabelled(t, ["New1"]);
  const s = await t.state();
  t.check("its eye opened in the queued stage", Object.values(s.puppets).find(p => p.autoLabel === "New1")?.eye === true);
  t.check("still paused, and players' frozen copy doesn't have it", s.paused === true && s.stage === "showing" && !Object.values(s.live?.puppets ?? {}).some(p => p.autoLabel === "New1"), `${s.paused} ${s.stage}`);
});

test(["PAT-32c", "PAT-18d"], "adding several at once when nobody is showing: one enabled per spot, the rest disabled; one that's already on stage is skipped", async t => {
  await t.set("activateOnFirst", true);
  const r = await t.g(`return await S.addPuppets(Array.from({ length: 8 }, (_, i) => ({ img: "icons/svg/mystery-man.svg", label: "B" + (i + 1) })).concat([{ img: "icons/svg/mystery-man.svg", label: "B1" }]))`);
  const s = await t.state();
  t.check("8 added, the repeat of B1 reported as already on stage", r.ids.length === 8 && r.already.length === 1 && r.already[0].name === "B1", JSON.stringify(r));
  t.check("6 showing: one per spot", r.showing === 6 && eyes(s) === 6 && s.spots.every(q => q.filter(id => s.puppets[id].eye).length === 1), JSON.stringify(s.spots.map(q => q.map(id => s.puppets[id].eye))));
  t.check("the stage went live", s.stage === "showing");
});

test(["PAT-18a", "PAT-18b", "PAT-18c"], "token HUD, several selected: the prompt (title, two buttons side by side, nothing else); Add to existing adds them all, left to right, with one notice", async t => {
  await t.set("activateOnFirst", false);
  const ids = await makeTokens(t, 4);
  await t.g(`await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Already" }); return true`);
  await t.clearNotes(t.gm);
  const tip = await (async () => { await selectAndHud(t, ids, [0, 1, 2], 1); return t.g(`return document.querySelector("#token-hud .pat-add-to-stage")?.dataset.tooltip`); })();
  t.check("the HUD button's tooltip names the shortcut", tip === "Add to stage (Shift+click: show in a new stage)", tip);
  await clickHudAdd(t); await t.sleep(700);
  const p = await prompt(t);
  t.check("the prompt opens, titled 'Add 3 tokens to the stage'", p?.title === "Add 3 tokens to the stage", JSON.stringify(p));
  t.check("two buttons: 'Add to existing Untitled stage' and 'Show all in a new stage'", p?.buttons?.join(" | ") === "Add to existing Untitled stage | Show all in a new stage", JSON.stringify(p?.buttons));
  t.check("the two buttons sit side by side in a wide window", p?.layout?.sideBySide && p.layout.width >= 500, JSON.stringify(p?.layout));
  t.check("just the two buttons: no text and no checkbox", p && !p.box && !p.layout?.text, JSON.stringify(p));
  await choose(t, "existing");
  const s = await t.state();
  const labels = Object.values(s.puppets).map(p => p.autoLabel);
  t.check("the three selected tokens were added to the current stage", ["Multi 1", "Multi 2", "Multi 3"].every(l => labels.includes(l)) && !labels.includes("Multi 4"), labels.join(","));
  const w = await where(t);
  t.check("taken left to right by the fill order: Multi 1 → 6, Multi 2 → 2, Multi 3 → 3 (after Already in 1)", w["Multi 1"] === 6 && w["Multi 2"] === 2 && w["Multi 3"] === 3, JSON.stringify(w));
  const notes = await t.notes(t.gm);
  t.check("one notice for all of them", notes.filter(n => /Untitled: 3 added/.test(n)).length === 1, notes.join(" | "));
  await dropTokens(t);
});

test(["PAT-18a", "PAT-18c"], "token HUD, one token: no prompt, added straight away; right-clicking a token that isn't selected picks just that one", async t => {
  await t.set("activateOnFirst", false);
  const ids = await makeTokens(t, 3);
  await selectAndHud(t, ids, [0, 1], 2);                                          // HUD on Multi 3, which isn't selected
  await clickHudAdd(t); await t.sleep(900);
  t.check("no prompt", !(await prompt(t)));
  const labels = Object.values((await t.state()).puppets).map(p => p.autoLabel);
  t.check("only the right-clicked token was added", labels.join() === "Multi 3", labels.join());
  await dropTokens(t);
});

test(["PAT-18b", "PAT-32c"], "Add to existing is a plain add: Stopped with nobody showing (setting on, a backdrop up), they arrive disabled and the stage stays Stopped with its backdrop; Live with nobody showing, still disabled", async t => {
  await t.set("activateOnFirst", false);
  await t.g(`await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Off1" }); await S.addBackdrop("icons/svg/skull.svg", { show: true }); return true`);
  await t.set("activateOnFirst", true);
  const ids = await makeTokens(t, 3);
  await selectAndHud(t, ids, [0, 1, 2], 0);
  await clickHudAdd(t); await t.sleep(700);
  await choose(t, "existing");
  let s = await t.state();
  const bd = s.backdrops[0]?.id;
  t.check("Stopped, nobody showing: all three added, every eye closed", Object.values(s.puppets).filter(p => /^Multi /.test(p.autoLabel)).length === 3 && eyes(s) === 0, JSON.stringify(Object.values(s.puppets).map(p => [p.autoLabel, p.eye])));
  t.check("…the stage stays Stopped and its backdrop stays selected", s.stage === "stopped" && s.activeBackdrop === bd, `${s.stage} ${s.activeBackdrop}`);
  const w = await where(t);
  t.check("…in the fill order after Off1 (spot 1): Multi 1 → 6, Multi 2 → 2, Multi 3 → 3", w["Multi 1"] === 6 && w["Multi 2"] === 2 && w["Multi 3"] === 3, JSON.stringify(w));
  // Live, a backdrop up, nobody showing: still added disabled.
  await t.g(`await St.commit(n => { for ( const id of Object.keys(n.puppets) ) if ( /^Multi /.test(n.puppets[id].autoLabel) ) { delete n.puppets[id]; n.spots = n.spots.map(q => q.filter(x => x !== id)); } n.stage = "showing"; }); return true`);
  await selectAndHud(t, ids, [0, 1, 2], 0);
  await clickHudAdd(t); await t.sleep(700);
  await choose(t, "existing");
  s = await t.state();
  t.check("Live, nobody showing: added with eyes closed; the stage stays Live with its backdrop", eyes(s) === 0 && s.stage === "showing" && s.activeBackdrop === bd, `${eyes(s)} ${s.stage} ${s.activeBackdrop}`);
  await dropTokens(t);
});

test(["PAT-18d", "PAT-18c", "STG-12", "STG-09"], "Shift+click with 8 selected: a new live stage, no prompt, 6 showing (one per spot) and 2 waiting, no backdrop; the old stage keeps its puppets", async t => {
  await t.set("activateOnFirst", false);
  await g(t, `await ST.renameStage(ST.currentStage().id, "Tavern"); await ST.settled(); return true`);
  await t.g(`await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Barkeep" }); await S.addBackdrop("icons/svg/skull.svg", { show: true }); return true`);
  await g(t, `await ST.saveCurrent(); await ST.settled(); return true`);
  const ids = await makeTokens(t, 8);
  await t.clearNotes(t.gm);
  await selectAndHud(t, ids, [0, 1, 2, 3, 4, 5, 6, 7], 3);
  await clickHudAdd(t, true); await t.sleep(2500);
  t.check("no prompt", !(await prompt(t)));
  const s = await t.state();
  const cur = await g(t, `await ST.settled(); return { name: ST.currentStage()?.name, tavern: !!ST.stageByName("Tavern"), tavernPuppets: Object.values(JSON.parse(ST.stageByName("Tavern").saved).puppets).map(p => p.autoLabel) }`);
  t.check("a new stage with an automatic name is current", cur.name === "Untitled", JSON.stringify(cur));
  t.check("…and the old Tavern stage keeps its puppet", cur.tavern && cur.tavernPuppets.join() === "Barkeep", JSON.stringify(cur));
  t.check("it's live", s.stage === "showing" && !s.paused, `${s.stage} ${s.paused}`);
  t.check("all 8 tokens are on it, nothing else", Object.keys(s.puppets).length === 8 && Object.values(s.puppets).every(p => /^Multi /.test(p.autoLabel)));
  t.check("6 showing, one per spot; 2 waiting disabled", eyes(s) === 6 && s.spots.every(q => q.filter(id => s.puppets[id].eye).length === 1), JSON.stringify(s.spots.map(q => q.map(id => s.puppets[id].eye))));
  t.check("no backdrop", s.activeBackdrop === null, String(s.activeBackdrop));
  const notes = await t.notes(t.gm);
  t.check("one notice: 'Untitled is live: 8 added, 6 showing'", notes.some(n => /Untitled is live: 8 added, 6 showing/.test(n)), notes.join(" | "));
  await dropTokens(t);
});

test(["PAT-18d", "STG-16"], "Show all in a new stage from the prompt while another stage is Live: players switch to the new stage", async t => {
  await t.set("activateOnFirst", false);
  await g(t, `await ST.renameStage(ST.currentStage().id, "Tavern"); await ST.settled(); return true`);
  await t.addPuppets(1, { prefix: "Tav", eye: true });
  await t.g(`await S.showStage(); return true`); await t.sleep(1200);
  const ids = await makeTokens(t, 2);
  await selectAndHud(t, ids, [0, 1], 0);
  await clickHudAdd(t); await t.sleep(700);
  await choose(t, "new"); await t.sleep(1200);
  const s = await t.state();
  const cur = await g(t, `await ST.settled(); return { name: ST.currentStage()?.name, live: ST.liveStage()?.name }`);
  t.check("the new stage is current and live (players see it)", cur.name === cur.live && cur.name !== "Tavern" && s.stage === "showing" && !s.paused, JSON.stringify(cur));
  t.check("both tokens show on it", eyes(s) === 2 && Object.values(s.puppets).every(p => /^Multi /.test(p.autoLabel)), JSON.stringify(Object.values(s.puppets).map(p => [p.autoLabel, p.eye])));
  const seen = await t.p(`await new Promise(r => setTimeout(r, 1500)); return R.stageSnapshot().puppets.filter(p => p.visible && !p.cameo).length`);
  t.check("the player's screen shows the two new puppets", seen === 2, String(seen));
  await dropTokens(t);
});
