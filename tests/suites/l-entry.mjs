// Adding to the stage from everywhere (PAT-10 to 19): hover toolbar, image popout, sheets, sidebar; GM only; labels and images.
import { test, suite } from "../lib/harness.mjs";
suite("l-entry");

const prect = (page, sel, i = 0) => page.ev(`const e = [...document.querySelectorAll(${JSON.stringify(sel)})][${i}]; if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, right: b.right, bottom: b.bottom }`);
const IMG = "pat-test-art/tall.png";
/** Move the mouse INTO a rectangle (away first, so the page sees it enter). */
async function enter(page, r) { await page.move(3, 3); await page.sleep?.(100); await new Promise(res => setTimeout(res, 150)); await page.move(r.cx - 12, r.cy - 12); await new Promise(res => setTimeout(res, 100)); await page.move(r.cx, r.cy); }
async function journal(t, name = "PAT test journal") {
  const id = await t.g(`const j = await JournalEntry.create({ name: ${JSON.stringify(name)}, ownership: { default: 2 }, pages: [{ name: "Page", type: "text", text: { format: 1, content: '<p>Some text</p><p><img id="pat-img" src="${IMG}" width="180" height="540"></p><p><img id="pat-tiny" src="${IMG}" width="16" height="16"></p>' } }] }); await j.sheet.render(true); return j.id`);
  await t.sleep(2500);
  return id;
}
const killJournal = (t, id) => t.g(`const j = game.journal.get(${JSON.stringify(id)}); await j?.sheet.close(); await j?.delete(); return true`);

test(["PAT-10", "PAT-11", "PAT-12", "PAT-13", "PAT-14", "PAT-15"], "hover toolbar on journal images: Add to backdrop · Copy art path · Add to stage, in that order", async t => {
  await t.set("activateOnFirst", false);
  const jid = await journal(t);
  try {
    const img = await prect(t.gm, "#pat-img");
    t.check("the journal image is on screen", !!img && img.h > 100, JSON.stringify(img));
    await enter(t.gm, img); await t.sleep(1100);
    const bar = await t.gm.ev(`const b = document.querySelector(".pat-img-overlay.show"); if ( !b ) return null; const r = b.getBoundingClientRect(); return { n: b.querySelectorAll("button").length, ids: [...b.querySelectorAll("button")].map(x => x.dataset.patImgButton), icons: [...b.querySelectorAll("button i")].map(i => i.className), x: r.x + r.width / 2, y: r.y }`);
    t.check("the toolbar appears", !!bar);
    t.check("order: Add to backdrop · Copy art path · Add to stage", JSON.stringify(bar?.ids) === JSON.stringify(["add-to-backdrop", "copy-path", "add-to-stage"]), JSON.stringify(bar?.ids));
    t.check("icons: panorama, link, and a masked person with a plus", /panorama/.test(bar.icons[0]) && /link/.test(bar.icons[1]) && /pat-icon-add/.test(bar.icons[2]), bar.icons.join(" | "));
    t.check("it sits at the image's top centre", Math.abs(bar.x - img.cx) < 10 && bar.y < img.y + 40, `${bar.x} vs ${img.cx}`);
    const tip = await t.gm.ev(`return [...document.querySelectorAll(".pat-img-overlay button")].map(b => b.dataset.tooltip)`);
    t.check("each has a tooltip naming it", tip.length === 3 && tip.every(Boolean), tip.join(" | "));
    await enter(t.gm, img); await t.sleep(900);
    const bd = await prect(t.gm, '.pat-img-overlay [data-pat-img-button="add-to-backdrop"]');
    if ( bd ) { await t.gm.click(bd.cx, bd.cy); await t.sleep(1000); }
    t.check("PAT-13: Add to backdrop opens the Show now / Add to row popup", await t.g(`return !!document.querySelector(".pat-bd-add")`));
    await t.g(`const d = document.querySelector(".pat-bd-add")?.closest(".application, dialog, .window-app"); d?.querySelector('button[data-action="row"]')?.click(); return true`);
    await t.waitFor(t.gm, `!document.querySelector(".pat-bd-add")`, 5000);
    t.check("PAT-19: Add to backdrop opens Backstage too", await t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage" && a.rendered)`));
    await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.constructor.name === "Backstage" ) await a.close(); return true`);   // it covers the journal
    await t.sleep(800);
    await enter(t.gm, img); await t.sleep(1000);
    const stage = await prect(t.gm, '.pat-img-overlay [data-pat-img-button="add-to-stage"]');
    await t.gm.click(stage.cx, stage.cy); await t.sleep(1200);
    const s = await t.state();
    t.check("PAT-12: Add to stage adds the picture as a puppet (no label for a plain image, PAT-21b)", Object.values(s.puppets).some(p => p.img === IMG && !p.autoLabel));
    t.check("PAT-19: …and Backstage opens", await t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage" && a.rendered)`));
    // the tiny image gets nothing
    await t.gm.move(5, 5); await t.sleep(500);
    const tiny = await prect(t.gm, "#pat-tiny");
    await enter(t.gm, tiny); await t.sleep(900);
    t.check("PAT-14: an image smaller than 24 px gets no toolbar", !(await t.gm.ev(`return !!document.querySelector(".pat-img-overlay.show")`)));
  } finally { await killJournal(t, jid); }
});

test(["PAT-17", "PAT-14"], "players get no toolbar, no sheet icon, no popout icons", async t => {
  const jid = await journal(t, "PAT player journal");
  try {
    await t.p(`await game.journal.get(${JSON.stringify(jid)}).sheet.render(true); return true`);
    await t.sleep(2500);
    const img = await prect(t.pl, "#pat-img");
    t.check("the player sees the journal image", !!img);
    await enter(t.pl, img); await t.sleep(1100);
    t.check("hovering it shows no toolbar", !(await t.pl.ev(`return !!document.querySelector(".pat-img-overlay")`)));
    await t.p(`await game.actors.getName("Hero One").sheet.render(true); await new Promise(r => setTimeout(r, 2000)); return true`);
    t.check("their actor sheet has no Add to stage icon", !(await t.pl.ev(`return !!document.querySelector(".pat-add-to-stage")`)));
    await t.p(`const P = foundry.applications.apps.ImagePopout; await new P({ src: "${IMG}" }).render({ force: true }); await new Promise(r => setTimeout(r, 1500)); return true`);
    t.check("an image popout has no icons for them", !(await t.pl.ev(`return !!document.querySelector(".pat-popout-action")`)));
  } finally {
    await t.p(`await game.actors.getName("Hero One").sheet.close(); for ( const a of [...foundry.applications.instances.values()] ) if ( a.constructor.name === "ImagePopout" ) await a.close(); await game.journal.get(${JSON.stringify(jid)})?.sheet.close(); return true`).catch(() => {});
    await killJournal(t, jid);
  }
});

test(["PAT-15a", "PAT-21a", "PAT-25"], "image popout: three icons left of the ⋮; opened from an actor, Add to stage treats it as that actor", async t => {
  await t.set("activateOnFirst", false);
  const open = (extra = "") => t.g(`const P = foundry.applications.apps.ImagePopout; const p = new P({ src: "${IMG}"${extra} }); await p.render({ force: true }); await new Promise(r => setTimeout(r, 1500)); return p.id`);
  const id = await open();
  const icons = await t.gm.ev(`const h = document.querySelector(".application.image-popout .window-header, .image-popout .window-header"); if ( !h ) return null; const menu = h.querySelector('[data-action="toggleControls"]'); const mx = menu?.getBoundingClientRect().x ?? 0;
    return { actions: [...h.querySelectorAll(".pat-popout-action")].map(b => ({ id: b.dataset.patAction, x: b.getBoundingClientRect().x })), menuX: mx }`);
  t.check("the three icons are in the title bar", icons?.actions.length === 3, JSON.stringify(icons));
  t.check("in the order Add to backdrop · Copy art path · Add to stage", icons.actions.map(a => a.id).join() === "add-to-backdrop,copy-path,add-to-stage");
  t.check("all left of the ⋮ menu icon", icons.actions.every(a => a.x < icons.menuX), JSON.stringify(icons));
  const add = await prect(t.gm, '.pat-popout-action[data-pat-action="add-to-stage"]');
  await t.gm.click(add.cx, add.cy); await t.sleep(1000);
  let s = await t.state();
  t.check("a plain popout adds a plain image (no actor, no label)", Object.values(s.puppets).some(p => p.img === IMG && !p.actorUuid && !p.autoLabel));
  await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.constructor.name === "ImagePopout" ) await a.close(); await St.commit(n => { n.puppets = {}; n.spots = n.spots.map(() => []); n.pointer = null; }); return true`);
  await open(`, uuid: game.actors.getName("Hero One").uuid`);
  const add2 = await prect(t.gm, '.pat-popout-action[data-pat-action="add-to-stage"]');
  await t.gm.click(add2.cx, add2.cy); await t.sleep(1000);
  s = await t.state();
  const p = Object.values(s.puppets).find(x => x.img === IMG);
  t.check("opened from an actor: it's that actor (label = prototype token name, PAT-21a), with the popout's picture", !!p && !!p.actorUuid && p.autoLabel === "Hero One", JSON.stringify(p && { a: p.actorUuid, l: p.autoLabel }));
  await t.g(`for ( const a of [...foundry.applications.instances.values()] ) if ( a.constructor.name === "ImagePopout" ) await a.close(); return true`);
});

test(["PAT-15b", "PAT-15", "PAT-19", "PAT-21a", "PAT-15c"], "actor sheets: only the Add to stage icon, left of the ⋮, for every actor type; item sheets get none", async t => {
  await t.set("activateOnFirst", false);
  const types = ["character", "npc", "vehicle", "hazard", "loot", "familiar"];
  const made = [];
  for ( const ty of types ) {
    const id = await t.g(`try { const a = await Actor.create({ name: "PAT ${ty}", type: ${JSON.stringify(ty)} }); return a.id } catch(e) { return null }`);
    if ( id ) made.push([ty, id]); else t.unsure(`couldn't create a '${ty}' actor in this system`);
  }
  try {
    for ( const [ty, id] of made ) {
      await t.g(`await game.actors.get(${JSON.stringify(id)}).sheet.render(true); return true`);
      await t.sleep(1800);
      const r = await t.gm.ev(`const s = game.actors.get(${JSON.stringify(id)}).sheet; const el = s.element?.[0] ?? s.element; const h = el.querySelector(".window-header"); const a = h.querySelectorAll(".pat-add-to-stage"); const menu = h.querySelector('[data-action="toggleControls"]');
        const others = [...h.querySelectorAll("a.header-button, button.header-control")].filter(b => !b.classList.contains("pat-add-to-stage")).map(b => b.getBoundingClientRect().x);
        const ax = a[0]?.getBoundingClientRect().x;
        return { all: [...h.children].map(c => c.className.split(" ").slice(0, 3).join(".") + "@" + Math.round(c.getBoundingClientRect().x)), n: a.length, leftOfMenu: a[0] && menu ? ax < menu.getBoundingClientRect().x : null, leftmost: ax !== undefined && others.every(x => ax <= x), extra: h.querySelectorAll(".pat-popout-action").length, icon: a[0]?.querySelector("i")?.className ?? a[0]?.className ?? "", iconOnly: (a[0]?.textContent ?? "").trim() === "", v2: !!menu }`);
      t.check(`${ty} sheet: exactly one Add to stage icon (a masked person with a plus), icon only, and no backdrop/copy icons`, r.n === 1 && r.extra === 0 && /pat-icon-add/.test(r.icon) && r.iconOnly, JSON.stringify(r));
      if ( r.v2 ) t.check(`${ty} sheet: it's left of the ⋮ menu`, r.leftOfMenu === true, JSON.stringify(r));
      else t.info(`${ty} sheet is an older-style window (no ⋮ menu); the icon is ${r.leftmost ? "the leftmost" : "NOT the leftmost"} header button: ${r.all.join(" ")}`);
      await t.g(`await game.actors.get(${JSON.stringify(id)}).sheet.close(); return true`);
    }
    // click the icon on one: label = prototype token name; opens Backstage
    const [, nid] = made.find(([ty]) => ty === "npc") ?? made[0];
    await t.g(`await game.actors.get(${JSON.stringify(nid)}).sheet.render(true); return true`);
    await t.sleep(1800);
    const btn = await prect(t.gm, ".window-header .pat-add-to-stage");
    await t.gm.click(btn.cx, btn.cy); await t.sleep(1500);
    const s = await t.state();
    const pp = Object.values(s.puppets)[0];
    const actor = await t.g(`const a = game.actors.get(${JSON.stringify(nid)}); return { img: a.img, proto: a.prototypeToken.name }`);
    t.check("PAT-15c/21a: it uses the actor's portrait and its prototype token name", pp?.img === actor.img && pp.autoLabel === actor.proto, JSON.stringify({ img: pp?.img, want: actor.img, label: pp?.autoLabel, proto: actor.proto }));
    t.check("PAT-19: and Backstage opened", await t.g(`return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage" && a.rendered)`));
    // item sheet
    const item = await t.g(`const i = await Item.create({ name: "PAT item", type: "equipment" }); await i.sheet.render(true); await new Promise(r => setTimeout(r, 1800)); const el = i.sheet.element?.[0] ?? i.sheet.element; const h = el.querySelector(".window-header"); const out = { add: h.querySelectorAll(".pat-add-to-stage").length, pop: h.querySelectorAll(".pat-popout-action").length }; await i.sheet.close(); await i.delete(); return out`);
    t.check("PAT-15: item sheets get none of the three", item.add === 0 && item.pop === 0, JSON.stringify(item));
  } finally {
    for ( const [, id] of made ) await t.g(`await game.actors.get(${JSON.stringify(id)})?.sheet.close(); await game.actors.get(${JSON.stringify(id)})?.delete(); return true`).catch(() => {});
  }
});

test(["PAT-15", "PAT-18", "PAT-21a"], "Actors sidebar right-click menu has Add to stage (GM only)", async t => {
  await t.set("activateOnFirst", false);
  const opts = await t.g(`const options = []; Hooks.callAll("getActorContextOptions", ui.actors, options); const o = options.find(o => /AddToStage/.test(o.label)); return o ? { label: game.i18n.localize(o.label), icon: o.icon, visible: !!o.visible?.() } : null`);
  t.check("the menu entry exists, a masked person with a plus, visible to the GM", !!opts && /pat-icon-add/.test(opts.icon) && opts.visible, JSON.stringify(opts));
  const pvis = await t.p(`const options = []; Hooks.callAll("getActorContextOptions", ui.actors, options); const o = options.find(o => /AddToStage/.test(o.label)); return o ? !!o.visible?.() : null`);
  t.check("PAT-17: it isn't visible to players", pvis !== true, String(pvis));
  const added = await t.g(`const options = []; Hooks.callAll("getActorContextOptions", ui.actors, options); const o = options.find(o => /AddToStage/.test(o.label)); const li = document.createElement("li"); li.dataset.entryId = game.actors.getName("Hero One").id; const wrap = document.createElement("div"); wrap.append(li); await o.onClick(new Event("click"), li); await new Promise(r => setTimeout(r, 800)); return Object.values(St.getState().puppets).map(p => p.autoLabel)`);
  t.check("choosing it adds that actor (prototype token name as label)", added.includes("Hero One"), JSON.stringify(added));
});

test(["PAT-16"], "the button registry stays public: other modules can add icons after 'init'", async t => {
  const jid = await journal(t, "PAT registry journal");
  try {
    await t.g(`api.imageOverlay.register({ id: "test-button", icon: "fa-solid fa-star", tooltip: "Test", order: 120, onClick: () => { window.__clicked = true } }); return true`);
    const ids = await t.g(`return api.imageOverlay.buttons.map(b => b.id)`);
    t.check("it's in the list, ordered by 'order' (after Copy art path, before Add to stage)", JSON.stringify(ids) === JSON.stringify(["add-to-backdrop", "copy-path", "test-button", "add-to-stage"]), ids.join(","));
    const img = await prect(t.gm, "#pat-img");
    await enter(t.gm, img); await t.sleep(1200);
    const bar = await t.gm.ev(`return [...document.querySelectorAll(".pat-img-overlay button")].map(b => b.dataset.patImgButton)`);
    t.check("and it shows on the toolbar", bar.includes("test-button") && bar.indexOf("test-button") === 2, bar.join(","));
    const b = await prect(t.gm, '.pat-img-overlay [data-pat-img-button="test-button"]');
    await t.gm.click(b.cx, b.cy); await t.sleep(400);
    t.check("clicking it runs the other module's handler", await t.gm.ev(`return window.__clicked === true`));
  } finally {
    await t.g(`delete window.__clicked; return true`);
    await killJournal(t, jid);
  }
});
