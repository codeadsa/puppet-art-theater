// Puppet cards, phase 1 (docs/puppet-card.md): templates and pieces, who sees the full card, sizes, the floor bar,
// live refresh, and Name only looking exactly like the old label. Uses a throwaway PF2e NPC owned by Player 1
// ("Borin (card test)": HP 24/31, AC 19, level 3), deleted afterwards.
import { test, suite } from "../lib/harness.mjs";
suite("za-puppet-card");

const C = `const C = await import("/modules/puppet-art-theater/scripts/puppet-card.js");`;
const byId = (snap, id) => snap.puppets.find(p => p.id === id);

/** A player character with real numbers (owned by Player 1), and an NPC, both on a live stage. */
async function cardStage(t, { design = "builtin:classic-pf2e", who = "everyone" } = {}) {
  await t.set("puppetCardPosition", "bar");   // these tests were written for cards in the floor bar (CARD-58)
  await t.set("activateOnFirst", false);
  await t.set("faceFeatures", false);
  await t.set("puppetCardActive", design);
  await t.set("puppetCardWho", who);
  const ids = await t.g(`const p1 = game.users.getName("Player 1");
    const old = game.actors.getName("Borin (card test)"); if ( old ) await old.delete();
    const a = await Actor.create({ name: "Borin (card test)", type: "npc", img: "pat-test-art/Puppet_Dwarf.png", ownership: { default: 0, [p1.id]: 3 },
      system: { attributes: { hp: { value: 24, max: 31 }, ac: { value: 19 } }, details: { level: { value: 3 } }, resources: { focus: { value: 1, max: 2 } } } });
    const pc = await S.addPuppet({ img: a.img, actorUuid: a.uuid, label: "Borin" }); await S.movePuppet(pc, 0, 0); await S.toggleEye(pc);
    const npc = await S.addPuppet({ img: "pat-test-art/Puppet_Samurai.png", label: "Kenji" }); await S.movePuppet(npc, 5, 0); await S.toggleEye(npc);
    await S.showStage(); return { pc, npc, actor: a.id }`);
  await t.sleep(2600);
  return ids;
}
const cleanup = t => t.g(`const a = game.actors.getName("Borin (card test)"); if ( a ) await a.delete(); return true`);

test(["CARD-40", "PAT-21", "PAT-30"], "Name only (the default design) draws the card exactly like the old label, centred in the floor bar", async t => {
  const ids = await cardStage(t, { design: "builtin:name-only" });
  try {
    const s = await t.snap(), raise = await t.g(`return game.settings.get(MOD, "stageRaise")`);
    const pc = byId(s, ids.pc).label, npc = byId(s, ids.npc).label;
    t.check("the default Active design is Name only", await t.g(`return game.settings.settings.get(MOD + ".puppetCardActive").default === "builtin:name-only"`));
    t.check("the player character shows just its name", pc.visible && pc.text === "Borin", JSON.stringify(pc));
    t.check("the NPC shows just its name", npc.text === "Kenji", JSON.stringify(npc));
    t.check("the floor bar is still 64 px (plus this screen's lift)", Math.abs(s.floor.h - (64 + raise)) < 1, JSON.stringify(s.floor));
    t.check("the card is centred in the bar (32 px below the feet)", Math.abs(pc.y - 32) < 1.5, String(pc.y));
    const k = await t.g(`return window.innerHeight / 1080`);
    t.check("one text line plus 2 px above and below, as the old label (height ≈ 25 px at 1080p, scaled by screen height)", Math.abs(pc.h - (25 * k)) < 3, `${pc.h} at ×${k.toFixed(2)}`);
  } finally { await cleanup(t); }
});

test(["CARD-10", "CARD-11", "CARD-13", "CARD-36"], "Classic (PF2e) fills in the character's live values; the NPC still shows only its name", async t => {
  const ids = await cardStage(t);
  try {
    const s = await t.snap(), pc = byId(s, ids.pc).label, npc = byId(s, ids.npc).label;
    const lines = pc.text.split("\n");
    t.check("first line: the name", lines[0] === "Borin", pc.text);
    t.check("second line: AC, HP and speed in three columns", /19 \|\s*24\/31 \|\s*\d+/.test(lines[1] ?? ""), lines[1]);
    t.check("a bar line (the token's Bar 1: HP) follows", lines.length >= 4 && lines[2].trim() === "", pc.text);
    t.check("then the level (no class item: no class shown)", (lines[3] ?? "").startsWith("Level 3"), lines[3]);
    t.check("Kenji (an NPC) shows only his name", npc.text === "Kenji", npc.text);
    t.check("CARD-29: Match puppet: the card is about 90% of the puppet's width", Math.abs(pc.w - (byId(s, ids.pc).rect.w * 0.9)) < 3, `${pc.w} vs ${byId(s, ids.pc).rect.w}`);
  } finally { await cleanup(t); }
});

test(["CARD-02", "CARD-20"], "Full card shown to: Everyone / Only its owner and the GM / Nobody", async t => {
  const ids = await cardStage(t);
  try {
    const full = snap => byId(snap, ids.pc).label.text.includes("\n");
    t.check("Everyone: the GM sees the full card", full(await t.snap()));
    t.check("Everyone: Player 1 sees the full card", full(await t.psnap()));
    await t.set("puppetCardWho", "owner"); await t.sleep(1500);
    t.check("Owner and GM: the GM sees it", full(await t.snap()));
    t.check("Owner and GM: Player 1 (the owner) sees it", full(await t.psnap()));
    t.info("a second, non-owning player isn't in the test world, so 'anyone else sees the name' is checked by the code path only");
    await t.set("puppetCardWho", "nobody"); await t.sleep(1500);
    t.check("Nobody: the GM sees the name only", byId(await t.snap(), ids.pc).label.text === "Borin");
    t.check("Nobody: Player 1 sees the name only", byId(await t.psnap(), ids.pc).label.text === "Borin");
  } finally { await cleanup(t); }
});

test(["CARD-26", "CARD-25"], "the floor bar grows for the design, the same for GM and player, and doesn't move when values change", async t => {
  const ids = await cardStage(t, { design: "builtin:name-only" });
  try {
    const raise = await t.g(`return game.settings.get(MOD, "stageRaise")`);
    const h0 = (await t.snap()).floor.h - raise;
    await t.set("puppetCardActive", "builtin:stat-pf2e"); await t.sleep(2000);
    const h1 = (await t.snap()).floor.h - raise, hp = (await t.psnap()).floor.h - (await t.p(`return game.settings.get(MOD, "stageRaise")`));
    t.check("a taller design grows the bar", h1 > h0 + 20, `${h0} → ${h1}`);
    t.check("the player's bar is the same height (same screen size and Card scale)", Math.abs(h1 - hp) < 1, `${h1} vs ${hp}`);
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ "system.attributes.hp.value": 3 }); return true`); await t.sleep(1500);
    t.check("a change of HP doesn't change the bar", Math.abs(((await t.snap()).floor.h - raise) - h1) < 1);
    await t.p(`await game.settings.set(MOD, "puppetCardScale", 1.5); return true`); await t.sleep(2000);   // a client setting: reset below, on the player's page
    const hp2 = (await t.psnap()).floor.h - (await t.p(`return game.settings.get(MOD, "stageRaise")`)), hg2 = (await t.snap()).floor.h - raise;
    t.check("Player 1's Card scale 1.5 grows the bar on their screen", hp2 > h1 + 10, `${h1} → ${hp2}`);
    t.check("…and not on the GM's", Math.abs(hg2 - h1) < 1, String(hg2));
    const sc = await t.g(`const s = game.settings.settings.get(MOD + ".puppetCardScale"); return { scope: s.scope, min: s.range.min, max: s.range.max }`);
    t.check("Card scale is a per-player setting, 0.5–2", sc.scope === "client" && sc.min === 0.5 && sc.max === 2, JSON.stringify(sc));
  } finally { await t.p(`await game.settings.set(MOD, "puppetCardScale", 1); return true`).catch(() => {}); await cleanup(t); }
});

test(["CARD-22"], "the card follows its character: damage shows at once", async t => {
  const ids = await cardStage(t);
  try {
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ "system.attributes.hp.value": 8 }); return true`);
    await t.sleep(1500);
    t.check("HP 8/31 shows on the GM's card", byId(await t.snap(), ids.pc).label.text.includes("8/31"));
    t.check("…and on the player's", byId(await t.psnap(), ids.pc).label.text.includes("8/31"));
  } finally { await cleanup(t); }
});

test(["CARD-11", "CARD-17", "CARD-18", "CARD-19", "CARD-28"], "templates: values, conditions, formatting, pieces, hidden lines, and methods never run", async t => {
  await cardStage(t);
  try {
    const r = await t.g(`${C} const a = game.actors.getName("Borin (card test)"); const f = src => C.fillTemplate(src, { actor: a, token: null, label: "Lbl" });
      const text = res => res.error ? "ERR" : res.lines.map(l => l.parts.map(p => p.map(x => x.t === "text" ? x.s : x.t === "icon" ? "<" + x.name + ">" : "<bar " + x.value + "/" + x.max + ">").join("")).join(" | ")).join("\\n");
      const hpBefore = a.system.attributes.hp.value;
      const out = {
        name: text(f("{{name}}")), actor: text(f("{{actor.name}}")), missing: text(f("{{no.such.path}}")),
        cond: text(f("{{#if (eq system.attributes.hp.value 24)}}[fa-heart] Healthy{{/if}}")), fmt: text(f("{{numberFormat system.attributes.ac.value sign=true}}")),
        cols3: text(f("A [|] B [|] C")), cols4: text(f("A [|] B [|] C [|] D")), cols5: text(f("A [|] B [|] C [|] D [|] E")), gap: f("[gap]").lines.length, unknown: text(f("[hello] x")),
        bar: text(f("[bar:system.attributes.hp.value/system.attributes.hp.max]")), bar1: text(f("[bar1:green-red]")), amp: text(f("A & B <b>x</b>")),
        broken: !!f("{{#if class}}x").error, method: text(f("x{{delete}}y{{actor.update}}z")),
        hpAuto: f("[hpbar]").lines[0]?.parts[0][0], hpObj: f("[hpbar:system.attributes.hp]").lines[0]?.parts[0][0],
        hpPaths: f("[hpbar:system.attributes.hp.value/system.attributes.hp.max/system.attributes.ac.value]").lines[0]?.parts[0][0],
        hpColour: f("[hpbar:#c33]").lines[0]?.parts[0][0]?.style, hpMissing: f("[hpbar:system.no.such]").lines.length,
        expand: C.expandPieces("[fa-shield] {{system.[odd key]}} [bar1:#c33] [|] [large]")
      };
      await new Promise(res => setTimeout(res, 800));
      out.stillThere = !!game.actors.getName("Borin (card test)"); out.hpSame = game.actors.getName("Borin (card test)")?.system.attributes.hp.value === hpBefore;
      return out`);
    t.check("{{name}} is the puppet's label", r.name === "Lbl", r.name);
    t.check("{{actor.name}} is the actor's own name", r.actor === "Borin (card test)", r.actor);
    t.check("a missing path fills in as nothing, and the empty line is hidden (CARD-17)", r.missing === "", JSON.stringify(r.missing));
    t.check("a condition and an icon", r.cond === "<heart> Healthy", r.cond);
    t.check("numberFormat sign=true", r.fmt === "+19", r.fmt);
    t.check("[|] makes columns: three…", r.cols3 === "A | B | C", r.cols3);
    t.check("…and up to four", r.cols4 === "A | B | C | D", r.cols4);
    t.check("a fourth divider shows as text", r.cols5.includes("[|]"), r.cols5);
    t.check("[gap] keeps an empty line", r.gap === 1);
    t.check("an unknown [word] stays as typed", r.unknown === "[hello] x", r.unknown);
    t.check("[bar:value/max]", r.bar === "<bar 24/31>", r.bar);
    t.check("[bar1] uses the prototype token's Bar 1 (HP)", r.bar1 === "<bar 24/31>", r.bar1);
    t.check("text isn't escaped (drawn as text, never HTML)", r.amp === "A & B <b>x</b>", r.amp);
    t.check("a broken template is caught", r.broken);
    t.check("CARD-18: {{delete}} and {{actor.update}} fill in as nothing…", r.method === "xyz", r.method);
    t.check("…and nothing happened to the actor", r.stillThere && r.hpSame);
    t.check("CARD-13a: [hpbar] reads system.attributes.hp, green-red", r.hpAuto?.t === "bar" && r.hpAuto.value === 24 && r.hpAuto.max === 31 && r.hpAuto.style === "green-red", JSON.stringify(r.hpAuto));
    t.check("[hpbar:path] reads an HP object", r.hpObj?.value === 24 && r.hpObj?.max === 31, JSON.stringify(r.hpObj));
    t.check("[hpbar:current/max/temp] takes three paths (temp here: the AC, 19)", r.hpPaths?.value === 24 && r.hpPaths?.temp === 19, JSON.stringify(r.hpPaths));
    t.check("[hpbar:#c33] gives a fixed colour", r.hpColour === "#c33", r.hpColour);
    t.check("a path with no HP there: no bar (the line hides)", r.hpMissing === 0, String(r.hpMissing));
    t.check("brackets inside {{ }} are left to Handlebars", r.expand.includes("{{system.[odd key]}}") && r.expand.startsWith('{{icon "shield"}}'), r.expand);
  } finally { await cleanup(t); }
});

test(["CARD-12"], "icons come from Foundry's own Font Awesome; an unknown name shows nothing", async t => {
  const r = await t.g(`${C} const a = game.actors.contents[0]; const f = src => C.fillTemplate(src, { actor: a, token: null, label: "x" }).lines;
    return { known: f("[fa-shield] x")[0]?.parts[0][0], alone: f("[fa-shield]").length, unknown: f("[fa-no-such-icon-xyz] x")[0]?.parts[0].length }`);
  t.check("[fa-shield] becomes an icon piece", r.known?.t === "icon" && r.known?.name === "shield", JSON.stringify(r.known));
  t.check("CARD-17: a line with only icons hides (no lone icon when its value is missing)", r.alone === 0, String(r.alone));
  t.info("whether an unknown icon draws nothing is checked when drawing (glyph lookup); here only that the template keeps it as an icon piece");
});

test(["CARD-13a", "CARD-14"], "temp HP shows in the Classic design's text and as a segment on the bar", async t => {
  const ids = await cardStage(t);
  try {
    await t.g(`await game.actors.get(${JSON.stringify(ids.actor)}).update({ "system.attributes.hp.temp": 5 }); return true`); await t.sleep(1500);
    const text = byId(await t.snap(), ids.pc).label.text;
    t.check("the HP text shows (+5)", text.includes("24/31 (+5)"), text);
    const st = await t.g(`const C = await import("/modules/puppet-art-theater/scripts/puppet-card.js"); const a = game.actors.get(${JSON.stringify(ids.actor)});
      return C.fillTemplate("[hpbar]", { actor: a, token: null, label: "x" }).lines[0].parts[0][0]`);
    t.check("[hpbar] carries the temp HP", st.temp === 5, JSON.stringify(st));
    t.info("the segment's look (light blue after the fill, the bar rescaling past max) is drawing only; checked by eye");
  } finally { await cleanup(t); }
});

test(["CARD-13b", "CARD-28"], "counters: lit and dimmed icons, hide0, four columns", async t => {
  await cardStage(t);
  try {
    const r = await t.g(`const C = await import("/modules/puppet-art-theater/scripts/puppet-card.js"); const a = game.actors.getName("Borin (card test)");
      const f = src => C.fillTemplate(src, { actor: a, token: null, label: "x" }).lines;
      return { fixed: f("[pips:1/3:dice-d20:#d33]")[0]?.parts[0][0], obj: f("[pips:system.attributes.hp:circle]")[0]?.parts[0][0],
        hidden: f("[pips:0/4:skull:hide0]").length, shown: f("[pips:2/4:skull:hide0]")[0]?.parts[0][0]?.value, noMax: f("[pips:0/0:star]").length,
        four: f("[pips:1/3:star] [|] [pips:0/4:skull:hide0] [|] [pips:1/3:tint:hide0] [|] [pips:2/3:dice-d20]")[0]?.parts.map(p => p.length),
        fifth: JSON.stringify(f("A [|] B [|] C [|] D [|] E")[0]?.parts.at(-1)),
        img: f("[pips:1/2:img=modules/puppet-art-theater/art/card-icons/focus-star.svg]")[0]?.parts[0][0]?.icon,
        builtinLine: C.builtinDesigns().find(d => d.id === "builtin:classic-pf2e").pc.template.split("\\n").at(-1) }`);
    t.check("a fixed counter: 1 of 3 lit, with its icon and colour", r.fixed?.t === "pips" && r.fixed.value === 1 && r.fixed.max === 3 && r.fixed.icon === "dice-d20" && r.fixed.color === "#d33", JSON.stringify(r.fixed));
    t.check("a path to an object with value and max", r.obj?.value === 24 && r.obj?.max === 10, JSON.stringify(r.obj));
    t.check("hide0 at 0: not shown (the line hides)", r.hidden === 0, String(r.hidden));
    t.check("hide0 above 0: shown like any counter", r.shown === 2, String(r.shown));
    t.check("a max of 0 isn't shown", r.noMax === 0, String(r.noMax));
    t.check("four columns keep their places when a counter hides (the empty one stays)", JSON.stringify(r.four) === "[1,0,1,1]", JSON.stringify(r.four));
    t.check("a fourth divider shows as text", r.fifth.includes("[|]"), r.fifth);
    t.check("an image icon (img=path)", r.img === "img=modules/puppet-art-theater/art/card-icons/focus-star.svg", r.img);
    t.check("Classic (PF2e) ends with the counter line (Focus, Dying, Wounded, Hero Points)", /focus-star.*dying.*blood-drop.*heroPoints/.test(r.builtinLine), r.builtinLine);
    const real = await t.g(`const C = await import("/modules/puppet-art-theater/scripts/puppet-card.js"); const a = game.actors.getName("Borin (card test)");
      await a.increaseCondition("dying"); await a.increaseCondition("dying"); await a.increaseCondition("wounded"); await new Promise(res => setTimeout(res, 1200));
      const line = C.fillTemplate(C.builtinDesigns().find(d => d.id === "builtin:classic-pf2e").pc.template, { actor: a, token: null, label: "x" }).lines.at(-1);
      return line.parts.map(p => p[0] ? p[0].value + "/" + p[0].max : "-")`);
    t.check("real PF2e data: Focus 1/2, Dying 2/4, Wounded 1/3 (an NPC has no Hero Points: that quarter stays empty)", JSON.stringify(real) === JSON.stringify(["1/2", "2/4", "1/3", "-"]), JSON.stringify(real));
    t.info("a counter's value is capped at its max, and at most 10 icons are drawn; HP 24 of max 31 counted as 10 icons above");
  } finally { await cleanup(t); }
});
