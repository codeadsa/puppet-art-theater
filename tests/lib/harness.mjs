// The test registry and the context each test gets. A test is registered with test(ids, title, fn, opts):
//   ids   one requirement ID or a list ("PAT-32a")
//   fn    async t => { t.check(label, ok, detail); t.unsure(msg); await t.g("..."); }
//   opts  { static: true } runs without a browser; { player: false } doesn't need the player session.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { sleep, BASE } from "./drv.mjs";

export const HERE = join(dirname(fileURLToPath(import.meta.url)), "..");
export const MODULE_DIR = join(HERE, "..");                 // the tests live in the module's repo, in tests/
export const registry = [];
let currentSuite = "";
export const suite = name => { currentSuite = name; };
export function test(ids, title, fn, opts = {}) { registry.push({ ids: [].concat(ids), title, fn, suite: currentSuite, opts }); }

/** What every GM / player page evaluates first: the module's files and the API. */
const M = `const S = await import("/modules/puppet-art-theater/scripts/stage.js"); const St = await import("/modules/puppet-art-theater/scripts/state.js");
  const R = await import("/modules/puppet-art-theater/scripts/stage-renderer.js"); const SP = await import("/modules/puppet-art-theater/scripts/speaking.js");
  const api = game.modules.get("puppet-art-theater").api; const MOD = "puppet-art-theater";
  const tokOf = n => canvas.scene.tokens.find(t => t.actor?.name === n); const heroOf = () => Object.values(St.getState().puppets).find(p => p.autoLabel === "Hero One");\n`;
export const withModule = code => `${M}${code.includes("return") ? code : `return (${code});`}`;

/** Install the page helpers: notification log, auto-answered confirm dialogs. */
export async function prep(page) {
  await page.ev(`window.__notes = []; window.__confirms = []; window.__confirmAnswer = true;
    if ( !ui.notifications.__pat ) {
      for ( const k of ["info", "warn", "error"] ) { const o = ui.notifications[k].bind(ui.notifications);
        ui.notifications[k] = (m, ...r) => { window.__notes.push(k + ": " + String(m)); return o(m, ...r); }; }
      ui.notifications.__pat = true;
      foundry.applications.api.DialogV2.confirm = async cfg => { window.__confirms.push(String(cfg?.window?.title ?? "")); return window.__confirmAnswer; };
    }
    return true`);
}

const DEFAULT_CHOICES = { transition: "fade", speed: "normal", bdTransition: "crossfade", bdSpeed: "normal" };

export function makeContext(gm, pl, rec) {
  const changed = new Map();
  const t = {
    gm, pl, sleep, HERE, MODULE_DIR,
    check(label, ok, detail = "") { rec.checks.push({ label, ok: !!ok, detail: String(detail ?? "") }); return !!ok; },
    unsure(msg) { rec.notes.push({ kind: "unsure", msg }); },
    info(msg) { rec.notes.push({ kind: "info", msg }); },
    /** This requirement belongs to a phase that isn't built yet (planned); confirmed absent, not a failure. */
    notBuilt(msg) { rec.notes.push({ kind: "notbuilt", msg }); },
    /** Eval on the GM / player page with the module's files imported (S stage, St state, R renderer, SP speaking, api, MOD). */
    g: code => gm.ev(withModule(code)),
    p: code => pl.ev(withModule(code)),
    snap: () => gm.ev(withModule("return R.stageSnapshot()")),
    psnap: () => pl.ev(withModule("return R.stageSnapshot()")),
    state: () => gm.ev(withModule("return foundry.utils.deepClone(St.getState())")),
    notes: async page => (await page.ev("return window.__notes ?? []")),
    clearNotes: async page => page.ev("window.__notes = []; window.__confirms = []; return true"),
    confirms: () => gm.ev("return window.__confirms ?? []"),
    shot: (page, name) => page.shot(name),
    /** Set a module world setting for this test (restored afterwards). */
    async set(key, value, page = gm) {
      if ( !changed.has(key) ) changed.set(key, await page.ev(`return foundry.utils.deepClone(game.settings.get("puppet-art-theater", ${JSON.stringify(key)}))`));
      await page.ev(`await game.settings.set("puppet-art-theater", ${JSON.stringify(key)}, ${JSON.stringify(value)}); return true`);
      await sleep(250);
    },
    /** Add n plain-picture puppets (distinct labels) and return their ids. */
    async addPuppets(n, { eye = false, prefix = "P" } = {}) {
      return gm.ev(withModule(`const ids = [];
        for ( let i = 0; i < ${n}; i++ ) { const id = await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: ${JSON.stringify(prefix)} + (i + 1) }); ids.push(id); if ( ${eye} && !St.getState().puppets[id].eye ) await S.toggleEye(id); }
        return ids;`));
    },
    /** Wait until fn (evaluated on the GM page, returns truthy) or time runs out; returns the last value. */
    async waitFor(page, code, ms = 6000) {
      const end = Date.now() + ms; let v;
      while ( Date.now() < end ) { v = await page.ev(withModule(code.includes("return") ? code : `return (${code})`)); if ( v ) return v; await sleep(200); }
      return v;
    },
    /** Forget saved face results for these pictures, so a test starts from "never checked". */
    async forget(...imgs) {
      await gm.ev(`const d = foundry.utils.deepClone(game.settings.get("puppet-art-theater", "faceData") ?? {}); for ( const i of ${JSON.stringify(imgs)} ) delete d[i]; await game.settings.set("puppet-art-theater", "faceData", d); return true`);
      await sleep(400);
    },
    /** Reload these pages (F5): clears anything the module keeps in memory (e.g. a 5-minute mute). */
    async reload(...pages) {
      for ( const page of pages ) {
        await page.go(`${BASE}/game`);
        await page.until("window.game?.ready === true", 120000);
        await sleep(2500);
        await page.ev(`for ( const a of foundry.applications.instances.values() ) if ( a.constructor.name === "UserConfig" ) await a.close(); const n = document.getElementById("notifications"); if ( n ) n.style.display = "none"; return true`);
        await prep(page);
      }
    },
    async cleanup() {
      for ( const [k, v] of changed ) await gm.ev(`await game.settings.set("puppet-art-theater", ${JSON.stringify(k)}, ${JSON.stringify(v)}); return true`).catch(() => {});
      changed.clear();
    }
  };
  return t;
}

/** Reload one page (F5) and put the test helpers back. */
export async function reloadPage(page) {
  await page.go(`${BASE}/game`);
  await page.until("window.game?.ready === true", 120000);
  await sleep(2500);
  await page.ev(`for ( const a of foundry.applications.instances.values() ) if ( a.constructor.name === "UserConfig" ) await a.close(); const n = document.getElementById("notifications"); if ( n ) n.style.display = "none"; return true`);
  await prep(page);
}

/** Back to a clean slate on both pages (empty stopped stage, default choices, no mutes, nothing open). */
export async function resetWorld(gm, pl) {
  await gm.ev(withModule(`
    for ( const k of ["talk", "emotions", "requests", "cameos"] ) SP.setPlayerMute(k, false);
    for ( const j of game.journal.filter(j => j.getFlag(MOD, "stagesJournal")) ) await j.delete();   // saved stages start fresh (stages.md)
    await St.commit(n => { const e = St.emptyState(); for ( const k of Object.keys(n) ) delete n[k]; Object.assign(n, e, { defaultBackdropFx: {} }); });   // tests start with a clean default backdrop (PAT-71i's dust is tested on its own)
    for ( let i = 0; (i < 40) && !(St.getState().stageId && game.journal.find(j => j.getFlag(MOD, "stagesJournal"))?.pages.get(St.getState().stageId)); i++ ) await new Promise(r => setTimeout(r, 100));   // the fresh "Untitled" stage
    await game.settings.set(MOD, "backstageChoices", ${JSON.stringify(DEFAULT_CHOICES)});
    await game.settings.set(MOD, "backstagePosition", {}); await game.settings.set(MOD, "backstageOpen", false);
    // Every module setting back to its default (a clean baseline, whatever earlier runs left behind).
    for ( const [k, s] of game.settings.settings ) {
      if ( !k.startsWith(MOD + ".") ) continue;
      const key = k.slice(MOD.length + 1);
      if ( ["stageState", "faceData", "backstageChoices", "backstagePosition", "backstageOpen", "cameoMacroMade"].includes(key) ) continue;
      if ( JSON.stringify(game.settings.get(MOD, key)) !== JSON.stringify(s.default) ) await game.settings.set(MOD, key, s.default);
    }
    for ( const a of [...foundry.applications.instances.values()] ) if ( ["Backstage", "StageManager"].includes(a.constructor.name) || /Menu|Dialog/.test(a.constructor.name) ) await a.close();   // (Esc with nothing to close opens Foundry's Game Menu)
    for ( const e of document.querySelectorAll(".pat-requests") ) e.replaceChildren();   // empty it (the module keeps using the same box)
    for ( const e of document.querySelectorAll(".pat-cameo-picker") ) e.remove();
    canvas.tokens?.releaseAll(); for ( const u of game.users ) canvas.tokens?.placeables.forEach(t => t.setTarget(false, { user: u, releaseOthers: false, groupSelection: true }));
    R.setPreview(false);
    window.__notes = []; window.__confirms = []; window.__confirmAnswer = true;
    return true`));
  if ( pl ) await pl.ev(withModule(`
    for ( const e of document.querySelectorAll(".pat-cameo-picker") ) e.remove();
    for ( const a of [...foundry.applications.instances.values()] ) if ( /Menu|Dialog/.test(a.constructor.name) ) await a.close();
    canvas.tokens?.releaseAll(); window.__notes = []; return true`)).catch(() => {});
  await sleep(400);
}
