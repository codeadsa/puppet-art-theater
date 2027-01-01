// The saved stage (§10): one object in a world setting. Only the GM changes it; every
// client reloads it when the setting changes and announces "puppet-art-theater.stageChanged".
import { MOD, SPOTS } from "./constants.js";

export const STAGE_HOOK = `${MOD}.stageChanged`;

/** A fresh, empty stage. Puppets live in `puppets`; `spots` holds their ids in queue order. */
export function emptyState() {
  return {
    v: 1,
    rev: 0,                      // change counter, the same on every client (PAT-38a)
    fxv: 2,                      // effect save format version (PAT-67)
    emv: 4,                      // emotion ids version: 2 = old "anger" → "mad"; 3 = old "admire" → "starstruck"; 4 = old "sad" → "cry"
    stage: "stopped",            // "stopped" | "showing" (PAT-35a)
    stageId: null,               // the saved stage (a page in the stages journal) the current backstage belongs to (stages.md, STG-12)
    paused: false,               // Pause (PAT-35e): while showing, players keep seeing `live` (a copy of the stage as it was); this stage is the queued one Backstage edits
    live: null,                  // the frozen copy of the stage taken when it was paused (only while paused)
    puppetsHidden: false,        // Hide puppets (PAT-35g): false, "npc" (only the NPCs) or "all" (old saves: true = all); spots and eyes kept
    spots: Array.from({ length: SPOTS }, () => []),
    puppets: {},
    pointer: null,               // the left-to-right pointer (PAT-32d)
    backdrops: [],               // the backdrop row (phase 3)
    activeBackdrop: null,
    sharedTokens: [],            // token UUIDs the GM shares in players' Actor Lineups (PAT-65d)
    defaultBackdropFx: null,     // the pinned default backdrop's effects { effect: degree } (PAT-67); null = not chosen yet (PAT-71i: Dust motes on the curtain); others keep theirs in .fx
    defaultBackdropFxOff: false  // its effects switched off with the sparkle (choices kept); others keep .fxOff
  };
}

let state = emptyState();

export const getState = () => state;

/** Make whatever is stored safe to use: four spots, no ids without a puppet, no puppet without a spot. */
function normalize(raw) {
  const s = foundry.utils.mergeObject(emptyState(), foundry.utils.deepClone(raw ?? {}), { inplace: false });
  const spots = Array.isArray(s.spots) ? s.spots : [];
  s.spots = Array.from({ length: SPOTS }, (_, i) => (Array.isArray(spots[i]) ? spots[i] : []).filter(id => s.puppets[id]));   // older saves had 4: the new spots start empty
  const placed = new Set(s.spots.flat());
  for ( const id of Object.keys(s.puppets) ) if ( !placed.has(id) ) delete s.puppets[id];
  // PAT-67: effects are saved as { effect: degree } (1 light · 2 middle · 3 strong). Older saves kept a list:
  // "bloom" and "bloomGlow" were both the strong glow there. Every client
  // converts the same way; the GM's next save keeps it.
  // The version comes from what was saved (the defaults merged in above already say the current one).
  const savedFxv = Number(raw?.fxv) || 0;
  if ( savedFxv < 2 ) {
    const conv = list => {
      if ( !Array.isArray(list) ) return (list && (typeof list === "object")) ? list : {};
      const out = {};
      for ( const k of list ) {
        if ( k === "bloomGlow" ) out.bloom = 3;
        else if ( k === "bloom" ) out.bloom = 3;          // when saved as a list, "bloom" was always the strong glow
        else out[k] = 2;
      }
      return out;
    };
    s.defaultBackdropFx = conv(s.defaultBackdropFx);
    for ( const b of s.backdrops ?? [] ) if ( b.fx ) b.fx = conv(b.fx);
    s.fxv = 2;
  }
  // Emotions: what used to be "anger" is now "mad" (a stronger "anger" and "rage" were added after it).
  if ( (Number(raw?.emv) || 0) < 2 ) {
    for ( const p of Object.values(s.puppets) ) if ( p?.emotion === "anger" ) p.emotion = "mad";
    s.emv = 2;
  }
  // What was briefly "admire" (star eyes) is now "starstruck" (a new, gentler "admire" was added).
  if ( (Number(raw?.emv) || 0) < 3 ) {
    for ( const p of Object.values(s.puppets) ) if ( p?.emotion === "admire" ) p.emotion = "starstruck";
    s.emv = 3;
  }
  // The old "sad" (tears from both eyes) is now "cry" (a gentler "sad", one tear, was added).
  if ( (Number(raw?.emv) || 0) < 4 ) {
    for ( const p of Object.values(s.puppets) ) if ( p?.emotion === "sad" ) p.emotion = "cry";
    s.emv = 4;
  }
  // Paused only means something while showing, and needs its frozen copy.
  if ( (s.stage !== "showing") || !s.live ) { s.paused = false; s.live = null; }
  else s.paused = !!s.paused;
  if ( !s.paused ) s.live = null;
  return s;
}

/**
 * What players see (PAT-35e): while paused, the frozen copy taken when the stage was paused, drawn as a showing stage;
 * otherwise the stage itself. The GM's Backstage always edits the stage itself (the queued one while paused).
 */
export function liveView(s = state) {
  return (s.paused && s.live) ? { ...s.live, stage: "showing", paused: false, live: null } : s;
}

/** Reload from the setting (all clients, on every change). */
export function reloadState() {
  // While the GM still has saves on the way, their own (newer) stage wins over an older echo.
  if ( game.user.isGM && (pendingSaves > 0) ) return;
  state = normalize(game.settings.get(MOD, "stageState"));
  Hooks.callAll(STAGE_HOOK, state);
}

let saving = Promise.resolve();
let pendingSaves = 0;

/**
 * Change the stage (GM only): the mutator edits a copy, which is then saved.
 * The GM's view updates at once; every other client redraws when the setting change arrives.
 */
export async function commit(mutator) {
  if ( !game.user.isGM ) return;
  const next = foundry.utils.deepClone(state);
  mutator(next);
  next.rev = (state.rev ?? 0) + 1;                        // a change counter every client shares (e.g. Random transitions)
  // Apply locally straight away, so the GM's Backstage updates without waiting for the
  // setting round trip; other clients update when the saved setting arrives.
  state = normalize(next);
  Hooks.callAll(STAGE_HOOK, state);
  // Saves go out one after another, each with the latest stage, so an older save can never
  // land after a newer one (e.g. a change made from inside another change's redraw).
  pendingSaves++;
  saving = saving.then(() => game.settings.set(MOD, "stageState", foundry.utils.deepClone(state)))
    .catch(err => console.error(`${MOD} | Saving the stage failed`, err))
    .finally(() => { pendingSaves--; });
  return saving;
}

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

export const spotOf = (s, id) => s.spots.findIndex(arr => arr.includes(id));
export const rosterCount = s => Object.keys(s.puppets).length;
export const effectiveLabel = p => p.label ?? p.autoLabel ?? "";

/** PAT-25: a puppet is identified by its actor (or image) plus its label. */
export const identityOf = p => `${p.actorUuid || p.img}|${effectiveLabel(p)}`;

/**
 * PAT-35j: a player's character: its token or actor has a player (non-GM) owner. Every other puppet (an NPC, or a
 * plain picture) counts as an NPC for the Remove and Hide menus' "NPCs" choices.
 */
export function isPlayerPuppet(p) {
  const uuid = p?.tokenUuid || p?.actorUuid;
  if ( !uuid ) return false;
  const doc = fromUuidSync(uuid, { strict: false });
  const actor = doc?.actor ?? doc;
  return !!actor && game.users.some(u => !u.isGM && actor.testUserPermission?.(u, "OWNER"));
}

/** PAT-35g: what Hide puppets hides now: "" (nothing), "npc" (only the NPCs) or "all". Old saves stored true for all. */
export function hiddenScope(s) {
  const h = s?.puppetsHidden;
  return ((h === true) || (h === "all")) ? "all" : (h === "npc") ? "npc" : "";
}

/** PAT-35g: this puppet is hidden by Hide puppets (everyone hidden, or it's an NPC while the NPCs are hidden). */
export function isHiddenPuppet(s, p) {
  const h = hiddenScope(s);
  return (h === "all") || ((h === "npc") && !isPlayerPuppet(p));
}

/** A short display name: the label, or the image's file name. */
export function displayName(p) {
  const label = effectiveLabel(p);
  if ( label ) return label;
  const file = (p.img ?? "").split("/").pop() ?? "";
  try { return decodeURIComponent(file); } catch(err) { return file; }
}
