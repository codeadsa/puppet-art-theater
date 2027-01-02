// Puppet cards: interaction tests (cards alongside the rest of PAT) and edge cases (docs/puppet-card.md).
//
// Interactions: spotlight, mirror, Hide puppet card, the Backstage label, token renames, Hide puppets, cameos, Show puppet
// cards off, a design switch while live, losing player ownership, window and sidebar size, the player's own Card scale.
// Edge cases: empty and all-hidden templates, very long names and templates, Unicode, counter and bar extremes, Handlebars
// probes, broken and huge templates, library and designer corners, missing images and clamped values, the slice guess on odd
// images, upload types, and pictures without an actor.
//
// Throwaway actors: PF2e NPCs owned by Player 1 ("Zc …"), deleted afterwards.
import { test, suite } from "../lib/harness.mjs";
suite("zc-card-edges");

const C = `const C = await import("/modules/puppet-art-theater/scripts/puppet-card.js"); const D = await import("/modules/puppet-art-theater/scripts/designer.js"); const G = await import("/modules/puppet-art-theater/scripts/slice-guess.js");`;
const byId = (snap, id) => snap.puppets.find(p => p.id === id);
const MK = `const mkPc = async (name, img = "pat-test-art/Puppet_Dwarf.png", hp = [24, 31, 0], extra = {}) => {
    const p1 = game.users.getName("Player 1"); const old = game.actors.getName(name); if ( old ) await old.delete();
    return Actor.create(foundry.utils.mergeObject({ name, type: "npc", img, ownership: { default: 0, [p1.id]: 3 },
      system: { attributes: { hp: { value: hp[0], max: hp[1], temp: hp[2] }, ac: { value: 19 } }, details: { level: { value: 3 } }, resources: { focus: { value: 1, max: 2 } } } }, extra)); };
  const onStage = async (a, spot, label) => { const id = await S.addPuppet({ img: a.img, actorUuid: a.uuid, label }); await S.movePuppet(id, spot, 0); await S.toggleEye(id); return id; };`;
const cleanup = t => t.g(`for ( const a of game.actors.filter(x => x.name.startsWith("Zc ")) ) await a.delete();
  await game.settings.set(MOD, "puppetCardDesigns", []); return true`);

/** Two player characters (spots 0 and 1) and an NPC (spot 5), live, with the given design. */
async function stage(t, design = "builtin:classic-pf2e") {
  await t.set("puppetCardPosition", "bar");   // these tests were written for cards in the floor bar (CARD-58)
  await t.set("activateOnFirst", false);
  await t.set("faceFeatures", false);
  await t.set("puppetCardActive", design);
  await t.set("puppetCardWho", "everyone");
  const ids = await t.g(`${MK} const a = await mkPc("Zc Borin"); const b = await mkPc("Zc Elowen", "pat-test-art/Puppet_Elf.png", [9, 27, 0]);
    const out = { a: await onStage(a, 0, "Borin"), b: await onStage(b, 1, "Elowen"), actorA: a.id, actorB: b.id };
    out.npc = await S.addPuppet({ img: "pat-test-art/Puppet_Samurai.png", label: "Kenji" }); await S.movePuppet(out.npc, 5, 0); await S.toggleEye(out.npc);
    await S.showStage(); return out`);
  await t.sleep(2600);
  return ids;
}

/* ============================================================================================================== */
/*  Interactions                                                                                                  */
/* ============================================================================================================== */

test(["CARD-23", "PAT-53"], "spotlight: a card dims and shrinks with its puppet (it's part of the puppet's body)", async t => {
  const ids = await stage(t);
  try {
    await t.g(`await S.toggleSpotlight(${JSON.stringify(ids.b)}); return true`); await t.sleep(1500);
    const a = byId(await t.snap(), ids.a);
    t.check("the card is inside the puppet's body", a.label.inBody);
    t.check("with Elowen spotlit, Borin (and his card) is dimmed and shrunk", a.dimFilter && a.wrapScale < 1, JSON.stringify({ dim: a.dimFilter, scale: a.wrapScale }));
    t.check("Borin's card still shows its full text", a.label.text.startsWith("Borin\n"), a.label.text);
  } finally { await cleanup(t); }
});

test(["CARD-23", "PAT-24"], "mirror: the puppet flips, its card doesn't", async t => {
  const ids = await stage(t);
  try {
    await t.g(`await S.setPuppet(${JSON.stringify(ids.a)}, { mirror: true }); return true`); await t.sleep(1200);
    const a = byId(await t.snap(), ids.a);
    t.check("the puppet is mirrored", a.mirrored);
    t.check("the card isn't (its text reads normally)", !a.label.flipped);
  } finally { await cleanup(t); }
});

test(["PAT-21d", "CARD-01"], "Hide puppet card hides only that puppet's card; its own Backstage label shows as {{name}}", async t => {
  const ids = await stage(t);
  try {
    await t.g(`await S.setPuppet(${JSON.stringify(ids.b)}, { hideLabel: true }); await S.setPuppet(${JSON.stringify(ids.a)}, { label: "Sir Borin" }); return true`); await t.sleep(1200);
    const s = await t.snap();
    t.check("Elowen's card is hidden", !byId(s, ids.b).label.visible);
    t.check("Borin's still shows", byId(s, ids.a).label.visible);
    t.check("the label typed in Backstage is the card's name line", byId(s, ids.a).label.text.startsWith("Sir Borin\n"), byId(s, ids.a).label.text);
    t.check("…on the player's screen too", byId(await t.psnap(), ids.a).label.text.startsWith("Sir Borin\n"));
  } finally { await cleanup(t); }
});

test(["PAT-21c", "CARD-11", "CARD-22"], "renaming the source token renames the card's {{name}}", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false); await t.set("puppetCardPosition", "bar"); await t.set("puppetCardActive", "builtin:classic-pf2e");
  const r = await t.g(`const tok = canvas.scene.tokens.find(x => x.actor?.name === "Hero One"); if ( !tok ) return null;
    const id = await S.addPuppet(api.sourceFromToken(tok)); await S.toggleEye(id); await S.showStage(); return { id, tok: tok.id, was: tok.name }`);
  if ( !r ) { t.unsure("no Hero One token on the active scene"); return; }
  try {
    await t.sleep(1500);
    await t.g(`await canvas.scene.tokens.get(${JSON.stringify(r.tok)}).update({ name: "Masked Stranger" }); return true`); await t.sleep(1500);
    const lab = byId(await t.snap(), r.id).label;
    t.check("the card's first line follows the rename", lab.text.startsWith("Masked Stranger"), lab.text);
  } finally { await t.g(`await canvas.scene.tokens.get(${JSON.stringify(r.tok)})?.update({ name: ${JSON.stringify(r.was)} }); return true`); }
});

test(["PAT-35g", "CARD-02"], "Hide puppets: cards go with their puppets", async t => {
  const ids = await stage(t);
  try {
    await t.g(`await S.setPuppetsHidden("all"); return true`); await t.sleep(1500);
    const s = await t.snap();
    t.check("the player characters (and their cards) aren't drawn", !byId(s, ids.a)?.visible && !byId(s, ids.b)?.visible, JSON.stringify([byId(s, ids.a)?.visible, byId(s, ids.b)?.visible]));
  } finally { await t.g(`await S.setPuppetsHidden(""); return true`); await cleanup(t); }
});

test(["CARD-02", "PAT-95"], "a player character's cameo shows its full card", async t => {
  await t.set("faceFeatures", false); await t.set("puppetCardPosition", "bar"); await t.set("puppetCardActive", "builtin:classic-pf2e");
  const r = await t.g(`${MK} const a = await mkPc("Zc Cameo"); R.playCameo({ cid: "zc-cameo", spot: 2, img: a.img, label: "Cameo Borin", emotion: "beaming", actorUuid: a.uuid }); return true`);
  try {
    await t.sleep(900);
    const c = (await t.snap()).puppets.find(p => p.cameo);
    t.check("the cameo is drawn", !!c, JSON.stringify((await t.snap()).puppets.map(p => p.id)));
    t.check("…with the full card (the name, then the character's values)", c?.label.text.startsWith("Cameo Borin\n"), c?.label.text);
  } finally { await t.sleep(3500); await cleanup(t); }
});

test(["PAT-21", "CARD-26"], "Show puppet cards off: no cards, and the floor bar back to 64 px; on: they return", async t => {
  const ids = await stage(t, "builtin:stat-pf2e");
  try {
    const raise = await t.g(`return game.settings.get(MOD, "stageRaise")`);
    const tall = (await t.snap()).floor.h - raise;
    await t.set("showLabels", false); await t.sleep(1800);
    const s = await t.snap();
    t.check("no card shows, not even names", ![ids.a, ids.b, ids.npc].some(id => byId(s, id).label.visible));
    t.check("the floor bar is 64 px again", Math.abs((s.floor.h - raise) - 64) < 1, `${tall} → ${s.floor.h - raise}`);
    await t.set("showLabels", true); await t.sleep(1800);
    t.check("switched back on: the bar grows again", Math.abs(((await t.snap()).floor.h - raise) - tall) < 1);
  } finally { await cleanup(t); }
});

test(["CARD-37", "CARD-26"], "switching designs while live changes every screen's cards and floor bar", async t => {
  const ids = await stage(t, "builtin:name-only");
  try {
    await t.set("puppetCardActive", "builtin:classic-pf2e-slate"); await t.sleep(2500);
    const g = await t.snap(), p = await t.psnap();
    t.check("the GM sees the new design", byId(g, ids.a).label.text.includes("\n"));
    t.check("the player does too, without reloading", byId(p, ids.a).label.text.includes("\n"));
    t.check("the floor bar grew on both screens", g.floor.h > 114 && p.floor.h > 114, JSON.stringify([g.floor.h, p.floor.h]));
  } finally { await cleanup(t); }
});

test(["CARD-02", "PAT-35j", "CARD-22"], "losing player ownership turns a character's card back to just its name", async t => {
  const ids = await stage(t);
  try {
    await t.g(`const p1 = game.users.getName("Player 1"); await game.actors.get(${JSON.stringify(ids.actorA)}).update({ [\`ownership.\${p1.id}\`]: 2 }); return true`);
    await t.sleep(1800);
    t.check("observer only is not a player character: name only", byId(await t.snap(), ids.a).label.text === "Borin", byId(await t.snap(), ids.a).label.text);
    t.check("Elowen (still owned) keeps her full card", byId(await t.snap(), ids.b).label.text.includes("\n"));
  } finally { await cleanup(t); }
});

test(["CARD-25", "CARD-24"], "window size: cards scale with the screen's height and stay inside their spot", async t => {
  const ids = await stage(t, "builtin:classic-pf2e");
  // the driver fixes the screen size with an override: put that back afterwards (clearing it would shrink the screen to the real window)
  const size = await t.g(`return { width: window.innerWidth, height: window.innerHeight }`);
  try {
    const before = byId(await t.snap(), ids.a).label;
    await t.gm.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await t.g(`window.dispatchEvent(new Event("resize")); return true`); await t.sleep(2000);
    const after = byId(await t.snap(), ids.a).label, k = await t.g(`return window.innerHeight`);
    t.check("a smaller screen draws a smaller card", after.h < before.h, `${before.h} → ${after.h} (height ${k})`);
    const share = await t.g(`return window.innerWidth / 6`);
    t.check("the card fits its spot", after.w <= share * 0.96 + 1, `${after.w} vs ${share}`);
  } finally {
    await t.gm.send("Emulation.setDeviceMetricsOverride", { ...size, deviceScaleFactor: 1, mobile: false }).catch(() => {});
    await t.g(`window.dispatchEvent(new Event("resize")); return true`).catch(() => {});
    await cleanup(t);
  }
});

test(["CARD-25"], "Card size on this screen: a player's 2 and 0.5 change only their screen", async t => {
  const ids = await stage(t);
  try {
    const g0 = byId(await t.snap(), ids.a).label.h, p0 = byId(await t.psnap(), ids.a).label.h;
    await t.p(`await game.settings.set(MOD, "puppetCardScale", 2); return true`); await t.sleep(1800);
    const p2 = byId(await t.psnap(), ids.a).label.h;
    await t.p(`await game.settings.set(MOD, "puppetCardScale", 0.5); return true`); await t.sleep(1800);
    const pHalf = byId(await t.psnap(), ids.a).label.h, g1 = byId(await t.snap(), ids.a).label.h;
    t.check("at 2 the player's card is about twice as tall", p2 > p0 * 1.6, `${p0} → ${p2}`);
    t.check("at 0.5 about half", pHalf < p0 * 0.7, `${p0} → ${pHalf}`);
    t.check("the GM's card never changed", Math.abs(g1 - g0) < 0.5, `${g0} → ${g1}`);
  } finally { await t.p(`await game.settings.set(MOD, "puppetCardScale", 1); return true`).catch(() => {}); await cleanup(t); }
});

/* ============================================================================================================== */
/*  Edge cases                                                                                                    */
/* ============================================================================================================== */

test(["CARD-17"], "a template that's empty, or whose every line hides, falls back to the name", async t => {
  const ids = await stage(t);
  try {
    for ( const [label, tpl] of [["empty", ""], ["all hidden", "{{system.no.such}}\n{{#if false}}x{{/if}}"]] ) {
      await t.g(`${C} await C.saveDesign({ id: "dzcempty", name: "Zc empty", pc: { ...C.builtinDesigns()[2].pc, template: ${JSON.stringify(tpl)} } }); await game.settings.set(MOD, "puppetCardActive", "dzcempty"); return true`);
      await t.sleep(1500);
      const lab = byId(await t.snap(), ids.a).label;
      t.check(`${label}: the card shows just the name`, lab.visible && lab.text === "Borin", JSON.stringify(lab));
    }
  } finally { await cleanup(t); }
});

test(["CARD-24"], "a very long name ends in … inside its spot; Unicode names draw as typed", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false); await t.set("puppetCardPosition", "bar"); await t.set("puppetCardActive", "builtin:name-only");
  const ids = await t.g(`const long = await S.addPuppet({ img: "pat-test-art/tall.png", label: "Bartholomew Ignatius Fitzgerald-Montgomery the Thrice-Crowned of the Northern Reaches" }); await S.movePuppet(long, 0, 0); await S.toggleEye(long);
    const uni = await S.addPuppet({ img: "pat-test-art/tall.png", label: "Łukasz Ærøskøbing 龍 🐉" }); await S.movePuppet(uni, 1, 0); await S.toggleEye(uni);
    await S.showStage(); return { long, uni }`);
  await t.sleep(2000);
  const s = await t.snap(), share = await t.g(`const sb = ui.sidebar; const W = (!sb?.expanded || !sb.element) ? window.innerWidth : Math.min(window.innerWidth, sb.element.getBoundingClientRect().left); return W / 6`);
  const long = byId(s, ids.long).label, uni = byId(s, ids.uni).label;
  t.check("the long name is drawn cut with …", long.drawn.endsWith("…") && long.drawn.length < long.text.length, long.drawn);
  t.check("…and its card fits its spot", long.w <= share * 0.96 + 1, `${long.w} vs ${share}`);
  t.check("the Unicode name is drawn as typed", uni.text === "Łukasz Ærøskøbing 龍 🐉" && uni.drawn === uni.text, uni.drawn);
});

test(["CARD-26"], "a very long template: the floor bar stops at 40% of the screen's height", async t => {
  const ids = await stage(t);
  try {
    const tpl = Array.from({ length: 25 }, (_, i) => `Line ${i + 1}`).join("\n");
    await t.g(`${C} await C.saveDesign({ id: "dzclong", name: "Zc long", pc: { ...C.builtinDesigns()[2].pc, template: ${JSON.stringify(tpl)} } }); await game.settings.set(MOD, "puppetCardActive", "dzclong"); return true`);
    await t.sleep(2500);
    const s = await t.snap(), raise = await t.g(`return game.settings.get(MOD, "stageRaise")`), h = await t.g(`return window.innerHeight`);
    t.check("the bar is capped at 40% of the screen", (s.floor.h - raise) <= (h * 0.4) + 1, `${s.floor.h - raise} of ${h}`);
    t.check("all 25 lines are still drawn on the card", byId(s, ids.a).label.lines === 25, String(byId(s, ids.a).label.lines));
  } finally { await cleanup(t); }
});

test(["CARD-13b"], "counters at the edges: big max, value outside 0…max, not a number, yes/no", async t => {
  await stage(t);
  try {
    const r = await t.g(`${C} const a = game.actors.getName("Zc Borin"); const f = src => C.fillTemplate(src, { actor: a, token: null, label: "x" }).lines;
      const one = src => f(src)[0]?.parts[0][0] ?? null;
      return { big: one("[pips:3/15:star]"), over: one("[pips:9/3:star]"), under: one("[pips:-2/3:star]"), nan: f("[pips:system.details.alliance/3:star]").length,
        yes: one("[pips:system.zc/1:star]"), badIcon: f("[pips:1/3:no icon here]").length, zeroMax: f("[pips:1/0:star]").length }`);
    t.check("a max over 10 draws 10 icons", r.big?.max === 10, JSON.stringify(r.big));
    t.check("a value over the max is the max", r.over?.value === 3, JSON.stringify(r.over));
    t.check("a negative value is 0", r.under?.value === 0, JSON.stringify(r.under));
    t.check("a value that isn't a number: no counter", r.nan === 0, String(r.nan));
    t.check("a missing value counts as no counter (not a crash)", r.yes === null || Number.isFinite(r.yes?.value), JSON.stringify(r.yes));
    t.check("an icon name with spaces isn't a counter piece (stays as text)", r.badIcon === 1, String(r.badIcon));
    t.check("a max of 0: no counter", r.zeroMax === 0, String(r.zeroMax));
  } finally { await cleanup(t); }
});

test(["CARD-13a"], "HP bar at the edges: over max, negative temp, no max, zero max", async t => {
  await stage(t);
  try {
    const r = await t.g(`${C} ${MK} const over = await mkPc("Zc Over", undefined, [40, 31, -5]); const zero = await mkPc("Zc Zero", undefined, [0, 0, 0]);
      const f = (a, src) => C.fillTemplate(src, { actor: a, token: null, label: "x" }).lines;
      // PF2e caps stored HP at its max, so "over max" is made with paths: current = max HP (31), max = the AC (19)
      return { over: f(over, "[hpbar]")[0]?.parts[0][0], overPaths: f(over, "[hpbar:system.attributes.hp.max/system.attributes.ac.value]")[0]?.parts[0][0], zero: f(zero, "[hpbar]").length, noMax: f(over, "[hpbar:system.attributes.hp.value/system.no.such]").length }`);
    t.check("HP over max still draws (the bar is simply full)", r.overPaths?.t === "bar" && r.overPaths.value > r.overPaths.max, JSON.stringify(r.overPaths));
    t.check("negative temp HP counts as 0", r.over?.temp === 0, JSON.stringify(r.over));
    t.check("max HP 0: no bar", r.zero === 0, String(r.zero));
    t.check("a max path that doesn't exist: no bar", r.noMax === 0, String(r.noMax));
  } finally { await cleanup(t); }
});

test(["CARD-18"], "Handlebars probes can't reach code: constructor, __proto__, lookup", async t => {
  await stage(t);
  try {
    const r = await t.g(`${C} const a = game.actors.getName("Zc Borin"); const f = src => { const x = C.fillTemplate(src, { actor: a, token: null, label: "x" }); return x.error ? "ERR" : x.lines.map(l => l.parts.flat().map(s => s.s ?? "").join("")).join("|"); };
      const out = { ctor: f("a{{constructor}}b"), ctor2: f("a{{constructor.constructor}}b"), proto: f("a{{__proto__}}b"), lookup: f('a{{lookup this "delete"}}b'), update: f("a{{update}}b") };
      await new Promise(res => setTimeout(res, 600)); out.alive = !!game.actors.getName("Zc Borin"); return out`);
    for ( const k of ["ctor", "ctor2", "proto", "lookup", "update"] ) t.check(`${k}: fills in as nothing`, r[k] === "ab" || r[k] === "", r[k]);
    t.check("the actor is untouched", r.alive);
  } finally { await cleanup(t); }
});

test(["CARD-16", "CARD-11"], "broken and odd templates: caught, never a crash on stage", async t => {
  const ids = await stage(t);
  try {
    const r = await t.g(`${C} const a = game.actors.getName("Zc Borin"); const e = src => !!C.fillTemplate(src, { actor: a, token: null, label: "x" }).error;
      return { unclosed: e("{{#if x}}y"), stray: e("{{/if}}"), braces: e("{{ }}"), half: e("a }} b"), ok: e("{{#if x}}y{{/if}}") }`);
    t.check("an unclosed {{#if}} is an error", r.unclosed);
    t.check("a stray {{/if}} is an error", r.stray);
    t.check("a lone }} is just text", !r.half);
    t.check("a closed block is fine", !r.ok);
    // A broken template that reached the library (e.g. by import) falls back to the name on stage.
    await t.g(`const list = [{ id: "dzcbroken", name: "Zc broken", version: 1, pc: { ...(await import("/modules/puppet-art-theater/scripts/puppet-card.js")).builtinDesigns()[2].pc, template: "{{#if x}}oops" } }];
      await game.settings.set(MOD, "puppetCardDesigns", list); await game.settings.set(MOD, "puppetCardActive", "dzcbroken"); return true`);
    await t.sleep(1500);
    t.check("a broken active design shows names, not an error", byId(await t.snap(), ids.a).label.text === "Borin", byId(await t.snap(), ids.a).label.text);
  } finally { await cleanup(t); }
});

test(["CARD-35", "CARD-38"], "library corners: huge template, renaming onto a built-in, importing the same file twice", async t => {
  await cleanup(t);
  try {
    const r = await t.g(`${C} const big = await C.saveDesign({ id: "dzcbig", name: "Zc big", pc: { ...C.builtinDesigns()[2].pc, template: "x".repeat(9000) } });
      const ren = await C.saveDesign({ id: "dzcren", name: "Name only", pc: C.builtinDesigns()[2].pc });
      const file = JSON.stringify(C.exportData(ren)); const i1 = await C.saveDesign(C.parseImport(file)); const i2 = await C.saveDesign(C.parseImport(file));
      return { bigLen: C.customDesigns().find(d => d.id === "dzcbig").pc.template.length, ren: ren.name, i1: [i1.id, i1.name], i2: [i2.id, i2.name] }`);
    t.check("a template over 8000 characters is cut to 8000", r.bigLen === 8000, String(r.bigLen));
    t.check("a design named like a built-in gets (2)", r.ren === "Name only (2)", r.ren);
    t.check("importing twice: two designs, different ids and names", r.i1[0] !== r.i2[0] && r.i1[1] !== r.i2[1], JSON.stringify([r.i1, r.i2]));
  } finally { await cleanup(t); }
});

test(["CARD-09"], "designer corners: switching with unsaved edits asks (No keeps them); Cancel saves nothing", async t => {
  await cleanup(t);
  try {
    const r = await t.g(`${C} await C.saveDesign({ id: "dzc1", name: "Zc one", pc: C.builtinDesigns()[2].pc }); await C.saveDesign({ id: "dzc2", name: "Zc two", pc: C.builtinDesigns()[2].pc });
      await game.settings.set(MOD, "puppetCardActive", "dzc1");
      const app = new D.PuppetCardDesigner(); await app.render(true); await new Promise(res => setTimeout(res, 1200));
      const ta = app.element.querySelector("textarea[name=template]"); ta.value = "EDITED"; ta.dispatchEvent(new Event("input", { bubbles: true }));
      window.__confirms = []; window.__confirmAnswer = false;
      const sel = app.element.querySelector("select[name=design]"); sel.value = "dzc2"; sel.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise(res => setTimeout(res, 1000));
      const asked = window.__confirms.length, stayed = app.element.querySelector("select[name=design]").value, kept = app.element.querySelector("textarea[name=template]").value;
      app.element.querySelector("[data-act=cancel]").click(); await new Promise(res => setTimeout(res, 800));
      window.__confirmAnswer = true;
      return { asked, stayed, kept, saved: C.customDesigns().find(d => d.id === "dzc1").pc.template, open: !!document.querySelector("#puppet-art-theater-card-designer") }`);
    t.check("switching with unsaved edits asks", r.asked === 1, String(r.asked));
    t.check("answering No stays on the design…", r.stayed === "dzc1", r.stayed);
    t.check("…with the edits kept", r.kept === "EDITED", r.kept);
    t.check("Cancel closes without saving", !r.open && r.saved !== "EDITED", JSON.stringify(r));
  } finally { await cleanup(t); }
});

test(["CARD-30", "CARD-38"], "background corners: a missing image shows the dark box; values out of range are clamped", async t => {
  const ids = await stage(t);
  try {
    const r = await t.g(`${C} const pc = C.checkStyle({ ...C.builtinDesigns()[2].pc, bg: { src: "nowhere/missing.webp", fit: "slice", frame: 1, opacity: 0, insets: { l: -5, t: 99999 } }, fontSize: 500, padX: -3 });
      await C.saveDesign({ id: "dzcbg", name: "Zc bg", pc }); await game.settings.set(MOD, "puppetCardActive", "dzcbg"); return { frame: pc.bg.frame, opacity: pc.bg.opacity, l: pc.bg.insets.l, t: pc.bg.insets.t, fs: pc.fontSize, padX: pc.padX }`);
    await t.sleep(2500);
    t.check("frame size 1 → 4 (the least)", r.frame === 4, String(r.frame));
    t.check("opacity 0 → 0.1", r.opacity === 0.1, String(r.opacity));
    t.check("a negative inset → 0; a huge one → 10000", r.l === 0 && r.t === 10000, JSON.stringify(r));
    t.check("font size 500 → 72; padding -3 → 0", r.fs === 72 && r.padX === 0, JSON.stringify(r));
    const lab = byId(await t.snap(), ids.a).label;
    t.check("the card still draws (the dark box instead of the missing image)", lab.visible && lab.h > 20, JSON.stringify(lab));
  } finally { await cleanup(t); }
});

test(["CARD-31"], "slice guess on odd images: tiny, see-through, one flat colour", async t => {
  const r = await t.g(`${C} const img = (w, h, fill) => { const px = new Uint8ClampedArray(w * h * 4); for ( let i = 0; i < px.length; i += 4 ) { const c = fill(i / 4 % w, Math.floor(i / 4 / w)); px.set(c, i); } return px; };
    const tiny = img(6, 6, () => [120, 80, 40, 255]), clear = img(64, 32, () => [0, 0, 0, 0]), flat = img(200, 100, () => [50, 60, 70, 255]);
    const out = {};
    try { out.tiny = G.guessInsets(tiny, 6, 6); out.tinyCrop = G.autoCrop(tiny, 6, 6); } catch(e) { out.tinyErr = e.message; }
    try { out.clear = G.autoCrop(clear, 64, 32); out.clearIns = G.guessInsets(clear, 64, 32); } catch(e) { out.clearErr = e.message; }
    try { out.flat = G.guessInsets(flat, 200, 100); out.flatCrop = G.autoCrop(flat, 200, 100); } catch(e) { out.flatErr = e.message; }
    return out`);
  t.check("a 6×6 image: no crash, insets of at least 1 px", !r.tinyErr && r.tiny.l >= 1 && r.tiny.t >= 1, JSON.stringify(r));
  t.check("a fully see-through image: no crash", !r.clearErr, r.clearErr);
  t.check("one flat colour: no crop", r.flatCrop === null, JSON.stringify(r.flatCrop));
  t.check("one flat colour: insets are the 25% fallback (nothing steady to find, or all steady)", !r.flatErr && r.flat.l > 0, JSON.stringify(r.flat));
});

test(["CARD-13b", "CARD-30"], "uploads: icons take JPG, PNG or SVG only; backgrounds take any image", async t => {
  const r = await t.g(`${C} const up = async (name, type, opts) => { try { return await D.uploadCardImage(new File(["<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'/>"], name, { type }), opts); } catch(e) { return "REFUSED: " + e.message; } };
    return { svgIcon: await up("zc-icon.svg", "image/svg+xml", { types: D.ICON_TYPES }), gifIcon: await up("zc-icon.gif", "image/gif", { types: D.ICON_TYPES }),
      txt: await up("zc.txt", "text/plain"), gifBg: await up("zc-bg.gif", "image/gif") }`);
  t.check("an SVG icon is accepted", !String(r.svgIcon).startsWith("REFUSED"), r.svgIcon);
  t.check("a GIF icon is refused", String(r.gifIcon).startsWith("REFUSED"), r.gifIcon);
  t.check("a text file is refused anywhere", String(r.txt).startsWith("REFUSED"), r.txt);
  t.check("a GIF background is accepted", !String(r.gifBg).startsWith("REFUSED"), r.gifBg);
  t.info("the uploaded zc-* test files stay in the test world's puppet-cards folder; they're overwritten each run");
});

test(["CARD-02"], "a puppet with no actor behind it (a plain picture) shows just its name, whatever the design", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false); await t.set("puppetCardPosition", "bar"); await t.set("puppetCardActive", "builtin:stat-pf2e");
  const id = await t.g(`const id = await S.addPuppet({ img: "pat-test-art/Puppet_Unicorn.png", label: "Starlight" }); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(1800);
  t.check("name only", byId(await t.snap(), id).label.text === "Starlight", byId(await t.snap(), id).label.text);
});
