// Per-picture zoom (PAT-48a) and per-character height (PAT-23a): how a puppet is framed and how tall it stands.
// The zoom belongs to the picture (it's about how the art is drawn: head size and style), in the hidden world setting
// pictureFraming. The height belongs to the character: a flag on the actor, so it survives a new portrait (PAT-21e);
// a plain image keeps it with the picture. Unset, the height comes from the character's size (PF2e and D&D 5e).
import { MOD } from "./constants.js";

/** The height presets: how far the puppet is lowered, as a share of its drawn height (behind the floor bar). */
export const STATURE = { normal: 0, slight: 0.10, short: 0.20, veryShort: 0.30 };
export const STATURE_KEYS = Object.keys(STATURE);
export const ZOOM = { min: 0.5, max: 2.5, step: 0.05 };

const framing = () => game.settings.get(MOD, "pictureFraming") ?? {};

/** This picture's zoom (1 = the automatic half-body frame). */
export function pictureZoom(img) {
  const z = Number(framing()[img]?.zoom);
  return (Number.isFinite(z) && (z > 0)) ? Math.min(ZOOM.max, Math.max(ZOOM.min, z)) : 1;
}

/** Change a picture's saved framing (GM only). A value of null removes it; an entry left empty is removed. */
export async function setPictureFraming(img, changes) {
  if ( !game.user.isGM || !img ) return;
  const all = foundry.utils.deepClone(framing());
  const entry = { ...(all[img] ?? {}) };
  for ( const [k, v] of Object.entries(changes) ) {
    if ( (v === null) || (v === undefined) || ((k === "zoom") && (Math.abs(v - 1) < 0.001)) ) delete entry[k];
    else entry[k] = v;
  }
  if ( Object.keys(entry).length ) all[img] = entry;
  else delete all[img];
  await game.settings.set(MOD, "pictureFraming", all);
}

/**
 * The frame for a zoom. `base` is the automatic half-body frame (null: the whole picture), `head` the head found
 * ({ x, top }), W × H the picture. Zooming in shrinks the frame around the top of the head, so the head stays near the
 * top and centred; zooming out grows it, never past the picture's edges. Returns null for the whole picture.
 */
export function zoomFrame(base, head, z, W, H) {
  if ( !(z > 0) || (Math.abs(z - 1) < 0.001) || !(W > 0) || !(H > 0) ) return base;
  const b = base ?? { x: 0, y: 0, w: W, h: H };
  const w = Math.min(W, b.w / z), h = Math.min(H, b.h / z);
  const ax = head ? head.x : b.x + (b.w / 2), ay = head ? head.top : b.y;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const x = clamp(ax - ((ax - b.x) * (w / b.w)), 0, W - w);
  const y = clamp(ay - ((ay - b.y) * (h / b.h)), 0, H - h);
  if ( (w >= W - 0.5) && (h >= H - 0.5) ) return null;
  const r = n => Math.round(n * 10) / 10;
  return { x: r(x), y: r(y), w: r(w), h: r(h) };
}

/* -------------------------------------------- */
/*  Height (PAT-23a)                            */
/* -------------------------------------------- */

/** The actor a puppet's height is kept on, and the one whose size counts (a token's own copy of its actor). */
function actorsOf(p) {
  const actor = p?.actorUuid ? fromUuidSync(p.actorUuid, { strict: false }) : null;
  const tok = p?.tokenUuid ? fromUuidSync(p.tokenUuid, { strict: false }) : null;
  return { actor, sized: tok?.actor ?? actor };
}

/** The preset a character's size suggests: Tiny → Very short, Small → Short, anything else → Normal (PF2e, D&D 5e). */
export function sizeStature(actor) {
  if ( !actor || !["pf2e", "dnd5e"].includes(game.system?.id) ) return "normal";
  const s = actor.system?.traits?.size;
  const key = (typeof s === "string") ? s : s?.value;
  return key === "tiny" ? "veryShort" : key === "sm" ? "short" : "normal";
}

/** The height chosen for this puppet's character (or picture), or null when it's automatic (from the size). */
export function chosenStature(p) {
  const { actor } = actorsOf(p);
  const v = actor ? actor.getFlag(MOD, "stature") : framing()[p?.img]?.stature;
  return STATURE_KEYS.includes(v) ? v : null;
}

/** The height this puppet stands at: the one chosen, else the one its size suggests. */
export function stature(p) {
  return chosenStature(p) ?? sizeStature(actorsOf(p).sized);
}

/** How far to lower the puppet, as a share of its drawn height. */
export const statureDrop = p => STATURE[stature(p)] ?? 0;

/** Choose a height (null = automatic, from the size). On the actor for a character; with the picture otherwise. */
export async function setStature(p, value) {
  if ( !game.user.isGM || !p ) return;
  const v = STATURE_KEYS.includes(value) ? value : null;
  const { actor } = actorsOf(p);
  if ( actor ) return v ? actor.setFlag(MOD, "stature", v) : actor.unsetFlag(MOD, "stature");
  return setPictureFraming(p.img, { stature: v });
}

/** What the automatic height would be for this puppet (for the "Automatic (…)" choice). */
export const automaticStature = p => sizeStature(actorsOf(p).sized);
