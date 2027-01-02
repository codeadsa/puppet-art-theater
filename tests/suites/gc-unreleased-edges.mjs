// Edge cases for everything since 1.3.1 (not yet released): the masked Add to stage icon, several tokens at once
// (PAT-18a–d), "nobody showing" and the Fill order (PAT-32c/f/g), the Hide menu while Stopped (PAT-35h), the stage-full
// notice, one visible eye (PAT-46d), compendium actors in Add puppet (PAT-34h) and creatures dropped on spots (PAT-65l).
// The happy paths are in gb-multi-add, v-hide, p-face-marker and x-addpuppet; these are the corners around them.
import { test, suite } from "../lib/harness.mjs";
suite("gc-unreleased-edges");

const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stages.js");`;
const FD = `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js");`;
const FA = `const FA = await import("/modules/puppet-art-theater/scripts/face-art.js");`;
const g = (t, code) => t.g(`${ST} ${code}`);
const MULTI = ".pat-multi-window", ADDW = ".pat-addpup-window", HIDE = '.pat-menu[data-menu="hide"]';
const BOXED = "pat-test-art/boxed.png";
const eyes = s => Object.values(s.puppets).filter(p => p.eye).length;
const rect = (page, sel) => page.ev(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
const entryOf = (t, img) => t.g(`return foundry.utils.deepClone(game.settings.get(MOD, "faceData")?.[${JSON.stringify(img)}] ?? null)`);
const putEntry = (t, img, e) => t.g(`const d = foundry.utils.deepClone(game.settings.get(MOD, "faceData") ?? {}); if ( ${JSON.stringify(e)} ) d[${JSON.stringify(img)}] = ${JSON.stringify(e)}; else delete d[${JSON.stringify(img)}]; await game.settings.set(MOD, "faceData", d); return true`);

/* ---------- helpers ---------- */

async function openBs(t) {
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000);
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`);
  await t.sleep(500);
}
/** Tokens on the scene from NPC A's actor, in a row left to right; `names` gives each its name. */
async function makeTokens(t, names) {
  await dropTokens(t);
  return t.g(`const a = game.actors.find(x => x.name === "NPC A"); const gs = canvas.grid.size; const names = ${JSON.stringify(names)};
    const data = names.map((n, i) => ({ name: n, actorId: a.id, actorLink: false, x: gs * (2 + (i % 13)), y: gs * (2 + Math.floor(i / 13)), texture: { src: a.prototypeToken.texture.src } }));
    const docs = await canvas.scene.createEmbeddedDocuments("Token", data);
    await new Promise(r => setTimeout(r, 600));
    return data.map(w => docs.find(d => (d.x === w.x) && (d.y === w.y)).id)`);   // in the order asked for (Foundry returns them in any order)
}
const dropTokens = t => t.g(`const old = canvas.scene.tokens.filter(d => /^(Multi|Edge) /.test(d.name)).map(d => d.id); if ( old.length ) await canvas.scene.deleteEmbeddedDocuments("Token", old); return true`);
async function selectAndHud(t, ids, pick, hudIndex) {
  await t.g(`canvas.tokens.releaseAll(); const ids = ${JSON.stringify(ids)};
    for ( const i of ${JSON.stringify(pick)} ) canvas.tokens.get(ids[i]).control({ releaseOthers: false });
    canvas.hud.token.bind(canvas.tokens.get(ids[${hudIndex}])); await new Promise(r => setTimeout(r, 700)); return true`);
}
const clickHudAdd = (t, shift = false) => t.g(`const b = document.querySelector("#token-hud .pat-add-to-stage"); if ( !b ) return false;
  b.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, shiftKey: ${shift} })); return true`);
const choose = async (t, action) => { await t.g(`document.querySelector('${MULTI} .form-footer [data-action="${action}"]')?.click(); return true`); await t.sleep(1800); };
const hideItems = t => t.g(`return [...document.querySelectorAll('${HIDE} .pat-menu-items > button, ${HIDE} .pat-menu-items > .pat-menu-row > button')].map(b => b.textContent.replace(/\\s+/g, " ").trim())`);
/** A made-up face entry for the test picture: eyes 80 apart, the mouth 88 below (so a one-eye face's size is also 80). */
const faceEntry = (extra = {}) => ({ v: 4, kind: "face", source: "face", w: 400, h: 600, eyeL: { x: 160, y: 200 }, eyeR: { x: 240, y: 200 }, mouth: { x: 200, y: 288 },
  box: { minX: 110, maxX: 290, minY: 130, maxY: 340 }, top: 130, head: { x: 200, top: 130, size: 180 }, skinL: "#d9a88a", skinR: "#d9a88a", skinDark: null, crop: null, ...extra });
/** Drop Foundry drag data on a spot, at the top (y: "top") or bottom ("bottom") of it, or its middle. */
const dropOn = (t, data, spot, y = "mid") => t.g(`const dt = new DataTransfer(); dt.setData("text/plain", ${JSON.stringify(typeof data === "string" ? data : JSON.stringify(data))});
  const sp = document.querySelector('.pat-spot[data-spot="${spot}"]'); const r = sp.getBoundingClientRect();
  const cy = ${JSON.stringify(y)} === "top" ? r.y + 2 : ${JSON.stringify(y)} === "bottom" ? r.bottom - 2 : r.y + r.height / 2;
  const fire = type => sp.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + r.width / 2, clientY: cy }));
  fire("dragover"); fire("drop"); await new Promise(res => setTimeout(res, 1500)); return true`);
const spotOf = (t, label) => t.g(`const s = St.getState(); const p = Object.values(s.puppets).find(p => p.autoLabel === ${JSON.stringify(label)}); return p ? { spot: s.spots.findIndex(q => q.includes(p.id)), index: s.spots.find(q => q.includes(p.id)).indexOf(p.id), n: Object.values(s.puppets).filter(q => q.autoLabel === ${JSON.stringify(label)}).length } : null`);

/* ---------- the masked Add to stage icon ---------- */

test(["PAT-12"], "the Add to stage icon: art/add-to-stage.svg is served, and the token HUD's icon draws it (a CSS mask, sized like a Font Awesome icon)", async t => {
  const served = await t.g(`const r = await fetch("/modules/puppet-art-theater/art/add-to-stage.svg"); const txt = await r.text(); return { ok: r.ok, svg: /<svg[^>]+viewBox="0 0 640 512"/.test(txt) }`);
  t.check("the SVG is there (viewBox 640 × 512, like Font Awesome's user-plus)", served.ok && served.svg, JSON.stringify(served));
  const icon = await t.g(`const tk = canvas.tokens.placeables.find(x => x.actor?.name === "NPC A"); canvas.hud.token.bind(tk); await new Promise(r => setTimeout(r, 700));
    const i = document.querySelector("#token-hud .pat-add-to-stage .pat-icon-add"); if ( !i ) return null; const cs = getComputedStyle(i, "::before");
    const out = { mask: cs.maskImage || cs.webkitMaskImage, w: parseFloat(cs.width), h: parseFloat(cs.height), fa: i.className }; canvas.hud.token.close(); return out`);
  t.check("the HUD icon is the pat-icon-add class (no Font Awesome glyph)", !!icon && icon.fa === "pat-icon-add", JSON.stringify(icon));
  t.check("…drawn through a mask of add-to-stage.svg, 1.25 : 1 like the old icon", /add-to-stage\.svg/.test(icon?.mask ?? "") && icon.w > 0 && Math.abs((icon.w / icon.h) - 1.25) < 0.05, JSON.stringify(icon));
});

/* ---------- several tokens at once ---------- */

test(["PAT-18b"], "closing the prompt adds nothing", async t => {
  await t.set("activateOnFirst", false);
  const ids = await makeTokens(t, ["Multi 1", "Multi 2"]);
  await selectAndHud(t, ids, [0, 1], 0);
  await clickHudAdd(t); await t.sleep(700);
  t.check("(the prompt opened)", await t.g(`return !!document.querySelector("${MULTI}")`));
  await t.g(`document.querySelector('${MULTI} [data-action="close"]')?.click(); return true`); await t.sleep(800);
  t.check("closed: no puppets, the stage untouched", Object.keys((await t.state()).puppets).length === 0 && (await t.state()).stage === "stopped");
  await dropTokens(t);
});

test(["PAT-18b", "PAT-25"], "Add to existing: a token already on stage and two tokens with the same name are each added once; the notice names what was skipped", async t => {
  await t.set("activateOnFirst", false);
  const ids = await makeTokens(t, ["Edge Goblin", "Edge Goblin", "Edge Wolf"]);
  await t.g(`await S.addPuppet(api.sourceFromToken(canvas.tokens.get(${JSON.stringify(ids[2])}).document)); return true`);
  await t.clearNotes(t.gm);
  await selectAndHud(t, ids, [0, 1, 2], 0);
  await clickHudAdd(t); await t.sleep(700);
  await choose(t, "existing");
  const s = await t.state();
  const count = n => Object.values(s.puppets).filter(p => p.autoLabel === n).length;
  t.check("one Edge Goblin and one Edge Wolf on stage (no doubles)", count("Edge Goblin") === 1 && count("Edge Wolf") === 1, JSON.stringify(Object.values(s.puppets).map(p => p.autoLabel)));
  const notes = await t.notes(t.gm);
  t.check("one notice: '1 added' and '2 already on stage (Edge Goblin, Edge Wolf)'", notes.some(n => /Untitled: 1 added/.test(n) && /2 already on stage \((Edge Goblin, Edge Wolf|Edge Wolf, Edge Goblin)\)/.test(n)), notes.join(" | "));
  await dropTokens(t);
});

test(["PAT-18b", "PAT-35e"], "Add to existing while Paused: they go into the queued stage, disabled; players keep the frozen stage and the pause stays", async t => {
  await t.set("activateOnFirst", false);
  await t.addPuppets(1, { prefix: "Live", eye: true });
  await t.g(`await S.showStage(); await S.pauseStage(); return true`); await t.sleep(900);
  const ids = await makeTokens(t, ["Multi 1", "Multi 2"]);
  await selectAndHud(t, ids, [0, 1], 0);
  await clickHudAdd(t); await t.sleep(700);
  await choose(t, "existing");
  const s = await t.state();
  const added = Object.values(s.puppets).filter(p => /^Multi /.test(p.autoLabel));
  t.check("both in the queued stage, eyes closed", added.length === 2 && added.every(p => !p.eye), JSON.stringify(added.map(p => [p.autoLabel, p.eye])));
  t.check("still paused; the frozen copy players see doesn't have them", s.paused === true && !Object.values(s.live?.puppets ?? {}).some(p => /^Multi /.test(p.autoLabel)));
  await dropTokens(t);
});

test(["PAT-18c", "PAT-18d"], "Shift+click with one token: a new live stage with just that puppet, visible; no prompt", async t => {
  await t.set("activateOnFirst", false);
  await t.g(`await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Old" }); return true`);
  const ids = await makeTokens(t, ["Multi 1"]);
  await selectAndHud(t, ids, [0], 0);
  await clickHudAdd(t, true); await t.sleep(2500);
  t.check("no prompt", !(await t.g(`return !!document.querySelector("${MULTI}")`)));
  const s = await t.state();
  t.check("a live stage with only Multi 1, its eye open", s.stage === "showing" && !s.paused && Object.values(s.puppets).map(p => p.autoLabel).join() === "Multi 1" && eyes(s) === 1, JSON.stringify(Object.values(s.puppets).map(p => [p.autoLabel, p.eye])));
  const stages = await g(t, `await ST.settled(); return ST.listStages().length`);
  t.check("…on a second stage (the first one, with Old, is kept)", stages === 2, String(stages));
  await dropTokens(t);
});

test(["PAT-18d", "PAT-32g"], "Show all in a new stage follows the Fill order: Left to right puts three tokens in spots 1, 2 and 3", async t => {
  await t.set("activateOnFirst", false);
  await t.set("fillOrder", "ltr");
  const ids = await makeTokens(t, ["Multi 1", "Multi 2", "Multi 3"]);
  await selectAndHud(t, ids, [0, 1, 2], 1);
  await clickHudAdd(t, true); await t.sleep(2500);
  const w = await Promise.all(["Multi 1", "Multi 2", "Multi 3"].map(n => spotOf(t, n)));
  t.check("Multi 1 → spot 1, Multi 2 → spot 2, Multi 3 → spot 3", w.map(x => x?.spot).join() === "0,1,2", JSON.stringify(w));
  await dropTokens(t);
});

test(["PAT-18d", "PAT-32"], "Show all in a new stage with 26 tokens: 24 fit (6 showing), the other 2 are named in the notice", async t => {
  await t.set("activateOnFirst", false);
  const names = Array.from({ length: 26 }, (_, i) => `Multi ${String(i + 1).padStart(2, "0")}`);
  const ids = await makeTokens(t, names);
  await t.clearNotes(t.gm);
  await selectAndHud(t, ids, names.map((_, i) => i), 0);
  await clickHudAdd(t, true); await t.sleep(3500);
  const s = await t.state();
  t.check("24 on the new stage, 6 of them showing", Object.keys(s.puppets).length === 24 && eyes(s) === 6, `${Object.keys(s.puppets).length} / ${eyes(s)}`);
  const notes = await t.notes(t.gm);
  t.check("the notice: 24 added, 6 showing, and '2 didn't fit'", notes.some(n => /24 added, 6 showing/.test(n) && /2 didn't fit/.test(n)), notes.join(" | "));
  await dropTokens(t);
});

/* ---------- Hide menu and the full-stage notice ---------- */

test(["PAT-35h", "PAT-35g"], "the Hide menu by state: Stopped with nothing hidden offers just Hide puppets (no Show puppets, no Hide all); Frozen offers Hide all", async t => {
  await t.set("activateOnFirst", false);
  await t.addPuppets(1, { prefix: "H", eye: true });
  await openBs(t);
  let it = await hideItems(t);
  t.check("Stopped, nothing hidden: Hide puppets only", it.length === 1 && it[0].startsWith("Hide puppets"), it.join(" | "));
  await t.g(`await S.showStage(); await S.pauseStage(); return true`); await t.sleep(1000);
  it = await hideItems(t);
  t.check("Frozen: Hide puppets and Hide all", it.some(x => x.startsWith("Hide puppets")) && it.some(x => x.startsWith("Hide all")), it.join(" | "));
});

test(["PAT-32"], "the stage-full notice gives the real number of places (24)", async t => {
  await t.set("activateOnFirst", false);
  await t.g(`for ( let i = 0; i < 24; i++ ) await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "F" + i }); return true`);
  await t.clearNotes(t.gm);
  await t.g(`await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "F24" }); return true`);
  const notes = await t.notes(t.gm);
  t.check("'All 24 places on the stage are full.'", notes.some(n => /All 24 places on the stage are full\./.test(n)), notes.join(" | "));
});

/* ---------- one visible eye ---------- */

test(["PAT-46d"], "on the stage: a side view blinks with one lid and talks with a squeezed mouth; a cyclops one lid, full mouth; both eyes two lids", async t => {
  const orig = await entryOf(t, BOXED);
  try {
    await t.set("activateOnFirst", false); await t.set("faceFeatures", true);
    const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(BOXED)}, label: "Face" }); await S.toggleEye(id); await S.showStage(); return id`);
    const look = async e => {
      await putEntry(t, BOXED, e);
      await t.sleep(2500);
      return t.g(`const p = R.stageSnapshot().puppets.find(p => p.id === ${JSON.stringify(id)}); return p?.face ? { lids: p.face.lids, flapSx: p.face.flapSx } : null`);
    };
    const both = await look(faceEntry());
    t.check("both eyes: two lids, a full-width talking mouth", both?.lids === 2 && both.flapSx === 1, JSON.stringify(both));
    const side = await look(faceEntry({ eyes: "left", eyeR: { x: 240, y: 200 } }));
    t.check("a side view (facing right): one lid, the talking mouth at 60% width", side?.lids === 1 && side.flapSx === 0.6, JSON.stringify(side));
    const one = await look(faceEntry({ eyes: "one", eyeOne: { x: 200, y: 200 } }));
    t.check("a cyclops: one lid, a full-width mouth", one?.lids === 1 && one.flapSx === 1, JSON.stringify(one));
  } finally { await putEntry(t, BOXED, orig); }
});

test(["PAT-46d", "PAT-46c"], "a side view found automatically: the right panel says 'Side view, facing right'; Adjust face… opens on Facing right with the E marker; Reset goes back to it", async t => {
  const orig = await entryOf(t, BOXED);
  try {
    await t.set("activateOnFirst", false);
    await putEntry(t, BOXED, faceEntry({ eyes: "left" }));
    const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(BOXED)}, label: "Side" }); return id`);
    await openBs(t);
    const b = await rect(t.gm, `.pat-thumb[data-id="${id}"]`);
    await t.gm.click(b.cx, b.cy); await t.sleep(700);
    const text = await t.g(`return document.querySelector(".pat-side")?.textContent ?? ""`);
    t.check("the right panel: 'Side view, facing right: one eye is drawn on.'", /Side view, facing right: one eye is drawn on\./.test(text), text.slice(0, 300));
    const a = await rect(t.gm, "[data-action=markFace]");
    await t.gm.click(a.cx, a.cy);
    await t.waitFor(t.gm, `!!document.querySelector(".pat-facemark .pat-fm-handle")`, 8000); await t.sleep(500);
    const state = () => t.g(`return { on: document.querySelector(".pat-facemark .pat-fm-eyes.on")?.textContent.trim(), shown: [...document.querySelectorAll(".pat-facemark .pat-fm-handle")].filter(h => h.style.display !== "none").map(h => h.querySelector(".pat-fm-letter").textContent) }`);
    let st = await state();
    t.check("the editor opens on Facing right, with E and M", st.on === "Facing right" && st.shown.join() === "E,M", JSON.stringify(st));
    await t.g(`document.querySelector('.pat-facemark .pat-fm-eyes[data-eyes="both"]').click(); return true`); await t.sleep(200);
    t.check("(Both shows L, R and M)", (await state()).shown.join() === "L,R,M", JSON.stringify(await state()));
    await t.g(`document.querySelector('.pat-facemark [data-action="reset"]').click(); return true`); await t.sleep(300);
    st = await state();
    t.check("Reset goes back to Facing right", st.on === "Facing right" && st.shown.join() === "E,M", JSON.stringify(st));
  } finally {
    await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.constructor.name === "FaceMarker" ) await a.close(); return true`);
    await putEntry(t, BOXED, orig);
  }
});

test(["PAT-46d", "PAT-46c"], "the editor's trial: Mad on a side view draws fewer parts than on both eyes (no brow on the hidden eye)", async t => {
  const orig = await entryOf(t, BOXED);
  try {
    await putEntry(t, BOXED, faceEntry({ eyes: "left", manual: true, source: "manual" }));
    await t.g(`const m = await import("/modules/puppet-art-theater/scripts/face-marker.js"); await m.openFaceMarker(${JSON.stringify(BOXED)}); return true`);
    await t.waitFor(t.gm, `!!document.querySelector(".pat-facemark .pat-fm-handle")`, 8000); await t.sleep(400);
    await t.g(`document.querySelector('.pat-facemark .pat-fm-chip[data-emotion="mad"]').click(); return true`); await t.sleep(500);
    const side = await t.g(`return document.querySelectorAll(".pat-facemark .pat-fm-try > g").length`);
    await t.g(`document.querySelector('.pat-facemark .pat-fm-eyes[data-eyes="both"]').click(); return true`); await t.sleep(500);
    const both = await t.g(`return document.querySelectorAll(".pat-facemark .pat-fm-try > g").length`);
    t.check("one part fewer on the side view (the hidden eye's brow)", side > 0 && both === side + 1, `side ${side}, both ${both}`);
  } finally {
    await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.constructor.name === "FaceMarker" ) await a.close(); return true`);
    await putEntry(t, BOXED, orig);
  }
});

test(["PAT-46d", "PAT-46"], "pictures checked before side views are looked at again once (a version 3 result isn't 'checked'); a face placed by hand is kept whatever its version", async t => {
  const a = "pat-test-art/never-there-a.png", b = "pat-test-art/never-there-b.png";
  try {
    await putEntry(t, a, faceEntry({ v: 3 }));
    await putEntry(t, b, faceEntry({ v: 3, manual: true, source: "manual" }));
    const r = await t.g(`${FD} return { auto: FD.isChecked(${JSON.stringify(a)}), manual: FD.isChecked(${JSON.stringify(b)}) }`);
    t.check("an automatic version 3 result counts as unchecked (it's looked at again)", r.auto === false, JSON.stringify(r));
    t.check("a hand-placed version 3 face still counts as checked (never replaced)", r.manual === true, JSON.stringify(r));
  } finally { await putEntry(t, a, null); await putEntry(t, b, null); }
});

test(["PAT-46d"], "Sigh blows toward where a side view looks; Anger's steam still comes from both nostrils; a mouth marked above the eye still saves (a tiny face)", async t => {
  const r = await t.g(`${FA} const base = { eyeL: { x: 100, y: 100 }, eyeR: { x: 160, y: 100 }, mouth: { x: 130, y: 166 }, skinL: "#c99", skinR: "#c99" };
    return { right: FA.sighParts({ ...base, eyes: "left" })[0].side, left: FA.sighParts({ ...base, eyes: "right" })[0].side, steam: FA.steamParts({ ...base, eyes: "left" }).length }`);
  t.check("facing right: the breath goes right (1); facing left: left (-1)", r.right === 1 && r.left === -1, JSON.stringify(r));
  t.check("steam: 4 puffs (two nostrils), as before", r.steam === 4, JSON.stringify(r));
  const orig = await entryOf(t, BOXED);
  try {
    const ok = await t.g(`${FD} return await FD.saveManualFace(${JSON.stringify(BOXED)}, { eyeL: { x: 100, y: 100 }, eyeR: { x: 160, y: 100 }, mouth: { x: 100, y: 60 } }, "left")`);
    t.check("a one-eye face with the mouth marked above the eye is saved, not refused as 'too close'", ok === true, String(ok));
  } finally { await putEntry(t, BOXED, orig); }
});

/* ---------- compendium actors and dropped creatures ---------- */

/** A throwaway actor compendium with the given creatures, plus cleanup. */
async function withPack(t, label, names, fn) {
  const cleanup = () => t.g(`for ( const a of game.actors.filter(a => ${JSON.stringify(names)}.includes(a.name) || /^Edge /.test(a.name)) ) await a.delete();
    const fo = game.folders.find(f => f.type === "Actor" && f.name === "Puppet Art Theater"); if ( fo && !fo.contents.length ) await fo.delete();
    const p = game.packs.find(p => p.metadata.label === ${JSON.stringify(label)}); if ( p ) await p.deleteCompendium(); return true`);
  await cleanup();
  try {
    const uuids = await t.g(`const CC = foundry.documents.collections?.CompendiumCollection ?? CompendiumCollection;
      const pack = await CC.createCompendium({ label: ${JSON.stringify(label)}, type: "Actor" });
      const type = game.documentTypes.Actor.includes("npc") ? "npc" : game.documentTypes.Actor.find(x => x !== "base"); const out = {};
      for ( const n of ${JSON.stringify(names)} ) out[n] = (await Actor.implementation.create({ name: n, type, img: "icons/svg/eye.svg" }, { pack: pack.collection })).uuid;
      await pack.getIndex(); return out`);
    await fn(uuids);
  } finally {
    await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.element?.classList?.contains("pat-addpup-window") ) await a.close(); return true`);
    await cleanup();
  }
}
const fillSpot = (t, spot, n = 4, prefix = "Fill") => t.g(`for ( let i = 0; i < ${n}; i++ ) { const id = await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "${prefix}" + i }); await S.movePuppet(id, ${spot}, 0); } return true`);

test(["PAT-34h"], "Add puppet: a compendium actor isn't imported when its spot filled up while the window was open", async t => {
  await withPack(t, "PAT Edge Monsters", ["Edge Troll"], async () => {
    await t.set("activateOnFirst", false);
    await openBs(t);
    await t.g(`const m = await import("/modules/puppet-art-theater/scripts/add-puppet.js"); m.openAddPuppet(2); return true`);
    await t.waitFor(t.gm, `!!document.querySelector("${ADDW}")`, 6000); await t.sleep(300);
    await t.g(`const i = document.querySelector("${ADDW} .pat-addpup-find"); i.value = "edge troll"; i.dispatchEvent(new Event("input", { bubbles: true })); return true`); await t.sleep(300);
    await t.g(`[...document.querySelectorAll("${ADDW} .pat-addpup-hit")].find(b => b.dataset.pack).click(); return true`); await t.sleep(300);
    const before = await t.g(`return game.actors.size`);
    await fillSpot(t, 2);
    await t.clearNotes(t.gm);
    await t.g(`document.querySelector('${ADDW} button[data-action="add"]').click(); return true`); await t.sleep(1200);
    const after = await t.g(`return { n: game.actors.size, troll: !!game.actors.find(a => a.name === "Edge Troll") }`);
    t.check("nothing imported", after.n === before && !after.troll, JSON.stringify({ before, after }));
    t.check("…and the 'spot is full' notice", (await t.notes(t.gm)).some(n => /full/i.test(n)), (await t.notes(t.gm)).join(" | "));
  });
});

test(["PAT-65l", "PAT-33a"], "dropping on a full spot: refused with the notice, and a compendium creature isn't imported", async t => {
  await withPack(t, "PAT Edge Drops", ["Edge Basilisk"], async u => {
    await t.set("activateOnFirst", false);
    await openBs(t);
    await fillSpot(t, 1);
    await t.clearNotes(t.gm);
    const before = await t.g(`return game.actors.size`);
    await dropOn(t, { type: "Actor", uuid: u["Edge Basilisk"] }, 1);
    t.check("not imported, not added", (await t.g(`return game.actors.size`)) === before && !(await spotOf(t, "Edge Basilisk")));
    t.check("the 'spot is full' notice", (await t.notes(t.gm)).some(n => /full/i.test(n)), (await t.notes(t.gm)).join(" | "));
  });
});

test(["PAT-65l", "PAT-25"], "dropping an actor that's already on stage moves that puppet to where it was dropped (no second copy); plain dragged text is ignored quietly", async t => {
  await t.set("activateOnFirst", false);
  const uuid = await t.g(`const type = game.documentTypes.Actor.includes("npc") ? "npc" : game.documentTypes.Actor.find(x => x !== "base");
    const a = await Actor.implementation.create({ name: "Edge Ogre", type, img: "icons/svg/mystery-man.svg" }); await S.addPuppet(api.sourceFromActor(a)); return a.uuid`);
  try {
    await openBs(t);
    await dropOn(t, { type: "Actor", uuid }, 4);
    const w = await spotOf(t, "Edge Ogre");
    t.check("still one Edge Ogre, now in spot 5", w?.n === 1 && w.spot === 4, JSON.stringify(w));
    await t.clearNotes(t.gm);
    const n0 = await t.g(`return Object.keys(St.getState().puppets).length`);
    await dropOn(t, "just some words", 2);
    t.check("plain text: nothing added, no message", (await t.g(`return Object.keys(St.getState().puppets).length`)) === n0 && (await t.notes(t.gm)).length === 0, (await t.notes(t.gm)).join(" | "));
  } finally { await t.g(`for ( const a of game.actors.filter(a => a.name === "Edge Ogre") ) await a.delete(); return true`); }
});

test(["PAT-65l", "PAT-33"], "where a dropped creature lands in the queue: dropped at the top of a spot it goes on top; at the bottom, underneath", async t => {
  await t.set("activateOnFirst", false);
  const u = await t.g(`const type = game.documentTypes.Actor.includes("npc") ? "npc" : game.documentTypes.Actor.find(x => x !== "base"); const out = {};
    for ( const n of ["Edge Top", "Edge Bottom"] ) out[n] = (await Actor.implementation.create({ name: n, type, img: "icons/svg/mystery-man.svg" })).uuid; return out`);
  try {
    await openBs(t);
    await fillSpot(t, 3, 2, "Q");
    await dropOn(t, { type: "Actor", uuid: u["Edge Top"] }, 3, "top");
    await dropOn(t, { type: "Actor", uuid: u["Edge Bottom"] }, 3, "bottom");
    const top = await spotOf(t, "Edge Top"), bottom = await spotOf(t, "Edge Bottom");
    t.check("Edge Bottom at the bottom of spot 4 (first in its queue)", bottom?.spot === 3 && bottom.index === 0, JSON.stringify(bottom));
    t.check("Edge Top above the two that were there (the queue builds upward)", top?.spot === 3 && top.index === 3, JSON.stringify(top));
  } finally { await t.g(`for ( const a of game.actors.filter(a => /^Edge (Top|Bottom)$/.test(a.name)) ) await a.delete(); return true`); }
});

test(["PAT-65l", "PAT-71f"], "dragging a backdrop thumbnail over the spots shows no drop marker (it's never taken for a dragged actor)", async t => {
  await t.g(`await S.addBackdrop("icons/svg/skull.svg"); return true`);
  await openBs(t);
  const r = await t.g(`const th = document.querySelector(".pat-bdthumb:not(.pinned)"); if ( !th ) return null; const dt = new DataTransfer();
    th.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: dt }));
    const sp = document.querySelector('.pat-spot[data-spot="2"]'); const b = sp.getBoundingClientRect();
    sp.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt, clientX: b.x + b.width / 2, clientY: b.y + b.height / 2 }));
    const marker = !!document.querySelector(".pat-spots .pat-drop-marker"), over = sp.classList.contains("over");
    th.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: dt })); return { marker, over, types: [...dt.types] }`);
  t.check("(the drag carries the backdrop mark)", !!r && r.types.includes("application/x-pat-backdrop"), JSON.stringify(r));
  t.check("no drop marker and no highlight on the spot", r && !r.marker && !r.over, JSON.stringify(r));
});
