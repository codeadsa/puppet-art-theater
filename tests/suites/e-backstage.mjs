// Backstage: layout, thumbnails, menus, selection, drag, emotion picker, right panel, lifetime (§4, §8: PAT-32, 34*, 35d/g, 44a, 70, 71).
import { test, suite } from "../lib/harness.mjs";
import { BASE } from "../lib/drv.mjs";
suite("e-backstage");

const rect = (t, sel, i = 0) => t.g(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})][${i}]; if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, right: b.right, bottom: b.bottom }`);
const clickSel = async (t, sel, i = 0, opts = {}) => { const r = await rect(t, sel, i); if ( !r ) throw new Error(`nothing to click: ${sel}`); await t.gm.click(r.cx, r.cy, opts); await t.sleep(350); return r; };
const open = async t => { await t.g(`await api.openBackstage(); return true`); await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-spots")`, 8000); await t.sleep(700); };
const fixture = async (t, n = 3, extra = "") => {
  await t.set("activateOnFirst", false);
  const ids = await t.addPuppets(n);
  if ( extra ) await t.g(extra.replace(/\$IDS/g, JSON.stringify(ids)));
  await open(t);
  return ids;
};

test(["PAT-32", "PAT-34c", "PAT-71", "PAT-71a", "PAT-30"], "layout: 6 spot columns, 64×64 thumbnails, corner icons half off the picture, queue builds upward", async t => {
  const ids = await fixture(t, 7, `await S.toggleEye($IDS[0]); await S.setPuppet($IDS[0], { emotion: "happy" }); return true`);   // 7th queues with the 1st in spot 1
  const win = await rect(t, "#puppet-art-theater-backstage");
  t.check("PAT-70/71: opens 1330 px wide (the default, also its minimum)", Math.abs(win.w - 1330) < 2, String(win.w));
  const heads = await t.g(`return [...document.querySelectorAll(".pat-backstage .pat-spot h3")].map(h => h.textContent.replace(/\\s+/g, " ").trim())`);
  t.check("six columns, each headed 'Spot n' with its count out of 4", heads.length === 6 && /Spot 1.*2\/4/.test(heads[0]) && /Spot 6.*1\/4/.test(heads[5]), heads.join(" | "));
  const th = await rect(t, ".pat-thumb", 0);
  t.check("PAT-32: thumbnail is 64×64", Math.abs(th.w - 64) < 1 && Math.abs(th.h - 64) < 1, `${th.w}×${th.h}`);
  const img = await rect(t, ".pat-thumb > img", 0), eye = await rect(t, ".pat-thumb .pat-eye", 0), rm = await rect(t, ".pat-thumb .pat-remove", 0);
  const sp = await rect(t, ".pat-thumb .pat-spotlight", 0), tk = await rect(t, ".pat-thumb .pat-talk", 0), bd = await rect(t, ".pat-thumb .pat-badge", 0);
  t.check("PAT-34c: corner icons are 20×20", [eye, rm, sp, tk].every(r => Math.abs(r.w - 20) < 1 && Math.abs(r.h - 20) < 1), JSON.stringify([eye.w, rm.w, sp.w, tk.w]));
  const near = (a, bx, by) => Math.abs(a.cx - bx) <= 3 && Math.abs(a.cy - by) <= 3;
  t.check("eye: top left, centred on the picture's corner (half off)", near(eye, img.x, img.y), `${eye.cx},${eye.cy} vs ${img.x},${img.y}`);
  t.check("red ⓧ: top right", near(rm, img.right, img.y));
  t.check("spotlight: bottom left", near(sp, img.x, img.bottom));
  t.check("talk: bottom right", near(tk, img.right, img.bottom));
  t.check("emotion badge: top centre, about 20 px", Math.abs(bd.cx - img.cx) <= 3 && Math.abs(bd.cy - img.y) <= 3 && bd.w >= 18 && bd.w <= 24, `${bd.w}px at ${bd.cx - img.cx}`);
  const q = await t.g(`const q = document.querySelector(".pat-backstage .pat-spot .pat-queue"); const ws = [...q.querySelectorAll(".pat-thumbwrap")].map(w => w.getBoundingClientRect().y); return { ws, dir: getComputedStyle(q).flexDirection }`);
  t.check("the queue builds upward: the first puppet is at the bottom, the later one above it", q.ws.length === 2 && q.ws[0] > q.ws[1] && q.dir === "column-reverse", JSON.stringify(q));
  const fit = await t.g(`const el = document.querySelector(".pat-backstage .pat-spots"); return { sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight }`);
  t.check("all 6 × 5 thumbnails are visible with no scrolling", fit.sw <= fit.cw + 1 && fit.sh <= fit.ch + 1, JSON.stringify(fit));
  await t.shot(t.gm, "e-layout.png");
});

test(["PAT-71", "PAT-35g", "PAT-35d"], "bottom panel: items and their order, on one line; Hide and Clear menu contents", async t => {
  await fixture(t, 1);
  const items = await t.g(`const f = document.querySelector(".pat-backstage .pat-bottom"); return [...f.children].filter(c => !c.classList.contains("pat-sep")).map(c => { const b = c.getBoundingClientRect(); return { text: c.textContent.replace(/\\s+/g, " ").trim().split(" ").slice(0, 3).join(" "), y: b.y, h: b.height } })`);
  const names = items.map(i => i.text);
  t.info("bottom panel while Stopped, left to right: " + names.join(" · "));
  const has = n => names.some(x => x.startsWith(n));
  t.check("PAT-35h Stopped: Go live is there; Hide and Freeze are not", has("Go live") && !has("Hide") && !has("Freeze"), names.join(" · "));
  t.check("PAT-71: the stage status pill reads 'Stopped'", await t.g(`return document.querySelector(".pat-backstage .pat-pill").textContent.trim()`) === "Stopped");
  const order0 = ["Go live", "Sneak Peek", "Remove", "Mute players", "Puppet transition", "Speed", "Cut-out edge"];
  const idx0 = order0.map(o => names.findIndex(n => n.startsWith(o)));
  t.check("Stopped: every control is there, in the spec's order", idx0.every(i => i >= 0) && idx0.every((v, i) => i === 0 || v > idx0[i - 1]), idx0.join(","));
  // PAT-35h Showing: Show stage goes, Pause and Hide appear
  await t.g(`await S.showStage(); return true`);
  await t.sleep(900);
  const items2 = await t.g(`const f = document.querySelector(".pat-backstage .pat-bottom"); return [...f.children].filter(c => !c.classList.contains("pat-sep")).map(c => { const b = c.getBoundingClientRect(); return { text: c.textContent.replace(/\\s+/g, " ").trim().split(" ").slice(0, 3).join(" "), y: b.y, h: b.height } })`);
  const names2 = items2.map(i => i.text);
  t.info("bottom panel while Showing: " + names2.join(" · "));
  const order = ["Freeze", "Hide", "Remove", "Mute players", "Puppet transition", "Speed", "Cut-out edge"];
  t.check("PAT-35h Live: no Sneak Peek (Preview) button (nothing to preview while Live)", !names2.some(n => n.startsWith("Sneak Peek")), names2.join(" · "));
  const idx = order.map(o => names2.findIndex(n => n.startsWith(o)));
  t.check("PAT-35h Live: Go live is gone; Freeze, Hide and the rest (no Preview) are there, in the spec's order", !names2.some(n => n.startsWith("Go live")) && idx.every(i => i >= 0) && idx.every((v, i) => i === 0 || v > idx[i - 1]), idx.join(",") + " | " + names2.join(" · "));
  // Frozen: Sneak Peek sits between Go live and Return to frozen
  await t.g(`await S.pauseStage(); return true`); await t.sleep(700);
  const names3 = await t.g(`return [...document.querySelector(".pat-backstage .pat-bottom").children].filter(c => !c.classList.contains("pat-sep")).map(c => c.textContent.replace(/\\s+/g, " ").trim())`);
  const i3 = ["Go live", "Sneak Peek", "Return to frozen"].map(o => names3.findIndex(n => n.startsWith(o)));
  t.check("Frozen: Go live · Sneak Peek · Return to frozen, side by side in that order", i3.every(v => v >= 0) && (i3[1] === i3[0] + 1) && (i3[2] === i3[1] + 1), names3.join(" · "));
  await t.g(`await S.showStage(); return true`); await t.sleep(700);
  const line = items2.every(i => i.y < items2[0].y + items2[0].h + 10 && i.y + i.h > items2[0].y - 30);
  t.check("all on one line (no wrapping)", line, JSON.stringify(items2.map(i => Math.round(i.y))));
  const menu = async name => t.g(`return [...document.querySelectorAll('.pat-menu[data-menu="${name}"] .pat-menu-items > button, .pat-menu[data-menu="${name}"] .pat-menu-items > .pat-menu-row > button')].map(b => b.textContent.replace(/\\s+/g, " ").trim())`);
  const hide = await menu("hide"), clear = await menu("clear");
  t.check("PAT-35g: Hide menu = Hide puppets · Hide all", JSON.stringify(hide) === JSON.stringify(["Hide puppets", "Hide all"]), hide.join(" | "));
  t.check("PAT-35d: Remove menu = Emotions · Spotlights · Puppets · Backdrops · Remove all (least to most drastic)", JSON.stringify(clear) === JSON.stringify(["Emotions", "Spotlights", "Puppets", "Backdrops", "Remove all"]), clear.join(" | "));
  t.info("PAT-86 Copy as Playbill isn't in this panel yet (Phase 4: Playbills)");
});

test(["PAT-35d", "PAT-35g"], "menus: rest 100 ms or click to open upward; close on leave, choice, Esc or a click elsewhere; the last item sits over the button", async t => {
  await fixture(t, 1);
  await t.g(`await S.showStage(); return true`);                         // the Hide menu is only there while Showing (PAT-35h)
  await t.sleep(900);
  const state = name => t.g(`const m = document.querySelector('.pat-backstage .pat-menu[data-menu="${name}"]'); const it = m.querySelector(".pat-menu-items"); const b = it.getBoundingClientRect(); return { open: m.classList.contains("open"), visible: b.width > 0 && getComputedStyle(it).display !== "none", itemsBottom: b.bottom, itemsTop: b.top }`);
  const btn = await rect(t, '.pat-menu[data-menu="clear"] .pat-menu-toggle');
  // Time it inside the page (each remote check is slower than the 100 ms being measured)
  await t.gm.ev(`window.__t = {}; const m = document.querySelector('.pat-backstage .pat-menu[data-menu="clear"]'); document.addEventListener("pointerover", e => { if ( e.target.closest?.('.pat-menu[data-menu="clear"]') && !window.__t.over ) window.__t.over = performance.now(); }, true); new MutationObserver(() => { if ( m.classList.contains("open") && !window.__t.open ) window.__t.open = performance.now(); }).observe(m, { attributes: true }); return true`);
  await t.gm.move(btn.cx, btn.cy);
  await t.sleep(600);
  const timing = await t.gm.ev(`return window.__t`);
  t.check("it opens about 100 ms after the mouse comes to rest on the button (not instantly, not slowly)", timing.over && timing.open && (timing.open - timing.over) >= 70 && (timing.open - timing.over) <= 300, JSON.stringify(timing));
  let s = await state("clear");
  t.check("resting on the button opens it (after ~100 ms)", s.open && s.visible);
  t.check("it opens UPWARD (items are above the button)", s.itemsBottom <= btn.y + btn.h + 12 && s.itemsTop < btn.y, `${s.itemsBottom} vs ${btn.y}`);
  const last = await t.g(`const items = [...document.querySelectorAll('.pat-backstage .pat-menu[data-menu="clear"] .pat-menu-items button')]; const b = items.at(-1).getBoundingClientRect(); return { cx: b.x + b.width / 2, cy: b.y + b.height / 2, x: b.x, y: b.y, w: b.width, h: b.height, text: items.at(-1).textContent.trim() }`);
  t.check("the last choice (Remove all) sits exactly over the menu button (quick shortcut)", last.text === "Remove all" && Math.abs(last.cy - btn.cy) < 6 && last.x <= btn.cx && last.x + last.w >= btn.cx, JSON.stringify({ last, btn }));
  await t.gm.move(900, 300);
  await t.sleep(900);
  t.check("it closes when the mouse leaves", !(await state("clear")).open);
  await t.gm.click(btn.cx, btn.cy);
  await t.sleep(300);
  t.check("a click opens it", (await state("clear")).open);
  await t.gm.key("Escape");
  await t.sleep(300);
  const bsOpen = () => t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage" && a.rendered)`);
  const stillOpen = await bsOpen();
  t.check("Esc closes the menu WITHOUT also closing the Backstage window (the window is gone after Esc)", stillOpen);
  if ( !stillOpen ) { await open(t); }
  await t.gm.click(btn.cx, btn.cy); await t.sleep(300);
  await t.gm.click(900, 300);
  await t.sleep(300);
  t.check("a click elsewhere closes it", !(await state("clear")).open);
  // Hide menu: Hide puppets, as a real click on the item (the Hide menu is only there while Showing, PAT-35h)
  await t.g(`await S.showStage(); await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector('.pat-menu[data-menu="hide"] .pat-menu-toggle')`, 6000);
  const hb = await rect(t, '.pat-menu[data-menu="hide"] .pat-menu-toggle');
  await t.gm.click(hb.cx, hb.cy); await t.sleep(400);
  const hp = await rect(t, '.pat-menu[data-menu="hide"] [data-action="togglePuppetsHidden"]');
  await t.gm.click(hp.cx, hp.cy); await t.sleep(500);
  t.check("choosing 'Hide puppets' works and closes the menu", (await t.state()).puppetsHidden === "all" && !(await state("hide")).open);
  t.check("the item now reads 'Show puppets' and Backstage says 'Puppets hidden'", await t.g(`return document.querySelector('.pat-menu[data-menu="hide"] [data-action="togglePuppetsHidden"]').textContent.includes("Show puppets") && !!document.querySelector(".pat-spots.puppets-hidden")`));
});

test(["PAT-34", "PAT-34a", "PAT-34f", "PAT-34c", "PAT-34d", "PAT-53b", "PAT-51"], "thumbnail clicks: select, double-click toggles the eye (not on corner icons), icons, remove", async t => {
  const ids = await fixture(t, 3);
  const th = i => `.pat-thumb[data-id="${ids[i]}"]`;
  await clickSel(t, th(0));
  t.check("a click selects the thumbnail (outline) and shows its panel", await t.g(`const th = document.querySelector('.pat-thumb[data-id="${ids[0]}"]'); return th.classList.contains("selected") && !!document.querySelector(".pat-side input[name=mirror]")`));
  t.check("…and nothing else happens (eye still closed, nobody talks)", (await t.state()).puppets[ids[0]].eye === false && (await t.g(`return SP.heldSpeaker()`)) === null);
  await t.gm.dblclick((await rect(t, th(0))).cx, (await rect(t, th(0))).cy); await t.sleep(500);
  t.check("double-click on the picture opens the eye", (await t.state()).puppets[ids[0]].eye === true);
  const sp = await rect(t, `${th(0)} .pat-spotlight`);
  await t.gm.dblclick(sp.cx, sp.cy); await t.sleep(500);
  t.check("double-clicking a corner icon doesn't toggle the eye", (await t.state()).puppets[ids[0]].eye === true);
  await clickSel(t, `${th(0)} .pat-eye`);
  t.check("the eye icon closes it", (await t.state()).puppets[ids[0]].eye === false);
  await clickSel(t, `${th(1)} .pat-spotlight`);
  t.check("the spotlight icon toggles the spotlight, without selecting", (await t.state()).puppets[ids[1]].spotlight === true && !(await t.g(`return document.querySelector('.pat-thumb[data-id="${ids[1]}"]').classList.contains("selected")`)));
  await clickSel(t, `${th(2)} .pat-remove`);
  t.check("ⓧ removes the puppet with no confirmation", !(await t.state()).puppets[ids[2]] && (await t.confirms()).length === 0);
});

test(["PAT-51", "PAT-51a", "PAT-51b", "PAT-34c"], "talk toggle: hold, release, quick show-and-talk (Shift = disable all others)", async t => {
  const ids = await fixture(t, 3);                         // spots 1, 6, 2
  await t.g(`await S.toggleEye(${JSON.stringify(ids[0])}); await S.toggleEye(${JSON.stringify(ids[1])}); return true`);
  await t.sleep(500);
  await clickSel(t, `.pat-thumb[data-id="${ids[0]}"] .pat-talk`);
  t.check("clicking talk on an enabled puppet holds it", await t.g(`return SP.heldSpeaker()`) === ids[0]);
  await clickSel(t, `.pat-thumb[data-id="${ids[1]}"] .pat-talk`);
  t.check("clicking another's talk moves the hold", await t.g(`return SP.heldSpeaker()`) === ids[1]);
  await clickSel(t, `.pat-thumb[data-id="${ids[1]}"] .pat-talk`);
  t.check("clicking it again releases (stops at once)", await t.g(`return SP.heldSpeaker()`) === null);
  await clickSel(t, `.pat-thumb[data-id="${ids[2]}"] .pat-talk`);
  let s = await t.state();
  t.check("PAT-51b: talk on a disabled puppet enables it and holds it", s.puppets[ids[2]].eye === true && (await t.g(`return SP.heldSpeaker()`)) === ids[2]);
  t.check("…a plain click leaves the other spots' puppets alone", s.puppets[ids[0]].eye === true && s.puppets[ids[1]].eye === true);
  await t.g(`await S.toggleEye(${JSON.stringify(ids[2])}); return true`);
  await clickSel(t, `.pat-thumb[data-id="${ids[2]}"] .pat-talk`, 0, { modifiers: 8 });
  s = await t.state();
  t.check("Shift-click disables every other puppet on the stage (solo close-up)", s.puppets[ids[2]].eye === true && !s.puppets[ids[0]].eye && !s.puppets[ids[1]].eye, JSON.stringify(Object.values(s.puppets).map(p => p.eye)));
  t.check("…and it doesn't change the stage state", s.stage === "stopped");
});

test(["PAT-34e", "PAT-42"], "emotion badge: shown for an emotion, toggles hide/show, never selects", async t => {
  const ids = await fixture(t, 2, `await S.setPuppet($IDS[0], { emotion: "love" }); return true`);
  t.check("PAT-42: a puppet with an emotion shows its badge; one without shows none", (await rect(t, `.pat-thumb[data-id="${ids[0]}"] .pat-badge`)) && !(await rect(t, `.pat-thumb[data-id="${ids[1]}"] .pat-badge`)));
  await clickSel(t, `.pat-thumb[data-id="${ids[0]}"] .pat-badge`);
  let p = (await t.state()).puppets[ids[0]];
  t.check("clicking the badge hides the emotion (choice kept)", p.emotionOff === true && p.emotion === "love");
  t.check("…and it greys out, and never selects the thumbnail", await t.g(`const b = document.querySelector('.pat-thumb[data-id="${ids[0]}"] .pat-badge'); return b.classList.contains("off") && !b.closest(".pat-thumb").classList.contains("selected")`));
  await clickSel(t, `.pat-thumb[data-id="${ids[0]}"] .pat-badge`);
  p = (await t.state()).puppets[ids[0]];
  t.check("clicking again shows it (and it will play again)", p.emotionOff === false && p.played === false);
});

test(["PAT-44a", "PAT-40"], "Emotion picker: <clear> first, rows A–Z, groups open a submenu mildest → strongest, list stays in the window", async t => {
  const ids = await fixture(t, 1);
  await clickSel(t, `.pat-thumb[data-id="${ids[0]}"]`);
  const tog = await rect(t, ".pat-side .pat-emo-toggle");
  await t.gm.move(tog.cx, tog.cy); await t.sleep(600);
  t.check("resting on the button opens the list", await t.g(`return document.querySelector(".pat-side .pat-emo-menu").classList.contains("open")`));
  const rows = await t.g(`return [...document.querySelectorAll(".pat-side .pat-emo-list > .pat-emo-item, .pat-side .pat-emo-list > .pat-fx-row > .pat-emo-item")].map(b => b.textContent.replace(/\\s+/g, " ").trim())`);
  t.check("No emotion (<clear>) is the first entry", /no emotion/i.test(rows[0]), rows[0]);
  const names = rows.slice(1);
  const sorted = [...names].sort((a, b) => a.localeCompare(b));
  t.check("then the rows run A to Z", JSON.stringify(names) === JSON.stringify(sorted), names.join(", "));
  const win = await rect(t, "#puppet-art-theater-backstage"), list = await rect(t, ".pat-side .pat-emo-list");
  t.check("the list stays inside the Backstage window", list.x >= win.x - 1 && list.right <= win.right + 1 && list.y >= win.y - 1 && list.bottom <= win.bottom + 1, JSON.stringify({ win: [win.x, win.y, win.right, win.bottom], list: [list.x, list.y, list.right, list.bottom] }));
  const row = await rect(t, ".pat-side .pat-emo-list .pat-fx-row", 0);
  await t.gm.move(row.cx, row.cy); await t.sleep(500);
  const sub = await t.g(`const r = document.querySelector(".pat-side .pat-emo-list .pat-fx-row:hover .pat-fx-sub"); return r ? [...r.querySelectorAll(".pat-emo-item")].map(b => b.textContent.replace(/\\s+/g, " ").trim()) : null`);
  t.check("hovering a group row opens its submenu", !!sub && sub.length >= 2, JSON.stringify(sub));
  t.check("the first group (Anger) lists Annoyed · Mad · Anger · Rage mildest to strongest", JSON.stringify(sub) === JSON.stringify(["Annoyed", "Mad", "Anger", "Rage"]), JSON.stringify(sub));
  const item = await t.g(`const b = [...document.querySelectorAll(".pat-side .pat-emo-list .pat-fx-row:hover .pat-fx-sub .pat-emo-mode[data-mode=pin]")].at(-1); const r = b.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }`);
  await t.gm.click(item.cx, item.cy); await t.sleep(600);
  t.check("pinning Rage sets it, closes the list, and the button shows it", (await t.state()).puppets[ids[0]].emotion === "rage" && /Rage/.test(await t.g(`return document.querySelector(".pat-side .pat-emo-toggle").textContent`)) && !(await t.g(`return document.querySelector(".pat-side .pat-emo-menu").classList.contains("open")`)));
  await t.shot(t.gm, "e-emotion-picker.png");
});

test(["PAT-71", "PAT-34f", "PAT-21d", "PAT-46b", "PAT-48", "PAT-24"], "right panel: source, emotion, Mirror, Label, Hide label, Face features, Half body", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`return await S.addPuppet(api.sourceFromToken(tokOf("Hero One")))`);
  const plain = (await t.addPuppets(1, { prefix: "Plain" }))[0];
  await open(t);
  await clickSel(t, `.pat-thumb[data-id="${hero}"]`);
  const panel = () => t.g(`const s = document.querySelector(".pat-side"); return { who: s.querySelector(".pat-who")?.textContent.trim(), link: !!s.querySelector(".pat-actor-link"), emo: !!s.querySelector(".pat-emo-menu"), mirror: !!s.querySelector("[name=mirror]"), label: s.querySelector("[name=label]")?.value, ph: s.querySelector("[name=label]")?.placeholder, hide: !!s.querySelector("[name=hideLabel]"), face: !!s.querySelector("[name=faceFeatures]"), half: !!s.querySelector("[name=halfBody]"), faceCtl: !!s.querySelector("[name=faceFeatures], [name=halfBody], [data-action=markFace], .pat-hint") }`);
  let p = await panel();
  t.check("an actor puppet: 'From an actor:' with the actor's true name as a link", /actor/i.test(p.who) && p.link, JSON.stringify(p));
  t.check("has emotion picker, Mirror, Label, Hide label and the face controls (checkboxes, or Mark face… when no face is found: PAT-46c)", p.emo && p.mirror && p.hide && p.faceCtl, JSON.stringify(p));
  t.check("PAT-21d: the Label field starts empty with the automatic label (token name) as its placeholder", p.label === "" && p.ph === "Hero One", JSON.stringify([p.label, p.ph]));
  await clickSel(t, `.pat-thumb[data-id="${plain}"]`);
  p = await panel();
  t.check("a plain image says it came from an image, no actor link", !p.link && /image/i.test(p.who), p.who);
  const lab = await rect(t, ".pat-side [name=label]");
  await t.gm.click(lab.cx, lab.cy);
  await t.gm.key("X"); await t.gm.key("y");
  await t.g(`document.querySelector(".pat-side [name=label]").dispatchEvent(new Event("change", { bubbles: true })); return true`);
  await t.sleep(500);
  t.check("typing in Label saves it as the puppet's own label", (await t.state()).puppets[plain].label === "Xy", String((await t.state()).puppets[plain].label));
  await clickSel(t, ".pat-side [name=mirror]");
  t.check("Mirror saves", (await t.state()).puppets[plain].mirror === true);
  await clickSel(t, ".pat-side [name=hideLabel]");
  t.check("Hide label saves", (await t.state()).puppets[plain].hideLabel === true);
  await t.set("faceFeatures", false);
  await t.sleep(800);
  await clickSel(t, `.pat-thumb[data-id="${hero}"]`);
  p = await panel();
  t.check("PAT-46a: with Face features off, the Face features and Half body checkboxes are hidden", !p.face && !p.half, JSON.stringify(p));
});

test(["PAT-33", "PAT-33a"], "drag to arrange in Backstage: any spot and position; full spots show red and refuse", async t => {
  await t.set("activateOnFirst", false);
  const ids = await t.addPuppets(24);
  await open(t);
  const drag = (from, spot, y) => t.g(`const th = document.querySelector('.pat-thumb[data-id="${from}"]'); const dt = new DataTransfer(); const spot = document.querySelector('.pat-spot[data-spot="${spot}"]'); const r = spot.getBoundingClientRect();
    const fire = (el, type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.x + r.width / 2, clientY: ${y ?? "r.y + 40"} }));
    fire(th, "dragstart"); fire(spot, "dragover"); const over = { over: spot.classList.contains("over"), bad: spot.classList.contains("bad"), marker: !!spot.querySelector(".pat-drop-marker") }; fire(spot, "drop"); fire(th, "dragend"); return over`);
  const s0 = await t.state();
  const fromSpot2 = s0.spots[1][0];
  const full = await drag(fromSpot2, 0);
  t.check("dropping on a full spot from another spot: marker turns red", full.bad === true && full.marker === true, JSON.stringify(full));
  await t.sleep(500);
  t.check("…and the drop is refused", (await t.state()).spots[0].length === 4 && !(await t.state()).spots[0].includes(fromSpot2));
  // free a place in spot 3 and drag there with a green marker
  await t.g(`await S.removePuppet(${JSON.stringify(s0.spots[2][0])}); return true`);
  await t.sleep(500);
  const ok = await drag(fromSpot2, 2);
  t.check("dropping on a spot with room: green marker shows where it lands", ok.over === true && ok.marker === true, JSON.stringify(ok));
  await t.sleep(600);
  t.check("…and it lands there", (await t.state()).spots[2].includes(fromSpot2));
});

test(["PAT-70"], "Backstage remembers it was open across F5; closing keeps it closed; size and position are remembered", async t => {
  await t.set("activateOnFirst", false);
  await open(t);
  await t.g(`const a = [...foundry.applications.instances.values()].find(a => a.constructor.name === "Backstage"); a.setPosition({ left: 120, top: 60, width: 1100, height: 700 }); return true`);
  await t.sleep(300);
  const narrow = await t.g(`return foundry.applications.instances.get(MOD + "-backstage").position.width`);
  t.check("it can't be made narrower than its minimum width (1330: the bottom panel stays on one row)", narrow === 1330, String(narrow));
  await t.g(`const a = [...foundry.applications.instances.values()].find(a => a.constructor.name === "Backstage"); a.setPosition({ left: 120, top: 60, width: 1400, height: 700 }); return true`);
  await t.sleep(1200);
  const saved = await t.g(`return game.settings.get(MOD, "backstagePosition")`);
  t.check("its position and size are saved (client setting)", saved.width === 1400 && saved.left === 120, JSON.stringify(saved));
  const reload = async () => { await t.gm.go(`${BASE}/game`); await t.gm.until("window.game?.ready === true", 120000); await t.sleep(3000); };
  await reload();
  const reopened = await t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage" && a.rendered)`);
  t.check("after F5 it opens again", reopened);
  const pos = await t.g(`const a = [...foundry.applications.instances.values()].find(a => a.constructor.name === "Backstage"); return a ? { l: a.position.left, t: a.position.top, w: a.position.width, h: a.position.height } : null`);
  t.check("…in the same place and size", pos && pos.w === 1400 && pos.l === 120 && pos.t === 60, JSON.stringify(pos));
  await t.g(`await [...foundry.applications.instances.values()].find(a => a.constructor.name === "Backstage").close(); return true`);
  await t.sleep(600);
  await reload();
  t.check("closed before F5 → stays closed", !(await t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage")`)));
  const { prep } = await import("../lib/harness.mjs");
  await prep(t.gm);
  await t.gm.ev(`for ( const a of foundry.applications.instances.values() ) if ( a.constructor.name === "UserConfig" ) await a.close(); const n = document.getElementById("notifications"); if ( n ) n.style.display = "none"; return true`);
});

test(["PAT-71", "PAT-75a", "PAT-35a", "PAT-35b"], "Show stage button switches to Showing and the pill follows; Hide all returns to Stopped", async t => {
  const ids = await fixture(t, 1, `await S.toggleEye($IDS[0]); return true`);
  await clickSel(t, '.pat-bottom [data-action="togglePreview"]');
  t.check("Preview toggles on in Backstage", await t.g(`return R.stageSnapshot().mode === "preview"`));
  await clickSel(t, '.pat-bottom [data-action="showStage"]');
  await t.sleep(1500);
  t.check("Show stage → the stage is Showing and Preview switched itself off", (await t.state()).stage === "showing" && (await t.snap()).mode === "live");
  t.check("the title pill now says 'Live'", await t.g(`return document.querySelector(".pat-backstage .pat-pill").textContent.trim()`) === "Live");
  const hb = await rect(t, '.pat-menu[data-menu="hide"] .pat-menu-toggle');
  await t.gm.click(hb.cx, hb.cy); await t.sleep(400);
  await clickSel(t, '.pat-menu[data-menu="hide"] [data-action="hideStage"]');
  await t.sleep(900);
  t.check("Hide all → Stopped, pill says 'Stopped'", (await t.state()).stage === "stopped" && await t.g(`return document.querySelector(".pat-backstage .pat-pill").textContent.trim()`) === "Stopped");
});

test(["PAT-65i", "PAT-95c"], "Mute players: a box for each thing players may do, only while its setting allows it", async t => {
  await open(t);
  const boxes = () => t.g(`return [...document.querySelectorAll(".pat-backstage .pat-mutes label")].map(l => l.textContent.trim())`);
  t.check("with everything allowed: Talk · Requests on top, Emotions · Cameos below (lightest to heaviest)", JSON.stringify(await boxes()) === JSON.stringify(["Talk", "Requests", "Emotions", "Cameos"]), (await boxes()).join(","));
  const where = () => t.g(`const r = {}; for ( const i of document.querySelectorAll(".pat-backstage .pat-mutes input[data-mute]") ) { const b = i.closest("label").getBoundingClientRect(); r[i.dataset.mute] = [Math.round(b.x), Math.round(b.y)]; } return r`);
  const before = await where();
  t.check("…a 2×2 grid: Talk above Emotions, Requests above Cameos, Talk left of Requests", before.talk[1] === before.requests[1] && before.emotions[1] === before.cameos[1] && before.talk[1] < before.emotions[1] && before.talk[0] < before.requests[0], JSON.stringify(before));
  await t.set("playersHoverTalk", false); await t.sleep(800);
  const after = await where();
  t.check("a hidden box leaves its cell empty: the others keep their places", JSON.stringify([after.requests, after.emotions, after.cameos]) === JSON.stringify([before.requests, before.emotions, before.cameos]), JSON.stringify({ before, after }));
  t.check("turning 'Players can talk by hovering' off removes the Talk box straight away (Backstage redraws)", !(await boxes()).includes("Talk"));
  await t.g(`await [...foundry.applications.instances.values()].find(a => a.constructor.name === "Backstage").render(); return true`);
  await t.sleep(800);
  t.check("…and it is gone once Backstage is redrawn", !(await boxes()).includes("Talk"));
  await t.set("playersSetEmotion", false); await t.set("playersRequestStage", false); await t.set("playersCameo", false); await t.sleep(900);
  t.check("nothing allowed → no Mute players group at all", !(await t.g(`return !!document.querySelector(".pat-backstage .pat-mutes")`)));
});

test(["PAT-44a", "PAT-67"], "mouse over the Emotion or Filters button, then click: the list that just opened stays open (a later click closes it)", async t => {
  await t.g(`await S.addBackdrop("icons/svg/skull.svg", { show: true }); return true`);
  const ids = await fixture(t, 1);
  await clickSel(t, `.pat-thumb[data-id="${ids[0]}"]`);
  const isOpen = sel => t.g(`return document.querySelector(${JSON.stringify(sel)}).classList.contains("open")`);
  for ( const [name, menu, toggle] of [["Emotion", ".pat-side .pat-emo-menu", ".pat-side .pat-emo-toggle"], ["Filters", ".pat-fx-menu[data-fx-kind=\"filters\"]", ".pat-fx-menu[data-fx-kind=\"filters\"] .pat-fx-toggle"]] ) {
    await t.gm.move(900, 760); await t.sleep(500);
    const r = await rect(t, toggle);
    // The click comes from inside the page 150 ms after the list opens by hover (a remote click can arrive a second late in this browser)
    await t.gm.ev(`window.__sawOpen = false; const m = document.querySelector(${JSON.stringify(menu)}); const b = document.querySelector(${JSON.stringify(toggle)});
      const obs = new MutationObserver(() => { if ( m.classList.contains("open") && !window.__sawOpen ) { window.__sawOpen = true; obs.disconnect(); setTimeout(() => b.click(), 150); } }); obs.observe(m, { attributes: true }); return true`);
    await t.gm.move(r.cx, r.cy); await t.sleep(900);               // rests on it: opens by hover, then the click above lands
    t.info(`${name}: opened by hover: ${await t.gm.ev("return window.__sawOpen")}`);
    t.check(`${name}: resting on it opens the list, and the click straight after doesn't close it`, await isOpen(menu));
    await t.sleep(1800);                                           // past the grace
    await t.gm.click(r.cx, r.cy); await t.sleep(300);
    t.check(`${name}: a deliberate click later closes it`, !(await isOpen(menu)));
  }
});

test(["PAT-34d", "PAT-71g"], "double-clicking a puppet's ⓧ removes only that puppet (the queue closes up under the pointer)", async t => {
  await t.set("activateOnFirst", false);
  const ids = await t.addPuppets(13);                              // spot 1 holds three: 1st, 7th and 13th
  await open(t);
  const before = (await t.state()).spots[0].length;
  const x = await rect(t, `.pat-thumb[data-id="${ids[0]}"] .pat-remove`);
  await t.gm.dblclick(x.cx, x.cy); await t.sleep(800);
  const after = (await t.state()).spots[0].length;
  t.check("only one puppet was removed", before - after === 1, `spot 1 went ${before} → ${after}`);
});
