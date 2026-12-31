// Plays one puppet's emotion on the stage (PAT-40 to 43, 41a; §9a): the effect by the head
// 3 times, then the held pose; the puppet's own motion; the tint. Drawn in PIXI, inside the
// puppet's body, so it enters and leaves with the puppet and is always in front of it.
import { MOD } from "./constants.js";
import { emotionsData } from "./emotions.js";

const DEG = Math.PI / 180;
const ColorMatrix = PIXI.ColorMatrixFilter ?? PIXI.filters?.ColorMatrixFilter;

/* -------------------------------------------- */
/*  Effect motions (one play: t from 0 to 1)    */
/* -------------------------------------------- */

/** @returns {{x:number, y:number, s:number, a:number}} offset in effect sizes, scale, alpha */
function effectPose(motion, t, i, count, orbit) {
  switch ( motion ) {
    case "pop": {
      const s = t < 0.45 ? 0.2 + (1.05 * (t / 0.45)) : 1.25 - (0.25 * ((t - 0.45) / 0.55));
      return { x: 0, y: 0, s, a: Math.min(1, t / 0.2) };
    }
    case "floatUp": {
      const a = t < 0.25 ? t / 0.25 : 1 - ((t - 0.25) / 0.75);
      return { x: (i - ((count - 1) / 2)) * 0.45 * t, y: 0.45 - (1.55 * t), s: 0.6 + (0.4 * t), a };
    }
    case "orbit": {                                    // tilted ellipse: bigger at the front, smaller at the back
      const ang = 2 * Math.PI * (t + (i / count));
      const depth = (Math.sin(ang) + 1) / 2;
      const s = (orbit.backScale ?? 0.45) + (((orbit.frontScale ?? 1) - (orbit.backScale ?? 0.45)) * depth);
      return { x: Math.cos(ang) * (orbit.rxSizes ?? 1.4), y: Math.sin(ang) * (orbit.rySizes ?? 0.3), s: s * 0.55, a: 1 };
    }
    case "drip":
      return { x: 0.6, y: -0.15 + t, s: 0.8, a: t < 0.2 ? t / 0.2 : 1 - ((t - 0.2) / 0.8) };
    case "bob":
      return { x: 0, y: -Math.sin(Math.PI * t) * 0.2, s: 1, a: 1 };
    case "drift":
      return { x: 0.8 * t, y: 0.15 - t, s: 0.6 + (0.4 * t), a: t < 0.3 ? t / 0.3 : 1 - ((t - 0.3) / 0.7) };
    case "flicker": {
      const a = t < 0.2 ? 1 - (3.5 * t) : t < 0.4 ? 0.3 + (3.5 * (t - 0.2)) : t < 0.6 ? 1 - (2.5 * (t - 0.4)) : 0.5 + (1.25 * (t - 0.6));
      return { x: 0, y: 0, s: 1 + (0.12 * Math.sin(Math.PI * t)), a: Math.max(0, Math.min(1, a)) };
    }
    case "shake":
      return { x: Math.sin(t * Math.PI * 6) * 0.08, y: 0, s: 1, a: 1 };
    case "burst": {                                    // fly outward from the head in a fan, all at once (Starstruck's sparkles)
      const ang = -Math.PI * (0.1 + (0.8 * (count > 1 ? i / (count - 1) : 0.5)));   // spread across the top half
      const g = 1 - ((1 - t) ** 2);
      return { x: Math.cos(ang) * 1.3 * g, y: (Math.sin(ang) * 1.0 * g) - 0.1, s: 0.45 + (0.45 * (1 - t)), a: t < 0.15 ? t / 0.15 : 1 - ((t - 0.15) / 0.85) };
    }
    case "erupt": {                                    // bursts up out of the head and swells (Rage's mushroom cloud)
      const g = 1 - ((1 - Math.min(1, t / 0.6)) ** 3);  // fast at first, slowing
      const s = 0.25 + (1.25 * g);
      return { x: 0, y: 0.3 - (0.55 * s), s, a: t < 0.08 ? t / 0.08 : (t > 0.82 ? (1 - t) / 0.18 : 1) };
    }
    default:
      return { x: 0, y: 0, s: 1, a: 1 };
  }
}

/* -------------------------------------------- */
/*  Puppet motions (§9a "Puppet effect")        */
/* -------------------------------------------- */

const bump = ph => Math.sin(Math.PI * ph);
// ms per cycle, cycles, persist (keeps its end pose while the emotion lasts), pose(phase 0–1)
const easeInOutQuad = k => (k < 0.5 ? 2 * k * k : 1 - (((-2 * k) + 2) ** 2) / 2);

const PUPPET_MOTIONS = {
  shake:   { ms: 350,  n: 3,  f: ph => ({ x: 8 * Math.sin(2 * Math.PI * ph) }) },
  sway:    { ms: 1400, n: 3,  f: ph => ({ r: 3 * Math.sin(2 * Math.PI * ph) }) },
  bob:     { ms: 1000, n: 3,  f: ph => ({ y: -8 * bump(ph) }) },
  jump:    { ms: 700,  n: 1,  f: ph => ({ y: -28 * bump(ph) }) },
  quiver:  { ms: 150,  n: 8,  f: ph => ({ x: 2 * Math.sin(2 * Math.PI * ph) }) },
  droop:   { ms: 800,  n: 1,  persist: true, f: ph => ({ y: 10 * ph, sy: 1 - (0.03 * ph) }) },
  brighten:{ ms: 900,  n: 1,  f: ph => ({ b: 1 + (0.5 * bump(ph)) }) },
  tilt:    { ms: 1200, n: 2,  f: ph => ({ r: 6 * Math.sin(2 * Math.PI * ph) }) },
  breathe: { ms: 2000, n: 3,  f: ph => ({ s: 1 + (0.025 * bump(ph)) }) },
  hop:     { ms: 800,  n: 2,  f: ph => ({ y: -14 * Math.abs(Math.sin(2 * Math.PI * ph)) }) },
  tremble: { ms: 120,  n: 12, f: ph => ({ x: 3 * Math.sin(2 * Math.PI * ph) }) },
  lean:    { ms: 800,  n: 1,  persist: true, f: ph => ({ r: -4 * ph }) },
  jolt:    { ms: 500,  n: 1,  f: ph => { const k = ph < 0.15 ? ph / 0.15 : Math.max(0, 1 - ((ph - 0.15) / 0.5)); return { y: -6 * k, r: -5 * k, s: 1 + (0.04 * k), b: 1 + k }; } },
  wiggle:  { ms: 500,  n: 3,  f: ph => ({ x: 6 * Math.sin(2 * Math.PI * ph), r: 4 * Math.sin(2 * Math.PI * ph) }) },
  shimmy:  { ms: 700,  n: 3,  f: ph => ({ x: 3.5 * Math.sin(2 * Math.PI * ph), r: 2 * Math.sin(2 * Math.PI * ph) }) },   // Naughty: a sly little shimmy, smaller than Tease's wiggle
  slump:   { ms: 1600, n: 1,  persist: true, f: ph => ({ y: 12 * ph, r: 3 * ph, sy: 1 - (0.04 * ph) }) },
  fidget:  { ms: 400,  n: 4,  f: ph => ({ x: 3 * Math.sin(2 * Math.PI * ph), r: Math.sin(2 * Math.PI * ph) }) },
  fume:    { ms: 300,  n: 5,  f: ph => ({ x: 12 * Math.sin(2 * Math.PI * ph), r: 1.2 * Math.sin(2 * Math.PI * ph) }) },   // Anger: a harder shake
  // Sigh: breathes in quickly (swells to 106%), then slowly lets it out, deflating to 96% where it stays (one slow play, not 3)
  sigh:    { ms: 3600, n: 1,  persist: true, f: ph => ({ s: ph < 0.22 ? 1 + (0.06 * (1 - ((1 - (ph / 0.22)) ** 3))) : 1.06 - (0.10 * easeInOutQuad((ph - 0.22) / 0.78)) }) },
  rage:    { ms: 90,   n: 24, f: ph => ({ x: 2.5 * Math.sin(2 * Math.PI * ph), y: 0.7 * Math.cos(4 * Math.PI * ph), r: 0.6 * Math.sin(2 * Math.PI * ph) }) }   // Rage: a fierce tremble (half the first try)
};

function lerpColor(from, to, k) {
  const c = PIXI.Color ? new PIXI.Color(to).toNumber() : PIXI.utils.string2hex(to);
  const ch = (v, sh) => (v >> sh) & 255;
  const mix = sh => Math.round(ch(from, sh) + ((ch(c, sh) - ch(from, sh)) * k));
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

/* -------------------------------------------- */
/*  The player                                  */
/* -------------------------------------------- */

export class EmotionPlayer {
  /**
   * @param {object} view  the PuppetView: .body, .mover, .sprite, .geom
   * @param {object} anim  { tween, kick } from the renderer's animation loop
   */
  constructor(view, anim) {
    this.view = view;
    this.anim = anim;
    this.layer = new PIXI.Container();
    view.body.addChild(this.layer);                    // after the sprite: always in front of the puppet
    this.sprites = [];
    this.held = null;
    this.tweens = [];
    this.def = null;
  }

  /** Effect size and the head point, in body coordinates (the sprite stands at 0,0 on its bottom edge). */
  get metrics() {
    const g = this.view.geom ?? { w: 200, h: 300 };
    const size = Math.max(36, Math.min(120, g.h * 0.18));
    // PAT-46: at the detected top of the head when the face is known, else at the top of the picture.
    const hd = this.view.headInfo?.();
    if ( hd ) return { size, head: { x: hd.x, y: hd.top - (size * 0.1) }, side: { x: hd.x + (hd.w * 0.55) + (size * 0.2), y: hd.top + (size * 0.25) } };
    return { size, head: { x: 0, y: -g.h - (size * 0.1) }, side: { x: g.w * 0.28, y: -g.h + (size * 0.25) } };
  }

  /** Stop everything and put the puppet back to normal (<clear>, a new emotion, or the puppet leaving). */
  clear() {
    for ( const t of this.tweens ) t.cancelled = true;
    this.tweens = [];
    this.#stopDots();
    for ( const s of this.sprites ) s.destroy();
    this.sprites = [];
    this.held?.destroy();
    this.held = null;
    const m = this.view.mover;
    m.position.set(0, 0); m.rotation = 0; m.scale.set(1, 1);
    this.view.sprite.tint = 0xffffff;
    this.view.face?.setTint(0xffffff);
    this.#brightness(1);
    this.def = null;
    this.anim.kick();
  }

  /**
   * Show an emotion: play its effect 3 times then hold (play = true), or go straight to the held pose
   * (play = false: it already played, e.g. a late joiner or a puppet coming back, PAT-41a).
   */
  async show(def, { play = true } = {}) {
    this.clear();
    if ( !def ) return;
    this.def = def;
    if ( def.tint ) this.view.sprite.tint = lerpColor(0xffffff, def.tint.color, def.tint.strength ?? 0.3);
    this.view.face?.setTint(this.view.sprite.tint);      // face drawings share the picture's tint
    // Mad and Anger: their art (the vein) is already drawn on the face when the face expression shows, so the
    // copy by the head is left out (one vein, not two). Puppets with no face drawings still get it by the head.
    // "playing" (Naughty, PAT-47b): the face draws it only while the emotion plays; pinned, the held icon takes over.
    const artOnFace = !!def.faceDrawsArt && !!this.view.face?.face && !!game.settings.get(MOD, "faceExpression");
    const heldOnFace = artOnFace && (def.faceDrawsArt !== "playing");
    if ( !play ) {
      this.#persistentEnd(def);
      if ( !heldOnFace ) await this.#showHeld(def);
      return;
    }
    this.#puppetMotion(def);
    if ( !artOnFace ) await this.#playEffect(def);
    else if ( !heldOnFace ) this.#holdAfterPlays(def);
  }

  /** The effect's length without drawing it (the face drew it), then the pinned pose: the face settles, the held icon shows. */
  #holdAfterPlays(def) {
    const plays = def.plays ?? emotionsData().plays ?? 3;
    const total = (def.effect?.duration ?? 0.9) * 1000 * plays;
    const t = this.anim.tween({ duration: total, ease: k => k, update: () => {},
      done: () => { if ( t.cancelled || (this.def !== def) ) return; this.view.face?.toHeld?.(); this.#showHeld(def); } });
    this.tweens.push(t);
  }

  async #texture(src) {
    try { return await foundry.canvas.loadTexture(src); }
    catch(err) { console.warn(`${MOD} | Could not load emotion art ${src}`, err); return null; }
  }

  async #playEffect(def) {
    const tex = await this.#texture(def.effect.art);
    if ( !tex || (this.def !== def) ) return;
    const plays = def.plays ?? emotionsData().plays ?? 3;       // most emotions play 3 times; Sigh plays once, slower
    const dur = (def.effect.duration ?? 0.9) * 1000;
    const count = def.effect.count ?? 1;
    const motion = def.effect.motion;
    const orbit = def.effect.orbit ?? {};
    const { size } = this.metrics;
    // Orbit radius in effect sizes, from the data's fractions of the puppet width.
    const g = this.view.geom ?? { w: 200 };
    const orbitSizes = { ...orbit, rxSizes: ((orbit.rx ?? 0.42) * g.w) / size, rySizes: ((orbit.ry ?? 0.09) * g.w) / size };
    for ( let i = 0; i < count; i++ ) {
      const s = new PIXI.Sprite(tex);
      s.anchor.set(0.5);
      s.alpha = 0;
      this.#addDots(s, def);
      this.layer.addChild(s);
      this.sprites.push(s);
    }
    const stagger = motion === "floatUp" ? (dur / count / 2) : 0;
    const total = (dur * plays) + (stagger * (count - 1));
    const t = this.anim.tween({
      duration: total, ease: k => k,
      update: k => {
        if ( t?.cancelled ) return;
        const { size: sz, head: hd } = this.metrics;     // follows resizes
        const ms = k * total;
        this.sprites.forEach((sp, i) => {
          const local = ms - (i * stagger);
          if ( (local < 0) || (local > dur * plays) ) { sp.alpha = 0; return; }
          const ph = (local % dur) / dur;
          const p = effectPose(motion, ph, i, count, orbitSizes);
          sp.position.set(hd.x + (p.x * sz), hd.y + (p.y * sz));
          sp.width = sp.height = sz * p.s;
          sp.alpha = p.a;
        });
      },
      done: () => {
        if ( t.cancelled ) return;
        for ( const sp of this.sprites ) sp.destroy();
        this.sprites = [];
        this.view.face?.toHeld?.();                      // PAT-47b: the face settles into its pinned pose too
        this.#showHeld(def);
      }
    });
    this.tweens.push(t);
  }

  async #showHeld(def) {
    const tex = await this.#texture(def.held);
    if ( !tex || (this.def !== def) ) return;
    this.held = new PIXI.Sprite(tex);
    this.held.def = def;
    this.#addDots(this.held, def);
    this.layer.addChild(this.held);
    this.relayout();
    this.anim.kick();
  }

  /**
   * Keep the held pose by the head when the puppet is resized or the sidebar moves. Most sit small beside the
   * head; one with heldAt "head" sits on top of it (Rage's cloud, its smoke ring round the top of the head).
   */
  relayout() {
    if ( !this.held ) return;
    const { size, side, head } = this.metrics;
    const def = this.held.def;
    if ( def?.heldAt === "head" ) {
      // Where the eruption (effect motion "erupt") ends, so the cloud doesn't jump when the plays finish.
      const k = def.heldSize ?? 1.5;
      this.held.anchor.set(0.5);
      this.held.width = this.held.height = size * k;
      this.held.position.set(head.x, head.y + ((0.3 - (0.55 * k)) * size));
      return;
    }
    this.held.anchor.set(0.5);
    this.held.width = this.held.height = size * 0.7;
    const off = def?.heldOffset ?? { x: 0, y: 0 };        // in effect sizes: + x = further out from the head, - y = higher
    this.held.position.set(side.x + ((off.x ?? 0) * size), side.y + ((off.y ?? 0) * size));
  }

  #puppetMotion(def) {
    const m = PUPPET_MOTIONS[def.puppetMotion];
    if ( !m ) return;
    const total = m.ms * m.n;
    const t = this.anim.tween({
      duration: total, ease: k => k,
      update: k => {
        if ( t?.cancelled ) return;
        const ph = m.persist ? k : ((k * m.n) % 1);
        this.#applyPose(m.f(ph));
      },
      done: () => {
        if ( t.cancelled ) return;
        if ( m.persist ) this.#applyPose(m.f(1));
        else this.#applyPose({});
      }
    });
    this.tweens.push(t);
  }

  /** Persistent motions (droop, lean, slump) go straight to their end pose when no play is shown. */
  #persistentEnd(def) {
    const m = PUPPET_MOTIONS[def.puppetMotion];
    if ( m?.persist ) this.#applyPose(m.f(1));
  }

  #applyPose({ x = 0, y = 0, r = 0, s = 1, sy = 1, b = 1 }) {
    const k = (this.view.geom?.h ?? 300) / 300;          // motions are tuned for a 300 px puppet
    const mv = this.view.mover;
    mv.position.set(x * k, y * k);
    mv.rotation = r * DEG;
    mv.scale.set(s, s * sy);
    this.#brightness(b);
  }

  #brightness(v) {
    const sp = this.view.sprite;
    if ( (v === 1) || !ColorMatrix ) {
      if ( this.cm ) { sp.filters = (sp.filters ?? []).filter(f => f !== this.cm); this.cm = null; this.view.face?.setBrightnessFilter(null); }
      return;
    }
    if ( !this.cm ) { this.cm = new ColorMatrix(); sp.filters = [...(sp.filters ?? []), this.cm]; }
    this.cm.brightness(v, false);
    this.view.face?.setBrightnessFilter(this.cm);        // the face flashes with the picture
  }

  /**
   * Thinking's "…": three dots in its thought bubble, drawn here (not in the art) so they can bounce and light up
   * one after another like a loading indicator, for as long as the bubble shows. Placed in the art's 128-unit frame.
   */
  #addDots(sprite, def) {
    const spec = def.loadingDots;
    if ( !spec ) return;
    const k = (sprite.texture.orig?.width || 128) / 128;   // art units → texture pixels (the sprite's own scale does the rest)
    this.dots ??= [];
    spec.x.forEach((x, i) => {
      const g = new PIXI.Graphics().beginFill(0x3a2a1f, 1).drawCircle(0, 0, (spec.r ?? 4.5) * k).endFill();
      g.position.set((x - 64) * k, (spec.y - 64) * k);
      g.p = { i, y0: g.y, lift: 4 * k };
      sprite.addChild(g);
      this.dots.push(g);
    });
    this.dotsTicker ??= this.anim.tween({ duration: Number.MAX_SAFE_INTEGER, ease: q => q, update: () => this.#tickDots() });
  }

  #tickDots() {
    const t = performance.now() / 1000;
    this.dots = this.dots.filter(g => !g.destroyed);
    if ( !this.dots.length ) { this.#stopDots(); return; }
    for ( const g of this.dots ) {
      const ph = (((t / 1.2) - (g.p.i * 0.18)) % 1 + 1) % 1;   // a wave running left to right every 1.2 s
      const up = ph < 0.3 ? Math.sin((Math.PI * ph) / 0.3) : 0;
      g.y = g.p.y0 - (up * g.p.lift);
      g.alpha = 0.35 + (0.65 * up);
    }
  }

  #stopDots() {
    if ( this.dotsTicker ) this.anim.untween?.(this.dotsTicker);
    this.dotsTicker = null;
    this.dots = [];
  }

  destroy() {
    for ( const t of this.tweens ) t.cancelled = true;
    this.tweens = [];
    this.#stopDots();
  }
}
