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
