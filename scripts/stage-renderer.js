// Draws the stage (step 1.6): enabled puppets in their spots, puppet cards, mirror, transitions,
// and the GM-only Preview. Its own PIXI surface inside the stage layer (§10), over the map
// and under Foundry's interface (PAT-66a); it only redraws while something animates.
// Every client draws from the saved stage, so players see the transitions too.
import { MOD, SPOTLIGHT_SHRINK_PX, SPOTS } from "./constants.js";
import { STAGE_HOOK, commit, effectiveLabel, getState, isHiddenPuppet, liveView } from "./state.js";
import { EmotionPlayer } from "./emotion-player.js";
import { FacePlayer } from "./face-player.js";
import { FACE_HOOK, facesOn, getFace, getHead } from "./face-data.js";
import { pictureZoom, statureDrop, zoomFrame } from "./framing.js";
import { emotionsData, getEmotion } from "./emotions.js";
import { playOneShot, syncAmbience } from "./ambience.js";
import { syncFilterSounds } from "./filter-sounds.js";
import { SPEAKER_HOOK, currentSpeaker, frozenSpeakers, hoverSpeaker, isSpeaking, ownsPuppet, playerMutes, playerSpeakers, setHover, setPlayerTalk } from "./speaking.js";
import { getStageLayer } from "./stage-layer.js";
import { BackdropDirector } from "./backdrop-view.js";
import { BACKDROP_FX, activeBackdropImg, backdropEntrance, backdropEntranceSound, backdropFxShown, shownEmotion } from "./stage.js";
import { BACKDROP_ACTIONS, FxManager } from "./backdrop-fx.js";
import { addMapWarp, clearMapFx, mapFxState, removeMapWarp, shakeMap } from "./map-fx.js";
import { onEscape } from "./escape-first.js";
import { CardView, cardFor, cardScale, cardsOnStage, floorNeeded, floorReserved } from "./puppet-card.js";

const CHANNEL = `module.${MOD}`;
import { initActorLineup, setLineupVisible } from "./actor-lineup.js";

let app = null;          // PIXI.Application
let puppetLayer = null;  // PIXI.Container holding the puppet views
let backdropLayer = null; // PIXI.Container under the floor bar and puppets (PAT-66)
let backdrops = null;     // BackdropDirector
let fxLayer = null;       // PIXI.Container: backdrop effects, over the backdrop and under the puppets (PAT-67)
let sceneryLayer = null;  // PIXI.Container holding backdropLayer and fxLayer, so scenery filters treat them as one picture
let fx = null;            // FxManager
let overlayLayer = null;  // above the puppets: brief full-stage flashes (PAT-67a)
const stageFilters = new Map();   // filters effects put on the whole stage (Shockwave), in order
const sceneryFilters = new Map(); // filters effects put on the scenery only: backdrop and effects, not the puppets (Flashback)
let floor = null;        // PIXI.Graphics: the dark bar the puppets stand on
let previewTag = null;   // DOM tag shown in Preview
let previewOn = false;   // GM-only, not saved (PAT-75a)
let mode = null;         // null (nothing drawn) | "live" | "preview"
const views = new Map(); // puppet id -> PuppetView currently shown
const leavingViews = new Set(); // PuppetViews playing their exit (out of `views`; for the snapshot, CARD-59)
/**
 * Cameos (PAT-95): one-off appearances that are never saved. Spot -> { cid, data, fresh, timer }; `data` is a
 * puppet-like object (the real puppet's, with the cameo's emotion, or a temporary one). Drawn on top of the saved
 * stage: while one plays, whatever that spot shows steps aside, and comes back when it's over.
 */
const cameos = new Map();
const CAMEO_HOLD_MS = 1800 + 1500;   // the emotion's 3 plays, then a short hold (longer for an emotion that plays longer, like Sigh)
const CAMEO_SWAP_MS = 200;           // a cameo cut short by the next one fades out this quickly
let markTimer = null;     // GM: marks started emotions as played (PAT-41a)

/* -------------------------------------------- */
/*  A tiny animation loop: frames only while    */
/*  something is moving (§10)                   */
/* -------------------------------------------- */

const tweens = new Set();
let raf = null;

function frame(now) {
  raf = null;
  for ( const t of [...tweens] ) {
    // One failing animation (e.g. one still running on a puppet that has just been destroyed) must never stop the
    // others or the drawing: it is dropped, reported once, and the frame carries on.
    try {
      if ( now < t.start ) { t.update(t.ease(0)); continue; }
      const p = t.duration > 0 ? Math.min(1, (now - t.start) / t.duration) : 1;
      t.update(t.ease(p));
      if ( p >= 1 ) { tweens.delete(t); t.done?.(); }
    } catch(err) {
      tweens.delete(t);
      console.warn(`${MOD} | An animation failed and was dropped`, err);
    }
  }
  try { alignBokeh(); } catch(err) { console.warn(`${MOD} | The bokeh edge failed to line up`, err); }
  app?.render();
  try { updateMapPause(); } catch(err) { console.warn(`${MOD} | Pausing the map failed`, err); }
  if ( tweens.size ) raf = requestAnimationFrame(frame);
}

/**
 * PAT-66b: while a backdrop fully covers a live stage, Foundry's map underneath isn't drawn (it would be hidden anyway):
 * its effects, tokens and sounds keep running, only the drawing stops, saving the graphics card. It's drawn again the
 * moment the backdrop starts to leave, the stage goes to Sneak Peek or stops. Each screen decides for itself.
 */
let mapPaused = false;
function updateMapPause() {
  const st = canvas?.stage;
  const cover = !!st && (mode === "live") && (backdropLayer?.alpha >= 1) && !!backdrops?.settledOver;
  if ( cover === mapPaused ) return;
  if ( cover ) {
    if ( !st.renderable ) return;                       // someone else has it switched off: leave it to them
    st.renderable = false;
    mapPaused = true;
  } else {
    mapPaused = false;
    if ( st ) st.renderable = true;
  }
}
/** Draw the map again now (a new scene is loading, or the stage is going away). */
function resumeMap() {
  if ( mapPaused && canvas?.stage ) canvas.stage.renderable = true;
  mapPaused = false;
}

/** Bokeh (PAT-24a): line each puppet's blurred-backdrop band up with the backdrop behind it. */
function alignBokeh() {
  if ( !app || !views.size ) return;
  if ( ![...views.values()].some(v => v.bokehBg?.visible) ) return;
  app.stage.enableTempParent?.();
  app.stage.updateTransform();
  app.stage.disableTempParent?.(null);
  for ( const v of views.values() ) v.alignBokeh();
}

/** Draw one frame soon (and keep going while tweens run). */
function kick() {
  if ( app && !raf ) raf = requestAnimationFrame(frame);
}

const easeOut = p => 1 - ((1 - p) ** 3);
const easeIn = p => p ** 3;
const easeInOut = p => (p < 0.5 ? 4 * (p ** 3) : 1 - (((-2 * p) + 2) ** 3) / 2);

/** Stop a tween early (e.g. the never-ending one that drives moving effects). */
function untween(t) { tweens.delete(t); }

function tween({ duration, delay = 0, ease = easeOut, update, done }) {
  const t = { start: performance.now() + delay, duration, ease, update, done };
  tweens.add(t);
  kick();
  return t;
}

/* -------------------------------------------- */
/*  Geometry (PAT-23, 30b)                      */
/* -------------------------------------------- */

/** The width the spots span: left of the sidebar while it's expanded, else the full window. */
function usableWidth() {
  const W = window.innerWidth;
  const sb = ui.sidebar;
  if ( !sb?.expanded || !sb.element ) return W;
  const left = sb.element.getBoundingClientRect().left;
  return (left > 0) && (left < W) ? left : W;
}

/**
 * PAT-30: the floor bar is 64 px (no setting); each screen moves it up or down with its own lift (PAT-30c).
 * CARD-26: it grows by itself to fit the active design's full card, at this screen's size, and the change animates.
 */
const FLOOR_BAR = 64;
let floorNow = null;                                   // the bar's height now (while it animates to a new one)
const floorHeight = () => floorNow ?? (floorNow = floorNeeded(FLOOR_BAR));
let floorGen = 0;
/** Move the bar to the height the active design needs; `animate` glides it (and the puppets on it) there. */
function updateFloorHeight({ animate = false } = {}) {
  const to = floorNeeded(FLOOR_BAR);
  const from = floorHeight();
  if ( Math.abs(to - from) < 0.5 ) return;
  const gen = ++floorGen;
  if ( !animate || !mode ) { floorNow = to; drawFloor(); relayout(); return; }
  tween({ duration: 450, ease: easeInOut, update: k => {
    if ( gen !== floorGen ) return;
    floorNow = from + ((to - from) * k);
    drawFloor();
    relayout();
  } });
}
/** PAT-30c: this screen's own lift (px): the floor bar and the puppets on it sit this much higher. */
const stageRaise = () => Math.max(0, Number(raiseOverride ?? game.settings.get(MOD, "stageRaise")) || 0);

/*
 * PAT-30d: live stage height. While this person drags "Raise the stage on this screen" in Configure Settings, the
 * stage follows the slider at once (`raiseOverride`); with no stage on their screen, a faded example of their own
 * character stands on the floor bar so they can see what they're adjusting. Only on this screen; nothing is saved
 * until they press Save, and closing without saving puts it back.
 */
let raiseOverride = null;
let heightExample = null;          // the example's puppet data while it's shown
let heightExampleTimer = null;
let exampleTag = null;             // its "Stage height preview" tag
const EXAMPLE_ID = "pat-height-example";
const EXAMPLE_SPOT = 2;
const EXAMPLE_IDLE_MS = 4000;      // it goes this long after the last slider move

/** Who the example is: a player's assigned character (or one they own); the GM's selected token's character, else a silhouette. */
function exampleData() {
  const owned = a => a?.testUserPermission?.(game.user, "OWNER");
  let actor = game.user.isGM ? (canvas?.tokens?.controlled?.[0]?.actor ?? null)
    : (game.user.character ?? game.actors?.find(a => owned(a) && a.hasPlayerOwner && (a.type === "character")) ?? game.actors?.find(a => owned(a) && a.hasPlayerOwner) ?? null);
  const base = { id: EXAMPLE_ID, eye: true, emotion: "", spotlight: false, mirror: false, label: "", hideLabel: false };
  if ( actor?.img ) return { ...base, img: actor.img, actorUuid: actor.uuid, autoLabel: actor.prototypeToken?.name || actor.name };
  return { ...base, img: "icons/svg/mystery-man.svg", autoLabel: game.i18n.localize("PAT.StageHeight.Example") };
}

/** Follow the slider (a number), or stop following it (null: the saved value applies again). */
export function setRaisePreview(value) {
  raiseOverride = (value === null) || (value === undefined) || Number.isNaN(Number(value)) ? null : Number(value);
  clearTimeout(heightExampleTimer);
  if ( raiseOverride === null ) heightExample = null;
  else if ( !mode ) {                                     // no stage on this screen: show (or keep) the example, for a while
    heightExample ??= exampleData();
    heightExampleTimer = setTimeout(() => { heightExample = null; syncStage(); fadeFloor(); }, EXAMPLE_IDLE_MS);
  }
  syncStage();
  fadeFloor();
  drawFloor();
  relayout();
}
export const heightPreviewState = () => ({ raise: stageRaise(), override: raiseOverride, example: heightExample ? { img: heightExample.img, label: heightExample.autoLabel } : null,
  drawn: !!views.get(EXAMPLE_ID)?.root?.visible, tag: !!exampleTag && !exampleTag.hidden, floor: floor ? Math.round(floor.alpha * 100) / 100 : null });

/**
 * The spots in use on the stage, left to right. Positions no longer depend on it (PAT-30b: every spot has its own
 * fixed place, so empty spots leave gaps); it's kept so a change can still trigger a relayout.
 */
let layoutSpots = [];

/** PAT-30b: each of the SPOTS spots has a fixed place, an equal share of the width; empty ones leave a gap. */
function geometry(spot, aspect) {
  const W = window.innerWidth;
  const H = window.innerHeight - stageRaise() - floorHeight();   // puppets stand on the floor bar (lifted on this screen if asked)
  const fullH = window.innerHeight;
  const share = usableWidth() / SPOTS;
  const cx = share * (spot + 0.5);
  let h = fullH * (game.settings.get(MOD, "puppetHeight") / 100);
  let w = h * aspect;
  const max = share * 0.96;
  if ( w > max ) { w = max; h = w / aspect; }
  return { W, H, cx, w, h };
}

/* -------------------------------------------- */
/*  Transitions (PAT-37, 38; §9a)               */
/* -------------------------------------------- */

const KEYS = ["slide", "fade", "rise", "pop", "walkUp", "flip", "cut"];

/**
 * PAT-38a: Random picks a real transition (never Cut). The pick comes from the stage's change counter and
 * a key (which puppet, in or out), so every client draws the same one, while it still varies change to change.
 */
function pick(list, key) {
  let h = 2166136261;
  for ( const ch of `${getState().rev ?? 0}|${key}` ) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return list[(h >>> 0) % list.length];
}

function transitionKind(key = "") {
  const t = game.settings.get(MOD, "backstageChoices")?.transition;
  if ( t === "random" ) return pick(KEYS.filter(k => k !== "cut"), key);
  return KEYS.includes(t) ? t : "fade";
}

/** Duration in ms: the transition's setting, divided by the playback speed (PAT-39a/b). */
/** A speed choice as a playback percentage (PAT-39a/b): Very slow · Slow · Normal · Fast. */
function speedPct(speed) {
  const key = { verySlow: "verySlowSpeed", slow: "slowSpeed", fast: "fastSpeed" }[speed];
  return key ? (Number(game.settings.get(MOD, key)) || 100) : 100;
}

function duration(kind) {
  if ( kind === "cut" ) return 0;
  const base = Number(game.settings.get(MOD, `dur_${kind}`)) || 0;
  const speed = game.settings.get(MOD, "backstageChoices")?.speed ?? "normal";
  return (base * 1000) / (Math.max(1, speedPct(speed)) / 100);
}

/**
 * Pose a puppet's body for a transition.
 * @param {PuppetView} v
 * @param {string} kind
 * @param {number} p        0 = fully out, 1 = fully in
 * @param {boolean} entering
 */
function pose(v, kind, p, entering) {
  const b = v.body;
  if ( !b || b.destroyed ) return;                       // removed mid-transition (e.g. a quick swap): nothing left to pose
  const { W, cx, w, h } = v.geom;
  b.alpha = 1; b.position.set(0, 0); b.scale.set(1, 1); b.skew.set(0, 0); b.rotation = 0;
  const q = 1 - p;
  switch ( kind ) {
    case "fade":
      b.alpha = p;
      break;
    case "slide": {                                      // from the nearest edge: left half from the left, right half from the right
      const edge = cx < (W / 2) ? -(cx + (w / 2) + 20) : (W - cx + (w / 2) + 20);
      b.x = edge * q;
      break;
    }
    case "rise":
      b.y = (h + 20) * q;
      break;
    case "pop":
      if ( entering ) {
        const s = p < 0.7 ? 0.8 + (0.26 * (p / 0.7)) : 1.06 - (0.06 * ((p - 0.7) / 0.3));
        b.scale.set(s, s);
        b.alpha = Math.min(1, p / 0.7);
      } else {
        b.scale.set(0.8 + (0.2 * p));
        b.alpha = p;
      }
      break;
    case "walkUp": {                                      // in from the left offset, away to the right offset
      const dir = entering ? -1 : 1;
      const s = 0.25 + (0.75 * p);
      b.x = dir * 0.6 * w * q;
      b.scale.set(s, s);
      b.rotation = Math.sin(q * Math.PI * 4) * 0.07 * Math.min(1, q * 3);
      b.alpha = entering ? Math.min(1, p / 0.1) : Math.min(1, p / 0.25);
      break;
    }
    case "flip":                                          // hinged at the bottom edge, drawn in 2D
      b.scale.y = Math.max(0.001, p);
      b.skew.x = 0.24 * q;
      break;
    default:
      break;
  }
}

/* -------------------------------------------- */
/*  One puppet on the stage                     */
/* -------------------------------------------- */

/** CARD-59: the card fades in this long after its puppet has arrived, and out this fast as it starts to leave. */
const CARD_FADE_MS = 300, CARD_OUT_MS = 200;

/** PAT-48a: a zoom being dragged in Backstage, drawn on this screen only until it's saved. */
const zoomPreview = new Map();
export function previewZoom(img, z) {
  if ( z === null ) zoomPreview.delete(img); else zoomPreview.set(img, z);
  for ( const v of views.values() ) if ( v.data.img === img ) v.applyFrame();
  kick();
}

class PuppetView {
  constructor(p, spot) {
    this.id = p.id;
    this.spot = spot;
    this.aspect = 0.67;
    this.root = new PIXI.Container();
    this.body = new PIXI.Container();
    this.sprite = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.sprite.anchor.set(0.5, 1);
    // The puppet card (CARD-nn), where the name label used to be; its origin is the card's top centre.
    this.card = new CardView({ tween, onLate: () => { this.refreshCard(); kick(); } });
    this.label = this.card.root;
    this.label.alpha = 0;                               // CARD-59: it fades in once the puppet has arrived
    this.cardText = "";
    // Rim light (PAT-24a), for cut-out art: a warm-white copy of the silhouette just behind the picture,
    // nudged toward a light at the top left, so a bright edge shows along the top and left sides;
    // a vertical fade (mask) keeps it to the upper part, like a spotlight catching the figure.
    this.rim = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.rim.anchor.set(0.5, 1);
    this.rim.visible = false;
    this.rim.filters = rimFilters();
    this.rimFade = new PIXI.Sprite(rimFadeTexture());
    this.rimFade.visible = false;
    this.rim.mask = this.rimFade;
    // Dark outline (PAT-24a, the other choice): a blurred, strengthened black copy all the way round, no offset.
    this.glow = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.glow.anchor.set(0.5, 1);
    this.glow.visible = false;
    this.glow.filters = glowFilters();
    // Bokeh (PAT-24a, the third choice): the backdrop, blurred, seen through a soft band around the outline.
    this.bokehMask = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.bokehMask.visible = false;
    this.bokehBg = new PIXI.Sprite(PIXI.Texture.EMPTY);
    this.bokehBg.visible = false;
    this.bokehBg.mask = this.bokehMask;
    // The figure: the picture and everything drawn on it. PAT-23a: lowered for a shorter character, cut off at the floor line
    // (floorMask); the card stays in the floor bar.
    this.figure = new PIXI.Container();
    this.figure.addChild(this.bokehMask, this.bokehBg, this.glow, this.rimFade, this.rim, this.sprite);
    this.floorMask = new PIXI.Graphics();
    this.floorMask.visible = false;
    this.sink = 0;
    this.body.addChild(this.figure, this.floorMask, this.label);
    this.mover = new PIXI.Container();                  // the emotion's puppet motion (shake, droop…)
    this.mover.addChild(this.body);
    this.spotWrap = new PIXI.Container();               // spotlight: the others dim and shrink (PAT-53)
    this.spotWrap.addChild(this.mover);
    this.root.addChild(this.spotWrap);
    this.dimK = 0;
    this.bubble = makeBubble();
    this.bubble.visible = false;
    this.body.addChild(this.bubble);
    this.root.visible = false;
    puppetLayer.addChild(this.root);
    this.data = p;
    this.face = null;                                   // FacePlayer, only while Face features is on (PAT-46a)
    this.player = new EmotionPlayer(this, { tween, untween, kick });
    // PAT-41a: decide now whether the emotion still has to play (before the GM marks it played).
    this.emotionKey = shownEmotion(p);
    this.pendingPlay = !!this.emotionKey && !p.played;
    this.ready = this.#load(p.img);
  }

  /** Start the current emotion: its 3 plays if they haven't run yet, else straight to the held pose. */
  startEmotion() {
    if ( this.destroyed ) return;
    const def = getEmotion(this.emotionKey);
    this.face?.showExpression(def ? this.emotionKey : "", { play: !!def && this.pendingPlay });
    if ( !def ) { this.player.clear(); return; }
    this.player.show(def, { play: this.pendingPlay });
    this.pendingPlay = false;
  }

  async #load(src) {
    try {
      const tex = await foundry.canvas.loadTexture(src);
      if ( this.destroyed || !tex ) return;
      if ( src !== this.data.img ) return;             // a newer picture was asked for meanwhile (PAT-21e)
      this.baseTex = tex;
      this.loadedSrc = src;
      this.cutout = isCutout(tex, src);
      this.applyFrame();
    } catch(err) {
      console.warn(`${MOD} | Could not load puppet image ${src}`, err);
    }
  }

  /**
   * Show the whole picture, or its half-body frame (PAT-48: the setting, the puppet's Half body
   * checkbox and a found face with a frame; busts have none), and hand the face to the face player.
   */
  applyFrame() {
    const tex = this.baseTex;
    if ( this.destroyed || !tex ) return;
    this.#ensureFacePlayer();
    // PAT-46b: any head found (face, pose or outline) drives the zoom and effect placement; only a
    // face found by the face model gets face drawings, and only with the puppet's Face features on.
    const head = getHead(this.data.img);
    this.headData = head;
    const face = this.face ? getFace(this.data.img) : null;
    const W = head?.w || tex.width, H = head?.h || tex.height;
    // PAT-48a: the picture's zoom scales the half-body frame around the top of the head (and can frame a bust that's shown whole).
    const halfOn = game.settings.get(MOD, "halfBody") && (this.data.halfBody !== false);
    const zoom = halfOn ? (zoomPreview.get(this.data.img) ?? pictureZoom(this.data.img)) : 1;
    const crop = halfOn ? zoomFrame(head?.crop ?? null, head?.head ?? null, zoom, W, H) : null;
    const key = crop ? `${crop.x},${crop.y},${crop.w},${crop.h}` : "full";
    if ( key !== this.frameKey ) {
      this.frameKey = key;
      if ( this.cropTex ) { this.cropTex.destroy(false); this.cropTex = null; }
      if ( crop ) {
        const k = tex.width / W;                         // the loaded texture may differ from the checked size
        const r = new PIXI.Rectangle(crop.x * k, crop.y * k, Math.min(crop.w * k, tex.width - (crop.x * k)), Math.min(crop.h * k, tex.height - (crop.y * k)));
        this.cropTex = new PIXI.Texture(tex.baseTexture, r);
        this.sprite.texture = this.cropTex;
        this.aspect = crop.w / crop.h;
      } else {
        this.sprite.texture = tex;
        if ( tex.width && tex.height ) this.aspect = tex.width / tex.height;
      }
    }
    this.frame = crop ?? { x: 0, y: 0, w: W, h: H };
    if ( this.face ) {
      this.face.setSource(face, this.frame);
      if ( this.entered ) this.face.setTalking(!!this.speaking);
    }
    if ( this.geom ) this.layout();
  }

  /**
   * Where the head is, in body coordinates (mirroring applied), for the emotion effects and the
   * speech bubble: { x: centre, top: top of the head, w: head width }, or null when none was found.
   */
  headInfo() {
    const hd = this.headData?.head, g = this.geom, fr = this.frame;
    if ( !hd || !g || !fr ) return null;
    const k = g.w / fr.w;
    const x = (((hd.x - fr.x) / fr.w) - 0.5) * g.w;
    const top = ((((hd.top - fr.y) / fr.h) - 1) * g.h) + this.sink;          // PAT-23a: lowered with the figure
    return { x: this.data.mirror ? -x : x, top: Math.max(this.sink - g.h, top), w: hd.size * k };
  }

  /** Face features on (module setting and this puppet's checkbox): a face player; off: none at all. */
  #ensureFacePlayer() {
    const on = facesOn() && (this.data.faceFeatures !== false);
    if ( on && !this.face ) {
      this.face = new FacePlayer(this, { tween, kick });
      this.face.emotion = this.entered ? this.emotionKey : "";   // an emotion already showing is drawn as held
    } else if ( !on && this.face ) {
      this.face.destroy();
      this.face.layer.destroy({ children: true });
      this.face = null;
    }
  }

  /** Place and size it, and refresh mirror and label. `slideTo` animates a position change. */
  layout({ slideTo = false } = {}) {
    if ( this.destroyed ) return;
    const g = geometry(this.spot, this.aspect);
    this.geom = g;
    const p = this.data;
    this.sprite.width = g.w;
    this.sprite.height = g.h;
    this.sprite.scale.x = Math.abs(this.sprite.scale.x) * (p.mirror ? -1 : 1);   // PAT-24
    // PAT-23a: a shorter character stands lower, by a share of its drawn height, its bottom hidden at the floor line.
    this.sink = Math.round(statureDrop(p) * g.h);
    this.figure.y = this.sink;
    this.floorMask.clear();
    // A mask must stay visible (PIXI draws nothing through a hidden one); as a mask it isn't drawn itself.
    if ( this.sink > 0 ) {
      this.floorMask.beginFill(0xffffff).drawRect(-g.W, -4 * g.h, 2 * g.W, 4 * g.h).endFill();
      this.floorMask.visible = true;
      this.figure.mask = this.floorMask;
    } else {
      this.figure.mask = null;
      this.floorMask.visible = false;
    }
    // PAT-24a: the rim follows the picture (same texture, crop, size and mirroring); the light stays top left.
    const edge = this.cutout ? game.settings.get(MOD, "puppetEdge") : "none";
    const rimOn = edge === "rim";
    this.rim.visible = rimOn;
    this.rimFade.visible = rimOn;
    this.glow.visible = edge === "glow";
    if ( this.glow.visible ) {
      this.glow.texture = this.sprite.texture;
      this.glow.scale.copyFrom(this.sprite.scale);
    }
    if ( rimOn ) {
      this.rim.texture = this.sprite.texture;
      this.rim.scale.copyFrom(this.sprite.scale);
      const d = Math.max(1, g.h * 0.003);                // a small nudge toward the light (the spread does the rest)
      this.rim.position.set(-d, -d);
      const pad = 12;
      this.rimFade.position.set(-(g.w / 2) - pad, -g.h - pad);
      this.rimFade.width = g.w + (2 * pad);
      this.rimFade.height = (g.h + pad) * 0.62;           // fades out about 60% of the way down
    }
    // Puppet card (PAT-21, 21b, 21d; CARD-nn): the master switch, the puppet's own Hide, then the card itself.
    const show = game.settings.get(MOD, "showLabels") && !p.hideLabel && !!effectiveLabel(p);
    this.label.visible = show;
    if ( show ) this.refreshCard();
    if ( slideTo && this.root.visible && ((Math.abs(this.root.x - g.cx) > 0.5) || (this.lastW && (Math.abs(this.lastW - g.w) > 0.5))) ) {
      // The stage rescaled (someone entered or left) or it moved: glide there, and grow or shrink from the feet.
      const from = this.root.x;
      const s0 = this.lastW ? (this.lastW / g.w) : 1;
      const gen = (this.glideGen = (this.glideGen ?? 0) + 1);
      this.glideTo = { cx: g.cx, w: g.w };
      this.root.scale.set(s0);
      tween({ duration: 450, ease: easeInOut, update: k => {
        if ( gen !== this.glideGen ) return;
        this.root.x = from + ((g.cx - from) * k);
        this.root.scale.set(s0 + ((1 - s0) * k));
      }, done: () => { if ( gen === this.glideGen ) this.glideTo = null; } });
      this.root.y = g.H;
    } else if ( this.glideTo && (Math.abs(this.glideTo.cx - g.cx) < 0.5) && (Math.abs(this.glideTo.w - g.w) < 0.5) ) {
      this.root.y = g.H;                                 // already gliding there (e.g. an update right after a rescale): let it finish
    } else {
      this.glideGen = (this.glideGen ?? 0) + 1;
      this.glideTo = null;
      this.root.scale.set(1);
      this.root.position.set(g.cx, g.H);
    }
    this.lastW = g.w;
    this.face?.relayout();
    this.player?.relayout();
    this.placeBubble();
    this.refreshBokeh();
    if ( this.dimK > 0 ) this.refreshDim();            // the shrink is in pixels, so redo it at the new size
  }

  /**
   * Draw the card for this viewer (CARD-20) and place it in the floor bar (CARD-26): at the top of the room the active
   * design reserves, which sits in the middle of the bar, so a name-only card is centred as the label always was.
   */
  refreshCard() {
    const g = this.geom;
    if ( this.destroyed || !g || !this.label.visible ) return;
    const { st, lines } = cardFor(this.data);
    this.card.draw(st, lines, { s: cardScale(), puppetW: g.w, spotW: usableWidth() / SPOTS, resolution: window.devicePixelRatio || 1 });
    this.cardText = lines.map(l => l.parts.map(part => part.filter(x => x.t === "text").map(x => x.s).join(" ")).join(" | ")).join("\n");
    const bar = floorHeight(), h = this.card.height;
    // CARD-58: on the stage, the card rests on the floor line, in front of the bottom of the puppet, like a subtitle
    // (level with every other card, whatever the puppet's height, PAT-23a).
    if ( cardsOnStage() ) { this.label.position.set(0, -h); return; }
    const room = Math.max(h, floorReserved());
    this.label.position.set(0, bar >= h + 4 ? Math.max(2, (bar - room) / 2) : -6 - h);
  }

  /* ---- bokeh (PAT-24a): the scenery right around the figure out of focus ---- */

  refreshBokeh() {
    const g = this.geom;
    const on = !!this.cutout && !!g && (game.settings.get(MOD, "puppetEdge") === "bokeh");
    const tex = on ? backdrops?.bokehTexture() : null;           // only over a backdrop (the map is Foundry's)
    this.bokehBg.visible = !!tex;
    this.bokehMask.visible = !!tex;
    if ( !tex ) return;
    this.bokehBg.texture = tex;
    this.bokehBg.filters = sceneryFilters.size ? [...sceneryFilters.values()] : null;
    const spread = Math.round(Math.min(56, Math.max(20, g.h * 0.07)));   // how far out the blur reaches
    const fr = this.sprite.texture.frame;
    const key = `${this.sprite.texture.baseTexture.uid}|${fr.x},${fr.y},${fr.width},${fr.height}|${Math.round(g.w)}x${Math.round(g.h)}|${!!this.data.mirror}|${spread}`;
    if ( key === this.bokehKey ) return;
    this.bokehKey = key;
    // The band: the silhouette, white, spread outward and softened, drawn once into a texture used as the mask.
    const P = spread * 3;
    const W = Math.ceil(g.w + (2 * P)), H = Math.ceil(g.h + (2 * P));
    const sil = new PIXI.Sprite(this.sprite.texture);
    sil.anchor.set(0.5, 1);
    sil.width = g.w;
    sil.height = g.h;
    if ( this.data.mirror ) sil.scale.x *= -1;
    sil.position.set(W / 2, g.h + P);
    sil.filters = bokehBandFilters(spread);
    const holder = new PIXI.Container();
    holder.addChild(sil);
    const rt = PIXI.RenderTexture.create({ width: W, height: H });
    app.renderer.render(holder, { renderTexture: rt, clear: true });
    holder.destroy({ children: true });
    this.bokehRT?.destroy(true);
    this.bokehRT = rt;
    this.bokehMask.texture = rt;
    this.bokehMask.position.set(-W / 2, -g.h - P);
  }

  /** Place the blurred backdrop so it lines up with the real one, wherever the puppet is (call after transforms update). */
  alignBokeh() {
    if ( !this.bokehBg.visible ) return;
    const m = this.figure.worldTransform.clone().invert();
    m.append(new PIXI.Matrix(2, 0, 0, 2, 0, 0));           // the blurred copy is half size
    this.bokehBg.transform.setFromMatrix(m);
  }

  /* ---- talk animation: the "…" bubble next to the head (PAT-50, 52) ---- */
  placeBubble() {
    const g = this.geom;
    if ( !g ) return;
    const w = Math.max(44, Math.min(96, g.h * 0.2));
    // Left of the head (the held emotion pose sits on the right); flipped so the tail points at the head.
    this.bubble.scale.set(-w / 64, w / 64);
    const head = this.headInfo();
    if ( head ) this.bubble.position.set(head.x - (head.w * 0.55) - (w * 0.5), head.top + (w * 0.35));
    else this.bubble.position.set(-((g.w * 0.3) + (w * 0.3)), -g.h * 0.92);
  }

  setSpeaking(on) {
    if ( on === this.speaking ) return;
    this.speaking = on;
    this.bubble.visible = on;
    this.face?.setTalking(on);                          // PAT-49: mouth flap
    if ( on ) this.#loopDots();
    kick();
  }

  #loopDots() {
    if ( !this.speaking || this.destroyed ) return;
    tween({ duration: 1200, ease: k => k,
      update: k => this.bubble.dots.forEach((d, i) => { d.alpha = 0.25 + (0.75 * Math.max(0, Math.sin(2 * Math.PI * (k - (i * 0.15))))); }),
      done: () => this.#loopDots() });
  }

  /* ---- spotlight: dim and shrink when someone else is spotlit (PAT-53, 53a) ---- */
  setDimmed(on) {
    const to = on ? 1 : 0;
    if ( to === this.dimTarget ) return;
    this.dimTarget = to;
    const from = this.dimK;
    tween({ duration: 300, ease: easeInOut, update: k => { if ( !this.destroyed ) this.#applyDim(from + ((to - from) * k)); } });
  }

  /** Re-apply the current dim and shrink (after a resize or a dim setting change). */
  refreshDim() { if ( !this.destroyed ) this.#applyDim(this.dimK); }

  #applyDim(k) {
    this.dimK = k;
    // PAT-53a: a fixed number of pixels off the height, whatever the puppet's size.
    const h = this.geom?.h || 0;
    const shrink = h > SPOTLIGHT_SHRINK_PX ? (h - SPOTLIGHT_SHRINK_PX) / h : 1;
    const dim = (Number(game.settings.get(MOD, "spotlightDim")) || 50) / 100;
    this.spotWrap.scale.set(1 - ((1 - shrink) * k));
    if ( (k <= 0.001) || !ColorMatrix ) { this.spotWrap.filters = null; return; }
    this.cm ??= new ColorMatrix();
    this.cm.brightness(1 - ((1 - dim) * k), false);
    this.cm.saturate(-0.75 * k, true);                // greyed out: desaturated and darker
    this.spotWrap.filters = [this.cm];
  }

  update(p) {
    const frameChanged = (p.halfBody !== this.data.halfBody) || (p.faceFeatures !== this.data.faceFeatures);
    const imgChanged = p.img !== this.data.img;         // PAT-21e: the actor's portrait changed
    this.data = p;
    if ( imgChanged ) this.ready = this.#load(p.img).then(() => kick());
    else if ( frameChanged ) this.applyFrame();
    this.layout();
    const key = shownEmotion(p);                        // none while its badge toggle hides it
    if ( key !== this.emotionKey ) {                    // a new emotion (or <clear>) while showing
      this.onceToken = (this.onceToken ?? 0) + 1;       // a 1× play in progress no longer reverts over it
      this.emotionKey = key;
      this.pendingPlay = !!key && !p.played;
      if ( this.entered ) this.startEmotion();
    }
    kick();
  }

  /**
   * PAT-41b, "1×": play this emotion's routine once (its 3 plays, face drawing included), then go back to how the puppet
   * was (its held emotion, or none). Nothing is saved. Does nothing for a puppet that isn't fully on screen.
   */
  playOnce(key) {
    const def = getEmotion(key);
    if ( !def || this.destroyed || !this.entered || !this.root.visible ) return false;
    const token = (this.onceToken = (this.onceToken ?? 0) + 1);
    this.face?.showExpression(key, { play: true });
    this.player.show(def, { play: true });
    const plays = def.plays ?? emotionsData().plays ?? 3;
    const ms = Math.max(1800, (def.effect?.duration ?? 0.9) * 1000 * plays) + 700;
    setTimeout(() => {
      if ( this.destroyed || (token !== this.onceToken) ) return;          // a newer 1× or a change of emotion took over
      const base = getEmotion(this.emotionKey);
      this.face?.showExpression(base ? this.emotionKey : "", { play: false });
      if ( base ) this.player.show(base, { play: false });
      else this.player.clear();
      kick();
    }, ms);
    kick();
    return true;
  }

  async enter(instant, delay = 0) {
    await this.ready;
    if ( delay > 0 ) await new Promise(r => setTimeout(r, delay));   // e.g. after the backdrop has arrived
    if ( this.destroyed ) return;
    this.layout();
    this.root.visible = true;
    const kind = transitionKind(`${this.id}|in`);
    const ms = instant ? 0 : duration(kind);
    const arrived = () => {
      pose(this, "none", 1, true);
      this.entered = true;
      this.#fadeCard(1, ms ? CARD_FADE_MS : 0);          // CARD-59: the card appears once the puppet is in place
      // Already in its held pose since the entrance began: only the 3 plays are still to come (if not played yet).
      if ( (this.preShown === this.emotionKey) && !this.pendingPlay ) return;
      this.startEmotion();
    };
    if ( !ms ) { arrived(); kick(); return; }
    // It arrives already in its emotion: the face drawing, tint and held art are on from the first frame of the
    // entrance; the effect and motion play their 3 times once it has arrived (if they haven't played yet).
    this.preShown = null;
    const def = getEmotion(this.emotionKey);
    if ( def ) {
      this.face?.showExpression(this.emotionKey, { play: false });
      this.player.show(def, { play: false });
      this.preShown = this.emotionKey;
    }
    pose(this, kind, 0, true);
    tween({ duration: ms, ease: easeOut, update: k => pose(this, kind, k, true), done: arrived });
  }

  async leave(instant, quickMs = 0) {
    leavingViews.add(this);
    await this.ready;
    if ( this.destroyed ) return;
    if ( quickMs && this.root.visible ) {              // cut short (PAT-95b): a quick fade from wherever it is
      const from = this.root.alpha;
      tween({ duration: quickMs, ease: easeIn, update: k => { this.root.alpha = from * (1 - k); }, done: () => this.destroy() });
      return;
    }
    const kind = transitionKind(`${this.id}|out`);
    const ms = instant || !this.root.visible ? 0 : duration(kind);
    if ( !ms ) { this.destroy(); kick(); return; }
    this.#fadeCard(0, Math.min(CARD_OUT_MS, ms / 2));    // CARD-59: the card goes first, so it doesn't ride the exit
    tween({ duration: ms, ease: easeIn, update: k => pose(this, kind, 1 - k, false), done: () => this.destroy() });
  }

  /** CARD-59: fade the card (not the puppet) to `to` over `ms` (0 = at once). */
  #fadeCard(to, ms) {
    const gen = (this.cardFadeGen = (this.cardFadeGen ?? 0) + 1);
    if ( !ms ) { this.label.alpha = to; kick(); return; }
    const from = this.label.alpha;
    tween({ duration: ms, ease: easeInOut, update: k => { if ( (gen === this.cardFadeGen) && !this.destroyed ) this.label.alpha = from + ((to - from) * k); } });
  }

  /** Where this puppet is drawn (for click blocking, PAT-66). */
  hitTest(x, y) {
    if ( this.destroyed || !this.root.visible ) return false;
    return this.sprite.getBounds().contains(x, y);
  }

  destroy() {
    leavingViews.delete(this);
    if ( this.destroyed ) return;
    this.destroyed = true;
    this.face?.destroy();
    this.player?.destroy();
    if ( this.cropTex ) { this.cropTex.destroy(false); this.cropTex = null; }
    this.bokehRT?.destroy(true);
    this.root.destroy({ children: true });
    kick();
  }
}

/** The speech bubble: a white rounded box with a tail and three dots (64 px wide at scale 1). */
function makeBubble() {
  const c = new PIXI.Container();
  const g = new PIXI.Graphics();
  // One continuous outline: the rounded box with the curved pip built in, so there's no seam.
  g.lineStyle({ width: 3, color: 0x2b1a10, alpha: 1, join: PIXI.LINE_JOIN?.ROUND ?? "round" })
    .beginFill(0xffffff, 1)
    .moveTo(-16, -20).lineTo(16, -20)
    .quadraticCurveTo(32, -20, 32, -4).lineTo(32, 0)
    .quadraticCurveTo(32, 16, 16, 16).lineTo(-4, 16)
    .quadraticCurveTo(-12, 27, -30, 31)            // pip out to its tip
    .quadraticCurveTo(-21, 24, -17, 16)            // and back to the box
    .quadraticCurveTo(-32, 16, -32, 0).lineTo(-32, -4)
    .quadraticCurveTo(-32, -20, -16, -20)
    .closePath()
    .endFill();
  g.lineStyle(0);
  c.addChild(g);
  c.dots = [-16, 0, 16].map(x => {
    const d = new PIXI.Graphics().beginFill(0x2b1a10, 1).drawCircle(0, 0, 5).endFill();
    d.position.set(x, -2);
    c.addChild(d);
    return d;
  });
  return c;
}

const ColorMatrix = PIXI.ColorMatrixFilter ?? PIXI.filters?.ColorMatrixFilter;
const Blur = PIXI.BlurFilter ?? PIXI.filters?.BlurFilter;

/** The rim light: a solid warm-white silhouette (colour filter keeps only the outline's alpha), softened a little. */
function rimFilters() {
  const list = [];
  if ( ColorMatrix ) {
    const cm = new ColorMatrix();
    // r, g, b = warm white whatever the picture's colours; alpha unchanged.
    cm.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0.95, 0, 0, 0, 0, 0.82, 0, 0, 0, 1, 0];
    list.push(cm);
  }
  // Spread it evenly on every edge (blur, then strengthen the alpha), so even thin props like a pipe get a
  // rim that touches them instead of a shifted copy floating beside them; then soften it a touch.
  if ( Blur ) list.push(new Blur(3, 3));
  if ( ColorMatrix ) {
    const spread = new ColorMatrix();
    spread.matrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 0];   // alpha × 3
    list.push(spread);
  }
  if ( Blur ) list.push(new Blur(1, 2));
  return list.length ? list : null;
}

/** The bokeh band: a white silhouette spread outward with soft edges (used as a mask). */
function bokehBandFilters(spread) {
  const list = [];
  if ( ColorMatrix ) {
    const cm = new ColorMatrix();
    cm.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0];   // white, alpha kept
    list.push(cm);
  }
  if ( Blur ) list.push(new Blur(spread, 4));
  if ( ColorMatrix ) {
    const boost = new ColorMatrix();
    boost.matrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 2.4, 0];
    list.push(boost);
  }
  return list.length ? list : null;
}

/** The dark outline: a black silhouette with its alpha strengthened, then blurred into a soft halo. */
function glowFilters() {
  const list = [];
  if ( ColorMatrix ) {
    const cm = new ColorMatrix();
    cm.matrix = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0];   // black, alpha kept
    list.push(cm);
  }
  if ( Blur ) list.push(new Blur(10, 4));
  if ( ColorMatrix ) {
    const boost = new ColorMatrix();
    boost.matrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1.8, 0];   // darker halo (alpha × 1.8)
    list.push(boost);
  }
  return list.length ? list : null;
}

/** The rim light's fade: opaque at the top, gone at the bottom of the mask. */
let rimFade = null;
function rimFadeTexture() {
  if ( rimFade ) return rimFade;
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.9)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  rimFade = PIXI.Texture.from(c);
  return rimFade;
}

/** Whether a picture is cut-out art: much of its border is see-through (checked once per picture). */
const cutouts = new Map();
function isCutout(tex, src) {
  if ( cutouts.has(src) ) return cutouts.get(src);
  let result = false;
  try {
    const img = tex.baseTexture?.resource?.source;
    if ( img ) {
      const n = 64;
      const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      ctx.canvas.width = n;
      ctx.canvas.height = n;
      ctx.drawImage(img, 0, 0, n, n);
      const a = ctx.getImageData(0, 0, n, n).data;
      let clear = 0, border = 0;
      const at = (x, y) => a[(((y * n) + x) * 4) + 3];
      for ( let i = 0; i < n; i++ ) {
        for ( const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]] ) { border++; if ( at(x, y) < 20 ) clear++; }
      }
      result = clear > border * 0.3;
    }
  } catch(err) { result = false; }                       // unreadable (another web address): no glow
  cutouts.set(src, result);
  return result;
}

/** Who talks and who is spotlit right now: bubbles on the speaker, the rest dimmed (PAT-53). */
let drawnState = null;            // the stage the drawing follows now (while paused and not previewing: the frozen live copy)

function updateSpeech() {
  const s = drawnState ?? getState();
  // The GM's speaker and any players' (PAT-51c) all talk, and all stay lit while the others dim.
  // While frozen, the live stage keeps the speakers from the moment it froze; talk changes only show in Preview (PAT-35e, 51a).
  const frozen = (drawnState && (mode === "live") && getState().paused) ? frozenSpeakers() : null;
  const speakers = new Set((frozen ?? [currentSpeaker(), ...playerSpeakers()]).filter(id => id && views.has(id)));
  const lit = new Set();
  for ( const [id, v] of views ) if ( s.puppets[id]?.spotlight ) lit.add(id);
  for ( const c of cameos.values() ) if ( views.has(c.data.id) ) lit.add(c.data.id);   // a cameo is never dimmed (PAT-95)
  if ( game.settings.get(MOD, "spotlightSpeaking") ) for ( const id of speakers ) lit.add(id);
  for ( const [id, v] of views ) {
    v.setSpeaking(speakers.has(id));
    v.setDimmed((lit.size > 0) && !lit.has(id));
  }
  kick();
}

/* -------------------------------------------- */
/*  Keeping the drawing in step with the stage  */
/* -------------------------------------------- */

function modeFor(s) {
  if ( s.stage === "showing" ) return (s.paused && game.user.isGM && previewOn) ? "preview" : "live";   // paused: the GM's Preview shows the queued stage, else everyone sees the live one (PAT-35e)
  if ( game.user.isGM && previewOn ) return "preview";
  return null;
}

/**
 * PAT-95: play a cameo on this screen (the active GM's screen sends it to everyone). It takes its spot straight
 * away, cutting short any cameo already playing there, plays its emotion, holds a moment, then leaves, and the
 * spot shows what the saved stage says again.
 * @param {object} cameo  { cid, spot, puppetId?, img, label, emotion, actorUuid?, tokenUuid? }
 */
export function playCameo(cameo) {
  if ( !app || !getEmotion(cameo?.emotion) ) return;
  const s = getState();
  const spot = Math.max(0, Math.min(SPOTS - 1, Number(cameo.spot) || 0));
  const real = cameo.puppetId && s.puppets[cameo.puppetId];
  const data = real
    ? { ...real, emotion: cameo.emotion, emotionOff: false, played: false, eye: true }
    : { id: `cameo-${cameo.cid}`, img: cameo.img, actorUuid: cameo.actorUuid ?? null, tokenUuid: cameo.tokenUuid ?? null,
        autoLabel: cameo.label ?? "", label: null, hideLabel: false, mirror: false, eye: true, emotion: cameo.emotion,
        played: false, spotlight: false, halfBody: true, faceFeatures: true };
  const prev = cameos.get(spot);
  if ( prev ) {
    clearTimeout(prev.timer);
    const pv = views.get(prev.data.id);
    if ( pv && (prev.data.id !== data.id) ) pv.cutShort = true;
  }
  // A real puppet: any cameo it already has elsewhere ends (it can only be in one place).
  for ( const [sp, c] of cameos ) if ( (sp !== spot) && (c.data.id === data.id) ) { clearTimeout(c.timer); cameos.delete(sp); }
  const onScreen = views.has(data.id) && (views.get(data.id).spot === spot) && !views.get(data.id).cutShort;
  const entry = { cid: cameo.cid, data, fresh: true, timer: null };
  cameos.set(spot, entry);
  const enterMs = onScreen ? 0 : duration(transitionKind(`${data.id}|in`));
  entry.timer = setTimeout(() => {
    if ( cameos.get(spot) !== entry ) return;
    cameos.delete(spot);
    syncStage();
  }, enterMs + Math.max(CAMEO_HOLD_MS, (getEmotion(data.emotion)?.effect?.duration ?? 0) * 1000 * (getEmotion(data.emotion)?.plays ?? 3) + 1500));
  syncStage();
}

/**
 * A read-only picture of what this screen is drawing, for the automated tests (tests/pat) and debugging: the mode,
 * the floor bar, the backdrop and each puppet drawn (where, how big, label, mirror, dimming, emotion, face state).
 */
export function stageSnapshot() {
  const num = n => Math.round(n * 100) / 100;
  const puppets = [...views].map(([id, v]) => {
    const b = v.sprite.getBounds();
    return {
      id, img: v.data.img, loaded: v.loadedSrc ?? null, frame: v.frame ? { x: num(v.frame.x), y: num(v.frame.y), w: num(v.frame.w), h: num(v.frame.h) } : null, sink: num(v.sink ?? 0), cut: !!v.figure?.mask, headTop: (v.headInfo()?.top ?? null) === null ? null : num(v.headInfo().top), spot: v.spot, cameo: id.startsWith("cameo-") || [...cameos.values()].some(c => c.data.id === id),
      visible: !!v.root.visible && !v.destroyed, entered: !!v.entered, alpha: num(v.root.alpha),
      cx: num(v.root.x), baseY: num(v.root.y), scale: num(v.root.scale.x),
      rect: { x: num(b.x), y: num(b.y), w: num(b.width), h: num(b.height) },
      mirrored: v.sprite.scale.x < 0,
      mover: { x: num(v.mover.x), y: num(v.mover.y), sx: num(v.mover.scale.x), sy: num(v.mover.scale.y), rot: num(v.mover.rotation) },
      body: { alpha: num(v.body.alpha), x: num(v.body.x), y: num(v.body.y), sx: num(v.body.scale.x), sy: num(v.body.scale.y), skew: num(v.body.skew.x), rot: num(v.body.rotation) },
      dimFilter: !!v.spotWrap.filters?.length, wrapScale: num(v.spotWrap.scale.x),
      label: { visible: !!v.label.visible, alpha: num(v.label.alpha), text: v.cardText,
        bars: (v.card.barViews ?? []).map(b => ({ h: num(b.h), w: num(b.w), values: b.lbl?.text ?? null, heart: !!b.lbl?.heart, lw: b.lbl ? num(b.lbl.root.width) : null })), y: num(v.label.y + (v.card.height / 2)), h: num(v.card.height), w: num(v.card.width),
        lines: v.cardText ? v.cardText.split("\n").length : 0, flipped: (v.label.worldTransform?.a ?? 1) < 0, inBody: v.label.parent === v.body,
        drawn: v.card.content.children.filter(c => c.patText).map(c => c.text).join(" ") },
      edge: { rim: !!v.rim.visible, glow: !!v.glow.visible, bokeh: !!v.bokehBg.visible },
      dim: num(v.dimK), bubble: !!v.bubble.visible, emotion: v.emotionKey || "", pendingPlay: !!v.pendingPlay,
      playing: v.player?.def?.id ?? "", heldIcon: !!v.player?.held, faceEmotion: v.face?.emotion ?? "",
      cutout: !!v.cutout,
      face: v.face ? { talking: !!v.face.talking, flapping: !!v.face.flapping, expr: v.face.expr.length, bits: v.face.steam.length, bitsAlpha: Math.max(0, ...v.face.steam.map(b => b.alpha)), hasFace: !!v.face.face, lids: v.face.lids.length,
        lidAlpha: Math.max(0, ...v.face.lids.map(l => l.alpha)), flapSx: v.face.flap?.part?.sx ?? 1, mouthLayer: num(v.face.mouthLayer.alpha), flapAlpha: v.face.flap ? num(v.face.flap.alpha) : null, mouthParts: v.face.mouthLayer.children.length, tint: v.face.tint } : null,
      spriteTint: v.sprite.tint
    };
  });
  const fb = floor?.getLocalBounds?.();
  return {
    mode, mapDrawn: canvas?.stage?.renderable !== false, screen: app ? { w: app.screen.width, h: app.screen.height } : null, layoutSpots: [...layoutSpots],
    floor: floor ? { alpha: num(floor.alpha), x: num(fb.x), y: num(floor.y + fb.y), w: num(fb.width), h: num(fb.height) } : null,
    backdrop: backdrops ? {
      target: backdrops.target ?? null, covering: !!backdrops.covering, outgoing: backdrops.outgoing.length, black: num(backdrops.black.alpha),
      current: backdrops.current ? { img: backdrops.current.img, x: num(backdrops.current.root.x), y: num(backdrops.current.root.y), alpha: num(backdrops.current.root.alpha),
        video: backdrops.current.video ? { paused: backdrops.current.video.paused, muted: backdrops.current.video.muted, loop: backdrops.current.video.loop, t: num(backdrops.current.video.currentTime) } : null,
        fillShown: !!backdrops.current.fill.visible, baked: !!backdrops.current.bakedFill, mainW: num(backdrops.current.main.width), mainH: num(backdrops.current.main.height) } : null
    } : null,
    fx: fx ? { live: [...fx.live].map(([k, e]) => ({ key: k, leaving: !!e.leaving, info: e.fx.info?.() ?? null })) } : null,
    stageFilters: app?.stage?.filters?.length ?? 0,
    canvasZ: getStageLayer()?.style.zIndex || getComputedStyle(getStageLayer()).zIndex, pointerEvents: getStageLayer()?.style.pointerEvents ?? "",
    // Puppets playing their exit (not in `puppets`): where they are and their card's fade (CARD-59).
    entrance: { pending: entrancePending ? { ...entrancePending } : null, played: entranceLog.map(e => ({ ...e })) },   // PAT-96
    leaving: [...leavingViews].filter(v => !v.destroyed).map(v => ({ id: v.id, visible: !!v.root.visible, alpha: num(v.root.alpha), cx: num(v.root.x), labelAlpha: num(v.label.alpha) })),
    puppets
  };
}

/**
 * PAT-41b, "1×" (GM): show this puppet playing the emotion once, on every screen, then back to how it was. Not saved.
 * Returns false when the puppet isn't on screen (it has nothing to show it on).
 */
export function sendEmotionOnce(id, emotion) {
  const v = views.get(id);
  if ( getState().paused ) return false;                      // paused: nothing new reaches players (PAT-35e); emotion-once.js queues it
  if ( getState().puppets[id]?.emotionOff ) return false;     // a disabled emotion icon: nothing shows (PAT-41a)
  if ( !v || !v.playOnce(emotion) ) return false;
  game.socket.emit(CHANNEL, { type: "emotionOnce", id, emotion });
  return true;
}

/** PAT-35e: while paused, a 1× plays in the GM's Preview (the queued stage) at once, on this screen only. */
export function playPreviewOnce(id, emotion) {
  if ( mode !== "preview" ) return false;
  return !!views.get(id)?.playOnce(emotion);
}

let onceTimer = null, onceTries = 0;
/**
 * PAT-35e, 41c: a 1× waiting on a puppet (queued during a pause, or staged behind a disabled emotion icon) plays once the
 * puppet is on the live stage with its icon on and has finished arriving. The GM's client does it, for everyone, then clears it.
 */
function playPendingOnce() {
  onceTimer = null;
  if ( !game.user.isGM || (mode !== "live") ) return;
  const st = getState();
  if ( st.paused ) return;
  let again = false;
  for ( const [id, p] of Object.entries(st.puppets) ) {
    if ( !p.once || p.emotionOff ) continue;
    const v = views.get(id);
    if ( !v || !v.entered || !v.root.visible ) { again = true; continue; }       // not drawn yet: try again shortly
    const emotion = p.once;
    if ( sendEmotionOnce(id, emotion) ) commit(n => { if ( n.puppets[id]?.once === emotion ) n.puppets[id].once = ""; });
  }
  if ( again && (++onceTries < 12) ) onceTimer = setTimeout(playPendingOnce, 1000);
}

/** The cameos playing on this screen now: [{ spot, id, emotion, onScreen }] (for checks and debugging). */
export function activeCameos() {
  return [...cameos].map(([spot, c]) => ({ spot, id: c.data.id, emotion: c.data.emotion, label: effectiveLabel(c.data), onScreen: !!views.get(c.data.id)?.root?.visible }));
}

/*
 * STG-28: a stage peek from the Stage Manager. For a moment the GM's screen alone draws another stage (faded, tagged
 * "SNEAK PEEK: name"), cut in and cut out; then exactly what was there before comes back. Nothing is saved or sent.
 * A click peeks for 5 s; holding the icon peeks until it's let go.
 */
let peek = null;                   // { state, name, id, timer, tick, until, total, held, sig }
export const PEEK_HOOK = `${MOD}.peek`;   // called with peekInfo() whenever a peek starts, turns timed, or ends (the Stage Manager's cooldown)
const PEEK_MS = 5000;
/** What players see, in short: a peek ends at once if it changes. */
const playersSig = s => JSON.stringify([s.stage, s.paused, s.paused ? s.live?.stageId : s.stageId]);

/** Peek at a stage (`state` from peekStateOf). `held`: until endPeek; else for `ms`. Another peek replaces this one. */
export function peekStage(state, { name = "", id = null, held = false, ms = PEEK_MS } = {}) {
  if ( !game.user.isGM || !state || !app ) return false;
  clearTimeout(peek?.timer); clearInterval(peek?.tick);
  peek = { state, name, id, held, until: held ? null : Date.now() + ms, total: held ? null : ms, sig: playersSig(getState()) };
  if ( !held ) peek.timer = setTimeout(() => endPeek(), ms);
  peek.tick = setInterval(peekTag, 250);
  syncStage({ instant: true });
  peekTag();
  Hooks.callAll(PEEK_HOOK, peekInfo());
  return true;
}
/** Hold → timed: the peek goes on for `ms` from now (a short press is a click). */
export function peekFor(ms = PEEK_MS) {
  if ( !peek ) return;
  clearTimeout(peek.timer);
  peek.held = false; peek.until = Date.now() + ms; peek.total = ms;
  peek.timer = setTimeout(() => endPeek(), ms);
  peekTag();
  Hooks.callAll(PEEK_HOOK, peekInfo());
}
/** End the peek: back to exactly what was there, as a cut. */
export function endPeek() {
  if ( !peek ) return false;
  clearTimeout(peek.timer); clearInterval(peek.tick);
  peek = null;
  syncStage({ instant: true });
  if ( previewTag ) { previewTag.textContent = game.i18n.localize("PAT.Backstage.PreviewTag"); previewTag.classList.remove("pat-peek-tag"); }
  Hooks.callAll(PEEK_HOOK, null);
  return true;
}
export const peekInfo = () => (peek ? { id: peek.id, name: peek.name, held: !!peek.held, left: peek.until ? Math.max(0, peek.until - Date.now()) : null, total: peek.total ?? null } : null);
function peekTag() {
  if ( !peek || !previewTag ) return;
  const n = peek.held ? "" : ` (${Math.max(1, Math.ceil((peek.until - Date.now()) / 1000))})`;
  previewTag.textContent = game.i18n.format("PAT.Stages.PeekTag", { name: peek.name }) + n;
  previewTag.classList.add("pat-peek-tag");
  previewTag.hidden = false;
}

/** PAT-67a: Foundry's map shows through: the stage is drawn here and no backdrop covers it. One-time effects then reach the map too. */
const mapShown = () => !!app && !!mode && !backdrops?.target;
export { mapFxState };

/** Bring the drawing in line with the saved stage. */
export function syncStage({ instant = false } = {}) {
  if ( !app ) return;
  const base = peek ? peek.state : getState();
  const next = peek ? "preview" : modeFor(base);                             // STG-28: a peek is drawn like Sneak Peek
  const s = (base.paused && (next === "live")) ? liveView(base) : base;      // paused: players (and the GM, unless previewing) see the frozen live stage
  drawnState = s;
  if ( next ) { heightExample = null; clearTimeout(heightExampleTimer); }   // PAT-30d: a stage is on screen now: the real one shows the height
  const prevMode = mode;
  syncAmbience(next, s);                                                    // PAT-90: the drawn backdrop's ambience (live; Sneak Peek: the GM's screen)
  syncFilterSounds(next, s);                                                // PAT-93: and which filters' own sounds are on
  if ( next !== mode ) {
    // Preview → live: everything set up starts live, with its animations (PAT-75a).
    if ( (mode === "preview") && (next === "live") ) {
      for ( const v of views.values() ) v.destroy();
      views.clear();
      backdrops.reset();
    }
    mode = next;
    puppetLayer.alpha = mode === "preview" ? 0.55 : 1;
    backdropLayer.alpha = mode === "preview" ? 0.55 : 1;
    fxLayer.alpha = mode === "preview" ? 0.55 : 1;
    overlayLayer.alpha = mode === "preview" ? 0.55 : 1;
    fadeFloor();
    if ( previewTag ) previewTag.hidden = mode !== "preview";
  }

  const want = new Map();
  if ( !mode && heightExample ) { want.set(EXAMPLE_ID, EXAMPLE_SPOT); puppetLayer.alpha = 0.55; }   // PAT-30d: the stage height example (no stage on this screen), faded
  if ( exampleTag ) exampleTag.hidden = !(heightExample && !mode);
  if ( mode ) s.spots.forEach((ids, spot) => { for ( const id of ids ) if ( s.puppets[id]?.eye && !isHiddenPuppet(s, s.puppets[id]) ) want.set(id, spot); });   // PAT-35g: hidden puppets (all, or the NPCs) aren't drawn
  // PAT-95: cameos play over the saved stage (also while it's stopped or its puppets are hidden): whatever that spot
  // shows steps aside until the cameo is over. Their puppet data isn't saved anywhere.
  const cameoData = new Map();
  for ( const [spot, c] of cameos ) {
    for ( const [id, sp] of [...want] ) if ( (sp === spot) || (id === c.data.id) ) want.delete(id);
    want.set(c.data.id, spot);
    cameoData.set(c.data.id, c);
  }

  // PAT-67: the effects saved with the backdrop on screen (none without one, or when this player switched them off).
  fx.set(mode && activeBackdropImg(s) && game.settings.get(MOD, "backdropFx") ? backdropFxShown(s) : [], { instant });

  // The backdrop (PAT-61, 71k). Show stage: the backdrop arrives first, then the puppets;
  // Hide stage: the puppets leave, then the backdrop (§11 3.2).
  let puppetDelay = 0;
  const bdImg = mode ? activeBackdropImg(s) : null;
  if ( bdImg !== backdrops.target ) {
    const kind = instant ? "cut" : backdropKind(bdImg ?? "none");
    const ms = instant ? 0 : backdropDuration(kind);
    const starting = !prevMode || (prevMode === "preview" && mode === "live");
    if ( mode && starting ) {
      backdrops.show(bdImg, { kind, ms });
      if ( bdImg ) puppetDelay = ms;
    } else if ( !mode ) {
      backdrops.show(null, { kind, ms, delay: instant ? 0 : duration(transitionKind("stage|out")) });
    } else backdrops.show(bdImg, { kind, ms });
    // PAT-96: the new backdrop's entrance plays once it has arrived (after its transition). A cut (a reload or late join,
    // a peek, Sneak Peek switched off) shows the backdrop as it already is, so nothing plays then.
    scheduleEntrance((mode && bdImg && !instant) ? { bd: s.activeBackdrop, img: bdImg, fx: entranceOf(s), sound: backdropEntranceSound(s, s.activeBackdrop) } : null);
  } else if ( instant ) scheduleEntrance(null);

  // The spots in use now (positions are fixed, PAT-30b; a change still triggers a relayout).
  const nextLayout = [...new Set(want.values())].sort((a, b) => a - b);
  const layoutChanged = nextLayout.join() !== layoutSpots.join();
  layoutSpots = nextLayout;
  for ( const [id, v] of views ) {
    if ( !want.has(id) ) { views.delete(id); v.leave(instant, v.cutShort ? CAMEO_SWAP_MS : 0); }
  }
  if ( layoutChanged ) for ( const [id, v] of views ) if ( want.get(id) === v.spot ) v.layout({ slideTo: !instant });
  for ( const [id, spot] of want ) {
    const c = cameoData.get(id);
    const p = c ? c.data : (id === EXAMPLE_ID ? heightExample : s.puppets[id]);
    let v = views.get(id);
    if ( c?.fresh && v ) v.emotionKey = null;            // already on screen: the cameo's emotion plays even if it's the same one
    if ( c ) c.fresh = false;
    if ( v && (v.spot !== spot) ) {                       // moved spot: out of the old, into the new (PAT-33b)
      views.delete(id);
      v.leave(instant);
      v = null;
    }
    if ( !v ) {
      v = new PuppetView(p, spot);
      views.set(id, v);
      v.enter(instant, c ? 0 : puppetDelay);
    } else v.update(p);
  }
  updateSpeech();
  updatePointer();                                      // the mode may have changed: clicks and the Actor Lineup
  // PAT-41a: once an emotion starts live, the GM marks it played, so late joiners and returning
  // puppets show the held pose instead of replaying. Preview plays don't count.
  if ( game.user.isGM && (mode === "live") && !base.paused && [...want.keys()].some(id => s.puppets[id]?.once) ) {
    onceTries = 0;
    clearTimeout(onceTimer);
    onceTimer = setTimeout(playPendingOnce, 1500);
  }
  if ( game.user.isGM && (mode === "live") && !base.paused ) {
    const toMark = [...want.keys()].filter(id => shownEmotion(s.puppets[id]) && !s.puppets[id].played);
    if ( toMark.length ) {
      // A moment later, so every client first receives "not played yet" and starts the animation.
      clearTimeout(markTimer);
      markTimer = setTimeout(() => {
        const st = getState();
        const ids = toMark.filter(id => shownEmotion(st.puppets[id]) && !st.puppets[id].played);
        if ( ids.length && (st.stage === "showing") ) commit(n => {
          const now = Date.now();
          for ( const id of ids ) {
            const q = n.puppets[id];
            if ( !q ) continue;
            q.played = true;
            if ( q.hold && !q.until ) q.until = now + (q.hold * 1000);       // PAT-41b: a stopwatch emotion starts counting once seen
          }
        });
      }, 2500);
    }
  }
  kick();
}

/* -------------------------------------------- */
/*  Backdrop transitions and click blocking     */
/* -------------------------------------------- */

const BD_KEYS = ["crossfade", "fadeBlack", "slideLeft", "slideRight", "slideUp", "slideDown", "cut"];

function backdropKind(key = "") {
  const t = game.settings.get(MOD, "backstageChoices")?.bdTransition;
  if ( t === "random" ) return pick(BD_KEYS.filter(k => k !== "cut"), `bd|${key}`);
  return BD_KEYS.includes(t) ? t : "crossfade";
}

/** Backdrop transitions have their own fixed durations, no speed (PAT-61a). */
function backdropDuration(kind) {
  if ( kind === "cut" ) return 0;
  const speed = game.settings.get(MOD, "backstageChoices")?.bdSpeed ?? "normal";   // PAT-61a: backdrops have their own speed
  return ((Number(game.settings.get(MOD, `bdDur_${kind}`)) || 0) * 1000) / (Math.max(1, speedPct(speed)) / 100);
}

let lastPointer = null;

/**
 * PAT-51c (players): resting the mouse on a puppet you own (its actor or token) for the hover delay shows you're
 * talking; moving off it stops at once. The GM checks the ownership and shows the talk animation to everyone.
 */
let playerHoverId = null;
let playerHoverTimer = null;
function playerHover(target = null) {
  if ( game.user.isGM ) return;
  const p = lastPointer;
  let id = null;
  // Over their emoji button or its menu (PAT-44b) doesn't count as over the puppet: no talk there.
  const onMenu = !!target?.closest?.(".pat-player-emo");
  if ( !onMenu && (mode === "live") && p && game.settings.get(MOD, "playersHoverTalk") && !playerMutes().talk ) {
    for ( const [vid, v] of views ) if ( v.hitTest(p.x, p.y) && ownsPuppet(vid) ) id = vid;   // the last drawn is on top
  }
  if ( id === playerHoverId ) return;
  playerHoverId = id;
  clearTimeout(playerHoverTimer);
  if ( !id ) { setPlayerTalk(null); return; }
  playerHoverTimer = setTimeout(() => { if ( playerHoverId === id ) setPlayerTalk(id); }, Number(game.settings.get(MOD, "stageHoverDelay")) || 0);
}

/** A view drawn for a cameo (a temporary one, or a real puppet's while its cameo plays): left alone by GM hover (PAT-51d). */
const isCameoView = id => id.startsWith("cameo-") || [...cameos.values()].some(c => c.data.id === id);

/** Over the stage itself (not a window, panel or the emoji menu above it). */
function overStage(target, p) {
  const layer = getStageLayer();
  if ( !layer || !p ) return false;
  const el = target ?? document.elementFromPoint(p.x, p.y);
  if ( el?.closest?.(".pat-player-emo") ) return false;
  return !el || (el === layer) || layer.contains(el) || (el.id === "board") || !!el.closest?.("#board");
}

/**
 * PAT-44c / PAT-51d (GM): the topmost puppet (not a cameo) under a screen point on the GM's stage, live or Preview,
 * or null. Only puppets in the current stage state count (a frozen live copy's puppet that has since left doesn't).
 */
export function puppetAt(x, y, target = null) {
  if ( !mode || !game.user.isGM || !overStage(target, { x, y }) ) return null;
  const puppets = getState().puppets;
  let id = null;
  for ( const [vid, v] of views ) if ( v.root.visible && !isCameoView(vid) && puppets[vid] && v.hitTest(x, y) ) id = vid;   // the last drawn is on top
  return id;
}

let gmHoverId = null;
let gmHoverTimer = null;
let gmHoverSet = null;   // the speaker this stage hover set (so it only clears its own)

/** PAT-51d: the GM rests the mouse on a puppet on the stage: after the hover delay it talks, like a Backstage thumbnail. */
function gmHover(target = null) {
  if ( !game.user.isGM ) return;
  const p = lastPointer;
  const id = (p && game.settings.get(MOD, "gmHoverTalk")) ? puppetAt(p.x, p.y, target) : null;
  if ( id === gmHoverId ) return;
  gmHoverId = id;
  clearTimeout(gmHoverTimer);
  if ( !id ) {
    if ( gmHoverSet && (hoverSpeaker() === gmHoverSet) ) setHover(null);
    gmHoverSet = null;
    return;
  }
  gmHoverTimer = setTimeout(() => {
    if ( gmHoverId !== id ) return;
    setHover(id);
    gmHoverSet = hoverSpeaker() === id ? id : null;
  }, Number(game.settings.get(MOD, "stageHoverDelay")) || 0);
}

/** Let clicks through to the map, or block them: over a puppet, or anywhere while a backdrop covers the map. */
function updatePointer(covering = backdrops?.covering) {
  const layer = getStageLayer();
  if ( !layer ) return;
  const p = lastPointer;
  const overPuppet = !!mode && !!p && [...views.values()].some(v => v.hitTest(p.x, p.y));
  layer.style.pointerEvents = (!!mode && covering) || overPuppet ? "auto" : "none";
  setLineupVisible(!!mode && !!covering);                // PAT-65: the Actor Lineup shows while a backdrop covers the map
}

/* -------------------------------------------- */
/*  One-time backdrop actions (PAT-67a)          */
/* -------------------------------------------- */

/** GM: play a one-time action (Earthquake, Blood splatter) for everyone. Sent once, not saved. */
export function triggerBackdropAction(key, degree = 2) {
  if ( !game.user.isGM ) return;
  game.socket.emit(CHANNEL, { type: "bdAction", key, degree });
  playBackdropAction(key, degree);
}

/** Play it on this screen; true if it played (false: no stage here, or this player switched backdrop effects off). */
function playBackdropAction(key, degree) {
  if ( !app || !mode || !game.settings.get(MOD, "backdropFx") ) return false;   // only where the stage is showing (or the GM's Preview)
  if ( key === "earthquake" ) quake(degree);
  else fx.play(key, degree);
  return true;
}

/* -------------------------------------------- */
/*  A backdrop's entrance (PAT-96)              */
/* -------------------------------------------- */

// Every screen plays it by itself, when its own backdrop transition has finished (told by the backdrop view, so a picture
// that's slow to load doesn't make it early): nothing is sent, so two GMs don't double it, late joiners don't replay it,
// and in Sneak Peek only the GM's screen (the one drawing it) plays it.
let entrancePending = null;
const entranceLog = [];                                 // for tests: what played, where and when

/** The active backdrop's entrance, only the one-time effects this version knows, A to Z. */
function entranceOf(s) {
  const e = backdropEntrance(s, s.activeBackdrop);
  return Object.fromEntries(Object.keys(e).filter(k => BACKDROP_ACTIONS.includes(k)).sort().map(k => [k, e[k]]));
}

/** Wait for `want`'s backdrop to finish arriving, then play it (null: cancel what's waiting). */
function scheduleEntrance(want) {
  entrancePending = (want && (Object.keys(want.fx).length || want.sound)) ? want : null;   // PAT-96a: a sound alone counts too
}

/** The backdrop view: `img` has finished its transition. Its entrance plays if it's the one waiting and still wanted. */
function entranceArrived(img) {
  const it = entrancePending;
  if ( !it || (it.img !== img) ) return;
  entrancePending = null;
  if ( !mode || (backdrops?.target !== img) ) return;      // the stage hidden in the meantime
  const played = Object.entries(it.fx).filter(([k, d]) => playBackdropAction(k, d)).map(([k]) => k);
  // PAT-96a: its sound, once, through the ambience channel (Ambient volume, the player's Backdrop sound setting); the loop dips while it plays
  if ( it.sound ) playOneShot({ src: it.sound.src, volume: it.sound.volume, duckMs: null });
  entranceLog.push({ bd: it.bd, fx: it.fx, played, sound: it.sound?.src ?? null, heard: !!it.sound && !!game.settings.get(MOD, "backdropAmbience"), mode, shown: !!game.settings.get(MOD, "backdropFx"), at: Date.now(), alpha: Math.round((backdrops.current?.root.alpha ?? 0) * 100) / 100 });
  if ( entranceLog.length > 10 ) entranceLog.shift();
}

let quaking = null;
/** Earthquake: the backdrop, its effects and the puppets shake hard, then settle (the backdrop is enlarged a touch so the map never shows at the edges). */
function quake(d = 2) {
  const amp = [7, 15, 28][Math.max(1, Math.min(3, d)) - 1];          // Tremor · Earthquake · Upheaval
  const ms = [800, 1300, 2000][Math.max(1, Math.min(3, d)) - 1];
  const W = window.innerWidth, H = window.innerHeight;
  const grow = 1 + ((2.2 * amp) / Math.min(W, H));
  const scenery = [backdropLayer, fxLayer];
  const actors = [puppetLayer, floor];
  if ( quaking ) quaking.cancel = true;
  const onMap = mapShown();                            // PAT-67a: no backdrop: the map shakes in step with the stage
  const run = { cancel: false };
  quaking = run;
  for ( const l of scenery ) { l.pivot.set(W / 2, H / 2); l.position.set(W / 2, H / 2); l.scale.set(grow); }
  const reset = () => {
    for ( const l of scenery ) { l.pivot.set(0, 0); l.position.set(0, 0); l.scale.set(1); }
    for ( const l of actors ) l.position.set(0, 0);
    shakeMap(null);
    kick();
  };
  const seed = Math.random() * 100;
  tween({ duration: ms, ease: k => k,
    update: k => {
      if ( run.cancel ) return;
      const t = (k * ms) / 1000;
      const fall = (1 - k) ** 1.5;                       // strong at first, settling down
      const ox = (Math.sin((t * 47) + seed) + (0.5 * Math.sin((t * 83) + (seed * 2)))) * amp * fall;
      const oy = (Math.sin((t * 53) + (seed * 3)) + (0.5 * Math.sin((t * 71) + seed))) * amp * 0.7 * fall;
      for ( const l of scenery ) l.position.set((W / 2) + ox, (H / 2) + oy);
      for ( const l of actors ) l.position.set(ox * 0.8, oy * 0.8);
      if ( onMap ) shakeMap(ox, oy);
    },
    done: () => { if ( quaking === run ) { quaking = null; reset(); } } });
}

/** Re-place every puppet (window resize, sidebar, height setting). */
function relayout({ slide = false } = {}) {
  for ( const v of views.values() ) v.layout({ slideTo: slide });
  kick();
}

/* -------------------------------------------- */
/*  The floor bar                               */
/* -------------------------------------------- */

/** A dark bar (75% opaque) along the bottom; puppets stand on it and their labels sit inside it. */
function drawFloor() {
  if ( !floor ) return;
  const h = floorHeight();
  floor.clear();
  if ( h > 0 ) floor.beginFill(0x000000, 0.75).drawRect(0, window.innerHeight - stageRaise() - h, window.innerWidth, h + stageRaise()).endFill();   // down to the bottom, under the lift too
  kick();
}

/** Show the bar while the stage is drawn (faded like the puppets in Preview), hide it otherwise. */
function fadeFloor() {
  if ( !floor ) return;
  const from = floor.alpha;
  const to = mode === "preview" ? 0.55 : (mode ? 1 : (heightExample ? 0.55 : 0));   // PAT-30d: the example stands on a faded bar
  if ( from === to ) return;
  tween({ duration: 350, ease: easeInOut, update: k => { floor.alpha = from + ((to - from) * k); } });
}

/* -------------------------------------------- */
/*  Preview (GM only, PAT-75a)                  */
/* -------------------------------------------- */

export const isPreviewOn = () => previewOn;

/** PAT-44b: the topmost puppet this player owns under a screen point while the stage is live (or null). */
export function ownedPuppetAt(x, y) {
  if ( (mode !== "live") || game.user.isGM ) return null;
  let id = null;
  for ( const [vid, v] of views ) if ( v.root.visible && v.hitTest(x, y) && ownsPuppet(vid) ) id = vid;   // the last drawn is on top
  return id;
}

/** PAT-44b: a puppet's picture on screen ({ left, top, right, bottom } in px), or null. */
export function puppetScreenRect(id) {
  const v = views.get(id);
  if ( !v || v.destroyed || !v.root.visible ) return null;
  const b = v.sprite.getBounds();
  return { left: b.x, top: b.y, right: b.x + b.width, bottom: b.y + b.height };
}

export function setPreview(on) {
  if ( !game.user.isGM ) return;
  previewOn = !!on;
  syncStage({ instant: !previewOn });                   // PAT-75a: switching Sneak Peek off cuts straight back (no transitions)
}

/* -------------------------------------------- */
/*  Set-up                                      */
/* -------------------------------------------- */

export function initStageRenderer() {
  const layer = getStageLayer();
  if ( !layer || app ) return;
  app = new PIXI.Application({
    width: window.innerWidth, height: window.innerHeight,
    backgroundAlpha: 0, antialias: true, autoStart: false,
    resolution: window.devicePixelRatio || 1, autoDensity: true
  });
  app.ticker.stop();
  app.view.classList.add("pat-stage-canvas");
  layer.append(app.view);
  // The scenery (backdrop and its effects) in one container: a scenery filter (Flashback, Underwater's sway) works on
  // them together, so the tints' multiply still darkens the backdrop under it (filtered apart, a tint goes black).
  sceneryLayer = new PIXI.Container();
  sceneryLayer.filterArea = app.screen;                 // the whole screen (no measuring every particle each frame)
  app.stage.addChild(sceneryLayer);
  backdropLayer = new PIXI.Container();                 // the backdrop covers the map, under everything else
  sceneryLayer.addChild(backdropLayer);
  backdrops = new BackdropDirector(backdropLayer, { tween, untween, kick, renderer: app.renderer }, covering => updatePointer(covering));
  backdrops.onArrived = entranceArrived;                // PAT-96: a backdrop's transition has finished
  backdrops.onBokehChange = () => { for ( const v of views.values() ) v.refreshBokeh(); fx?.sourceChanged(); kick(); };
  fxLayer = new PIXI.Container();
  sceneryLayer.addChild(fxLayer);
  overlayLayer = new PIXI.Container();
  fx = new FxManager(fxLayer, { tween, untween, kick, backdropBlur: () => backdrops.bokehTexture(), overlay: overlayLayer, mapShown,
    stageFilter: (key, filter) => {                     // an effect's filter over the whole stage (puppets too)
      if ( filter ) stageFilters.set(key, filter); else stageFilters.delete(key);
      if ( filter && mapShown() ) addMapWarp(key, filter); else if ( !filter ) removeMapWarp(key);   // PAT-67a: the map warps with it

      app.stage.filters = stageFilters.size ? [...stageFilters.values()] : null;
      kick();
    },
    sceneryFilter: (key, filter) => {                   // an effect's filter over the backdrop and effects only
      if ( filter ) sceneryFilters.set(key, filter); else sceneryFilters.delete(key);
      const list = sceneryFilters.size ? [...sceneryFilters.values()] : null;
      sceneryLayer.filters = list;
      for ( const v of views.values() ) if ( v.bokehBg ) v.bokehBg.filters = list;   // the Bokeh band shows the scenery too
      kick();
    } }, BACKDROP_FX);
  floor = new PIXI.Graphics();                          // behind the puppets, so their labels show inside it
  floor.alpha = 0;
  app.stage.addChild(floor);
  puppetLayer = new PIXI.Container();
  app.stage.addChild(puppetLayer);
  app.stage.addChild(overlayLayer);
  drawFloor();

  initActorLineup(layer);                                // above the puppets, under Foundry's interface (PAT-66)

  previewTag = document.createElement("div");
  previewTag.className = "pat-preview-tag";
  previewTag.textContent = game.i18n.localize("PAT.Backstage.PreviewTag");
  previewTag.hidden = true;
  layer.append(previewTag);
  previewTag.addEventListener("click", () => { if ( peek ) endPeek(); });   // STG-28: clicking the peek's tag ends it
  onEscape(() => endPeek());
  exampleTag = document.createElement("div");            // PAT-30d
  exampleTag.className = "pat-preview-tag pat-height-tag";
  exampleTag.textContent = game.i18n.localize("PAT.StageHeight.Tag");
  exampleTag.hidden = true;
  layer.append(exampleTag);

  // PAT-30d: follow "Raise the stage on this screen" live while it's dragged in Configure Settings.
  const RAISE = `${MOD}.stageRaise`;
  Hooks.on("renderSettingsConfig", (cfg, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if ( !root || root.dataset.patRaise ) return;
    root.dataset.patRaise = "1";
    const read = event => {
      const el = event.target.closest?.(`[name="${RAISE}"]`) ?? (event.target.closest?.("range-picker")?.getAttribute("name") === RAISE ? event.target.closest("range-picker") : null);
      if ( !el ) return;
      const v = Number(el.value ?? event.target.value);
      if ( Number.isFinite(v) ) setRaisePreview(v);
    };
    root.addEventListener("input", read);
    root.addEventListener("change", read);
  });
  Hooks.on("closeSettingsConfig", () => setRaisePreview(null));   // saved or not, the saved value applies again

  window.addEventListener("resize", () => {
    app.renderer.resize(window.innerWidth, window.innerHeight);
    floorNow = floorNeeded(FLOOR_BAR);                  // CARD-25: card sizes follow the window's height
    drawFloor();
    backdrops.layout();
    fx.layout();
    relayout();
  });
  // PAT-30b: the spots follow the sidebar; puppets slide to their new places.
  Hooks.on("collapseSidebar", () => {
    relayout({ slide: true });
    setTimeout(() => relayout({ slide: true }), 400);    // again once the sidebar has finished moving
  });
  // A8: and whenever the sidebar's size actually changes (it may still be moving at 400 ms on a slow machine), once it
  // has been still for a moment, so the spots always end up in the right place.
  const sbEl = ui.sidebar?.element;
  if ( sbEl && globalThis.ResizeObserver ) {
    let settle = null;
    new ResizeObserver(() => { clearTimeout(settle); settle = setTimeout(() => relayout({ slide: true }), 150); }).observe(sbEl);
  }
  Hooks.on(STAGE_HOOK, () => {
    // PAT-75a: Sneak Peek (Preview) switches itself off whenever the stage goes Live, by any route (Backstage's Go live,
    // Next, the Stage Manager, a stage link, the API), so it never comes back already on at the next Freeze.
    const s = getState();
    if ( previewOn && (s.stage === "showing") && !s.paused ) previewOn = false;
    if ( peek && (playersSig(s) !== peek.sig) ) return void endPeek();   // STG-28: what players see changed: the peek ends
    if ( peek ) return;                                  // edits elsewhere wait until the peek is over
    syncStage();
  });
  Hooks.on("canvasTearDown", () => { clearMapFx(); resumeMap(); });   // PAT-67a: nothing of an effect is left on the old map; PAT-66b: it's drawn again
  Hooks.on("canvasReady", () => kick());                                // PAT-66b: decide again for the new scene
  Hooks.on(`${MOD}.refreshStage`, () => {
    syncStage();                                        // e.g. the default backdrop changed
    updateFloorHeight({ animate: true });               // CARD-26: a new design or Card scale glides the bar to its new height
    drawFloor();
    relayout();
    for ( const v of views.values() ) { v.refreshDim(); v.applyFrame(); v.face?.refresh(); }
    updateSpeech();
  });
  // A picture's face was found (or not): frame, face features, effect and bubble positions.
  Hooks.on(FACE_HOOK, () => { for ( const v of views.values() ) v.applyFrame(); kick(); });
  Hooks.on(SPEAKER_HOOK, () => updateSpeech());
  // CARD-22: a character's card follows its actor, items, effects and token, batched so a burst redraws once.
  let cardTimer = null;
  const refreshCards = () => {
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { for ( const v of views.values() ) v.refreshCard(); kick(); }, 60);
  };
  for ( const hook of ["updateActor", "updateToken", "createItem", "updateItem", "deleteItem", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect"] ) Hooks.on(hook, refreshCards);
  // PAT-23a: a character's height was chosen, or its size changed: its puppets stand at the new height.
  Hooks.on("updateActor", (actor, changes) => {
    if ( !changes.flags?.[MOD] && (changes.system?.traits?.size === undefined) ) return;
    for ( const v of views.values() ) v.layout();
    kick();
  });
  // PAT-67a: one-time actions the GM plays reach every player once.
  game.socket.on(CHANNEL, msg => {
    if ( (msg?.type === "bdAction") && !game.user.isGM ) playBackdropAction(msg.key, msg.degree);
    if ( (msg?.type === "emotionOnce") && !game.user.isGM ) views.get(msg.id)?.playOnce(msg.emotion);    // PAT-41b
  });

  // PAT-66: puppets block clicks on the map only where a puppet is actually drawn; a backdrop
  // blocks them everywhere (PAT-65c), so nobody moves or targets a hidden token by accident.
  window.addEventListener("pointermove", event => {
    lastPointer = { x: event.clientX, y: event.clientY };
    updatePointer();
    playerHover(event.target);
    gmHover(event.target);
  }, { passive: true });
  document.documentElement.addEventListener("mouseleave", () => { lastPointer = null; playerHover(); gmHover(); });
  // PAT-34g: the GM clicking a puppet on the stage (not a cameo, not the emoji button) selects it in Backstage.
  getStageLayer()?.addEventListener("click", event => {
    if ( !game.user.isGM || (event.button !== 0) ) return;
    const id = puppetAt(event.clientX, event.clientY, event.target);
    if ( id ) Hooks.callAll(`${MOD}.selectPuppet`, id);
  });

  syncStage({ instant: true });                          // late joiners and F5 see the stage as it is
}
