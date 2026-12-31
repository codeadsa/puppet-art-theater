// Builds out/report.md from out/results.json, the spec's requirement rows, spec-map.json and findings.md (hand-written).
//   node report.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { HERE, MODULE_DIR } from "./lib/harness.mjs";

const results = JSON.parse(readFileSync(join(HERE, "out/results.json"), "utf8"));
const map = existsSync(join(HERE, "spec-map.json")) ? JSON.parse(readFileSync(join(HERE, "spec-map.json"), "utf8")).ids : {};
const findings = existsSync(join(HERE, "findings.md")) ? readFileSync(join(HERE, "findings.md"), "utf8") : "";
const spec = ["docs/requirements.md", "docs/stages.md"].flatMap(f => { try { return readFileSync(join(MODULE_DIR, f), "utf8").split(/\r?\n/); } catch(err) { return []; } });

// The spec's rows (an ID that appears twice keeps both texts)
const rows = [];
for ( const l of spec ) {
  const m = l.match(/^\| ((?:PAT|STG)-\d+[a-z]?) \| (.*)$/);
  if ( m ) rows.push({ id: m[1], text: m[2].replace(/<br>/g, " ").replace(/\*\*/g, "").replace(/\|\s*(Agreed|Done)[^|]*\|?\s*$/, "").slice(0, 110) });
}
const byId = new Map();
for ( const r of results.results ) for ( const id of r.ids ) { if ( !byId.has(id) ) byId.set(id, []); byId.get(id).push(r); }

const sev = { fail: 5, error: 4, unsure: 3, notbuilt: 2, pass: 1 };
function statusOf(id) {
  const rs = byId.get(id) ?? [];
  const m = map[id];
  if ( !rs.length ) return m ? { s: m.status === "na" ? "N/A" : "MANUAL", note: m.note } : { s: "NO TEST", note: "" };
  let worst = rs.reduce((w, r) => sev[r.status] > sev[w] ? r.status : w, "pass");
  const partlyBuilt = worst === "notbuilt" && rs.some(r => r.status === "pass");   // some of it is built and passes, some isn't built yet
  if ( partlyBuilt ) worst = "pass";
  const checks = rs.reduce((n, r) => n + r.checks.length, 0);
  const fails = rs.flatMap(r => r.checks.filter(c => !c.ok).map(c => c.label));
  const base = partlyBuilt ? "PARTLY BUILT" : { fail: "FAIL", error: "ERROR", unsure: "UNSURE", notbuilt: "NOT BUILT", pass: "PASS" }[worst];
  const partial = m?.status === "partial" ? ` — not automated: ${m.note}` : "";
  const nb = partlyBuilt ? ` — not built yet: ${rs.flatMap(r => r.notes.filter(n => n.kind === "notbuilt").map(n => n.msg)).join("; ")}` : "";
  return { s: base, note: nb + (fails.length ? `failing: ${fails.slice(0, 3).join("; ")}${fails.length > 3 ? "…" : ""}` : `${checks} check${checks === 1 ? "" : "s"}`) + partial, partial: !!partial && worst === "pass" };
}

const seen = new Set(), matrix = [];
for ( const r of rows ) { if ( seen.has(r.id) ) { matrix.push({ ...r, ...statusOf(r.id), dup: true }); continue; } seen.add(r.id); matrix.push({ ...r, ...statusOf(r.id) }); }
const count = s => matrix.filter(m => !m.dup && m.s === s).length;
const tcount = s => results.results.filter(r => r.status === s).length;
const tot = results.results.length, checksAll = results.results.reduce((n, r) => n + r.checks.length, 0), checksOk = results.results.reduce((n, r) => n + r.checks.filter(c => c.ok).length, 0);

const out = [];
out.push("# Puppet Art Theater: requirements test report", "");
out.push(`Run: ${results.at}. Test Foundry v14.371, PF2e 8.7.2, a GM and a player logged in (headless Edge). ${tot} tests, ${checksAll} individual checks (${checksOk} passed, ${checksAll - checksOk} failed).`, "");
out.push("## At a glance", "");
out.push("| | Tests | Requirement IDs |", "|---|---|---|");
out.push(`| ✅ Pass | ${tcount("pass")} | ${count("PASS")} (${matrix.filter(m => !m.dup && m.s === "PASS" && m.partial).length} of them only partly automated: the look is manual) |`);
out.push(`| ❌ Fail | ${tcount("fail")} | ${count("FAIL")} |`);
out.push(`| ⚠️ Error (the test itself broke) | ${tcount("error")} | ${count("ERROR")} |`);
out.push(`| ❓ Unsure | ${tcount("unsure")} | ${count("UNSURE")} |`);
out.push(`| 🚧 Not built yet (planned) | ${tcount("notbuilt")} | ${count("NOT BUILT")} |`);
out.push(`| ✅🚧 Partly built (the built part passes) | | ${count("PARTLY BUILT")} |`);
out.push(`| 👁 Needs a human / not testable here | | ${count("MANUAL")} manual, ${count("N/A")} nothing to execute |`);
out.push(`| No test | | ${count("NO TEST")} |`, "");
if ( findings ) out.push(findings.trim(), "");

out.push("## Spec lint (the spec checked against itself and the module)", "");
const lint = results.results.filter(r => r.ids.includes("SPEC"));
for ( const r of lint ) { out.push(`- ${r.status === "pass" ? "✅" : "❌"} ${r.title}`); for ( const c of r.checks.filter(c => !c.ok) ) out.push(`  - ${c.label}${c.detail ? `: \`${c.detail.slice(0, 200)}\`` : ""}`); }
out.push("");
out.push("## Failing checks (automatic list)", "");
const bad = results.results.filter(r => ["fail", "error", "unsure"].includes(r.status));
if ( !bad.length ) out.push("None.", "");
for ( const r of bad ) {
  out.push(`### ${r.status.toUpperCase()}: ${r.title}`, `Covers ${r.ids.join(", ")} (suite ${r.suite})`, "");
  for ( const c of r.checks.filter(c => !c.ok) ) out.push(`- ❌ ${c.label}${c.detail ? ` — \`${c.detail.replace(/\n/g, " ").slice(0, 240)}\`` : ""}`);
  for ( const n of r.notes.filter(n => n.kind === "unsure") ) out.push(`- ❓ ${n.msg}`);
  if ( r.error ) out.push(`- ⚠️ ${r.error}`);
  out.push("");
}

out.push("## Console errors seen during the whole run, and which test raised them", "");
const withErr = results.results.filter(r => r.pageErrors?.length);
if ( !withErr.length ) out.push("None from the module.", "");
for ( const r of withErr ) { out.push(`- **${r.title}** (${r.ids.slice(0, 3).join(", ")})`); for ( const e of [...new Set(r.pageErrors)].slice(0, 4) ) out.push(`  - \`${e.slice(0, 300)}\``); }
out.push("");

out.push("## Notes recorded by the tests", "");
for ( const r of results.results ) for ( const n of r.notes.filter(n => n.kind === "info" || n.kind === "notbuilt") ) out.push(`- (${r.ids.slice(0, 3).join(", ")}) ${n.msg}`);
out.push("");

out.push("## Every requirement", "", "| ID | Result | What was checked / note | Requirement (start of the spec text) |", "|---|---|---|---|");
const icon = { PASS: "✅", FAIL: "❌", ERROR: "⚠️", UNSURE: "❓", "NOT BUILT": "🚧", "PARTLY BUILT": "✅🚧", MANUAL: "👁", "N/A": "—", "NO TEST": "·" };
for ( const m of matrix ) out.push(`| ${m.id}${m.dup ? " (2nd row: the ID is used twice, results are shared)" : ""} | ${icon[m.s]} ${m.s}${m.partial ? " (partly)" : ""} | ${(m.note ?? "").replace(/\|/g, "/").slice(0, 200)} | ${m.text.replace(/\|/g, "/")} |`);
out.push("");

out.push("## Every test", "", "| Suite | Test | Covers | Result | Checks | Time |", "|---|---|---|---|---|---|");
for ( const r of results.results ) out.push(`| ${r.suite} | ${r.title.replace(/\|/g, "/")} | ${r.ids.join(", ")} | ${r.status} | ${r.checks.filter(c => c.ok).length}/${r.checks.length} | ${(r.ms / 1000).toFixed(0)}s |`);
writeFileSync(join(HERE, "out/report.md"), out.join("\n"));
console.log(`report written: out/report.md (${matrix.length} rows)`);
