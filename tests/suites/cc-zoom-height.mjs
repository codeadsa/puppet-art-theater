// Zoom (PAT-48a): each picture's half-body frame zoomed in or out around the head, so busts can match.
// Height (PAT-23a): shorter characters stand lower, behind the floor bar; kept on the character, automatic from its size.
import { test, suite } from "../lib/harness.mjs";
suite("cc-zoom-height");

const FACE = "pat-test-art/granny.webp", DWARF = "pat-test-art/Puppet_Dwarf.png", TALL = "pat-test-art/tall.png";
const FR = `const FR = await import("/modules/puppet-art-theater/scripts/framing.js");`;
const MK = `const mk = async (name, img, size = "med") => {
    const old = game.actors.getName(name); if ( old ) await old.delete();
    return Actor.create({ name, type: "npc", img, prototypeToken: { name }, system: { traits: { size: { value: size } } } });
  };`;
const cleanup = t => t.g(`for ( const a of game.actors.filter(x => x.name.startsWith("Zh ")) ) await a.delete();
  await game.settings.set(MOD, "pictureFraming", {}); return true`);
const pv = (snap, id) => snap.puppets.find(p => p.id === id);
const rect = (page, sel) => page.ev(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
async function selectInBackstage(t, id) {
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-thumb")`, 8000);
  await t.sleep(1500);
  const b = await rect(t.gm, `.pat-thumb[data-id="${id}"]`);
  await t.gm.click(b.cx, b.cy); await t.sleep(700);
}

test(["PAT-48a"], "the zoom frame: 100% is the automatic frame; zooming in tightens around the top of the head; it never goes past the picture", async t => {
  const r = await t.g(`${FR} const base = { x: 100, y: 50, w: 300, h: 400 }, head = { x: 250, top: 80 };
    return { same: FR.zoomFrame(base, head, 1, 600, 900), in2: FR.zoomFrame(base, head, 2, 600, 900), out: FR.zoomFrame(null, head, 0.5, 600, 900),
      bust: FR.zoomFrame(null, head, 1.25, 600, 900), wide: FR.zoomFrame(base, head, 0.5, 600, 900), edge: FR.zoomFrame({ x: 0, y: 0, w: 300, h: 400 }, { x: 10, top: 5 }, 0.8, 320, 900) }`);
  t.check("100%: the automatic frame, unchanged", JSON.stringify(r.same) === JSON.stringify({ x: 100, y: 50, w: 300, h: 400 }), JSON.stringify(r.same));
  t.check("200%: half the size…", r.in2.w === 150 && r.in2.h === 200, JSON.stringify(r.in2));
  t.check("…the head stays centred and the same share from the top", Math.abs((r.in2.x + r.in2.w / 2) - 250) < 1 && Math.abs(r.in2.y - 65) < 1, JSON.stringify(r.in2));
  t.check("zooming out of the whole picture: still the whole picture", r.out === null, JSON.stringify(r.out));
  t.check("a bust shown whole can be framed by zooming in", !!r.bust && r.bust.w === 480 && r.bust.h === 720, JSON.stringify(r.bust));
  t.check("zooming out grows the frame, inside the picture", r.wide.w === 600 && r.wide.h === 800 && r.wide.x === 0 && r.wide.y >= 0, JSON.stringify(r.wide));
  t.check("a frame near an edge is kept inside the picture", r.edge.x === 0 && r.edge.x + r.edge.w <= 320, JSON.stringify(r.edge));
});

test(["PAT-48a"], "Backstage's Zoom slider: live on the GM's screen while dragged, saved for everyone when let go, on every puppet of that picture; Reset; hidden with Half body off", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", true); await t.set("halfBody", true);
  try {
    const ids = await t.g(`const a = await S.addPuppet({ img: ${JSON.stringify(FACE)}, label: "Zoom A" }); await S.movePuppet(a, 1, 0); await S.toggleEye(a);
      const b = await S.addPuppet({ img: ${JSON.stringify(FACE)}, label: "Zoom B" }); await S.movePuppet(b, 4, 0); await S.toggleEye(b);
      await S.showStage(); return { a, b }`);
    await t.waitFor(t.gm, `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js"); return FD.isChecked(${JSON.stringify(FACE)})`, 45000);
    await t.sleep(1500);
    const base = pv(await t.snap(), ids.a).frame;
    t.check("(the picture has a half-body frame)", !!base && base.w > 0, JSON.stringify(base));
    await selectInBackstage(t, ids.a);
    const slider = await t.g(`const s = document.querySelector(".pat-side input[name=zoom]"); return s ? { v: s.value, min: s.min, max: s.max, step: s.step, reset: !!document.querySelector(".pat-side [data-action=resetZoom]") } : null`);
    t.check("a Zoom slider under Half body: 50–250% in steps of 5, at 100%, with Reset", slider && slider.v === "100" && slider.min === "50" && slider.max === "250" && slider.step === "5" && slider.reset, JSON.stringify(slider));
    await t.g(`const s = document.querySelector(".pat-side input[name=zoom]"); s.value = "150"; s.dispatchEvent(new Event("input", { bubbles: true })); return true`);
    await t.sleep(500);
    const live = pv(await t.snap(), ids.a).frame, plLive = pv(await t.psnap(), ids.a).frame;
    t.check("dragging: the GM's screen zooms in at once (frame 1/1.5 the size)", Math.abs(live.w - base.w / 1.5) < 2, JSON.stringify([live, base]));
    t.check("…shown as 150%", (await t.g(`return document.querySelector(".pat-side .pat-zoom-val")?.textContent`)) === "150%");
    t.check("…the player's screen doesn't change until it's let go", Math.abs(plLive.w - base.w) < 2, JSON.stringify(plLive));
    await t.g(`const s = document.querySelector(".pat-side input[name=zoom]"); s.dispatchEvent(new Event("change", { bubbles: true })); return true`);
    await t.sleep(1500);
    t.check("let go: saved with the picture", (await t.g(`return game.settings.get(MOD, "pictureFraming")[${JSON.stringify(FACE)}]?.zoom`)) === 1.5);
    const pl = await t.psnap();
    t.check("…the player's screen zooms in too", Math.abs(pv(pl, ids.a).frame.w - base.w / 1.5) < 2, JSON.stringify(pv(pl, ids.a).frame));
    t.check("…and so does the other puppet of the same picture", Math.abs(pv(await t.snap(), ids.b).frame.w - base.w / 1.5) < 2);
    await selectInBackstage(t, ids.a);
    await t.g(`document.querySelector(".pat-side [data-action=resetZoom]").click(); return true`); await t.sleep(1500);
    t.check("Reset: back to the automatic frame", Math.abs(pv(await t.snap(), ids.a).frame.w - base.w) < 2 && !(await t.g(`return game.settings.get(MOD, "pictureFraming")[${JSON.stringify(FACE)}]`)));
    await t.g(`await S.setPuppet(${JSON.stringify(ids.a)}, { halfBody: false }); return true`); await t.sleep(800);
    await selectInBackstage(t, ids.a);
    t.check("Half body off: no Zoom slider", !(await t.g(`return !!document.querySelector(".pat-side input[name=zoom]")`)));
  } finally { await cleanup(t); }
});

test(["PAT-23a"], "Height: automatic from the size on the sheet (Small → Short, Tiny → Very short, Medium → Normal); lower by 10/20/30% of the drawn height, cut at the floor line; the card stays put", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const hum = await mk("Zh Human", ${JSON.stringify(TALL)}, "med"), hob = await mk("Zh Halfling", ${JSON.stringify(TALL)}, "sm"), pix = await mk("Zh Pixie", ${JSON.stringify(TALL)}, "tiny");
      const add = async (a, spot) => { const id = await S.addPuppet(api.sourceFromActor(a)); await S.movePuppet(id, spot, 0); await S.toggleEye(id); return id; };
      const out = { hum: await add(hum, 0), hob: await add(hob, 2), pix: await add(pix, 4), hobActor: hob.id };
      await S.showStage(); return out`);
    await t.sleep(2000);
    const s = await t.snap(), ps = await t.psnap();
    const share = p => p.sink / p.rect.h;
    t.check("Medium: Normal (not lowered, not cut)", pv(s, ids.hum).sink === 0 && !pv(s, ids.hum).cut, JSON.stringify(pv(s, ids.hum).sink));
    t.check("Small: Short, lowered by 20% of its height", Math.abs(share(pv(s, ids.hob)) - 0.2) < 0.01 && pv(s, ids.hob).cut, share(pv(s, ids.hob)).toFixed(3));
    t.check("Tiny: Very short, lowered by 30%", Math.abs(share(pv(s, ids.pix)) - 0.3) < 0.01, share(pv(s, ids.pix)).toFixed(3));
    t.check("the player's screen lowers them the same", Math.abs(share(pv(ps, ids.hob)) - 0.2) < 0.01, share(pv(ps, ids.hob)).toFixed(3));
    t.check("the cards all stay in the floor bar at the same height", pv(s, ids.hob).label.y === pv(s, ids.hum).label.y && pv(s, ids.pix).label.y === pv(s, ids.hum).label.y, JSON.stringify([pv(s, ids.hum).label.y, pv(s, ids.hob).label.y]));
    await t.g(`await api.openBackstage(); return true`);
    const auto = await t.g(`${FR} return game.i18n.format("PAT.Backstage.HeightAuto", { height: game.i18n.localize("PAT.Backstage.Height_" + FR.automaticStature(St.getState().puppets[${JSON.stringify(ids.hob)}])) })`);
    t.check("the dropdown's automatic choice says which: Automatic (Short)", auto === "Automatic (Short)", auto);
  } finally { await cleanup(t); }
});

test(["PAT-23a", "PAT-21e"], "Height is kept on the character: chosen in Backstage, it stays through a new portrait; Automatic goes back to the size; a plain image keeps it with its picture", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const dw = await mk("Zh Dwarf", ${JSON.stringify(TALL)}, "med"); const id = await S.addPuppet(api.sourceFromActor(dw)); await S.toggleEye(id);
      const plain = await S.addPuppet({ img: ${JSON.stringify(DWARF)}, label: "Zh plain" }); await S.movePuppet(plain, 3, 0); await S.toggleEye(plain);
      await S.showStage(); return { actor: dw.id, id, plain }`);
    await t.sleep(1500);
    await selectInBackstage(t, ids.id);
    const opts = await t.g(`return [...document.querySelectorAll(".pat-side select[name=stature] option")].map(o => o.textContent)`);
    t.check("the Height dropdown: Automatic (Normal), Normal, Slightly shorter, Short, Very short", JSON.stringify(opts) === JSON.stringify(["Automatic (Normal)", "Normal", "Slightly shorter", "Short", "Very short"]), JSON.stringify(opts));
    await t.g(`const s = document.querySelector(".pat-side select[name=stature]"); s.value = "slight"; s.dispatchEvent(new Event("change", { bubbles: true })); return true`);
    await t.sleep(1200);
    const share = p => p.sink / p.rect.h;
    t.check("Slightly shorter: saved on the actor", (await t.g(`return game.actors.get(${JSON.stringify(ids.actor)}).getFlag(MOD, "stature")`)) === "slight");
    t.check("…and it stands 10% lower, on both screens", Math.abs(share(pv(await t.snap(), ids.id)) - 0.1) < 0.01 && Math.abs(share(pv(await t.psnap(), ids.id)) - 0.1) < 0.01);
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ img: ${JSON.stringify(FACE)} }); return true`); await t.sleep(2000);
    const after = pv(await t.snap(), ids.id);
    t.check("a new portrait (the puppet follows it) keeps the height", after.loaded === FACE && Math.abs(share(after) - 0.1) < 0.01, JSON.stringify([after.loaded, share(after)]));
    await t.g(`${FR} await FR.setStature(St.getState().puppets[${JSON.stringify(ids.id)}], null); return true`); await t.sleep(1200);
    t.check("Automatic: back to its size (Medium → not lowered)", pv(await t.snap(), ids.id).sink === 0 && !(await t.g(`return game.actors.get(${JSON.stringify(ids.actor)}).getFlag(MOD, "stature") ?? null`)));
    await t.g(`${FR} await FR.setStature(St.getState().puppets[${JSON.stringify(ids.plain)}], "veryShort"); return true`); await t.sleep(1200);
    t.check("a plain image: kept with its picture, and it stands 30% lower", (await t.g(`return game.settings.get(MOD, "pictureFraming")[${JSON.stringify(DWARF)}]?.stature`)) === "veryShort" && Math.abs(share(pv(await t.snap(), ids.plain)) - 0.3) < 0.01);
  } finally { await cleanup(t); }
});

test(["PAT-23a", "PAT-48a"], "zoom and height don't affect each other: the drop is a share of the drawn height whatever the zoom", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", true); await t.set("halfBody", true);
  try {
    const ids = await t.g(`${MK} const a = await mk("Zh Gnome", ${JSON.stringify(FACE)}, "sm"); const id = await S.addPuppet(api.sourceFromActor(a)); await S.toggleEye(id); await S.showStage(); return { id }`);
    await t.waitFor(t.gm, `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js"); return FD.isChecked(${JSON.stringify(FACE)})`, 45000);
    await t.sleep(1500);
    const a = pv(await t.snap(), ids.id);
    await t.g(`${FR} await FR.setPictureFraming(${JSON.stringify(FACE)}, { zoom: 1.6 }); return true`); await t.sleep(1500);
    const b = pv(await t.snap(), ids.id);
    t.check("(the zoom changed the frame)", b.frame && a.frame && b.frame.w < a.frame.w, JSON.stringify([a.frame, b.frame]));
    t.check("the drop stays 20% of the drawn height", Math.abs((a.sink / a.rect.h) - 0.2) < 0.01 && Math.abs((b.sink / b.rect.h) - 0.2) < 0.01, JSON.stringify([a.sink / a.rect.h, b.sink / b.rect.h]));
  } finally { await cleanup(t); }
});

test(["PAT-23a"], "the size on the sheet changes: the puppet moves at once (Automatic); the D&D 5e form of size and unknown sizes read right", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const a = await mk("Zh Grower", ${JSON.stringify(TALL)}, "med"); const id = await S.addPuppet(api.sourceFromActor(a)); await S.toggleEye(id); await S.showStage(); return { actor: a.id, id }`);
    await t.sleep(1800);
    t.check("(Medium: not lowered)", pv(await t.snap(), ids.id).sink === 0);
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ "system.traits.size.value": "sm" }); return true`); await t.sleep(1200);
    const p = pv(await t.snap(), ids.id);
    t.check("made Small on its sheet: it stands 20% lower at once, on the player's screen too", Math.abs((p.sink / p.rect.h) - 0.2) < 0.01
      && Math.abs((pv(await t.psnap(), ids.id).sink / pv(await t.psnap(), ids.id).rect.h) - 0.2) < 0.01, String(p.sink / p.rect.h));
    const r = await t.g(`${FR} return { dnd: FR.sizeStature({ system: { traits: { size: "sm" } } }), tiny: FR.sizeStature({ system: { traits: { size: "tiny" } } }),
      big: FR.sizeStature({ system: { traits: { size: { value: "huge" } } } }), none: FR.sizeStature({ system: {} }), noActor: FR.sizeStature(null) }`);
    t.check("D&D 5e keeps the size as a word (\"sm\"): Short; \"tiny\": Very short", r.dnd === "short" && r.tiny === "veryShort", JSON.stringify(r));
    t.check("Huge, no size, or no actor: Normal (never taller)", r.big === "normal" && r.none === "normal" && r.noActor === "normal", JSON.stringify(r));
  } finally { await cleanup(t); }
});

test(["PAT-23a", "PAT-50"], "a lowered puppet's head goes down with it: the speech bubble and emotion effects follow (head position lower by the drop)", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", true);
  try {
    const ids = await t.g(`${MK} const a = await mk("Zh Head", ${JSON.stringify(FACE)}, "med"); const id = await S.addPuppet(api.sourceFromActor(a)); await S.toggleEye(id); await S.showStage(); return { actor: a.id, id }`);
    await t.waitFor(t.gm, `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js"); return FD.isChecked(${JSON.stringify(FACE)})`, 45000);
    await t.sleep(1500);
    const a = pv(await t.snap(), ids.id);
    if ( a.headTop === null ) { t.unsure("no head found in the test picture"); return; }
    await t.g(`${FR} await FR.setStature(St.getState().puppets[${JSON.stringify(ids.id)}], "short"); return true`); await t.sleep(1200);
    const b = pv(await t.snap(), ids.id);
    t.check("Short: the head (where the bubble and effects go) is lower by exactly the drop", Math.abs((b.headTop - a.headTop) - b.sink) < 1.5 && b.sink > 0, JSON.stringify({ before: a.headTop, after: b.headTop, sink: b.sink }));
  } finally { await cleanup(t); }
});

test(["PAT-48a", "PAT-48"], "a bust shown whole: the 'already a bust' note goes once it's zoomed in; Reset brings it back", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", true); await t.set("halfBody", true);
  const FD = `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js");`;
  const BUST = "pat-test-art/Puppet_Dwarf.png";
  const orig = await t.g(`return foundry.utils.deepClone(game.settings.get(MOD, "faceData")?.[${JSON.stringify(BUST)}] ?? null)`);
  if ( !orig?.head || orig.crop ) { t.unsure(`${BUST} isn't a detected bust (no frame) in this world`); return; }
  try {
    const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(BUST)}, label: "Zh Bust" }); await S.toggleEye(id); await S.showStage(); return id`);
    await t.g(`await api.openBackstage(); return true`); await t.sleep(1500);
    const sel = async () => { const b = await t.gm.ev(`const e = document.querySelector('.pat-thumb[data-id="${id}"]'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }`); await t.gm.click(b.x, b.y); await t.sleep(700); };
    await sel();
    const note = () => t.g(`return /Already a bust/i.test(document.querySelector(".pat-side")?.textContent ?? "")`);
    t.check("at 100%: the note says it's shown as it is", await note());
    const whole = pv(await t.snap(), id)?.frame;
    await t.g(`const FR = await import("/modules/puppet-art-theater/scripts/framing.js"); await FR.setPictureFraming(${JSON.stringify(BUST)}, { zoom: 1.4 }); return true`); await t.sleep(1500);
    await sel();
    t.check("zoomed in: the note is gone (it's framed now)", !(await note()));
    t.check("…and the stage frames it closer", pv(await t.snap(), id)?.frame?.w < whole?.w - 1, JSON.stringify([whole, pv(await t.snap(), id)?.frame]));
    await t.g(`document.querySelector(".pat-side [data-action=resetZoom]")?.click(); return true`); await t.sleep(1500);
    await sel();
    t.check("Reset: whole again, with the note", await note() && Math.abs(pv(await t.snap(), id)?.frame?.w - whole?.w) < 1);
  } finally { await t.g(`await game.settings.set(MOD, "pictureFraming", {}); return true`); }
});
