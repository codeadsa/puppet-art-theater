// Face features (PAT-46 to 49a) and emotions on the stage (PAT-40 to 43, 41a, 47).
import { test, suite } from "../lib/harness.mjs";
suite("j-faces");

const FACE = "pat-test-art/granny.webp", TALL = "pat-test-art/tall.png", BOXED = "pat-test-art/boxed.png";
const FD = `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js");`;
const waitChecked = (t, img, ms = 45000) => t.waitFor(t.gm, `${FD} return FD.isChecked(${JSON.stringify(img)})`, ms);
async function showFace(t, extra = "") {
  await t.set("activateOnFirst", false);
  const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(FACE)}, label: "Granny" }); await S.toggleEye(id); ${extra} await S.showStage(); return id`);
  await waitChecked(t, FACE);
  await t.sleep(3000);
  return id;
}
const me = (snap, id) => snap.puppets.find(p => p.id === id);

test(["PAT-46", "PAT-46b", "PAT-48"], "face detection finds a face, saves it per picture; players never run detection", async t => {
  const id = await showFace(t);
  const f = await t.g(`${FD} return { checked: FD.isChecked(${JSON.stringify(FACE)}), face: FD.getFace(${JSON.stringify(FACE)}), head: FD.getHead(${JSON.stringify(FACE)}) }`);
  t.check("the picture is checked and a face found (kind 'face')", f.checked && f.head?.kind === "face", JSON.stringify(f.head?.kind));
  t.check("eye and mouth positions are saved with it", !!f.face?.eyeL && !!f.face?.eyeR && !!f.face?.mouth, JSON.stringify(Object.keys(f.face ?? {})));
  const saved = await t.g(`return Object.keys(game.settings.get(MOD, "faceData") ?? {})`);
  t.check("it's remembered in the world's data (per image)", saved.includes(FACE), saved.join(", "));
  const playerLoaded = await t.p(`return performance.getEntriesByType("resource").filter(r => /mediapipe|\\.task|\\.tflite/.test(r.name)).length`);
  const gmLoaded = await t.g(`return performance.getEntriesByType("resource").filter(r => /mediapipe|\\.task|\\.tflite/.test(r.name)).length`);
  t.check("PAT-46: players never load the face model (they only read the saved results)", playerLoaded === 0, `${playerLoaded} model files on the player's page`);
  t.info(`the GM's page has loaded ${gmLoaded} model file(s) so far (0 is right when every staged picture was already checked: the model loads only for an unchecked picture)`);
  const before = await t.g(`return performance.getEntriesByType("resource").filter(r => /\\.task|\\.tflite/.test(r.name)).length`);
  await t.g(`${FD} FD.requestFaces([${JSON.stringify(FACE)}]); return true`);
  await t.sleep(2500);
  t.check("a picture already checked is never checked again", (await t.g(`return performance.getEntriesByType("resource").filter(r => /\\.task|\\.tflite/.test(r.name)).length`)) === before);
  const p = me(await t.snap(), id);
  t.check("PAT-48: the puppet gets the face layer", !!p.face && p.face.hasFace);
});

test(["PAT-46b", "PAT-46"], "head fallback chain: a figure with no face gets a head from its outline; rectangular art with no face gets none", async t => {
  await t.set("activateOnFirst", false);
  await t.g(`await S.addPuppet({ img: ${JSON.stringify(TALL)}, label: "Tall" }); await S.addPuppet({ img: ${JSON.stringify(BOXED)}, label: "Box" }); return true`);
  await waitChecked(t, TALL); await waitChecked(t, BOXED);
  const r = await t.g(`${FD} const h = i => FD.getHead(i); return { tall: h(${JSON.stringify(TALL)}), box: h(${JSON.stringify(BOXED)}), tallFace: FD.getFace(${JSON.stringify(TALL)}) }`);
  t.check("a cut-out figure: head from the OUTLINE (kind not 'face')", r.tall && r.tall.kind !== "face", JSON.stringify(r.tall && { kind: r.tall.kind, source: r.tall.source }));
  t.check("…so it gets no face drawings", r.tallFace === null);
  t.check("rectangular art with no face: no head at all", r.box === null || r.box === undefined, JSON.stringify(r.box));
  t.info(`outline head for the cut-out: ${JSON.stringify(r.tall && { kind: r.tall.kind, source: r.tall.source, crop: r.tall.crop })}`);
});

test(["PAT-46a"], "Face features master switch: off = no detection, no face layer, no zoom; on again checks what's unchecked", async t => {
  await t.set("activateOnFirst", false);
  await t.set("faceFeatures", false);
  const fresh = "pat-test-art/bd-169.png";                          // a picture nobody has checked
  await t.forget(fresh);                                            // (results are remembered between runs)
  const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(fresh)}, label: "Fresh" }); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(5000);
  t.check("with it off, the picture is NOT checked", !(await t.g(`${FD} return FD.isChecked(${JSON.stringify(fresh)})`)));
  const p = me(await t.snap(), id);
  t.check("…the puppet has no face layer", p && p.face === null, JSON.stringify(p?.face));
  await t.set("faceFeatures", true);
  t.check("switching it on checks the unchecked staged picture", await waitChecked(t, fresh, 40000), "not checked in 40 s");
});

test(["PAT-48"], "half-body portrait: full-body art is zoomed to 3:4 around the face; per-puppet and global switches", async t => {
  const id = await showFace(t);
  const dims = await t.g(`const im = new Image(); im.src = ${JSON.stringify("/" + FACE)}; await im.decode(); return { w: im.naturalWidth, h: im.naturalHeight, crop: FD_CROP }`.replace("FD_CROP", `(await import("/modules/puppet-art-theater/scripts/face-data.js")).getHead(${JSON.stringify(FACE)})?.crop ?? null`));
  let p = me(await t.snap(), id);
  const asp = p.rect.w / p.rect.h;
  t.check("with the face found, it's shown as a 3:4 portrait", Math.abs(asp - 0.75) < 0.03, `aspect ${asp.toFixed(3)}`);
  t.check("PAT-48: a crop (just above the head to ~3 head-heights below the chin) was computed", !!dims.crop && Math.abs(dims.crop.w / dims.crop.h - 0.75) < 0.03, JSON.stringify(dims.crop));
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { halfBody: false }); return true`);
  await t.sleep(1500);
  p = me(await t.snap(), id);
  const full = dims.w / dims.h;
  t.check("this puppet's Half body box off → the whole picture", Math.abs(p.rect.w / p.rect.h - full) < 0.03, `${(p.rect.w / p.rect.h).toFixed(3)} vs natural ${full.toFixed(3)}`);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { halfBody: true }); return true`);
  await t.set("halfBody", false);
  await t.sleep(1500);
  p = me(await t.snap(), id);
  t.check("the 'Auto-zoom to half-body portrait' setting off → whole picture for everyone", Math.abs(p.rect.w / p.rect.h - full) < 0.03);
});

test(["PAT-49", "PAT-49a"], "Mouth flap: during talk, a talking mouth flaps (None / Mouth only / Mouth + blinking)", async t => {
  const id = await showFace(t);
  const flap = async mode => { await t.set("mouthFlap", mode); await t.sleep(900); await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`); await t.sleep(1500); const f = me(await t.snap(), id).face; await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`); await t.sleep(1000); return f; };
  t.check("not talking: no flap", me(await t.snap(), id).face.flapping === false);
  let f = await flap("mouth");
  t.check("Mouth only (default): the mouth flaps while talking", f.talking && f.flapping, JSON.stringify(f));
  f = await flap("none");
  t.check("None: it doesn't", !f.flapping, JSON.stringify(f));
  f = await flap("mouthBlink");
  t.check("Mouth + blinking: it flaps", f.flapping);
  t.check("it stops when the talk stops", me(await t.snap(), id).face.flapping === false);
});

test(["PAT-49"], "Idle blink: a puppet that's not talking blinks every few seconds, with lids in the skin colour; off = never", async t => {
  const id = await showFace(t);
  const sample = ms => t.g(`const id = ${JSON.stringify(id)}; let max = 0; const t0 = performance.now(); while ( performance.now() - t0 < ${ms} ) { const p = R.stageSnapshot().puppets.find(x => x.id === id); max = Math.max(max, p?.face?.lidAlpha ?? 0); await new Promise(r => setTimeout(r, 30)); } return max`);
  const lids = me(await t.snap(), id).face.lids;
  t.check("each puppet has two eyelids", lids === 2, String(lids));
  t.check("Idle blink defaults to on", await t.g(`return game.settings.get(MOD, "idleBlink")`) === true);
  t.check("with it on, the lids close within ~9 seconds", (await sample(9000)) > 0.5);
  await t.set("idleBlink", false);
  await t.sleep(800);
  t.check("with it off, they never do", (await sample(9000)) === 0);
});

test(["PAT-47", "PAT-47"], "face expressions: drawn on the face, off with the setting or the puppet's Face features box; Idea draws too", async t => {
  const id = await showFace(t);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "rage" }); return true`);
  await t.sleep(2500);
  t.check("Rage draws on the face (parts shown)", me(await t.snap(), id).face.expr > 0, String(me(await t.snap(), id).face.expr));
  t.check("PAT-47: the drawing takes the picture's emotion tint", me(await t.snap(), id).face.tint === me(await t.snap(), id).spriteTint, `${me(await t.snap(), id).face.tint} vs ${me(await t.snap(), id).spriteTint}`);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { faceFeatures: false }); return true`);
  await t.sleep(1500);
  const off = me(await t.snap(), id);
  t.check("the puppet's own Face features box off → no face drawings (no blink or flap either)", !off.face || (off.face.expr === 0), JSON.stringify(off.face));
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { faceFeatures: true }); return true`);
  await t.set("faceExpression", false);
  await t.sleep(1500);
  t.check("the 'Face expressions' setting off → no expression is drawn", me(await t.snap(), id).face.expr === 0);
  await t.set("faceExpression", true);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "idea" }); return true`);
  await t.sleep(2000);
  t.check("Idea draws on the face too (oval eyes, brows and an open mouth)", me(await t.snap(), id).face.expr > 0 && me(await t.snap(), id).face.mouthParts >= 1);
});

test(["PAT-49a"], "talking over an emotion's own mouth: the emotion's mouth fades out and the flap fades in; back after", async t => {
  const id = await showFace(t);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "rage" }); return true`);
  await t.sleep(2500);
  let f = me(await t.snap(), id).face;
  t.check("Rage's own mouth is drawn (a mouth part is in its mouth layer, fully visible)", f.mouthParts > 0 && f.mouthLayer === 1, JSON.stringify(f));
  await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`);
  await t.sleep(1500);
  f = me(await t.snap(), id).face;
  t.check("talking: the emotion's mouth is hidden and the talking mouth shows", f.mouthLayer === 0 && f.flapAlpha === 1 && f.flapping, JSON.stringify(f));
  await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`);
  await t.sleep(1500);
  f = me(await t.snap(), id).face;
  t.check("when talking stops the emotion's mouth comes back", f.mouthLayer === 1 && f.flapAlpha === 0, JSON.stringify(f));
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "puke" }); return true`);
  await t.sleep(2500);
  t.check("Puke: the mouth AND the stream are both in the part that hides", me(await t.snap(), id).face.mouthParts >= 2);
  await t.set("mouthFlap", "none");
  await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`);
  await t.sleep(1500);
  t.check("with Mouth flap = None nothing swaps (the emotion's mouth stays)", me(await t.snap(), id).face.mouthLayer === 1);
});
