// Add a puppet from Backstage, into a spot (PAT-34h): the + tile shows only over its spot (keyboard focus showing it
// is set aside for now); the Add puppet window offers an actor search, Foundry's files and an upload (no web addresses: CORS); images only.
// Happy paths, edges (full spot, duplicates, videos, name clashes) and how it meets the rest (the eye rule, the drop marker).
import { test, suite } from "../lib/harness.mjs";
suite("x-addpuppet");

const prect = (page, sel) => page.ev(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
const W = ".pat-addpup-window";
const spotSel = s => `.pat-backstage .pat-spot[data-spot="${s}"]`;

async function bs(t) {
  await t.set("activateOnFirst", false);
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000);
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`);
  await t.sleep(500);
}
/** Which spots' + tiles can be seen right now. */
const visiblePlus = t => t.g(`return [...document.querySelectorAll(".pat-backstage .pat-spot-add")].filter(b => getComputedStyle(b).visibility === "visible").map(b => Number(b.dataset.spot))`);
/** Wait (up to ~1.5 s) until exactly these spots' + tiles can be seen; returns what was seen last. */
async function waitPlus(t, want, ms = 1500) {
  const end = Date.now() + ms; let v;
  do { v = await visiblePlus(t); if ( JSON.stringify(v) === JSON.stringify(want) ) break; await t.sleep(100); } while ( Date.now() < end );
  return v;
}
/** Rest the mouse on a spot, then click its + tile; wait for the window. */
async function openFor(t, s) {
  const sp = await prect(t.gm, `${spotSel(s)} h3`);
  await t.gm.move(sp.cx, sp.cy); await t.sleep(300);
  const b = await prect(t.gm, `${spotSel(s)} .pat-spot-add`);
  await t.gm.move(b.cx, b.cy); await t.sleep(150);
  await t.gm.click(b.cx, b.cy);
  await t.waitFor(t.gm, `!!document.querySelector("${W}")`, 6000);
  await t.sleep(300);
}
const winState = t => t.g(`const w = document.querySelector("${W}"); if ( !w ) return null; const add = w.querySelector('button[data-action="add"]');
  return { title: w.querySelector(".window-title")?.textContent.trim(), add: add ? !add.disabled : null, addLabel: add?.textContent.trim(), msg: w.querySelector(".pat-addbd-msg")?.textContent.trim(),
    cls: w.querySelector(".pat-addbd-msg")?.className, preview: w.querySelector(".pat-addbd-preview")?.firstElementChild?.tagName ?? null,
    hits: [...w.querySelectorAll(".pat-addpup-hit span")].map(s => s.textContent.trim()) }`);
/** Choose a file the way Browse Foundry Files does: its path goes into the window's (hidden) source field. */
const setAddress = async (t, v) => { await t.g(`const i = document.querySelector("${W} .pat-addbd-src"); i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event("change", { bubbles: true })); return true`); await t.sleep(1500); };
const clickAdd = async t => { await t.g(`document.querySelector('${W} button[data-action="add"]').click(); return true`); await t.sleep(1000); };
const closeWin = t => t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.element?.classList?.contains("pat-addpup-window") ) await a.close(); return true`);

/* ---------- happy paths ---------- */

test(["PAT-34h"], "the + tiles: none on show until the mouse rests on a spot, then only that spot's; with no puppets a hint says how", async t => {
  await bs(t);
  const away = await prect(t.gm, ".pat-backstage .window-title");
  await t.gm.move(away.cx, away.cy); await t.sleep(300);
  t.check("mouse elsewhere: no + tile on show", JSON.stringify(await visiblePlus(t)) === "[]", JSON.stringify(await visiblePlus(t)));
  t.check("no puppets: the hint along the bottom of the spots says to rest on a spot and click +", await t.g(`const e = document.querySelector(".pat-backstage .pat-spots"); return e.classList.contains("pat-spots-empty") && /click its \\+/.test(e.dataset.emptyHint)`));
  const sp = await prect(t.gm, `${spotSel(2)} h3`);
  await t.gm.move(sp.cx, sp.cy);
  const over = await waitPlus(t, [2]);
  t.check("over spot 3: only spot 3's + shows", JSON.stringify(over) === "[2]", JSON.stringify(over));
  const tile = await t.g(`const b = document.querySelector('${spotSel(2)} .pat-spot-add'); const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), tip: b.dataset.tooltip }`);
  t.check("…a thumbnail wide (64), a third as tall (20: not Foundry's 28 px button minimum), with a tooltip naming the spot", Math.abs(tile.w - 64) <= 2 && tile.h >= 18 && tile.h <= 22 && /spot 3/.test(tile.tip), JSON.stringify(tile));
  // it goes at once when the mouse moves to another spot (Foundry's button fade used to keep it on show for half a second)
  const sp4 = await prect(t.gm, `${spotSel(3)} h3`);
  await t.gm.move(sp4.cx, sp4.cy);
  const moved = await visiblePlus(t);
  t.check("moving to spot 4: spot 3's + goes at once (never two on show)", !moved.includes(2), JSON.stringify(moved));
  t.check("…and spot 4's shows", JSON.stringify(await waitPlus(t, [3])) === "[3]");
});

test(["PAT-34h", "PAT-15c", "PAT-32c"], "actor search: 'hero' finds Hero One; choosing it previews its portrait; Add to spot 3 puts it at the top of spot 3 with its eye closed", async t => {
  await bs(t);
  await t.addPuppets(2);
  await t.g(`const s = St.getState(); for ( const id of Object.keys(s.puppets) ) await S.movePuppet(id, 2, 0); return true`); await t.sleep(400);
  await openFor(t, 2);
  let st = await winState(t);
  t.check("the window is for spot 3; Add to spot 3 is greyed out until something is chosen", /3/.test(st.title) && st.add === false && /spot 3/.test(st.addLabel), JSON.stringify(st));
  await t.g(`const i = document.querySelector("${W} .pat-addpup-find"); i.value = "hero"; i.dispatchEvent(new Event("input", { bubbles: true })); return true`); await t.sleep(300);
  st = await winState(t);
  t.check("'hero' finds Hero One", st.hits.includes("Hero One"), JSON.stringify(st.hits));
  await t.g(`[...document.querySelectorAll("${W} .pat-addpup-hit")].find(b => b.textContent.includes("Hero One")).click(); return true`); await t.sleep(300);
  st = await winState(t);
  t.check("chosen: its portrait previews and Add comes on", st.preview === "IMG" && st.add, JSON.stringify(st));
  await clickAdd(t);
  const s = await t.state();
  const hero = Object.values(s.puppets).find(p => p.autoLabel === "Hero One");
  t.check("Hero One is in spot 3, at the top (third)", !!hero && s.spots[2].indexOf(hero.id) === 2, JSON.stringify(s.spots[2]));
  t.check("…from the actor (its portrait), eye closed", !!hero.actorUuid && hero.img === (await t.g(`return game.actors.getName("Hero One").img`)) && hero.eye === false, JSON.stringify(hero));
});

test(["PAT-34h"], "a file path previews and goes into the spot; an uploaded picture goes into the world's pat-puppets folder, and the same name again gets a number", async t => {
  await bs(t);
  await openFor(t, 4);
  await setAddress(t, "icons/svg/skull.svg");
  t.check("a file path previews and Add comes on", (await winState(t)).preview === "IMG" && (await winState(t)).add);
  await clickAdd(t);
  t.check("it's in spot 5", Object.values((await t.state()).puppets).some(p => p.img === "icons/svg/skull.svg") && (await t.state()).spots[4].length === 1);
  await openFor(t, 4);
  const pick = () => t.g(`const c = document.createElement("canvas"); c.width = 40; c.height = 60; const x = c.getContext("2d"); x.fillStyle = "#a63"; x.fillRect(0, 0, 40, 60);
    const blob = await new Promise(r => c.toBlob(r, "image/png")); const f = new File([blob], "pat-puppet-test.png", { type: "image/png" });
    const input = document.querySelector("${W} .pat-addbd-file"); const dt = new DataTransfer(); dt.items.add(f); input.files = dt.files; input.dispatchEvent(new Event("change", { bubbles: true })); return true`);
  await pick();
  await t.waitFor(t.gm, `/Ready/.test(document.querySelector("${W} .pat-addbd-msg")?.textContent ?? "")`, 12000);
  const first = await t.g(`return document.querySelector("${W} .pat-addbd-src").value`);
  t.check("uploaded into this world's pat-puppets folder", first.startsWith(await t.g(`return "worlds/" + game.world.id + "/pat-puppets/"`)) && /pat-puppet-test/.test(first), first);
  await pick();
  await t.waitFor(t.gm, `document.querySelector("${W} .pat-addbd-src").value !== ${JSON.stringify(first)} && /Ready/.test(document.querySelector("${W} .pat-addbd-msg")?.textContent ?? "")`, 12000);
  const second = await t.g(`return document.querySelector("${W} .pat-addbd-src").value`);
  t.check("the same name again: a numbered new file", second !== first && /pat-puppet-test-\d+\.png$/.test(second), JSON.stringify({ first, second }));
  await closeWin(t);
});

/* ---------- edges ---------- */

test(["PAT-34h"], "edges: a full spot has no + at all; a video can't be a puppet; a missing file gives its reason; no web address box; nothing to add keeps Add greyed out", async t => {
  await bs(t);
  const ids = await t.addPuppets(4);
  for ( const id of ids ) await t.g(`await S.movePuppet(${JSON.stringify(id)}, 0, 0); return true`);
  await t.sleep(500);
  const sp = await prect(t.gm, `${spotSel(0)} h3`);
  await t.gm.move(sp.cx, sp.cy); await t.sleep(300);
  t.check("spot 1 is full: no + tile there, even with the mouse on it", !(await t.g(`return !!document.querySelector('${spotSel(0)} .pat-spot-add')`)) && !(await visiblePlus(t)).includes(0));
  await openFor(t, 1);
  t.check("no web address box (CORS: most sites don't allow it)", await t.g(`return !document.querySelector('${W} input.pat-addbd-src[type="text"]')`));
  for ( const [addr, want, label] of [["toolclips/tools/token-select.webm", /Puppets are pictures/, "a video file"], ["modules/nothing/missing.webp", /Couldn't load/, "a missing file"]] ) {
    await setAddress(t, addr);
    const st = await winState(t);
    t.check(`${label}: its reason, Add stays greyed out`, want.test(st.msg) && /error/.test(st.cls) && st.add === false, JSON.stringify(st));
  }
  await closeWin(t);
});

test(["PAT-34h", "PAT-34"], "edges: choosing an actor that's already on stage adds nothing: the notice, and it stays in its own spot", async t => {
  await bs(t);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromActor(game.actors.getName("Hero One"))); await S.movePuppet(id, 4, 0); return id`);
  await t.sleep(400);
  await t.clearNotes(t.gm);
  await openFor(t, 1);
  await t.g(`const i = document.querySelector("${W} .pat-addpup-find"); i.value = "Hero"; i.dispatchEvent(new Event("input", { bubbles: true })); return true`); await t.sleep(300);
  await t.g(`[...document.querySelectorAll("${W} .pat-addpup-hit")].find(b => b.textContent.includes("Hero One")).click(); return true`); await t.sleep(300);
  await clickAdd(t);
  const s = await t.state();
  t.check("still one Hero One, still in spot 5", Object.values(s.puppets).filter(p => p.autoLabel === "Hero One").length === 1 && s.spots[4].includes(hero) && !s.spots[1].includes(hero), JSON.stringify(s.spots));
  t.check("…with the 'already on stage' notice", (await t.notes(t.gm)).some(n => /already/i.test(n)), (await t.notes(t.gm)).join(" | "));
});

test(["PAT-34h"], "compendium actors: the search also finds them (after the world's, tagged with their compendium); Add imports one into the world's 'Puppet Art Theater' folder, once", async t => {
  const AP = `const AP = await import("/modules/puppet-art-theater/scripts/add-puppet.js");`;
  const cleanup = () => t.g(`for ( const a of game.actors.filter(a => /^Cyclops Test/.test(a.name)) ) await a.delete();
    const fo = game.folders.find(f => f.type === "Actor" && f.name === "Puppet Art Theater"); if ( fo && !fo.contents.length ) await fo.delete();
    const p = game.packs.find(p => p.metadata.label === "PAT Test Monsters"); if ( p ) await p.deleteCompendium(); return true`);
  await cleanup();
  try {
    const uuid = await t.g(`const CC = foundry.documents.collections?.CompendiumCollection ?? CompendiumCollection;
      const pack = await CC.createCompendium({ label: "PAT Test Monsters", type: "Actor" });
      const type = game.documentTypes.Actor.includes("npc") ? "npc" : game.documentTypes.Actor.find(x => x !== "base");
      const a = await Actor.implementation.create({ name: "Cyclops Test", type, img: "icons/svg/eye.svg" }, { pack: pack.collection });
      await Actor.implementation.create({ name: "Cyclops Test World", type, img: "icons/svg/mystery-man.svg" });
      await pack.getIndex(); return a.uuid`);
    await bs(t);
    await openFor(t, 2);
    const search = async q => { await t.g(`const i = document.querySelector("${W} .pat-addpup-find"); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event("input", { bubbles: true })); return true`); await t.sleep(300);
      return t.g(`return [...document.querySelectorAll("${W} .pat-addpup-hit")].map(b => ({ name: b.querySelector("span").textContent.trim(), pack: b.querySelector(".pat-addpup-pack")?.textContent.trim() ?? null }))`); };
    let hits = await search("cyclops test");
    t.check("both found: the world's first, then the compendium's, tagged 'PAT Test Monsters · imported when added'",
      hits.length === 2 && hits[0].name === "Cyclops Test World" && !hits[0].pack && hits[1].name === "Cyclops Test" && hits[1].pack === "PAT Test Monsters · imported when added", JSON.stringify(hits));
    const before = await t.g(`return game.actors.size`);
    await t.g(`[...document.querySelectorAll("${W} .pat-addpup-hit")].find(b => b.dataset.pack).click(); return true`); await t.sleep(300);
    let st = await winState(t);
    t.check("choosing it previews its picture and says it's imported when added (nothing imported yet)", st.preview === "IMG" && st.add && /imports it into your world/.test(st.msg) && (await t.g(`return game.actors.size`)) === before, JSON.stringify(st));
    await clickAdd(t); await t.sleep(800);
    const r = await t.g(`const a = game.actors.find(a => a.name === "Cyclops Test"); const s = St.getState(); const p = Object.values(s.puppets).find(p => p.autoLabel === "Cyclops Test");
      return { world: !!a, folder: a?.folder?.name ?? null, from: a?._stats?.compendiumSource ?? a?.flags?.core?.sourceId ?? null, puppet: !!p, actorUuid: p?.actorUuid, top: p ? s.spots[2].indexOf(p.id) : -1, n: game.actors.size }`);
    t.check("Add imported it into the world, in the 'Puppet Art Theater' folder, remembering where it came from", r.world && r.folder === "Puppet Art Theater" && r.from === uuid && r.n === before + 1, JSON.stringify(r));
    t.check("…and the puppet is in spot 3, linked to the world actor (not the compendium)", r.puppet && r.top === 0 && /^Actor\./.test(r.actorUuid), JSON.stringify(r));
    await openFor(t, 3);
    hits = await search("cyclops test");
    t.check("searching again: the compendium entry isn't listed twice (the imported actor stands for it)", hits.every(h => !h.pack) && hits.filter(h => h.name === "Cyclops Test").length === 1, JSON.stringify(hits));
    await closeWin(t);
    const again = await t.g(`${AP} const a = await AP.worldActorFor(${JSON.stringify(uuid)}); return { same: a?.id === game.actors.find(x => x.name === "Cyclops Test")?.id, n: game.actors.size }`);
    t.check("picking it again uses the actor already imported (no second copy)", again.same && again.n === before + 1, JSON.stringify(again));
  } finally {
    await closeWin(t);
    await cleanup();
  }
});

test(["PAT-65l", "PAT-34h"], "dragging a creature onto a spot (as Quick Insert, the Actors sidebar or a compendium does): a world NPC lands there; a compendium creature is imported first; an item or a loot actor is refused", async t => {
  const cleanup = () => t.g(`for ( const a of game.actors.filter(a => /^Drop (Ogre|Chest|Cyclops)/.test(a.name)) ) await a.delete(); for ( const i of game.items.filter(i => i.name === "Drop Sword") ) await i.delete();
    const fo = game.folders.find(f => f.type === "Actor" && f.name === "Puppet Art Theater"); if ( fo && !fo.contents.length ) await fo.delete();
    const p = game.packs.find(p => p.metadata.label === "PAT Drop Monsters"); if ( p ) await p.deleteCompendium(); return true`);
  await cleanup();
  try {
    const u = await t.g(`const types = game.documentTypes.Actor; const npc = types.includes("npc") ? "npc" : types.find(x => x !== "base");
      const loot = types.includes("loot") ? "loot" : null;
      const ogre = await Actor.implementation.create({ name: "Drop Ogre", type: npc, img: "icons/svg/mystery-man.svg" });
      const chest = loot ? await Actor.implementation.create({ name: "Drop Chest", type: loot, img: "icons/svg/chest.svg" }) : null;
      const itemType = game.documentTypes.Item.find(x => x !== "base");
      const sword = await Item.implementation.create({ name: "Drop Sword", type: itemType, img: "icons/svg/sword.svg" });
      const CC = foundry.documents.collections?.CompendiumCollection ?? CompendiumCollection;
      const pack = await CC.createCompendium({ label: "PAT Drop Monsters", type: "Actor" });
      const cyc = await Actor.implementation.create({ name: "Drop Cyclops", type: npc, img: "icons/svg/eye.svg" }, { pack: pack.collection });
      await pack.getIndex();
      return { ogre: ogre.uuid, chest: chest?.uuid ?? null, sword: sword.uuid, cyc: cyc.uuid }`);
    await bs(t);
    await t.clearNotes(t.gm);
    const drop = (data, spot) => t.g(`const dt = new DataTransfer(); dt.setData("text/plain", ${JSON.stringify(JSON.stringify(data))});
      const sp = document.querySelector('.pat-spot[data-spot="${spot}"]'); const r = sp.getBoundingClientRect();
      const fire = type => sp.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + r.width / 2, clientY: r.y + 40 }));
      fire("dragover"); const marker = !!document.querySelector(".pat-drop-marker"); fire("drop"); await new Promise(res => setTimeout(res, 1500)); return marker`);
    const where = name => t.g(`const s = St.getState(); const p = Object.values(s.puppets).find(p => p.autoLabel === ${JSON.stringify(name)}); return p ? { spot: s.spots.findIndex(q => q.includes(p.id)), eye: p.eye, actorUuid: p.actorUuid } : null`);
    const marker = await drop({ type: "Actor", uuid: u.ogre }, 3);
    let w = await where("Drop Ogre");
    t.check("dragging over a spot shows the drop marker", marker);
    t.check("a world NPC dropped on spot 4 lands there, eye closed, linked to its actor", w?.spot === 3 && w.eye === false && w.actorUuid === u.ogre, JSON.stringify(w));
    await drop({ type: "Actor", uuid: u.cyc }, 1);
    w = await where("Drop Cyclops");
    const imp = await t.g(`const a = game.actors.find(a => a.name === "Drop Cyclops"); return a ? { folder: a.folder?.name ?? null, uuid: a.uuid } : null`);
    t.check("a compendium creature dropped on spot 2: imported into the 'Puppet Art Theater' folder, and the puppet links to that copy", !!imp && imp.folder === "Puppet Art Theater" && w?.spot === 1 && w.actorUuid === imp.uuid, JSON.stringify({ w, imp }));
    const n0 = await t.g(`return Object.keys(St.getState().puppets).length`);
    await drop({ type: "Item", uuid: u.sword }, 2);
    if ( u.chest ) await drop({ type: "Actor", uuid: u.chest }, 2);
    const n1 = await t.g(`return Object.keys(St.getState().puppets).length`);
    const notes = await t.notes(t.gm);
    t.check("an item is refused: 'Only creatures can be dropped on a spot.'", notes.some(n => /Only creatures can be dropped on a spot/.test(n)), notes.join(" | "));
    if ( u.chest ) t.check("a loot actor is refused: 'Drop Chest isn't a creature…'", notes.some(n => /Drop Chest isn't a creature/.test(n)), notes.join(" | "));
    else t.info("this system has no loot actor type; only the item refusal was checked");
    t.check("…and nothing was added for them", n1 === n0, `${n0} → ${n1}`);
  } finally { await cleanup(); }
});

/* ---------- interactions ---------- */

/* Keyboard controls set aside for now (keyboard focus inside a spot showing its +): put this test back with them.
test(["PAT-34h"], "keyboard: focus inside a spot (one of its puppet's icons) shows that spot's +", async t => {
  await bs(t);
  const [id] = await t.addPuppets(1);
  await t.g(`await S.movePuppet(${JSON.stringify(id)}, 3, 0); return true`); await t.sleep(400);
  const away = await prect(t.gm, ".pat-backstage .window-title");
  await t.gm.move(away.cx, away.cy); await t.sleep(300);
  await t.g(`document.querySelector('${spotSel(3)} .pat-thumb .pat-eye').focus(); return true`); await t.sleep(200);
  t.check("focus in spot 4: its + shows (and no other)", JSON.stringify(await visiblePlus(t)) === "[3]", JSON.stringify(await visiblePlus(t)));
});
*/

test(["PAT-34h", "PAT-33"], "dragging a puppet into a spot: the drop marker sits below the + tile, at the top of the queue", async t => {
  await bs(t);
  const ids = await t.addPuppets(2);
  await t.g(`await S.movePuppet(${JSON.stringify(ids[0])}, 0, 0); await S.movePuppet(${JSON.stringify(ids[1])}, 1, 0); return true`); await t.sleep(500);
  // The drag itself, as the browser sends it: dragstart on the thumbnail, then dragover high up in spot 2's queue.
  const order = await t.g(`const th = document.querySelector('.pat-thumb[data-id="${ids[0]}"]'); const dt = new DataTransfer();
    th.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: dt }));
    const q = document.querySelector('${spotSel(1)} .pat-queue'); const r = q.getBoundingClientRect();
    q.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + (r.width / 2), clientY: r.y + 4 }));
    const kids = [...q.children]; const m = q.querySelector(".pat-drop-marker"), p = q.querySelector(".pat-spot-add");
    const res = { marker: !!m, plus: !!p, before: m && p ? kids.indexOf(m) < kids.indexOf(p) : null };
    th.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: dt }));
    return res`);
  t.check("the marker comes before the + tile in the queue (so it shows under it)", order.marker && order.plus && order.before === true, JSON.stringify(order));
});
