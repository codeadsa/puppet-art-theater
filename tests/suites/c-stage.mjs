// The stage's rules: spots, fill order, eyes, moving, removing, clearing, hiding, labels and identity (§3, §4).
import { test, suite } from "../lib/harness.mjs";
suite("c-stage");

const where = t => t.g(`const s = St.getState(); return Object.fromEntries(Object.values(s.puppets).map(p => [p.autoLabel || p.label || p.id, s.spots.findIndex(q => q.includes(p.id)) + 1]))`);
const addLabelled = (t, labels) => t.g(`const out = {}; for ( const l of ${JSON.stringify(labels)} ) out[l] = await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: l }); return out`);

test(["PAT-30", "PAT-32", "PAT-30a"], "six spots, four per queue, twenty-four in all", async t => {
  await t.set("activateOnFirst", false);
  const s = await t.state();
  t.check("the stage has 6 spots", s.spots.length === 6, String(s.spots.length));
  const ids = await t.g(`const out = []; for ( let i = 0; i < 25; i++ ) out.push(await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Q" + i })); return out`);
  const st = await t.state();
  t.check("24 puppets fit, every queue holds exactly 4", st.spots.every(q => q.length === 4) && Object.keys(st.puppets).length === 24, st.spots.map(q => q.length).join(","));
  t.check("the 25th is refused", ids[24] === null && ids.slice(0, 24).every(Boolean), String(ids[24]));
  t.check("the player is told the stage is full", (await t.notes(t.gm)).some(n => /full/i.test(n)), (await t.notes(t.gm)).join(" | "));
});

test(["PAT-32a", "PAT-32b", "PAT-32d"], "fill order 1,6,2,3,4,5 then left to right; gaps and the pointer (spec example)", async t => {
  await t.set("activateOnFirst", false);
  const ids = await addLabelled(t, ["A", "B", "C", "D", "E", "F", "G"]);
  let w = await where(t);
  t.check("A–F go to spots 1, 6, 2, 3, 4, 5", JSON.stringify(["A", "B", "C", "D", "E", "F"].map(k => w[k])) === "[1,6,2,3,4,5]", JSON.stringify(w));
  t.check("G queues in spot 1 (first left-to-right pass starts at spot 1)", w.G === 1);
  await t.g(`await S.removePuppet(${JSON.stringify(ids.E)}); return true`);
  const more = await addLabelled(t, ["H", "I"]);
  w = await where(t);
  t.check("H fills the gap in spot 4", w.H === 4, JSON.stringify(w));
  t.check("I carries on left to right from after G → spot 2, not back to 1", w.I === 2, JSON.stringify(w));
  t.check("removals and gap-filling don't move the pointer (I went where the pointer was)", w.I === 2);
});

test(["PAT-32c", "PAT-32e"], "first puppet on an empty stage goes live; the backdrop rule", async t => {
  t.check("Activate-on-first defaults to on", await t.g(`return game.settings.get(MOD, "activateOnFirst")`) === true);
  // Stopped stage with a backdrop picked: the first puppet goes live WITHOUT the old backdrop.
  await t.g(`const b = await S.addBackdrop("icons/svg/skull.svg", { show: true }); await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "First" }); return b`);
  let s = await t.state(); let p = Object.values(s.puppets)[0];
  t.check("stopped: goes to spot 1, eye open, stage Showing", s.spots[0].includes(p.id) && p.eye === true && s.stage === "showing");
  t.check("stopped: the old backdrop is hidden first", s.activeBackdrop === null, String(s.activeBackdrop));
  // Showing stage with a backdrop (slideshow): the backdrop stays.
  await t.g(`await St.commit(n => { n.puppets = {}; n.spots = n.spots.map(() => []); n.pointer = null; n.stage = "showing"; }); await S.setActiveBackdrop(St.getState().backdrops[0].id); await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Second" }); return true`);
  s = await t.state(); p = Object.values(s.puppets)[0];
  t.check("showing: its eye opens and the backdrop on screen stays", p.eye === true && s.activeBackdrop === s.backdrops[0].id, `active ${s.activeBackdrop}`);
  // Setting off: added like any other.
  await t.set("activateOnFirst", false);
  await t.g(`await St.commit(n => { n.puppets = {}; n.spots = n.spots.map(() => []); n.pointer = null; n.stage = "stopped"; }); await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Third" }); return true`);
  s = await t.state(); p = Object.values(s.puppets)[0];
  t.check("setting off: eye closed and the stage stays Stopped", p.eye === false && s.stage === "stopped");
});

test(["PAT-32f", "PAT-35c", "PAT-34a", "PAT-34b", "PAT-31"], "new puppets start disabled; the eye shows one per spot and never starts the stage", async t => {
  await t.set("activateOnFirst", false);
  const ids = await addLabelled(t, ["A", "B", "C", "D", "E", "F", "G"]);          // G queues with A in spot 1
  let s = await t.state();
  t.check("every new puppet's eye starts closed", Object.values(s.puppets).every(p => p.eye === false));
  await t.g(`await S.toggleEye(${JSON.stringify(ids.A)}); return true`);
  await t.g(`await S.toggleEye(${JSON.stringify(ids.G)}); return true`);
  s = await t.state();
  t.check("opening G closes A (one shown per spot)", s.puppets[ids.G].eye === true && s.puppets[ids.A].eye === false);
  await t.g(`await S.toggleEye(${JSON.stringify(ids.G)}); return true`);
  s = await t.state();
  t.check("clicking the open eye leaves the spot showing nobody", !s.puppets[ids.G].eye && !s.puppets[ids.A].eye);
  t.check("changing eyes never switches the stage to Showing", s.stage === "stopped", s.stage);
});

test(["PAT-33", "PAT-33a", "PAT-33b"], "dragging: any spot/position, full spots refuse outsiders, an open eye is kept", async t => {
  await t.set("activateOnFirst", false);
  const ids = await t.g(`const out = []; for ( let i = 0; i < 24; i++ ) out.push(await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Q" + i })); return out`);
  let s = await t.state();
  const inSpot2 = s.spots[1][0], inSpot1 = s.spots[0];
  const refused = await t.g(`return await S.movePuppet(${JSON.stringify(inSpot2)}, 0, 0)`);
  t.check("a full spot refuses a puppet from another spot", refused === false);
  const reorder = await t.g(`return await S.movePuppet(${JSON.stringify(inSpot1[0])}, 0, 5)`);
  s = await t.state();
  t.check("reordering within a full spot is allowed", reorder === true && s.spots[0].at(-1) === inSpot1[0], s.spots[0].join(","));
  // open-eye move
  await t.g(`await St.commit(n => { for ( const q of n.spots ) q.length = 0; n.puppets = {}; }); return true`);
  const [a, b, c] = Object.values(await addLabelled(t, ["A", "B", "C"]));
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); await S.toggleEye(${JSON.stringify(b)}); return true`);   // A spot1 open, B spot6 open
  await t.g(`await S.movePuppet(${JSON.stringify(a)}, 5, 0); return true`);
  s = await t.state();
  t.check("moving an open-eyed puppet keeps its eye open", s.puppets[a].eye === true && s.spots[5].includes(a));
  t.check("…and the target spot's shown puppet is disabled", s.puppets[b].eye === false);
  await t.g(`await S.movePuppet(${JSON.stringify(c)}, 2, 0); return true`);
  s = await t.state();
  t.check("a closed-eye puppet moves silently (stays closed)", s.puppets[c].eye === false && s.spots[2].includes(c));
  const same = await t.g(`const before = JSON.stringify(St.getState().puppets); await S.movePuppet(${JSON.stringify(a)}, 5, 0); return JSON.stringify(St.getState().puppets) === before`);
  t.check("moving within the same spot changes no eyes", same);
});

test(["PAT-34d", "PAT-53b"], "removing a puppet: no confirmation, its spotlight and held talk go with it", async t => {
  await t.set("activateOnFirst", false);
  const ids = Object.values(await addLabelled(t, ["A", "B", "C"]));
  await t.g(`await S.toggleEye(${JSON.stringify(ids[0])}); await S.toggleEye(${JSON.stringify(ids[1])}); await S.toggleSpotlight(${JSON.stringify(ids[0])}); await S.toggleSpotlight(${JSON.stringify(ids[1])}); SP.toggleHeld(${JSON.stringify(ids[0])}); return true`);
  t.check("A is the held speaker before removal", await t.g(`return SP.heldSpeaker()`) === ids[0]);
  await t.clearNotes(t.gm);
  await t.g(`await S.removePuppet(${JSON.stringify(ids[0])}); return true`);
  const s = await t.state();
  t.check("A is gone", !s.puppets[ids[0]]);
  t.check("no confirmation was asked", (await t.confirms()).length === 0);
  t.check("the hold ends and nobody takes over", await t.g(`return SP.heldSpeaker()`) === null);
  t.check("B's spotlight is untouched", s.puppets[ids[1]].spotlight === true);
});

test(["PAT-35", "PAT-35a", "PAT-71k", "PAT-53b"], "Hide stage changes only the stage state; Show → Hide → Show comes back the same", async t => {
  await t.set("activateOnFirst", false);
  const [a] = Object.values(await addLabelled(t, ["A", "B"]));
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); await S.toggleSpotlight(${JSON.stringify(a)}); SP.toggleHeld(${JSON.stringify(a)}); await S.setPuppet(${JSON.stringify(a)}, { emotion: "happy" });
    const b = await S.addBackdrop("icons/svg/skull.svg", { show: true }); await S.showStage(); return b`);
  const strip = s => { const c = JSON.parse(JSON.stringify(s)); delete c.stage; delete c.rev; return JSON.stringify(c); };
  const before = strip(await t.state());
  await t.g(`await S.hideStage(); return true`);
  let s = await t.state();
  t.check("Hide stage → Stopped", s.stage === "stopped");
  t.check("…and nothing else changed (backdrop, eyes, spotlights, emotion)", strip(s) === before);
  t.check("…the held speaker is kept", await t.g(`return SP.heldSpeaker()`) === a);
  await t.g(`await S.showStage(); return true`);
  s = await t.state();
  t.check("Show stage brings back the same stage", s.stage === "showing" && strip(s) === before);
  t.check("PAT-35a: Show stage works with no backdrop (puppets over the map)", await t.g(`await S.hideBackdrop(); await S.hideStage(); await S.showStage(); const s = St.getState(); return s.stage === "showing" && s.activeBackdrop === null`));
});

test(["PAT-35d"], "the five clear buttons: what they clear, and which ones ask first", async t => {
  await t.set("activateOnFirst", false);
  const ids = Object.values(await addLabelled(t, ["A", "B"]));
  const setup = `await S.toggleEye(${JSON.stringify(ids[0])}); await S.toggleSpotlight(${JSON.stringify(ids[0])}); await S.setPuppet(${JSON.stringify(ids[0])}, { emotion: "rage" });
    await S.addBackdrop("icons/svg/skull.svg", { show: true }); await S.showStage(); return true`;
  await t.g(setup);
  await t.clearNotes(t.gm);
  await t.g(`await S.clearEmotions(); return true`);
  let s = await t.state();
  t.check("Clear emotions: emotions gone, nothing else changed, no question", !Object.values(s.puppets).some(p => p.emotion) && s.puppets[ids[0]].eye && s.puppets[ids[0]].spotlight && s.stage === "showing" && !(await t.confirms()).length);
  await t.g(`await S.clearSpotlights(); return true`);
  s = await t.state();
  t.check("Clear spotlights: spotlights off, no question", !Object.values(s.puppets).some(p => p.spotlight) && !(await t.confirms()).length);
  await t.g(`window.__confirmAnswer = false; await S.clearPuppets(); return true`);
  s = await t.state();
  t.check("Clear puppets asks first (and 'no' changes nothing)", (await t.confirms()).length === 1 && Object.keys(s.puppets).length === 2);
  await t.g(`window.__confirmAnswer = true; await S.clearPuppets(); return true`);
  s = await t.state();
  t.check("Clear puppets (yes): roster empty; backdrops and stage state untouched", !Object.keys(s.puppets).length && s.spots.every(q => !q.length) && s.stage === "showing" && s.activeBackdrop && s.backdrops.length === 1);
  await t.clearNotes(t.gm);
  await t.g(`window.__confirmAnswer = true; await S.clearBackdrops(); return true`);
  s = await t.state();
  t.check("Clear backdrops asks first", (await t.confirms()).length === 1);
  t.check("Clear backdrops: row emptied, none active, the stage state untouched", !s.backdrops.length && s.activeBackdrop === null && s.stage === "showing");
  const row = await t.g(`return S.backdropRow().map(b => b.id)`);
  t.check("…the pinned default stays in the row", row.includes("default"), row.join(","));
  await t.g(`${setup.replace(`await S.toggleEye(${JSON.stringify(ids[0])});`, "")}`.replace("return true", "return true"));
  await t.g(`await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Z" }); return true`);
  await t.clearNotes(t.gm);
  await t.g(`await S.clearAll(); return true`);
  s = await t.state();
  t.check("Clear all asks first", (await t.confirms()).length === 1);
  t.check("Clear all: puppets and backdrops cleared, stage Stopped, default stays", !Object.keys(s.puppets).length && !s.backdrops.length && s.activeBackdrop === null && s.stage === "stopped");
  t.check("PAT-35d: a fresh roster starts the fill order over (next puppet → spot 1)", await t.g(`const id = await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "N" }); return St.getState().spots[0].includes(id)`));
});

test(["PAT-35g"], "Hide puppets / Show puppets is its own switch", async t => {
  await t.set("activateOnFirst", false);
  const [a, b] = Object.values(await addLabelled(t, ["A", "B"]));
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); await S.toggleEye(${JSON.stringify(b)}); await S.showStage(); return true`);
  await t.sleep(1500);
  t.check("puppets are drawn before hiding", (await t.snap()).puppets.filter(p => p.visible).length === 2);
  await t.g(`await S.togglePuppetsHidden(true); return true`);
  await t.sleep(1800);
  const s = await t.state();
  t.check("hidden: eyes and spots are kept", s.puppetsHidden === "all" && s.puppets[a].eye && s.puppets[b].eye);
  t.check("hidden: nothing is drawn", (await t.snap()).puppets.filter(p => p.visible).length === 0);
  await t.g(`await S.hideStage(); await S.showStage(); return true`);
  await t.sleep(1500);
  t.check("Hide all → Show stage doesn't bring them back", (await t.state()).puppetsHidden === "all" && (await t.snap()).puppets.filter(p => p.visible).length === 0);
  await t.g(`await S.togglePuppetsHidden(false); return true`);
  await t.sleep(1800);
  t.check("Show puppets brings both back as they were", (await t.snap()).puppets.filter(p => p.visible).length === 2);
});

test(["PAT-36", "PAT-70"], "the roster is saved and survives a reload", async t => {
  await t.set("activateOnFirst", false);
  const [a] = Object.values(await addLabelled(t, ["A", "B", "C"]));
  await t.g(`await S.toggleEye(${JSON.stringify(a)}); await S.setPuppet(${JSON.stringify(a)}, { mirror: true, emotion: "love", label: "Typed" }); await S.toggleSpotlight(${JSON.stringify(a)}); return true`);
  const before = JSON.stringify(await t.g(`const s = St.getState(); return Object.values(s.puppets).map(p => [p.autoLabel, p.label, p.eye, p.mirror, p.emotion, p.spotlight, s.spots.findIndex(q => q.includes(p.id))]).sort()`));
  await t.sleep(800);
  await t.gm.go(`${(await import("../lib/drv.mjs")).BASE}/game`);
  await t.gm.until("window.game?.ready === true", 120000);
  await t.sleep(2500);
  const after = JSON.stringify(await t.g(`const s = St.getState(); return Object.values(s.puppets).map(p => [p.autoLabel, p.label, p.eye, p.mirror, p.emotion, p.spotlight, s.spots.findIndex(q => q.includes(p.id))]).sort()`));
  t.check("after F5 the roster, spots, eyes, mirror, labels, emotions and spotlights are the same", before === after, `${before}\n${after}`);
  const { prep } = await import("../lib/harness.mjs");
  await prep(t.gm);
  await t.gm.ev(`for ( const a of foundry.applications.instances.values() ) if ( a.constructor.name === "UserConfig" ) await a.close(); const n = document.getElementById("notifications"); if ( n ) n.style.display = "none"; return true`);
});

test(["PAT-20"], "a puppet holds everything the spec lists", async t => {
  await t.set("activateOnFirst", false);
  await t.g(`await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); return true`);
  const p = Object.values((await t.state()).puppets)[0];
  for ( const k of ["img", "autoLabel", "label", "actorUuid", "tokenUuid", "eye", "emotion", "played", "mirror", "hideLabel", "spotlight"] ) t.check(`has '${k}'`, k in p, JSON.stringify(Object.keys(p)));
  t.check("its spot is held in the spot lists", (await t.state()).spots.flat().includes(p.id));
});

test(["PAT-2", "PAT-12"], "any image can become a puppet", async t => {
  await t.set("activateOnFirst", false);
  const id = await t.g(`return await S.addPuppet({ img: "icons/svg/skull.svg" })`);
  t.check("a plain picture (no actor, no token) was added", !!id && (await t.state()).puppets[id]?.img === "icons/svg/skull.svg");
});

test(["PAT-19", "PAT-12"], "Add to stage opens Backstage if it isn't open", async t => {
  await t.set("activateOnFirst", false);
  t.check("Backstage starts closed", !(await t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage")`)));
  await t.g(`const { addToStage } = await import("/modules/puppet-art-theater/scripts/actions.js"); await addToStage({ img: "icons/svg/skull.svg", label: "Opener" }); return true`);
  await t.sleep(800);
  t.check("Backstage is now open", await t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage" && a.rendered)`));
});

test(["PAT-15c", "PAT-21a", "PAT-21b", "PAT-25"], "labels and identity from tokens and actors", async t => {
  await t.set("activateOnFirst", false);
  const tok = await t.g(`const t = tokOf("Hero One"); return { img: t.actor.img, tokenImg: t.texture.src, name: t.name, proto: t.actor.prototypeToken.name }`);
  const src = await t.g(`return api.sourceFromToken(tokOf("Hero One"))`);
  t.check("a token puppet uses the actor's PORTRAIT, not the token art", src.img === tok.img && src.img !== tok.tokenImg, `${src.img} vs token ${tok.tokenImg}`);
  t.check("its label is the TOKEN name", src.label === tok.name, src.label);
  const aSrc = await t.g(`return api.sourceFromActor(game.actors.getName("Hero One"))`);
  t.check("from an actor sheet/sidebar the label is the prototype token name", aSrc.label === tok.proto, aSrc.label);
  const id1 = await t.g(`return await S.addPuppet(api.sourceFromToken(tokOf("Hero One")))`);
  await t.clearNotes(t.gm);
  const id2 = await t.g(`return await S.addPuppet(api.sourceFromActor(game.actors.getName("Hero One")))`);
  t.check("same actor + same name → no copy, the existing puppet is returned", id1 === id2 && Object.keys((await t.state()).puppets).length === 1);
  t.check("…and a notice says it's already on stage", (await t.notes(t.gm)).some(n => /already/i.test(n)), (await t.notes(t.gm)).join(" | "));
  const g = await addLabelled(t, ["Goblin 1", "Goblin 2", "Goblin 1"]);
  t.check("'Goblin 1' and 'Goblin 2' are separate puppets; a second 'Goblin 1' isn't added", g["Goblin 1"] && g["Goblin 2"] && g["Goblin 1"] !== g["Goblin 2"] && Object.keys((await t.state()).puppets).length === 3);
});

test(["PAT-21", "PAT-21b", "PAT-21d"], "name labels: master switch, per-puppet Hide label, ignoring the token's Display Name", async t => {
  await t.set("activateOnFirst", false);
  const id = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(1800);
  let p = (await t.snap()).puppets.find(x => x.id === id);
  t.check("label shows the token name when on", p?.label.visible && p.label.text === "Hero One", JSON.stringify(p?.label));
  await t.g(`const t = tokOf("Hero One"); await t.update({ displayName: 0 }); return true`);
  await t.sleep(600);
  p = (await t.snap()).puppets.find(x => x.id === id);
  t.check("PAT-21b: the token's own 'Display Name: Never' is ignored", p?.label.visible === true);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { hideLabel: true }); return true`);
  await t.sleep(600);
  t.check("Hide label hides just that puppet's label", (await t.snap()).puppets.find(x => x.id === id).label.visible === false);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { hideLabel: false }); return true`);
  await t.set("showLabels", false);
  await t.sleep(800);
  t.check("the master switch off hides every label", (await t.snap()).puppets.find(x => x.id === id).label.visible === false);
  await t.g(`await tokOf("Hero One").update({ displayName: 20 }); return true`);
});

test(["PAT-21c", "PAT-21d"], "labels follow token renames until you type your own", async t => {
  await t.set("activateOnFirst", false);
  const id = await t.g(`return await S.addPuppet(api.sourceFromToken(tokOf("Hero One")))`);
  try {
    await t.g(`await tokOf("Hero One").update({ name: "Hooded Figure" }); return true`);
    await t.sleep(1200);
    t.check("renaming the token updates the label", (await t.state()).puppets[id].autoLabel === "Hooded Figure", (await t.state()).puppets[id].autoLabel);
    t.check("a rename doesn't change the picture (only a new portrait does, PAT-21e)", (await t.state()).puppets[id].img === (await t.g(`return tokOf("Hero One").actor.img`)));
    await t.g(`await S.setPuppet(${JSON.stringify(id)}, { label: "My Own" }); return true`);
    await t.g(`await tokOf("Hero One").update({ name: "Lord Kestrel" }); return true`);
    await t.sleep(1200);
    let p = (await t.state()).puppets[id];
    t.check("a typed label no longer follows renames", p.label === "My Own" && p.autoLabel === "Hooded Figure", `${p.label} / ${p.autoLabel}`);
    await t.g(`await S.setPuppet(${JSON.stringify(id)}, { label: null }); return true`);
    p = (await t.state()).puppets[id];
    t.check("emptying the field goes back to the automatic label", p.label === null);
  } finally { await t.g(`const t = canvas.scene.tokens.find(t => t.actor?.name === "Hero One"); await t.update({ name: "Hero One" }); return true`); }
});

test(["PAT-41a", "PAT-34e", "PAT-41"], "emotions: 'played' is tracked; hiding keeps the choice; <clear> ends the hidden state", async t => {
  await t.set("activateOnFirst", false);
  const id = (await addLabelled(t, ["E"])).E;
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "rage" }); return true`);
  let p = (await t.state()).puppets[id];
  t.check("a new emotion starts 'not played yet'", p.emotion === "rage" && p.played === false);
  await t.g(`await S.toggleEmotion(${JSON.stringify(id)}); return true`);
  p = (await t.state()).puppets[id];
  t.check("the badge toggle hides the emotion but keeps the choice", p.emotionOff === true && p.emotion === "rage");
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "sad" }); return true`);
  p = (await t.state()).puppets[id];
  t.check("while hidden, choosing another only changes the choice (stays hidden)", p.emotionOff === true && p.emotion === "sad");
  await t.g(`await S.toggleEmotion(${JSON.stringify(id)}); return true`);
  p = (await t.state()).puppets[id];
  t.check("showing it again plays it again (played reset)", p.emotionOff === false && p.played === false);
  await t.g(`await S.toggleEmotion(${JSON.stringify(id)}); await S.setPuppet(${JSON.stringify(id)}, { emotion: "" }); return true`);
  p = (await t.state()).puppets[id];
  t.check("<clear> ends the hidden state", p.emotion === "" && p.emotionOff === false);
});
