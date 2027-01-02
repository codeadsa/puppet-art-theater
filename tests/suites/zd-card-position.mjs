// CARD-58: where the cards sit (on the stage like subtitles, the default; or in the floor bar).
// CARD-59: a card fades in once its puppet's entrance has finished, and out as the exit starts.
import { test, suite } from "../lib/harness.mjs";
suite("zd-card-position");

const TALL = "pat-test-art/tall.png";
const byId = (snap, id) => snap.puppets.find(p => p.id === id);
const MK = `const mk = async (name, size) => { const o = game.actors.getName(name); if ( o ) await o.delete();
    const p1 = game.users.getName("Player 1");
    return Actor.create({ name, type: "npc", img: ${JSON.stringify(TALL)}, ownership: { default: 0, [p1.id]: 3 }, prototypeToken: { name },
      system: { attributes: { hp: { value: 24, max: 31 }, ac: { value: 19 } }, details: { level: { value: 3 } }, traits: { size: { value: size } } } }); };`;
const cleanup = t => t.g(`for ( const a of game.actors.filter(x => x.name.startsWith("Zd ")) ) await a.delete(); return true`);

test(["CARD-58", "PAT-23a"], "on the stage (the default): cards rest on the floor line in front of the puppets, level whatever the height; the floor bar stays 64 px; In the floor bar puts them back", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false); await t.set("puppetCardActive", "builtin:classic-pf2e");
  try {
    t.check("the default is On the stage", (await t.g(`return game.settings.get(MOD, "puppetCardPosition")`)) === "stage");
    const ids = await t.g(`${MK} const a = await mk("Zd Human", "med"), b = await mk("Zd Halfling", "sm");
      const add = async (x, spot) => { const id = await S.addPuppet(api.sourceFromActor(x)); await S.movePuppet(id, spot, 0); await S.toggleEye(id); return id; };
      const out = { hum: await add(a, 1), hob: await add(b, 3) }; await S.showStage(); return out`);
    await t.sleep(2500);
    const s = await t.snap(), raise = await t.g(`return game.settings.get(MOD, "stageRaise")`);
    const hum = byId(s, ids.hum).label, hob = byId(s, ids.hob).label;
    t.check("the card's bottom rests on the floor line (its centre half its height above it)", Math.abs(hum.y + (hum.h / 2)) < 1.5, JSON.stringify(hum));
    t.check("…drawn in front of the puppet (inside it, not in the bar)", hum.inBody && hum.visible);
    t.check("a Short character's card stays on the same line (subtitles)", Math.abs(hob.y - hum.y) < 1 && byId(s, ids.hob).sink > 0, JSON.stringify([hum.y, hob.y, byId(s, ids.hob).sink]));
    t.check("the floor bar stays 64 px with a tall design", Math.abs((s.floor.h - raise) - 64) < 1, String(s.floor.h - raise));
    const pl = byId(await t.psnap(), ids.hum)?.label;
    t.check("the player's screen is the same", Math.abs(pl?.y - hum.y) < 1.5, JSON.stringify({ gm: hum.y, player: pl }));
    await t.set("puppetCardPosition", "bar"); await t.sleep(2500);
    const s2 = await t.snap(), inBar = byId(s2, ids.hum).label;
    t.check("In the floor bar: the card is back below the feet, inside the bar", inBar.y > 0, JSON.stringify(inBar));
    t.check("…and the bar grows to fit it", (s2.floor.h - raise) > 64, String(s2.floor.h - raise));
  } finally { await cleanup(t); }
});

test(["CARD-59"], "a card stays hidden while its puppet enters and fades in once it has arrived; it fades out first when the puppet leaves; no animation, no wait", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false); await t.set("puppetCardActive", "builtin:name-only");
  await t.set("backstageChoices", { transition: "slide", speed: "slow", bdTransition: "cut", bdSpeed: "normal" });
  const id = await t.g(`await S.showStage(); const id = await S.addPuppet({ img: ${JSON.stringify(TALL)}, label: "Zd Slider" }); await S.movePuppet(id, 2, 0); return id`);
  await t.sleep(600);
  await t.g(`await S.toggleEye(${JSON.stringify(id)}); return true`);
  await t.sleep(250);
  const mid = byId(await t.snap(), id);
  t.check("during the entrance: the puppet is coming in, its card hidden", mid && !mid.entered && mid.label.alpha === 0, JSON.stringify({ entered: mid?.entered, alpha: mid?.label.alpha }));
  const arrived = await t.waitFor(t.gm, `const p = R.stageSnapshot().puppets.find(q => q.id === ${JSON.stringify(id)}); return p?.entered ? p.label.alpha : 0`, 6000);
  const after = await t.waitFor(t.gm, `const p = R.stageSnapshot().puppets.find(q => q.id === ${JSON.stringify(id)}); return p?.label.alpha === 1`, 2000);
  t.check("once it has arrived, the card fades in (to fully shown)", after, String(arrived));
  t.check("…on the player's screen too", await t.waitFor(t.pl, `return R.stageSnapshot().puppets.find(q => q.id === ${JSON.stringify(id)})?.label.alpha === 1`, 6000));
  await t.g(`await S.toggleEye(${JSON.stringify(id)}); return true`);
  await t.sleep(350);
  const leaving = (await t.snap()).leaving?.find(p => p.id === id);
  t.check("leaving: the card has already gone while the puppet is still sliding out", leaving && leaving.visible && leaving.alpha > 0 && leaving.labelAlpha === 0, JSON.stringify(leaving ?? null));
  await t.set("backstageChoices", { transition: "cut", speed: "normal", bdTransition: "cut", bdSpeed: "normal" });
  await t.sleep(1500);
  await t.g(`await S.toggleEye(${JSON.stringify(id)}); return true`);
  await t.sleep(200);
  t.check("Cut (no animation): the card is there at once", byId(await t.snap(), id)?.label.alpha === 1, JSON.stringify(byId(await t.snap(), id)?.label));
});

test(["CARD-59"], "a player who joins (or reloads) while the stage is live sees the cards at once (no entrance, no wait)", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false); await t.set("puppetCardActive", "builtin:name-only");
  const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(TALL)}, label: "Zd Joiner" }); await S.movePuppet(id, 2, 0); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(1500);
  await t.reload(t.pl);
  const p = await t.waitFor(t.pl, `return R.stageSnapshot().puppets.find(q => q.id === ${JSON.stringify(id)}) ?? null`, 8000);
  t.check("on the reloaded screen the puppet is simply there, and its card fully shown", p && p.label.alpha === 1, JSON.stringify(p?.label));
});

test(["CARD-59", "PAT-95"], "a cameo's card waits for the cameo to arrive, then fades in", async t => {
  await t.set("faceFeatures", false); await t.set("puppetCardActive", "builtin:name-only");
  await t.set("backstageChoices", { transition: "rise", speed: "slow", bdTransition: "cut", bdSpeed: "normal" });
  await t.g(`await S.showStage(); R.playCameo({ cid: "zd-cameo", spot: 3, img: ${JSON.stringify(TALL)}, label: "Zd Cameo", emotion: "happy", actorUuid: null }); return true`);
  await t.sleep(200);
  const mid = (await t.snap()).puppets.find(p => p.cameo && p.label?.text?.includes("Zd Cameo"));
  t.check("while it's arriving: the card is hidden", mid && (mid.entered ? true : mid.label.alpha === 0), JSON.stringify({ entered: mid?.entered, alpha: mid?.label.alpha }));
  const shown = await t.waitFor(t.gm, `const p = R.stageSnapshot().puppets.find(q => q.cameo && q.label?.text?.includes("Zd Cameo")); return p?.entered && p.label.alpha === 1`, 6000);
  t.check("once it has arrived: the card fades in", shown);
});
