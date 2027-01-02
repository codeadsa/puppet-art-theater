// PAT-90, 91: a backdrop's ambience. The backdrop on screen plays its looping sound on every screen while the stage is
// Live (in Sneak Peek, on the GM's screen only), crossfading when the backdrop changes and fading out on Hide stage.
// It plays through its own channel, kept at Foundry's Ambient volume (each player's own slider), and while it plays
// the map's own ambient sounds (Foundry's Ambient channel) fade down, coming back when it stops. Playlists (music) are
// never touched. Each player can switch backdrop ambience off for themselves (client setting "backdropAmbience").
import { MOD } from "./constants.js";
import { backdropAmbient, backdropAmbientOff } from "./stage.js";

const FADE_MS = 1500;
let ctx = null;            // our own channel: an AudioContext with a gain at the Ambient volume
let cur = null;            // { src, sound, volume } playing now (or loading)
let ducked = false;        // the map's ambient sounds are faded down
let last = { mode: null, state: null };
let filterSound = false;   // PAT-93: a filter with its own sound is on (the map's ambient sounds stay faded down for it too)
let duckTimer = null;      // the ambience's brief dip under a one-shot (thunder)
let lastShot = null;       // for tests: the last one-shot played on this screen

const ambientVolume = () => Math.clamp(Number(game.settings.get("core", "globalAmbientVolume")) || 0, 0, 1);

function channel() {
  if ( !ctx ) {
    ctx = new AudioContext();
    ctx.gainNode = ctx.createGain();
    ctx.gainNode.connect(ctx.destination);
    ctx.gainNode.gain.setValueAtTime(ambientVolume(), ctx.currentTime);
    if ( ctx.state === "suspended" ) game.audio?.awaitFirstGesture?.().then(() => ctx.resume());   // browsers start audio on a first click
  }
  return ctx;
}

/** Fade the map's own ambient sounds down (on) or back up (off), over FADE_MS. */
function duck(on) {
  const env = game.audio?.environment;
  ducked = on;
  if ( !env?.gainNode ) return;
  const g = env.gainNode.gain, now = env.currentTime;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(on ? 0 : ambientVolume(), now + (FADE_MS / 1000));
}

function fadeOut() {
  const s = cur?.sound;
  cur = null;
  if ( !s ) return;
  Promise.resolve(s.fade?.(0, { duration: FADE_MS })).catch(() => {}).finally(() => setTimeout(() => s.stop?.().catch?.(() => {}), FADE_MS + 50));
}

async function start(want) {
  const sound = new foundry.audio.Sound(want.src, { context: channel() });
  cur = { src: want.src, sound, volume: want.volume };
  try {
    await sound.load();
    if ( cur?.sound !== sound ) return;                      // superseded while loading
    await sound.play({ loop: true, volume: 0 });
    if ( cur?.sound !== sound ) { sound.stop(); return; }
    sound.fade(cur.volume, { duration: FADE_MS });
  } catch(err) {
    console.warn(`${MOD} | Couldn't play the backdrop's ambience ${want.src}`, err);
    if ( cur?.sound === sound ) cur = null;
  }
}

/** What this screen should hear: the drawn backdrop's ambience, when it's on (live; Sneak Peek on the GM's screen). */
function wanted(mode, s) {
  if ( !s || !game.settings.get(MOD, "backdropAmbience") ) return null;
  if ( !((mode === "live") || ((mode === "preview") && game.user.isGM)) ) return null;
  const id = s.activeBackdrop;
  if ( !id || backdropAmbientOff(s, id) ) return null;
  return backdropAmbient(s, id);
}

/**
 * Called by the stage renderer whenever it brings the drawing in line (mode: "live", "preview" or null; s: the stage
 * it draws, the frozen live copy while frozen).
 */
export function syncAmbience(mode, s) {
  last = { mode, state: s };
  const want = wanted(mode, s);
  if ( !want ) { fadeOut(); if ( ducked !== filterSound ) duck(filterSound); return; }
  if ( cur && (cur.src === want.src) ) {                     // the same sound: only its volume may have changed
    if ( cur.volume !== want.volume ) { cur.volume = want.volume; cur.sound.fade?.(want.volume, { duration: 500 }); }
  } else { fadeOut(); start(want); }
  if ( !ducked ) duck(true);
}

/** PAT-91, 93: a filter with its own sound is on (or no longer): the map's ambient sounds fade down for it as for ambience. */
export function setFilterSoundActive(on) {
  filterSound = !!on;
  const want = !!cur || filterSound;
  if ( want !== ducked ) duck(want);
}

/**
 * PAT-93: play a one-shot (a thunderclap) on this screen through the same channel, so the Ambient volume and the
 * player's opt-out apply: a stretch of the file (offset, duration), at a pitch (rate), volume and after a delay (ms).
 * The ambience dips by a third while it plays and swells back after (duckMs: how long; null = as long as the sound, PAT-96a).
 */
export async function playOneShot({ src, volume = 1, rate = 1, offset = 0, duration, delay = 0, duckMs = 3000 }) {
  if ( !game.settings.get(MOD, "backdropAmbience") ) return null;
  if ( delay > 0 ) await new Promise(r => setTimeout(r, delay));
  const sound = new foundry.audio.Sound(src, { context: channel(), forceBuffer: true });
  try {
    await sound.load();
    await sound.play({ volume: Math.clamp(volume, 0, 1), offset, ...(duration ? { duration } : {}) });
    const node = sound.sourceNode;
    if ( node?.playbackRate ) node.playbackRate.value = rate;     // the pitch: a little higher or lower each time
    lastShot = { src, rate: +rate.toFixed(3), volume: +volume.toFixed(3), offset, at: Date.now() };
    duckAmbience(duckMs ?? Math.max(1000, Math.round((((duration ?? sound.duration) || 3) * 1000) / (rate || 1))));
  } catch(err) { console.warn(`${MOD} | Couldn't play ${src}`, err); }
  return sound;
}

/** The ambience dips by a third for `ms`, then swells back over a second and a half. */
export function duckAmbience(ms = 3000) {
  if ( !cur?.sound ) return;
  cur.sound.fade?.(cur.volume * 0.66, { duration: 150 });
  clearTimeout(duckTimer);
  duckTimer = setTimeout(() => { if ( cur?.sound ) cur.sound.fade?.(cur.volume, { duration: FADE_MS }); }, ms);
}

/** For tests and diagnostics: what's playing. */
export function ambienceState() {
  return { src: cur?.src ?? null, volume: cur?.volume ?? null, playing: !!cur?.sound?.playing, loaded: !!cur?.sound?.loaded, filterSound, lastShot,
    ducked, channel: ctx ? +ctx.gainNode.gain.value.toFixed(3) : null, mapChannel: game.audio?.environment?.gainNode ? +game.audio.environment.gainNode.gain.value.toFixed(3) : null };
}

export function registerAmbience() {
  // The player's Ambient slider: our channel follows it, and the map stays faded down if it was (Foundry resets it).
  Hooks.on("globalAmbientVolumeChanged", volume => {
    if ( ctx ) ctx.gainNode.gain.setValueAtTime(Math.clamp(volume, 0, 1), ctx.currentTime);
    if ( ducked ) duck(true);
  });
}

/** The player's "Backdrop ambience" setting changed: play or stop at once. */
export const resyncAmbience = () => syncAmbience(last.mode, last.state);
