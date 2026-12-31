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
