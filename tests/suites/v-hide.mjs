// Aimed hiding (PAT-35k): Hide › Hide puppets opens NPCs · All; the switch has three settings (nothing, the NPCs, all).
// Happy paths through the real menu, edges (the row click, a new puppet while hidden, old saves), how it meets the rest
// (talk, Hide all, Freeze, a player's stage request), and Sneak Peek switching off as a cut (PAT-75a).
import { test, suite } from "../lib/harness.mjs";
suite("v-hide");

const prect = (page, sel) => page.ev(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, shown: !!e.offsetParent }`);
const HIDE = '.pat-menu[data-menu="hide"]';

/** Hero One (a player's character, spot 1), NPC A (spot 4) and a plain picture "Skull" (spot 6), eyes open; Live unless told otherwise. */
async function three(t, { live = true } = {}) {
  await t.set("activateOnFirst", false);
  const ids = await t.g(`const hero = await S.addPuppet(api.sourceFromToken(tokOf("Hero One")));
    const npc = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); await S.movePuppet(npc, 3, 0);
    const skull = await S.addPuppet({ img: "icons/svg/skull.svg", label: "Skull" }); await S.movePuppet(skull, 5, 0);
    for ( const id of [hero, npc, skull] ) await S.toggleEye(id);
    ${live ? "await S.showStage();" : ""}
    return { hero, npc, skull }`);
  await t.sleep(2000);
  return ids;
}
const seen = async page => (await page.ev(`const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); return R.stageSnapshot().puppets.filter(p => p.visible && !p.cameo).map(p => p.id).sort()`));
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const hidden = t => t.g(`return St.getState().puppetsHidden`);

async function openBs(t) {
  if ( !(await t.g(`return !!foundry.applications.instances.get(MOD + "-backstage")?.rendered`)) ) {
    await t.g(`await api.openBackstage(); return true`);
    await t.waitFor(t.gm, `!!document.querySelector('${HIDE}')`, 8000);
    await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`);
    await t.sleep(500);
  }
}
/** The Hide menu's puppet items as text, e.g. ["Show puppets", "Hide puppets"]. */
const items = t => t.g(`return [...document.querySelectorAll('${HIDE} .pat-menu-items > button, ${HIDE} .pat-menu-items > .pat-menu-row > button')].map(b => b.textContent.replace(/\\s+/g, " ").trim())`);
/**
 * Open the Hide menu, rest on the row whose button has `scope` (e.g. Hide puppets = "all", Show puppets = ""), then click
 * its submenu item `sub` (a scope), or the row itself with `sub: "row"`, or a plain item with `plain: true`.
 */
async function hideVia(t, scope, sub) {
  await openBs(t);
  const away = await prect(t.gm, ".pat-backstage .window-header .window-title");     // after a choice it only reopens on a fresh visit
  await t.gm.move(away.cx, away.cy); await t.sleep(300);
  const tog = await prect(t.gm, `${HIDE} .pat-menu-toggle`);
  await t.gm.move(tog.cx, tog.cy); await t.sleep(400);
  const sel = sub === "plain" ? `${HIDE} .pat-menu-items > button[data-scope="${scope}"]` : `${HIDE} .pat-menu-row > button[data-scope="${scope}"]`;
  const row = await prect(t.gm, sel);
  if ( !row ) return { row };
  await t.gm.move(row.cx, row.cy); await t.sleep(300);
  if ( (sub === "row") || (sub === "plain") ) { await t.gm.click(row.cx, row.cy); await t.sleep(1800); return { row }; }
  const s = await t.g(`const row = document.querySelector('${sel}').closest(".pat-menu-row"); const e = row.querySelector('.pat-menu-sub button[data-scope="${sub}"]'); if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, cx: b.x + b.width / 2, cy: b.y + b.height / 2, shown: !!e.offsetParent }`);
  if ( s?.shown ) {
    await t.gm.move(row.x + row.w - 4, row.cy); await t.sleep(100);
    await t.gm.move(s.cx, s.cy); await t.sleep(200);
    await t.gm.click(s.cx, s.cy); await t.sleep(1800);
  }
  return { row, sub: s };
}

/* ---------- happy paths, through the real menu ---------- */

test(["PAT-35k", "PAT-35g"], "Hide puppets ▸ NPCs: only the player's character stays drawn (for players and the GM); Backstage dims and marks the NPCs; the menu then offers Show puppets and Hide puppets ▸ All", async t => {
  const { hero, npc, skull } = await three(t);
  await openBs(t);
  t.check("(nothing hidden: the menu offers Hide puppets)", JSON.stringify(await items(t)) === JSON.stringify(["Hide puppets", "Hide all"]), (await items(t)).join(" | "));
  const { row, sub } = await hideVia(t, "all", "npc");
  t.check("the NPCs · All submenu opens beside the row", !!sub?.shown && sub.x > row.x + row.w - 2, JSON.stringify({ row, sub }));
  t.check("saved as NPCs hidden; eyes kept", (await hidden(t)) === "npc" && Object.values((await t.state()).puppets).every(p => p.eye));
  t.check("the player sees only Hero One", same(await seen(t.pl), [hero]), JSON.stringify(await seen(t.pl)));
  t.check("…and so does the GM", same(await seen(t.gm), [hero]), JSON.stringify(await seen(t.gm)));
  const bs = await t.g(`const th = id => document.querySelector('.pat-thumb[data-id="' + id + '"]');
    return { npc: th(${JSON.stringify(npc)}).classList.contains("npc-hidden") && !!th(${JSON.stringify(npc)}).querySelector(".pat-hidden-mark"),
      skull: th(${JSON.stringify(skull)}).classList.contains("npc-hidden"), hero: th(${JSON.stringify(hero)}).classList.contains("npc-hidden"),
      tip: th(${JSON.stringify(npc)}).dataset.tooltip, big: !!document.querySelector(".pat-spots.puppets-hidden") }`);
  t.check("Backstage: NPC A and Skull dimmed and marked, Hero One not; no big 'Puppets hidden'", bs.npc && bs.skull && !bs.hero && !bs.big, JSON.stringify(bs));
  t.check("…the NPC's tooltip says it's hidden", /hidden/i.test(bs.tip), bs.tip);
  t.check("the menu now reads Show puppets · Hide puppets · Hide all", JSON.stringify(await items(t)) === JSON.stringify(["Show puppets", "Hide puppets", "Hide all"]), (await items(t)).join(" | "));
});

test(["PAT-35k", "PAT-35g"], "from NPCs hidden: Hide puppets ▸ All hides everyone (big 'Puppets hidden', a single Show puppets), and Show puppets brings all three back", async t => {
  const { hero, npc, skull } = await three(t);
  await t.g(`await S.setPuppetsHidden("npc"); return true`); await t.sleep(1500);
  const { sub } = await hideVia(t, "all", "all");
  t.check("Hide puppets ▸ All: everyone hidden", !!sub?.shown && (await hidden(t)) === "all" && (await seen(t.pl)).length === 0);
  t.check("Backstage says 'Puppets hidden'; no per-NPC marks", await t.g(`return !!document.querySelector(".pat-spots.puppets-hidden") && !document.querySelector(".pat-thumb.npc-hidden")`));
  t.check("the menu offers only Show puppets (and Hide all)", JSON.stringify(await items(t)) === JSON.stringify(["Show puppets", "Hide all"]), (await items(t)).join(" | "));
  await hideVia(t, "", "plain");
  t.check("Show puppets: all three back for the player", (await hidden(t)) === false && same(await seen(t.pl), [hero, npc, skull]), JSON.stringify(await seen(t.pl)));
});

test(["PAT-35k"], "NPCs hidden: Show puppets is a plain item (no submenu) and shows the NPCs again", async t => {
  const { hero, npc, skull } = await three(t);
  await t.g(`await S.setPuppetsHidden("npc"); return true`); await t.sleep(1500);
  await openBs(t);
  t.check("Show puppets has no submenu", await t.g(`const b = document.querySelector('${HIDE} .pat-menu-items > button[data-scope=""]'); return !!b && !b.closest(".pat-menu-row")`));
  await hideVia(t, "", "plain");
  t.check("Show puppets: all three back", (await hidden(t)) === false && same(await seen(t.pl), [hero, npc, skull]), JSON.stringify(await seen(t.pl)));
});

/* ---------- edges ---------- */

test(["PAT-35k", "PAT-35g"], "edges: clicking the Hide puppets row (not its submenu) hides all, as before; an old save's true means all", async t => {
  await three(t);
  await hideVia(t, "all", "row");
  t.check("the row: everyone hidden", (await hidden(t)) === "all" && (await seen(t.pl)).length === 0);
  await t.g(`await St.commit(s => { s.puppetsHidden = true; }); return true`); await t.sleep(1500);
  t.check("an old save (true): nobody drawn, the menu offers Show puppets", (await seen(t.pl)).length === 0 && (await items(t))[0] === "Show puppets", (await items(t)).join(" | "));
  await hideVia(t, "", "plain");
  t.check("…and Show puppets clears it", (await hidden(t)) === false && (await seen(t.pl)).length === 3);
});

test(["PAT-35k"], "edges: with the NPCs hidden, a new NPC arrives hidden and a player's character arrives shown", async t => {
  const { hero } = await three(t);
  await t.g(`await S.removePuppet(${JSON.stringify(hero)}); await S.setPuppetsHidden("npc"); return true`); await t.sleep(1500);
  const ids = await t.g(`const b = await S.addPuppet(api.sourceFromToken(tokOf("NPC B"))); const h = await S.addPuppet(api.sourceFromToken(tokOf("Hero One")));
    for ( const id of [b, h] ) if ( id && !St.getState().puppets[id].eye ) await S.toggleEye(id); return { b, h }`);
  await t.sleep(2000);
  const v = await seen(t.pl);
  t.check("the new NPC isn't drawn; Hero One (added again) is", !!ids.b && !v.includes(ids.b) && v.includes(ids.h), JSON.stringify({ ids, v }));
});

/* ---------- interactions ---------- */

test(["PAT-35k", "PAT-51", "PAT-53"], "with the NPCs hidden: Hero One talks as usual; a hidden NPC holding the talk shows no bubble and doesn't dim the stage; Show puppets → it talks again", async t => {
  const { hero, npc } = await three(t);
  await t.g(`await S.setPuppetsHidden("npc"); SP.toggleHeld(${JSON.stringify(hero)}); return true`); await t.sleep(1500);
  const p1 = (await t.psnap()).puppets.find(p => p.id === hero);
  t.check("Hero One holds the talk: the player sees the bubble", !!p1?.bubble, JSON.stringify(p1));
  await t.g(`SP.toggleHeld(null); return true`); await t.sleep(1000);
  const before = (await t.psnap()).puppets.find(p => p.id === hero).dim;
  await t.g(`SP.toggleHeld(${JSON.stringify(npc)}); return true`); await t.sleep(1500);
  const p2 = (await t.psnap()).puppets;
  t.check("NPC A (hidden) holds the talk: nothing of it is drawn", !p2.some(p => p.id === npc && p.visible));
  t.check("…and Hero One isn't dimmed for an invisible speaker", p2.find(p => p.id === hero).dim === before, JSON.stringify({ before, now: p2.find(p => p.id === hero).dim }));
  await t.g(`await S.setPuppetsHidden(false); return true`); await t.sleep(2200);
  t.check("Show puppets: NPC A is back, talking", !!(await t.psnap()).puppets.find(p => p.id === npc && p.visible)?.bubble);
  await t.g(`SP.toggleHeld(null); return true`);
});

test(["PAT-35k", "PAT-35g", "PAT-35"], "NPCs hidden · Hide all → Go live: the stage comes back with Hero One only; the NPCs stay hidden", async t => {
  const { hero } = await three(t);
  await t.g(`await S.setPuppetsHidden("npc"); await S.hideStage(); return true`); await t.sleep(2500);
  t.check("(Hide all: nothing for the player)", (await seen(t.pl)).length === 0);
  await t.g(`await S.showStage(); return true`); await t.sleep(2500);
  t.check("Go live: Hero One only; still NPCs hidden", same(await seen(t.pl), [hero]) && (await hidden(t)) === "npc", JSON.stringify(await seen(t.pl)));
});

test(["PAT-35h", "PAT-35k", "PAT-35g"], "Stopped with the NPCs hidden: the Hide menu is there (Show puppets, Hide puppets ▸ All, no Hide all); Show puppets brings them back, and the NPCs can be hidden again before going live", async t => {
  const { hero, npc, skull } = await three(t);
  await t.g(`await S.setPuppetsHidden("npc"); await S.hideStage(); return true`); await t.sleep(2500);
  await openBs(t);
  t.check("Stopped: the Hide menu is in the bottom panel", await t.g(`return !!document.querySelector('${HIDE} .pat-menu-toggle')`));
  const it = await items(t);
  t.check("…offering Show puppets and Hide puppets, but not Hide all (nothing is live)", it.some(x => x.startsWith("Show puppets")) && it.some(x => x.startsWith("Hide puppets")) && !it.some(x => x.startsWith("Hide all")), it.join(" | "));
  t.check("(Backstage marks the image Skull as a hidden NPC)", await t.g(`return document.querySelector('.pat-thumb[data-id="${skull}"]')?.classList.contains("npc-hidden")`));
  await hideVia(t, "", "plain");
  t.check("Show puppets while Stopped: nothing is hidden any more, the stage stays Stopped", (await hidden(t)) === false && (await t.state()).stage === "stopped");
  await hideVia(t, "all", "npc");
  t.check("…and Hide puppets ▸ NPCs works while Stopped too", (await hidden(t)) === "npc");
  await t.g(`await S.setPuppetsHidden(false); await S.showStage(); return true`); await t.sleep(2500);
  t.check("shown again, Go live brings all three", same(await seen(t.pl), [hero, npc, skull]), JSON.stringify(await seen(t.pl)));
});

test(["PAT-35k", "PAT-35f"], "while Frozen: Hide puppets ▸ NPCs acts on the live stage at once (players see only Hero One); it stays after Go live", async t => {
  const { hero } = await three(t);
  await t.g(`await S.pauseStage(); return true`); await t.sleep(800);
  await hideVia(t, "all", "npc");
  const s = await t.state();
  t.check("hidden in the queued and the live copy", s.puppetsHidden === "npc" && s.live?.puppetsHidden === "npc", JSON.stringify([s.puppetsHidden, s.live?.puppetsHidden]));
  t.check("players see only Hero One at once, still frozen", same(await seen(t.pl), [hero]) && s.paused === true, JSON.stringify(await seen(t.pl)));
  await t.g(`await S.showStage(); return true`); await t.sleep(2000);
  t.check("Go live: still only Hero One", same(await seen(t.pl), [hero]));
});

test(["PAT-35k", "PAT-65j"], "a player's stage request accepted while the NPCs are hidden: Hero One comes on; the NPCs stay hidden", async t => {
  const { hero, npc } = await three(t, { live: false });
  await t.g(`await S.toggleEye(${JSON.stringify(hero)}); await S.addBackdrop("icons/svg/skull.svg", { show: true }); await S.showStage(); await S.setPuppetsHidden("npc"); return true`);
  await t.waitFor(t.pl, `!document.querySelector(".pat-actor-lineup")?.hidden && document.querySelectorAll(".pat-al-token").length > 0`, 9000);
  await t.sleep(900);
  const b = await prect(t.pl, `.pat-actor-lineup .pat-al-token[data-tooltip="Hero One"] .pat-al-request`);
  t.check("Hero One isn't acting: the Request spotlight button is there", !!b);
  if ( !b ) return;
  await t.pl.click(b.cx, b.cy);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-request")`, 6000);
  const acc = await prect(t.gm, '.pat-request button[data-r="accept"]');
  await t.gm.click(acc.cx, acc.cy); await t.sleep(2200);
  t.check("accepted: Hero One is on and drawn", (await t.state()).puppets[hero].eye && (await seen(t.pl)).includes(hero));
  t.check("…the NPCs stay hidden", (await hidden(t)) === "npc" && !(await seen(t.pl)).includes(npc), JSON.stringify(await seen(t.pl)));
});

/* ---------- Sneak Peek off is a cut (PAT-75a) ---------- */

test(["PAT-75a"], "Sneak Peek off is a cut: while Stopped the preview is gone at once; while Frozen the live stage is back at once (no transitions)", async t => {
  const { hero, npc } = await three(t, { live: false });
  await t.g(`R.setPreview(true); return true`); await t.sleep(2500);
  t.check("(Stopped, Sneak Peek on: the GM sees the puppets)", (await seen(t.gm)).length === 3);
  await t.g(`R.setPreview(false); return true`); await t.sleep(120);
  const g1 = await t.snap();
  t.check("off while Stopped: nothing left on screen 0.1 s later", g1.mode === null && !g1.puppets.some(p => p.visible) && !g1.backdrop?.outgoing, JSON.stringify(g1.puppets.map(p => [p.id, p.visible, p.alpha])));
  await t.g(`await S.showStage(); return true`); await t.sleep(2500);
  await t.g(`await S.pauseStage(); await S.toggleEye(${JSON.stringify(npc)}); return true`); await t.sleep(800);   // queued: NPC A out
  await t.g(`R.setPreview(true); return true`); await t.sleep(2500);
  t.check("(Frozen, Sneak Peek on: the GM sees the queued stage without NPC A)", !(await seen(t.gm)).includes(npc));
  await t.g(`R.setPreview(false); return true`); await t.sleep(120);
  const g2 = await t.snap();
  const n = g2.puppets.find(p => p.id === npc), h = g2.puppets.find(p => p.id === hero);
  t.check("off while Frozen: NPC A (live) is fully back 0.1 s later, not fading or sliding in", g2.mode === "live" && n?.visible && n.alpha === 1 && n.entered && h?.alpha === 1, JSON.stringify({ n, mode: g2.mode }));
});
