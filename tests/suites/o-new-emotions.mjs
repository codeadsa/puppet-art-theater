// The newer emotions and the Mad mouth: Annoyed, Disgust, Sigh, Cringe (PAT-44a, 45, 47, 49a, 41d) and Mad's scowl (PAT-47).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, suite, MODULE_DIR } from "../lib/harness.mjs";
suite("o-new-emotions");

const FACE = "pat-test-art/granny.webp";
const NEW = ["annoyed", "disgust", "sigh", "cringe"];
const FD = `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js");`;
const me = (snap, id) => snap.puppets.find(p => p.id === id);
async function showFace(t) {
  await t.set("activateOnFirst", false);
  const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(FACE)}, label: "Granny" }); await S.toggleEye(id); await S.showStage(); return id`);
  await t.waitFor(t.gm, `${FD} return FD.isChecked(${JSON.stringify(FACE)})`, 45000);
  await t.sleep(3000);
  return id;
}

test(["PAT-45", "PAT-44a"], "Annoyed, Disgust, Sigh and Cringe exist with a name, badge, effect and held art; the groups and standalone rows match the spec", async t => {
  const d = JSON.parse(readFileSync(join(MODULE_DIR, "data/emotions.json"), "utf8"));
  const lang = JSON.parse(readFileSync(join(MODULE_DIR, "lang/en.json"), "utf8")).PAT.Emotion;
  for ( const id of NEW ) {
    const e = d.emotions.find(x => x.id === id);
    t.check(`${id}: in the data with a name`, !!e && !!lang[id], id);
    for ( const k of ["badge", "effect", "held"] ) {
      const file = k === "effect" ? e?.effect?.art : e?.[k];
      const ok = !!file && await t.g(`const r = await fetch("/" + ${JSON.stringify(file)}); return r.ok`);
      t.check(`${id}: ${k} art loads`, ok, String(file));
    }
  }
  const g = await t.g(`const m = await import("/modules/puppet-art-theater/scripts/emotion-menu.js"); return m.EMOTION_GROUPS`);
  t.check("Annoyed is the mildest step of the Anger group", JSON.stringify(g.anger) === JSON.stringify(["annoyed", "mad", "anger", "rage"]), JSON.stringify(g.anger));
  t.check("Cringe and Disgust share a row (Cringe first)", JSON.stringify(g.disgust) === JSON.stringify(["cringe", "disgust"]), JSON.stringify(g.disgust));
  t.check("Sigh is on its own", !Object.values(g).flat().includes("sigh"));
  t.check("the first row of the emotion list says No emotion (not 'Remove', the stage menu's word)", lang.clear === "No emotion", lang.clear);
});

test(["PAT-47", "PAT-43"], "each new emotion (and Idea) draws on a face puppet: eyes taken, its own mouth, the right tint; Mad now has a mouth", async t => {
  const id = await showFace(t);
  const rows = [];
  for ( const e of ["mad", "idea", ...NEW] ) {
    await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: ${JSON.stringify(e)} }); return true`);
    await t.sleep(4800);                                                // Sigh is the slow one
    const p = me(await t.snap(), id);
    rows.push({ e, expr: p.face.expr, mouthParts: p.face.mouthParts, tint: p.spriteTint, playing: p.playing, scale: p.mover.sx });
  }
  const row = e => rows.find(r => r.e === e);
  for ( const r of rows ) t.check(`${r.e}: a face drawing is on the face, and its own mouth is in the mouth layer`, r.expr > 0 && r.mouthParts >= 1, JSON.stringify(r));
  t.check("Disgust tints the picture green (more green than red)", ((row("disgust").tint >> 8) & 255) > ((row("disgust").tint >> 16) & 255) - 4 && row("disgust").tint !== 0xffffff, row("disgust").tint.toString(16));
  t.check("Annoyed has a slight tint; Cringe and Sigh have none", row("annoyed").tint !== 0xffffff && row("cringe").tint === 0xffffff && row("sigh").tint === 0xffffff, JSON.stringify(rows.map(r => [r.e, r.tint.toString(16)])));
  t.check("Sigh ends deflated to about 96%", row("sigh").scale > 0.945 && row("sigh").scale < 0.975, String(row("sigh").scale));
  t.check("no page errors while drawing them", t.gm.errors.length === 0, String(t.gm.errors.at(-1)));
});

test(["PAT-49a"], "talking swaps the new emotions' own mouths for the talking mouth, and back", async t => {
  const id = await showFace(t);
  for ( const e of ["mad", "idea", "annoyed", "disgust", "cringe"] ) {
    await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: ${JSON.stringify(e)} }); return true`);
    await t.sleep(2500);
    t.check(`${e}: its mouth is drawn and visible`, me(await t.snap(), id).face.mouthLayer === 1);
    await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`); await t.sleep(1300);
    const f = me(await t.snap(), id).face;
    t.check(`${e}: while talking its mouth hides and the talking mouth shows`, f.mouthLayer === 0 && f.flapAlpha === 1, JSON.stringify(f));
    await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`); await t.sleep(1300);
    t.check(`${e}: afterwards its mouth is back`, me(await t.snap(), id).face.mouthLayer === 1);
  }
});

test(["PAT-47"], "Cringe's wrinkle lines use a dark flesh tone sampled from the face (darker than the lid skin)", async t => {
  await showFace(t);
  const f = await t.g(`${FD} const f = FD.getFace(${JSON.stringify(FACE)}); return { dark: f?.skinDark ?? null, lid: f?.skinL ?? null }`);
  t.check("the face has a sampled dark flesh colour (rgb)", /^rgb\(\d+,\d+,\d+\)$/.test(f.dark ?? ""), JSON.stringify(f));
  const lum = c => { const m = /(\d+),\s*(\d+),\s*(\d+)/.exec(c ?? ""); return m ? (0.3 * m[1]) + (0.59 * m[2]) + (0.11 * m[3]) : 0; };
  t.check("it is darker than the lid skin", lum(f.dark) < lum(f.lid), JSON.stringify(f));
  // a picture checked before the colour existed gets it filled in once
  await t.g(`const d = foundry.utils.deepClone(game.settings.get(MOD, "faceData")); delete d[${JSON.stringify(FACE)}].skinDark; await game.settings.set(MOD, "faceData", d); return true`);
  await t.sleep(300);
  await t.g(`${FD} FD.getFace(${JSON.stringify(FACE)}); return true`);
  await t.sleep(1500);
  const again = await t.g(`${FD} return FD.getFace(${JSON.stringify(FACE)})?.skinDark ?? null`);
  t.check("an older result (no dark colour saved) is filled in on first use", /^rgb\(/.test(again ?? ""), String(again));
});

test(["PAT-41b"], "1× works for every new emotion, then the puppet is back as it was", async t => {
  const id = await showFace(t);
  for ( const e of NEW ) {
    const ok = await t.g(`return R.sendEmotionOnce(${JSON.stringify(id)}, ${JSON.stringify(e)})`);
    await t.sleep(900);
    t.check(`${e}: 1× plays`, ok && me(await t.snap(), id).playing === e, String(me(await t.snap(), id).playing));
    await t.sleep(e === "sigh" ? 6000 : 5800);
    const p = me(await t.snap(), id);
    t.check(`${e}: back to no emotion, nothing saved`, p.playing === "" && p.face.expr === 0 && (await t.state()).puppets[id].emotion === "", JSON.stringify({ p: p.playing, x: p.face.expr }));
  }
});

/* ---------- Naughty: evil brows with Beaming's grin ---------- */

test(["PAT-45", "PAT-44a", "PAT-44e"], "Naughty exists: name, badge, effect (pop) and held art load; it stands on its own (not in a group); its puppet motion is the listed 'shimmy'; its search words are there", async t => {
  const d = JSON.parse(readFileSync(join(MODULE_DIR, "data/emotions.json"), "utf8"));
  const L = JSON.parse(readFileSync(join(MODULE_DIR, "lang/en.json"), "utf8")).PAT;
  const e = d.emotions.find(x => x.id === "naughty");
  t.check("in the data, named 'Naughty'", !!e && L.Emotion.naughty === "Naughty");
  for ( const k of ["badge", "effect", "held"] ) {
    const file = k === "effect" ? e?.effect?.art : e?.[k];
    t.check(`its ${k} art loads`, !!file && await t.g(`const r = await fetch("/" + ${JSON.stringify(file)}); return r.ok`), String(file));
  }
  t.check("the effect pops; no tint", e.effect.motion === "pop" && e.tint === null);
  t.check("puppet motion 'shimmy', listed among the puppet motions", e.puppetMotion === "shimmy" && d.puppetMotions.includes("shimmy"));
  t.check("the face draws its horns only while it plays (faceDrawsArt 'playing'); pinned, the held horns icon takes over", e.faceDrawsArt === "playing");
  const g = await t.g(`const m = await import("/modules/puppet-art-theater/scripts/emotion-menu.js"); return m.EMOTION_GROUPS`);
  t.check("on its own, not in a group", !Object.values(g).flat().includes("naughty"));
  t.check("search words include devilish, mischievous and impish", ["devilish", "mischievous", "impish"].every(w => (L.EmotionAka.naughty ?? "").includes(w)), L.EmotionAka.naughty);
});

test(["PAT-47"], "Naughty's face drawing: its own brows and eyes (eyes taken, no blinking), a devil horn above each brow, and exactly Beaming's grin as its mouth", async t => {
  const r = await t.g(`const A = await import("/modules/puppet-art-theater/scripts/face-art.js");
    const f = { eyeL: { x: 100, y: 100 }, eyeR: { x: 160, y: 104 }, mouth: { x: 130, y: 165 }, skinL: "#d2b19e", skinR: "#d2b19e" };
    const n = A.expressionParts(f, "naughty"), b = A.expressionParts(f, "beaming");
    const mouthSvg = ps => ps.filter(p => p.mouth).map(p => p.svg).join("|");
    const horns = n.filter(p => !p.mouth && /#e53935/.test(p.svg));
    return { horns: horns.map(h => ({ x: Math.round(h.x), y: Math.round(h.y) })), eyes: n.filter(p => !p.mouth && !/#e53935/.test(p.svg)).length, mouths: n.filter(p => p.mouth).length, same: mouthSvg(n) === mouthSvg(b), browsDiffer: n.filter(p => !p.mouth).map(p => p.svg).join() !== b.filter(p => !p.mouth).map(p => p.svg).join(),
      eyeList: A.EYE_EMOTIONS.includes("naughty"), mouthList: A.MOUTH_EMOTIONS.includes("naughty") }`);
  t.check("two eye parts (brow and narrowed eye each) and one mouth", r.eyes === 2 && r.mouths === 1, JSON.stringify(r));
  t.check("two horns, one above each eye: left over the left eye, right over the right, both above the brows", r.horns.length === 2 && r.horns[0].x < 115 && r.horns[1].x > 145 && r.horns.every(h => h.y < 60), JSON.stringify(r.horns));
  t.check("the mouth is exactly Beaming's grin", r.same);
  t.check("…but the eyes and brows are its own (not Beaming's happy arcs)", r.browsDiffer);
  t.check("it takes the eyes (no blinking) and draws its own mouth (hidden while talking)", r.eyeList && r.mouthList);
});

test(["PAT-47b", "PAT-47"], "pinned pose (held): Naughty's horns are left out; every other emotion's face drawing is exactly the same playing or pinned", async t => {
  const r = await t.g(`const A = await import("/modules/puppet-art-theater/scripts/face-art.js"); const E = await import("/modules/puppet-art-theater/scripts/emotions.js");
    const f = { eyeL: { x: 100, y: 100 }, eyeR: { x: 160, y: 104 }, mouth: { x: 130, y: 165 }, skinL: "#d2b19e", skinR: "#d2b19e" };
    const sig = ps => ps.map(p => p.svg + "@" + Math.round(p.x) + "," + Math.round(p.y)).join("|");
    const changed = [];
    for ( const e of E.emotionsData().emotions ) if ( sig(A.expressionParts(f, e.id)) !== sig(A.expressionParts(f, e.id, { held: true })) ) changed.push(e.id);
    const n = A.expressionParts(f, "naughty"), nh = A.expressionParts(f, "naughty", { held: true });
    const horns = ps => ps.filter(p => /#e53935/.test(p.svg)).length;
    return { changed, playing: horns(n), held: horns(nh), heldParts: nh.length, kinds: [...new Set(n.map(p => p.pin))] }`);
  t.check("playing: two horns; pinned: none (the rest of the face stays)", r.playing === 2 && r.held === 0 && r.heldParts === 3, JSON.stringify(r));
  t.check("only Naughty changes when pinned: everything existing is as it was", JSON.stringify(r.changed) === JSON.stringify(["naughty"]), r.changed.join(", "));
  t.check("parts say what they do when pinned ('stay' / 'go')", r.kinds.includes("stay") && r.kinds.includes("go"), JSON.stringify(r.kinds));
});

test(["PAT-47b", "PAT-41b", "PAT-43"], "Naughty pinned on a face puppet: horns on the face while it plays (no horns picture by the head); once it settles, the face's horns go and the horns icon shows by the head; a late joiner gets the pinned pose", async t => {
  const id = await showFace(t);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "naughty" }); return true`); await t.sleep(1200);
  let p = me(await t.snap(), id);
  t.check("while it plays: the face drawing has its horns (5 parts) and no held icon yet", p.face.expr === 5 && !p.heldIcon, JSON.stringify({ expr: p.face.expr, held: p.heldIcon }));
  await t.sleep(3200);
  p = me(await t.snap(), id);
  t.check("pinned: the face's horns are gone (3 parts: eyes and grin) and the horns icon shows by the head", p.face.expr === 3 && p.heldIcon, JSON.stringify({ expr: p.face.expr, held: p.heldIcon }));
  t.check("the grin is still there", p.face.mouthLayer === 1 && p.face.mouthParts >= 1);
  await t.reload(t.pl); await t.sleep(4000);
  const q = (await t.psnap()).puppets.find(x => x.id === id);
  t.check("a player who joins now sees the pinned pose straight away: no face horns, the icon by the head", q?.face?.expr === 3 && q.heldIcon, JSON.stringify({ expr: q?.face?.expr, held: q?.heldIcon }));
});

test(["PAT-47b"], "an existing emotion is unchanged when it settles: Mad keeps its face vein and shows no vein icon by the head", async t => {
  const id = await showFace(t);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "mad" }); return true`); await t.sleep(1200);
  const playing = me(await t.snap(), id).face.expr;
  await t.sleep(3500);
  const p = me(await t.snap(), id);
  t.check("Mad pinned: the same face drawing (vein included) and no icon by the head, as before", p.face.expr === playing && !p.heldIcon, JSON.stringify({ playing, now: p.face.expr, held: p.heldIcon }));
});

test(["PAT-47", "PAT-49a", "PAT-43"], "Naughty on a face puppet: the drawing shows, no tint; talking swaps the grin for the talking mouth and back", async t => {
  const id = await showFace(t);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "naughty" }); return true`); await t.sleep(4500);
  let p = me(await t.snap(), id);
  t.check("the face drawing and its grin are on the face", p.face.expr > 0 && p.face.mouthParts >= 1 && p.face.mouthLayer === 1, JSON.stringify(p.face));
  t.check("no tint", p.spriteTint === 0xffffff, p.spriteTint.toString(16));
  await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`); await t.sleep(1300);
  p = me(await t.snap(), id);
  t.check("while talking the grin hides and the talking mouth shows", p.face.mouthLayer === 0 && p.face.flapAlpha === 1, JSON.stringify(p.face));
  await t.g(`SP.toggleHeld(${JSON.stringify(id)}); return true`); await t.sleep(1300);
  t.check("afterwards the grin is back", me(await t.snap(), id).face.mouthLayer === 1);
  t.check("no page errors", t.gm.errors.length === 0, String(t.gm.errors.at(-1)));
});
