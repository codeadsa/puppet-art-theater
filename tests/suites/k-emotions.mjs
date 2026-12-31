// Emotions on the stage (PAT-40 to 43, 41a): every emotion plays; arriving in the emotion; replays; late joiners.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, suite, MODULE_DIR } from "../lib/harness.mjs";
suite("k-emotions");

const FACE = "pat-test-art/granny.webp";
const me = (snap, id) => snap.puppets.find(p => p.id === id);
async function granny(t, { eye = true, show = true } = {}) {
  await t.set("activateOnFirst", false);
  const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(FACE)}, label: "Granny" }); ${eye ? "await S.toggleEye(id);" : ""} ${show ? "await S.showStage();" : ""} return id`);
  await t.waitFor(t.gm, `(await import("/modules/puppet-art-theater/scripts/face-data.js")).isChecked(${JSON.stringify(FACE)})`, 45000);
  await t.sleep(show ? 2800 : 300);
  return id;
}

test(["PAT-41", "PAT-44"], "every emotion plays 3 times then holds; data says 3 plays", async t => {
  const d = JSON.parse(readFileSync(join(MODULE_DIR, "data/emotions.json"), "utf8"));
  t.check("the data says every emotion plays 3 times", d.plays === 3, String(d.plays));
});

test(["PAT-40", "PAT-41", "PAT-43", "PAT-45"], "all emotions: set one by one on a face puppet; each draws and settles without errors", async t => {
  const id = await granny(t);
  const ids = await t.g(`return (await import("/modules/puppet-art-theater/scripts/emotions.js")).emotionsData().emotions.map(e => e.id)`);
  const bad = [], noExpr = [];
  const e0 = t.gm.errors.length + t.gm.logs.filter(l => /error/i.test(l)).length;
  for ( const e of ids ) {
    const before = t.gm.errors.length;
    await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: ${JSON.stringify(e)} }); return true`);
    await t.sleep(900);
    const p = me(await t.snap(), id);
    if ( p.emotion !== e ) bad.push(`${e}: shows '${p.emotion}'`);
    if ( t.gm.errors.length > before ) bad.push(`${e}: a page error (${t.gm.errors.at(-1)?.split("\n")[0]})`);
    if ( (p.face?.expr ?? 0) === 0 ) noExpr.push(e);
  }
  t.check(`all ${ids.length} emotions show and run without a page error`, !bad.length, bad.join("; "));
  t.check("every emotion draws a face expression", !noExpr.length, noExpr.join(", "));
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "" }); return true`);
  await t.sleep(1200);
  const c = me(await t.snap(), id);
  t.check("<clear> removes everything (emotion, face drawing)", c.emotion === "" && c.face.expr === 0, JSON.stringify({ e: c.emotion, x: c.face.expr }));
});

test(["PAT-41a"], "an emotion waits for the puppet to appear; plays on arrival; then holds without replaying", async t => {
  const id = await granny(t, { eye: false });
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "love" }); return true`);
  await t.sleep(1000);
  t.check("set on a puppet that isn't on screen: not played yet", (await t.state()).puppets[id].played === false);
  await t.g(`await game.settings.set(MOD, "backstageChoices", { ...game.settings.get(MOD, "backstageChoices"), transition: "walkUp" }); await S.toggleEye(${JSON.stringify(id)}); return true`);
  await t.sleep(350);
  const arriving = me(await t.snap(), id);
  t.check("it arrives ALREADY in its emotion: the face drawing is on during the entrance", !!arriving && arriving.entered === false && arriving.emotion === "love" && arriving.face?.expr > 0, JSON.stringify({ entered: arriving?.entered, emo: arriving?.emotion, expr: arriving?.face?.expr }));
  await t.sleep(5500);
  t.check("once seen live, the GM's client marks the 3 plays as done", (await t.state()).puppets[id].played === true);
  await t.g(`await S.toggleEye(${JSON.stringify(id)}); return true`);
  await t.sleep(2500);
  await t.g(`await S.toggleEye(${JSON.stringify(id)}); return true`);
  await t.sleep(300);
  t.check("disabling and enabling again: it comes back holding, no replay", me(await t.snap(), id)?.pendingPlay === false);
  await t.sleep(2500);
  // a late joiner / F5 sees it holding
  await t.reload(t.pl);
  await t.sleep(3500);
  const pp = me(await t.psnap(), id);
  t.check("a player who presses F5 sees the held pose, with no replay", !!pp && pp.emotion === "love" && pp.pendingPlay === false, JSON.stringify({ e: pp?.emotion, pending: pp?.pendingPlay }));
});

test(["PAT-41a", "PAT-84", "PAT-34e"], "a different emotion plays again; the same one doesn't; the badge toggle replays", async t => {
  const id = await granny(t);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "happy" }); return true`);
  await t.sleep(4000);
  t.check("happy played live → marked played", (await t.state()).puppets[id].played === true);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "sad" }); return true`);
  await t.sleep(400);
  t.check("changing to another emotion plays it as new (played reset)", (await t.state()).puppets[id].played === false);
  await t.sleep(4000);
  await t.g(`await S.toggleEmotion(${JSON.stringify(id)}); return true`);
  await t.sleep(800);
  t.check("the badge toggle hides it: the stage shows no emotion", me(await t.snap(), id).emotion === "" && me(await t.snap(), id).face.expr === 0);
  await t.g(`await S.toggleEmotion(${JSON.stringify(id)}); return true`);
  await t.sleep(600);
  t.check("showing it again: it's back and will play again (not played yet)", me(await t.snap(), id).emotion === "sad" && (await t.state()).puppets[id].played === false);
});

test(["PAT-43"], "emotion tints and the puppet's own effect: red tint for Mad/Rage, green for Sick/Puke, none for plain ones", async t => {
  const id = await granny(t);
  const tint = async e => { await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: ${JSON.stringify(e)} }); return true`); await t.sleep(1800); return me(await t.snap(), id).spriteTint; };
  const none = await tint("");
  const rage = await tint("rage"), sick = await tint("sick");
  const hex = n => n.toString(16).padStart(6, "0");
  const ch = (n, i) => (n >> (16 - 8 * i)) & 255;
  t.check("no emotion: no tint (white)", none === 0xffffff, hex(none));
  t.check("Rage tints the picture red (red channel above blue)", ch(rage, 0) > ch(rage, 2) && rage !== 0xffffff, hex(rage));
  t.check("Sick tints it green (green channel above red and blue)", ch(sick, 1) > ch(sick, 0) && ch(sick, 1) > ch(sick, 2), hex(sick));
});

test(["PAT-41d", "PAT-41"], "Sigh breaks the 3-plays rule: the data says it plays once; no other emotion overrides the 3", async t => {
  const d = JSON.parse(readFileSync(join(MODULE_DIR, "data/emotions.json"), "utf8"));
  const odd = d.emotions.filter(e => e.plays !== undefined).map(e => `${e.id}=${e.plays}`);
  t.check("only Sigh has its own number of plays, and it is 1", JSON.stringify(odd) === JSON.stringify(["sigh=1"]), odd.join(", "));
  const sigh = d.emotions.find(e => e.id === "sigh");
  t.check("it's slower than the others (the one play lasts about 3.6 s)", sigh.effect.duration >= 3, String(sigh.effect.duration));
  t.check("its puppet motion exists and is listed", sigh.puppetMotion === "sigh" && d.puppetMotions.includes("sigh"));
});

test(["PAT-41d"], "Sigh: a quick swell, then one slow deflate to 96% that stays; one breath cloud while it deflates; not repeated 3 times", async t => {
  const id = await granny(t);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "sigh" }); return true`);
  const samples = [];
  const t0 = Date.now();
  for ( let i = 0; i < 18; i++ ) {                                       // about every 0.4 s for 7 s (the browser here runs slowly, so times are read from the clock)
    const p = me(await t.snap(), id);
    samples.push({ at: (Date.now() - t0) / 1000, s: p.mover.sx, bits: p.face.bits, seen: p.face.bitsAlpha, expr: p.face.expr });
    await t.sleep(400);
  }
  const peak = Math.max(...samples.map(x => x.s));
  t.check("it swells first (up to about 106%)", peak > 1.03 && peak < 1.09, `peak ${peak.toFixed(3)}`);
  const iPeak = samples.findIndex(x => x.s === peak);
  t.check("the swell is quick: the peak comes in the first 1.5 s", samples[iPeak].at < 1.8, `at ${samples[iPeak].at.toFixed(2)} s`);
  const after = samples.slice(iPeak);
  const rises = after.slice(1).filter((x, i) => x.s > after[i].s + 0.012);
  t.check("then it only deflates (no second swell: not 3 plays)", rises.length === 0, JSON.stringify(rises.map(x => [x.at.toFixed(1), x.s])));
  const last = samples.at(-1);
  t.check("it ends at about 96% and stays there", last.s > 0.945 && last.s < 0.975, `ends at ${last.s.toFixed(3)} at ${last.at.toFixed(1)} s`);
  const reach = samples.find(x => x.s < 0.99);
  t.check("the deflate is slow: back to 99% takes at least a second after the swell", !reach || (reach.at - samples[iPeak].at) > 0.9, reach ? `${(reach.at - samples[iPeak].at).toFixed(1)} s after the peak` : "not reached yet");
  const withCloud = samples.filter(x => x.seen > 0.05), twoClouds = samples.filter(x => x.bits > 1);
  t.check("exactly one breath cloud at a time while it deflates (never two)", withCloud.length > 0 && twoClouds.length === 0, `a cloud showing in ${withCloud.length} samples, 2+ clouds in ${twoClouds.length}`);
  const firstCloud = withCloud[0];
  t.check("the cloud shows up after the swell (with the exhale) and is gone before the end", firstCloud.at > 0.5 && last.bits === 0, `first seen at ${firstCloud.at.toFixed(1)} s, last sample has ${last.bits}`);
  t.check("the face features are drawn once and stay", last.expr > 0, String(last.expr));
  // clear: back to full size
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { emotion: "" }); return true`);
  await t.sleep(1500);
  const c = me(await t.snap(), id);
  t.check("<clear> puts the size back to 100%", Math.abs(c.mover.sx - 1) < 0.01, String(c.mover.sx));
});

test(["PAT-41d", "PAT-41b"], "Sigh with 1×: one slow play and then the puppet is back at full size with nothing saved", async t => {
  const id = await granny(t);
  await t.g(`return R.sendEmotionOnce(${JSON.stringify(id)}, "sigh")`);
  await t.sleep(3000);
  t.check("it's playing (mid-deflate, below 100%)", me(await t.snap(), id).playing === "sigh" && me(await t.snap(), id).mover.sx < 1.0, String(me(await t.snap(), id).mover.sx));
  await t.sleep(5000);
  const e = me(await t.snap(), id);
  t.check("afterwards it is back at 100% with no emotion", e.playing === "" && Math.abs(e.mover.sx - 1) < 0.01 && (await t.state()).puppets[id].emotion === "", JSON.stringify({ p: e.playing, s: e.mover.sx }));
});

test(["PAT-41d", "PAT-95"], "a Sigh cameo is held long enough to finish its one slow play", async t => {
  await t.g(`R.playCameo({ cid: "sigh-1", spot: 0, puppetId: null, img: "pat-test-art/granny.webp", label: "Sigh", emotion: "sigh", actorUuid: null, tokenUuid: null }); return true`);
  await t.sleep(5500);
  const mid = await t.g(`return R.activeCameos().length`);
  t.check("still on stage after 5.5 s (an ordinary cameo is gone by about 3.5 s)", mid === 1, String(mid));
  await t.sleep(4500);
  t.check("…and gone by 10 s", (await t.g(`return R.activeCameos().length`)) === 0);
});
