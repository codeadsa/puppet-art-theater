// Runs the PAT test suites against the test Foundry. Usage:
//   node run.mjs                 everything
//   node run.mjs a-static b-stage     only those suite files (suites/*.mjs without the extension)
//   node run.mjs --id PAT-32a    only tests that cover this requirement ID
//   node run.mjs --grep "emoji|lineup"   only tests whose title matches
//   add --merge to keep the earlier results of suites that aren't run now
//   node run.mjs --list
import { readdirSync, writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { open, sleep } from "./lib/drv.mjs";
import { registry, HERE, makeContext, resetWorld, prep, reloadPage } from "./lib/harness.mjs";

const args = process.argv.slice(2);
const idFilter = args.includes("--id") ? args[args.indexOf("--id") + 1] : null;
const grep = args.includes("--grep") ? new RegExp(args[args.indexOf("--grep") + 1], "i") : null;
const names = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--id" && args[i - 1] !== "--grep");
const files = readdirSync(join(HERE, "suites")).filter(f => f.endsWith(".mjs")).map(f => f.replace(/\.mjs$/, "")).sort();
for ( const f of files ) if ( !names.length || names.includes(f) ) await import(`./suites/${f}.mjs`);
let tests = registry.filter(t => (!idFilter || t.ids.includes(idFilter)) && (!grep || grep.test(t.title)));
if ( args.includes("--list") ) { for ( const t of tests ) console.log(`${t.suite}  ${t.ids.join(",")}  ${t.title}`); process.exit(0); }

const out = join(HERE, "out");
mkdirSync(out, { recursive: true });
const results = [];
const save = () => writeFileSync(join(out, args.includes("--merge") ? "results.partial.json" : "results.json"), JSON.stringify({ at: new Date().toISOString(), results }, null, 1));
let gm = null, pl = null;
const needBrowser = tests.some(t => !t.opts.static);
const PASSWORD = { "Player 1": "p1" };
async function login() {
  gm?.close(); pl?.close();
  gm = await open("gm", 9341, 1600, 900); pl = await open("p1", 9342, 1600, 900);
  await gm.join("Gamemaster"); await prep(gm);
  await pl.join("Player 1", PASSWORD["Player 1"]); await prep(pl);
  await sleep(1500);
}
if ( needBrowser ) await login();
const consoleErrors = new Set();
const harvest = () => { for ( const s of [gm, pl] ) { if ( !s ) continue; for ( const e of s.errors.splice(0) ) consoleErrors.add(`[${s.name}] ${String(e).split("\n")[0]}`); for ( const l of s.logs.splice(0) ) if ( /puppet|PAT|\.mjs|undefined|TypeError/i.test(l) ) consoleErrors.add(`[${s.name}] ${l}`); } };

let n = 0;
for ( const tst of tests ) {
  n++;
  const rec = { suite: tst.suite, ids: tst.ids, title: tst.title, checks: [], notes: [], status: "pass", ms: 0 };
  const t0 = Date.now();
  process.stdout.write(`[${n}/${tests.length}] ${tst.suite} ${tst.ids.join(",")} ${tst.title} ... `);
  const t = makeContext(gm, pl, rec);
  try {
    if ( !tst.opts.static ) { try { await resetWorld(gm, pl); } catch ( e ) { console.log("(re-login)"); await login(); await resetWorld(gm, pl); } }
    await Promise.race([tst.fn(t), new Promise((_, rej) => setTimeout(() => rej(new Error("test timed out (150 s)")), 150000))]);
  } catch ( e ) { rec.status = "error"; rec.error = String(e.stack ?? e).split("\n").slice(0, 4).join(" | "); }
  try { if ( !tst.opts.static ) await t.cleanup(); } catch {}
  if ( rec.status !== "error" ) rec.status = rec.checks.some(c => !c.ok) ? "fail" : (rec.notes.some(x => x.kind === "unsure") ? "unsure" : (rec.notes.some(x => x.kind === "notbuilt") ? "notbuilt" : "pass"));
  if ( rec.status === "pass" && !rec.checks.length ) rec.status = "error", rec.error = "test made no checks";
  rec.ms = Date.now() - t0;
  results.push(rec);
  // Page errors and warnings raised during this test, attributed to it
  rec.pageErrors = [];
  for ( const s of [gm, pl] ) { if ( !s ) continue; for ( const e of s.errors ) rec.pageErrors.push(`[${s.name}] ${String(e).split("\n").slice(0, 4).join(" ⏎ ")}`); for ( const l of s.logs ) if ( /puppet|PAT|\.mjs|undefined|TypeError/i.test(l) && !/hardware acceleration/i.test(l) ) rec.pageErrors.push(`[${s.name}] ${l}`); }
  harvest();
  // A page error can leave the module's animation loop dead (see the report): start the next test on fresh pages.
  if ( rec.pageErrors.length && !tst.opts.static ) { try { await reloadPage(gm); await reloadPage(pl); rec.reloaded = true; } catch ( e ) { console.log("(reload failed: " + e.message + ")"); } }
  console.log(rec.status.toUpperCase() + (rec.status === "fail" ? "  " + rec.checks.filter(c => !c.ok).map(c => c.label).join("; ") : "") + (rec.error ? "  " + rec.error.slice(0, 160) : ""));
  save();
}
let final = results, finalErrors = [...consoleErrors];
if ( args.includes("--merge") ) {                      // keep earlier results for the suites that weren't run now
  try {
    const old = JSON.parse(readFileSync(join(out, "results.json"), "utf8"));
    // Replace by test (suite + title); when whole suites were run (no --id/--grep), drop their old entries first (renamed tests).
    const key = r => `${r.suite}|${r.title}`;
    const wholeSuites = !idFilter && !grep;
    const ran = new Set(results.map(r => r.suite)), fresh = new Set(results.map(key));
    final = [...old.results.filter(r => !fresh.has(key(r)) && !(wholeSuites && ran.has(r.suite))), ...results];
    finalErrors = [...new Set([...(old.consoleErrors ?? []), ...consoleErrors])];
  } catch {}
}
writeFileSync(join(out, "results.json"), JSON.stringify({ at: new Date().toISOString(), consoleErrors: finalErrors, results: final }, null, 1));
gm?.close(); pl?.close();
const c = s => results.filter(r => r.status === s).length;
console.log(`\nDone: ${results.length} tests: ${c("pass")} pass, ${c("fail")} fail, ${c("unsure")} unsure, ${c("notbuilt")} not built, ${c("error")} error`);
process.exit(0);
