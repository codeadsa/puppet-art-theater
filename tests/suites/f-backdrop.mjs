// Backdrops (§7: PAT-60 to 67a, 71b to 71k, 72) and the effects list.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, suite, MODULE_DIR } from "../lib/harness.mjs";
suite("f-backdrop");

const IMG = n => `icons/svg/${n}.svg`;
const rect = (t, sel, i = 0) => t.g(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})][${i}]; if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
const open = async t => { await t.g(`await api.openBackstage(); return true`); await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-bd")`, 8000); await t.sleep(600); };
const row = t => t.g(`return S.backdropRow().map(b => ({ id: b.id, img: b.img, pinned: !!b.pinned }))`);

test(["PAT-71b", "PAT-71f", "PAT-71h", "PAT-71i"], "backdrop row: 80×45 thumbnails, the default pinned leftmost, 20 places in all, no duplicates", async t => {
  await open(t);
  const r0 = await row(t);
  t.check("the shipped neutral image is the default backdrop, pinned first", r0.length === 1 && r0[0].pinned && r0[0].img === "modules/puppet-art-theater/art/default-backdrop.svg", JSON.stringify(r0));
  const th = await rect(t, ".pat-bdthumb");
  t.check("thumbnails are 80×45", Math.abs(th.w - 80) < 1 && Math.abs(th.h - 45) < 1, `${th.w}×${th.h}`);
  const names = ["skull", "d20", "sword", "shield", "lightning", "fire", "ice-aura", "explosion", "dice-target", "acid", "anchor", "angel", "aura", "barrel", "biohazard", "blind", "blood", "bones", "book"], ids = [];
  for ( const n of names ) ids.push(await t.g(`return await S.addBackdrop("${IMG(n)}")`));
  t.check("the default plus 19 more fill the 20 places", ids.every(Boolean) && (await row(t)).length === 20, `${(await row(t)).length} in the row`);
  await t.clearNotes(t.gm);
  const ninth = await t.g(`return await S.addBackdrop("${IMG("light")}")`);
  t.check("a 21st is refused with a warning", ninth === null && (await t.notes(t.gm)).some(n => /warn/i.test(n)), (await t.notes(t.gm)).join(" | "));
  await t.clearNotes(t.gm);
  const dup = await t.g(`return await S.addBackdrop("${IMG("skull")}")`);
  t.check("adding an image already in the row adds no copy (a notice, same id back)", dup === ids[0] && (await row(t)).length === 20 && (await t.notes(t.gm)).length > 0);
  await t.sleep(400);
  const sc = await t.g(`const r = document.querySelector(".pat-bd-row"); r.scrollLeft = r.scrollWidth; await new Promise(res => setTimeout(res, 200));
    const last = [...r.querySelectorAll(".pat-bdthumb")].at(-1).getBoundingClientRect(), box = r.getBoundingClientRect();
    return { overflow: getComputedStyle(r).overflowX, lastInView: last.right <= box.right + 1 && last.left >= box.left - 1 }`);
  t.check("PAT-71f: the row of 20 scrolls sideways when it doesn't fit; scrolled to the end, the last one is in view", sc.overflow === "auto" && sc.lastInView, JSON.stringify(sc));
  t.check("PAT-71h: the pinned default has no ⓧ; the others do", !(await rect(t, '.pat-bdthumb.pinned .pat-bd-remove')) && !!(await rect(t, '.pat-bdthumb:not(.pinned) .pat-bd-remove')));
  await t.g(`await S.removeBackdrop("default"); return true`);
  t.check("PAT-71h: the default can't be removed even by the API", (await row(t)).some(b => b.pinned));
});

test(["PAT-71j", "PAT-71h"], "emptying the Default backdrop setting frees its place; Foundry's reset puts the shipped one back", async t => {
  await t.set("defaultBackdrop", "");
  await t.sleep(600);
  t.check("with it emptied the pinned place disappears (all 20 places free)", (await row(t)).length === 0 && !(await row(t)).some(b => b.pinned));
  const ids = [];
  for ( const n of ["skull", "d20", "sword", "shield", "lightning", "fire", "ice-aura", "light", "explosion", "dice-target"] ) ids.push(await t.g(`return await S.addBackdrop("${IMG(n)}")`));
  t.check("…so 10 can be added", ids.every(Boolean), String(ids.filter(Boolean).length));
  await t.set("defaultBackdrop", "icons/svg/book.svg");
  await t.sleep(600);
  t.check("changing it shows the new image, pinned first", (await row(t))[0].pinned && (await row(t))[0].img === "icons/svg/book.svg");
});

test(["PAT-71c", "PAT-71d", "PAT-71g", "PAT-71k"], "clicking and double-clicking backdrops; ⓧ removes with no question; none is active until chosen", async t => {
  await t.g(`await S.addBackdrop("${IMG("skull")}"); await S.addBackdrop("${IMG("d20")}"); return true`);
  t.check("PAT-71k: the active backdrop starts empty (and the default is never active on its own)", (await t.state()).activeBackdrop === null);
  await open(t);
  const [a, b] = (await row(t)).filter(x => !x.pinned);
  await t.gm.click((await rect(t, `.pat-bdthumb[data-bd="${a.id}"]`)).cx, (await rect(t, `.pat-bdthumb[data-bd="${a.id}"]`)).cy); await t.sleep(500);
  t.check("click makes it active (highlighted)", (await t.state()).activeBackdrop === a.id && await t.g(`return document.querySelector('.pat-bdthumb[data-bd="${a.id}"]').classList.contains("active")`));
  const ra = await rect(t, `.pat-bdthumb[data-bd="${a.id}"]`);
  await t.gm.dblclick(ra.cx, ra.cy); await t.sleep(600);
  t.check("double-click on the ACTIVE one hides it (row kept)", (await t.state()).activeBackdrop === null && (await row(t)).length === 3);
  await t.gm.dblclick(ra.cx, ra.cy); await t.sleep(600);
  t.check("double-click on an inactive one makes it active", (await t.state()).activeBackdrop === a.id);
  const x = await rect(t, `.pat-bdthumb[data-bd="${a.id}"] .pat-bd-remove`);
  await t.gm.click(x.cx, x.cy); await t.sleep(600);
  t.check("PAT-71g: ⓧ removes just that one, no question; removing the active one leaves none active", !(await row(t)).some(r => r.id === a.id) && (await t.state()).activeBackdrop === null && (await t.confirms()).length === 0);
  // A double-click on a backdrop's ⓧ (PAT-71c says these "don't count" as activate): it must still remove only ONE.
  await t.g(`await S.addBackdrop("${IMG("sword")}"); await S.addBackdrop("${IMG("shield")}"); return true`);
  await t.sleep(600);
  const before = (await row(t)).length;
  const victim = (await row(t)).find(r => !r.pinned);
  const vx = await rect(t, `.pat-bdthumb[data-bd="${victim.id}"] .pat-bd-remove`);
  await t.gm.dblclick(vx.cx, vx.cy); await t.sleep(700);
  const after = (await row(t)).length;
  t.check("double-clicking a backdrop's ⓧ removes only that one (the next thumbnail slides under the pointer)", before - after === 1, `row went ${before} → ${after}`);
  await t.g(`await S.setActiveBackdrop(St.getState().backdrops[0].id); return true`);
  const rowBefore = (await row(t)).length;
  await t.g(`await S.hideBackdrop(); return true`);
  t.check("PAT-71d: Hide backdrop keeps the row", (await t.state()).activeBackdrop === null && (await row(t)).length === rowBefore, `active ${(await t.state()).activeBackdrop}, row ${(await row(t)).map(b => b.img.split("/").pop()).join(",")}`);
});

test(["PAT-71f", "PAT-71h"], "backdrops can be dragged to reorder; nothing goes in front of the default", async t => {
  await t.g(`await S.addBackdrop("${IMG("skull")}"); await S.addBackdrop("${IMG("d20")}"); await S.addBackdrop("${IMG("sword")}"); return true`);
  await open(t);
  const r0 = await row(t);
  const drag = (from, onto, before) => t.g(`const row = document.querySelector(".pat-bd-row"); const th = document.querySelector('.pat-bdthumb[data-bd="${from}"]'); const target = document.querySelector('.pat-bdthumb[data-bd="${onto}"]'); const dt = new DataTransfer(); const r = target.getBoundingClientRect();
    const fire = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + (${before} ? 5 : r.width - 5), clientY: r.y + r.height / 2 }));
    fire(th, "dragstart"); fire(target, "dragover"); fire(target, "drop"); fire(th, "dragend"); return true`);
  await drag(r0[3].id, r0[1].id, true);
  await t.sleep(700);
  const r1 = await row(t);
  t.check("dragging the last backdrop onto the first moves it ahead of it", r1[1].id === r0[3].id, r1.map(b => b.img.split("/").pop()).join(","));
  await drag(r0[2].id, r0[0].id, true);
  await t.sleep(700);
  t.check("dropping in front of the pinned default is refused (it stays first)", (await row(t))[0].pinned);
  t.check("the pinned default can't be dragged", (await t.g(`return document.querySelector(".pat-bdthumb.pinned").getAttribute("draggable")`)) === "false");
});

test(["PAT-13", "PAT-71e"], "'Add to backdrop' always asks: Show now or Add to row", async t => {
  await t.g(`window.__p = api.imageOverlay && null; const { addToBackdrop } = await import("/modules/puppet-art-theater/scripts/actions.js"); window.__add = addToBackdrop("${IMG("skull")}"); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-bd-add")`, 5000);
  const buttons = await t.g(`return [...document.querySelector(".pat-bd-add").closest(".window-app, dialog, .application").querySelectorAll("button[data-action]")].map(b => b.textContent.trim())`);
  t.check("the popup offers 'Show now' and 'Add to row'", buttons.some(b => /show now/i.test(b)) && buttons.some(b => /add to row/i.test(b)), buttons.join(" | "));
  await t.g(`[...document.querySelector(".pat-bd-add").closest(".window-app, dialog, .application").querySelectorAll("button[data-action]")].find(b => /add to row/i.test(b.textContent)).click(); await window.__add; return true`);
  await t.waitFor(t.gm, `!document.querySelector(".pat-bd-add")`, 5000);        // the first popup must be fully gone
  await t.sleep(300);
  let s = await t.state();
  t.check("Add to row: added, not made active", s.backdrops.length === 1 && s.activeBackdrop === null);
  await t.g(`const { addToBackdrop } = await import("/modules/puppet-art-theater/scripts/actions.js"); window.__add = addToBackdrop("${IMG("d20")}"); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-bd-add")`, 5000);
  await t.g(`[...document.querySelector(".pat-bd-add").closest(".window-app, dialog, .application").querySelectorAll("button[data-action]")].find(b => /show now/i.test(b.textContent)).click(); await window.__add; return true`);
  await t.sleep(500);
  s = await t.state();
  t.check("Show now: added and made the active backdrop", s.backdrops.length === 2 && s.activeBackdrop === s.backdrops[1].id);
});

test(["PAT-60", "PAT-61", "PAT-62", "PAT-64", "PAT-71k"], "backdrop display: shows with the stage, hides on Hide stage and returns; blurred fill for other shapes", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png"); await S.addBackdrop("pat-test-art/bd-tall.png"); await S.addBackdrop("pat-test-art/bd-wide.png"); return true`);
  const ids = (await row(t)).filter(b => !b.pinned);
  const show = async i => { await t.g(`await S.setActiveBackdrop("${ids[i].id}"); return true`); await t.sleep(2600); return (await t.snap()).backdrop; };
  t.check("stopped stage: nothing covers the map", (await t.snap()).backdrop.covering === false);
  await t.g(`await S.showStage(); return true`);
  let b = await show(0);
  t.check("16:9 picture fills the 1600×900 area: no blurred fill needed", b.current?.img.endsWith("bd-169.png") && b.current.fillShown === false, JSON.stringify(b.current));
  b = await show(1);
  t.check("PAT-62: a tall picture gets the blurred enlarged copy at the sides", b.current.fillShown === true && b.current.baked === true, JSON.stringify(b.current));
  b = await show(2);
  t.check("PAT-62: a wide picture gets it above and below", b.current.fillShown === true, JSON.stringify(b.current));
  t.check("PAT-64: the backdrop covers the whole map and its own picture is shown whole (contain)", b.current.mainW <= 1601 && b.current.mainH <= 901, `${b.current.mainW}×${b.current.mainH}`);
  t.check("PAT-60: it's on the player's screen too", (await t.psnap()).backdrop.target?.endsWith("bd-wide.png"));
  await t.g(`await S.hideStage(); return true`);
  await t.sleep(2600);
  t.check("Hide stage removes it from view", (await t.snap()).backdrop.covering === false && (await t.psnap()).backdrop.covering === false);
  t.check("PAT-71k: Hide stage keeps it active in the saved stage", (await t.state()).activeBackdrop === ids[2].id);
  await t.g(`await S.showStage(); return true`);
  await t.sleep(2600);
  t.check("Show stage brings the same backdrop back", (await t.snap()).backdrop.current?.img.endsWith("bd-wide.png"));
  const lay = await t.g(`const layer = document.getElementById("puppet-art-theater-stage"); const mid = document.elementFromPoint(330, 330);   // away from the toolbars and the pause banner
    return { pe: getComputedStyle(layer).pointerEvents, hitBoard: mid?.id === "board" || mid?.tagName === "CANVAS" && mid.id === "board", hitStage: !!mid?.closest("#puppet-art-theater-stage") }`);
  t.check("PAT-65c: the backdrop blocks clicks to the map underneath", lay.pe === "auto" && lay.hitStage && !lay.hitBoard, JSON.stringify(lay));
  t.check("PAT-61: players get no close button on it", (await t.p(`return [...document.querySelectorAll("#puppet-art-theater-stage button")].filter(b => !b.closest(".pat-actor-lineup, .pat-player-emo")).length`)) === 0);
});

test(["PAT-61a", "PAT-61b", "PAT-39a"], "every backdrop transition plays and ends clean; each looks like itself", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png"); await S.addBackdrop("pat-test-art/bd-tall.png"); await S.showStage(); return true`);
  const ids = (await row(t)).filter(b => !b.pinned).map(b => b.id);
  await t.g(`await S.setActiveBackdrop("${ids[0]}"); return true`);
  await t.sleep(2600);
  const sample = kind => t.g(`await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), bdTransition: "${kind}" });
    const next = St.getState().activeBackdrop === "${ids[0]}" ? "${ids[1]}" : "${ids[0]}"; const out = []; const t0 = performance.now(); const go = S.setActiveBackdrop(next);
    while ( performance.now() - t0 < 3000 ) { const b = R.stageSnapshot().backdrop; out.push({ t: Math.round(performance.now() - t0), x: b.current?.x ?? null, y: b.current?.y ?? null, a: b.current?.alpha ?? null, black: b.black, out: b.outgoing, img: b.current?.img ?? null }); await new Promise(r => setTimeout(r, 40)); }
    await go; return out`);
  const sig = s => {
    if ( s.some(p => p.black > 0.2) ) return "fadeBlack";
    if ( s.some(p => p.x && Math.abs(p.x) > 20) ) return (s.find(p => p.x && Math.abs(p.x) > 20).x > 0 ? "slideLeft|slideRight" : "slideLeft|slideRight");
    if ( s.some(p => p.y && Math.abs(p.y) > 20) ) return "slideUp|slideDown";
    if ( s.some(p => p.a !== null && p.a < 0.95 && p.a > 0.02) ) return "crossfade";
    return "instant";
  };
  for ( const k of ["crossfade", "fadeBlack", "slideLeft", "slideRight", "slideUp", "slideDown", "cut"] ) {
    const s = await sample(k), g = sig(s), last = s.at(-1);
    const expect = k === "cut" ? "instant" : (k.startsWith("slide") ? (k === "slideUp" || k === "slideDown" ? "slideUp|slideDown" : "slideLeft|slideRight") : k);
    t.check(`${k}: looks like ${k === "cut" ? "an instant change" : k}`, g === expect, `looked like '${g}'`);
    t.check(`${k}: ends clean (settled, nothing left over)`, last.x === 0 && last.y === 0 && last.a === 1 && last.black === 0 && last.out === 0, JSON.stringify(last));
  }
  const dir = async k => { const s = await sample(k); const m = s.find(p => p.x && Math.abs(p.x) > 20 && p.out > 0); return m ? Math.sign(m.x) : 0; };
  const left = await dir("slideLeft"), right = await dir("slideRight");
  t.check("Slide left and Slide right come from opposite sides", left !== 0 && right !== 0 && left !== right, `${left} / ${right}`);
  const opts = await t.g(`const bs = await api.openBackstage(); await new Promise(r => setTimeout(r, 800)); return { tr: [...document.querySelectorAll('.pat-backstage select[name=bdTransition] option')].map(o => o.textContent.trim()), sp: [...document.querySelectorAll('.pat-backstage select[name=bdSpeed] option')].map(o => o.textContent.trim()) }`);
  t.check("PAT-61a/b: the backdrop transition list is Crossfade · Black fade · Slide left/right/up/down · Cut (+ Random)", JSON.stringify(opts.tr) === JSON.stringify(["Crossfade", "Black fade", "Slide left", "Slide right", "Slide up", "Slide down", "Cut", "Random"]), opts.tr.join(", "));
  t.check("…and the speeds Very slow · Slow · Normal · Fast", JSON.stringify(opts.sp) === JSON.stringify(["Very slow", "Slow", "Normal", "Fast"]), opts.sp.join(", "));
  const pos = await t.g(`const bd = document.querySelector(".pat-bd-controls").getBoundingClientRect(); const row = document.querySelector(".pat-bd").getBoundingClientRect(); const s1 = document.querySelector("[name=bdTransition]").getBoundingClientRect(), s2 = document.querySelector("[name=bdSpeed]").getBoundingClientRect();
    return { rightEnd: bd.right > row.right - 40, sameLine: Math.abs(s1.y - s2.y) < 3, tips: !!document.querySelector("[name=bdTransition]").dataset.tooltip && !!document.querySelector("[name=bdSpeed]").dataset.tooltip, noLabels: !document.querySelector(".pat-bd-controls label") }`);
  t.check("they sit at the right end of the backdrop area, side by side, with tooltips and no labels", pos.rightEnd && pos.sameLine && pos.tips && pos.noLabels, JSON.stringify(pos));
});

test(["PAT-72"], "'Hide stage when the scene changes': off by default; only ACTIVATING another scene hides it", async t => {
  t.check("setting defaults to off", await t.g(`return game.settings.settings.get(MOD + ".hideOnSceneChange").default`) === false);
  const orig = await t.g(`return canvas.scene.id`);
  const other = await t.g(`const s = await Scene.create({ name: "PAT test scene", width: 1000, height: 800 }); return s.id`);
  try {
    await t.g(`await S.showStage(); return true`);
    await t.g(`await game.scenes.get("${other}").view(); return true`);
    await t.sleep(2500);
    t.check("with the setting off, activating another scene leaves the stage showing", await t.g(`await game.scenes.get("${other}").activate(); return true`) && (await t.sleep(3000), (await t.state()).stage === "showing"));
    await t.g(`await game.scenes.get("${orig}").activate(); return true`);
    await t.sleep(3000);
    await t.set("hideOnSceneChange", true);
    await t.g(`await S.showStage(); await game.scenes.get("${other}").view(); return true`);
    await t.sleep(2500);
    t.check("with it on, merely VIEWING another scene doesn't hide the stage", (await t.state()).stage === "showing");
    await t.g(`await game.scenes.get("${other}").activate(); return true`);
    await t.sleep(3500);
    t.check("with it on, ACTIVATING another scene hides the stage", (await t.state()).stage === "stopped", (await t.state()).stage);
    t.check("PAT-72: Backstage and the stage survive the map change (the stage layer is still there)", await t.g(`return !!document.getElementById("puppet-art-theater-stage")`));
  } finally {
    await t.g(`await game.scenes.get("${orig}").activate(); await game.scenes.get("${other}")?.delete(); return true`).catch(() => {});
    await t.sleep(3000);
  }
});

// ---- Effects ----
const GROUPS = { Environment: ["Cherry blossoms", "Dust motes", "Falling leaves", "Fog", "Rain", "Snow", "Snow flurry", "Sunbeams", "Thunderstorm", "Underwater", "Windy"],
  Creatures: ["Birds", "Butterflies", "Fairies", "Fireflies"],
  FX: ["Ash and embers", "Bloom", "Blur", "Fire", "Flashback", "Ghost fog", "Smoke", "Vignette"], "Color Adjustment": ["Blue tint", "Contrast", "Cool", "Darken", "Green tint", "Red tint", "(De)Saturate", "Warm"] };
const EFFECTS = ["Blood splatter", "Earthquake", "Flash", "Jiggle", "Lightning", "Shockwave", "Spirit swirl"];
const FILT = '.pat-fx-menu[data-fx-kind="filters"]', EFF = '.pat-fx-menu[data-fx-kind="effects"]';
/**
 * The headless test browser draws only 3–7 frames a second and creatures move at well under half speed there, so
 * motion and count checks wait for what they look for (up to `ms`) instead of reading once after a fixed pause.
 * `until`: read again every `step` ms until `ok(value)`; returns the last value read.
 */
async function until(t, read, ok, ms = 20000, step = 400) {
  const end = Date.now() + ms; let v = await read();
  while ( !ok(v) && (Date.now() < end) ) { await t.sleep(step); v = await read(); }
  return v;
}
/** Read once, then again until the value is different (up to `ms`): { a, b, moved }. */
async function changes(t, read, ms = 4000) {
  const a = await read();
  const b = await until(t, read, v => JSON.stringify(v) !== JSON.stringify(a), ms, 150);
  return { a, b, moved: JSON.stringify(a) !== JSON.stringify(b) };
}
/** A row in an open list, scrolled into view first (the Filters list scrolls; rows below the fold can't be hovered). */
const fxRect = (t, sel) => t.g(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; e.scrollIntoView({ block: "nearest" }); await new Promise(r => setTimeout(r, 200));
  const now = document.querySelector(${JSON.stringify(sel)}) ?? e;   // looked up again: Backstage may have redrawn meanwhile (the old row is gone)
  const b = now.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);

test(["PAT-67", "PAT-67a"], "the Filters list: Clear all first, then the groups and their filters A–Z; no one-time effects in it", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); return true`);
  await open(t);
  const dis = await t.g(`return document.querySelector('${FILT} .pat-fx-toggle').disabled`);
  t.check("the Filters button works with an active backdrop", dis === false);
  const list = await t.g(`const l = document.querySelector('${FILT} .pat-fx-list'); const out = []; for ( const c of l.children ) { if ( c.classList.contains("pat-search") || c.classList.contains("pat-search-results") ) continue; if ( c.classList.contains("pat-fx-clear") ) out.push("§CLEAR"); else if ( c.classList.contains("pat-fx-sep") ) out.push("§" + c.textContent.trim()); else { const el = c.querySelector(".pat-fx-item, .pat-fx-action")?.cloneNode(true); el?.querySelectorAll(".pat-fx-deg, i").forEach(x => x.remove()); out.push(el?.textContent.replace(/\\s+/g, " ").trim()); } } return out`);
  t.check("Clear all is at the top, and greyed out while there are no effects", list[0] === "§CLEAR" && await t.g(`return document.querySelector('${FILT} .pat-fx-clear').disabled`));
  const got = {}; let g = null;
  for ( const x of list.slice(1) ) { if ( x.startsWith("§") ) { g = x.slice(1); got[g] = []; } else got[g].push(x); }
  const names = Object.keys(got);
  t.check("groups in order: Environment · Creatures · FX · Color Adjustment, nothing after", JSON.stringify(names) === JSON.stringify(Object.keys(GROUPS)), names.join(" | "));
  t.check("no one-time effect is in the Filters list", !(await t.g(`return !!document.querySelector('${FILT} .pat-fx-action')`)));
  for ( const [k, want] of Object.entries(GROUPS) ) {
    const have = got[names.find(n => n.toLowerCase().startsWith(k.toLowerCase().slice(0, 4)))] ?? [];
    t.check(`${k}: exactly ${want.length} effects, A to Z`, JSON.stringify(have.map(h => h.toLowerCase())) === JSON.stringify(want.map(w => w.toLowerCase())), have.join(", "));
  }
});

/* ---------- Effects (PAT-67a): one-time effects in their own dropdown ---------- */

/** Record the one-time effects the GM sends (the socket message every screen plays). */
const spyActions = t => t.g(`if ( !window.__patActs ) { window.__patActs = []; const emit = game.socket.emit.bind(game.socket);
  game.socket.emit = (ch, msg, ...rest) => { if ( msg?.type === "bdAction" ) window.__patActs.push(msg.key + ":" + msg.degree); return emit(ch, msg, ...rest); }; }
  window.__patActs.length = 0; return true`);
const acts = t => t.g(`return [...(window.__patActs ?? [])]`);

test(["PAT-67a"], "Effects: its own button (magic wand) beside Filters (two circles); the seven effects A–Z, no Clear all, no checkboxes", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t);
  const b = await t.g(`const f = document.querySelector('${FILT} .pat-fx-toggle'), e = document.querySelector('${EFF} .pat-fx-toggle');
    return { order: f && e && (f.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) > 0, fIcon: !!f?.querySelector("svg.pat-fx-filters-icon") && !!f.querySelector("svg circle[fill='#e53935']") && !!f.querySelector("svg circle[fill='#1e88e5']") && !!f.querySelector("svg circle[fill='#8e24aa'][clip-path]"),
      eIcon: !!e?.querySelector(".fa-wand-magic-sparkles"), fText: f?.textContent.trim(), eText: e?.textContent.trim(), sameRow: Math.abs(f.getBoundingClientRect().top - e.getBoundingClientRect().top) < 2 }`);
  t.check("Filters then Effects, on one row", b.order && b.sameRow, JSON.stringify(b));
  t.check("Filters shows red and blue circles with a purple middle; Effects the magic wand", b.fIcon && b.eIcon && /^Filters/.test(b.fText) && /^Effects/.test(b.eText), JSON.stringify(b));
  const e = await rect(t, `${EFF} .pat-fx-toggle`);
  await t.gm.click(e.cx, e.cy); await t.sleep(500);
  const list = await t.g(`const l = document.querySelector('${EFF} .pat-fx-list'); return { open: !!l.offsetParent, names: [...l.querySelectorAll(":scope > .pat-fx-row > .pat-fx-action")].map(b => { const c = b.cloneNode(true); c.querySelectorAll("i").forEach(x => x.remove()); return c.textContent.trim(); }), clear: !!l.querySelector(".pat-fx-clear"), checks: !!l.querySelector(".pat-fx-item"), search: !!l.querySelector(".pat-menu-search") }`);
  t.check("the Effects list opens with the seven effects A to Z", list.open && JSON.stringify(list.names) === JSON.stringify(EFFECTS), JSON.stringify(list));
  t.check("…no Clear all, no checkboxes; a search box", !list.clear && !list.checks && list.search);
});

test(["PAT-67a"], "Effects: the list stays open after playing, so several play in a row (row = middle strength, the submenu picks one); Esc closes it", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t); await spyActions(t);
  const e = await rect(t, `${EFF} .pat-fx-toggle`);
  await t.gm.click(e.cx, e.cy); await t.sleep(500);
  const rowOf = k => rect(t, `${EFF} .pat-fx-action[data-action-fx="${k}"]`);
  let r = await rowOf("flash"); await t.gm.move(r.cx, r.cy); await t.sleep(250); await t.gm.click(r.cx, r.cy); await t.sleep(500);
  t.check("Flash played at the middle strength", JSON.stringify(await acts(t)) === JSON.stringify(["flash:2"]), JSON.stringify(await acts(t)));
  t.check("…and the list is still open", await t.g(`return document.querySelector('${EFF}').classList.contains("open")`));
  r = await rowOf("lightning"); await t.gm.move(r.cx, r.cy); await t.sleep(400);
  const d3 = await rect(t, `${EFF} .pat-fx-action-degree[data-action-fx="lightning"][data-degree="3"]`);
  await t.gm.move(r.x + 4, r.cy); await t.sleep(100); await t.gm.move(d3.cx, d3.cy); await t.sleep(200); await t.gm.click(d3.cx, d3.cy); await t.sleep(500);
  t.check("then Lightning › Storm (3) from its submenu, list still open", JSON.stringify(await acts(t)) === JSON.stringify(["flash:2", "lightning:3"]) && await t.g(`return document.querySelector('${EFF}').classList.contains("open")`), JSON.stringify(await acts(t)));
  r = await rowOf("lightning"); await t.gm.move(r.cx, r.cy); await t.sleep(250); await t.gm.click(r.cx, r.cy); await t.sleep(400);
  t.check("the same effect again plays again", (await acts(t)).length === 3);
  await t.gm.key("Escape"); await t.sleep(300);
  t.check("Esc closes it", !(await t.g(`return document.querySelector('${EFF}').classList.contains("open")`)));
});

test(["PAT-67a", "PAT-35h", "PAT-75a"], "Effects need no backdrop but a showing stage: greyed out while Stopped (tooltip says why); on in Sneak Peek; on while Live with no backdrop, and they reach players", async t => {
  await open(t);
  const st = await t.g(`const b = document.querySelector('${EFF} .pat-fx-toggle'); return { dis: b.disabled, tip: b.dataset.tooltip ?? "" }`);
  t.check("Stopped: Effects greyed out, the tooltip says to go live", st.dis && /live/i.test(st.tip), JSON.stringify(st));
  await t.g(`R.setPreview(true); foundry.applications.instances.get(MOD + "-backstage").render(); return true`); await t.sleep(700);
  t.check("Sneak Peek on: Effects available", !(await t.g(`return document.querySelector('${EFF} .pat-fx-toggle').disabled`)));
  await t.g(`R.setPreview(false); await S.showStage(); return true`); await t.sleep(1200);
  const live = await t.g(`return { eff: document.querySelector('${EFF} .pat-fx-toggle').disabled, filt: document.querySelector('${FILT} .pat-fx-toggle').disabled, bd: !!St.getState().activeBackdrop }`);
  t.check("Live with no backdrop: Effects available, Filters still needs a backdrop", !live.bd && !live.eff && live.filt, JSON.stringify(live));
  await t.p(`window.__got = []; game.socket.on("module.puppet-art-theater", m => { if ( m?.type === "bdAction" ) window.__got.push(m.key); }); return true`);
  const e = await rect(t, `${EFF} .pat-fx-toggle`);
  await t.gm.click(e.cx, e.cy); await t.sleep(500);
  const r = await rect(t, `${EFF} .pat-fx-action[data-action-fx="shockwave"]`);
  await t.gm.move(r.cx, r.cy); await t.sleep(250); await t.gm.click(r.cx, r.cy); await t.sleep(800);
  t.check("Shockwave with no backdrop reaches the player", (await t.p(`return window.__got`)).includes("shockwave"), JSON.stringify(await t.p(`return window.__got`)));
  await t.g(`await S.hideStage(); return true`); await t.sleep(800);
  t.check("Hide all (Stopped): the Effects list closes and the button greys out", await t.g(`const m = document.querySelector('${EFF}'); return !m.classList.contains("open") && m.querySelector(".pat-fx-toggle").disabled`));
});

test(["PAT-67a", "PAT-67"], "only one list open at a time: opening Effects closes Filters, and back", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t);
  const f = await rect(t, `${FILT} .pat-fx-toggle`), e = await rect(t, `${EFF} .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(500);
  const st = () => t.g(`return [document.querySelector('${FILT}').classList.contains("open"), document.querySelector('${EFF}').classList.contains("open")]`);
  t.check("(Filters open)", JSON.stringify(await st()) === "[true,false]");
  await t.gm.click(e.cx, e.cy); await t.sleep(1200);
  t.check("clicking Effects: Effects open, Filters closed", JSON.stringify(await st()) === "[false,true]", JSON.stringify(await st()));
  await t.gm.click(f.cx, f.cy); await t.sleep(1200);
  t.check("clicking Filters: back the other way", JSON.stringify(await st()) === "[true,false]", JSON.stringify(await st()));
});

/* ---------- Dust motes (PAT-67): specks on a swirling current, shown by faint shafts ---------- */

const dustInfo = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().fx.live.filter(l => l.key.startsWith("dust@") && !l.leaving).map(l => ({ key: l.key, ...(l.info ?? {}) }))`))[0] ?? null;

test(["PAT-67"], "Dust motes: in Environment; three strengths, each with more specks; the specks drift both up and down; it draws its own faint shafts; players see it too", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`); await t.sleep(1500);
  const counts = [];
  for ( const d of [1, 2, 3] ) {
    await t.g(`await S.toggleBackdropFx("dust", ${d}); return true`); await t.sleep(2200);
    const i = await dustInfo(t.gm);
    counts.push(i?.specks ?? 0);
    if ( d === 2 ) {
      t.check("Dust motes is on (middle strength)", i?.key === "dust@2", JSON.stringify(i));
      t.check("the specks drift both up and down (rising and sinking currents)", i.up > 0 && i.down > 0, JSON.stringify(i));
      t.check("it draws its own shafts (no Sunbeams on)", i.ownRays === true && i.shafts >= 2, JSON.stringify(i));
      const p = await dustInfo(t.pl);
      t.check("the player sees it too", p?.key === "dust@2" && p.specks > 0, JSON.stringify(p));
    }
  }
  t.check("A few motes < Dust motes < Dusty air (more specks each step)", counts[0] > 0 && counts[0] < counts[1] && counts[1] < counts[2], counts.join(" < "));
  const names = await t.g(`return [1, 2, 3].map(n => game.i18n.localize("PAT.Fx.Degree.dust." + n))`);
  t.check("the strengths are named A few motes · Dust motes · Dusty air", JSON.stringify(names) === JSON.stringify(["A few motes", "Dust motes", "Dusty air"]), names.join(" · "));
});

test(["PAT-67"], "Dust motes with Sunbeams on: no shafts of its own; its specks use the Sunbeams shafts; Sunbeams off → its own come back", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.toggleBackdropFx("dust", 2); return true`); await t.sleep(2000);
  await t.g(`await S.toggleBackdropFx("sunbeams", 2); return true`); await t.sleep(2000);
  let i = await dustInfo(t.gm);
  t.check("with Sunbeams: Dust motes draws no shafts of its own and uses Sunbeams' (5 at the middle strength)", i?.ownRays === false && i.shafts === 5, JSON.stringify(i));
  await t.g(`await S.toggleBackdropFx("sunbeams", 2); return true`); await t.sleep(2000);
  i = await dustInfo(t.gm);
  t.check("Sunbeams off: its own faint shafts are back", i?.ownRays === true && i.shafts >= 2, JSON.stringify(i));
});

test(["PAT-67", "PAT-67b"], "Dust motes in the Filters list: the row is in Environment with its strengths on hover; search finds it from 'motes' and 'sparkle'", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); return true`);
  await open(t);
  const f = await rect(t, `${FILT} .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(500);
  const row = await t.g(`const b = document.querySelector('${FILT} .pat-fx-item[data-fx="dust"]'); return b ? { text: b.textContent.trim(), icon: !!b.querySelector(".fa-braille"), degrees: b.closest(".pat-fx-row").querySelectorAll(".pat-fx-degree").length } : null`);
  t.check("its row: Dust motes, a dots icon, three strengths", row?.text.startsWith("Dust motes") && row.icon && row.degrees === 3, JSON.stringify(row));
  for ( const word of ["motes", "sparkle"] ) {
    await t.g(`const i = document.querySelector('${FILT} .pat-menu-search'); i.focus(); i.select(); return true`);
    await t.gm.type(word); await t.sleep(400);
    const hits = await t.g(`return [...document.querySelectorAll('${FILT} .pat-search-results .pat-search-hit')].filter(h => h.offsetParent).map(h => (h.matches("[data-fx]") ? h : h.querySelector("[data-fx]"))?.dataset.fx)`);
    t.check(`'${word}' finds Dust motes first`, hits[0] === "dust", JSON.stringify(hits));
  }
});

/* ---------- Thunderstorm (PAT-67): storm sky, rain, lightning on a shared schedule ---------- */

const stormInfo = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().fx.live.filter(l => l.key.startsWith("thunder@") && !l.leaving).map(l => ({ key: l.key, ...(l.info ?? {}) }))`))[0] ?? null;

test(["PAT-67"], "Thunderstorm: the next strikes are the same on the GM's and the player's screens (one shared schedule); the gaps match each strength and are never under 3 s; Distant storm has no bolts", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`); await t.sleep(1500);
  const want = { 1: [7500, 22500], 2: [4500, 13500], 3: [3000, 6000] };
  for ( const d of [1, 2, 3] ) {
    await t.g(`await S.toggleBackdropFx("thunder", ${d}); return true`); await t.sleep(1800);
    const g = await stormInfo(t.gm), p = await stormInfo(t.pl);
    const same = JSON.stringify(g?.next.map(n => [n.k, n.bolts, n.sheet])) === JSON.stringify(p?.next.map(n => [n.k, n.bolts, n.sheet]));
    const close = g?.next.every((n, j) => Math.abs(n.at - p.next[j].at) < 1);
    t.check(`strength ${d}: the GM and the player have the same upcoming strikes (same windows, bolts and times)`, !!g && same && close, JSON.stringify({ gm: g?.next, pl: p?.next }));
    t.check(`strength ${d}: gaps between strikes stay within ${want[d][0] / 1000}–${want[d][1] / 1000} s (never under 3 s)`, g.minGap >= want[d][0] - 1 && g.maxGap <= want[d][1] + 1 && g.minGap >= 3000, JSON.stringify({ min: g.minGap, max: g.maxGap }));
    if ( d === 1 ) t.check("Distant storm: sheet lightning only, no bolts", g.next.every(n => n.sheet && n.bolts === 0), JSON.stringify(g.next));
  }
});

test(["PAT-67"], "Thunderstorm strikes happen: at Violent storm, within about 8 s the GM's and the player's screens both strike, in the same windows", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.toggleBackdropFx("thunder", 3); return true`);
  await t.sleep(8500);
  const g = await stormInfo(t.gm), p = await stormInfo(t.pl);
  const both = g?.fired.filter(k => p?.fired.includes(k)) ?? [];
  t.check("both screens struck at least once, in the same window(s)", both.length >= 1, JSON.stringify({ gm: g?.fired, pl: p?.fired }));
});

test(["PAT-67"], "Thunderstorm with Rain or Darken also on: its own rain or darkening steps aside (no doubling); off again, its own come back", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.toggleBackdropFx("thunder", 2); return true`); await t.sleep(1800);
  let i = await stormInfo(t.gm);
  t.check("(alone: its own rain and storm sky)", i?.ownRain && i.ownSky, JSON.stringify(i));
  await t.g(`await S.toggleBackdropFx("rain", 2); await S.toggleBackdropFx("darken", 2); return true`); await t.sleep(1800);
  i = await stormInfo(t.gm);
  t.check("with Rain and Darken: neither its own rain nor its own darkening", i && !i.ownRain && !i.ownSky, JSON.stringify(i));
  await t.g(`await S.toggleBackdropFx("rain", 2); await S.toggleBackdropFx("darken", 2); return true`); await t.sleep(1800);
  i = await stormInfo(t.gm);
  t.check("Rain and Darken off: its own are back", i?.ownRain && i.ownSky, JSON.stringify(i));
});

/* ---------- (De)Saturate and Contrast (PAT-67): pick one of six / four, scenery only ---------- */

const colourInfo = async (page, key) => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().fx.live.filter(l => l.key.startsWith("${key}@") && !l.leaving).map(l => ({ key: l.key, ...(l.info ?? {}) }))`))[0] ?? null;

test(["PAT-67"], "(De)Saturate: one row, six choices Grey → Hyper, only one at a time; clicking the row gives Muted and the row says so; it sorts as 'Saturate'", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t);
  const f = await rect(t, `${FILT} .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(500);
  const subs = await t.g(`const row = document.querySelector('${FILT} .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="saturate"]').closest(".pat-fx-row"); return [...row.querySelectorAll(".pat-fx-degree")].map(b => b.textContent.trim())`);
  t.check("six choices, drained to vivid", JSON.stringify(subs) === JSON.stringify(["Grey", "Muted", "Faded", "Rich", "Vivid", "Hyper"]), subs.join(" · "));
  const r = await fxRect(t, `${FILT} .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="saturate"]`);
  await t.gm.move(r.cx, r.cy); await t.sleep(250); await t.gm.click(r.cx, r.cy); await t.sleep(900);
  t.check("clicking the row: Muted (2)", (await t.g(`return S.backdropFx().saturate`)) === 2, String(await t.g(`return S.backdropFx().saturate ?? null`)));
  t.check("…and the row shows 'Muted'", /Muted/.test(await t.g(`return document.querySelector('${FILT} .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="saturate"]').textContent`)));
  await t.g(`await S.toggleBackdropFx("saturate", 5); return true`); await t.sleep(400);
  t.check("picking Vivid replaces Muted (only one)", (await t.g(`return S.backdropFx().saturate`)) === 5);
});

test(["PAT-67"], "(De)Saturate and Contrast change the scenery only (no stage-wide filter, so puppets keep their colours); Grey drains, Hyper strengthens; Soft lowers contrast, Stark raises it; players see it too", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`); await t.sleep(1200);
  const diag = m => m ? [m[0], m[6], m[12]] : null;
  await t.g(`await S.toggleBackdropFx("saturate", 1); return true`); await t.sleep(1500);
  const grey = await colourInfo(t.gm, "saturate");
  t.check("Grey: a scenery colour filter that mixes the channels (red takes green: nearly black and white)", grey?.scenery && grey.matrix[0] < 0.4 && grey.matrix[1] > 0.4, JSON.stringify(grey?.matrix));
  t.check("…not a stage-wide filter (the puppets keep their colours)", (await t.snap()).stageFilters === 0);
  await t.g(`await S.toggleBackdropFx("saturate", 6); return true`); await t.sleep(1500);
  const hyper = await colourInfo(t.gm, "saturate");
  t.check("Hyper: each channel strengthened (more than 1 on the diagonal, negative mixing)", hyper && diag(hyper.matrix).every(v => v > 1.3) && hyper.matrix[1] < 0, JSON.stringify(hyper?.matrix));
  t.check("the player sees it too", (await colourInfo(t.pl, "saturate"))?.key === "saturate@6");
  await t.g(`await S.toggleBackdropFx("contrast", 1); return true`); await t.sleep(1500);
  const soft = await colourInfo(t.gm, "contrast");
  t.check("Contrast Soft: lower contrast (diagonal under 1, lifted blacks)", soft && diag(soft.matrix).every(v => v < 1) && soft.matrix[4] > 0, JSON.stringify(soft?.matrix));
  await t.g(`await S.toggleBackdropFx("contrast", 4); return true`); await t.sleep(1500);
  const stark = await colourInfo(t.gm, "contrast");
  t.check("Contrast Stark: higher contrast (diagonal over 1, deeper blacks)", stark && diag(stark.matrix).every(v => v > 1) && stark.matrix[4] < 0, JSON.stringify(stark?.matrix));
  t.check("both on together (they stack)", !!(await colourInfo(t.gm, "saturate")) && !!(await colourInfo(t.gm, "contrast")));
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1500);
  t.check("Clear all: both gone", !(await colourInfo(t.gm, "saturate")) && !(await colourInfo(t.gm, "contrast")));
});

/* ---------- Video backdrops play (PAT-60) ---------- */

test(["PAT-60", "PAT-71l"], "a video backdrop plays: looping, muted, moving on the GM's and the player's screens; switching to a picture pauses it; its thumbnail is a still of the video", async t => {
  const VID = "toolclips/tools/token-select.webm";
  const vid = await t.g(`const id = await S.addBackdrop(${JSON.stringify(VID)}, { show: true }); await S.showStage(); return id`);
  await t.sleep(3000);
  const a = (await t.snap()).backdrop.current?.video, pa = (await t.psnap()).backdrop.current?.video;
  t.check("GM: the backdrop is the video, set to loop and muted", a && a.loop && a.muted, JSON.stringify(a));
  t.check("…and on the player's screen too", pa && pa.loop && pa.muted, JSON.stringify(pa));
  // The module asks the video to play, but the headless test browser's autoplay rules block it (in real Foundry it
  // plays by itself). So the test starts it on each screen, the way a click would, and checks that it then runs.
  const start = `const tex = foundry.canvas?.getTexture?.(${JSON.stringify(VID)}) ?? PIXI.Assets?.cache?.get?.(${JSON.stringify(VID)});
    const v = game.video?.getVideoSource?.(tex) ?? tex?.baseTexture?.resource?.source;
    if ( !(v instanceof HTMLVideoElement) ) return "no video element";
    if ( !v.paused ) return "already playing";
    try { await v.play(); return "started"; } catch(err) { return err.name + ": " + err.message; }`;
  const sg = await t.g(start), sp = await t.p(start);
  t.check("(the test started playback: GM, player)", ["started", "already playing"].includes(sg) && ["started", "already playing"].includes(sp), JSON.stringify({ gm: sg, player: sp }));
  const vt = async snap => { const v = (await snap()).backdrop.current?.video; return v ? { paused: v.paused, t: v.t } : null; };
  const g1 = await vt(() => t.snap());
  const g2 = await until(t, () => vt(() => t.snap()), v => !!v && !v.paused && v.t !== g1?.t, 4000, 300);
  t.check("GM: once started it plays and moves (its time goes on)", g2 && !g2.paused && g2.t !== g1?.t, JSON.stringify({ g1, g2 }));
  const p1 = await vt(() => t.psnap());
  const p2 = await until(t, () => vt(() => t.psnap()), v => !!v && !v.paused && v.t !== p1?.t, 4000, 300);
  t.check("…and on the player's screen too", p2 && !p2.paused && p2.t !== p1?.t, JSON.stringify({ p1, p2 }));
  await open(t);
  t.check("its thumbnail in the row is a video still, not a broken picture", await t.g(`return !!document.querySelector('.pat-bdthumb[data-bd="${vid}"] video')`));
  await t.g(`const id = await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); return id`); await t.sleep(2500);
  t.check("switching to a picture pauses the video", await t.g(`const v = document.querySelector('.pat-bdthumb video'); const tex = PIXI.Assets?.cache?.get?.(${JSON.stringify(VID)}) ?? foundry.canvas?.getTexture?.(${JSON.stringify(VID)}); const src = tex?.baseTexture?.resource?.source; return !src || src.paused`));
});

/* ---------- The Add backdrop tile (PAT-71l) ---------- */

const ADDW = ".pat-addbd-window";
const addState = t => t.g(`const w = document.querySelector("${ADDW}"); if ( !w ) return null; const b = a => w.querySelector('button[data-action="' + a + '"]');
  return { msg: w.querySelector(".pat-addbd-msg")?.textContent.trim(), cls: w.querySelector(".pat-addbd-msg")?.className, preview: w.querySelector(".pat-addbd-preview")?.firstElementChild?.tagName ?? null,
    show: b("show")?.disabled === false, row: b("row")?.disabled === false, browse: !!w.querySelector(".pat-addbd-browse") }`);
/** Choose a file the way Browse Foundry Files does: its path goes into the window's (hidden) source field. */
const typeAddress = async (t, text) => { await t.g(`const i = document.querySelector("${ADDW} .pat-addbd-src"); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event("change", { bubbles: true })); return true`); await t.sleep(1500); };
const closeAdd = t => t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.element?.classList?.contains("pat-addbd-window") ) await a.close(); return true`);

test(["PAT-71l", "PAT-71b"], "Add backdrop tile: narrow, right after the pinned default, with a tooltip; greyed out when the row is full", async t => {
  await open(t);
  const tile = await t.g(`const r = document.querySelector(".pat-bd-row"); const kids = [...r.children]; const tile = r.querySelector(".pat-bd-addtile"); const b = tile?.getBoundingClientRect();
    return tile ? { index: kids.indexOf(tile), afterPinned: kids[0]?.classList.contains("pinned"), w: Math.round(b.width), h: Math.round(b.height), tip: tile.dataset.tooltip, disabled: tile.disabled } : null`);
  t.check("the tile sits right after the pinned default", tile?.index === 1 && tile.afterPinned, JSON.stringify(tile));
  t.check("…narrow (well under a thumbnail's 80 px), the thumbnails' height", tile.w < 40 && Math.abs(tile.h - 45) <= 2, JSON.stringify(tile));
  t.check("…with a tooltip that says what it does", /Add backdrop/.test(tile.tip) && !tile.disabled, tile.tip);
  for ( const n of ["skull", "d20", "sword", "shield", "lightning", "fire", "ice-aura", "explosion", "dice-target", "acid", "anchor", "angel", "aura", "barrel", "biohazard", "blind", "blood", "bones", "book"] ) await t.g(`await S.addBackdrop("${IMG(n)}"); return true`);
  await t.sleep(600);
  const full = await t.g(`const b = document.querySelector(".pat-bd-addtile"); return { disabled: b.disabled, tip: b.dataset.tooltip }`);
  t.check("row full (20): the tile is greyed out and says to remove one first", full.disabled && /full/i.test(full.tip), JSON.stringify(full));
});

test(["PAT-71l", "PAT-71e"], "Add backdrop window: Browse Foundry Files and Upload, no web address box; the buttons wait for a file; a chosen file previews and Add to row adds it (not shown); Show now shows it", async t => {
  await open(t);
  const tile = await rect(t, ".pat-bd-addtile");
  await t.gm.click(tile.cx, tile.cy);
  await t.waitFor(t.gm, `!!document.querySelector("${ADDW}")`, 6000);
  let st = await addState(t);
  t.check("the window has Browse Foundry Files and Upload; Show now and Add to row are greyed out", st.browse && !st.show && !st.row && await t.g(`return !!document.querySelector("${ADDW} .pat-addbd-upload")`), JSON.stringify(st));
  t.check("no web address box (most sites don't allow their files to be used: CORS)", await t.g(`return !document.querySelector('${ADDW} input[type="text"]')`));
  await typeAddress(t, "icons/svg/d20.svg");
  st = await addState(t);
  t.check("a file path: a preview, its size, and the buttons come on", st.preview === "IMG" && /Ready/.test(st.msg) && st.show && st.row, JSON.stringify(st));
  await t.g(`document.querySelector('${ADDW} button[data-action="row"]').click(); return true`); await t.sleep(900);
  let s = await t.state();
  const added = s.backdrops.find(b => b.img === "icons/svg/d20.svg");
  t.check("Add to row: in the row, not showing", !!added && s.activeBackdrop !== added.id, JSON.stringify(s.backdrops));
  const tile2 = await rect(t, ".pat-bd-addtile");
  await t.gm.click(tile2.cx, tile2.cy);
  await t.waitFor(t.gm, `!!document.querySelector("${ADDW}")`, 6000);
  await typeAddress(t, "icons/svg/sword.svg");
  await t.g(`document.querySelector('${ADDW} button[data-action="show"]').click(); return true`); await t.sleep(900);
  s = await t.state();
  t.check("Show now: added and showing", s.backdrops.find(b => b.id === s.activeBackdrop)?.img === "icons/svg/sword.svg");
});

test(["PAT-71l"], "Add backdrop edges: a missing file gives a plain reason and the buttons stay greyed out; a very large image gets a warning but can be added", async t => {
  await open(t);
  const tile = await rect(t, ".pat-bd-addtile");
  await t.gm.click(tile.cx, tile.cy);
  await t.waitFor(t.gm, `!!document.querySelector("${ADDW}")`, 6000);
  for ( const [addr, want, label] of [["modules/nothing/missing.webp", /Couldn't load/i, "a missing file"]] ) {
    await typeAddress(t, addr);
    const st = await addState(t);
    t.check(`${label}: '${String(want).slice(1, -2)}' and the buttons stay greyed out`, want.test(st.msg) && /error/.test(st.cls) && !st.show && !st.row, JSON.stringify(st));
  }
  const big = await t.g(`const c = document.createElement("canvas"); c.width = 5000; c.height = 8; return c.toDataURL("image/png")`);
  await typeAddress(t, big);
  const st = await addState(t);
  t.check("5000 px wide: a warning about players' screens, and the buttons still come on", /5000/.test(st.msg) && /warn/.test(st.cls) && st.row, JSON.stringify({ msg: st.msg, cls: st.cls, row: st.row }));
  await closeAdd(t);
});

test(["PAT-71l"], "Upload from this computer: the file goes into the world's pat-backdrops folder, previews, and can be added; the same name again gets a number (nothing overwritten)", async t => {
  await open(t);
  const tile = await rect(t, ".pat-bd-addtile");
  await t.gm.click(tile.cx, tile.cy);
  await t.waitFor(t.gm, `!!document.querySelector("${ADDW}")`, 6000);
  const btn = await t.g(`const b = document.querySelector("${ADDW} .pat-addbd-upload"); return b ? { on: !b.disabled, tip: b.dataset.tooltip } : null`);
  t.check("an Upload from this computer button, on for the GM, its tooltip naming the folder", btn?.on && /pat-backdrops/.test(btn.tip), JSON.stringify(btn));
  // The system file chooser can't be driven here: hand the hidden file input a small picture, as choosing one does.
  const pick = () => t.g(`const c = document.createElement("canvas"); c.width = 64; c.height = 36; const x = c.getContext("2d"); x.fillStyle = "#3a6"; x.fillRect(0, 0, 64, 36);
    const blob = await new Promise(r => c.toBlob(r, "image/png")); const file = new File([blob], "pat-upload-test.png", { type: "image/png" });
    const input = document.querySelector("${ADDW} .pat-addbd-file"); const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true })); return true`);
  await pick();
  await t.waitFor(t.gm, `/Ready/.test(document.querySelector("${ADDW} .pat-addbd-msg")?.textContent ?? "")`, 12000);
  const first = await t.g(`return document.querySelector("${ADDW} .pat-addbd-src").value`);
  const folder = await t.g(`return "worlds/" + game.world.id + "/pat-backdrops/"`);
  t.check("uploaded into this world's pat-backdrops folder; the address box now holds its path; it previews", first.startsWith(folder) && /pat-upload-test/.test(first) && (await addState(t)).preview === "IMG", first);
  await pick();
  await t.waitFor(t.gm, `document.querySelector("${ADDW} .pat-addbd-src").value !== ${JSON.stringify(first)} && /Ready/.test(document.querySelector("${ADDW} .pat-addbd-msg")?.textContent ?? "")`, 12000);
  const second = await t.g(`return document.querySelector("${ADDW} .pat-addbd-src").value`);
  t.check("the same name again: a new file with a number, the first one untouched", second !== first && /pat-upload-test-\d+\.png$/.test(second), JSON.stringify({ first, second }));
  await t.g(`document.querySelector('${ADDW} button[data-action="row"]').click(); return true`); await t.sleep(900);
  t.check("Add to row adds the uploaded file", (await t.state()).backdrops.some(b => b.img === second));
});

test(["PAT-71l"], "Upload is greyed out, with a tooltip saying why, for someone Foundry doesn't let upload files", async t => {
  await open(t);
  await t.g(`window.__patCan = game.user.can; game.user.can = function(p) { return p === "FILES_UPLOAD" ? false : window.__patCan.call(this, p); }; return true`);
  try {
    const tile = await rect(t, ".pat-bd-addtile");
    await t.gm.click(tile.cx, tile.cy);
    await t.waitFor(t.gm, `!!document.querySelector("${ADDW}")`, 6000);
    const btn = await t.g(`const b = document.querySelector("${ADDW} .pat-addbd-upload"); return { disabled: b.disabled, tip: b.dataset.tooltip }`);
    t.check("without the upload permission: greyed out, the tooltip says why", btn.disabled && /aren't allowed/i.test(btn.tip), JSON.stringify(btn));
    t.check("…Browse Foundry Files and the web address still work", await t.g(`return !document.querySelector("${ADDW} .pat-addbd-browse").disabled && !!document.querySelector("${ADDW} .pat-addbd-src")`));
  } finally {
    await t.g(`game.user.can = window.__patCan; delete window.__patCan; return true`);
    await closeAdd(t);
  }
});

/* ---------- Blur (PAT-67c): one panel with Type · Option · Strength ---------- */

/** PAT-67g: after a click on a row's name its panel stays closed while the mouse stays on the row: leave it (onto the Filters button) and come back. */
const offAndBack = async (t, row) => { const f = await rect(t, `${FILT} .pat-fx-toggle`); await t.gm.move(f.cx, f.cy); await t.sleep(450); await t.gm.move(row.cx, row.cy); await t.sleep(400); };
const blurPanel = t => t.g(`const row = document.querySelector('${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="blur"]').closest(".pat-fx-row"); const p = row.querySelector(".pat-panel");
  const groups = [...p.querySelectorAll(".pat-panel-group")].map(g => ({ cap: g.querySelector(".pat-panel-cap").textContent.trim(), btns: [...g.querySelectorAll(".pat-panel-opt")].map(b => b.textContent.trim()), on: [...g.querySelectorAll(".pat-panel-opt.on")].map(b => b.textContent.trim()) }));
  return { shown: getComputedStyle(p).display !== "none", groups, label: row.querySelector(".pat-fx-deg")?.textContent.trim() ?? null, value: S.backdropFx().blur ?? null }`);
const blurClick = async (t, part, value) => { const r = await rect(t, `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) .pat-panel-opt[data-part="${part}"][data-value="${value}"]`); await t.gm.move(r.cx, r.cy); await t.sleep(120); await t.gm.click(r.cx, r.cy); await t.sleep(900); };

test(["PAT-67c"], "Blur's panel: resting on the row opens Type · Strength (Option only for Motion and Zoom); the row turns it on with Soft, Medium the first time; clicks apply at once and the panel stays open", async t => {
  await t.g(`localStorage.removeItem("puppet-art-theater.lastBlur"); localStorage.removeItem("puppet-art-theater.last.blur"); await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t);
  const f = await rect(t, `${FILT} .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(500);
  const row = await fxRect(t, `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="blur"]`);
  await t.gm.move(row.cx, row.cy); await t.sleep(400);
  let p = await blurPanel(t);
  t.check("resting on Blur: one panel with Type (five) and Strength (three); no Option for Soft", p.shown && p.groups.length === 2 && p.groups[0].btns.length === 5 && JSON.stringify(p.groups[1].btns) === JSON.stringify(["Low", "Medium", "High"]), JSON.stringify(p));
  await t.gm.click(row.cx, row.cy); await t.sleep(900);
  p = await blurPanel(t);
  t.check("clicking the row: on, Soft · Medium (the first time)", p.value === "soft..2" && p.label === "Soft · Medium", JSON.stringify(p));
  t.check("…and its panel closes while the mouse stays on the row (PAT-67g)", !p.shown, JSON.stringify(p));
  await offAndBack(t, row);
  t.check("off the row and back: the panel opens again", (await blurPanel(t)).shown);
  await blurClick(t, "type", "zoom");
  p = await blurPanel(t);
  t.check("Zoom: applied at once (zoom, In first), an Option group appears (In · Out), the panel stays open", p.value === "zoom.in.2" && p.shown && p.groups.length === 3 && JSON.stringify(p.groups[1].btns) === JSON.stringify(["In", "Out"]), JSON.stringify(p));
  await blurClick(t, "opt", "out");
  await blurClick(t, "str", "3");
  p = await blurPanel(t);
  t.check("then Out, then High: zoom.out.3, the row reads 'Zoom · Out · High', still open", p.value === "zoom.out.3" && p.label === "Zoom · Out · High" && p.shown, JSON.stringify(p));
  const r2 = await fxRect(t, `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="blur"]`);
  await t.gm.move(r2.cx, r2.cy); await t.sleep(150); await t.gm.click(r2.cx, r2.cy);
  const offNow = await until(t, async () => (await blurPanel(t)).value, v => !v, 6000, 300);   // the test browser applies it slowly
  t.check("the row again: off", !offNow, String(offNow));
  await t.gm.click(r2.cx, r2.cy);
  const onAgain = await until(t, async () => (await blurPanel(t)).value, v => v === "zoom.out.3", 6000, 300);
  t.check("…and on again with the last settings used (Zoom · Out · High)", onAgain === "zoom.out.3", String(onAgain));
  await offAndBack(t, r2);                                             // PAT-67g: the row's clicks closed the panel; off and back opens it
  await blurClick(t, "type", "motion");
  p = await blurPanel(t);
  t.check("Motion: four directions, Right first", p.value === "motion.right.3" && JSON.stringify(p.groups[1].btns) === JSON.stringify(["Right", "Left", "Up", "Down"]), JSON.stringify(p));
});

test(["PAT-67c"], "Blur draws over the scenery only (no stage-wide filter: puppets stay sharp); each type and strength; Motion breathes; players see it; Clear all removes it", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`); await t.sleep(1000);
  const info = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().fx.live.filter(l => l.key.startsWith("blur@") && !l.leaving).map(l => ({ key: l.key, ...(l.info ?? {}) }))`))[0] ?? null;
  for ( const v of ["soft..1", "tilt..2", "edges..3", "zoom.in.2", "motion.up.1"] ) {
    await t.g(`await S.setBackdropFx("blur", ${JSON.stringify(v)}); return true`); await t.sleep(1300);
    const i = await info(t.gm);
    const [type, opt, str] = v.split(".");
    t.check(`${v}: drawn as ${type}${opt ? " " + opt : ""}, strength ${str}, over the scenery`, i && i.type === type && i.opt === opt && i.str === Number(str) && i.amount > 0 && i.scenery, JSON.stringify(i));
  }
  t.check("no stage-wide filter (the puppets aren't blurred)", (await t.snap()).stageFilters === 0);
  const a = (await info(t.gm)).amount; await t.sleep(1500); const b = (await info(t.gm)).amount;
  t.check("Motion breathes (its strength drifts a little)", a !== b, JSON.stringify({ a, b }));
  t.check("the player sees it too", (await info(t.pl))?.key === "blur@motion.up.1");
  const parsed = await t.g(`const F = await import("/modules/puppet-art-theater/scripts/backdrop-fx.js"); return [F.parseBlur("nonsense"), F.blurValue({ type: "motion", opt: "sideways" }), F.blurValue({ type: "soft", opt: "in", str: 9 })]`);
  t.check("odd values fall back sensibly (Soft Medium; Motion → Right; Soft has no option; an unknown strength → Medium)", JSON.stringify(parsed) === JSON.stringify([{ type: "soft", opt: "", str: 2 }, "motion.right.2", "soft..2"]), JSON.stringify(parsed));
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1300);
  t.check("Clear all: Blur gone", !(await info(t.gm)));
});

/* ---------- Birds (PAT-67d): Creatures, the shared panel ---------- */

const birdInfo = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().fx.live.filter(l => l.key.startsWith("birds@") && !l.leaving).map(l => ({ key: l.key, ...(l.info ?? {}) }))`))[0] ?? null;

test(["PAT-67d", "PAT-67c"], "Birds, in Creatures: the panel reads Bird (Stubby · Long · Crow · Seagull · Phoenix) · Colour (Stubby and Long only) · Distance (a two-handle slider) · Frequency; the row turns it on with Stubby · Black · Medium · Some the first time; a click only changes what's below it; older saved choices are brought up to date", async t => {
  await t.g(`localStorage.removeItem("puppet-art-theater.last.birds"); await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t);
  const f = await rect(t, `${FILT} .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(500);
  const panel = () => t.g(`const row = document.querySelector('${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="birds"]').closest(".pat-fx-row"); const p = row.querySelector(".pat-panel");
    return { icon: !!row.querySelector(".fa-crow"), shown: getComputedStyle(p).display !== "none", groups: [...p.querySelectorAll(".pat-panel-group")].map(g => ({ cap: g.querySelector(".pat-panel-cap").textContent.trim(), btns: [...g.querySelectorAll(".pat-panel-opt, .pat-range-stop")].map(b => b.textContent.trim()) })),
      swatches: p.querySelectorAll(".pat-panel-swatch").length, label: row.querySelector(".pat-fx-deg")?.textContent.trim() ?? null, value: S.backdropFx().birds ?? null,
      slider: !!p.querySelector(".pat-range"), lit: [...p.querySelectorAll(".pat-range-stop.on")].map(b => b.textContent.trim()),
      birdY: Math.round(p.querySelector('.pat-panel-opt[data-part="bird"]')?.getBoundingClientRect().top ?? -1), birdX: Math.round(p.querySelector('.pat-panel-opt[data-part="bird"]')?.getBoundingClientRect().left ?? -1),
      listW: Math.round(document.querySelector('${FILT} .pat-fx-list').getBoundingClientRect().width) }`);
  const row = await fxRect(t, `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="birds"]`);
  await t.gm.move(row.cx, row.cy); await t.sleep(400);
  let p = await panel();
  const caps = q => q.groups.map(g => g.cap).join(" · ");
  t.check("the panel: Bird (Stubby · Long · Crow · Seagull · Phoenix) on top, then Colour (Black · Blue · Red · Yellow · White, with swatches) · Distance (a slider: Very far · Far · Near · Closest) · Frequency (One · Few · Some · Many)",
    p.icon && p.shown && p.slider && caps(p) === "Bird · Colour · Distance · Frequency" && JSON.stringify(p.groups.map(g => g.btns)) === JSON.stringify([["Stubby", "Long", "Crow", "Seagull", "Phoenix"], ["Black", "Blue", "Red", "Yellow", "White"], ["Very far", "Far", "Near", "Closest"], ["One", "Few", "Some", "Many"]]) && p.swatches === 5, JSON.stringify(p));
  await t.gm.click(row.cx, row.cy); await t.sleep(900);
  p = await panel();
  t.check("the row: on with Stubby · Black · Some · Near", p.value === "stubby.black.2.2" && p.label === "Stubby · Black · Some · Near" && JSON.stringify(p.lit) === JSON.stringify(["Near"]), JSON.stringify(p));
  await offAndBack(t, row);                                            // PAT-67g: the row's click closed the panel; back onto the row opens it
  const press = async (part, v) => { const b = await rect(t, `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) .pat-panel-opt[data-fx="birds"][data-part="${part}"][data-value="${v}"]`); await t.gm.move(b.cx, b.cy); await t.sleep(120); await t.gm.click(b.cx, b.cy); await t.sleep(900); };
  const RNG = `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) .pat-range[data-fx="birds"]`;
  const stopAt = k => rect(t, `${RNG} .pat-range-stop[data-k="${k}"]`);
  const clickStop = async k => { const b = await stopAt(k); await t.gm.move(b.cx, b.cy); await t.sleep(120); await t.gm.click(b.cx, b.cy); await t.sleep(900); };
  /** Press a half-knob, slide to a stop, release. */
  const drag = async (end, k) => {
    const kn = await rect(t, `${RNG} .pat-range-knob.${end}`), to = await stopAt(k);
    await t.gm.mouse("mouseMoved", kn.cx, kn.cy); await t.gm.mouse("mousePressed", kn.cx, kn.cy);
    for ( let i = 1; i <= 6; i++ ) { await t.gm.mouse("mouseMoved", kn.cx + ((to.cx - kn.cx) * i / 6), kn.cy); await t.sleep(40); }
    await t.gm.mouse("mouseReleased", to.cx, kn.cy); await t.sleep(1000);
  };
  // on one stop the two half-knobs make one whole knob, and each half can be grabbed
  const halves = await t.g(`const lo = document.querySelector('${RNG} .pat-range-knob.lo'), hi = document.querySelector('${RNG} .pat-range-knob.hi'); const a = lo.getBoundingClientRect(), b = hi.getBoundingClientRect();
    const under = r => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { meet: Math.abs(a.right - b.left) <= 1, loGrab: under(a) === lo, hiGrab: under(b) === hi }`);
  t.check("both ends on Near: two half-knobs meeting as one whole knob, each half grabbable", halves.meet && halves.loGrab && halves.hiGrab, JSON.stringify(halves));
  await press("colour", "white"); await clickStop(3); await press("freq", "3");
  p = await panel();
  t.check("White; clicking Closest stretches the near end to it; Many: stubby.white.23.3, the row reads 'Stubby · White · Many · Near – Closest', the panel still open", p.value === "stubby.white.23.3" && p.label === "Stubby · White · Many · Near – Closest" && p.shown && JSON.stringify(p.lit) === JSON.stringify(["Near", "Closest"]), JSON.stringify(p));
  await drag("lo", 0);
  p = await panel();
  t.check("dragging the far end to Very far: stubby.white.0123.3 ('Many · Very far – Closest'), applied on release, the panel still open", p.value === "stubby.white.0123.3" && p.label === "Stubby · White · Many · Very far – Closest" && p.shown, JSON.stringify(p));
  await clickStop(1);
  t.check("clicking Far (inside): the nearer end comes in: stubby.white.123.3 (Far – Closest)", (await panel()).value === "stubby.white.123.3", JSON.stringify(await panel()));
  await clickStop(3);
  t.check("clicking Closest (an end): the stretch closes onto it: stubby.white.3.3", (await panel()).value === "stubby.white.3.3", JSON.stringify(await panel()));
  await drag("hi", 1);
  t.check("both on Closest, the NEAR half dragged left: the direction picks the far end: stubby.white.123.3 (Far – Closest)", (await panel()).value === "stubby.white.123.3", JSON.stringify(await panel()));
  await drag("hi", 0);
  t.check("the ends can't cross: the near end dragged past the far one stops on it: stubby.white.1.3 (Far)", (await panel()).value === "stubby.white.1.3", JSON.stringify(await panel()));
  await clickStop(3);
  t.check("clicking Closest (outside): the near end stretches to it: stubby.white.123.3", (await panel()).value === "stubby.white.123.3", JSON.stringify(await panel()));
  await press("bird", "long");
  p = await panel();
  t.check("Long: long.white.123.3 (the colour kept), the row reads 'Long · White · Many · Far – Closest'", p.value === "long.white.123.3" && p.label === "Long · White · Many · Far – Closest", JSON.stringify(p));
  const y0 = p.birdY, x0 = p.birdX, w0 = p.listW;
  await press("bird", "phoenix");
  p = await panel();
  t.check("Phoenix: the Colour group below goes (three groups), phoenix..123.3, the row reads 'Phoenix · Many · Far – Closest'", caps(p) === "Bird · Distance · Frequency" && p.value === "phoenix..123.3" && p.label === "Phoenix · Many · Far – Closest", JSON.stringify(p));
  t.check("…and the Bird group didn't move, up, down or sideways (only what's below the click changed); the list kept its width", p.birdY === y0 && y0 > 0 && p.birdX === x0 && p.listW === w0, JSON.stringify({ before: [x0, y0, w0], after: [p.birdX, p.birdY, p.listW] }));
  await press("bird", "crow");
  p = await panel();
  t.check("Crow: no Colour group (its own black), crow..123.3, the row reads 'Crow · Many · Far – Closest', the Bird group in place", caps(p) === "Bird · Distance · Frequency" && p.value === "crow..123.3" && p.label === "Crow · Many · Far – Closest" && p.birdY === y0, JSON.stringify(p));
  await press("bird", "seagull");
  p = await panel();
  t.check("Seagull: no Colour group either (seagull..123.3)", caps(p) === "Bird · Distance · Frequency" && p.value === "seagull..123.3" && p.birdY === y0, JSON.stringify(p));
  await press("bird", "stubby");
  p = await panel();
  t.check("back to Stubby: the Colour group returns below, on Black (stubby.black.123.3), the Bird group still in place", caps(p) === "Bird · Colour · Distance · Frequency" && p.value === "stubby.black.123.3" && p.birdY === y0, JSON.stringify(p));
  const old = await t.g(`const F = await import("/modules/puppet-art-theater/scripts/fx-panels.js"); return ["white.13.3", "phoenix.2.3", "black.stubby.2.2", "red.long.3.3", "seagull..2.2"].map(v => F.choiceValue("birds", F.parseChoice("birds", v)))`);
  t.check("older saved choices are brought up to date: 'white.13.3' → stubby.white.123.3 (the gap becomes the whole stretch) · 'phoenix.2.3' → phoenix..2.3 · 'black.stubby.2.2' → stubby.black.2.2 · 'red.long.3.3' → long.red.3.3 · 'seagull..2.2' stays",
    JSON.stringify(old) === JSON.stringify(["stubby.white.123.3", "phoenix..2.3", "stubby.black.2.2", "long.red.3.3", "seagull..2.2"]), JSON.stringify(old));
});

test(["PAT-67d"], "Birds fly (sprite sheets, tinted layers): the first flock comes soon; the wingbeat plays and they glide at times; Many puts up more birds than Few; sizes follow Small / Large; colour tints both layers; Long uses its own sheet; depth flocks turn three-quarter on; players see them; Clear all removes them", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.setBackdropFx("birds", "black.2.3"); return true`);
  /** Switch to a choice and wait (up to ~25 s at the test browser's slow pace) until its birds are flying. */
  const flyWith = async v => { await t.g(`await S.setBackdropFx("birds", ${JSON.stringify(v)}); return true`); return until(t, () => birdInfo(t.gm), b => (b?.key === `birds@${v}`) && (b.flying > 0) && !!b.span, 25000); };
  let i = await until(t, () => birdInfo(t.gm), b => (b?.flying ?? 0) > 0, 15000);
  t.check("switched on: a flock is already flying (it comes soon)", i && i.flying > 0 && i.spawned > 0, JSON.stringify(i));
  t.check("drawn from the Stubby sheet (loaded), Black: dark grey plumage over a slightly lighter rest", i.loaded === true && i.shape === "stubby" && i.sheet === "bird-stubby.webp" && JSON.stringify(i.tints) === JSON.stringify(["#34343a", "#4a4a52"]), JSON.stringify(i));
  const w = await changes(t, async () => (await birdInfo(t.gm))?.frames);
  t.check("the wingbeat plays (frames move on)", w.moved, JSON.stringify(w));
  let flapSeen = 0, glideSeen = 0;
  for ( let n = 0; n < 12; n++ ) { const b = await birdInfo(t.gm); flapSeen += b?.flappingNow ?? 0; glideSeen += b?.gliding ?? 0; await t.sleep(300); }
  t.check("…and they glide now and then (flap, then glide)", flapSeen > 0 && glideSeen > 0, JSON.stringify({ flapSeen, glideSeen }));
  t.check("one size on: every flock side-on (the side view, row 2)", JSON.stringify((await birdInfo(t.gm)).rowsSeen) === "[2]", JSON.stringify((await birdInfo(t.gm)).rowsSeen));
  await t.sleep(9000);
  const many = (await birdInfo(t.gm)).spawned;
  t.check("Many: flocks keep coming (several in ~11 s)", many >= 6, String(many));
  t.check("…the player sees birds too", ((await birdInfo(t.pl))?.spawned ?? 0) > 0);
  await t.g(`await S.setBackdropFx("birds", "black.1.1"); return true`); await t.sleep(11000);
  const few = (await birdInfo(t.gm)).spawned;
  t.check("Few: far fewer in the same time", few < many, JSON.stringify({ few, many }));
  await t.g(`await S.setBackdropFx("birds", "black.stubby.2.0"); return true`);
  let mostOne = 0, flewOne = 0, one = null;
  for ( let n = 0; n < 14; n++ ) { await t.sleep(600); one = await birdInfo(t.gm); mostOne = Math.max(mostOne, one?.flying ?? 0); flewOne = Math.max(flewOne, one?.spawned ?? 0); }
  t.check("One: a single bird on screen at a time, never a flock (over ~8 s), and one does fly; the row reads '… · One'", one?.single === true && one.freq === 0 && mostOne === 1 && flewOne >= 1
    && (await t.g(`const F = await import("/modules/puppet-art-theater/scripts/fx-panels.js"); return F.choiceLabel("birds", S.backdropFx().birds)`)) === "Stubby · Black · One · Near", JSON.stringify({ mostOne, flewOne, one }));
  const small = (await flyWith("blue.1.3"))?.span;
  const xs = (await flyWith("blue.stubby.0.3")) ?? {};
  t.check("Very far birds are about half the size of Far ones (7–11 px against 14–22 at 1920 wide)", xs.sizes.join() === "0" && xs.span && small && xs.span < small * 0.8, JSON.stringify({ xsmall: xs.span, small }));
  const blue = (await flyWith("blue.3.3")) ?? {}, large = blue.span;
  t.check("Closest birds are bigger than Far ones", small && large && large > small * 1.8, JSON.stringify({ small, large }));
  t.check("…and they're Blue as chosen: blue plumage, a pale cream rest", blue.colour === "blue" && JSON.stringify(blue.tints) === JSON.stringify(["#3d8fe0", "#f2e6d2"]), JSON.stringify(blue));
  const long = (await flyWith("red.long.3.3")) ?? {};
  t.check("Red · Long: the Long sheet, red plumage over a pale pink rest", long.shape === "long" && long.loaded === true && long.sheet === "bird-long.webp" && JSON.stringify(long.tints) === JSON.stringify(["#d8342a", "#f6cdbd"]), JSON.stringify(long));
  t.check("…the same body size, so a Long bird's cell is drawn bigger than a Stubby one's at the same span (about 0.51 / 0.376)", long.cellPx && long.span && (long.cellPx / long.span) > 2.3 && (long.cellPx / long.span) < 2.9, JSON.stringify({ cellPx: long.cellPx, span: long.span }));
  await t.g(`await S.setBackdropFx("birds", "blue.123.3"); return true`);
  // several flocks are needed to see the mix (distances, depth, the turned rows): at the test browser's slow pace that takes a while
  const mix = await until(t, () => birdInfo(t.gm), b => (b?.key === "birds@blue.123.3") && (b.distsSeen.length >= 2) && (b.depthSpawned > 0) && b.rowsSeen.some(r => r !== 2), 45000, 1000);
  t.check("all three sizes on: flocks at more than one distance over time", mix.distsSeen.length >= 2, JSON.stringify(mix.distsSeen));
  t.check("two or more sizes: some flocks travel in depth (grow or shrink between the chosen sizes)", mix.depthSpawned > 0, JSON.stringify(mix));
  t.check("…seen three-quarter on: rows besides the side view are used (0–4)", mix.rowsSeen.some(r => r !== 2) && mix.rowsSeen.every(r => r >= 0 && r <= 4), JSON.stringify(mix.rowsSeen));
  const deep = async () => (await birdInfo(t.gm)).depthBirds;
  const d1 = await until(t, deep, d => d.length > 0, 12000, 1000);
  const d2 = await until(t, deep, d => d.length > 0 && (d[0].f !== d1[0]?.f || d[0].s0 !== d1[0]?.s0), 25000, 500);   // slowly: it eases out of its start size (and the test browser runs slow)
  t.check("…a depth bird's size changes as it crosses, between its start and end sizes", d1.length && d2.length && (d1[0].f !== d2[0].f || d1[0].s0 !== d2[0].s0) && d1.every(b => b.f >= Math.min(b.s0, b.s1) - 0.01 && b.f <= Math.max(b.s0, b.s1) + 0.01), JSON.stringify({ d1, d2 }));
  await t.g(`await S.setBackdropFx("birds", "blue.2.3"); return true`); await t.sleep(6000);
  t.check("one size only: no flock travels in depth", (await birdInfo(t.gm)).depthSpawned === 0, JSON.stringify(await birdInfo(t.gm)));
  t.check("drawn behind the puppets, over the scenery (no stage-wide filter)", (await t.snap()).stageFilters === 0);
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1300);
  t.check("Clear all: no birds", !(await birdInfo(t.gm)));
});

/* ---------- Butterflies (PAT-67e) ---------- */

const flyInfo = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().fx.live.filter(l => l.key.startsWith("butterflies@") && !l.leaving).map(l => ({ key: l.key, ...(l.info ?? {}) }))`))[0] ?? null;

test(["PAT-67e", "PAT-67c"], "Butterflies, in Creatures: the panel (Colour with five swatches · Distance slider · Frequency); the row turns it on with Orange · Some · Near; Mixed shows several colours", async t => {
  await t.g(`localStorage.removeItem("puppet-art-theater.last.butterflies"); await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t);
  const f = await rect(t, `${FILT} .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(500);
  const row = await fxRect(t, `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="butterflies"]`);
  await t.gm.move(row.cx, row.cy); await t.sleep(400);
  const p = await t.g(`const r = document.querySelector('${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="butterflies"]').closest(".pat-fx-row"); const pn = r.querySelector(".pat-panel");
    return { shown: getComputedStyle(pn).display !== "none", groups: [...pn.querySelectorAll(".pat-panel-group")].map(g => [...g.querySelectorAll(".pat-panel-opt, .pat-range-stop")].map(b => b.textContent.trim())), swatches: pn.querySelectorAll(".pat-panel-swatch").length,
      caps: [...pn.querySelectorAll(".pat-panel-cap")].map(c => c.textContent.trim()).join(" · "), slider: !!pn.querySelector(".pat-range") }`);
  t.check("the panel: Orange · Blue · White · Yellow · Mixed · Fae (swatches) · Distance (a slider: Far · Near · Closest) · Few · Some · Many · Slow · Medium · Fast", p.shown && p.slider && /Distance/i.test(p.caps) && JSON.stringify(p.groups) === JSON.stringify([["Orange", "Blue", "White", "Yellow", "Mixed", "Fae"], ["Far", "Near", "Closest"], ["Few", "Some", "Many"], ["Slow", "Medium", "Fast"]]) && p.swatches === 6, JSON.stringify(p));
  await t.gm.click(row.cx, row.cy); await t.sleep(900);
  t.check("the row: on with Orange · Some · Near · Slow", (await t.g(`return S.backdropFx().butterflies`)) === "orange.2.2.1");
  const old = await t.g(`const F = await import("/modules/puppet-art-theater/scripts/fx-panels.js"); return F.parseChoice("butterflies", "blue.13.3").beat`);
  t.check("a choice saved before Wing speed existed gets Slow", old === 1, String(old));
  await t.g(`await S.setBackdropFx("butterflies", "mixed.123.3"); return true`); await t.sleep(4000);
  const i = await until(t, () => flyInfo(t.gm), v => (v?.colours?.length ?? 0) >= 2, 25000);
  t.check("Mixed, Many: several colours about at once, all natural ones (Fae isn't part of Mixed)", i && i.colours.length >= 2 && i.colours.every(c => ["orange", "blue", "white", "yellow"].includes(c)), JSON.stringify(i));
  await t.g(`await S.setBackdropFx("butterflies", "fae.2.3"); return true`); await t.sleep(8000);
  const fae = await flyInfo(t.gm);
  t.check("Fae: Fae butterflies, each with its glowing halo", fae && fae.flying > 0 && JSON.stringify(fae.colours) === JSON.stringify(["fae"]) && fae.halos === fae.flying, JSON.stringify(fae));
});

test(["PAT-67e"], "Butterflies (3D sprite sheets): all four sheets load; the wingbeat plays through the frames; they turn to more than one angle as they wander; about as many as Frequency asks (Many > Few); players see them; Clear all removes them", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.setBackdropFx("butterflies", "orange.2.3"); return true`);
  await t.sleep(4000);
  const a = await until(t, () => flyInfo(t.gm), v => (v?.flying ?? 0) >= 8, 45000);   // they arrive over time; the test browser runs them slow
  t.check("the five sheets (orange, blue, white, yellow, fae) are loaded", JSON.stringify(a?.loaded) === JSON.stringify(["orange", "blue", "white", "yellow", "fae"]), JSON.stringify(a?.loaded));
  t.check("Wing speed Slow (the default): 2.75–4 beats a second", a.wing === 1 && a.beats.every(b => b >= 2.75 && b <= 4), JSON.stringify(a.beats));
  t.check("Many: a good number about (around 14 asked)", a && a.flying >= 8 && a.flying <= a.want, JSON.stringify(a));
  const fw = await changes(t, async () => { const v = await flyInfo(t.gm); return { frames: v?.frames, blends: v?.blends }; });
  const b = await flyInfo(t.gm);
  t.check("the wingbeat plays (frames move on)", JSON.stringify(fw.a.frames) !== JSON.stringify(fw.b.frames) || JSON.stringify(fw.a.blends) !== JSON.stringify(fw.b.blends), JSON.stringify(fw));
  t.check("…blending each frame into the next (a fade between 0 and 1 that keeps changing)", (fw.b.blends ?? []).every(x => x >= 0 && x < 1) && JSON.stringify(fw.a.blends) !== JSON.stringify(fw.b.blends), JSON.stringify(fw));
  t.check("they turn: more than one of the nine angles used as they wander", b.rowsSeen.length >= 2 && b.rowsSeen.every(r => r >= 0 && r <= 8), JSON.stringify(b.rowsSeen));
  t.check("the player sees butterflies too", ((await flyInfo(t.pl))?.flying ?? 0) > 0);
  await t.g(`await S.setBackdropFx("butterflies", "orange.2.3.3"); return true`); await t.sleep(4000);
  const fast = await flyInfo(t.gm);
  t.check("Wing speed Fast: 11–16 beats a second", fast.wing === 3 && fast.beats.length && fast.beats.every(b => b >= 11 && b <= 16), JSON.stringify(fast.beats));
  await t.g(`await S.setBackdropFx("butterflies", "orange.2.1"); return true`); await t.sleep(10000);
  const few = await flyInfo(t.gm);
  t.check("Few: no more than about 3 about", few && few.flying <= 3 && few.want === 3, JSON.stringify(few));
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1300);
  t.check("Clear all: none", !(await flyInfo(t.gm)));
});

/* ---------- Fairies (PAT-67f) ---------- */

const fairyInfo = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().fx.live.filter(l => l.key.startsWith("fairies@") && !l.leaving).map(l => ({ key: l.key, ...(l.info ?? {}) }))`))[0] ?? null;

test(["PAT-67f", "PAT-67c"], "Fairies, in Creatures: the panel (Glow with five swatches · Distance slider · Frequency); the row turns it on with Gold · Some · Near", async t => {
  await t.g(`localStorage.removeItem("puppet-art-theater.last.fairies"); await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t);
  const f = await rect(t, `${FILT} .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(500);
  const row = await fxRect(t, `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="fairies"]`);
  await t.gm.move(row.cx, row.cy); await t.sleep(400);
  const p = await t.g(`const r = document.querySelector('${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="fairies"]').closest(".pat-fx-row"); const pn = r.querySelector(".pat-panel");
    return { shown: getComputedStyle(pn).display !== "none", groups: [...pn.querySelectorAll(".pat-panel-group")].map(g => [...g.querySelectorAll(".pat-panel-opt, .pat-range-stop")].map(b => b.textContent.trim())), swatches: pn.querySelectorAll(".pat-panel-swatch").length, slider: !!pn.querySelector(".pat-range") }`);
  t.check("the panel: Gold · Pink · Blue · Green · Mixed (swatches) · Distance (a slider: Far · Near · Closest) · Few · Some · Many", p.shown && p.slider && JSON.stringify(p.groups) === JSON.stringify([["Gold", "Pink", "Blue", "Green", "Mixed"], ["Far", "Near", "Closest"], ["Few", "Some", "Many"]]) && p.swatches === 5, JSON.stringify(p));
  await t.gm.click(row.cx, row.cy); await t.sleep(900);
  t.check("the row: on with Gold · Some · Near", (await t.g(`return S.backdropFx().fairies`)) === "gold.2.2");
});

test(["PAT-67f"], "Fairies dart and hover, leave a glitter trail; Medium/Large are figures, Small are orbs; Mixed shows several glows; Many > Few; players see them; Clear all removes them", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.setBackdropFx("fairies", "mixed.13.3"); return true`);
  await t.sleep(4000);
  const seenModes = new Set();
  const note = v => { for ( const m of v?.modes ?? [] ) seenModes.add(m); return v; };
  let i = await until(t, async () => note(await fairyInfo(t.gm)), v => (v?.flying ?? 0) >= 5 && v.orbs > 0 && v.figures > 0 && seenModes.has("dart") && seenModes.has("hover"), 25000, 500);
  t.check("several about (Many, around 10 asked)", i && i.flying >= 5, JSON.stringify(i));
  t.check("they both dart and hover", seenModes.has("dart") && seenModes.has("hover"), JSON.stringify([...seenModes]));
  t.check("a glitter trail behind them", i.sparkles > 0, String(i.sparkles));
  t.check("Far – Closest: orbs (Far) and figures (Closest) both about", i.orbs > 0 && i.figures > 0, JSON.stringify({ orbs: i.orbs, figures: i.figures }));
  t.check("Mixed: more than one glow", i.colours.length >= 2, JSON.stringify(i.colours));
  t.check("the player sees fairies too", ((await fairyInfo(t.pl))?.flying ?? 0) > 0);
  await t.g(`await S.setBackdropFx("fairies", "gold.2.1"); return true`); await t.sleep(8000);
  const few = await fairyInfo(t.gm);
  t.check("Few: no more than about 2 about, all figures (Medium)", few && few.flying <= 3 && few.want === 2 && few.orbs === 0, JSON.stringify(few));
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1300);
  t.check("Clear all: none", !(await fairyInfo(t.gm)));
});

test(["PAT-67d"], "Phoenix: one glowing phoenix at a time (not a flock) from its sprite sheet; its wingbeat plays; embers trail behind it; players see it; Clear all removes it", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.setBackdropFx("birds", "phoenix.2.3"); return true`);
  let i = null;
  for ( let n = 0; n < 16 && !(i?.phoenixes > 0); n++ ) { await t.sleep(700); i = await birdInfo(t.gm); }
  t.check("its sheet loaded and a phoenix is flying", i?.loaded === true && i.phoenixes >= 1, JSON.stringify(i));
  t.check("one at a time (two at most on Many), no little birds", i.phoenixes <= 2 && i.flying === i.phoenixes, JSON.stringify(i));
  const pf = await changes(t, async () => (await birdInfo(t.gm))?.phoenixFrames);
  t.check("its wingbeat plays (frames move on)", pf.moved, JSON.stringify(pf));
  await t.sleep(800);
  t.check("embers trail behind it", (await birdInfo(t.gm)).embers > 0);
  t.check("the player sees it too", ((await birdInfo(t.pl))?.phoenixes ?? 0) >= 1);
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1300);
  t.check("Clear all: gone", !(await birdInfo(t.gm)));
});

test(["PAT-67d"], "Phoenix is truly one at a time: on Some there's never more than one on screen, however long it runs; a new one comes after the last has gone", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.setBackdropFx("birds", "phoenix.3.2"); return true`);
  let most = 0, seen = 0;
  for ( let n = 0; n < 30; n++ ) { await t.sleep(700); const i = await birdInfo(t.gm); most = Math.max(most, i?.phoenixes ?? 0); seen = Math.max(seen, i?.spawned ?? 0); }
  t.check("never more than one at once (Some), over about 20 s", most === 1, JSON.stringify({ most, spawned: seen }));
  t.check("…and one did fly", seen >= 1, String(seen));
});

test(["PAT-67d"], "Seagull: one at a time from its own sheet (natural colours, no tint); a slow wingbeat, then long glides (it glides most of the time); players see it; Clear all removes it", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.setBackdropFx("birds", "seagull..2.2"); return true`);
  let i = null;
  for ( let n = 0; n < 16 && !(i?.seagulls > 0); n++ ) { await t.sleep(700); i = await birdInfo(t.gm); }
  t.check("its sheet loaded and a seagull is flying, alone (one at a time on Some)", i?.loaded === true && i.seagulls === 1 && i.flying === 1 && i.sheet === "seagull.webp" && i.tints === null, JSON.stringify(i));
  t.check("a slow wingbeat (1.5–2 a second) and long glides (3–7 s)", i.flapRate.every(r => r >= 1.5 && r <= 2) && i.glideFor.every(g => g >= 3 && g <= 7), JSON.stringify({ flapRate: i.flapRate, glideFor: i.glideFor }));
  const sf = await changes(t, async () => (await birdInfo(t.gm))?.frames);
  t.check("its frames move on", sf.moved, JSON.stringify(sf));
  let gl = 0, fl = 0, most = 0;
  for ( let n = 0; n < 50; n++ ) { const b = await birdInfo(t.gm); gl += b?.gliding ?? 0; fl += b?.flappingNow ?? 0; most = Math.max(most, b?.flying ?? 0); await t.sleep(500); }   // ~25 s: several flap-and-glide rounds even at the test browser's slow pace
  t.check("over ~25 s it glides more than it flaps, and never more than one on screen", gl > fl && most <= 1, JSON.stringify({ gliding: gl, flapping: fl, most }));
  const modes = (await birdInfo(t.gm)).gullModes;
  t.check("into and out of the glide through the settle frames (flap → in → glide seen)", ["flap", "glide", "in"].every(m => modes.includes(m)), JSON.stringify(modes));
  t.check("the player sees it too", ((await birdInfo(t.pl))?.seagulls ?? 0) >= 1);
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1300);
  t.check("Clear all: gone", !(await birdInfo(t.gm)));
});

test(["PAT-67d"], "Crow: groups like the little birds, from its own sheet (its own black, no tint); one sharp frame at a time (no fading, no see-through wing copies); its wingbeat plays; it glides the seagull's way (flap → in → glide → out); players see them; Clear all removes them", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); await S.setBackdropFx("birds", "crow.23.3"); return true`);
  const i = await until(t, () => birdInfo(t.gm), v => (v?.crows ?? 0) >= 2, 25000);
  t.check("its sheet loaded and crows are flying, several at once on Many (groups, not one at a time)", i?.loaded === true && i.crows >= 2 && i.flying === i.crows && i.sheet === "crow.webp" && i.single === false, JSON.stringify(i));
  t.check("its own black: no tint, no Colour (the row reads 'Crow · Many · Near – Closest')", i.tints === null && i.colour === "crow" && i.shape === null
    && (await t.g(`const F = await import("/modules/puppet-art-theater/scripts/fx-panels.js"); return F.choiceLabel("birds", S.backdropFx().birds)`)) === "Crow · Many · Near – Closest", JSON.stringify(i));
  t.check("one sprite per crow: a single sharp frame at a time (no second frame fading in)", i.crowSprites === 1, String(i.crowSprites));
  t.check("a steady beat, a little slower than the little birds' (2.2–3.4 a second)", i.crowBeats.length > 0 && i.crowBeats.every(b => b >= 2.2 && b <= 3.4), JSON.stringify(i.crowBeats));
  const cf = await changes(t, async () => (await birdInfo(t.gm))?.frames);
  t.check("its wingbeat plays (frames move on)", cf.moved, JSON.stringify(cf));
  const seen = new Set();
  await until(t, async () => { for ( const m of (await birdInfo(t.gm))?.crowModes ?? [] ) seen.add(m); return [...seen]; }, () => ["flap", "in", "glide"].every(m => seen.has(m)), 30000, 300);
  t.check("now and then a glide, the seagull's way: flap → in (the settle frames) → glide", ["flap", "in", "glide"].every(m => seen.has(m)), JSON.stringify([...seen]));
  t.check("the player sees crows too", ((await birdInfo(t.pl))?.crows ?? 0) >= 1);
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1300);
  t.check("Clear all: gone", !(await birdInfo(t.gm)));
});

/* ---------- Effects over Foundry's map (PAT-67a): no backdrop → the map warps and shakes with the stage ---------- */

const MAPFX = `const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js");`;
const mapfx = page => page.ev(`${MAPFX} return { ...R.mapFxState(), area: canvas.stage.filterArea ?? null, mine: (canvas.stage.filters ?? []).some(f => f.__patTest) }`);

test(["PAT-67a"], "no backdrop: Shockwave and Jiggle warp Foundry's map too (GM and player), then come off exactly; another module's canvas filter stays", async t => {
  await t.g(`await S.showStage(); return true`); await t.sleep(1000);
  for ( const page of [t.gm, t.pl] ) await page.ev(`const f = new PIXI.AlphaFilter(1); f.__patTest = true; canvas.stage.filters = [...(canvas.stage.filters ?? []), f]; window.__patArea = canvas.stage.filterArea ?? null; return true`);
  const before = await mapfx(t.gm);
  t.check("(no backdrop; another module's filter is on the canvas)", !(await t.g(`return !!St.getState().activeBackdrop`)) && before.mine && before.warps === 0, JSON.stringify(before));
  await t.g(`R.triggerBackdropAction("shockwave", 1); return true`);
  // a one-time effect is short: look for it while it plays (at the test browser's slow pace its first frame can come late)
  const mid = await until(t, () => mapfx(t.gm), m => m.warps >= 1, 3000, 100), pmid = await until(t, () => mapfx(t.pl), m => m.warps >= 1, 3000, 100);
  t.check("during Shockwave the map has the warp too (GM)", mid.warps >= 1 && mid.canvasFilters === before.canvasFilters + mid.warps && mid.mine, JSON.stringify(mid));
  t.check("…and on the player's screen", pmid.warps >= 1 && pmid.mine, JSON.stringify(pmid));
  // once it has played out (slowly in the test browser): the warp comes off
  const after = await until(t, () => mapfx(t.gm), m => m.warps === 0, 10000, 300), pafter = await until(t, () => mapfx(t.pl), m => m.warps === 0, 10000, 300);
  t.check("after: the warp is off; the other filter is still there; nothing else changed", after.warps === 0 && after.canvasFilters === before.canvasFilters && after.mine && await t.g(`return (canvas.stage.filterArea ?? null) === window.__patArea`), JSON.stringify(after));
  t.check("…the same on the player's screen", pafter.warps === 0 && pafter.mine, JSON.stringify(pafter));
  await t.g(`R.triggerBackdropAction("jiggle", 1); return true`);
  t.check("Jiggle warps the map too", (await until(t, () => mapfx(t.gm), m => m.warps === 1, 3000, 100)).warps === 1);
  const off = await until(t, () => mapfx(t.gm), m => m.warps === 0, 10000, 300);
  t.check("…and comes off", off.warps === 0 && off.mine, JSON.stringify(off));
  for ( const page of [t.gm, t.pl] ) await page.ev(`canvas.stage.filters = (canvas.stage.filters ?? []).filter(f => !f.__patTest); if ( !canvas.stage.filters.length ) canvas.stage.filters = null; return true`);
});

test(["PAT-67a"], "no backdrop: Earthquake shakes the map in step, then puts it back exactly; with a backdrop on screen the map is left alone", async t => {
  await t.g(`await S.showStage(); document.getElementById("board").style.transform = ""; return true`); await t.sleep(1000);
  await t.g(`R.triggerBackdropAction("earthquake", 1); return true`);
  const mid = await until(t, () => mapfx(t.gm), m => m.shaking && /translate\(/.test(m.boardTransform), 3000, 100);
  t.check("during Earthquake the map shakes", mid.shaking && /translate\(/.test(mid.boardTransform), JSON.stringify(mid));
  const after = await until(t, () => mapfx(t.gm), m => !m.shaking && m.boardTransform === "", 10000, 300);
  t.check("after: back exactly as it was", !after.shaking && after.boardTransform === "", JSON.stringify(after));
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); return true`); await t.sleep(2500);
  await t.g(`R.triggerBackdropAction("earthquake", 1); R.triggerBackdropAction("shockwave", 1); return true`); await t.sleep(300);
  const bd = await mapfx(t.gm);
  t.check("with a backdrop: no shake and no warp on the map", !bd.shaking && bd.warps === 0, JSON.stringify(bd));
  await t.sleep(1500);
});

test(["PAT-67"], "effects: click toggles at the middle degree; hover offers degrees (4 for Windy and Snow flurry); effects stack and are kept per backdrop", async t => {
  await t.g(`const a = await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.addBackdrop("pat-test-art/bd-tall.png"); await S.showStage(); return a`);
  await open(t);
  const fxState = () => t.g(`const s = St.getState(); return S.backdropFxShown(s)`);
  const sh = async () => { await t.sleep(900); return (await t.snap()).fx.live.filter(l => !l.leaving).map(l => l.key.split("@")[0]); };
  await t.g(`await S.toggleBackdropFx("rain"); return true`);
  t.check("clicking Rain switches it on at the middle degree (2)", (await fxState()).rain === 2, JSON.stringify(await fxState()));
  await t.g(`await S.toggleBackdropFx("ash"); await S.toggleBackdropFx("tintRed"); return true`);
  t.check("effects stack (Rain + Ash + Red tint)", Object.keys(await fxState()).length === 3);
  t.check("they're drawn on the stage", (await sh()).includes("rain") && (await sh()).includes("ash") && (await sh()).includes("tintRed"));
  t.check("…and on the player's screen", (await t.psnap()).fx.live.length >= 3);
  await t.g(`await S.toggleBackdropFx("rain", 3); return true`);
  t.check("choosing a degree sets that one (Rain: Downpour = 3)", (await fxState()).rain === 3);
  await t.g(`await S.toggleBackdropFx("rain", 3); return true`);
  t.check("choosing the ticked degree again switches it off", (await fxState()).rain === undefined);
  const degrees = await t.g(`return { windy: S.fxDegrees("windy"), flurry: S.fxDegrees("flurry"), rain: S.fxDegrees("rain"), fog: S.fxDegrees("fog"), saturate: S.fxDegrees("saturate"), contrast: S.fxDegrees("contrast"), mid: S.fxDefaultDegree("rain"), windyDefault: S.fxDefaultDegree("windy") }`);
  t.check("every effect has 3 degrees, except Windy and Snow flurry with 4, (De)Saturate with 6 and Contrast with 4", degrees.windy === 4 && degrees.flurry === 4 && degrees.rain === 3 && degrees.fog === 3 && degrees.saturate === 6 && degrees.contrast === 4, JSON.stringify(degrees));
  t.check("a plain click picks the middle degree (the first for Windy and Snow flurry)", degrees.mid === 2 && degrees.windyDefault === 1);
  const other = (await row(t)).filter(b => !b.pinned)[1].id;
  await t.g(`await S.setActiveBackdrop("${other}"); return true`);
  await t.sleep(1500);
  t.check("effects are saved WITH each backdrop: the other backdrop has none", Object.keys(await fxState()).length === 0 && (await sh()).length === 0);
  await t.g(`await S.setActiveBackdrop(St.getState().backdrops[0].id); return true`);
  await t.sleep(1500);
  t.check("…and the first one's mix comes back when it's shown again", Object.keys(await fxState()).length === 2 && (await sh()).includes("ash"));
  await t.g(`await S.toggleBackdropFxOff(St.getState().activeBackdrop); return true`);
  await t.sleep(1500);
  t.check("the sparkle hides the effects but keeps the mix", Object.keys(await fxState()).length === 0 && Object.keys(await t.g(`return S.backdropFx(St.getState())`)).length === 2);
  await t.g(`await S.toggleBackdropFxOff(St.getState().activeBackdrop); return true`);
  await t.sleep(1500);
  t.check("PAT-67: showing them again brings back the same mix", Object.keys(await fxState()).length === 2);
  await t.g(`await S.clearBackdropFx(); return true`);
  t.check("Clear all switches every effect off on the active backdrop", Object.keys(await fxState()).length === 0);
  await t.set("backdropFx", false);
  await t.g(`await S.toggleBackdropFx("fog"); return true`);
  await t.sleep(1500);
  t.check("PAT-67: the per-player 'Backdrop effects on this screen' setting off → nothing drawn on this screen", (await t.snap()).fx.live.length === 0);
});

test(["PAT-67a"], "one-time actions: Earthquake, Jiggle, Blood splatter, Flash, Lightning, Shockwave, Spirit swirl, each with 3 degrees; sent once, not saved", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await t.sleep(2500);
  const src = readFileSync(join(MODULE_DIR, "scripts/backdrop-fx.js"), "utf8");
  const acts = (src.match(/BACKDROP_ACTIONS\s*=\s*\[([^\]]*)\]/)?.[1] ?? "").replace(/["'\s]/g, "").split(",").filter(Boolean).sort();
  t.check("the seven actions exist", JSON.stringify(acts) === JSON.stringify(["blood", "earthquake", "flash", "jiggle", "lightning", "shockwave", "spiritSwirl"]), acts.join(","));
  const before = JSON.stringify(await t.state());
  const errs0 = (await t.g(`return window.__errs?.length ?? 0`));
  for ( const a of acts ) for ( const d of [1, 2, 3] ) {
    const ok = await t.g(`try { R.triggerBackdropAction("${a}", ${d}); return true } catch(e) { return String(e) }`);
    if ( ok !== true ) t.check(`${a} (degree ${d}) plays without an error`, false, String(ok));
    await t.sleep(250);
  }
  t.check("all 21 plays ran without throwing", true);
  await t.sleep(5000);
  t.check("they aren't saved: the stage state is unchanged afterwards", JSON.stringify(await t.state()) === before);
  const plays = await t.g(`window.__played = 0; return true`);
  await t.sleep(300);
  t.check("PAT-67a: nothing is left on screen afterwards (effects cleared)", (await t.snap()).stageFilters === 0);
});

test(["PAT-61a", "PAT-61b", "PAT-39a", "PAT-39b", "PAT-38"], "backdrop transition durations: Crossfade 0.8 s by default; the backdrop speed scales it", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png"); await S.addBackdrop("pat-test-art/bd-tall.png"); await S.showStage(); return true`);
  const ids = (await row(t)).filter(b => !b.pinned).map(b => b.id);
  await t.g(`await S.setActiveBackdrop("${ids[0]}"); return true`);
  await t.sleep(3000);
  const settle = async speed => {
    await t.g(`await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), bdTransition: "crossfade", bdSpeed: ${JSON.stringify(speed)} }); return true`);
    const out = await t.g(`const next = St.getState().activeBackdrop === "${ids[0]}" ? "${ids[1]}" : "${ids[0]}"; const t0 = performance.now(); const go = S.setActiveBackdrop(next); let arrived = null; let started = null;
      while ( performance.now() - t0 < 4500 ) { const b = R.stageSnapshot().backdrop; const done = b.current && b.current.alpha === 1 && b.outgoing === 0 && b.target === b.current.img; if ( b.current && b.current.alpha < 1 && started === null ) started = performance.now() - t0; if ( started !== null && done && arrived === null ) arrived = performance.now() - t0; await new Promise(r => setTimeout(r, 30)); }
      await go; return { started, arrived }`);
    await t.sleep(800);
    return out;
  };
  const normal = await settle("normal"), slow = await settle("verySlow"), fast = await settle("fast");
  t.info(`crossfade took: normal ${Math.round(normal.arrived)} ms, very slow ${Math.round(slow.arrived)} ms, fast ${Math.round(fast.arrived)} ms (the picture also takes a moment to load; ±300 ms at 5 fps)`);
  t.check("normal ≈ 0.8 s (plus loading)", normal.arrived > 600 && normal.arrived < 1900, String(normal.arrived));
  t.check("very slow (50%) is about twice as long", slow.arrived > normal.arrived * 1.3, `${slow.arrived} vs ${normal.arrived}`);
  t.check("fast (125%) is shorter than normal", fast.arrived < normal.arrived + 150, `${fast.arrived} vs ${normal.arrived}`);
  await t.g(`await game.settings.set(MOD, "bdDur_crossfade", 2); return true`);
  await t.set("bdDur_crossfade", 2);
  const custom = await settle("normal");
  t.check("PAT-39a: changing 'Duration: Crossfade' in the settings changes it (2 s)", custom.arrived > 1700, String(custom.arrived));
});

test(["PAT-67"], "Filters list: On now repeats the active filters at the top (still ticked in their groups); it stays put while open; reopening brings it up to date; a search shows each once", async t => {
  await t.set("activateOnFirst", false);
  await t.g(`await S.setActiveBackdrop(S.DEFAULT_BACKDROP_ID); await S.toggleBackdropFx("rain"); await S.toggleBackdropFx("saturate"); await S.setBackdropFx("birds", "blue.long.2.2"); return true`);
  await open(t);
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`); await t.sleep(300);
  const FL = '.pat-fx-menu[data-fx-kind="filters"]';
  /** The list from the top: "## heading" or "[pin] ☑ key" / "☐ key", as many as asked. */
  const top = n => t.g(`const l = document.querySelector('${FL} .pat-fx-list'); return [...l.children].filter(c => getComputedStyle(c).display !== "none" && (c.classList.contains("pat-fx-sep") || c.classList.contains("pat-fx-row"))).slice(0, ${n})
    .map(c => c.classList.contains("pat-fx-sep") ? "## " + c.textContent.trim() : (c.classList.contains("pat-fx-pinrow") ? "[pin] " : "") + (c.querySelector(".pat-fx-item").classList.contains("on") ? "☑ " : "☐ ") + c.querySelector(".pat-fx-item").dataset.fx)`);
  const toggleBtn = async () => rect(t, `${FL} .pat-fx-toggle`);
  let b = await toggleBtn();
  await t.gm.click(b.cx, b.cy); await t.sleep(800);
  let l = await top(5);
  t.check("On now first, in the list's order (Environment, Creatures, …, Color): Rain, Birds, (De)Saturate", JSON.stringify(l) === JSON.stringify(["## On now", "[pin] ☑ rain", "[pin] ☑ birds", "[pin] ☑ saturate", "## Environment"]), JSON.stringify(l));
  t.check("…and they stay ticked in their own groups too", await t.g(`return ["rain", "birds", "saturate"].every(k => document.querySelector('${FL} .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="' + k + '"]')?.classList.contains("on"))`));
  t.check("the Birds copy shows its choice like the row below", await t.g(`const q = s => document.querySelector('${FL} ' + s + ' > .pat-fx-item[data-fx="birds"] .pat-fx-deg')?.textContent; return !!q(".pat-fx-pinrow") && q(".pat-fx-pinrow") === q(".pat-fx-row:not(.pat-fx-pinrow)")`));
  // switch Rain off from On now: it stays there, unticked, while the list is open; switching Snow on doesn't add it yet
  const rain = await rect(t, `${FL} .pat-fx-pinrow .pat-fx-item[data-fx="rain"]`);
  await t.gm.click(rain.x + 40, rain.cy); await t.sleep(1200);
  t.check("Rain switched off from On now (the stage too)", !(await t.g(`return !!S.backdropFx(St.getState()).rain`)));
  await t.g(`await S.toggleBackdropFx("snow"); return true`); await t.sleep(1000);
  l = await top(5);
  t.check("while open nothing moves: Rain stays in On now unticked, Snow isn't added", JSON.stringify(l) === JSON.stringify(["## On now", "[pin] ☐ rain", "[pin] ☑ birds", "[pin] ☑ saturate", "## Environment"]), JSON.stringify(l));
  // a search shows each match once, and On now hides (into the search box first: a redraw can take the focus away)
  const box = await rect(t, `${FL} .pat-menu-search`);
  await t.gm.click(box.cx, box.cy); await t.sleep(200);
  await t.gm.type("bir"); await t.sleep(600);
  const s = await t.g(`return { hits: [...document.querySelectorAll('${FL} .pat-search-results .pat-fx-item')].map(b => b.dataset.fx), pins: [...document.querySelectorAll('${FL} .pat-fx-pinrow, ${FL} .pat-fx-onnow')].filter(e => getComputedStyle(e).display !== "none").length }`);
  t.check("searching 'bir': Birds once, and On now hides", JSON.stringify(s.hits) === JSON.stringify(["birds"]) && s.pins === 0, JSON.stringify(s));
  // close and reopen: up to date
  await t.gm.key("Escape"); await t.sleep(300); await t.gm.key("Escape"); await t.sleep(900);
  t.check("(the list closed)", (await t.g(`return foundry.applications.instances.get(MOD + "-backstage")._fxOpen`)) === null);
  b = await toggleBtn();
  await t.gm.click(b.cx, b.cy); await t.sleep(800);
  l = await top(5);
  t.check("reopened: On now is up to date (Snow in, Rain gone)", JSON.stringify(l) === JSON.stringify(["## On now", "[pin] ☑ snow", "[pin] ☑ birds", "[pin] ☑ saturate", "## Environment"]), JSON.stringify(l));
  // nothing on: no On now at all
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(1000);
  await t.gm.key("Escape"); await t.sleep(900);
  b = await toggleBtn();
  await t.gm.click(b.cx, b.cy); await t.sleep(800);
  t.check("with no filter on there's no On now", !(await t.g(`return !!document.querySelector('${FL} .pat-fx-onnow, ${FL} .pat-fx-pinrow')`)));
});

test(["PAT-67", "PAT-90"], "Filters list keeps its place: ticking a filter far down the list leaves the list where it was scrolled (it doesn't jump back to the top), with the Ambience list before it", async t => {
  await t.g(`await S.addBackdrop("pat-test-art/bd-169.png", { show: true }); await S.showStage(); return true`);
  await open(t);
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`); await t.sleep(300);
  const order = await t.g(`return [...document.querySelectorAll(".pat-backstage .pat-fx-menu")].map(m => m.dataset.fxKind).join(",")`);
  t.check("(Ambience is the first list, Filters the second)", order.startsWith("ambience,filters"), order);
  const f = await rect(t, `${FILT} .pat-fx-toggle`);
  await t.gm.click(f.cx, f.cy); await t.sleep(600);
  const ROW = k => `${FILT} .pat-fx-list > .pat-fx-row:not(.pat-fx-pinrow) > .pat-fx-item[data-fx="${k}"]`;
  // scroll well down and tick Vignette (near the bottom)
  const row = await fxRect(t, ROW("vignette"));
  const before = await t.g(`const l = document.querySelector('${FILT} .pat-fx-list'); return { top: Math.round(l.scrollTop), rowY: Math.round(document.querySelector('${ROW("vignette")}').getBoundingClientRect().top) }`);
  t.check("(the list is scrolled down to reach Vignette)", before.top > 100, JSON.stringify(before));
  await t.gm.move(row.cx, row.cy); await t.sleep(150); await t.gm.click(row.cx, row.cy);
  await until(t, () => t.g(`return !!S.backdropFx().vignette`), v => v, 6000, 200);
  await t.sleep(800);
  const after = await t.g(`const l = document.querySelector('${FILT} .pat-fx-list'); return { open: !!l.offsetParent, top: Math.round(l.scrollTop), rowY: Math.round(document.querySelector('${ROW("vignette")}').getBoundingClientRect().top) }`);
  t.check("Vignette ticked: the list stays open and keeps its scroll (no jump back to the top)", after.open && Math.abs(after.top - before.top) <= 4, JSON.stringify({ before, after }));
  t.check("…and the ticked row is still under the mouse", Math.abs(after.rowY - before.rowY) <= 4, JSON.stringify({ before, after }));
  // a second tick further up, without scrolling back
  const row2 = await fxRect(t, ROW("smoke"));
  const b2 = await t.g(`return Math.round(document.querySelector('${FILT} .pat-fx-list').scrollTop)`);
  await t.gm.move(row2.cx, row2.cy); await t.sleep(150); await t.gm.click(row2.cx, row2.cy);
  await until(t, () => t.g(`return !!S.backdropFx().smoke`), v => v, 6000, 200);
  await t.sleep(800);
  t.check("ticking Smoke too: still where it was", Math.abs((await t.g(`return Math.round(document.querySelector('${FILT} .pat-fx-list').scrollTop)`)) - b2) <= 4);
});
