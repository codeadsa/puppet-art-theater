// One puppet's face features on the stage (PAT-47 to 49): the emotion's face expression, idle
// blinking and the mouth flap during the talk animation (which swaps in for an emotion's own mouth, PAT-49a). Drawn in the puppet's body, just in front
// of its picture (behind the emotion effects), mirrored with it, dimmed and moved with it.
import { MOD } from "./constants.js";
import { getEmotion } from "./emotions.js";
import { EYE_EMOTIONS, blinkParts, expressionParts, eyeDist, flapPart, partTexture, steamAt, steamParts, sighAt, sighParts, dropAt, bawlParts, bawlAt, raiseAt, chainAt } from "./face-art.js";

/** Pop-in for one play (CSS facePopIn of the prototype): small → 120% → 100%. */
const popScale = ph => (ph < 0.45 ? 0.2 + (ph / 0.45) : 1.2 - (0.2 * ((ph - 0.45) / 0.55)));

/** Mouth opening over one 1.1 s cycle: uneven, like speech. */
const FLAP_KEYS = [[0, 0.12], [0.12, 0.85], [0.22, 0.3], [0.34, 1], [0.46, 0.2], [0.58, 0.7], [0.66, 0.15], [0.8, 0.9], [1, 0.12]];
function flapOpen(k) {
  for ( let i = 1; i < FLAP_KEYS.length; i++ ) {
    const [t1, v1] = FLAP_KEYS[i];
    const [t0, v0] = FLAP_KEYS[i - 1];
    if ( k <= t1 ) {
      const u = (k - t0) / (t1 - t0);
      const e = u * u * (3 - (2 * u));                 // ease in and out between keys
      return v0 + ((v1 - v0) * e);
    }
  }
  return FLAP_KEYS.at(-1)[1];
}

const setting = key => game.settings.get(MOD, key);

/** PAT-49a: the crossfade between an emotion's own mouth and the talking mouth (ms). */
const MOUTH_SWAP_MS = 150;

/** Anger's steam: 1.4 s puffs, 2 cycles, billowing out and fading. */
const STEAM = { ms: 1400, loops: 2, at: steamAt,
  look: (s, ph) => { s.ak = 0.3 + (0.95 * ph); s.alpha = 0.85 * (ph < 0.15 ? ph / 0.15 : (1 - ph) / 0.85); } };
/** Sigh's breath: one cloud, blown out as the puppet starts letting its breath go (after the quick inhale), 2.8 s: swelling as it drifts away from the mouth, then fading. */
const BREATH = { ms: 2800, loops: 1, delay: 800, at: sighAt,
  look: (s, ph) => { s.ak = 0.35 + (1.0 * ph); s.alpha = 0.95 * (ph < 0.12 ? ph / 0.12 : Math.min(1, (1 - ph) / 0.45)); } };
/** Bawling's droplets: 0.9 s arcs, 3 cycles (about its 3 plays), fading at the end of each arc. */
const DROPLETS = { ms: 900, loops: 3, at: bawlAt,
  look: (s, ph) => { s.ak = 1; s.alpha = ph < 0.08 ? ph / 0.08 : (ph > 0.75 ? (1 - ph) / 0.25 : 1); } };

export class FacePlayer {
  /**
   * @param {object} view  the PuppetView: .body, .geom, .data, .entered
   * @param {object} anim  { tween, kick }
   */
  constructor(view, anim) {
    this.view = view;
    this.anim = anim;
    this.layer = new PIXI.Container();
    this.flapLayer = new PIXI.Container();
    this.lidLayer = new PIXI.Container();
    this.exprLayer = new PIXI.Container();
    this.mouthLayer = new PIXI.Container();             // the expression's mouth parts: faded out while talking (PAT-49a)
    this.exprLayer.addChild(this.mouthLayer);
    this.layer.addChild(this.flapLayer, this.lidLayer, this.exprLayer);
    // Right after the picture (found, not a fixed index: the edge layers Bokeh, Glow and Rim sit before it).
    view.sprite.parent.addChildAt(this.layer, view.sprite.parent.getChildIndex(view.sprite) + 1);   // drawn on the picture (lowered with it, PAT-23a)
    this.face = null;
    this.frame = null;
    this.emotion = "";
    this.expr = [];
    this.steam = [];                                    // Anger's nostril steam puffs
    this.lids = [];
    this.flap = null;
    this.talking = false;
    this.flapping = false;
    this.swapGen = 0;
    this.exprGen = 0;
    this.idleGen = 0;
    this.tint = view.sprite?.tint ?? 0xffffff;          // the picture's emotion tint, shared by every face drawing
    this.#scheduleBlink();
  }

  /* ---------------- Source and placement ---------------- */

  /**
   * The face (or null) and the part of the picture the sprite shows, in picture pixels.
   * Called when the picture loads, when its face data arrives, and when the half-body frame changes.
   */
  setSource(face, frame) {
    const changed = face !== this.face;
    this.face = face;
    this.frame = frame;
    if ( changed ) {
      this.#buildIdle();
      this.showExpression(this.emotion, { play: false });
    }
    this.relayout();
  }

  /** Picture pixels → body coordinates (unmirrored; the layer itself is flipped for Mirror). */
  #toBody(x, y) {
    const g = this.view.geom, fr = this.frame;
    return { x: (((x - fr.x) / fr.w) - 0.5) * g.w, y: (((y - fr.y) / fr.h) - 1) * g.h };
  }

  #place(s) {
    const g = this.view.geom;
    if ( !g || !this.frame ) return;
    const k = g.w / this.frame.w;                        // body px per picture px
    const p = s.part;
    const at = this.#toBody(p.x, p.y);
    s.position.set(at.x, at.y);
    s.rotation = p.ang;
    const base = (2 * p.r * k) / s.texture.orig.width;
    s.scale.set(base * (s.ak ?? 1) * (p.sx ?? 1), base * (s.ak ?? 1) * (s.aky ?? 1));   // sx: a profile's squeezed mouth (PAT-46d)
  }

  relayout() {
    const ok = !!(this.face && this.frame && this.view.geom);
    this.layer.visible = ok;
    if ( !ok ) return;
    this.layer.scale.x = this.view.data?.mirror ? -1 : 1;
    for ( const s of [...this.expr, ...this.steam, ...this.lids, this.flap] ) if ( s ) this.#place(s);
  }

  /* ---------------- Building sprites ---------------- */

  async #sprites(parts) {
    const d = eyeDist(this.face);
    return Promise.all(parts.map(async p => {
      try {
        const s = new PIXI.Sprite(await partTexture(p, d));
        s.anchor.set(0.5);
        s.tint = this.tint;
        s.part = p;
        return s;
      } catch(err) {
        console.warn(`${MOD} | Couldn't draw a face part`, err);
        return null;
      }
    })).then(list => list.filter(Boolean));
  }

  #drop(list) {
    for ( const s of list ) if ( s && !s.destroyed ) s.destroy({ texture: true, baseTexture: true });
  }

  /* ---------------- Face expression (PAT-47) ---------------- */

  /**
   * Show the emotion's face expression: popping in with its 3 plays (play) or straight away. Straight away is the
   * pinned (held) pose, without the props that only show while it plays (PAT-47b).
   */
  async showExpression(emotion, { play = false, held = !play } = {}) {
    this.emotion = emotion || "";
    const gen = ++this.exprGen;
    this.#drop(this.expr);
    this.expr = [];
    this.#drop(this.steam);
    this.steam = [];
    this.#updateFlap();
    if ( !this.emotion || !this.face || !setting("faceExpression") ) { this.anim.kick(); return; }
    const sprites = await this.#sprites(expressionParts(this.face, this.emotion, { held }));
    if ( (gen !== this.exprGen) || this.destroyed ) { this.#drop(sprites); return; }
    this.expr = sprites;
    for ( const s of sprites ) (s.part.mouth ? this.mouthLayer : this.exprLayer).addChild(s);
    this.#updateFlap();
    this.relayout();
    if ( play ) this.#popIn(sprites, gen);
    // Only while it plays (none in the held pose): Anger's nostril steam, Sigh's breath, Bawling's flying droplets.
    if ( play && (this.emotion === "anger") ) await this.#startLoop(gen, steamParts(this.face), STEAM);
    if ( play && (this.emotion === "sigh") ) await this.#startLoop(gen, sighParts(this.face), BREATH);
    if ( play && (this.emotion === "bawling") ) await this.#startLoop(gen, bawlParts(this.face), DROPLETS);
    this.anim.kick();
  }

  /**
   * PAT-47b: the emotion has played and settles into its pinned pose. Only when a part changes then ("go" props
   * leave, "settle" ones rest) is the drawing redone; every other emotion's face stays exactly as it is.
   */
  toHeld() {
    if ( !this.expr.some(s => s.part?.pin && (s.part.pin !== "stay")) ) return;
    this.showExpression(this.emotion, { play: false, held: true });
  }

  /**
   * Moving bits that run while the emotion plays (about as long as its 3 plays), then stop: Anger's steam,
   * Bawling's droplets. Not tinted with the picture (steam stays white, tears stay blue).
   */
  async #startLoop(gen, parts, kind) {
    const bits = await this.#sprites(parts);
    if ( (gen !== this.exprGen) || this.destroyed ) { this.#drop(bits); return; }
    this.steam = bits;
    for ( const s of bits ) { s.tint = 0xffffff; s.alpha = 0; this.exprLayer.addChild(s); }
    this.#loop(gen, kind, kind.loops);
  }

  /** One cycle each time; on the last, no new bit starts, the ones under way finish, then they're gone. */
  #loop(gen, kind, left) {
    if ( (gen !== this.exprGen) || this.destroyed || !this.steam.length ) return;
    const puffs = this.steam;
    if ( left <= 0 ) { this.#drop(puffs); this.steam = []; this.anim.kick(); return; }
    const last = left === 1;
    this.anim.tween({
      duration: kind.ms, delay: (left === kind.loops) ? (kind.delay ?? 0) : 0, ease: k => k,
      update: k => {
        if ( gen !== this.exprGen ) return;
        for ( const s of puffs ) {
          if ( s.destroyed ) continue;
          if ( last && ((k + s.part.offset) >= 1) ) { s.alpha = 0; continue; }   // would start a new puff
          const ph = (k + s.part.offset) % 1;
          const at = kind.at(s.part, ph);
          s.part.x = at.x; s.part.y = at.y;
          kind.look(s, ph);
          this.#place(s);
        }
      },
      done: () => this.#loop(gen, kind, left - 1)
    });
  }

  #popIn(sprites, gen) {
    const plays = getEmotion(this.emotion)?.plays ?? 3, one = 600;      // most emotions play 3 times; Sigh once
    const set = (s, ph, k = 0) => {
      if ( (s.part.kind === "raise") || (s.part.kind === "raiseChain") ) {   // Monocle: raised once from the cheek to the eye (not each play)
        const rk = 1 - ((1 - Math.min(1, k / 0.45)) ** 3);
        if ( s.part.kind === "raiseChain" ) {           // the chain follows the ring's edge but keeps hanging down
          const at = chainAt(s.part, rk);
          s.part.x = at.x; s.part.y = at.y;
          s.ak = 1; s.alpha = Math.min(1, rk * 4);
          this.#place(s);
          return;
        }
        const at = raiseAt(s.part, rk);
        s.part.x = at.x; s.part.y = at.y; s.part.ang = s.part.ang0 + at.rot;   // swings up around the cheek, turning
        s.ak = 1; s.alpha = Math.min(1, rk * 4);
        this.#place(s);
        return;
      }
      if ( s.part.kind === "tear" ) { s.aky = Math.max(0.01, ph); s.alpha = 1; }
      else if ( s.part.kind === "gush" ) { s.ak = 1; s.aky = Math.max(0.01, 1 - ((1 - ph) ** 2)); s.alpha = 1; }   // Puke: the stream shoots down from the mouth
      else if ( s.part.kind === "drop" ) {             // Sad's tear runs down the cheek, fading at the end
        const at = dropAt(s.part, ph);
        s.part.x = at.x; s.part.y = at.y;
        s.ak = 1; s.alpha = ph < 0.1 ? ph / 0.1 : (ph > 0.8 ? (1 - ph) / 0.2 : 1);
      }
      else { s.ak = popScale(ph); s.alpha = Math.min(1, ph / 0.45); }
      this.#place(s);
    };
    for ( const s of sprites ) set(s, 0);
    this.anim.tween({
      duration: plays * one, ease: k => k,
      update: k => {
        if ( gen !== this.exprGen ) return;
        const ph = k >= 1 ? 1 : (k * plays) % 1;
        for ( const s of sprites ) if ( !s.destroyed ) set(s, ph, k);
      },
      done: () => {
        if ( gen !== this.exprGen ) return;
        for ( const s of sprites ) {
          if ( s.destroyed ) continue;
          if ( s.part.kind === "drop" ) { const at = dropAt(s.part, 0); s.part.x = at.x; s.part.y = at.y; }   // the tear rests just under the eye
          if ( s.part.kind === "raise" ) { const at = raiseAt(s.part, 1); s.part.x = at.x; s.part.y = at.y; s.part.ang = s.part.ang0; }   // the monocle stays at the eye
          if ( s.part.kind === "raiseChain" ) { const at = chainAt(s.part, 1); s.part.x = at.x; s.part.y = at.y; }
          s.ak = 1; s.aky = 1; s.alpha = 1; this.#place(s);
        }
      }
    });
  }

  /** The expression on screen replaces the eyes (no blink then). */
  get #eyesTaken() { return (this.expr.length > 0) && EYE_EMOTIONS.includes(this.emotion); }

  /* ---------------- Blink and mouth flap (PAT-49) ---------------- */

  async #buildIdle() {
    const gen = ++this.idleGen;
    this.#drop(this.lids);
    this.#drop([this.flap]);
    this.lids = [];
    this.flap = null;
    this.flapping = false;
    if ( !this.face ) return;
    const [lids, flap] = await Promise.all([this.#sprites(blinkParts(this.face)), this.#sprites([flapPart(this.face)])]);
    if ( (gen !== this.idleGen) || this.destroyed ) { this.#drop([...lids, ...flap]); return; }
    this.lids = lids;
    for ( const s of lids ) { s.alpha = 0; this.lidLayer.addChild(s); }
    this.flap = flap[0] ?? null;
    if ( this.flap ) { this.flap.visible = false; this.flap.alpha = 0; this.flapLayer.addChild(this.flap); }
    this.relayout();
    this.#updateFlap();
  }

  /** The talk animation started or stopped on this puppet. */
  setTalking(on) {
    this.talking = !!on;
    this.#updateFlap();
  }

  /**
   * PAT-49a: while the puppet talks, the talking mouth flaps, even over an emotion that draws its own mouth: that
   * mouth (and whatever is drawn with it) fades out as the talking mouth fades in, and back when talking stops.
   * With the mouth flap setting off, nothing swaps and the emotion's mouth stays.
   */
  #updateFlap() {
    const mode = setting("mouthFlap");
    const want = !!(this.talking && this.flap && (mode !== "none"));
    if ( want === this.flapping ) return;
    this.flapping = want;
    if ( want ) this.#flapLoop();
    this.#swapMouth(want);
  }

  #swapMouth(talk) {
    const gen = ++this.swapGen;
    const flap = this.flap, mouth = this.mouthLayer;
    const from = flap?.alpha ?? (1 - mouth.alpha);
    const to = talk ? 1 : 0;
    if ( flap ) flap.visible = true;
    this.anim.tween({
      duration: Math.max(1, MOUTH_SWAP_MS * Math.abs(to - from)), ease: k => k,   // part way through a swap: only the rest
      update: k => {
        if ( (gen !== this.swapGen) || this.destroyed ) return;
        const a = from + ((to - from) * k);
        if ( flap && !flap.destroyed ) flap.alpha = a;
        mouth.alpha = 1 - a;
      },
      done: () => {
        if ( (gen !== this.swapGen) || this.destroyed ) return;
        if ( flap && !flap.destroyed ) { flap.alpha = to; flap.visible = talk; }
        mouth.alpha = 1 - to;
      }
    });
    this.anim.kick();
  }

  #flapLoop() {
    if ( !this.flapping || this.destroyed || !this.flap ) return;
    const s = this.flap;
    this.anim.tween({
      duration: 1100, ease: k => k,
      update: k => { if ( this.flapping && !s.destroyed ) { s.aky = flapOpen(k); this.#place(s); } },
      done: () => this.#flapLoop()
    });
  }

  #canBlink() {
    if ( !this.face || !this.lids.length || !this.view.entered || this.#eyesTaken ) return false;
    return this.talking ? setting("mouthFlap") === "mouthBlink" : !!setting("idleBlink");
  }

  /** Each puppet blinks on its own beat, every few seconds. */
  #scheduleBlink() {
    if ( this.destroyed ) return;
    const wait = 2600 + (Math.random() * 3200);
    this.blinkTimer = setTimeout(() => { this.#blink(); this.#scheduleBlink(); }, wait);
  }

  #blink() {
    if ( !this.#canBlink() ) return;
    const lids = this.lids;
    for ( const s of lids ) s.alpha = 1;
    this.anim.kick();
    setTimeout(() => {
      for ( const s of lids ) if ( !s.destroyed ) s.alpha = 0;
      this.anim.kick();
    }, 140);
  }

  /**
   * The emotion's tint and brightness flash, the same as the picture's, so everything drawn on the
   * face looks painted into the art (lids in particular must match the tinted skin).
   */
  setTint(color) {
    this.tint = color;
    for ( const s of [...this.expr, ...this.lids, this.flap] ) if ( s && !s.destroyed ) s.tint = color;
    this.anim.kick();
  }

  setBrightnessFilter(filter) {
    this.layer.filters = filter ? [filter] : null;
  }

  /** A face setting changed: redraw the expression as held and re-check blink and flap. */
  refresh() {
    this.showExpression(this.emotion, { play: false });
    this.#updateFlap();
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.blinkTimer);
    this.exprGen++;
    this.idleGen++;
    this.flapping = false;
    this.#drop([...this.expr, ...this.steam, ...this.lids, this.flap]);
  }
}
