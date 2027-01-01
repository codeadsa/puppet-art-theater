// Backdrop effects (PAT-67): ambience drawn over the backdrop and behind the puppets, saved with each
// backdrop and shown only while that backdrop is on screen. Each effect fades in and out; the moving
// ones keep the stage redrawing every frame while they're on (a per-player setting can switch them off).
// Effects: Red tint, Darken, Bloom, Fog, Ghost fog, Smoke, Rain, Fire, Ash, Fireflies, each at a degree
// (1 light · 2 middle · 3 strong) that scales whatever fits it: strength, thickness, how many.
import { PANELS, choiceValue, parseChoice } from "./fx-panels.js";
import { thunderFor } from "./filter-sounds.js";

const easeInOut = p => (p < 0.5 ? 4 * (p ** 3) : 1 - (((-2 * p) + 2) ** 3) / 2);
const rand = (a, b) => a + (Math.random() * (b - a));
/** The value for a degree (1 light · 2 middle · 3 strong). */
const lvl = (d, light, middle, strong) => [light, middle, strong][Math.max(1, Math.min(3, d || 2)) - 1];

/** Windy and Flurry degrees: 1 gentle left→right · 2 gentle right→left · 3 strong left→right · 4 strong right→left. */
const windOf = d => ({ dir: ((d === 2) || (d === 4)) ? -1 : 1, strong: d >= 3 });

/**
 * Gusts: a slow swell and lull of the wind (about 0.7× to 1.4×), worked out from the clock alone, so every
 * effect blown by it at the same moment gusts together.
 */
function gust(t, strong) {
  const g = (0.5 * Math.sin(t * 0.37)) + (0.3 * Math.sin((t * 0.91) + 1.3)) + (0.2 * Math.sin((t * 2.1) + 0.4));
  return 1 + (g * (strong ? 0.42 : 0.3));
}

/** A soft round dot (canvas radial gradient) as a texture. */
function dotTexture(size, stops) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for ( const [at, colour] of stops ) g.addColorStop(at, colour);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return PIXI.Texture.from(c);
}

/** A thin falling streak (rain). */
function streakTexture() {
  const c = document.createElement("canvas");
  c.width = 4; c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, "rgba(210,225,255,0)");
  g.addColorStop(1, "rgba(210,225,255,0.85)");
  ctx.fillStyle = g;
  ctx.fillRect(1, 0, 2, 64);
  return PIXI.Texture.from(c);
}

/** A vertical fade (bottom-heavy), e.g. so fog thickens toward the ground. */
function fadeTexture(stops) {
  const c = document.createElement("canvas");
  c.width = 4; c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  for ( const [at, colour] of stops ) g.addColorStop(at, colour);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  return PIXI.Texture.from(c);
}

let textures = null;
function tex() {
  textures ??= {
    ember: dotTexture(32, [[0, "rgba(255,240,200,1)"], [0.25, "rgba(255,170,60,0.95)"], [0.6, "rgba(255,90,20,0.35)"], [1, "rgba(255,60,0,0)"]]),
    ash: dotTexture(16, [[0, "rgba(200,200,200,0.9)"], [0.6, "rgba(150,150,150,0.5)"], [1, "rgba(120,120,120,0)"]]),
    puff: dotTexture(128, [[0, "rgba(255,255,255,0.55)"], [0.5, "rgba(255,255,255,0.25)"], [1, "rgba(255,255,255,0)"]]),
    flame: dotTexture(64, [[0, "rgba(255,200,90,0.9)"], [0.35, "rgba(255,120,30,0.7)"], [0.75, "rgba(220,50,10,0.25)"], [1, "rgba(180,20,0,0)"]]),
    fly: dotTexture(32, [[0, "rgba(255,255,220,1)"], [0.2, "rgba(220,255,120,0.9)"], [0.55, "rgba(170,255,80,0.3)"], [1, "rgba(120,255,60,0)"]]),
    streak: streakTexture(),
    fireGlow: fadeTexture([[0, "rgba(255,100,20,0)"], [0.6, "rgba(255,90,15,0.18)"], [1, "rgba(255,110,30,0.5)"]])
  };
  return textures;
}

/* -------------------------------------------- */
/*  The effects                                 */
/* -------------------------------------------- */

class Effect {
  constructor() { this.root = new PIXI.Container(); }
  get moving() { return false; }
  layout() {}
  tick() {}
  destroy() { this.root.destroy({ children: true }); }
}

/** Red tint: the backdrop washed red (multiplied, so darks stay dark). */
class TintRed extends Effect {
  constructor(ctx, d) {
    super();
    this.colour = lvl(d, 0xffb4ab, 0xff7a6e, 0xe0473b);   // Light red · Red · Dark red
    this.g = new PIXI.Graphics();
    this.g.blendMode = PIXI.BLEND_MODES.MULTIPLY;
    this.root.addChild(this.g);
  }
  layout(W, H) { this.g.clear().beginFill(this.colour, 1).drawRect(0, 0, W, H).endFill(); }
}

/**
 * A colour tint: the backdrop multiplied by a colour (darks stay dark). White-balance tints (warm, cool) also
 * add a touch of light in their colour, so the scene keeps its brightness and only its colour shifts.
 */
class Tint extends Effect {
  constructor(colour, lift = 0) {
    super();
    this.colour = colour;
    this.lift = lift;
    this.g = new PIXI.Graphics();
    this.g.blendMode = PIXI.BLEND_MODES.MULTIPLY;
    this.add = new PIXI.Graphics();
    this.add.blendMode = PIXI.BLEND_MODES.ADD;
    this.root.addChild(this.g, this.add);
  }
  layout(W, H) {
    this.g.clear().beginFill(this.colour, 1).drawRect(0, 0, W, H).endFill();
    this.add.clear();
    if ( this.lift ) this.add.beginFill(this.colour, this.lift).drawRect(0, 0, W, H).endFill();
  }
}
class TintWarm extends Tint { constructor(ctx, d) { super(lvl(d, 0xffeedd, 0xffdcb8, 0xffc690), lvl(d, 0.05, 0.08, 0.1)); } }   // Slightly warm · Warm · Very warm
class TintCool extends Tint { constructor(ctx, d) { super(lvl(d, 0xe6efff, 0xcfe0ff, 0xb5cdff), lvl(d, 0.05, 0.08, 0.1)); } }   // Slightly cool · Cool · Very cool
class TintBlue extends Tint { constructor(ctx, d) { super(lvl(d, 0xb8ccff, 0x8aa8ff, 0x5c7cf0)); } }                               // Light blue · Blue · Deep blue
class TintGreen extends Tint { constructor(ctx, d) { super(lvl(d, 0xc6efc0, 0x9ee094, 0x6cc463)); } }                              // Light green · Green · Deep green

/** Darken: the backdrop dimmed, so the puppets stand out (night, gloom). */
class Darken extends Effect {
  constructor(ctx, d) {
    super();
    this.alpha = lvl(d, 0.25, 0.45, 0.65);                // Dim · Dark · Very dark
    this.g = new PIXI.Graphics();
    this.root.addChild(this.g);
  }
  layout(W, H) { this.g.clear().beginFill(0x000000, this.alpha).drawRect(0, 0, W, H).endFill(); }
}

/** Ash: glowing embers and grey ash flakes drifting up from below, swaying, fading near the top. */
class Ash extends Effect {
  constructor(ctx, d) { super(); this.n = lvl(d, 50, 110, 190); }   // Light · Ash · Heavy
  get moving() { return true; }
  layout(W, H) {
    this.W = W; this.H = H;
    const want = Math.round(this.n * Math.max(0.6, W / 1920));
    while ( this.root.children.length < want ) this.root.addChild(this.#spawn(new PIXI.Sprite(), true));
    while ( this.root.children.length > want ) this.root.children.at(-1).destroy();
  }
  #spawn(s, anywhere = false) {
    const ember = Math.random() < 0.4;
    s.texture = ember ? tex().ember : tex().ash;
    s.anchor.set(0.5);
    s.blendMode = ember ? PIXI.BLEND_MODES.ADD : PIXI.BLEND_MODES.NORMAL;
    const size = ember ? rand(8, 18) : rand(4, 9);
    s.width = s.height = size;
    s.p = {
      ember, x0: rand(0, this.W), y: anywhere ? rand(0, this.H) : this.H + rand(0, 60),
      speed: rand(25, 75) * (ember ? 1.2 : 0.8), sway: rand(10, 40), freq: rand(0.3, 0.9), phase: rand(0, Math.PI * 2),
      flicker: rand(2, 6)
    };
    return s;
  }
  tick(dt, t) {
    const wind = this.windX ?? 0;                         // blown by Windy or Flurry
    for ( const s of this.root.children ) {
      const p = s.p;
      p.y -= p.speed * dt;
      p.x0 += wind * (p.ember ? 70 : 55) * dt;
      if ( p.x0 > this.W + 60 ) p.x0 -= this.W + 120;
      else if ( p.x0 < -60 ) p.x0 += this.W + 120;
      if ( p.y < -20 ) this.#spawn(s);
      s.x = p.x0 + (Math.sin((t * p.freq) + p.phase) * p.sway);
      s.y = p.y;
      const fadeTop = Math.min(1, p.y / (this.H * 0.35));          // fade out toward the top
      const fadeIn = Math.min(1, (this.H - p.y) / 80);              // and in just above the bottom
      const flick = p.ember ? 0.7 + (0.3 * Math.sin((t * p.flicker) + p.phase)) : 0.8;
      s.alpha = Math.max(0, fadeTop * fadeIn * flick);
    }
  }
}

/**
 * Bloom glow: the bright parts of the backdrop softly glow and bleed light. A blurred copy of the backdrop
 * (the one made for Bokeh), cut down to its highlights and added on top.
 */
class Bloom extends Effect {
  constructor(ctx, d) {
    const [alpha, k, off] = lvl(d, [0.45, 2.0, -0.7], [0.6, 2.1, -0.62], [0.75, 2.2, -0.55]);   // Soft · Bloom · Glow
    super();
    this.ctx = ctx;
    this.s = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.s.blendMode = PIXI.BLEND_MODES.ADD;
    this.s.alpha = alpha;
    const CM = PIXI.ColorMatrixFilter ?? PIXI.filters?.ColorMatrixFilter;
    if ( CM ) {
      // Keep only the highlights: scale up and shift down, so mid and dark tones go to black.
      const cm = new CM();
      cm.matrix = [k, 0, 0, 0, off, 0, k, 0, 0, off, 0, 0, k, 0, off, 0, 0, 0, 1, 0];
      cm.blendMode = PIXI.BLEND_MODES.ADD;               // with a filter, the filter's blend mode is what adds it on top
      this.s.filters = [cm];
    }
    this.root.addChild(this.s);
    this.refresh();
  }
  /** The backdrop changed (or finished arriving): use its blurred copy. */
  refresh() {
    const t = this.ctx.backdropBlur?.();
    this.s.visible = !!t;
    if ( t ) { this.s.texture = t; this.s.scale.set(2); }  // the copy is half size
  }
  layout() { this.refresh(); }
}


/* ---- Volumetric fog: cloud noise drawn live on the graphics card (a shader) ---- */

const FOG_VERT = `
precision mediump float;
attribute vec2 aVertexPosition;
attribute vec2 aUvs;
uniform mat3 translationMatrix;
uniform mat3 projectionMatrix;
varying vec2 vUv;
void main() {
  vUv = aUvs;
  gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
}`;

// Domain-warped fractal noise: layers of noise bending each other, drifting at different speeds, so it
// billows, thins, thickens and curls. Denser toward the ground (uv.y = 1 at the bottom).
const FOG_FRAG = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform vec3 uColor;
uniform float uDensity;
uniform float uReach;
uniform float uFloor;
uniform float uScale;
uniform vec2 uDrift;
uniform float uAlpha;
uniform float uWind;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, amp = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for ( int i = 0; i < 5; i++ ) { v += amp * noise(p); p = m * p; amp *= 0.5; }
  return v;
}
void main() {
  vec2 p = vUv * vec2(uRes.x / uRes.y, 1.0) * uScale;
  p.x -= uWind;                                        // blown sideways by Windy or Flurry
  float t = uTime;
  vec2 q = vec2(fbm(p + uDrift * t * 0.5), fbm(p + vec2(5.2, 1.3) - uDrift.yx * t * 0.35));
  vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) + uDrift * t * 0.8), fbm(p + 2.0 * q + vec2(8.3, 2.8)));
  float n = fbm(p + 2.2 * r + uDrift * t);
  float cloud = smoothstep(0.25, 0.85, n);
  float ground = uFloor + (1.0 - uFloor) * smoothstep(1.0 - uReach, 1.0, vUv.y);
  float a = clamp(cloud * ground * uDensity, 0.0, 1.0) * uAlpha;
  vec3 col = uColor * (0.85 + 0.3 * n);               // a little light and shade inside the cloud
  gl_FragColor = vec4(col * a, a);                    // premultiplied
}`;

// Smoke: rising plumes. A few columns along the bottom, each narrow at its base, widening and swaying as
// it climbs; inside them the noise is stretched upward into twisting ribbons; clear air between them.
const SMOKE_FRAG = FOG_FRAG.replace("void main() {", `
uniform float uPlumes;
uniform float uSeed;
uniform float uLean;
float plumes(vec2 uv, float t) {
  float h = 1.0 - uv.y;                                // 0 at the bottom, 1 at the top
  float m = 0.0;
  for ( int i = 0; i < 7; i++ ) {
    float fi = float(i);
    if ( fi >= uPlumes ) break;
    float cx = (fi + 0.5) / uPlumes + 0.09 * sin(fi * 7.3 + uSeed) + 0.03 * sin(t * 0.25 + fi * 1.7);
    float sway = (0.05 * sin(h * 5.0 - t * 0.7 + fi * 2.3) + 0.03 * sin(h * 11.0 - t * 1.1 + fi)) * h + uLean * h * (0.4 + 0.6 * h);   // the wind bends the plumes, most at the top
    float w = 0.025 + 0.13 * h;
    float dd = (uv.x - cx - sway) / w;
    m = max(m, exp(-dd * dd));
  }
  return m;
}
void main_unused() {`).replace(/void main_unused\(\) \{[\s\S]*$/, `
void main() {
  float t = uTime;
  vec2 p = vec2(vUv.x * (uRes.x / uRes.y) * uScale * 1.7, vUv.y * uScale * 0.55);   // stretched upward: ribbons
  p.x -= uWind * 1.7;
  vec2 q = vec2(fbm(p + uDrift * t * 0.6), fbm(p + vec2(5.2, 1.3) + uDrift * t * 0.4));
  float n = fbm(p + 2.4 * q + uDrift * t);
  float ribbons = smoothstep(0.38, 0.72, n);
  float plume = plumes(vUv, t);
  float top = smoothstep(0.0, 0.45, vUv.y);             // thins out before the top
  float a = clamp(plume * ribbons * top * uDensity, 0.0, 1.0) * uAlpha;
  vec3 col = uColor * (0.75 + 0.45 * n);
  gl_FragColor = vec4(col * a, a);
}`);

/** Fog: volumetric cloud noise that billows and drifts sideways, thicker toward the ground. */
class Fog extends Effect {
  constructor(ctx, d, { color = [0.88, 0.9, 0.93], density = 0.85, glow = false, drift = [0.05, 0.012], scale = 2.6, frag = FOG_FRAG, extra = {} } = {}) {
    super();
    this.uniforms = {
      uTime: Math.random() * 100, uRes: [1, 1], uColor: color, uAlpha: 1,
      uDensity: density * lvl(d, 0.6, 1, 1.45),           // Light fog · Fog · Thick fog
      uReach: lvl(d, 0.55, 0.7, 1.0),                     // how far up the picture it climbs
      uFloor: lvl(d, 0.0, 0.05, 0.2),                     // a thin veil higher up when thick
      uScale: scale, uDrift: drift, uWind: 0, ...extra
    };
    this.windK = 0.22;                                    // how far the wind carries it
    this.geom = new PIXI.Geometry()
      .addAttribute("aVertexPosition", [0, 0, 1, 0, 1, 1, 0, 1], 2)
      .addAttribute("aUvs", [0, 0, 1, 0, 1, 1, 0, 1], 2)
      .addIndex([0, 1, 2, 0, 2, 3]);
    this.mesh = new PIXI.Mesh(this.geom, PIXI.Shader.from(FOG_VERT, frag, this.uniforms));
    this.mesh.blendMode = glow ? PIXI.BLEND_MODES.ADD : PIXI.BLEND_MODES.NORMAL;
    this.pulse = 1;
    this.root.addChild(this.mesh);
  }
  get moving() { return true; }
  layout(W, H) {
    this.geom.getBuffer("aVertexPosition").update(new Float32Array([0, 0, W, 0, W, H, 0, H]));
    this.mesh.shader.uniforms.uRes = [W, H];
  }
  tick(dt) {
    const u = this.mesh.shader.uniforms;
    u.uTime += dt;
    u.uWind += (this.windX ?? 0) * this.windK * dt;     // Windy or Flurry carry it sideways
    u.uAlpha = this.mesh.worldAlpha * this.pulse;        // fades and Preview apply to the shader too
  }
}

/** Ghost fog: pale green, glowing fog that slowly pulses, with faint wisps curling upward. */
class GhostFog extends Fog {
  constructor(ctx, d) {
    super(ctx, d, { color: [0.36, 1.0, 0.69], density: 0.75, glow: true, drift: [0.03, -0.02], scale: 2.2 });   // Faint · Ghost fog · Thick
    this.nWisps = lvl(d, 7, 14, 24);
    this.wisps = new PIXI.Container();
    this.root.addChild(this.wisps);
  }
  layout(W, H) {
    super.layout(W, H);
    this.W = W; this.H = H;
    const want = Math.round(this.nWisps * Math.max(0.6, W / 1920));
    while ( this.wisps.children.length < want ) this.wisps.addChild(this.#spawn(new PIXI.Sprite(tex().puff), true));
    while ( this.wisps.children.length > want ) this.wisps.children.at(-1).destroy();
  }
  #spawn(s, anywhere = false) {
    s.anchor.set(0.5);
    s.tint = 0xa6ffd8;
    s.blendMode = PIXI.BLEND_MODES.ADD;
    s.p = { x0: rand(0, this.W), y: anywhere ? rand(this.H * 0.4, this.H) : this.H + 40, speed: rand(12, 28), sway: rand(20, 60),
      freq: rand(0.2, 0.5), phase: rand(0, Math.PI * 2), size: rand(60, 140) };
    return s;
  }
  tick(dt, t) {
    super.tick(dt, t);
    const pulse = 0.75 + (0.25 * Math.sin(t * 0.8));
    this.pulse = pulse;                                  // the fog itself pulses (shader), the wisps too
    for ( const s of this.wisps.children ) {
      const p = s.p;
      p.y -= p.speed * dt;
      p.x0 += (this.windX ?? 0) * 35 * dt;
      if ( p.y < this.H * 0.25 ) this.#spawn(s);
      const life = Math.min(1, (this.H - p.y) / (this.H * 0.5));   // grows as it rises
      s.x = p.x0 + (Math.sin((t * p.freq) + p.phase) * p.sway);
      s.y = p.y;
      s.width = p.size * (0.6 + life); s.height = p.size * (0.9 + (life * 0.8));
      s.alpha = 0.45 * Math.sin(Math.PI * Math.min(1, life)) * pulse;
    }
  }
}

/** Smoke: dense, dark ribbons of smoke rising in a few swaying plumes, with clear air between them. */
class Smoke extends Fog {
  constructor(ctx, d) {
    super(ctx, d, { color: [0.3, 0.28, 0.27], density: 1, drift: [0.01, 0.16], scale: 2.4, frag: SMOKE_FRAG,
      extra: { uPlumes: lvl(d, 2, 4, 6), uSeed: Math.random() * 10, uLean: 0 } });   // Light · Smoke · Heavy
    this.mesh.shader.uniforms.uDensity = lvl(d, 1.1, 1.45, 1.8);
    this.windK = 0.1;
  }
  tick(dt, t) {
    super.tick(dt, t);
    this.mesh.shader.uniforms.uLean = Math.max(-0.7, Math.min(0.7, (this.windX ?? 0) * 0.26));   // the plumes bend with the wind
  }
}

/** Rain: thin slanted streaks falling fast. */
class Rain extends Effect {
  constructor(ctx, d) { super(); this.n = lvl(d, 100, 260, 480); this.pace = lvl(d, 0.8, 1, 1.25); }   // Drizzle · Rain · Downpour
  get moving() { return true; }
  layout(W, H) {
    this.W = W; this.H = H;
    const want = Math.round(this.n * Math.max(0.5, W / 1920));
    while ( this.root.children.length < want ) this.root.addChild(this.#spawn(new PIXI.Sprite(tex().streak), true));
    while ( this.root.children.length > want ) this.root.children.at(-1).destroy();
  }
  #spawn(s, anywhere = false) {
    s.anchor.set(0.5, 1);
    const near = Math.random();
    const slant = this.slant ?? 0.18;                     // slanted, falling to the left (the wind can turn it)
    s.p = { x: (rand(-0.1, 1.1) + (slant * 0.6)) * this.W, y: anywhere ? rand(-this.H * 0.2, this.H) : rand(-120, -20), speed: (700 + (near * 600)) * this.pace };
    s.height = 28 + (near * 38);
    s.width = 1.5 + (near * 1.5);
    s.alpha = 0.25 + (near * 0.45);
    return s;
  }
  tick(dt) {
    // Windy or Flurry drive the rain sideways: the slant follows the wind (gentle: a lean, strong: lashing).
    this.slant = Math.max(-0.85, Math.min(0.85, 0.18 - ((this.windX ?? 0) * 0.3)));
    for ( const s of this.root.children ) {
      const p = s.p;
      p.y += p.speed * dt;
      p.x -= p.speed * this.slant * dt;
      if ( p.y > this.H + 40 ) this.#spawn(s);
      else if ( p.x < -this.W * 0.3 ) p.x += this.W * 1.6;
      else if ( p.x > this.W * 1.3 ) p.x -= this.W * 1.6;
      s.rotation = this.slant;
      s.x = p.x; s.y = p.y;
    }
  }
}

/** Fire: a flickering orange glow along the bottom with tongues of flame licking upward. */
class Fire extends Effect {
  constructor(ctx, d) {
    super();
    this.n = lvl(d, 70, 140, 220);                       // Low · Fire · Blaze
    this.reachK = lvl(d, 0.7, 1, 1.45);
    this.glowK = lvl(d, 0.6, 1, 1.3);
    this.glow = new PIXI.Sprite(tex().fireGlow);
    this.glow.blendMode = PIXI.BLEND_MODES.ADD;
    this.flames = new PIXI.Container();
    this.root.addChild(this.glow, this.flames);
  }
  get moving() { return true; }
  layout(W, H) {
    this.W = W; this.H = H;
    this.glow.width = W; this.glow.height = H * 0.45; this.glow.y = H * 0.55;
    const want = Math.round(this.n * Math.max(0.6, W / 1920));
    while ( this.flames.children.length < want ) this.flames.addChild(this.#spawn(new PIXI.Sprite(tex().flame), true));
    while ( this.flames.children.length > want ) this.flames.children.at(-1).destroy();
  }
  #spawn(s, anywhere = false) {
    s.anchor.set(0.5);
    s.blendMode = PIXI.BLEND_MODES.ADD;
    const reach = rand(0.08, 0.26) * this.H * this.reachK;   // how high this tongue licks
    s.p = { x: rand(-0.05, 1.05) * this.W, h0: this.H + 10, reach, t: anywhere ? rand(0, 1) : 0, dur: rand(0.6, 1.2), size: rand(30, 70), sway: rand(-15, 15) };
    return s;
  }
  tick(dt, t) {
    this.glow.alpha = (0.8 + (0.2 * Math.sin(t * 9)) + (0.1 * Math.sin(t * 23))) * this.glowK;
    for ( const s of this.flames.children ) {
      const p = s.p;
      p.t += dt / p.dur;
      if ( p.t >= 1 ) { this.#spawn(s); continue; }
      s.x = p.x + (p.sway * p.t) + (Math.sin((t * 6) + p.x) * 6) + ((this.windX ?? 0) * p.reach * 0.35 * p.t);   // flames lean in the wind
      s.y = p.h0 - (p.reach * p.t);
      s.width = p.size * 0.55 * (1 - (p.t * 0.75));     // narrow tongues that taper as they rise
      s.height = p.size * (2.4 - (p.t * 1.2));
      s.alpha = Math.sin(Math.PI * p.t) * 0.6;
    }
  }
}

/** Fireflies: small yellow-green lights wandering slowly and pulsing on and off. */
class Fireflies extends Effect {
  constructor(ctx, d) { super(); this.n = lvl(d, 18, 45, 90); }   // Few · Fireflies · Swarm
  get moving() { return true; }
  layout(W, H) {
    this.W = W; this.H = H;
    const want = Math.round(this.n * Math.max(0.6, W / 1920));
    while ( this.root.children.length < want ) this.root.addChild(this.#spawn(new PIXI.Sprite(tex().fly)));
    while ( this.root.children.length > want ) this.root.children.at(-1).destroy();
  }
  #spawn(s) {
    s.anchor.set(0.5);
    s.blendMode = PIXI.BLEND_MODES.ADD;
    s.width = s.height = rand(10, 20);
    s.p = { cx: rand(0, this.W), cy: rand(this.H * 0.3, this.H * 0.95), rx: rand(30, 120), ry: rand(15, 60),
      fx: rand(0.05, 0.2), fy: rand(0.07, 0.25), ph: rand(0, Math.PI * 2), blink: rand(0.4, 1.2), drift: rand(-8, 8) };
    return s;
  }
  tick(dt, t) {
    for ( const s of this.root.children ) {
      const p = s.p;
      p.cx += (p.drift + ((this.windX ?? 0) * 30)) * dt;  // blown along by the wind, wrapping round
      if ( this.windX && (p.cx > this.W + 150) ) p.cx -= this.W + 300;
      else if ( this.windX && (p.cx < -150) ) p.cx += this.W + 300;
      else if ( (p.cx < -150) || (p.cx > this.W + 150) ) p.drift = -p.drift;
      s.x = p.cx + (Math.sin((t * p.fx * Math.PI * 2) + p.ph) * p.rx);
      s.y = p.cy + (Math.sin((t * p.fy * Math.PI * 2) + (p.ph * 1.7)) * p.ry);
      const glow = Math.max(0, Math.sin((t * p.blink * Math.PI * 2) + p.ph));
      s.alpha = 0.15 + (0.85 * (glow ** 3));              // mostly dim, with soft flashes
    }
  }
}

/* ---- More ongoing effects ---- */

/** Canvas helper: a texture from a drawing function. */
function drawTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  return PIXI.Texture.from(c);
}

let more = null;
function moreTex() {
  more ??= {
    petal: drawTexture(32, 22, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w * 0.4, h * 0.45, 1, w / 2, h / 2, w / 2);
      g.addColorStop(0, "rgba(255,245,248,1)"); g.addColorStop(0.6, "rgba(255,190,210,1)"); g.addColorStop(1, "rgba(240,140,175,0.9)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(2, h / 2); ctx.quadraticCurveTo(w * 0.35, 0, w - 4, h * 0.25); ctx.lineTo(w - 1, h * 0.5); ctx.lineTo(w - 4, h * 0.75);
      ctx.quadraticCurveTo(w * 0.35, h, 2, h / 2); ctx.fill();
    }),
    leaf: drawTexture(40, 24, (ctx, w, h) => {
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.moveTo(2, h / 2); ctx.quadraticCurveTo(w * 0.45, -h * 0.2, w - 2, h / 2); ctx.quadraticCurveTo(w * 0.45, h * 1.2, 2, h / 2); ctx.fill();
      ctx.save();
      ctx.clip();                                         // the veins stay inside the leaf
      ctx.strokeStyle = "rgba(205,205,205,1)"; ctx.lineWidth = 1.2;   // a slightly darker shade of the leaf's own colour once tinted
      ctx.beginPath(); ctx.moveTo(2, h / 2); ctx.lineTo(w - 4, h / 2); ctx.stroke();
      for ( let i = 1; i < 5; i++ ) { const x = (w * i) / 5.5; ctx.beginPath(); ctx.moveTo(x, h / 2); ctx.lineTo(x + 5, h * 0.18); ctx.moveTo(x, h / 2); ctx.lineTo(x + 5, h * 0.82); ctx.stroke(); }
      ctx.restore();
    }),
    maple: drawTexture(48, 52, (ctx, w, h) => {
      // Five pointed lobes (one at the top), serrated edges, a stem at the bottom; veins out to each tip.
      const cx = w / 2, cy = h * 0.46, R = w * 0.47;
      const shape = new Path2D();
      for ( let i = 0; i <= 200; i++ ) {
        const a = (i / 200) * Math.PI * 2;
        const lobe = Math.pow(Math.abs(Math.cos(2.5 * (a + (Math.PI / 2)))), 0.55);
        const gap = (Math.sin(a) > 0.93) ? 0.75 : 1;        // a small notch at the bottom (canvas y points down), where the stem joins
        const r = R * ((0.38 + (0.62 * lobe)) * gap) * (1 + (0.07 * Math.sin(a * 22)));
        const x = cx + (Math.cos(a) * r), y = cy + (Math.sin(a) * r);
        if ( i ) shape.lineTo(x, y); else shape.moveTo(x, y);
      }
      shape.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill(shape);
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 1, h - 1); ctx.stroke();   // the stem
      ctx.save();
      ctx.clip(shape);
      ctx.strokeStyle = "rgba(205,205,205,1)"; ctx.lineWidth = 1.1;
      for ( let k = 0; k < 5; k++ ) {
        const a = -Math.PI / 2 + (k * (Math.PI * 2) / 5);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (Math.cos(a) * R), cy + (Math.sin(a) * R)); ctx.stroke();
      }
      ctx.restore();
    }),
    flake: dotTexture(24, [[0, "rgba(255,255,255,1)"], [0.4, "rgba(255,255,255,0.8)"], [1, "rgba(255,255,255,0)"]]),
    bubble: drawTexture(32, 32, (ctx, w, h) => {
      ctx.strokeStyle = "rgba(220,250,255,0.85)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.beginPath(); ctx.arc(w * 0.35, h * 0.32, 3, 0, Math.PI * 2); ctx.fill();
    }),
    vignette: drawTexture(512, 512, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.72);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.6, "rgba(0,0,0,0.55)"); g.addColorStop(1, "rgba(0,0,0,1)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }),
    beam: drawTexture(64, 512, (ctx, w, h) => {
      const gx = ctx.createLinearGradient(0, 0, w, 0);
      gx.addColorStop(0, "rgba(255,244,210,0)"); gx.addColorStop(0.5, "rgba(255,244,210,1)"); gx.addColorStop(1, "rgba(255,244,210,0)");
      ctx.fillStyle = gx; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "destination-in";
      const gy = ctx.createLinearGradient(0, 0, 0, h);
      gy.addColorStop(0, "rgba(0,0,0,0.9)"); gy.addColorStop(0.7, "rgba(0,0,0,0.4)"); gy.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gy; ctx.fillRect(0, 0, w, h);
    }),
    grain: drawTexture(256, 256, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for ( let i = 0; i < img.data.length; i += 4 ) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      ctx.putImageData(img, 0, 0);
    })
  };
  return more;
}

/** Things drifting down (petals, leaves, snow): swaying, tumbling, flipping, blown by a breeze, wrapping round. */
class Falling extends Effect {
  constructor({ texture, n, size, speed, wind, spin = 0, flip = 0, tints = null, alpha = 1, sway = 30, flutter = [] }) {
    super();
    const textures = Array.isArray(texture) ? texture : [texture];   // several shapes mixed (e.g. leaves and maple leaves)
    Object.assign(this, { textures, n, size, speed, wind, spin, flip, tints, alpha, swayAmp: sway, flutter: new Set(flutter) });
  }
  get moving() { return true; }
  layout(W, H) {
    this.W = W; this.H = H;
    const want = Math.round(this.n * Math.max(0.6, W / 1920));
    while ( this.root.children.length < want ) this.root.addChild(this.#spawn(new PIXI.Sprite(this.textures[0]), true));
    while ( this.root.children.length > want ) this.root.children.at(-1).destroy();
  }
  #spawn(s, anywhere = false) {
    s.anchor.set(0.5);
    s.texture = this.textures[Math.floor(Math.random() * this.textures.length)];
    s.scale.set(1);
    const near = Math.random();                            // nearer = bigger and faster
    s.base = this.size[0] + ((this.size[1] - this.size[0]) * near);
    s.width = s.base; s.height = s.base * (s.texture.height / s.texture.width);
    s.sx = s.scale.x;                                      // its width scale, for the flip
    if ( this.tints ) s.tint = this.tints[Math.floor(Math.random() * this.tints.length)];
    s.alpha = this.alpha * (0.6 + (0.4 * near));
    const rising = this.speed < 0;                         // bubbles rise instead of fall
    s.p = { x: (rand(-0.2, 1.1) - ((this.windX ?? 0) * 0.2)) * this.W, y: anywhere ? rand(-0.1, 1) * this.H : (rising ? this.H + rand(20, 80) : rand(-80, -20)), v: this.speed * (0.6 + (0.6 * near)),
      sway: rand(0.5, 1) * this.swayAmp, f: rand(0.4, 1.2), ph: rand(0, Math.PI * 2), rot: rand(-1, 1) * this.spin, fl: rand(0.6, 1.4) * this.flip };
    s.rotation = rand(0, Math.PI * 2);
    // Fluttering shapes (maple leaves) swing like a pendulum instead of drifting.
    s.p.flutter = this.flutter.has(s.texture);
    if ( s.p.flutter ) Object.assign(s.p, { swing: rand(0, Math.PI * 2), rate: rand(1.6, 2.6), amp: rand(30, 70), tilt: rand(0.5, 0.8), rot0: rand(-0.4, 0.4) });
    return s;
  }
  tick(dt, t) {
    const blow = (this.windX ?? 0) * 70;                  // Windy or Flurry push them along (px/s at full wind)
    for ( const s of this.root.children ) {
      const p = s.p;
      p.x += blow * (0.6 + (0.6 * (p.v / Math.max(1, Math.abs(this.speed))))) * dt;
      if ( p.x > this.W + 120 ) p.x -= this.W + 240;      // blown off one side: back in on the other
      else if ( p.x < -120 ) p.x += this.W + 240;
      if ( p.flutter ) {
        // Rocks side to side, tilting with each swing; drops fastest mid-swing, nearly hangs at each end.
        p.swing += p.rate * dt;
        p.y += p.v * (0.25 + (1.05 * Math.abs(Math.cos(p.swing)))) * dt;
        p.x += this.wind * p.v * 0.6 * dt;
        if ( (p.y > this.H + 40) || (p.x < -120) || (p.x > this.W + 120) ) { this.#spawn(s); continue; }
        s.x = p.x + (Math.sin(p.swing) * p.amp);
        s.y = p.y - (Math.abs(Math.sin(p.swing)) * p.amp * 0.18);   // a little lift at the ends of the swing
        s.rotation = p.rot0 + (Math.cos(p.swing) * p.tilt);
        s.scale.x = s.sx * (0.75 + (0.25 * Math.cos(p.swing * 2)));
        continue;
      }
      p.y += p.v * dt;
      p.x += this.wind * p.v * dt;
      if ( (p.y > this.H + 40) || (p.y < -100) || (p.x < -120) || (p.x > this.W + 120) ) { this.#spawn(s); continue; }
      s.x = p.x + (Math.sin((t * p.f) + p.ph) * p.sway);
      s.y = p.y;
      s.rotation += p.rot * dt;
      if ( p.fl ) s.scale.x = s.sx * Math.cos((t * p.fl) + p.ph);   // tumbling: seen edge-on, then face-on
    }
  }
}

class Petals extends Falling {   // Few · Petals · Flurry
  constructor(ctx, d) { super({ texture: moreTex().petal, n: lvl(d, 25, 60, 130), size: [10, 22], speed: 55, wind: 0.45, spin: 1.5, flip: 2.2, alpha: 0.95, sway: 40 }); }
}
class Leaves extends Falling {   // Few · Leaves · Gusting
  constructor(ctx, d) {
    super({ texture: [moreTex().leaf, moreTex().maple], n: lvl(d, 14, 32, 60), size: [18, 34], speed: 70, wind: lvl(d, 0.3, 0.45, 0.9), spin: 2.2, flip: 2.6,
      tints: [0xd2691e, 0xe8a33d, 0xb8432a, 0x8c5a2b, 0xf0c04a], alpha: 0.95, sway: 50, flutter: [moreTex().maple] });
  }
}
class Snow extends Falling {     // Light snow · Snow · Blizzard
  constructor(ctx, d) {
    super({ texture: moreTex().flake, n: lvl(d, 90, 220, 480), size: lvl(d, [3, 8], [3, 10], [4, 13]), speed: lvl(d, 45, 60, 150),
      wind: lvl(d, 0.1, 0.15, 1.1), alpha: 0.9, sway: lvl(d, 25, 30, 12) });
  }
}

/** Vignette: darkened edges that draw the eye to the middle. */
class Vignette extends Effect {
  constructor(ctx, d) {
    super();
    this.s = new PIXI.Sprite(moreTex().vignette);
    this.s.alpha = lvl(d, 0.5, 0.75, 0.95);                // Soft · Vignette · Heavy
    this.root.addChild(this.s);
  }
  layout(W, H) { this.s.width = W; this.s.height = H; }
}

/**
 * Flashback: the scenery (backdrop and effects, not the puppets) turns sepia or black and white, with
 * flickering film grain. The colour change is a filter on the scenery, eased in and out with the effect's fade.
 */
class Flashback extends Effect {
  constructor(ctx, d) {
    super();
    this.ctx = ctx;
    const CM = PIXI.ColorMatrixFilter ?? PIXI.filters?.ColorMatrixFilter;
    this.cm = CM ? new CM() : null;
    if ( this.cm ) {
      const probe = new CM();
      if ( d >= 3 ) { probe.blackAndWhite(false); probe.contrast(0.15, true); }
      else probe.sepia(false);
      this.target = [...probe.matrix];
      this.mix = lvl(d, 0.55, 1, 1);                       // Faded · Sepia · Black & white
      // Its own key: while one copy fades out (e.g. a new degree), it must not remove the new copy's filter.
      this.filterKey = `flashback-${foundry.utils.randomID()}`;
      ctx.sceneryFilter?.(this.filterKey, this.cm);
    }
    this.grain = new PIXI.TilingSprite(moreTex().grain, 16, 16);
    this.grain.alpha = lvl(d, 0.09, 0.13, 0.17);           // high-ISO grain, coarser at stronger degrees
    this.grain.tileScale.set(lvl(d, 1.2, 1.4, 1.7));
    // Old film: scratches, dust and hairs, and a faint projector flicker (more at stronger degrees).
    this.scratchMax = lvl(d, 1, 2, 3);
    this.scratchChance = lvl(d, 0.03, 0.07, 0.12);
    this.dustChance = lvl(d, 0.25, 0.45, 0.7);
    this.flicker = lvl(d, 0.015, 0.035, 0.06);
    this.scratches = [];
    this.film = new PIXI.Graphics();
    this.root.addChild(this.grain, this.film);
  }
  get moving() { return true; }
  layout(W, H) { this.W = W; this.H = H; this.grain.width = W; this.grain.height = H; }
  tick() {
    this.grain.tilePosition.set(Math.random() * 256, Math.random() * 256);   // film grain flickers
    this.#oldFilm();
    if ( !this.cm ) return;
    const k = this.root.alpha * this.mix;                  // follows the fade in and out
    const I = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
    const m = I.map((v, i) => v + ((this.target[i] - v) * k));
    const f = 1 + ((Math.random() - 0.5) * 2 * this.flicker * k);   // projector flicker
    for ( let r = 0; r < 3; r++ ) for ( let c = 0; c < 4; c++ ) m[(r * 5) + c] *= f;
    this.cm.matrix = m;
  }

  /** Scratches that pop in for a few frames (sometimes jumping sideways), and dust and hairs flashing for one frame. */
  #oldFilm() {
    const W = this.W ?? window.innerWidth, H = this.H ?? window.innerHeight;
    const g = this.film.clear();
    if ( (this.scratches.length < this.scratchMax) && (Math.random() < this.scratchChance) ) {
      this.scratches.push({ x: rand(0.05, 0.95) * W, life: Math.floor(rand(2, 9)), w: rand(1, 2.2), a: rand(0.25, 0.6), wob: rand(0, 100) });
    }
    for ( const sc of this.scratches ) {
      if ( Math.random() < 0.15 ) sc.x += rand(-40, 40);   // jumps about
      g.lineStyle({ width: sc.w, color: 0xf4ecd8, alpha: sc.a });
      g.moveTo(sc.x, 0);
      for ( let y = 0; y <= H; y += H / 8 ) g.lineTo(sc.x + (Math.sin((y * 0.01) + sc.wob) * 2), y);
      sc.life--;
    }
    this.scratches = this.scratches.filter(sc => sc.life > 0);
    if ( Math.random() < this.dustChance ) {
      const n = 1 + Math.floor(Math.random() * 3);
      for ( let i = 0; i < n; i++ ) {
        const x = rand(0, W), y = rand(0, H), dark = Math.random() < 0.7;
        const colour = dark ? 0x1e1a16 : 0xf4ecd8;
        if ( Math.random() < 0.2 ) {                       // a hair
          g.lineStyle({ width: 1.2, color: colour, alpha: 0.7 });
          g.moveTo(x, y).quadraticCurveTo(x + rand(-12, 12), y + rand(4, 14), x + rand(-20, 20), y + rand(10, 26));
        } else {
          g.lineStyle(0).beginFill(colour, 0.75).drawCircle(x, y, rand(0.8, 2.6)).endFill();
        }
      }
    }
  }
  destroy() {
    if ( this.filterKey ) this.ctx.sceneryFilter?.(this.filterKey, null);
    super.destroy();
  }
}

/** Sunbeams: soft light shafts slanting down through the scene, gently pulsing, with dust motes drifting in them. */
class Sunbeams extends Effect {
  constructor(ctx, d) {
    super();
    this.nBeams = lvl(d, 3, 5, 7);                         // Faint · Sunbeams · Radiant
    this.strength = lvl(d, 0.22, 0.34, 0.5);
    this.beams = new PIXI.Container();
    this.motes = new PIXI.Container();
    this.root.addChild(this.beams, this.motes);
  }
  get moving() { return true; }
  layout(W, H) {
    this.W = W; this.H = H;
    this.beams.removeChildren().forEach(c => c.destroy());
    for ( let i = 0; i < this.nBeams; i++ ) {
      const b = new PIXI.Sprite(moreTex().beam);
      b.anchor.set(0.5, 0);
      b.blendMode = PIXI.BLEND_MODES.ADD;
      b.rotation = -0.42;                                  // light from the top left, slanting down to the right
      b.width = rand(90, 260) * Math.max(0.6, W / 1920);
      b.height = H * 1.5;
      b.position.set((((i + 0.5) / this.nBeams) * W * 1.1) - (W * 0.25) + rand(-60, 60), -40);
      b.p = { ph: rand(0, Math.PI * 2), f: rand(0.15, 0.35) };
      this.beams.addChild(b);
    }
    const want = Math.round(40 * Math.max(0.6, W / 1920));
    while ( this.motes.children.length < want ) {
      const m = new PIXI.Sprite(tex().ash);
      m.anchor.set(0.5);
      m.blendMode = PIXI.BLEND_MODES.ADD;
      m.tint = 0xfff1c8;
      m.width = m.height = rand(2, 5);
      m.p = { x: rand(0, W), y: rand(0, H), vx: rand(-6, 6), vy: rand(-4, 6), ph: rand(0, Math.PI * 2) };
      this.motes.addChild(m);
    }
  }
  tick(dt, t) {
    for ( const b of this.beams.children ) b.alpha = this.strength * (0.7 + (0.3 * Math.sin((t * b.p.f) + b.p.ph)));
    for ( const m of this.motes.children ) {
      const p = m.p;
      p.x = (((p.x + ((p.vx + ((this.windX ?? 0) * 40)) * dt)) % this.W) + this.W) % this.W;
      p.y = (p.y + (p.vy * dt) + this.H) % this.H;
      m.position.set(p.x, p.y);
      m.alpha = 0.5 + (0.5 * Math.sin((t * 1.3) + p.ph));
    }
  }
}

/**
 * Dust motes (PAT-67): fine specks drifting on a slow, swirling current (eddies, with areas that gently rise and
 * others that sink), lit by a few barely visible light shafts: inside a shaft a speck glints, outside it's almost
 * invisible, so the light is what shows the dust. With Sunbeams on, it draws no shafts of its own: its specks glint
 * in the Sunbeams shafts instead (never two sets of rays). Windy carries it along.
 */
class DustMotes extends Effect {
  constructor(ctx, d) {
    super();
    this.d = d;
    // A few motes · Dust motes · Dusty air (each a step up from the first try: the lightest was too hard to see)
    this.n = lvl(d, 160, 320, 520);
    this.rayStrength = lvl(d, 0.07, 0.1, 0.14);            // still faint
    this.nRays = lvl(d, 2, 3, 3);
    this.flow = lvl(d, 9, 13, 17);                         // px/s of the current (a step slower than the counts: drifting, not blowing)
    this.eddy = lvl(d, 1, 1.35, 1.7);                      // how strongly it curls
    this.rays = new PIXI.Container();
    this.specks = new PIXI.Container();
    this.root.addChild(this.rays, this.specks);
    this.seed = rand(0, 100);
  }
  get moving() { return true; }
  layout(W, H) {
    this.W = W; this.H = H;
    this.rays.removeChildren().forEach(c => c.destroy());
    for ( let i = 0; i < this.nRays; i++ ) {
      const b = new PIXI.Sprite(moreTex().beam);
      b.anchor.set(0.5, 0);
      b.blendMode = PIXI.BLEND_MODES.ADD;
      b.rotation = -0.42;                                  // the same light as Sunbeams: from the top left
      b.width = rand(160, 320) * Math.max(0.6, W / 1920) * lvl(this.d, 1, 1.2, 1.35);
      b.height = H * 1.6;
      b.position.set((((i + 0.5) / this.nRays) * W * 0.95) - (W * 0.15) + rand(-80, 80), -40);
      b.p = { ph: rand(0, Math.PI * 2), f: rand(0.08, 0.16) };
      this.rays.addChild(b);
    }
    const want = Math.round(this.n * Math.max(0.6, W / 1920));
    while ( this.specks.children.length > want ) this.specks.removeChildAt(this.specks.children.length - 1).destroy();
    while ( this.specks.children.length < want ) {
      const m = new PIXI.Sprite(tex().ash);
      m.anchor.set(0.5);
      m.blendMode = PIXI.BLEND_MODES.ADD;
      m.tint = 0xfff1d6;
      const z = Math.random();                             // depth: nearer specks are bigger, softer and a little faster
      m.width = m.height = 1.4 + (z * 3.2);
      m.p = { x: rand(0, W), y: rand(0, H), z, ph: rand(0, Math.PI * 2), vy: 0 };
      this.specks.addChild(m);
    }
  }
  /** The light shafts that show the dust: Sunbeams' when it's on, else its own. */
  #shafts() {
    const sun = [...(this.peers?.values() ?? [])].find(e => (e.key === "sunbeams") && !e.leaving)?.fx;
    this.ownRays = !sun;
    return (sun ? sun.beams.children : this.rays.children).map(b => {
      const dx = -Math.sin(b.rotation), dy = Math.cos(b.rotation);   // the shaft's direction (down the sprite)
      return { x: b.position.x, y: b.position.y, dx, dy, half: Math.max(20, b.width / 2) };
    });
  }
  tick(dt, t) {
    const shafts = this.#shafts();
    for ( const b of this.rays.children ) b.alpha = this.ownRays ? this.rayStrength * (0.65 + (0.35 * Math.sin((t * b.p.f) + b.p.ph))) : 0;
    const W = this.W, H = this.H, s = this.seed, k = 6 / H, tt = t * 0.06;
    const wind = (this.windX ?? 0) * 45;
    let up = 0, down = 0;
    for ( const m of this.specks.children ) {
      const p = m.p;
      const x = p.x * k, y = p.y * k;
      // A smooth swirling current: the curl of a slowly changing field (eddies), plus wide bands that rise or sink.
      const vx = this.eddy * ((Math.cos(y + tt + s) * Math.sin(x * 0.7 - tt)) + (0.5 * Math.cos((x + y) * 0.9 + (tt * 1.7) + s)));
      const vy = -this.eddy * ((Math.sin(y + tt + s) * 0.7 * Math.cos(x * 0.7 - tt)) + (0.5 * Math.cos((x + y) * 0.9 + (tt * 1.7) + s)))
        + (0.8 * Math.sin((x * 0.35) + (tt * 0.8) + (s * 2)));
      const sp = this.flow * (0.6 + (0.6 * p.z));
      p.x += ((vx * sp) + wind) * dt;
      p.vy = vy * sp;
      p.y += p.vy * dt;
      if ( p.vy < -1 ) up++; else if ( p.vy > 1 ) down++;
      if ( p.x < -10 ) p.x += W + 20; else if ( p.x > W + 10 ) p.x -= W + 20;
      if ( p.y < -10 ) p.y += H + 20; else if ( p.y > H + 10 ) p.y -= H + 20;
      // In a shaft it glints; outside it's barely there.
      let lit = 0;
      for ( const r of shafts ) {
        const ox = p.x - r.x, oy = p.y - r.y;
        const dist = Math.abs((ox * r.dy) - (oy * r.dx));
        if ( dist < r.half ) lit = Math.max(lit, (1 - (dist / r.half)) ** 0.8);
      }
      const twinkle = 0.75 + (0.25 * Math.sin((t * (1.2 + p.z)) + p.ph));
      m.position.set(p.x, p.y);
      m.alpha = (0.05 + (0.05 * p.z) + (lit * (0.55 + (0.35 * p.z)))) * twinkle;
    }
    this.stats = { specks: this.specks.children.length, up, down, ownRays: !!this.ownRays, shafts: shafts.length };
  }
  info() { return this.stats ?? null; }
}

// Underwater caustics: bright, wobbling ridges of light, as on a pool floor.
const CAUSTIC_FRAG = FOG_FRAG.replace(/void main\(\) \{[\s\S]*$/, `void main() {
  // The classic water-caustics web: a few rounds of wobbling sine waves bending each other.
  vec2 p = mod(vUv * vec2(uRes.x / uRes.y, 1.0) * 6.2832 * uScale, 6.2832) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for ( int n = 0; n < 5; n++ ) {
    float t = uTime * 0.5 * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 5.0;
  c = 1.17 - pow(c, 1.4);
  float v = pow(abs(c), 8.0);
  float a = clamp(v * uDensity, 0.0, 1.0) * uAlpha;
  gl_FragColor = vec4(uColor * a, a);
}`);

/** Underwater: blue-green water, rippling caustic light (drawn live), and bubbles rising. */
class Underwater extends Effect {
  constructor(ctx, d) {
    super();
    this.tint = new Tint(lvl(d, 0xa9e4ec, 0x72c6d8, 0x3f8cae));   // Shallow · Underwater · Deep
    this.caustics = new Fog(ctx, 2, { color: [0.75, 0.97, 1.0], density: 1, glow: true, scale: 0.9, frag: CAUSTIC_FRAG });
    this.caustics.mesh.shader.uniforms.uDensity = lvl(d, 0.45, 0.35, 0.25);
    this.bubbles = new Falling({ texture: moreTex().bubble, n: lvl(d, 14, 30, 50), size: [5, 16], speed: -60, wind: 0, alpha: 0.7, sway: 12 });
    this.root.addChild(this.tint.root, this.caustics.root, this.bubbles.root);
    // A slow, gentle sway of the scenery (not the puppets), as if seen through moving water: Jiggle's wave, kept on.
    const DF = PIXI.DisplacementFilter ?? PIXI.filters?.DisplacementFilter;
    if ( DF ) {
      this.ctx = ctx;
      this.wobble = new PIXI.Sprite(getWobbleMap());
      this.wobble.renderable = false;                     // only used by the filter
      this.root.addChild(this.wobble);
      this.warp = new DF(this.wobble, 0);
      this.warpAmp = lvl(d, 4, 12, 18);                    // Shallow · Underwater · Deep (pixels)
      this.filterKey = `underwater-${foundry.utils.randomID()}`;   // its own key, like Flashback
      ctx.sceneryFilter?.(this.filterKey, this.warp);
    }
  }
  get moving() { return true; }
  layout(W, H) {
    this.tint.layout(W, H); this.caustics.layout(W, H); this.bubbles.layout(W, H);
    if ( this.wobble ) { this.wobble.width = W; this.wobble.height = H; }
  }
  tick(dt, t) {
    this.caustics.mesh.shader.uniforms.uTime += dt;
    this.caustics.mesh.shader.uniforms.uAlpha = this.caustics.mesh.worldAlpha;
    this.bubbles.tick(dt, t);
    if ( this.warp ) {
      const a = this.warpAmp * this.root.alpha;           // eases in and out with the effect's fade
      this.warp.scale.set(a * Math.sin(t * 0.55), a * 0.7 * Math.sin((t * 0.43) + 0.8));
    }
  }
  destroy() {
    if ( this.filterKey ) this.ctx.sceneryFilter?.(this.filterKey, null);
    super.destroy();
  }
}

/* ---- Wind ---- */

let windTex = null;
/** A thin horizontal wind streak, faded at both ends (heavier toward the front). */
function windStreakTexture() {
  windTex ??= drawTexture(256, 8, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.65, "rgba(255,255,255,0.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 3, w, 2);
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, 2, w, 4);
  });
  return windTex;
}

/**
 * Things blown across the stage by the wind (Windy's leaves, Flurry's snow): they come in from the upwind side,
 * race across with the gusts, swirl in eddies and tumble, and go out the other side. Streaky ones (a blizzard's
 * flakes) stretch along the way they're moving.
 */
class Blown extends Effect {
  constructor({ texture, n, size, speed, fall, spin = 0, flip = 0, tints = null, alpha = 1, swirl = 40, streak = 0, flutter = [] }) {
    super();
    const textures = Array.isArray(texture) ? texture : [texture];
    Object.assign(this, { textures, n, size, speed, fall, spin, flip, tints, alpha, swirl, streak, flutter: new Set(flutter), force: 1 });
  }
  layout(W, H) {
    this.W = W; this.H = H;
    const want = Math.round(this.n * Math.max(0.6, W / 1920));
    while ( this.root.children.length < want ) this.root.addChild(this.#spawn(new PIXI.Sprite(this.textures[0]), true));
    while ( this.root.children.length > want ) this.root.children.at(-1).destroy();
  }
  #spawn(s, anywhere = false) {
    s.anchor.set(0.5);
    s.texture = this.textures[Math.floor(Math.random() * this.textures.length)];
    s.scale.set(1);
    const near = Math.random();                            // nearer = bigger and faster
    s.base = this.size[0] + ((this.size[1] - this.size[0]) * near);
    s.width = s.base; s.height = s.base * (s.texture.height / s.texture.width);
    s.sx = s.scale.x; s.sy = s.scale.y;
    if ( this.tints ) s.tint = this.tints[Math.floor(Math.random() * this.tints.length)];
    s.alpha = this.alpha * (0.55 + (0.45 * near));
    const upwind = this.force >= 0 ? -60 : this.W + 60;
    s.p = { x: anywhere ? rand(-0.05, 1.05) * this.W : upwind - (Math.sign(this.force || 1) * rand(0, 200)), y: rand(-0.1, 1) * this.H,
      k: 0.55 + (0.65 * near), fall: rand(this.fall[0], this.fall[1]), ph: rand(0, Math.PI * 2), ph2: rand(0, Math.PI * 2),
      rot: rand(-1, 1) * this.spin, fl: rand(0.6, 1.4) * this.flip, f: rand(0.6, 1.4) };
    s.rotation = rand(0, Math.PI * 2);
    s.p.flutter = this.flutter.has(s.texture);
    return s;
  }
  /** @param {number} force  the wind now: signed (+ = to the right), 1 = gentle, about 2.4 = strong, with its gusts */
  tick(dt, t, force) {
    this.force = force;
    for ( const s of this.root.children ) {
      const p = s.p;
      // Eddies: the flow bends up and down and speeds and slows with where it is, so things swirl as they go.
      const ex = Math.cos((p.y * 0.006) - (t * 1.1 * p.f) + p.ph2);
      const ey = Math.sin((p.x * 0.005) + (t * 1.3 * p.f) + p.ph);
      const vx = ((force * this.speed) + (ex * this.swirl * Math.abs(force))) * p.k;
      const vy = (p.fall + (ey * this.swirl * Math.min(1.6, Math.abs(force)))) * p.k;
      p.x += vx * dt; p.y += vy * dt;
      if ( (p.x < -260) || (p.x > this.W + 260) || (p.y > this.H + 60) ) { this.#spawn(s); continue; }
      if ( p.y < -60 ) p.y += this.H + 100;
      s.x = p.x; s.y = p.y;
      if ( this.streak ) {                                 // stretched along the way it's moving
        s.rotation = Math.atan2(vy, vx);
        s.scale.set(s.sx * (1 + (this.streak * Math.hypot(vx, vy) / 400)), s.sy);
        continue;
      }
      s.rotation += p.rot * (0.5 + (0.5 * Math.abs(force))) * dt * (p.flutter ? 1.6 : 1);
      if ( p.fl ) s.scale.x = s.sx * Math.cos((t * p.fl * (p.flutter ? 1.5 : 1)) + p.ph);   // tumbling: edge-on, then face-on
    }
  }
}

/**
 * Windy: the wind made visible: thin streaks whipping across, long current lines drawing themselves across
 * (alone or in parallel bundles, gently waving),
 * and leaves tumbling through, all moving with the gusts. While it's on, the other effects lean and drift with it
 * (rain slants, snow, petals and leaves drift, fog, smoke and ash bend). Degrees: gentle or strong, left→right or right→left.
 */
class Windy extends Effect {
  constructor(ctx, d) {
    super();
    const { dir, strong } = windOf(d);
    Object.assign(this, { dir, strong });
    // Current lines: long, smooth, slightly waving lines that draw themselves across and fade (one drawing, redrawn each frame).
    this.currents = new PIXI.Graphics();
    this.currents.blendMode = PIXI.BLEND_MODES.ADD;
    this.nCurrents = strong ? 10 : 5;
    this.flows = [];
    this.nStreaks = strong ? 34 : 18;
    this.streaks = new PIXI.Container();
    this.leaves = new Blown({ texture: [moreTex().leaf, moreTex().maple], n: strong ? 26 : 12, size: [16, 32], speed: 260, fall: [15, 55],
      spin: 3, flip: 3, tints: [0xd2691e, 0xe8a33d, 0xb8432a, 0x8c5a2b, 0xf0c04a, 0x7d8f3a], alpha: 0.95, swirl: strong ? 90 : 60, flutter: [moreTex().maple] });
    this.root.addChild(this.currents, this.streaks, this.leaves.root);
  }
  get moving() { return true; }
  /** The wind this makes at a moment (signed, + = to the right), before fading in or out. */
  windAt(t) { return this.dir * (this.strong ? 2.4 : 1) * gust(t, this.strong); }
  layout(W, H) {
    this.W = W; this.H = H;
    const wantFlows = Math.round(this.nCurrents * Math.max(0.6, W / 1920));
    while ( this.flows.length < wantFlows ) this.flows.push(this.#spawnFlow({}, true));
    this.flows.length = wantFlows;
    this.leaves.layout(W, H);
    const want = Math.round(this.nStreaks * Math.max(0.6, W / 1920));
    while ( this.streaks.children.length < want ) this.streaks.addChild(this.#spawn(new PIXI.Sprite(windStreakTexture()), true));
    while ( this.streaks.children.length > want ) this.streaks.children.at(-1).destroy();
  }
  /** A current: one line, or a bundle of 2 or 3 parallel ones, starting somewhere and drawing itself downwind. */
  #spawnFlow(c, anywhere = false) {
    const W = this.W, H = this.H, near = Math.random();
    const r = Math.random();
    Object.assign(c, {
      y: rand(0.06, 0.94) * H, lines: r < 0.5 ? 1 : (r < 0.8 ? 2 : 3), gap: rand(7, 14),
      len: rand(0.25, 0.5) * W * (this.strong ? 1.3 : 1), travel: rand(0.7, 1.2) * W, v: rand(0.8, 1.2),
      amp: rand(6, 16) * (this.strong ? 1.2 : 1), wl: rand(0.0015, 0.0035), ph: rand(0, Math.PI * 2), drift: rand(0.4, 0.9),
      width: rand(1.3, 2.2) * (0.7 + (0.5 * near)), a: (this.strong ? 0.42 : 0.38) * (0.6 + (0.4 * near))
    });
    c.start = (this.dir > 0) ? rand(-0.3, 0.7) * W : rand(0.3, 1.3) * W;
    c.head = c.start + (anywhere ? this.dir * rand(0, 0.7) * c.travel : 0);
    return c;
  }
  #drawFlows(dt, t, force) {
    const g = this.currents.clear();
    const SEG = 28;
    for ( const c of this.flows ) {
      c.head += 300 * force * c.v * dt;                   // Breeze about 300 px/s, Gale about 720, with the gusts
      const gone = Math.abs(c.head - c.start);
      const k = gone / c.travel;
      if ( k >= 1 ) { this.#spawnFlow(c); continue; }
      const env = Math.min(1, k * 5) * Math.min(1, (1 - k) * 3);   // fades in as it starts, out as it ends
      const dir = Math.sign(c.head - c.start) || this.dir;
      for ( let i = 0; i < c.lines; i++ ) {
        const yoff = (i - ((c.lines - 1) / 2)) * c.gap;
        const len = Math.min(gone, c.len * (1 - (i * 0.12)));   // draws itself out from where it started
        if ( len < 4 ) continue;
        const tail = c.head - (dir * len) - (dir * i * 18);     // bundle lines a little staggered
        const yAt = x => c.y + yoff + (Math.sin((x * c.wl) + c.ph + (t * c.drift)) * c.amp);
        let px = tail, py = yAt(tail);
        for ( let j = 1; j <= SEG; j++ ) {
          const u = j / SEG;
          const x = tail + ((c.head - (dir * i * 18) - tail) * u), y = yAt(x);
          const taper = Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.075));   // thin at both ends, a touch fuller near the front
          g.lineStyle({ width: c.width * (0.5 + (0.5 * taper)), color: 0xeef4ff, alpha: c.a * env * taper });
          g.moveTo(px, py).lineTo(x, y);
          px = x; py = y;
        }
      }
    }
  }
  #spawn(s, anywhere = false) {
    s.anchor.set(0.5);
    s.blendMode = PIXI.BLEND_MODES.ADD;
    s.tint = 0xeef4ff;
    const near = Math.random();
    s.p = { x: rand(-0.1, 1.1) * this.W, y: rand(0.04, 0.96) * this.H, life: anywhere ? rand(0, 1) : 0, dur: rand(0.7, 1.5),
      len: rand(140, 420) * (this.strong ? 1.35 : 1) * (0.7 + (0.5 * near)), v: rand(0.8, 1.2) * (0.7 + (0.5 * near)),
      wave: rand(6, 26), wl: rand(0.004, 0.009), ph: rand(0, Math.PI * 2), a: (this.strong ? 0.6 : 0.5) * (0.5 + (0.5 * near)) };
    s.width = 1; s.height = rand(2, 3.6) * (0.6 + (0.6 * near));
    return s;
  }
  tick(dt, t) {
    const force = this.windAt(t);
    this.#drawFlows(dt, t, force);
    this.leaves.tick(dt, t, force);
    const speed = 380 * force;                            // px/s for a streak at this moment
    for ( const s of this.streaks.children ) {
      const p = s.p;
      p.life += dt / p.dur;
      if ( p.life >= 1 ) { this.#spawn(s); continue; }
      p.x += speed * p.v * dt;
      const y = p.y + (Math.sin((p.x * p.wl) + p.ph) * p.wave);
      const slope = Math.cos((p.x * p.wl) + p.ph) * p.wave * p.wl;
      s.position.set(p.x, y);
      s.rotation = Math.atan(slope) + (this.dir < 0 ? Math.PI : 0);   // the heavy end leads
      s.width = p.len * (0.35 + (0.65 * Math.min(1, p.life * 2.5)));  // whips out to full length
      s.alpha = p.a * Math.sin(Math.PI * p.life) * Math.min(1.3, 0.7 + (0.3 * Math.abs(force)));
    }
  }
}

/**
 * Flurry: snow driven sideways by the wind, swirling in eddies and gusting; the strong degree is a blizzard,
 * with streaky flakes and a white haze blowing across. Like Windy, it blows the other effects along.
 */
class Flurry extends Effect {
  constructor(ctx, d) {
    super();
    const { dir, strong } = windOf(d);
    Object.assign(this, { dir, strong });
    this.snow = new Blown({ texture: moreTex().flake, n: strong ? 560 : 330, size: strong ? [3, 11] : [3, 11], speed: 190, fall: strong ? [40, 110] : [35, 80],
      alpha: 0.92, swirl: strong ? 110 : 80, streak: strong ? 0.9 : 0.25 });
    this.root.addChild(this.snow.root);
    if ( strong ) {
      this.haze = new Fog(ctx, 3, { color: [0.95, 0.97, 1.0], density: 0.45, scale: 2.0 });
      this.haze.mesh.shader.uniforms.uFloor = 0.55;       // a veil over the whole picture, not just the ground
      this.haze.windK = 0.45;
      this.root.addChildAt(this.haze.root, 0);
    }
  }
  get moving() { return true; }
  windAt(t) { return this.dir * (this.strong ? 2.4 : 1) * gust(t, this.strong); }
  layout(W, H) { this.snow.layout(W, H); this.haze?.layout(W, H); }
  tick(dt, t) {
    const force = this.windAt(t);
    this.snow.tick(dt, t, force);
    if ( this.haze ) { this.haze.windX = force; this.haze.tick(dt, t); }
  }
}

/**
 * A colour adjustment over the scenery (the backdrop and its effects; puppets keep their own colours), easing in and
 * out with the effect's fade. `matrixAt(k)` gives the colour matrix at strength k (0 = no change, 1 = full).
 */
class SceneryColour extends Effect {
  constructor(ctx, matrixAt) {
    super();
    this.ctx = ctx;
    this.matrixAt = matrixAt;
    const CM = PIXI.ColorMatrixFilter ?? PIXI.filters?.ColorMatrixFilter;
    this.cm = CM ? new CM() : null;
    this.filterKey = `colour-${foundry.utils.randomID()}`;   // its own key: a copy fading out never removes the new one's filter
    if ( this.cm ) { this.cm.matrix = matrixAt(0); ctx.sceneryFilter?.(this.filterKey, this.cm); }
  }
  get moving() { return true; }                          // follows the fade
  tick() { if ( this.cm ) this.cm.matrix = this.matrixAt(this.root.alpha); }
  info() { return { scenery: !!this.cm, matrix: this.cm ? [...this.cm.matrix].map(v => Math.round(v * 1000) / 1000) : null }; }
  destroy() { this.ctx.sceneryFilter?.(this.filterKey, null); super.destroy(); }
}
const mixTo = (a, k) => a.map((v, i) => { const I = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0][i]; return I + ((v - I) * k); });

/** (De)Saturate (PAT-67): one of six, from drained to vivid: Grey · Muted · Faded · Rich · Vivid · Hyper. */
class Saturate extends SceneryColour {
  constructor(ctx, d) {
    const s = [0.08, 0.4, 0.72, 1.25, 1.6, 2.1][Math.max(1, Math.min(6, d || 2)) - 1];
    const a = 1 - s, r = a * 0.3086, g = a * 0.6094, b = a * 0.082;   // keeps each colour's brightness
    const full = [r + s, g, b, 0, 0, r, g + s, b, 0, 0, r, g, b + s, 0, 0, 0, 0, 0, 1, 0];
    super(ctx, k => mixTo(full, k));
  }
}

/** Contrast (PAT-67): one of four, both ways: Soft · Flat (lower) · Crisp · Stark (higher), around mid-grey. */
class Contrast extends SceneryColour {
  constructor(ctx, d) {
    const c = [0.6, 0.8, 1.25, 1.6][Math.max(1, Math.min(4, d || 3)) - 1];
    const o = 0.5 * (1 - c);
    const full = [c, 0, 0, 0, o, 0, c, 0, 0, o, 0, 0, c, 0, o, 0, 0, 0, 1, 0];
    super(ctx, k => mixTo(full, k));
  }
}

/*
 * Blur (PAT-67c): its choice is three things saved together as "type.option.strength", e.g. "zoom.out.3":
 * a type (Soft · Tilt-shift · Edges · Motion · Zoom), an option for the types that have one (Motion: right · left ·
 * up · down; Zoom: in · out) and a strength (1 Low · 2 Medium · 3 High). Scenery only: the puppets stay sharp.
 */
export const BLUR_DEFAULT = PANELS.blur.default;
/** A Blur choice taken apart: { type, opt, str } (anything unknown falls back to Soft, Medium). */
export const parseBlur = v => parseChoice("blur", v);
export const blurValue = c => choiceValue("blur", c);

const BLUR_FRAG = `
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform vec4 inputSize;
uniform vec4 outputFrame;
uniform vec4 inputClamp;
uniform float uMode;      // 0 soft · 1 tilt-shift · 2 edges · 3 motion · 4 zoom
uniform float uAmount;    // soft/tilt/edges/motion: pixels · zoom: a share of the distance to the centre
uniform vec2 uDir;        // motion: the direction
uniform float uSign;      // zoom: 1 in · -1 out
vec4 at(vec2 c) { return texture2D(uSampler, clamp(c, inputClamp.xy, inputClamp.zw)); }
void main() {
  vec2 uv = vTextureCoord * inputSize.xy / outputFrame.zw;          // 0..1 across the screen
  vec4 acc = vec4(0.0);
  if ( uMode < 2.5 ) {
    float r = 1.0;
    if ( uMode > 0.5 && uMode < 1.5 ) r = smoothstep(0.1, 0.42, abs(uv.y - 0.5));                       // sharp middle band
    else if ( uMode > 1.5 ) r = smoothstep(0.22, 0.72, length((uv - 0.5) * vec2(outputFrame.z / outputFrame.w, 1.0)));   // sharp centre
    float rad = r * uAmount;
    for ( int i = 0; i < 24; i++ ) {                                  // a golden-angle spiral of samples
      float fi = float(i);
      float a = fi * 2.39996;
      vec2 o = vec2(cos(a), sin(a)) * sqrt((fi + 0.5) / 24.0) * rad * inputSize.zw;
      acc += at(vTextureCoord + o);
    }
    gl_FragColor = acc / 24.0;
  } else if ( uMode < 3.5 ) {
    for ( int i = 0; i < 16; i++ ) {
      float t = (float(i) / 15.0) - 0.5;
      acc += at(vTextureCoord + (uDir * t * uAmount * inputSize.zw));
    }
    gl_FragColor = acc / 16.0;
  } else {
    vec2 out_ = (uv - 0.5) * outputFrame.zw * inputSize.zw;            // towards the edge, in texture units
    for ( int i = 0; i < 16; i++ ) {
      float t = float(i) / 15.0;
      acc += at(vTextureCoord - (out_ * t * uAmount * uSign));
    }
    gl_FragColor = acc / 16.0;
  }
}`;

/** Blur (PAT-67c): one filter over the scenery, drawn at half resolution (it looks the same blurred, and costs a quarter). */
class Blur extends Effect {
  constructor(ctx, v) {
    super();
    this.ctx = ctx;
    const { type, opt, str } = parseBlur(v);
    Object.assign(this, { type, opt, str });
    const modes = { soft: 0, tilt: 1, edges: 2, motion: 3, zoom: 4 };
    this.base = { soft: [3, 6, 11], tilt: [4, 8, 14], edges: [4, 8, 14], motion: [12, 24, 40], zoom: [0.03, 0.06, 0.1] }[type][str - 1];
    const dir = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] }[opt] ?? [1, 0];
    this.filter = new PIXI.Filter(undefined, BLUR_FRAG, { uMode: modes[type], uAmount: 0, uDir: new Float32Array(dir), uSign: opt === "out" ? -1 : 1 });
    this.filter.resolution = 0.5;
    this.filter.padding = 0;
    this.filterKey = `blur-${foundry.utils.randomID()}`;   // its own key: a copy fading out never removes the new one's filter
    ctx.sceneryFilter?.(this.filterKey, this.filter);
  }
  get moving() { return true; }                          // follows the fade; Motion and Zoom breathe gently
  tick(dt, t) {
    const breathe = (this.type === "motion") ? 1 + (0.12 * Math.sin(t * 0.6)) : (this.type === "zoom") ? 1 + (0.15 * Math.sin(t * 0.8)) : 1;
    this.filter.uniforms.uAmount = this.base * breathe * this.root.alpha;
  }
  info() { return { type: this.type, opt: this.opt, str: this.str, amount: Math.round(this.filter.uniforms.uAmount * 1000) / 1000, scenery: true }; }
  destroy() { this.ctx.sceneryFilter?.(this.filterKey, null); super.destroy(); }
}

/**
 * Birds (PAT-67d): birds crossing the backdrop, alone or in loose little flocks (sometimes a rough V), either way across,
 * in gentle arcs; they flap, then glide. Drawn from sprite sheets rendered from a 3D model ("Updated Bird Alex" by
 * ahitch3, CC BY 4.0, credited in the README): one wingbeat (24 frames) and a glide (8 frames, played back and forth)
 * from five angles (45° three-quarter towards you · 67.5 · 90 side, facing right · 112.5 · 135 three-quarter away),
 * 160 px frames with the faintest motion blur; the other way is the same mirrored. Each frame is two GREYSCALE layers
 * the game tints: the plumage (wings, tail, back, cap) in the chosen colour and the rest (belly, chest, face) in a paler
 * shade of it; the beak and eyes stay dark whatever the tint. Shape: Stubby (the model as it is) or Long (a longer tail,
 * longer wings and neck: its joints moved apart when rendered), a sheet each. Colour (Black · Blue · Red · Yellow ·
 * White · Phoenix · Seagull), Shape, Size (X-small very far off · Small · Medium · Large close; toggles) and Frequency (One · Few · Some · Many) come
 * from the panel; sizes and speeds vary a little inside each choice. Behind the puppets, like every filter; Windy
 * carries them. Each screen draws its own (ambience: no need to match).
 */
// Packed: cell = ((layer × 5) + angle) × 32 + frame (frames 0–23 the wingbeat, 24–31 the glide), 18 to a row (a 2880 ×
// 2880 sheet). fill: the side view's width as a share of a cell, for the Stubby body; Long's sheet is framed smaller (its
// longer tail and wings need the room), so its fill is scaled to match: both shapes keep the same body, Long is longer.
const BIRD_SHEET = { cell: 160, angles: 5, flap: 24, glide: 8, cols: 18, fill: { stubby: 0.51, long: 0.376 } };
// Tints: [plumage, the rest]. White keeps its grey shading; Black is a dark grey, so the shading still shows.
const BIRD_TINTS = {
  black: [0x34343a, 0x4a4a52], blue: [0x3d8fe0, 0xf2e6d2], red: [0xd8342a, 0xf6cdbd], yellow: [0xf2c81e, 0xfff0b8], white: [0xffffff, 0xffffff]
};
const birdFramesCache = {};
/** A shape's sheet cut into frames: [layer: 0 plumage · 1 the rest][angle][frame] (loaded once; null until it's in). */
function birdFrames(shape) {
  if ( shape in birdFramesCache ) return birdFramesCache[shape] || null;
  birdFramesCache[shape] = false;
  const base = PIXI.BaseTexture.from(`modules/puppet-art-theater/art/creatures/bird-${shape}.webp`);
  const cut = () => {
    const { cell, angles, flap, glide, cols } = BIRD_SHEET, n = flap + glide;
    birdFramesCache[shape] = [0, 1].map(layer => Array.from({ length: angles }, (_, r) => Array.from({ length: n }, (_, f) => {
      const idx = (((layer * angles) + r) * n) + f;
      return new PIXI.Texture(base, new PIXI.Rectangle((idx % cols) * cell, Math.floor(idx / cols) * cell, cell, cell));
    })));
  };
  if ( base.valid ) cut(); else base.once("loaded", cut);
  return birdFramesCache[shape] || null;
}
/*
 * The Phoenix (PAT-67d): a sprite sheet rendered from a 3D model ("phoenix bird" by NORBERTO-3D, CC BY 4.0, credited in
 * the README): one wingbeat of its flight from nine angles (every 22.5°: front 0 · side, facing right, 90 · back 180),
 * 16 frames each at 320 px, with the faintest motion blur (4 snapshots across a quarter of a frame's time), packed 12 to a row (cell = angle × 16 +
 * frame; a 3840 × 3840 sheet), framed tight; the other side mirrored. Glowing (its own glow maps,
 * a light bloom), with a halo and a trail of embers in the game.
 */
const PHOENIX_SHEET = { cell: 320, angles: 9, step: 22.5, frames: 16, cols: 12, fill: 0.62, maxScale: 1.2 };   // fill: its width's share of a cell (side view); maxScale: never enlarged more than this
let phoenixFramesCache = null;
function phoenixFrames() {
  if ( phoenixFramesCache !== null ) return phoenixFramesCache || null;
  phoenixFramesCache = false;
  const base = PIXI.BaseTexture.from("modules/puppet-art-theater/art/creatures/phoenix.webp");
  const cut = () => {
    const { cell, angles, frames, cols } = PHOENIX_SHEET;
    phoenixFramesCache = Array.from({ length: angles }, (_, r) => Array.from({ length: frames }, (_, f) => {
      const idx = (r * frames) + f;                                       // packed: frames run on across the sheet
      return new PIXI.Texture(base, new PIXI.Rectangle((idx % cols) * cell, Math.floor(idx / cols) * cell, cell, cell));
    }));
  };
  if ( base.valid ) cut(); else base.once("loaded", cut);
  return phoenixFramesCache || null;
}
/*
 * The Seagull (PAT-67d): a sprite sheet rendered from a 3D model ("seagull v1" by Julian Johnson-Mortimer, CC BY 4.0,
 * credited in the README). The model has no animation: it was given a wing rig and moved by the general bird's motion,
 * measured from its shape (the arm's lift and sweep, the wrist's bend), with a shallower sweep for a gull's long wings
 * and a glide with a gull's M-shaped arch. One wingbeat (24 frames) and a glide (16 frames, played slowly back and
 * forth) from the same five angles as the birds, then 8 settle frames easing the wings from the wingbeat's frame nearest
 * the glide's pose into it; 240 px frames, the faintest motion blur, its own colours (no tint). Packed: cell = angle ×
 * 48 + frame, 16 to a row (a 3840 × 3600 sheet).
 */
// settle: in-between frames (after the glide's) easing the wings from wingbeat frame `match` (the nearest to the glide's
// pose) into the glide's first; settleFor: seconds they take (in or out).
const GULL_SHEET = { cell: 240, angles: 5, flap: 24, glide: 16, settle: 8, match: 18, settleFor: 0.55, cols: 16, fill: 0.38,
  glideFor: [3, 7], flapCycles: [2, 4.49] };   // seconds gliding; wingbeat loops before each glide   // fill: the side view's width as a share of a cell
let gullFramesCache = null;
/** The seagull's sheet cut into frames: [angle][frame] (loaded once; null until it's in). */
function gullFrames() {
  if ( gullFramesCache !== null ) return gullFramesCache || null;
  gullFramesCache = false;
  const base = PIXI.BaseTexture.from("modules/puppet-art-theater/art/creatures/seagull.webp");
  const cut = () => {
    const { cell, angles, flap, glide, settle, cols } = GULL_SHEET, n = flap + glide + settle;
    gullFramesCache = Array.from({ length: angles }, (_, r) => Array.from({ length: n }, (_, f) => {
      const idx = (r * n) + f;
      return new PIXI.Texture(base, new PIXI.Rectangle((idx % cols) * cell, Math.floor(idx / cols) * cell, cell, cell));
    }));
  };
  if ( base.valid ) cut(); else base.once("loaded", cut);
  return gullFramesCache || null;
}
/*
 * The Crow (PAT-67d): a sprite sheet rendered from a 3D model ("Animated Crow" by emptypen2477, CC BY 4.0, credited in
 * the README), from its own flight clips, tilted 18° nose-down so it flies level: a wingbeat (48 frames: two strokes, a
 * deep one then a shallower one, as in the clip), a glide (8 frames, wings held out, played slowly back and forth) and
 * 8 settle frames (the glide clip's own opening: a downstroke settling into the held wings), from the same five angles
 * as the birds, 200 px frames, its own black (no tint). Drawn SHARP: no motion blur and no fading between frames (that
 * shows as see-through copies of the wings); one frame at a time. Crows fly in loose groups like the little birds, and
 * glide the seagull's way: into the glide only from the wingbeat frame matching the settle frames' first pose.
 * Packed: cell = angle × 64 + frame, 16 to a row (3200 × 4000).
 */
// beats: wingbeats in its 48 frames (two, so its frames run at half the beat rate); fill: the side view's body length
// as a share of a cell; match: the wingbeat frame nearest the settle frames' first pose; settleFor: their seconds.
const CROW_SHEET = { cell: 200, angles: 5, flap: 48, glide: 8, settle: 8, match: 41, settleFor: 0.45, cols: 16, fill: 0.549, beats: 2,
  glideFor: [1, 2], flapCycles: [2, 5.49] };
let crowFramesCache = null;
/** The crow's sheet cut into frames: [angle][frame] (loaded once; null until it's in). */
function crowFrames() {
  if ( crowFramesCache !== null ) return crowFramesCache || null;
  crowFramesCache = false;
  const base = PIXI.BaseTexture.from("modules/puppet-art-theater/art/creatures/crow.webp");
  const cut = () => {
    const { cell, angles, flap, glide, settle, cols } = CROW_SHEET, n = flap + glide + settle;
    crowFramesCache = Array.from({ length: angles }, (_, r) => Array.from({ length: n }, (_, f) => {
      const idx = (r * n) + f;
      return new PIXI.Texture(base, new PIXI.Rectangle((idx % cols) * cell, Math.floor(idx / cols) * cell, cell, cell));
    }));
  };
  if ( base.valid ) cut(); else base.once("loaded", cut);
  return crowFramesCache || null;
}

class Birds extends Effect {
  constructor(ctx, v) {
    super();
    const { bird, colour: tint, size, freq } = parseChoice("birds", v);
    const shape = ["stubby", "long"].includes(bird) ? bird : null;     // a little bird's shape; null for a special bird
    const colour = shape ? tint : bird;                                // a special bird goes by its own name (no tint)
    Object.assign(this, { colour, shape, sizes: [].concat(size), freq });
    this.size = this.sizes.length === 1 ? this.sizes[0] : this.sizes; // (for info)
    this.spans = { 0: [7, 11], 1: [14, 22], 2: [26, 40], 3: [48, 70] };   // a Stubby bird's length side-on, in px (at 1920 wide), per distance (X-small: half of Small)
    // One (0): a single bird on screen at a time, the next 2–5 s after it has gone · Few · Some · Many: flocks.
    this.every = { 0: [2, 5], 1: [6, 12], 2: [3, 6], 3: [1, 2.5] }[freq];   // seconds between flocks (One: the pause after it leaves)
    this.flock = { 0: [1, 1], 1: [1, 2], 2: [2, 5], 3: [3, 8] }[freq];      // birds per flock
    this.phoenix = colour === "phoenix";
    if ( this.phoenix ) {                                              // one majestic bird, bigger, not a flock
      this.spans = { 0: [20, 28], 1: [40, 56], 2: [80, 110], 3: [150, 200] };
      this.flock = [1, 1];                                             // one bird each time
      this.every = { 0: [2, 5], 1: [10, 18], 2: [6, 11], 3: [3.5, 6] }[freq];   // the pause after one leaves, before the next
      this.embers = new PIXI.Container();
      this.root.addChild(this.embers);
      phoenixFrames();
    }
    this.seagull = colour === "seagull";
    if ( this.seagull ) {                                              // one big gull at a time, gliding most of the way
      this.spans = { 0: [13, 20], 1: [25, 40], 2: [47, 72], 3: [86, 126] };   // about 1.8× the little birds
      this.flock = [1, 1];
      this.every = { 0: [2, 5], 1: [10, 18], 2: [6, 11], 3: [3.5, 6] }[freq];   // the pause after one leaves, as the Phoenix
      gullFrames();
    }
    this.crow = bird === "crow";                                       // crows: groups like the little birds, a little bigger
    if ( this.crow ) {
      this.spans = { 0: [10, 15], 1: [20, 31], 2: [36, 56], 3: [67, 98] };   // about 1.4× the little birds
      crowFrames();
    } else if ( !this.phoenix && !this.seagull ) birdFrames(this.shape);
    this.special = this.phoenix || this.seagull;
    this.single = this.special || (freq === 0);                       // one at a time, not flocks on a timer
    this.birds = [];
    this.spawned = 0;
    this.rowsSeen = new Set();
    this.next = 0.4;                                                   // the first flock comes soon after it's switched on
  }
  get moving() { return true; }
  layout(W, H) { this.W = W; this.H = H; this.k = Math.max(0.6, W / 1920); }
  /** One bird: its sheet's frames (the current and the next, blended), the rest under the plumage, each tinted. */
  #bird() {
    const fr = birdFrames(this.shape);
    const [plumage, rest] = BIRD_TINTS[this.colour] ?? BIRD_TINTS.black;
    const g = new PIXI.Container();
    g.ra = new PIXI.Sprite(fr[1][2][0]); g.rb = new PIXI.Sprite(fr[1][2][1]);
    g.pa = new PIXI.Sprite(fr[0][2][0]); g.pb = new PIXI.Sprite(fr[0][2][1]);
    for ( const s of [g.ra, g.rb] ) s.tint = rest;
    for ( const s of [g.pa, g.pb] ) s.tint = plumage;
    for ( const s of [g.ra, g.rb, g.pa, g.pb] ) { s.anchor.set(0.5); g.addChild(s); }
    return g;
  }
  /** A phoenix: its sheet's frames (the current and the next, blended), over a soft glow. */
  #phoenixBird() {
    const fr = phoenixFrames();
    const g = new PIXI.Container();
    g.halo = new PIXI.Sprite(glowTexture().halo);
    g.halo.anchor.set(0.5); g.halo.blendMode = PIXI.BLEND_MODES.ADD; g.halo.tint = 0xffa040;
    g.halo.width = g.halo.height = PHOENIX_SHEET.cell * 0.75;
    g.a = new PIXI.Sprite(fr[4][0]); g.b = new PIXI.Sprite(fr[4][1]);
    for ( const s of [g.halo, g.a, g.b] ) { s.anchor.set(0.5); g.addChild(s); }
    g.isPhoenix = true;
    return g;
  }
  /** A seagull: its sheet's frames (the current and the next, blended), in its own colours. */
  #gullBird() {
    const fr = gullFrames();
    const g = new PIXI.Container();
    g.pa = new PIXI.Sprite(fr[2][0]); g.pb = new PIXI.Sprite(fr[2][1]);
    for ( const s of [g.pa, g.pb] ) { s.anchor.set(0.5); g.addChild(s); }
    g.isGull = true;
    return g;
  }
  /** A crow: one sharp frame at a time (no blending), in its own black. */
  #crowBird() {
    const fr = crowFrames();
    const g = new PIXI.Container();
    g.pa = new PIXI.Sprite(fr[2][0]);
    g.pa.anchor.set(0.5); g.addChild(g.pa);
    g.isCrow = true;
    return g;
  }
  /** A bird's size on screen: its sheet cell scaled so the bird is its span long (mirrored when it flies left). */
  #scale(g) {
    const p = g.p;
    const sc = g.isPhoenix ? Math.min(PHOENIX_SHEET.maxScale, (p.big * p.f) / (PHOENIX_SHEET.cell * PHOENIX_SHEET.fill))   // never stretched much (it would go soft)
      : g.isGull ? (p.big * p.f) / (GULL_SHEET.cell * GULL_SHEET.fill)
      : g.isCrow ? (p.big * p.f) / (CROW_SHEET.cell * CROW_SHEET.fill)
      : (p.big * p.f) / (BIRD_SHEET.cell * BIRD_SHEET.fill[this.shape]);
    g.scale.set(p.dir * sc, sc);
  }

  /**
   * A flock: at one of the chosen distances, or (with two or more sizes on, about half the time) travelling in depth,
   * growing from one chosen size to another as it crosses (flying towards you) or shrinking (flying away). Depth flocks
   * keep perspective: slower while far, faster while near, drifting a little lower as they come closer (higher as they go),
   * and are seen three-quarter on: turned further the more their size changes.
   */
  #spawnFlock() {
    const W = this.W, H = this.H, k = this.k;
    if ( this.phoenix ? !phoenixFrames() : this.seagull ? !gullFrames() : this.crow ? !crowFrames() : !birdFrames(this.shape) ) return false;   // its sheet is still loading: try again shortly
    const n = Math.round(rand(this.flock[0], this.flock[1] + 0.49));
    const dir = Math.random() < 0.5 ? 1 : -1;                          // 1: left to right
    const y0 = rand(0.1, 0.55) * H;
    const vee = (n >= 3) && (Math.random() < 0.4);
    const spanOf = d => rand(this.spans[d][0], this.spans[d][1]) * k;
    const depth = (this.sizes.length >= 2) && (Math.random() < 0.5);
    let from = this.sizes[Math.floor(Math.random() * this.sizes.length)], to = from;
    if ( depth ) { const others = this.sizes.filter(x => x !== from); to = others[Math.floor(Math.random() * others.length)]; }
    for ( const d of [from, to] ) (this.seen ??= new Set()).add(d);
    const spanFrom = spanOf(from), spanTo = depth ? spanOf(to) : spanFrom;
    const big = Math.max(spanFrom, spanTo);                             // sized at its biggest, then scaled
    const vBase = (70 + (big * 1.6)) * rand(0.85, 1.15);               // bigger (closer) birds cross faster
    const dy = depth ? (to > from ? 1 : -1) * rand(0.06, 0.14) * H : 0; // coming closer: lower · going away: higher
    if ( depth ) this.depthSpawned = (this.depthSpawned ?? 0) + 1;
    // The angle (sheet row): side-on across; towards you 67.5° (45° when it grows more than twofold); away 112.5° (135°).
    const ratio = spanTo / spanFrom;
    const row = this.phoenix ? ((to > from) ? 2 : (to < from) ? 6 : 4)   // the phoenix's nine: three-quarter front · back · side
      : (ratio > 2) ? 0 : (ratio > 1) ? 1 : (ratio < 0.5) ? 4 : (ratio < 1) ? 3 : 2;
    for ( let i = 0; i < n; i++ ) {
      const jit = rand(0.85, 1.15);
      const g = this.phoenix ? this.#phoenixBird() : this.seagull ? this.#gullBird() : this.crow ? this.#crowBird() : this.#bird();
      const back = vee ? Math.ceil(i / 2) : i * rand(0.6, 1.4);         // place in the flock: a rough V, or a loose string
      const side = vee ? ((i % 2) ? 1 : -1) * Math.ceil(i / 2) : rand(-1.2, 1.2);
      const startX = (dir > 0 ? -big * 2 : W + (big * 2)) - (dir * back * big * 1.6);
      g.p = {
        x: startX, xs: startX, xe: dir > 0 ? W + (big * 2) : -big * 2, dir, row,
        y: y0 + (side * big * 0.7), vBase: vBase * rand(0.95, 1.05), v: vBase * dir,
        s0: spanFrom / big, s1: spanTo / big, f: spanFrom / big, big: big * jit, span: spanFrom * jit, dy,
        arcA: rand(6, 22) * k, arcF: rand(0.15, 0.4), ph: rand(0, 6.28),
        flap: rand(3, 4.6) * (big > 40 * k ? 0.8 : 1), glideEvery: rand(2.2, 3.6), glideFor: rand(0.7, 1.3), t0: rand(0, 3)   // wingbeats a second (big birds beat slower)
      };
      if ( this.phoenix ) {                                            // a slow, powerful beat; slower than the little birds
        g.p.vBase *= 0.55; g.p.v = g.p.vBase * dir; g.p.beat = rand(0.75, 1.0); g.p.emberIn = 0;
      }
      if ( this.crow ) {                                               // a steady beat, a little slower than the little birds'; now and then a glide
        g.p.vBase *= 0.85; g.p.v = g.p.vBase * dir;
        g.p.beatRate = rand(2.6, 3.4) * (big > 50 * k ? 0.85 : 1);   // wingbeats a second
        g.p.flap = g.p.beatRate / CROW_SHEET.beats;                    // its wingbeat frames loop this many times a second (two beats in them)
        g.p.flapFor = Math.round(rand(CROW_SHEET.flapCycles[0], CROW_SHEET.flapCycles[1])) / g.p.flap;
        g.p.mode = "flap"; g.p.phase = Math.random(); g.p.modeT = rand(0, g.p.flapFor); g.p.glideFor = rand(CROW_SHEET.glideFor[0], CROW_SHEET.glideFor[1]);
      }
      if ( this.seagull ) {                                            // a slow, deep beat, a few strokes, then a long glide
        g.p.vBase *= 0.7; g.p.v = g.p.vBase * dir;
        g.p.flap = rand(1.5, 2);                                       // wingbeats a second
        g.p.glideFor = rand(3, 7);                                     // seconds gliding (drawn again for each glide)
        g.p.flapFor = Math.round(rand(2, 4.49)) / g.p.flap;            // 2–4 wingbeats before each glide
        g.p.mode = "flap"; g.p.phase = Math.random(); g.p.modeT = rand(0, g.p.flapFor);
      }
      this.rowsSeen.add(row);
      this.#scale(g);
      g.dist = from;
      this.root.addChild(g);
      this.birds.push(g);
      this.spawned++;
    }
    this.#layer();
  }
  /** An ember shed behind a phoenix (from its tail end), drifting down and fading. */
  #ember(g, p) {
    const s = new PIXI.Sprite(glowTexture().speck);
    s.anchor.set(0.5); s.blendMode = PIXI.BLEND_MODES.ADD;
    s.tint = [0xffd27a, 0xff9a3c, 0xff5a1f][Math.floor(Math.random() * 3)];
    const span = p.big * p.f;
    s.position.set(g.x - (p.dir * span * rand(0.2, 0.5)), g.y + rand(-span * 0.08, span * 0.12));
    s.width = s.height = span * rand(0.04, 0.09);
    s.p = { life: 0, max: rand(0.6, 1.3), vx: -p.dir * rand(5, 25) * this.k, vy: rand(10, 35) * this.k };
    this.embers.addChild(s);
  }

  /**
   * The seagull's wings, frame by frame: [frame, next frame, blend]. A few wingbeats, then into the glide only as the
   * beat reaches the frame nearest the glide's pose (GULL_SHEET.match), through the settle frames (slowing as it
   * settles); the glide rises and falls slowly once, starting and ending on its first pose; then out the same way
   * backwards (gathering speed), the wingbeat carrying on from the match frame. No two poses far apart are ever blended.
   */
  #gullWings(p, dt, S = GULL_SHEET) {                               // S: the seagull's sheet, or the crow's (the same sequence)
    const { flap: nFl, glide: nGl, settle: nS, match, settleFor } = S;
    const mPh = match / nFl;
    p.modeT += dt;
    if ( p.mode === "flap" ) {
      const before = p.phase;
      p.phase = (p.phase + (dt * p.flap)) % 1;
      const wrapped = p.phase < before;
      const crossed = wrapped ? ((mPh > before) || (mPh <= p.phase)) : ((before < mPh) && (mPh <= p.phase));
      if ( (p.modeT >= p.flapFor) && crossed ) { p.mode = "in"; p.modeT = 0; p.phase = mPh; }
    } else if ( (p.mode === "in") && (p.modeT >= settleFor) ) { p.mode = "glide"; p.modeT = 0; p.glideFor = rand(S.glideFor[0], S.glideFor[1]); }
    else if ( (p.mode === "glide") && (p.modeT >= p.glideFor) ) { p.mode = "out"; p.modeT = 0; }
    else if ( (p.mode === "out") && (p.modeT >= settleFor) ) { p.mode = "flap"; p.modeT = 0; p.phase = mPh; p.flapFor = Math.round(rand(S.flapCycles[0], S.flapCycles[1])) / p.flap; }
    (this.gullModes ??= new Set()).add(p.mode);
    if ( p.mode === "flap" ) { const at = p.phase * nFl, i = Math.floor(at) % nFl; return [i, (i + 1) % nFl, at - Math.floor(at)]; }
    if ( p.mode === "glide" ) {
      const x = Math.min(1, p.modeT / p.glideFor), gAt = (1 - Math.abs((2 * x) - 1)) * (nGl - 1), gi = Math.floor(gAt);
      return [nFl + gi, nFl + Math.min(nGl - 1, gi + 1), gAt - gi];
    }
    // Settling: the match frame → the settle frames → the glide's first (in: easing to a stop), or backwards (out: easing off).
    const seq = [match, ...Array.from({ length: nS }, (_, k) => nFl + nGl + k), nFl], L = seq.length - 1;
    const x = Math.min(1, p.modeT / settleFor);
    const pos = (p.mode === "in") ? L * (1 - ((1 - x) ** 2)) : L * (1 - (x * x));
    const i = Math.min(L - 1, Math.floor(pos));
    return [seq[i], seq[i + 1], pos - i];
  }

  /** Farther (smaller) birds behind nearer ones; depth flocks change size, so this is redone now and then. */
  #layer() { this.root.children.sort((a, b) => (a === this.embers ? -1 : b === this.embers ? 1 : (a.p?.span ?? 0) - (b.p?.span ?? 0))); }
  tick(dt, t) {
    if ( !this.W ) return;
    this.next -= dt;
    if ( this.single ) {                                               // truly one at a time (the phoenix and seagull: two at most on Many): the next comes a while after the last has gone
      const most = (this.special && (this.freq === 3)) ? 2 : 1;
      if ( (this.birds.length < most) && (t >= (this.nextSingle ?? 0)) && (this.next <= 0) ) {
        if ( this.#spawnFlock() === false ) this.next = 0.3;
        else this.nextSingle = (this.birds.length < most) ? t + rand(this.every[0], this.every[1]) : Infinity;   // a second one (Many) after a pause
      }
    } else if ( this.next <= 0 ) this.next = (this.#spawnFlock() === false) ? 0.3 : rand(this.every[0], this.every[1]);
    const wind = (this.windX ?? 0) * 40;
    const smooth = x => x * x * (3 - (2 * x));
    for ( const g of [...this.birds] ) {
      const p = g.p;
      const prog = Math.max(0, Math.min(1, (p.x - p.xs) / (p.xe - p.xs)));
      const e = smooth(prog);
      if ( p.s0 !== p.s1 ) p.f = p.s0 + ((p.s1 - p.s0) * e);           // in depth: size, speed and height follow the crossing
      p.span = p.big * p.f;
      p.v = p.vBase * p.f * p.dir;                                      // perspective: slower while far, faster while near
      p.x += (p.v + wind) * dt;
      const y = p.y + (p.dy * e) + (Math.sin((t * p.arcF * 6.28) + p.ph) * p.arcA * p.f);
      g.position.set(p.x, y);
      this.#scale(g);
      if ( g.isPhoenix ) {                                             // the sheet: its angle, its wingbeat blended frame to frame
        const fr = phoenixFrames(), { frames: nF } = PHOENIX_SHEET;
        const at = (((t * p.beat) + p.ph) % 1) * nF, i = Math.floor(at) % nF;
        g.a.texture = fr[p.row][i]; g.b.texture = fr[p.row][(i + 1) % nF]; g.b.alpha = at - Math.floor(at);
        g.halo.alpha = 0.35 + (Math.sin((t * 1.3) + p.ph) * 0.1);
        p.emberIn -= dt;
        if ( p.emberIn <= 0 ) { this.#ember(g, p); p.emberIn = 0.035; }
        const gone = (p.dir > 0) ? (p.x > this.W + (p.big * 3)) : (p.x < -(p.big * 3));
        if ( gone ) { g.destroy({ children: true }); this.birds.splice(this.birds.indexOf(g), 1); this.nextSingle = t + rand(this.every[0], this.every[1]); }
        continue;
      }
      // Flap, then glide: the wingbeat's frames loop; the glide's play slowly back and forth (the wings drift a little);
      // between the two, the wingbeat's frame fades into the glide's over a quarter of a second, and back. Two layers
      // (plumage and the rest, tinted).
      const { flap: nFl, glide: nGl } = BIRD_SHEET;
      if ( g.isCrow ) {                                                // the crow: the seagull's sequence, one sharp frame at a time (the nearer of the two)
        const rows = crowFrames()[p.row], [a, b, mix] = this.#gullWings(p, dt, CROW_SHEET);
        g.pa.texture = rows[mix < 0.5 ? a : b];
        g.frame = a; g.flapping = p.mode === "flap";
        const goneC = (p.dir > 0) ? (p.x > this.W + (p.big * 6)) : (p.x < -(p.big * 6));
        if ( goneC ) { g.destroy({ children: true }); this.birds.splice(this.birds.indexOf(g), 1); if ( this.single ) this.nextSingle = t + rand(this.every[0], this.every[1]); }
        continue;
      }
      if ( g.isGull ) {                                                // the seagull: matched, settled transitions (above)
        const rows = gullFrames()[p.row], [a, b, mix] = this.#gullWings(p, dt);
        g.pa.texture = rows[a]; g.pb.texture = rows[b]; g.pb.alpha = mix;
        g.frame = a; g.flapping = p.mode === "flap";
        const goneG = (p.dir > 0) ? (p.x > this.W + (p.big * 6)) : (p.x < -(p.big * 6));
        if ( goneG ) { g.destroy({ children: true }); this.birds.splice(this.birds.indexOf(g), 1); this.nextSingle = t + rand(this.every[0], this.every[1]); }
        continue;
      }
      const fr = birdFrames(this.shape), rows = fr[0][p.row], rowsR = fr[1][p.row];
      const cyc = (t + p.t0) % p.glideEvery;
      const glideStart = p.glideEvery - p.glideFor;
      const gliding = cyc > glideStart;
      const into = Math.min(1, Math.max(0, (cyc - glideStart) / 0.25), Math.max(0, (p.glideEvery - cyc) / 0.25));
      const blend = gliding ? into * into * (3 - (2 * into)) : 0;
      const at = (((t + p.t0) * p.flap) % 1) * nFl, i = Math.floor(at) % nFl;
      const gAt = (1 - Math.abs((((t + p.t0) * 0.45) % 2) - 1)) * (nGl - 1), gi = Math.floor(gAt);
      let a, b, mix;
      if ( blend <= 0 ) { a = i; b = (i + 1) % nFl; mix = at - Math.floor(at); }
      else if ( blend >= 1 ) { a = nFl + gi; b = nFl + Math.min(nGl - 1, gi + 1); mix = gAt - gi; }
      else { a = i; b = nFl + Math.round(gAt); mix = blend; }
      g.pa.texture = rows[a]; g.pb.texture = rows[b]; g.pb.alpha = mix;
      g.ra.texture = rowsR[a]; g.rb.texture = rowsR[b]; g.rb.alpha = mix;
      g.frame = a;
      g.flapping = !gliding;
      const gone = (p.dir > 0) ? (p.x > this.W + (p.big * 6)) : (p.x < -(p.big * 6));
      if ( gone ) { g.destroy({ children: true }); this.birds.splice(this.birds.indexOf(g), 1); if ( this.single ) this.nextSingle = t + rand(this.every[0], this.every[1]); }
    }
    if ( this.embers ) for ( const s of [...this.embers.children] ) {   // the phoenix's embers drift down, flicker and fade
      s.p.life += dt;
      const f = s.p.life / s.p.max;
      if ( f >= 1 ) { s.destroy(); continue; }
      s.x += s.p.vx * dt; s.y += s.p.vy * dt;
      s.alpha = (1 - f) * (0.55 + (Math.random() * 0.45));
    }
    this.layerIn = (this.layerIn ?? 0) - dt;
    if ( this.layerIn <= 0 ) { this.#layer(); this.layerIn = 0.5; }
  }
  info() {
    const deep = this.birds.filter(g => g.p.s0 !== g.p.s1), little = this.birds.filter(g => !g.isPhoenix);
    const hex = n => `#${n.toString(16).padStart(6, "0")}`;
    return { colour: this.colour, shape: this.shape, size: this.size, sizes: this.sizes, freq: this.freq, flying: this.birds.length, spawned: this.spawned, span: this.birds[0]?.p.span ?? null,
      single: this.single, distsSeen: [...(this.seen ??= new Set())].sort(), depthSpawned: this.depthSpawned ?? 0, rowsSeen: [...this.rowsSeen].sort(),
      loaded: this.phoenix ? !!phoenixFrames() : this.seagull ? !!gullFrames() : this.crow ? !!crowFrames() : !!birdFrames(this.shape), seagulls: this.birds.filter(g => g.isGull).length,
      crows: this.birds.filter(g => g.isCrow).length, crowBeats: little.filter(g => g.isCrow).slice(0, 2).map(g => Math.round(g.p.beatRate * 100) / 100),
      sheet: little[0]?.pa.texture.baseTexture.resource?.url?.split("/").pop() ?? null,
      frames: little.slice(0, 3).map(g => `${g.pa.texture.frame.x},${g.pa.texture.frame.y}`),
      gliding: little.filter(g => !g.flapping).length, flappingNow: little.filter(g => g.flapping).length,
      tints: little.filter(g => g.ra).slice(0, 1).map(g => [hex(g.pa.tint), hex(g.ra.tint)])[0] ?? null,
      cellPx: little[0] ? Math.round(Math.abs(little[0].scale.y) * (little[0].isGull ? GULL_SHEET.cell : little[0].isCrow ? CROW_SHEET.cell : BIRD_SHEET.cell)) : null,
      glideFor: little.filter(g => g.isGull).slice(0, 2).map(g => Math.round(g.p.glideFor * 10) / 10), flapRate: little.filter(g => g.isGull).slice(0, 2).map(g => Math.round(g.p.flap * 100) / 100),
      crowModes: [...new Set(little.filter(g => g.isCrow).map(g => g.p.mode))].sort(), crowSprites: little.filter(g => g.isCrow).slice(0, 1).map(g => g.children.length)[0] ?? null,
      gullModes: [...(this.gullModes ?? [])].sort(), gullMode: little.find(g => g.isGull)?.p.mode ?? null,
      phoenixes: this.birds.filter(g => g.isPhoenix).length, embers: this.embers?.children.length ?? 0,
      phoenixFrames: this.birds.filter(g => g.isPhoenix).slice(0, 2).map(g => `${g.a.texture.frame.x},${g.a.texture.frame.y}`),
      depthBirds: deep.slice(0, 3).map(g => ({ f: Math.round(g.p.f * 100) / 100, s0: Math.round(g.p.s0 * 100) / 100, s1: Math.round(g.p.s1 * 100) / 100 })),
      dirs: [...new Set(this.birds.map(g => Math.sign(g.p.v)))] };
  }
}

/**
 * Butterflies (PAT-67e): sprite sheets rendered from a 3D model (README: "Animated Flying Fluttering Butterfly Loop" by
 * LasquetiSpice, CC BY 4.0): one wingbeat of its hover animation (the loop holds five) from nine angles, every 22.5°
 * from the front (0) round to the side, facing right (90), to the back (180), 32 frames each, with motion blur baked in
 * (each frame the average of 10 snapshots across about 2.5 frames' time: fast wingtips smear, the body stays sharp), laid out 16 to a row (two rows an angle, so a sheet
 * stays 2048 × 2304); the other side is the same mirrored. Each butterfly has a heading
 * in 3D that drifts as it wanders: mostly side-on, crossing, but swinging towards you or away at times, which picks the
 * row and gently changes its size and height (nearer: bigger and a little lower). It lifts a little on each downstroke.
 * Colour (Orange, the model's own · Blue · White · Yellow: recoloured sheets · Mixed · Fae: its own render, see-through
 * with glowing veins and rims and a bloom, plus a faint pulsing halo), Size (toggles) and Frequency (how
 * many about) come from the panel. Behind the puppets; Windy carries them; each screen draws its own.
 */
const BUTTERFLY_SHEET = { cell: 128, angles: 9, step: 22.5, frames: 32, cols: 16, fill: 0.7 };   // fill: how much of a cell's width the wings span (side view)
const BUTTERFLY_COLOURS = ["orange", "blue", "white", "yellow"];        // the natural ones (Mixed picks among these)
const BUTTERFLY_SHEETS = [...BUTTERFLY_COLOURS, "fae"];                // Fae: its own render (see-through, glowing), not in Mixed
let butterflyFrames = null;
/** The four sheets cut into frames: frames[colour][row][frame] (loaded once; empty until the pictures are in). */
function butterflySheets() {
  if ( butterflyFrames ) return butterflyFrames;
  butterflyFrames = {};
  for ( const c of BUTTERFLY_SHEETS ) {
    const base = PIXI.BaseTexture.from(`modules/puppet-art-theater/art/creatures/butterfly-${c}.webp`);
    const cut = () => {
      const { cell, angles, frames, cols } = BUTTERFLY_SHEET;
      const perAngle = Math.ceil(frames / cols);
      butterflyFrames[c] = Array.from({ length: angles }, (_, r) => Array.from({ length: frames }, (_, f) =>
        new PIXI.Texture(base, new PIXI.Rectangle((f % cols) * cell, ((r * perAngle) + Math.floor(f / cols)) * cell, cell, cell))));
    };
    if ( base.valid ) cut(); else base.once("loaded", cut);
  }
  return butterflyFrames;
}
class Butterflies extends Effect {
  constructor(ctx, v) {
    super();
    const { colour, size, freq, beat } = parseChoice("butterflies", v);
    Object.assign(this, { colour, sizes: [].concat(size), freq, wing: beat });
    this.beats = { 1: [2.75, 4], 2: [5.5, 8], 3: [11, 16] }[beat] ?? [2.75, 4];   // wingbeats a second: Slow · Medium · Fast
    this.spans = { 1: [12, 18], 2: [22, 32], 3: [40, 56] };            // wingspan range in px (at 1920 wide), per distance
    this.want = [3, 7, 14][freq - 1];                                  // about this many on screen
    this.flies = [];
    this.spawned = 0;
    this.next = 0;
    this.rowsSeen = new Set();
    butterflySheets();
  }
  get moving() { return true; }
  layout(W, H) { this.W = W; this.H = H; this.k = Math.max(0.6, W / 1920); }
  #spawn() {
    const W = this.W, H = this.H, k = this.k;
    const colour = this.colour === "mixed" ? BUTTERFLY_COLOURS[Math.floor(Math.random() * 4)] : this.colour;
    const frames = butterflySheets()[colour];
    if ( !frames ) return false;                                       // its sheet is still loading
    const dist = this.sizes[Math.floor(Math.random() * this.sizes.length)];
    const span = rand(this.spans[dist][0], this.spans[dist][1]) * k;
    // Two frames at once: the current one, and the next laid over it, faded in by how far the wingbeat is between them,
    // so the flap glides between poses at any speed and screen rate (no uneven stepping).
    const s = new PIXI.Container();
    if ( colour === "fae" ) {                                         // Fae: a faint halo behind it, pulsing
      s.halo = new PIXI.Sprite(glowTexture().halo);
      s.halo.anchor.set(0.5); s.halo.blendMode = PIXI.BLEND_MODES.ADD; s.halo.tint = 0xb38cff;
      s.halo.width = s.halo.height = BUTTERFLY_SHEET.cell * 0.9;
      s.addChild(s.halo);
    }
    s.a = new PIXI.Sprite(frames[4][0]); s.b = new PIXI.Sprite(frames[4][1]);
    for ( const sp of [s.a, s.b] ) { sp.anchor.set(0.5); s.addChild(sp); }
    const fromLeft = Math.random() < 0.5;
    s.p = {
      x: fromLeft ? -span * 2 : W + (span * 2), y: rand(0.25, 0.85) * H, base: fromLeft ? 90 : 270, theta: fromLeft ? 90 : 270, z: 0,
      v: rand(18, 38) * k * (0.6 + (span / (40 * k))), swing: rand(0.15, 0.35), ph: rand(0, 6.28), beat: rand(this.beats[0], this.beats[1]),   // wingbeats a second (the sheet holds one beat), from Wing speed
     
      span, colour, frames
    };
    s.colourName = colour;
    this.root.addChild(s);
    this.flies.push(s);
    this.spawned++;
    return true;
  }
  tick(dt, t) {
    if ( !this.W ) return;
    this.next -= dt;
    if ( (this.next <= 0) && (this.flies.length < this.want) ) { this.next = this.#spawn() ? rand(0.4, 1.6) : 0.3; }   // keep about `want` about
    const wind = (this.windX ?? 0) * 35;
    const { angles, step, frames: nF, fill } = BUTTERFLY_SHEET;
    for ( const s of [...this.flies] ) {
      const p = s.p;
      // The heading in 3D (0 towards you · 90 right · 180 away · 270 left): side-on, crossing, with swings towards or away.
      p.theta = p.base + (Math.sin((t * p.swing) + p.ph) * 55) + (Math.sin((t * p.swing * 2.7) + (p.ph * 1.3)) * 20);
      const rad = p.theta * Math.PI / 180;
      p.z = Math.max(-1, Math.min(1, p.z + (Math.cos(rad) * dt * 0.35)));   // heading towards you brings it nearer (z → 1)
      const flap = ((t * p.beat) + p.ph) % 1;                          // one wingbeat, 0..1 (the sheet's 16 frames)
      const lift = Math.max(0, Math.sin(flap * Math.PI * 2)) * 0.9;     // each downstroke lifts it a little
      p.x += ((Math.sin(rad) * p.v) + wind) * dt;
      p.y += ((Math.sin((t * 0.7) + p.ph) * p.v * 0.35) - (lift * p.v * 0.5) + (p.v * 0.22)) * dt;   // and it sinks between beats
      p.y = Math.max(this.H * 0.12, Math.min(this.H * 0.9, p.y));
      // The row for its heading (0–180 as drawn; 180–360 the same, mirrored), the frame for its wingbeat.
      const a = ((p.theta % 360) + 360) % 360;
      const mirror = a > 180;
      const row = Math.min(angles - 1, Math.round((mirror ? 360 - a : a) / step));
      const at = flap * nF, i = Math.floor(at) % nF;
      s.a.texture = p.frames[row][i];
      s.b.texture = p.frames[row][(i + 1) % nF];
      s.b.alpha = at - Math.floor(at);                                  // the blend towards the next frame
      if ( s.halo ) s.halo.alpha = 0.28 + (Math.sin((t * 1.6) + p.ph) * 0.1);
      this.rowsSeen.add(row);
      const near = 1 + (p.z * 0.25);
      const px = (p.span / fill) * near;                               // the cell's size on screen for this wingspan
      const sc = px / BUTTERFLY_SHEET.cell;
      s.scale.set(mirror ? -sc : sc, sc);
      s.position.set(p.x, p.y + (p.z * this.H * 0.04));
      s.zIndexValue = p.span * near;
      const gone = (p.x > this.W + (px * 2)) || (p.x < -(px * 2));
      if ( gone ) { s.destroy({ children: true }); this.flies.splice(this.flies.indexOf(s), 1); }
    }
    this.root.children.sort((x, y) => (x.zIndexValue ?? 0) - (y.zIndexValue ?? 0));   // farther behind nearer
  }
  info() {
    return { colour: this.colour, sizes: this.sizes, freq: this.freq, wing: this.wing, beats: this.flies.map(s => Math.round(s.p.beat * 100) / 100), flying: this.flies.length, want: this.want, spawned: this.spawned,
      colours: [...new Set(this.flies.map(s => s.colourName))].sort(), rowsSeen: [...this.rowsSeen].sort(), spans: this.flies.map(s => Math.round(s.p.span)),
      frames: this.flies.slice(0, 3).map(s => (s.a?.texture?.frame ? `${s.a.texture.frame.x},${s.a.texture.frame.y}` : null)),
      blends: this.flies.slice(0, 3).map(s => Math.round((s.b?.alpha ?? 0) * 100) / 100), loaded: BUTTERFLY_SHEETS.filter(c => butterflySheets()[c]), halos: this.flies.filter(s => s.halo).length };
  }
}

/**
 * Fairies (PAT-67f): tiny glowing fairies that dart: a quick zip to a new spot, a pause hovering (bobbing), another zip,
 * leaving a short trail of glittering specks in their colour (brightest while darting); after a while they dart away.
 * Medium and Large are little figures seen from the side, with two pairs of thin see-through wings that buzz too fast to
 * see clearly (a shimmer); Small is just a glowing orb with wings (a figure would be too tiny to read). Glow (Gold ·
 * Pink · Blue · Green · Mixed), Size (toggles) and Frequency (about 2, 5 or 10 about) come from the panel. They glow,
 * so they show best on darker scenes. Behind the puppets; Windy nudges them; each screen draws its own.
 */
const FAIRY_GLOWS = { gold: 0xffd54f, pink: 0xff7ac8, blue: 0x6ec6ff, green: 0x7dff9a };
let fairyTex = null;
const glowTexture = () => (fairyTex ??= {
  halo: dotTexture(64, [[0, "rgba(255,255,255,0.9)"], [0.25, "rgba(255,255,255,0.45)"], [0.6, "rgba(255,255,255,0.12)"], [1, "rgba(255,255,255,0)"]]),
  speck: dotTexture(16, [[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,0.7)"], [1, "rgba(255,255,255,0)"]])
});
class Fairies extends Effect {
  constructor(ctx, v) {
    super();
    const { glow, size, freq } = parseChoice("fairies", v);
    Object.assign(this, { glow, sizes: [].concat(size), freq });
    this.heights = { 1: [8, 11], 2: [18, 24], 3: [32, 42] };          // figure height (or orb size) in px at 1920 wide
    this.want = [2, 5, 10][freq - 1];
    this.fairies = [];
    this.trail = new PIXI.Container();
    this.root.addChild(this.trail);
    this.spawned = 0;
    this.next = 0;
  }
  get moving() { return true; }
  layout(W, H) { this.W = W; this.H = H; this.k = Math.max(0.6, W / 1920); }
  #fairy(h, colour, figure) {
    const T = glowTexture();
    const g = new PIXI.Container();
    const halo = new PIXI.Sprite(T.halo);
    halo.anchor.set(0.5); halo.tint = colour; halo.blendMode = PIXI.BLEND_MODES.ADD;
    halo.width = halo.height = h * (figure ? 2.4 : 3.2);
    const wings = new PIXI.Container();
    const wing = (len, wid, rot) => { const w = new PIXI.Graphics().beginFill(0xffffff, 0.38).drawEllipse(len / 2, 0, len / 2, wid).endFill(); w.rotation = rot; w.tint = colour; w.blendMode = PIXI.BLEND_MODES.ADD; return w; };
    if ( figure ) {                                                    // two pairs of thin wings at the back, swept up and back
      wings.position.set(-h * 0.06, -h * 0.12);
      wings.addChild(wing(h * 0.62, h * 0.09, -2.1), wing(h * 0.5, h * 0.08, -2.6), wing(h * 0.46, h * 0.07, -1.7), wing(h * 0.38, h * 0.06, -2.9));
    } else {
      wings.addChild(wing(h * 0.8, h * 0.16, -2.3), wing(h * 0.7, h * 0.14, -0.85));
    }
    const body = new PIXI.Graphics();
    if ( figure ) {                                                    // seen from the side, facing right: head, a little dress, legs trailing
      const skin = 0xfff6e8;
      body.beginFill(skin, 1).drawCircle(h * 0.08, -h * 0.34, h * 0.11).endFill();
      body.beginFill(colour, 1).moveTo(h * 0.02, -h * 0.24).quadraticCurveTo(h * 0.16, -h * 0.05, h * 0.12, h * 0.12)
        .lineTo(-h * 0.14, h * 0.14).quadraticCurveTo(-h * 0.06, -h * 0.06, h * 0.02, -h * 0.24).closePath().endFill();
      body.lineStyle({ width: Math.max(1, h * 0.045), color: skin }).moveTo(-h * 0.02, h * 0.12).lineTo(-h * 0.12, h * 0.34)
        .moveTo(h * 0.06, h * 0.12).lineTo(h * 0.0, h * 0.32);
      body.lineStyle(0).beginFill(0xffffff, 0.9).drawCircle(h * 0.08, -h * 0.34, h * 0.04).endFill();   // a bright glint
    } else {
      body.beginFill(0xffffff, 1).drawCircle(0, 0, h * 0.18).endFill();
      body.beginFill(colour, 0.9).drawCircle(0, 0, h * 0.28).endFill();
      body.beginFill(0xffffff, 1).drawCircle(0, 0, h * 0.14).endFill();
    }
    g.addChild(halo, wings, body);
    Object.assign(g, { halo, wings, body, figure });
    return g;
  }
  #target(p) {                                                         // somewhere new to dart to (a fair way off, inside the scene)
    const W = this.W, H = this.H;
    for ( let i = 0; i < 6; i++ ) {
      const x = rand(0.06, 0.94) * W, y = rand(0.15, 0.82) * H;
      if ( Math.hypot(x - p.x, y - p.y) > W * 0.12 ) return [x, y];
    }
    return [rand(0.06, 0.94) * W, rand(0.15, 0.82) * H];
  }
  #spawn() {
    const W = this.W, H = this.H, k = this.k;
    const dist = this.sizes[Math.floor(Math.random() * this.sizes.length)];
    const h = rand(this.heights[dist][0], this.heights[dist][1]) * k;
    const name = this.glow === "mixed" ? Object.keys(FAIRY_GLOWS)[Math.floor(Math.random() * 4)] : this.glow;
    const g = this.#fairy(h, FAIRY_GLOWS[name], dist > 1);
    const fromLeft = Math.random() < 0.5;
    g.p = { x: fromLeft ? -h * 2 : W + (h * 2), y: rand(0.2, 0.75) * H, h, colour: FAIRY_GLOWS[name], name, mode: "dart", life: 0, stay: rand(10, 22),
      speed: rand(320, 560) * k * (0.7 + (dist * 0.2)), hover: 0, ph: rand(0, 6.28), sparkleIn: 0 };
    [g.p.tx, g.p.ty] = this.#target(g.p);
    this.root.addChild(g);
    this.fairies.push(g);
    this.spawned++;
    this.root.children.sort((a, b) => (a === this.trail ? -1 : b === this.trail ? 1 : (a.p?.h ?? 0) - (b.p?.h ?? 0)));   // trail at the back; farther behind nearer
  }
  #sparkle(p, darting) {
    const s = new PIXI.Sprite(glowTexture().speck);
    s.anchor.set(0.5); s.tint = p.colour; s.blendMode = PIXI.BLEND_MODES.ADD;
    s.position.set(p.x + rand(-p.h * 0.2, p.h * 0.2), p.y + rand(-p.h * 0.1, p.h * 0.3));
    s.width = s.height = p.h * rand(0.12, 0.26) * (darting ? 1.2 : 0.8);
    s.p = { life: 0, max: rand(0.5, 0.9), vy: rand(8, 22) * this.k, a: darting ? 1 : 0.6 };
    this.trail.addChild(s);
  }
  tick(dt, t) {
    if ( !this.W ) return;
    this.next -= dt;
    if ( (this.next <= 0) && (this.fairies.filter(f => f.p.mode !== "leave").length < this.want) ) { this.#spawn(); this.next = rand(0.5, 1.8); }
    const wind = (this.windX ?? 0) * 25;
    for ( const g of [...this.fairies] ) {
      const p = g.p;
      p.life += dt;
      if ( (p.life > p.stay) && (p.mode !== "leave") ) { p.mode = "leave"; p.tx = p.x < this.W / 2 ? -p.h * 4 : this.W + (p.h * 4); p.ty = p.y + rand(-0.1, 0.1) * this.H; }
      let darting = false;
      if ( p.mode === "hover" ) {                                      // hovering in place, bobbing; then off to a new spot
        p.hover -= dt;
        p.x += wind * dt;
        g.position.set(p.x + (Math.sin((t * 2.2) + p.ph) * p.h * 0.15), p.y + (Math.sin((t * 3.1) + p.ph) * p.h * 0.25));
        if ( p.hover <= 0 ) { p.mode = "dart"; [p.tx, p.ty] = this.#target(p); }
      } else {                                                         // a quick zip towards the target (or away, when leaving)
        darting = true;
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
        const step = Math.min(d, p.speed * dt * Math.min(1, 0.35 + (d / (this.W * 0.2))));   // eases off near the end
        if ( d > 0.5 ) { p.x += (dx / d) * step; p.y += (dy / d) * step; g.scale.x = dx >= 0 ? 1 : -1; }
        g.position.set(p.x, p.y);
        if ( (p.mode === "dart") && (d < p.h * 0.5) ) { p.mode = "hover"; p.hover = rand(0.6, 2.2); }
      }
      g.wings.scale.y = rand(0.35, 1);                                 // a buzz too fast to see: a shimmer
      g.wings.alpha = rand(0.55, 1);
      g.halo.alpha = 0.75 + (Math.sin((t * 4) + p.ph) * 0.2);
      p.sparkleIn -= dt;
      if ( p.sparkleIn <= 0 ) { this.#sparkle(p, darting); p.sparkleIn = darting ? 0.025 : 0.12; }
      const gone = (p.mode === "leave") && ((p.x < -p.h * 3) || (p.x > this.W + (p.h * 3)));
      if ( gone ) { g.destroy({ children: true }); this.fairies.splice(this.fairies.indexOf(g), 1); }
    }
    for ( const s of [...this.trail.children] ) {                      // the glitter fades and drifts down
      s.p.life += dt;
      const f = s.p.life / s.p.max;
      if ( f >= 1 ) { s.destroy(); continue; }
      s.y += s.p.vy * dt;
      s.alpha = s.p.a * (1 - f) * (0.6 + (Math.random() * 0.4));       // a twinkle
    }
  }
  info() {
    return { glow: this.glow, sizes: this.sizes, freq: this.freq, flying: this.fairies.length, want: this.want, spawned: this.spawned, sparkles: this.trail.children.length,
      colours: [...new Set(this.fairies.map(g => g.p.name))].sort(), modes: [...new Set(this.fairies.map(g => g.p.mode))].sort(),
      figures: this.fairies.filter(g => g.figure).length, orbs: this.fairies.filter(g => !g.figure).length };
  }
}

/** A small seeded random generator: the same seed gives the same numbers on every screen. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Thunderstorm (PAT-67): a storm sky (cold blue-grey darkening), slanted rain, and lightning at irregular intervals.
 * The lightning follows a schedule worked out from the server clock, so every screen sees each flash (and the same
 * bolts) at the same moment, late joiners too, with nothing sent. Time is cut into windows; each window has one
 * strike at a seeded offset, which keeps strikes at least 3 s apart. With Rain or Darken also on, its own rain or
 * darkening steps aside and theirs is used. Flashes are short and never full white.
 */
class Thunderstorm extends Effect {
  constructor(ctx, d) {
    super();
    this.ctx = ctx;
    this.d = d;
    this.win = lvl(d, 15, 9, 4.5) * 1000;                  // Distant storm · Thunderstorm · Violent storm: one strike per window…
    this.spread = lvl(d, 7.5, 4.5, 1.5) * 1000;            // …at an offset up to this: gaps 7.5–22.5 s · 4.5–13.5 s · 3–6 s
    this.sky = new PIXI.Graphics();
    this.sky.blendMode = PIXI.BLEND_MODES.MULTIPLY;
    this.skyColour = lvl(d, 0xb4bfcf, 0x8793a8, 0x5f6b82);
    this.rain = new Rain(ctx, lvl(d, 1, 2, 3));
    this.bolts = new PIXI.Container();
    this.glow = new PIXI.Container();
    this.root.addChild(this.sky, this.rain.root, this.glow, this.bolts);
    this.fired = [];                                       // the windows that struck on this screen (tests compare screens)
    const now = Thunderstorm.now();
    const k = Math.floor(now / this.win);
    this.last = (now >= this.strikeAt(k)) ? k : k - 1;     // nothing fires for a strike already past when it was switched on
  }
  static now() { return game.time?.serverTime ?? Date.now(); }
  get moving() { return true; }
  /** Window k's strike: when, and what (all from a seed, so the same everywhere). */
  plan(k) {
    const r = seeded((k * 2654435761) ^ (this.d * 97));
    const at = (k * this.win) + (r() * this.spread);
    if ( this.d === 1 ) return { k, at, sheet: true, bolts: 0, over: false, r };          // Distant storm: sheet lightning only
    const bolts = this.d === 2 ? (r() < 0.5 ? 1 : 0) : (r() < 0.75 ? (r() < 0.3 ? 2 : 1) : 0);
    return { k, at, sheet: false, bolts, over: (this.d === 3) && (r() < 0.4), r };
  }
  strikeAt(k) { return this.plan(k).at; }
  layout(W, H) {
    this.W = W; this.H = H;
    this.sky.clear().beginFill(this.skyColour, 1).drawRect(0, 0, W, H).endFill();
    this.rain.layout(W, H);
  }
  #peer(key) { return [...(this.peers?.values() ?? [])].some(e => (e.key === key) && !e.leaving); }
  tick(dt, t) {
    this.ownRain = !this.#peer("rain");
    this.ownSky = !this.#peer("darken");
    this.rain.root.visible = this.ownRain;
    this.sky.visible = this.ownSky;
    if ( this.ownRain ) {
      this.rain.windX = (this.windX ?? 0) - lvl(this.d, 0, 0.3, 1.5);   // Violent storm: wind-driven, lashing rain
      this.rain.tick(dt, t);
    }
    const now = Thunderstorm.now();
    const k = Math.floor(now / this.win);
    for ( const w of [k - 1, k] ) {
      if ( w <= this.last ) continue;
      const p = this.plan(w);
      if ( now < p.at ) continue;
      this.last = w;
      if ( now - p.at < 1500 ) this.#strike(p);           // a strike missed by more than a moment (a hidden tab) is skipped
    }
  }
  #strike(p) {
    this.fired.push(p.k);
    if ( this.fired.length > 20 ) this.fired.shift();
    this.lastThunder = thunderFor(p, this.d) ?? this.lastThunder;   // PAT-93: its thunder, by how close it is (when the filter's sound is on here)
    const { W, H } = this, r = p.r;
    const anim = this.ctx;
    // The flash: a short flicker of cold light over the scenery (Violent storm sometimes over the puppets too).
    const flash = (box, alpha, ms, colour = 0xdfe8ff) => {
      const g = new PIXI.Graphics().beginFill(colour, 1).drawRect(0, 0, W, H).endFill();
      g.blendMode = PIXI.BLEND_MODES.ADD;
      g.alpha = 0;
      box.addChild(g);
      anim.tween({ duration: ms, ease: k => k,
        update: k => { if ( !g.destroyed ) g.alpha = alpha * (1 - k) ** 2 * ((k < 0.35) && (Math.random() < 0.45) ? 0.35 : 1); },
        done: () => { if ( !g.destroyed ) g.destroy(); } });
    };
    if ( p.sheet ) {                                       // Distant storm: a faint glow flickering along the horizon
      const g = new PIXI.Sprite(moreTex().beam);
      g.anchor.set(0.5, 0); g.rotation = Math.PI / 2; g.blendMode = PIXI.BLEND_MODES.ADD;
      g.width = H * 0.45; g.height = W * 1.2; g.position.set(W * 1.1, rand(0.02, 0.12) * H); g.tint = 0xcfdcff; g.alpha = 0;
      this.glow.addChild(g);
      anim.tween({ duration: 900, ease: k => k, update: k => { if ( !g.destroyed ) g.alpha = 0.22 * (1 - k) * ((Math.random() < 0.5) ? 0.4 : 1); }, done: () => { if ( !g.destroyed ) g.destroy(); } });
      anim.kick();
      return;
    }
    flash(this.glow, lvl(this.d, 0.15, 0.28, 0.42), 650);
    if ( p.over && anim.overlay ) flash(anim.overlay, 0.3, 500);   // never full white
    const path = (x0, y0, x1, y1, rough) => {
      let pts = [[x0, y0], [x1, y1]];
      for ( let i = 0; i < 6; i++ ) {
        const next = [pts[0]];
        for ( let j = 1; j < pts.length; j++ ) {
          const [ax, ay] = pts[j - 1], [bx, by] = pts[j];
          const len = Math.hypot(bx - ax, by - ay);
          next.push([((ax + bx) / 2) + ((r() - 0.5) * len * rough), (ay + by) / 2], [bx, by]);
        }
        pts = next;
      }
      return pts;
    };
    const draw = (g, pts, width, colour, alpha) => { g.lineStyle({ width, color: colour, alpha, join: "round", cap: "round" }); g.moveTo(...pts[0]); for ( const q of pts.slice(1) ) g.lineTo(...q); };
    for ( let b = 0; b < p.bolts; b++ ) {
      const x0 = (0.12 + (r() * 0.76)) * W, x1 = x0 + ((r() - 0.5) * 0.3 * W), y1 = (0.4 + (r() * 0.35)) * H;
      const main = path(x0, -10, x1, y1, 0.35);
      const glow = new PIXI.Graphics(), core = new PIXI.Graphics();
      draw(glow, main, 12, 0x9cc4ff, 0.45);
      draw(core, main, 2.5, 0xffffff, 1);
      for ( let f = 0; f < 2; f++ ) {
        const at = main[Math.floor((0.2 + (r() * 0.5)) * main.length)];
        const fork = path(at[0], at[1], at[0] + ((r() - 0.5) * 0.24 * W), at[1] + ((0.08 + (r() * 0.12)) * H), 0.4);
        draw(glow, fork, 6, 0x9cc4ff, 0.3);
        draw(core, fork, 1.5, 0xffffff, 0.85);
      }
      const Blur = PIXI.BlurFilter ?? PIXI.filters?.BlurFilter;
      if ( Blur ) glow.filters = [new Blur(6, 3)];
      for ( const g of [glow, core] ) g.blendMode = PIXI.BLEND_MODES.ADD;
      const bolt = new PIXI.Container();
      bolt.addChild(glow, core);
      bolt.alpha = 0;
      this.bolts.addChild(bolt);
      anim.tween({ duration: 600, delay: b * 260, ease: k => k,          // a double strike: the second just after
        update: k => { if ( !bolt.destroyed ) bolt.alpha = (k < 0.3 ? (Math.random() < 0.6 ? 1 : 0.2) : (1 - ((k - 0.3) / 0.7))); },
        done: () => { if ( !bolt.destroyed ) bolt.destroy({ children: true }); } });
    }
    anim.kick();
  }
  /** For tests: what it's doing, and the next strikes it will make (the same on every screen). */
  info() {
    const now = Thunderstorm.now(), k = Math.floor(now / this.win);
    const next = [k, k + 1, k + 2, k + 3, k + 4, k + 5].map(w => this.plan(w)).filter(p => p.at > now).slice(0, 4).map(p => ({ k: p.k, at: Math.round(p.at), bolts: p.bolts, sheet: p.sheet }));
    const gaps = [];
    for ( let w = k; w < k + 30; w++ ) gaps.push(this.plan(w + 1).at - this.plan(w).at);
    return { fired: [...this.fired], next, ownRain: !!this.ownRain, ownSky: !!this.ownSky, minGap: Math.round(Math.min(...gaps)), maxGap: Math.round(Math.max(...gaps)), lastThunder: this.lastThunder ?? null };
  }
}

const EFFECTS = { windy: Windy, flurry: Flurry, tintRed: TintRed, tintWarm: TintWarm, tintCool: TintCool, tintBlue: TintBlue, tintGreen: TintGreen, darken: Darken, saturate: Saturate, contrast: Contrast, blur: Blur, birds: Birds, butterflies: Butterflies, fairies: Fairies, flashback: Flashback, bloom: Bloom,
  underwater: Underwater, sunbeams: Sunbeams, dust: DustMotes, fog: Fog, ghostFog: GhostFog, smoke: Smoke, rain: Rain, thunder: Thunderstorm, snow: Snow, petals: Petals, leaves: Leaves, fire: Fire, ash: Ash, fireflies: Fireflies,
  vignette: Vignette };

/* -------------------------------------------- */
/*  One-time actions (PAT-67a)                  */
/* -------------------------------------------- */

/**
 * PAT-67a: blood stains darken the backdrop under them (multiply). With no backdrop the map shows through, but it's a
 * separate picture the stage can't darken: multiplying with nothing comes out black, so there they're plain dark red.
 */
const stainBlend = anim => (anim.mapShown?.() ? PIXI.BLEND_MODES.NORMAL : PIXI.BLEND_MODES.MULTIPLY);

/** Played once (no checkbox): Earthquake shakes the stage (done by the renderer), Blood splatter is drawn here. */
export const BACKDROP_ACTIONS = ["earthquake", "jiggle", "blood", "flash", "lightning", "shockwave", "spiritSwirl"];

let splats = null;
let shockMap = null;                                   // the shockwave's displacement ring (made once)
let wobbleMap = null;                                  // the jiggle's wavy displacement (made once)
/** Wavy displacement (Jiggle, Underwater): sideways push changes with height and vertical push with width (three waves each way). */
function getWobbleMap() {
  wobbleMap ??= (() => {
    const size = 256, c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d"), img = ctx.createImageData(size, size);
    for ( let y = 0; y < size; y++ ) for ( let x = 0; x < size; x++ ) {
      const i = ((y * size) + x) * 4;
      img.data[i] = 128 + (127 * Math.sin((y / size) * Math.PI * 6));
      img.data[i + 1] = 128 + (127 * Math.sin(((x / size) * Math.PI * 6) + 1.3));
      img.data[i + 2] = 128; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return PIXI.Texture.from(c);
  })();
  return wobbleMap;
}

/** A few blood splat shapes: a lumpy blob with droplets flung out round it (made once). */
function splatTextures() {
  if ( splats ) return splats;
  splats = [11, 29, 47, 83].map(seed => {
    let r = seed;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    const size = 256, c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    const cx = size / 2, cy = size / 2;
    ctx.fillStyle = "rgba(150,18,14,1)";
    for ( let i = 0; i < 14; i++ ) {                      // the lumpy middle
      const a = rnd() * Math.PI * 2, d = rnd() * 30;
      ctx.beginPath(); ctx.arc(cx + (Math.cos(a) * d), cy + (Math.sin(a) * d), 18 + (rnd() * 26), 0, Math.PI * 2); ctx.fill();
    }
    for ( let i = 0; i < 22; i++ ) {                      // droplets flung outward, some with a streak
      const a = rnd() * Math.PI * 2, d = 55 + (rnd() * 65), rad = 2 + (rnd() * 7);
      const x = cx + (Math.cos(a) * d), y = cy + (Math.sin(a) * d);
      if ( rnd() < 0.5 ) {
        ctx.strokeStyle = "rgba(150,18,14,0.95)"; ctx.lineWidth = rad * 0.9;
        ctx.beginPath(); ctx.moveTo(cx + (Math.cos(a) * (d - 25)), cy + (Math.sin(a) * (d - 25))); ctx.lineTo(x, y); ctx.stroke();
      }
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 70);   // darker, wetter middle
    g.addColorStop(0, "rgba(60,0,0,0.7)"); g.addColorStop(1, "rgba(60,0,0,0)");
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
    return PIXI.Texture.from(c);
  });
  return splats;
}

let streaks = null;
/** Thrown-paint streaks: a tapered stroke, heavier at the impact end, with spray along it (made once; drawn left to right). */
function streakTextures() {
  if ( streaks ) return streaks;
  streaks = [5, 17, 61].map(seed => {
    let r = seed;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    const Wt = 512, Ht = 128, c = document.createElement("canvas");
    c.width = Wt; c.height = Ht;
    const ctx = c.getContext("2d");
    const mid = Ht / 2;
    ctx.fillStyle = "rgba(150,18,14,1)";
    // The stroke: thick at the right (impact), tapering to a point on the left, slightly wavy.
    ctx.beginPath();
    const top = [], bottom = [];
    for ( let i = 0; i <= 40; i++ ) {
      const x = 20 + ((i / 40) * (Wt - 90));
      const th = 3 + (((i / 40) ** 1.6) * 26) + ((rnd() - 0.5) * 4);
      const wob = Math.sin((i / 40) * Math.PI * 2) * 6;
      top.push([x, mid + wob - th]); bottom.push([x, mid + wob + th]);
    }
    ctx.moveTo(...top[0]);
    for ( const pt of top ) ctx.lineTo(...pt);
    for ( const pt of bottom.reverse() ) ctx.lineTo(...pt);
    ctx.closePath(); ctx.fill();
    // The impact blob at the right end.
    for ( let i = 0; i < 8; i++ ) { ctx.beginPath(); ctx.arc(Wt - 75 + (rnd() * 40), mid + ((rnd() - 0.5) * 40), 14 + (rnd() * 18), 0, Math.PI * 2); ctx.fill(); }
    // Spray dots along and around the stroke.
    for ( let i = 0; i < 45; i++ ) {
      const x = 30 + (rnd() * (Wt - 60)), y = mid + ((rnd() - 0.5) * (30 + ((x / Wt) * 70)));
      ctx.beginPath(); ctx.arc(x, y, 1 + (rnd() * 4 * (x / Wt)), 0, Math.PI * 2); ctx.fill();
    }
    return PIXI.Texture.from(c);
  });
  return streaks;
}

/** The effects that are built so far (the others show as "coming next" in Backstage). */
export const FX_BUILT = new Set(Object.keys(EFFECTS));

/* -------------------------------------------- */
/*  The manager                                 */
/* -------------------------------------------- */

export class FxManager {
  /**
   * @param {PIXI.Container} layer   over the backdrop, under the floor bar and puppets
   * @param {object} anim            { tween, untween, kick }
   * @param {string[]} order         every effect key, in drawing order
   */
  constructor(layer, anim, order) {
    this.layer = layer;
    this.anim = anim;
    this.order = order;
    this.live = new Map();       // key -> { fx, leaving }
    this.ticker = null;
    this.last = 0;
  }

  /** Show exactly these effects, { effect: degree } (others fade out; a changed degree crossfades). */
  set(map, { instant = false } = {}) {
    const want = new Map(Object.entries(map ?? {}).filter(([k]) => EFFECTS[k]));
    for ( const [id, entry] of this.live ) {
      if ( entry.leaving ) continue;
      if ( want.get(entry.key) !== entry.degree ) this.#fade(id, entry, 0, instant);   // gone, or at another degree
    }
    for ( const [key, degree] of want ) {
      const id = `${key}@${degree}`;
      const entry = this.live.get(id);
      if ( entry && !entry.leaving ) continue;
      if ( entry?.leaving ) { entry.leaving = false; this.#fade(id, entry, 1, instant); continue; }
      const fx = new EFFECTS[key](this.anim, degree);
      fx.layout(window.innerWidth, window.innerHeight);
      fx.root.alpha = instant ? 1 : 0;
      const e = { fx, key, degree, leaving: false };
      this.live.set(id, e);
      this.#fade(id, e, 1, instant);
    }
    this.#restack();
    this.#updateTicker();
    this.anim.kick();
  }

  #restack() {
    for ( const key of this.order ) {
      for ( const e of this.live.values() ) if ( e.key === key ) this.layer.addChild(e.fx.root);   // re-adding moves it to the top: keeps the order
    }
  }

  #fade(key, entry, to, instant) {
    entry.gen = (entry.gen ?? 0) + 1;
    const gen = entry.gen;
    if ( to === 0 ) entry.leaving = true;
    const from = entry.fx.root.alpha;
    const done = () => {
      if ( gen !== entry.gen ) return;
      entry.fx.root.alpha = to;
      if ( to === 0 ) { entry.fx.destroy(); this.live.delete(key); this.#updateTicker(); }
      this.anim.kick();
    };
    if ( instant ) return done();
    this.anim.tween({ duration: 700, ease: easeInOut,
      update: k => { if ( gen === entry.gen ) entry.fx.root.alpha = from + ((to - from) * k); },
      done });
  }

  /** Moving effects need a frame every frame: a never-ending tween drives them while any is on. */
  #updateTicker() {
    const moving = [...this.live.values()].some(e => e.fx.moving);
    if ( moving && !this.ticker ) {
      this.last = performance.now();
      this.ticker = this.anim.tween({ duration: Number.MAX_SAFE_INTEGER, ease: k => k, update: () => this.#tick() });
    } else if ( !moving && this.ticker ) {
      this.anim.untween(this.ticker);
      this.ticker = null;
    }
  }

  #tick() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);     // a long pause (hidden tab) doesn't make them jump
    this.last = now;
    const t = now / 1000;
    // Windy and Flurry make a wind (with gusts) that the other effects lean and drift with, eased by their fades.
    let wind = 0;
    for ( const e of this.live.values() ) if ( e.fx.windAt ) wind += e.fx.windAt(t) * e.fx.root.alpha;
    for ( const e of this.live.values() ) {
      if ( !e.fx.moving ) continue;
      e.fx.windX = wind;
      e.fx.peers = this.live;                              // the other effects on (Dust motes uses Sunbeams' shafts)
      e.fx.tick(dt, t);
    }
  }

  layout() {
    for ( const e of this.live.values() ) e.fx.layout(window.innerWidth, window.innerHeight);
  }

  /** PAT-67a: Blood splatter, played once: splats pop on, hold a moment, then fade away (Gore: thrown paint with drips). */
  playBlood(d = 2) {
    if ( d >= 3 ) return this.#playGore();
    const n = lvl(d, 3, 7, 14);                           // Spatter · Splatter · Gore
    const W = window.innerWidth, H = window.innerHeight;
    const holder = new PIXI.Container();
    this.layer.addChild(holder);                          // on top of the other effects, still behind the puppets
    const tex = splatTextures();
    for ( let i = 0; i < n; i++ ) {
      const s = new PIXI.Sprite(tex[i % tex.length]);
      s.anchor.set(0.5);
      s.blendMode = stainBlend(this.anim);              // a stain on the scene: it darkens what's under it
      s.position.set(rand(0.08, 0.92) * W, rand(0.08, 0.8) * H);
      s.rotation = rand(0, Math.PI * 2);
      s.size = rand(110, 260) * lvl(d, 0.8, 1, 1.25);
      s.width = s.height = 1;
      s.alpha = 0;
      holder.addChild(s);
      this.anim.tween({ duration: 140, delay: rand(0, 350), ease: k => 1 - ((1 - k) ** 3),
        update: k => { if ( !s.destroyed ) { s.width = s.height = s.size * (0.3 + (0.7 * k)); s.alpha = Math.min(0.9, k * 1.5); } } });
    }
    // Hold, then fade out and clean up.
    this.anim.tween({ duration: 1600, delay: 1900, ease: easeInOut,
      update: k => { if ( !holder.destroyed ) holder.alpha = 1 - k; },
      done: () => { holder.destroy({ children: true }); this.anim.kick(); } });
    this.anim.kick();
  }

  /** Gore: like red paint thrown at a wall: long streaks flung across, with drips running straight down from them. */
  #playGore() {
    const W = window.innerWidth, H = window.innerHeight;
    const holder = new PIXI.Container();
    this.layer.addChild(holder);
    const tex = streakTextures();
    const COLOUR = 0x96120e;
    for ( let i = 0; i < 5; i++ ) {
      const L = rand(0.3, 0.55) * W;                       // streak length on screen
      const a = rand(-0.6, 0.6) + (Math.random() < 0.5 ? 0 : Math.PI);   // mostly sideways, either direction
      const cx = rand(0.15, 0.85) * W, cy = rand(0.1, 0.6) * H;
      const thick = L * (128 / 512);                       // the texture's height at this length
      const s = new PIXI.Sprite(tex[i % tex.length]);
      s.anchor.set(0.5);
      s.blendMode = stainBlend(this.anim);
      s.position.set(cx, cy);
      s.rotation = a;
      s.width = 1; s.height = thick;
      s.alpha = 0.9;
      holder.addChild(s);
      const delay = i * 140;
      // The throw: the streak shoots out to full length.
      this.anim.tween({ duration: 180, delay, ease: k => 1 - ((1 - k) ** 2),
        update: k => { if ( !s.destroyed ) s.width = Math.max(1, L * k); } });
      // Drips: from points along the streak's underside, running straight down the wall, each ending in a drop.
      const drips = 3 + Math.floor(Math.random() * 4);
      for ( let j = 0; j < drips; j++ ) {
        const t = rand(0.25, 0.95);                        // toward the heavier impact end
        const along = (t - 0.5) * L * 0.86;
        const x = cx + (Math.cos(a) * along), y = cy + (Math.sin(a) * along) + (thick * 0.12 * t);
        const len = rand(0.08, 0.3) * H, w = rand(3, 7) * (0.6 + t);
        const g = new PIXI.Graphics();
        g.blendMode = stainBlend(this.anim);
        g.alpha = 0.9;
        holder.addChild(g);
        this.anim.tween({ duration: rand(1800, 3000), delay: delay + 250 + (Math.random() * 500), ease: k => 1 - ((1 - k) ** 2),
          update: k => {
            if ( g.destroyed ) return;
            const yy = y + (len * k);
            g.clear().lineStyle({ width: w, color: COLOUR, cap: PIXI.LINE_CAP?.ROUND ?? "round" }).moveTo(x, y).lineTo(x, yy);
            g.lineStyle(0).beginFill(COLOUR, 1).drawCircle(x, yy, w * 0.75).endFill();
          } });
      }
    }
    // Hold while it drips, then fade out and clean up.
    this.anim.tween({ duration: 1800, delay: 4200, ease: easeInOut,
      update: k => { if ( !holder.destroyed ) holder.alpha = 1 - k; },
      done: () => { holder.destroy({ children: true }); this.anim.kick(); } });
    this.anim.kick();
  }

  /** PAT-67a: play a one-time action by name (Earthquake is played by the renderer). */
  play(key, d = 2) {
    if ( key === "blood" ) return this.playBlood(d);
    if ( key === "flash" ) return this.playFlash(d);
    if ( key === "lightning" ) return this.playLightning(d);
    if ( key === "shockwave" ) return this.playShockwave(d);
    if ( key === "jiggle" ) return this.playJiggle(d);
    if ( key === "spiritSwirl" ) return this.playSpiritSwirl(d);
  }

  /** A full-stage burst of light that fades (over the puppets too, for an instant). */
  #flashOver(alpha, ms, colour = 0xffffff, flicker = false) {
    const box = this.anim.overlay ?? this.layer;
    const g = new PIXI.Graphics().beginFill(colour, 1).drawRect(0, 0, window.innerWidth, window.innerHeight).endFill();
    g.blendMode = PIXI.BLEND_MODES.ADD;
    g.alpha = alpha;
    box.addChild(g);
    this.anim.tween({ duration: ms, ease: k => k,
      update: k => { if ( !g.destroyed ) g.alpha = alpha * (1 - k) ** 2 * (flicker && (k < 0.35) ? (Math.random() < 0.5 ? 0.35 : 1) : 1); },
      done: () => { g.destroy(); this.anim.kick(); } });
  }

  /** Flash: a bright white burst that fades. */
  playFlash(d = 2) {
    this.#flashOver(lvl(d, 0.45, 0.8, 1), lvl(d, 500, 900, 1500));   // Glint · Flash · Blinding
    this.anim.kick();
  }

  /** Lightning: jagged forked bolts crack down from the top with a flickering flash, then fade. */
  playLightning(d = 2) {
    const W = window.innerWidth, H = window.innerHeight;
    const bolts = lvl(d, 1, 2, 3);                          // Distant · Lightning · Storm
    const holder = new PIXI.Container();
    this.layer.addChild(holder);                          // the bolts are scenery, behind the puppets
    const path = (x0, y0, x1, y1, rough) => {
      let pts = [[x0, y0], [x1, y1]];
      for ( let i = 0; i < 6; i++ ) {                     // midpoint displacement: a jagged line
        const next = [pts[0]];
        for ( let j = 1; j < pts.length; j++ ) {
          const [ax, ay] = pts[j - 1], [bx, by] = pts[j];
          const len = Math.hypot(bx - ax, by - ay);
          next.push([((ax + bx) / 2) + ((Math.random() - 0.5) * len * rough), (ay + by) / 2], [bx, by]);
        }
        pts = next;
      }
      return pts;
    };
    const draw = (g, pts, width, colour, alpha) => { g.lineStyle({ width, color: colour, alpha, join: "round", cap: "round" }); g.moveTo(...pts[0]); for ( const p of pts.slice(1) ) g.lineTo(...p); };
    for ( let b = 0; b < bolts; b++ ) {
      const x0 = rand(0.15, 0.85) * W, x1 = x0 + rand(-0.15, 0.15) * W, y1 = rand(0.45, 0.8) * H;
      const main = path(x0, -10, x1, y1, 0.35);
      const glow = new PIXI.Graphics();
      const core = new PIXI.Graphics();
      draw(glow, main, lvl(d, 10, 14, 18), 0x9cc4ff, 0.5);
      draw(core, main, lvl(d, 2, 3, 4), 0xffffff, 1);
      for ( let f = 0; f < 3; f++ ) {                     // a few forks branching off
        const at = main[Math.floor(rand(0.2, 0.7) * main.length)];
        const fork = path(at[0], at[1], at[0] + rand(-0.12, 0.12) * W, at[1] + rand(0.08, 0.2) * H, 0.4);
        draw(glow, fork, 6, 0x9cc4ff, 0.35);
        draw(core, fork, 1.5, 0xffffff, 0.9);
      }
      const Blur = PIXI.BlurFilter ?? PIXI.filters?.BlurFilter;
      if ( Blur ) glow.filters = [new Blur(6, 3)];
      for ( const g of [glow, core] ) g.blendMode = PIXI.BLEND_MODES.ADD;
      const bolt = new PIXI.Container();
      bolt.addChild(glow, core);
      bolt.alpha = 0;
      holder.addChild(bolt);
      const delay = b * rand(180, 420);
      this.anim.tween({ duration: 650, delay, ease: k => k,
        update: k => { if ( !bolt.destroyed ) bolt.alpha = (k < 0.3 ? (Math.random() < 0.6 ? 1 : 0.2) : (1 - ((k - 0.3) / 0.7))); } });
      setTimeout(() => this.#flashOver(lvl(d, 0.25, 0.45, 0.65), 600, 0xdfe8ff, true), delay);
    }
    this.anim.tween({ duration: 100, delay: 650 + (bolts * 420), ease: k => k, update: () => {},
      done: () => { holder.destroy({ children: true }); this.anim.kick(); } });
    this.anim.kick();
  }

  /** Shockwave: rings of distortion rushing outward across the whole stage (puppets too), one after another. */
  playShockwave(d = 2) {
    const rings = lvl(d, 1, 2, 3);                        // Ripple · Shockwave · Blast: 1 · 2 · 3 ripples
    const id = foundry.utils.randomID();                 // each shockwave's rings have their own keys
    for ( let i = 0; i < rings; i++ ) setTimeout(() => this.#ring(`shockwave-${id}-${i}`), i * 180);   // close together, like echoes
    this.anim.kick();
  }

  /** One shockwave ring: a displacement ring growing from the middle, with a faint bright edge. */
  #ring(key) {
    const W = window.innerWidth, H = window.innerHeight;
    const DF = PIXI.DisplacementFilter ?? PIXI.filters?.DisplacementFilter;
    const box = this.anim.overlay ?? this.layer;
    const cx = W / 2, cy = H * 0.55;
    const reach = Math.hypot(W, H) * 0.75;
    const push = 50;
    // The displacement map: a ring that pushes pixels outward (red = x, green = y; 0.5 = no push).
    shockMap ??= (() => {
      const size = 256, c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d"), img = ctx.createImageData(size, size);
      for ( let y = 0; y < size; y++ ) for ( let x = 0; x < size; x++ ) {
        const dx = (x - (size / 2)) / (size / 2), dy = (y - (size / 2)) / (size / 2), r = Math.hypot(dx, dy);
        const ring = Math.max(0, 1 - (Math.abs(r - 0.8) / 0.15));
        const i = ((y * size) + x) * 4;
        img.data[i] = 128 + (127 * ring * (r ? dx / r : 0));
        img.data[i + 1] = 128 + (127 * ring * (r ? dy / r : 0));
        img.data[i + 2] = 128; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return PIXI.Texture.from(c);
    })();
    const map = new PIXI.Sprite(shockMap);
    map.anchor.set(0.5);
    map.position.set(cx, cy);
    map.renderable = false;                               // only used by the filter
    box.addChild(map);
    const filter = DF ? new DF(map, push) : null;
    if ( filter ) this.anim.stageFilter?.(key, filter);
    const edge = new PIXI.Graphics();                     // the faint bright edge you can see
    edge.blendMode = PIXI.BLEND_MODES.ADD;
    box.addChild(edge);
    this.anim.tween({ duration: 1200, ease: k => 1 - ((1 - k) ** 2),
      update: k => {
        const rr = reach * k;
        map.width = map.height = Math.max(2, (rr / 0.8) * 2);
        if ( filter ) filter.scale.set(push * (1 - k));
        edge.clear().lineStyle({ width: (6 * (1 - k)) + 1, color: 0xffffff, alpha: 0.35 * (1 - k) }).drawCircle(cx, cy, rr);
      },
      done: () => {
        if ( filter ) this.anim.stageFilter?.(key, null);
        map.destroy(); edge.destroy();
        this.anim.kick();
      } });
  }

  /** Jiggle: the whole stage wobbles like shaken jelly: waves slosh back and forth, then settle. */
  playJiggle(d = 2) {
    const W = window.innerWidth, H = window.innerHeight;
    const DF = PIXI.DisplacementFilter ?? PIXI.filters?.DisplacementFilter;
    if ( !DF ) return;
    const box = this.anim.overlay ?? this.layer;
    const map = new PIXI.Sprite(getWobbleMap());
    map.width = W; map.height = H;
    map.renderable = false;
    box.addChild(map);
    const filter = new DF(map, 0);
    const key = `jiggle-${foundry.utils.randomID()}`;     // its own key, so overlapping jiggles don't cut each other off
    this.anim.stageFilter?.(key, filter);
    const amp = lvl(d, 12, 24, 40);                       // Wobble · Jiggle · Jelly quake
    const ms = lvl(d, 1000, 1500, 2200);
    this.anim.tween({ duration: ms, ease: k => k,
      update: k => {
        const t = (k * ms) / 1000;
        const fall = (1 - k) ** 1.4;
        filter.scale.set(amp * fall * Math.sin(t * 15), amp * 0.7 * fall * Math.sin((t * 12) + 0.8));
      },
      done: () => { this.anim.stageFilter?.(key, null); map.destroy(); this.anim.kick(); } });
    this.anim.kick();
  }

  /** Spirit swirl: a ring of ghostly green wisps sweeps round (as a ghost appears), then vanishes. */
  playSpiritSwirl(d = 2) {
    const W = window.innerWidth, H = window.innerHeight;
    const n = lvl(d, 8, 16, 26);                          // Wisp · Spirit swirl · Haunting
    const R = Math.min(W, H) * lvl(d, 0.18, 0.26, 0.36);
    const cx = W / 2, cy = H * 0.55;
    const holder = new PIXI.Container();
    this.layer.addChild(holder);
    const glow = new PIXI.Sprite(tex().puff);
    glow.anchor.set(0.5); glow.position.set(cx, cy); glow.tint = 0x7dffc0; glow.blendMode = PIXI.BLEND_MODES.ADD;
    holder.addChild(glow);
    const wisps = [];
    for ( let i = 0; i < n; i++ ) {
      const s = new PIXI.Sprite(tex().puff);
      s.anchor.set(0.5); s.tint = 0xa6ffd8; s.blendMode = PIXI.BLEND_MODES.ADD;
      s.p = { a0: (i / n) * Math.PI * 2, rr: rand(0.75, 1.15), size: rand(40, 90), lift: rand(-0.2, 0.2) };
      holder.addChild(s); wisps.push(s);
    }
    this.anim.tween({ duration: lvl(d, 1600, 2200, 3000), ease: k => k,
      update: k => {
        if ( holder.destroyed ) return;
        const life = Math.sin(Math.PI * k);                // in and out
        const spin = k * Math.PI * 2 * 1.4;
        for ( const s of wisps ) {
          const r = R * s.p.rr * (0.4 + (0.8 * k));
          const a = s.p.a0 + spin;
          s.position.set(cx + (Math.cos(a) * r), cy + (Math.sin(a) * r * 0.45) - (k * R * 0.4) + (s.p.lift * R));
          s.width = s.p.size * (0.7 + (0.6 * life)); s.height = s.p.size * (1.1 + (0.6 * life));
          s.alpha = 0.6 * life;
        }
        glow.width = glow.height = R * 2.4 * (0.6 + (0.4 * life));
        glow.alpha = 0.35 * life;
      },
      done: () => { holder.destroy({ children: true }); this.anim.kick(); } });
    this.anim.kick();
  }

  /** The backdrop picture changed: effects drawn from it (Bloom) pick up the new one. */
  sourceChanged() {
    for ( const e of this.live.values() ) e.fx.refresh?.();
    this.anim.kick();
  }
}
