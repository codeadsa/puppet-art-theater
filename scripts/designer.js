// The Puppet card designer (docs/puppet-card.md CARD-09): a GM window opened from Game Settings. Pick or manage
// designs (CARD-35 to 38), write the template with a live preview (CARD-10, 16), set the look (CARD-25a, 27, 29) and
// the background with its slice editor (CARD-30 to 32). Also draws the Active design dropdown in Game Settings.
import { MOD } from "./constants.js";
import {
  CardView, NAME_ONLY_ID, activeDesign, allDesigns, builtinDesigns, checkStyle, customDesigns, deleteDesign, exportData,
  fillTemplate, newDesignId, parseImport, saveDesign, uniqueName
} from "./puppet-card.js";
import { autoCrop, guessInsets } from "./slice-guess.js";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const loc = (k, data) => (data ? game.i18n.format(`PAT.Card.Designer.${k}`, data) : game.i18n.localize(`PAT.Card.Designer.${k}`));
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const PREVIEW_W = 440, PREVIEW_H = 330;
/** The guide's reference for templates: layout, pieces, values and rules (the ? button in the title bar). */
export const TEMPLATE_GUIDE_URL = "https://codeadsa.github.io/puppet-art-theater/puppet-card-templates.html";
/** Sizes the preview pretends: a half-body puppet and its spot on a 1080p screen (CARD-25). */
const PREVIEW_PUPPET_W = 307, PREVIEW_SPOT_W = 320;

/** The player characters first (they're the ones that get cards), then every other actor. */
function previewActors() {
  const all = game.actors.contents;
  const pcs = all.filter(a => a.hasPlayerOwner);
  return [...pcs, ...all.filter(a => !a.hasPlayerOwner)];
}

export class PuppetCardDesigner extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MOD}-card-designer`,
    classes: ["pat-backstage", "pat-designer"],
    tag: "div",
    window: { title: "PAT.Card.Designer.Title", icon: "fa-solid fa-id-card", resizable: true },
    position: { width: 1000, height: 820 }
  };

  constructor(options) {
    super(options);
    this.#select(game.settings.get(MOD, "puppetCardActive"));
    this.previewActorId = previewActors()[0]?.id ?? null;
  }

  /** Load a design into the working copy (unsaved edits are dropped: the caller asks first). */
  #select(id) {
    const d = allDesigns().find(x => x.id === id) ?? activeDesign();
    this.draft = foundry.utils.deepClone(d);
    this.draft.pc = checkStyle(this.draft.pc);
    this.dirty = false;
    this.imageInfo = null;                           // the background image's size and pixels, for the slice editor
  }

  /* ---- drawing ---- */

  async _renderHTML() {
    const root = document.createElement("div");
    root.className = "pat-dz";
    root.innerHTML = this.#html();
    return root;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
    this.#helpButton();
    this.#mountPreview(content);
    this.#wire(result);                              // the freshly drawn contents (replaced on every redraw): one set of handlers only
    this.#refreshPreview();
    if ( this.draft.pc.bg.src ) this.#loadImage({ guess: false });
  }

  /** A ? button in the title bar, before the close button: opens the template reference in the browser. */
  #helpButton() {
    const header = this.window?.header;
    if ( !header || header.querySelector(".pat-dz-help") ) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "header-control icon fa-solid fa-circle-question pat-dz-help";
    b.dataset.tooltip = loc("HelpTip");
    b.setAttribute("aria-label", loc("HelpTip"));
    b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); window.open(TEMPLATE_GUIDE_URL, "_blank", "noopener"); });
    const close = header.querySelector('[data-action="close"]');
    if ( close ) header.insertBefore(b, close); else header.append(b);
  }

  _onClose(options) {
    this.pixi?.destroy(true, { children: true });
    this.pixi = null;
    super._onClose?.(options);
  }

  #html() {
    const d = this.draft, pc = d.pc, bg = pc.bg;
    const active = game.settings.get(MOD, "puppetCardActive");
    const opt = x => `<option value="${esc(x.id)}" ${x.id === d.id ? "selected" : ""}>${esc(x.name)}${x.id === active ? ` — ${esc(loc("ActiveTag"))}` : ""}</option>`;
    const mine = customDesigns();
    const actors = previewActors();
    const sel = (name, value, choices) => `<select name="${name}">${Object.entries(choices).map(([k, v]) => `<option value="${k}" ${k === value ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>`;
    const fonts = Object.keys(CONFIG.fontDefinitions ?? {}).sort();
    const cropped = bg.crop?.w > 0;
    return `
      <div class="pat-dz-top">
        <label class="pat-dz-design">${esc(loc("Design"))}
          <select name="design">
            <optgroup label="${esc(loc("BuiltIn"))}">${builtinDesigns().map(opt).join("")}</optgroup>
            ${mine.length ? `<optgroup label="${esc(loc("Yours"))}">${mine.map(opt).join("")}</optgroup>` : ""}
          </select></label>
        <div class="pat-dz-lib">
          <button type="button" data-act="new" data-tooltip="${esc(loc("NewTip"))}"><i class="fa-solid fa-plus"></i> ${esc(loc("New"))}</button>
          <button type="button" data-act="duplicate" data-tooltip="${esc(loc("DuplicateTip"))}"><i class="fa-solid fa-copy"></i> ${esc(loc("Duplicate"))}</button>
          <button type="button" data-act="rename" ${d.builtin ? "disabled" : ""}><i class="fa-solid fa-pen"></i> ${esc(loc("Rename"))}</button>
          <button type="button" data-act="delete" ${d.builtin ? "disabled" : ""}><i class="fa-solid fa-trash"></i> ${esc(loc("Delete"))}</button>
          <button type="button" data-act="export"><i class="fa-solid fa-file-export"></i> ${esc(loc("Export"))}</button>
          <button type="button" data-act="import"><i class="fa-solid fa-file-import"></i> ${esc(loc("Import"))}</button>
        </div>
        ${d.builtin ? `<p class="pat-dz-note"><i class="fa-solid fa-lock"></i> ${esc(loc("BuiltInNote"))}</p>` : ""}
      </div>
      <div class="pat-dz-main">
        <section class="pat-dz-left">
          <h4>${esc(loc("Template"))}</h4>
          <textarea name="template" spellcheck="false" rows="9">${esc(pc.template)}</textarea>
          <p class="pat-dz-error" hidden></p>
          <div class="pat-dz-tplbar">
            <details class="pat-dz-ref"><summary>${esc(loc("RefTitle"))}</summary>${loc("RefBody")}</details>
            <button type="button" data-act="uploadIcon" data-tooltip="${esc(loc("UploadIconTip", { dir: uploadDir() }))}"><i class="fa-solid fa-upload"></i> ${esc(loc("UploadIcon"))}</button>
          </div>
          <h4>${esc(loc("Look"))}</h4>
          <div class="pat-dz-grid">
            <label>${esc(loc("Align"))} ${sel("align", pc.align, { left: loc("AlignLeft"), center: loc("AlignCenter"), right: loc("AlignRight") })}</label>
            <label>${esc(loc("Width"))} ${sel("widthMode", pc.width.mode, { fit: loc("WidthFit"), puppet: loc("WidthPuppet"), fixed: loc("WidthFixed") })}
              <input type="number" name="widthPct" min="20" max="100" step="1" value="${pc.width.pct}" ${pc.width.mode === "fit" ? "disabled" : ""}> %</label>
            <label>${esc(loc("FontSize"))} <input type="number" name="fontSize" min="6" max="72" step="1" value="${pc.fontSize}"> px</label>
            <label>${esc(loc("Font"))} <input type="text" name="font" list="pat-dz-fonts" value="${esc(pc.font)}" placeholder="Signika">
              <datalist id="pat-dz-fonts">${fonts.map(f => `<option value="${esc(f)}">`).join("")}</datalist></label>
            <label>${esc(loc("TextColour"))} <input type="color" name="textColor" value="${esc(pc.textColor)}"></label>
            <label><input type="checkbox" name="shadow" ${pc.shadow ? "checked" : ""}> ${esc(loc("Shadow"))}</label>
            <label>${esc(loc("Padding"))} <input type="number" name="padX" min="0" max="60" value="${pc.padX}"> × <input type="number" name="padY" min="0" max="60" value="${pc.padY}"> px</label>
          </div>
        </section>
        <section class="pat-dz-right">
          <h4>${esc(loc("Preview"))}</h4>
          <label class="pat-dz-actor">${esc(loc("PreviewAs"))}
            <select name="previewActor">${actors.map(a => `<option value="${a.id}" ${a.id === this.previewActorId ? "selected" : ""}>${esc(a.name)}${a.hasPlayerOwner ? "" : ` (${esc(loc("NotPc"))})`}</option>`).join("")}</select></label>
          <div class="pat-dz-canvas"></div>
          <p class="pat-dz-hint">${esc(loc("PreviewHint"))}</p>
        </section>
      </div>
      <section class="pat-dz-bg">
        <h4>${esc(loc("Background"))}</h4>
        <div class="pat-dz-grid">
          <label class="pat-dz-src">${esc(loc("Image"))} <input type="text" name="bgSrc" value="${esc(bg.src)}" placeholder="${esc(loc("ImageNone"))}">
            <button type="button" data-act="upload" class="pat-dz-upload" data-tooltip="${esc(loc("UploadTip", { dir: uploadDir() }))}"><i class="fa-solid fa-upload"></i> ${esc(loc("Upload"))}</button>
            <button type="button" data-act="pick" data-tooltip="${esc(loc("PickTip"))}"><i class="fa-solid fa-file-image"></i></button>
            <button type="button" data-act="clearBg" data-tooltip="${esc(loc("ClearTip"))}" ${bg.src ? "" : "disabled"}><i class="fa-solid fa-xmark"></i></button></label>
          <label>${esc(loc("Fit"))} ${sel("bgFit", bg.fit, { slice: loc("FitSlice"), tile: loc("FitTile") })}</label>
          <label>${esc(loc("FrameSize"))} <input type="number" name="bgFrame" min="4" max="80" step="1" value="${bg.frame}"> px</label>
          <label>${esc(loc("Opacity"))} <input type="range" name="bgOpacity" min="0.1" max="1" step="0.05" value="${bg.opacity}"></label>
        </div>
        <div class="pat-dz-slice" ${bg.src ? "" : "hidden"}>
          <div class="pat-dz-slicebox"><canvas class="pat-dz-img"></canvas>
            <div class="pat-dz-line" data-edge="l"></div><div class="pat-dz-line" data-edge="r"></div>
            <div class="pat-dz-line" data-edge="t"></div><div class="pat-dz-line" data-edge="b"></div></div>
          <div class="pat-dz-slicectl">
            <p class="pat-dz-cropinfo">${cropped ? esc(loc("Cropped", { w: bg.crop.w, h: bg.crop.h })) : ""}</p>
            <button type="button" data-act="undoCrop" ${cropped ? "" : "hidden"}><i class="fa-solid fa-crop-simple"></i> ${esc(loc("UndoCrop"))}</button>
            <label><input type="checkbox" name="symmetric" ${this.symmetric === false ? "" : "checked"}> ${esc(loc("Symmetric"))}</label>
            <button type="button" data-act="reguess"><i class="fa-solid fa-wand-magic-sparkles"></i> ${esc(loc("Reguess"))}</button>
            <p class="pat-dz-insets"></p>
            <p class="pat-dz-tilehint" hidden>${esc(loc("TryTile"))}</p>
          </div>
        </div>
      </section>
      <footer class="pat-dz-foot">
        <button type="button" data-act="save"><i class="fa-solid fa-floppy-disk"></i> ${esc(d.builtin ? loc("SaveAsNew") : loc("Save"))}</button>
        <button type="button" data-act="saveActive"><i class="fa-solid fa-star"></i> ${esc(loc("SaveActive"))}</button>
        <button type="button" data-act="cancel"><i class="fa-solid fa-xmark"></i> ${esc(loc("Cancel"))}</button>
      </footer>`;
  }

  /* ---- the preview (CARD-16, CARD-32): drawn with the stage's own card code ---- */

  #mountPreview(content) {
    const host = content.querySelector(".pat-dz-canvas");
    if ( !host ) return;
    if ( !this.pixi ) {
      this.pixi = new PIXI.Application({ width: PREVIEW_W, height: PREVIEW_H, backgroundAlpha: 0, antialias: true,
        resolution: window.devicePixelRatio || 1, autoDensity: true });
      this.floor = new PIXI.Graphics();
      this.cards = [new CardView(), new CardView(), new CardView()];
      this.pixi.stage.addChild(this.floor, ...this.cards.map(c => c.root));
    }
    host.replaceChildren(this.pixi.view);
  }

  #previewTimer = null;
  #schedulePreview() { clearTimeout(this.#previewTimer); this.#previewTimer = setTimeout(() => this.#refreshPreview(), 120); }

  #refreshPreview() {
    if ( !this.pixi || !this.element ) return;
    const pc = this.draft.pc;
    const actor = game.actors.get(this.previewActorId) ?? null;
    const label = actor ? (actor.prototypeToken?.name || actor.name) : "Borin";
    const res = fillTemplate(pc.template, { actor, token: null, label });
    const err = this.element.querySelector(".pat-dz-error");
    if ( err ) { err.hidden = !res.error; err.textContent = res.error ? loc("TemplateError", { error: res.error }) : ""; }
    this.templateError = res.error ?? null;
    const opts = { s: 1, puppetW: PREVIEW_PUPPET_W, spotW: PREVIEW_SPOT_W, resolution: window.devicePixelRatio || 1 };
    const name = t => ({ align: null, size: 1, gap: false, parts: [[{ t: "text", s: t }]] });
    // The character's card, then the slice editor's one-line and four-line sample cards (CARD-32).
    const sample4 = [name(label), { align: null, size: 1, gap: false, parts: [[{ t: "text", s: "AC 19" }], [{ t: "text", s: "HP 24/31 (+5)" }], [{ t: "text", s: "25 ft" }]] },
      { align: null, size: 1, gap: false, parts: [[{ t: "bar", value: 24, max: 31, temp: 5, style: "green-red" }]] }, name("Level 3")];
    const sets = [res.error ? [] : res.lines, [name(label)], sample4];
    let y = 14;
    this.floor.clear().beginFill(0x000000, 0.75).drawRect(0, 0, PREVIEW_W, PREVIEW_H).endFill();
    this.cards.forEach((c, i) => {
      c.draw(pc, sets[i], opts);
      c.root.position.set(PREVIEW_W / 2, y);
      c.root.visible = (i === 0) || !!pc.bg.src;
      if ( c.root.visible ) y += c.height + 18;
    });
  }

  /* ---- events ---- */

  /**
   * Event handlers on the freshly drawn contents. (Not on the window's content area, which outlives redraws: handlers
   * added there piled up with every redraw, so one click ran an action several times, e.g. several Delete popups.)
   */
  #wire(content) {
    content.addEventListener("input", ev => this.#onInput(ev));
    content.addEventListener("change", ev => { if ( ["design", "previewActor", "bgSrc", "symmetric"].includes(ev.target.name) ) this.#onChange(ev); });
    content.addEventListener("click", ev => {
      const b = ev.target.closest("[data-act]");
      if ( b && !b.disabled ) this.#onAction(b.dataset.act);
    });
    this.#wireSlice(content);
  }

  #onInput(ev) {
    const t = ev.target, pc = this.draft.pc, v = t.type === "checkbox" ? t.checked : t.value;
    switch ( t.name ) {
      case "template": pc.template = v; break;
      case "align": pc.align = v; break;
      case "widthMode": pc.width.mode = v; this.element.querySelector("[name=widthPct]").disabled = v === "fit"; break;
      case "widthPct": pc.width.pct = Number(v) || 90; break;
      case "fontSize": pc.fontSize = Number(v) || 13; break;
      case "font": pc.font = v.trim(); break;
      case "textColor": pc.textColor = v; break;
      case "shadow": pc.shadow = !!v; break;
      case "padX": pc.padX = Number(v) || 0; break;
      case "padY": pc.padY = Number(v) || 0; break;
      case "bgFit": pc.bg.fit = v; break;
      case "bgFrame": pc.bg.frame = Number(v) || 20; break;
      case "bgOpacity": pc.bg.opacity = Number(v) || 1; break;
      default: return;
    }
    this.dirty = true;
    this.#schedulePreview();
  }

  async #onChange(ev) {
    const t = ev.target;
    if ( t.name === "design" ) {
      if ( this.dirty && !(await this.#confirmDrop()) ) { t.value = this.draft.id; return; }
      this.#select(t.value); this.render(); return;
    }
    if ( t.name === "previewActor" ) { this.previewActorId = t.value; this.#refreshPreview(); return; }
    if ( t.name === "bgSrc" ) { this.#setImage(t.value.trim()); return; }
    if ( t.name === "symmetric" ) { this.symmetric = t.checked; return; }
  }

  #confirmDrop() {
    return DialogV2.confirm({ window: { title: loc("DropTitle") }, content: `<p>${esc(loc("DropBody", { name: this.draft.name }))}</p>`, rejectClose: false });
  }

  async #onAction(act) {
    try {
      switch ( act ) {
        case "new": return await this.#library(async () => {
          const base = builtinDesigns().find(d => d.id === NAME_ONLY_ID);
          return saveDesign({ id: newDesignId(), name: uniqueName(loc("NewName")), pc: checkStyle(base.pc) });
        });
        case "duplicate": return await this.#library(() => saveDesign({ id: newDesignId(), name: uniqueName(loc("CopyName", { name: this.draft.name })), pc: this.draft.pc }));
        case "rename": {
          const name = await this.#askName(loc("RenameTitle"), this.draft.name);
          if ( !name ) return;
          this.draft.name = name;
          const saved = await saveDesign(this.draft);
          this.draft.name = saved.name; this.dirty = false; return this.render();
        }
        case "delete": {
          if ( this.draft.id === game.settings.get(MOD, "puppetCardActive") ) return ui.notifications.warn(loc("DeleteActive"));
          const ok = await DialogV2.confirm({ window: { title: loc("DeleteTitle") }, content: `<p>${esc(loc("DeleteBody", { name: this.draft.name }))}</p>`, rejectClose: false });
          if ( !ok ) return;
          await deleteDesign(this.draft.id);
          this.#select(game.settings.get(MOD, "puppetCardActive")); return this.render();
        }
        case "export": {
          const file = `${this.draft.name.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "") || "card-design"}.json`;
          return foundry.utils.saveDataToFile(JSON.stringify(exportData(this.draft), null, 2), "application/json", file);
        }
        case "import": return this.#import();
        case "upload": {
          const input = document.createElement("input");
          input.type = "file"; input.accept = "image/*";
          input.addEventListener("change", async () => {
            const file = input.files?.[0];
            if ( !file ) return;
            try {
              const path = await uploadCardImage(file);
              ui.notifications.info(loc("Uploaded", { path }));
              await this.#setImage(path);
            } catch(err) { ui.notifications.error(String(err?.message ?? err)); }
          }, { once: true });
          return input.click();
        }
        case "uploadIcon": {                             // CARD-13b: an image for a counter's icon: uploaded, then img=path at the cursor
          const input = document.createElement("input");
          input.type = "file"; input.accept = ".jpg,.jpeg,.png,.svg,image/jpeg,image/png,image/svg+xml";
          input.addEventListener("change", async () => {
            const file = input.files?.[0];
            if ( !file ) return;
            try {
              const path = await uploadCardImage(file, { types: ICON_TYPES });
              const ta = this.element.querySelector("textarea[name=template]");
              const at = ta.selectionStart ?? ta.value.length, text = `img=${path}`;
              ta.value = ta.value.slice(0, at) + text + ta.value.slice(ta.selectionEnd ?? at);
              ta.dispatchEvent(new Event("input", { bubbles: true }));
              ta.focus(); ta.setSelectionRange(at + text.length, at + text.length);
              ui.notifications.info(loc("IconInserted", { text }));
            } catch(err) { ui.notifications.error(String(err?.message ?? err)); }
          }, { once: true });
          return input.click();
        }
        case "pick": {
          const FP = foundry.applications.apps?.FilePicker?.implementation ?? FilePicker;
          return new FP({ type: "image", current: this.draft.pc.bg.src || "", callback: path => this.#setImage(path) }).render(true);
        }
        case "clearBg": return this.#setImage("");
        case "undoCrop": this.draft.pc.bg.crop = { x: 0, y: 0, w: 0, h: 0 }; this.dirty = true; return this.#loadImage({ guess: true, crop: false, rerender: true });
        case "reguess": return this.#loadImage({ guess: true, crop: false });
        case "save": return this.#save({ makeActive: false });
        case "saveActive": return this.#save({ makeActive: true });
        case "cancel": return this.close();
      }
    } catch(err) {
      console.error(`${MOD} |`, err);
      ui.notifications.error(String(err?.message ?? err));
    }
  }

  /** New / Duplicate / Import: save first (after asking about unsaved edits), then show the new design. */
  async #library(make) {
    if ( this.dirty && !(await this.#confirmDrop()) ) return;
    const d = await make();
    this.#select(d.id);
    this.render();
  }

  async #askName(title, value) {
    const name = await DialogV2.prompt({ window: { title }, rejectClose: false,
      content: `<label class="pat-dlg">${esc(loc("NamePrompt"))}<input type="text" name="name" maxlength="60" value="${esc(value)}" autofocus></label>`,
      ok: { callback: (event, button) => button.form.elements.name.value.trim() } });
    return name || null;
  }

  async #save({ makeActive }) {
    if ( this.templateError ) return ui.notifications.warn(loc("SaveRefused"));   // CARD-16: a broken template is never saved
    let d = this.draft;
    if ( d.builtin ) {                                   // CARD-36: a built-in is never changed; save a copy instead
      const name = await this.#askName(loc("SaveAsNewTitle"), uniqueName(loc("CopyName", { name: d.name })));
      if ( !name ) return;
      d = { id: newDesignId(), name, pc: d.pc };
    }
    const saved = await saveDesign(d);
    if ( makeActive ) await game.settings.set(MOD, "puppetCardActive", saved.id);
    ui.notifications.info(loc(makeActive ? "SavedActive" : "Saved", { name: saved.name }));
    if ( makeActive ) return this.close();             // done: the cards now use it
    this.#select(saved.id);
    this.render();
  }

  #import() {
    const input = document.createElement("input");
    input.type = "file"; input.accept = ".json,application/json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if ( !file ) return;
      try {
        const d = parseImport(await file.text());
        await this.#library(async () => {
          const saved = await saveDesign(d);
          // CARD-38: the image and the font don't travel with the file: say so when they're missing here.
          if ( saved.pc.bg.src && !(await foundry.canvas.loadTexture(saved.pc.bg.src).catch(() => null)) ) ui.notifications.warn(loc("ImportNoImage", { src: saved.pc.bg.src }));
          if ( saved.pc.font && !(saved.pc.font in (CONFIG.fontDefinitions ?? {})) ) ui.notifications.warn(loc("ImportNoFont", { font: saved.pc.font }));
          ui.notifications.info(loc("Imported", { name: saved.name }));
          return saved;
        });
      } catch(err) { ui.notifications.error(String(err?.message ?? err)); }
    }, { once: true });
    input.click();
  }

  /* ---- background image and the slice editor (CARD-30 to 32) ---- */

  #setImage(path) {
    const bg = this.draft.pc.bg;
    bg.src = path ?? "";
    bg.crop = { x: 0, y: 0, w: 0, h: 0 };
    bg.insets = { l: 0, t: 0, r: 0, b: 0 };
    this.dirty = true;
    this.imageInfo = null;
    if ( !bg.src ) return this.render();
    return this.#loadImage({ guess: true, crop: true, rerender: true });
  }

  /** Load the picked image; optionally auto-crop it and guess the insets (CARD-31). Then draw the slice editor. */
  async #loadImage({ guess = false, crop = false, rerender = false } = {}) {
    const bg = this.draft.pc.bg;
    try {
      if ( !this.imageInfo || (this.imageInfo.src !== bg.src) ) {
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(loc("ImageMissing", { src: bg.src }))); i.src = bg.src; });
        this.imageInfo = { src: bg.src, img, w: img.naturalWidth, h: img.naturalHeight };
      }
      if ( crop ) {
        const { px, w, h, k } = this.#pixels(null);
        const c = autoCrop(px, w, h);
        bg.crop = c ? { x: Math.round(c.x / k), y: Math.round(c.y / k), w: Math.round(c.w / k), h: Math.round(c.h / k) } : { x: 0, y: 0, w: 0, h: 0 };
      }
      if ( guess ) {
        const { px, w, h, k } = this.#pixels(bg.crop?.w ? bg.crop : null);
        const g = guessInsets(px, w, h, { symmetric: this.symmetric !== false });
        bg.insets = { l: Math.round(g.l / k), t: Math.round(g.t / k), r: Math.round(g.r / k), b: Math.round(g.b / k) };
        this.steady = g.steady;
        this.dirty = true;
        if ( !g.steady ) ui.notifications.info(loc("TryTile"));
      }
    } catch(err) {
      ui.notifications.warn(String(err?.message ?? err));
      return;
    }
    if ( rerender ) return this.render();
    this.#drawSlice();
    this.#refreshPreview();
  }

  /** The image's pixels (cropped, scaled down to at most 1024 px wide for speed): { px, w, h, k: scale }. */
  #pixels(crop) {
    const { img } = this.imageInfo;
    const sx = crop?.w ? crop.x : 0, sy = crop?.w ? crop.y : 0, sw = crop?.w ? crop.w : img.naturalWidth, sh = crop?.w ? crop.h : img.naturalHeight;
    const k = Math.min(1, 1024 / sw);
    const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return { px: ctx.getImageData(0, 0, w, h).data, w, h, k };
  }

  /** Draw the (cropped) image and its four slice lines. */
  #drawSlice() {
    const root = this.element;
    const box = root?.querySelector(".pat-dz-slice");
    if ( !box || !this.imageInfo ) return;
    const bg = this.draft.pc.bg, { img } = this.imageInfo;
    box.hidden = false;
    const c = bg.crop?.w ? bg.crop : { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    const maxW = 420, maxH = 200, k = Math.min(maxW / c.w, maxH / c.h);
    const cv = box.querySelector(".pat-dz-img");
    cv.width = Math.round(c.w * k); cv.height = Math.round(c.h * k);
    cv.getContext("2d").drawImage(img, c.x, c.y, c.w, c.h, 0, 0, cv.width, cv.height);
    this.sliceK = k; this.sliceSize = { w: c.w, h: c.h };
    const ins = bg.insets;
    const place = (edge, px) => { const el = box.querySelector(`.pat-dz-line[data-edge=${edge}]`); if ( el ) el.style[(edge === "l" || edge === "r") ? "left" : "top"] = `${px}px`; };
    place("l", ins.l * k); place("r", (c.w - ins.r) * k); place("t", ins.t * k); place("b", (c.h - ins.b) * k);
    box.querySelector(".pat-dz-slicebox").style.cssText = `width:${cv.width}px;height:${cv.height}px`;
    const info = box.querySelector(".pat-dz-insets");
    if ( info ) info.textContent = loc("InsetsInfo", ins);
    const hint = box.querySelector(".pat-dz-tilehint");
    if ( hint ) hint.hidden = this.steady !== false;
    const cropInfo = box.querySelector(".pat-dz-cropinfo"), undo = box.querySelector("[data-act=undoCrop]");
    if ( cropInfo ) cropInfo.textContent = bg.crop?.w ? loc("Cropped", { w: bg.crop.w, h: bg.crop.h }) : "";
    if ( undo ) undo.hidden = !bg.crop?.w;
  }

  /** Drag a slice line; with Symmetric on, its opposite moves with it (CARD-32). */
  #wireSlice(content) {
    content.querySelectorAll(".pat-dz-line").forEach(line => {
      line.addEventListener("pointerdown", ev => {
        ev.preventDefault();
        line.setPointerCapture(ev.pointerId);
        const edge = line.dataset.edge, boxEl = line.parentElement;
        const move = e => {
          if ( !this.sliceK ) return;
          const r = boxEl.getBoundingClientRect(), { w, h } = this.sliceSize, ins = this.draft.pc.bg.insets;
          const x = (e.clientX - r.left) / this.sliceK, y = (e.clientY - r.top) / this.sliceK;
          const clampX = v => Math.round(Math.max(1, Math.min((w / 2) - 1, v))), clampY = v => Math.round(Math.max(1, Math.min((h / 2) - 1, v)));
          if ( edge === "l" ) ins.l = clampX(x); if ( edge === "r" ) ins.r = clampX(w - x);
          if ( edge === "t" ) ins.t = clampY(y); if ( edge === "b" ) ins.b = clampY(h - y);
          if ( this.symmetric !== false ) { if ( edge === "l" ) ins.r = ins.l; if ( edge === "r" ) ins.l = ins.r; if ( edge === "t" ) ins.b = ins.t; if ( edge === "b" ) ins.t = ins.b; }
          this.dirty = true;
          this.#drawSlice();
          this.#schedulePreview();
        };
        const up = () => { line.removeEventListener("pointermove", move); line.removeEventListener("pointerup", up); };
        line.addEventListener("pointermove", move);
        line.addEventListener("pointerup", up);
      });
    });
  }
}

/* -------------------------------------------- */
/*  Upload (CARD-30)                             */
/* -------------------------------------------- */

/** Where Upload puts background images: inside the world, so they travel with its backups and exports. */
export const uploadDir = () => `worlds/${game.world.id}/puppet-cards`;

/** CARD-13b: counter icons can be JPG, PNG or SVG. */
export const ICON_TYPES = ["image/jpeg", "image/png", "image/svg+xml"];

/** Upload an image file from the computer into the world's puppet-cards folder (made the first time); returns its path. */
export async function uploadCardImage(file, { types = null } = {}) {
  if ( !file?.type?.startsWith("image/") ) throw new Error(loc("UploadNotImage"));
  if ( types && !types.includes(file.type) ) throw new Error(loc("UploadIconType"));
  const FP = foundry.applications.apps?.FilePicker?.implementation ?? FilePicker;
  const dir = uploadDir();
  try { await FP.browse("data", dir); } catch(err) { await FP.createDirectory("data", dir); }
  const res = await FP.upload("data", dir, file, {}, { notify: false });
  if ( !res?.path ) throw new Error(loc("UploadFailed"));
  return res.path;
}

/* -------------------------------------------- */
/*  Game Settings: the Active design dropdown    */
/* -------------------------------------------- */

/**
 * CARD-37: draw the Active design setting as a dropdown of every design (built-ins and the Stage Manager's own), each
 * time Game Settings opens, and put the designer's button right under it (CARD-08).
 */
export function registerDesignerSettingsUI() {
  Hooks.on("renderSettingsConfig", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const input = root?.querySelector(`[name="${MOD}.puppetCardActive"]`);
    if ( !input ) return;
    if ( input.tagName !== "SELECT" ) {
      const sel = document.createElement("select");
      sel.name = input.name;
      for ( const a of input.attributes ) if ( !["type", "value", "name"].includes(a.name) ) sel.setAttribute(a.name, a.value);
      input.replaceWith(sel);
    }
    const sel = root.querySelector(`[name="${MOD}.puppetCardActive"]`);
    const current = game.settings.get(MOD, "puppetCardActive");
    const all = allDesigns();
    const known = all.some(d => d.id === current) ? current : NAME_ONLY_ID;
    const group = (label, list) => (list.length ? `<optgroup label="${esc(label)}">${list.map(d => `<option value="${esc(d.id)}" ${d.id === known ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</optgroup>` : "");
    sel.innerHTML = group(loc("BuiltIn"), all.filter(d => d.builtin)) + group(loc("Yours"), all.filter(d => !d.builtin));
    const btnRow = root.querySelector(`[data-key="${MOD}.puppetCardDesigner"]`)?.closest(".form-group");
    const activeRow = sel.closest(".form-group");
    if ( btnRow && activeRow && (activeRow.nextElementSibling !== btnRow) ) activeRow.insertAdjacentElement("afterend", btnRow);
  });
}
