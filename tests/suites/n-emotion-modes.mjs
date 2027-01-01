// PAT-41b: how long an emotion lasts: the 1× / stopwatch / pin buttons on every emotion in the list.
import { test, suite } from "../lib/harness.mjs";
suite("n-emotion-modes");

const FACE = "pat-test-art/granny.webp";
const rect = (page, sel, i = 0) => page.ev(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})][${i}]; if ( !e ) return null; if ( e.closest(".pat-fx-list") && !e.closest(".pat-fx-sub") ) { e.scrollIntoView({ block: "nearest" }); await new Promise(r => setTimeout(r, 120)); } const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, right: b.right }`);
const me = (snap, id) => snap.puppets.find(p => p.id === id);
const P = (t, id) => t.g(`const p = St.getState().puppets["${id}"]; return p ? { emotion: p.emotion, hold: p.hold ?? 0, until: p.until ?? null, played: p.played } : null`);
/** A face puppet on the live stage with Backstage open and it selected. */
async function setup(t, { emotion = "" } = {}) {
  await t.set("activateOnFirst", false);
  const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(FACE)}, label: "Granny" }); await S.toggleEye(id); ${emotion ? `await S.setPuppet(id, { emotion: ${JSON.stringify(emotion)} });` : ""} await S.showStage(); return id`);
  await t.waitFor(t.gm, `(await import("/modules/puppet-art-theater/scripts/face-data.js")).isChecked(${JSON.stringify(FACE)})`, 45000);
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-thumb")`, 8000);
  await t.sleep(3500);
  await t.gm.click(...(await t.gm.ev(`const e = document.querySelector('.pat-thumb[data-id="${id}"]').getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]`)));
  await t.sleep(500);
  return id;
}
const openList = async t => { const r = await rect(t.gm, ".pat-side .pat-emo-toggle"); await t.gm.click(r.cx, r.cy); await t.sleep(500); };
const clickMode = async (t, emotion, mode) => { await t.gm.ev(`document.querySelector('.pat-side .pat-emo-mode[data-emotion="${emotion}"][data-mode="${mode}"]')?.scrollIntoView({ block: "nearest" }); return true`); await t.sleep(150); const r = await rect(t.gm, `.pat-side .pat-emo-mode[data-emotion="${emotion}"][data-mode="${mode}"]`); if ( !r ) throw new Error(`no ${mode} button for ${emotion}`); await t.gm.click(r.cx, r.cy); await t.sleep(500); };

test(["PAT-41b", "PAT-44a"], "every emotion row has pin · stopwatch · 1×; <clear> and the group rows have none; the order and the closing", async t => {
  const id = await setup(t);
  await openList(t);
  const info = await t.gm.ev(`const list = document.querySelector(".pat-side .pat-emo-list"); const lines = [...list.querySelectorAll(".pat-emo-line")];
    return { lines: lines.length, ok: lines.every(l => [...l.querySelectorAll(".pat-emo-mode")].map(b => b.dataset.mode).join() === "pin,timed,once"),
      clearHas: !!list.querySelector('.pat-emo-item[data-emotion=""]')?.closest(".pat-emo-line"), groupRowHas: [...list.querySelectorAll(".pat-fx-row > .pat-emo-item")].some(b => b.closest(".pat-emo-line")),
      emotions: new Set([...list.querySelectorAll(".pat-emo-mode")].map(b => b.dataset.emotion)).size, once: list.querySelector(".pat-emo-once")?.textContent, stop: !!list.querySelector(".pat-emo-mode[data-mode=timed] .fa-stopwatch"), pin: !!list.querySelector(".pat-emo-mode[data-mode=pin] .fa-thumbtack") }`);
  const total = await t.g(`return (await import("/modules/puppet-art-theater/scripts/emotions.js")).emotionsData().emotions.length`);
  t.check("every emotion (in the main list and the submenus) has the three buttons, in the DOM order pin · stopwatch · 1×", info.ok && info.emotions === total, `${info.emotions} of ${total} emotions`);
  t.check("icons: a thumbtack, a stopwatch, and '1×'", info.pin && info.stop && info.once === "1×", JSON.stringify(info));
  t.check("<clear> and the rows that only open a submenu have no buttons", !info.clearHas && !info.groupRowHas);
  const tip = await t.gm.ev(`return [...document.querySelectorAll('.pat-side .pat-emo-mode[data-emotion="smug"]')].map(b => b.dataset.tooltip)`);
  t.check("each has a tooltip; the stopwatch's names the length (30 s)", tip.length === 3 && /30 s/.test(tip[1]), tip.join(" | "));
  // top-level row: text · pin · stopwatch · 1× (left to right)
  const xs = await t.gm.ev(`const row = document.querySelector('.pat-side .pat-emo-line:has(.pat-emo-item[data-emotion="smug"])'); return [".pat-emo-item", '[data-mode="pin"]', '[data-mode="timed"]', '[data-mode="once"]'].map(s => Math.round(row.querySelector(s).getBoundingClientRect().x))`);
  t.check("main list: name, then pin, stopwatch, 1× left to right (1× at the edge)", xs[0] < xs[1] && xs[1] < xs[2] && xs[2] < xs[3], xs.join(" < "));
  // a submenu that opens to the LEFT of the list (Backstage's list is at the window's right): the same order
  const row = await rect(t.gm, ".pat-side .pat-emo-list .pat-fx-row", 0);
  await t.gm.move(row.cx, row.cy); await t.sleep(500);
  const sub = await t.gm.ev(`const s = document.querySelector(".pat-side .pat-emo-list .pat-fx-row:hover .pat-fx-sub"); const l = s.querySelector(".pat-emo-line"); const x = q => Math.round(l.querySelector(q).getBoundingClientRect().x); return { side: s.dataset.side, xs: [x(".pat-emo-item"), x('[data-mode="pin"]'), x('[data-mode="timed"]'), x('[data-mode="once"]')], subRight: Math.round(s.getBoundingClientRect().right), listLeft: Math.round(document.querySelector(".pat-side .pat-emo-list").getBoundingClientRect().left) }`);
  t.check("a submenu opening to the left: name · pin · stopwatch · 1×, with 1× next to the main list", sub.side === "left" && sub.xs[0] < sub.xs[1] && sub.xs[1] < sub.xs[2] && sub.xs[2] < sub.xs[3], JSON.stringify(sub));
  await t.gm.move(row.cx, row.cy + 2);
  await clickMode(t, "mad", "pin");
  t.check("clicking a button closes the list", !(await t.gm.ev(`return document.querySelector(".pat-side .pat-emo-menu").classList.contains("open")`)));
  const p = await P(t, id);
  t.check("pin (on a submenu emotion) = the usual: saved, no stopwatch", p.emotion === "mad" && p.hold === 0 && p.until === null, JSON.stringify(p));
});

test(["PAT-41b"], "stopwatch: holds for the set time counted from when it's first seen, then <clear>; the button shows the time left", async t => {
  await t.set("emotionHoldSeconds", 5);
  const id = await setup(t, { emotion: "happy" });                       // something pinned first: the stopwatch replaces it
  await openList(t);
  await clickMode(t, "smug", "timed");
  let p = await P(t, id);
  t.check("it's shown now, with the length saved (5 s) and no end time yet", p.emotion === "smug" && p.hold === 5, JSON.stringify(p));
  const started = await t.waitFor(t.gm, `St.getState().puppets["${id}"].until`, 9000);
  p = await P(t, id);
  t.check("once it has been seen on the live stage the clock starts: it ends about 5 s later", !!p.until && p.until - Date.now() > 1500 && p.until - Date.now() < 5600 && p.played === true, JSON.stringify({ left: p.until - Date.now(), played: p.played }));
  t.check("the thumbnail's badge shows a stopwatch mark with the time left", await t.gm.ev(`const b = document.querySelector('.pat-thumb[data-id="${id}"] .pat-badge'); return !!b.querySelector(".pat-badge-timer") && /\\d+ s/.test(b.dataset.tooltip)`), await t.gm.ev(`return document.querySelector('.pat-thumb[data-id="${id}"] .pat-badge')?.dataset.tooltip`));
  t.check("…and so does the Emotion button in the right panel", await t.gm.ev(`return !!document.querySelector(".pat-side .pat-emo-timer") && /\\d/.test(document.querySelector(".pat-side .pat-emo-timer").textContent)`));
  const gone = await t.waitFor(t.gm, `St.getState().puppets["${id}"].emotion === ""`, 12000);
  p = await P(t, id);
  t.check("when the time is up the puppet goes back to <clear> (not to the earlier pin)", !!gone && p.hold === 0 && p.until === null, JSON.stringify(p));
  await t.sleep(900);
  const s = me(await t.snap(), id);
  t.check("…on the stage too (nothing drawn)", s.emotion === "" && s.face.expr === 0, JSON.stringify({ e: s.emotion, x: s.face.expr }));
});

test(["PAT-41b", "PAT-41a"], "stopwatch on a puppet that isn't on screen: the clock waits until it appears", async t => {
  await t.set("emotionHoldSeconds", 5);
  await t.set("activateOnFirst", false);
  const id = await t.g(`const id = await S.addPuppet({ img: ${JSON.stringify(FACE)}, label: "Granny" }); await S.toggleEye(id); return id`);   // eye open, stage Stopped
  await t.g(`await S.setEmotionTimed("${id}", "smug"); return true`);
  await t.sleep(7000);
  let p = await P(t, id);
  t.check("while the stage is stopped nothing runs out (no end time, still there)", p.emotion === "smug" && p.until === null && p.hold === 5, JSON.stringify(p));
  await t.g(`await S.showStage(); return true`);
  await t.waitFor(t.gm, `St.getState().puppets["${id}"].until`, 12000);
  p = await P(t, id);
  t.check("it starts counting when the puppet first appears live", !!p.until, JSON.stringify(p));
});

test(["PAT-41b"], "1×: plays the routine once, then the puppet is back exactly as it was; nothing saved; every screen sees it", async t => {
  const id = await setup(t, { emotion: "happy" });
  await t.sleep(3000);                                                    // let 'happy' finish its own plays and be marked played
  const before = JSON.stringify(await P(t, id));
  await openList(t);
  await clickMode(t, "smug", "once");
  await t.sleep(700);
  t.check("the 1× emotion plays on the GM's screen", me(await t.snap(), id).playing === "smug", me(await t.snap(), id).playing);
  t.check("…and on the player's screen", me(await t.psnap(), id).playing === "smug", me(await t.psnap(), id).playing);
  t.check("nothing is saved: the held emotion is still 'happy'", (await P(t, id)).emotion === "happy" && JSON.stringify(await P(t, id)) === before);
  await t.sleep(5500);
  const gm = me(await t.snap(), id), pl = me(await t.psnap(), id);
  t.check("afterwards it's back to 'happy' (its held pose) on both screens", gm.playing === "happy" && gm.faceEmotion === "happy" && pl.playing === "happy", JSON.stringify({ gm: [gm.playing, gm.faceEmotion], pl: pl.playing }));
  // with nothing pinned it goes back to nothing
  await t.g(`await S.setPuppet("${id}", { emotion: "" }); return true`);
  await t.sleep(1500);
  await openList(t);
  await clickMode(t, "smug", "once");
  await t.sleep(700);
  t.check("with nothing pinned, 1× plays…", me(await t.snap(), id).playing === "smug");
  await t.sleep(5500);
  const end = me(await t.snap(), id);
  t.check("…and goes back to no emotion", end.playing === "" && end.faceEmotion === "" && end.face.expr === 0, JSON.stringify({ p: end.playing, f: end.faceEmotion, x: end.face.expr }));
});

test(["PAT-41b"], "overlaps: 1× during a stopwatch leaves its countdown running; any pin or <clear> ends a stopwatch; 1× off screen says so", async t => {
  await t.set("emotionHoldSeconds", 60);
  const id = await setup(t);
  await openList(t);
  await clickMode(t, "tease", "timed");
  await t.waitFor(t.gm, `St.getState().puppets["${id}"].until`, 9000);
  const until = (await P(t, id)).until;
  await openList(t);
  await clickMode(t, "smug", "once");
  await t.sleep(900);
  t.check("1× plays over the stopwatch emotion", me(await t.snap(), id).playing === "smug");
  await t.sleep(5500);
  const p = await P(t, id);
  t.check("…the stopwatch emotion is back and its end time is unchanged (the countdown carried on)", p.emotion === "tease" && p.until === until && me(await t.snap(), id).playing === "tease", JSON.stringify({ p, until }));
  await openList(t);
  await clickMode(t, "unamused", "pin");
  const q = await P(t, id);
  t.check("pinning another emotion ends the stopwatch", q.emotion === "unamused" && q.hold === 0 && q.until === null, JSON.stringify(q));
  await openList(t);
  await clickMode(t, "tease", "timed");
  await t.g(`await S.setPuppet("${id}", { emotion: "" }); return true`);
  const r = await P(t, id);
  t.check("<clear> ends a stopwatch too", r.emotion === "" && r.hold === 0 && r.until === null, JSON.stringify(r));
  await t.g(`await S.toggleEye("${id}"); return true`);                  // off the stage
  await t.sleep(2500);
  await t.clearNotes(t.gm);
  await openList(t);
  await clickMode(t, "smug", "once");
  t.check("1× on a puppet that isn't on screen does nothing, and says so", (await t.notes(t.gm)).some(n => /isn't on screen/.test(n)) && (await P(t, id)).emotion === "", (await t.notes(t.gm)).join(" | "));
});

test(["PAT-41b", "PAT-44b", "PAT-95c", "PAT-65i"], "players (acting): the same buttons in their menu; they count under the shared 10 s timer; the Emotions mute stops them; the order mirrors on the other side", async t => {
  await t.set("activateOnFirst", false);
  await t.set("emotionHoldSeconds", 5);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); await S.showStage(); return id`);   // spot 1: the left edge
  await t.sleep(3500);
  const open = async () => {
    const s = await t.psnap(), r = me(s, hero).rect;
    await t.pl.move(900, 780); await t.sleep(300);
    await t.pl.move(r.x + r.w / 2, r.y + r.h / 2); await t.sleep(700);
    const b = await rect(t.pl, ".pat-player-emo:not([hidden]) .pat-emo-toggle");
    await t.pl.click(b.cx, b.cy); await t.sleep(600);
  };
  await open();
  t.check("the player's menu has the three buttons on its emotions", (await t.p(`return document.querySelectorAll(".pat-player-emo .pat-emo-mode").length`)) >= 3 * 30);
  // the left edge: the submenu opens to the right, so the order is mirrored: 1× · stopwatch · pin · name
  const row = await rect(t.pl, ".pat-player-emo .pat-emo-list .pat-fx-row", 0);
  await t.pl.move(row.cx, row.cy); await t.sleep(600);
  const sub = await t.pl.ev(`const s = document.querySelector(".pat-player-emo .pat-emo-list .pat-fx-row:hover .pat-fx-sub"); const l = s.querySelector(".pat-emo-line"); const r = q => l.querySelector(q).getBoundingClientRect(); const x = q => Math.round(r(q).x); const it = r(".pat-emo-item"), md = r(".pat-emo-modes"); return { side: s.dataset.side, xs: [x('[data-mode="once"]'), x('[data-mode="timed"]'), x('[data-mode="pin"]')], inside: md.x >= it.x - 1 && md.right <= it.right + 1, atLeftEdge: Math.abs(md.x - it.x) < 4 }`);
  t.check("a submenu opening to the RIGHT is mirrored: 1× · stopwatch · pin, inside the name's button at its left edge (1× next to the main list)", sub.side === "right" && sub.xs[0] < sub.xs[1] && sub.xs[1] < sub.xs[2] && sub.inside && sub.atLeftEdge, JSON.stringify(sub));
  // the stopwatch from a top-level row
  const tb = await rect(t.pl, '.pat-player-emo .pat-emo-mode[data-emotion="smug"][data-mode="timed"]');
  await t.pl.click(tb.cx, tb.cy); await t.sleep(1500);
  let p = await P(t, hero);
  t.check("the stopwatch from the player's menu: shown, held for the set time", p.emotion === "smug" && p.hold === 5, JSON.stringify(p));
  t.check("…the list closed", await t.p(`return !document.querySelector(".pat-player-emo .pat-emo-menu.open")`));
  await t.waitFor(t.gm, `St.getState().puppets["${hero}"].emotion === ""`, 14000);
  t.check("…and it clears itself afterwards", (await P(t, hero)).emotion === "" && (await P(t, hero)).hold === 0);
  // A 1× straight after another emotion action: refused (one timer for every emotion action). A refused action doesn't
  // restart the timer, so first let the stopwatch's 10 s run out: then the first 1× plays and the second is refused.
  await t.sleep(10500);
  await open();
  const ob = await rect(t.pl, '.pat-player-emo .pat-emo-mode[data-emotion="tease"][data-mode="once"]');
  await t.pl.click(ob.cx, ob.cy); await t.sleep(600);
  const first = { notes: await t.notes(t.pl), playing: me(await t.snap(), hero).playing, ob: !!ob };
  await t.clearNotes(t.pl);
  await open();
  const obSmug = await rect(t.pl, '.pat-player-emo .pat-emo-mode[data-emotion="smug"][data-mode="once"]');
  await t.pl.click(obSmug.cx, obSmug.cy); await t.sleep(900);
  t.check("(the first 1× plays: the timer had run out)", !first.notes.some(n => /wait/i.test(n)), JSON.stringify(first));
  t.check("a 1× right after is refused by the shared 10 s timer", (await t.notes(t.pl)).some(n => /wait/i.test(n)) && me(await t.snap(), hero).playing !== "smug", JSON.stringify({ first, second: { notes: await t.notes(t.pl), playing: me(await t.snap(), hero).playing, ob: !!obSmug } }));
  await t.sleep(10500);
  await open();
  const ob2 = await rect(t.pl, '.pat-player-emo .pat-emo-mode[data-emotion="tease"][data-mode="once"]');
  await t.pl.click(ob2.cx, ob2.cy); await t.sleep(1200);
  t.check("after the timer, their 1× plays (for everyone) and saves nothing", me(await t.snap(), hero).playing === "tease" && (await P(t, hero)).emotion === "");
  await t.sleep(5000);
  await t.g(`SP.setPlayerMute("emotions", true); return true`);
  await t.sleep(900);
  await t.pl.move(900, 780); await t.sleep(400);
  const s2 = me(await t.psnap(), hero).rect;
  await t.pl.move(s2.x + s2.w / 2, s2.y + s2.h / 2); await t.sleep(800);
  t.check("the Emotions mute removes the whole menu, buttons included", !(await rect(t.pl, ".pat-player-emo:not([hidden]) .pat-emo-toggle")));
});

test(["PAT-41b", "PAT-44a"], "clicking an emotion's name (or a group's row) plays it once (1×); while the stage is stopped it is kept instead; <clear> removes", async t => {
  const id = await setup(t);
  await openList(t);
  const smug = await rect(t.gm, '.pat-side .pat-emo-item[data-emotion="smug"]');
  await t.gm.click(smug.cx, smug.cy); await t.sleep(700);
  t.check("a name click on the live stage plays it (1×)", me(await t.snap(), id).playing === "smug", me(await t.snap(), id).playing);
  t.check("…and saves nothing", (await P(t, id)).emotion === "", JSON.stringify(await P(t, id)));
  await t.sleep(5500);
  t.check("…and it goes back to no emotion", me(await t.snap(), id).playing === "");
  // a group's own row plays the group's main emotion once
  await openList(t);
  const row = await rect(t.gm, '.pat-side .pat-emo-list > .pat-fx-row > .pat-emo-item[data-emotion="anger"]');
  await t.gm.click(row.cx, row.cy); await t.sleep(700);
  t.check("a group's row plays its main emotion once (Anger)", me(await t.snap(), id).playing === "anger" && (await P(t, id)).emotion === "", me(await t.snap(), id).playing);
  await t.sleep(6000);
  // stopped stage: nothing is on screen to play, so the click keeps it (as before)
  await t.g(`await S.hideStage(); return true`); await t.sleep(800);
  await openList(t);
  const smug2 = await rect(t.gm, '.pat-side .pat-emo-item[data-emotion="smug"]');
  await t.gm.click(smug2.cx, smug2.cy); await t.sleep(600);
  t.check("with the stage stopped a name click keeps the emotion", (await P(t, id)).emotion === "smug", JSON.stringify(await P(t, id)));
  await openList(t);
  const clr = await rect(t.gm, '.pat-side .pat-emo-item[data-emotion=""]');
  await t.gm.click(clr.cx, clr.cy); await t.sleep(600);
  t.check("<clear> removes it", (await P(t, id)).emotion === "", JSON.stringify(await P(t, id)));
});

test(["PAT-41c", "PAT-41a", "PAT-41b", "PAT-35i"], "a disabled emotion icon shows nothing by any route: pin and stopwatch are saved and a 1× waits (each with a warning); one slot; turning the icon on shows the saved emotion and plays a waiting 1×", async t => {
  const id = await setup(t);
  const off = () => t.g(`return !!St.getState().puppets["${id}"].emotionOff`);
  const once = () => t.g(`return St.getState().puppets["${id}"].once ?? ""`);
  await t.g(`await S.setPuppet("${id}", { emotion: "happy" }); await S.toggleEmotion("${id}"); window.__warn = 0; const o = ui.notifications.warn.bind(ui.notifications); ui.notifications.warn = (...a) => { window.__warn++; return o(...a); }; return true`);
  await t.sleep(1200);
  t.check("the icon is off and nothing is playing", (await off()) && me(await t.snap(), id).playing === "", me(await t.snap(), id).playing);
  await openList(t); await clickMode(t, "smug", "timed"); await t.sleep(600);
  let p = await P(t, id);
  t.check("stopwatch: saved, and the icon stays off", p.emotion === "smug" && p.hold > 0 && (await off()), JSON.stringify(p));
  await t.sleep(3500);
  p = await P(t, id);
  t.check("…its countdown has not started (nothing has been shown)", p.until === null && me(await t.snap(), id).playing === "", JSON.stringify(p));
  await openList(t); await clickMode(t, "unamused", "pin"); await t.sleep(600);
  p = await P(t, id);
  t.check("pin: saved, the icon stays off, nothing shows", p.emotion === "unamused" && (await off()) && me(await t.snap(), id).playing === "", JSON.stringify(p));
  await openList(t); await clickMode(t, "tease", "once"); await t.sleep(900);
  t.check("1× is staged: it waits on the puppet, nothing plays, the pinned emotion is untouched", me(await t.snap(), id).playing === "" && (await once()) === "tease" && (await P(t, id)).emotion === "unamused", `${await once()} / ${me(await t.snap(), id).playing}`);
  await openList(t);
  const smug = await rect(t.gm, '.pat-side .pat-emo-item[data-emotion="smug"]');
  await t.gm.click(smug.cx, smug.cy); await t.sleep(700);
  t.check("a name click is a 1× too: it replaces the waiting one (one slot), still nothing plays", (await once()) === "smug" && me(await t.snap(), id).playing === "", await once());
  const warned = await t.g(`return window.__warn`);
  t.check("every one of those gave a warning (stopwatch, pin, 1×, name click)", warned >= 4, String(warned));
  await openList(t); await clickMode(t, "tease", "pin"); await t.sleep(600);
  t.check("choosing another emotion replaces the waiting 1× (it's gone)", (await once()) === "" && (await P(t, id)).emotion === "tease", await once());
  await openList(t); await clickMode(t, "smug", "once"); await t.sleep(600);
  t.check("a 1× is waiting again", (await once()) === "smug");
  await t.g(`await S.toggleEmotion("${id}"); return true`);
  const done = await t.waitFor(t.gm, `St.getState().puppets["${id}"].once === ""`, 14000);
  t.check("turning the icon on shows the pinned emotion and plays the waiting 1× once, which then clears", !(await off()) && !!done);
  await t.sleep(5500);
  t.check("afterwards the puppet shows the pinned emotion (Tease)", me(await t.snap(), id).playing === "tease", me(await t.snap(), id).playing);
});

test(["PAT-41c", "PAT-41b"], "a stopwatch staged under a disabled icon starts counting only when the icon is turned on, then clears itself", async t => {
  const id = await setup(t);
  await t.g(`await S.setPuppet("${id}", { emotion: "happy" }); await S.toggleEmotion("${id}"); return true`);
  await t.sleep(1200);
  await openList(t); await clickMode(t, "smug", "timed"); await t.sleep(600);
  await t.sleep(4000);
  let p = await P(t, id);
  t.check("while the icon is off the countdown has not started", p.emotion === "smug" && p.hold > 0 && p.until === null, JSON.stringify(p));
  await t.g(`await S.toggleEmotion("${id}"); return true`);
  const started = await t.waitFor(t.gm, `St.getState().puppets["${id}"].until > Date.now()`, 15000);
  t.check("turning the icon on shows it and starts the countdown", !!started && me(await t.snap(), id).playing === "smug");
  await t.set("emotionHoldSeconds", 5);
  await t.g(`await S.setEmotionTimed("${id}", "smug"); return true`);
  const gone = await t.waitFor(t.gm, `St.getState().puppets["${id}"].emotion === ""`, 20000);
  t.check("when the time is up it clears itself", !!gone);
});

test(["PAT-41c"], "the saved emotion is the new one: Happy showing, icon off, pin Unamused, icon on → only Unamused plays; Happy never plays again", async t => {
  const id = await setup(t, { emotion: "happy" });
  t.check("(Happy is showing first)", me(await t.snap(), id).playing === "happy", me(await t.snap(), id).playing);
  await t.g(`await S.toggleEmotion("${id}"); return true`);
  await t.sleep(1200);
  t.check("(the icon is off and nothing shows)", me(await t.snap(), id).playing === "");
  await openList(t); await clickMode(t, "unamused", "pin"); await t.sleep(700);
  t.check("pinning Unamused with the icon off replaces Happy (one slot)", (await P(t, id)).emotion === "unamused", JSON.stringify(await P(t, id)));
  // Watch every frame-ish (50 ms) on the GM's screen and the player's for 6 s from the moment the icon goes on.
  const watch = `const seen = new Set(); const end = Date.now() + 6000;
    while ( Date.now() < end ) { const p = R.stageSnapshot().puppets.find(x => x.id === "${id}"); if ( p ) { seen.add("play:" + p.playing); seen.add("emo:" + p.emotion); seen.add("face:" + p.faceEmotion); } await new Promise(r => setTimeout(r, 50)); }
    return [...seen]`;
  const [gm, pl] = await Promise.all([t.g(watch), t.p(watch), t.g(`await S.toggleEmotion("${id}"); return true`)]);
  const happy = list => list.filter(x => /happy/.test(x));
  t.check("on the GM's screen Happy never plays (not its effect, not its face)", !happy(gm).length, gm.join(", "));
  t.check("on the player's screen Happy never plays either", !happy(pl).length, pl.join(", "));
  t.check("Unamused plays on both", gm.includes("play:unamused") && pl.includes("play:unamused"), `${gm.join(", ")} / ${pl.join(", ")}`);
  t.check("afterwards the puppet shows Unamused", me(await t.snap(), id).playing === "unamused" && (await P(t, id)).emotion === "unamused");
});
