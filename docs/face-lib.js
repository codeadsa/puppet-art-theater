// Shared face code for the prototypes: detection (Google MediaPipe, loaded from the internet),
// the face overlays per emotion, and the half-body crop. Pictures must be readable by the page
// (served from the same address), or detection can't read their pixels.

export const FACE_EMOTIONS = ["love", "anger", "worried", "confused", "happy", "laugh", "tease", "fear", "surprise", "smug", "dizzy", "sad", "shock", "sleep", "tired", "sweat"];

/* ---------------- Detection ---------------- */
let landmarker = null;

export async function loadModel() {
  if ( landmarker ) return landmarker;
  const vision = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14");
  const fileset = await vision.FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
  landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task", delegate: "GPU" },
    runningMode: "IMAGE", numFaces: 1, minFaceDetectionConfidence: 0.25, minFacePresenceConfidence: 0.25
  });
  return landmarker;
}

/** Whole picture first, then zoomed crops of its upper part (full-body art has small faces). Returns points or null. */
export async function detectFace(image) {
  if ( !landmarker ) throw new Error("Face model not loaded.");
  const W = image.naturalWidth, H = image.naturalHeight;
  const crops = [
    { x: 0, y: 0, w: W, h: H, how: "auto" },
    { x: 0, y: 0, w: W, h: H * 0.55, how: "auto-crop" },
    { x: 0, y: 0, w: W, h: H * 0.35, how: "auto-crop" },
    ...[0, 0.2, 0.4].map(f => ({ x: W * f, y: 0, w: W * 0.6, h: H * 0.4, how: "auto-crop" })),
    ...[0, 0.25, 0.5].map(f => ({ x: W * f, y: H * 0.05, w: W * 0.5, h: H * 0.3, how: "auto-crop" }))
  ];
  const cv = document.createElement("canvas");
  const ctx = cv.getContext("2d");
  for ( const c of crops ) {
    const scale = Math.min(4, 768 / Math.max(c.w, c.h));
    cv.width = Math.round(c.w * scale); cv.height = Math.round(c.h * scale);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(image, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
    let res;
    try { res = landmarker.detect(cv); }
    catch(err) { throw new Error("The browser blocked reading the picture (open the page through the local server)."); }
    const lm = res?.faceLandmarks?.[0];
    if ( lm ) return { how: c.how, points: pointsFrom(lm.map(p => ({ x: c.x + (p.x * c.w), y: c.y + (p.y * c.h) }))) };
  }
  return null;
}

const avg = (lm, ids) => ({ x: ids.reduce((s, i) => s + lm[i].x, 0) / ids.length, y: ids.reduce((s, i) => s + lm[i].y, 0) / ids.length });
/** Landmarks → the points the overlays need. MediaPipe's "right eye" is the one on the left of the picture. */
function pointsFrom(lm) {
  return {
    eyeL: avg(lm, [33, 133, 159, 145]), eyeR: avg(lm, [362, 263, 386, 374]),
    mouth: avg(lm, [13, 14, 61, 291]),
    box: { minX: Math.min(...lm.map(q => q.x)), maxX: Math.max(...lm.map(q => q.x)), minY: Math.min(...lm.map(q => q.y)), maxY: Math.max(...lm.map(q => q.y)) }
  };
}

/* ---------------- Pixel helpers ---------------- */
const sampler = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
export function skinAt(x, y, source) {
  try {
    sampler.canvas.width = 1; sampler.canvas.height = 1;
    sampler.drawImage(source, x - 2, y - 2, 4, 4, 0, 0, 1, 1);
    const [r, g, b] = sampler.getImageData(0, 0, 1, 1).data;
    return `rgb(${r},${g},${b})`;
  } catch(err) { return "#e8c3a0"; }
}

const alphaReader = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
/** The highest non-transparent pixel straight above the face (hair, hat), at most 1.5 head-heights up. */
function topOfHead(box, headH, source) {
  const x0 = Math.max(0, Math.floor(box.minX)), x1 = Math.min(source.naturalWidth, Math.ceil(box.maxX));
  const yMin = Math.max(0, Math.floor(box.minY - (1.5 * headH))), y1 = Math.floor(box.minY);
  if ( (x1 <= x0) || (y1 <= yMin) ) return box.minY;
  try {
    const w = x1 - x0, h = y1 - yMin;
    alphaReader.canvas.width = w; alphaReader.canvas.height = h;
    alphaReader.clearRect(0, 0, w, h);
    alphaReader.drawImage(source, x0, yMin, w, h, 0, 0, w, h);
    const data = alphaReader.getImageData(0, 0, w, h).data;
    for ( let y = 0; y < h; y++ ) {
      let solid = 0;
      for ( let x = 0; x < w; x++ ) if ( data[((y * w) + x) * 4 + 3] > 40 ) solid++;
      if ( solid > w * 0.04 ) return yMin + y;
    }
  } catch(err) { /* not readable */ }
  return box.minY;
}
export const headTop = (p, source) => topOfHead(p.box, (p.box.maxY - p.box.minY) * 1.15, source);

/** Head to waist, 3:4, kept inside the picture; null = show the full picture (busts stay as they are). */
export function halfBodyCrop(p, W, H, source) {
  if ( !p?.box ) return null;
  const headH = (p.box.maxY - p.box.minY) * 1.15;
  const cx = (p.box.minX + p.box.maxX) / 2;
  const hairTop = topOfHead(p.box, headH, source);
  const top = Math.max(0, Math.min(p.box.minY - (0.35 * headH), hairTop - (0.08 * headH)));
  const bottom = Math.min(H, p.box.maxY + (3.0 * headH));
  const h = bottom - top;
  const w = Math.min(W, h * 0.75);
  const left = Math.min(Math.max(0, cx - (w / 2)), W - w);
  if ( (w * h) > (W * H * 0.6) ) return null;
  return { x: left, y: top, w, h };
}

/* ---------------- Face overlays ---------------- */
const INK = "#2b1a10";
const heart = s => `<path d="M0,${-4*s} C${-2*s},${-10*s} ${-12*s},${-12*s} ${-12*s},${-2*s} C${-12*s},${6*s} ${-4*s},${10*s} 0,${16*s} C${4*s},${10*s} ${12*s},${6*s} ${12*s},${-2*s} C${12*s},${-12*s} ${2*s},${-10*s} 0,${-4*s} Z"
  fill="#e53935" stroke="${INK}" stroke-width="${1.6*s}" stroke-linejoin="round"/><ellipse cx="${-5*s}" cy="${-4*s}" rx="${2.6*s}" ry="${1.6*s}" fill="#fff" opacity=".7"/>`;
function spiral(r, w) {
  let d = "M0,0";
  for ( let t = 0; t <= 6 * Math.PI; t += 0.25 ) { const rr = r * t / (6 * Math.PI); d += ` L${(rr * Math.cos(t)).toFixed(1)},${(rr * Math.sin(t)).toFixed(1)}`; }
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round"/>`;
}
function vein(s) {
  const piece = `M${-22*s},${-38*s} Q0,${-10*s} ${22*s},${-38*s}`;
  return [0, 90, 180, 270].map(a => `<path transform="rotate(${a + 12})" d="${piece}" stroke="#c62828" stroke-width="${10*s}" stroke-linecap="round" fill="none"/>`).join("");
}

/** A soft blurred edge for skin patches, so painted lids melt into the face (one filter per layer). */
const softDefs = (id, d) => `<defs><filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${(0.045 * d).toFixed(2)}"/></filter></defs>`;

/** The emotion's face features for one face, in the picture's own pixel coordinates (SVG markup). */
export function overlayHTML(p, emotion, anim, source) {
  const d0 = Math.hypot(p.eyeR.x - p.eyeL.x, p.eyeR.y - p.eyeL.y);
  return softDefs("patSoftFace", d0) + expressionHTML(p, emotion, anim, source);
}

function expressionHTML(p, emotion, anim, source) {
  const d = Math.hypot(p.eyeR.x - p.eyeL.x, p.eyeR.y - p.eyeL.y);
  const ang = Math.atan2(p.eyeR.y - p.eyeL.y, p.eyeR.x - p.eyeL.x) * 180 / Math.PI;
  const at = (pt, inner, side = 0) => `<g transform="translate(${pt.x},${pt.y}) rotate(${ang})"><g class="feat ${anim}">${inner(side)}</g></g>`;
  const both = inner => at(p.eyeL, inner, -1) + at(p.eyeR, inner, 1);
  const skin = side => { const pt = side < 0 ? p.eyeL : p.eyeR; return skinAt(pt.x + (side * 0.05 * d), pt.y + (0.32 * d), source); };
  switch ( emotion ) {
    case "love": return both(() => heart(d / 48));
    case "anger":
      return both(side => `<path d="M${side*0.36*d},${-0.48*d} L${-side*0.16*d},${-0.24*d}" stroke="${INK}" stroke-width="${0.1*d}" stroke-linecap="round"/>`)
        + `<g transform="translate(${p.eyeR.x},${p.eyeR.y}) rotate(${ang}) translate(${0.62*d},${-0.9*d})"><g class="feat ${anim}">${vein(d / 150)}</g></g>`;
    case "worried": {
      const mid = { x: (p.eyeL.x + p.eyeR.x) / 2, y: (p.eyeL.y + p.eyeR.y) / 2 };
      return both(side => `<path d="M${-side*0.36*d},${-0.48*d} L${side*0.16*d},${-0.24*d}" stroke="${INK}" stroke-width="${0.09*d}" stroke-linecap="round"/>`)
        + `<g transform="translate(${mid.x},${mid.y}) rotate(${ang})"><g class="feat ${anim}"><path d="M${-0.07*d},${-0.5*d} v${0.16*d} M${0.07*d},${-0.5*d} v${0.16*d}" stroke="${INK}" stroke-opacity=".7" stroke-width="${0.035*d}" stroke-linecap="round"/></g></g>`;
    }
    case "confused":                                     // one brow arched high ("huh?"), the other low and flat
      return at(p.eyeL, () => `<path d="M${-0.34*d},${-0.4*d} Q${-0.02*d},${-0.78*d} ${0.3*d},${-0.46*d}" stroke="${INK}" stroke-width="${0.09*d}" stroke-linecap="round" fill="none"/>`)
        + at(p.eyeR, () => `<path d="M${-0.3*d},${-0.3*d} L${0.34*d},${-0.36*d}" stroke="${INK}" stroke-width="${0.09*d}" stroke-linecap="round"/>`);
    case "laugh":                                        // happy closed eyes (^ ^) and a big open laughing mouth
      return both(side => `<ellipse rx="${0.32*d}" ry="${0.21*d}" fill="${skin(side)}" filter="url(#patSoftFace)"/><path d="M${-0.22*d},${0.06*d} Q0,${-0.16*d} ${0.22*d},${0.06*d}" stroke="${INK}" stroke-width="${0.055*d}" stroke-linecap="round" fill="none"/>`)
        + `<g transform="translate(${p.mouth.x},${p.mouth.y}) rotate(${ang})"><g class="feat ${anim}">
          <path d="M${-0.3*d},${-0.1*d} Q0,${-0.16*d} ${0.3*d},${-0.1*d} Q${0.26*d},${0.44*d} 0,${0.46*d} Q${-0.26*d},${0.44*d} ${-0.3*d},${-0.1*d} Z" fill="#4a1e14" stroke="${INK}" stroke-width="${0.04*d}" stroke-linejoin="round"/>
          <path d="M${-0.24*d},${-0.08*d} Q0,${-0.12*d} ${0.24*d},${-0.08*d} L${0.22*d},${0.0*d} Q0,${-0.03*d} ${-0.22*d},${0.0*d} Z" fill="#fff"/>
          <path d="M${-0.15*d},${0.32*d} Q0,${0.2*d} ${0.15*d},${0.32*d} Q0,${0.44*d} ${-0.15*d},${0.32*d} Z" fill="#e57373"/></g></g>`;
    case "tease": {                                     // akanbe: one eye winks, the other lower lid pulled down, tongue out
      const SKIN_L = skin(-1);
      const wink = `<ellipse rx="${0.32*d}" ry="${0.21*d}" fill="${SKIN_L}" filter="url(#patSoftFace)"/><path d="M${-0.22*d},${0.06*d} Q0,${-0.16*d} ${0.22*d},${0.06*d}" stroke="${INK}" stroke-width="${0.055*d}" stroke-linecap="round" fill="none"/>`;
      const lid = `<path d="M${-0.22*d},${0.1*d} Q0,${0.42*d} ${0.22*d},${0.1*d} Q0,${0.2*d} ${-0.22*d},${0.1*d} Z" fill="#e57373" stroke="${INK}" stroke-width="${0.025*d}" stroke-linejoin="round"/>`;
      const tongue = `<g transform="translate(${p.mouth.x},${p.mouth.y}) rotate(${ang})"><g class="feat ${anim}">
        <path d="M${-0.17*d},0 L${0.17*d},0 L${0.17*d},${0.16*d} Q${0.17*d},${0.36*d} 0,${0.36*d} Q${-0.17*d},${0.36*d} ${-0.17*d},${0.16*d} Z" fill="#f06292" stroke="${INK}" stroke-width="${0.03*d}" stroke-linejoin="round"/>
        <path d="M0,${0.05*d} V${0.22*d}" stroke="#c2185b" stroke-width="${0.025*d}" stroke-linecap="round"/></g></g>`;
      return at(p.eyeL, () => wink) + at(p.eyeR, () => lid) + tongue;
    }
    case "happy":                                        // gentle closed eyes (less arched than Laugh) and blush
      return both(side => `<ellipse rx="${0.32*d}" ry="${0.2*d}" fill="${skin(side)}" filter="url(#patSoftFace)"/><path d="M${-0.22*d},${0.03*d} Q0,${-0.08*d} ${0.22*d},${0.03*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>
        <ellipse cx="${side*0.12*d}" cy="${0.42*d}" rx="${0.2*d}" ry="${0.1*d}" fill="#f06292" fill-opacity=".35"/>`);
    case "fear": {                                      // wide frightened eyes, pupils glancing aside; gritted teeth
      const eye = side => `<ellipse rx="${0.27*d}" ry="${0.22*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle cx="${0.08*d}" cy="${0.02*d}" r="${0.055*d}" fill="${INK}"/>
        <path d="M${side*0.34*d},${-0.44*d} Q${side*0.06*d},${-0.48*d} ${-side*0.16*d},${-0.68*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" fill="none"/>`;
      const teeth = `<g transform="translate(${p.mouth.x},${p.mouth.y}) rotate(${ang})"><g class="feat ${anim}">
        <rect x="${-0.26*d}" y="${-0.09*d}" width="${0.52*d}" height="${0.2*d}" rx="${0.05*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/>
        <path d="M${-0.13*d},${-0.09*d} v${0.2*d} M0,${-0.09*d} v${0.2*d} M${0.13*d},${-0.09*d} v${0.2*d} M${-0.26*d},${0.01*d} h${0.52*d}" stroke="${INK}" stroke-width="${0.022*d}"/></g></g>`;
      return both(eye) + teeth;
    }
    case "surprise": {                                  // wide round eyes, raised brows, an "O" mouth
      const eye = () => `<circle r="${0.25*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle r="${0.09*d}" fill="${INK}"/><circle cx="${-0.03*d}" cy="${-0.03*d}" r="${0.025*d}" fill="#fff"/>
        <path d="M${-0.26*d},${-0.5*d} Q0,${-0.72*d} ${0.26*d},${-0.5*d}" stroke="${INK}" stroke-width="${0.07*d}" stroke-linecap="round" fill="none"/>`;
      const oMouth = `<g transform="translate(${p.mouth.x},${p.mouth.y}) rotate(${ang})"><g class="feat ${anim}">
        <ellipse rx="${0.22*d}" ry="${0.3*d}" fill="#4a1e14" stroke="${INK}" stroke-width="${0.04*d}"/><ellipse cy="${0.14*d}" rx="${0.12*d}" ry="${0.1*d}" fill="#e57373"/></g></g>`;
      return both(eye) + oMouth;
    }
    case "smug":                                         // half-lidded eyes and one slightly raised brow
      return both(side => `<circle cx="${side*0.03*d}" cy="${0.03*d}" r="${0.12*d}" fill="${INK}"/><circle cx="${side*0.03*d - 0.04*d}" cy="${0.06*d}" r="${0.025*d}" fill="#fff" opacity=".8"/>
          <path d="M${-0.32*d},${-0.02*d} A${0.32*d},${0.22*d} 0 0 1 ${0.32*d},${-0.02*d} Z" fill="${skin(side)}" filter="url(#patSoftFace)"/>
          <path d="M${-0.26*d},${-0.02*d} Q0,${0.03*d} ${0.26*d},${-0.02*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>`)
        + at(p.eyeR, () => `<path d="M${-0.28*d},${-0.42*d} Q0,${-0.6*d} ${0.3*d},${-0.44*d}" stroke="${INK}" stroke-width="${0.07*d}" stroke-linecap="round" fill="none"/>`);
    case "dizzy": return both(() => `<ellipse rx="${0.27*d}" ry="${0.21*d}" fill="#fff" stroke="${INK}" stroke-width="${0.03*d}"/>${spiral(0.2*d, 0.035*d)}`);
    case "sad": {
      const len = 0.8 * d;
      return [p.eyeL, p.eyeR].map(pt => `<g transform="translate(${pt.x},${pt.y}) rotate(${ang})"><path class="tear ${anim}" style="--len:${len}" stroke-dasharray="${len}"
        d="M0,${0.12*d} C${0.04*d},${0.4*d} ${-0.03*d},${0.6*d} 0,${0.9*d}" stroke="#81d4fa" stroke-opacity=".9" stroke-width="${0.09*d}" stroke-linecap="round" fill="none"/></g>`).join("");
    }
    case "shock": return both(() => `<ellipse rx="${0.26*d}" ry="${0.21*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle r="${0.03*d}" fill="${INK}"/>`)
        + `<g transform="translate(${p.mouth.x},${p.mouth.y}) rotate(${ang})"><g class="feat ${anim}">
        <path d="M${-0.22*d},${-0.08*d} Q0,${-0.15*d} ${0.22*d},${-0.08*d} L${0.17*d},${0.46*d} Q0,${0.56*d} ${-0.17*d},${0.46*d} Z" fill="#4a1e14" stroke="${INK}" stroke-width="${0.04*d}" stroke-linejoin="round"/>
        <path d="M${-0.11*d},${0.36*d} Q0,${0.28*d} ${0.11*d},${0.36*d} L${0.1*d},${0.44*d} Q0,${0.5*d} ${-0.1*d},${0.44*d} Z" fill="#e57373"/></g></g>`;
    case "sleep": return both(side => `<ellipse rx="${0.32*d}" ry="${0.2*d}" fill="${skin(side)}" filter="url(#patSoftFace)"/><path d="M${-0.22*d},0 Q0,${0.13*d} ${0.22*d},0" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>`);
    case "tired": return both(side => `<path d="M${-0.32*d},${0.04*d} A${0.32*d},${0.23*d} 0 0 1 ${0.32*d},${0.04*d} Z" fill="${skin(side)}" filter="url(#patSoftFace)"/>
        <path d="M${-0.27*d},${0.02*d} H${0.27*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round"/>
        <path d="M${-0.2*d},${0.2*d} Q0,${0.3*d} ${0.2*d},${0.2*d}" stroke="#6a4c93" stroke-opacity=".55" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>`);
    case "sweat": return `<g transform="translate(${p.eyeR.x},${p.eyeR.y}) rotate(${ang}) translate(${0.62*d},${-0.5*d}) scale(${d/120})"><g class="feat ${anim}">
        <path d="M0,-22 C8,-8 16,2 16,10 A16,16 0 0 1 -16,10 C-16,2 -8,-8 0,-22 Z" fill="#4fc3f7" stroke="#0277bd" stroke-width="4"/><ellipse cx="-6" cy="6" rx="4" ry="7" fill="#fff" opacity=".6"/></g></g>`;
    default: return "";
  }
}

/* ---------------- Idle life: blinking and mouth flap ---------------- */
// Emotions whose overlay replaces the eyes or the mouth: no blink / no flap while they show.
export const EYE_EMOTIONS = ["love", "dizzy", "shock", "sleep", "tired", "laugh", "happy", "tease", "fear", "surprise", "smug"];
export const MOUTH_EMOTIONS = ["surprise", "shock", "fear", "tease", "laugh"];

/** Blinking eyes and/or a talking mouth for one face (SVG markup, picture pixel coordinates). */
export function idleHTML(p, { blink = false, talk = false } = {}, source) {
  const d = Math.hypot(p.eyeR.x - p.eyeL.x, p.eyeR.y - p.eyeL.y);
  const ang = Math.atan2(p.eyeR.y - p.eyeL.y, p.eyeR.x - p.eyeL.x) * 180 / Math.PI;
  let html = softDefs("patSoftIdle", d);
  if ( blink ) {
    // One lid per eye in the face's own skin colour, closed for a moment every few seconds.
    const delay = -(Math.abs((p.eyeL.x * 13) + (p.eyeL.y * 7)) % 3000);   // each face blinks on its own beat
    html += `<g class="blink" style="animation-delay:${delay}ms">` + [[p.eyeL, -1], [p.eyeR, 1]].map(([pt, side]) => {
      const skin = skinAt(pt.x + (side * 0.05 * d), pt.y + (0.32 * d), source);
      return `<g transform="translate(${pt.x},${pt.y}) rotate(${ang})"><ellipse rx="${0.32*d}" ry="${0.2*d}" fill="${skin}" filter="url(#patSoftIdle)"/>
        <path d="M${-0.22*d},0 Q0,${0.12*d} ${0.22*d},0" stroke="${INK}" stroke-width="${0.045*d}" stroke-linecap="round" fill="none"/></g>`;
    }).join("") + `</g>`;
  }
  if ( talk ) {
    html += `<g transform="translate(${p.mouth.x},${p.mouth.y - (0.04 * d)}) rotate(${ang})"><g class="flap">
      <ellipse cy="${0.14*d}" rx="${0.22*d}" ry="${0.16*d}" fill="#4a1e14" stroke="${INK}" stroke-width="${0.035*d}"/>
      <ellipse cy="${0.23*d}" rx="${0.12*d}" ry="${0.055*d}" fill="#e57373"/></g></g>`;
  }
  return html;
}

/** CSS the overlays rely on (pop-in, tear run). */
export const OVERLAY_CSS = `
  @keyframes facePopIn { 0% { transform: scale(.2); opacity: 0 } 45% { transform: scale(1.2); opacity: 1 } 100% { transform: scale(1); opacity: 1 } }
  @keyframes faceTearRun { from { stroke-dashoffset: var(--len) } to { stroke-dashoffset: 0 } }
  .feat { transform-box: fill-box; transform-origin: center; }
  .feat.animate { animation: facePopIn .6s ease-out 3; }
  .tear.animate { animation: faceTearRun .7s ease-in 3; }
  /* Idle blink: closed for a moment about every 4 seconds. */
  @keyframes faceBlink { 0%, 93% { opacity: 0 } 94.5%, 97% { opacity: 1 } 98.5%, 100% { opacity: 0 } }
  .blink { opacity: 0; animation: faceBlink 4.2s linear infinite; }
  /* Mouth flap: the jaw drops from the top, in an uneven rhythm like speech. */
  @keyframes faceFlap { 0% { transform: scaleY(.12) } 12% { transform: scaleY(.85) } 22% { transform: scaleY(.3) } 34% { transform: scaleY(1) }
    46% { transform: scaleY(.2) } 58% { transform: scaleY(.7) } 66% { transform: scaleY(.15) } 80% { transform: scaleY(.9) } 100% { transform: scaleY(.12) } }
  .flap { transform-box: fill-box; transform-origin: 50% 0; animation: faceFlap 1.1s ease-in-out infinite; }`;
