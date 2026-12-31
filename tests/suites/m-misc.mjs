// Everything else: Theatre notice, mirrored thumbnails, dropdown choices, GM-only Backstage, and the phases not built yet.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test, suite, MODULE_DIR } from "../lib/harness.mjs";
suite("m-misc");

const rd = p => readFileSync(join(MODULE_DIR, p), "utf8");
const allScripts = () => readdirSync(join(MODULE_DIR, "scripts")).filter(f => f.endsWith(".js")).map(f => rd(`scripts/${f}`)).join("\n");

test(["PAT-5"], "Theatre Inserts notice: one notice on load for the GM only, with the stated words", async t => {
  const lang = JSON.parse(rd("lang/en.json")).PAT.Notice.TheatreActive;
  t.check("the wording matches the spec", lang === "Theatre Inserts is active. Puppet Art Theater replaces it; consider turning it off.", lang);
  const main = rd("scripts/main.js");
  t.check("it's shown once, in the ready hook, only to the GM, only while 'theatre' is active", /Hooks\.once\("ready"[\s\S]*game\.user\.isGM && game\.modules\.get\("theatre"\)\?\.active[\s\S]*TheatreActive/.test(main));
  t.info("not exercised live: the test world has no Theatre Inserts installed (the check is of the code and wording)");
}, { static: true });

test(["PAT-24"], "Mirror also flips the Backstage thumbnail", async t => {
  await t.set("activateOnFirst", false);
  const [id] = await t.addPuppets(1);
  await t.g(`await S.setPuppet(${JSON.stringify(id)}, { mirror: true }); await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-backstage .pat-thumb")`, 8000);
  await t.sleep(600);
  const tr = await t.gm.ev(`const i = document.querySelector('.pat-backstage .pat-thumb[data-id="${id}"] > img'); return getComputedStyle(i).transform`);
  t.check("the thumbnail picture is flipped (a negative X scale)", /matrix\(-1/.test(tr), tr);
});

test(["PAT-37", "PAT-38", "PAT-39", "PAT-38a"], "Backstage's puppet transition and speed dropdowns: the lists, the defaults, global (no per-puppet override), remembered", async t => {
  await t.set("activateOnFirst", false);
  const [id] = await t.addPuppets(1);
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-bottom select[name=transition]")`, 8000);
  const lists = await t.gm.ev(`const o = n => [...document.querySelectorAll(".pat-bottom select[name=" + n + "] option")].map(x => x.textContent.trim()); const v = n => document.querySelector(".pat-bottom select[name=" + n + "]").selectedOptions[0].textContent.trim(); return { tr: o("transition"), sp: o("speed"), edge: o("puppetEdge"), dtr: v("transition"), dsp: v("speed"), dedge: v("puppetEdge") }`);
  t.check("transitions: Slide · Fade · Rise · Pop · Walk up · Flip · Cut · Random", JSON.stringify(lists.tr) === JSON.stringify(["Slide", "Fade", "Rise", "Pop", "Walk up", "Flip", "Cut", "Random"]), lists.tr.join(", "));
  t.check("speeds: Very slow · Slow · Normal · Fast", JSON.stringify(lists.sp) === JSON.stringify(["Very slow", "Slow", "Normal", "Fast"]), lists.sp.join(", "));
  t.check("cut-out edge: None · Dark outline · Rim light · Bokeh", JSON.stringify(lists.edge) === JSON.stringify(["None", "Dark outline", "Rim light", "Bokeh"]), lists.edge.join(", "));
  t.check("defaults: Fade · Normal · Rim light", lists.dtr === "Fade" && lists.dsp === "Normal" && lists.dedge === "Rim light", JSON.stringify([lists.dtr, lists.dsp, lists.dedge]));
  for ( const [name, value] of [["transition", "pop"], ["speed", "slow"], ["puppetEdge", "glow"]] ) {
    await t.gm.ev(`const s = document.querySelector(".pat-bottom select[name=${name}]"); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event("change", { bubbles: true })); return true`);
    await t.sleep(700);                                  // one at a time: each choice is saved by reading the stored ones first
  }
  const saved = await t.g(`return { c: game.settings.get(MOD, "backstageChoices"), edge: game.settings.get(MOD, "puppetEdge") }`);
  t.check("choices are saved (so they're remembered between sessions); the edge is a world setting", saved.c.transition === "pop" && saved.c.speed === "slow" && saved.edge === "glow", JSON.stringify(saved));
  await t.gm.click(...(await t.gm.ev(`const e = document.querySelector('.pat-thumb[data-id="${id}"]').getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]`))); await t.sleep(500);
  t.check("PAT-39: no per-puppet transition control in the right panel (it's global)", await t.gm.ev(`return !document.querySelector(".pat-side select[name=transition], .pat-side select[name=speed]")`));
});

test(["PAT-75", "PAT-70"], "Backstage is GM only: players get no button, no window, and can't open it", async t => {
  const r = await t.p(`const c = ui.controls?.controls ?? {}; const tools = Object.values(c).flatMap(x => Object.values(x.tools ?? {})).map(x => x.name); return { hasTool: tools.some(n => /backstage|puppet/i.test(n)), win: [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage") }`);
  t.check("a player has no Backstage toolbar button and no Backstage window", !r.hasTool && !r.win, JSON.stringify(r));
  const g = await t.g(`const c = ui.controls?.controls ?? {}; return Object.values(c).flatMap(x => Object.values(x.tools ?? {})).map(x => x.name).filter(n => /backstage|puppet/i.test(n))`);
  t.check("the GM does (a toolbar button)", g.length > 0, g.join(","));
  const opened = await t.p(`try { await api.openBackstage(); return [...foundry.applications.instances.values()].some(a => a.constructor.name === "Backstage" && a.rendered) } catch(e) { return "error" }`);
  t.check("calling openBackstage as a player opens nothing", opened !== true, String(opened));
  const acts = await t.p(`const before = JSON.stringify(St.getState()); await S.addPuppet({ img: "icons/svg/skull.svg" }); return JSON.stringify(St.getState()) === before`);
  t.check("a player can't change the stage by calling its functions (GM only)", acts === true);
});

test(["PAT-70"], "Backstage's default size (also its minimum width: the bottom panel fits on one row)", async t => {
  await t.g(`await game.settings.set(MOD, "backstagePosition", {}); await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector("#puppet-art-theater-backstage")`, 8000);
  await t.sleep(600);
  const r = await t.gm.ev(`const b = document.querySelector("#puppet-art-theater-backstage").getBoundingClientRect(); return { w: b.width, h: b.height }`);
  t.check("it opens 1330 × 710 (PAT-70/71: six columns at once, the bottom panel on one row)", Math.abs(r.w - 1330) < 2 && Math.abs(r.h - 710) < 2, `${r.w} × ${r.h}`);
  // a size saved when Backstage was narrower is widened once
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").close(); await game.settings.set(MOD, "backstagePosition", { left: 40, top: 40, width: 1000, height: 700 }); return true`);
  await t.sleep(600);
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector("#puppet-art-theater-backstage")`, 8000);
  await t.sleep(600);
  const w = await t.gm.ev(`return document.querySelector("#puppet-art-theater-backstage").getBoundingClientRect().width`);
  t.check("a saved 1000-wide size opens at the minimum, 1330", Math.abs(w - 1330) < 2, String(w));
});

test(["PAT-71", "PAT-86"], "Copy as Playbill is superseded by saved stages (Save / Copy in Backstage's title bar)", async t => {
  await t.g(`await api.openBackstage(); return true`);
  await t.waitFor(t.gm, `!!document.querySelector(".pat-bottom")`, 8000);
  const found = await t.gm.ev(`return [...document.querySelectorAll(".pat-bottom button")].map(b => b.textContent.trim()).filter(x => /playbill/i.test(x))`);
  t.check("no Copy as Playbill control (it's superseded)", found.length === 0, found.join(", "));
  t.check("…the title bar has Save and Copy for saved stages instead", await t.g(`return !!document.querySelector(".pat-backstage [data-action=stageSave]") && !!document.querySelector(".pat-backstage [data-action=stageCopy]")`));
});

test(["PAT-80", "PAT-81", "PAT-82", "PAT-82a", "PAT-83", "PAT-84", "PAT-85", "PAT-87", "PAT-88"], "Playbills are superseded by saved stages (stages.md): no @Playbill text is read; @Stage is", async t => {
  const enr = await t.g(`return (CONFIG.TextEditor.enrichers ?? []).map(e => String(e.pattern))`);
  t.check("Foundry has no Playbill text enricher registered", !enr.some(x => /playbill/i.test(x)), JSON.stringify(enr));
  t.check("…the saved stages' @Stage[name] enricher is registered instead", enr.some(x => /@Stage/.test(x)), JSON.stringify(enr));
  t.info("PAT-80 to 88 are superseded by saved stages (docs/stages.md); see the r-stages suite");
});

test(["PAT-90", "PAT-91", "PAT-92"], "Ambient audio (part 2) isn't built (planned, 'don't build yet')", async t => {
  const code = allScripts();
  t.check("no ambient-sound code or settings exist", !/AmbientSound|playlist|ambient audio/i.test(code), "");
  t.notBuilt("Phase 5 is part 2: design only");
});

test(["PAT-3"], "ambient audio is designed for but not built", async t => {
  t.check("nothing plays sound yet", !/new Sound|AudioHelper|game\.audio/.test(allScripts()));
}, { static: true });

test(["PAT-70", "PAT-46c", "PAT-34h", "PAT-71l", "STG-13"], "every module window keeps ⋮ and × as its last two title-bar controls, with × at the far right (Backstage, Stage Manager, Mark the face, Add backdrop, Add puppet)", async t => {
  await t.set("activateOnFirst", false);
  await t.g(`await api.openBackstage();
    await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager();
    (await import("/modules/puppet-art-theater/scripts/face-marker.js")).openFaceMarker("icons/svg/mystery-man.svg");
    (await import("/modules/puppet-art-theater/scripts/add-backdrop.js")).openAddBackdrop();
    (await import("/modules/puppet-art-theater/scripts/add-puppet.js")).openAddPuppet(1);
    return true`);
  await t.sleep(3000);
  const wins = await t.g(`const which = { "Backstage": "#puppet-art-theater-backstage", "Stage Manager": ".pat-stagemgr", "Mark the face": ".pat-facemark", "Add backdrop": ".pat-addbd-window:not(.pat-addpup-window)", "Add puppet": ".pat-addpup-window" };
    return Object.entries(which).map(([name, sel]) => {
      const el = document.querySelector(sel + ".application");
      const h = el?.querySelector(":scope > .window-header");
      if ( !h ) return { name, missing: true };
      const kids = [...h.children].filter(c => c.getClientRects().length);
      const close = h.querySelector('[data-action="close"]');
      return { name, last2: kids.slice(-2).map(c => c.dataset.action ?? ""), gap: Math.round(h.getBoundingClientRect().right - close.getBoundingClientRect().right) };
    })`);
  for ( const w of wins ) {
    t.check(`${w.name}: ⋮ then × are the last two controls, × at the far right`, !w.missing && JSON.stringify(w.last2) === JSON.stringify(["toggleControls", "close"]) && w.gap <= 12, JSON.stringify(w));
  }
});

test(["PAT-70"], "Configure Controls: 'Open / close Backstage' (GMs only, default B) opens Backstage, brings it to the front when another window is over it, closes it when it's in front; a player's press does nothing", async t => {
  const reg = await t.g(`const a = game.keybindings.actions.get(MOD + ".toggleBackstage"); const b = game.keybindings.get(MOD, "toggleBackstage");
    return a ? { name: game.i18n.localize(a.name), restricted: !!a.restricted, keys: b.map(k => [...(k.modifiers ?? []), k.key].join("+")) } : null`);
  t.check("listed in Configure Controls as 'Open / close Backstage', for GMs only, B by default", reg && reg.name === "Open / close Backstage" && reg.restricted && JSON.stringify(reg.keys) === JSON.stringify(["KeyB"]), JSON.stringify(reg));
  const shown = () => t.g(`return !!foundry.applications.instances.get(MOD + "-backstage")?.rendered`);
  const press = async page => { await page.ev(`document.activeElement?.blur?.(); return true`); await page.key("b"); await t.sleep(1200); };
  t.check("(Backstage closed to start)", !(await shown()));
  await press(t.gm);
  t.check("B opens Backstage", await shown());
  await press(t.gm);
  t.check("…B again, with Backstage in front, closes it", !(await shown()));
  await press(t.gm); await t.sleep(400);
  await t.g(`await (await import("/modules/puppet-art-theater/scripts/stage-manager.js")).openStageManager(); return true`); await t.sleep(800);   // another window on top
  t.check("(the Stage Manager is now the front window)", await t.g(`return ui.activeWindow?.constructor?.name === "StageManager"`));
  await press(t.gm);
  t.check("…with another window over it, B brings Backstage to the front (still open)", (await shown()) && await t.g(`return ui.activeWindow === foundry.applications.instances.get(MOD + "-backstage")`));
  await press(t.pl);
  t.check("a player's B does nothing (no Backstage for them)", !(await t.p(`return !!foundry.applications.instances.get(MOD + "-backstage")?.rendered`)));
});
