// CARD-60: :showValues puts a bar's numbers inside it (a heart first on an HP bar); the Compact designs use it.
import { test, suite } from "../lib/harness.mjs";
suite("ze-show-values");

const C = `const C = await import("/modules/puppet-art-theater/scripts/puppet-card.js");`;
const TALL = "pat-test-art/tall.png";
const byId = (snap, id) => snap.puppets.find(p => p.id === id);
const MK = `const mk = async (name, hp) => { const o = game.actors.getName(name); if ( o ) await o.delete();
    const p1 = game.users.getName("Player 1");
    return Actor.create({ name, type: "npc", img: ${JSON.stringify(TALL)}, ownership: { default: 0, [p1.id]: 3 }, prototypeToken: { name, bar1: { attribute: "attributes.hp" } },
      system: { attributes: { hp: { value: hp[0], max: hp[1], temp: hp[2] ?? 0 }, ac: { value: 19 } }, details: { level: { value: 3 } }, resources: { focus: { value: 1, max: 2 } } } }); };`;
const cleanup = t => t.g(`for ( const a of game.actors.filter(x => x.name.startsWith("Ze ")) ) await a.delete(); await game.settings.set(MOD, "puppetCardDesigns", []); return true`);

test(["CARD-60"], ":showValues works on every bar, in any order with a colour; only the HP bar gets the heart; a typo isn't a bar", async t => {
  try {
    const r = await t.g(`${C} ${MK} const a = await mk("Ze Parse", [24, 31, 5]); const f = src => C.fillTemplate(src, { actor: a, token: null, label: "x" }).lines;
      const seg = src => f(src)[0]?.parts[0][0] ?? null;
      return { exp: [C.expandPieces("[hpbar:showValues]"), C.expandPieces("[hpbar:#c33:showValues]"), C.expandPieces("[bar1:showValues]"), C.expandPieces("[bar:a.b/c.d:showValues:#c33]")],
        hp: seg("[hpbar:showValues]"), hpColour: seg("[hpbar:showValues:#c33]"), plain: seg("[hpbar]"), bar: seg("[bar:system.attributes.ac.value/system.attributes.hp.max:showValues]"),
        bar1: seg("[bar1:showValues]"), typo: f("[bar1:showValues!]")[0]?.parts[0][0]?.t ?? null }`);
    t.check("[hpbar:showValues] asks for the numbers", r.exp[0] === '{{hpbar "" values=true}}', r.exp[0]);
    t.check("…with a colour, in either order", r.exp[1].includes('style="#c33"') && r.exp[1].includes("values=true") && r.exp[3].includes('style="#c33"') && r.exp[3].includes("values=true"), JSON.stringify(r.exp));
    t.check("[bar1:showValues] too", r.exp[2] === '{{bar "bar1" values=true}}', r.exp[2]);
    t.check("the HP bar's piece: numbers and a heart (and its temp HP)", r.hp?.values === true && r.hp.heart === true && r.hp.temp === 5, JSON.stringify(r.hp));
    t.check("…a colour still applies", r.hpColour?.style === "#c33" && r.hpColour.values === true, JSON.stringify(r.hpColour));
    t.check("without it: no numbers", !r.plain?.values, JSON.stringify(r.plain));
    t.check("[bar:a/b:showValues]: numbers, no heart", r.bar?.values === true && !r.bar.heart, JSON.stringify(r.bar));
    t.check("[bar1:showValues]: numbers from the token's Bar 1", r.bar1?.values === true && r.bar1.value === 24 && r.bar1.max === 31, JSON.stringify(r.bar1));
    t.check("an option that isn't one leaves the text as typed", r.typo === "text", String(r.typo));
  } finally { await cleanup(t); }
});

test(["CARD-60", "CARD-22", "CARD-14"], "on stage: the bar shows a heart and 24+5/31, is taller than a plain bar, and its numbers follow HP changes", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${C} ${MK} const a = await mk("Ze Stage", [24, 31, 5]), b = await mk("Ze Plain", [24, 31, 0]);
      await C.saveDesign({ id: "zeval", name: "Ze values", pc: { ...C.builtinDesigns().find(d => d.id === "builtin:name-hp").pc, template: "{{name}}\\n[hpbar:showValues]" } });
      await C.saveDesign({ id: "zeplain", name: "Ze plain", pc: { ...C.builtinDesigns().find(d => d.id === "builtin:name-hp").pc, template: "{{name}}\\n[hpbar]" } });
      await game.settings.set(MOD, "puppetCardActive", "zeval");
      const id = await S.addPuppet(api.sourceFromActor(a)); await S.movePuppet(id, 1, 0); await S.toggleEye(id); await S.showStage();
      return { actor: a.id, id }`);
    await t.sleep(2500);
    const bar = byId(await t.snap(), ids.id)?.label.bars?.[0];
    t.check("the bar carries a heart and the numbers, temp HP included", bar?.heart === true && bar.values === "24+5/31", JSON.stringify(bar));
    t.check("…on the player's screen too", byId(await t.psnap(), ids.id)?.label.bars?.[0]?.values === "24+5/31");
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ "system.attributes.hp.value": 17, "system.attributes.hp.temp": 0 }); return true`);
    await t.sleep(1500);
    t.check("damage and no more temp HP: the numbers follow (17/31)", byId(await t.snap(), ids.id)?.label.bars?.[0]?.values === "17/31", JSON.stringify(byId(await t.snap(), ids.id)?.label.bars));
    await t.set("puppetCardActive", "zeplain"); await t.sleep(1500);
    const plain = byId(await t.snap(), ids.id)?.label.bars?.[0];
    t.check("a plain [hpbar] has no numbers and is thinner", plain && plain.values === null && plain.h < bar.h, JSON.stringify([plain, bar]));
  } finally { await cleanup(t); }
});

test(["CARD-60", "CARD-36"], "the Compact designs: name, level and class, the HP bar with its numbers, the counters; for PF2e and D&D 5e, plain and on both frames", async t => {
  const r = await t.g(`${C} const all = C.builtinDesigns(); const pick = id => all.find(d => d.id === id);
    return { ids: all.filter(d => d.id.startsWith("builtin:compact")).map(d => d.id), pf2: pick("builtin:compact-pf2e")?.pc.template, dnd: pick("builtin:compact-dnd5e")?.pc.template,
      names: [pick("builtin:compact-pf2e")?.name, pick("builtin:compact-dnd5e")?.name, pick("builtin:compact-pf2e-slate")?.name], framed: !!pick("builtin:compact-dnd5e-parchment")?.pc.bg?.src }`);
  const lines = (r.pf2 ?? "").split("\n");
  t.check("six Compact designs (2 systems × plain, Parchment, Slate)", r.ids.length === 6, JSON.stringify(r.ids));
  t.check("PF2e: the large name, then Level and class", lines[0] === "[large]{{name}}" && /^Level \{\{system\.details\.level\.value\}\}/.test(lines[1]), JSON.stringify(lines.slice(0, 2)));
  t.check("…then the HP bar with its numbers", lines[2] === "[hpbar:showValues]", lines[2]);
  t.check("…then the counters (Focus, Dying, Wounded, Hero Points)", /focus-star/.test(lines[3]) && /skull/.test(lines[3]) && /blood-drop/.test(lines[3]) && /d20/.test(lines[3]), lines[3]);
  t.check("no AC / HP / Speed line", !/fa-shield/.test(r.pf2));
  t.check("D&D 5e: its own level/classes and counters", /system\.details\.level/.test(r.dnd) && /inspiration/.test(r.dnd) && /\[hpbar:showValues\]/.test(r.dnd));
  t.check("named Compact (PF2e) / Compact (D&D 5e), framed ones with their plate", r.names[0] === "Compact (PF2e)" && r.names[1] === "Compact (D&D 5e)" && /Slate/.test(r.names[2] ?? "") && r.framed, JSON.stringify(r.names));
});

test(["CARD-60", "CARD-24"], "a narrow card: the bar's numbers shrink to fit inside the bar; in the floor bar, a bar with numbers makes the bar taller than a plain one", async t => {
  await t.set("activateOnFirst", false); await t.set("faceFeatures", false);
  try {
    const ids = await t.g(`${C} ${MK} const a = await mk("Ze Narrow", [1234, 5678, 901]);
      await C.saveDesign({ id: "zenarrow", name: "Ze narrow", pc: { ...C.builtinDesigns().find(d => d.id === "builtin:name-hp").pc, template: "[small]x\\n[hpbar:showValues]", width: { mode: "fixed", pct: 20 } } });
      await game.settings.set(MOD, "puppetCardActive", "zenarrow");
      const id = await S.addPuppet(api.sourceFromActor(a)); await S.toggleEye(id); await S.showStage(); return { id }`);
    await t.sleep(2500);
    const bar = byId(await t.snap(), ids.id)?.label.bars?.[0];
    t.check("the long numbers (1234+901/5678) stay inside their bar", bar && bar.values === "1234+901/5678" && bar.lw <= bar.w + 0.5, JSON.stringify(bar));
    await t.set("puppetCardPosition", "bar");
    await t.g(`${C} await C.saveDesign({ id: "zeplain2", name: "Ze plain 2", pc: { ...C.builtinDesigns().find(d => d.id === "builtin:name-hp").pc, template: "{{name}}\\n{{name}}\\n{{name}}\\n[hpbar]" } });
      await C.saveDesign({ id: "zeval2", name: "Ze values 2", pc: { ...C.builtinDesigns().find(d => d.id === "builtin:name-hp").pc, template: "{{name}}\\n{{name}}\\n{{name}}\\n[hpbar:showValues]" } }); return true`);
    const raise = await t.g(`return game.settings.get(MOD, "stageRaise")`);
    await t.set("puppetCardActive", "zeplain2"); await t.sleep(2000);
    const plainBar = (await t.snap()).floor.h - raise;
    await t.set("puppetCardActive", "zeval2"); await t.sleep(2000);
    const valBar = (await t.snap()).floor.h - raise;
    t.check("In the floor bar: the floor bar grows a little more for the taller bar with numbers", valBar > plainBar, JSON.stringify({ plainBar, valBar }));
  } finally { await cleanup(t); }
});
