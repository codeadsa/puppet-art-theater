// Backstage: the GM's control window (PAT-70, 71): spots, thumbnails with the corner icons
// (eye, remove, spotlight, talk), selection, drag to arrange, hover-to-talk, the right panel,
// the backdrop row along the top (PAT-71b to 71k) and the bottom panel.
import { MOD, PUPPET_DURATIONS, SPOT_QUEUE } from "./constants.js";
import { STAGE_HOOK, displayName, getState, hiddenScope, isHiddenPuppet } from "./state.js";
import { setEmotionTimed, warnEmotionsOff, pauseStage, discardChanges, clearAll, clearEmotions, clearPuppets, clearSpotlights, togglePuppetsHidden, hideStage, movePuppet, removePuppet, setPuppet, showStage, quickShowTalk, toggleEmotion, toggleEye, toggleSpotlight,
  BACKDROP_FLASH_HOOK, BACKDROP_FX, MAX_BACKDROPS, backdropFx, setBackdropFx, fxDegrees, fxDefaultDegree, fxDegreeAlwaysShown, backdropFxOff, clearBackdropFx, toggleBackdropFx, toggleBackdropFxOff, backdropRow, clearBackdrops, hideBackdrop, moveBackdrop, removeBackdrop, setActiveBackdrop,
  backdropAmbient, backdropAmbientOff, setBackdropAmbient, setBackdropAmbientVolume, toggleBackdropAmbientOff, backdropFxSoundOff, toggleBackdropFxSound, backdropEntrance, toggleBackdropEntrance,
  backdropEntranceSound, setBackdropEntranceSound, setBackdropEntranceSoundVolume, toggleBackdropEntranceSound } from "./stage.js";
import { hasFilterSound } from "./filter-sounds.js";   // PAT-93: filters with their own sound (Thunderstorm)
import { MUTES_HOOK, SPEAKER_HOOK, currentSpeaker, heldSpeaker, hoverSpeaker, isSpeaking, playerMutes, setHover, setPlayerMute, toggleHeld } from "./speaking.js";
import { isPreviewOn, previewZoom, setPreview, triggerBackdropAction } from "./stage-renderer.js";
import { STATURE_KEYS, ZOOM, automaticStature, chosenStature, pictureZoom, setPictureFraming, setStature } from "./framing.js";
import { emotionName, emotionsData, getEmotion } from "./emotions.js";
import { emotionMenuHTML } from "./emotion-menu.js";
import { FACE_HOOK, facesOn, getFace, getHead, isChecked } from "./face-data.js";
import { openFaceMarker } from "./face-marker.js";
import { requestFromControls } from "./stage-requests.js";   // PAT-65j: the players' side of the token controls' theatre masks
import { BACKDROP_ACTIONS, FX_BUILT } from "./backdrop-fx.js";
import { PANELS, choiceLabel, choiceValue, isPanelFx, parseChoice } from "./fx-panels.js";
import { isVideoPath, openAddBackdrop } from "./add-backdrop.js";
import { openAddPuppet, worldActorFor } from "./add-puppet.js";
import { LINEUP_DRAG_TYPE } from "./actor-lineup.js";
import { sourceFromActor, sourceFromToken } from "./entry-points.js";
import { addPuppet, backdropName } from "./stage.js";
import { onEscape } from "./escape-first.js";
import { playEmotionOnce } from "./emotion-once.js";
import { closeSearch, openSearch, searchBoxHTML, searchInUse } from "./menu-search.js";
import { backToLive, currentStage, goBack, goNext, hasRehearsal, liveStage, newStage, nextStage, prevStage, revertCurrent, saveCurrent } from "./stages.js";
import { copyBackdropLink, copyStageLink, openStageManager, promptCopy, promptRename } from "./stage-manager.js";

/** PAT-65l: dragging a backdrop thumbnail carries this too, so the spots can tell it from a dragged actor. */
const BACKDROP_DRAG_TYPE = "application/x-pat-backdrop";
/** PAT-65l: the actor kinds that aren't creatures (in any system); every other actor can be dropped on a spot. */
const NOT_CREATURES = ["loot", "vehicle", "party", "hazard", "army", "group"];
const isCreatureType = type => !!type && !NOT_CREATURES.includes(type);

const { ApplicationV2 } = foundry.applications.api;
const loc = (key, data) => data ? game.i18n.format(`PAT.${key}`, data) : game.i18n.localize(`PAT.${key}`);
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

const TRANSITIONS = [...Object.keys(PUPPET_DURATIONS), "cut", "random"];
const SPEEDS = ["verySlow", "slow", "normal", "fast"];
const BD_TRANSITIONS = ["crossfade", "fadeBlack", "slideLeft", "slideRight", "slideUp", "slideDown", "cut", "random"];

/** A picture's file name, for tooltips. */
const fileName = path => { try { return decodeURIComponent(String(path).split("/").pop().split("?")[0]); } catch(err) { return String(path); } };

// PAT-70: Backstage is never narrower than this (unless the screen itself is), so the bottom panel always fits on one
// row. The widest case is Frozen with long stage names: Go live, Sneak Peek, Return to frozen, Back and Next (three of
// them naming a stage), Hide, Remove and the settings need about 1,315 px of panel (with "Dark outline" in Cut-out edge);
// 1330 leaves some room to spare.
export const BACKSTAGE_MIN_WIDTH = 1330;

export class Backstage extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MOD}-backstage`,
    classes: ["pat-backstage"],
    tag: "div",
    window: { title: "PAT.Backstage.Title", icon: "fa-solid fa-masks-theater", resizable: true },
    position: { width: BACKSTAGE_MIN_WIDTH, height: 710 },   // six spot columns of four (PAT-23, 32); the bottom panel on one row
    actions: {
      // Preview turns itself off on Show stage, after the stage is live, so the previewed puppets enter with animations (PAT-75a).
      showStage: async () => { await showStage(); setPreview(false); },
      togglePreview: function() { setPreview(!isPreviewOn()); this.render(); },
      hideStage: () => hideStage(),
      pauseStage: () => pauseStage(),                       // PAT-35e
      discardChanges: async function() { await backToLive(); setPreview(false); },   // PAT-35f, STG-16a: Return to frozen
      nextStage: () => goNext(),                            // STG-07b
      prevStage: () => goBack(),                            // STG-07c
      stageSave: () => saveCurrent(),                       // STG-07: the title bar's icons
      stageNew: () => newStage(),                           // the same as the Stage Manager's New stage
      stageRevert: () => revertCurrent(),
      stageCopy: () => promptCopy(),
      stageList: () => openStageManager(),
      stageLink: () => { const st = currentStage(); if ( st ) copyStageLink(st.id); },   // STG-29: this stage's link, copied at once
      stageRename: () => { const st = currentStage(); if ( st ) promptRename(st.id); },
      addBackdropTile: () => openAddBackdrop(),            // PAT-71l
      addPuppetTile: (event, target) => openAddPuppet(Number(target.dataset.spot)),   // PAT-34h
      togglePuppetsHidden: (event, target) => togglePuppetsHidden(target?.dataset.scope ?? !hiddenScope(getState())),   // PAT-35g: NPCs, all, or "" = show
      clearBackdrops: () => clearBackdrops(),
      clearPuppets: (event, target) => clearPuppets({ scope: target?.dataset.scope ?? "all" }),          // PAT-35j: NPCs or all
      clearSpotlights: (event, target) => clearSpotlights({ scope: target?.dataset.scope ?? "all" }),
      clearEmotions: (event, target) => clearEmotions({ scope: target?.dataset.scope ?? "all" }),
      clearAll: () => clearAll(),
      markFace: function() { return openFaceMarker(getState().puppets[this.selected]?.img); },  // PAT-46c: place the eyes and mouth by hand
      resetZoom: function() { return setPictureFraming(getState().puppets[this.selected]?.img, { zoom: null }); }   // PAT-48a
    }
  };

  /** The selected puppet's id (Backstage only; not saved). */
  selected = null;

  constructor(options = {}) {
    // PAT-70: Foundry remembers Backstage's size and position (kept per GM, on this browser).
    const saved = { ...(game.settings.get(MOD, "backstagePosition") ?? {}) };
    if ( saved.width && (saved.width < BACKSTAGE_MIN_WIDTH) ) saved.width = BACKSTAGE_MIN_WIDTH;   // saved when Backstage was narrower: widen once
    super(foundry.utils.mergeObject(options, { position: saved }, { inplace: false }));
  }

  async _prepareContext() {
    return { state: getState(), choices: game.settings.get(MOD, "backstageChoices") };
  }

  async _renderHTML(context) {
    const { state, choices } = context;
    if ( this.selected && !state.puppets[this.selected] ) this.selected = null;
    const showing = state.stage === "showing";

    const spots = state.spots.map((ids, s) => `
      <section class="pat-spot" data-spot="${s}">
        <h3><span>${loc("Backstage.Spot", { n: s + 1 })}</span><span>${ids.length}/${SPOT_QUEUE}</span></h3>
        <div class="pat-queue">${ids.map(id => this.#thumb(state.puppets[id])).join("")}${ids.length < SPOT_QUEUE ? `<button type="button" class="pat-spot-add" data-action="addPuppetTile" data-spot="${s}"
          data-tooltip="${esc(loc("AddPuppet.Tile", { n: s + 1 }))}" aria-label="${esc(loc("AddPuppet.Tile", { n: s + 1 }))}"><i class="fa-solid fa-plus" inert></i></button>` : ""}</div>
      </section>`).join("");

    const side = this.#sideHTML(state);

    const option = (value, label, current) => `<option value="${value}" ${value === current ? "selected" : ""}>${esc(label)}</option>`;

    const row = backdropRow(state);
    const bdThumbs = row.map(b => {
      const tip = esc(b.pinned ? loc("Backdrop.DefaultTip", { name: fileName(b.img) }) : (backdropName(b.id, state) ?? fileName(b.img)));   // PAT-71m: its name (unique in the stage)
      const linkTip = esc(loc("Backdrop.LinkTip"));
      return `<div class="pat-bdthumb ${state.activeBackdrop === b.id ? "active" : ""} ${b.pinned ? "pinned" : ""}" data-bd="${b.id}"
          draggable="${b.pinned ? "false" : "true"}" data-tooltip="${tip}">
          ${isVideoPath(b.img) ? `<video src="${esc(b.img)}" muted preload="metadata" draggable="false"></video>` : `<img src="${esc(b.img)}" alt="" draggable="false">`}
          ${Object.keys(backdropFx(state, b.id)).length ? (() => {
            const off = backdropFxOff(state, b.id);
            const tip = esc(loc(off ? "Fx.ShowTip" : "Fx.HideTip"));
            return `<button type="button" class="pat-ico pat-bd-sparkle ${off ? "off" : ""}" data-tooltip="${tip}" aria-label="${tip}" aria-pressed="${!off}">${filtersIcon(`bd-${b.id}`)}</button>`;
          })() : ""}
          ${(() => {                                                  // PAT-96: it has an entrance: a clapperboard beside the Filters icon (shows only)
            const e = backdropEntrance(state, b.id), keys = Object.keys(e).filter(k => BACKDROP_ACTIONS.includes(k)), snd = backdropEntranceSound(state, b.id);
            if ( !keys.length && !snd ) return "";   // PAT-96a: its entrance sound counts too (listed first)
            const names = [...(snd ? [loc("Fx.CueSound", { name: snd.name })] : []), ...keys.sort((x, y) => loc(`Fx.${x}`).localeCompare(loc(`Fx.${y}`), game.i18n.lang)).map(k => entranceName(k, e[k]))];
            const tip = esc(loc("Fx.CueMark", { list: names.join(", ") }));
            return `<span class="pat-ico pat-bd-cue" data-tooltip="${tip}" aria-label="${tip}">${clapperIcon()}</span>`;
          })()}
          <button type="button" class="pat-ico pat-bd-link" data-tooltip="${linkTip}" aria-label="${linkTip}"><i class="fa-solid fa-link" inert></i></button>
          ${backdropAmbient(state, b.id) ? (() => {                 // PAT-90: its ambience, silenced or playing (bottom left)
            const off = backdropAmbientOff(state, b.id), name = backdropAmbient(state, b.id).name;
            const tip = esc(loc(off ? "Ambience.PlayTip" : "Ambience.SilenceTip", { name }));
            return `<button type="button" class="pat-ico pat-bd-ambient ${off ? "off" : ""}" data-tooltip="${tip}" aria-label="${tip}" aria-pressed="${!off}"><i class="fa-solid ${off ? "fa-volume-xmark" : "fa-volume-high"}" inert></i></button>`;
          })() : ""}
          ${b.pinned ? `<i class="fa-solid fa-thumbtack pat-bd-pin" inert></i>`
            : `<button type="button" class="pat-ico pat-remove pat-bd-remove" data-tooltip="${esc(loc("Backdrop.RemoveTip"))}" aria-label="${esc(loc("Backdrop.RemoveTip"))}"><i class="fa-solid fa-xmark" inert></i></button>`}
        </div>`;
    });
    // PAT-71l: the narrow Add backdrop tile, right after the pinned default (first when there's none); greyed out when full.
    const full = row.length >= MAX_BACKDROPS;
    const addTip = esc(full ? loc("AddBackdrop.TileFull", { n: MAX_BACKDROPS }) : loc("AddBackdrop.Tile"));
    bdThumbs.splice(row[0]?.pinned ? 1 : 0, 0, `<button type="button" class="pat-bd-addtile" data-action="addBackdropTile" ${full ? "disabled" : ""}
      data-tooltip="${addTip}" aria-label="${addTip}"><i class="fa-solid fa-plus" inert></i></button>`);

    const html = `
      <section class="pat-bd">
        <div class="pat-bd-row">${bdThumbs.join("")}${row.length ? "" : `<p class="pat-hint pat-bd-empty">${loc("Backdrop.EmptyHint")}</p>`}</div>
        <div class="pat-bd-side">
        <div class="pat-bd-controls">
          <select name="bdTransition" data-tooltip="${esc(loc("Backstage.BdTransition"))}" aria-label="${esc(loc("Backstage.BdTransition"))}">${BD_TRANSITIONS.map(t => option(t, loc(`BdTransition.${t}`), choices.bdTransition ?? "crossfade")).join("")}</select>
          <select name="bdSpeed" data-tooltip="${esc(loc("Backstage.BdSpeed"))}" aria-label="${esc(loc("Backstage.BdSpeed"))}">${SPEEDS.map(v => option(v, loc(`Speed.${v}`), choices.bdSpeed ?? "normal")).join("")}</select>
        </div>
        ${this.#fxMenu(state)}
        </div>
      </section>
      <div class="pat-body">
        <div class="pat-spots ${hiddenScope(state) === "all" ? "puppets-hidden" : ""} ${Object.keys(state.puppets).length ? "" : "pat-spots-empty"}" ${hiddenScope(state) === "all" ? `data-hidden-text="${esc(loc("Backstage.PuppetsHidden"))}"` : ""} data-empty-hint="${esc(loc("AddPuppet.EmptyHint"))}">${spots}</div>
        <aside class="pat-side">${side}</aside>
      </div>
      <footer class="pat-bottom">
        ${(!showing || state.paused) ? `<button type="button" class="pat-primary" data-action="showStage" ${state.paused ? `data-tooltip="${esc(loc("Backstage.ResumeTip"))}"` : ""}><span class="pat-btn-label"><i class="fa-solid fa-play" inert></i> ${loc("Backstage.ShowStage")}</span>${this.#stageName(currentStage(), hasRehearsal(state))}</button>` : ""}
        ${(showing && !state.paused) ? "" : `<button type="button" class="pat-preview ${isPreviewOn() ? "active" : ""}" data-action="togglePreview"
          data-tooltip="${esc(loc("Backstage.PreviewTip"))}"><i class="fa-solid fa-mask" inert></i> ${loc("Backstage.Preview")}</button>`}
        ${(showing && !state.paused) ? `<button type="button" data-action="pauseStage" data-tooltip="${esc(loc("Backstage.PauseTip"))}"><i class="fa-solid fa-snowflake" inert></i> ${loc("Backstage.Pause")}</button>` : ""}
        ${state.paused ? `<button type="button" data-action="discardChanges" data-tooltip="${esc(loc("Backstage.DiscardTip"))}"><span class="pat-btn-label"><i class="fa-solid fa-rotate-left" inert></i> ${loc("Backstage.Discard")}</span>${this.#stageName(liveStage(), false)}</button>` : ""}
        ${this.#backButton(state)}${this.#nextButton(state)}
        <div class="pat-menu" data-menu="hide">${/* PAT-35h: in every state, so hidden puppets can be shown (or hidden) while Stopped; Hide all only when there's something live */ ""}
          <button type="button" class="pat-menu-toggle" aria-haspopup="menu" aria-expanded="false"><i class="fa-solid fa-eye-slash" inert></i> ${loc("Backstage.Hide")} <i class="fa-solid fa-caret-up" inert></i></button>
          <div class="pat-menu-items" role="menu">
            ${hideItems(hiddenScope(state))}
            ${showing ? `<button type="button" role="menuitem" data-action="hideStage"><i class="fa-solid fa-eye-slash" inert></i> ${loc("Backstage.HideAll")}</button>` : ""}
          </div>
        </div>
        <span class="pat-sep"></span>
        <div class="pat-menu" data-menu="clear">
          <button type="button" class="pat-menu-toggle" aria-haspopup="menu" aria-expanded="false"><i class="fa-solid fa-eraser" inert></i> ${loc("Backstage.Clear")} <i class="fa-solid fa-caret-up" inert></i></button>
          <div class="pat-menu-items" role="menu">
            ${scoped("clearEmotions", "fa-face-smile", "MenuEmotions")}
            ${scoped("clearSpotlights", "fa-lightbulb", "MenuSpotlights")}
            ${scoped("clearPuppets", "fa-masks-theater", "MenuPuppets")}
            <button type="button" role="menuitem" data-action="clearBackdrops"><i class="fa-solid fa-panorama" inert></i> ${loc("Backstage.MenuBackdrops")}</button>
            <button type="button" role="menuitem" data-action="clearAll"><i class="fa-solid fa-broom" inert></i> ${loc("Backstage.ClearAll")}</button>
          </div>
        </div>
        <span class="pat-sep"></span>
        ${this.#mutesHTML()}
        <span class="pat-sep"></span>
        <label>${loc("Backstage.Transition")}
          <select name="transition">${TRANSITIONS.map(t => option(t, loc(`Transition.${t}`), choices.transition)).join("")}</select>
        </label>
        <label>${loc("Backstage.Speed")}
          <select name="speed">${SPEEDS.map(v => option(v, loc(`Speed.${v}`), choices.speed)).join("")}</select>
        </label>
        <label data-tooltip="${esc(loc("Backstage.EdgeTip"))}">${loc("Backstage.Edge")}
          <select name="puppetEdge">${["none", "glow", "rim", "bokeh"].map(v => option(v, loc(`Settings.puppetEdge.Choices.${v}`), game.settings.get(MOD, "puppetEdge"))).join("")}</select>
        </label>
      </footer>`;
    const wrap = document.createElement("div");
    wrap.className = "pat-backstage-content";
    wrap.innerHTML = html;
    return wrap;
  }

  /** STG-07a: ": <stage name>" on a bottom-panel button (cut to fit; the full name in the button's tooltip via title). */
  #stageName(st, star) {
    if ( !st ) return "";
    const name = `${st.name}${star ? "*" : ""}`;
    return `<span class="pat-btn-name" title="${esc(name)}">${esc(name)}</span>`;   // on its own line under the label
  }

  /** STG-07b: Next stage ▶: <name>, skipping sub-stages; Loads while frozen; greyed at the end of the running order. */
  /** STG-07c: ◀ Back, the mirror of Next: the stage before in the running order (its name on the second line). */
  #backButton(state) {
    if ( !currentStage() ) return "";
    const prev = prevStage(state);
    const tip = prev ? loc(state.paused ? "Stages.BackLoadTip" : "Stages.BackTip") : loc("Stages.BackStart");
    return `<button type="button" class="pat-back" data-action="prevStage" ${prev ? "" : "disabled"} data-tooltip="${esc(tip)}"><span class="pat-btn-label"><i class="fa-solid fa-backward-step" inert></i> ${loc("Stages.BackStage")}</span>${prev ? this.#stageName(prev, false) : ""}</button>`;
  }

  #nextButton(state) {
    if ( !currentStage() ) return "";
    const next = nextStage(state);
    const tip = next ? loc(state.paused ? "Stages.NextLoadTip" : "Stages.NextTip") : loc("Stages.NextEnd");
    return `<button type="button" class="pat-next" data-action="nextStage" ${next ? "" : "disabled"} data-tooltip="${esc(tip)}"><span class="pat-btn-label">${loc("Stages.NextStage")} <i class="fa-solid fa-forward-step" inert></i></span>${next ? this.#stageName(next, false) : ""}</button>`;
  }

  /**
   * PAT-65i: the session mutes for players' talk animation, emotions and stage requests, before Puppet transition, Speed and Cut-out edge. Each box
   * shows only while its world setting lets players do that; with none allowed, the group isn't shown. A 2×2 grid,
   * lightest on top (Talk · Requests), heaviest below (Emotions · Cameos); a hidden box leaves its cell empty, so
   * every box keeps its place.
   */
  #mutesHTML() {
    const m = playerMutes();
    const box = (kind, setting, key) => game.settings.get(MOD, setting)
      ? `<label class="pat-mute" data-tooltip="${esc(loc(`Backstage.Mute${key}Tip`))}"><input type="checkbox" data-mute="${kind}" ${m[kind] ? "checked" : ""}> ${loc(`Backstage.Mute${key}`)}</label>` : null;
    const cells = [box("talk", "playersHoverTalk", "Talk"), box("requests", "playersRequestStage", "Requests"),
      box("emotions", "playersSetEmotion", "Emotions"), box("cameos", "playersCameo", "Cameos")];
    if ( cells.every(c => !c) ) return "";
    const boxes = cells.map(c => c ?? `<span class="pat-mute-empty"></span>`).join("");
    return `<span class="pat-sep"></span>
      <div class="pat-mutes"><span class="pat-mutes-title" data-tooltip="${esc(loc("Backstage.MutePlayersTip"))}">${loc("Backstage.MutePlayers")}</span>
        <div class="pat-mutes-boxes">${boxes}</div></div>`;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  /** The right panel: the selected puppet's controls (more arrive in later steps). */
  #sideHTML(state) {
    const sel = this.selected ? state.puppets[this.selected] : null;
    return sel
      ? `<h4>${esc(displayName(sel))}</h4>
         <p class="pat-who">${this.#sourceHTML(sel)}</p>
         <div class="pat-field">${loc("Backstage.Emotion")}${this.#emotionMenu(sel)}</div>
         <label class="pat-row"><input type="checkbox" name="mirror" ${sel.mirror ? "checked" : ""}> ${loc("Backstage.Mirror")}</label>
         <label class="pat-field">${loc("Backstage.Label")}
           <input type="text" name="label" value="${esc(sel.label ?? "")}" placeholder="${esc(sel.autoLabel || loc("Backstage.NoLabel"))}" data-tooltip="${esc(loc("Backstage.LabelTip"))}">
         </label>
         <label class="pat-row"><input type="checkbox" name="hideLabel" ${sel.hideLabel ? "checked" : ""}> ${loc("Backstage.HideLabel")}</label>
         ${this.#statureHTML(sel)}
         ${this.#faceHTML(sel)}`
      : `<h4>${loc("Backstage.NoneSelected")}</h4><p class="pat-hint">${loc("Backstage.SelectHint")}</p>`;
  }

  /** PAT-23a: how tall the character stands (kept on the actor; a plain image keeps it with its picture). */
  #statureHTML(p) {
    const chosen = chosenStature(p), auto = automaticStature(p);
    const opt = (v, text) => `<option value="${v}" ${(chosen ?? "") === v ? "selected" : ""}>${esc(text)}</option>`;
    const options = [opt("", loc("Backstage.HeightAuto", { height: loc(`Backstage.Height_${auto}`) })),
      ...STATURE_KEYS.map(k => opt(k, loc(`Backstage.Height_${k}`)))].join("");
    return `<label class="pat-field" data-tooltip="${esc(loc("Backstage.HeightTip"))}">${loc("Backstage.Height")}<select name="stature">${options}</select></label>`;
  }

  /**
   * Where the puppet came from. For an actor: its true name (the actor's, not the token's), as a link
   * that opens its sheet (the token's own sheet when it came from a token that still exists).
   */
  #sourceHTML(p) {
    if ( !p.actorUuid ) return loc("Backstage.FromImage");
    const actor = fromUuidSync(p.actorUuid, { strict: false });
    const name = actor?.name;
    if ( !name ) return loc("Backstage.FromActor");
    return `${loc("Backstage.FromActorNamed")} <a class="pat-actor-link" data-actor="${esc(p.actorUuid)}" data-token="${esc(p.tokenUuid ?? "")}"
      data-tooltip="${esc(loc("Backstage.OpenSheet"))}"><i class="fa-solid fa-user" inert></i> ${esc(name)}</a>`;
  }

  /**
   * The face controls (PAT-46b, 46c, 48): with a face found (by detection or placed by hand) the Face features and Half body
   * checkboxes and an Adjust button; with only a head found, Half body and a Mark face button; with nothing found, just the
   * Mark face button (there is nothing for the checkboxes to do).
   */
  #faceHTML(p) {
    if ( !facesOn() ) return "";
    const hint = k => `<p class="pat-hint">${loc(`Backstage.${k}`)}</p>`;
    if ( !isChecked(p.img) ) return hint("FaceChecking");
    const head = getHead(p.img);
    const button = (label, tip) => `<button type="button" class="pat-facebtn" data-action="markFace" data-tooltip="${esc(loc(`Backstage.${tip}`))}"><i class="fa-solid fa-crosshairs" inert></i> ${loc(`Backstage.${label}`)}</button>`;
    // PAT-48a: with Half body on (the setting and this puppet's checkbox), the picture's Zoom: 50–250%, live while dragged.
    const zoom = pictureZoom(p.img), halfOn = game.settings.get(MOD, "halfBody") && (p.halfBody !== false);
    const zoomRow = halfOn ? `<div class="pat-row pat-zoom" data-tooltip="${esc(loc("Backstage.ZoomTip"))}">${loc("Backstage.Zoom")}
        <input type="range" name="zoom" min="${ZOOM.min * 100}" max="${ZOOM.max * 100}" step="${ZOOM.step * 100}" value="${Math.round(zoom * 100)}">
        <span class="pat-zoom-val">${Math.round(zoom * 100)}%</span>
        <button type="button" class="pat-zoom-reset" data-action="resetZoom" data-tooltip="${esc(loc("Backstage.ZoomReset"))}" ${zoom === 1 ? "disabled" : ""}><i class="fa-solid fa-rotate-left" inert></i></button></div>` : "";
    const halfBody = `<label class="pat-row"><input type="checkbox" name="halfBody" ${p.halfBody !== false ? "checked" : ""}> ${loc("Backstage.HalfBody")}</label>${zoomRow}`;
    const settingOff = game.settings.get(MOD, "halfBody") ? "" : hint("HalfBodySettingOff");
    const bust = (head && !head.crop && (zoom === 1)) ? hint("FaceBust") : "";
    if ( head?.kind === "face" ) {
      return `<label class="pat-row"><input type="checkbox" name="faceFeatures" ${p.faceFeatures !== false ? "checked" : ""}> ${loc("Backstage.FaceFeatures")}</label>
        ${halfBody}${bust}${settingOff}
        ${head.eyes ? hint(`FaceEyes.${head.eyes}`) : ""}
        <p class="pat-row pat-facerow">${head.manual ? `<span class="pat-hint">${loc("Backstage.FaceByHand")}</span>` : ""}${button("AdjustFace", "AdjustFaceTip")}</p>`;   // PAT-46d: one visible eye
    }
    if ( head ) {
      return `${halfBody}${hint(head.source === "pose" ? "HeadFromPose" : "HeadFromOutline")}${bust}${settingOff}
        <p class="pat-row pat-facerow">${button("MarkFace", "MarkFaceTip")}</p>`;
    }
    return `${hint("FaceNone")}<p class="pat-row pat-facerow">${button("MarkFace", "MarkFaceTip")}</p>`;
  }

  /** PAT-34f: select without redrawing the window (so a double-click can land). */
  #select(id) {
    this.selected = id;
    for ( const t of this.element.querySelectorAll(".pat-thumb") ) t.classList.toggle("selected", t.dataset.id === id);
    const side = this.element.querySelector(".pat-side");
    if ( side ) side.innerHTML = this.#sideHTML(getState());
  }

  #thumb(p) {
    if ( !p ) return "";
    const name = displayName(p);
    const eyeTip = loc(p.eye ? "Backstage.EnabledTip" : "Backstage.DisabledTip");
    const spotTip = loc(p.spotlight ? "Backstage.SpotlightOnTip" : "Backstage.SpotlightTip");
    const talkTip = loc(!p.eye ? "Backstage.TalkEnableTip" : (heldSpeaker() === p.id ? "Backstage.TalkOnTip" : "Backstage.TalkTip"));
    const state = getState();
    const npcHidden = (hiddenScope(state) === "npc") && isHiddenPuppet(state, p);   // PAT-35g: only the NPCs are hidden (all hidden has its own look)
    return `
      <div class="pat-thumbwrap">
        <div class="pat-thumb ${p.eye ? "" : "disabled"} ${npcHidden ? "npc-hidden" : ""} ${this.selected === p.id ? "selected" : ""} ${this.#talkClasses(p.id)}" data-id="${p.id}" data-tooltip="${esc(npcHidden ? `${name} (${loc("Backstage.NpcHiddenTip")})` : name)}" draggable="true">
          <img src="${esc(p.img)}" alt="" class="${p.mirror ? "mirrored" : ""}">
          ${npcHidden ? `<span class="pat-hidden-mark" inert><i class="fa-solid fa-user-slash"></i></span>` : ""}
          ${getEmotion(p.once || p.emotion) ? (() => {
            const shown = p.once || p.emotion;            // a 1× waiting for Resume (or for the icon) is what will show (PAT-35e)
            const tip = loc(p.emotionOff ? "Backstage.EmotionOffTip" : "Backstage.EmotionOnTip").replace("{name}", emotionName(shown));
            const timed = !!p.hold && !p.once;            // PAT-41b: a stopwatch emotion shows a stopwatch and the time left
            const tip2 = timed ? `${tip} (${timeLeft(p)})` : tip;
            return `<button type="button" class="pat-badge ${p.emotionOff ? "off" : ""}" data-tooltip="${esc(tip2)}" data-base-tip="${esc(tip)}" ${timed ? `data-hold="${p.hold}" data-until="${p.until ?? ""}"` : ""} aria-label="${esc(tip2)}" aria-pressed="${!p.emotionOff}">
              <img src="${esc(getEmotion(shown).badge)}" alt="" inert>${timed ? `<i class="fa-solid fa-stopwatch pat-badge-timer" inert></i>` : ""}</button>`;
          })() : ""}
          <button type="button" class="pat-ico pat-eye" data-tooltip="${esc(eyeTip)}" aria-label="${esc(eyeTip)}">
            <i class="fa-solid ${p.eye ? "fa-eye" : "fa-eye-slash"}" inert></i></button>
          <button type="button" class="pat-ico pat-remove" data-tooltip="${esc(loc("Backstage.RemoveTip"))}" aria-label="${esc(loc("Backstage.RemoveTip"))}">
            <i class="fa-solid fa-xmark" inert></i></button>
          <button type="button" class="pat-ico pat-spotlight ${p.spotlight ? "on" : ""}" data-tooltip="${esc(spotTip)}" aria-label="${esc(spotTip)}">
            <i class="fa-solid fa-lightbulb" inert></i></button>
          <button type="button" class="pat-ico pat-talk ${heldSpeaker() === p.id ? "on" : ""}" data-tooltip="${esc(talkTip)}" aria-label="${esc(talkTip)}">
            <i class="fa-solid fa-comment-dots" inert></i></button>
        </div>
        <div class="pat-cap">${esc(name)}</div>
      </div>`;
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    const content = this.element.querySelector(".window-content") ?? this.element;
    content.addEventListener("click", event => {
      const thumb = event.target.closest(".pat-thumb");
      if ( !thumb ) return;
      const id = thumb.dataset.id;
      if ( event.target.closest(".pat-eye") ) return toggleEye(id);
      if ( event.target.closest(".pat-remove") ) return (event.detail > 1) ? undefined : removePuppet(id);   // the 2nd click of a double-click is ignored: the queue closes up and the next ⓧ would be under the pointer
      if ( event.target.closest(".pat-spotlight") ) return toggleSpotlight(id);   // PAT-53b: never selects
      if ( event.target.closest(".pat-badge") ) return toggleEmotion(id);         // hide / show its emotion; never selects
      if ( event.target.closest(".pat-talk") ) {                                  // PAT-51: never selects
        // PAT-51b: on a disabled puppet it enables it and holds the talk (Shift: disable all others).
        return getState().puppets[id]?.eye ? toggleHeld(id) : quickShowTalk(id, event.shiftKey);
      }
      this.#select(id);                                       // PAT-34f: click only selects
    });
    // PAT-34a: double-clicking the picture enables / disables the puppet (not on the icons).
    content.addEventListener("dblclick", async event => {
      const thumb = event.target.closest(".pat-thumb");
      if ( !thumb || event.target.closest(".pat-ico") ) return;
      const id = thumb.dataset.id;
      await toggleEye(id);
      // Enabling by double-click isn't a press that blocks hover talk: if the mouse stays put it talks after the delay (PAT-51a).
      if ( getState().puppets[id]?.eye ) this._rearmHover?.(id);
    });
    this.#wireDrag(content);
    this.#wireHover(content);
    this.#wireMenus(content);
    this.#wireBackdrops(content);
    content.addEventListener("click", async event => {
      const link = event.target.closest(".pat-actor-link");
      if ( !link ) return;
      event.preventDefault();
      const token = link.dataset.token ? await fromUuid(link.dataset.token).catch(() => null) : null;
      const actor = token?.actor ?? await fromUuid(link.dataset.actor).catch(() => null);
      actor?.sheet?.render(true);
    });
    // PAT-48a: the Zoom slider draws live on this screen while dragged; it's saved (for everyone) when let go.
    content.addEventListener("input", event => {
      const el = event.target;
      if ( (el.name !== "zoom") || !el.closest(".pat-side") || !this.selected ) return;
      const z = Number(el.value) / 100;
      el.parentElement.querySelector(".pat-zoom-val").textContent = `${Math.round(z * 100)}%`;
      previewZoom(getState().puppets[this.selected]?.img, z);
    });
    // PAT-90: the Ambience volume slider applies when let go (the list redraws on the change, so not while dragging)
    content.addEventListener("change", event => {
      if ( event.target.matches?.(".pat-amb-volume") ) setBackdropAmbientVolume(Number(event.target.value) / 100);
      if ( event.target.matches?.(".pat-amb-once-volume") ) setBackdropEntranceSoundVolume(Number(event.target.value) / 100);   // PAT-96a
    });
    content.addEventListener("change", event => {
      // Right panel: the selected puppet's own settings. The label is saved when you leave the
      // field or press Enter, so the window doesn't redraw while you type.
      const side = event.target.closest(".pat-side");
      if ( side && this.selected ) {
        const el = event.target;
        if ( el.name === "mirror" ) return setPuppet(this.selected, { mirror: el.checked });
        if ( el.name === "hideLabel" ) return setPuppet(this.selected, { hideLabel: el.checked });
        if ( el.name === "halfBody" ) return setPuppet(this.selected, { halfBody: el.checked });
        if ( el.name === "faceFeatures" ) return setPuppet(this.selected, { faceFeatures: el.checked });
        if ( el.name === "label" ) return setPuppet(this.selected, { label: el.value.trim() === "" ? null : el.value });
        if ( el.name === "stature" ) return setStature(getState().puppets[this.selected], el.value || null);      // PAT-23a
        if ( el.name === "zoom" ) {                                                                             // PAT-48a: saved when let go
          const img = getState().puppets[this.selected]?.img;
          return setPictureFraming(img, { zoom: Number(el.value) / 100 }).then(() => previewZoom(img, null));
        }
        return;
      }
      const mute = event.target.closest(".pat-mutes input[data-mute]");
      if ( mute ) return setPlayerMute(mute.dataset.mute, mute.checked);         // PAT-65i
      const sel = event.target.closest(".pat-bottom select[name], .pat-bd-controls select[name]");
      if ( !sel ) return;
      if ( sel.name === "puppetEdge" ) return game.settings.set(MOD, "puppetEdge", sel.value);   // PAT-24a: a world setting, shown here
      const choices = foundry.utils.deepClone(game.settings.get(MOD, "backstageChoices"));
      choices[sel.name] = sel.value;
      game.settings.set(MOD, "backstageChoices", choices);
    });
  }

  /* -------------------------------------------- */
  /*  Talk: hover hand-off (PAT-51, 51a)          */
  /* -------------------------------------------- */

  /** Classes for the talk state: speaking now, and whether that's a temporary (hover) talk. */
  #talkClasses(id) {
    const sp = currentSpeaker();
    if ( sp !== id ) return isSpeaking(id) ? "speaking temp" : "";   // a player talking on their own puppet (PAT-51c)
    return `speaking${hoverSpeaker() === id ? " temp" : ""}`;
  }

  /** Refresh the talk look of every thumbnail without redrawing the window (keeps hover and drag going). */
  refreshTalk() {
    if ( !this.element ) return;
    const held = heldSpeaker();
    const sp = currentSpeaker();
    const hov = hoverSpeaker();
    for ( const t of this.element.querySelectorAll(".pat-thumb") ) {
      const id = t.dataset.id;
      t.classList.toggle("speaking", isSpeaking(id));
      t.classList.toggle("temp", ((sp === id) && (hov === id)) || ((sp !== id) && isSpeaking(id)));
      const btn = t.querySelector(".pat-talk");
      if ( !btn ) continue;
      btn.classList.toggle("on", held === id);
      const p = getState().puppets[id];
      const tip = loc(!p?.eye ? "Backstage.TalkEnableTip" : (held === id ? "Backstage.TalkOnTip" : "Backstage.TalkTip"));
      btn.dataset.tooltip = tip;
      btn.setAttribute("aria-label", tip);
    }
  }

  #wireHover(content) {
    let overId = null;          // thumbnail whose picture / badge / talk icon the pointer is on
    let underId = null;         // thumbnail physically under the pointer (its eye / ⓧ / spotlight icons included)
    let timer = null;
    let down = false;           // mouse button held
    let dragging = false;
    const pressed = new Set();  // pressed or clicked since the pointer arrived on it (PAT-51a)
    const cancel = () => { clearTimeout(timer); timer = null; };
    const arm = id => {
      cancel();
      if ( !id || down || dragging || pressed.has(id) || (hoverSpeaker() === id) ) return;
      if ( !getState().puppets[id]?.eye ) return;            // closed eyes never speak
      const delay = Math.max(0, Number(game.settings.get(MOD, "hoverDelay")) || 0);
      timer = setTimeout(() => {
        timer = null;
        if ( (overId === id) && !down && !dragging && !pressed.has(id) ) setHover(id);
      }, delay);
    };
    this._rearmHover = id => { pressed.delete(id); if ( overId === id ) arm(id); };   // after a double-click turned the puppet on
    const track = target => {
      const thumb = target?.closest?.(".pat-thumb") ?? null;
      const under = thumb?.dataset.id ?? null;
      // The eye, ⓧ, spotlight and emotion-badge icons don't count as the picture; the talk icon does.
      const over = (thumb && !target.closest(".pat-eye, .pat-remove, .pat-spotlight, .pat-badge")) ? under : null;
      if ( under !== underId ) {
        if ( underId ) pressed.delete(underId);              // leaving a thumbnail forgets its press
        underId = under;
      }
      if ( over === overId ) return;
      overId = over;
      if ( hoverSpeaker() && (hoverSpeaker() !== over) ) setHover(null);   // back to the held speaker, or nobody
      if ( over ) arm(over);
      else cancel();
    };
    content.addEventListener("pointermove", event => {
      // No button held means no press or drag is going on. This also heals the flags when a drop
      // redraws the window: the "drag ended" event then goes to a thumbnail that's gone, never reaching here.
      if ( event.buttons === 0 ) { down = false; dragging = false; }
      if ( !dragging ) track(event.target);
    });
    content.addEventListener("pointerleave", () => track(null));
    content.addEventListener("pointerdown", event => {
      down = true;
      cancel();
      const thumb = event.target.closest?.(".pat-thumb");
      // Any press blocks hover talk on that thumbnail until the mouse leaves it; on the talk icon
      // the click itself decides (held on, or off and silent), PAT-51a.
      if ( thumb ) pressed.add(thumb.dataset.id);
    });
    window.addEventListener("pointerup", () => {
      if ( !down ) return;
      down = false;
      if ( overId && !dragging ) arm(overId);                // no-op while the press memory lasts
    }, { signal: this.#abort.signal });
    content.addEventListener("dragstart", () => {
      dragging = true;
      cancel();
      if ( hoverSpeaker() ) setHover(null);
    });
    content.addEventListener("dragend", () => { dragging = false; down = false; });
    content.addEventListener("drop", () => { dragging = false; down = false; });
  }

  /* -------------------------------------------- */
  /*  The Clear menu (PAT-35d, 71)                */
  /* -------------------------------------------- */

  /**
   * The bottom panel's menu buttons (Hide, Clear; PAT-35d, 35g): a menu opens after resting 100 ms on its
   * button (or at once on a click) and closes on leaving (short grace), a choice, Esc or a click elsewhere.
   * Its last choice (Hide all / Remove all) opens right over the button, so rest + click = everything.
   * After a choice it doesn't reopen under the mouse until the pointer has left, so a second click
   * can't land on "everything" by accident.
   */
  #wireMenus(content) {
    // PAT-98: one drop-down open at a time in all of Backstage. Each family (Hide and Remove; Ambience, Filters and
    // Effects; Emotion) tells the others when it opens, and they close. A list with text typed in its search isn't closed
    // by a hover elsewhere: while it holds text, resting on another button doesn't open that one (a click still does).
    // (Text, not focus: every list puts the focus in its search box when it opens.)
    this._menuOpened = family => content.dispatchEvent(new CustomEvent("pat-menu-opened", { detail: family }));
    this._typingInMenu = () => [...content.querySelectorAll(".pat-fx-menu.open .pat-menu-search, .pat-emo-menu.open .pat-menu-search")].some(i => !!i.value);
    const OPEN_MS = 100;
    const CLOSE_MS = 250;                                 // grace to move the mouse from the button into the menu
    const timers = {};
    const cooling = new Set();                            // menus just used: no hover-open until the pointer leaves
    const T = name => (timers[name] ??= {});
    const setOpen = (name, on) => {
      const t = T(name);
      clearTimeout(t.open); clearTimeout(t.close);
      if ( on ) this._menuOpened("menus");                 // PAT-98: the other drop-downs close
      for ( const m of content.querySelectorAll(".pat-menu") ) {
        const open = on && (m.dataset.menu === name);      // only one menu open at a time
        if ( (m.dataset.menu !== name) && !m.classList.contains("open") ) continue;
        m.classList.toggle("open", open);
        m.querySelector(".pat-menu-toggle")?.setAttribute("aria-expanded", String(open));
      }
    };
    const closeAll = () => { for ( const m of content.querySelectorAll(".pat-menu.open") ) setOpen(m.dataset.menu, false); };
    content.addEventListener("pat-menu-opened", event => { if ( event.detail !== "menus" ) closeAll(); });
    content.addEventListener("pointerover", event => {
      const m = event.target.closest?.(".pat-menu");
      if ( !m ) return;
      const t = T(m.dataset.menu);
      clearTimeout(t.close);
      // Coming in from outside the menu is a fresh visit: it opens again (the pause after a choice only stops it
      // reopening under a mouse that never left, e.g. on Remove all, which sits over the button).
      if ( event.relatedTarget && !m.contains(event.relatedTarget) ) cooling.delete(m.dataset.menu);
      if ( cooling.has(m.dataset.menu) ) return;
      if ( this._typingInMenu() ) return;                 // PAT-98: a list is being searched: leave it
      if ( !m.classList.contains("open") ) { clearTimeout(t.open); t.open = setTimeout(() => setOpen(m.dataset.menu, true), OPEN_MS); }
    });
    content.addEventListener("pointerout", event => {
      const m = event.target.closest?.(".pat-menu");
      if ( !m || m.contains(event.relatedTarget) ) return;
      const t = T(m.dataset.menu);
      clearTimeout(t.open);
      cooling.delete(m.dataset.menu);
      t.close = setTimeout(() => setOpen(m.dataset.menu, false), CLOSE_MS);
    });
    content.addEventListener("click", event => {
      const m = event.target.closest(".pat-menu");
      if ( event.target.closest(".pat-menu-toggle") ) {
        cooling.delete(m.dataset.menu);                   // a deliberate click always opens it
        return setOpen(m.dataset.menu, !m.classList.contains("open"));
      }
      if ( event.target.closest(".pat-menu-items [data-action]") ) {
        cooling.add(m.dataset.menu);
        return setOpen(m.dataset.menu, false);            // the action runs as usual
      }
      if ( !m ) closeAll();
    });
    content.addEventListener("keydown", event => { if ( event.key === "Escape" ) closeAll(); });
    (this._escClosers ??= {}).menus = () => { if ( !content.querySelector(".pat-menu.open") ) return false; closeAll(); return true; };   // page-level Esc (escape-first.js)
  }

  /* -------------------------------------------- */
  /*  The backdrop row (PAT-71b to 71k)           */
  /* -------------------------------------------- */

  #wireBackdrops(content) {
    // PAT-71c: click = make active; double-click = toggle (the active one hides). A click redraws the
    // window, so double-clicks are timed here instead of using the browser's dblclick event.
    let last = null;
    content.addEventListener("click", event => {
      const t = event.target.closest(".pat-bdthumb");
      if ( !t ) return;
      const id = t.dataset.bd;
      if ( event.target.closest(".pat-bd-remove") ) { last = null; return (event.detail > 1) ? undefined : removeBackdrop(id); }   // ⓧ clicks never count; the 2nd click of a double-click is ignored (the row closes up under the pointer)
      if ( event.target.closest(".pat-bd-link") ) { last = null; return copyBackdropLink(id); }   // STG-30: copy its backdrop link (doesn't select it)
      if ( event.target.closest(".pat-bd-sparkle") ) { last = null; return toggleBackdropFxOff(id); }   // PAT-67: show / hide its effects
      if ( event.target.closest(".pat-bd-ambient") ) { last = null; return toggleBackdropAmbientOff(id); }   // PAT-90: silence / play its ambience
      const now = performance.now();
      if ( last && (last.id === id) && ((now - last.t) < 400) ) {
        const wasActive = last.wasActive;
        last = null;
        if ( wasActive ) hideBackdrop();
        return;
      }
      const wasActive = getState().activeBackdrop === id;
      last = { id, t: now, wasActive };
      if ( !wasActive ) setActiveBackdrop(id);
    });

    // The Emotion dropdown (right panel): like Effects (rest 100 ms or click to open, hover a group for its
    // stronger ones), but picking one closes it, since a puppet shows one emotion at a time. The panel scrolls,
    // so the list floats (fixed) and is placed under the button when it opens.
    const placeEmo = () => {
      const m = content.querySelector(".pat-emo-menu"), list = m?.querySelector(".pat-emo-list");
      if ( !list ) return;
      list.style.left = "0px"; list.style.top = "0px";
      const origin = list.getBoundingClientRect();            // where 0,0 lands (Foundry windows can shift fixed boxes)
      const r = m.querySelector(".pat-emo-toggle").getBoundingClientRect();
      list.style.minWidth = `${r.width}px`;
      list.style.left = `${r.right - origin.left - Math.max(r.width, list.offsetWidth)}px`;
      // It must stay inside the Backstage window (the window cuts off anything past its edges, even this floating list):
      // below the button if it fits (or there's more room there), else above it; scrolls if still too long.
      list.style.maxHeight = "none";
      const box = this.#bounds(content);
      const want = list.scrollHeight, margin = 6;
      const below = box.bottom - r.bottom - margin - 3, above = r.top - box.top - margin - 3;
      const up = (want > below) && (above > below);
      const room = Math.max(80, up ? above : below);
      list.style.maxHeight = `${room}px`;
      const h = Math.min(want, room);
      list.style.top = `${(up ? r.top - 3 - h : r.bottom + 3) - origin.top}px`;
    };
    this._placeEmo = placeEmo;                                 // a redraw while it's open places it again
    const setEmoOpen = open => {
      this._emoOpen = open;
      if ( open ) this._menuOpened("emo");                       // PAT-98: the other drop-downs close
      const m = content.querySelector(".pat-emo-menu");
      m?.classList.toggle("open", open);
      m?.querySelector(".pat-emo-toggle")?.setAttribute("aria-expanded", String(open));
      if ( open ) { placeEmo(); openSearch(m); }               // PAT-44d: ready to type
      else { closeSearch(m); emoHoverBlocked = !!m?.matches(":hover"); }   // closed under the mouse (a choice, Enter): no reopening by hover until it leaves
    };
    let emoHoverBlocked = false;
    content.addEventListener("pat-menu-opened", event => { if ( (event.detail !== "emo") && this._emoOpen ) setEmoOpen(false); });
    content.addEventListener("pat-search", event => { if ( this._emoOpen && event.target.closest?.(".pat-emo-menu") ) placeEmo(); });   // fewer or more rows: place it again
    let emoHoverAt = -1e9;                                      // when it last opened by resting the mouse on it
    (this._escClosers ??= {}).emo = () => { if ( !this._emoOpen ) return false; setEmoOpen(false); return true; };
    content.addEventListener("click", event => {
      // PAT-41b: the duration buttons on an emotion: 1× (play once), stopwatch (hold, then clear), pin (keep); the list closes after.
      const modeBtn = event.target.closest(".pat-emo-mode");
      if ( modeBtn && this.selected ) {
        setEmoOpen(false);
        const emotion = modeBtn.dataset.emotion;
        if ( modeBtn.dataset.mode === "once" ) this.#once(emotion);
        else {
          warnEmotionsOff(this.selected);                         // a disabled emotion icon: only a warning; the choice is still saved (staging)
          if ( modeBtn.dataset.mode === "timed" ) setEmotionTimed(this.selected, emotion);
          else setPuppet(this.selected, { emotion });
        }
        return;
      }
      // A click just after it opened by hover is the same gesture (mouse over, then click): keep it open, don't close it.
      if ( event.target.closest(".pat-emo-toggle") ) return ((performance.now() - emoHoverAt) < HOVER_CLICK_GRACE_MS) ? undefined : setEmoOpen(!this._emoOpen);
      const pick = event.target.closest(".pat-emo-item");
      if ( pick && this.selected ) {                            // clicking the name (or a group's row): play it once (PAT-41b); <clear> removes; a puppet not on screen can't play it, so it's kept instead
        setEmoOpen(false);
        const emotion = pick.dataset.emotion;
        if ( !emotion ) setPuppet(this.selected, { emotion });
        else this.#once(emotion, { keepIfNotShown: true });
        return;
      }
      if ( this._emoOpen && !event.target.closest(".pat-emo-menu") ) setEmoOpen(false);
    });
    content.addEventListener("keydown", event => { if ( (event.key === "Escape") && this._emoOpen ) setEmoOpen(false); });
    content.addEventListener("scroll", event => { if ( this._emoOpen && !event.target.closest?.(".pat-emo-list") ) placeEmo(); }, true);   // the panel scrolled: keep it under the button
    let emoOpenTimer = null, emoCloseTimer = null;
    content.addEventListener("pointerover", event => {
      if ( !event.target.closest?.(".pat-emo-menu") ) return;
      clearTimeout(emoCloseTimer);
      if ( emoHoverBlocked ) return;
      if ( !this._emoOpen && this._typingInMenu() ) return;     // PAT-98: another list is being searched: leave it
      if ( !this._emoOpen ) { clearTimeout(emoOpenTimer); emoOpenTimer = setTimeout(() => { setEmoOpen(true); emoHoverAt = performance.now(); }, 100); }
    });
    content.addEventListener("pointerout", event => {
      const m = event.target.closest?.(".pat-emo-menu");
      if ( !m || m.contains(event.relatedTarget) ) return;
      emoHoverBlocked = false;                                  // it left: resting on it opens it again
      clearTimeout(emoOpenTimer);
      if ( searchInUse(m) ) return;                             // typing a search: it stays open until a choice, a click elsewhere or Esc
      emoCloseTimer = setTimeout(() => setEmoOpen(false), 250);
    });

    // The Filters and Effects dropdowns (PAT-67, 67a): one open at a time (`_fxOpen` = "filters", "effects" or null).
    // Ticking a filter or playing an effect keeps it open; a click anywhere else (or Esc) closes it.
    const setFxOpen = kind => {
      const was = this._fxOpen;
      this._fxOpen = kind || null;
      if ( this._fxOpen ) this._menuOpened("fx");                // PAT-98: the other drop-downs close
      // PAT-67: "On now" at the top of Filters stays as it was when the list opened (nothing jumps under the mouse);
      // closing it brings it up to date for next time.
      if ( (this._fxOpen === "effects") && (was !== "effects") ) this._cuePinned = cueNow(getState());   // PAT-96: the entrance at the top, likewise
      else if ( (was === "effects") && (this._fxOpen !== "effects") ) {
        const stale = this._cuePinned && (this._cuePinned.keys.join() !== cueNow(getState()).keys.join());
        this._cuePinned = null;
        if ( stale ) this.render();
      }
      if ( (this._fxOpen === "filters") && (was !== "filters") ) this._fxPinned = pinnedNow(getState());
      else if ( (was === "filters") && (this._fxOpen !== "filters") ) {
        const stale = this._fxPinned && (this._fxPinned.keys.join() !== pinnedNow(getState()).keys.join());
        this._fxPinned = null;
        if ( stale ) this.render();
      }
      for ( const m of content.querySelectorAll(".pat-fx-menu") ) {
        const open = m.dataset.fxKind === this._fxOpen;
        m.classList.toggle("open", open);
        m.querySelector(".pat-fx-toggle")?.setAttribute("aria-expanded", String(open));
        if ( open ) openSearch(m); else closeSearch(m);         // PAT-67b: ready to type
      }
    };
    let fxHoverAt = -1e9;                                       // when it last opened by resting the mouse on it
    content.addEventListener("pat-menu-opened", event => { if ( (event.detail !== "fx") && this._fxOpen ) setFxOpen(null); });
    (this._escClosers ??= {}).fx = () => { if ( !this._fxOpen ) return false; setFxOpen(null); return true; };
    content.addEventListener("click", event => {
      const tog = event.target.closest(".pat-fx-toggle");
      if ( tog ) {
        const kind = tog.closest(".pat-fx-menu").dataset.fxKind;
        if ( (this._fxOpen === kind) && ((performance.now() - fxHoverAt) < HOVER_CLICK_GRACE_MS) ) return;
        return setFxOpen(this._fxOpen === kind ? null : kind);
      }
      if ( event.target.closest(".pat-fx-clear") ) { clearBackdropFx(); return; }
      // PAT-90: the Ambience list (for the active backdrop): a playlist sound, none, or a file of your own
      // PAT-96a: the entrance sound (played once when the backdrop appears): the clapperboard beside a sound, Browse, None
      const once = event.target.closest(".pat-amb-cue");
      if ( once ) { toggleBackdropEntranceSound({ src: once.dataset.src, name: once.dataset.name }); return; }
      if ( event.target.closest(".pat-amb-once-none") ) { setBackdropEntranceSound(null); return; }
      if ( event.target.closest(".pat-amb-once-browse") ) {
        const cur = backdropEntranceSound(getState());
        const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
        new FP({ type: "audio", current: cur?.src ?? "", callback: path => setBackdropEntranceSound({ src: path, name: fileName(path) }) }).render(true);
        return;
      }
      const amb = event.target.closest(".pat-amb-pick");
      if ( amb ) { setBackdropAmbient({ src: amb.dataset.src, name: amb.dataset.name, volume: backdropAmbient(getState())?.volume ?? 0.5 }); return; }
      if ( event.target.closest(".pat-amb-none") ) { setBackdropAmbient(null); return; }
      if ( event.target.closest(".pat-amb-browse") ) {
        const cur = backdropAmbient(getState());
        const FP = foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
        new FP({ type: "audio", current: cur?.src ?? "", callback: path => setBackdropAmbient({ src: path, name: fileName(path), volume: cur?.volume ?? 0.5 }) }).render(true);
        return;
      }
      const cue = event.target.closest(".pat-fx-cue");              // PAT-96: this degree in or out of the backdrop's entrance
      if ( cue ) { toggleBackdropEntrance(cue.dataset.actionFx, Number(cue.dataset.degree)); return; }
      const act = event.target.closest(".pat-fx-action-degree, .pat-fx-action");
      if ( act?.classList.contains("pat-off") ) { ui.notifications.info(loc("Fx.NeedLive")); return; }   // the list is open to set an entrance: nothing plays until the stage shows
      if ( act?.classList.contains("pat-fx-action") ) this.#shutSub(act.closest(".pat-fx-row"));   // PAT-67g: a click on the row's name closes its degrees until the mouse leaves the row
      if ( act ) { triggerBackdropAction(act.dataset.actionFx, Number(act.dataset.degree) || 2); return; }   // PAT-67a: the list stays open, to play another
      const stop = event.target.closest(".pat-range-stop");           // Distance: a click on a stop moves the nearer handle there
      if ( stop ) {
        const r = stop.closest(".pat-range"), k = Number(stop.dataset.k);
        let lo = Number(r.dataset.lo), hi = Number(r.dataset.hi);
        if ( k < lo ) lo = k; else if ( k > hi ) hi = k;              // outside: that end stretches to it
        else if ( (k === lo) || (k === hi) ) lo = hi = k;              // on an end: the stretch closes onto that one stop
        else if ( (k - lo) <= (hi - k) ) lo = k; else hi = k;          // inside: the nearer end comes in (a tie: the far end)
        this.#setRange(r, lo, hi);
        return;
      }
      const popt = event.target.closest(".pat-panel-opt");           // PAT-67c/d: a panel filter's button (applies at once, the panel stays open)
      if ( popt ) {
        const key = popt.dataset.fx, part = popt.dataset.part;
        const cur = parseChoice(key, backdropFx(getState())[key] ?? lastChoice(key));
        const spec = PANELS[key].parts.find(p => p.key === part);
        let val = popt.dataset.value;
        if ( spec?.multi ) {                                         // a toggle in a set: on or off, but at least one stays on
          const set = [].concat(cur[part] ?? []).map(String);
          val = set.includes(val) ? (set.length > 1 ? set.filter(x => x !== val) : set) : [...set, val];
        }
        const next = { ...cur, [part]: val };
        for ( const p of PANELS[key].parts ) if ( p.resetOn === part ) next[p.key] = "";   // e.g. a new Blur type starts at its first option
        const v = choiceValue(key, next);
        rememberChoice(key, v);
        this._panelHold = key; this._panelHoldPin = !!popt.closest(".pat-fx-row")?.classList.contains("pat-fx-pinrow");   // its panel stays open through the redraw
        setBackdropFx(key, v);
        return;
      }
      const snd = event.target.closest(".pat-fx-sound");             // PAT-93: a filter's own sound on / off (this backdrop)
      if ( snd ) { toggleBackdropFxSound(snd.dataset.fx); return; }
      const deg = event.target.closest(".pat-fx-degree");
      if ( deg ) { toggleBackdropFx(deg.dataset.fx, Number(deg.dataset.degree)); return; }
      const item = event.target.closest(".pat-fx-item");
      if ( item ) this.#shutSub(item.closest(".pat-fx-row"));       // PAT-67g: toggling from the row's name closes its degrees or panel until the mouse leaves the row
      if ( item && isPanelFx(item.dataset.fx) ) { if ( !item.disabled ) { const k = item.dataset.fx; setBackdropFx(k, backdropFx(getState())[k] ? null : lastChoice(k)); } return; }   // on with the last settings, or off
      if ( item ) { if ( !item.disabled ) toggleBackdropFx(item.dataset.fx); return; }
      if ( this._fxOpen && !event.target.closest(".pat-fx-menu.open") ) setFxOpen(null);
    });
    content.addEventListener("keydown", event => { if ( (event.key === "Escape") && this._fxOpen ) setFxOpen(null); });
    // Distance: dragging a half-knob along its slider. It snaps to the stops as it moves (only the picture changes while
    // dragging, so nothing redraws under the mouse) and applies on release. The ends can't cross. When both sit on one
    // stop, the way the drag first goes picks the end: left moves the far end, right the near end.
    content.addEventListener("pointerdown", event => {
      const knob = event.target.closest?.(".pat-range-knob");
      if ( !knob || (event.button !== 0) ) return;
      event.preventDefault(); event.stopPropagation();
      let r = knob.closest(".pat-range"), row = r.closest(".pat-fx-row");
      const key = r.dataset.fx, part = r.dataset.part, pin = row?.classList.contains("pat-fx-pinrow");
      const n = Number(r.dataset.n), start = { lo: Number(r.dataset.lo), hi: Number(r.dataset.hi) };
      this._panelHold = key; this._panelHoldPin = !!pin;              // a redraw during the drag keeps this panel open
      // Backstage may redraw during the drag (a state change arriving): carry on with the new slider for the same filter.
      const live = () => {
        if ( r.isConnected ) return r;
        const again = this.element?.querySelector(`.pat-fx-menu.open .pat-fx-row${pin ? ".pat-fx-pinrow" : ":not(.pat-fx-pinrow)"} .pat-range[data-fx="${key}"][data-part="${part}"]`);
        if ( again ) { r = again; again.closest(".pat-fx-row")?.classList.add("pat-hold"); drawRange(r, cur.lo, cur.hi); }
        return r;
      };
      let end = (start.lo === start.hi) ? null : knob.dataset.end, cur = { ...start };
      const x0 = event.clientX;
      row?.classList.add("pat-hold");                                // the panel stays open while dragging, wherever the mouse goes
      // The drag's moves and release are heard on the whole window (not by pointer capture, which doesn't always take).
      const stopAt = x => { const b = live().querySelector(".pat-range-track").getBoundingClientRect(); return b.width > 0 ? Math.round(Math.max(0, Math.min(1, (x - b.left) / b.width)) * (n - 1)) : null; };
      const move = ev => {
        if ( !end ) { if ( Math.abs(ev.clientX - x0) < 3 ) return; end = ev.clientX < x0 ? "lo" : "hi"; }   // together: the direction decides
        const k = stopAt(ev.clientX);
        if ( k === null ) return;                                      // the slider isn't on screen this moment
        cur = end === "lo" ? { lo: Math.min(k, cur.hi), hi: cur.hi } : { lo: cur.lo, hi: Math.max(k, cur.lo) };
        drawRange(live(), cur.lo, cur.hi);
      };
      const up = () => {
        window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true);
        if ( (cur.lo !== start.lo) || (cur.hi !== start.hi) ) this.#setRange(live(), cur.lo, cur.hi);
        else if ( !this._panelHold ) row?.classList.remove("pat-hold");
      };
      window.addEventListener("pointermove", move, true); window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
    });

    // The list scrolls, so each row's degree submenu is placed on screen beside the row when hovered.
    /** Which row a submenu belongs to: its filter or effect, and whether it's the On now copy. */
    const rowId = row => { const it = row?.querySelector(":scope > .pat-fx-item, :scope > .pat-fx-action"); return it ? `${it.dataset.fx ?? it.dataset.actionFx}|${row.classList.contains("pat-fx-pinrow")}` : null; };
    const placeSub = (row, { fresh = false } = {}) => {
      const sub = row?.querySelector(".pat-fx-sub");
      if ( !sub ) return;
      // A scroll only places it afresh if the row really moved (a redraw putting the list back where it was scrolled to
      // fires a scroll too, and must keep the panel where it is).
      if ( fresh && (this._placed?.id === rowId(row)) && (Math.abs(row.getBoundingClientRect().top - (this._placed.rowTop ?? -1e9)) < 1) ) fresh = false;
      sub.style.left = "0px"; sub.style.top = "0px";
      // The same row's panel keeps the width it opened with too (it only ever loses rows at the bottom): a narrower panel
      // would otherwise slide its buttons sideways, since it hangs off the list's left edge.
      const same = !fresh && rowId(row) && (this._placed?.id === rowId(row));
      sub.style.minWidth = same && this._placed.width ? `${this._placed.width}px` : "";
      const origin = sub.getBoundingClientRect();           // where 0,0 lands (Foundry windows can shift fixed boxes)
      const r = row.getBoundingClientRect();
      sub.style.left = `${r.left - origin.left - sub.offsetWidth}px`;
      sub.dataset.side = "left";                            // Backstage's lists open to the left of their rows (PAT-41b: the duration buttons' order)
      // Beside its row, but pushed up (or down) so it stays inside the Backstage window (which cuts off anything past its edges).
      const box = this.#bounds(row);
      let top = Math.max(box.top + 6, Math.min(r.top - 4, box.bottom - 6 - sub.offsetHeight));
      // The same row's submenu placed again (a redraw after a click, the mouse moving inside it) stays where it is while it
      // still fits, so a panel that gets shorter (Birds' Colour going for a special bird) doesn't slide under the mouse.
      // A different row, or the list scrolling, places it afresh.
      const id = rowId(row);
      if ( !fresh && id && (this._placed?.id === id) ) top = Math.max(box.top + 6, Math.min(this._placed.top, box.bottom - 6 - sub.offsetHeight));
      this._placed = id ? { id, top, width: sub.offsetWidth, rowTop: r.top } : null;
      sub.style.top = `${top - origin.top}px`;
    };
    this._placeSub = placeSub;
    content.addEventListener("pointermove", event => { this._mouseAt = { x: event.clientX, y: event.clientY }; }, { passive: true });
    content.addEventListener("pointerover", event => {
      const row = event.target.closest?.(".pat-fx-row");
      // PAT-67g: once the mouse is outside the row whose name was clicked, it has left, so that row's submenu opens on hover
      // again. By position, not by events: after a click the list redraws under the mouse, and the browser's reports of
      // entering and leaving the new row don't match where the mouse really is.
      if ( this._subShut ) {
        const { key, pin } = this._subShut;
        const it = content.querySelector(`.pat-fx-menu.open .pat-fx-list > .pat-fx-row${pin ? ".pat-fx-pinrow" : ":not(.pat-fx-pinrow)"} > :is(.pat-fx-item[data-fx="${key}"], .pat-fx-action[data-action-fx="${key}"])`);
        const b = it?.getBoundingClientRect();
        const inside = !!b && (b.width > 0) && (event.clientX >= b.left) && (event.clientX <= b.right) && (event.clientY >= b.top) && (event.clientY <= b.bottom);
        if ( !inside ) { this._subShut = null; for ( const el of content.querySelectorAll(".pat-fx-row.pat-sub-shut") ) el.classList.remove("pat-sub-shut"); }
      }
      placeSub(row);
      const pk = row?.querySelector(":scope > .pat-fx-item")?.dataset.fx;
      // Only the row under the mouse shows its submenu: entering a row releases any other row's held panel at once
      // (each row has its own release timer, so entering another row doesn't cancel this one's).
      if ( row ) {
        const id = rowId(row);
        clearTimeout((this._holdOffs ??= new Map()).get(id)); this._holdOffs.delete(id);
        for ( const other of row.closest(".pat-fx-list")?.querySelectorAll(":scope > .pat-fx-row.pat-hold") ?? [] ) if ( other !== row ) other.classList.remove("pat-hold");
        if ( this._panelHold && (this._panelHold !== pk) ) this._panelHold = null;
      }
      if ( pk && isPanelFx(pk) ) { this._panelHold = pk; this._panelHoldPin = row.classList.contains("pat-fx-pinrow"); }   // PAT-67c/d: its panel survives the redraw a click causes (the On now copy or the one in its group)
    });
    content.addEventListener("pointerout", event => {
      const row = event.target.closest?.(".pat-fx-row");
      if ( !row || row.contains(event.relatedTarget) ) return;
      const pk = row.querySelector(":scope > .pat-fx-item")?.dataset.fx, id = rowId(row);
      // Left the row: its panel lets go after a short grace, and only if the mouse isn't over the row by then. A redraw
      // (a click in the panel changing the stage) replaces the row under the mouse, which the browser reports as leaving
      // the old one: the new one is still under the mouse, so the panel stays.
      const timers = (this._holdOffs ??= new Map());
      clearTimeout(timers.get(id));
      timers.set(id, setTimeout(() => {
        timers.delete(id);
        const now = [...(this.element?.querySelectorAll(".pat-fx-menu.open .pat-fx-row") ?? [])].find(r => rowId(r) === id);
        // Where the mouse last was, against the row and its panel as they are now (the browser's own hover state isn't
        // brought up to date after a redraw until the mouse moves again).
        const at = this._mouseAt, inside = el => { const b = el?.getBoundingClientRect(); return !!b && !!at && b.width > 0 && (at.x >= b.left) && (at.x <= b.right) && (at.y >= b.top) && (at.y <= b.bottom); };
        if ( now && (inside(now.querySelector(":scope > .pat-fx-item")) || inside(now.querySelector(":scope > .pat-fx-sub"))) ) return;
        if ( pk && isPanelFx(pk) && (this._panelHold === pk) ) this._panelHold = null;
        now?.classList.remove("pat-hold"); row.classList.remove("pat-hold");
        if ( this._subShut && (`${this._subShut.key}|${this._subShut.pin}` === id) ) { this._subShut = null; now?.classList.remove("pat-sub-shut"); row.classList.remove("pat-sub-shut"); }   // PAT-67g: it left: hovering the row opens it again
        if ( this._placed?.id === id ) this._placed = null;             // next time it's placed afresh
      }, 300));
    });
    content.addEventListener("scroll", event => {
      if ( event.target.classList?.contains("pat-fx-list") ) placeSub(event.target.querySelector(".pat-fx-row:hover"), { fresh: true });
      this.#rememberScroll(event.target);
    }, true);

    // Like the Clear menu: resting 100 ms on Filters or Effects opens it; leaving it closes it after a short grace
    // (moving between effects and into their degrees stays inside, so it stays open while you tick).
    let fxOpenTimer = null, fxCloseTimer = null;
    content.addEventListener("pointerover", event => {
      const m = event.target.closest?.(".pat-fx-menu");
      if ( !m ) return;
      const kind = m.dataset.fxKind;
      if ( this._fxOpen === kind ) { clearTimeout(fxCloseTimer); return; }
      if ( m.querySelector(".pat-fx-toggle")?.disabled ) return;
      if ( this._typingInMenu() ) return;                       // another list (Filters, Effects, Ambience or Emotion) is being searched: leave it (PAT-98)
      clearTimeout(fxOpenTimer);
      fxOpenTimer = setTimeout(() => { clearTimeout(fxCloseTimer); setFxOpen(kind); fxHoverAt = performance.now(); }, 100);
    });
    content.addEventListener("pointerout", event => {
      const m = event.target.closest?.(".pat-fx-menu");
      if ( !m || m.contains(event.relatedTarget) ) return;
      clearTimeout(fxOpenTimer);
      if ( m.dataset.fxKind !== this._fxOpen ) return;
      if ( searchInUse(m) ) return;                             // typing a search: it stays open
      fxCloseTimer = setTimeout(() => setFxOpen(null), 250);
    });

    // PAT-71f: drag to reorder (the pinned default can't move and nothing goes in front of it).
    let dragId = null;
    let marker = null;
    const clear = () => { marker?.remove(); marker = null; };
    const indexAt = (rowEl, x) => [...rowEl.querySelectorAll(".pat-bdthumb:not(.pinned)")]
      .filter(el => el.dataset.bd !== dragId)
      .filter(el => { const r = el.getBoundingClientRect(); return (r.left + (r.width / 2)) < x; }).length;
    content.addEventListener("dragstart", event => {
      const t = event.target.closest?.(".pat-bdthumb");
      if ( !t || t.classList.contains("pinned") ) return;
      dragId = t.dataset.bd;
      event.dataTransfer.setData("text/plain", dragId);
      event.dataTransfer.setData(BACKDROP_DRAG_TYPE, dragId);   // so the spots don't take it for a dragged actor (PAT-65l)
      event.dataTransfer.effectAllowed = "move";
    });
    content.addEventListener("dragover", event => {
      const rowEl = event.target.closest?.(".pat-bd-row");
      if ( !rowEl || !dragId ) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const others = [...rowEl.querySelectorAll(".pat-bdthumb:not(.pinned)")].filter(el => el.dataset.bd !== dragId);
      const i = indexAt(rowEl, event.clientX);
      marker ??= Object.assign(document.createElement("div"), { className: "pat-bd-marker" });
      if ( i < others.length ) rowEl.insertBefore(marker, others[i]);
      else rowEl.append(marker);
    });
    content.addEventListener("drop", event => {
      const rowEl = event.target.closest?.(".pat-bd-row");
      if ( !rowEl || !dragId ) return;
      event.preventDefault();
      clear();
      const id = dragId;
      dragId = null;
      // indexAt counts the others before the pointer; convert to a position in the full list.
      const st = getState();
      const others = st.backdrops.filter(b => b.id !== id);
      const i = indexAt(rowEl, event.clientX);
      const target = i < others.length ? st.backdrops.indexOf(others[i]) : st.backdrops.length;
      moveBackdrop(id, target);
    });
    content.addEventListener("dragend", () => { dragId = null; clear(); });
  }

  /** The area floating menus must stay inside: the Backstage window (it clips them), within the screen. */
  /** PAT-67g: a click on a Filters or Effects row's name closes that row's submenu (degrees or panel) while the mouse stays on the row. */
  #shutSub(row) {
    const it = row?.querySelector(":scope > .pat-fx-item, :scope > .pat-fx-action");
    if ( !it ) return;
    const key = it.dataset.fx ?? it.dataset.actionFx, pin = row.classList.contains("pat-fx-pinrow");
    this._subShut = { key, pin };
    if ( this._panelHold === key ) this._panelHold = null;       // a panel filter's panel isn't held open through the redraw
    row.classList.remove("pat-hold");
    row.classList.add("pat-sub-shut");
  }

  #bounds(el) {
    const win = el?.closest?.(".application, .app, .window-app") ?? this.element;
    const r = win?.getBoundingClientRect?.() ?? { top: 0, bottom: window.innerHeight };
    return { top: Math.max(0, r.top), bottom: Math.min(window.innerHeight, r.bottom) };
  }

  /**
   * PAT-44a: the Emotion dropdown for the selected puppet. Emotions are grouped by strength: a group's row
   * picks its main emotion, and hovering it opens the group (mildest to strongest) in a submenu. Top-level rows
   * A to Z by shown name, <clear> first.
   */
  /**
   * 1× on the selected puppet (PAT-41b): plays now; while paused it waits for Resume; with the emotion icon off it waits for
   * the icon. `keepIfNotShown`: the name click, which pins the emotion instead when there is nothing on screen to play it on.
   */
  async #once(emotion, { keepIfNotShown = false } = {}) {
    const id = this.selected;
    const result = await playEmotionOnce(id, emotion);
    if ( result === "queued" ) ui.notifications.info(loc("EmotionMode.OnceQueued"));
    else if ( result === "staged" ) warnEmotionsOff(id);
    else if ( result === "notOnScreen" ) { if ( keepIfNotShown ) setPuppet(id, { emotion }); else ui.notifications.info(loc("EmotionMode.NotOnStage")); }
  }

  #emotionMenu(sel) {
    const timer = sel.hold ? `<span class="pat-emo-timer" data-hold="${sel.hold}" data-until="${sel.until ?? ""}"><i class="fa-solid fa-stopwatch" inert></i> <span class="pat-emo-timer-text">${timeLeft(sel)}</span></span>` : "";
    return emotionMenuHTML(sel.once || sel.emotion || "", { open: !!this._emoOpen, modes: true, timer: sel.once ? "" : timer, search: "bs-emo" });   // a waiting 1× shows as the emotion (PAT-35e)   // PAT-41b: pin / stopwatch / 1× on every emotion
  }

  /**
   * PAT-67: the Effects dropdown for the active backdrop. It stays open while effects are ticked (the
   * window redraws on each change, so its open state is kept here) and closes on a click elsewhere or Esc.
   */
  #fxMenu(state) {
    const ICONS = { tintRed: "fa-droplet", tintWarm: "fa-temperature-high", tintCool: "fa-temperature-low", tintBlue: "fa-droplet", tintGreen: "fa-droplet", darken: "fa-moon", saturate: "fa-palette", contrast: "fa-sliders",
      flashback: "fa-film", bloom: "fa-sun", underwater: "fa-water", sunbeams: "fa-cloud-sun", dust: "fa-braille", fog: "fa-cloud", ghostFog: "fa-ghost", smoke: "fa-smog", rain: "fa-cloud-rain", thunder: "fa-cloud-bolt",
      snow: "fa-snowflake", flurry: "fa-icicles", windy: "fa-wind", petals: "fa-spa", leaves: "fa-leaf", fire: "fa-fire", ash: "fa-fire-flame-simple", fireflies: "fa-bug", vignette: "fa-circle-half-stroke", blur: "fa-droplet-slash", birds: "fa-crow", butterflies: "fa-feather", fairies: "fa-wand-sparkles" };
    const active = !!state.activeBackdrop;
    const playable = (state.stage === "showing") || isPreviewOn();   // PAT-67a: effects play on a showing stage (or in Sneak Peek), backdrop or not
    if ( (this._fxOpen === "filters") && !active ) this._fxOpen = null;
    if ( (this._fxOpen === "effects") && !(playable || active) ) this._fxOpen = null;   // PAT-96: with a backdrop it opens to set its entrance, live or not
    const on = backdropFx(state);
    const soundOff = backdropFxSoundOff(state);                     // PAT-93: the filters whose own sound is off on this backdrop
    const degreeName = (k, d) => loc(`Fx.Degree.${k}.${d}`);
    // The menu groups the effects (each A to Z by its shown name); the drawing order stays BACKDROP_FX's (tints under particles).
    const GROUPS = {
      Environment: ["petals", "dust", "leaves", "fog", "rain", "snow", "thunder", "flurry", "sunbeams", "underwater", "windy"],
      Creatures: ["birds", "butterflies", "fairies", "fireflies"],
      Fx: ["ash", "blur", "bloom", "fire", "flashback", "ghostFog", "smoke", "vignette"],
      Color: ["tintBlue", "tintCool", "darken", "tintGreen", "tintRed", "tintWarm", "saturate", "contrast"]
    };
    // A to Z by shown name, a leading "(…)" left out: "(De)Saturate" sorts as "Saturate".
    const sortName = k => loc(`Fx.${k}`).replace(/^\([^)]*\)/, "");
    const az = keys => [...keys].sort((a, b) => sortName(a).localeCompare(sortName(b), game.i18n.lang));
    const grouped = new Set(Object.values(GROUPS).flat());
    const ungrouped = BACKDROP_FX.filter(k => !grouped.has(k));   // a new effect not yet placed still shows (in FX)
    GROUPS.Fx.push(...ungrouped);
    const row = k => {
      if ( isPanelFx(k) ) return panelRow(k, on[k], ICONS[k]);
      const name = loc(`Fx.${k}`);
      const d = on[k] ?? 0;
      // Hover opens the degrees (one at a time; clicking one ticks the effect at that degree).
      const sub = Array.from({ length: fxDegrees(k) }, (_, i) => i + 1).map(n => `<button type="button" class="pat-fx-degree ${d === n ? "on" : ""}" data-fx="${k}" data-degree="${n}"
        role="menuitemradio" aria-checked="${d === n}"><i class="fa-solid ${d === n ? "fa-circle-dot" : "fa-circle"} pat-fx-check" inert></i> ${esc(degreeName(k, n))}</button>`).join("")
        // PAT-93: a filter with its own sound: switch it on or off for this backdrop (on by default)
        + (hasFilterSound(k) ? (() => {
          const on = !soundOff[k];
          return `<button type="button" class="pat-fx-sound ${on ? "on" : ""}" data-fx="${k}" role="menuitemcheckbox" aria-checked="${on}">
            <i class="fa-solid ${on ? "fa-volume-high" : "fa-volume-xmark"} pat-fx-check" inert></i> ${esc(loc(on ? "Fx.SoundOn" : "Fx.SoundOff"))}</button>`;
        })() : "");
      return `<div class="pat-fx-row">
        <button type="button" class="pat-fx-item ${d ? "on" : ""}" data-fx="${k}" role="menuitemcheckbox" aria-checked="${!!d}">
          <i class="fa-regular ${d ? "fa-square-check" : "fa-square"} pat-fx-check" inert></i>
          <i class="fa-solid ${ICONS[k]} pat-fx-icon pat-fx-${k}" inert></i> ${esc(name)}${d && ((d !== fxDefaultDegree(k)) || fxDegreeAlwaysShown(k)) ? `<span class="pat-fx-deg">${esc(degreeName(k, d))}</span>` : ""}${(d && hasFilterSound(k)) ? `<i class="fa-solid ${soundOff[k] ? "fa-volume-xmark off" : "fa-volume-high"} pat-fx-snd" data-tooltip="${esc(loc(soundOff[k] ? "Fx.SoundOff" : "Fx.SoundOn"))}"></i>` : ""}
          <i class="fa-solid fa-caret-left pat-fx-more" inert></i></button>
        <div class="pat-fx-sub" role="menu">${sub}</div>
      </div>`;
    };
    const items = Object.entries(GROUPS).map(([g, keys]) =>
      `<div class="pat-fx-sep">${loc(`Fx.Group.${g}`)}</div>${az(keys.filter(k => BACKDROP_FX.includes(k))).map(row).join("")}`).join("");
    // PAT-67: "On now" first: the filters on this backdrop again (they stay ticked in their groups too), in the list's
    // order. While the list is open it keeps the ones it opened with (one switched off stays, unticked, until next time).
    if ( this._fxPinned && (this._fxPinned.bd !== state.activeBackdrop) ) this._fxPinned = pinnedNow(state);   // another backdrop: its filters
    const pinSet = new Set(((this._fxOpen === "filters") && this._fxPinned ? this._fxPinned : pinnedNow(state)).keys);
    const listOrder = Object.values(GROUPS).flatMap(keys => az(keys.filter(k => BACKDROP_FX.includes(k))));
    const pinRows = listOrder.filter(k => pinSet.has(k)).map(k => row(k).replace(`<div class="pat-fx-row">`, `<div class="pat-fx-row pat-fx-pinrow">`)).join("");
    const onNow = pinRows ? `<div class="pat-fx-sep pat-fx-onnow">${loc("Fx.Group.OnNow")}</div>${pinRows}` : "";
    // PAT-67a: one-time actions, no checkbox: click plays it once for everyone (middle degree), or hover for a degree.
    const AICONS = { earthquake: "fa-house-crack", jiggle: "fa-water", blood: "fa-droplet", flash: "fa-burst", lightning: "fa-bolt-lightning", shockwave: "fa-bullseye", spiritSwirl: "fa-hurricane" };
    // PAT-96: the active backdrop's entrance, one-time effects it plays once when it appears: the clapperboard beside each
    // degree's play button sets it (live or not); the ones set are repeated at the top, like Filters' On now.
    const entrance = active ? backdropEntrance(state) : {};
    const playTip = esc(loc(playable ? "Fx.ActionTip" : "Fx.NeedLive"));
    const off = playable ? "" : "pat-off";
    const actionRow = (k, pin = false) => {
      const cue = entrance[k];
      const sub = [1, 2, 3].map(n => {
        const on = cue === n, tip = esc(loc(on ? "Fx.CueOnTip" : "Fx.CueTip"));
        return `<div class="pat-fx-act-line ${active ? "cue" : ""}"><button type="button" class="pat-fx-action-degree ${off}" data-action-fx="${k}" data-degree="${n}" ${playable ? "" : `data-tooltip="${playTip}"`}>
          <i class="fa-solid fa-play pat-fx-check" inert></i> ${esc(degreeName(k, n))}</button>${active ? `<button type="button" class="pat-fx-cue ${on ? "on" : ""}" data-action-fx="${k}" data-degree="${n}"
          data-tooltip="${tip}" aria-label="${tip}" aria-pressed="${on}">${clapperIcon()}</button>` : ""}</div>`;
      }).join("");
      return `<div class="pat-fx-row ${pin ? "pat-fx-pinrow" : ""}">
        <button type="button" class="pat-fx-action ${off}" data-action-fx="${k}" ${(pin && cue) ? `data-degree="${cue}"` : ""} data-tooltip="${playTip}">
          <i class="fa-solid fa-bolt pat-fx-check" inert></i>
          <i class="fa-solid ${AICONS[k]} pat-fx-icon pat-fx-${k}" inert></i> ${esc(loc(`Fx.${k}`))}${(cue && (cue !== 2)) ? `<span class="pat-fx-deg">${esc(degreeName(k, cue))}</span>` : ""}${cue ? `${clapperIcon("pat-fx-cued")}` : ""}
          <i class="fa-solid fa-caret-left pat-fx-more" inert></i></button>
        <div class="pat-fx-sub" role="menu">${sub}</div>
      </div>`;
    };
    // While the list is open the top keeps the effects it opened with (one taken out stays, without its clapperboard), so nothing moves under the mouse.
    if ( this._cuePinned && (this._cuePinned.bd !== state.activeBackdrop) ) this._cuePinned = cueNow(state);
    const cueKeys = ((this._fxOpen === "effects") && this._cuePinned ? this._cuePinned : cueNow(state)).keys.filter(k => BACKDROP_ACTIONS.includes(k));
    const cueRows = active ? az(cueKeys).map(k => actionRow(k, true)).join("") : "";
    const actions = (cueRows ? `<div class="pat-fx-sep pat-fx-onnow" data-tooltip="${esc(loc("Fx.Group.EntranceTip"))}">${loc("Fx.Group.Entrance")}</div>${cueRows}<div class="pat-fx-sep">${loc("Fx.Group.PlayNow")}</div>` : "")
      + az(BACKDROP_ACTIONS).map(k => actionRow(k)).join("");
    const cueList = az(Object.keys(entrance).filter(k => BACKDROP_ACTIONS.includes(k))).map(k => entranceName(k, entrance[k])).join(", ");
    const count = Object.keys(on).length ? ` (${Object.keys(on).length})` : "";
    const menu = (kind, enabled, why, icon, label, list) => `<div class="pat-fx-menu ${this._fxOpen === kind ? "open" : ""}" data-fx-kind="${kind}">
      <button type="button" class="pat-fx-toggle" ${enabled ? "" : "disabled"} aria-haspopup="menu" aria-expanded="${this._fxOpen === kind}"
        ${enabled ? "" : `data-tooltip="${esc(why)}"`}>${icon} ${label} <i class="fa-solid fa-caret-down" inert></i></button>
      <div class="pat-fx-list" role="menu">${list}</div>
    </div>`;
    const FILTERS_ICON = filtersIcon("menu");
    // PAT-90: the Ambience list for the active backdrop: a volume slider, a file of your own, none; then every sound in
    // the world's playlists, by playlist (searchable).
    const amb = active ? backdropAmbient(state, state.activeBackdrop) : null;
    const lists = (game.playlists?.contents ?? []).map(pl => ({ pl, sounds: pl.sounds.contents.filter(sd => sd.path) })).filter(x => x.sounds.length);
    const once = active ? backdropEntranceSound(state, state.activeBackdrop) : null;   // PAT-96a: played once when it appears
    const ambRow = (src, name, id) => {
      const on = amb?.src === src, cued = once?.src === src, tip = esc(loc(cued ? "Fx.CueOnTip" : "Fx.CueTip"));
      return `<div class="pat-fx-row pat-amb-line"><button type="button" class="pat-fx-item pat-amb-pick ${on ? "on" : ""}" data-amb="${esc(id)}" data-src="${esc(src)}" data-name="${esc(name)}" role="menuitemradio" aria-checked="${on}">
        <i class="fa-regular ${on ? "fa-circle-dot" : "fa-circle"} pat-fx-check" inert></i> <i class="fa-solid fa-music pat-fx-icon" inert></i> <span class="pat-amb-name" data-tooltip="${esc(name)}">${esc(name)}</span></button><button type="button" class="pat-amb-cue ${cued ? "on" : ""}" data-src="${esc(src)}" data-name="${esc(name)}"
        data-tooltip="${tip}" aria-label="${tip}" aria-pressed="${cued}">${clapperIcon()}</button></div>`;
    };
    const inLists = src => lists.some(x => x.sounds.some(sd => sd.path === src));
    const own = [...(amb && !inLists(amb.src) ? [amb] : []), ...(once && !inLists(once.src) && (once.src !== amb?.src) ? [once] : [])];
    const ownFile = own.length ? `<div class="pat-fx-sep">${loc("Ambience.OwnFile")}</div>${own.map((a, i) => ambRow(a.src, a.name, i ? "file-once" : "file")).join("")}` : "";
    const onceTop = `<div class="pat-fx-sep pat-amb-once-sep" data-tooltip="${esc(loc("Ambience.OnceTip"))}">${clapperIcon()} ${loc("Ambience.Once")}</div>
      <div class="pat-amb-top pat-amb-once">
        <div class="pat-amb-once-name">${once ? `<i class="fa-solid fa-music" inert></i> <span class="pat-amb-name" data-tooltip="${esc(once.name)}">${esc(once.name)}</span>` : `<span class="pat-amb-empty">${loc("Ambience.OnceEmpty")}</span>`}</div>
        <label class="pat-amb-vol" data-tooltip="${esc(loc("Ambience.OnceVolume"))}"><i class="fa-solid fa-volume-low" inert></i>
          <input type="range" class="pat-amb-once-volume" min="0" max="100" step="5" value="${Math.round((once?.volume ?? 0.8) * 100)}" ${once ? "" : "disabled"} aria-label="${esc(loc("Ambience.OnceVolume"))}">
          <i class="fa-solid fa-volume-high" inert></i></label>
        <div class="pat-amb-btns"><button type="button" class="pat-amb-once-browse"><i class="fa-solid fa-folder-open" inert></i> ${loc("Ambience.Browse")}</button>
          <button type="button" class="pat-amb-once-none" ${once ? "" : "disabled"}><i class="fa-solid fa-volume-xmark" inert></i> ${loc("Ambience.None")}</button></div>
      </div>`;
    const ambList = `${searchBoxHTML("bs-amb")}<div class="pat-amb-top">
        <label class="pat-amb-vol" data-tooltip="${esc(loc("Ambience.Volume"))}"><i class="fa-solid fa-volume-low" inert></i>
          <input type="range" class="pat-amb-volume" min="0" max="100" step="5" value="${Math.round((amb?.volume ?? 0.5) * 100)}" ${amb ? "" : "disabled"} aria-label="${esc(loc("Ambience.Volume"))}">
          <i class="fa-solid fa-volume-high" inert></i></label>
        <div class="pat-amb-btns"><button type="button" class="pat-amb-browse"><i class="fa-solid fa-folder-open" inert></i> ${loc("Ambience.Browse")}</button>
          <button type="button" class="pat-amb-none" ${amb ? "" : "disabled"}><i class="fa-solid fa-volume-xmark" inert></i> ${loc("Ambience.None")}</button></div>
      </div>${onceTop}${ownFile}${lists.map(x => `<div class="pat-fx-sep">${esc(x.pl.name)}</div>${x.sounds.map(sd => ambRow(sd.path, sd.name, sd.id)).join("")}`).join("")}
      ${lists.length ? "" : `<p class="pat-amb-empty">${loc("Ambience.NoPlaylists")}</p>`}`;
    return `<div class="pat-fx-btns">
      ${menu("ambience", active, loc("Fx.NeedBackdrop"), (amb && !backdropAmbientOff(state, state.activeBackdrop))
        ? `<i class="fa-solid fa-volume-high pat-amb-state" inert></i>`                    // PAT-90: something plays
        : `<i class="fa-solid fa-volume-xmark pat-amb-state pat-amb-silent" inert></i>`,          // nothing plays (none, or silenced): crossed out and greyed
        loc("Ambience.Button") + (once ? ` ${clapperIcon("pat-fx-cue-mark", `data-tooltip="${esc(loc("Fx.CueMark", { list: loc("Fx.CueSound", { name: once.name }) }))}"`)}` : ""), ambList)}
      ${menu("filters", active, loc("Fx.NeedBackdrop"), FILTERS_ICON, `${loc("Fx.Button")}${count}`,
        `${searchBoxHTML("bs-fx")}<button type="button" class="pat-fx-clear" ${Object.keys(on).length ? "" : "disabled"}><i class="fa-solid fa-broom" inert></i> ${loc("Fx.ClearAll")}</button>${onNow}${items}`)}
      ${menu("effects", playable || active, loc("Fx.NeedLiveOrBackdrop"), `<i class="fa-solid fa-wand-magic-sparkles" inert></i>`,
        loc("Fx.EffectsButton") + (cueList ? ` ${clapperIcon("pat-fx-cue-mark", `data-tooltip="${esc(loc("Fx.CueMark", { list: cueList }))}"`)}` : ""),
        `${searchBoxHTML("bs-act")}${actions}`)}
    </div>`;
  }

  /** Briefly highlight a backdrop thumbnail (just added, or already in the row). */
  flashBackdrop(id) {
    this._pendingBdFlash = id;
    this.#applyBdFlash();
  }

  #applyBdFlash() {
    const id = this._pendingBdFlash;
    const n = id && this.element?.querySelector(`.pat-bdthumb[data-bd="${id}"]`);
    if ( !n ) return;
    n.classList.remove("flash");
    void n.offsetWidth;
    n.classList.add("flash");
  }

  #abort = new AbortController();

  async close(options) {
    clearInterval(this._tick); this._tick = null;
    this.#abort.abort();
    setHover(null);
    // Closed by the GM: stays closed after F5. (A page reload doesn't run this, so an open Backstage reopens.)
    game.settings.set(MOD, "backstageOpen", false);
    return super.close(options);
  }

  /* -------------------------------------------- */
  /*  Drag to arrange (PAT-33, 33a, 33b)          */
  /* -------------------------------------------- */

  #wireDrag(content) {
    let dragId = null;
    let marker = null;
    const clear = () => {
      marker?.remove();
      marker = null;
      for ( const n of content.querySelectorAll(".pat-spot.over, .pat-spot.bad") ) n.classList.remove("over", "bad");
    };
    // Queues build upward, so the insert position is the number of thumbnails below the pointer.
    const indexAt = (spotEl, y) => [...spotEl.querySelectorAll(".pat-thumbwrap")]
      .filter(w => { const r = w.getBoundingClientRect(); return (r.top + (r.height / 2)) > y; }).length;
    const refused = (s, id) => {
      const st = getState();
      return (st.spots[s].length >= SPOT_QUEUE) && !st.spots[s].includes(id);
    };

    content.addEventListener("dragstart", event => {
      const thumb = event.target.closest?.(".pat-thumb");
      if ( !thumb ) return;
      dragId = thumb.dataset.id;
      event.dataTransfer.setData("text/plain", dragId);
      event.dataTransfer.effectAllowed = "move";
    });
    // PAT-65h: a token dragged from the Actor Lineup lands on a spot like a moved puppet.
    const isTokenDrag = event => !dragId && event.dataTransfer?.types?.includes(LINEUP_DRAG_TYPE);
    // PAT-65l: a Foundry drag (an actor from Quick Insert, the Actors sidebar or a compendium window). What it is can only
    // be read on drop, so the marker shows for any of them and something that isn't a creature is refused then.
    const isDocDrag = event => !dragId && !isTokenDrag(event) && !event.dataTransfer?.types?.includes(BACKDROP_DRAG_TYPE)
      && event.dataTransfer?.types?.includes("text/plain");
    content.addEventListener("dragover", event => {
      const spotEl = event.target.closest?.(".pat-spot");
      const tokenDrag = isTokenDrag(event) || isDocDrag(event);
      if ( !spotEl || (!dragId && !tokenDrag) ) return;
      event.preventDefault();
      const s = Number(spotEl.dataset.spot);
      const bad = refused(s, dragId ?? "");
      for ( const n of content.querySelectorAll(".pat-spot.over, .pat-spot.bad") ) if ( n !== spotEl ) n.classList.remove("over", "bad");
      spotEl.classList.toggle("over", !bad);
      spotEl.classList.toggle("bad", bad);
      marker ??= document.createElement("div");
      marker.className = `pat-drop-marker${bad ? " bad" : ""}`;
      const queue = spotEl.querySelector(".pat-queue");
      const wraps = [...queue.querySelectorAll(".pat-thumbwrap")];
      const i = indexAt(spotEl, event.clientY);
      if ( i < wraps.length ) queue.insertBefore(marker, wraps[i]);
      else queue.insertBefore(marker, queue.querySelector(".pat-spot-add"));   // under the + tile (PAT-34h), at the top of the queue
      event.dataTransfer.dropEffect = bad ? "none" : (tokenDrag ? "copy" : "move");
    });
    content.addEventListener("dragleave", event => {
      if ( !content.contains(event.relatedTarget) ) clear();
    });
    content.addEventListener("drop", async event => {
      const spotEl = event.target.closest?.(".pat-spot");
      if ( spotEl && isTokenDrag(event) ) {
        event.preventDefault();
        const s = Number(spotEl.dataset.spot);
        marker?.remove();
        const i = indexAt(spotEl, event.clientY);
        clear();
        if ( refused(s, "") ) return ui.notifications.warn(loc("Notice.SpotFull", { n: s + 1 }));
        const doc = fromUuidSync(event.dataTransfer.getData(LINEUP_DRAG_TYPE), { strict: false });
        const id = doc ? await addPuppet(sourceFromToken(doc)) : null;
        if ( id ) await movePuppet(id, s, i);
        return;
      }
      if ( spotEl && isDocDrag(event) ) {                      // PAT-65l: a dragged actor (creatures only)
        event.preventDefault();
        const s = Number(spotEl.dataset.spot);
        marker?.remove();
        const i = indexAt(spotEl, event.clientY);
        clear();
        let data = null;
        try { data = JSON.parse(event.dataTransfer.getData("text/plain")); } catch(err) { return; }   // not a Foundry drag
        if ( !data?.type ) return;
        if ( refused(s, "") ) return ui.notifications.warn(loc("Notice.SpotFull", { n: s + 1 }));
        const entry = (data.type === "Actor") && data.uuid ? fromUuidSync(data.uuid, { strict: false }) : null;   // a compendium actor: its index entry
        if ( !entry ) return ui.notifications.warn(loc("Notice.DropCreaturesOnly"));
        if ( !isCreatureType(entry.type) ) return ui.notifications.warn(loc("Notice.DropNotCreature", { name: entry.name }));
        const actor = data.uuid.startsWith("Compendium.") ? await worldActorFor(data.uuid) : entry;   // imported like the + window's (PAT-34h)
        if ( !actor ) return ui.notifications.warn(loc("AddPuppet.ImportFailed", { name: entry.name }));
        const id = await addPuppet(sourceFromActor(actor));
        if ( id ) await movePuppet(id, s, i);
        return;
      }
      if ( !spotEl || !dragId ) return;
      event.preventDefault();
      const s = Number(spotEl.dataset.spot);
      marker?.remove();
      const i = indexAt(spotEl, event.clientY);
      const id = dragId;
      clear();
      dragId = null;
      if ( refused(s, id) ) return ui.notifications.warn(loc("Notice.SpotFull", { n: s + 1 }));
      movePuppet(id, s, i);
    });
    content.addEventListener("dragend", () => { dragId = null; clear(); });
  }

  /** PAT-70: never narrower than the minimum (resizing stops there); Foundry still caps it at the screen's width. */
  _updatePosition(position) {
    if ( (typeof position.width === "number") && (position.width < BACKSTAGE_MIN_WIDTH) ) position.width = BACKSTAGE_MIN_WIDTH;
    return super._updatePosition(position);
  }

  /** Remember size and position (PAT-70). */
  _onPosition(position) {
    super._onPosition?.(position);
    clearTimeout(this._posTimer);
    this._posTimer = setTimeout(() => {
      const { left, top, width, height } = this.position;
      game.settings.set(MOD, "backstagePosition", { left, top, width, height });
    }, 400);
  }

  /** Distance: apply a stretch of stops (lo … hi, indexes into its values) to its filter, as a panel button does. */
  #setRange(r, lo, hi) {
    const key = r.dataset.fx, part = r.dataset.part, spec = PANELS[key].parts.find(p => p.key === part);
    drawRange(r, lo, hi);
    const cur = parseChoice(key, backdropFx(getState())[key] ?? lastChoice(key));
    const v = choiceValue(key, { ...cur, [part]: spec.values(cur).slice(lo, hi + 1) });
    rememberChoice(key, v);
    this._panelHold = key;                                         // its panel stays open through the redraw (this copy of the row)
    this._panelHoldPin = !!r.closest(".pat-fx-row")?.classList.contains("pat-fx-pinrow");
    setBackdropFx(key, v);
  }

  /** Briefly highlight a puppet's thumbnail (after adding, or "already on stage"). Survives the next redraw. */
  flash(id) {
    this._pendingFlash = id;
    this.#applyFlash();
  }

  /** PAT-34g: the GM clicked this puppet on the stage (or used its emoji button): select it here, flash and show its thumbnail. */
  selectFromStage(id) {
    if ( !this.rendered || !getState().puppets[id] ) return;
    if ( this.selected !== id ) this.#select(id);
    this.flash(id);
    this.element.querySelector(`.pat-thumb[data-id="${id}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  #applyFlash() {
    const id = this._pendingFlash;
    const n = id && this.element?.querySelector(`.pat-thumb[data-id="${id}"]`);
    if ( !n ) return;
    n.classList.remove("flash");
    void n.offsetWidth;
    n.classList.add("flash");
  }

  /** Scrollable areas keep their place when the window redraws (every change redraws it). */
  static SCROLLERS = [".pat-fx-list", ".pat-bd-row", ".pat-spots", ".pat-side"];
  #scroll = {};

  /** Each list has its own place: the Ambience, Filters and Effects lists share a class, so each is keyed by its menu. */
  static #scrollKey(sel, el) {
    const kind = el.closest?.("[data-fx-kind]")?.dataset.fxKind;
    return kind ? `${sel}|${kind}` : sel;
  }

  #rememberScroll(el) {
    for ( const sel of Backstage.SCROLLERS ) {
      if ( el?.matches?.(sel) ) this.#scroll[Backstage.#scrollKey(sel, el)] = { top: el.scrollTop, left: el.scrollLeft };
    }
  }

  #restoreScroll() {
    for ( const sel of Backstage.SCROLLERS ) {
      for ( const el of this.element?.querySelectorAll(sel) ?? [] ) {
        const at = this.#scroll[Backstage.#scrollKey(sel, el)];
        if ( at ) { el.scrollTop = at.top; el.scrollLeft = at.left; }
      }
    }
  }

  /** PAT-41b: once a second, the time left on stopwatch emotions (thumbnail badges and the right panel's button). */
  #tickTimers() {
    const el = this.element;
    if ( !el ) return;
    for ( const b of el.querySelectorAll(".pat-badge[data-hold]") ) {
      const left = b.dataset.until ? Math.max(0, Math.ceil((Number(b.dataset.until) - Date.now()) / 1000)) : null;
      const tip = `${b.dataset.baseTip} (${left === null ? game.i18n.format("PAT.EmotionMode.Pending", { n: b.dataset.hold }) : `${left} s`})`;
      b.dataset.tooltip = tip;
      b.setAttribute("aria-label", tip);
    }
    for ( const s of el.querySelectorAll(".pat-emo-timer[data-hold]") ) {
      const left = s.dataset.until ? Math.max(0, Math.ceil((Number(s.dataset.until) - Date.now()) / 1000)) : null;
      const text = s.querySelector(".pat-emo-timer-text");
      if ( text ) text.textContent = left === null ? game.i18n.format("PAT.EmotionMode.Pending", { n: s.dataset.hold }) : `${left} s`;
    }
  }

  /** STG-06, 07, 23: "– <stage name>*" after the title, with Save, New stage, Copy, Revert to saved and the Stage Manager. */
  #stageBar(after, state) {
    let bar = this.window.header.querySelector(".pat-stagebar");
    if ( !bar ) {
      bar = document.createElement("span"); bar.className = "pat-stagebar"; after.insertAdjacentElement("afterend", bar);
      // Like Foundry's own ⋮ and ×, the stage icons and name never start a window drag: Foundry's drag takes over the
      // mouse on the first pixel of movement, which swallowed slightly shaky clicks. Drag Backstage by the rest of the bar.
      bar.addEventListener("pointerdown", event => { if ( event.target.closest(".pat-stagebar-btn, .pat-stagebar-name") ) event.stopPropagation(); });
    }
    const st = currentStage();
    if ( !st ) { bar.innerHTML = ""; return; }
    const live = (state.stage === "showing") && !state.paused;
    const dirty = hasRehearsal(state);
    const seen = state.paused ? liveStage() : null;
    const name = `${st.name}${dirty ? "*" : ""}`;
    const btn = (act, fa, tip, enabled = true) => `<button type="button" class="pat-stagebar-btn" data-action="${act}" data-tooltip="${esc(loc(tip))}" aria-label="${esc(loc(tip))}" ${enabled ? "" : "disabled"}><i class="fa-solid ${fa}" inert></i></button>`;
    bar.innerHTML = `<span class="pat-stagebar-dash">–</span><a class="pat-stagebar-name" data-action="stageRename" data-tooltip="${esc(`${name} · ${loc("Stages.RenameTip")}`)}">${esc(st.name)}${dirty ? `<span class="pat-sm-star" data-tooltip="${esc(loc("Stages.RehearsalTip"))}">*</span>` : ""}</a>`
      + ((seen && (seen.id !== st.id)) ? `<span class="pat-stagebar-seen">${esc(loc("Stages.PlayersSee", { name: seen.name }))}</span>` : "")
      + btn("stageSave", "fa-floppy-disk", "Stages.SaveTip", dirty && !live) + btn("stageNew", "fa-plus", "Stages.NewTip") + btn("stageCopy", "fa-clone", "Stages.CopyTip")
      + btn("stageRevert", "fa-rotate-left", "Stages.RevertTip", dirty && !live) + btn("stageLink", "fa-link", "Stages.LinkTip") + btn("stageList", "fa-list", "Stages.ListTip");
    this.#applyNameFlash();
  }

  /**
   * STG-17: after a stage link's Load, the stage name in the title bar flashes gold once, so the GM sees it loaded and
   * which stage it is. The title bar is redrawn on every change, so the flash is re-applied after each redraw and its
   * animation carries on where it was (a negative delay) instead of starting again.
   */
  flashStageName(ms = 1800) {
    this._nameFlashAt = Date.now();
    this._nameFlashMs = ms;
    this.#applyNameFlash();
  }

  #applyNameFlash() {
    const el = this.window?.header?.querySelector(".pat-stagebar-name");
    if ( !el ) return;
    const t = Date.now() - (this._nameFlashAt ?? 0);
    if ( t >= (this._nameFlashMs ?? 0) ) { el.classList.remove("pat-name-flash"); return; }
    el.classList.add("pat-name-flash");
    el.style.animationDelay = `-${t}ms`;
    clearTimeout(this._nameFlashTimer);
    this._nameFlashTimer = setTimeout(() => this.#applyNameFlash(), this._nameFlashMs - t + 20);
  }

  async _onRender(context, options) {
    await super._onRender?.(context, options);
    this._tick ??= setInterval(() => this.#tickTimers(), 1000);
    this.#restoreScroll();
    if ( this._emoOpen ) this._placeEmo?.();
    if ( this._fxOpen && this._panelHold ) {                  // PAT-67c/d: a panel stays open and in place after a click redraws the list
      const row = this.element.querySelector(`.pat-fx-menu.open .pat-fx-list > .pat-fx-row${this._panelHoldPin ? ".pat-fx-pinrow" : ":not(.pat-fx-pinrow)"} > .pat-fx-item[data-fx="${this._panelHold}"]`)?.closest(".pat-fx-row");
      if ( row ) { row.classList.add("pat-hold"); this._placeSub?.(row); }
    }
    if ( this._fxOpen && this._subShut ) {                    // PAT-67g: a row whose name was clicked keeps its submenu closed through the redraw
      const { key, pin } = this._subShut;
      const it = this.element.querySelector(`.pat-fx-menu.open .pat-fx-list > .pat-fx-row${pin ? ".pat-fx-pinrow" : ":not(.pat-fx-pinrow)"} > :is(.pat-fx-item[data-fx="${key}"], .pat-fx-action[data-action-fx="${key}"])`);
      it?.closest(".pat-fx-row")?.classList.add("pat-sub-shut");
    }
    // Stage status next to the "Backstage" title (Stopped / Showing).
    const title = this.window?.title;
    if ( title ) {
      // The stage's name and icons right after "Backstage"; the status pill at the top right, before the window's controls.
      let pill = this.window.header.querySelector(".pat-pill");
      if ( !pill ) {
        pill = document.createElement("span");
        const controls = this.window.header.querySelector("button.header-control, [data-action=toggleControls], [data-action=close]");
        if ( controls ) controls.insertAdjacentElement("beforebegin", pill);
        else this.window.header.append(pill);
      }
      const showing = context.state.stage === "showing", paused = showing && !!context.state.paused;
      pill.className = `pat-pill ${paused ? "paused" : (showing ? "showing" : "stopped")}`;
      // The whole title bar shows the state too: as it is while Stopped, green while Live, yellow while Frozen.
      this.element.classList.toggle("pat-state-live", showing && !paused);
      this.element.classList.toggle("pat-state-frozen", paused);
      pill.textContent = loc(paused ? "Backstage.Paused" : (showing ? "Backstage.Showing" : "Backstage.Stopped"));
      this.#stageBar(title, context.state);
    }
    this.#applyFlash();
    this.#applyBdFlash();
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => { this._pendingFlash = null; this._pendingBdFlash = null; }, 1500);
  }
}

/* -------------------------------------------- */
/*  Opening and keeping it up to date           */
/* -------------------------------------------- */

const instance = () => foundry.applications.instances.get(`${MOD}-backstage`);

/**
 * PAT-35j: a Remove menu choice that can be aimed: clicking it acts on everyone (as before); resting on it opens
 * NPCs · All beside it, so only the NPCs' emotions, spotlights or puppets go (players' characters stay as they are).
 */
function scoped(action, icon, key) {
  const L = k => game.i18n.localize(`PAT.Backstage.${k}`);
  return `<div class="pat-menu-row">
      <button type="button" role="menuitem" data-action="${action}"><i class="fa-solid ${icon}" inert></i> ${L(key)} <i class="fa-solid fa-caret-right pat-menu-more" inert></i></button>
      <div class="pat-menu-sub" role="menu">
        <button type="button" role="menuitem" data-action="${action}" data-scope="npc"><i class="fa-solid fa-user-ninja" inert></i> ${L("ScopeNpc")}</button>
        <button type="button" role="menuitem" data-action="${action}" data-scope="all"><i class="fa-solid fa-users" inert></i> ${L("ScopeAll")}</button>
      </div>
    </div>`;
}
/**
 * PAT-35g: the Hide menu's puppet items, by what is hidden now:
 * nothing: Hide puppets ▸ NPCs · All (clicking the row hides all) ·
 * the NPCs: Show puppets (shows them again) and Hide puppets ▸ All ·
 * everyone: Show puppets (one click brings everyone back).
 */
function hideItems(hidden) {
  const L = k => game.i18n.localize(`PAT.Backstage.${k}`);
  const row = (label, icon, scope, subs) => `<div class="pat-menu-row">
      <button type="button" role="menuitem" data-action="togglePuppetsHidden" data-scope="${scope}"><i class="fa-solid ${icon}" inert></i> ${L(label)} <i class="fa-solid fa-caret-right pat-menu-more" inert></i></button>
      <div class="pat-menu-sub" role="menu">${subs.map(([s, i, k]) => `<button type="button" role="menuitem" data-action="togglePuppetsHidden" data-scope="${s}"><i class="fa-solid ${i}" inert></i> ${L(k)}</button>`).join("")}</div>
    </div>`;
  const show = `<button type="button" role="menuitem" data-action="togglePuppetsHidden" data-scope=""><i class="fa-solid fa-masks-theater" inert></i> ${L("ShowPuppets")}</button>`;
  if ( hidden === "all" ) return show;
  if ( hidden === "npc" ) return show + row("HidePuppets", "fa-user-slash", "all", [["all", "fa-users", "ScopeAll"]]);
  return row("HidePuppets", "fa-user-slash", "all", [["npc", "fa-user-ninja", "ScopeNpc"], ["all", "fa-users", "ScopeAll"]]);
}
/* PAT-67c/d: panel filters (Blur, Birds). Resting on the row opens one small panel (instead of a submenu) with a group of
   buttons per part of the choice (fx-panels.js); a click applies at once and the panel stays open. The row itself turns
   the filter on with the last settings used here (remembered per computer), or off. */
/** PAT-67: the filters on now (for the Filters list's "On now"), with the backdrop they belong to. */
const pinnedNow = state => ({ bd: state.activeBackdrop ?? null, keys: Object.keys(backdropFx(state)).sort() });
/** PAT-96: the active backdrop's entrance effects, as the top of the Effects list shows them while it's open. */
const cueNow = state => ({ bd: state.activeBackdrop ?? null, keys: Object.keys(backdropEntrance(state)).sort() });
/** An entrance effect by name, with its degree when it isn't the middle one: "Lightning", "Earthquake (Tremor)". */
const entranceName = (k, d) => loc(`Fx.${k}`) + ((d && (d !== 2)) ? ` (${loc(`Fx.Degree.${k}.${d}`)})` : "");
const lastChoice = key => { try { return localStorage.getItem(`puppet-art-theater.last.${key}`) || ((key === "blur") && localStorage.getItem("puppet-art-theater.lastBlur")) || PANELS[key].default; } catch { return PANELS[key].default; } };
const rememberChoice = (key, v) => { try { localStorage.setItem(`puppet-art-theater.last.${key}`, v); } catch {} };
/**
 * A range part (Distance) as a two-handle slider snapping to its stops (PAT-67d/e/f): the track with the stretch that's on
 * filled, two half-knobs (the far end's points left, the near end's right; on one stop they make one whole knob and each
 * half can still be grabbed) and the stops' names below, each clickable.
 */
function rangeSlider(key, p, values, on, name) {
  const n = values.length, at = k => (n > 1 ? (k / (n - 1)) * 100 : 50);
  const set = [].concat(on).map(String), lo = Math.max(0, values.map(String).indexOf(set[0])), hi = Math.max(lo, values.map(String).indexOf(set.at(-1)));
  const stops = values.map((v, k) => `<button type="button" class="pat-range-stop ${(k >= lo) && (k <= hi) ? "on" : ""}" data-k="${k}" style="left:${at(k)}%">${name(v)}</button>`).join("");
  return `<div class="pat-range" data-fx="${key}" data-part="${p.key}" data-n="${n}" data-lo="${lo}" data-hi="${hi}">
      <div class="pat-range-track"><div class="pat-range-fill" style="left:${at(lo)}%;width:${at(hi) - at(lo)}%"></div>
        <button type="button" class="pat-range-knob lo" data-end="lo" style="left:${at(lo)}%" aria-label="${name(values[lo])}"></button>
        <button type="button" class="pat-range-knob hi" data-end="hi" style="left:${at(hi)}%" aria-label="${name(values[hi])}"></button></div>
      <div class="pat-range-stops">${stops}</div>
    </div>`;
}
/** The Filters icon: two overlapping circles, red and blue mixing to purple where they meet (Font Awesome's free set has
 * none). `uid` keeps each copy's clip path its own (the thumbnails' filters toggles use it too). */
function filtersIcon(uid) {
  const clip = `pat-fx-clip-${String(uid).replace(/[^\w-]/g, "")}`;
  return `<svg class="pat-fx-filters-icon" viewBox="0 0 20 16" width="1.25em" height="1em" aria-hidden="true">
      <defs><clipPath id="${clip}"><circle cx="7" cy="8" r="6"/></clipPath></defs>
      <circle cx="7" cy="8" r="6" fill="#e53935"/><circle cx="13" cy="8" r="6" fill="#1e88e5"/>
      <circle cx="13" cy="8" r="6" fill="#8e24aa" clip-path="url(#${clip})"/></svg>`;
}

/**
 * PAT-96: the clapperboard, open about 10° (Font Awesome's free set only has a closed one): the striped arm hinged up
 * from the top left, a striped bar under it and the slate. One colour (the text colour), the stripes cut out (even-odd),
 * so it needs no ids and greys or lights with whatever holds it. Square, so it's as big as the icons beside it.
 * `attrs`: e.g. a tooltip (without one it's inert, so clicks go to its button).
 */
function clapperIcon(cls = "", attrs = "") {
  return `<span class="pat-clapper ${cls}" ${attrs || "inert"}><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" fill-rule="evenodd" aria-hidden="true">${CLAPPER_PATHS}</svg></span>`;
}
const CLAPPER_PATHS = `<path transform="rotate(-10 2 9)" d="${clapperBar(5.2, 1)}"/><path d="${clapperBar(9.6, -1)}"/><rect x="2" y="14.2" width="20" height="8.3" rx="1.5"/>`;
/** A striped bar 20 × 3.8 from (2, y0), its three stripes cut out, slanting one way (the arm) or the other (the bar under it). */
function clapperBar(y0, dir) {
  const a = +(y0 + 0.75).toFixed(2), b = +(y0 + 3.05).toFixed(2), sk = +((b - a) * 0.9).toFixed(2), w = 2.6;
  return [`M2 ${y0}h20v3.8h-20z`, ...[4.6, 10.6, 16.6].map(x => (dir > 0
    ? `M${+(x + sk).toFixed(2)} ${a}h${w}L${+(x + w).toFixed(2)} ${b}h-${w}z`
    : `M${x} ${a}h${w}L${+(x + sk + w).toFixed(2)} ${b}h-${w}z`))].join(" ");
}

/** Move a slider's picture to lo … hi (while dragging, before anything is applied). */
function drawRange(r, lo, hi) {
  const n = Number(r.dataset.n), at = k => (n > 1 ? (k / (n - 1)) * 100 : 50);
  r.dataset.lo = lo; r.dataset.hi = hi;
  r.querySelector(".pat-range-fill").style.cssText = `left:${at(lo)}%;width:${at(hi) - at(lo)}%`;
  r.querySelector(".pat-range-knob.lo").style.left = `${at(lo)}%`;
  r.querySelector(".pat-range-knob.hi").style.left = `${at(hi)}%`;
  r.querySelectorAll(".pat-range-stop").forEach(b => b.classList.toggle("on", (Number(b.dataset.k) >= lo) && (Number(b.dataset.k) <= hi)));
}
function panelRow(key, value, icon) {
  const spec = PANELS[key];
  const L = k => game.i18n.localize(`PAT.Fx.Panel.${key}.${k}`);
  const esc_ = s => foundry.utils.escapeHTML(String(s));
  const shown = parseChoice(key, value ?? lastChoice(key));   // off: the panel shows what a click would turn on
  const groups = spec.parts.map(p => {
    const values = p.values(shown);
    if ( !values.length ) return "";                        // a part with nothing to pick for this choice (e.g. Soft blur's option)
    const cap = typeof p.cap === "function" ? p.cap(shown) : p.cap;
    if ( p.range ) return `<div class="pat-panel-group"><span class="pat-panel-cap">${esc_(L(`Cap.${cap}`))}</span>${rangeSlider(key, p, values, shown[p.key], v => esc_(L(p.label(v))))}</div>`;
    const btns = values.map(v => {
      const on = p.multi ? [].concat(shown[p.key]).map(String).includes(String(v)) : (String(shown[p.key]) === String(v));
      const ic = p.icons?.[v] ? `<i class="fa-solid ${p.icons[v]}" inert></i> ` : (p.swatch?.[v] ? `<span class="pat-panel-swatch" style="background:${p.swatch[v]}"></span>` : "");
      return `<button type="button" class="pat-panel-opt ${on ? "on" : ""}" data-fx="${key}" data-part="${p.key}" data-value="${v}" aria-pressed="${on}">${ic}${esc_(L(p.label(v)))}</button>`;
    }).join("");
    return `<div class="pat-panel-group"><span class="pat-panel-cap">${esc_(L(`Cap.${cap}`))}</span><div class="pat-panel-btns">${btns}</div></div>`;
  }).join("");
  const isOn = !!value;
  return `<div class="pat-fx-row">
    <button type="button" class="pat-fx-item ${isOn ? "on" : ""}" data-fx="${key}" role="menuitemcheckbox" aria-checked="${isOn}"
      ${isOn ? `data-tooltip="${esc_(`${game.i18n.localize(`PAT.Fx.${key}`)} · ${choiceLabel(key, value)}`)}"` : ""}>   <!-- the full choice (a long one is cut in the row, PAT-67) -->
      <i class="fa-regular ${isOn ? "fa-square-check" : "fa-square"} pat-fx-check" inert></i>
      <i class="fa-solid ${icon} pat-fx-icon pat-fx-${key}" inert></i> ${esc_(game.i18n.localize(`PAT.Fx.${key}`))}${isOn ? `<span class="pat-fx-deg">${esc_(choiceLabel(key, value))}</span>` : ""}
      <i class="fa-solid fa-caret-left pat-fx-more" inert></i></button>
    <div class="pat-fx-sub pat-panel" data-fx="${key}" role="group">${groups}</div>
  </div>`;
}

/** PAT-41b: what to show for a stopwatch emotion's time: the seconds left, or its length while it waits to be seen. */
const timeLeft = p => (p.until ? `${Math.max(0, Math.ceil((p.until - Date.now()) / 1000))} s` : game.i18n.format("PAT.EmotionMode.Pending", { n: p.hold }));
/** A click on the Emotion or Effects button this soon after it opened by hover (mouse over, then click) doesn't close it again. */
const HOVER_CLICK_GRACE_MS = 1000;

/**
 * PAT-70: the GM's key (Configure Controls, "Open / close Backstage", default B): opens Backstage; brings it to the
 * front when another window is over it (or it's minimised); closes it when it's already the front window.
 */
export async function toggleBackstage() {
  if ( !game.user.isGM ) return false;
  const app = instance();
  if ( !app?.rendered ) { await openBackstage(); return true; }
  if ( app.minimized ) { await app.maximize(); app.bringToFront?.(); return true; }
  if ( ui.activeWindow === app ) await app.close();
  else app.bringToFront?.();
  return true;
}

/** Register the key in Configure Controls (at init; GMs only). */
export function registerBackstageKey() {
  game.keybindings.register(MOD, "toggleBackstage", {
    name: "PAT.Keybindings.ToggleBackstage.Name",
    hint: "PAT.Keybindings.ToggleBackstage.Hint",
    editable: [{ key: "KeyB" }],                               // B for Backstage (free in Foundry's own keys)
    restricted: true,                                            // the GM's
    onDown: () => { toggleBackstage(); return true; }
  });
}

/** Open Backstage (GM only), or bring it to the front. */
export async function openBackstage() {
  if ( !game.user.isGM ) return ui.notifications.warn(loc("Notice.GMOnly"));
  const app = instance() ?? new Backstage();
  await app.render({ force: true });
  if ( !game.settings.get(MOD, "backstageOpen") ) game.settings.set(MOD, "backstageOpen", true);
  app.bringToFront?.();
  return app;
}

export function registerBackstageHooks() {
  // Esc closes an open Backstage menu (Hide, Clear, Emotion, Effects) and nothing else; the next Esc is Foundry's.
  onEscape(() => { const bs = instance(); return !!bs?.rendered && Object.values(bs._escClosers ?? {}).some(fn => fn()); });
  Hooks.on(STAGE_HOOK, () => { if ( instance()?.rendered ) instance().render(); });
  Hooks.on(`${MOD}.flashPuppet`, id => instance()?.flash(id));
  Hooks.on(`${MOD}.selectPuppet`, id => instance()?.selectFromStage(id));   // PAT-34g
  Hooks.on(SPEAKER_HOOK, () => instance()?.refreshTalk());
  Hooks.on(MUTES_HOOK, () => { if ( instance()?.rendered ) instance().render(); });   // PAT-65i: the mute boxes
  Hooks.on(BACKDROP_FLASH_HOOK, id => instance()?.flashBackdrop(id));
  Hooks.on(`${MOD}.refreshStage`, () => { if ( instance()?.rendered ) instance().render(); });   // e.g. the default backdrop changed
  Hooks.on(FACE_HOOK, () => { if ( instance()?.rendered ) instance().render(); });   // Half body hint

  // PAT-70: a button on the Token controls toolbar.
  Hooks.on("getSceneControlButtons", controls => {
    const tokens = controls.tokens;
    if ( !tokens?.tools ) return;
    // The theatre masks: Backstage for the GM; Request spotlight for players (PAT-65j), while they're allowed to ask.
    const gm = game.user.isGM;
    tokens.tools[`${MOD}-backstage`] = {
      name: `${MOD}-backstage`,
      title: gm ? "PAT.Backstage.Open" : "PAT.Request.Title",
      icon: "fa-solid fa-masks-theater",
      order: Object.keys(tokens.tools).length,
      button: true,
      visible: gm || !!game.settings.get(MOD, "playersRequestStage"),
      onChange: () => (gm ? openBackstage() : requestFromControls())
    };
  });
}
