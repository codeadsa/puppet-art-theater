// Backdrop effects (PAT-67): ambience drawn over the backdrop and behind the puppets, saved with each
// backdrop and shown only while that backdrop is on screen. Each effect fades in and out; the moving
// ones keep the stage redrawing every frame while they're on (a per-player setting can switch them off).
// Effects: Red tint, Darken, Bloom, Fog, Ghost fog, Smoke, Rain, Fire, Ash, Fireflies, each at a degree
// (1 light · 2 middle · 3 strong) that scales whatever fits it: strength, thickness, how many.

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

const EFFECTS = { windy: Windy, flurry: Flurry, tintRed: TintRed, tintWarm: TintWarm, tintCool: TintCool, tintBlue: TintBlue, tintGreen: TintGreen, darken: Darken, flashback: Flashback, bloom: Bloom,
  underwater: Underwater, sunbeams: Sunbeams, fog: Fog, ghostFog: GhostFog, smoke: Smoke, rain: Rain, snow: Snow, petals: Petals, leaves: Leaves, fire: Fire, ash: Ash, fireflies: Fireflies,
  vignette: Vignette };

/* -------------------------------------------- */
/*  One-time actions (PAT-67a)                  */
/* -------------------------------------------- */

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
      s.blendMode = PIXI.BLEND_MODES.MULTIPLY;          // a stain on the scene: it darkens what's under it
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
      s.blendMode = PIXI.BLEND_MODES.MULTIPLY;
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
        g.blendMode = PIXI.BLEND_MODES.MULTIPLY;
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
