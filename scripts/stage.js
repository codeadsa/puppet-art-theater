// Stage actions (PAT-25, 31, 32a–f, 34a, 34d, 35, 35d). All GM only; each one saves the stage.
import { MOD, SPOTS, SPOT_QUEUE, FILL_ORDERS, DEFAULT_BACKDROP } from "./constants.js";
import { holdSpeaker } from "./speaking.js";
import { STAGE_HOOK, commit, displayName, getState, hiddenScope, identityOf, isPlayerPuppet, rosterCount, spotOf } from "./state.js";
export { isPlayerPuppet } from "./state.js";

const loc = (key, data) => data ? game.i18n.format(`PAT.${key}`, data) : game.i18n.localize(`PAT.${key}`);

/** PAT-32g: the fill order the world setting picks (both edges first, or left to right). */
export const fillOrder = () => FILL_ORDERS[game.settings.get(MOD, "fillOrder")] ?? FILL_ORDERS.edges;

/**
 * Where a new puppet goes (PAT-32a/d/g): the first empty spot in the fill order; when every spot has someone, the
 * queues fill left to right.
 */
function placeSpot(s) {
  const gap = fillOrder().find(i => s.spots[i]?.length === 0);
  if ( gap !== undefined ) return gap;                        // filling a gap doesn't move the pointer
  for ( let k = 1; k <= SPOTS; k++ ) {
    const i = ((s.pointer ?? -1) + k) % SPOTS;
    if ( s.spots[i].length < SPOT_QUEUE ) { s.pointer = i; return i; }
  }
  return -1;
}

/** The portrait a source's actor shows: a token's own copy of its actor for a token, else the actor's (PAT-21e). */
function portraitOf(source) {
  const tok = source.tokenUuid ? fromUuidSync(source.tokenUuid, { strict: false }) : null;
  const actor = tok?.actor ?? (source.actorUuid ? fromUuidSync(source.actorUuid, { strict: false }) : null);
  return actor?.img ?? null;
}

/** PAT-32c/f: nobody is showing when no puppet on the stage has its eye open (Hide puppets doesn't count). */
export const nobodyShowing = (s = getState()) => !Object.values(s.puppets).some(p => p.eye);

/**
 * Add something to the stage (PAT-12, 19, 25, 32a–g).
 * @param {object} source  { img, actorUuid?, tokenUuid?, label? }
 * @returns {Promise<string|null>} the puppet's id (new or already there), or null
 */
export async function addPuppet(source) {
  if ( !game.user.isGM || !source?.img ) return null;
  const r = await addPuppets([source]);
  return r.ids[0] ?? r.already[0]?.id ?? null;
}

/**
 * Add several things to the stage at once, in the fill order (PAT-12, 25, 32a–g, 18a). One save for all of them.
 * • Already on stage (PAT-25), or twice in the list: skipped (one alone gets today's notice and flash).
 * • Stage full (every queue): the rest are skipped.
 * • PAT-32c: when nobody is showing (and the setting is on, and `autoShow` isn't false), or with `show`, each new
 *   puppet whose spot has no one enabled opens its eye (so at most one per spot), and the stage goes live unless
 *   `goLive` is false; while paused it stays paused (only the queued stage changes). From a stopped stage the
 *   backdrop is hidden first.
 * • PAT-18b: `autoShow: false` (the prompt's Add to existing) never opens an eye or changes the stage.
 * @param {object[]} sources
 * @param {object} [opts]  { show = false, autoShow = true, goLive = true }
 * @returns {Promise<{ids: string[], already: {id: string, name: string}[], full: string[], showing: number}>}
 */
export async function addPuppets(sources, { show = false, autoShow = true, goLive = true } = {}) {
  const out = { ids: [], already: [], full: [], showing: 0 };
  if ( !game.user.isGM ) return out;
  const s = getState();
  const nameOf = src => src.label || src.img;
  const seen = new Map(Object.values(s.puppets).map(p => [identityOf(p), p.id]));
  const plan = [];
  let room = SPOTS * SPOT_QUEUE - rosterCount(s);
  for ( const source of sources ) {
    if ( !source?.img ) continue;
    const label = source.label ?? "";
    const ident = `${source.actorUuid || source.img}|${label}`;
    if ( seen.has(ident) ) { out.already.push({ id: seen.get(ident), name: nameOf(source) }); continue; }
    if ( room <= 0 ) { out.full.push(nameOf(source)); continue; }
    const id = foundry.utils.randomID();
    seen.set(ident, id); room--;
    // PAT-21e: a puppet from an actor given another picture than its portrait keeps it; the rest follow a new portrait.
    const portrait = source.actorUuid ? portraitOf(source) : null;
    plan.push({ id, source, label, ownPicture: !!portrait && (portrait !== source.img) });
  }
  if ( sources.length === 1 ) {                           // one at a time: today's notices
    if ( out.already.length ) {
      ui.notifications.info(loc("Notice.AlreadyOnStage", { name: out.already[0].name }));
      Hooks.callAll(`${MOD}.flashPuppet`, out.already[0].id);
    }
    if ( out.full.length ) ui.notifications.warn(loc("Notice.StageFull", { n: SPOTS * SPOT_QUEUE }));
  }
  if ( !plan.length ) return out;

  await commit(next => {
    const auto = show || (autoShow && game.settings.get(MOD, "activateOnFirst") && nobodyShowing(next));
    for ( const { id, source, label, ownPicture } of plan ) {
      const spot = placeSpot(next);
      next.puppets[id] = {
        id, img: source.img,
        actorUuid: source.actorUuid ?? null, tokenUuid: source.tokenUuid ?? null,
        autoLabel: label, label: null, hideLabel: false, mirror: false,
        eye: false, emotion: "", played: false, spotlight: false, halfBody: true, faceFeatures: true,
        ...(ownPicture ? { ownPicture: true } : {})
      };
      // PAT-32c: one enabled puppet per spot, so a spot someone already shows in keeps them.
      if ( auto && !next.spots[spot].some(x => next.puppets[x]?.eye) ) next.puppets[id].eye = true;
      next.spots[spot].push(id);
      out.ids.push(id);
    }
    out.showing = plan.filter(x => next.puppets[x.id].eye).length;
    // PAT-32c: goes live straight away. From a stopped stage it starts without a backdrop (an old one never comes
    // back over a fight); while showing, the backdrop on screen stays.
    if ( out.showing && goLive && (next.stage !== "showing") ) {
      next.activeBackdrop = null;
      next.stage = "showing";
    }
  });
  for ( const id of out.ids ) Hooks.callAll(`${MOD}.flashPuppet`, id);
  return out;
}

/** PAT-34a: enable a puppet (disabling the others in its spot), or disable it. */
export async function toggleEye(id) {
  await commit(s => {
    const p = s.puppets[id];
    if ( !p ) return;
    if ( p.eye ) { p.eye = false; return; }
    for ( const other of s.spots[spotOf(s, id)] ) if ( s.puppets[other] ) s.puppets[other].eye = false;
    p.eye = true;
  });
}

/**
 * PAT-33, 33a, 33b: move a puppet to a spot and queue position (0 = bottom of the spot).
 * A full spot refuses puppets from other spots; reordering within it is fine. A moved
 * enabled puppet stays enabled and the one enabled in the target spot is disabled.
 * Moves never change the left-to-right pointer (PAT-32d).
 */
export async function movePuppet(id, toSpot, index) {
  const s0 = getState();
  const from = spotOf(s0, id);
  if ( (from < 0) || (toSpot < 0) || (toSpot >= SPOTS) ) return false;
  if ( (from !== toSpot) && (s0.spots[toSpot].length >= SPOT_QUEUE) ) return false;
  await commit(s => {
    const f = spotOf(s, id);
    const arr = s.spots[f];
    const old = arr.indexOf(id);
    arr.splice(old, 1);
    let i = index;
    if ( (f === toSpot) && (old < i) ) i--;
    i = Math.max(0, Math.min(i, s.spots[toSpot].length));
    s.spots[toSpot].splice(i, 0, id);
    if ( (f !== toSpot) && s.puppets[id].eye ) {
      for ( const other of s.spots[toSpot] ) if ( (other !== id) && s.puppets[other] ) s.puppets[other].eye = false;
    }
  });
  return true;
}

/** Change one puppet's own settings: mirror (PAT-24), label and hideLabel (PAT-21d), half body (PAT-48), emotion (PAT-40). */
export async function setPuppet(id, changes, { byPlayer = false } = {}) {
  await commit(s => {
    const p = s.puppets[id];
    if ( !p ) return;
    if ( "emotion" in changes ) markEmotionSetter(p, byPlayer);
    for ( const key of ["mirror", "label", "hideLabel", "halfBody", "faceFeatures"] ) if ( key in changes ) p[key] = changes[key];
    // PAT-41, 41a: a new emotion (or <clear> = "") plays its 3 times when it's next seen.
    // While its badge toggle has the emotion hidden, switching only changes which one is chosen: it stays hidden until
    // the badge is clicked (then the new one plays). <clear> (no emotion) ends the hidden state.
    // (Pinning, <clear> and the like are never timed: any stopwatch on it ends, PAT-41b.)
    if ( "emotion" in changes ) { p.emotion = changes.emotion || ""; p.played = false; p.hold = 0; p.until = null; p.once = ""; if ( !p.emotion ) p.emotionOff = false; }   // one slot: any new choice replaces a waiting 1× (PAT-35e)
  });
}

/**
 * PAT-41b: the stopwatch. The emotion shows like a new one, but is not kept: it holds for the "Timed emotion length"
 * setting (30 s by default), counted from when it first appears on the live stage (the same moment its 3 plays are
 * marked done, PAT-41a), then the puppet goes back to <clear>. `hold` is the length; `until` is the end time once it runs.
 */
export async function setEmotionTimed(id, emotion, { byPlayer = false } = {}) {
  const seconds = Math.max(1, Number(game.settings.get(MOD, "emotionHoldSeconds")) || 30);
  await commit(s => {
    const p = s.puppets[id];
    if ( !p ) return;
    markEmotionSetter(p, byPlayer);
    p.emotion = emotion || ""; p.played = false; p.once = "";   // a disabled emotion icon stays disabled: it is saved, and counts down once shown
    p.hold = p.emotion ? seconds : 0; p.until = null;
  });
}

/** GM: end every stopwatch emotion whose time is up (and resume the countdown after a reload). */
export function registerEmotionTimers() {
  if ( !game.user.isGM ) return;
  let timer = null;
  const mine = () => game.users.activeGM === game.user;
  const reschedule = () => {
    clearTimeout(timer);
    if ( !mine() ) return;
    const ends = Object.values(getState().puppets).filter(p => p.until).map(p => p.until);
    if ( !ends.length ) return;
    timer = setTimeout(expire, Math.max(50, Math.min(...ends) - Date.now()));
  };
  const expire = async () => {
    if ( !mine() ) return;
    const now = Date.now();
    const ids = Object.values(getState().puppets).filter(p => p.until && (p.until <= now + 30)).map(p => p.id);
    if ( ids.length ) await commit(s => { for ( const id of ids ) { const p = s.puppets[id]; if ( p ) { p.emotion = ""; p.emotionOff = false; p.played = false; p.hold = 0; p.until = null; } } });
    reschedule();
  };
  Hooks.on(STAGE_HOOK, reschedule);
  reschedule();
}

/**
 * The badge toggle on a thumbnail: hide the puppet's emotion (face drawing, art by the head, tint, motion) while
 * keeping which one it is, or show it again, when it plays its 3 times again.
 */
export async function toggleEmotion(id, { byPlayer = false } = {}) {
  await commit(s => {
    const p = s.puppets[id];
    if ( !p?.emotion && !p?.once ) return;                  // (a waiting 1× can be hidden too)
    if ( !byPlayer && p.emotionOff ) markEmotionSetter(p, false);   // the GM turning an emotion on makes it the stage's (STG-19)
    p.emotionOff = !p.emotionOff;
    if ( !p.emotionOff ) p.played = false;
  });
}

/** The emotion a puppet shows: none while its badge toggle has it hidden. */
/**
 * A warning when this puppet's emotion icon is disabled (nothing shows on it, by any route: PAT-41a). Returns whether it is.
 * For the GM the choice is still saved when it's a pin or stopwatch (staging); a 1× or a cameo simply doesn't play.
 */
export function warnEmotionsOff(id) {
  const p = getState().puppets[id];
  if ( !p?.emotionOff ) return false;
  ui.notifications.warn(game.i18n.format(game.user.isGM ? "PAT.EmotionOff.GM" : "PAT.EmotionOff.Player", { name: displayName(p) }));
  return true;
}

/** PAT-35f: a player's change to their own puppet while the stage is paused is ignored, with a notice. Returns whether it is paused. */
export function warnStagePaused() {
  if ( !getState().paused ) return false;
  ui.notifications.info(game.i18n.localize("PAT.Notice.StagePaused"));
  return true;
}

export const shownEmotion = p => ((p?.emotionOff ? "" : p?.emotion) || "");

/**
 * PAT-51b: quick show-and-talk. Enable a disabled puppet and hold the talk on it in one click.
 * Plain: the others in its spot are disabled (one per spot). `all`: every other puppet is.
 * The stage state isn't touched; the spotlight is the usual automatic talk one.
 */
export async function quickShowTalk(id, all = false) {
  // commit() applies the change locally before it saves, so the hold below sees the open eye.
  const saved = commit(s => {
    const p = s.puppets[id];
    if ( !p ) return;
    const others = all ? Object.keys(s.puppets) : s.spots[spotOf(s, id)];
    for ( const other of others ) if ( s.puppets[other] ) s.puppets[other].eye = false;
    p.eye = true;
  });
  holdSpeaker(id);
  await saved;
}

/** PAT-53b: switch a puppet's spotlight on or off (saved; survives Hide stage). */
export async function toggleSpotlight(id) {
  await commit(s => { if ( s.puppets[id] ) s.puppets[id].spotlight = !s.puppets[id].spotlight; });
}

/**
 * PAT-35g: Hide puppets / Show puppets. Hidden, a puppet isn't drawn, but every spot and eye is kept, so Show puppets
 * brings them back as they were. A switch of its own: Hide all and Show stage leave it as it is.
 * `scope`: "all" (everyone), "npc" (only the NPCs: players' characters stay on stage) or "" (show everyone again).
 * Old callers pass true / false, meaning all / nothing.
 */
export async function setPuppetsHidden(scope) {
  const v = (scope === true) || (scope === "all") ? "all" : (scope === "npc") ? "npc" : false;
  await commit(s => { s.puppetsHidden = v; if ( s.live ) s.live.puppetsHidden = v; });   // hiding trumps a pause: it acts on the live stage too (PAT-35f)
}

/** The Hide menu's switch: hides everyone, or shows everyone if any are hidden (or set it with true / false / a scope). */
export async function togglePuppetsHidden(hidden = !hiddenScope(getState())) {
  await setPuppetsHidden(hidden);
}

/** The puppets a Remove choice acts on: "all", or only the NPCs ("npc", PAT-35j). */
const inScope = (p, scope) => (scope !== "npc") || !isPlayerPuppet(p);

/** PAT-35d: clear every puppet's emotion (no prompt; quick to redo, like Clear spotlights). PAT-35j: or only the NPCs'. */
export async function clearEmotions({ scope = "all" } = {}) {
  await commit(s => { for ( const p of Object.values(s.puppets) ) if ( inScope(p, scope) ) { p.emotion = ""; p.played = false; p.emotionOff = false; p.hold = 0; p.until = null; p.once = ""; } });
}

/** PAT-35d: switch every spotlight off (no prompt; the held speaker keeps talking). PAT-35j: or only the NPCs'. */
export async function clearSpotlights({ scope = "all" } = {}) {
  await commit(s => { for ( const p of Object.values(s.puppets) ) if ( inScope(p, scope) ) p.spotlight = false; });
}

/** PAT-34d: remove a puppet, no confirmation. */
export async function removePuppet(id) {
  await commit(s => {
    const spot = spotOf(s, id);
    if ( spot >= 0 ) s.spots[spot] = s.spots[spot].filter(x => x !== id);
    delete s.puppets[id];
  });
}

/** Show stage; while paused it is Resume: the queued stage becomes the live one, animating only the differences (PAT-35e). */
export async function showStage() {
  await commit(s => { s.stage = "showing"; s.paused = false; s.live = null; });
}

/**
 * PAT-35e: Pause (only while showing). Players keep seeing the stage as it is now (a frozen copy); Backstage goes on
 * editing the stage itself, which is the queued one until Resume (Show stage) or Discard changes.
 */
export async function pauseStage() {
  if ( (getState().stage !== "showing") || getState().paused ) return;
  await commit(s => {
    const snap = foundry.utils.deepClone(s);
    delete snap.live;
    s.live = snap;
    s.paused = true;
  });
}

/** PAT-35f: Discard changes (no question): Backstage goes back to the live stage and the pause ends; the queued work is lost. */
export async function discardChanges() {
  if ( !getState().paused ) return;
  await commit(s => {
    const live = s.live;
    if ( !live ) return;
    for ( const key of Object.keys(live) ) if ( !["rev", "live", "paused"].includes(key) ) s[key] = foundry.utils.deepClone(live[key]);
    s.paused = false;
    s.live = null;
  });
}

/** PAT-35: Hide all only hides; nothing else changes. Hiding trumps a pause: the queued stage becomes the (Stopped) stage (PAT-35f). */
export async function hideStage() {
  await commit(s => {
    if ( s.paused ) for ( const p of Object.values(s.puppets) ) p.once = "";          // queued 1×s are queued work: they go with the pause (PAT-35f)
    s.stage = "stopped"; s.paused = false; s.live = null;
  });
}

async function confirm(key, extra = "") {
  return foundry.applications.api.DialogV2.confirm({
    window: { title: loc(`Confirm.${key}.Title`) },
    content: `<p>${loc(`Confirm.${key}.Body`)}</p>${extra ? `<p>${extra}</p>` : ""}`,
    rejectClose: false
  });
}

/**
 * STG-08a: a player's own emotion change isn't saved into the saved stage: remember the emotion the GM last set for
 * that character (before the player's first change), which is what a saved stage keeps. Any GM choice clears it.
 */
function markEmotionSetter(p, byPlayer) {
  if ( byPlayer ) { if ( !p.byPlayer ) p.gmEmotion = p.emotion || ""; p.byPlayer = true; }
  else { p.byPlayer = false; delete p.gmEmotion; }
}

/**
 * STG-16b: saved stages install a guard for the destructive Remove buttons: while live they branch the stage first.
 * { note(): string|null (extra words for the question, or null when nothing branches), run(): Promise }.
 */
let removeGuard = null;
export const setRemoveGuard = guard => { removeGuard = guard; };

/**
 * PAT-35d: empty the roster (asks first). A fresh roster starts the fill order over. PAT-35j: `scope: "npc"` removes
 * only the NPCs (players' characters stay where they are); with no NPC on the roster nothing is asked or removed.
 */
export async function clearPuppets({ scope = "all" } = {}) {
  const npc = scope === "npc";
  if ( npc && !Object.values(getState().puppets).some(p => inScope(p, "npc")) ) { ui.notifications.info(loc("Notice.NoNpcPuppets")); return; }
  const note = removeGuard?.note() ?? "";
  if ( !(await confirm(npc ? "ClearPuppetsNpc" : "ClearPuppets", note)) ) return;
  if ( note ) await removeGuard.run();                   // STG-16b: branch first, so the saved stage stays as it was
  await commit(s => {
    if ( npc ) {
      for ( const [id, p] of Object.entries(s.puppets) ) if ( inScope(p, "npc") ) delete s.puppets[id];
      s.spots = s.spots.map(q => q.filter(id => s.puppets[id]));
      if ( !Object.keys(s.puppets).length ) s.pointer = null;
      return;
    }
    s.puppets = {};
    s.spots = Array.from({ length: SPOTS }, () => []);
    s.pointer = null;
  });
}

/** PAT-35d: puppets and backdrops (the pinned default stays, none active), then Stopped (asks first). */
export async function clearAll() {
  const note = removeGuard?.note() ?? "";
  if ( !(await confirm("ClearAll", note)) ) return;
  if ( note ) await removeGuard.run();                   // STG-16b: branch first, so the saved stage stays as it was
  await commit(s => {
    s.puppets = {};
    s.spots = Array.from({ length: SPOTS }, () => []);
    s.pointer = null;
    s.backdrops = [];
    s.activeBackdrop = null;
    s.stage = "stopped";
    s.paused = false;                                      // Remove all ends a pause too (PAT-35f)
    s.live = null;
  });
}

/** PAT-72: optionally hide the stage when the GM activates a different scene (GM client only). */
export function registerSceneChangeHide() {
  Hooks.on("updateScene", (scene, changes) => {
    if ( !game.user.isGM || (changes.active !== true) ) return;
    if ( game.settings.get(MOD, "hideOnSceneChange") && (getState().stage === "showing") ) hideStage();
  });
}

/* -------------------------------------------- */
/*  The backdrop row (PAT-71b to 71k)           */
/* -------------------------------------------- */

export const DEFAULT_BACKDROP_ID = "default";
export const BACKDROP_FLASH_HOOK = `${MOD}.flashBackdrop`;
export const MAX_BACKDROPS = 20;                        // PAT-71f: places in the backdrop row, the pinned default included

/** PAT-71h–j: the default backdrop setting (empty = turned off, no pinned place). */
export const defaultBackdropImg = () => String(game.settings.get(MOD, "defaultBackdrop") ?? "").trim();

/** The row as shown: the pinned default first (when set), then the GM's backdrops in order. */
export function backdropRow(s = getState()) {
  const d = defaultBackdropImg();
  return [...(d ? [{ id: DEFAULT_BACKDROP_ID, img: d, pinned: true }] : []), ...s.backdrops];
}

/** The active backdrop's image, or null (none active, or it points at an emptied default). */
/* -------------------------------------------- */
/*  Backdrop names (PAT-71m), for backdrop links (STG-30)  */
/* -------------------------------------------- */

/** STG-30: the name a backdrop link uses for the pinned default backdrop (whatever the module setting holds). */
export const DEFAULT_BACKDROP_NAME = "default";

/** A picture's file name, with the characters a link can't carry swapped out (`[ ] { }` → brackets, `:` → a dash). */
function safeFileName(path) {
  let n;
  try { n = decodeURIComponent(String(path).split("/").pop().split("?")[0]); } catch(err) { n = String(path).split("/").pop(); }
  return (n || "backdrop").replace(/[[{]/g, "(").replace(/[\]}]/g, ")").replace(/:/g, "-").trim();
}

/** The first of `base`, "stem (2).ext", "stem (3).ext"… not in `used` (lower-case names). */
function freeName(base, used) {
  if ( !used.has(base.toLowerCase()) ) return base;
  const dot = base.lastIndexOf(".");
  const [stem, ext] = dot > 0 ? [base.slice(0, dot), base.slice(dot)] : [base, ""];
  for ( let k = 2; ; k++ ) { const n = `${stem} (${k})${ext}`; if ( !used.has(n.toLowerCase()) ) return n; }
}

/**
 * PAT-71m: each backdrop's name in a stage's row, as a Map id → name: the name it was given when added, else its file name;
 * unique within the row (ignoring upper/lower case), a clash numbered like "night (2).jpg". "default" is kept for the
 * pinned default backdrop. Works on the live state or a saved stage's snapshot.
 */
export function backdropNames(s = getState()) {
  const used = new Set([DEFAULT_BACKDROP_NAME]);
  const out = new Map();
  for ( const b of s?.backdrops ?? [] ) {
    const n = freeName(b.name || safeFileName(b.img), used);
    used.add(n.toLowerCase());
    out.set(b.id, n);
  }
  return out;
}

/** A backdrop's name (the default's is "default"). */
export const backdropName = (id, s = getState()) => (id === DEFAULT_BACKDROP_ID) ? DEFAULT_BACKDROP_NAME : (backdropNames(s).get(id) ?? null);

/**
 * STG-30: the backdrop in a stage's row (live state or snapshot) with this name, as its id, or null. "default" is the
 * pinned default backdrop, only while the module setting has one.
 */
export function backdropIdByName(s, name) {
  const n = String(name ?? "").trim().toLowerCase();
  if ( !n ) return null;
  if ( n === DEFAULT_BACKDROP_NAME ) return defaultBackdropImg() ? DEFAULT_BACKDROP_ID : null;
  for ( const [id, bn] of backdropNames(s) ) if ( bn.toLowerCase() === n ) return id;
  return null;
}

export function activeBackdropImg(s = getState()) {
  const id = s.activeBackdrop;
  if ( !id ) return null;
  if ( id === DEFAULT_BACKDROP_ID ) return defaultBackdropImg() || null;
  return s.backdrops.find(b => b.id === id)?.img ?? null;
}

/**
 * PAT-71e/f: add an image to the row; `show` also makes it the active backdrop.
 * Past MAX_BACKDROPS (the pinned default counts as one) it's refused with a warning; an image already in the row adds
 * no copy (notice + highlight).
 */
export async function addBackdrop(img, { show = false } = {}) {
  if ( !img ) return null;
  const row = backdropRow();
  const dup = row.find(b => b.img === img);
  if ( dup ) {
    ui.notifications.info(loc("Notice.BackdropDuplicate"));
    Hooks.callAll(BACKDROP_FLASH_HOOK, dup.id);
    if ( show ) await setActiveBackdrop(dup.id);
    return dup.id;
  }
  if ( row.length >= MAX_BACKDROPS ) {
    ui.notifications.warn(loc("Notice.BackdropRowFull", { n: MAX_BACKDROPS }));
    return null;
  }
  const id = foundry.utils.randomID();
  await commit(s => {
    const used = new Set([DEFAULT_BACKDROP_NAME, ...[...backdropNames(s).values()].map(n => n.toLowerCase())]);
    s.backdrops.push({ id, img, name: freeName(safeFileName(img), used) });   // PAT-71m: its name, unique in this stage
    if ( show ) s.activeBackdrop = id;
  });
  Hooks.callAll(BACKDROP_FLASH_HOOK, id);
  return id;
}

/** PAT-71c: make a backdrop the active one (it transitions in if the stage is Showing). */
export async function setActiveBackdrop(id) {
  await commit(s => { s.activeBackdrop = id; });
}

/** PAT-71d: no backdrop on screen; the row is kept. */
export async function hideBackdrop() {
  await commit(s => { s.activeBackdrop = null; });
}

/** PAT-71g(a): remove one backdrop, no confirmation; the pinned default can't be removed. */
export async function removeBackdrop(id) {
  if ( id === DEFAULT_BACKDROP_ID ) return;
  await commit(s => {
    s.backdrops = s.backdrops.filter(b => b.id !== id);
    if ( s.activeBackdrop === id ) s.activeBackdrop = null;
  });
}

/** PAT-71f: drag to reorder; `index` counts the GM's backdrops only (the default always stays first). */
export async function moveBackdrop(id, index) {
  await commit(s => {
    const from = s.backdrops.findIndex(b => b.id === id);
    if ( from < 0 ) return;
    const [b] = s.backdrops.splice(from, 1);
    const to = Math.max(0, Math.min(s.backdrops.length, index > from ? index - 1 : index));
    s.backdrops.splice(to, 0, b);
  });
}

/** PAT-35d, 71g(b): empty the row except the pinned default, none active (asks first). */
export async function clearBackdrops() {
  const note = removeGuard?.note() ?? "";
  if ( !(await confirm("ClearBackdrops", note)) ) return;
  if ( note ) await removeGuard.run();                   // STG-16b: branch first, so the saved stage stays as it was
  await commit(s => {
    s.backdrops = [];
    s.activeBackdrop = null;
  });
}

/* -------------------------------------------- */
/*  Backdrop effects (PAT-67)                   */
/* -------------------------------------------- */

/** Every effect, in drawing order (tints first, so the particles on top keep their own colours). */
export const BACKDROP_FX = ["tintRed", "tintWarm", "tintCool", "tintBlue", "tintGreen", "darken", "saturate", "contrast", "blur", "birds", "butterflies", "fairies", "flashback", "bloom", "underwater", "sunbeams", "dust",
  "fog", "ghostFog", "smoke", "rain", "thunder", "snow", "flurry", "petals", "leaves", "windy", "fire", "ash", "fireflies", "vignette"];

/**
 * How many degrees an effect has (3: light · middle · strong, unless listed), and the one a plain click picks
 * (the middle, unless listed). Windy and Flurry have four: gentle →, gentle ←, strong →, strong ←.
 */
const FX_DEGREES = { windy: 4, flurry: 4, saturate: 6, contrast: 4 };       // (De)Saturate and Contrast go both ways: pick one
const FX_DEFAULT_DEGREE = { windy: 1, flurry: 1, saturate: 2, contrast: 3 };  // clicking the row: Muted · Crisp
export const fxDegrees = key => FX_DEGREES[key] ?? 3;
export const fxDefaultDegree = key => FX_DEFAULT_DEGREE[key] ?? 2;
/** Whether the effect's degree should always show on its row (it says which way, not just how strong). */
export const fxDegreeAlwaysShown = key => key in FX_DEGREES;

/**
 * PAT-71i: the pinned default's Filters until someone chooses its Filters: Dust motes (the middle degree) on the module's
 * own curtain, none on a default picture of the Stage Manager's own. The first change saves a real choice.
 */
export const starterDefaultFx = () => ((game.settings.get(MOD, "defaultBackdrop") || DEFAULT_BACKDROP) === DEFAULT_BACKDROP ? { dust: 2 } : {});

/** The effects saved with a backdrop (the active one by default), as { effect: degree } (1 light · 2 middle · 3 strong). */
export function backdropFx(s = getState(), id = s.activeBackdrop) {
  if ( !id ) return {};
  const fx = (id === DEFAULT_BACKDROP_ID) ? (s.defaultBackdropFx ?? starterDefaultFx()) : s.backdrops.find(b => b.id === id)?.fx;
  return (fx && !Array.isArray(fx) && (typeof fx === "object")) ? fx : {};
}

/* ---------------- PAT-90: a backdrop's ambience (a looping sound) ---------------- */
// Kept like its filters: `ambient: { src, name, volume }` and `ambientOff` on the backdrop (the pinned default's at the top
// level). Only written when set, and removed when cleared, so stages saved before ambience existed still compare unchanged.

/** A backdrop's ambience { src, name, volume } (null when it has none). */
export function backdropAmbient(s = getState(), id = s.activeBackdrop) {
  if ( !id ) return null;
  const a = (id === DEFAULT_BACKDROP_ID) ? s.defaultBackdropAmbient : s.backdrops?.find(b => b.id === id)?.ambient;
  if ( !a || (typeof a.src !== "string") || !a.src ) return null;
  return { src: a.src, name: a.name || a.src.split("/").pop(), volume: Number.isFinite(a.volume) ? Math.clamp(a.volume, 0, 1) : 0.5 };
}

/** Whether a backdrop's ambience is silenced with its speaker icon (the sound is kept). */
export function backdropAmbientOff(s = getState(), id = s.activeBackdrop) {
  if ( !id ) return false;
  return (id === DEFAULT_BACKDROP_ID) ? !!s.defaultBackdropAmbientOff : !!s.backdrops?.find(b => b.id === id)?.ambientOff;
}

/** Edit one backdrop's ambience fields in a commit: fn(holder, key) where holder[key] is its ambient and holder[key + "Off"] the flag. */
async function editAmbient(id, fn) {
  if ( !id ) return;
  await commit(s => {
    if ( id === DEFAULT_BACKDROP_ID ) fn(s, "defaultBackdropAmbient");
    else { const b = s.backdrops.find(x => x.id === id); if ( b ) fn(b, "ambient"); }
  });
}
const tidy = (h, k) => { if ( !h[k] ) delete h[k]; if ( !h[`${k}Off`] ) delete h[`${k}Off`]; };

/** Set the active backdrop's ambience (null: none). It starts playing (not silenced). */
export async function setBackdropAmbient(value, id = getState().activeBackdrop) {
  await editAmbient(id, (h, k) => {
    h[k] = value?.src ? { src: value.src, name: value.name || value.src.split("/").pop(), volume: Number.isFinite(value.volume) ? Math.clamp(value.volume, 0, 1) : 0.5 } : null;
    h[`${k}Off`] = false;
    tidy(h, k);
  });
}

/** Change the active backdrop's ambience volume (0–1). */
export async function setBackdropAmbientVolume(volume, id = getState().activeBackdrop) {
  await editAmbient(id, (h, k) => { if ( h[k] ) h[k] = { ...h[k], volume: Math.clamp(Number(volume) || 0, 0, 1) }; });
}

/** The speaker icon: silence a backdrop's ambience, or play it again. */
export async function toggleBackdropAmbientOff(id) {
  await editAmbient(id, (h, k) => { h[`${k}Off`] = !h[`${k}Off`]; tidy(h, k); });
}

/* ---------------- PAT-93: a filter's own sound (e.g. Thunderstorm's thunder), on by default ---------------- */
// `fxSoundOff: { thunder: true }` on the backdrop (the pinned default's at the top level): only the filters switched off.

/** The filters whose sound is switched off on a backdrop ({ key: true }). */
export function backdropFxSoundOff(s = getState(), id = s.activeBackdrop) {
  if ( !id ) return {};
  const m = (id === DEFAULT_BACKDROP_ID) ? s.defaultBackdropFxSoundOff : s.backdrops?.find(b => b.id === id)?.fxSoundOff;
  return (m && (typeof m === "object")) ? m : {};
}

/** Switch one filter's sound off or back on, for the active backdrop. */
export async function toggleBackdropFxSound(key, id = getState().activeBackdrop) {
  if ( !id ) return;
  await commit(s => {
    const h = (id === DEFAULT_BACKDROP_ID) ? s : s.backdrops.find(x => x.id === id);
    if ( !h ) return;
    const f = (id === DEFAULT_BACKDROP_ID) ? "defaultBackdropFxSoundOff" : "fxSoundOff";
    const m = { ...(h[f] ?? {}) };
    if ( m[key] ) delete m[key]; else m[key] = true;
    if ( Object.keys(m).length ) h[f] = m; else delete h[f];
  });
}

/* ---------------- PAT-96: a backdrop's entrance (one-time effects played once when it appears) ---------------- */
// `entrance: { lightning: 3, earthquake: 1 }` on the backdrop (the pinned default's at the top level, as `defaultBackdropEntrance`):
// only written when it has some, so stages saved before entrances existed still compare unchanged.

/** A backdrop's entrance: the one-time effects (PAT-67a) it plays once each time it appears, as { effect: degree }. */
export function backdropEntrance(s = getState(), id = s.activeBackdrop) {
  if ( !id ) return {};
  const m = (id === DEFAULT_BACKDROP_ID) ? s.defaultBackdropEntrance : s.backdrops?.find(b => b.id === id)?.entrance;
  if ( !m || (typeof m !== "object") || Array.isArray(m) ) return {};
  const out = {};
  for ( const [k, d] of Object.entries(m) ) if ( [1, 2, 3].includes(d) ) out[k] = d;
  return out;
}

/** The clapperboard on a degree: that effect joins the backdrop's entrance at that degree (one degree each), or leaves it if it's already there. */
export async function toggleBackdropEntrance(key, degree, id = getState().activeBackdrop) {
  if ( !id || ![1, 2, 3].includes(degree) ) return;
  await commit(s => {
    const h = (id === DEFAULT_BACKDROP_ID) ? s : s.backdrops.find(x => x.id === id);
    if ( !h ) return;
    const f = (id === DEFAULT_BACKDROP_ID) ? "defaultBackdropEntrance" : "entrance";
    const m = { ...backdropEntrance(s, id) };
    if ( m[key] === degree ) delete m[key]; else m[key] = degree;
    if ( Object.keys(m).length ) h[f] = m; else delete h[f];
  });
}

// PAT-96a: and its entrance sound, played once with them: `entranceSound: { src, name, volume }` on the backdrop (the pinned
// default's at the top level, as `defaultBackdropEntranceSound`), only written when set.

/** A backdrop's entrance sound { src, name, volume } (null when it has none). */
export function backdropEntranceSound(s = getState(), id = s.activeBackdrop) {
  if ( !id ) return null;
  const a = (id === DEFAULT_BACKDROP_ID) ? s.defaultBackdropEntranceSound : s.backdrops?.find(b => b.id === id)?.entranceSound;
  if ( !a || (typeof a.src !== "string") || !a.src ) return null;
  return { src: a.src, name: a.name || a.src.split("/").pop(), volume: Number.isFinite(a.volume) ? Math.clamp(a.volume, 0, 1) : 0.8 };
}

/** Edit a backdrop's entrance sound in a commit: fn(old) returns the new value (null: none). */
async function editEntranceSound(id, fn) {
  if ( !id ) return;
  await commit(s => {
    const h = (id === DEFAULT_BACKDROP_ID) ? s : s.backdrops.find(x => x.id === id);
    if ( !h ) return;
    const f = (id === DEFAULT_BACKDROP_ID) ? "defaultBackdropEntranceSound" : "entranceSound";
    const v = fn(backdropEntranceSound(s, id));
    if ( v?.src ) h[f] = { src: v.src, name: v.name || v.src.split("/").pop(), volume: Number.isFinite(v.volume) ? Math.clamp(v.volume, 0, 1) : 0.8 };
    else delete h[f];
  });
}

/** Set the active backdrop's entrance sound (null: none). Its volume is kept when the sound changes. */
export async function setBackdropEntranceSound(value, id = getState().activeBackdrop) {
  await editEntranceSound(id, old => (value?.src ? { ...value, volume: value.volume ?? old?.volume ?? 0.8 } : null));
}

/** The clapperboard beside a sound in the Ambience list: make it the entrance sound, or take it off if it already is. */
export async function toggleBackdropEntranceSound(value, id = getState().activeBackdrop) {
  await editEntranceSound(id, old => ((old?.src === value?.src) ? null : { ...value, volume: old?.volume ?? 0.8 }));
}

/** Change the active backdrop's entrance sound volume (0–1). */
export async function setBackdropEntranceSoundVolume(volume, id = getState().activeBackdrop) {
  await editEntranceSound(id, old => (old ? { ...old, volume: Math.clamp(Number(volume) || 0, 0, 1) } : null));
}

/** Whether a backdrop's effects are switched off with its sparkle (its chosen effects are kept). */
export function backdropFxOff(s = getState(), id = s.activeBackdrop) {
  if ( !id ) return false;
  if ( id === DEFAULT_BACKDROP_ID ) return !!s.defaultBackdropFxOff;
  return !!s.backdrops.find(b => b.id === id)?.fxOff;
}

/** The effects to draw for a backdrop: its chosen ones, unless switched off with the sparkle. */
export const backdropFxShown = (s = getState(), id = s.activeBackdrop) => (backdropFxOff(s, id) ? {} : backdropFx(s, id));

/** PAT-67: the sparkle on a backdrop thumbnail shows or hides that backdrop's effects. */
export async function toggleBackdropFxOff(id) {
  await commit(s => {
    if ( id === DEFAULT_BACKDROP_ID ) s.defaultBackdropFxOff = !s.defaultBackdropFxOff;
    else { const b = s.backdrops.find(x => x.id === id); if ( b ) b.fxOff = !b.fxOff; }
  });
}

/** PAT-67: Clear all in the Effects list: the active backdrop loses all its effects (so its sparkle goes too). */
export async function clearBackdropFx() {
  const id = getState().activeBackdrop;
  if ( !id ) return;
  await commit(s => {
    if ( id === DEFAULT_BACKDROP_ID ) { s.defaultBackdropFx = {}; s.defaultBackdropFxOff = false; }
    else { const b = s.backdrops.find(x => x.id === id); if ( b ) { b.fx = {}; b.fxOff = false; } }
  });
}

/**
 * For the active backdrop (saved with it): no degree = switch the effect on (its default degree, usually the middle) or off;
 * a degree = switch it on at that degree, or off if it's already at that degree. One degree per effect.
 */
/** PAT-67c: set an effect's choice outright (Blur's panel: its "type.option.strength"), or take it off with null. */
export async function setBackdropFx(key, value) {
  const id = getState().activeBackdrop;
  if ( !id || !BACKDROP_FX.includes(key) ) return;
  await commit(s => {
    const cur = { ...backdropFx(s, id) };
    if ( (value === null) || (value === undefined) ) delete cur[key]; else cur[key] = value;
    if ( id === DEFAULT_BACKDROP_ID ) s.defaultBackdropFx = cur;
    else { const b = s.backdrops.find(x => x.id === id); if ( b ) b.fx = cur; }
  });
}

export async function toggleBackdropFx(key, degree = null) {
  const id = getState().activeBackdrop;
  if ( !id || !BACKDROP_FX.includes(key) ) return;
  await commit(s => {
    const cur = { ...backdropFx(s, id) };
    if ( degree === null ) { if ( cur[key] ) delete cur[key]; else cur[key] = fxDefaultDegree(key); }
    else if ( cur[key] === degree ) delete cur[key];
    else cur[key] = degree;
    if ( id === DEFAULT_BACKDROP_ID ) s.defaultBackdropFx = cur;
    else { const b = s.backdrops.find(x => x.id === id); if ( b ) b.fx = cur; }
  });
}
