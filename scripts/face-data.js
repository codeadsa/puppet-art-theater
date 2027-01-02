// Face and head detection (PAT-46, 46b): the GM's client checks each staged picture with Google's
// MediaPipe models (shipped in lib/mediapipe, loaded only when an unchecked picture is staged) and
// remembers the result per image in a hidden world setting, so each picture is checked once ever
// and players never run detection.
//
// The chain, best first:
//   A. Face model: a found face must also look plausible (not tilted on its side, near the top of
//      the figure, not tiny). Only a face found here gets face drawings (PAT-47 to 49).
//   C. Body-pose model: nose, ears and shoulders give the head (no face drawings).
//   B. The figure's outline (art with a transparent background): its top is the head (no face drawings).
// Every kind gives the head position (half-body zoom, emotion effects, speech bubble).
// With the "Face features" setting off nothing here does any work.
import { MOD } from "./constants.js";
import { STAGE_HOOK, getState } from "./state.js";

export const FACE_HOOK = `${MOD}.facesChanged`;
const DATA_VERSION = 4;          // older results are checked again once with the current rules (4: profiles, PAT-46d)

// Bundled with the module (lib/mediapipe/README.md), found relative to this file so a route prefix works too.
const lib = file => new URL(`../lib/mediapipe/${file}`, import.meta.url).href;

let faceModel = null;
let poseModel = null;
let modelPromise = null;
let broken = false;               // the models couldn't load this session: stop trying until F5
const inFlight = new Set();
let queue = Promise.resolve();    // one picture at a time
let saving = Promise.resolve();   // saves in order, each on top of the latest data
const status = { model: "not loaded", lastError: null, checks: [] };   // for faceStatus() (diagnostics)
const note = msg => { status.checks.push(msg); if ( status.checks.length > 40 ) status.checks.shift(); console.info(`${MOD} | ${msg}`); };

/* -------------------------------------------- */
/*  Reading the remembered results              */
/* -------------------------------------------- */

const allFaces = () => game.settings.get(MOD, "faceData") ?? {};

/** The master switch (PAT-46a): off = no detection and no face features anywhere. */
export const facesOn = () => !!game.settings.get(MOD, "faceFeatures");

/** What was found in this picture (a face or just a head), or null (nothing, not checked, or switched off). */
export function getHead(img) {
  if ( !img || !facesOn() ) return null;
  const f = allFaces()[img];
  return (f && !f.none && ((f.v >= DATA_VERSION) || f.manual)) ? f : null;
}

/**
 * The face found in this picture (eyes and mouth known), or null. A picture checked before the dark flesh colour was
 * sampled (skinDark) gets it filled in once, quietly, the first time it's used (the faces redraw when it's ready).
 */
export function getFace(img) {
  const f = getHead(img);
  if ( f?.kind !== "face" ) return null;
  if ( f.skinDark !== undefined ) return f;
  const c = darkCache.get(img);
  if ( c ) {                                           // the same object every time (the face player redraws when it changes)
    if ( c.base !== f ) { c.base = f; c.merged = { ...f, skinDark: c.dark }; }
    return c.merged;
  }
  backfillDark(img, f);
  return f;
}

const darkCache = new Map();                           // img -> { dark colour (or null), base entry, merged entry }, for pictures checked before it was sampled
const darkPending = new Set();
async function backfillDark(img, f) {
  if ( darkPending.has(img) ) return;
  darkPending.add(img);
  try {
    const route = /^([a-z]+:|\/)/i.test(img) ? img : (foundry.utils.getRoute?.(img) ?? `/${img}`);
    const url = new URL(route, window.location.origin);
    const dark = (url.origin === window.location.origin) ? darkFlesh(f, await loadImage(url.href)) : null;
    darkCache.set(img, { dark, base: f, merged: { ...f, skinDark: dark } });
  } catch(err) { darkCache.set(img, { dark: null, base: f, merged: { ...f, skinDark: null } }); }
  darkPending.delete(img);
  Hooks.callAll(FACE_HOOK);
}

/** Whether this picture has been checked with the current rules. */
export const isChecked = img => { const f = img && allFaces()[img]; return !!f && ((f.v >= DATA_VERSION) || !!f.manual); };

/** Diagnostics: what detection has done this session (game.modules.get(MOD).api.faceStatus()). */
export function faceStatus() {
  const describeEntry = v => v.none ? "nothing found" : ((v.v < DATA_VERSION) && !v.manual ? "old result (will be re-checked)"
    : `${v.manual ? "face placed by hand" : (v.kind === "face" ? "face" : `head (${v.source})`)}${v.crop ? ", half body" : ", shown full"}`);
  return {
    on: facesOn(), isGM: game.user.isGM, activeGM: game.users.activeGM?.name ?? null, broken,
    model: status.model, lastError: status.lastError, inFlight: [...inFlight],
    remembered: Object.fromEntries(Object.entries(allFaces()).map(([k, v]) => [k, describeEntry(v)])),
    staged: Object.values(getState().puppets).map(p => p.img),
    log: [...status.checks]
  };
}

/* -------------------------------------------- */
/*  Checking pictures (GM only)                 */
/* -------------------------------------------- */

/** Check every staged picture that hasn't been checked yet (the active GM does it). */
export function requestFaces(imgs) {
  if ( !game.user.isGM || broken || !facesOn() ) return;
  if ( game.users.activeGM && (game.users.activeGM !== game.user) ) return;
  for ( const img of new Set(imgs) ) {
    if ( !img || isChecked(img) || inFlight.has(img) ) continue;
    inFlight.add(img);
    note(`queued ${img}`);
    // A failure never blocks the pictures queued after it.
    queue = queue.then(() => checkOne(img)).catch(err => { status.lastError = String(err?.stack ?? err); console.error(`${MOD} | Face check failed`, err); })
      .finally(() => inFlight.delete(img));
  }
}

export function registerFaceDetection() {
  if ( !game.user.isGM ) return;                        // players only read the saved results
  note(`face detection ${facesOn() ? "on" : "off"}`);
  const staged = () => Object.values(getState().puppets).map(p => p.img);
  Hooks.on(STAGE_HOOK, () => requestFaces(staged()));
  Hooks.on(`${MOD}.refreshStage`, () => requestFaces(staged()));   // e.g. Face features switched on
  requestFaces(staged());
}

async function checkOne(img) {
  // Pictures from other web addresses can't be read (the browser blocks it): no face features.
  let url;
  try {
    // Foundry paths are relative to the server root (and its route prefix, if any).
    const route = /^([a-z]+:|\/)/i.test(img) ? img : (foundry.utils.getRoute?.(img) ?? `/${img}`);
    url = new URL(route, window.location.origin);
  } catch(err) { return remember(img, { v: DATA_VERSION, none: true }); }
  if ( url.origin !== window.location.origin ) return remember(img, { v: DATA_VERSION, none: true });

  try { await loadModels(); }
  catch(err) {
    broken = true;
    status.model = "failed";
    status.lastError = String(err?.stack ?? err);
    console.warn(`${MOD} | The face model couldn't load; face features are off until reload.`, err);
    ui.notifications.warn(game.i18n.localize("PAT.Notice.FaceModelFailed"));
    return;
  }
  let image;
  try { image = await loadImage(url.href); }
  catch(err) { note(`couldn't load ${img}`); status.lastError = String(err?.message ?? err); return; }   // try again next session
  try {
    const entry = findHead(image);
    note(`${entry.none ? "nothing found" : (entry.kind === "face" ? "face" : `head from ${entry.source}`)} in ${img}${entry.rejected ? ` (face rejected: ${entry.rejected})` : ""}`);
    delete entry.rejected;
    remember(img, entry);
  } catch(err) {
    note(`detection failed for ${img}: ${err?.message ?? err}`);
    status.lastError = String(err?.stack ?? err);
    remember(img, { v: DATA_VERSION, none: true });
  }
}

function remember(img, entry, { force = false } = {}) {
  saving = saving.then(async () => {
    const data = foundry.utils.deepClone(allFaces());
    if ( data[img]?.manual && !force ) return;                    // a face placed by hand is never replaced by an automatic result
    data[img] = entry;
    await game.settings.set(MOD, "faceData", data);
  }).catch(err => console.error(`${MOD} | Saving face data failed`, err));
  return saving;
}

/* -------------------------------------------- */
/*  The models                                  */
/* -------------------------------------------- */

async function loadModels() {
  if ( faceModel ) return;
  modelPromise ??= (async () => {
    status.model = "loading";
    note("loading the face models");
    const vision = await import(lib("vision_bundle.mjs"));
    const fileset = { wasmLoaderPath: lib("wasm/vision_wasm_internal.js"), wasmBinaryPath: lib("wasm/vision_wasm_internal.wasm") };
    const make = async (Task, file, extra) => {
      const options = delegate => ({ baseOptions: { modelAssetPath: lib(file), delegate }, runningMode: "IMAGE", ...extra });
      try { return await Task.createFromOptions(fileset, options("GPU")); }
      catch(err) {
        note(`GPU ${file} failed (${err?.message ?? err}); using the CPU`);
        return Task.createFromOptions(fileset, options("CPU"));
      }
    };
    faceModel = await make(vision.FaceLandmarker, "face_landmarker.task", { numFaces: 1, minFaceDetectionConfidence: 0.25, minFacePresenceConfidence: 0.25 });
    try { poseModel = await make(vision.PoseLandmarker, "pose_landmarker_lite.task", { numPoses: 1, minPoseDetectionConfidence: 0.3, minPosePresenceConfidence: 0.3 }); }
    catch(err) { note(`pose model unavailable (${err?.message ?? err}); outline fallback only`); }
    status.model = "ready";
    note("face models ready");
  })();
  try { await modelPromise; }
  catch(err) { modelPromise = null; throw err; }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(`Could not load ${src}`));
    im.src = src;
  });
}

/* -------------------------------------------- */
/*  The chain: face → pose → outline            */
/* -------------------------------------------- */

const r1 = v => Math.round(v * 10) / 10;
const rpt = p => ({ x: r1(p.x), y: r1(p.y) });
const avg = (lm, ids) => ({ x: ids.reduce((s, i) => s + lm[i].x, 0) / ids.length, y: ids.reduce((s, i) => s + lm[i].y, 0) / ids.length });
/** PAT-46d: the eye really there for a side (-1 left, 1 right): itself, or the visible one when it's hidden. */
const seen = (eyes, { eyeL, eyeR, eyeOne }, side) => (eyes === "one") ? eyeOne : (eyes === "left") ? eyeL : (eyes === "right") ? eyeR : (side < 0 ? eyeL : eyeR);

function findHead(image) {
  const W = image.naturalWidth, H = image.naturalHeight;
  const shape = outline(image);
  let rejected = null;

  // A. Face model, with plausibility checks.
  const lm = detectFace(image);
  if ( lm ) {
    rejected = implausibleFace(lm, shape);
    if ( !rejected ) return { ...faceEntry(lm, image, shape), rejected: null };
  }

  // C. Body-pose model.
  const pose = poseModel ? detectPose(image, shape) : null;
  if ( pose ) return { ...headEntry(pose.cx, pose.top, pose.size, "pose", W, H), rejected };

  // B. The outline: the head is the top of a cut-out figure (about 1/7 of its height), looked for along
  // the body's axis (its centre of mass), so a weapon or staff raised to one side isn't taken for it.
  if ( shape.transparent && (shape.figH > 0) ) {
    const size = shape.figH * 0.14;
    const band = Math.max(size * 0.6, shape.figW * 0.12);
    const top = shape.topAbove(shape.massX - band, shape.massX + band, shape.figTop, shape.figTop + (shape.figH * 0.5)) ?? shape.figTop;
    const cx = shape.centreX(top, top + size, shape.massX - band, shape.massX + band);
    return { ...headEntry(cx, top, size, "outline", W, H), rejected };
  }
  return { v: DATA_VERSION, none: true, rejected };
}

/** Why a found face is not believable, or null when it is (PAT-46b). */
function implausibleFace(lm, shape) {
  const eyeL = avg(lm, [33, 133, 159, 145]);
  const eyeR = avg(lm, [362, 263, 386, 374]);
  const turn = faceTurn(lm);
  const tilt = Math.abs((turn.eyes === "both" ? Math.atan2(eyeR.y - eyeL.y, eyeR.x - eyeL.x) : turn.ang) * 180 / Math.PI);
  if ( tilt > 40 ) return `tilted ${Math.round(tilt)}°`;
  const minY = Math.min(...lm.map(q => q.y)), maxY = Math.max(...lm.map(q => q.y));
  const headH = (maxY - minY) * 1.15;
  if ( shape.transparent && (shape.figH > 0) ) {
    if ( headH < shape.figH * 0.05 ) return "too small for the figure";
    // The head is near the top of a cut-out figure: at most a hat or tall hair above the face.
    if ( (minY - shape.figTop) > (1.6 * headH) ) return "too far below the top of the figure";
  }
  return null;
}

function detectFace(image) {
  const W = image.naturalWidth, H = image.naturalHeight;
  const crops = [
    { x: 0, y: 0, w: W, h: H },
    { x: 0, y: 0, w: W, h: H * 0.55 },
    { x: 0, y: 0, w: W, h: H * 0.35 },
    ...[0, 0.2, 0.4].map(f => ({ x: W * f, y: 0, w: W * 0.6, h: H * 0.4 })),
    ...[0, 0.25, 0.5].map(f => ({ x: W * f, y: H * 0.05, w: W * 0.5, h: H * 0.3 }))
  ];
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d");
  for ( const c of crops ) {
    const scale = Math.min(4, 768 / Math.max(c.w, c.h));
    cv.width = Math.round(c.w * scale);
    cv.height = Math.round(c.h * scale);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(image, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
    const lm = faceModel.detect(cv)?.faceLandmarks?.[0];
    if ( lm ) return lm.map(p => ({ x: c.x + (p.x * c.w), y: c.y + (p.y * c.h) }));
  }
  return null;
}

/** The head from the body pose: nose, ears and shoulders (on a grey backdrop, so cut-outs read as figures). */
function detectPose(image, shape) {
  const W = image.naturalWidth, H = image.naturalHeight;
  // A few ways of showing the picture to the model: whole on grey, whole as it is, then the upper part.
  const tries = [{ h: 1, bg: "#808080" }, { h: 1, bg: null }, { h: 0.7, bg: "#808080" }];
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d");
  let lm = null, cropH = H;
  for ( const t of tries ) {
    cropH = H * t.h;
    const scale = Math.min(1, 1024 / Math.max(W, cropH));
    cv.width = Math.round(W * scale);
    cv.height = Math.round(cropH * scale);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if ( t.bg ) { ctx.fillStyle = t.bg; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.drawImage(image, 0, 0, W, cropH, 0, 0, cv.width, cv.height);
    lm = poseModel.detect(cv)?.landmarks?.[0] ?? null;
    if ( lm ) break;
  }
  if ( !lm ) { note("pose: no body found"); return null; }
  const P = i => ({ x: lm[i].x * W, y: lm[i].y * cropH, vis: lm[i].visibility ?? 1 });
  const nose = P(0), earL = P(7), earR = P(8), shL = P(11), shR = P(12);
  const v = p => Math.round(p.vis * 100) / 100;
  if ( nose.vis < 0.5 ) { note(`pose: nose unclear (${v(nose)})`); return null; }
  const shoulders = [shL, shR].filter(s => s.vis >= 0.5);
  if ( !shoulders.length ) { note(`pose: shoulders unclear (${v(shL)}, ${v(shR)})`); return null; }
  const shY = shoulders.reduce((s, p) => s + p.y, 0) / shoulders.length;
  if ( nose.y >= shY ) { note("pose: nose below the shoulders"); return null; }   // the head is above the shoulders
  const earDist = (earL.vis >= 0.3 && earR.vis >= 0.3) ? Math.hypot(earR.x - earL.x, earR.y - earL.y) : 0;
  const shW = (shL.vis >= 0.5 && shR.vis >= 0.5) ? Math.hypot(shR.x - shL.x, shR.y - shL.y) : 0;
  const size = Math.max(earDist * 1.3, shW * 0.5, (shY - nose.y) * 0.9);
  if ( !(size > 4) ) return null;
  let top = nose.y - (0.65 * size);
  // On a cut-out, the outline straight above the nose says where the head really ends (hair, hat, horns).
  if ( shape.transparent ) {
    // Searched only a little above the estimate, so a raised weapon or staff above the head isn't taken for hair.
    const t = shape.topAbove(nose.x - (size / 3), nose.x + (size / 3), top - (0.5 * size), nose.y);
    if ( t !== null ) top = Math.min(top, t);
  }
  // On a cut-out, a head with a lot more figure straight above it is buried in the body (a misread pose).
  if ( shape.transparent ) {
    const above = shape.topAbove(nose.x - (size / 3), nose.x + (size / 3), shape.figTop, nose.y);
    if ( (above !== null) && ((top - above) > size) ) { note("pose: head buried inside the figure"); return null; }
  }
  return { cx: nose.x, top: Math.max(0, top), size };
}

/* -------------------------------------------- */
/*  The outline of a cut-out figure             */
/* -------------------------------------------- */

/**
 * Reads the picture's transparency once (at up to 256 px): whether it's cut-out art, where the figure
 * starts and ends, and helpers to find the figure's centre and its top in a column range.
 */
function outline(image) {
  const W = image.naturalWidth, H = image.naturalHeight;
  const k = Math.min(1, 256 / Math.max(W, H));
  const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k));
  const none = { transparent: false, figTop: 0, figH: H, figW: W, massX: W / 2, centreX: () => W / 2, topAbove: () => null };
  let a;
  try {
    const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    ctx.canvas.width = w;
    ctx.canvas.height = h;
    ctx.drawImage(image, 0, 0, w, h);
    a = ctx.getImageData(0, 0, w, h).data;
  } catch(err) { return none; }
  const solid = (x, y) => a[(((y * w) + x) * 4) + 3] > 40;
  // Cut-out art: much of the border is see-through.
  let border = 0, clear = 0;
  for ( let x = 0; x < w; x++ ) { border += 2; if ( !solid(x, 0) ) clear++; if ( !solid(x, h - 1) ) clear++; }
  for ( let y = 0; y < h; y++ ) { border += 2; if ( !solid(0, y) ) clear++; if ( !solid(w - 1, y) ) clear++; }
  if ( clear < border * 0.3 ) return none;
  const rowSolid = y => { let n = 0; for ( let x = 0; x < w; x++ ) if ( solid(x, y) ) n++; return n; };
  let top = 0, bottom = h - 1;
  while ( (top < h) && (rowSolid(top) <= w * 0.02) ) top++;
  while ( (bottom > top) && (rowSolid(bottom) <= w * 0.02) ) bottom--;
  if ( top >= h ) return none;
  // The figure's width and its centre of mass (its body axis, mostly).
  let left = w, right = 0, mass = 0, sumX = 0;
  for ( let y = top; y <= bottom; y++ ) for ( let x = 0; x < w; x++ ) if ( solid(x, y) ) {
    mass++; sumX += x; if ( x < left ) left = x; if ( x > right ) right = x;
  }
  return {
    transparent: true,
    figTop: top / k,
    figH: (bottom - top + 1) / k,
    figW: (right - left + 1) / k,
    massX: (mass ? sumX / mass : w / 2) / k,
    // The middle of the solid pixels between two heights, optionally within a column range (picture px).
    centreX(y0, y1, x0 = 0, x1 = W) {
      let sx = 0, n = 0;
      const c0 = Math.max(0, Math.floor(x0 * k)), c1 = Math.min(w - 1, Math.ceil(x1 * k));
      for ( let y = Math.max(0, Math.floor(y0 * k)); y <= Math.min(h - 1, Math.ceil(y1 * k)); y++ ) {
        for ( let x = c0; x <= c1; x++ ) if ( solid(x, y) ) { sx += x; n++; }
      }
      return n ? (sx / n) / k : W / 2;
    },
    // The highest solid row in a column range, searching from y0 down to y1 (picture px), or null.
    topAbove(x0, x1, y0, y1) {
      const c0 = Math.max(0, Math.floor(x0 * k)), c1 = Math.min(w - 1, Math.ceil(x1 * k));
      if ( c1 <= c0 ) return null;
      for ( let y = Math.max(0, Math.floor(y0 * k)); y <= Math.min(h - 1, Math.ceil(y1 * k)); y++ ) {
        let n = 0;
        for ( let x = c0; x <= c1; x++ ) if ( solid(x, y) ) n++;
        if ( n > (c1 - c0 + 1) * 0.08 ) return y / k;
      }
      return null;
    }
  };
}

/* -------------------------------------------- */
/*  What gets saved                             */
/* -------------------------------------------- */

/**
 * PAT-46d: how far the head is turned, from the face mesh: where the nose tip sits between the face's two side edges,
 * measured across the face (0.5 = facing us; near 0 = turned to the picture's left, near 1 = to its right). Past the
 * PROFILE_TURN limits (about 50° of turn) the far eye is taken as hidden: turned left, the left eye is the hidden one.
 * Also the face's tilt from its upright axis (forehead to chin), which a profile's foreshortened eye line can't give.
 */
const PROFILE_TURN = 0.2;
export function faceTurn(lm) {
  const top = lm[10], chin = lm[152], nose = lm[1], edgeL = lm[234], edgeR = lm[454];
  const len = Math.hypot(chin.x - top.x, chin.y - top.y) || 1;
  const dn = { x: (chin.x - top.x) / len, y: (chin.y - top.y) / len };
  const across = { x: dn.y, y: -dn.x };                             // the face's "right", square to its axis
  const at = p => (p.x * across.x) + (p.y * across.y);
  const span = at(edgeR) - at(edgeL);
  const t = Math.abs(span) > 1 ? (at(nose) - at(edgeL)) / span : 0.5;
  const eyes = (t < PROFILE_TURN) ? "right" : (t > (1 - PROFILE_TURN)) ? "left" : "both";
  return { t, eyes, ang: Math.atan2(across.y, across.x) };
}

/** A face (A): the drawing points plus the head. A profile (PAT-46d) keeps only its near eye. */
function faceEntry(lm, image, shape) {
  const eyeL = avg(lm, [33, 133, 159, 145]);
  const eyeR = avg(lm, [362, 263, 386, 374]);
  const mouth = avg(lm, [13, 14, 61, 291]);
  const box = { minX: Math.min(...lm.map(q => q.x)), maxX: Math.max(...lm.map(q => q.x)), minY: Math.min(...lm.map(q => q.y)), maxY: Math.max(...lm.map(q => q.y)) };
  const turn = faceTurn(lm);
  if ( turn.eyes === "both" ) return { ...buildFaceEntry({ eyeL, eyeR, mouth, box }, image, shape, { source: "face" }), turn: r1(turn.t * 100) / 100 };
  const pts = oneEyePoints(turn.eyes, turn.eyes === "left" ? eyeL : eyeR, mouth, turn.ang);
  return { ...buildFaceEntry({ ...pts, mouth, box }, image, shape, { source: "face", eyes: turn.eyes }), turn: r1(turn.t * 100) / 100 };
}

/** PAT-46d: how far a face's eye line sits above its mouth, in eye distances, seen from the front (sizes a one-eye face). */
const EM_PER_D = 1.1;

/**
 * PAT-46d: the two eye points a face's drawings are placed from, for a face with one visible eye, from that eye, the
 * mouth and the face's tilt (`ang`: the eye line's angle, 0 = upright). left / right: that eye is the one seen (a profile);
 * the hidden one is put where it would be, one eye distance away. one: a single eye in the middle (a cyclops), kept as
 * eyeOne, with the pair half an eye distance either side of it. The size comes from the eye-to-mouth height.
 */
export function oneEyePoints(eyes, eye, mouth, ang = 0) {
  const across = { x: Math.cos(ang), y: Math.sin(ang) }, down = { x: -Math.sin(ang), y: Math.cos(ang) };
  const em = Math.max(5.5, ((mouth.x - eye.x) * down.x) + ((mouth.y - eye.y) * down.y));   // a mouth marked above the eye still gives a (tiny) face
  const d = em / EM_PER_D;
  const at = k => ({ x: eye.x + (across.x * d * k), y: eye.y + (across.y * d * k) });
  if ( eyes === "left" ) return { eyeL: { x: eye.x, y: eye.y }, eyeR: at(1) };
  if ( eyes === "right" ) return { eyeL: at(-1), eyeR: { x: eye.x, y: eye.y } };
  return { eyeL: at(-0.5), eyeR: at(0.5), eyeOne: { x: eye.x, y: eye.y } };
}

/**
 * A face entry from its three points and the face's box (found by detection, or placed by hand). `eyes` (PAT-46d):
 * "both", or "left" / "right" / "one" for a face with one visible eye (eyeL / eyeR then include the hidden one, and
 * eyeOne is a cyclops's single eye); the skin colours are then sampled beside the eye that's really there.
 */
function buildFaceEntry({ eyeL, eyeR, eyeOne = null, mouth, box }, image, shape, { source, manual = false, eyes = "both" }) {
  const W = image.naturalWidth, H = image.naturalHeight;
  const d = Math.hypot(eyeR.x - eyeL.x, eyeR.y - eyeL.y);
  const headH = (box.maxY - box.minY) * 1.15;
  const cx = (box.minX + box.maxX) / 2;
  let top = box.minY;
  if ( shape.transparent ) {
    const t = shape.topAbove(box.minX, box.maxX, box.minY - (1.5 * headH), box.minY);
    if ( t !== null ) top = t;
  }
  const cropTop = Math.min(box.minY - (0.35 * headH), top - (0.08 * headH));
  return {
    v: DATA_VERSION, kind: "face", source, ...(manual ? { manual: true } : {}), w: W, h: H,
    eyeL: rpt(eyeL), eyeR: rpt(eyeR), mouth: rpt(mouth),
    ...((eyes !== "both") ? { eyes, ...(eyeOne ? { eyeOne: rpt(eyeOne) } : {}) } : {}),
    box: { minX: r1(box.minX), maxX: r1(box.maxX), minY: r1(box.minY), maxY: r1(box.maxY) },
    top: r1(top),
    head: { x: r1(cx), top: r1(top), size: r1(box.maxX - box.minX) },
    // Lid colour: the skin just below each eye (PAT-47).
    skinL: (({ x, y }) => skinAt(x - (0.05 * d), y + (0.32 * d), image))(seen(eyes, { eyeL, eyeR, eyeOne }, -1)),
    skinR: (({ x, y }) => skinAt(x + (0.05 * d), y + (0.32 * d), image))(seen(eyes, { eyeL, eyeR, eyeOne }, 1)),
    // A dark flesh tone (the shadowed skin of the cheeks, jaw and temples) for wrinkle lines (Cringe).
    skinDark: darkFlesh({ eyeL, eyeR, mouth }, image),
    crop: halfBodyCrop(cx, cropTop, box.maxY, headH, W, H)
  };
}

/* -------------------------------------------- */
/*  A face placed by hand (the GM marks eyes and mouth)  */
/* -------------------------------------------- */

/** The route to a picture on this server, or null for one from another address (the browser can't read those). */
export function pictureUrl(img) {
  try {
    const route = /^([a-z]+:|\/)/i.test(img) ? img : (foundry.utils.getRoute?.(img) ?? `/${img}`);
    const url = new URL(route, window.location.origin);
    return (url.origin === window.location.origin) ? url.href : null;
  } catch(err) { return null; }
}

/**
 * Where the three markers start for this picture: on the face found (or placed before), else on the head found
 * (guessed from it), else in the middle of the picture. In picture pixels, with the picture's size.
 */
export async function faceGuess(img) {
  const f = getHead(img);
  if ( f?.kind === "face" ) return { eyeL: { ...(f.eyeOne ?? f.eyeL) }, eyeR: { ...f.eyeR }, mouth: { ...f.mouth }, eyes: f.eyes ?? "both", w: f.w, h: f.h, manual: !!f.manual };   // one eye: the L marker is the cyclops's eye
  const url = pictureUrl(img);
  if ( !url ) return null;
  const image = await loadImage(url);
  const W = image.naturalWidth, H = image.naturalHeight;
  if ( f?.head ) {                                                   // a head was found: eyes and mouth guessed on it
    const { x, top, size } = f.head, midY = top + (0.5 * size);
    return { eyeL: { x: x - (0.2 * size), y: midY }, eyeR: { x: x + (0.2 * size), y: midY }, mouth: { x, y: top + (0.78 * size) }, eyes: "both", w: W, h: H, manual: false };
  }
  return { eyeL: { x: W * 0.4, y: H * 0.35 }, eyeR: { x: W * 0.6, y: H * 0.35 }, mouth: { x: W * 0.5, y: H * 0.5 }, eyes: "both", w: W, h: H, manual: false };
}

/**
 * Save a face placed by hand for this picture: { eyeL, eyeR, mouth } in picture pixels, and which eyes are visible
 * (`eyes`, PAT-46d: "both", "left", "right" or "one"). Everything else (the size and tilt, the face's box for the
 * half-body zoom, the skin colours) is worked out from those points.
 * Automatic detection never replaces it; clearManualFace puts the picture back to automatic.
 */
export async function saveManualFace(img, pts, eyes = "both") {
  const url = pictureUrl(img);
  if ( !url || !game.user.isGM ) return false;
  const image = await loadImage(url);
  const entry = manualEntry(image, pts, outline(image), { frame: keptFrame(img), eyes });
  if ( !entry ) return false;
  await remember(img, entry, { force: true });
  return true;
}

/**
 * PAT-46c: the half-body frame detection found for this picture, which a face placed by hand keeps (the markers then
 * only move the eyes and mouth). Null when detection found no frame, or the picture was never detected.
 */
export function keptFrame(img) {
  const f = allFaces()[img];
  if ( !f || f.none ) return null;
  return (!f.manual || (f.cropFrom === "detection")) ? (f.crop ?? null) : null;
}

/**
 * The face entry for three hand-placed points (null if the eyes are too close together). Also used for the editor's live
 * preview. `frame`: detection's half-body frame, kept in place of one worked out from the points (PAT-46c).
 * `eyes` (PAT-46d): with one visible eye, only that eye's point counts (for "one", eyeL is the cyclops's eye); a face
 * placed by hand with one eye is taken as upright, and the hidden eye is put where it would be.
 */
export function manualEntry(image, { eyeL: pl, eyeR: pr, mouth }, shape, { frame = null, eyes = "both" } = {}) {
  let eyeL = pl, eyeR = pr, eyeOne = null;
  if ( eyes !== "both" ) ({ eyeL, eyeR, eyeOne = null } = oneEyePoints(eyes, eyes === "right" ? pr : pl, mouth, 0));
  const d = Math.hypot(eyeR.x - eyeL.x, eyeR.y - eyeL.y);
  if ( !(d > 4) ) return null;
  const mid = { x: (eyeL.x + eyeR.x) / 2, y: (eyeL.y + eyeR.y) / 2 };
  const em = Math.max(0.5 * d, Math.hypot(mouth.x - mid.x, mouth.y - mid.y));      // eyes to mouth
  // The face's box the way detection's landmarks span it: hairline to chin, cheek to cheek. The heights above the eyes and
  // below the mouth match detection's box on its own faces (median 1.01 over 13 detected pictures, 2027-01-01).
  const box = { minX: mid.x - (1.15 * d), maxX: mid.x + (1.15 * d), minY: mid.y - (0.79 * em), maxY: mouth.y + (0.6 * em) };
  const entry = buildFaceEntry({ eyeL, eyeR, eyeOne, mouth, box }, image, shape, { source: "manual", manual: true, eyes });
  if ( frame ) { entry.crop = { ...frame }; entry.cropFrom = "detection"; }
  return entry;
}

/** The picture's outline (a cut-out's top and sides), for manualEntry; read once per picture. */
export const faceOutline = image => outline(image);

/** Load a picture for the face editor (or null if it's from another web address). */
export async function loadFacePicture(img) {
  const url = pictureUrl(img);
  return url ? loadImage(url) : null;
}

/** Back to automatic for this picture: forget the hand-placed face and check the picture again. */
export async function clearManualFace(img) {
  saving = saving.then(async () => {
    const data = foundry.utils.deepClone(allFaces());
    delete data[img];
    await game.settings.set(MOD, "faceData", data);
  }).catch(err => console.error(`${MOD} | Clearing face data failed`, err));
  await saving;
  requestFaces([img]);
}

/** A head only (C or B): where it is, for the zoom and effects; no face drawings. */
function headEntry(cx, top, size, source, W, H) {
  return {
    v: DATA_VERSION, kind: "head", source, w: W, h: H,
    head: { x: r1(cx), top: r1(top), size: r1(size) },
    crop: halfBodyCrop(cx, top - (0.08 * size), top + size, size, W, H)
  };
}

/**
 * The darkest warm skin colour found at a handful of places on the face (cheeks, jaw, temples, forehead, beside the nose),
 * made a little darker still, as "rgb(r,g,b)"; null when nothing there looks like skin (hair, background, a mask…).
 */
function darkFlesh({ eyeL, eyeR, mouth }, image) {
  const d = Math.hypot(eyeR.x - eyeL.x, eyeR.y - eyeL.y);
  const mid = { x: (eyeL.x + eyeR.x) / 2, y: (eyeL.y + eyeR.y) / 2 };
  const spots = [[eyeL.x - (0.15 * d), eyeL.y + (0.6 * d)], [eyeR.x + (0.15 * d), eyeR.y + (0.6 * d)],
    [mouth.x - (0.55 * d), mouth.y - (0.05 * d)], [mouth.x + (0.55 * d), mouth.y - (0.05 * d)],
    [eyeL.x - (0.45 * d), eyeL.y + (0.1 * d)], [eyeR.x + (0.45 * d), eyeR.y + (0.1 * d)],
    [mid.x, mid.y - (0.7 * d)], [mid.x - (0.3 * d), (mid.y + mouth.y) / 2], [mid.x + (0.3 * d), (mid.y + mouth.y) / 2]];
  let best = null, bestL = Infinity;
  for ( const [x, y] of spots ) {
    const px = samplePx(x, y, image);
    if ( !px || (px[3] < 240) ) continue;                          // off the picture or see-through
    const [r, g, b] = px, lum = (0.3 * r) + (0.59 * g) + (0.11 * b);
    if ( !((r > 80) && (r >= g) && (g >= b * 0.8) && ((r - b) > 25) && (lum > 50)) ) continue;   // warm, not hair or shadow-black
    if ( lum < bestL ) { best = px; bestL = lum; }
  }
  if ( !best ) return null;
  return `rgb(${Math.round(best[0] * 0.85)},${Math.round(best[1] * 0.85)},${Math.round(best[2] * 0.85)})`;
}

/** The average colour of a small patch of the picture: [r, g, b, a], or null if it can't be read. */
function samplePx(x, y, image) {
  try {
    sampler ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    sampler.canvas.width = 1;
    sampler.canvas.height = 1;
    sampler.clearRect(0, 0, 1, 1);
    sampler.drawImage(image, x - 2, y - 2, 4, 4, 0, 0, 1, 1);
    return [...sampler.getImageData(0, 0, 1, 1).data];
  } catch(err) { return null; }
}

let sampler = null;                                    // made on first use (nothing is created while face features are off)
function skinAt(x, y, image) {
  try {
    sampler ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    sampler.canvas.width = 1;
    sampler.canvas.height = 1;
    sampler.clearRect(0, 0, 1, 1);
    sampler.drawImage(image, x - 2, y - 2, 4, 4, 0, 0, 1, 1);
    const [r, g, b] = sampler.getImageData(0, 0, 1, 1).data;
    return `rgb(${r},${g},${b})`;
  } catch(err) { return "#e8c3a0"; }
}

/** PAT-48: from just above the head to about three head-heights below the chin, 3:4, inside the picture; null = show it full (busts). */
function halfBodyCrop(cx, top, chin, headH, W, H) {
  const t = Math.max(0, top);
  const bottom = Math.min(H, chin + (3.0 * headH));
  const h = bottom - t;
  const w = Math.min(W, h * 0.75);
  const left = Math.min(Math.max(0, cx - (w / 2)), W - w);
  if ( !(h > 0) || ((w * h) > (W * H * 0.6)) ) return null;
  return { x: r1(left), y: r1(t), w: r1(w), h: r1(h) };
}
