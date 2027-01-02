// Module settings (§9b), emotion lists (PAT-44a) and face drawings (PAT-47), checked inside Foundry.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, suite, MODULE_DIR } from "../lib/harness.mjs";
suite("b-settings");

// spec row -> [setting key, default, scope, listed in Configure Settings]
const TABLE = [
  ["PAT-23", "puppetHeight", 40, "world", true], ["PAT-21", "showLabels", true, "world", true],
  ["CARD-37", "puppetCardActive", "builtin:name-only", "world", true], ["CARD-20", "puppetCardWho", "everyone", "world", true], ["CARD-58", "puppetCardPosition", "stage", "world", true], ["CARD-25", "puppetCardScale", 1, "client", true],
  ["PAT-24a", "puppetEdge", "rim", "world", false], ["PAT-32c", "activateOnFirst", true, "world", true], ["PAT-32g", "fillOrder", "edges", "world", true], ["PAT-72", "hideOnSceneChange", false, "world", true], ["STG-20", "npcEmotionCarry", "off", "world", true],
  ["PAT-51", "hoverDelay", 450, "world", true], ["PAT-51e", "stageHoverDelay", 700, "world", true], ["PAT-51d", "gmHoverTalk", true, "world", true], ["PAT-51c", "playersHoverTalk", true, "world", true], ["PAT-51f", "voiceTalk", false, "client", true], ["PAT-51f", "voiceSensitivity", 50, "client", true], ["PAT-51f", "voiceFromAV", true, "world", true], ["PAT-44b", "playersSetEmotion", true, "world", true],
  ["PAT-65j", "playersRequestStage", true, "world", true], ["PAT-95c", "playersCameo", true, "world", true], ["PAT-95c", "playersStealShow", true, "world", true],
  ["PAT-95a", "cameoAutoAccept", true, "world", true], ["PAT-30c", "stageRaise", 50, "client", true], ["PAT-53", "spotlightSpeaking", true, "world", true],
  ["PAT-53a", "spotlightDim", 50, "world", true], ["PAT-46a", "faceFeatures", true, "world", true], ["PAT-47", "faceExpression", true, "world", true],
  ["PAT-49", "mouthFlap", "mouth", "world", true], ["PAT-49", "idleBlink", true, "world", true], ["PAT-48", "halfBody", true, "world", true],
  ["PAT-41b", "emotionHoldSeconds", 30, "world", true],
  ["PAT-67", "backdropFx", true, "client", true], ["PAT-90", "backdropAmbience", true, "client", true], ["PAT-71h", "defaultBackdrop", "modules/puppet-art-theater/art/default-backdrop.svg", "world", true],
  ["PAT-39b", "verySlowSpeed", 50, "world", true], ["PAT-39b", "slowSpeed", 75, "world", true], ["PAT-39b", "fastSpeed", 125, "world", true],
  ...Object.entries({ slide: 0.8, fade: 0.5, rise: 0.7, pop: 0.45, walkUp: 1.6, flip: 0.7 }).map(([k, v]) => ["PAT-39a", `dur_${k}`, v, "world", true]),
  ...Object.entries({ crossfade: 0.8, fadeBlack: 1.0, slideLeft: 1.0, slideRight: 1.0, slideUp: 1.0, slideDown: 1.0 }).map(([k, v]) => ["PAT-39a", `bdDur_${k}`, v, "world", true])
];

test(["PAT-39a", "PAT-39b", "PAT-39c", "PAT-23", "PAT-30", "PAT-21", "PAT-32c", "PAT-72", "PAT-51", "PAT-53a", "PAT-46a", "PAT-47", "PAT-49", "PAT-48", "PAT-67", "PAT-71h", "PAT-30c", "PAT-44b", "PAT-51c", "PAT-65j", "PAT-95a", "PAT-95c"],
  "every setting in §9b exists with the stated default, scope and listing", async t => {
  const reg = await t.g(`return Object.fromEntries([...game.settings.settings].filter(([k]) => k.startsWith(MOD + ".")).map(([k, v]) => [k.slice(MOD.length + 1), { def: v.default, scope: v.scope, config: !!v.config, type: v.type?.name ?? String(v.type) }]))`);
  for ( const [id, key, def, scope, config] of TABLE ) {
    const s = reg[key];
    if ( !t.check(`${key} (${id}) is registered`, !!s) ) continue;
    t.check(`${key}: default ${JSON.stringify(def)}`, s.def === def, `is ${JSON.stringify(s.def)}`);
    t.check(`${key}: ${scope} setting`, s.scope === scope, s.scope);
    t.check(`${key}: ${config ? "listed in Configure Settings" : "not listed"}`, s.config === config, String(s.config));
  }
  const listed = Object.entries(reg).filter(([, s]) => s.config).map(([k]) => k);
  const unknown = listed.filter(k => !TABLE.some(r => r[1] === k));
  t.check("every listed setting is in the spec's table (nothing undocumented)", !unknown.length, unknown.join(", "));
});

test(["SPEC"], "spec lint: §9b's total ('28 entries in total') matches the settings actually listed", async t => {
  const listed = await t.g(`return [...game.settings.settings].filter(([k, v]) => k.startsWith(MOD + ".") && v.config).length`);
  const said = Number(readFileSync(join(MODULE_DIR, "docs/requirements.md"), "utf8").match(/(\d+) (?:settings are listed in all|entries in total)/)?.[1]);
  t.check("the spec's count of listed settings is right", listed === said, `${listed} are listed; the spec says ${said}`);
});

test(["PAT-39a", "PAT-39b"], "each duration/speed setting's hint states its default", async t => {
  const rows = await t.g(`return [...game.settings.settings].filter(([k, v]) => k.startsWith(MOD + ".") && /(^|\\.)(dur_|bdDur_|verySlowSpeed|slowSpeed|fastSpeed)/.test(k)).map(([k, v]) => ({ k, def: v.default, hint: game.i18n.localize(v.hint) }))`);
  t.check("there are 15 duration and speed settings", rows.length === 15, String(rows.length));
  for ( const r of rows ) t.check(`${r.k}: hint mentions ${r.def}`, r.hint.includes(String(r.def)), r.hint);
});

test("SPEC", "spec lint: the settings window's group headings match §9b (seven groups, incl. Puppet Cards)", async t => {
  const src = readFileSync(join(MODULE_DIR, "scripts/settings-headings.js"), "utf8");
  const n = (src.match(/\{ first:/g) ?? []).length;
  t.info(`${n} group headings in the code; the spec's §9b says seven groups, Puppet Cards second`);
  const word = readFileSync(join(MODULE_DIR, "docs/requirements.md"), "utf8").match(/shown in (\w+) groups/)?.[1];
  const said = { five: 5, six: 6, seven: 7, eight: 8 }[word];
  t.check("heading count matches the number of groups the spec names", n === said, `${n} in code; the spec says ${word}`);
  // And they show up in the rendered settings window.
  const heads = await t.g(`const app = new foundry.applications.settings.SettingsConfig(); await app.render({ force: true }); await new Promise(r => setTimeout(r, 1200));
    const el = app.element; const h = [...el.querySelectorAll(".pat-settings-heading")].map(e => e.textContent.trim()); await app.close(); return h`);
  t.check("headings render in Configure Settings", heads.length >= 6, heads.join(" | "));
});

test("PAT-44a", "emotion picker groups are exactly the ones in the spec", async t => {
  const g = await t.g(`const m = await import("/modules/puppet-art-theater/scripts/emotion-menu.js"); return m.EMOTION_GROUPS`);
  const want = { anger: ["annoyed", "mad", "anger", "rage"], surprise: ["surprise", "shock"], love: ["blush", "admire", "love", "starstruck"], happy: ["happy", "beaming", "laugh", "sidesplitting"],
    sad: ["sad", "cry", "bawling"], idea: ["thinking", "monocle", "idea"], sick: ["unwell", "woozy", "sick", "puke"], worried: ["sweat", "worried", "fear"], tired: ["tired", "sleep"], confused: ["confused", "dizzy"], disgust: ["cringe", "disgust"] };
  t.check("the same groups, in the same order, mildest to strongest", JSON.stringify(g) === JSON.stringify(want), JSON.stringify(g));
  const ids = await t.g(`const m = await import("/modules/puppet-art-theater/scripts/emotions.js"); return m.emotionsData().emotions.map(e => e.id)`);
  const grouped = new Set(Object.values(want).flat());
  const alone = ids.filter(i => !grouped.has(i)).sort();
  t.check("stand-alone rows are Emotional, Naughty, Sigh, Smug, Tease and Unamused (spec)", JSON.stringify(alone) === JSON.stringify(["emotional", "naughty", "sigh", "smug", "tease", "unamused"]), alone.join(", "));
  t.check("every grouped emotion exists", [...grouped].every(i => ids.includes(i)), [...grouped].filter(i => !ids.includes(i)).join(", "));
});

test(["SPEC"], "spec lint: the §9a emotion table and PAT-45's count match the emotions in the data", async t => {
  const spec = readFileSync(join(MODULE_DIR, "docs/requirements.md"), "utf8");
  const tableNames = [...spec.split("### Starting emotions")[1].split("Notes:")[0].matchAll(/^\| [\w]+ \| \*\*([^*]+)\*\*/gm)].map(m => m[1].replace(/<clear>/i, "").replace(/\s*\(.*$/, "").trim().toLowerCase().replace(/[^a-z]/g, "")).filter(Boolean);
  const data = await t.g(`const m = await import("/modules/puppet-art-theater/scripts/emotions.js"); return m.emotionsData().emotions.map(e => [e.id, game.i18n.localize(e.name)])`);
  const norm = s => s.toLowerCase().replace(/\s*\(.*$/, "").replace(/[^a-z]/g, "");
  const inData = data.map(([id, n]) => [id, norm(n)]);
  const notInTable = inData.filter(([id, n]) => !tableNames.includes(n) && !tableNames.includes(id)).map(([id]) => id);
  const notInData = tableNames.filter(n => !inData.some(([id, nm]) => nm === n || id === n));
  t.info(`${data.length} emotions in the data; PAT-45 says 'now 22'`);
  t.check("every emotion in the data is described in the §9a table", !notInTable.length, `missing from the table: ${notInTable.join(", ")}`);
  t.check("every emotion in the §9a table exists in the data", !notInData.length, notInData.join(", "));
  const said = Number(spec.match(/\(now (\d+):/)?.[1]);
  t.check("PAT-45's count ('now N') matches the data", data.length === said, `${data.length} in the data; the spec says ${said}`);
});

test("PAT-47", "every emotion draws its face expression without errors", async t => {
  const res = await t.g(`const A = await import("/modules/puppet-art-theater/scripts/face-art.js"); const E = await import("/modules/puppet-art-theater/scripts/emotions.js");
    const f = { eyeL: { x: 100, y: 100 }, eyeR: { x: 160, y: 104 }, mouth: { x: 130, y: 165 }, skinL: "#d2b19e", skinR: "#d2b19e" };
    const out = {}; for ( const e of E.emotionsData().emotions ) { try { const parts = A.expressionParts(f, e.id); out[e.id] = parts.length; } catch(err) { out[e.id] = "ERR " + err.message; } }
    return { out, eye: A.EYE_EMOTIONS, mouth: A.MOUTH_EMOTIONS }`);
  const errs = Object.entries(res.out).filter(([, v]) => typeof v === "string");
  t.check("no emotion throws while drawing its face", !errs.length, errs.map(e => e.join(": ")).join("; "));
  const none = Object.entries(res.out).filter(([, v]) => v === 0).map(([k]) => k);
  t.check("every emotion has a face drawing (Idea now has one too)", !none.length, `no parts: ${none.join(", ")}`);
  const all = Object.keys(res.out);
  t.check("EYE_EMOTIONS and MOUTH_EMOTIONS only name real emotions", [...res.eye, ...res.mouth].every(i => all.includes(i)), [...res.eye, ...res.mouth].filter(i => !all.includes(i)).join(", "));
});

test(["PAT-38", "PAT-61b"], "a first install starts with Random for both the puppet and the backdrop transition", async t => {
  const d = await t.g(`return game.settings.settings.get("puppet-art-theater.backstageChoices").default`);
  t.check("puppet transition defaults to random", d.transition === "random", JSON.stringify(d));
  t.check("backdrop transition defaults to random", d.bdTransition === "random", JSON.stringify(d));
  t.check("speed stays Normal", d.speed === "normal" && d.bdSpeed === "normal");
});
