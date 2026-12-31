// Type-ahead search (PAT-44d, 44e, 67b): the Emotion lists (Backstage, the emoji button on the stage for the GM and
// players, Show emotion / cameos) and Backstage's Effects list. Happy paths, edges (the 3-letter rule, case and accents,
// no match, No emotion, several matches), keys (↑ ↓ Enter Esc), and how it meets the rest (redraws while typing, the
// mouse leaving, the emoji button following the mouse, cameos, players' acting, effects that stay open while ticking).
import { test, suite } from "../lib/harness.mjs";
suite("t-search");

const prect = (page, sel) => page.ev(`const e = document.querySelector(${JSON.stringify(sel)}); if ( !e ) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }`);
const AWAY = { x: 40, y: 200 };
/** The matches shown at the top of a list (their emotion ids or effect keys, best first) and the group rows left below it. */
const shown = (page, scope) => page.ev(`const l = document.querySelector(${JSON.stringify(scope)} + " .pat-fx-list");
  if ( !l ) return null;
  const hits = [...l.querySelectorAll(".pat-search-results .pat-search-hit")].filter(h => h.offsetParent).map(h => { const b = h.matches("[data-emotion],[data-fx],[data-action-fx]") ? h : h.querySelector("[data-emotion],[data-fx],[data-action-fx]"); return b.dataset.emotion ?? b.dataset.fx ?? b.dataset.actionFx; });
  const groups = [...l.querySelectorAll(":scope > .pat-search-group")].map(g => g.querySelector(":scope > .pat-emo-item")?.dataset.emotion);
  const rest = [...l.children].filter(c => !c.classList.contains("pat-search") && !c.classList.contains("pat-search-results") && !c.classList.contains("pat-search-hide") && !c.classList.contains("pat-search-group") && c.offsetParent).length;
  const akas = [...l.querySelectorAll(".pat-search-results .pat-search-aka")].map(a => a.textContent);
  return { hits, groups, rest, akas, none: !!l.querySelector(".pat-search-none"), value: l.querySelector(".pat-menu-search")?.value ?? null,
    focused: document.activeElement === l.querySelector(".pat-menu-search"), filtering: l.classList.contains("pat-searching") }`);
const typeIn = async (t, page, text) => { await page.type(text); await t.sleep(250); };

/** A puppet selected in an open Backstage (pushed to the top left so the stage stays clear). */
async function bs(t, { eye = false } = {}) {
  await t.set("activateOnFirst", false);
  const id = await t.g(`const id = await S.addPuppet({ img: "icons/svg/mystery-man.svg", label: "Pup" }); ${eye ? "await S.toggleEye(id);" : ""} await api.openBackstage(); return id`);
  await t.waitFor(t.gm, `!!document.querySelector('.pat-backstage .pat-thumb[data-id="${id}"]')`, 8000);
  await t.g(`foundry.applications.instances.get(MOD + "-backstage").setPosition({ left: 10, top: 10 }); return true`);
  await t.sleep(500);
  const th = await prect(t.gm, `.pat-backstage .pat-thumb[data-id="${id}"]`);
  await t.gm.click(th.cx, th.cy); await t.sleep(400);
  return id;
}
const EMO = ".pat-backstage .pat-side .pat-emo-menu";
async function openEmo(t) {
  const b = await prect(t.gm, `${EMO} .pat-emo-toggle`);
  await t.gm.click(b.cx, b.cy); await t.sleep(500);
  return t.g(`return !!document.querySelector("${EMO}.open")`);
}

/* ---------- happy paths ---------- */

test(["PAT-44d", "PAT-44a"], "Backstage Emotion list: the search box has the focus when it opens; under 3 letters nothing filters; 'ang' shows Anger first and the Anger row with its whole submenu", async t => {
  await bs(t);
  t.check("(the list opened)", await openEmo(t));
  let s = await shown(t.gm, EMO);
  t.check("a search box sits at the top and already has the focus", s.value === "" && s.focused, JSON.stringify(s));
  await typeIn(t, t.gm, "an");
  s = await shown(t.gm, EMO);
  t.check("2 letters: nothing is filtered (the whole list is there)", !s.filtering && !s.hits.length && s.rest > 10, JSON.stringify(s));
  await typeIn(t, t.gm, "g");
  s = await shown(t.gm, EMO);
  t.check("3 letters: it filters; Anger is the first match", s.filtering && s.hits[0] === "anger", JSON.stringify(s));
  t.check("…the group row holding it (Anger) stays below the matches", s.groups.includes("anger") && s.rest === 0, JSON.stringify(s));
  const row = await prect(t.gm, `${EMO} .pat-search-group`);
  await t.gm.move(row.cx, row.cy); await t.sleep(500);
  const sub = await t.g(`const g = document.querySelector("${EMO} .pat-search-group .pat-fx-sub"); return g && g.offsetParent ? [...g.querySelectorAll(".pat-emo-item")].map(b => b.dataset.emotion) : null`);
  t.check("hovering it opens its whole submenu, mildest first (Annoyed · Mad · Anger · Rage)", JSON.stringify(sub) === JSON.stringify(["annoyed", "mad", "anger", "rage"]), JSON.stringify(sub));
});

test(["PAT-44e", "PAT-44d"], "other names: 'peeved' (not an emotion) finds Annoyed, marked '≈ peeved'; the Anger row is below; its pin from the matches sets it", async t => {
  const id = await bs(t);
  await openEmo(t);
  await typeIn(t, t.gm, "peeved");
  const s = await shown(t.gm, EMO);
  t.check("Annoyed is the match", JSON.stringify(s.hits) === JSON.stringify(["annoyed"]), JSON.stringify(s));
  t.check("…and it says why: ≈ peeved", s.akas.some(a => /≈\s*peeved/.test(a)), JSON.stringify(s.akas));
  t.check("…with the Anger row below", JSON.stringify(s.groups) === JSON.stringify(["anger"]), JSON.stringify(s.groups));
  const pin = await prect(t.gm, `${EMO} .pat-search-results .pat-emo-mode[data-emotion="annoyed"][data-mode="pin"]`);
  await t.gm.click(pin.cx, pin.cy); await t.sleep(700);
  t.check("its pin button (on the match) pins Annoyed on the selected puppet", (await t.state()).puppets[id].emotion === "annoyed");
  t.check("…and the list closes", await t.g(`return !document.querySelector("${EMO}.open")`));
});

test(["PAT-44d", "PAT-41b"], "keys: ↓ picks a match, Enter does what clicking the name does (a puppet not on screen keeps it)", async t => {
  const id = await bs(t);
  await openEmo(t);
  await typeIn(t, t.gm, "smu");
  await t.gm.key("ArrowDown"); await t.sleep(200);
  t.check("↓ marks the first match", await t.g(`return document.querySelector("${EMO} .pat-search-active")?.dataset.emotion ?? null`) === "smug");
  await t.gm.key("Enter"); await t.sleep(800);
  t.check("Enter = clicking the name: not on screen, so Smug is kept on the puppet", (await t.state()).puppets[id].emotion === "smug", JSON.stringify((await t.state()).puppets[id].emotion));
  t.check("…and the list closes", await t.g(`return !document.querySelector("${EMO}.open")`));
});

test(["PAT-67b", "PAT-67", "PAT-67a"], "Filters list: 'drizzle' finds Rain; Enter ticks it, the list stays open with the search still there; 'storm' finds Thunderstorm first, Rain too (Lightning is in Effects); Clear all hides while searching", async t => {
  await bs(t);
  await t.g(`await S.addBackdrop("icons/svg/skull.svg", { show: true }); return true`); await t.sleep(900);
  const FX = '.pat-backstage .pat-fx-menu[data-fx-kind="filters"]';
  const b = await prect(t.gm, `${FX} .pat-fx-toggle`);
  await t.gm.click(b.cx, b.cy); await t.sleep(500);
  t.check("(the Filters list opened, its search box focused)", (await shown(t.gm, FX))?.focused === true);
  await typeIn(t, t.gm, "drizzle");
  let s = await shown(t.gm, FX);
  t.check("'drizzle' (another name) finds Rain", JSON.stringify(s.hits) === JSON.stringify(["rain"]), JSON.stringify(s));
  t.check("…Clear all and the group headings are hidden", await t.g(`return !document.querySelector(${JSON.stringify(FX + " .pat-fx-clear")}).offsetParent`));
  await t.gm.key("Enter"); await t.sleep(1200);
  t.check("Enter ticks Rain", !!(await t.g(`return S.backdropFx()["rain"]`)));
  s = await shown(t.gm, FX);
  t.check("the list stays open (as when ticking), still searching 'drizzle', the box still focused", s.value === "drizzle" && s.focused && JSON.stringify(s.hits) === JSON.stringify(["rain"]), JSON.stringify(s));
  for ( let i = 0; i < 7; i++ ) await t.gm.key("Backspace");
  await typeIn(t, t.gm, "storm");
  s = await shown(t.gm, FX);
  t.check("'storm' finds Thunderstorm first (an exact other name), Rain further down ('rainstorm'), no Lightning here", s.hits[0] === "thunder" && s.hits.includes("rain") && !s.hits.includes("lightning"), JSON.stringify(s.hits));
});

test(["PAT-67b", "PAT-67a"], "Effects list: its own search; 'storm' finds Lightning, 'quake' Earthquake; Enter plays it and the list stays open", async t => {
  await bs(t);
  await t.g(`await S.showStage(); if ( !window.__patActs ) { window.__patActs = []; const emit = game.socket.emit.bind(game.socket); game.socket.emit = (ch, msg, ...r) => { if ( msg?.type === "bdAction" ) window.__patActs.push(msg.key); return emit(ch, msg, ...r); }; } window.__patActs.length = 0; return true`); await t.sleep(900);
  const FX = '.pat-backstage .pat-fx-menu[data-fx-kind="effects"]';
  const b = await prect(t.gm, `${FX} .pat-fx-toggle`);
  await t.gm.click(b.cx, b.cy); await t.sleep(500);
  t.check("(the Effects list opened, its search box focused)", (await shown(t.gm, FX))?.focused === true);
  await typeIn(t, t.gm, "storm");
  let s = await shown(t.gm, FX);
  t.check("'storm' finds Lightning", s.hits[0] === "lightning", JSON.stringify(s));
  await t.g(`document.querySelector('${FX} .pat-menu-search').select(); return true`);
  await typeIn(t, t.gm, "quake");
  s = await shown(t.gm, FX);
  t.check("'quake' finds Earthquake", s.hits[0] === "earthquake", JSON.stringify(s));
  await t.gm.key("Enter"); await t.sleep(700);
  t.check("Enter plays it", (await t.g(`return window.__patActs`)).includes("earthquake"), JSON.stringify(await t.g(`return window.__patActs`)));
  t.check("…and the list stays open, still searching", (await shown(t.gm, FX))?.value === "quake" && await t.g(`return document.querySelector('${FX}').classList.contains("open")`));
});

test(["PAT-44d", "PAT-44e", "PAT-45"], "Naughty: 'devilish' (another name) finds it, 'naug' (its name) too; Enter gives the puppet Naughty", async t => {
  const id = await bs(t);
  await openEmo(t);
  await typeIn(t, t.gm, "devilish");
  let s = await shown(t.gm, EMO);
  t.check("'devilish' finds Naughty", s.hits[0] === "naughty", JSON.stringify(s));
  await t.g(`document.querySelector("${EMO} .pat-menu-search").select(); return true`);
  await typeIn(t, t.gm, "naug");
  s = await shown(t.gm, EMO);
  t.check("'naug' finds Naughty", s.hits[0] === "naughty", JSON.stringify(s));
  await t.gm.key("Enter"); await t.sleep(900);
  t.check("Enter: the puppet's emotion is Naughty", (await t.state()).puppets[id].emotion === "naughty", JSON.stringify((await t.state()).puppets[id]));
});

/* ---------- edges ---------- */

test(["PAT-44d"], "edges: capitals and accents are ignored; one word finds several ('angry' → Mad, Anger); No emotion only when asked for; nothing → 'No match'", async t => {
  await bs(t);
  await openEmo(t);
  await typeIn(t, t.gm, "HÄPP");
  let s = await shown(t.gm, EMO);
  t.check("'HÄPP' finds Happy", s.hits[0] === "happy", JSON.stringify(s));
  t.check("No emotion isn't among the matches", !s.hits.includes(""));
  await t.g(`const i = document.querySelector("${EMO} .pat-menu-search"); i.select(); return true`);
  await typeIn(t, t.gm, "angry");
  s = await shown(t.gm, EMO);
  t.check("'angry' finds both Mad and Anger", s.hits.includes("mad") && s.hits.includes("anger"), JSON.stringify(s.hits));
  await t.g(`document.querySelector("${EMO} .pat-menu-search").select(); return true`);
  await typeIn(t, t.gm, "none");
  s = await shown(t.gm, EMO);
  t.check("'none' finds No emotion", s.hits.includes(""), JSON.stringify(s.hits));
  await t.g(`document.querySelector("${EMO} .pat-menu-search").select(); return true`);
  await typeIn(t, t.gm, "xyzq");
  s = await shown(t.gm, EMO);
  t.check("no match: 'No match', nothing else", s.none && !s.hits.length && !s.groups.length && s.rest === 0, JSON.stringify(s));
});

test(["PAT-44d", "PAT-44a"], "Esc clears the text first (the list stays open, no Game Menu); a second Esc closes it; reopening starts with an empty search", async t => {
  await bs(t);
  await openEmo(t);
  await typeIn(t, t.gm, "hap");
  await t.gm.key("Escape"); await t.sleep(300);
  let s = await shown(t.gm, EMO);
  t.check("first Esc: the text is cleared, the whole list is back, still open", s.value === "" && !s.filtering && await t.g(`return !!document.querySelector("${EMO}.open")`), JSON.stringify(s));
  t.check("…no Game Menu, Backstage still open", !(await t.g(`return [...foundry.applications.instances.values()].some(a => /Menu/.test(a.constructor.name) && a.rendered)`)) && await t.g(`return !!foundry.applications.instances.get(MOD + "-backstage")?.rendered`));
  await typeIn(t, t.gm, "sad");
  await t.gm.key("Escape"); await t.sleep(250);
  await t.gm.key("Escape"); await t.sleep(400);
  t.check("Esc, Esc: the list closes", await t.g(`return !document.querySelector("${EMO}.open")`));
  await openEmo(t);
  s = await shown(t.gm, EMO);
  t.check("reopened: an empty search, nothing filtered, focused", s.value === "" && !s.filtering && s.focused, JSON.stringify(s));
});

test(["PAT-44e", "PAT-67b"], "data: every emotion (and No emotion) has other names in the language file, every effect and one-time action too; none repeats its own name", async t => {
  const r = await t.g(`const T = game.i18n.translations.PAT; const fxKeys = [...(await import("/modules/puppet-art-theater/scripts/stage.js")).BACKDROP_FX, ...(await import("/modules/puppet-art-theater/scripts/backdrop-fx.js")).BACKDROP_ACTIONS];
    const emo = ["clear", ...(await import("/modules/puppet-art-theater/scripts/emotions.js")).emotionsData().emotions.map(e => e.id)];
    const missE = emo.filter(k => !T.EmotionAka?.[k]); const missF = fxKeys.filter(k => !T.FxAka?.[k]);
    const self = [...emo.filter(k => T.EmotionAka?.[k]?.split(",").map(w => w.trim().toLowerCase()).includes(String(T.Emotion[k]).toLowerCase())), ...fxKeys.filter(k => T.FxAka?.[k]?.split(",").map(w => w.trim().toLowerCase()).includes(String(T.Fx[k]).toLowerCase()))];
    return { missE, missF, self, n: emo.length }`);
  t.check("every emotion and No emotion has a list", !r.missE.length, r.missE.join(","));
  t.check("every effect and one-time action has a list", !r.missF.length, r.missF.join(","));
  t.check("no list repeats the item's own name", !r.self.length, r.self.join(","));
});

/* ---------- interactions ---------- */

test(["PAT-44d", "PAT-71"], "while typing, the stage changes and Backstage redraws: the text, the filter and the focus are kept, and typing carries on", async t => {
  const id = await bs(t);
  await openEmo(t);
  await typeIn(t, t.gm, "pee");
  await t.g(`await S.toggleSpotlight(${JSON.stringify(id)}); return true`); await t.sleep(700);   // Backstage redraws
  let s = await shown(t.gm, EMO);
  t.check("after the redraw: still open, 'pee' still there and still focused", s.value === "pee" && s.focused && s.filtering && await t.g(`return !!document.querySelector("${EMO}.open")`), JSON.stringify(s));
  await typeIn(t, t.gm, "ved");
  s = await shown(t.gm, EMO);
  t.check("typing carries on: 'peeved' → Annoyed", s.value === "peeved" && JSON.stringify(s.hits) === JSON.stringify(["annoyed"]), JSON.stringify(s));
});

test(["PAT-44d", "PAT-44a"], "the mouse leaving: an Emotion list in use (focused, with text) stays open; one not in use closes as before", async t => {
  await bs(t);
  await openEmo(t);
  await typeIn(t, t.gm, "hap");
  const away = await prect(t.gm, ".pat-backstage .window-header .window-title");   // on Backstage, well clear of the list
  await t.gm.move(away.cx, away.cy); await t.sleep(800);
  t.check("typing a search: leaving doesn't close it", await t.g(`return !!document.querySelector("${EMO}.open")`));
  await t.gm.key("Escape"); await t.sleep(200); await t.gm.key("Escape"); await t.sleep(300);
  const b = await prect(t.gm, `${EMO} .pat-emo-toggle`);
  await t.gm.move(b.cx, b.cy); await t.sleep(400);                        // opens by resting on it
  await t.g(`document.activeElement?.blur(); return true`);                 // not using the search
  await t.gm.move(away.cx, away.cy); await t.sleep(800);
  t.check("not searching: leaving closes it (as before)", await t.g(`return !document.querySelector("${EMO}.open")`));
});

test(["PAT-44d", "PAT-44c", "PAT-34g"], "the GM's emoji button on the stage: search there too; while typing it stays on its puppet when the mouse crosses another; the match's pin sets it", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); return id`);
  const npc = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("NPC A"))); await S.movePuppet(id, 3, 0); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(2600);
  const snap = await t.psnap();
  const at = id => { const p = snap.puppets.find(x => x.id === id).rect; return { x: p.x + p.w / 2, y: p.y + p.h * 0.5 }; };
  const n = at(npc), h = at(hero);
  await t.gm.move(n.x, n.y); await t.sleep(500);
  const btn = await prect(t.gm, ".pat-player-emo:not([hidden]) .pat-emo-toggle");
  await t.gm.click(btn.cx, btn.cy); await t.sleep(500);
  const ST = ".pat-player-emo";
  t.check("(open, its search box focused)", (await shown(t.gm, ST))?.focused === true);
  await typeIn(t, t.gm, "peev");
  await t.gm.move(h.x, h.y); await t.sleep(800);                           // over Hero One now
  const s = await shown(t.gm, ST);
  t.check("crossing Hero One doesn't move the menu off NPC A (still open, still 'peev')", s?.value === "peev" && JSON.stringify(s.hits) === JSON.stringify(["annoyed"]), JSON.stringify(s));
  const pin = await prect(t.gm, `${ST} .pat-search-results .pat-emo-mode[data-emotion="annoyed"][data-mode="pin"]`);
  if ( pin ) { await t.gm.click(pin.cx, pin.cy); await t.sleep(900); }
  const st = await t.state();
  t.check("the match's pin sets Annoyed on NPC A (not on Hero One)", st.puppets[npc].emotion === "annoyed" && st.puppets[hero].emotion === "", JSON.stringify({ npc: st.puppets[npc].emotion, hero: st.puppets[hero].emotion }));
  await t.gm.move(AWAY.x, AWAY.y);
});

test(["PAT-44d", "PAT-44b", "PAT-95e"], "a player's own emoji menu (acting): search works on their screen; the match's pin goes through the GM and everyone sees it", async t => {
  await t.set("activateOnFirst", false);
  const hero = await t.g(`const id = await S.addPuppet(api.sourceFromToken(tokOf("Hero One"))); await S.toggleEye(id); await S.showStage(); return id`);
  await t.sleep(2600);
  const p = (await t.psnap()).puppets.find(x => x.id === hero).rect;
  await t.pl.move(p.x + p.w / 2, p.y + p.h / 2); await t.sleep(600);
  const btn = await prect(t.pl, ".pat-player-emo:not([hidden]) .pat-emo-toggle");
  t.check("(the player's emoji button)", !!btn);
  if ( btn ) { await t.pl.click(btn.cx, btn.cy); await t.sleep(500); }
  await typeIn(t, t.pl, "lol");
  const s = await shown(t.pl, ".pat-player-emo");
  t.check("'lol' finds Laugh on the player's screen", JSON.stringify(s?.hits) === JSON.stringify(["laugh"]), JSON.stringify(s));
  const pin = await prect(t.pl, `.pat-player-emo .pat-search-results .pat-emo-mode[data-emotion="laugh"][data-mode="pin"]`);
  if ( pin ) { await t.pl.click(pin.cx, pin.cy); await t.sleep(1500); }
  t.check("its pin sets Laugh (the GM applies it; everyone sees it)", (await t.state()).puppets[hero].emotion === "laugh" && (await t.psnap()).puppets.find(x => x.id === hero)?.emotion === "laugh");
  await t.pl.move(AWAY.x, AWAY.y);
});

test(["PAT-44d", "PAT-95", "PAT-95e"], "Show emotion (a cameo): search in its list; 'none' finds nothing (a cameo has no No emotion); a match plays the cameo", async t => {
  await t.g(`api.showEmotion(tokOf("NPC A")); return true`); await t.sleep(700);
  const C = ".pat-cameo-picker";
  t.check("(the cameo list opened, its search box focused)", (await shown(t.gm, C))?.focused === true);
  await typeIn(t, t.gm, "none");
  let s = await shown(t.gm, C);
  t.check("'none': No emotion isn't offered for a cameo → No match", !s.hits.length && s.none, JSON.stringify(s));
  await t.g(`document.querySelector("${C} .pat-menu-search").select(); return true`);
  await typeIn(t, t.gm, "giggle");
  s = await shown(t.gm, C);
  t.check("'giggle' finds Laugh", JSON.stringify(s.hits) === JSON.stringify(["laugh"]), JSON.stringify(s));
  const hit = await prect(t.gm, `${C} .pat-search-results .pat-emo-item[data-emotion="laugh"]`);
  if ( hit ) { await t.gm.click(hit.cx, hit.cy); await t.sleep(1500); }
  const cam = await t.g(`return R.stageSnapshot().puppets.filter(p => p.cameo).map(p => p.emotion)`);
  t.check("clicking it plays a Laugh cameo, and the list closes", cam.includes("laugh") && !(await t.g(`return !!document.querySelector("${C}")`)), JSON.stringify(cam));
});
