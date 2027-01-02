// The face editor (PAT-46c): when automatic detection misses a face, or gets it wrong, the GM places the left eye, the
// right eye and the mouth by hand. Those three points are all a face needs (the size and tilt come from the eyes; the
// skin colours are sampled at them; the half-body zoom is worked out from them). Saved per picture, never replaced by
// automatic detection afterwards; "Back to automatic" forgets it and checks the picture again.
// PAT-46d: the Eyes choice (Both · Facing left · Facing right · One) is for faces with one visible eye (a side view, a
// cyclops): only that eye's marker shows, lettered E. Facing right means the eye on the picture's left is the one seen
// (stored as "left"), facing left the one on its right ("right"); One uses the L marker as the single eye.
import { MOD } from "./constants.js";
import { clearManualFace, faceGuess, faceOutline, keptFrame, loadFacePicture, manualEntry, saveManualFace } from "./face-data.js";
import { eyeDist, expressionParts, faceAngle } from "./face-art.js";
import { emotionName } from "./emotions.js";

const { ApplicationV2 } = foundry.applications.api;
const loc = k => game.i18n.localize(`PAT.${k}`);
const esc = s => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** The expressions offered for a trial (the ones drawn on the face; Idea and the animated extras aren't previewed). */
const TRY = ["mad", "happy", "cringe", "rage", "disgust", "annoyed", "sigh", "surprise", "love"];
const HANDLES = [["eyeL", "L", "#ffca28"], ["eyeR", "R", "#4fc3f7"], ["mouth", "M", "#f06292"]];
/** PAT-46d: which eyes the picture shows, and the markers each choice uses. */
const EYES = { both: ["eyeL", "eyeR", "mouth"], right: ["eyeR", "mouth"], left: ["eyeL", "mouth"], one: ["eyeL", "mouth"] };   // shown in this order: Both · Facing left · Facing right · One
const BOX = { w: 600, h: 420 };                         // the most room the picture gets, in screen pixels
const LOUPE = 120, ZOOM = 4;

export class FaceMarker extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MOD}-face-marker`,
    classes: ["pat-backstage", "pat-facemark"],
    tag: "div",
    window: { title: "PAT.FaceMarker.Title", icon: "fa-solid fa-face-meh", resizable: false },
    position: { width: 660, height: "auto" },
    actions: {
      save: function() { return this.#save(); },
      reset: function() { return this.#reset(); },
      edit: function() { return this.#setTry(""); },
      automatic: function() { return this.#automatic(); }
    }
  };

  /** Open the editor for this picture (one at a time). */
  static async open(img) {
    if ( !game.user.isGM || !img ) return;
    const image = await loadFacePicture(img).catch(() => null);
    const guess = image ? await faceGuess(img).catch(() => null) : null;
    if ( !image || !guess ) return void ui.notifications.warn(loc("FaceMarker.Unreadable"));
    const existing = foundry.applications.instances.get(`${MOD}-face-marker`);
    if ( existing ) await existing.close();
    return new FaceMarker({ img, image, guess }).render({ force: true });
  }

  constructor({ img, image, guess, ...options }) {
    super(options);
    this.img = img;
    this.image = image;
    this.guess = guess;
    this.shape = faceOutline(image);
    this.pts = { eyeL: { ...guess.eyeL }, eyeR: { ...guess.eyeR }, mouth: { ...guess.mouth } };
    this.eyes = EYES[guess.eyes] ? guess.eyes : "both";
    this.active = EYES[this.eyes][0];
    this.emotion = "";
    this.k = Math.min(BOX.w / guess.w, BOX.h / guess.h, 1.5);      // screen pixels per picture pixel (fitted)
    this.zoom = 1;                                                  // the mouse wheel zooms the editing view (1 = fitted, up to 8)
    this.pan = { x: 0, y: 0 };                                      // where the zoomed picture sits in the window, in screen pixels
  }

  async _renderHTML() { return this.#build(); }
  _replaceHTML(result, content) { content.replaceChildren(result); }

  /* ---------------- Building ---------------- */

  #build() {
    const { w, h } = this.guess;
    const root = document.createElement("div");
    root.className = "pat-fm";
    root.tabIndex = 0;
    root.innerHTML = `
      <p class="pat-hint pat-fm-help">${loc("FaceMarker.Help")}</p>
      <div class="pat-fm-eyes-row"><span>${loc("FaceMarker.Eyes")}</span>
        ${Object.keys(EYES).map(k => `<button type="button" class="pat-fm-chip pat-fm-eyes ${k === this.eyes ? "on" : ""}" data-eyes="${k}" data-tooltip="${esc(loc(`FaceMarker.EyesTip.${k}`))}">${loc(`FaceMarker.EyesChoice.${k}`)}</button>`).join("")}</div>
      <p class="pat-hint pat-fm-note">${loc("FaceMarker.PreviewNote")} <button type="button" data-action="edit"><i class="fa-solid fa-crosshairs" inert></i> ${loc("FaceMarker.BackToEditing")}</button></p>
      <div class="pat-fm-stage">
        <div class="pat-fm-canvas">
        <img src="${esc(this.image.src)}" alt="" draggable="false" style="width:100%;height:100%">
        <svg class="pat-fm-over" viewBox="0 0 ${w} ${h}" width="100%" height="100%">
          <defs><filter id="s" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur class="pat-fm-blur" stdDeviation="2"/></filter></defs>
          <g class="pat-fm-try"></g>
          <g class="pat-fm-handles">${HANDLES.map(([key, letter, color]) => `
            <g class="pat-fm-handle" data-key="${key}" style="--c:${color}">
              <circle class="pat-fm-hit" r="22"/><circle class="pat-fm-ring" r="9"/><path class="pat-fm-cross" d="M-16,0H16M0,-16V16"/>
              <text class="pat-fm-letter" y="-14">${letter}</text>
            </g>`).join("")}</g>
        </svg>
        </div>
      </div>
      <div class="pat-fm-side">
        <canvas class="pat-fm-loupe" width="${LOUPE}" height="${LOUPE}"></canvas>
        <p class="pat-hint">${loc("FaceMarker.Keys")}</p>
      </div>
      <div class="pat-fm-try-row"><span>${loc("FaceMarker.Try")}</span>
        <button type="button" class="pat-fm-chip on" data-emotion="">${loc("FaceMarker.None")}</button>
        ${TRY.map(e => `<button type="button" class="pat-fm-chip" data-emotion="${e}">${esc(emotionName(e))}</button>`).join("")}</div>
      <footer class="pat-fm-foot">
        <button type="button" data-action="save"><i class="fa-solid fa-check" inert></i> ${loc("FaceMarker.Save")}</button>
        <button type="button" data-action="reset"><i class="fa-solid fa-rotate-left" inert></i> ${loc("FaceMarker.Reset")}</button>
        ${this.guess.manual ? `<button type="button" data-action="automatic"><i class="fa-solid fa-wand-magic-sparkles" inert></i> ${loc("FaceMarker.Automatic")}</button>` : ""}
      </footer>`;
    this.root = root;
    this.stage = root.querySelector(".pat-fm-stage");
    this.canvas = root.querySelector(".pat-fm-canvas");
    this.svg = root.querySelector(".pat-fm-over");
    this.loupe = root.querySelector(".pat-fm-loupe");
    this.#bind(root);
    this.#layout();
    this.#draw();
    return root;
  }

  #bind(root) {
    for ( const hnd of root.querySelectorAll(".pat-fm-handle") ) {
      hnd.addEventListener("pointerdown", event => {
        event.preventDefault();
        this.active = hnd.dataset.key;
        hnd.setPointerCapture(event.pointerId);
        root.focus({ preventScroll: true });
        this.#draw();
      });
      hnd.addEventListener("pointermove", event => {
        if ( !hnd.hasPointerCapture(event.pointerId) ) return;
        this.#moveTo(hnd.dataset.key, this.#toPicture(event));
      });
    }
    this.stage.addEventListener("wheel", event => this.#wheel(event), { passive: false });
    this.stage.addEventListener("pointerdown", event => {          // dragging the background moves a zoomed picture
      if ( event.target.closest(".pat-fm-handle") || (this.zoom <= 1) || this.emotion ) return;
      event.preventDefault();
      this.stage.setPointerCapture(event.pointerId);
      this._panFrom = { x: event.clientX - this.pan.x, y: event.clientY - this.pan.y };
    });
    this.stage.addEventListener("pointermove", event => {
      if ( !this._panFrom ) return;
      this.pan = { x: event.clientX - this._panFrom.x, y: event.clientY - this._panFrom.y };
      this.#layout();
    });
    this.stage.addEventListener("pointerup", () => { this._panFrom = null; });
    this.stage.addEventListener("dblclick", event => {            // a double-click on the background fits the picture again
      if ( event.target.closest(".pat-fm-handle") || this.emotion ) return;
      this.zoom = 1; this.pan = { x: 0, y: 0 };
      this.#layout(); this.#draw();
    });
    root.addEventListener("keydown", event => {
      if ( this.emotion ) return;                                    // a trial is showing: the markers are hidden
      const step = event.shiftKey ? 5 : 1;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if ( event.key === "Tab" ) {                                  // L, R, M in turn (only the markers in use, PAT-46d)
        event.preventDefault();
        const keys = EYES[this.eyes];
        this.active = keys[(keys.indexOf(this.active) + (event.shiftKey ? keys.length - 1 : 1)) % keys.length];
        this.#draw();
        return;
      }
      if ( !d ) return;
      event.preventDefault();
      const p = this.pts[this.active];
      this.#moveTo(this.active, { x: p.x + d[0], y: p.y + d[1] });
    });
    for ( const chip of root.querySelectorAll(".pat-fm-chip:not(.pat-fm-eyes)") ) chip.addEventListener("click", () => this.#setTry(chip.dataset.emotion));
    for ( const chip of root.querySelectorAll(".pat-fm-eyes") ) chip.addEventListener("click", () => this.#setEyes(chip.dataset.eyes));
  }

  /** PAT-46d: which eyes the picture shows. Only those markers show; the trial redraws with the choice. */
  #setEyes(eyes) {
    if ( !EYES[eyes] ) return;
    this.eyes = eyes;
    for ( const c of this.root.querySelectorAll(".pat-fm-eyes") ) c.classList.toggle("on", c.dataset.eyes === eyes);
    if ( !EYES[eyes].includes(this.active) ) this.active = EYES[eyes][0];
    this.#layout();
    this.#draw();
  }

  /**
   * A trial expression switches the view to what the stage will show: the picture at its half-body zoom (the whole picture
   * when it isn't zoomed), without the markers, so the drawing can be judged. None (or Back to editing) returns to the markers.
   */
  #setTry(emotion) {
    this.emotion = emotion;
    for ( const c of this.root.querySelectorAll(".pat-fm-chip:not(.pat-fm-eyes)") ) c.classList.toggle("on", c.dataset.emotion === emotion);
    this.#layout();
    this.#preview();
    this.#draw();
  }

  /** Size and position the picture: whole for editing, or cropped to the half-body zoom for a trial. */
  #layout() {
    const { w, h } = this.guess;
    const trying = !!this.emotion;
    this.root.classList.toggle("previewing", trying);
    if ( !trying ) {                                                // editing: the fitted view, zoomed by the wheel; the window keeps its size
      const k = this.k * this.zoom;
      this.stage.style.width = `${Math.round(w * this.k)}px`;
      this.stage.style.height = `${Math.round(h * this.k)}px`;
      this.#clampPan();
      Object.assign(this.canvas.style, { width: `${w * k}px`, height: `${h * k}px`, left: `${this.pan.x}px`, top: `${this.pan.y}px` });
      return;
    }
    let crop = { x: 0, y: 0, w, h };
    const entry = manualEntry(this.image, this.pts, this.shape, { frame: keptFrame(this.img), eyes: this.eyes });   // the trial shows the frame Save keeps
    if ( entry?.crop ) crop = entry.crop;
    const k = Math.min(BOX.w / crop.w, BOX.h / crop.h, 2);
    this.stage.style.width = `${Math.round(crop.w * k)}px`;
    this.stage.style.height = `${Math.round(crop.h * k)}px`;
    Object.assign(this.canvas.style, { width: `${w * k}px`, height: `${h * k}px`, left: `${-crop.x * k}px`, top: `${-crop.y * k}px` });
  }

  /** Keep the zoomed picture covering the window (no gaps at its edges). */
  #clampPan() {
    const sw = this.guess.w * this.k, sh = this.guess.h * this.k, k = this.zoom;
    this.pan.x = Math.min(0, Math.max(sw - (sw * k), this.pan.x));
    this.pan.y = Math.min(0, Math.max(sh - (sh * k), this.pan.y));
  }

  /** The mouse wheel zooms in and out around the pointer, so the spot under it stays put. */
  #wheel(event) {
    if ( this.emotion ) return;                                     // the trial view isn't zoomed
    event.preventDefault();
    const r = this.stage.getBoundingClientRect();
    const sx = event.clientX - r.left, sy = event.clientY - r.top;  // the pointer in the window, screen px
    const before = this.zoom;
    this.zoom = Math.min(8, Math.max(1, before * (1.0015 ** (-event.deltaY))));
    const ratio = this.zoom / before;
    this.pan.x = sx - ((sx - this.pan.x) * ratio);
    this.pan.y = sy - ((sy - this.pan.y) * ratio);
    this.#layout();
    this.#draw();
  }

  /** A pointer position as a point in the picture's own pixels. */
  #toPicture(event) {
    const r = this.svg.getBoundingClientRect();
    return { x: ((event.clientX - r.left) / r.width) * this.guess.w, y: ((event.clientY - r.top) / r.height) * this.guess.h };
  }

  #moveTo(key, p) {
    const { w, h } = this.guess;
    this.pts[key] = { x: Math.min(w, Math.max(0, p.x)), y: Math.min(h, Math.max(0, p.y)) };
    this.#draw();
  }

  /* ---------------- Drawing ---------------- */

  #draw() {
    const s = 1 / (this.k * this.zoom);                             // keeps the markers the same size on screen
    for ( const hnd of this.root.querySelectorAll(".pat-fm-handle") ) {
      const p = this.pts[hnd.dataset.key];
      hnd.setAttribute("transform", `translate(${p.x.toFixed(1)},${p.y.toFixed(1)}) scale(${s.toFixed(4)})`);
      hnd.classList.toggle("active", hnd.dataset.key === this.active);
      hnd.style.display = EYES[this.eyes].includes(hnd.dataset.key) ? "" : "none";   // PAT-46d: only the markers in use
      if ( hnd.dataset.key !== "mouth" ) hnd.querySelector(".pat-fm-letter").textContent = (this.eyes !== "both") ? "E" : (hnd.dataset.key === "eyeL" ? "L" : "R");   // one eye: E
    }
    this.#loupeDraw();
    clearTimeout(this._previewTimer);
    this._previewTimer = setTimeout(() => this.#preview(), 60);
  }

  #loupeDraw() {
    const ctx = this.loupe.getContext("2d");
    const p = this.pts[this.active], span = LOUPE / ZOOM / (this.k * this.zoom);                  // the patch of picture shown: 4× what you see on screen
    ctx.clearRect(0, 0, LOUPE, LOUPE);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#222";
    ctx.fillRect(0, 0, LOUPE, LOUPE);
    try { ctx.drawImage(this.image, p.x - (span / 2), p.y - (span / 2), span, span, 0, 0, LOUPE, LOUPE); } catch(err) { /* off the edge */ }
    ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(LOUPE / 2, 0); ctx.lineTo(LOUPE / 2, LOUPE); ctx.moveTo(0, LOUPE / 2); ctx.lineTo(LOUPE, LOUPE / 2); ctx.stroke();
  }

  /** The trial expression drawn on the picture the way the stage would draw it (not the animated extras). */
  #preview() {
    const g = this.svg.querySelector(".pat-fm-try");
    if ( !this.emotion ) { g.replaceChildren(); return; }
    const entry = manualEntry(this.image, this.pts, this.shape, { eyes: this.eyes });
    if ( !entry ) { g.replaceChildren(); return; }
    const d = eyeDist(entry);
    this.svg.querySelector(".pat-fm-blur").setAttribute("stdDeviation", (0.045 * d).toFixed(2));
    const parts = expressionParts(entry, this.emotion);
    g.innerHTML = parts.map(part => {
      const r = part.r;
      return `<g transform="translate(${part.x.toFixed(1)},${part.y.toFixed(1)}) rotate(${(part.ang * 180 / Math.PI).toFixed(2)})${part.sx ? ` scale(${part.sx},1)` : ""}">`
        + `<svg x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" viewBox="${-r} ${-r} ${2 * r} ${2 * r}" overflow="visible">${part.svg}</svg></g>`;
    }).join("");
  }

  /* ---------------- Buttons ---------------- */

  async #save() {
    const ok = await saveManualFace(this.img, this.pts, this.eyes);
    if ( !ok ) return void ui.notifications.warn(loc("FaceMarker.TooClose"));
    ui.notifications.info(loc("FaceMarker.Saved"));
    this.close();
  }

  #reset() {
    this.pts = { eyeL: { ...this.guess.eyeL }, eyeR: { ...this.guess.eyeR }, mouth: { ...this.guess.mouth } };
    this.#setEyes(EYES[this.guess.eyes] ? this.guess.eyes : "both");
  }

  async #automatic() {
    await clearManualFace(this.img);
    ui.notifications.info(loc("FaceMarker.BackToAutomatic"));
    this.close();
  }
}

/** Open the face editor for this picture (the GM's Backstage "Mark face…" / "Adjust face…"). */
export const openFaceMarker = img => FaceMarker.open(img);
