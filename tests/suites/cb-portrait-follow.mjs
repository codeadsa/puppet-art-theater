// Pictures follow portrait changes (PAT-21e): puppets on the roster take an actor's new portrait, live, on every screen,
// however far behind they were; a puppet added with a picture of its own keeps it; faces are found again and a face placed
// by hand stays with the old picture.
import { test, suite } from "../lib/harness.mjs";
suite("cb-portrait-follow");

const OLD = "pat-test-art/granny.webp", NEW = "pat-test-art/Puppet_Dwarf.png", OTHER = "pat-test-art/tall.png", BOXED = "pat-test-art/boxed.png";
// A throwaway actor (Player 1 owns it when asked), so the fixtures' own portraits are never touched.
const MK = `const mk = async (name, img, { owned = false } = {}) => {
    const old = game.actors.getName(name); if ( old ) await old.delete();
    const p1 = game.users.getName("Player 1");
    return Actor.create({ name, type: "npc", img, ownership: { default: 0, ...(owned ? { [p1.id]: 3 } : {}) }, prototypeToken: { name } });
  };`;
const cleanup = t => t.g(`for ( const tok of canvas.scene.tokens.filter(x => x.name.startsWith("Pf ")) ) await tok.delete();
  for ( const a of game.actors.filter(x => x.name.startsWith("Pf ")) ) await a.delete(); return true`);
const puppet = (snap, id) => snap.puppets.find(p => p.id === id);
const drawnIs = (snap, id, img) => puppet(snap, id)?.loaded === img;

test(["PAT-21e"], "a new portrait: the puppet switches on every screen at once (live), keeping its spot and label; a plain image of the old art doesn't change", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const a = await mk("Pf Mira", ${JSON.stringify(OLD)});
      const mira = await S.addPuppet(api.sourceFromActor(a)); await S.movePuppet(mira, 1, 0); await S.toggleEye(mira);
      const plain = await S.addPuppet({ img: ${JSON.stringify(OLD)}, label: "Plain copy" }); await S.movePuppet(plain, 3, 0); await S.toggleEye(plain);
      await S.showStage(); return { actor: a.id, mira, plain }`);
    await t.sleep(2000);
    t.check("(before: the puppet draws the old portrait)", drawnIs(await t.snap(), ids.mira, OLD), JSON.stringify(puppet(await t.snap(), ids.mira)));
    const before = await t.state();
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ img: ${JSON.stringify(NEW)} }); return true`);
    await t.sleep(1500);
    const s = await t.state(), p = s.puppets[ids.mira];
    t.check("the saved puppet now has the new portrait", p?.img === NEW, p?.img);
    t.check("…in the same spot", s.spots.findIndex(q => q.includes(ids.mira)) === before.spots.findIndex(q => q.includes(ids.mira)));
    t.check("…with the same label and settings", p.autoLabel === before.puppets[ids.mira].autoLabel && p.label === before.puppets[ids.mira].label && p.eye === true && p.halfBody === before.puppets[ids.mira].halfBody, JSON.stringify(p));
    const g = await t.snap(), pl = await t.psnap();
    t.check("the GM's screen draws the new picture", drawnIs(g, ids.mira, NEW), JSON.stringify(puppet(g, ids.mira)));
    t.check("the player's screen draws it too", drawnIs(pl, ids.mira, NEW), JSON.stringify(puppet(pl, ids.mira)));
    t.check("the stage stayed live", s.stage === "showing" && !s.paused);
    t.check("a plain image of the old art is left alone", s.puppets[ids.plain]?.img === OLD && drawnIs(g, ids.plain, OLD), JSON.stringify(s.puppets[ids.plain]?.img));
  } finally { await cleanup(t); }
});

test(["PAT-21e"], "tokens: a linked token's puppet follows; an unlinked token with its own portrait keeps it until that token's own portrait changes", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const a = await mk("Pf Goblin", ${JSON.stringify(OLD)});
      const base = (await a.getTokenDocument()).toObject();
      const [linked, loose] = await canvas.scene.createEmbeddedDocuments("Token", [
        { ...base, name: "Pf Goblin linked", actorLink: true, x: 100, y: 100 },
        { ...base, name: "Pf Goblin loose", actorLink: false, x: 300, y: 100 }]);
      await loose.actor.update({ img: ${JSON.stringify(OTHER)} });     // the unlinked token's own portrait
      const l = await S.addPuppet(api.sourceFromToken(linked)); const u = await S.addPuppet(api.sourceFromToken(loose));
      return { actor: a.id, linked: l, loose: u, looseTok: loose.uuid }`);
    const s0 = await t.state();
    t.check("(the unlinked token's puppet shows its own portrait)", s0.puppets[ids.loose]?.img === OTHER, s0.puppets[ids.loose]?.img);
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ img: ${JSON.stringify(NEW)} }); return true`);
    await t.sleep(1500);
    const s1 = await t.state();
    t.check("the linked token's puppet follows the actor's new portrait", s1.puppets[ids.linked]?.img === NEW, s1.puppets[ids.linked]?.img);
    t.check("the unlinked token with its own portrait keeps it", s1.puppets[ids.loose]?.img === OTHER, s1.puppets[ids.loose]?.img);
    await t.g(`await fromUuidSync(${JSON.stringify(ids.looseTok)}).actor.update({ img: ${JSON.stringify(BOXED)} }); return true`);
    await t.sleep(1500);
    const s2 = await t.state();
    t.check("changing that token's own portrait moves only its puppet", s2.puppets[ids.loose]?.img === BOXED && s2.puppets[ids.linked]?.img === NEW, JSON.stringify([s2.puppets[ids.loose]?.img, s2.puppets[ids.linked]?.img]));
  } finally { await cleanup(t); }
});

test(["PAT-21e", "PAT-46", "PAT-46c"], "faces are found again in the new picture; a face placed by hand stays with the old picture", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", true);
  await t.forget(NEW);
  try {
    // A hand-placed face on the old picture (as Mark the face saves it).
    await t.g(`const d = foundry.utils.deepClone(game.settings.get(MOD, "faceData") ?? {});
      d[${JSON.stringify(BOXED)}] = { kind: "face", manual: true, source: "manual", v: 3, w: 400, h: 600, eyeL: { x: 160, y: 200 }, eyeR: { x: 240, y: 200 }, mouth: { x: 200, y: 280 } };
      await game.settings.set(MOD, "faceData", d); return true`);
    const ids = await t.g(`${MK} const a = await mk("Pf Masked", ${JSON.stringify(BOXED)}); const id = await S.addPuppet(api.sourceFromActor(a)); await S.toggleEye(id); await S.showStage(); return { actor: a.id, id }`);
    await t.sleep(1500);
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ img: ${JSON.stringify(NEW)} }); return true`);
    const checked = await t.waitFor(t.gm, `!!game.settings.get(MOD, "faceData")?.[${JSON.stringify(NEW)}]`, 40000);
    t.check("the new picture is checked for a face (like any new picture)", checked);
    const d = await t.g(`const f = game.settings.get(MOD, "faceData"); return { fresh: f[${JSON.stringify(NEW)}] ?? null, old: f[${JSON.stringify(BOXED)}] ?? null }`);
    t.check("…by detection, not the hand-placed face (it doesn't carry over)", !!d.fresh && !d.fresh.manual, JSON.stringify(d.fresh).slice(0, 200));
    t.check("the hand-placed face stays saved with the old picture", d.old?.manual === true);
    t.check("the puppet now uses the new picture", (await t.state()).puppets[ids.id]?.img === NEW);
  } finally { await t.forget(NEW, BOXED); await cleanup(t); }
});

test(["PAT-21e"], "a puppet that fell behind catches up at the next portrait change; one added with a picture of its own keeps it", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const a = await mk("Pf Tor", ${JSON.stringify(OLD)});
      const tor = await S.addPuppet(api.sourceFromActor(a));
      const own = await S.addPuppet({ img: ${JSON.stringify(OTHER)}, actorUuid: a.uuid, label: "Tor sketch" });   // e.g. from an image window
      // as if his portrait changed while the old rule ran: the puppet is left on an old picture
      await St.commit(n => { n.puppets[tor].img = ${JSON.stringify(BOXED)}; });
      return { actor: a.id, tor, own }`);
    const s0 = await t.state();
    t.check("(a puppet from the portrait follows; one with a picture of its own is marked)", !s0.puppets[ids.tor].ownPicture && s0.puppets[ids.own].ownPicture === true, JSON.stringify([s0.puppets[ids.tor].ownPicture, s0.puppets[ids.own].ownPicture]));
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ img: ${JSON.stringify(NEW)} }); return true`);
    await t.sleep(1500);
    const s1 = await t.state();
    t.check("the puppet left behind catches up to the new portrait", s1.puppets[ids.tor]?.img === NEW, s1.puppets[ids.tor]?.img);
    t.check("the one with a picture of its own keeps it", s1.puppets[ids.own]?.img === OTHER, s1.puppets[ids.own]?.img);
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ img: ${JSON.stringify(NEW)} }); return true`);
    await t.sleep(800);
    t.check("choosing the portrait it already has changes nothing", (await t.state()).puppets[ids.tor]?.img === NEW);
    const snap = await t.g(`const { snapshotOf } = await import("/modules/puppet-art-theater/scripts/stages.js"); const p = snapshotOf(St.getState()).puppets; return { own: p[${JSON.stringify(ids.own)}]?.ownPicture, tor: p[${JSON.stringify(ids.tor)}]?.ownPicture }`);
    t.check("a saved stage remembers which puppet has a picture of its own", snap.own === true && snap.tor === false, JSON.stringify(snap));
  } finally { await cleanup(t); }
});

test(["PAT-21e"], "a player changes their own character's portrait: the puppet follows (the GM's client saves it), also while Stopped", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const a = await mk("Pf Hero", ${JSON.stringify(OLD)}, { owned: true }); const id = await S.addPuppet(api.sourceFromActor(a)); return { actor: a.id, id }`);
    t.check("(the stage is Stopped)", (await t.state()).stage !== "showing");
    const ok = await t.p(`const a = game.actors.get(${JSON.stringify(ids.actor)}); if ( !a?.isOwner ) return false; await a.update({ img: ${JSON.stringify(NEW)} }); return true`);
    t.check("(the player could change it)", ok);
    await t.sleep(1500);
    t.check("the puppet has the new portrait", (await t.state()).puppets[ids.id]?.img === NEW, (await t.state()).puppets[ids.id]?.img);
  } finally { await cleanup(t); }
});

test(["PAT-21e", "PAT-35e"], "while Frozen: the puppet still takes the new portrait (the saved stage changes); Backstage's thumbnail shows it", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const a = await mk("Pf Frozen", ${JSON.stringify(OLD)}); const id = await S.addPuppet(api.sourceFromActor(a)); await S.toggleEye(id);
      await S.showStage(); return { actor: a.id, id }`);
    await t.sleep(1500);
    await t.g(`await S.pauseStage(); return true`); await t.sleep(800);
    t.check("(the stage is Frozen)", (await t.state()).paused === true);
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ img: ${JSON.stringify(NEW)} }); return true`); await t.sleep(1500);
    t.check("Frozen: the saved puppet has the new portrait", (await t.state()).puppets[ids.id]?.img === NEW, (await t.state()).puppets[ids.id]?.img);
    await t.g(`await api.openBackstage(); return true`);
    const thumb = await t.waitFor(t.gm, `const i = document.querySelector('.pat-backstage .pat-thumb[data-id="${ids.id}"] img'); return i ? decodeURIComponent(i.getAttribute("src") ?? "") : null`, 6000);
    t.check("Backstage's thumbnail shows the new portrait", String(thumb).includes("Puppet_Dwarf"), String(thumb));
  } finally { await t.g(`await S.discardChanges(); return true`); await cleanup(t); }
});

test(["PAT-21e", "STG-21"], "saved stages: a puppet with a picture of its own keeps it (and the mark) when the stage is loaded again; one that follows loads the current portrait", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${MK} const a = await mk("Pf Stage", ${JSON.stringify(OLD)});
      const follow = await S.addPuppet(api.sourceFromActor(a)); const own = await S.addPuppet({ img: ${JSON.stringify(OTHER)}, actorUuid: a.uuid, label: "Pf sketch" });
      return { actor: a.id, follow, own }`);
    const ST = `const STG = await import("/modules/puppet-art-theater/scripts/stages.js");`;
    const snap = await t.g(`${ST} return STG.snapshotOf(St.getState())`);
    t.check("(the snapshot marks the picture of its own)", snap.puppets[ids.own]?.ownPicture === true && snap.puppets[ids.follow]?.ownPicture === false);
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ img: ${JSON.stringify(NEW)} }); return true`); await t.sleep(1200);
    // Load the snapshot taken before the portrait changed back onto the stage (as loading a saved stage does).
    const loaded = await t.g(`${ST} const content = STG.contentFrom(${JSON.stringify(snap)}); return content ? { follow: content.puppets[${JSON.stringify(ids.follow)}], own: content.puppets[${JSON.stringify(ids.own)}] } : null`);
    t.check("the one that follows loads the actor's current portrait", loaded.follow?.img === NEW, loaded.follow?.img);
    t.check("the one with a picture of its own keeps it, still marked", loaded.own?.img === OTHER && loaded.own?.ownPicture === true, JSON.stringify(loaded.own));
  } finally { await cleanup(t); }
});
