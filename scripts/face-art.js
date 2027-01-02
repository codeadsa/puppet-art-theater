// The face features' artwork (PAT-47, 49): the approved prototype drawings (docs/face-lib.js; the prototype pages stay with the author),
// split into parts (an eye, a brow, a mouth, a tear…) so each can pop, blink or flap on its own.
// A part is drawn in its own local frame (rotated with the face by the sprite), in the picture's
// pixel units, and turned into a small PIXI texture.

import { CRINGE as CR, CRINGE_BROWN, CRINGE_LINES } from "./face-cringe-art.js";

const INK = "#2b1a10";

/** Emotions whose face expression replaces the eyes (no blinking) or the mouth (no mouth flap) (PAT-49). */
export const EYE_EMOTIONS = ["idea", "cringe", "annoyed", "disgust", "sigh", "woozy", "sick", "puke", "unamused", "monocle", "thinking", "confused", "emotional", "sidesplitting", "beaming", "admire", "starstruck", "rage", "love", "dizzy", "shock", "sleep", "tired", "laugh", "happy", "tease", "fear", "surprise", "smug", "naughty"];
/** Emotions that draw their own mouth (it hides while the puppet talks, so the talking mouth shows: PAT-49a). */
export const MOUTH_EMOTIONS = ["idea", "cringe", "mad", "annoyed", "disgust", "sigh", "woozy", "unwell", "sick", "puke", "unamused", "sidesplitting", "beaming", "starstruck", "anger", "rage", "surprise", "shock", "fear", "tease", "laugh", "naughty"];

/** Eye distance (the unit every feature is sized by) and the face's tilt in radians. */
export const eyeDist = f => Math.hypot(f.eyeR.x - f.eyeL.x, f.eyeR.y - f.eyeL.y);
export const faceAngle = f => Math.atan2(f.eyeR.y - f.eyeL.y, f.eyeR.x - f.eyeL.x);

/**
 * PAT-46d: the eyes really there, as [point, side (-1 picture left, 1 right), lid skin colour]: both; only the left or
 * only the right (a profile: the other one's point is just where it would be); or a cyclops's single eye (as the left).
 */
export function eyeSides(f) {
  const m = f.eyes ?? "both";
  if ( m === "one" ) return [[f.eyeOne ?? f.eyeL, -1, f.skinL]];
  return [[f.eyeL, -1, f.skinL], [f.eyeR, 1, f.skinR]].filter(([, side]) => (m === "both") || ((m === "left") === (side < 0)));
}
/** PAT-46d: which way a profile looks: 1 (picture right: the left eye is the one seen), -1 (left), or 0 (not a profile). */
export const facingOf = f => ({ left: 1, right: -1 })[f.eyes] ?? 0;
/** PAT-46d: on a profile, a mouth drawing is squeezed to 60% of its width and nudged a little toward where the face looks. */
function profileMouth(p, f, d, ang) {
  const facing = facingOf(f);
  if ( !facing ) return p;
  const at = shifted(p, ang, facing * 0.05 * d, 0);
  return Object.assign(p, { x: at.x, y: at.y, sx: 0.6 });
}

/** A point moved by (ox, oy) in the face's tilted frame. */
function shifted(pt, ang, ox, oy) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return { x: pt.x + (ox * c) - (oy * s), y: pt.y + (ox * s) + (oy * c) };
}

/* ---------------- Drawing helpers (from the prototype) ---------------- */

const heart = s => `<path d="M0,${-4*s} C${-2*s},${-10*s} ${-12*s},${-12*s} ${-12*s},${-2*s} C${-12*s},${6*s} ${-4*s},${10*s} 0,${16*s} C${4*s},${10*s} ${12*s},${6*s} ${12*s},${-2*s} C${12*s},${-12*s} ${2*s},${-10*s} 0,${-4*s} Z"
  fill="#e53935" stroke="${INK}" stroke-width="${1.6*s}" stroke-linejoin="round"/><ellipse cx="${-5*s}" cy="${-4*s}" rx="${2.6*s}" ry="${1.6*s}" fill="#fff" opacity=".7"/>`;

function spiral(r, w) {
  let d = "M0,0";
  for ( let t = 0; t <= 6 * Math.PI; t += 0.25 ) {
    const rr = r * t / (6 * Math.PI);
    d += ` L${(rr * Math.cos(t)).toFixed(1)},${(rr * Math.sin(t)).toFixed(1)}`;
  }
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round"/>`;
}

/** Beaming's big closed-teeth grin (also Naughty's), at eye distance d. */
function beamGrin(d) {
  const w = 0.5, h = 0.34;                               // big on purpose: small mouths don't cover the art's own
  const g = `M${-w*d},${-0.08*d} Q0,${0.03*d} ${w*d},${-0.08*d} Q${w*0.8*d},${h*d} 0,${(h+0.06)*d} Q${-w*0.8*d},${h*d} ${-w*d},${-0.08*d} Z`;
  const teeth = Array.from({ length: 5 }, (_, k) => { const x = (-0.42 + ((0.84 * (k + 1)) / 6)) * d; return `<path d="M${x},${-0.3*d} V${0.7*d}" stroke="${INK}" stroke-opacity=".55" stroke-width="${0.022*d}"/>`; }).join("");
  return `<clipPath id="g"><path d="${g}"/></clipPath><path d="${g}" fill="#fff"/>
    <g clip-path="url(#g)">${teeth}<path d="M${-w*0.94*d},${0.03*d} Q0,${0.22*d} ${w*0.94*d},${0.03*d}" stroke="${INK}" stroke-width="${0.035*d}" fill="none"/></g>
    <path d="${g}" fill="none" stroke="${INK}" stroke-width="${0.055*d}" stroke-linejoin="round"/>`;
}

/** A little devil horn (Naughty), base at the bottom, curving up and outward (side -1 = left, 1 = right), at eye distance d. */
function horn(side, d) {
  return `<g transform="scale(${side},1)"><path d="M${-0.09*d},${0.2*d} C${-0.04*d},0 ${0.06*d},${-0.18*d} ${0.16*d},${-0.32*d} C${0.12*d},${-0.12*d} ${0.12*d},${0.04*d} ${0.09*d},${0.2*d} Z"
    fill="#e53935" stroke="#7f0000" stroke-width="${0.03*d}" stroke-linejoin="round"/>
    <path d="M${-0.02*d},${0.08*d} C0,${-0.04*d} ${0.05*d},${-0.14*d} ${0.11*d},${-0.24*d}" stroke="#fff" stroke-opacity=".5" stroke-width="${0.02*d}" stroke-linecap="round" fill="none"/></g>`;
}

function vein(s) {
  const piece = `M${-22*s},${-38*s} Q0,${-10*s} ${22*s},${-38*s}`;
  return [0, 90, 180, 270].map(a => `<path transform="rotate(${a + 12})" d="${piece}" stroke="#c62828" stroke-width="${10*s}" stroke-linecap="round" fill="none"/>`).join("");
}

/* ---------------- Parts ---------------- */

/**
 * The emotion's face expression as parts.
 * @param {object} f        the face (see face-data.js): eyeL, eyeR, mouth, skinL, skinR…
 * @param {string} emotion
 * @returns {{kind:string, x:number, y:number, ang:number, r:number, svg:string}[]}
 *   kind "feat" pops in; "tear" runs down from its top. x, y: the part's anchor in picture pixels.
 *   mouth: drawn at the mouth (the mouth itself and anything with it: puke, thermometer, puffed cheeks), so it
 *   hides while the puppet talks (PAT-49a).
 *   pin (PAT-47b): what happens to the part once the emotion settles into its pinned (held) pose:
 *     "stay" (the default: the expression itself, Monocle's monocle…) · "go" (a prop drawn only while the emotion
 *     plays; the held icon by the head takes over) · "settle" (the case draws a resting version when `held`).
 */
export function expressionParts(f, emotion, { held = false } = {}) {
  const d = eyeDist(f);
  const ang = faceAngle(f);
  const parts = [];
  // PAT-46d: an item on an eye that isn't there is left out; a cyclops's left-eye items go on its one eye, its right-eye
  // items are left out. Items drawn on one side only (the vein, the monocle, Sad's tear, Sweat's drop) go on the right
  // eye, or on the one that's there (E1), their offsets mirrored (one).
  const mode = f.eyes ?? "both";
  const onEye = pt => (pt === f.eyeL) ? ((mode === "right") ? null : (mode === "one") ? (f.eyeOne ?? pt) : pt)
    : (pt === f.eyeR) ? (((mode === "left") || (mode === "one")) ? null : pt) : pt;
  const one = (mode === "left") ? -1 : 1;
  const E1 = (mode === "one") ? (f.eyeOne ?? f.eyeL) : (one < 0 ? f.eyeL : f.eyeR);
  const add = (pt0, svg, r, kind = "feat") => {
    const pt = onEye(pt0);
    if ( pt ) parts.push({ kind, x: pt.x, y: pt.y, ang, r, svg, mouth: pt0 === f.mouth });
  };
  const eye = (side, svg) => add(side < 0 ? f.eyeL : f.eyeR, svg, 0.85 * d);
  const both = fn => { eye(-1, fn(-1)); eye(1, fn(1)); };
  const mouth = svg => add(f.mouth, svg, 0.62 * d);
  const skin = side => (side < 0 ? f.skinL : f.skinR) || "#e8c3a0";
  const lid = (side, ry = 0.2) => `<ellipse rx="${0.32*d}" ry="${ry*d}" fill="${skin(side)}" filter="url(#s)"/>`;
  const happyArc = `<path d="M${-0.22*d},${0.06*d} Q0,${-0.16*d} ${0.22*d},${0.06*d}" stroke="${INK}" stroke-width="${0.055*d}" stroke-linecap="round" fill="none"/>`;

  switch ( emotion ) {
    case "love":
      both(() => heart(d / 48));
      break;
    case "mad":                                          // brows \ / , a downturned scowl and a vein mark
      both(side => `<path d="M${side*0.36*d},${-0.48*d} L${-side*0.16*d},${-0.24*d}" stroke="${INK}" stroke-width="${0.1*d}" stroke-linecap="round"/>`);
      mouth(`<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.04*d}" rx="${0.52*d}" ry="${0.3*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <path d="M${-0.33*d},${0.17*d} C${-0.31*d},${0.03*d} ${-0.14*d},${-0.04*d} 0,${-0.04*d} C${0.14*d},${-0.04*d} ${0.31*d},${0.03*d} ${0.33*d},${0.17*d} L${0.27*d},${0.15*d} C${0.23*d},${0.08*d} ${0.11*d},${0.05*d} 0,${0.05*d} C${-0.11*d},${0.05*d} ${-0.23*d},${0.08*d} ${-0.27*d},${0.15*d} Z" fill="${INK}" stroke="${INK}" stroke-width="${0.03*d}" stroke-linejoin="round"/>`);
      add(shifted(E1, ang, one * 0.62 * d, -0.9 * d), vein(d / 150), 0.45 * d);
      break;
    case "anger":                                        // heavier, lower brows, a clenched frown with teeth, the same vein (steam: steamParts)
      both(side => `<path d="M${side*0.4*d},${-0.52*d} L${-side*0.14*d},${-0.2*d}" stroke="${INK}" stroke-width="${0.14*d}" stroke-linecap="round"/>`);
      mouth(`<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.1*d}" rx="${0.46*d}" ry="${0.28*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <path d="M${-0.36*d},${0.08*d} Q0,${-0.16*d} ${0.36*d},${0.08*d} L${0.31*d},${0.24*d} Q0,${0.02*d} ${-0.31*d},${0.24*d} Z" fill="#fff" stroke="${INK}" stroke-width="${0.045*d}" stroke-linejoin="round"/>
        <path d="M${-0.33*d},${0.16*d} Q0,${-0.07*d} ${0.33*d},${0.16*d} M${-0.17*d},${0.0*d} v${0.17*d} M${-0.055*d},${-0.045*d} v${0.17*d} M${0.055*d},${-0.045*d} v${0.17*d} M${0.17*d},${0.0*d} v${0.17*d}" stroke="${INK}" stroke-width="${0.03*d}" fill="none"/>`);
      add(shifted(E1, ang, one * 0.62 * d, -0.9 * d), vein(d / 150), 0.45 * d);
      break;
    case "rage": {                                       // glaring narrowed eyes, brows slammed down, a shouting mouth, the same vein
      both(side => `<ellipse rx="${0.27*d}" ry="${0.17*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle cx="${-side*0.03*d}" cy="${0.03*d}" r="${0.035*d}" fill="${INK}"/>
        <path d="M${side*0.36*d},${-0.32*d} L${-side*0.36*d},${-0.32*d} L${-side*0.36*d},${0.05*d} L${side*0.36*d},${-0.12*d} Z" fill="${skin(side)}"/>
        <path d="M${side*0.42*d},${-0.28*d} L${-side*0.22*d},${-0.02*d}" stroke="${INK}" stroke-width="${0.15*d}" stroke-linecap="round"/>`);
      mouth(`<path d="M${-0.34*d},${-0.12*d} Q0,${-0.2*d} ${0.34*d},${-0.12*d} L${0.26*d},${0.4*d} Q0,${0.48*d} ${-0.26*d},${0.4*d} Z" fill="#4a1e14" stroke="${INK}" stroke-width="${0.04*d}" stroke-linejoin="round"/>
        <path d="M${-0.3*d},${-0.11*d} Q0,${-0.18*d} ${0.3*d},${-0.11*d} L${0.29*d},${-0.02*d} Q0,${-0.08*d} ${-0.29*d},${-0.02*d} Z" fill="#fff"/>
        <path d="M${-0.25*d},${0.37*d} Q0,${0.43*d} ${0.25*d},${0.37*d} L${0.26*d},${0.29*d} Q0,${0.35*d} ${-0.26*d},${0.29*d} Z" fill="#fff"/>
        <path d="M${-0.12*d},${0.28*d} Q0,${0.16*d} ${0.12*d},${0.28*d} Z" fill="#e57373"/>`);
      add(shifted(E1, ang, one * 0.62 * d, -0.9 * d), vein(d / 150), 0.45 * d);
      break;
    }
    case "worried": {                                    // brows / \ and furrow lines
      both(side => `<path d="M${-side*0.36*d},${-0.48*d} L${side*0.16*d},${-0.24*d}" stroke="${INK}" stroke-width="${0.09*d}" stroke-linecap="round"/>`);
      const mid = { x: (f.eyeL.x + f.eyeR.x) / 2, y: (f.eyeL.y + f.eyeR.y) / 2 };
      add(mid, `<path d="M${-0.07*d},${-0.5*d} v${0.16*d} M${0.07*d},${-0.5*d} v${0.16*d}" stroke="${INK}" stroke-opacity=".7" stroke-width="${0.035*d}" stroke-linecap="round"/>`, 0.6 * d);
      break;
    }
    case "monocle": {                                    // (one visible eye: it gets the wide eye and the monocle, PAT-46d)                                    // 🧐: one eye squinting under a lowered brow; the other wide under a raised brow, a monocle raised to it
      if ( (mode === "both") || (mode === "right") ) eye(-1, `<ellipse rx="${0.34*d}" ry="${0.26*d}" fill="${skin(-1)}" filter="url(#s)"/>
        <path d="M${-0.24*d},${0.02*d} Q0,${-0.06*d} ${0.24*d},${0.02*d}" stroke="${INK}" stroke-width="${0.06*d}" stroke-linecap="round" fill="none"/>
        <path d="M${-0.14*d},${0.0*d} a${0.1*d},${0.08*d} 0 0 0 ${0.2*d},0 Z" fill="${INK}"/>
        <path d="M${-0.34*d},${-0.28*d} Q0,${-0.3*d} ${0.32*d},${-0.2*d}" stroke="${INK}" stroke-width="${0.085*d}" stroke-linecap="round" fill="none"/>`);
      add(E1, `<ellipse rx="${0.36*d}" ry="${0.32*d}" fill="${skin(1)}" filter="url(#s)"/>
        <circle r="${0.24*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle cx="${-0.02*d}" cy="${0.02*d}" r="${0.11*d}" fill="${INK}"/>
        <circle cx="${-0.06*d}" cy="${-0.03*d}" r="${0.035*d}" fill="#fff"/>
        <path d="M${-0.32*d},${-0.52*d} Q0,${-0.82*d} ${0.34*d},${-0.56*d}" stroke="${INK}" stroke-width="${0.085*d}" stroke-linecap="round" fill="none"/>`);
      const rest = { ex: E1.x, ey: E1.y, ang, d };
      const at = raiseAt(rest, 1);
      const hang = chainAt({ ...rest, ang0: ang }, 1);
      parts.push({ kind: "raiseChain", x: hang.x, y: hang.y, ...rest, ang0: ang, r: 1.25 * d, svg: monocleChain(d) });
      parts.push({ kind: "raise", x: at.x, y: at.y, ...rest, ang0: ang, r: 0.45 * d, svg: monocleSvg(d) });
      break;
    }
    case "woozy": {                                      // 🥴: both eyes half closed, one bigger than the other, the irises different sizes; a squiggly mouth
      both(side => {
        const big = side > 0, k = big ? 1.2 : 0.85, ir = big ? 0.12 : 0.075;
        return `<ellipse rx="${0.38*d}" ry="${0.32*d}" fill="${skin(side)}" filter="url(#s)"/>
          <clipPath id="w"><ellipse rx="${0.25*k*d}" ry="${0.2*k*d}"/></clipPath>
          <ellipse rx="${0.25*k*d}" ry="${0.2*k*d}" fill="#fff"/>
          <g clip-path="url(#w)"><circle cx="${(big ? -0.04 : 0.05)*d}" cy="${0.06*k*d}" r="${ir*d}" fill="#4e342e"/><circle cx="${(big ? -0.04 : 0.05)*d}" cy="${0.06*k*d}" r="${ir*0.55*d}" fill="${INK}"/>
            <rect x="${-0.4*d}" y="${-0.4*d}" width="${0.8*d}" height="${0.4*d}" fill="${skin(side)}"/></g>
          <path d="M${-0.26*k*d},0 Q0,${0.02*d} ${0.26*k*d},0" stroke="${INK}" stroke-width="${0.06*d}" stroke-linecap="round" fill="none"/>
          <ellipse cy="${-0.5*d}" rx="${0.42*d}" ry="${0.18*d}" fill="${skin(side)}" filter="url(#s)"/>
          ${big
            ? `<path d="M${-0.3*d},${-0.44*d} Q${0.02*d},${-0.8*d} ${0.34*d},${-0.5*d}" stroke="${INK}" stroke-width="${0.07*d}" stroke-linecap="round" fill="none"/>`
            : `<path d="M${-0.2*d},${-0.46*d} Q0,${-0.32*d} ${0.2*d},${-0.44*d}" stroke="${INK}" stroke-width="${0.07*d}" stroke-linecap="round" fill="none"/>`}`;   // the small eye's brow: shorter, curving down
      });
      mouth(`<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.04*d}" rx="${0.6*d}" ry="${0.32*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <path d="M${-0.44*d},${0.04*d} q${0.11*d},${-0.14*d} ${0.22*d},0 t${0.22*d},0 t${0.22*d},0 t${0.22*d},0" stroke="${INK}" stroke-width="${0.065*d}" stroke-linecap="round" fill="none"/>`);
      break;
    }
    case "unwell":                                       // sad arched brows and a thermometer sticking out of the mouth
    case "sick":                                         // wide eyes and sad brows; puffed cheeks holding it in ")—(", shadows under them (light green tint)
    case "puke": {                                       // eyes squeezed shut (> <) under sad down-arc brows; a thick stream of puke into a splash pool (light green tint)
      const browPatch = side => `<ellipse cy="${-0.42*d}" rx="${0.42*d}" ry="${0.16*d}" fill="${skin(side)}" filter="url(#s)"/>`;
      const sadBrow = side => `<path d="M${side*0.36*d},${-0.3*d} Q${side*0.08*d},${-0.38*d} ${-side*0.2*d},${-0.58*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" fill="none"/>`;
      const eyePatch = side => `<ellipse rx="${0.36*d}" ry="${0.3*d}" fill="${skin(side)}" filter="url(#s)"/>`;
      const blot = (rx, ry) => `<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.04*d}" rx="${rx*d}" ry="${ry*d}" fill="${skin(-1)}" filter="url(#m)"/>`;
      if ( emotion === "unwell" ) {
        both(side => browPatch(side) + sadBrow(side));
        const ticks = [0.3, 0.42, 0.54, 0.66].map(x => `<path d="M${x*d},${-0.06*d} v${0.04*d}" stroke="${INK}" stroke-width="${0.015*d}"/>`).join("");
        add(f.mouth, blot(0.42, 0.24) + `<path d="M${-0.2*d},${0.04*d} Q0,${-0.02*d} ${0.2*d},${0.04*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>
          <g transform="translate(${0.21*d},${0.03*d}) rotate(28)">
            <rect x="0" y="${-0.06*d}" width="${0.95*d}" height="${0.12*d}" rx="${0.06*d}" fill="#eceff1" stroke="${INK}" stroke-width="${0.03*d}"/>
            <rect x="${0.2*d}" y="${-0.025*d}" width="${0.55*d}" height="${0.05*d}" rx="${0.025*d}" fill="#e53935"/>
            <circle cx="${0.08*d}" r="${0.08*d}" fill="#e53935" stroke="${INK}" stroke-width="${0.03*d}"/>${ticks}</g>`, 1.25 * d);
      } else if ( emotion === "sick" ) {
        both(side => eyePatch(side) + `<circle r="${0.22*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle r="${0.08*d}" fill="${INK}"/><circle cx="${-0.03*d}" cy="${-0.03*d}" r="${0.025*d}" fill="#fff"/>` + browPatch(side) + sadBrow(side));
        const cheeks = [-1, 1].map(sd => `<path d="M${sd*0.12*d},${0.16*d} Q${sd*0.36*d},${0.34*d} ${sd*0.6*d},${0.1*d}" stroke="#5d3a2a" stroke-opacity=".5" stroke-width="${0.12*d}" stroke-linecap="round" fill="none" filter="url(#s)"/>
          <ellipse cx="${sd*0.42*d}" cy="${-0.04*d}" rx="${0.15*d}" ry="${0.09*d}" fill="#f06292" fill-opacity=".22"/>
          <path d="M${sd*0.23*d},${-0.13*d} Q${sd*0.14*d},0 ${sd*0.23*d},${0.13*d}" stroke="${INK}" stroke-width="${0.045*d}" stroke-linecap="round" fill="none"/>`).join("");
        add(f.mouth, blot(0.62, 0.36) + cheeks + `<path d="M${-0.13*d},0 H${0.13*d}" stroke="${INK}" stroke-width="${0.055*d}" stroke-linecap="round"/>`, 0.8 * d);
      } else {
        // Eyes squeezed shut (> <) under sad brows arched downward (dipping in the middle, the inner end a little higher)
        both(side => eyePatch(side) + browPatch(side) + `<path d="M${side*0.24*d},${-0.16*d} L${-side*0.2*d},0 L${side*0.24*d},${0.16*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <path d="M${side*0.4*d},${-0.44*d} Q${side*0.06*d},${-0.22*d} ${-side*0.26*d},${-0.5*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" fill="none"/>`);
        // The mouth wide open behind the stream
        add(f.mouth, blot(0.52, 0.32) + `<ellipse cy="${0.02*d}" rx="${0.4*d}" ry="${0.18*d}" fill="#3a1a10" stroke="${INK}" stroke-width="${0.045*d}"/>`, 0.62 * d);
        // The stream: a part of its own, anchored at the mouth, so it can gush out (grow downward) while the emotion plays.
        // A thick column straight down into a bumpy splash pool, one smooth outline round it all (everything stroked
        // thick underneath, then filled on top), darker drip folds and light streaks, shine on the bumps, tan chunks,
        // and drops flying off the sides.
        const D = v => (v * d).toFixed(2);
        const OUT = "#2e6b1f", FILL = "#86d42b", LIGHT = "#b8f05a", FOLD = "#5aa81e";
        const column = `M${D(-0.31)},0 L${D(0.31)},0 C${D(0.33)},${D(0.35)} ${D(0.37)},${D(0.65)} ${D(0.42)},${D(1)} L${D(-0.42)},${D(1)} C${D(-0.37)},${D(0.65)} ${D(-0.33)},${D(0.35)} ${D(-0.31)},0 Z`;
        const blobs = [[-0.78, 1.13, 0.2], [-0.48, 1.22, 0.25], [-0.14, 1.28, 0.27], [0.2, 1.27, 0.27], [0.52, 1.2, 0.25], [0.8, 1.1, 0.18],
          [0, 1.04, 0.3], [-0.36, 1.02, 0.2], [0.36, 1, 0.2], [-1, 1.08, 0.1], [0.98, 1.04, 0.09]];
        const circ = (x, y, r, extra) => `<circle cx="${D(x)}" cy="${D(y)}" r="${D(r)}" ${extra}/>`;
        const shapes = extra => `<path d="${column}" ${extra}/>` + blobs.map(([x, y, r]) => circ(x, y, r, extra)).join("");
        const folds = [[-0.17, 0.08, 0.72], [0.02, 0.12, 0.86], [0.2, 0.06, 0.66]].map(([x, y0, y1]) =>
          `<path d="M${D(x)},${D(y0)} C${D(x + 0.04)},${D((y0 + y1) / 2)} ${D(x - 0.04)},${D((y0 + y1) / 2 + 0.1)} ${D(x)},${D(y1)}" stroke="${FOLD}" stroke-width="${D(0.035)}" stroke-linecap="round" fill="none"/>`).join("");
        const streaks = [[-0.08, 0.1, 0.62, 0.05], [0.11, 0.18, 0.75, 0.04]].map(([x, y0, y1, w]) =>
          `<path d="M${D(x - w)},${D(y0)} Q${D(x)},${D(y0 - 0.04)} ${D(x + w)},${D(y0)} L${D(x + w * 0.6)},${D(y1)} Q${D(x)},${D(y1 + 0.07)} ${D(x - w * 0.6)},${D(y1)} Z" fill="${LIGHT}" opacity=".85"/>`).join("");
        const shine = [[-0.5, 1.1, 0.1, 0.05], [-0.12, 1.12, 0.12, 0.05], [0.24, 1.13, 0.11, 0.05], [0.58, 1.07, 0.09, 0.04], [-0.8, 1.02, 0.07, 0.035]].map(([x, y, rx, ry]) =>
          `<ellipse cx="${D(x)}" cy="${D(y)}" rx="${D(rx)}" ry="${D(ry)}" fill="${LIGHT}" opacity=".9"/>`).join("");
        const chunks = [[-0.12, 0.32, 0.055, 20], [0.15, 0.55, 0.05, -30], [-0.2, 0.82, 0.06, 50], [0.05, 1.18, 0.065, 10], [-0.55, 1.25, 0.055, -20], [0.45, 1.22, 0.06, 35], [0.75, 1.08, 0.045, 0], [-0.32, 1.08, 0.05, 70]]
          .map(([x, y, r, a]) => `<ellipse cx="${D(x)}" cy="${D(y)}" rx="${D(r)}" ry="${D(r * 0.75)}" transform="rotate(${a} ${D(x)} ${D(y)})" fill="#c9a86a" stroke="#6d4c2e" stroke-width="${D(0.018)}"/>`).join("");
        const drops = [[-1.2, 0.92, 0.07], [1.18, 0.86, 0.06], [-1.32, 1.2, 0.045], [1.3, 1.16, 0.05]].map(([x, y, r]) =>
          circ(x, y, r, `fill="${FILL}" stroke="${OUT}" stroke-width="${D(0.03)}"`) + circ(x - (r * 0.3), y - (r * 0.3), r * 0.35, `fill="${LIGHT}"`)).join("");
        add(f.mouth, shapes(`fill="${OUT}" stroke="${OUT}" stroke-width="${D(0.07)}" stroke-linejoin="round"`) + shapes(`fill="${FILL}"`)
          + streaks + folds + shine + chunks + drops, 1.6 * d, "gush");
      }
      break;
    }
    case "thinking":                                     // pondering: eyes looking up and to the right, brows raised in smooth arches
      both(side => `<ellipse rx="${0.34*d}" ry="${0.28*d}" fill="${skin(side)}" filter="url(#s)"/>
        <clipPath id="t"><ellipse rx="${0.27*d}" ry="${0.21*d}"/></clipPath>
        <ellipse rx="${0.27*d}" ry="${0.21*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/>
        <g clip-path="url(#t)"><circle cx="${0.12*d}" cy="${-0.09*d}" r="${0.12*d}" fill="#4e342e"/><circle cx="${0.13*d}" cy="${-0.1*d}" r="${0.065*d}" fill="${INK}"/>
          <circle cx="${0.09*d}" cy="${-0.13*d}" r="${0.025*d}" fill="#fff"/></g>
        <ellipse cy="${-0.52*d}" rx="${0.4*d}" ry="${0.14*d}" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${-0.3*d},${-0.48*d} Q0,${-0.68*d} ${0.32*d},${-0.52*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" fill="none"/>`);
      break;
    case "idea":                                         // 💡: Thinking's raised brows and up-right glance, but taller oval eyes, and a big open "Ahhh!" mouth (dark inside, white top teeth, a red tongue)
      both(side => `<ellipse rx="${0.4*d}" ry="${0.4*d}" fill="${skin(side)}" filter="url(#s)"/>
        <clipPath id="ia"><ellipse rx="${0.22*d}" ry="${0.33*d}"/></clipPath>
        <ellipse rx="${0.22*d}" ry="${0.33*d}" fill="#fff" stroke="${INK}" stroke-width="${0.032*d}"/>
        <g clip-path="url(#ia)"><circle cx="${0.1*d}" cy="${-0.12*d}" r="${0.14*d}" fill="#4e342e"/><circle cx="${0.11*d}" cy="${-0.13*d}" r="${0.08*d}" fill="${INK}"/>
          <circle cx="${0.07*d}" cy="${-0.17*d}" r="${0.026*d}" fill="#fff"/></g>
        <ellipse cy="${-0.52*d}" rx="${0.42*d}" ry="${0.15*d}" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${-0.3*d},${-0.48*d} Q0,${-0.7*d} ${0.32*d},${-0.52*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" fill="none"/>`);
      add(f.mouth, `<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.1*d}" rx="${0.7*d}" ry="${0.44*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <g transform="translate(0,${0.02*d})">
          <path d="M${-0.46*d},${-0.12*d} Q0,${-0.3*d} ${0.46*d},${-0.12*d} C${0.56*d},${0.16*d} ${0.32*d},${0.4*d} 0,${0.4*d} C${-0.32*d},${0.4*d} ${-0.56*d},${0.16*d} ${-0.46*d},${-0.12*d} Z" fill="#1d1a24" stroke="${INK}" stroke-width="${0.04*d}" stroke-linejoin="round"/>
          <path d="M${-0.35*d},${-0.1*d} Q0,${-0.23*d} ${0.35*d},${-0.1*d} L${0.32*d},${0.04*d} Q0,${-0.06*d} ${-0.32*d},${0.04*d} Z" fill="#fff"/>
          <path d="M${-0.23*d},${0.34*d} Q${-0.15*d},${0.14*d} 0,${0.21*d} Q${0.15*d},${0.14*d} ${0.23*d},${0.34*d} Q0,${0.44*d} ${-0.23*d},${0.34*d} Z" fill="#e53935"/>
          <ellipse cx="${-0.08*d}" cy="${0.27*d}" rx="${0.07*d}" ry="${0.026*d}" fill="#ff8a80" opacity=".8"/></g>`, 0.8 * d);
      break;
    case "confused": {                                   // 🤔: one brow arched high, the other low and flat, small eyes glancing up and aside, a creased brow
      both(side => `<ellipse rx="${0.34*d}" ry="${0.26*d}" fill="${skin(side)}" filter="url(#s)"/>
        <ellipse cx="${0.07*d}" cy="${-0.04*d}" rx="${0.1*d}" ry="${0.14*d}" fill="${INK}"/><circle cx="${0.04*d}" cy="${-0.09*d}" r="${0.03*d}" fill="#fff" opacity=".85"/>
        ${side < 0
          ? `<path d="M${-0.32*d},${-0.42*d} Q0,${-0.82*d} ${0.32*d},${-0.5*d}" stroke="${INK}" stroke-width="${0.085*d}" stroke-linecap="round" fill="none"/>`
          : `<path d="M${-0.3*d},${-0.3*d} L${0.34*d},${-0.38*d}" stroke="${INK}" stroke-width="${0.085*d}" stroke-linecap="round"/>`}`);
      const mid = { x: (f.eyeL.x + f.eyeR.x) / 2, y: (f.eyeL.y + f.eyeR.y) / 2 };
      add(mid, `<path d="M${-0.02*d},${-0.6*d} q${0.05*d},${0.13*d} 0,${0.27*d} M${0.11*d},${-0.58*d} q${0.05*d},${0.12*d} 0,${0.25*d}" stroke="${INK}" stroke-opacity=".9" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>
        <path d="M${0.3*d},${-0.62*d} Q${0.52*d},${-0.7*d} ${0.76*d},${-0.62*d} M${0.36*d},${-0.74*d} Q${0.54*d},${-0.8*d} ${0.72*d},${-0.74*d}" stroke="${INK}" stroke-opacity=".7" stroke-width="${0.04*d}" stroke-linecap="round" fill="none"/>`, 0.85 * d);
      break;
    }
    case "laugh":                                        // happy closed eyes (^ ^) and a big open laughing mouth
      both(side => lid(side, 0.21) + happyArc);
      mouth(`<path d="M${-0.3*d},${-0.1*d} Q0,${-0.16*d} ${0.3*d},${-0.1*d} Q${0.26*d},${0.44*d} 0,${0.46*d} Q${-0.26*d},${0.44*d} ${-0.3*d},${-0.1*d} Z" fill="#4a1e14" stroke="${INK}" stroke-width="${0.04*d}" stroke-linejoin="round"/>
        <path d="M${-0.24*d},${-0.08*d} Q0,${-0.12*d} ${0.24*d},${-0.08*d} L${0.22*d},0 Q0,${-0.03*d} ${-0.22*d},0 Z" fill="#fff"/>
        <path d="M${-0.15*d},${0.32*d} Q0,${0.2*d} ${0.15*d},${0.32*d} Q0,${0.44*d} ${-0.15*d},${0.32*d} Z" fill="#e57373"/>`);
      break;
    case "tease":                                        // akanbe: a wink, a pulled-down lower lid, tongue out
      eye(-1, lid(-1, 0.21) + happyArc);
      eye(1, `<path d="M${-0.22*d},${0.1*d} Q0,${0.42*d} ${0.22*d},${0.1*d} Q0,${0.2*d} ${-0.22*d},${0.1*d} Z" fill="#e57373" stroke="${INK}" stroke-width="${0.025*d}" stroke-linejoin="round"/>`);
      mouth(`<path d="M${-0.17*d},0 L${0.17*d},0 L${0.17*d},${0.16*d} Q${0.17*d},${0.36*d} 0,${0.36*d} Q${-0.17*d},${0.36*d} ${-0.17*d},${0.16*d} Z" fill="#f06292" stroke="${INK}" stroke-width="${0.03*d}" stroke-linejoin="round"/>
        <path d="M0,${0.05*d} V${0.22*d}" stroke="#c2185b" stroke-width="${0.025*d}" stroke-linecap="round"/>`);
      break;
    case "blush":                                        // just rosy cheeks with blush lines (the eyes still blink, the mouth still talks)
      both(side => `<ellipse cx="${side*0.12*d}" cy="${0.46*d}" rx="${0.24*d}" ry="${0.12*d}" fill="#f06292" fill-opacity=".45"/>
        <path d="M${(side*0.12 - 0.12)*d},${0.5*d} l${0.06*d},${-0.08*d} M${(side*0.12 - 0.02)*d},${0.5*d} l${0.06*d},${-0.08*d} M${(side*0.12 + 0.08)*d},${0.5*d} l${0.06*d},${-0.08*d}" stroke="#d81b60" stroke-opacity=".6" stroke-width="${0.025*d}" stroke-linecap="round"/>`);
      break;
    case "emotional":                                    // 🥹: worried brows, big glossy dark eyes, tears welling along the bottom of each eye
      both(side => `<ellipse rx="${0.3*d}" ry="${0.33*d}" fill="#3b1f0b" stroke="${INK}" stroke-width="${0.03*d}"/>
        <ellipse cy="${0.04*d}" rx="${0.2*d}" ry="${0.22*d}" fill="#1a0c04"/>
        <clipPath id="e"><ellipse rx="${0.3*d}" ry="${0.33*d}"/></clipPath>
        <g clip-path="url(#e)">
          <path d="M${-0.32*d},${0.12*d} Q${-0.16*d},${0.06*d} 0,${0.12*d} Q${0.16*d},${0.18*d} ${0.32*d},${0.1*d} V${0.4*d} H${-0.32*d} Z" fill="#81d4fa" fill-opacity=".55"/>
          <path d="M${-0.3*d},${0.12*d} Q${-0.16*d},${0.06*d} 0,${0.12*d} Q${0.16*d},${0.18*d} ${0.3*d},${0.1*d}" stroke="#e1f5fe" stroke-width="${0.03*d}" fill="none"/>
        </g>
        <circle cx="${-0.08*d}" cy="${-0.11*d}" r="${0.11*d}" fill="#fff"/>
        <circle cx="${0.1*d}" cy="${0.04*d}" r="${0.055*d}" fill="#fff"/>
        <circle cx="${-0.1*d}" cy="${0.2*d}" r="${0.04*d}" fill="#fff" opacity=".9"/>
        <circle cx="${0.13*d}" cy="${0.22*d}" r="${0.03*d}" fill="#fff" opacity=".9"/>
        <path d="M${-0.3*d},${0.3*d} Q${-0.15*d},${0.36*d} 0,${0.32*d} Q${0.15*d},${0.28*d} ${0.3*d},${0.32*d}" stroke="#81d4fa" stroke-width="${0.05*d}" stroke-linecap="round" fill="none" opacity=".85"/>
        <path d="M${side*0.38*d},${-0.36*d} Q${side*0.1*d},${-0.46*d} ${-side*0.2*d},${-0.72*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" fill="none"/>`);
      break;
    case "admire": {                                     // chibi: big dark glossy eyes with shine spots, curved worried brows, soft blush
      both(side => `<ellipse rx="${0.29*d}" ry="${0.32*d}" fill="#3b1f0b" stroke="${INK}" stroke-width="${0.03*d}"/>
        <ellipse cy="${0.04*d}" rx="${0.2*d}" ry="${0.22*d}" fill="#1a0c04"/>
        <circle cx="${-0.07*d}" cy="${-0.1*d}" r="${0.11*d}" fill="#fff"/>
        <circle cx="${0.1*d}" cy="${0.06*d}" r="${0.06*d}" fill="#fff"/>
        <circle cx="${-0.06*d}" cy="${0.14*d}" r="${0.035*d}" fill="#fff"/>
        <path d="M${side*0.34*d},${-0.44*d} Q${side*0.1*d},${-0.78*d} ${-side*0.2*d},${-0.64*d}" stroke="${INK}" stroke-width="${0.055*d}" stroke-linecap="round" fill="none"/>
        <ellipse cx="${side*0.14*d}" cy="${0.5*d}" rx="${0.2*d}" ry="${0.1*d}" fill="#f06292" fill-opacity=".3"/>`);
      break;
    }
    case "starstruck": {                                 // big shining star eyes and a wide open grin
      const star = (R, r) => Array.from({ length: 10 }, (_, k) => { const a = (-Math.PI / 2) + ((k * Math.PI) / 5), rr = k % 2 ? r : R; return `${(Math.cos(a) * rr).toFixed(2)},${(Math.sin(a) * rr).toFixed(2)}`; }).join(" ");
      both(side => `<polygon points="${star(0.38 * d, 0.16 * d)}" fill="#ffd54f" stroke="${INK}" stroke-width="${0.04*d}" stroke-linejoin="round"/>
        <polygon points="${star(0.16 * d, 0.07 * d)}" fill="#fff8e1"/>
        <circle cx="${-0.1*d}" cy="${-0.12*d}" r="${0.04*d}" fill="#fff"/>
        <ellipse cx="${side*0.12*d}" cy="${0.5*d}" rx="${0.18*d}" ry="${0.09*d}" fill="#f06292" fill-opacity=".3"/>`);
      mouth(`<path d="M${-0.26*d},${-0.06*d} Q0,${-0.1*d} ${0.26*d},${-0.06*d} Q${0.22*d},${0.36*d} 0,${0.38*d} Q${-0.22*d},${0.36*d} ${-0.26*d},${-0.06*d} Z" fill="#4a1e14" stroke="${INK}" stroke-width="${0.04*d}" stroke-linejoin="round"/>
        <path d="M${-0.2*d},${-0.05*d} Q0,${-0.08*d} ${0.2*d},${-0.05*d} L${0.19*d},${0.02*d} Q0,${-0.01*d} ${-0.19*d},${0.02*d} Z" fill="#fff"/>
        <path d="M${-0.12*d},${0.27*d} Q0,${0.17*d} ${0.12*d},${0.27*d} Q0,${0.36*d} ${-0.12*d},${0.27*d} Z" fill="#e57373"/>`);
      break;
    }
    case "sidesplitting": {                              // eyes squeezed shut (> <) and a big open "D" mouth with the top teeth showing
      both(side => `<ellipse rx="${0.33*d}" ry="${0.22*d}" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${side*0.24*d},${-0.16*d} L${-side*0.2*d},0 L${side*0.24*d},${0.16*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`);
      const w = 0.5, h = 0.52;                           // big on purpose: small mouths don't cover the art's own
      const m = `M${-w*d},${-0.08*d} Q0,${-0.04*d} ${w*d},${-0.08*d} Q${w*0.95*d},${h*d} 0,${h*d} Q${-w*0.95*d},${h*d} ${-w*d},${-0.08*d} Z`;
      const teeth = Array.from({ length: 5 }, (_, k) => { const x = (-0.44 + ((0.88 * (k + 1)) / 6)) * d; return `<path d="M${x},${-0.2*d} V${0.07*d}" stroke="${INK}" stroke-opacity=".55" stroke-width="${0.022*d}"/>`; }).join("");
      mouth(`<clipPath id="m"><path d="${m}"/></clipPath><path d="${m}" fill="#4a1e14"/>
        <g clip-path="url(#m)"><ellipse cy="${0.5*d}" rx="${0.3*d}" ry="${0.2*d}" fill="#e57373"/>
          <path d="M${-0.6*d},${-0.2*d} H${0.6*d} V${0.07*d} Q0,${0.11*d} ${-0.6*d},${0.07*d} Z" fill="#fff"/>${teeth}</g>
        <path d="${m}" fill="none" stroke="${INK}" stroke-width="${0.055*d}" stroke-linejoin="round"/>`);
      break;
    }
    case "beaming": {                                    // arched happy eyes and a big grin, teeth closed (tooth lines the full height)
      both(side => `<ellipse rx="${0.33*d}" ry="${0.22*d}" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${-0.25*d},${0.06*d} Q0,${-0.28*d} ${0.25*d},${0.06*d}" stroke="${INK}" stroke-width="${0.065*d}" stroke-linecap="round" fill="none"/>`);
      mouth(beamGrin(d));
      break;
    }
    case "naughty":                                      // sly brows slanting down to the nose, narrowed eyes glancing aside, Beaming's big grin
      both(side => `<ellipse rx="${0.33*d}" ry="${0.24*d}" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${-0.25*d},${0.02*d} Q0,${-0.1*d} ${0.25*d},${0.02*d} Q0,${0.1*d} ${-0.25*d},${0.02*d} Z" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/>
        <circle cx="${0.1*d}" cy="${0.01*d}" r="${0.065*d}" fill="${INK}"/>
        <path d="M${-0.27*d},${-0.02*d} Q0,${-0.12*d} ${0.27*d},${-0.02*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>
        <path d="M${side*0.38*d},${-0.46*d} L${-side*0.2*d},${-0.24*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round"/>`);
      for ( const side of [-1, 1] ) {                    // one devil horn above each brow, only while it plays (PAT-47b: the horns icon takes over when pinned)
        add(shifted(side < 0 ? f.eyeL : f.eyeR, ang, side * 0.08 * d, -0.9 * d), horn(side, d), 0.45 * d);
        parts.at(-1).pin = "go";
      }
      mouth(beamGrin(d));
      break;
    case "happy":                                        // gentle closed eyes and blush
      both(side => lid(side) + `<path d="M${-0.22*d},${0.03*d} Q0,${-0.08*d} ${0.22*d},${0.03*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>
        <ellipse cx="${side*0.12*d}" cy="${0.42*d}" rx="${0.2*d}" ry="${0.1*d}" fill="#f06292" fill-opacity=".35"/>`);
      break;
    case "fear":                                         // wide eyes glancing aside, brows pinched up, gritted teeth
      both(side => `<ellipse rx="${0.27*d}" ry="${0.22*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle cx="${0.08*d}" cy="${0.02*d}" r="${0.055*d}" fill="${INK}"/>
        <path d="M${side*0.34*d},${-0.44*d} Q${side*0.06*d},${-0.48*d} ${-side*0.16*d},${-0.68*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round" fill="none"/>`);
      mouth(`<rect x="${-0.26*d}" y="${-0.09*d}" width="${0.52*d}" height="${0.2*d}" rx="${0.05*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/>
        <path d="M${-0.13*d},${-0.09*d} v${0.2*d} M0,${-0.09*d} v${0.2*d} M${0.13*d},${-0.09*d} v${0.2*d} M${-0.26*d},${0.01*d} h${0.52*d}" stroke="${INK}" stroke-width="${0.022*d}"/>`);
      break;
    case "surprise":                                     // tall white oval eyes with tiny pupils, raised brows; a big tall oval mouth on a patch of skin hiding the art's own
      both(side => `<ellipse rx="${0.36*d}" ry="${0.3*d}" fill="${skin(side)}" filter="url(#s)"/>
        <ellipse rx="${0.2*d}" ry="${0.3*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle cy="${0.02*d}" r="${0.045*d}" fill="${INK}"/>
        <ellipse cy="${-0.42*d}" rx="${0.42*d}" ry="${0.16*d}" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${side*0.32*d},${-0.42*d} Q${side*0.04*d},${-0.62*d} ${-side*0.22*d},${-0.56*d}" stroke="${INK}" stroke-width="${0.07*d}" stroke-linecap="round" fill="none"/>`);
      add(f.mouth, `<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.12*d}" rx="${0.5*d}" ry="${0.42*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <ellipse cy="${0.16*d}" rx="${0.24*d}" ry="${0.4*d}" fill="#4a1e14" stroke="${INK}" stroke-width="${0.05*d}"/>
        <ellipse cy="${0.38*d}" rx="${0.14*d}" ry="${0.1*d}" fill="#e57373"/>`, 0.62 * d);
      break;
    case "unamused":                                     // 😒: half-lidded eyes glancing aside, low flat brows; a slightly downturned mouth on a patch of skin hiding the art's own
      both(side => `<ellipse rx="${0.36*d}" ry="${0.3*d}" fill="${skin(side)}" filter="url(#s)"/>
        <clipPath id="u"><ellipse rx="${0.27*d}" ry="${0.18*d}"/></clipPath>
        <ellipse rx="${0.27*d}" ry="${0.18*d}" fill="#fff"/>
        <g clip-path="url(#u)"><circle cx="${0.13*d}" cy="${0.03*d}" r="${0.11*d}" fill="#4e342e"/><circle cx="${0.14*d}" cy="${0.03*d}" r="${0.06*d}" fill="${INK}"/>
          <rect x="${-0.3*d}" y="${-0.3*d}" width="${0.6*d}" height="${0.3*d}" fill="${skin(side)}"/></g>
        <path d="M${-0.28*d},0 H${0.28*d}" stroke="${INK}" stroke-width="${0.06*d}" stroke-linecap="round"/>
        <path d="M${-0.27*d},${0.17*d} Q0,${0.22*d} ${0.27*d},${0.17*d}" stroke="${INK}" stroke-opacity=".5" stroke-width="${0.025*d}" fill="none"/>
        <path d="M${-0.32*d},${-0.32*d} L${0.32*d},${side < 0 ? -0.3*d : -0.34*d}" stroke="${INK}" stroke-width="${0.075*d}" stroke-linecap="round"/>`);
      mouth(`<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.04*d}" rx="${0.5*d}" ry="${0.3*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <path d="M${-0.28*d},${0.05*d} Q0,0 ${0.28*d},${0.05*d}" stroke="${INK}" stroke-width="${0.055*d}" stroke-linecap="round" fill="none"/>`);
      break;
    case "cringe": {                                     // 😖: brows sagging out and ticking up at the bridge over dark half-eyes with a crease under each, a V furrow, nose wrinkles, a lopsided grimace of clenched teeth
      const k = 0.9 * d / 180;                           // the traced picture's eye distance is 180 px; drawn 10% smaller
      const shape = (key, fill) => `<path d="${CR[key]}" fill="${fill}" fill-rule="evenodd"/>`;
      const darken = c => { const m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(c ?? "") ?? (/^#[0-9a-f]{6}$/i.test(c ?? "") ? [0, ...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))] : null); return m ? `rgb(${[1, 2, 3].map(i => Math.round(m[i] * 0.62)).join(",")})` : CRINGE_LINES; };
      const wrinkle = f.skinDark || darken(skin(-1));    // wrinkle lines: a dark flesh tone sampled from the face, else the lid skin darkened
      const brown = key => shape(key, CRINGE_BROWN), orange = key => shape(key, wrinkle);
      const patch = side => `<ellipse rx="${0.4*d}" ry="${0.38*d}" fill="${skin(side)}" filter="url(#s)"/><ellipse cy="${-0.4*d}" rx="${0.5*d}" ry="${0.18*d}" fill="${skin(side)}" filter="url(#s)"/>`;
      add(f.eyeL, patch(-1) + `<g transform="scale(${k}) translate(-165,-228)">${brown("eyeL")}${orange("creaseL")}</g>`, 0.95 * d);
      add(f.eyeR, patch(1) + `<g transform="scale(${k}) translate(-345,-228)">${brown("eyeR")}${orange("creaseR")}</g>`, 0.95 * d);
      const mid = { x: (f.eyeL.x + f.eyeR.x) / 2, y: (f.eyeL.y + f.eyeR.y) / 2 };
      add(mid, `<g transform="scale(${k}) translate(-255,-228)">${orange("furrow")}</g>`, 0.45 * d);
      const nose = { x: mid.x + ((f.mouth.x - mid.x) * 0.54), y: mid.y + ((f.mouth.y - mid.y) * 0.54) };
      add(shifted(nose, ang, 0.04 * d, 0), `<g transform="scale(${k}) translate(-268,-238)">${orange("noseSm")}</g>`, 0.3 * d);
      const m = 0.9 * 0.0037 * d;                        // the mouth drawing is 0.37 of the picture's scale; 10% smaller too
      mouth(`<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.06*d}" rx="${0.64*d}" ry="${0.38*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <g transform="translate(0,${0.02*d}) scale(${m}) translate(-268,-380)">${brown("mouth")}<path d="${CR.teeth}" fill="#fff"/>${orange("cheekL")}${orange("cheekR")}${orange("chin")}</g>`);
      break;
    }
    case "annoyed":                                      // flat half-lidded eyes glancing aside, brows tilted down toward the nose, a flat mouth drawn a little to one side
      both(side => `<ellipse rx="${0.36*d}" ry="${0.3*d}" fill="${skin(side)}" filter="url(#s)"/>
        <clipPath id="an"><ellipse rx="${0.27*d}" ry="${0.2*d}"/></clipPath>
        <ellipse rx="${0.27*d}" ry="${0.2*d}" fill="#fff"/>
        <g clip-path="url(#an)"><circle cx="${0.09*d}" cy="${0.06*d}" r="${0.1*d}" fill="#4e342e"/><circle cx="${0.09*d}" cy="${0.06*d}" r="${0.055*d}" fill="${INK}"/>
          <rect x="${-0.3*d}" y="${-0.3*d}" width="${0.6*d}" height="${0.32*d}" fill="${skin(side)}"/></g>
        <path d="M${-0.28*d},${0.02*d} H${0.28*d}" stroke="${INK}" stroke-width="${0.06*d}" stroke-linecap="round"/>
        <path d="M${-0.25*d},${0.17*d} Q0,${0.22*d} ${0.25*d},${0.17*d}" stroke="${INK}" stroke-opacity=".5" stroke-width="${0.025*d}" fill="none"/>
        <path d="M${side*0.36*d},${-0.36*d} L${-side*0.24*d},${-0.22*d}" stroke="${INK}" stroke-width="${0.08*d}" stroke-linecap="round"/>`);
      mouth(`<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.04*d}" rx="${0.5*d}" ry="${0.3*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <path d="M${-0.34*d},${0.06*d} Q0,${-0.02*d} ${0.4*d},${-0.02*d}" stroke="${INK}" stroke-width="${0.055*d}" stroke-linecap="round" fill="none"/>`);
      break;
    case "disgust":                                      // squinting, looking away; one brow low and one raised, a wrinkled nose, a curled lip and the tongue out
      both(side => `<ellipse rx="${0.38*d}" ry="${0.34*d}" fill="${skin(side)}" filter="url(#s)"/>
        <clipPath id="ds"><ellipse rx="${0.24*d}" ry="${0.11*d}"/></clipPath>
        <ellipse rx="${0.24*d}" ry="${0.11*d}" fill="#fff"/>
        <g clip-path="url(#ds)"><circle cx="${-0.07*d}" cy="${0.01*d}" r="${0.085*d}" fill="${INK}"/></g>
        <path d="M${-0.28*d},${-0.1*d} H${0.28*d}" stroke="${INK}" stroke-width="${0.06*d}" stroke-linecap="round"/>
        <path d="M${-0.22*d},${0.1*d} Q0,${0.15*d} ${0.22*d},${0.1*d}" stroke="${INK}" stroke-opacity=".5" stroke-width="${0.025*d}" fill="none"/>
        ${side < 0
          ? `<path d="M${-0.38*d},${-0.36*d} L${0.22*d},${-0.14*d}" stroke="${INK}" stroke-width="${0.09*d}" stroke-linecap="round"/>`
          : `<path d="M${0.36*d},${-0.52*d} Q${0.06*d},${-0.52*d} ${-0.24*d},${-0.38*d}" stroke="${INK}" stroke-width="${0.08*d}" stroke-linecap="round" fill="none"/>`}`);
      add(shifted(f.mouth, ang, 0, -0.5 * d), `<path d="M${-0.22*d},${-0.05*d} q${0.22*d},${-0.1*d} ${0.44*d},0 M${-0.16*d},${0.05*d} q${0.16*d},${-0.08*d} ${0.32*d},0" stroke="${INK}" stroke-opacity=".7" stroke-width="${0.035*d}" stroke-linecap="round" fill="none"/>`, 0.4 * d);
      mouth(`<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.14*d}" rx="${0.56*d}" ry="${0.46*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <path d="M${-0.46*d},${0.06*d} Q${-0.2*d},${-0.14*d} ${-0.04*d},0 Q${0.24*d},${0.14*d} ${0.46*d},${-0.04*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>
        <path d="M${-0.4*d},${0.04*d} Q${-0.2*d},${-0.08*d} ${-0.06*d},${0.02*d} L${-0.06*d},${0.12*d} Q${-0.22*d},${0.04*d} ${-0.4*d},${0.14*d} Z" fill="#fff" stroke="${INK}" stroke-width="${0.025*d}" stroke-linejoin="round"/>
        <path d="M${-0.08*d},${0.1*d} q${-0.02*d},${0.4*d} ${0.22*d},${0.4*d} q${0.24*d},0 ${0.2*d},${-0.34*d} q${-0.16*d},${0.06*d} ${-0.42*d},${-0.06*d} Z" fill="#e57373" stroke="${INK}" stroke-width="${0.035*d}" stroke-linejoin="round"/>
        <path d="M${0.12*d},${0.18*d} v${0.22*d}" stroke="#b34848" stroke-width="${0.03*d}" stroke-linecap="round"/>`, 0.62 * d);
      break;
    case "sigh":                                         // eyes closed in soft arcs, drooping brows, a small round mouth (the breath puff is the effect art)
      both(side => `<ellipse rx="${0.38*d}" ry="${0.3*d}" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${-0.24*d},${-0.02*d} Q0,${0.16*d} ${0.24*d},${-0.02*d}" stroke="${INK}" stroke-width="${0.06*d}" stroke-linecap="round" fill="none"/>
        <ellipse cy="${-0.44*d}" rx="${0.42*d}" ry="${0.16*d}" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${side*0.34*d},${-0.36*d} Q${side*0.06*d},${-0.5*d} ${-side*0.22*d},${-0.48*d}" stroke="${INK}" stroke-width="${0.07*d}" stroke-linecap="round" fill="none"/>`);
      mouth(`<filter id="m" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="${(0.07*d).toFixed(2)}"/></filter>
        <ellipse cy="${0.04*d}" rx="${0.42*d}" ry="${0.26*d}" fill="${skin(-1)}" filter="url(#m)"/>
        <ellipse cx="${0.04*d}" cy="${0.05*d}" rx="${0.13*d}" ry="${0.1*d}" fill="#6b2a20" stroke="${INK}" stroke-width="${0.04*d}"/>`);
      break;
    case "smug":                                         // half-lidded eyes and one slightly raised brow
      both(side => `<circle cx="${side*0.03*d}" cy="${0.03*d}" r="${0.12*d}" fill="${INK}"/><circle cx="${(side*0.03*d) - (0.04*d)}" cy="${0.06*d}" r="${0.025*d}" fill="#fff" opacity=".8"/>
        <path d="M${-0.32*d},${-0.02*d} A${0.32*d},${0.22*d} 0 0 1 ${0.32*d},${-0.02*d} Z" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${-0.26*d},${-0.02*d} Q0,${0.03*d} ${0.26*d},${-0.02*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>`);
      eye(1, `<path d="M${-0.28*d},${-0.42*d} Q0,${-0.6*d} ${0.3*d},${-0.44*d}" stroke="${INK}" stroke-width="${0.07*d}" stroke-linecap="round" fill="none"/>`);
      break;
    case "dizzy":
      both(() => `<ellipse rx="${0.27*d}" ry="${0.21*d}" fill="#fff" stroke="${INK}" stroke-width="${0.03*d}"/>${spiral(0.2 * d, 0.035 * d)}`);
      break;
    case "cry":                                          // tears running from both eyes
      for ( const pt of [f.eyeL, f.eyeR] ) {
        add(pt, `<path d="M0,${0.12*d} C${0.04*d},${0.4*d} ${-0.03*d},${0.6*d} 0,${0.9*d}" stroke="#81d4fa" stroke-opacity=".9" stroke-width="${0.09*d}" stroke-linecap="round" fill="none"/>`, 1.0 * d, "tear");
      }
      break;
    case "sad": {                                        // one tear: it runs down the cheek while the emotion plays, then rests just under the eye
      const rest = dropAt({ ex: E1.x, ey: E1.y, ang, d }, 0);
      parts.push({ kind: "drop", x: rest.x, y: rest.y, ex: E1.x, ey: E1.y, ang, d, r: 0.26 * d, svg: teardrop(d * 1.6) });
      break;
    }
    case "bawling":                                      // streams of tears arching away from both eyes (droplets fly along them: bawlParts)
      for ( const [pt, side] of [[f.eyeL, -1], [f.eyeR, 1]] ) {
        const pts = Array.from({ length: 17 }, (_, k) => { const q = bawlCurve(side, k / 16); return `${(q.x * d).toFixed(2)},${(q.y * d).toFixed(2)}`; });
        add(pt, `<polyline points="${pts.join(" ")}" stroke="#81d4fa" stroke-opacity=".75" stroke-width="${0.13*d}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          <polyline points="${pts.join(" ")}" stroke="#e1f5fe" stroke-opacity=".9" stroke-width="${0.045*d}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`, 1.45 * d);
      }
      break;
    case "shock":                                        // pinprick eyes and a dropped jaw
      both(() => `<ellipse rx="${0.26*d}" ry="${0.21*d}" fill="#fff" stroke="${INK}" stroke-width="${0.035*d}"/><circle r="${0.03*d}" fill="${INK}"/>`);
      mouth(`<path d="M${-0.22*d},${-0.08*d} Q0,${-0.15*d} ${0.22*d},${-0.08*d} L${0.17*d},${0.46*d} Q0,${0.56*d} ${-0.17*d},${0.46*d} Z" fill="#4a1e14" stroke="${INK}" stroke-width="${0.04*d}" stroke-linejoin="round"/>
        <path d="M${-0.11*d},${0.36*d} Q0,${0.28*d} ${0.11*d},${0.36*d} L${0.1*d},${0.44*d} Q0,${0.5*d} ${-0.1*d},${0.44*d} Z" fill="#e57373"/>`);
      break;
    case "sleep":
      both(side => lid(side) + `<path d="M${-0.22*d},0 Q0,${0.13*d} ${0.22*d},0" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>`);
      break;
    case "tired":                                        // heavy lids and bags
      both(side => `<path d="M${-0.32*d},${0.04*d} A${0.32*d},${0.23*d} 0 0 1 ${0.32*d},${0.04*d} Z" fill="${skin(side)}" filter="url(#s)"/>
        <path d="M${-0.27*d},${0.02*d} H${0.27*d}" stroke="${INK}" stroke-width="${0.05*d}" stroke-linecap="round"/>
        <path d="M${-0.2*d},${0.2*d} Q0,${0.3*d} ${0.2*d},${0.2*d}" stroke="#6a4c93" stroke-opacity=".55" stroke-width="${0.05*d}" stroke-linecap="round" fill="none"/>`);
      break;
    case "sweat":                                        // a drop at the temple
      add(shifted(E1, ang, one * 0.62 * d, -0.5 * d), `<g transform="scale(${d / 120})"><path d="M0,-22 C8,-8 16,2 16,10 A16,16 0 0 1 -16,10 C-16,2 -8,-8 0,-22 Z" fill="#4fc3f7" stroke="#0277bd" stroke-width="4"/><ellipse cx="-6" cy="6" rx="4" ry="7" fill="#fff" opacity=".6"/></g>`, 0.32 * d);
      break;
    default:
      break;
  }
  for ( const p of parts ) { p.pin ??= "stay"; if ( p.mouth ) profileMouth(p, f, d, ang); }
  return held ? parts.filter(p => p.pin !== "go") : parts;   // PAT-47b: the pinned pose leaves out the "go" props
}

/**
 * Anger's steam: puffs from both nostrils (two per side, half a beat apart), animated by the face player.
 * The nose isn't detected, so the nostrils are estimated: most of the way from between the eyes to the mouth.
 * Each part's x, y is its nostril; side is -1 (picture left) or 1; offset is its place in the puff cycle.
 */
export function steamParts(f) {
  const d = eyeDist(f);
  const ang = faceAngle(f);
  const mid = { x: (f.eyeL.x + f.eyeR.x) / 2, y: (f.eyeL.y + f.eyeR.y) / 2 };
  const nose = { x: mid.x + ((f.mouth.x - mid.x) * 0.72), y: mid.y + ((f.mouth.y - mid.y) * 0.72) };
  const svg = `<g filter="url(#s)" fill="#f4f4f4"><circle r="${0.17*d}"/><circle cx="${-0.12*d}" cy="${0.05*d}" r="${0.12*d}"/><circle cx="${0.12*d}" cy="${0.04*d}" r="${0.13*d}"/></g>`;
  const parts = [];
  for ( const side of [-1, 1] ) {
    const n = shifted(nose, ang, side * 0.12 * d, 0);
    for ( const offset of [0, 0.5] ) parts.push({ kind: "steam", x: n.x, y: n.y, nx: n.x, ny: n.y, side, offset, d, ang, r: 0.4 * d, svg });
  }
  return parts;
}

/**
 * Sigh's breath: a cloud blown out of the mouth toward the way the face is turned, swelling as it drifts away and
 * rising a little, then fading (one cloud, animated by the face player while the emotion plays).
 */
export function sighParts(f) {
  const d = eyeDist(f);
  const ang = faceAngle(f);
  const mid = { x: (f.eyeL.x + f.eyeR.x) / 2, y: (f.eyeL.y + f.eyeR.y) / 2 };
  const side = facingOf(f) || ((f.mouth.x - mid.x) < (-0.06 * d) ? -1 : 1);   // a profile blows toward where it looks (PAT-46d)
  const cloud = `<g fill="#fff" stroke="#9aa0ad" stroke-width="${0.035*d}"><circle cx="${-0.14*d}" cy="${0.03*d}" r="${0.12*d}"/><circle cy="${-0.05*d}" r="${0.17*d}"/><circle cx="${0.15*d}" cy="${0.03*d}" r="${0.12*d}"/></g>
    <g fill="#fff"><circle cx="${-0.14*d}" cy="${0.03*d}" r="${0.105*d}"/><circle cy="${-0.05*d}" r="${0.155*d}"/><circle cx="${0.15*d}" cy="${0.03*d}" r="${0.105*d}"/><rect x="${-0.15*d}" y="${0.0*d}" width="${0.3*d}" height="${0.14*d}"/></g>`;
  return [0].map(offset => ({ kind: "breath", x: f.mouth.x, y: f.mouth.y, nx: f.mouth.x, ny: f.mouth.y, side, offset, d, ang, r: 0.4 * d, svg: cloud }));
}

/** Where a breath cloud is at phase ph (0–1): out from the mouth, then drifting away and up, in picture pixels. */
export function sighAt(part, ph) {
  const d = part.d;
  return shifted({ x: part.nx, y: part.ny }, part.ang, part.side * (0.22 + (1.0 * ph)) * d, ((-0.02) - (0.4 * ph * ph) - (0.1 * ph)) * d);
}

/** Where a steam puff is at phase ph (0–1): blown out and a little down from the nostril, then rising, in picture pixels. */
export function steamAt(part, ph) {
  const d = part.d;
  return shifted({ x: part.nx, y: part.ny }, part.ang, part.side * (0.12 + (0.75 * ph)) * d, ((0.3 * ph) - (0.65 * ph * ph)) * d);
}

/** A monocle: a gold ring with glass and a glint. Centred on the ring. (Its chain is a part of its own: monocleChain.) */
function monocleSvg(d) {
  return `<circle r="${0.33*d}" fill="#e3f2fd" fill-opacity=".22" stroke="#5d4300" stroke-width="${0.11*d}"/>
    <circle r="${0.33*d}" fill="none" stroke="#e0b030" stroke-width="${0.07*d}"/>
    <path d="M${-0.2*d},${-0.14*d} A${0.25*d},${0.25*d} 0 0 1 ${0.05*d},${-0.24*d}" stroke="#fff" stroke-opacity=".85" stroke-width="${0.04*d}" stroke-linecap="round" fill="none"/>`;
}

/** The monocle's chain: from its top (the part's anchor, at the ring's 3 o'clock) dangling down; it always hangs, whatever the ring's turn. */
function monocleChain(d) {
  return `<path d="M0,0 C${0.16*d},${0.3*d} ${0.04*d},${0.72*d} ${0.2*d},${1.15*d}" stroke="#b8860b" stroke-width="${0.035*d}" stroke-dasharray="${0.05*d} ${0.035*d}" stroke-linecap="round" fill="none"/>`;
}

/** Where the chain hangs from (the ring's right edge, turned with the ring), in picture pixels. */
export function chainAt(part, k) {
  const ring = raiseAt(part, k);
  const a = (part.ang0 ?? part.ang) + ring.rot, rr = 0.36 * part.d;
  return { x: ring.x + (Math.cos(a) * rr), y: ring.y + (Math.sin(a) * rr) };
}

/**
 * Where Monocle's monocle is as it's raised (k 0 = down on the cheek, 1 = at the eye): it swings up in an arc around
 * a pivot on the cheek, below and outside the eye, turning as it goes. Returns picture pixels and its extra turn (radians).
 */
export function raiseAt(part, k) {
  const d = part.d, th = -1.6 * (1 - k);                 // swung down 1.6 rad at the start
  const px = 0.5 * d, py = 0.6 * d;                      // the pivot, in the face's frame from the eye
  const vx = -px, vy = -py;                              // the eye seen from the pivot
  const c = Math.cos(th), sn = Math.sin(th);
  const at = shifted({ x: part.ex, y: part.ey }, part.ang0 ?? part.ang, px + ((vx * c) - (vy * sn)), py + ((vx * sn) + (vy * c)));
  return { x: at.x, y: at.y, rot: th };
}

/** A teardrop, about a fifth of the eye distance tall, its point up. */
function teardrop(d) {
  return `<g transform="scale(${d / 160})"><path d="M0,-22 C8,-8 16,2 16,10 A16,16 0 0 1 -16,10 C-16,2 -8,-8 0,-22 Z" fill="#81d4fa" stroke="#0277bd" stroke-width="4"/><ellipse cx="-6" cy="6" rx="4" ry="7" fill="#fff" opacity=".6"/></g>`;
}

/** Sad's tear at phase ph (0 = resting just under the eye, 1 = far down the cheek), in picture pixels. */
export function dropAt(part, ph) {
  return shifted({ x: part.ex, y: part.ey }, part.ang, 0.06 * part.d, (0.28 + (0.8 * ph)) * part.d);
}

/** Bawling: where a stream of tears is at ph (0 at the outer corner of the eye, 1 at its end), in eye distances, unrotated. */
function bawlCurve(side, ph) {
  return { x: side * (0.24 + (1.0 * ph)), y: 0.04 - (0.38 * ph) + (1.35 * ph * ph) };
}

/** Bawling's droplets: three per eye, a third of a beat apart, flying along the streams (animated by the face player). */
export function bawlParts(f) {
  const d = eyeDist(f);
  const ang = faceAngle(f);
  const parts = [];
  for ( const [pt, side] of eyeSides(f) ) {                // only the eyes that are there (PAT-46d)
    for ( const offset of [0, 1 / 3, 2 / 3] ) parts.push({ kind: "droplet", x: pt.x, y: pt.y, ex: pt.x, ey: pt.y, side, offset, d, ang, r: 0.14 * d, svg: teardrop(d * 0.85) });
  }
  return parts;
}

/** Where a Bawling droplet is at phase ph, in picture pixels. */
export function bawlAt(part, ph) {
  const q = bawlCurve(part.side, ph);
  return shifted({ x: part.ex, y: part.ey }, part.ang, q.x * part.d, q.y * part.d);
}

/** The idle-blink lids: one per eye, in the face's own skin colour with soft edges. */
export function blinkParts(f) {
  const d = eyeDist(f);
  const ang = faceAngle(f);
  return eyeSides(f).map(([pt, , skin]) => ({              // one lid per eye that's there (PAT-46d)
    kind: "blink", x: pt.x, y: pt.y, ang, r: 0.6 * d,
    svg: `<ellipse rx="${0.32*d}" ry="${0.2*d}" fill="${skin || "#e8c3a0"}" filter="url(#s)"/>
      <path d="M${-0.22*d},0 Q0,${0.12*d} ${0.22*d},0" stroke="${INK}" stroke-width="${0.045*d}" stroke-linecap="round" fill="none"/>`
  }));
}

/** The talking mouth; its anchor is the top of the mouth, so it opens downward like a jaw. */
export function flapPart(f) {
  const d = eyeDist(f);
  const ang = faceAngle(f);
  const top = shifted(f.mouth, ang, 0, -0.06 * d);
  return profileMouth({                                  // squeezed on a profile, like an emotion's mouth (PAT-46d)
    kind: "flap", x: top.x, y: top.y, ang, r: 0.4 * d,
    svg: `<ellipse cy="${0.16*d}" rx="${0.22*d}" ry="${0.16*d}" fill="#4a1e14" stroke="${INK}" stroke-width="${0.035*d}"/>
      <ellipse cy="${0.25*d}" rx="${0.12*d}" ry="${0.055*d}" fill="#e57373"/>`
  }, f, d, ang);
}

/**
 * A part as a PIXI texture. The SVG is square, centred on the part's anchor, `2r` picture pixels
 * across, rendered at twice that (capped) so it stays crisp when the art is shown enlarged.
 */
export async function partTexture(part, d) {
  const r = part.r;
  const px = Math.max(24, Math.min(512, Math.ceil(4 * r)));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="${-r} ${-r} ${2 * r} ${2 * r}">`
    + `<defs><filter id="s" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${(0.045 * d).toFixed(2)}"/></filter></defs>`
    + `${part.svg}</svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  return PIXI.Texture.from(img);
}
