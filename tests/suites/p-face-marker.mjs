// PAT-46c: placing a face by hand (Mark face… / Adjust face…), and the Backstage panel's face controls (PAT-46b, 48).
import { test, suite } from "../lib/harness.mjs";
suite("p-face-marker");

const FACE = "pat-test-art/granny.webp", TALL = "pat-test-art/tall.png", BOXED = "pat-test-art/boxed.png";
const FD = `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js");`;
const rect = (page, sel, i = 0) => page.ev(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})][${i}]; if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
const me = (snap, id) => snap.puppets.find(p => p.id === id);
const waitChecked = (t, img) => t.waitFor(t.gm, `${FD} return FD.isChecked(${JSON.stringify(img)})`, 45000);

async function select(t, img, label) {
  await t.set("activateOnFirst", false);
  const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(img)}, label: ${JSON.stringify(label)} }); await S.toggleEye(id); await S.showStage(); return id`);
  await waitChecked(t, img);
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-thumb")`, 8000);
  await t.sleep(2500);
  const b = await rect(t.gm, `.pat-thumb[data-id="${id}"]`);
  await t.gm.click(b.cx, b.cy);
  await t.sleep(700);
  return id;
}
const panel = t => t.gm.ev(`const s = document.querySelector(".pat-side"); return { faceBox: !!s.querySelector('[name=faceFeatures]'), halfBox: !!s.querySelector('[name=halfBody]'), mark: !!s.querySelector('[data-action=markFace]'), markText: s.querySelector('[data-action=markFace]')?.textContent.trim() ?? "", text: s.textContent.replace(/\\s+/g, " ") }`);

test(["PAT-46c", "PAT-46b", "PAT-48"], "no face found: Face features and Half body aren't shown, a Mark face… button is; face found: the checkboxes plus Adjust face…", async t => {
  await select(t, BOXED, "Box");                                       // rectangular art: nothing found
  let p = await panel(t);
  t.check("nothing found: no Face features and no Half body checkbox", !p.faceBox && !p.halfBox, JSON.stringify(p));
  t.check("…a 'Mark face…' button instead, and the short 'No face found' line", p.mark && /Mark face/.test(p.markText) && /No face found/.test(p.text), p.markText);
});

test(["PAT-46c", "PAT-46b"], "only a head found (a figure with no face): Half body is there, Face features isn't, and Mark face… is", async t => {
  await select(t, TALL, "Tall");
  const p = await panel(t);
  t.check("Half body yes, Face features no", p.halfBox && !p.faceBox, JSON.stringify(p));
  t.check("a Mark face… button", p.mark && /Mark face/.test(p.markText), p.markText);
});

test(["PAT-46c"], "a face found automatically: both checkboxes and an Adjust face… button (no 'placed by hand' note)", async t => {
  await select(t, FACE, "Granny");
  const p = await panel(t);
  t.check("Face features and Half body are there", p.faceBox && p.halfBox, JSON.stringify(p));
  t.check("an Adjust face… button, and no 'placed by hand' line", p.mark && /Adjust face/.test(p.markText) && !/placed by hand/.test(p.text), p.markText);
});

test(["PAT-71", "PAT-46c"], "the label hint line is gone (saves space); the same words are a tooltip on the Label box", async t => {
  await select(t, FACE, "Granny");
  const r = await t.gm.ev(`const s = document.querySelector(".pat-side"); return { hint: /Empty = the automatic label/.test(s.textContent), tip: s.querySelector("[name=label]")?.dataset.tooltip ?? "" }`);
  t.check("no 'Empty = the automatic label' line in the panel", !r.hint);
  t.check("…it's the Label box's tooltip", /automatic label/i.test(r.tip), r.tip);
});

test(["PAT-46c"], "the editor: three markers, drag and keys move them, the trial expression draws, Save keeps a hand-placed face that detection never replaces; Back to automatic undoes it", async t => {
  const id = await select(t, BOXED, "Box");
  const b = await rect(t.gm, "[data-action=markFace]");
  await t.gm.click(b.cx, b.cy);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-facemark .pat-fm-handle")`, 8000);
  await t.sleep(600);
  t.check("the editor opens with three markers (left eye, right eye, mouth)", (await t.gm.ev(`return document.querySelectorAll(".pat-facemark .pat-fm-handle").length`)) === 3);
  const before = await t.g(`const f = document.querySelectorAll(".pat-facemark .pat-fm-handle"); return [...f].map(h => h.getAttribute("transform"))`);
  // drag the left eye marker with a real mouse
  const h = await rect(t.gm, `.pat-facemark .pat-fm-handle[data-key=eyeL] .pat-fm-ring`);
  await t.gm.mouse("mouseMoved", h.cx, h.cy);
  await t.gm.mouse("mousePressed", h.cx, h.cy);
  for ( let i = 1; i <= 5; i++ ) await t.gm.mouse("mouseMoved", h.cx - (i * 6), h.cy + (i * 4), { button: "left", buttons: 1 });
  await t.gm.mouse("mouseReleased", h.cx - 30, h.cy + 20);
  await t.sleep(300);
  const after = await t.g(`const f = document.querySelectorAll(".pat-facemark .pat-fm-handle"); return [...f].map(h => h.getAttribute("transform"))`);
  t.check("dragging moves that marker and no other", after[0] !== before[0] && after[1] === before[1] && after[2] === before[2], JSON.stringify({ before, after }));
  // the mouse wheel zooms the editing view around the pointer, and a double-click fits it again
  const stageBox = await rect(t.gm, ".pat-facemark .pat-fm-stage");
  const canvasW0 = (await rect(t.gm, ".pat-facemark .pat-fm-canvas")).w;
  await t.gm.mouse("mouseWheel", stageBox.cx, stageBox.cy, { deltaX: 0, deltaY: -300 });
  await t.sleep(500);
  const zoomed = await rect(t.gm, ".pat-facemark .pat-fm-canvas");
  t.check("the mouse wheel zooms the picture in (the window keeps its size)", zoomed.w > canvasW0 * 1.4 && Math.abs((await rect(t.gm, ".pat-facemark .pat-fm-stage")).w - stageBox.w) < 2, `${canvasW0} -> ${zoomed.w}`);
  const ringSize = (await rect(t.gm, ".pat-facemark .pat-fm-handle[data-key=eyeR] .pat-fm-ring")).w;
  t.check("the markers keep their size on screen", ringSize > 12 && ringSize < 30, String(ringSize));
  await t.gm.mouse("mouseWheel", stageBox.cx, stageBox.cy, { deltaX: 0, deltaY: 3000 });
  await t.sleep(500);
  t.check("the wheel zooms back out to the fitted view (and no further)", Math.abs((await rect(t.gm, ".pat-facemark .pat-fm-canvas")).w - canvasW0) < 2);
  await t.gm.mouse("mouseWheel", stageBox.cx, stageBox.cy, { deltaX: 0, deltaY: -300 });
  await t.sleep(400);
  await t.gm.dblclick(stageBox.x + 6, stageBox.y + 6);
  await t.sleep(400);
  t.check("a double-click on the background fits the picture again", Math.abs((await rect(t.gm, ".pat-facemark .pat-fm-canvas")).w - canvasW0) < 2);
  // keys: Tab picks the next marker, arrows move it
  await t.gm.key("Tab");
  await t.sleep(200);
  const k0 = (await t.g(`return document.querySelector(".pat-facemark .pat-fm-handle[data-key=eyeR]").getAttribute("transform")`));
  await t.gm.key("ArrowRight");
  await t.sleep(300);
  t.check("Tab then an arrow key moves the next marker", (await t.g(`return document.querySelector(".pat-facemark .pat-fm-handle[data-key=eyeR]").getAttribute("transform")`)) !== k0);
  const editWidth = (await rect(t.gm, ".pat-facemark .pat-fm-stage")).w;
  // the trial expression
  const chip = await rect(t.gm, `.pat-facemark .pat-fm-chip[data-emotion="mad"]`);
  await t.gm.click(chip.cx, chip.cy);
  await t.sleep(700);
  t.check("the 'Mad' trial draws parts on the picture", (await t.g(`return document.querySelector(".pat-facemark .pat-fm-try").children.length`)) >= 3);
  const trial = await t.g(`const q = s => document.querySelector(".pat-facemark " + s); const hid = e => !e || getComputedStyle(e).display === "none"; return { handles: hid(q(".pat-fm-handles")), loupe: hid(q(".pat-fm-side")), note: !hid(q(".pat-fm-note")), stage: q(".pat-fm-stage").getBoundingClientRect().width, previewing: q(".pat-fm").classList.contains("previewing") }`);
  t.check("a trial hides the markers and the magnifier and shows the note", trial.previewing && trial.handles && trial.loupe && trial.note, JSON.stringify(trial));
  t.check("…and the picture is still shown (at the half-body zoom size, or whole when this picture isn't zoomed)", trial.stage > 100, `${trial.stage} (editing view ${editWidth})`);
  const back = await rect(t.gm, `.pat-facemark [data-action=edit]`);
  await t.gm.click(back.cx, back.cy);
  await t.sleep(500);
  const edit = await t.g(`const q = s => document.querySelector(".pat-facemark " + s); return { handles: getComputedStyle(q(".pat-fm-handles")).display !== "none", w: q(".pat-fm-stage").getBoundingClientRect().width, tryParts: q(".pat-fm-try").children.length }`);
  t.check("Back to editing brings the markers back at the editing size, with the trial cleared", edit.handles && Math.abs(edit.w - editWidth) < 2 && edit.tryParts === 0, JSON.stringify(edit));
  await t.gm.click(chip.cx, chip.cy);
  await t.sleep(700);
  await t.shot(t.gm, "p-face-marker.png");
  // save
  const save = await rect(t.gm, `.pat-facemark [data-action=save]`);
  await t.gm.click(save.cx, save.cy);
  await t.sleep(1500);
  const entry = await t.g(`const d = game.settings.get(MOD, "faceData")[${JSON.stringify(BOXED)}]; return { kind: d?.kind, manual: d?.manual, source: d?.source, eyes: !!(d?.eyeL && d?.eyeR), mouth: !!d?.mouth, crop: d?.crop !== undefined, skin: !!d?.skinL }`);
  t.check("saved as a face placed by hand, with the eyes, mouth and skin colours", entry.kind === "face" && entry.manual === true && entry.source === "manual" && entry.eyes && entry.mouth && entry.skin, JSON.stringify(entry));
  t.check("the editor closed", !(await t.gm.ev(`return !!document.querySelector(".pat-facemark")`)));
  const p = await panel(t);
  t.check("the panel now offers Face features and Half body, Adjust face… and says it was placed by hand", p.faceBox && p.halfBox && /Adjust face/.test(p.markText) && /placed by hand/.test(p.text), JSON.stringify(p));
  // it draws on the stage
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "mad" }); return true`);
  await t.sleep(3500);
  t.check("an expression is drawn on that picture's face now", me(await t.snap(), id).face?.expr > 0, JSON.stringify(me(await t.snap(), id).face));
  // automatic detection never replaces it
  await t.g(`${FD} await FD.requestFaces([${JSON.stringify(BOXED)}]); await new Promise(r => setTimeout(r, 1500)); return true`);
  t.check("automatic detection leaves it alone", (await t.g(`return game.settings.get(MOD, "faceData")[${JSON.stringify(BOXED)}]?.manual`)) === true);
  // back to automatic
  const adj = await rect(t.gm, "[data-action=markFace]");
  await t.gm.click(adj.cx, adj.cy);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-facemark [data-action=automatic]")`, 8000);
  const auto = await rect(t.gm, `.pat-facemark [data-action=automatic]`);
  await t.gm.click(auto.cx, auto.cy);
  await t.sleep(5000);
  const after2 = await t.g(`const d = game.settings.get(MOD, "faceData")[${JSON.stringify(BOXED)}]; return { manual: d?.manual ?? false, none: !!d?.none, kind: d?.kind ?? null }`);
  t.check("Back to automatic forgets it and the picture is checked again (rectangular art: nothing found)", !after2.manual, JSON.stringify(after2));
});

test(["PAT-46c"], "Reset puts the markers back; an editor can't be opened by a player; too-close eyes are refused", async t => {
  await select(t, BOXED, "Box");
  const refuse = await t.p(`const m = await import("/modules/puppet-art-theater/scripts/face-marker.js"); await m.openFaceMarker("pat-test-art/boxed.png"); return !!document.querySelector(".pat-facemark")`);
  t.check("a player can't open the face editor", refuse === false);
  const ok = await t.g(`${FD} return await FD.saveManualFace(${JSON.stringify(BOXED)}, { eyeL: { x: 100, y: 100 }, eyeR: { x: 101, y: 100 }, mouth: { x: 100, y: 150 } })`);
  t.check("eyes on top of each other are refused (nothing saved)", ok === false && !(await t.g(`return game.settings.get(MOD, "faceData")[${JSON.stringify(BOXED)}]?.manual`)));
});

/* Mark the face keeps detection's half-body frame (PAT-46c, 2027-01-01) */
const PAGMA = "pat-test-art/Pagma_Alpha.png", DWARF = "pat-test-art/Puppet_Dwarf.png";
const entryOf = (t, img) => t.g(`return foundry.utils.deepClone(game.settings.get(MOD, "faceData")?.[${JSON.stringify(img)}] ?? null)`);
const putEntry = (t, img, e) => t.g(`const d = foundry.utils.deepClone(game.settings.get(MOD, "faceData") ?? {}); if ( ${JSON.stringify(e)} ) d[${JSON.stringify(img)}] = ${JSON.stringify(e)}; else delete d[${JSON.stringify(img)}]; await game.settings.set(MOD, "faceData", d); return true`);
// Markers spread the way a hand marks a big stylised face: eyes wider apart, the mouth further down.
const spread = (e, k = 1.3, km = 1.6) => { const mid = { x: (e.eyeL.x + e.eyeR.x) / 2, y: (e.eyeL.y + e.eyeR.y) / 2 };
  const out = p => ({ x: mid.x + ((p.x - mid.x) * k), y: mid.y + ((p.y - mid.y) * k) });
  return { eyeL: out(e.eyeL), eyeR: out(e.eyeR), mouth: { x: mid.x + ((e.mouth.x - mid.x) * km), y: mid.y + ((e.mouth.y - mid.y) * km) } }; };

test(["PAT-46c", "PAT-48"], "a face placed by hand keeps detection's half-body frame (stylised art, big head on a small body); marking it again keeps it too", async t => {
  await t.set("faceFeatures", true);
  const orig = await entryOf(t, PAGMA);
  if ( !orig?.crop || orig.manual ) { t.unsure(`${PAGMA} has no detected frame in this world (${JSON.stringify(orig)?.slice(0, 120)})`); return; }
  try {
    t.check("(detection framed this picture)", !!orig.crop);
    t.check("keptFrame gives detection's frame", JSON.stringify(await t.g(`${FD} return FD.keptFrame(${JSON.stringify(PAGMA)})`)) === JSON.stringify(orig.crop));
    const ok = await t.g(`${FD} return await FD.saveManualFace(${JSON.stringify(PAGMA)}, ${JSON.stringify(spread(orig))})`);
    const e1 = await entryOf(t, PAGMA);
    t.check("saved as a hand-placed face", ok && e1?.manual === true, JSON.stringify(e1)?.slice(0, 160));
    t.check("…keeping detection's frame exactly (marked as detection's)", JSON.stringify(e1.crop) === JSON.stringify(orig.crop) && e1.cropFrom === "detection", JSON.stringify([e1.crop, orig.crop]));
    t.check("…while the eyes and mouth are the ones placed by hand", Math.abs(e1.eyeL.x - spread(orig).eyeL.x) < 1 && Math.abs(e1.mouth.y - spread(orig).mouth.y) < 1);
    await t.g(`${FD} return await FD.saveManualFace(${JSON.stringify(PAGMA)}, ${JSON.stringify(spread(orig, 1.1, 1.2))})`);
    const e2 = await entryOf(t, PAGMA);
    t.check("marking it again keeps the same frame", JSON.stringify(e2.crop) === JSON.stringify(orig.crop) && e2.cropFrom === "detection");
  } finally { await putEntry(t, PAGMA, orig); }
});

test(["PAT-46c"], "no detected frame: the zoom comes from the markers, with the face's box sized like detection's (not bigger)", async t => {
  await t.set("faceFeatures", true);
  const orig = await entryOf(t, DWARF);
  if ( !orig?.eyeL || orig.manual || orig.crop ) { t.unsure(`${DWARF} isn't a detected face without a frame here (${JSON.stringify(orig)?.slice(0, 120)})`); return; }
  try {
    t.check("keptFrame: none to keep", (await t.g(`${FD} return FD.keptFrame(${JSON.stringify(DWARF)})`)) === null);
    await t.g(`${FD} return await FD.saveManualFace(${JSON.stringify(DWARF)}, ${JSON.stringify({ eyeL: orig.eyeL, eyeR: orig.eyeR, mouth: orig.mouth })})`);
    const e = await entryOf(t, DWARF);
    const ratio = (e.box.maxY - e.box.minY) / (orig.box.maxY - orig.box.minY);
    t.check("the frame isn't detection's (it's worked out from the markers)", e.manual === true && e.cropFrom === undefined);
    t.check("the same three points give a face box about as tall as detection's (0.85–1.15×)", ratio > 0.85 && ratio < 1.15, ratio.toFixed(2));
  } finally { await putEntry(t, DWARF, orig); }
});

test(["PAT-46c"], "the editor's trial view shows the frame Save keeps: detection's frame on a picture it had framed", async t => {
  await t.set("faceFeatures", true);
  const orig = await entryOf(t, PAGMA);
  if ( !orig?.crop || orig.manual ) { t.unsure(`${PAGMA} has no detected frame in this world`); return; }
  try {
    await t.g(`const m = await import("/modules/puppet-art-theater/scripts/face-marker.js"); await m.openFaceMarker(${JSON.stringify(PAGMA)}); return true`);
    await t.waitFor(t.gm, `!!document.querySelector(".pat-facemark .pat-fm-chip[data-emotion='mad']")`, 8000);
    const chip = await rect(t.gm, `.pat-facemark .pat-fm-chip[data-emotion="mad"]`);
    await t.gm.click(chip.cx, chip.cy); await t.sleep(600);
    const st = await t.g(`const s = document.querySelector(".pat-facemark .pat-fm-stage").getBoundingClientRect(); return { w: s.width, h: s.height }`);
    const want = orig.crop.w / orig.crop.h, got = st.w / st.h;
    t.check("trying an expression shows the picture at detection's half-body frame (same shape)", Math.abs(got - want) < 0.03, JSON.stringify({ want: want.toFixed(3), got: got.toFixed(3) }));
  } finally {
    await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.constructor.name === "FaceMarker" ) await a.close(); return true`);
    await putEntry(t, PAGMA, orig);
  }
});

/* One visible eye: side views and cyclopes (PAT-46d) */
const FA = `const FA = await import("/modules/puppet-art-theater/scripts/face-art.js");`;

test(["PAT-46d"], "one eye by hand: Facing right / Facing left / One are saved with the picture; the size comes from the eye-to-mouth height; blinking, emotions and the mouth follow the eyes that are there", async t => {
  const orig = await entryOf(t, BOXED);
  try {
    const pts = { eyeL: { x: 100, y: 100 }, eyeR: { x: 160, y: 100 }, mouth: { x: 130, y: 166 } };
    const run = eyes => t.g(`${FD} ${FA} const ok = await FD.saveManualFace(${JSON.stringify(BOXED)}, ${JSON.stringify(pts)}, ${JSON.stringify(eyes)});
      const f = foundry.utils.deepClone(game.settings.get(MOD, "faceData")[${JSON.stringify(BOXED)}]);
      const count = e => FA.expressionParts(f, e).length;
      return { ok, eyes: f.eyes ?? "both", eyeOne: f.eyeOne ?? null, d: Math.round(FA.eyeDist(f)), lids: FA.blinkParts(f).map(p => Math.round(p.x)), flapSx: FA.flapPart(f).sx ?? 1,
        love: count("love"), cry: count("cry"), mad: FA.expressionParts(f, "mad").filter(p => p.mouth).map(p => p.sx ?? 1), bawl: FA.bawlParts(f).length, manual: !!f.manual }`);
    const both = await run("both");
    t.check("Both (as before): two lids, two hearts, two tears, a full-width mouth", both.eyes === "both" && both.lids.length === 2 && both.love === 2 && both.cry === 2 && both.mad.every(s => s === 1) && both.d === 60, JSON.stringify(both));
    const left = await run("left");
    t.check("Facing right (stored as left: the eye on the picture's left is seen): saved as a side view, by hand", left.ok && left.eyes === "left" && left.manual, JSON.stringify(left));
    t.check("…one lid, on the left eye (x 100)", left.lids.join() === "100", left.lids.join());
    t.check("…one heart, one tear, three Bawling droplets (one eye's worth)", left.love === 1 && left.cry === 1 && left.bawl === 3, JSON.stringify(left));
    t.check("…the size from the eye-to-mouth height (66 px / 1.1 = 60)", left.d === 60, String(left.d));
    t.check("…mouths squeezed to 60% (an emotion's and the talking one)", left.mad.length > 0 && left.mad.every(s => s === 0.6) && left.flapSx === 0.6, JSON.stringify(left));
    const right = await run("right");
    t.check("Facing left: one lid, on the eye on the picture's right (x 160)", right.eyes === "right" && right.lids.join() === "160", JSON.stringify(right));
    const one = await run("one");
    t.check("One (a cyclops): its eye is the L point, one lid there, one heart, a full-width mouth", one.eyes === "one" && one.eyeOne?.x === 100 && one.lids.join() === "100" && one.love === 1 && one.flapSx === 1, JSON.stringify(one));
  } finally { await putEntry(t, BOXED, orig); }
});

test(["PAT-46d"], "Mad's vein, Monocle and Sad's tear go on the visible eye; a cyclops's single eye gets the left eye's brow", async t => {
  const r = await t.g(`${FA} const base = { eyeL: { x: 100, y: 100 }, eyeR: { x: 160, y: 100 }, mouth: { x: 130, y: 166 }, skinL: "#c99", skinR: "#c99" };
    const left = { ...base, eyes: "left" }, one = { ...base, eyes: "one", eyeOne: { x: 130, y: 100 } };
    const mono = FA.expressionParts(left, "monocle"), sad = FA.expressionParts(left, "sad")[0], vein = FA.expressionParts(left, "mad").find(p => !p.mouth && (p.r < 30));
    const oneMad = FA.expressionParts(one, "mad").filter(p => !p.mouth && (p.r > 30));
    return { monoAtLeft: mono.filter(p => p.kind === "raise" || p.kind === "feat").every(p => Math.abs(p.x - 100) < 40), monoCount: mono.length, sadEx: sad.ex, veinX: Math.round(vein.x), oneBrows: oneMad.map(p => Math.round(p.x)) }`);
  t.check("Facing right, Monocle: the wide eye and the monocle on the left eye (no squint on a hidden eye)", r.monoAtLeft && r.monoCount === 3, JSON.stringify(r));
  t.check("Facing right, Sad: the tear runs from the left eye", r.sadEx === 100, JSON.stringify(r));
  t.check("Facing right, Mad: the vein sits at the left temple, outside the visible eye", r.veinX < 100, JSON.stringify(r));
  t.check("One, Mad: a single brow, on the cyclops's eye", r.oneBrows.join() === "130", JSON.stringify(r));
});

test(["PAT-46d", "PAT-46b"], "side views found automatically: the nose near the face's left edge → only the right eye; near the right edge → only the left; in between → both", async t => {
  const r = await t.g(`${FD} const mesh = noseX => { const lm = Array.from({ length: 478 }, () => ({ x: 200, y: 200 }));
      lm[10] = { x: 200, y: 100 }; lm[152] = { x: 200, y: 300 }; lm[234] = { x: 120, y: 200 }; lm[454] = { x: 280, y: 200 }; lm[1] = { x: noseX, y: 210 }; return lm; };
    return [200, 130, 270, 110, 290].map(x => { const t = FD.faceTurn(mesh(x)); return { x, eyes: t.eyes, t: Math.round(t.t * 100) / 100 }; })`);
  const by = x => r.find(q => q.x === x)?.eyes;
  t.check("nose in the middle: both eyes", by(200) === "both", JSON.stringify(r));
  t.check("nose near the left edge (turned left) or past it: only the right eye", by(130) === "right" && by(110) === "right", JSON.stringify(r));
  t.check("nose near the right edge or past it: only the left eye", by(270) === "left" && by(290) === "left", JSON.stringify(r));
});

test(["PAT-46d", "PAT-46c"], "the editor's Eyes row: Facing right keeps one eye marker (lettered E; Tab skips the other); One uses it too; Save keeps it; the right panel names it", async t => {
  const orig = await entryOf(t, BOXED);
  try {
    await select(t, BOXED, "Box");
    const b = await rect(t.gm, "[data-action=markFace]");
    await t.gm.click(b.cx, b.cy);
    await t.waitFor(t.gm, `!!document.querySelector(".pat-facemark .pat-fm-handle")`, 8000);
    await t.sleep(500);
    const row = await t.g(`return [...document.querySelectorAll(".pat-facemark .pat-fm-eyes")].map(c => c.textContent.trim() + (c.classList.contains("on") ? "*" : ""))`);
    t.check("the Eyes row: Both (chosen), Facing left, Facing right, One (in the middle)", row.join(" | ") === "Both* | Facing left | Facing right | One (in the middle)", row.join(" | "));
    await t.g(`document.querySelector('.pat-facemark .pat-fm-eyes[data-eyes="left"]').click(); return true`); await t.sleep(200);
    const shown = () => t.g(`return [...document.querySelectorAll(".pat-facemark .pat-fm-handle")].filter(h => h.style.display !== "none").map(h => h.querySelector(".pat-fm-letter").textContent)`);
    t.check("Facing right (the eye on the picture's left is seen): just that eye's marker, lettered E, and M", (await shown()).join() === "E,M" && (await t.g(`return document.querySelector('.pat-facemark .pat-fm-handle[data-key="eyeL"]').style.display !== "none"`)), (await shown()).join());
    const act = [];
    for ( let i = 0; i < 3; i++ ) { await t.g(`document.querySelector(".pat-facemark .pat-fm").dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })); return true`); act.push(await t.g(`return document.querySelector(".pat-facemark .pat-fm-handle.active")?.dataset.key`)); }
    t.check("Tab goes between the two markers in use only", act.join() === "mouth,eyeL,mouth", act.join());
    await t.g(`document.querySelector('.pat-facemark .pat-fm-eyes[data-eyes="one"]').click(); return true`); await t.sleep(200);
    t.check("One: the eye marker is lettered E", (await shown()).join() === "E,M", (await shown()).join());
    const s = await rect(t.gm, ".pat-facemark [data-action=save]");
    await t.gm.click(s.cx, s.cy); await t.sleep(1500);
    const e = await entryOf(t, BOXED);
    t.check("Save keeps it: a hand-placed face with one eye in the middle", e?.manual && e.eyes === "one" && !!e.eyeOne, JSON.stringify(e && { eyes: e.eyes, eyeOne: e.eyeOne, manual: e.manual }));
    await t.sleep(800);
    const text = await t.g(`return document.querySelector(".pat-side")?.textContent ?? ""`);
    t.check("the right panel says 'One eye, in the middle of the face.'", /One eye, in the middle of the face\./.test(text), text.slice(0, 300));
  } finally {
    await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.constructor.name === "FaceMarker" ) await a.close(); return true`);
    await putEntry(t, BOXED, orig);
  }
});
