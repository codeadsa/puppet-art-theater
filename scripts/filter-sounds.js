// PAT-93: filters with their own sound. For now Thunderstorm: each strike this screen draws plays a thunder to match it,
// by how close it is (the strike's plan, which is the same on every screen, so everyone hears the same thunder):
//   close (two bolts, or a strike over the puppets): a clap or strike at once ·
//   middle (one bolt): a loud crack a moment after · distant (sheet lightning, or no bolt): a rolling peal 1–3 s after.
// Each one varies a little (a pitch between about a semitone up and down, lower for the distant ones; ±15% volume; a
// peal from a different point of its file) and the same file never plays twice running. The filter's sound is on by
// default and switched per backdrop in its submenu (saved with it). The sounds play through the ambience channel, so
// Foundry's Ambient volume and the player's "Backdrop sound on this screen" apply, and they briefly dip the ambience.
import { MOD } from "./constants.js";
import { backdropFxShown, backdropFxSoundOff } from "./stage.js";
import { playOneShot, setFilterSoundActive } from "./ambience.js";

const T = "modules/puppet-art-theater/sounds/thunder/";
/** The sounds, by distance. dur: play only this long (a silent tail cut off); offsets: starting points to vary a long one. */
export const FILTER_SOUNDS = {
  thunder: {
    close: [{ src: `${T}close-clap.mp3` }, { src: `${T}close-big-clap.mp3`, dur: 6 }, { src: `${T}close-strike.mp3` }],
    middle: [{ src: `${T}middle-loud.mp3` }, { src: `${T}middle-loud-2.mp3` }],
    distant: [{ src: `${T}distant-peals.mp3`, offsets: [0.4, 1.6, 3.0, 4.4] }]
  }
};
export const hasFilterSound = key => key in FILTER_SOUNDS;

let mode = null, drawn = null;      // what this screen draws now (from the stage renderer)
const lastPick = {};                // distance -> the file index played last (no repeats running)

/** Is this filter's sound wanted on this screen now? (drawn on a live stage, or the GM's Sneak Peek; sound on; not opted out) */
function soundOn(key) {
  if ( !drawn || !game.settings.get(MOD, "backdropAmbience") ) return false;
  if ( !((mode === "live") || ((mode === "preview") && game.user.isGM)) ) return false;
  if ( !(key in backdropFxShown(drawn)) ) return false;
  return !backdropFxSoundOff(drawn, drawn.activeBackdrop)[key];
}

/** Called by the stage renderer as it brings the drawing in line (mode and the stage it draws). */
export function syncFilterSounds(m, s) {
  mode = m; drawn = s;
  setFilterSoundActive(Object.keys(FILTER_SOUNDS).some(soundOn));   // the map's own ambient sounds fade down while one is on
}

/** A small seeded random source (the same strike gives the same choices on every screen). */
function seeded(n) {
  let a = (n >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * A Thunderstorm strike was drawn on this screen (p: its plan { k, sheet, bolts, over }; d: the degree): its thunder.
 * Returns what was chosen (for tests), or null when its sound isn't on here.
 */
export function thunderFor(p, d) {
  if ( !soundOn("thunder") ) return null;
  const dist = (p.sheet || !p.bolts) ? "distant" : ((p.bolts >= 2) || p.over) ? "close" : "middle";
  const set = FILTER_SOUNDS.thunder[dist], r = seeded((p.k * 2246822519) ^ (d * 3266489917) ^ 0x7417);
  let i = Math.floor(r() * set.length);
  if ( (set.length > 1) && (i === lastPick[dist]) ) i = (i + 1) % set.length;       // never the same file twice running
  lastPick[dist] = i;
  const f = set[i];
  const rate = (dist === "distant") ? 0.85 + (r() * 0.15) : 0.94 + (r() * 0.14);   // distant: a touch lower (bigger, further)
  const base = { close: 1, middle: 0.8, distant: 0.6 }[dist];
  const volume = Math.min(1, base * (0.85 + (r() * 0.3)));
  const delay = { close: r() * 80, middle: 300 + (r() * 700), distant: 1000 + (r() * 2000) }[dist];
  const offset = f.offsets ? f.offsets[Math.floor(r() * f.offsets.length)] : 0;
  const choice = { dist, src: f.src, rate, volume, delay: Math.round(delay), offset, duration: f.dur };
  playOneShot({ ...choice, duckMs: dist === "distant" ? 3500 : 3000 });
  return choice;
}
