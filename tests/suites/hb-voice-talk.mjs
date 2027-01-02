// PAT-51f: talking by voice. A player's own microphone (the test browser has a fake one; the tests feed the levels),
// and Foundry's own voice chat. The GM is never included (they talk by mouse-over).
import { test, suite } from "../lib/harness.mjs";
suite("hb-voice-talk");

const V = `const V = await import("/modules/puppet-art-theater/scripts/voice.js");`;
const heroUp = async t => t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.movePuppet(id, 1, 0); await S.toggleEye(id);
  const npc = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); await S.movePuppet(npc, 4, 0); await S.toggleEye(npc); await S.showStage(); return { hero: id, npc }`);
const talkers = t => t.g(`return SP.playerSpeakers()`);
const voiceOff = t => t.p(`${V} V.pauseSampling(false); await game.settings.set(MOD, "voiceTalk", false); return true`).catch(() => {});

test(["PAT-51f"], "sensitivity: 0 needs a loud voice (−20 dB), 100 hears a whisper (−65 dB), 50 in between; the default is off at 50", async t => {
  const r = await t.p(`${V} return { lo: V.thresholdDb(0), hi: V.thresholdDb(100), mid: V.thresholdDb(50), on: game.settings.get(MOD, "voiceTalk"), sens: game.settings.get(MOD, "voiceSensitivity") }`);
  t.check("0 → −20 dB, 100 → −65 dB, 50 → −42.5 dB", r.lo === -20 && r.hi === -65 && r.mid === -42.5, JSON.stringify(r));
  t.check("Talk when I speak starts off; sensitivity 50", r.on === false && r.sens === 50, JSON.stringify(r));
});

test(["PAT-51f", "PAT-51c", "PAT-53"], "a player's microphone: talking above the threshold animates their own puppet on every screen and keeps it bright; a moment after the voice drops it stops; the mic only opens with a puppet of theirs on stage", async t => {
  await t.set("activateOnFirst", false);
  try {
    t.check("(off: the microphone isn't open)", !(await t.p(`${V} return V.voiceState().live`)));
    const ids = await heroUp(t);
    await t.sleep(2000);
    await t.p(`await game.settings.set(MOD, "voiceTalk", true); return true`);
    const live = await t.waitFor(t.pl, `const V = await import("/modules/puppet-art-theater/scripts/voice.js"); return V.voiceState().live`, 6000);
    t.check("switched on with their puppet on stage: the microphone opens", live);
    await t.p(`${V} V.pauseSampling(true); return true`);
    await t.p(`${V} V.processLevel(-30, performance.now()); return true`);
    t.check("a voice above the threshold: their puppet talks (the GM sees the player's signal)", await t.waitFor(t.gm, `return SP.playerSpeakers().includes(${JSON.stringify(ids.hero)})`, 3000), JSON.stringify(await talkers(t)));
    await t.sleep(600);
    const s = await t.psnap(), hero = s.puppets.find(p => p.id === ids.hero), npc = s.puppets.find(p => p.id === ids.npc);
    t.check("…with the speech bubble on the player's screen, bright, while the others dim (Spotlight while speaking)", hero?.bubble && !(hero.dim > 0) && npc?.dim > 0, JSON.stringify({ hero: [hero?.bubble, hero?.dim], npc: npc?.dim }));
    // the drop is timed from the last loud moment (the hold counts from there)
    await t.p(`${V} const n = performance.now(); window.__patLoud = n; V.processLevel(-30, n); V.processLevel(-70, n + 100); return true`);
    t.check("just after the voice drops: still talking (words don't flicker)", (await talkers(t)).includes(ids.hero));
    await t.p(`${V} V.processLevel(-70, window.__patLoud + 600); return true`);
    t.check("a moment later: it stops", await t.waitFor(t.gm, `return !SP.playerSpeakers().length`, 3000), JSON.stringify(await talkers(t)));
    await t.g(`SP.setPlayerMute("talk", true); return true`); await t.sleep(500);
    await t.p(`${V} V.processLevel(-30, performance.now() + 2000); return true`); await t.sleep(800);
    t.check("the Talk mute stops voices too", !(await talkers(t)).length, JSON.stringify(await talkers(t)));
    await t.g(`SP.setPlayerMute("talk", false); return true`);
    await t.p(`${V} V.processLevel(-70, performance.now() + 5000); return true`);
    await t.g(`await S.hideStage(); return true`);
    t.check("the stage stops: the microphone closes", await t.waitFor(t.pl, `const V = await import("/modules/puppet-art-theater/scripts/voice.js"); return !V.voiceState().live`, 4000));
  } finally { await t.g(`SP.setPlayerMute("talk", false); return true`); await voiceOff(t); }
});

test(["PAT-51f"], "Foundry's voice chat: a player speaking there animates their puppet; the GM's own voice doesn't; the setting switches it off", async t => {
  await t.set("activateOnFirst", false);
  const ids = await heroUp(t);
  await t.sleep(1500);
  const p1 = await t.g(`return game.users.getName("Player 1").id`), gm = await t.g(`return game.user.id`);
  await t.g(`SP.voiceChatSpeaking(${JSON.stringify(p1)}, true); return true`);
  t.check("Player 1 speaks in Foundry's voice chat: Hero One talks", (await talkers(t)).includes(ids.hero), JSON.stringify(await talkers(t)));
  await t.g(`SP.voiceChatSpeaking(${JSON.stringify(p1)}, false); return true`);
  t.check("…and stops when they stop", !(await talkers(t)).length);
  await t.g(`SP.voiceChatSpeaking(${JSON.stringify(gm)}, true); return true`);
  t.check("the GM speaking changes nothing (the Stage Manager talks by mouse-over)", !(await talkers(t)).length && (await t.g(`return SP.currentSpeaker()`)) === null);
  await t.set("voiceFromAV", false);
  await t.g(`SP.voiceChatSpeaking(${JSON.stringify(p1)}, true); return true`);
  t.check("Players talk in Foundry's voice chat off: nothing", !(await talkers(t)).length, JSON.stringify(await talkers(t)));
  await t.g(`SP.voiceChatSpeaking(${JSON.stringify(p1)}, false); return true`);
  t.check("the hook is on Foundry's camera views (the same call Foundry makes)", await t.g(`return !!ui.webrtc?.constructor?.prototype?.setUserIsSpeaking?.patWrapped`));
});

test(["PAT-51f"], "before the browser asks: a notice, once, says it only detects talking and no audio is recorded or sent; Cancel switches it off again; the setting's hint says so too", async t => {
  try {
    await t.p(`await game.settings.set(MOD, "voiceTalk", false); await game.settings.set(MOD, "voiceNoticeSeen", false); window.__confirms = []; window.__confirmAnswer = false; return true`);
    await t.p(`await game.settings.set(MOD, "voiceTalk", true); return true`); await t.sleep(800);
    const first = await t.p(`return { asked: [...window.__confirms], on: game.settings.get(MOD, "voiceTalk") }`);
    t.check("switching it on first shows the notice (Talk when I speak)", first.asked.includes("Talk when I speak"), JSON.stringify(first.asked));
    t.check("Cancel: the setting is off again, and the microphone wasn't asked for", first.on === false && !(await t.p(`const V = await import("/modules/puppet-art-theater/scripts/voice.js"); return V.voiceState().live`)));
    await t.p(`window.__confirms = []; window.__confirmAnswer = true; await game.settings.set(MOD, "voiceTalk", true); return true`); await t.sleep(800);
    t.check("Continue: it stays on, and the notice counts as seen", await t.p(`return game.settings.get(MOD, "voiceTalk") && game.settings.get(MOD, "voiceNoticeSeen")`));
    await t.p(`await game.settings.set(MOD, "voiceTalk", false); window.__confirms = []; await game.settings.set(MOD, "voiceTalk", true); return true`); await t.sleep(800);
    t.check("switching it on again later: no notice", (await t.p(`return window.__confirms.length`)) === 0);
    const words = await t.p(`return { body: game.i18n.localize("PAT.Voice.NoticeBody"), hint: game.i18n.localize("PAT.Settings.voiceTalk.Hint") }`);
    t.check("the notice and the setting's hint both say no audio is recorded or sent, only detection of talking", /No audio is recorded or sent/i.test(words.body) && /only (to )?detects? when you're talking/i.test(words.body) && /no audio is recorded or sent/i.test(words.hint) && /only detects when you're talking/i.test(words.hint), JSON.stringify(words).slice(0, 300));
  } finally { await t.p(`window.__confirmAnswer = true; await game.settings.set(MOD, "voiceTalk", false); return true`).catch(() => {}); }
});

test(["PAT-51f"], "Configure Settings: a live meter and the microphone's name under Microphone sensitivity; the mark follows the slider; off until Talk when I speak is saved; the GM sees Players only", async t => {
  const open = page => page.ev(`const SC = foundry.applications.settings.SettingsConfig ?? game.settings.sheet?.constructor; const app = new SC(); await app.render(true);
    await new Promise(r => setTimeout(r, 900)); window.__patSC = app; return true`);
  const close = page => page.ev(`await window.__patSC?.close(); return true`);
  const read = page => page.ev(`const b = document.querySelector(".pat-voice-test"); if ( !b ) return null;
    return { text: b.textContent.trim(), meter: !!b.querySelector(".pat-voice-meter .pat-voice-mark"), device: b.querySelector(".pat-voice-device")?.textContent ?? null, mark: b.querySelector(".pat-voice-mark")?.style.left ?? null }`);
  try {
    await t.p(`window.__confirmAnswer = true; await game.settings.set(MOD, "voiceNoticeSeen", true); await game.settings.set(MOD, "voiceTalk", false); return true`);
    await open(t.pl);
    const off = await read(t.pl);
    t.check("Talk when I speak off: it says to tick it and save (no meter, no microphone)", off && !off.meter && /Tick Talk when I speak/.test(off.text), JSON.stringify(off));
    await close(t.pl);
    await t.p(`await game.settings.set(MOD, "voiceTalk", true); return true`);
    await open(t.pl);
    t.check("on: the meter is there, with its threshold mark", (await read(t.pl))?.meter === true);
    t.check("…it opens the microphone while Settings is open (no puppet needed)", await t.waitFor(t.pl, `const V = await import("/modules/puppet-art-theater/scripts/voice.js"); return V.voiceState().live`, 6000));
    t.check("…and says which microphone it's monitoring", await t.waitFor(t.pl, `return /^Monitoring: ./.test(document.querySelector(".pat-voice-test .pat-voice-device")?.textContent ?? "")`, 3000), JSON.stringify(await read(t.pl)));
    const before = parseFloat((await read(t.pl)).mark);
    await t.p(`const r = document.querySelector('[name="puppet-art-theater.voiceSensitivity"] input[type=range]'); r.value = "100"; r.dispatchEvent(new Event("input", { bubbles: true })); return true`);
    const after = parseFloat((await read(t.pl)).mark);
    t.check("dragging the slider moves the mark before saving (100: further left)", after < before && after < 30, JSON.stringify([before, after]));
    await close(t.pl); await t.sleep(2200);
    t.check("closing Settings (no puppet of theirs on stage): the microphone closes", await t.waitFor(t.pl, `const V = await import("/modules/puppet-art-theater/scripts/voice.js"); return !V.voiceState().live`, 4000));
    await open(t.gm);
    t.check("the GM sees Players only", /Players only/.test((await read(t.gm))?.text ?? ""), JSON.stringify(await read(t.gm)));
    await close(t.gm);
  } finally { await t.p(`await game.settings.set(MOD, "voiceTalk", false); await game.settings.set(MOD, "voiceSensitivity", 50); return true`).catch(() => {}); }
});

test(["PAT-51f", "PAT-51c"], "mouse and voice together: the mouse comes first; when it leaves, the voice keeps the puppet talking", async t => {
  await t.set("activateOnFirst", false);
  try {
    const ids = await heroUp(t);
    await t.sleep(1500);
    await t.p(`window.__confirmAnswer = true; await game.settings.set(MOD, "voiceNoticeSeen", true); await game.settings.set(MOD, "voiceTalk", true); return true`);
    await t.waitFor(t.pl, `const V = await import("/modules/puppet-art-theater/scripts/voice.js"); return V.voiceState().live`, 6000);
    await t.p(`${V} V.pauseSampling(true); V.processLevel(-30, performance.now()); return true`);
    t.check("(talking by voice)", await t.waitFor(t.gm, `return SP.playerSpeakers().includes(${JSON.stringify(ids.hero)})`, 3000));
    await t.p(`SP.setPlayerTalk(${JSON.stringify(ids.hero)}); return true`); await t.sleep(300);
    await t.p(`SP.setPlayerTalk(null); return true`); await t.sleep(500);
    t.check("the mouse rests on the puppet and leaves again: the voice is still talking, so the puppet keeps talking", (await talkers(t)).includes(ids.hero), JSON.stringify(await talkers(t)));
    await t.p(`${V} V.processLevel(-70, performance.now() + 1000); return true`);
    t.check("the voice stops too: now it stops", await t.waitFor(t.gm, `return !SP.playerSpeakers().length`, 3000));
  } finally { await voiceOff(t); }
});

test(["PAT-51f"], "which puppet the voice drives: the player's assigned character if it's on stage, else the first of theirs (left to right)", async t => {
  await t.set("activateOnFirst", false);
  const before = await t.g(`return game.users.getName("Player 1").character?.id ?? null`);
  try {
    const ids = await t.g(`const hero = tokOf("Hero One"); if ( !hero ) return null;
      const p1 = game.users.getName("Player 1"); const old = game.actors.getName("Hb Kick"); if ( old ) await old.delete();
      const kick = await Actor.create({ name: "Hb Kick", type: "npc", img: "pat-test-art/tall.png", ownership: { default: 0, [p1.id]: 3 }, prototypeToken: { name: "Hb Kick" } });
      const k = await S.addPuppet(api.sourceFromActor(kick)); await S.movePuppet(k, 0, 0); await S.toggleEye(k);
      const h = await S.addPuppet(api.sourceFromToken(hero)); await S.movePuppet(h, 3, 0); await S.toggleEye(h); return { k, h, heroActor: hero.actor.id }`);
    if ( !ids ) { t.unsure("no Hero One token on the scene"); return; }
    await t.g(`await game.users.getName("Player 1").update({ character: null }); return true`); await t.sleep(500);
    t.check("no assigned character: the first of theirs, left to right (Hb Kick, spot 1)", (await t.p(`return SP.voicePuppetFor()`)) === ids.k);
    await t.g(`await game.users.getName("Player 1").update({ character: ${JSON.stringify(ids.heroActor)} }); return true`); await t.sleep(500);
    t.check("assigned Hero One: Hero One's puppet, though it's further right", (await t.p(`return SP.voicePuppetFor()`)) === ids.h);
    await t.g(`await S.toggleEye(${JSON.stringify(ids.h)}); return true`); await t.sleep(400);
    t.check("its eye closed (not enabled): back to the first enabled one", (await t.p(`return SP.voicePuppetFor()`)) === ids.k);
  } finally { await t.g(`await game.users.getName("Player 1").update({ character: ${JSON.stringify(before)} }); await game.actors.getName("Hb Kick")?.delete(); return true`); }
});

test(["PAT-51f"], "a brief blip doesn't close the microphone (the puppet gone for a moment); gone for good, it closes after the grace; a player who leaves stops talking", async t => {
  await t.set("activateOnFirst", false);
  try {
    const ids = await heroUp(t);
    await t.sleep(1500);
    await t.p(`window.__confirmAnswer = true; await game.settings.set(MOD, "voiceNoticeSeen", true); await game.settings.set(MOD, "voiceTalk", true); return true`);
    await t.waitFor(t.pl, `const V = await import("/modules/puppet-art-theater/scripts/voice.js"); return V.voiceState().live`, 6000);
    await t.g(`await S.toggleEye(${JSON.stringify(ids.hero)}); return true`); await t.sleep(500);
    await t.g(`await S.toggleEye(${JSON.stringify(ids.hero)}); return true`); await t.sleep(700);
    t.check("the puppet gone for half a second and back: the microphone stayed open", await t.p(`${V} return V.voiceState().live`));
    await t.g(`await S.toggleEye(${JSON.stringify(ids.hero)}); return true`);
    await t.sleep(700);
    t.check("gone for good: still open within the grace (1.5 s)…", await t.p(`${V} return V.voiceState().live`));
    t.check("…then it closes", await t.waitFor(t.pl, `const V = await import("/modules/puppet-art-theater/scripts/voice.js"); return !V.voiceState().live`, 3000));
    await t.g(`await S.toggleEye(${JSON.stringify(ids.hero)}); return true`); await t.sleep(800);
    // only Foundry's voice chat talks now: the fake microphone's beep would keep the player talking from their own (still connected) screen
    await t.p(`${V} V.pauseSampling(true); V.processLevel(-70, performance.now() + 1000); return true`); await t.sleep(300);
    const p1 = await t.g(`return game.users.getName("Player 1").id`);
    await t.g(`SP.voiceChatSpeaking(${JSON.stringify(p1)}, true); return true`);
    t.check("(talking in Foundry's voice chat)", (await talkers(t)).includes(ids.hero));
    await t.g(`Hooks.callAll("userConnected", game.users.get(${JSON.stringify(p1)}), false); return true`); await t.sleep(300);
    t.check("the player leaves the game: their puppet stops talking", !(await talkers(t)).length, JSON.stringify(await talkers(t)));
  } finally { await voiceOff(t); }
});
