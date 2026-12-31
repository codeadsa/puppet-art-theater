// Aimed removals (PAT-35j): Remove › Emotions / Spotlights / Puppets each open NPCs · All. Happy paths through the real
// menu, edges (no NPCs, a plain picture counts as an NPC, saying no), and how it meets the rest (the held speaker, the
// live branch of saved stages, freezing, the row click still meaning All).
import { test, suite } from "../lib/harness.mjs";
suite("u-remove");

const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stages.js");`;
const g = (t, code) => t.g(`${ST} ${code}`);
const settle = t => g(t, `await ST.settled(); return true`);
const prect = (page, sel) => page.ev(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, shown: !!e.offsetParent }`);

/** Hero One (a player's character, spot 1), NPC A (spot 4) and a plain picture "Skull" (spot 6), eyes open, each with an emotion and a spotlight. */
async function three(t, { live = false } = {}) {
  await t.set("activateOnFirst", false);
  return t.g(`const hero = await S.addPuppet(api.sourceFromToken(tokOf("Hero One")));
    const npc = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); await S.movePuppet(npc, 3, 0);
    const skull = await S.addPuppet({ img: "icons/svg/skull.svg", label: "Skull" }); await S.movePuppet(skull, 5, 0);
    for ( const id of [hero, npc, skull] ) { await S.toggleEye(id); await S.setPuppet(id, { emotion: "happy" }); await S.toggleSpotlight(id); }
    ${live ? "await S.showStage();" : ""}
    return { hero, npc, skull }`);
}
const P = (t, id) => t.g(`const p = St.getState().puppets[${JSON.stringify(id)}]; return p ? { emotion: p.emotion, spotlight: !!p.spotlight } : null`);
const spotOf = (t, id) => t.g(`return St.getState().spots.findIndex(q => q.includes(${JSON.stringify(id)}))`);

/** Open Backstage's Remove menu, rest on a row, then click its NPCs or All (or the row itself with `which: "row"`). */
async function removeVia(t, action, which) {
  if ( !(await t.g(`return !!foundry.applications.instances.get(MOD + "-backstage")?.rendered`)) ) {
    await t.g(`await api.openBackstage(); return true`);
    await t.waitFor(t.gm, `!!document.querySelector('.pat-menu[data-menu="clear"]')`, 8000);
    await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`);
    await t.sleep(500);
  }
  const away = await prect(t.gm, ".pat-backstage .window-header .window-title");   // leave it first: after a choice it only reopens on a fresh visit (PAT-35d)
  await t.gm.move(away.cx, away.cy); await t.sleep(300);
  const tog = await prect(t.gm, '.pat-menu[data-menu="clear"] .pat-menu-toggle');
  await t.gm.move(tog.cx, tog.cy); await t.sleep(400);
  const row = await prect(t.gm, `.pat-menu[data-menu="clear"] .pat-menu-row > button[data-action="${action}"]`);
  await t.gm.move(row.cx, row.cy); await t.sleep(300);
  if ( which === "row" ) { await t.gm.click(row.cx, row.cy); await t.sleep(700); return { row }; }
  const sub = await prect(t.gm, `.pat-menu[data-menu="clear"] .pat-menu-sub button[data-action="${action}"][data-scope="${which}"]`);
  if ( sub?.shown ) {
    await t.gm.move(row.x + row.w - 4, row.cy); await t.sleep(100);          // along the row, then across into its submenu
    await t.gm.move(sub.cx, sub.cy); await t.sleep(200);
    await t.gm.click(sub.cx, sub.cy); await t.sleep(900);
  }
  return { row, sub };
}

/* ---------- happy paths, through the real menu ---------- */

test(["PAT-35j", "PAT-35d"], "Remove › Emotions: resting on it opens NPCs · All beside it; NPCs clears the NPCs' emotions (a plain picture counts), the player's character keeps his", async t => {
  const { hero, npc, skull } = await three(t);
  const { row, sub } = await removeVia(t, "clearEmotions", "npc");
  t.check("the submenu opens beside the row on hover", !!sub?.shown && sub.x > row.x + row.w - 2, JSON.stringify({ row, sub }));
  t.check("NPCs: NPC A's and Skull's emotions go", (await P(t, npc)).emotion === "" && (await P(t, skull)).emotion === "");
  t.check("…Hero One (a player's character) keeps his", (await P(t, hero)).emotion === "happy");
  t.check("…no question was asked", !(await t.confirms()).length);
  t.check("…and the menu closes", await t.g(`return !document.querySelector('.pat-menu[data-menu="clear"].open')`));
});

test(["PAT-35j", "PAT-53b", "PAT-51"], "Remove › Spotlights › NPCs: only the player's character stays lit; a held NPC speaker keeps talking", async t => {
  const { hero, npc, skull } = await three(t);
  await t.g(`SP.toggleHeld(${JSON.stringify(npc)}); return true`);
  await removeVia(t, "clearSpotlights", "npc");
  t.check("only Hero One stays lit", (await P(t, hero)).spotlight && !(await P(t, npc)).spotlight && !(await P(t, skull)).spotlight);
  t.check("emotions are untouched", (await P(t, npc)).emotion === "happy");
  t.check("the held speaker (NPC A) keeps talking", (await t.g(`return SP.currentSpeaker()`)) === npc);
});

test(["PAT-35j", "PAT-35d", "STG-16b", "PAT-51"], "Remove › Puppets › NPCs while Live: asks, branches the saved stage first, removes the NPCs (and their held talk); the player's character stays in his place", async t => {
  await t.set("activateOnFirst", false);
  await g(t, `await ST.renameStage(ST.currentStage().id, "Town"); await ST.settled(); return true`);
  const { hero, npc } = await three(t, { live: true });
  await t.sleep(1500); await settle(t);
  await t.g(`SP.toggleHeld(${JSON.stringify(npc)}); return true`);
  const before = await spotOf(t, hero);
  await t.clearNotes(t.gm);
  await removeVia(t, "clearPuppets", "npc");
  await t.sleep(600); await settle(t);
  const s = await t.state();
  t.check("it asked first ('Remove NPC puppets')", (await t.confirms()).some(x => /Remove NPC puppets/.test(x)), JSON.stringify(await t.confirms()));
  t.check("only Hero One is left, in the same spot", Object.keys(s.puppets).length === 1 && !!s.puppets[hero] && (await spotOf(t, hero)) === before);
  t.check("Live: the stage branched first; Town's saved version still has all three", (await g(t, `return ST.currentStage().name`)) === "Town – removed (1)" && Object.keys(JSON.parse((await g(t, `return ST.stageByName("Town").saved`))).puppets).length === 3);
  t.check("the removed NPC's held talk stopped", (await t.g(`return SP.currentSpeaker()`)) !== npc);
});

/* ---------- edges ---------- */

test(["PAT-35j"], "edges: Puppets › NPCs with only players' characters → a notice, nothing asked or removed; saying No removes nothing", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); return id`);
  await t.clearNotes(t.gm);
  await removeVia(t, "clearPuppets", "npc");
  t.check("no NPC: a notice, no question", (await t.notes(t.gm)).some(x => /no NPC puppets/i.test(x)) && !(await t.confirms()).length, (await t.notes(t.gm)).join(" | "));
  t.check("…Hero One is still there", !!(await t.state()).puppets[hero]);
  await t.g(`await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); window.__confirmAnswer = false; return true`);
  await t.clearNotes(t.gm);
  await removeVia(t, "clearPuppets", "npc");
  t.check("with an NPC it asks; answering No removes nothing", (await t.confirms()).length === 1 && Object.keys((await t.state()).puppets).length === 2);
  await t.g(`window.__confirmAnswer = true; return true`);
});

test(["PAT-35j", "PAT-35d"], "clicking the row itself still means All (everyone's emotions go), and the menu's own list is unchanged", async t => {
  const { hero, npc, skull } = await three(t);
  await removeVia(t, "clearEmotions", "row");
  t.check("the Emotions row: every emotion goes, players' too", (await P(t, hero)).emotion === "" && (await P(t, npc)).emotion === "" && (await P(t, skull)).emotion === "");
  const list = await t.g(`return [...document.querySelectorAll('.pat-menu[data-menu="clear"] .pat-menu-items > button, .pat-menu[data-menu="clear"] .pat-menu-items > .pat-menu-row > button')].map(b => b.textContent.replace(/\\s+/g, " ").trim())`);
  t.check("the menu still reads Emotions · Spotlights · Puppets · Backdrops · Remove all", JSON.stringify(list) === JSON.stringify(["Emotions", "Spotlights", "Puppets", "Backdrops", "Remove all"]), list.join(" | "));
  const all = await removeVia(t, "clearSpotlights", "all");
  t.check("…and Spotlights › All switches every spotlight off", !!all.sub?.shown && !(await P(t, hero)).spotlight && !(await P(t, npc)).spotlight, JSON.stringify({ all, hero: await P(t, hero), npc: await P(t, npc), open: await t.g(`return document.querySelector('.pat-menu[data-menu="clear"]')?.className`) }));
});

/* ---------- interactions ---------- */

test(["PAT-35j", "PAT-35f", "PAT-35e"], "while Frozen: Emotions › NPCs changes the queued stage only; players keep seeing the NPC's emotion until Go live", async t => {
  const { hero, npc } = await three(t, { live: true });
  await t.sleep(2000);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(800);
  await removeVia(t, "clearEmotions", "npc");
  const s = await t.state();
  t.check("the queued stage: NPC A's emotion is gone, Hero One's kept", s.puppets[npc].emotion === "" && s.puppets[hero].emotion === "happy");
  t.check("the live stage (players) still shows NPC A happy", s.live?.puppets?.[npc]?.emotion === "happy" && (await t.psnap()).puppets.find(p => p.id === npc)?.emotion === "happy");
  await t.g(`await S.showStage(); return true`); await t.sleep(1500);
  t.check("Go live: now players see NPC A without it", (await t.psnap()).puppets.find(p => p.id === npc)?.emotion !== "happy");
});
