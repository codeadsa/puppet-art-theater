// Request spotlight (PAT-65j), cameos and Show emotion (§8b: PAT-95 to 95f), the session mutes (PAT-65i).
import { test, suite } from "../lib/harness.mjs";
suite("i-requests");

const prect = (page, sel, i = 0) => page.ev(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})][${i}]; if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, right: b.right, bottom: b.bottom }`);
const MACRO = `await game.macros.find(m => m.flags?.["puppet-art-theater"]?.cameoMacro).execute(); return true`;
let lastEmotion = 0;                                   // players share one 10 s timer between every emotion action (PAT-95c)
async function coolDown(t) { const wait = 12500 - (Date.now() - lastEmotion); if ( wait > 0 ) await t.sleep(wait); lastEmotion = Date.now(); }
const cameos = page => page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.activeCameos()`);
async function lineupUp(t) {
  await t.g(`await S.addBackdrop("icons/svg/skull.svg", { show: true }); await S.showStage(); return true`);
  await t.waitFor(t.pl, `!document.querySelector(".pat-actor-lineup")?.hidden && document.querySelectorAll(".pat-al-token").length > 0`, 9000);
  await t.sleep(900);
}
const requestBtn = () => `.pat-actor-lineup .pat-al-token[data-tooltip="Hero One"] .pat-al-request`;
const pick = async (t, page, id) => { await page.ev(`document.querySelector('.pat-cameo-picker .pat-emo-item[data-emotion="${id}"]')?.click(); return true`); await t.sleep(1300); };
const pickPin = async (t, page, id) => { await page.ev(`document.querySelector('.pat-cameo-picker .pat-emo-mode[data-emotion="${id}"][data-mode="pin"]')?.click(); return true`); await t.sleep(1300); };   // acting: the name plays it once (PAT-41b); the pin button keeps it
const openPicker = async (t, page = t.pl) => { await page.ev(MACRO); await t.sleep(500); };

test(["PAT-65j"], "Request spotlight: button, GM popup, Accept (on stage, enabled, spotlit, backdrop kept), Reject, Mute 5 min", async t => {
  await lineupUp(t);
  const b = await prect(t.pl, requestBtn());
  t.check("Hero One's lineup token has a Request spotlight button (a lightbulb)", !!b && await t.p(`return !!document.querySelector('${requestBtn()} .fa-lightbulb')`));
  t.check("its tooltip says what it does", /spotlight/i.test(await t.p(`return document.querySelector('${requestBtn()}').dataset.tooltip`)));
  t.info("on top of the button: " + await t.p(`const e = document.elementFromPoint(${b.cx}, ${b.cy}); return e ? e.tagName + "." + e.className + " in " + (e.closest("[class]")?.className ?? "") : "nothing"`));
  await t.pl.click(b.cx, b.cy); await t.sleep(900);
  t.check("it greys out while waiting", await t.p(`return document.querySelector('${requestBtn()}').disabled`));
  await t.waitFor(t.gm, `!!document.querySelector(".pat-request")`, 6000);
  t.check("the GM gets a popup: 'Player 1 requests the spotlight for Hero One'", /Player 1.*spotlight.*Hero One/i.test(await t.g(`return document.querySelector(".pat-request-text")?.textContent ?? ""`)), await t.g(`return document.querySelector(".pat-request-text")?.textContent`));
  const geo = await t.g(`const card = document.querySelector(".pat-requests").getBoundingClientRect(); const row = document.querySelector(".pat-actor-lineup .pat-al-row").getBoundingClientRect();
    return { cardTop: card.top, rowBottom: row.bottom, z: Number(getComputedStyle(document.querySelector(".pat-requests")).zIndex), noteZ: Number(getComputedStyle(document.getElementById("notifications")).zIndex) || 0, buttons: [...document.querySelectorAll(".pat-request button")].map(b => b.textContent.trim()) }`);
  t.check("it sits just under the lineup row (never covers it) and above Foundry's notifications", geo.cardTop >= geo.rowBottom && geo.z > geo.noteZ, JSON.stringify(geo));
  t.check("with Accept · Reject · Mute 5 min", JSON.stringify(geo.buttons) === JSON.stringify(["Accept", "Reject", "Mute 5 min"]), geo.buttons.join(" | "));
  const acc = await prect(t.gm, '.pat-request button[data-r="accept"]');
  await t.gm.click(acc.cx, acc.cy); await t.sleep(2500);
  const s = await t.state(), hero = Object.values(s.puppets).find(p => p.autoLabel === "Hero One");
  t.check("Accept: the puppet is added, enabled and spotlit", !!hero && hero.eye === true && hero.spotlight === true);
  t.check("…the stage and its backdrop are left as they were (slideshow-friendly)", s.stage === "showing" && !!s.activeBackdrop);
  t.check("…the popup closes and the player hears about it", !(await t.g(`return !!document.querySelector(".pat-request")`)) && (await t.notes(t.pl)).some(n => /spotlight/i.test(n)));
  t.check("while their character is acting there's no Request spotlight button", !(await prect(t.pl, requestBtn())));
  await t.g(`await S.toggleEye(${JSON.stringify(hero.id)}); return true`);
  await t.sleep(1500);
  const b2 = await prect(t.pl, requestBtn());
  t.check("it comes back once the puppet is disabled", !!b2 && !(await t.p(`return document.querySelector('${requestBtn()}').disabled`)));
  await t.pl.click(b2.cx, b2.cy);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-request")`, 6000);
  const rej = await prect(t.gm, '.pat-request button[data-r="reject"]');
  await t.gm.click(rej.cx, rej.cy); await t.sleep(1500);
  t.check("Reject: told politely; the button works again; the puppet stays off", (await t.notes(t.pl)).some(n => /declined/i.test(n)) && !(await t.p(`return document.querySelector('${requestBtn()}').disabled`)) && !(await t.state()).puppets[hero.id].eye);
  const b3 = await prect(t.pl, requestBtn());
  await t.pl.click(b3.cx, b3.cy);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-request")`, 6000);
  const mute = await prect(t.gm, '.pat-request button[data-r="mute"]');
  await t.gm.click(mute.cx, mute.cy); await t.sleep(1500);
  t.check("Mute 5 min: the player's button is greyed out with a tooltip that says why", await t.p(`const b = document.querySelector('${requestBtn()}'); return b.disabled && /paused|minutes/i.test(b.dataset.tooltip)`));
  t.check("…and the GM's popup is gone", !(await t.g(`return !!document.querySelector(".pat-request")`)));
  await t.reload(t.gm, t.pl);                              // the 5-minute mute lives in memory: start the next test clean
});

test(["PAT-65j", "PAT-35g", "PAT-32c"], "accepting a request while puppets are hidden also shows the puppets", async t => {
  await lineupUp(t);
  await t.g(`await S.togglePuppetsHidden(true); return true`);
  await t.sleep(1200);
  const b = await prect(t.pl, requestBtn());
  t.check("their button is available while puppets are hidden (they aren't acting)", !!b);
  await t.pl.click(b.cx, b.cy);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-request")`, 6000);
  const acc = await prect(t.gm, '.pat-request button[data-r="accept"]');
  await t.gm.click(acc.cx, acc.cy); await t.sleep(2200);
  const s = await t.state();
  t.check("the puppets are shown again", s.puppetsHidden === false && Object.values(s.puppets).some(p => p.autoLabel === "Hero One" && p.eye));
});

test(["PAT-65j", "PAT-65i"], "Request spotlight is stopped by the world setting and by the Requests mute", async t => {
  await lineupUp(t);
  t.check("button is there to start with", !!(await prect(t.pl, requestBtn())));
  await t.g(`SP.setPlayerMute("requests", true); return true`);
  await t.sleep(1200);
  t.check("Requests mute: the button goes", !(await prect(t.pl, requestBtn())));
  await t.g(`SP.setPlayerMute("requests", false); return true`);
  await t.sleep(1000);
  await t.set("playersRequestStage", false);
  await t.sleep(1400);
  t.check("world setting off: no button at all", !(await prect(t.pl, requestBtn())));
});

test(["PAT-95d", "PAT-18", "PAT-17", "PAT-65j"], "token HUD: GM gets Add to stage + Show emotion; players get Request spotlight + Show emotion (never Add to stage)", async t => {
  const hud = (page, name) => page.ev(`const t = canvas.tokens.placeables.find(t => t.actor?.name === "${name}"); canvas.hud.token.bind(t); await new Promise(r => setTimeout(r, 700)); const h = document.getElementById("token-hud");
    const ic = s => h.querySelector(s + " i")?.className ?? null; const order = [...h.querySelectorAll(".col.right > *")].map(e => e.className.replace("control-icon", "").trim()).filter(c => /pat-/.test(c)); const out = { add: ic(".pat-add-to-stage"), cameo: ic(".pat-cameo"), request: ic(".pat-request-spot"), order }; canvas.hud.token.close(); return out`);
  const g = await hud(t.gm, "NPC A"), p = await hud(t.pl, "Hero One");
  t.check("GM: Add to stage is a masked person with a plus", /pat-icon-add/.test(g.add), g.add);
  t.check("GM: Show emotion is the theatre masks, after Add to stage", /fa-masks-theater/.test(g.cameo) && g.order.join() === "pat-add-to-stage,pat-cameo", g.order.join());
  t.check("GM: no Request spotlight", !g.request);
  t.check("Player: Request spotlight is a lightbulb, then Show emotion (masks)", /fa-lightbulb/.test(p.request) && /fa-masks-theater/.test(p.cameo) && p.order.join() === "pat-request-spot,pat-cameo", p.order.join());
  t.check("PAT-17: the player never gets Add to stage", !p.add);
  t.info("Axeom HUD and pf2e-hud buttons can't be tested here: those modules aren't installed in the test world.");
});

test(["PAT-95d", "PAT-95e", "PAT-95"], "the Show Emotion macro: made once, everyone can see it, masks icon; its list has no <clear> for a cameo", async t => {
  const m = await t.g(`const m = game.macros.find(m => m.flags?.["puppet-art-theater"]?.cameoMacro); return m ? { name: m.name, img: m.img, level: m.ownership.default, cmd: m.command } : null`);
  t.check("exists, named 'Show Emotion', icon is the masks", m?.name === "Show Emotion" && m.img === "modules/puppet-art-theater/art/show-emotion.svg", JSON.stringify(m));
  t.check("everyone can see it (so players can drag it to their hotbar)", m.level >= 2, String(m.level));
  t.check("it's made only once (a setting remembers)", await t.g(`return game.settings.get(MOD, "cameoMacroMade")`) === true && (await t.g(`return game.macros.filter(m => m.flags?.["puppet-art-theater"]?.cameoMacro).length`)) === 1);
  t.check("the player sees it too", await t.p(`return !!game.macros.find(m => m.flags?.["puppet-art-theater"]?.cameoMacro)`));
  await coolDown(t);
  await openPicker(t);
  t.check("a player with nothing selected gets their assigned character's picker", /Hero One/.test(await t.p(`return document.querySelector(".pat-cameo-picker .pat-cameo-head")?.textContent ?? ""`)));
  t.check("a cameo's list has no <clear>", await t.p(`return getComputedStyle(document.querySelector('.pat-cameo-picker .pat-emo-item[data-emotion=""]')).display === "none"`));
  await t.pl.key("Escape"); await t.sleep(400);
  t.check("A2: Esc closes the cameo list", await t.p(`return !document.querySelector(".pat-cameo-picker")`));
  t.check("A2: …and doesn't open Foundry's Game Menu", !(await t.p(`return [...foundry.applications.instances.values()].some(a => /Menu/.test(a.constructor.name) && a.rendered)`)));
  await t.p(`document.querySelector(".pat-cameo-picker")?.remove(); return true`);
});

test(["PAT-95", "PAT-95a", "PAT-95b", "PAT-95c", "PAT-95e"], "cameos: stage not showing → a cameo in spot 1, auto-accepted, nothing saved; 10 s shared timer", async t => {
  await coolDown(t);
  await openPicker(t);
  await pick(t, t.pl, "surprise");
  const c = await cameos(t.gm), cp = await cameos(t.pl);
  t.check("it plays on the GM's and the player's screens, in spot 1, with the character's name", c.length === 1 && c[0].spot === 0 && c[0].label === "Hero One" && cp.length === 1, JSON.stringify(c));
  t.check("auto-accepted: no popup for the GM and no notice for the player", !(await t.g(`return !!document.querySelector(".pat-request")`)) && !(await t.notes(t.pl)).some(n => /sent/i.test(n)));
  const s = await t.state();
  t.check("nothing was saved: no puppets, stage still Stopped", !Object.keys(s.puppets).length && s.stage === "stopped");
  t.check("it uses the character's portrait", (await t.snap()).puppets.some(p => p.cameo));
  await t.clearNotes(t.pl);
  await openPicker(t);
  await pick(t, t.pl, "happy");
  t.check("PAT-95c: asking again straight away is refused (10 s timer)", (await t.notes(t.pl)).some(n => /wait/i.test(n)) && (await cameos(t.gm)).every(x => x.emotion !== "happy"), (await t.notes(t.pl)).join(" | "));
  await t.sleep(4800);
  t.check("it goes by itself after a few seconds", (await cameos(t.gm)).length === 0 && (await cameos(t.pl)).length === 0);
});

test(["PAT-95a"], "Auto-accept off: the GM gets an approval popup (Accept / Reject / Mute 5 min) and the player is told it was sent", async t => {
  await t.set("cameoAutoAccept", false);
  await coolDown(t);
  await t.clearNotes(t.pl);
  await openPicker(t);
  await pick(t, t.pl, "love");
  t.check("the player sees 'Cameo sent to the GM'", (await t.notes(t.pl)).some(n => /sent/i.test(n)), (await t.notes(t.pl)).join(" | "));
  await t.waitFor(t.gm, `!!document.querySelector(".pat-request")`, 6000);
  t.info(`player notes: ${(await t.notes(t.pl)).join(" | ")}; GM notes: ${(await t.notes(t.gm)).join(" | ")}; setting autoAccept=${await t.g(`return game.settings.get(MOD, "cameoAutoAccept")`)}; gm cameos=${JSON.stringify(await cameos(t.gm))}`);
  t.check("the GM's popup: 'Player 1 wants Hero One to show Love'", /Player 1.*Hero One.*Love/i.test(await t.g(`return document.querySelector(".pat-request-text")?.textContent ?? ""`)), await t.g(`return document.querySelector(".pat-request-text")?.textContent`));
  t.check("…and nothing plays until it's accepted", (await cameos(t.gm)).length === 0);
  const acc = await prect(t.gm, '.pat-request button[data-r="accept"]');
  await t.gm.click(acc.cx, acc.cy); await t.sleep(1500);
  t.check("Accept: it plays", (await cameos(t.pl)).length === 1);
  await t.sleep(4800);
  await coolDown(t);
  await openPicker(t);
  await pick(t, t.pl, "sad");
  await t.waitFor(t.gm, `!!document.querySelector(".pat-request")`, 6000);
  const rej = await prect(t.gm, '.pat-request button[data-r="reject"]');
  await t.gm.click(rej.cx, rej.cy); await t.sleep(1200);
  t.check("Reject: nothing plays; the player is told", (await cameos(t.gm)).length === 0 && (await t.notes(t.pl)).some(n => /declined/i.test(n)));
});

test(["PAT-95", "PAT-95c", "PAT-65i"], "cameo limits: world settings, the Cameos mute and Mute 5 min", async t => {
  const hudHas = () => t.pl.ev(`const t = canvas.tokens.placeables.find(t => t.actor?.name === "Hero One"); canvas.hud.token.bind(t); await new Promise(r => setTimeout(r, 600)); const ok = !!document.querySelector("#token-hud .pat-cameo"); canvas.hud.token.close(); return ok`);
  t.check("Show emotion is offered to the player to start with", await hudHas());
  await t.set("playersCameo", false);
  await t.sleep(900);
  t.check("world setting 'Players can show cameos' off → not offered", !(await hudHas()));
  await t.set("playersCameo", true);
  await t.sleep(900);
  await t.g(`SP.setPlayerMute("cameos", true); return true`);
  await t.sleep(900);
  await coolDown(t);
  await t.clearNotes(t.pl);
  await openPicker(t);
  await pick(t, t.pl, "happy");
  t.check("the Cameos mute: nothing reaches the GM, the player is told requests are paused", (await cameos(t.gm)).length === 0 && !(await t.g(`return !!document.querySelector(".pat-request")`)) && (await t.notes(t.pl)).some(n => /paused/i.test(n)), (await t.notes(t.pl)).join(" | "));
  await t.g(`SP.setPlayerMute("cameos", false); return true`);
});

test(["PAT-95", "PAT-95e", "PAT-44b", "PAT-95c", "PAT-65i"], "§8b table: stage showing — not acting = steal the show; acting = real emotion change; the GM's is always a cameo", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.movePuppet(id, 5, 0); await S.setActiveBackdrop(S.DEFAULT_BACKDROP_ID); await S.showStage(); return id`);
  await t.sleep(2500);
  const heroState = () => t.g(`const p = St.getState().puppets["${hero}"]; return { eye: p.eye, emotion: p.emotion }`);
  // not acting (puppet off): steal the show = a cameo in its own spot; the stage is unchanged
  await coolDown(t);
  await openPicker(t);
  await pick(t, t.pl, "surprise");
  const c = await cameos(t.gm);
  t.check("stage showing, character NOT acting: Show emotion is a cameo ('steal the show'), in the character's own spot", c.length === 1 && c[0].spot === 5, JSON.stringify(c));
  t.check("…and it changed nothing on the stage", JSON.stringify(await heroState()) === JSON.stringify({ eye: false, emotion: "" }));
  await t.sleep(4800);
  await t.set("playersStealShow", false);
  await t.sleep(900);
  await t.clearNotes(t.pl);
  await t.p(MACRO);
  await t.sleep(500);
  t.check("'Players can steal the show' off: Show emotion isn't offered; they're pointed to Request spotlight", (await t.notes(t.pl)).some(n => /Request spotlight/i.test(n)) && !(await t.p(`return !!document.querySelector(".pat-cameo-picker")`)), (await t.notes(t.pl)).join(" | "));
  await t.set("playersStealShow", true);
  // acting: the emotion is set for good
  await t.g(`await S.toggleEye("${hero}"); return true`);
  await t.sleep(2200);
  await coolDown(t);
  await openPicker(t);
  t.check("acting: the list is the emoji menu (with <clear>)", await t.p(`return !!document.querySelector(".pat-cameo-picker.acting") && getComputedStyle(document.querySelector('.pat-cameo-picker .pat-emo-item[data-emotion=""]')).display !== "none"`));
  await pickPin(t, t.pl, "happy");
  t.check("acting: the emotion is set for good — no cameo, no popup", (await heroState()).emotion === "happy" && (await cameos(t.gm)).length === 0);
  await t.clearNotes(t.pl);
  await openPicker(t);
  await pick(t, t.pl, "sad");
  t.check("PAT-95c: the emoji button and Show emotion share one 10 s timer (a second change is refused)", (await heroState()).emotion === "happy" && (await t.notes(t.pl)).some(n => /wait/i.test(n)));
  await t.p(`document.querySelector(".pat-cameo-picker")?.remove(); return true`);
  await t.g(`SP.setPlayerMute("emotions", true); return true`);
  await t.sleep(900);
  t.check("the Emotions mute overrides acting: Show emotion isn't offered", await t.pl.ev(`const t = canvas.tokens.placeables.find(t => t.actor?.name === "Hero One"); canvas.hud.token.bind(t); await new Promise(r => setTimeout(r, 600)); const ok = !document.querySelector("#token-hud .pat-cameo"); canvas.hud.token.close(); return ok`));
  await t.g(`SP.setPlayerMute("emotions", false); return true`);
  // the GM's own is always a cameo, even on an acting character
  await t.g(`api.showEmotion(tokOf("Hero One")); return true`);
  await t.sleep(500);
  await t.g(`document.querySelector('.pat-cameo-picker .pat-emo-item[data-emotion="rage"]')?.click(); return true`);
  await t.sleep(1300);
  t.check("GM's Show emotion on an acting character is a cameo: it plays, then goes back to the Backstage emotion", (await cameos(t.pl)).some(x => x.emotion === "rage") && (await heroState()).emotion === "happy");
  await t.sleep(4800);
  t.check("…and when it's over nothing is left on the stage", (await cameos(t.pl)).length === 0);
  // hidden puppets count as "not showing"
  await t.g(`await S.togglePuppetsHidden(true); return true`);
  await t.sleep(2200);
  await coolDown(t);
  await openPicker(t);
  await pick(t, t.pl, "love");
  t.check("puppets hidden: a player's Show emotion is a cameo, and Hero's emotion is untouched", (await cameos(t.gm)).length === 1 && (await heroState()).emotion === "happy");
});

test(["PAT-95f"], "faces are found ahead for player-owned characters' portraits, and again when the portrait changes", async t => {
  const FD = `const FD = await import("/modules/puppet-art-theater/scripts/face-data.js");`;
  const first = "pat-test-art/bd-wide.png", second = "pat-test-art/bd-tall.png";
  await t.forget(first, second);                                       // (results are remembered between runs)
  t.check("neither picture has been checked yet", !(await t.g(`${FD} return FD.isChecked(${JSON.stringify(first)}) || FD.isChecked(${JSON.stringify(second)})`)));
  const id = await t.g(`const p1 = game.users.getName("Player 1"); const a = await Actor.create({ name: "PAT ahead", type: "character", img: ${JSON.stringify(first)}, ownership: { default: 0, [p1.id]: 3 } }); return a.id`);
  try {
    const ok = await t.waitFor(t.gm, `${FD} return FD.isChecked(${JSON.stringify(first)})`, 45000);
    t.check("a new player-owned character's portrait is checked in the background (not staged)", !!ok);
    await t.g(`await game.actors.get(${JSON.stringify(id)}).update({ img: ${JSON.stringify(second)} }); return true`);
    const ok2 = await t.waitFor(t.gm, `${FD} return FD.isChecked(${JSON.stringify(second)})`, 45000);
    t.check("changing the portrait checks the new one too", !!ok2);
  } finally { await t.g(`await game.actors.get(${JSON.stringify(id)})?.delete(); return true`).catch(() => {}); }
});

test(["PAT-41c", "PAT-95", "PAT-95e"], "a disabled emotion icon blocks cameos: the GM's and a player's (steal the show, stage showing or not) never play, and each gets the warning", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.movePuppet(id, 5, 0); await S.setActiveBackdrop(S.DEFAULT_BACKDROP_ID); await S.setPuppet(id, { emotion: "happy" }); await S.toggleEmotion(id); await S.showStage(); return id`);
  await t.sleep(2500);
  const off = () => t.g(`return !!St.getState().puppets["${hero}"].emotionOff`);
  t.check("Hero's emotion icon is off", await off());
  await t.g(`window.__warn = 0; const o = ui.notifications.warn.bind(ui.notifications); ui.notifications.warn = (...a) => { window.__warn++; return o(...a); }; return true`);
  await t.p(`window.__warn = 0; const o = ui.notifications.warn.bind(ui.notifications); ui.notifications.warn = (...a) => { window.__warn++; return o(...a); }; return true`);
  // the GM's cameo on that puppet
  await t.g(`api.showEmotion(tokOf("Hero One")); return true`);
  await t.sleep(500);
  await t.g(`document.querySelector('.pat-cameo-picker .pat-emo-item[data-emotion="rage"]')?.click(); return true`);
  await t.sleep(1300);
  t.check("the GM's cameo does not play, on either screen", (await cameos(t.gm)).length === 0 && (await cameos(t.pl)).length === 0);
  t.check("…and the GM gets the warning", (await t.g(`return window.__warn`)) >= 1);
  // a player's: the puppet is in the roster but its eye is closed (stage showing, not acting) -> would be steal the show
  await coolDown(t);
  await openPicker(t);
  await pick(t, t.pl, "surprise");
  t.check("a player's steal-the-show cameo does not play", (await cameos(t.gm)).length === 0 && (await cameos(t.pl)).length === 0);
  t.check("…the player gets the warning, and nothing reached the GM (no popup)", (await t.p(`return window.__warn`)) >= 1 && !(await t.g(`return !!document.querySelector(".pat-request")`)));
  // stage not showing: it would have been a cameo
  await t.g(`await S.hideStage(); return true`);
  await t.sleep(1500);
  await coolDown(t);
  await openPicker(t);
  await pick(t, t.pl, "love");
  t.check("stage not showing: still no cameo, because the puppet's emotions are off", (await cameos(t.gm)).length === 0 && (await cameos(t.pl)).length === 0);
  // turning the icon on again lets it through
  await t.g(`await S.toggleEmotion("${hero}"); return true`);
  await t.sleep(900);
  await coolDown(t);
  await openPicker(t);
  await pick(t, t.pl, "love");
  t.check("with the icon on again the player's cameo plays", (await cameos(t.gm)).length === 1);
});

test(["PAT-41c", "PAT-95e", "PAT-44b"], "a player acting on a puppet whose emotion icon is off: the choice is saved at most, nothing shows, and the player is warned; another character is unaffected", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.movePuppet(id, 5, 0); await S.setActiveBackdrop(S.DEFAULT_BACKDROP_ID); await S.toggleEye(id); await S.setPuppet(id, { emotion: "happy" }); await S.toggleEmotion(id); await S.showStage(); return id`);
  await t.sleep(2500);
  await t.p(`window.__warn = 0; const o = ui.notifications.warn.bind(ui.notifications); ui.notifications.warn = (...a) => { window.__warn++; return o(...a); }; return true`);
  const hs = () => t.g(`const p = St.getState().puppets["${hero}"]; return { emotion: p.emotion, off: !!p.emotionOff }`);
  await coolDown(t);
  await openPicker(t);
  await pickPin(t, t.pl, "sad");
  const s = await hs();
  t.check("acting on a disabled icon: the choice is saved (staging) but the icon stays off", s.emotion === "sad" && s.off, JSON.stringify(s));
  t.check("…nothing shows on the stage", me2(await t.snap()).playing === "");
  t.check("…and the player is warned", (await t.p(`return window.__warn`)) >= 1);
  await t.g(`await S.toggleEmotion("${hero}"); return true`);
  await t.sleep(1800);
  t.check("turning the icon on shows what was saved", me2(await t.snap()).playing === "sad");
  // another character (no puppet in the roster) is not affected by someone else's disabled icon
  await t.g(`await S.toggleEmotion("${hero}"); await S.removePuppet("${hero}"); return true`);
  await t.sleep(1500);
  await coolDown(t);
  await openPicker(t);
  await pick(t, t.pl, "love");
  t.check("a character with no puppet still gets its cameo", (await cameos(t.gm)).length === 1);
  function me2(snap) { return snap.puppets.find(p => p.id === hero) ?? { playing: "" }; }
});

test(["PAT-65j", "PAT-70"], "players' Request spotlight in the token controls (the theatre masks): selected token first, else a pick list of their characters; a character with no token is added from its portrait; tells why when it can't ask; hidden when requests are off", async t => {
  const until = async (read, ok, ms = 8000, step = 300) => { const end = Date.now() + ms; let v = await read(); while ( !ok(v) && (Date.now() < end) ) { await t.sleep(step); v = await read(); } return v; };
  const RQ = `const RQ = await import("/modules/puppet-art-theater/scripts/stage-requests.js");`;
  await t.set("activateOnFirst", false);
  // a second character for Player 1 with no token on this scene; nobody assigned
  const side = await t.g(`const p1 = game.users.getName("Player 1"); window.__p1char = p1.character?.id ?? null; await p1.update({ character: null });
    const a = await Actor.create({ name: "Side Kick", type: "character", img: "icons/svg/mystery-man.svg", ownership: { default: 0, [p1.id]: 3 } }); return a.id`);
  await t.sleep(1200);
  const tool = await t.p(`ui.controls.render?.(); await new Promise(r => setTimeout(r, 400)); const x = ui.controls.controls?.tokens?.tools?.["puppet-art-theater-backstage"]; return x ? { visible: x.visible, title: game.i18n.localize(x.title), icon: x.icon } : null`);
  t.check("the player's token controls have the theatre masks, named 'Request spotlight'", tool && tool.visible && tool.title === "Request spotlight" && /masks-theater/.test(tool.icon), JSON.stringify(tool));
  // 1) a selected token they own: that one
  await t.p(`canvas.tokens.releaseAll(); canvas.scene.tokens.find(d => d.actor?.name === "Hero One")?.object?.control({ releaseOthers: true }); return true`); await t.sleep(400);
  t.check("with Hero One's token selected it asks for Hero One", (await t.p(`${RQ} return await RQ.requestFromControls()`)) === "sent");
  const c1 = await until(() => t.g(`return document.querySelector(".pat-request-text")?.textContent ?? ""`), v => /Hero One/.test(v));
  t.check("…the GM's card: 'Player 1 requests the spotlight for Hero One'", /Player 1.*Hero One/.test(c1), c1);
  await t.g(`document.querySelector('.pat-request button[data-r="reject"]')?.click(); return true`); await t.sleep(1500);
  // 2) nothing selected, no assigned character, two characters: a short list; pick Side Kick (no token on the scene)
  await t.p(`canvas.tokens.releaseAll(); window.__rq = (async () => { const RQ = await import("/modules/puppet-art-theater/scripts/stage-requests.js"); return RQ.requestFromControls(); })(); return true`);
  const btns = await until(() => t.p(`return [...document.querySelectorAll(".application.dialog button[data-action]")].map(b => b.textContent.trim())`), v => v.length >= 2);
  t.check("nothing selected, no assigned character: a short list of their characters to pick from", btns.includes("Hero One") && btns.includes("Side Kick"), JSON.stringify(btns));
  await t.p(`document.querySelector('.application.dialog button[data-action="${side}"]')?.click(); return true`);
  t.check("picking Side Kick sends the request", (await t.p(`return await window.__rq`)) === "sent");
  const c2 = await until(() => t.g(`return document.querySelector(".pat-request-text")?.textContent ?? ""`), v => /Side Kick/.test(v));
  t.check("…the GM's card names Side Kick", /Player 1.*Side Kick/.test(c2), c2);
  await t.g(`await S.showStage(); document.querySelector('.pat-request button[data-r="accept"]')?.click(); return true`);
  const sk = await until(async () => Object.values((await t.state()).puppets).find(p => p.autoLabel === "Side Kick" || p.label === "Side Kick"), v => !!v && v.eye && v.spotlight);
  t.check("Accept: Side Kick (no token on the scene) is added from the actor's portrait, turned on and spotlit", !!sk && sk.eye && sk.spotlight && !sk.tokenUuid && /Actor\./.test(sk.actorUuid ?? ""), JSON.stringify(sk ?? null));
  // 3) already acting: told why, nothing sent (assigned character Side Kick, nothing selected)
  await t.g(`await game.users.getName("Player 1").update({ character: ${JSON.stringify(side)} }); return true`); await t.sleep(1000);
  await t.clearNotes(t.pl);
  t.check("asking again while Side Kick is acting: nothing is sent…", (await t.p(`canvas.tokens.releaseAll(); ${RQ} return await RQ.requestFromControls()`)) === "acting");
  t.check("…and the player is told it's already on stage", (await t.notes(t.pl)).some(n => /already on stage/i.test(n)), JSON.stringify(await t.notes(t.pl)));
  // 4) requests off: the button goes
  await t.set("playersRequestStage", false); await t.sleep(1200);
  t.check("with 'Players can request to be on stage' off, the player's button is gone", !(await t.p(`return !!ui.controls.controls?.tokens?.tools?.["puppet-art-theater-backstage"]?.visible`)));
  await t.set("playersRequestStage", true);
  await t.g(`await game.actors.get(${JSON.stringify(side)})?.delete(); await game.users.getName("Player 1").update({ character: window.__p1char }); return true`);
});
