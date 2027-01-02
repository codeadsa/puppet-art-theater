// Saved stages (docs/stages.md, STG-01 to 24): everything built in Backstage, saved under a name, in a hidden GM-only
// journal with one page per stage. The current backstage (the saved stage state) always belongs to one of them
// (state.stageId). Switching keeps each stage's unsaved changes as its rehearsal; going live saves (live is the new
// baseline); loading another stage matches the characters both stages share, so they move instead of re-entering.
import { MOD, SPOTS, SPOT_QUEUE } from "./constants.js";
import { STAGE_HOOK, commit, effectiveLabel, emptyState, getState, identityOf } from "./state.js";
import { DEFAULT_BACKDROP_NAME, backdropIdByName, discardChanges, setRemoveGuard } from "./stage.js";

const FLAG = "stage";
const JOURNAL_FLAG = "stagesJournal";
const MAX_NAME = 50;
const BAD_CHARS = ["[", "]", "{", "}"];
const loc = (k, data) => (data ? game.i18n.format(`PAT.${k}`, data) : game.i18n.localize(`PAT.${k}`));
const now = () => Date.now();
const isGM = () => game.user.isGM;
const activeGM = () => isGM() && (!game.users.activeGM || (game.users.activeGM === game.user));
const isLive = s => (s.stage === "showing") && !s.paused;
const isFrozen = s => (s.stage === "showing") && !!s.paused;

/* -------------------------------------------- */
/*  One change at a time                        */
/* -------------------------------------------- */

let chain = Promise.resolve();
/** Run stage-journal work one piece at a time (saves, switches and edits never interleave). */
function serial(fn) {
  const run = chain.then(() => fn());
  chain = run.catch(err => console.error(`${MOD} | Saved stages:`, err));
  return run;
}

/* -------------------------------------------- */
/*  The journal and its pages                   */
/* -------------------------------------------- */

const journal = () => game.journal?.find(j => j.getFlag(MOD, JOURNAL_FLAG)) ?? null;

async function ensureJournal() {
  const j = journal();
  if ( j ) return j;
  return JournalEntry.create({
    name: loc("Stages.JournalName"),
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },   // players never receive it (STG-03, 24)
    flags: { [MOD]: { [JOURNAL_FLAG]: true } }
  });
}

const pageDocs = () => (isGM() ? [...(journal()?.pages ?? [])].filter(p => p.getFlag(MOD, FLAG)) : []);   // GM only (STG-24)
const pageDoc = id => journal()?.pages.get(id) ?? null;

/** A stage as plain data: { id, name, sort, created, updated, played, parent, autoName, branch, saved, rehearsal } (saved/rehearsal: JSON text). */
function info(page) {
  if ( !page ) return null;
  return { ...page.getFlag(MOD, FLAG), id: page.id, name: page.name, sort: page.sort };
}

/** Every stage, in the running order: each stage followed by its sub-stages (STG-13a, 13b). */
export function listStages() {
  const all = pageDocs().map(info);
  const byId = new Map(all.map(x => [x.id, x]));
  const bySort = (a, b) => (a.sort - b.sort) || a.name.localeCompare(b.name);
  const tops = all.filter(x => !x.parent || !byId.has(x.parent)).sort(bySort);
  const out = [];
  tops.forEach((t, i) => {
    out.push({ ...t, parent: null, depth: 0, number: `${i + 1}` });
    all.filter(c => c.parent === t.id).sort(bySort).forEach((c, k) => out.push({ ...c, depth: 1, number: `${i + 1}.${k + 1}` }));
  });
  return out;
}

export const stageById = id => info(pageDoc(id));
export const stageByName = name => {
  const n = String(name ?? "").trim().toLowerCase();
  return listStages().find(x => x.name.toLowerCase() === n) ?? null;
};
/** The stage the current backstage belongs to, and the one players see (while frozen they can differ). */
export const currentStage = () => stageById(getState().stageId);
export function liveStage() {
  const s = getState();
  if ( s.stage !== "showing" ) return null;
  return stageById(s.paused ? s.live?.stageId : s.stageId);
}

async function writeData(id, changes) {
  const page = pageDoc(id);
  if ( !page ) return;
  const data = { ...page.getFlag(MOD, FLAG), ...changes };
  await page.update({ [`flags.${MOD}.${FLAG}`]: data });
}

async function createPage(name, data, { after = null, end = true } = {}) {
  const j = await ensureJournal();
  const [page] = await j.createEmbeddedDocuments("JournalEntryPage", [{
    name, type: "text", sort: 1e9,
    text: { content: `<p>${loc("Stages.PageNote")}</p>` },
    flags: { [MOD]: { [FLAG]: { v: 1, created: now(), updated: now(), played: 0, parent: null, autoName: false, branch: false,
      saved: JSON.stringify(emptySnapshot()), rehearsal: null, ...data } } }
  }]);
  await placeAfter(page.id, after, end);
  return page.id;
}

/** Re-number the running order: `id` goes right after `after` (or at the end of its group / the list). */
async function placeAfter(id, after, end) {
  const list = listStages().filter(x => x.id !== id);
  const me = stageById(id);
  let at = list.length;
  if ( after ) {
    const a = list.findIndex(x => x.id === after);
    if ( a >= 0 ) {
      at = a + 1;
      if ( !me.parent ) while ( (at < list.length) && (list[at].depth === 1) ) at++;   // a stage goes after the whole group
    }
  } else if ( me.parent && !end ) {
    at = list.findIndex(x => x.id === me.parent) + 1;
  } else if ( me.parent ) {
    const m = list.findIndex(x => x.id === me.parent);
    at = m + 1;
    while ( (at < list.length) && (list[at].depth === 1) ) at++;
  }
  list.splice(at, 0, me);
  await renumber(list.map(x => x.id));
}

async function renumber(ids) {
  const j = journal();
  if ( !j ) return;
  const updates = ids.map((id, i) => ({ _id: id, sort: (i + 1) * 100000 })).filter(u => j.pages.get(u._id)?.sort !== u.sort);
  if ( updates.length ) await j.updateEmbeddedDocuments("JournalEntryPage", updates);
}

/* -------------------------------------------- */
/*  Names (STG-04, 12, 16b)                     */
/* -------------------------------------------- */

/** A name a GM typed: { ok, name } or { ok: false, error }. */
export function checkName(raw, exceptId = null) {
  const name = String(raw ?? "").trim();
  if ( !name ) return { ok: false, error: loc("Stages.NameEmpty") };
  if ( name.length > MAX_NAME ) return { ok: false, error: loc("Stages.NameTooLong", { n: MAX_NAME }) };
  const bad = BAD_CHARS.find(c => name.includes(c));
  if ( bad ) return { ok: false, error: loc("Stages.NameBadChar", { c: bad }) };
  const clash = listStages().find(x => (x.id !== exceptId) && (x.name.toLowerCase() === name.toLowerCase()));
  if ( clash ) return { ok: false, error: loc("Stages.NameTaken", { name: clash.name }) };
  return { ok: true, name };
}

const taken = () => new Set(listStages().map(x => x.name.toLowerCase()));

/** "Untitled", "Untitled (1)", … the lowest free one (STG-12). */
export function autoName(ignoreId = null) {
  const t = new Set(listStages().filter(x => x.id !== ignoreId).map(x => x.name.toLowerCase())), base = loc("Stages.Untitled");
  if ( !t.has(base.toLowerCase()) ) return base;
  for ( let n = 1; ; n++ ) if ( !t.has(`${base} (${n})`.toLowerCase()) ) return `${base} (${n})`;
}

/** "<base> – <word> (n)", the lowest free n, with the base shortened so the whole fits in 50 characters. */
export function variantName(base, word) {
  const t = taken();
  for ( let n = 1; ; n++ ) {
    const tail = ` – ${word} (${n})`;
    let b = base;
    if ( (b.length + tail.length) > MAX_NAME ) b = `${b.slice(0, MAX_NAME - tail.length - 1).trimEnd()}…`;
    const name = `${b}${tail}`;
    if ( !t.has(name.toLowerCase()) ) return name;
  }
}

/* -------------------------------------------- */
/*  Snapshots (STG-02)                          */
/* -------------------------------------------- */

const emptySnapshot = () => ({ v: 1, spots: Array.from({ length: SPOTS }, () => []), puppets: {}, backdrops: [], activeBackdrop: null,
  defaultBackdropFx: null, defaultBackdropFxOff: false });   // null: not chosen yet (PAT-71i)
/** PAT-90: the pinned default backdrop's ambience, only when it has some (so older stages compare unchanged). */
const ambientOf = s => ({ ...(s.defaultBackdropAmbient ? { defaultBackdropAmbient: foundry.utils.deepClone(s.defaultBackdropAmbient) } : {}),
  ...(s.defaultBackdropAmbientOff ? { defaultBackdropAmbientOff: true } : {}),
  ...(Object.keys(s.defaultBackdropFxSoundOff ?? {}).length ? { defaultBackdropFxSoundOff: { ...s.defaultBackdropFxSoundOff } } : {}),   // PAT-93
  ...(Object.keys(s.defaultBackdropEntrance ?? {}).length ? { defaultBackdropEntrance: { ...s.defaultBackdropEntrance } } : {}),   // PAT-96
  ...(s.defaultBackdropEntranceSound ? { defaultBackdropEntranceSound: foundry.utils.deepClone(s.defaultBackdropEntranceSound) } : {}) });   // PAT-96a

/** What a stage holds: the scene, not the moment (no Stopped/Live/Frozen, Hide puppets, clocks, played flags, waiting 1×). */
export function snapshotOf(s) {
  const puppets = {};
  for ( const [id, p] of Object.entries(s.puppets ?? {}) ) {
    const actor = p.actorUuid ? fromUuidSync(p.actorUuid, { strict: false }) : null;
    let emotion = p.byPlayer ? (p.gmEmotion ?? "") : (p.emotion ?? "");      // STG-08a: the GM's emotion, not the player's
    if ( !p.byPlayer && p.hold ) emotion = "";                                 // a stopwatch is saved as no emotion
    puppets[id] = {
      id, img: p.img, imgFromActor: !!actor?.img && (actor.img === p.img), ownPicture: !!p.ownPicture,
      actorUuid: p.actorUuid ?? null, tokenUuid: p.tokenUuid ?? null, autoLabel: p.autoLabel ?? "", label: p.label ?? null,
      hideLabel: !!p.hideLabel, mirror: !!p.mirror, eye: !!p.eye, spotlight: !!p.spotlight,
      halfBody: p.halfBody !== false, faceFeatures: p.faceFeatures !== false,
      emotion, emotionOff: emotion ? !!(p.byPlayer ? false : p.emotionOff) : false
    };
  }
  return {
    v: 1, spots: (s.spots ?? []).map(q => [...q]), puppets,
    backdrops: foundry.utils.deepClone(s.backdrops ?? []), activeBackdrop: s.activeBackdrop ?? null,
    defaultBackdropFx: (s.defaultBackdropFx === null) ? null : foundry.utils.deepClone(s.defaultBackdropFx ?? {}), defaultBackdropFxOff: !!s.defaultBackdropFxOff, ...ambientOf(s)
  };
}

/** JSON with sorted keys, so two snapshots of the same stage compare equal. */
function canon(o) {
  if ( Array.isArray(o) ) return `[${o.map(canon).join(",")}]`;
  if ( o && (typeof o === "object") ) return `{${Object.keys(o).sort().map(k => `${JSON.stringify(k)}:${canon(o[k])}`).join(",")}}`;
  return JSON.stringify(o ?? null);
}
const sameAs = (snap, savedText) => !!savedText && (canon(snap) === canon(JSON.parse(savedText)));
const isEmpty = snap => !Object.keys(snap.puppets ?? {}).length && !(snap.backdrops ?? []).length;
const parse = text => { try { return text ? JSON.parse(text) : null; } catch(err) { return null; } };

/** STG-07: the current stage has changes since it was saved (never while live: live is the new baseline). */
export function hasRehearsal(s = getState()) {
  if ( isLive(s) ) return false;
  const st = stageById(s.stageId);
  return !!st && !sameAs(snapshotOf(s), st.saved);
}

/** A stage's content as stage state (runtime fields fresh). */
export function contentFrom(snap) {
  const puppets = {};
  for ( const [id, q] of Object.entries(snap.puppets ?? {}) ) {
    puppets[id] = { ...stagePuppet(q, id), emotion: q.emotion ?? "", emotionOff: !!q.emotionOff, played: false };
  }
  return { spots: normalSpots(snap.spots).map(a => a.filter(id => puppets[id])), puppets, ...sceneOf(snap) };
}

/**
 * STG-28: a stage as it would show if it went live (its rehearsal if it has one, else its saved version), as a whole
 * stage the renderer can draw for a peek: showing, nothing hidden, every emotion already played (held poses, no replays).
 */
export function peekStateOf(id) {
  const st = stageById(id);
  if ( !st ) return null;
  const snap = parse(st.rehearsal) ?? parse(st.saved);
  if ( !snap ) return null;
  const content = contentFrom(snap);
  for ( const p of Object.values(content.puppets) ) p.played = true;
  return { ...emptyState(), ...content, stage: "showing", paused: false, live: null, puppetsHidden: false, stageId: id };
}

function stagePuppet(q, id) {
  const actor = q.actorUuid ? fromUuidSync(q.actorUuid, { strict: false }) : null;
  const img = (q.imgFromActor && actor?.img) ? actor.img : q.img;      // STG-21: the actor's current portrait
  return {
    id, img, actorUuid: q.actorUuid ?? null, tokenUuid: q.tokenUuid ?? null, autoLabel: q.autoLabel ?? "", label: q.label ?? null,
    hideLabel: !!q.hideLabel, mirror: !!q.mirror, eye: !!q.eye, spotlight: !!q.spotlight,
    halfBody: q.halfBody !== false, faceFeatures: q.faceFeatures !== false, hold: 0, until: null, once: "",
    ...(q.ownPicture ? { ownPicture: true } : {})
  };
}

const normalSpots = spots => Array.from({ length: SPOTS }, (_, i) => [...(spots?.[i] ?? [])]);
const sceneOf = snap => ({
  backdrops: foundry.utils.deepClone(snap.backdrops ?? []), activeBackdrop: snap.activeBackdrop ?? null,
  defaultBackdropFx: (snap.defaultBackdropFx === null) ? null : foundry.utils.deepClone(snap.defaultBackdropFx ?? {}), defaultBackdropFxOff: !!snap.defaultBackdropFxOff,
  defaultBackdropAmbient: snap.defaultBackdropAmbient ? foundry.utils.deepClone(snap.defaultBackdropAmbient) : null, defaultBackdropAmbientOff: !!snap.defaultBackdropAmbientOff,
  defaultBackdropFxSoundOff: { ...(snap.defaultBackdropFxSoundOff ?? {}) },
  defaultBackdropEntrance: { ...(snap.defaultBackdropEntrance ?? {}) },   // PAT-96
  defaultBackdropEntranceSound: snap.defaultBackdropEntranceSound ? foundry.utils.deepClone(snap.defaultBackdropEntranceSound) : null   // PAT-96a
});

/* -------------------------------------------- */
/*  Loading a stage: matching and emotions      */
/* -------------------------------------------- */

const pictureCache = new Map();
/** STG-21: whether a picture on this server still exists (other web addresses are trusted). */
async function pictureExists(img) {
  if ( !img ) return false;
  if ( pictureCache.has(img) ) return pictureCache.get(img);
  let ok = true;
  try {
    const route = /^([a-z]+:|\/)/i.test(img) ? img : (foundry.utils.getRoute?.(img) ?? `/${img}`);
    const url = new URL(route, window.location.origin);
    if ( url.origin === window.location.origin ) ok = (await fetch(url.href, { method: "HEAD" })).ok;
  } catch(err) { ok = true; }
  pictureCache.set(img, ok);
  return ok;
}

/** STG-19: a player's character is a puppet whose actor has a player (non-GM) owner. */
function playerCharacter(actorUuid) {
  const actor = actorUuid ? fromUuidSync(actorUuid, { strict: false }) : null;
  if ( !actor ) return false;
  return game.users.some(u => !u.isGM && actor.testUserPermission?.(u, "OWNER"));
}

/**
 * The loaded stage as stage state, matched against the current backstage (STG-18, 19, 21): the same character keeps
 * its puppet (so it moves instead of re-entering) and its emotion follows the carry-over rules.
 */
async function hydrate(cur, snap) {
  const order = s => s.spots.flatMap(q => q).map(id => s.puppets[id]).filter(Boolean);
  const key = p => p.actorUuid || `img:${p.img}`;
  const current = order(cur);
  const used = new Set();
  const puppets = {}, idMap = new Map();
  const counts = { moved: 0, entered: 0, left: 0, off: 0, missing: [] };
  const npcRule = game.settings.get(MOD, "npcEmotionCarry");
  const spotOfIn = (s, id) => s.spots.findIndex(q => q.includes(id));
  const ordered = normalSpots(snap.spots).flatMap((q, spot) => q.map(id => [spot, snap.puppets?.[id]])).filter(([, q]) => q);
  for ( const [spot, q] of ordered ) {
    const base = stagePuppet(q, q.id);
    if ( !base.actorUuid || !fromUuidSync(base.actorUuid, { strict: false }) ) {
      if ( !(await pictureExists(base.img)) ) { counts.missing.push(base.label || base.autoLabel || base.img); continue; }
      if ( base.actorUuid ) counts.missing.push(base.label || base.autoLabel || base.img);   // its actor is gone: the saved picture is used
    }
    const match = current.find(p => !used.has(p.id) && (key(p) === key(base)));
    let id = q.id;
    if ( match ) {
      used.add(match.id);
      id = match.id;
      if ( spotOfIn(cur, match.id) !== spot ) counts.moved++;
      const prevEmotion = match.hold ? "" : (match.emotion || "");            // a stopwatch counts as none; a waiting 1× doesn't carry
      const p = { ...base, id };
      if ( q.emotion ) {
        p.emotion = q.emotion; p.emotionOff = !!q.emotionOff;
        p.played = (q.emotion === prevEmotion) && !match.emotionOff && !!match.played;   // the same one doesn't replay
      } else if ( prevEmotion ) {
        p.emotion = prevEmotion; p.played = !!match.played;
        p.byPlayer = true; p.gmEmotion = "";                                   // carried over, not this stage's: never saved into it until the GM changes it
        if ( playerCharacter(base.actorUuid) ) p.emotionOff = !!match.emotionOff;   // a player's character keeps showing it
        else if ( npcRule === "continue" ) p.emotionOff = !!match.emotionOff;
        else { p.emotionOff = true; if ( !match.emotionOff ) counts.off++; }  // switched off, kept for one click (STG-20)
      } else { p.emotion = ""; p.emotionOff = false; p.played = false; }
      puppets[id] = p;
    } else {
      if ( puppets[id] || cur.puppets[id] ) id = foundry.utils.randomID();   // never take an id still in use
      puppets[id] = { ...base, id, emotion: q.emotion ?? "", emotionOff: !!q.emotionOff, played: false };
      counts.entered++;
    }
    idMap.set(q.id, id);
  }
  counts.left = current.filter(p => !used.has(p.id)).length;
  const spots = normalSpots(snap.spots).map(q => q.map(id => idMap.get(id)).filter(id => id && puppets[id]));
  return { content: { spots, puppets, pointer: null, ...sceneOf(snap) }, counts };
}

/** STG-22: what changed, in one short notice. */
function summary(name, counts, { live, rehearsalSaved, frozenOn }) {
  const bits = [];
  if ( counts.moved ) bits.push(loc("Stages.SumMoved", { n: counts.moved }));
  if ( counts.entered ) bits.push(loc("Stages.SumEntered", { n: counts.entered }));
  if ( counts.left ) bits.push(loc("Stages.SumLeft", { n: counts.left }));
  if ( counts.off ) bits.push(loc("Stages.SumOff", { n: counts.off }));
  const head = live ? loc(rehearsalSaved ? "Stages.SumLiveSaved" : "Stages.SumLive", { name }) : (frozenOn ? loc("Stages.SumLoadedFrozen", { name, live: frozenOn }) : loc("Stages.SumLoaded", { name }));
  ui.notifications.info(bits.length ? `${head}: ${bits.join(", ")}` : head);
  if ( counts.missing.length ) ui.notifications.warn(loc("Stages.Missing", { list: counts.missing.join(", ") }));
}

/* -------------------------------------------- */
/*  Live is the new baseline (STG-08)           */
/* -------------------------------------------- */

let saveTimer = null, playedPending = false, wasLiveId = null;

function onStageChanged(s) {
  if ( !activeGM() ) return;
  if ( !s.stageId || !journal()?.pages.get(s.stageId) ) { scheduleEnsure(); return; }
  if ( isLive(s) ) {
    if ( wasLiveId !== s.stageId ) playedPending = true;                     // it just went live (STG-05: last played)
    wasLiveId = s.stageId;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveTimer = null; serial(saveLive); }, playedPending ? 60 : 1000);   // a burst of changes is one save
  } else wasLiveId = null;
}

async function saveLive() {
  const s = getState();
  if ( !isLive(s) ) return;
  const st = stageById(s.stageId);
  if ( !st ) return;
  const snap = snapshotOf(s);
  const changes = {};
  if ( !sameAs(snap, st.saved) ) { changes.saved = JSON.stringify(snap); changes.updated = now(); }
  if ( st.rehearsal ) changes.rehearsal = null;
  if ( playedPending ) { changes.played = now(); playedPending = false; }
  if ( Object.keys(changes).length ) await writeData(st.id, changes);
}

/** Save a pending live change straight away (before switching, branching or deleting). */
async function flushLive() {
  if ( !saveTimer ) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  await saveLive();
}

let ensureTimer = null;
function scheduleEnsure() {
  clearTimeout(ensureTimer);
  ensureTimer = setTimeout(() => serial(ensureCurrent), 250);
}

/** STG-12: the current backstage always belongs to a stage: give it one (an automatic name) if it has none. */
async function ensureCurrent() {
  if ( !isGM() ) return null;
  const s = getState();
  if ( s.stageId && journal()?.pages.get(s.stageId) ) return s.stageId;
  const id = await createPage(autoName(), { autoName: true, saved: JSON.stringify(snapshotOf(s)) });
  await commit(n => { n.stageId = id; });
  return id;
}

/* -------------------------------------------- */
/*  Switching: Go live and Load (STG-16)        */
/* -------------------------------------------- */

/** Leaving the current stage: keep its changes as its rehearsal (STG-09). Empty stages are kept (STG-12): the Stage Manager's broom removes them. */
async function leaveCurrent(s) {
  const st = stageById(s.stageId);
  if ( !st ) return;
  const snap = snapshotOf(s);
  if ( isLive(s) ) return;                                                     // live: already saved as it happened
  const rehearsal = sameAs(snap, st.saved) ? null : JSON.stringify(snap);
  if ( rehearsal !== (st.rehearsal ?? null) ) await writeData(st.id, { rehearsal });
}

const childrenOf = id => listStages().filter(x => x.parent === id);

/**
 * STG-13: what a stage holds, as Go live would show it (the current stage as it is now; another stage's rehearsal if
 * it has one, else its saved version): { backdrops, puppets, showing } (showing: puppets with their eye open).
 */
export function stageCounts(id, s = getState()) {
  let snap;
  if ( id === s.stageId ) snap = snapshotOf(s);
  else { const st = stageById(id); snap = parse(st?.rehearsal) ?? parse(st?.saved) ?? emptySnapshot(); }
  const puppets = Object.values(snap.puppets ?? {});
  return { backdrops: (snap.backdrops ?? []).length, puppets: puppets.length, showing: puppets.filter(p => p.eye).length };
}
const countsEmpty = c => !c.backdrops && !c.puppets;

/**
 * STG-13: the stages the broom would remove: empty (no puppets, no backdrops, unsaved changes included), but never the
 * current stage, the one players are seeing, or a stage with sub-stages.
 */
export function emptyStageIds(s = getState()) {
  const liveId = liveStage()?.id ?? null;
  return listStages().filter(x => (x.id !== s.stageId) && (x.id !== liveId) && !childrenOf(x.id).length && countsEmpty(stageCounts(x.id, s))).map(x => x.id);
}

/**
 * Make a stage the current backstage; `live`: put it in front of players now (Go live), else Load (STG-16).
 * Live + Load freezes first; Frozen + Go live unfreezes; Stopped + Go live goes live.
 * `backdrop` (STG-30, a backdrop link): that backdrop's name in the stage, made the active backdrop in the same step
 * (so the stage's own backdrop never shows first). Not found: the stage comes anyway, with a notice.
 */
export function switchTo(targetId, { live = false, quiet = false, backdrop = null } = {}) {
  return serial(async () => {
    if ( !isGM() ) return null;
    await ensureCurrent();
    await flushLive();
    const s0 = getState();
    const target = stageById(targetId);
    if ( !target ) return null;
    const pick = snap => {                                                      // STG-30: the linked backdrop, or a notice
      if ( !backdrop ) return undefined;
      const id = backdropIdByName(snap, backdrop);
      if ( !id ) ui.notifications.warn(loc("Stages.LinkNoBackdrop", { stage: target.name, name: backdropLabel(backdrop) }));
      return id ?? undefined;
    };
    if ( targetId === s0.stageId ) {                                            // the stage that's already current
      const bd = pick(s0);
      const goLive = live && !isLive(s0);
      if ( goLive || (bd && (bd !== s0.activeBackdrop)) ) {
        const saved = hasRehearsal(s0);
        await commit(n => { if ( bd ) n.activeBackdrop = bd; if ( goLive ) { n.stage = "showing"; n.paused = false; n.live = null; } });
        if ( goLive && !quiet ) summary(target.name, { moved: 0, entered: 0, left: 0, off: 0, missing: [] }, { live: true, rehearsalSaved: saved });
      }
      return target.id;
    }
    const frozenOn = isFrozen(s0) ? (stageById(s0.live?.stageId)?.name ?? "") : (isLive(s0) && !live ? (stageById(s0.stageId)?.name ?? "") : "");
    await leaveCurrent(s0);
    const fresh = stageById(targetId);
    const snap = parse(fresh.rehearsal) ?? parse(fresh.saved) ?? emptySnapshot();
    const { content, counts } = await hydrate(s0, snap);
    const bd = pick(content);
    if ( bd ) content.activeBackdrop = bd;
    const wasLive = isLive(s0);
    await commit(n => {
      if ( wasLive && !live ) { const copy = foundry.utils.deepClone(n); delete copy.live; n.live = copy; n.paused = true; }   // Load while live: freeze
      Object.assign(n, content);
      n.stageId = targetId;
      if ( live ) { n.stage = "showing"; n.paused = false; n.live = null; }
    });
    if ( fresh.rehearsal ) await writeData(targetId, { rehearsal: null });   // it's in the backstage now
    if ( !quiet ) summary(fresh.name, counts, { live, rehearsalSaved: live && !!fresh.rehearsal, frozenOn: live ? "" : frozenOn });
    return targetId;
  });
}

/** STG-07b: the next stage in the running order after the current one, skipping sub-stages (or null at the end). */
export function nextStage(s = getState()) {
  const list = listStages();
  const cur = list.find(x => x.id === s.stageId);
  if ( !cur ) return null;
  const mother = cur.depth ? cur.parent : cur.id;
  const tops = list.filter(x => !x.depth);
  const i = tops.findIndex(x => x.id === mother);
  return (i >= 0) ? (tops[i + 1] ?? null) : null;
}

/**
 * STG-07c: the stage before the current one in the running order, skipping sub-stages, the mirror of Next: on a
 * sub-stage it's the stage before its mother's group. Null at the start of the order.
 */
export function prevStage(s = getState()) {
  const list = listStages();
  const cur = list.find(x => x.id === s.stageId);
  if ( !cur ) return null;
  const mother = cur.depth ? cur.parent : cur.id;
  const tops = list.filter(x => !x.depth);
  const i = tops.findIndex(x => x.id === mother);
  return (i > 0) ? tops[i - 1] : null;
}

/** ◀ Back: goes live with the previous stage (Stopped, Live) or loads it (Frozen), like Next. */
export async function goBack() {
  const prev = prevStage();
  if ( !prev ) return null;
  return switchTo(prev.id, { live: !isFrozen(getState()) });
}

/** Next stage ▶: goes live with it (Stopped, Live) or loads it (Frozen). */
export async function goNext() {
  const next = nextStage();
  if ( !next ) return null;
  return switchTo(next.id, { live: !isFrozen(getState()) });
}

/** STG-16a: Return to frozen keeps another stage's unsaved work as its rehearsal; the live stage's own changes are thrown away. */
export function backToLive() {
  return serial(async () => {
    const s = getState();
    if ( !s.paused ) return;
    if ( s.stageId && (s.stageId !== s.live?.stageId) ) await leaveCurrent(s);
    await discardChanges();
  });
}

/* -------------------------------------------- */
/*  Title bar: Save, Revert, Copy, Rename       */
/* -------------------------------------------- */

/** Save (STG-07): write the current backstage into its stage. */
export function saveCurrent() {
  return serial(async () => {
    const id = await ensureCurrent();
    const snap = snapshotOf(getState());
    await writeData(id, { saved: JSON.stringify(snap), rehearsal: null, updated: now() });
    ui.notifications.info(loc("Stages.Saved", { name: stageById(id)?.name ?? "" }));
  });
}

/** Revert to saved (STG-07): drop the rehearsal; the backstage goes back to the stage as it was saved. */
export function revertCurrent() {
  return serial(async () => {
    const s = getState();
    if ( isLive(s) ) return;
    const st = stageById(s.stageId);
    const snap = parse(st?.saved);
    if ( !snap ) return;
    const content = contentFrom(snap);
    await commit(n => { Object.assign(n, content); });
  });
}

/**
 * Copy (STG-11): the current stage, with its unsaved changes, under a new name, as a sub-stage (default) or a new stage;
 * Backstage switches to it and the original goes back to its saved version. (`fromId`: a Stage Manager row's plain copy
 * of that stage's saved version, which doesn't switch.)
 */
export function copyStage(name, { asSub = true, fromId = null } = {}) {
  return serial(async () => {
    const check = checkName(name);
    if ( !check.ok ) { ui.notifications.warn(check.error); return null; }
    const curId = await ensureCurrent();
    const src = stageById(fromId ?? curId);
    if ( !src ) return null;
    const parent = asSub ? (src.parent ?? src.id) : null;
    const saved = fromId ? src.saved : JSON.stringify(snapshotOf(getState()));
    const id = await createPage(check.name, { parent, saved }, { after: src.id });
    if ( !fromId ) {
      if ( !isLive(getState()) && src.rehearsal ) await writeData(src.id, { rehearsal: null });
      await commit(n => { n.stageId = id; });
    }
    return id;
  });
}

/** The stage links to a stage name, in world journals (not the stages journal, not compendiums: STG-14). */
function linkPages(names) {
  const out = [];
  // STG-14 / STG-30: a link to the stage itself, or to one of its backdrops (`@Stage[name:backdrop]`)
  const esc = n => n.replace(/[.*+?^${}()|[\]\\]/g, m => `\\${m}`);
  const res = names.map(n => new RegExp(`@Stage\\[${esc(n)}(?::[^\\]\\[{}]*)?\\]`, "g"));
  for ( const j of game.journal ?? [] ) {
    if ( j.getFlag(MOD, JOURNAL_FLAG) ) continue;
    for ( const p of j.pages ) {
      const text = p.text?.content ?? "";
      if ( res.some(r => { r.lastIndex = 0; return r.test(text); }) ) out.push(p);
    }
  }
  return out;
}

/**
 * Rename (STG-14): unique names; offers (one question) to update stage links, and for a mother to rename its
 * sub-stages whose names start with the old name. `confirmFn` answers the question (the UI asks; tests may pass one).
 */
export function renameStage(id, raw, { confirmFn = null } = {}) {
  return serial(async () => {
    const st = stageById(id);
    if ( !st ) return false;
    const check = checkName(raw, id);
    if ( !check.ok ) { ui.notifications.warn(check.error); return false; }
    const old = st.name, name = check.name;
    if ( old === name ) return true;
    const kids = childrenOf(id).filter(c => c.name.startsWith(old)).map(c => ({ id: c.id, old: c.name, name: `${name}${c.name.slice(old.length)}` }))
      .filter(k => checkName(k.name, k.id).ok && (k.name.length <= MAX_NAME));
    const pages = linkPages([old, ...kids.map(k => k.old)]);
    let extra = false;
    if ( pages.length || kids.length ) {
      const ask = confirmFn ?? (() => foundry.applications.api.DialogV2.confirm({
        window: { title: loc("Stages.RenameTitle") }, rejectClose: false,
        content: `<p>${loc("Stages.RenameAsk", { links: pages.length, subs: kids.length })}</p>` }));
      extra = !!(await ask({ links: pages.length, subs: kids.length }));
    }
    await pageDoc(id).update({ name, [`flags.${MOD}.${FLAG}.autoName`]: false, [`flags.${MOD}.${FLAG}.updated`]: now() });
    if ( extra ) {
      for ( const k of kids ) await pageDoc(k.id)?.update({ name: k.name, [`flags.${MOD}.${FLAG}.updated`]: now() });
      const pairs = [[old, name], ...kids.map(k => [k.old, k.name])];
      for ( const p of pages ) {
        let text = p.text.content;
        for ( const [a, b] of pairs ) text = renameInLinks(text, a, b);
        await p.update({ "text.content": text });
      }
    }
    return true;
  });
}

/* -------------------------------------------- */
/*  The Stage Manager's actions                 */
/* -------------------------------------------- */

/** New stage (STG-13): a blank stage with an automatic name becomes the current one (a Load). */
export async function newStage() {
  const id = await serial(async () => {
    await ensureCurrent();
    return createPage(autoName(), { autoName: true });   // STG-12: the stage left behind is kept, empty or not
  });
  return switchTo(id, { live: false, quiet: true });
}

/** Replace with current (STG-13): not on the stage players see while live or frozen; on the current stage it's Save. */
export function replaceStage(id) {
  if ( id === getState().stageId ) return saveCurrent();
  return serial(async () => {
    if ( liveStage()?.id === id ) { ui.notifications.warn(loc("Stages.ReplaceLive")); return false; }
    await writeData(id, { saved: JSON.stringify(snapshotOf(getState())), rehearsal: null, updated: now() });
    return true;
  });
}

/* -------------------------------------------- */
/*  Copy puppets into the current stage (STG-27) */
/* -------------------------------------------- */

/**
 * Plan copying a saved stage's puppets into stage state `cur` (pure: nothing is changed). Each copied puppet, in its
 * stage's order (spot by spot, bottom of the queue first):
 *  • already here (same character: actor or picture + label, PAT-25): the existing one keeps its place, eye, settings
 *    and emotion; only if it has no emotion does it take the copied one's;
 *  • else its own spot: a free place, or that spot's inactive (eye-closed) puppets are removed from the top of the queue
 *    until one opens (never one copied just now);
 *  • else the nearest spot with a free place (the left one first when two are as near); nothing is removed there;
 *  • else it's skipped.
 * New puppets arrive with their eye closed and their saved emotion as a pin; a stopwatch isn't saved, a 1× isn't copied.
 */
function planCopy(cur, snap) {
  const spots = normalSpots(cur.spots).map(q => q.filter(id => cur.puppets[id]));
  const puppets = foundry.utils.deepClone(cur.puppets ?? {});
  const fresh = new Set();
  const counts = { copied: 0, kept: 0, filled: 0, removed: [], overflow: [], skipped: [] };
  const name = p => effectiveLabel(p) || p.img;
  const ordered = normalSpots(snap.spots).flatMap((q, spot) => q.map(id => [spot, snap.puppets?.[id]])).filter(([, q]) => q);
  for ( const [spot, q] of ordered ) {
    const base = stagePuppet(q, q.id);
    const dup = Object.values(puppets).find(p => identityOf(p) === identityOf(base));
    if ( dup ) {
      counts.kept++;
      if ( !dup.emotion && q.emotion ) {
        Object.assign(dup, { emotion: q.emotion, emotionOff: !!q.emotionOff, played: false, hold: 0, until: null, byPlayer: false, gmEmotion: "" });
        counts.filled++;
      }
      continue;
    }
    let where = null;
    if ( spots[spot].length < SPOT_QUEUE ) where = spot;
    else {
      const q2 = spots[spot];
      for ( let i = q2.length - 1; i >= 0; i-- ) {                             // the top of the queue first
        const p = puppets[q2[i]];
        if ( p && !p.eye && !fresh.has(p.id) ) { counts.removed.push(name(p)); delete puppets[p.id]; q2.splice(i, 1); where = spot; break; }
      }
    }
    if ( where === null ) {
      for ( let d = 1; (d < SPOTS) && (where === null); d++ ) {
        for ( const t of [spot - d, spot + d] ) if ( (where === null) && (t >= 0) && (t < SPOTS) && (spots[t].length < SPOT_QUEUE) ) where = t;
      }
      if ( where !== null ) counts.overflow.push({ name: name(base), from: spot + 1, to: where + 1 });
    }
    if ( where === null ) { counts.skipped.push({ name: name(base), spot: spot + 1 }); continue; }
    const id = (puppets[q.id] || cur.puppets?.[q.id]) ? foundry.utils.randomID() : q.id;
    puppets[id] = { ...base, id, eye: false, emotion: q.emotion ?? "", emotionOff: !!q.emotionOff, played: false };
    spots[where].push(id);
    fresh.add(id);
    counts.copied++;
  }
  return { spots, puppets, counts };
}

/**
 * STG-27: bring a stage's puppets (its saved version) into the current stage, as planned above. While Live, removing
 * inactive puppets to make room asks first (live autosaves; players see no change, so it doesn't branch).
 */
export function copyPuppetsFrom(id, { confirmFn = null } = {}) {
  return serial(async () => {
    if ( !isGM() ) return null;
    const curId = await ensureCurrent();
    await flushLive();
    const src = stageById(id);
    if ( !src || (id === curId) ) return null;
    const snap = parse(src.saved);
    if ( !snap || !Object.keys(snap.puppets ?? {}).length ) { ui.notifications.info(loc("Stages.CopyInNone", { name: src.name })); return null; }
    const missing = [];
    for ( const [pid, q] of Object.entries(snap.puppets) ) {                 // STG-21: a lost picture isn't copied
      const actor = q.actorUuid ? fromUuidSync(q.actorUuid, { strict: false }) : null;
      if ( !actor && !(await pictureExists(q.img)) ) { missing.push(q.label || q.autoLabel || q.img); delete snap.puppets[pid]; }
    }
    let plan = planCopy(getState(), snap);
    if ( plan.counts.removed.length && isLive(getState()) ) {
      const ask = confirmFn ?? (() => foundry.applications.api.DialogV2.confirm({
        window: { title: loc("Stages.CopyInTitle") }, rejectClose: false,
        content: `<p>${loc("Stages.CopyInAsk", { n: plan.counts.removed.length, list: plan.counts.removed.join(", "), name: src.name })}</p>`
      }));
      if ( !(await ask()) ) return null;
      plan = planCopy(getState(), snap);                                      // the stage may have changed while asking
    }
    await commit(n => { n.spots = plan.spots; n.puppets = plan.puppets; });
    const c = plan.counts;
    const bits = [];
    if ( c.kept ) bits.push(loc("Stages.CopyInKept", { n: c.kept }));
    if ( c.filled ) bits.push(loc("Stages.CopyInFilled", { n: c.filled }));
    if ( c.removed.length ) bits.push(loc("Stages.CopyInRemoved", { n: c.removed.length }));
    for ( const o of c.overflow ) bits.push(loc("Stages.CopyInOverflow", o));
    for ( const k of c.skipped ) bits.push(loc("Stages.CopyInSkipped", k));
    const head = loc("Stages.CopyInDone", { n: c.copied, name: src.name });
    ui.notifications.info(bits.length ? `${head}: ${bits.join(", ")}` : head);
    if ( missing.length ) ui.notifications.warn(loc("Stages.Missing", { list: missing.join(", ") }));
    return plan.counts;
  });
}

/** Make a stage (STG-13b): a sub-stage becomes a full stage, right after its mother's group. */
export function promoteStage(id) {
  return serial(async () => {
    const st = stageById(id);
    if ( !st?.parent ) return;
    const mother = st.parent;
    await writeData(id, { parent: null });
    await placeAfter(id, mother, false);
  });
}

/**
 * Drag in the Stage Manager: drop `id` next to `targetId` (before or after). A sub-stage dropped outside its group is
 * promoted; a stage is never adopted by another mother (STG-13b).
 */
export function dropStage(id, targetId, before = true) {
  return serial(async () => {
    const list = listStages();
    const me = list.find(x => x.id === id), tg = list.find(x => x.id === targetId);
    if ( !me || !tg || (id === targetId) ) return;
    if ( me.depth && (tg.parent === me.parent) ) {                             // within its group
      const peers = list.filter(x => x.parent === me.parent && x.id !== id);
      peers.splice(peers.findIndex(x => x.id === targetId) + (before ? 0 : 1), 0, me);
      return renumberPeers(list, me, peers);
    }
    const anchor = tg.depth ? list.find(x => x.id === tg.parent) : tg;        // dropped among another group: next to its mother
    if ( me.depth ) await writeData(id, { parent: null });
    const tops = listStages().filter(x => !x.depth && x.id !== id);
    tops.splice(tops.findIndex(x => x.id === anchor.id) + (before ? 0 : 1), 0, stageById(id));
    await renumberTops(tops);
  });
}

async function renumberPeers(list, me, peers) {
  if ( !me.depth ) return renumberTops(peers);
  const ids = [];
  for ( const x of list.filter(y => !y.depth) ) {
    ids.push(x.id);
    const kids = (x.id === me.parent) ? peers : list.filter(c => c.parent === x.id);
    for ( const c of kids ) ids.push(c.id);
  }
  await renumber(ids);
}

async function renumberTops(tops) {
  const list = listStages();
  const ids = [];
  for ( const t of tops ) { ids.push(t.id); for ( const c of list.filter(x => x.parent === t.id) ) ids.push(c.id); }
  await renumber(ids);
}

/**
 * Delete (STG-15). `mode` for a mother: "all" (with its sub-stages) or "only" (they become full stages in its place).
 * The current stage: Stopped/Frozen → a new blank stage with an automatic name; Live → what's on stage stays, under a
 * new automatic name (nothing changes for players).
 */
export function deleteStages(ids, { mode = "all" } = {}) {
  return serial(async () => {
    await flushLive();
    const list = listStages();
    const doomed = new Set();
    for ( const id of ids ) {
      const st = list.find(x => x.id === id);
      if ( !st ) continue;
      doomed.add(id);
      for ( const c of list.filter(x => x.parent === id) ) {
        if ( mode === "all" ) doomed.add(c.id);
        else await writeData(c.id, { parent: null });
      }
    }
    if ( !doomed.size ) return;
    const s = getState();
    const order = listStages().map(x => x.id).filter(id => !doomed.has(id));
    await journal().deleteEmbeddedDocuments("JournalEntryPage", [...doomed]);
    await renumber(order);
    if ( doomed.has(s.stageId) ) {
      if ( isLive(s) ) {
        const id = await createPage(autoName(), { autoName: true, saved: JSON.stringify(snapshotOf(s)) });
        await commit(n => { n.stageId = id; });
      } else {
        const id = await createPage(autoName(), { autoName: true });
        const content = contentFrom(emptySnapshot());
        await commit(n => { Object.assign(n, content); n.stageId = id; });
      }
    }
  });
}

/* -------------------------------------------- */
/*  Remove while live branches (STG-16b)        */
/* -------------------------------------------- */

const baseOf = name => name.replace(/ – removed \(\d+\)$/u, "");      // a branch of a branch is a sibling: "– removed (2)"

function branchName() {
  const st = currentStage();
  if ( !st ) return null;
  return variantName(baseOf(st.name), loc("Stages.Removed"));
}

function installRemoveGuard() {
  setRemoveGuard({
    note() {
      const s = getState();
      if ( !isLive(s) || !currentStage() ) return null;
      return loc("Stages.BranchNote", { name: currentStage().name, branch: branchName() });
    },
    run: () => serial(async () => {
      await flushLive();
      const st = currentStage();
      if ( !st ) return;
      const name = branchName();
      const parent = st.parent ?? st.id;
      const id = await createPage(name, { parent, branch: true, saved: JSON.stringify(snapshotOf(getState())) });   // at the end of the mother's group
      await commit(n => { n.stageId = id; });
    })
  });
}

/* -------------------------------------------- */
/*  The stage link (STG-17)                 */
/* -------------------------------------------- */

/**
 * STG-30: what a stage link points at: `@Stage[name]` a stage; `@Stage[name:backdrop]` one of its backdrops, split at
 * the last colon. A whole name that is itself a stage wins (stage names may contain colons). { stage, backdrop|null }.
 */
export function parseStageLink(raw) {
  const full = String(raw ?? "").trim();
  if ( stageByName(full) ) return { stage: full, backdrop: null };
  const i = full.lastIndexOf(":");
  if ( i > 0 ) {
    const stage = full.slice(0, i).trim(), backdrop = full.slice(i + 1).trim();
    if ( stage && backdrop ) return { stage, backdrop };
  }
  return { stage: full, backdrop: null };
}

/** STG-30: a backdrop link's backdrop as shown: its name, or "Default backdrop" for the pinned default. */
export const backdropLabel = name => (String(name).toLowerCase() === DEFAULT_BACKDROP_NAME) ? loc("Stages.LinkDefaultBackdrop") : name;

/** STG-30: a stage's row as Go live would show it: the current stage as it is, another's rehearsal, else its save. */
function sceneFor(st) {
  if ( st.id === getState().stageId ) return getState();
  return parse(st.rehearsal) ?? parse(st.saved) ?? emptySnapshot();
}

/**
 * STG-14 / STG-30: rename a stage in journal text: `@Stage[old]` and its backdrop links `@Stage[old:…]` (unless that
 * whole name is a stage of its own).
 */
function renameInLinks(text, from, to) {
  return text.replace(/@Stage\[([^\][{}]+)\]/g, (m, inner) => {
    if ( inner === from ) return `@Stage[${to}]`;
    if ( inner.startsWith(`${from}:`) && !stageByName(inner) ) return `@Stage[${to}${inner.slice(from.length)}]`;
    return m;
  });
}

function enrichStage(match) {
  const raw = match[1].trim();
  const { stage: name, backdrop } = parseStageLink(raw);
  const label = (match[2] ?? "").trim() || (backdrop ? `${name}: ${backdropLabel(backdrop)}` : name);
  const span = document.createElement("span");
  if ( !isGM() ) return span;                                                   // players see nothing of it
  span.className = "pat-stage-link";
  span.dataset.stage = name;
  if ( backdrop ) span.dataset.backdrop = backdrop;
  const st = stageByName(name);
  const esc = t => foundry.utils.escapeHTML?.(t) ?? t;
  if ( !st ) {
    span.classList.add("missing");
    span.dataset.tooltip = loc("Stages.LinkMissing", { name });
    span.innerHTML = `<i class="fa-solid fa-triangle-exclamation" inert></i> ${esc(label)}`;
    return span;
  }
  // STG-30: a backdrop the stage doesn't have: red with ⚠, but it still goes live / loads the stage (with a notice).
  const noBackdrop = !!backdrop && !backdropIdByName(sceneFor(st), backdrop);
  if ( noBackdrop ) { span.classList.add("missing"); span.dataset.tooltip = loc("Stages.LinkNoBackdrop", { stage: name, name: backdropLabel(backdrop) }); }
  span.innerHTML = (noBackdrop ? `<i class="fa-solid fa-triangle-exclamation" inert></i>` : "")
    + `<a class="pat-stage-act" data-act="live" data-tooltip="${esc(loc(backdrop ? "Stages.LinkBackdropLiveTip" : "Stages.LinkLiveTip"))}"><i class="fa-solid fa-play" inert></i></a>`
    + `<a class="pat-stage-act" data-act="load" data-tooltip="${esc(loc(backdrop ? "Stages.LinkBackdropLoadTip" : "Stages.LinkLoadTip"))}"><i class="fa-solid fa-download" inert></i></a>`
    + `<a class="pat-stage-act pat-stage-label" data-act="live" data-tooltip="${esc(loc("Stages.LinkLabelTip"))}">${esc(label)}</a>`;
  return span;
}

function onLinkClick(event) {
  const a = event.target.closest?.(".pat-stage-link .pat-stage-act");
  if ( !a || !isGM() ) return;
  event.preventDefault();
  event.stopPropagation();
  const link = a.closest(".pat-stage-link");
  const st = stageByName(link.dataset.stage);
  if ( !st ) return void ui.notifications.warn(loc("Stages.LinkMissing", { name: link.dataset.stage }));
  const load = (a.dataset.act === "load") || event.shiftKey;
  const done = switchTo(st.id, { live: !load, backdrop: link.dataset.backdrop || null });   // STG-30: with its backdrop
  // STG-17: Load brings Backstage up (opened, or to the front) on the loaded stage, its name flashing once.
  // Go live doesn't open it: the journal stays in view.
  if ( load ) Promise.resolve(done).then(async () => {
    const { openBackstage } = await import("./backstage.js");
    const app = await openBackstage();
    app?.flashStageName?.();
  });
}

/* -------------------------------------------- */
/*  Setting up                                  */
/* -------------------------------------------- */

export function registerStagesInit() {
  CONFIG.TextEditor.enrichers.push({ pattern: /@Stage\[([^\]\[{}]+)\](?:\{([^}]*)\})?/g, enricher: enrichStage });
}

export function registerStages() {
  document.addEventListener("click", onLinkClick, true);
  if ( !isGM() ) return;
  installRemoveGuard();
  Hooks.on(STAGE_HOOK, onStageChanged);
  if ( activeGM() ) serial(ensureCurrent);
}

/** For tests and macros: wait until every queued stage change has finished. */
export const settled = () => serial(async () => { await flushLive(); });
