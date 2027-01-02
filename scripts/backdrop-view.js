// The backdrop on the stage (PAT-60 to 62, 64; §9a backdrop transitions): the picture fills the
// map area behind the puppets, with a blurred, enlarged copy filling any gaps; changes between
// backdrops (or to and from the map) use the chosen backdrop transition.
import { MOD } from "./constants.js";

const easeInOut = p => (p < 0.5 ? 4 * (p ** 3) : 1 - (((-2 * p) + 2) ** 3) / 2);
const Blur = PIXI.BlurFilter ?? PIXI.filters?.BlurFilter;
const ColorMatrix = PIXI.ColorMatrixFilter ?? PIXI.filters?.ColorMatrixFilter;

/** Width of the baked fill (the blurred copy); small, since it's blurred anyway and stretched to the screen. */
const FILL_W = 320;
/** Its blur radius, in its own pixels (about 60 px on a 1920 px wide screen). */
const FILL_BLUR = 10;

/**
 * The blurred fill, baked once with the browser's own Gaussian blur (smooth, no banding, nothing to redo each
 * frame). The picture is drawn into a larger canvas first, stretched over a margin, so the blur doesn't darken
 * the edges; then the middle is kept. Returns null where that can't be done (a video, or no canvas blur).
 */
function bakeFill(tex) {
  const src = tex?.baseTexture?.resource?.source;
  if ( !src || (src instanceof HTMLVideoElement) ) return null;
  const w = FILL_W, h = Math.max(1, Math.round(FILL_W * (tex.height / tex.width)));
  const pad = FILL_BLUR * 3;
  const big = document.createElement("canvas");
  big.width = w + (pad * 2); big.height = h + (pad * 2);
  const bctx = big.getContext("2d");
  if ( !bctx || (bctx.filter === undefined) ) return null;
  bctx.drawImage(src, 0, 0, big.width, big.height);
  const out = document.createElement("canvas");
  out.width = big.width; out.height = big.height;
  const octx = out.getContext("2d");
  octx.filter = `blur(${FILL_BLUR}px) brightness(0.7)`;
  octx.drawImage(big, 0, 0);
  const fill = document.createElement("canvas");
  fill.width = w; fill.height = h;
  fill.getContext("2d").drawImage(out, pad, pad, w, h, 0, 0, w, h);
  return PIXI.Texture.from(fill);
}

/** One backdrop picture: a solid base (PAT-64: the map never shows through, even with transparent art), the blurred fill, then the whole picture (contain). */
class BackdropPicture {
  constructor(img, anim = null) {
    this.img = img;
    this.anim = anim;
    this.root = new PIXI.Container();
    this.base = new PIXI.Graphics();
    this.fill = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.main = new PIXI.Sprite(PIXI.Texture.EMPTY);
    for ( const s of [this.fill, this.main] ) s.anchor.set(0.5);
    const filters = [];
    if ( Blur ) filters.push(new Blur(40, 4));
    if ( ColorMatrix ) { const cm = new ColorMatrix(); cm.brightness(0.7, false); filters.push(cm); }
    this.fill.filters = filters.length ? filters : null;
    // The fill is enlarged to cover the screen, so it can reach far past the screen's edges (a wide picture's
    // by hundreds of pixels); clipped to the screen it stays within its own picture, which matters while a slide
    // moves the picture: unclipped, the incoming picture's blurred fill would lie over the outgoing scene.
    this.clip = new PIXI.Graphics();
    this.fill.mask = this.clip;
    this.root.addChild(this.base, this.clip, this.fill, this.main);
    this.#drawBase();
    this.ready = this.#load();
  }

  async #load() {
    try {
      const tex = await foundry.canvas.loadTexture(this.img);
      if ( this.destroyed || !tex ) return;
      this.main.texture = tex;
      this.#startVideo(tex);
      let baked = null;
      try { baked = bakeFill(tex); } catch(err) { console.warn(`${MOD} | Could not bake the backdrop fill`, err); }
      if ( baked ) {
        this.bakedFill = baked;                // our own texture: freed with the picture
        this.fill.texture = baked;
        this.fill.filters = null;              // already blurred and dimmed
      } else this.fill.texture = tex;          // a video: the live blur filter, as before
      this.layout();
    } catch(err) {
      console.warn(`${MOD} | Could not load backdrop ${this.img}`, err);
    }
  }

  /**
   * PAT-60: a video backdrop plays, looping and muted. Foundry loads videos paused (its own tiles start them), and the
   * stage only redraws when something changes, so while a video backdrop is on screen it's redrawn every frame.
   */
  #startVideo(tex) {
    const video = game.video?.getVideoSource?.(tex) ?? tex?.baseTexture?.resource?.source;
    if ( !(video instanceof HTMLVideoElement) ) return;
    this.video = video;
    video.loop = true;
    video.muted = true;
    try { if ( game.video?.play ) game.video.play(video, { loop: true, volume: 0 }); else video.play()?.catch?.(() => {}); }
    catch(err) { video.play()?.catch?.(() => {}); }
    // Each frame: the texture takes the video's current frame (without relying on PIXI's shared ticker), then a redraw.
    if ( this.anim?.tween ) this.frames = this.anim.tween({ duration: Number.MAX_SAFE_INTEGER, ease: k => k, update: () => { if ( !video.paused ) tex.baseTexture?.resource?.update?.(); } });
  }

  #drawBase() {
    this.base.clear().beginFill(0x000000, 1).drawRect(0, 0, window.innerWidth, window.innerHeight).endFill();
    this.clip.clear().beginFill(0xffffff, 1).drawRect(0, 0, window.innerWidth, window.innerHeight).endFill();
  }

  layout() {
    const W = window.innerWidth, H = window.innerHeight;
    this.#drawBase();
    const tex = this.main.texture;
    if ( !tex?.width || !tex?.height ) return;
    const contain = Math.min(W / tex.width, H / tex.height);
    const cover = Math.max(W / tex.width, H / tex.height) * 1.08;   // a little bigger so blurred edges stay off screen
    this.main.scale.set(contain);
    this.fill.scale.set(cover * (tex.width / (this.fill.texture.width || tex.width)));   // the baked fill is smaller
    this.main.position.set(W / 2, H / 2);
    this.fill.position.set(W / 2, H / 2);
    // PAT-62: the fill only shows where the picture doesn't reach.
    this.fill.visible = (Math.abs((tex.width * contain) - W) > 1) || (Math.abs((tex.height * contain) - H) > 1);
  }

  destroy() {
    if ( this.destroyed ) return;
    this.destroyed = true;
    if ( this.frames ) this.anim?.untween?.(this.frames);   // no more redrawing for it
    if ( this.video && !this.video.paused ) {              // pause it, unless something else still shows this video
      const elsewhere = canvas?.ready && [...(canvas.tiles?.placeables ?? [])].some(t => t.document?.texture?.src === this.img);
      if ( !elsewhere ) this.video.pause();
    }
    this.root.destroy({ children: true });   // the picture's texture is Foundry's shared cache: kept
    this.bakedFill?.destroy(true);           // the baked fill is ours
  }
}

export class BackdropDirector {
  /**
   * @param {PIXI.Container} layer      where backdrops are drawn (under the floor bar and puppets)
   * @param {object} anim               { tween, kick } from the renderer
   * @param {Function} onBlockChange    told when the map starts or stops being covered (to block clicks)
   */
  constructor(layer, anim, onBlockChange) {
    this.layer = layer;
    this.anim = anim;
    this.onBlockChange = onBlockChange;
    this.pictures = new PIXI.Container();
    this.black = new PIXI.Graphics();
    this.black.alpha = 0;
    this.layer.addChild(this.pictures, this.black);
    this.current = null;      // the picture on screen (or arriving)
    this.outgoing = [];       // pictures leaving
    this.target = null;       // the image last asked for (null = the map)
    this.gen = 0;
  }

  /** Whether a backdrop covers the map (or is arriving): map clicks are blocked then (PAT-65c). */
  get covering() { return !!this.current; }

  /** PAT-66b: a backdrop fully on screen: arrived, nothing leaving or sliding, no fade to black (the map under it is hidden). */
  get settledOver() {
    const c = this.current;
    return !!c && c.root.visible && (c.root.alpha >= 1) && !this.outgoing.length && (this.black.alpha <= 0)
      && (c.root.x === 0) && (c.root.y === 0);
  }

  /**
   * Change to this image (null = no backdrop, the map shows).
   * @param {string|null} img
   * @param {object} opts  { kind, ms, delay } kind: crossfade | fadeBlack | slideLeft | slideRight | slideUp | slideDown | cut
   */
  async show(img, { kind = "crossfade", ms = 800, delay = 0 } = {}) {
    if ( img === this.target ) return;
    this.target = img;
    const gen = ++this.gen;
    this.#settle();
    if ( delay > 0 ) {
      await new Promise(r => setTimeout(r, delay));
      if ( gen !== this.gen ) return;
    }
    const from = this.current;
    let to = null;
    if ( img ) {
      to = new BackdropPicture(img, this.anim);
      await to.ready;
      if ( gen !== this.gen ) { to.destroy(); return; }
      to.root.visible = false;
      this.pictures.addChild(to.root);
    }
    this.current = to;
    if ( from ) this.outgoing.push(from);
    this.#bokehDirty();
    this.onBlockChange?.(this.covering);
    if ( to ) to.root.visible = true;
    this.#run(from, to, kind, ms, gen);
  }

  /** Jump any running transition to its end (a new change arrived). */
  #settle() {
    for ( const p of this.outgoing ) p.destroy();
    this.outgoing = [];
    this.black.alpha = 0;
    if ( this.current ) { this.current.root.alpha = 1; this.current.root.position.set(0, 0); }
  }

  #run(from, to, kind, ms, gen) {
    const W = window.innerWidth, H = window.innerHeight;
    const finish = () => {
      if ( gen !== this.gen ) return;
      for ( const p of this.outgoing ) p.destroy();
      this.outgoing = [];
      this.black.alpha = 0;
      if ( to ) { to.root.alpha = 1; to.root.position.set(0, 0); }
      this.#bokehDirty();                                // the bokeh follows the new backdrop
      this.anim.kick();
      if ( to ) this.onArrived?.(to.img);                // PAT-96: it's fully in now (its entrance plays)
    };
    if ( !ms || (kind === "cut") ) { finish(); return; }
    const step = (update, done, duration = ms) => this.anim.tween({
      duration, ease: easeInOut,
      update: k => { if ( gen === this.gen ) update(k); },
      done: () => { if ( gen === this.gen ) done(); }
    });

    switch ( kind ) {
      case "fadeBlack": {
        // Darkens to 75% black (not all the way), swaps, and fades straight back up (§9a): quicker than a full blackout.
        const DEPTH = 0.75;
        const out = ms / 2, back = ms / 2;
        this.#drawBlack(W, H);
        if ( to ) to.root.visible = false;
        step(k => { this.black.alpha = k * DEPTH; }, () => {
          for ( const p of this.outgoing ) p.destroy();
          this.outgoing = [];
          if ( to ) to.root.visible = true;
          step(k => { this.black.alpha = DEPTH * (1 - k); }, finish, back);
        }, out);
        break;
      }
      case "slideLeft":
      case "slideRight":
      case "slideUp":
      case "slideDown": {
        const dx = kind === "slideLeft" ? -W : (kind === "slideRight" ? W : 0);
        const dy = kind === "slideUp" ? -H : (kind === "slideDown" ? H : 0);
        if ( to ) to.root.position.set(-dx, -dy);      // arrives from the opposite side
        step(k => {
          if ( from ) from.root.position.set(dx * k, dy * k);
          if ( to ) to.root.position.set(-dx * (1 - k), -dy * (1 - k));
        }, finish);
        break;
      }
      default: {                                       // crossfade: the new one fades in over the old, or the old fades out to the map
        if ( to ) {
          to.root.alpha = 0;
          step(k => { to.root.alpha = k; }, finish);
        } else if ( from ) {
          step(k => { from.root.alpha = 1 - k; }, finish);
        } else finish();
      }
    }
    this.anim.kick();
  }

  #drawBlack(W, H) {
    this.black.clear().beginFill(0x000000, 1).drawRect(0, 0, W, H).endFill();
  }

  /* ---- Bokeh (PAT-24a): a blurred copy of the backdrop, made once per backdrop and window size ---- */

  #bokehDirty() {
    this.bokehStale = true;
    this.onBokehChange?.();
  }

  /**
   * The blurred backdrop as a texture at half the window size (draw it at scale 2 from the top left),
   * or null when no backdrop is fully on screen.
   */
  bokehTexture() {
    const cur = this.current;
    const renderer = this.anim.renderer;
    if ( !cur || !renderer || !cur.main.texture?.width || (this.outgoing.length > 0) ) return null;
    if ( this.bokehRT && !this.bokehStale && (this.bokehFor === cur) ) return this.bokehRT;
    const W = Math.ceil(window.innerWidth / 2), H = Math.ceil(window.innerHeight / 2);
    const half = PIXI.RenderTexture.create({ width: W, height: H });
    renderer.render(cur.root, { renderTexture: half, transform: new PIXI.Matrix(0.5, 0, 0, 0.5, 0, 0), clear: true });
    const out = this.bokehRT && (this.bokehRT.width === W) && (this.bokehRT.height === H) ? this.bokehRT : PIXI.RenderTexture.create({ width: W, height: H });
    const s = new PIXI.Sprite(half);
    if ( Blur ) s.filters = [new Blur(6, 4)];
    renderer.render(s, { renderTexture: out, clear: true });
    s.destroy();
    half.destroy(true);
    if ( this.bokehRT && (this.bokehRT !== out) ) this.bokehRT.destroy(true);
    this.bokehRT = out;
    this.bokehFor = cur;
    this.bokehStale = false;
    return out;
  }

  /** Re-fit everything after a window resize. */
  layout() {
    this.#bokehDirty();
    this.current?.layout();
    for ( const p of this.outgoing ) p.layout();
    if ( this.black.alpha > 0 ) this.#drawBlack(window.innerWidth, window.innerHeight);
  }

  /** Remove every backdrop at once (e.g. Preview → live restarts everything with animations). */
  reset() {
    this.gen++;
    this.#settle();
    this.current?.destroy();
    this.current = null;
    this.target = null;
    this.#bokehDirty();
    this.onBlockChange?.(false);
    this.anim.kick();
  }
}
