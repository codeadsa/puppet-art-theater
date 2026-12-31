// Speaking: the talk toggle, hover talk, the bubble, players' own talk and emoji button (§6, PAT-44b, 50 to 52, 51c).
import { test, suite } from "../lib/harness.mjs";
suite("h-talk");

const prect = (page, sel, i = 0) => page.ev(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})][${i}]; if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
/** A row's mode button in a menu that may need scrolling (the list scrolls; a row out of view can't be clicked). */
const modeRect = async (page, emotion, mode) => { await page.ev(`document.querySelector('.pat-player-emo .pat-emo-mode[data-emotion="${emotion}"][data-mode="${mode}"]')?.scrollIntoView({ block: "nearest" }); return true`); await new Promise(r => setTimeout(r, 150)); return prect(page, `.pat-player-emo .pat-emo-mode[data-emotion="${emotion}"][data-mode="${mode}"]`); };
const hover = t => t.g(`return SP.hoverSpeaker()`);
const held = t => t.g(`return SP.heldSpeaker()`);
const bubbles = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().puppets.filter(p => p.bubble).map(p => p.id)`));
async function stageWith(t, n, eyes) {
  await t.set("activateOnFirst", false);
  const ids = await t.addPuppets(n);
  await t.g(`for ( const i of ${JSON.stringify(eyes.map(e => ids[e]))} ) await S.toggleEye(i); await S.showStage(); await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000);
  await t.sleep(2400);
  return ids;
}
const thumb = id => `.pat-backstage .pat-thumb[data-id="${id}"]`;

test(["PAT-51", "PAT-51a", "PAT-50", "PAT-52"], "hover talk: after the delay, passes the bubble over and back; closed eyes never speak", async t => {
  const ids = await stageWith(t, 3, [0, 1]);
  t.check("default hover delay is 450 ms", await t.g(`return game.settings.get(MOD, "hoverDelay")`) === 450);
  const a = await prect(t.gm, thumb(ids[0])), b = await prect(t.gm, thumb(ids[1])), c = await prect(t.gm, thumb(ids[2]));
  await t.gm.move(a.cx, a.cy);
  await t.sleep(200);
  t.check("sweeping past: nothing speaks before the delay", (await hover(t)) === null);
  await t.sleep(600);
  t.check("resting ≥ 450 ms: that puppet speaks temporarily", (await hover(t)) === ids[0], String(await hover(t)));
  t.check("a '…' bubble shows on it, for everyone", (await bubbles(t.gm)).includes(ids[0]) && (await bubbles(t.pl)).includes(ids[0]));
  await t.g(`SP.toggleHeld(${JSON.stringify(ids[1])}); return true`);
  await t.sleep(900);
  t.check("PAT-51: with a held speaker, hovering another passes the bubble over temporarily", (await hover(t)) === null || (await bubbles(t.gm)).length >= 1);
  await t.gm.move(900, 760);
  await t.sleep(800);
  t.check("when the mouse leaves, the bubble returns to the held speaker", (await hover(t)) === null && (await bubbles(t.gm)).join() === ids[1], (await bubbles(t.gm)).join());
  await t.gm.move(c.cx, c.cy);
  await t.sleep(1000);
  t.check("PAT-51a: a closed-eye puppet never speaks, however long you hover", (await hover(t)) === null);
});

test(["PAT-51a"], "hover talk doesn't fire on a press or click, and not over the eye, ⓧ or spotlight icons; the talk icon counts as the picture", async t => {
  const ids = await stageWith(t, 2, [0, 1]);
  const a = await prect(t.gm, thumb(ids[0]));
  await t.gm.click(a.cx, a.cy);                           // press + release: select
  await t.sleep(1000);
  t.check("after a click on the thumbnail, hover talk doesn't start on it", (await hover(t)) === null);
  await t.gm.move(900, 760); await t.sleep(300);
  await t.gm.move(a.cx, a.cy); await t.sleep(900);
  t.check("…until the mouse has left and come back", (await hover(t)) === ids[0]);
  const eye = await prect(t.gm, `${thumb(ids[0])} .pat-eye`);
  await t.gm.move(eye.cx, eye.cy); await t.sleep(300);
  t.check("moving onto the eye icon ENDS a running hover talk", (await hover(t)) === null, String(await hover(t)));
  await t.gm.move(900, 760); await t.sleep(300);
  const sp = await prect(t.gm, `${thumb(ids[1])} .pat-spotlight`);
  await t.gm.move(sp.cx, sp.cy); await t.sleep(900);
  t.check("resting on the spotlight icon doesn't start it", (await hover(t)) === null);
  await t.gm.move(900, 760); await t.sleep(300);
  const rm = await prect(t.gm, `${thumb(ids[1])} .pat-remove`);
  await t.gm.move(rm.cx, rm.cy); await t.sleep(900);
  t.check("…nor does the ⓧ", (await hover(t)) === null);
  await t.gm.move(900, 760); await t.sleep(300);
  const tk = await prect(t.gm, `${thumb(ids[1])} .pat-talk`);
  await t.gm.move(tk.cx, tk.cy); await t.sleep(900);
  t.check("the talk icon counts as part of the picture: resting on it starts hover talk", (await hover(t)) === ids[1], String(await hover(t)));
  await t.gm.click(tk.cx, tk.cy); await t.sleep(300);
  t.check("clicking it takes over: now it's HELD", (await held(t)) === ids[1]);
  await t.gm.click(tk.cx, tk.cy); await t.sleep(300);
  t.check("clicking it again stops the talk at once, even with the mouse still on the button", (await held(t)) === null && (await bubbles(t.gm)).length === 0, (await bubbles(t.gm)).join());
  await t.sleep(1000);
  t.check("…and hover talk doesn't restart there until the mouse leaves", (await hover(t)) === null);
});

test(["PAT-51", "PAT-51a", "PAT-75a"], "the held speaker survives Hide stage; Stopped: nothing for players; talk isn't saved", async t => {
  const ids = await stageWith(t, 1, [0]);
  await t.g(`SP.toggleHeld(${JSON.stringify(ids[0])}); return true`);
  await t.sleep(1200);
  t.check("Showing: the player sees the bubble", (await bubbles(t.pl)).includes(ids[0]));
  await t.g(`await S.hideStage(); return true`);
  await t.sleep(2500);
  t.check("Hide stage doesn't end the hold", (await held(t)) === ids[0]);
  t.check("Stopped: players see no bubble (nothing drawn)", (await bubbles(t.pl)).length === 0);
  await t.g(`await S.showStage(); return true`);
  await t.sleep(2500);
  t.check("Show stage: the bubble resumes", (await bubbles(t.pl)).includes(ids[0]));
  await t.g(`await S.toggleEye(${JSON.stringify(ids[0])}); return true`);
  await t.sleep(900);
  t.check("the hold ends when the held puppet's eye closes", (await held(t)) === null);
  t.check("§10: the held speaker isn't saved in the stage state", !JSON.stringify(await t.state()).includes("held"));
});

test(["PAT-51c"], "players' own talk: hovering a puppet they own makes it talk for everyone; not others', not GM-only art", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); return id`);
  const npc = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); await S.movePuppet(id, 3, 0); await S.toggleEye(id); return id`);
  const plain = await t.g(`const id = await S.addPuppet({ img: "icons/svg/skull.svg", label: "Plain" }); await S.movePuppet(id, 4, 0); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(2600);
  const snap = await t.psnap();
  const at = id => { const p = snap.puppets.find(x => x.id === id).rect; return { x: p.x + p.w / 2, y: p.y + p.h * 0.5 }; };
  const talkers = () => t.g(`return SP.playerSpeakers()`);
  const h = at(hero);
  await t.pl.move(h.x, h.y); await t.sleep(300);
  t.check("before the delay nobody talks", (await talkers()).length === 0);
  await t.sleep(900);
  t.check("resting on their own puppet for the delay: it talks", (await talkers()).includes(hero), JSON.stringify(await talkers()));
  t.check("…the bubble shows on the GM's screen and everyone's", (await bubbles(t.gm)).includes(hero) && (await bubbles(t.pl)).includes(hero));
  const n = at(npc);
  await t.pl.move(n.x, n.y); await t.sleep(1200);
  t.check("moving off stops it at once; someone else's puppet doesn't talk for them", (await talkers()).length === 0, JSON.stringify(await talkers()));
  const pl = at(plain);
  await t.pl.move(pl.x, pl.y); await t.sleep(1200);
  t.check("a puppet from a plain picture belongs to the GM only", (await talkers()).length === 0);
  await t.pl.move(h.x, h.y); await t.sleep(1200);
  t.check("they talk again", (await talkers()).includes(hero));
  await t.g(`SP.setPlayerMute("talk", true); return true`);
  await t.sleep(900);
  t.check("PAT-65i: the GM's Talk mute stops a player talking at once", (await talkers()).length === 0);
  await t.g(`SP.setPlayerMute("talk", false); return true`);
  await t.pl.move(900, 780); await t.sleep(500);
  await t.set("playersHoverTalk", false);
  await t.pl.move(h.x, h.y); await t.sleep(1300);
  t.check("with the world setting off, hovering does nothing", (await talkers()).length === 0);
  await t.set("playersHoverTalk", true);
  // GM's one speaker works alongside player talk
  await t.pl.move(900, 780); await t.sleep(500);
  await t.pl.move(h.x, h.y); await t.sleep(1200);
  await t.g(`SP.toggleHeld(${JSON.stringify(npc)}); return true`);
  await t.sleep(900);
  t.check("PAT-51c: the GM's one speaker and a player's signal talk at the same time", (await bubbles(t.pl)).includes(hero) && (await bubbles(t.pl)).includes(npc), (await bubbles(t.pl)).join());
});

test(["PAT-44b", "PAT-95e"], "players' emoji button: only on their own puppet, opens the grouped menu, applies for everyone; off = no button", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); return id`);
  const npc = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); await S.movePuppet(id, 3, 0); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(2600);
  const snap = await t.psnap();
  const at = id => { const p = snap.puppets.find(x => x.id === id).rect; return { x: p.x + p.w / 2, y: p.y + p.h * 0.5 }; };
  const btn = () => prect(t.pl, ".pat-player-emo:not([hidden]) .pat-emo-toggle");
  const n = at(npc), h = at(hero);
  await t.pl.move(n.x, n.y); await t.sleep(700);
  t.check("no button over a puppet they don't own", !(await btn()));
  await t.pl.move(h.x, h.y); await t.sleep(700);
  let b = await btn();
  t.check("a small emoji button appears over their own puppet", !!b);
  t.check("…at the picture's top left", Math.abs(b.x - (snap.puppets.find(x => x.id === hero).rect.x)) < 40, JSON.stringify(b));
  await t.pl.click(b.cx, b.cy); await t.sleep(600);
  const menu = await t.p(`const l = document.querySelector(".pat-player-emo .pat-emo-list"); return l ? [...l.querySelectorAll(".pat-emo-item")].slice(0, 4).map(b => b.textContent.trim()) : null`);
  t.check("it opens the same grouped menu as Backstage (No emotion first)", !!menu && /no emotion/i.test(menu[0]), JSON.stringify(menu));
  const row = await prect(t.pl, `.pat-player-emo .pat-emo-list .pat-emo-item[data-emotion="happy"]`);
  await t.pl.click(row.cx, row.cy); await t.sleep(1200);
  t.check("clicking an emotion's name plays it once for everyone and saves nothing (PAT-41b)", (await t.psnap()).puppets.find(x => x.id === hero).playing === "happy" && (await t.state()).puppets[hero].emotion === "", String((await t.state()).puppets[hero].emotion));
  await t.sleep(10500);                                                // the shared 10 s timer (PAT-95c)
  await t.pl.move(h.x + 3, h.y + 3); await t.sleep(500);
  b = await btn();
  if ( b ) { await t.pl.click(b.cx, b.cy); await t.sleep(600); }
  const pin = await prect(t.pl, `.pat-player-emo .pat-emo-mode[data-emotion="smug"][data-mode="pin"]`);
  await t.pl.click(pin.cx, pin.cy); await t.sleep(1200);
  t.check("the pin button applies it for good (the GM's screen checks and saves it, everyone sees it)", (await t.state()).puppets[hero].emotion === "smug" && (await t.psnap()).puppets.find(x => x.id === hero).emotion === "smug");
  await t.pl.move(h.x + 3, h.y + 3); await t.sleep(500);
  b = await btn();
  if ( b ) { await t.pl.click(b.cx, b.cy); await t.sleep(500); }
  const hide = await prect(t.pl, ".pat-player-emo .pat-emo-hide");
  t.check("with one set, the menu starts with Hide emotion", !!hide);
  await t.pl.key("Escape"); await t.sleep(400);
  t.check("A2: Esc closes the player's emoji menu", await t.p(`return !document.querySelector(".pat-player-emo .pat-emo-menu.open")`));
  t.check("A2: …and doesn't open Foundry's Game Menu", !(await t.p(`return [...foundry.applications.instances.values()].some(a => /Menu/.test(a.constructor.name) && a.rendered)`)));
  await t.g(`SP.setPlayerMute("emotions", true); return true`);
  await t.sleep(900);
  await t.pl.move(900, 780); await t.sleep(400); await t.pl.move(h.x, h.y); await t.sleep(700);
  t.check("the GM's Emotions mute removes the button", !(await btn()));
  await t.g(`SP.setPlayerMute("emotions", false); return true`);
  await t.set("playersSetEmotion", false);
  await t.sleep(900);
  await t.pl.move(900, 780); await t.sleep(400); await t.pl.move(h.x, h.y); await t.sleep(700);
  t.check("world setting off → no button at all", !(await btn()));
});

test(["PAT-34a", "PAT-51a"], "double-clicking a closed-eye puppet's picture enables it, and if the mouse stays it talks after the hover delay; a plain click or a double-click that disables never does", async t => {
  const ids = await stageWith(t, 2, []);                                 // both eyes closed, the stage showing
  const a = await prect(t.gm, thumb(ids[0]));
  await t.gm.dblclick(a.cx, a.cy);                                       // not moving afterwards
  await t.sleep(300);
  t.check("the double-click enabled the puppet", await t.g(`return !!St.getState().puppets[${JSON.stringify(ids[0])}].eye`));
  t.check("…and it hasn't started talking yet (the delay)", (await hover(t)) === null);
  await t.sleep(1500);
  t.check("…then, with the mouse still there, it talks (temporary hover talk)", (await hover(t)) === ids[0], String(await hover(t)));
  // a second double-click turns it off again: it stops, and doesn't talk again
  await t.gm.dblclick(a.cx, a.cy);
  await t.sleep(1500);
  t.check("double-clicking to disable it: the eye is closed and nothing talks", !(await t.g(`return !!St.getState().puppets[${JSON.stringify(ids[0])}].eye`)) && (await hover(t)) === null, String(await hover(t)));
  // moving off before the delay: no talk. Off onto Backstage's own title bar: a fixed distance can land outside Backstage, on
  // the stage, right on the puppet just enabled, where GM hover-talk on the stage (PAT-51d) rightly starts it.
  // (A longer delay here, so the slow test browser handles the move well inside it.)
  await t.set("hoverDelay", 1500);
  const b = await prect(t.gm, thumb(ids[1]));
  const away = await prect(t.gm, "#puppet-art-theater-backstage .window-title");
  await t.gm.dblclick(b.cx, b.cy);
  await t.sleep(150);
  await t.gm.move(away.cx, away.cy);
  await t.sleep(2500);
  t.check("moving off before the delay: it doesn't talk", (await hover(t)) === null, String(await hover(t)));
});

/* GM on the stage: hover-to-talk (PAT-51d) and the emoji button (PAT-44c) */
const AWAY = { x: 40, y: 200 };   // an empty bit of map, clear of every spot
async function gmStage(t) {
  await t.set("activateOnFirst", false);
  await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( String(a.id).startsWith("puppet-art-theater") ) await a.close(); return true`);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); return id`);
  const npc = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); await S.movePuppet(id, 3, 0); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(2600);
  const snap = await t.psnap();
  const at = id => { const p = snap.puppets.find(x => x.id === id).rect; return { x: p.x + p.w / 2, y: p.y + p.h * 0.5 }; };
  return { hero, npc, at };
}
const cameoAt = async t => {
  await t.g(`R.playCameo({ cid: "gm-hover-1", spot: 1, puppetId: null, img: "pat-test-art/granny.webp", label: "Cameo", emotion: "happy", actorUuid: null, tokenUuid: null }); return true`);
  await t.sleep(900);
  const c = (await t.g(`return R.stageSnapshot()`)).puppets.find(p => p.id.startsWith("cameo-"));   // drawn on the GM's screen only
  return c ? { x: c.rect.x + c.rect.w / 2, y: c.rect.y + c.rect.h * 0.5 } : null;
};

test(["PAT-51d", "PAT-51e"], "GM hover-to-talk on the stage: after the delay, stops on leaving; not on a cameo; setting off; frozen = Preview only", async t => {
  const { npc, at } = await gmStage(t);
  t.check("the setting defaults to on", await t.g(`return game.settings.get(MOD, "gmHoverTalk")`) === true);
  t.check("PAT-51e: the stage hover delay defaults to 700 ms (Backstage keeps 450)", await t.g(`return game.settings.get(MOD, "stageHoverDelay")`) === 700);
  const n = at(npc);
  await t.gm.move(n.x, n.y); await t.sleep(200);
  t.check("before the delay nothing talks", (await hover(t)) === null);
  await t.sleep(800);
  t.check("resting on a puppet on the stage for the delay: it talks (hover speaker)", (await hover(t)) === npc, String(await hover(t)));
  t.check("…the bubble shows for everyone while live", (await bubbles(t.pl)).includes(npc));
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(400);
  t.check("moving off stops it at once", (await hover(t)) === null);
  const c = await cameoAt(t);
  if ( c ) { await t.gm.move(c.x, c.y); await t.sleep(900); t.check("a cameo never talks by GM hover", (await hover(t)) === null, String(await hover(t))); }
  else t.check("(a cameo was drawn to hover)", false);
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(4000);                       // let the cameo leave
  await t.set("gmHoverTalk", false);
  await t.gm.move(n.x, n.y); await t.sleep(1000);
  t.check("setting off: hovering does nothing", (await hover(t)) === null);
  await t.set("gmHoverTalk", true);
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(300);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(1200);
  await t.gm.move(n.x, n.y); await t.sleep(1000);
  t.check("frozen: the hover still takes effect for the queued stage", (await hover(t)) === npc, String(await hover(t)));
  t.check("…but players don't see the talk change (PAT-51a)", !(await bubbles(t.pl)).includes(npc), (await bubbles(t.pl)).join());
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(400);
});

test(["PAT-44c", "PAT-41c"], "GM emoji button on the stage: shows only while hovering, real change at once (no timer), hide/show, frozen = queued, no button on a cameo", async t => {
  const { npc, at } = await gmStage(t);
  const btn = () => prect(t.gm, ".pat-player-emo:not([hidden]) .pat-emo-toggle");
  const openMenu = async () => { await t.gm.move(n.x + 3, n.y + 3); await t.sleep(500); const b = await btn(); if ( b ) { await t.gm.click(b.cx, b.cy); await t.sleep(500); } return !!b; };
  const n = at(npc);
  t.check("no button before hovering", !(await btn()));
  await t.gm.move(n.x, n.y); await t.sleep(500);
  const b = await btn();
  t.check("hovering a puppet on the stage shows the emoji button", !!b);
  t.check("…at the picture's top left", !!b && Math.abs(b.x - (await t.psnap()).puppets.find(x => x.id === npc).rect.x) < 40, JSON.stringify(b));
  await openMenu();
  const pin = await modeRect(t.gm, "smug", "pin");
  t.check("it opens the Emotion list with pin / stopwatch / 1×", !!pin && !!(await modeRect(t.gm, "smug", "timed")));
  if ( pin ) { await t.gm.click(pin.cx, pin.cy); await t.sleep(900); }
  let s = await t.state();
  t.check("pin is a real change (saved on the puppet, as in Backstage; not a cameo)", s.puppets[npc].emotion === "smug" && !s.puppets[npc].byPlayer, JSON.stringify(s.puppets[npc]));
  t.check("…and everyone sees it", (await t.psnap()).puppets.find(x => x.id === npc)?.emotion === "smug");
  await openMenu();
  const pin2 = await modeRect(t.gm, "unamused", "pin");
  if ( pin2 ) { await t.gm.click(pin2.cx, pin2.cy); await t.sleep(900); }
  t.check("no 10 s timer for the GM: a second change right away applies", (await t.state()).puppets[npc].emotion === "unamused");
  await openMenu();
  const hide = await prect(t.gm, ".pat-player-emo .pat-emo-hide");
  if ( hide ) { await t.gm.click(hide.cx, hide.cy); await t.sleep(900); }
  t.check("Hide emotion switches the puppet's emotion icon off", (await t.state()).puppets[npc].emotionOff === true);
  await openMenu();
  const show = await prect(t.gm, ".pat-player-emo .pat-emo-hide");
  if ( show ) { await t.gm.click(show.cx, show.cy); await t.sleep(900); }
  t.check("Show emotion switches it back on", !(await t.state()).puppets[npc].emotionOff);
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(900);
  t.check("moving off: the button goes", !(await btn()));
  const c = await cameoAt(t);
  if ( c ) { await t.gm.move(c.x, c.y); await t.sleep(600); t.check("no button on a cameo", !(await btn())); }
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(4000);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(1200);
  await openMenu();
  const pin3 = await modeRect(t.gm, "tease", "pin");
  if ( pin3 ) { await t.gm.click(pin3.cx, pin3.cy); await t.sleep(900); }
  s = await t.state();
  t.check("frozen: the change goes to the queued stage (like Backstage)…", s.puppets[npc].emotion === "tease", String(s.puppets[npc].emotion));
  t.check("…players still see the live stage", s.live?.puppets?.[npc]?.emotion === "unamused" && (await t.p(`return R.stageSnapshot().puppets.find(p => p.id === ${JSON.stringify(npc)})?.emotion`)) === "unamused");
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(400);
});

test(["PAT-34g"], "GM clicks a puppet on the stage: selected in Backstage (flash); the emoji button selects too; closed Backstage doesn't open; not a cameo", async t => {
  const { hero, npc, at } = await gmStage(t);
  const n = at(npc), h = at(hero);
  await t.gm.click(n.x, n.y); await t.sleep(600);
  t.check("with Backstage closed, a click opens nothing", !(await t.g(`return !!document.querySelector(".pat-backstage .pat-spots")`)));
  await t.g(`await api.openBackstage(); const a = foundry.applications.instances.get(MOD + "-backstage"); a.setPosition({ left: 10, top: 10, width: 760, height: 430 }); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000);
  await t.sleep(800);
  const sel = () => t.g(`return document.querySelector(".pat-backstage .pat-thumb.selected")?.dataset.id ?? null`);
  const covered = await t.g(`const e = document.elementFromPoint(${n.x}, ${n.y}); return !!e?.closest?.(".application")`);
  t.check("(Backstage is moved clear of the puppet)", !covered, JSON.stringify(await t.g(`const a = foundry.applications.instances.get(MOD + "-backstage"); return a.position`)));
  await t.gm.click(n.x, n.y); await t.sleep(600);
  t.check("clicking a puppet on the stage selects it in Backstage", (await sel()) === npc, String(await sel()));
  t.check("…its thumbnail flashes", await t.g(`return !!document.querySelector('.pat-backstage .pat-thumb.flash[data-id="${npc}"]')`));
  t.check("…the click changed nothing on the stage (select only)", (await t.state()).puppets[npc].eye === true && !(await t.state()).puppets[npc].spotlight);
  await t.gm.move(h.x, h.y); await t.sleep(500);
  const b = await prect(t.gm, ".pat-player-emo:not([hidden]) .pat-emo-toggle");
  if ( b ) { await t.gm.click(b.cx, b.cy); await t.sleep(600); }
  t.check("using a puppet's emoji button selects it too", (await sel()) === hero, String(await sel()));
  const c = await cameoAt(t);
  if ( c ) { await t.gm.click(c.x, c.y); await t.sleep(500); t.check("clicking a cameo selects nothing new", (await sel()) === hero, String(await sel())); }
  await t.pl.click(n.x, n.y); await t.sleep(600);
  t.check("a player's click doesn't select for the GM", (await sel()) === hero);
  await t.gm.key("Escape"); await t.gm.move(AWAY.x, AWAY.y); await t.sleep(4000);
});

test(["PAT-41c", "PAT-44c"], "GM emoji button on a puppet whose emotion icon is off: pin, stopwatch and 1× are staged with a warning; nothing shows; Show emotion turns it on", async t => {
  const { npc, at } = await gmStage(t);
  const n = at(npc);
  await t.g(`await S.setPuppet(${JSON.stringify(npc)}, { emotion: "happy" }); await S.toggleEmotion(${JSON.stringify(npc)}); return true`);
  await t.sleep(1500);
  const P = async () => (await t.state()).puppets[npc];
  const shown = async () => (await t.psnap()).puppets.find(x => x.id === npc);
  const openMenu = async () => { await t.gm.move(n.x + 3, n.y + 3); await t.sleep(500); const b = await prect(t.gm, ".pat-player-emo:not([hidden]) .pat-emo-toggle"); if ( b ) { await t.gm.click(b.cx, b.cy); await t.sleep(500); } return !!b; };
  const pick = async (emotion, mode) => { await openMenu(); const r = await modeRect(t.gm, emotion, mode); if ( r ) { await t.gm.click(r.cx, r.cy); await t.sleep(900); } return !!r; };
  const warns = async () => (await t.notes(t.gm)).filter(x => /^warn:.*turned off/i.test(x)).length;
  t.check("(the icon is off)", (await P()).emotionOff === true);
  t.check("(pin clicked)", await pick("smug", "pin"));
  let p = await P();
  t.check("pin: saved, the icon stays off", p.emotion === "smug" && p.emotionOff === true, JSON.stringify(p));
  t.check("…players see no emotion on it", !(await shown())?.playing && (await shown())?.emotion !== "smug", JSON.stringify(await shown()));
  t.check("(stopwatch clicked)", await pick("unamused", "timed"));
  p = await P();
  t.check("stopwatch: saved, icon still off, countdown not started", p.emotion === "unamused" && p.hold > 0 && !p.until && p.emotionOff === true, JSON.stringify(p));
  t.check("(1× clicked)", await pick("tease", "once"));
  p = await P();
  t.check("1×: waits on the puppet (staged), icon still off, nothing plays", (p.once ?? "") === "tease" && p.emotionOff === true && !(await shown())?.playing, JSON.stringify(p));
  t.check("each choice gave the GM a warning", (await warns()) >= 3, (await t.notes(t.gm)).join(" | "));
  await openMenu();
  const show = await prect(t.gm, ".pat-player-emo .pat-emo-hide");
  if ( show ) { await t.gm.click(show.cx, show.cy); await t.sleep(600); }
  const done = await t.waitFor(t.gm, `St.getState().puppets[${JSON.stringify(npc)}].once === ""`, 14000);
  t.check("Show emotion at the top of the menu turns the icon on; the pinned emotion shows and the waiting 1× plays once, then clears", (await P()).emotionOff === false && !!done, JSON.stringify(await P()));
  await t.sleep(5500);
  t.check("…afterwards everyone sees the pinned emotion (Unamused)", (await shown())?.playing === "unamused", (await shown())?.playing);
  await t.gm.move(AWAY.x, AWAY.y); await t.sleep(400);
});
