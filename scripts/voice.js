// PAT-51f: a player's own microphone drives their puppet's talk animation, whatever voice app the table uses (Discord,
// or everyone in one room). Players only (the Stage Manager talks by mouse-over, PAT-51). The sound never leaves the
// player's computer: their screen measures how loud the microphone is and sends only "talking / not talking", through
// the same signal as resting the mouse on their own puppet (PAT-51c), so the same setting and Talk mute apply.
// The microphone is only open while it's switched on, the stage is showing and the player has an enabled puppet of
// their own on it, or while Configure Settings is open (its live meter under Microphone sensitivity).
import { MOD } from "./constants.js";
import { STAGE_HOOK, getState } from "./state.js";
import { MUTES_HOOK, setVoiceTalk, voicePuppetFor } from "./speaking.js";

export const VOICE_HOOK = `${MOD}.voiceLevel`;
const SAMPLE_MS = 50;        // how often the level is read (works in a background tab too, unlike animation frames)
const HOLD_MS = 350;         // talking continues this long after the voice drops (so words don't flicker the mouth)
const loc = k => game.i18n.localize(`PAT.${k}`);

// One audio pipeline for the session (ctx, analyser): once the browser lets it run it stays running, so reopening the
// microphone (the stage hidden and shown again) doesn't fall back to silence. Only the microphone itself opens and closes.
let stream = null, source = null, ctx = null, analyser = null, buf = null, timer = null, starting = null, stopTimer = null;
const STOP_GRACE_MS = 1500;
const DEAD_MS = 2000;        // a microphone reading exactly zero this long has gone dead: reopen it
const REOPEN_GAP_MS = 10000; // …but not more often than this
let deadFor = 0, lastReopen = 0;  // a puppet missing for a moment (the page still loading, a puppet moving spot) doesn't close it
let level = -100;            // the last level, in dB (0 = as loud as it gets)
let speaking = false;
let meterOpen = false;       // the meter in Configure Settings is showing
let lastLoud = 0;

/** Switched on by this player (and they're a player). */
export const voiceOn = () => !game.user.isGM && !!game.settings.get(MOD, "voiceTalk");
/** Sensitivity 0–100 → the level that counts as talking: 0 needs a loud voice (−20 dB), 100 hears a whisper (−65 dB). */
export const thresholdDb = (sens = game.settings.get(MOD, "voiceSensitivity")) => -20 - (0.45 * Math.min(100, Math.max(0, Number(sens) || 0)));
/** For the meter: the level now, the threshold, and whether it counts as talking. */
export const voiceState = () => {
  const t = stream?.getAudioTracks()[0];
  return { build: 4, on: voiceOn(), live: !!stream, audio: ctx?.state ?? "none", sampling: !!timer, level: Math.round(level), threshold: thresholdDb(), speaking,
    track: t ? { label: t.label, state: t.readyState, muted: t.muted, enabled: t.enabled } : null, deadFor, reopened: lastReopen ? Math.round((performance.now() - lastReopen) / 1000) : null };
};

/** Whether the microphone should be open now. */
function wanted() {
  if ( !voiceOn() ) return false;
  if ( meterOpen ) return true;
  return (getState().stage === "showing") && !!voicePuppetFor();
}

/** Open or close the microphone to match what's wanted. `ask`: the player has just switched it on (asks permission now). */
export async function syncVoice({ ask = false } = {}) {
  if ( game.user.isGM ) return;
  if ( ask && voiceOn() && !stream && !(await explained()) ) return;
  if ( wanted() || (ask && voiceOn()) ) { clearTimeout(stopTimer); stopTimer = null; await start(); return; }
  if ( !voiceOn() ) { stop(); return; }                  // switched off: the microphone closes at once
  if ( stream && !stopTimer ) stopTimer = setTimeout(() => { stopTimer = null; if ( !wanted() ) stop(); }, STOP_GRACE_MS);
}

/**
 * Before the browser first asks for the microphone, say what it's for (the browser's own prompt can't say it): it only
 * detects talking; no audio is recorded or sent. Shown once; cancelling switches the setting off again.
 */
async function explained() {
  if ( game.settings.get(MOD, "voiceNoticeSeen") ) return true;
  const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: loc("Voice.NoticeTitle"), icon: "fa-solid fa-microphone" },
    content: game.i18n.localize("PAT.Voice.NoticeBody"), yes: { label: loc("Voice.NoticeOk"), icon: "fa-solid fa-check" }, rejectClose: false });
  if ( !ok ) { await game.settings.set(MOD, "voiceTalk", false); return false; }
  await game.settings.set(MOD, "voiceNoticeSeen", true);
  return true;
}

async function start() {
  if ( stream || starting ) return starting;
  starting = (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } });
    } catch(err) {
      console.warn(`${MOD} | The microphone couldn't be opened`, err);
      ui.notifications.warn(loc("Voice.NoMic"));
      stream = null;
      await game.settings.set(MOD, "voiceTalk", false);
      return;
    }
    if ( !ctx ) {
      ctx = new AudioContext();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      buf = new Float32Array(analyser.fftSize);
      // Connected through to the output at zero volume (nothing is heard): some browsers only deliver a microphone's
      // samples to a graph that reaches the output.
      const sink = ctx.createGain();
      sink.gain.value = 0;
      analyser.connect(sink);
      sink.connect(ctx.destination);
    }
    wake();
    source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);
    deadFor = 0;
    clearInterval(timer);
    timer = setInterval(sample, SAMPLE_MS);
    if ( !wanted() ) stop();                              // opened only to ask permission
  })().finally(() => { starting = null; });
  return starting;
}

/**
 * Browsers start audio processing paused unless it begins right after a click or key press (ours begins after the
 * permission prompt, or when the stage appears): while it's paused the microphone reads as silence. Resume it now, and
 * again on the player's next click or key press anywhere if the browser still holds it.
 */
/** The microphone went dead: close it and open it again (the audio pipeline is kept). */
async function reopen() {
  lastReopen = performance.now();
  deadFor = 0;
  console.info(`${MOD} | The microphone read silence for ${DEAD_MS / 1000} s: reopening it`);
  stop();
  if ( wanted() ) await start();
}

let wakeArmed = false;
function wake() {
  if ( !ctx || (ctx.state !== "suspended") ) return;
  ctx.resume().catch(() => {});
  if ( wakeArmed ) return;
  wakeArmed = true;
  const again = () => {
    wakeArmed = false;
    for ( const type of ["pointerdown", "keydown"] ) document.removeEventListener(type, again, true);
    if ( ctx?.state === "suspended" ) ctx.resume().catch(() => {});
  };
  for ( const type of ["pointerdown", "keydown"] ) document.addEventListener(type, again, true);
}

function stop() {
  clearTimeout(stopTimer);
  stopTimer = null;
  clearInterval(timer);
  timer = null;
  try { source?.disconnect(); } catch(err) { /* already gone */ }
  for ( const t of stream?.getTracks() ?? [] ) t.stop();
  stream = source = null;                               // the pipeline (ctx, analyser) is kept for next time
  level = -100;
  setSpeaking(false);
  Hooks.callAll(VOICE_HOOK, voiceState());
}

let paused = false;          // tests: the real microphone's readings are ignored (they feed processLevel themselves)
export const pauseSampling = on => { paused = !!on; };

/** Read the microphone's level once and decide whether the player is talking. */
function sample() {
  if ( !analyser || !stream || paused ) return;
  if ( ctx?.state === "suspended" ) { wake(); return; }   // still held by the browser: nothing to read yet
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for ( const v of buf ) sum += v * v;
  // A real microphone is never exactly silent: all zeros (or an ended track) means the stream has gone dead. Reopen it.
  const track = stream.getAudioTracks()[0];
  deadFor = ((sum === 0) || !track || (track.readyState === "ended")) ? deadFor + SAMPLE_MS : 0;
  if ( (deadFor >= DEAD_MS) && ((performance.now() - lastReopen) > REOPEN_GAP_MS) ) { reopen(); return; }
  processLevel(20 * Math.log10(Math.sqrt(sum / buf.length) || 1e-8));
}

/** One level reading (dB): above the threshold is talking; it keeps talking a moment after the voice drops. */
export function processLevel(db, now = performance.now()) {
  level = db;
  if ( db >= thresholdDb() ) lastLoud = now;
  setSpeaking((now - lastLoud) < HOLD_MS);
  Hooks.callAll(VOICE_HOOK, voiceState());
}

function setSpeaking(on) {
  const next = on && voiceOn() && (getState().stage === "showing");
  if ( next === speaking ) return;
  speaking = next;
  setVoiceTalk(speaking ? voicePuppetFor() : null);
}

/** Configure Settings shows the meter: keep the microphone open while it's there. */
function setMeterOpen(open) {
  if ( open === meterOpen ) return;
  meterOpen = open;
  syncVoice();
}

/* -------------------------------------------- */
/*  The meter in Configure Settings             */
/* -------------------------------------------- */

/** The meter's share of its width for a level in dB (−80 dB at the left, 0 at the right). */
const meterPct = db => Math.max(0, Math.min(100, ((db + 80) / 80) * 100));

/**
 * Under Microphone sensitivity: a live meter (the bar is the microphone's level, the mark the level that counts as talking,
 * green while it counts; the mark follows the slider as it's dragged, before saving) and which microphone it's listening
 * to. Only while Talk when I speak is on (saved); the Stage Manager sees "Players only".
 */
function addSettingsMeter(app, html) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const picker = root?.querySelector(`[name="${MOD}.voiceSensitivity"]`);
  const group = picker?.closest(".form-group");
  if ( !group || group.querySelector(".pat-voice-test") ) return;
  const box = document.createElement("div");
  box.className = "pat-voice-test";
  group.append(box);
  if ( game.user.isGM ) { box.innerHTML = `<p class="hint">${loc("Voice.PlayersOnly")}</p>`; return; }
  if ( !voiceOn() ) { box.innerHTML = `<p class="hint">${loc("Voice.TestOff")}</p>`; return; }
  box.innerHTML = `<div class="pat-voice-meter" data-tooltip="${loc("Voice.MeterTip")}"><div class="pat-voice-fill"></div><div class="pat-voice-mark"></div></div>
    <p class="hint pat-voice-device"></p>`;
  let dragSens = null;
  const draw = (st = voiceState()) => {
    if ( !box.isConnected ) return;
    const fill = box.querySelector(".pat-voice-fill"), mark = box.querySelector(".pat-voice-mark"), device = box.querySelector(".pat-voice-device");
    const thr = dragSens === null ? st.threshold : thresholdDb(dragSens);    // the slider's value while it's dragged, before saving
    fill.style.width = `${st.live ? meterPct(st.level) : 0}%`;
    fill.classList.toggle("talking", st.live && (st.level >= thr));
    mark.style.left = `${meterPct(thr)}%`;
    const text = st.track ? game.i18n.format("PAT.Voice.Device", { name: st.track.label || loc("Voice.DeviceUnnamed") }) : loc("Voice.DeviceNone");
    if ( device.textContent !== text ) device.textContent = text;
  };
  picker.addEventListener("input", event => {
    const v = Number(event.target?.value ?? picker.value);
    if ( Number.isFinite(v) ) { dragSens = v; draw(); }
  });
  const hook = Hooks.on(VOICE_HOOK, st => { if ( box.isConnected ) draw(st); else Hooks.off(VOICE_HOOK, hook); });
  draw();
  setMeterOpen(true);
}

export function registerVoice() {
  Hooks.on("renderSettingsConfig", addSettingsMeter);
  Hooks.on("closeSettingsConfig", () => setMeterOpen(false));
  if ( game.user.isGM ) return;
  Hooks.on(STAGE_HOOK, () => syncVoice());
  Hooks.on(MUTES_HOOK, () => syncVoice());
  syncVoice();                                          // registered during "ready"
}
