// Static checks of the module's files, settings, emotion data and language keys (§1, §5, §9b).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { test, suite, MODULE_DIR } from "../lib/harness.mjs";
suite("a-static");

const rd = p => readFileSync(join(MODULE_DIR, p), "utf8");
const scripts = () => readdirSync(join(MODULE_DIR, "scripts")).filter(f => f.endsWith(".js")).map(f => [f, rd(`scripts/${f}`)]);
const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("PAT-4", "no required or optional dependencies; no libWrapper/socketlib/jQuery", async t => {
  const m = JSON.parse(rd("module.json"));
  t.check("module.json declares no relationships / dependencies", !m.relationships && !m.dependencies && !m.requires && !m.recommends, JSON.stringify(m.relationships ?? ""));
  const bad = [];
  for ( const [f, src] of scripts() ) { const c = stripComments(src); if ( /libWrapper|socketlib|jQuery|\$\(\s*["'`<#.]/.test(c) ) bad.push(f); }
  t.check("no script uses libWrapper, socketlib or jQuery", !bad.length, bad.join(", "));
}, { static: true });

test(["PAT-43", "PAT-4"], "Token Magic FX isn't used anywhere", async t => {
  const bad = [];
  for ( const [f, src] of scripts() ) if ( /tokenmagic|TokenMagic|tmfx|useTMFX/i.test(stripComments(src)) ) bad.push(f);
  t.check("no script references Token Magic FX", !bad.length, bad.join(", "));
  t.check("emotions.json has no tmfx fields", !/tmfx/i.test(rd("data/emotions.json")));
  t.check("no useTMFX setting text in the language file", !/TMFX|Token Magic/i.test(rd("lang/en.json")));
}, { static: true });

test("PAT-1", "no chat hooks or messages, no text boxes on the stage", async t => {
  const bad = [];
  for ( const [f, src] of scripts() ) if ( /ChatMessage\.create|createChatMessage|renderChatMessage|chatMessage/.test(stripComments(src)) ) bad.push(f);
  t.check("no script creates or hooks chat messages", !bad.length, bad.join(", "));
}, { static: true });

test("PAT-46", "face model and pose model are shipped locally; no outside code is loaded", async t => {
  const files = readdirSync(join(MODULE_DIR, "lib/mediapipe"), { recursive: true }).filter(f => /\.(task|tflite|wasm|js|mjs)$/.test(f));
  const sized = files.map(f => [f, statSync(join(MODULE_DIR, "lib/mediapipe", f)).size]);
  t.info(sized.map(([f, s]) => `${f} ${(s / 1e6).toFixed(1)} MB`).join("; "));
  const model = sized.filter(([f]) => /\.(task|tflite)$/.test(f));
  t.check("two model files (face and pose) are shipped", model.length >= 2, model.map(([f]) => f).join(", "));
  const total = sized.reduce((a, [, s]) => a + s, 0) / 1e6;
  t.check("lib/mediapipe is about 19 MB (13.5 MB face + 5.8 MB pose, spec)", total > 15 && total < 60, `${total.toFixed(1)} MB`);
  const remote = [];
  // The module's own guide (the card designer's ? button) is only opened in a browser tab, never loaded as code.
  for ( const [f, src] of scripts() ) if ( /https?:\/\/(?!www\.w3\.org|codeadsa\.github\.io\/puppet-art-theater\/)[^\s"'`)]+/.test(stripComments(src)) ) remote.push(f);
  t.check("no script loads anything from a URL (works offline)", !remote.length, remote.join(", "));
}, { static: true });

test("PAT-16", "kroy-tools no longer has the image overlay or the Art Path button", async t => {
  const kt = join(MODULE_DIR, "..", "kroy-tools");
  if ( !existsSync(kt) ) return t.unsure("kroy-tools folder not found next to this module");
  const hits = [];
  for ( const f of readdirSync(kt, { recursive: true }) ) {
    if ( !/\.(js|mjs|json|css)$/.test(f) || /node_modules/.test(f) ) continue;
    const s = readFileSync(join(kt, f), "utf8");
    if ( /imageOverlay|image-overlay|Art Path|artPath/i.test(s) ) hits.push(f);
  }
  t.check("kroy-tools has no image overlay / Art Path code", !hits.length, hits.join(", "));
  t.check("this module keeps a public button registry (imageOverlay.register)", /imageOverlay:\s*\{\s*register/.test(rd("scripts/main.js")));
}, { static: true });

test("PAT-44", "emotions are data in a JSON file; every emotion has all its art on disk", async t => {
  const d = JSON.parse(rd("data/emotions.json"));
  t.check("a list of emotions", Array.isArray(d.emotions) && d.emotions.length > 20, `${d.emotions?.length} emotions`);
  const missing = [], noMotion = [];
  for ( const e of d.emotions ) {
    for ( const k of [e.badge, e.effect?.art, e.held] ) if ( k && !existsSync(join(MODULE_DIR, k.replace(/^modules\/puppet-art-theater\//, ""))) ) missing.push(`${e.id}:${k}`);
    if ( !e.badge || !e.effect?.art || !e.held ) missing.push(`${e.id}: badge/effect/held field missing`);
    if ( e.puppetMotion && !(d.puppetMotions ?? []).includes(e.puppetMotion) ) noMotion.push(`${e.id}:puppet ${e.puppetMotion}`);
    if ( e.effect?.motion && !(d.motions ?? []).includes(e.effect.motion) ) noMotion.push(`${e.id}:effect ${e.effect.motion}`);
  }
  t.check("every badge, effect and held art file exists", !missing.length, missing.join("; "));
  t.check("every effect and puppet motion is a named motion in the file", !noMotion.length, noMotion.join("; "));
  t.check("no duplicate emotion ids", new Set(d.emotions.map(e => e.id)).size === d.emotions.length);
}, { static: true });

test("PAT-45", "emotion art is our own SVG (no outside images)", async t => {
  const dir = join(MODULE_DIR, "art/emotions");
  const files = readdirSync(dir);
  t.check("all emotion art is .svg", files.every(f => f.endsWith(".svg")), files.filter(f => !f.endsWith(".svg")).join(", "));
  const ext = files.filter(f => /<image[^>]+href=["']https?:|xlink:href=["']https?:/.test(readFileSync(join(dir, f), "utf8")));
  t.check("no SVG pulls in an outside picture", !ext.length, ext.join(", "));
}, { static: true });

test("PAT-39a", "language file: every key the scripts ask for exists", async t => {
  const lang = JSON.parse(rd("lang/en.json")).PAT;
  const get = path => path.split(".").reduce((o, k) => (o && typeof o === "object") ? o[k] : undefined, lang);
  const missing = new Set();
  for ( const [f, src] of scripts() ) {
    // each script's loc() adds "PAT." and maybe more (the designer: "PAT.Card.Designer.")
    const prefix = src.match(/const loc = [^\n]*?`PAT\.([A-Za-z0-9_.]*)\$\{/)?.[1] ?? "";
    for ( const m of src.matchAll(/\bloc\(\s*["'`]([A-Za-z0-9_.]+)["'`]/g) ) if ( get(prefix + m[1]) === undefined ) missing.add(`${f}: ${prefix}${m[1]}`);
    for ( const m of src.matchAll(/["'`]PAT\.([A-Za-z0-9_.]+)["'`]/g) ) if ( get(m[1]) === undefined ) missing.add(`${f}: PAT.${m[1]}`);
  }
  t.check("no missing language keys", !missing.size, [...missing].join("; "));
}, { static: true });

test("PAT-39c", "emotion names exist for every emotion", async t => {
  const lang = JSON.parse(rd("lang/en.json")).PAT.Emotion ?? {};
  const d = JSON.parse(rd("data/emotions.json")).emotions;
  const missing = d.filter(e => !lang[e.id]).map(e => e.id);
  t.check("every emotion has a display name", !missing.length, missing.join(", "));
}, { static: true });

test("SPEC", "spec lint: requirement IDs are unique", async t => {
  const rows = readFileSync(join(MODULE_DIR, "docs/requirements.md"), "utf8").split("\n").map(l => l.match(/^\| (PAT-\d+[a-z]?) \|/)?.[1]).filter(Boolean);
  const dup = rows.filter((id, i) => rows.indexOf(id) !== i);
  t.check("no ID is used for two rows", !dup.length, [...new Set(dup)].join(", "));
}, { static: true });
