// A backdrop's entrance cue (PAT-96, 96a): one-time Effects and a sound saved with a backdrop that play once, by themselves, when it appears
// (after its transition). Set with the clapperboard beside each degree in the Effects list; shown on the thumbnail beside
// the Filters icon. Each screen plays it itself when its own transition ends: not on a cut (reload, late join, peek).
import { test, suite } from "../lib/harness.mjs";
suite("fd-backdrop-entrance");

const EFF = '.pat-fx-menu[data-fx-kind="effects"]';
const ST = `const ST = await import("/modules/puppet-art-theater/scripts/stages.js");`;
const rect = (t, sel) => t.g(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
const open = async t => { await t.g(`await api.openBackstage(); foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`); await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-bd")`, 8000); await t.sleep(600); };
async function until(t, read, ok, ms = 8000, step = 250) { const end = Date.now() + ms; let v = await read(); while ( !ok(v) && (Date.now() < end) ) { await t.sleep(step); v = await read(); } return v; }

/** What played on a screen (the renderer's entrance log). */
const gmPlayed = t => t.g(`return R.stageSnapshot().entrance.played`);
const plPlayed = t => t.p(`return R.stageSnapshot().entrance.played`);
/** Two backdrops: the forest (with an entrance) and the tavern. Returns their ids; nothing shown yet. */
const twoBackdrops = (t, entrance = { lightning: 3, earthquake: 1 }) => t.g(`const forest = await S.addBackdrop("pat-test-art/bd-169.png");
  const tavern = await S.addBackdrop("icons/svg/d20.svg");
  for ( const [k, d] of Object.entries(${JSON.stringify(entrance)}) ) await S.toggleBackdropEntrance(k, d, forest);
  return { forest, tavern }`);

test(["PAT-96", "PAT-67a"], "setting it: Stopped with a backdrop, Effects opens (▶ greyed out); the clapperboard beside a degree sets it, another degree moves it, again takes it out", async t => {
  const { forest } = await twoBackdrops(t, {});
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`);
  await open(t);
  const tog = await t.g(`const b = document.querySelector('${EFF} .pat-fx-toggle'); return { dis: b.disabled }`);
  t.check("Stopped, a backdrop active: the Effects button is available", !tog.dis, JSON.stringify(tog));
  const e = await rect(t, `${EFF} .pat-fx-toggle`);
  await t.gm.click(e.cx, e.cy); await t.sleep(500);
  const l = await t.g(`const l = document.querySelector('${EFF} .pat-fx-list'); return { open: !!l.offsetParent, off: [...l.querySelectorAll(".pat-fx-action")].every(b => b.classList.contains("pat-off")),
    tip: l.querySelector(".pat-fx-action")?.dataset.tooltip ?? "", cues: l.querySelectorAll(".pat-fx-cue").length, top: !!l.querySelector(".pat-fx-pinrow") }`);
  t.check("the list opens; its play buttons are greyed out and say to go live first", l.open && l.off && /live/i.test(l.tip), JSON.stringify(l));
  t.check("…every degree has a clapperboard (7 effects × 3), and there's no entrance at the top yet", l.cues === 21 && !l.top, JSON.stringify(l));
  await t.clearNotes(t.gm);
  let r = await rect(t, `${EFF} .pat-fx-action[data-action-fx="flash"]`);
  await t.gm.move(r.cx, r.cy); await t.sleep(250); await t.gm.click(r.cx, r.cy); await t.sleep(500);
  t.check("clicking a greyed-out ▶ plays nothing and says why", !(await t.g(`return R.stageSnapshot().fx?.live?.length ?? 0`)) && (await t.notes(t.gm)).some(n => /live/i.test(n.msg ?? n)), JSON.stringify(await t.notes(t.gm)));
  const cue = async (k, d) => {
    r = await rect(t, `${EFF} .pat-fx-row:not(.pat-fx-pinrow) .pat-fx-action[data-action-fx="${k}"]`);
    await t.gm.move(r.cx, r.cy); await t.sleep(400);
    const c = await rect(t, `${EFF} .pat-fx-row:not(.pat-fx-pinrow) .pat-fx-cue[data-action-fx="${k}"][data-degree="${d}"]`);
    await t.gm.move(r.x + 4, r.cy); await t.sleep(100); await t.gm.move(c.cx, c.cy); await t.sleep(200); await t.gm.click(c.cx, c.cy); await t.sleep(800);
  };
  await cue("lightning", 3);
  t.check("the clapperboard beside Lightning › Storm puts it in the forest's entrance", JSON.stringify(await t.g(`return S.backdropEntrance()`)) === JSON.stringify({ lightning: 3 }), JSON.stringify(await t.g(`return S.backdropEntrance()`)));
  const on = await t.g(`const c = document.querySelector('${EFF} .pat-fx-row:not(.pat-fx-pinrow) .pat-fx-cue[data-action-fx="lightning"][data-degree="3"]'); return { on: c.classList.contains("on"), pressed: c.getAttribute("aria-pressed"), tip: c.dataset.tooltip }`);
  t.check("…that clapperboard is lit, and its tooltip says a click stops it", on.on && on.pressed === "true" && /click to take it out/i.test(on.tip), JSON.stringify(on));
  await cue("lightning", 1);
  t.check("another degree moves it there (one degree per effect)", JSON.stringify(await t.g(`return S.backdropEntrance()`)) === JSON.stringify({ lightning: 1 }));
  await cue("earthquake", 2);
  t.check("a second effect joins it", JSON.stringify(await t.g(`return S.backdropEntrance()`)) === JSON.stringify({ lightning: 1, earthquake: 2 }), JSON.stringify(await t.g(`return S.backdropEntrance()`)));
  await cue("earthquake", 2);
  t.check("clicking a lit clapperboard takes it out", JSON.stringify(await t.g(`return S.backdropEntrance()`)) === JSON.stringify({ lightning: 1 }));
  await t.gm.key("Escape"); await t.sleep(300);
  const saved = await t.g(`const b = St.getState().backdrops.find(x => x.id === ${JSON.stringify(forest)}); return b.entrance`);
  t.check("it's saved on the backdrop itself", JSON.stringify(saved) === JSON.stringify({ lightning: 1 }), JSON.stringify(saved));
});

test(["PAT-96"], "the top of the Effects list repeats the entrance (clicking one plays it at its entrance degree); the Effects button and the thumbnail show a clapperboard, beside the Filters icon", async t => {
  const { forest, tavern } = await twoBackdrops(t, { lightning: 3, earthquake: 1 });
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); await S.toggleBackdropFx("rain"); await S.showStage(); return true`);
  await open(t);
  const thumb = `.pat-bdthumb[data-bd="${forest}"]`;
  const ic = await t.g(`const t = document.querySelector('${thumb}'), f = t.querySelector(".pat-bd-sparkle"), c = t.querySelector(".pat-bd-cue"), tb = t.getBoundingClientRect();
    const r = e => e?.getBoundingClientRect();
    return { cue: !!c?.querySelector(".pat-clapper svg"), tip: c?.dataset.tooltip ?? "", button: c?.tagName, gap: c && f ? r(c).left - r(f).right : null, sameTop: c && f ? Math.abs(r(c).top - r(f).top) < 2 : false, topEdge: c ? r(c).top < tb.top + 2 : false,
      other: !!document.querySelector('.pat-bdthumb[data-bd="${tavern}"] .pat-bd-cue') }`);
  t.check("the forest's thumbnail has a clapperboard on its top edge, right beside the Filters icon", ic.cue && ic.sameTop && ic.topEdge && (ic.gap !== null) && (ic.gap > -2) && (ic.gap < 8), JSON.stringify(ic));
  t.check("…its tooltip lists the effects (with the degree when not the middle one); the tavern has none", /Earthquake \(Tremor\)/.test(ic.tip) && /Lightning \(Storm\)/.test(ic.tip) && !ic.other, JSON.stringify(ic));
  await t.g(`await S.clearBackdropFx(); return true`); await t.sleep(800);
  const alone = await t.g(`const t = document.querySelector('${thumb}'), c = t.querySelector(".pat-bd-cue"), tb = t.getBoundingClientRect(), r = c?.getBoundingClientRect(); return { has: !!c, left: r ? r.left - tb.left : null }`);
  t.check("with no filters it stays in the same place (no jumping into the corner)", alone.has && alone.left > 0, JSON.stringify(alone));
  const sel = await rect(t, `${thumb} .pat-bd-cue`);
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(tavern)}); return true`); await t.sleep(800);
  await t.gm.click(sel.cx, sel.cy); await t.sleep(900);
  t.check("clicking the thumbnail's clapperboard just selects that backdrop", (await t.g(`return St.getState().activeBackdrop`)) === forest);
  const mark = await t.g(`const m = document.querySelector('${EFF} .pat-fx-toggle .pat-fx-cue-mark'); return { has: !!m, tip: m?.dataset.tooltip ?? "" }`);
  t.check("the Effects button shows a clapperboard for the active backdrop's entrance", mark.has && /Lightning/.test(mark.tip), JSON.stringify(mark));
  const e = await rect(t, `${EFF} .pat-fx-toggle`);
  await t.gm.click(e.cx, e.cy); await t.sleep(500);
  const top = await t.g(`const l = document.querySelector('${EFF} .pat-fx-list'); const kids = [...l.children].filter(c => !c.classList.contains("pat-search") && !c.classList.contains("pat-search-results"));
    return kids.map(c => c.classList.contains("pat-fx-sep") ? "§" + c.textContent.trim() : (c.classList.contains("pat-fx-pinrow") ? "*" : "") + (c.querySelector(".pat-fx-action")?.dataset.actionFx ?? "?")).slice(0, 5)`);
  t.check("the top: 'Entrance cue' (its tooltip: when this backdrop appears), Earthquake and Lightning (A to Z), then 'Play now' and the usual list", JSON.stringify(top) === JSON.stringify(["§Entrance cue", "*earthquake", "*lightning", "§Play now", "blood"]), JSON.stringify(top));
  const rowMark = await t.g(`const b = document.querySelector('${EFF} .pat-fx-pinrow .pat-fx-action[data-action-fx="lightning"]'); return { cued: !!b.querySelector(".pat-fx-cued"), deg: b.querySelector(".pat-fx-deg")?.textContent ?? "" }`);
  t.check("…an entrance row shows a small clapperboard and its degree (Storm)", rowMark.cued && rowMark.deg === "Storm", JSON.stringify(rowMark));
  await t.g(`if ( !window.__patActs ) { window.__patActs = []; const emit = game.socket.emit.bind(game.socket); game.socket.emit = (ch, msg, ...rest) => { if ( msg?.type === "bdAction" ) window.__patActs.push(msg.key + ":" + msg.degree); return emit(ch, msg, ...rest); }; } window.__patActs.length = 0; return true`);
  const r = await rect(t, `${EFF} .pat-fx-pinrow .pat-fx-action[data-action-fx="lightning"]`);
  await t.gm.move(r.cx, r.cy); await t.sleep(250); await t.gm.click(r.cx, r.cy); await t.sleep(500);
  t.check("clicking Lightning at the top plays it now, at its entrance degree (Storm)", JSON.stringify(await t.g(`return window.__patActs`)) === JSON.stringify(["lightning:3"]), JSON.stringify(await t.g(`return window.__patActs`)));
  await t.g(`await S.toggleBackdropEntrance("lightning", 3); return true`); await t.sleep(800);
  const kept = await t.g(`return [...document.querySelectorAll('${EFF} .pat-fx-pinrow .pat-fx-action')].map(b => b.dataset.actionFx)`);
  t.check("taken out while the list is open, it stays at the top (nothing moves under the mouse)", JSON.stringify(kept) === JSON.stringify(["earthquake", "lightning"]), JSON.stringify(kept));
  await t.g(`document.querySelector('${EFF} .pat-menu-search').focus(); return true`);
  await t.gm.type("light"); await t.sleep(400);
  const hits = await t.g(`return [...document.querySelectorAll('${EFF} .pat-search-results .pat-fx-action')].map(b => b.dataset.actionFx)`);
  t.check("search lists Lightning once", JSON.stringify(hits) === JSON.stringify(["lightning"]), JSON.stringify(hits));
  await t.gm.key("Escape"); await t.sleep(300);
  await t.gm.click(e.cx, e.cy); await t.sleep(500);
  const now = await t.g(`return [...document.querySelectorAll('${EFF} .pat-fx-pinrow .pat-fx-action')].map(b => b.dataset.actionFx)`);
  t.check("…and is gone the next time the list opens", JSON.stringify(now) === JSON.stringify(["earthquake"]), JSON.stringify(now));
});

test(["PAT-96"], "plays once the new backdrop has finished arriving, all its effects together, on every screen; not again for the backdrop already up", async t => {
  await t.set("bdDur_crossfade", 2);
  const { forest, tavern } = await twoBackdrops(t);
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(tavern)}); await S.showStage(); return true`); await t.sleep(3000);
  const before = { gm: (await gmPlayed(t)).length, pl: (await plPlayed(t)).length };
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`);
  await t.sleep(900);
  const mid = await t.g(`const s = R.stageSnapshot(); return { played: s.entrance.played.length, pending: s.entrance.pending?.fx ?? null }`);
  t.check("during the 2 s crossfade: waiting, not played yet", mid.played === before.gm && JSON.stringify(mid.pending) === JSON.stringify({ earthquake: 1, lightning: 3 }), JSON.stringify(mid));
  const g = await until(t, () => gmPlayed(t), v => v.length > before.gm, 6000);
  const p = await until(t, () => plPlayed(t), v => v.length > before.pl, 6000);
  const last = g.at(-1), lastP = p.at(-1);
  t.check("then it plays on the Stage Manager's screen: Earthquake (Tremor) and Lightning (Storm) together", last?.bd === forest && JSON.stringify(last.fx) === JSON.stringify({ earthquake: 1, lightning: 3 }) && last.mode === "live", JSON.stringify(last));
  t.check("…with the backdrop fully in (after its transition)", last?.alpha >= 0.99, JSON.stringify(last));
  t.check("…and on the player's screen by itself", lastP?.bd === forest && lastP.shown && (lastP.alpha >= 0.99), JSON.stringify(lastP));
  t.check("both effects actually ran on the player's screen", JSON.stringify(lastP?.played) === JSON.stringify(["earthquake", "lightning"]), JSON.stringify(lastP));
  const n = { gm: (await gmPlayed(t)).length, pl: (await plPlayed(t)).length };
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`); await t.sleep(3500);
  t.check("choosing the forest again while it's up plays nothing", (await gmPlayed(t)).length === n.gm && (await plPlayed(t)).length === n.pl);
  t.check("played exactly once on each screen", g.filter(e => e.bd === forest).length === 1 && p.filter(e => e.bd === forest).length === 1, JSON.stringify({ g, p }));
});

test(["PAT-96"], "Show stage with it chosen plays it after the backdrop arrives; Hide and show again plays it again; a reload (late join) doesn't replay it", async t => {
  const { forest } = await twoBackdrops(t, { flash: 2 });
  const n0 = { gm: (await gmPlayed(t)).length, pl: (await plPlayed(t)).length };
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`); await t.sleep(600);
  t.check("Stopped: nothing plays when it's chosen", (await gmPlayed(t)).length === n0.gm && (await plPlayed(t)).length === n0.pl);
  await t.g(`await S.showStage(); return true`);
  const p1 = await until(t, () => plPlayed(t), v => v.length > n0.pl, 6000);
  t.check("Show stage: the forest arrives and its Flash plays for the player", (p1.length === n0.pl + 1) && p1.at(-1).bd === forest && (p1.at(-1).alpha >= 0.99), JSON.stringify(p1.at(-1)));
  t.check("…and for the Stage Manager", (await until(t, () => gmPlayed(t), v => v.length > n0.gm, 4000)).at(-1)?.bd === forest);
  await t.reload(t.pl); await t.sleep(3000);
  t.check("a player who reloads (like a late joiner) sees the forest, with nothing replayed", (await t.p(`return R.stageSnapshot().backdrop?.target`)) === "pat-test-art/bd-169.png" && !(await plPlayed(t)).length, JSON.stringify(await plPlayed(t)));
  await t.g(`await S.hideBackdrop(); return true`); await t.sleep(2000);
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`);
  const p2 = await until(t, () => plPlayed(t), v => v.length === 1, 6000);
  t.check("cleared, then shown again: it appears, so it plays again", p2.length === 1 && p2[0].bd === forest, JSON.stringify(p2));
});

test(["PAT-96", "PAT-35e"], "Frozen: switching in Backstage plays nothing; Go live brings the forest in and its entrance plays", async t => {
  const { forest, tavern } = await twoBackdrops(t, { shockwave: 2 });
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(tavern)}); await S.showStage(); return true`); await t.sleep(2500);
  const n0 = { gm: (await gmPlayed(t)).length, pl: (await plPlayed(t)).length };
  await t.g(`await S.pauseStage(); await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`); await t.sleep(3000);
  t.check("Frozen, forest chosen: nothing plays anywhere", (await gmPlayed(t)).length === n0.gm && (await plPlayed(t)).length === n0.pl);
  await t.g(`await S.showStage(); return true`);
  const p = await until(t, () => plPlayed(t), v => v.length > n0.pl, 6000);
  t.check("Go live: the forest comes in and its Shockwave plays for the player", p.at(-1)?.bd === forest && JSON.stringify(p.at(-1).fx) === JSON.stringify({ shockwave: 2 }), JSON.stringify(p));
  t.check("…and on the Stage Manager's screen", (await until(t, () => gmPlayed(t), v => v.length > n0.gm, 4000)).at(-1)?.bd === forest);
});

test(["PAT-96"], "switching away before it has arrived cancels it; a peek (a cut) plays none", async t => {
  await t.set("bdDur_crossfade", 2);
  const { forest, tavern } = await twoBackdrops(t, { flash: 3 });
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(tavern)}); await S.showStage(); return true`); await t.sleep(3000);
  const n0 = { gm: (await gmPlayed(t)).length, pl: (await plPlayed(t)).length };
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`); await t.sleep(700);
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(tavern)}); return true`); await t.sleep(4000);
  t.check("switched away mid-crossfade: the forest's entrance never plays", (await gmPlayed(t)).length === n0.gm && (await plPlayed(t)).length === n0.pl, JSON.stringify(await gmPlayed(t)));
  await t.g(`const s = foundry.utils.deepClone(St.getState()); s.activeBackdrop = ${JSON.stringify(forest)}; R.peekStage(s, { name: "Forest" }); return true`); await t.sleep(2500);
  t.check("a peek showing the forest (a cut): nothing plays", (await gmPlayed(t)).length === n0.gm, JSON.stringify(await gmPlayed(t)));
  await t.g(`R.endPeek(); return true`); await t.sleep(800);
  t.check("…nor when the peek ends", (await gmPlayed(t)).length === n0.gm);
});

test(["PAT-96", "PAT-75a"], "Sneak Peek: switching to the forest plays its entrance on the Stage Manager's screen only", async t => {
  const { forest, tavern } = await twoBackdrops(t, { spiritSwirl: 2 });
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(tavern)}); R.setPreview(true); return true`); await t.sleep(2500);
  const n0 = (await gmPlayed(t)).length, np = (await plPlayed(t)).length;
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`);
  const g = await until(t, () => gmPlayed(t), v => v.length > n0, 6000);
  t.check("the Stage Manager sees it, in Sneak Peek", g.at(-1)?.bd === forest && g.at(-1).mode === "preview" && JSON.stringify(g.at(-1).played) === JSON.stringify(["spiritSwirl"]), JSON.stringify(g.at(-1)));
  await t.sleep(1500);
  t.check("the player sees nothing (the stage isn't showing for them)", (await plPlayed(t)).length === np, JSON.stringify((await plPlayed(t)).slice(np)));
  await t.g(`R.setPreview(false); return true`);
});

test(["PAT-96", "PAT-67"], "a player with Backdrop effects on this screen off sees the backdrop change but no effects", async t => {
  const { forest, tavern } = await twoBackdrops(t, { lightning: 2 });
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(tavern)}); await S.showStage(); return true`); await t.sleep(2500);
  await t.p(`await game.settings.set(MOD, "backdropFx", false); return true`);
  try {
    const n0 = (await plPlayed(t)).length;
    await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`);
    const p = await until(t, () => plPlayed(t), v => v.length > n0, 6000);
    t.check("its time came on the player's screen, but nothing was shown", p.at(-1)?.bd === forest && p.at(-1).shown === false && !p.at(-1).played.length, JSON.stringify(p.at(-1)));
  } finally {
    await t.p(`await game.settings.set(MOD, "backdropFx", true); return true`);
  }
});

test(["PAT-96", "STG-02"], "saved with the stage: a backdrop's entrance travels with it, the pinned default's too; stages saved before entrances compare unchanged", async t => {
  const { forest } = await twoBackdrops(t, { earthquake: 3 });
  const before = await t.g(`${ST} const s = ST.snapshotOf(St.getState()); return { key: "defaultBackdropEntrance" in s, forest: s.backdrops.find(b => b.id === ${JSON.stringify(forest)})?.entrance ?? null }`);
  t.check("the forest's entrance is in the stage snapshot; no default entrance key while it has none", !before.key && JSON.stringify(before.forest) === JSON.stringify({ earthquake: 3 }), JSON.stringify(before));
  await t.g(`await S.toggleBackdropEntrance("flash", 1, "default"); return true`); await t.sleep(500);
  const snap = await t.g(`${ST} return ST.snapshotOf(St.getState()).defaultBackdropEntrance ?? null`);
  t.check("the pinned default's entrance is saved with the stage", JSON.stringify(snap) === JSON.stringify({ flash: 1 }), JSON.stringify(snap));
  const back = await t.g(`${ST} const c = ST.contentFrom(ST.snapshotOf(St.getState())); return { def: c.defaultBackdropEntrance, forest: c.backdrops.find(b => b.id === ${JSON.stringify(forest)})?.entrance }`);
  t.check("…and both come back when the stage loads", JSON.stringify(back.def) === JSON.stringify({ flash: 1 }) && JSON.stringify(back.forest) === JSON.stringify({ earthquake: 3 }), JSON.stringify(back));
  await t.g(`await S.toggleBackdropEntrance("flash", 1, "default"); return true`); await t.sleep(500);
  const gone = await t.g(`${ST} return { key: "defaultBackdropEntrance" in ST.snapshotOf(St.getState()), state: "defaultBackdropEntrance" in St.getState() }`);
  t.check("taking the last one out removes the field (older stages still compare unchanged)", !gone.key && !gone.state, JSON.stringify(gone));
});

/* ---------- PAT-96a: the entrance sound (once, with the entrance effects) ---------- */

const AM = `const AM = await import("/modules/puppet-art-theater/scripts/ambience.js");`;
const AMB = '.pat-fx-menu[data-fx-kind="ambience"]';
/** A playlist of two of Foundry's own sounds; both screens clicked once (browsers start audio on a gesture). */
async function soundSetup(t) {
  const pl = await t.g(`const pl = await Playlist.create({ name: "PAT test entrance", sounds: [{ name: "Notify", path: "sounds/notify.wav" }, { name: "Dice", path: "sounds/dice.wav" }] }); return pl.id`);
  await t.gm.click(5, 300); await t.pl.click(5, 300);
  return pl;
}
const dropPlaylist = (t, pl) => t.g(`R.setPreview(false); await game.playlists.get(${JSON.stringify(pl)})?.delete(); return true`);

test(["PAT-96a", "PAT-90"], "Ambience list: a clapperboard beside each sound sets the entrance sound (another replaces it, again takes it off); its own block with name, volume, Browse, None; markers on the button and thumbnail", async t => {
  const pl = await soundSetup(t);
  const { forest } = await twoBackdrops(t, {});
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); await S.setBackdropAmbient({ src: "sounds/dice.wav", name: "Dice", volume: 0.5 }); return true`);
  await open(t);
  const b = await rect(t, `${AMB} .pat-fx-toggle`);
  await t.gm.click(b.cx, b.cy); await t.sleep(600);
  const l0 = await t.g(`const l = document.querySelector('${AMB} .pat-fx-list'); return { cues: [...l.querySelectorAll(".pat-amb-line .pat-amb-cue")].map(c => c.dataset.src), block: !!l.querySelector(".pat-amb-once"),
    vol: l.querySelector(".pat-amb-once-volume")?.disabled, none: l.querySelector(".pat-amb-once-none")?.disabled, empty: l.querySelector(".pat-amb-once-name")?.textContent.trim() ?? "", head: l.querySelector(".pat-amb-once-sep")?.textContent.trim() ?? "" }`);
  t.check("every sound has a clapperboard; the 'Entrance cue sound' block is there, its volume and None greyed out with none chosen", l0.cues.includes("sounds/notify.wav") && l0.cues.includes("sounds/dice.wav") && l0.block && l0.vol && l0.none && /Entrance cue sound/.test(l0.head) && /clapperboard/i.test(l0.empty), JSON.stringify(l0));
  const click = async sel => { const r = await rect(t, sel); await t.gm.move(r.cx, r.cy); await t.sleep(150); await t.gm.click(r.cx, r.cy); await t.sleep(900); };
  await click(`${AMB} .pat-amb-line:not(.pat-search-hit) .pat-amb-cue[data-src="sounds/notify.wav"]`);
  t.check("the clapperboard beside Notify makes it the entrance sound (volume 80%); the loop is still Dice", JSON.stringify(await t.g(`return S.backdropEntranceSound()`)) === JSON.stringify({ src: "sounds/notify.wav", name: "Notify", volume: 0.8 }) && (await t.g(`return S.backdropAmbient()?.src`)) === "sounds/dice.wav", JSON.stringify(await t.g(`return S.backdropEntranceSound()`)));
  const l1 = await t.g(`const l = document.querySelector('${AMB} .pat-fx-list'); const c = l.querySelector('.pat-amb-cue[data-src="sounds/notify.wav"]'); return { lit: c.classList.contains("on"), tip: c.dataset.tooltip, name: l.querySelector(".pat-amb-once-name")?.textContent.trim(), vol: l.querySelector(".pat-amb-once-volume").disabled }`);
  t.check("…its clapperboard is lit (click to take it out), the block names it and its volume works", l1.lit && /click to take it out/i.test(l1.tip) && l1.name === "Notify" && !l1.vol, JSON.stringify(l1));
  await t.g(`const v = document.querySelector(".pat-amb-once-volume"); v.value = 40; v.dispatchEvent(new Event("change", { bubbles: true })); return true`); await t.sleep(900);
  t.check("its own volume slider sets its volume (the loop's stays 50%)", (await t.g(`return S.backdropEntranceSound()?.volume`)) === 0.4 && (await t.g(`return S.backdropAmbient()?.volume`)) === 0.5);
  await click(`${AMB} .pat-amb-line:not(.pat-search-hit) .pat-amb-cue[data-src="sounds/dice.wav"]`);
  t.check("another sound's clapperboard replaces it, keeping the volume", JSON.stringify(await t.g(`return S.backdropEntranceSound()`)) === JSON.stringify({ src: "sounds/dice.wav", name: "Dice", volume: 0.4 }), JSON.stringify(await t.g(`return S.backdropEntranceSound()`)));
  const marks = await t.g(`const m = document.querySelector('${AMB} .pat-fx-toggle .pat-fx-cue-mark'), c = document.querySelector('.pat-bdthumb[data-bd="${forest}"] .pat-bd-cue'); return { button: !!m, thumb: !!c, tip: c?.dataset.tooltip ?? "" }`);
  t.check("the Ambience button shows a clapperboard, and so does the thumbnail for a sound alone ('Dice (sound)')", marks.button && marks.thumb && /Dice \(sound\)/.test(marks.tip), JSON.stringify(marks));
  await click(`${AMB} .pat-amb-line:not(.pat-search-hit) .pat-amb-cue[data-src="sounds/dice.wav"]`);
  t.check("clicking the lit clapperboard takes it off; the thumbnail's clapperboard goes", (await t.g(`return S.backdropEntranceSound()`)) === null && !(await t.g(`return !!document.querySelector('.pat-bdthumb[data-bd="${forest}"] .pat-bd-cue')`)));
  await t.g(`await S.setBackdropEntranceSound({ src: "sounds/notify.wav", name: "Notify" }); return true`); await t.sleep(900);
  await click(`${AMB} .pat-amb-once-none`);
  t.check("None removes it", (await t.g(`return S.backdropEntranceSound()`)) === null);
  await dropPlaylist(t, pl);
});

test(["PAT-96a", "PAT-96"], "it plays once with the entrance effects, after the transition, on every screen, through the ambience channel; the loop dips; players with Backdrop sound off don't hear it", async t => {
  const pl = await soundSetup(t);
  const { forest, tavern } = await twoBackdrops(t, { flash: 1 });
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); await S.setBackdropAmbient({ src: "sounds/dice.wav", name: "Dice", volume: 0.6 }); await S.setBackdropEntranceSound({ src: "sounds/notify.wav", name: "Notify", volume: 0.7 });
    await S.setActiveBackdrop(${JSON.stringify(tavern)}); await S.showStage(); return true`); await t.sleep(3000);
  const n0 = (await plPlayed(t)).length;
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`);
  const p = await until(t, () => plPlayed(t), v => v.length > n0, 6000);
  t.check("the player's screen plays the forest's entrance: Flash and the Notify sound together, heard", p.at(-1)?.bd === forest && p.at(-1).sound === "sounds/notify.wav" && p.at(-1).heard && JSON.stringify(p.at(-1).fx) === JSON.stringify({ flash: 1 }), JSON.stringify(p.at(-1)));
  const shot = await until(t, () => t.p(`${AM} return AM.ambienceState().lastShot`), v => v?.src === "sounds/notify.wav", 4000);
  t.check("…as a one-shot on the ambience channel, at its volume (0.7)", shot?.src === "sounds/notify.wav" && shot.volume === 0.7, JSON.stringify(shot));
  t.check("…and on the Stage Manager's screen", (await until(t, () => gmPlayed(t), v => v.at(-1)?.sound === "sounds/notify.wav", 4000)).at(-1)?.bd === forest);
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(tavern)}); return true`); await t.sleep(2500);
  await t.p(`await game.settings.set(MOD, "backdropAmbience", false); return true`);
  try {
    const n1 = (await plPlayed(t)).length, before = await t.p(`${AM} return AM.ambienceState().lastShot?.at ?? 0`);
    await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`);
    const q = await until(t, () => plPlayed(t), v => v.length > n1, 6000);
    await t.sleep(800);
    const after = await t.p(`${AM} return AM.ambienceState().lastShot?.at ?? 0`);
    t.check("with Backdrop sound on this screen off: the Flash still plays, the sound isn't heard", q.at(-1)?.bd === forest && q.at(-1).heard === false && q.at(-1).shown && after === before, JSON.stringify({ last: q.at(-1), before, after }));
  } finally {
    await t.p(`await game.settings.set(MOD, "backdropAmbience", true); return true`);
  }
  await dropPlaylist(t, pl);
});

test(["PAT-96a"], "a sound alone (no effects) is an entrance too; the pinned default's entrance sound is saved with the stage", async t => {
  const { forest, tavern } = await twoBackdrops(t, {});
  await t.g(`await S.setBackdropEntranceSound({ src: "sounds/notify.wav", name: "Notify" }, ${JSON.stringify(forest)}); await S.setActiveBackdrop(${JSON.stringify(tavern)}); await S.showStage(); return true`); await t.sleep(2500);
  const n0 = (await plPlayed(t)).length;
  await t.g(`await S.setActiveBackdrop(${JSON.stringify(forest)}); return true`);
  const p = await until(t, () => plPlayed(t), v => v.length > n0, 6000);
  t.check("switching to a backdrop with only a sound plays it", p.at(-1)?.bd === forest && p.at(-1).sound === "sounds/notify.wav" && !Object.keys(p.at(-1).fx).length, JSON.stringify(p.at(-1)));
  await t.g(`await S.setBackdropEntranceSound({ src: "sounds/dice.wav", name: "Dice", volume: 0.5 }, "default"); return true`); await t.sleep(500);
  const snap = await t.g(`${ST} return ST.snapshotOf(St.getState()).defaultBackdropEntranceSound ?? null`);
  t.check("the pinned default's entrance sound is in the stage snapshot", JSON.stringify(snap) === JSON.stringify({ src: "sounds/dice.wav", name: "Dice", volume: 0.5 }), JSON.stringify(snap));
  const back = await t.g(`${ST} const c = ST.contentFrom(ST.snapshotOf(St.getState())); return { def: c.defaultBackdropEntranceSound, forest: c.backdrops.find(b => b.id === ${JSON.stringify(forest)})?.entranceSound?.src }`);
  t.check("…and it (and the forest's) come back when the stage loads", back.def?.src === "sounds/dice.wav" && back.forest === "sounds/notify.wav", JSON.stringify(back));
  await t.g(`await S.setBackdropEntranceSound(null, "default"); return true`); await t.sleep(500);
  t.check("removing it removes the field (older stages compare unchanged)", !(await t.g(`${ST} return "defaultBackdropEntranceSound" in ST.snapshotOf(St.getState())`)) && !(await t.g(`return "defaultBackdropEntranceSound" in St.getState()`)));
});
