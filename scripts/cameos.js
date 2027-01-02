// PAT-95: Show emotion. What it does depends on who asks and the game state (see the tables in requirements §8b):
//  · Cameo: a quick one-off appearance: the character pops onto the stage (spot 1, or its own spot if it's on stage),
//    shows the emotion, holds a moment and leaves. Never saved: Backstage and the stage don't change. The GM's Show
//    emotion is always a cameo. A player's is one when the stage isn't showing (or its puppets are hidden), and while
//    the stage is showing and their character isn't acting, if the GM allows them to "steal the show".
//  · Acting: a player's character is on the live stage: Show emotion sets its emotion for good, like the emoji button
//    on their puppet (PAT-44b); no approval; the Emotions mute stops it.
// Players: world settings "Players can show cameos", "Players can steal the show", "Auto-accept players' cameos"
// (off: an approval popup for the GM), the session mutes, Mute 5 min, and one 10 s timer for every emotion action.
// Where from: the token HUD (core, Axeom HUD, pf2e-hud), the Actor Lineup, and the "Show Emotion" macro (the API).
// The token HUDs also carry the players' Request spotlight (PAT-65j) beside Show emotion.
import { MOD } from "./constants.js";
import { getState, hiddenScope, isHiddenPuppet, spotOf } from "./state.js";
import { warnEmotionsOff, warnStagePaused } from "./stage.js";
import { emotionName, getEmotion } from "./emotions.js";
import { emotionMenuHTML, placeEmotionList, placeEmotionSub } from "./emotion-menu.js";
import { playerMutes } from "./speaking.js";
import { showCard, userMuted, MUTE_MS, playerMutedUntil, noteMuted, requestState, requestStage, REQUEST_ICON } from "./stage-requests.js";
import { playCameo } from "./stage-renderer.js";
import { sourceFromActor, sourceFromToken } from "./entry-points.js";
import { requestFaces } from "./face-data.js";
import { addFromTokenHud, hudAddTip } from "./add-tokens.js";
import { onEscape } from "./escape-first.js";
import { closeSearch, openSearch } from "./menu-search.js";

const CHANNEL = `module.${MOD}`;
const COOLDOWN_MS = 10 * 1000;
const loc = (key, data) => data ? game.i18n.format(`PAT.${key}`, data) : game.i18n.localize(`PAT.${key}`);
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const ICON = "fa-solid fa-masks-theater";      // Show emotion: the theatre masks (PAT-95d)


/* ---------------- Who the cameo is of ---------------- */

/** A cameo's subject from a token (placeable or document) or an actor: { img, actorUuid, tokenUuid, label }. */
function subjectOf(x) {
  if ( !x ) return null;
  if ( x.documentName === "Actor" ) return sourceFromActor(x);
  return sourceFromToken(x.document ?? x);
}

/** The actor behind a subject. */
function actorOf(src) {
  const doc = src?.tokenUuid ? fromUuidSync(src.tokenUuid) : null;
  return doc?.actor ?? (src?.actorUuid ? fromUuidSync(src.actorUuid) : null);
}

/** The GM can cameo anyone; a player only their own characters. */
function mayCameo(src, user = game.user) {
  if ( user?.isGM ) return true;
  return !!actorOf(src)?.testUserPermission?.(user, "OWNER");
}

/** The puppet made from this token (first) or actor, if it's on stage. */
function puppetOf(src, s = getState()) {
  const list = Object.values(s.puppets);
  return (src.tokenUuid && list.find(p => p.tokenUuid === src.tokenUuid))
    || (src.actorUuid && list.find(p => p.actorUuid === src.actorUuid)) || null;
}

/** Its puppet is acting: the live stage shows it (no approval needed then). */
function acting(src, s = getState()) {
  if ( s.stage !== "showing" ) return false;
  const p = puppetOf(src, s);
  return !!p?.eye && !isHiddenPuppet(s, p);   // a hidden puppet isn't acting (PAT-35g)
}

const stageLive = s => (s.stage === "showing") && (hiddenScope(s) !== "all");   // with only the NPCs hidden, the players' puppets are still on

/**
 * What this user's Show emotion does for this subject now: "act" (a player's character is acting: the emotion is set
 * for good), "cameo" (the GM's, always; a player's while the stage isn't showing or its puppets are hidden), "steal"
 * (a player's cameo while the stage is showing and their character isn't acting), or null when it isn't allowed.
 * The cameo mutes aren't checked here: the player is told when they try.
 */
export function showMode(src, s = getState()) {
  if ( !src || !mayCameo(src) ) return null;
  if ( game.user.isGM ) return "cameo";
  if ( acting(src, s) ) return (game.settings.get(MOD, "playersSetEmotion") && !playerMutes().emotions) ? "act" : null;
  if ( !game.settings.get(MOD, "playersCameo") ) return null;
  if ( stageLive(s) ) return game.settings.get(MOD, "playersStealShow") ? "steal" : null;
  return "cameo";
}

/* ---------------- Playing (the active GM sends it to everyone) ---------------- */

function broadcast(src, emotion) {
  const s = getState();
  const p = puppetOf(src, s);
  const cameo = {
    cid: foundry.utils.randomID(), spot: p ? Math.max(0, spotOf(s, p.id)) : 0, puppetId: p?.id ?? null,
    img: src.img, label: src.label ?? "", emotion, actorUuid: src.actorUuid ?? null, tokenUuid: src.tokenUuid ?? null
  };
  game.socket.emit(CHANNEL, { type: "cameoPlay", cameo });
  playCameo(cameo);
}

/* ---------------- The shared timer ---------------- */

let nextAt = 0;              // players: the next emotion action allowed
const lastAsk = new Map();   // GM: user id -> their last emotion action

/** Players: every emotion action (Show emotion and the emoji button) shares one 10 s timer (PAT-95c). */
export function takeEmotionTurn() {
  if ( game.user.isGM ) return true;
  if ( Date.now() < nextAt ) { ui.notifications.info(loc("Cameo.Wait")); return false; }
  nextAt = Date.now() + COOLDOWN_MS;
  return true;
}

/** GM: the same timer, checked on the GM's screen too (with a second of slack for the network). */
export function gmEmotionTurn(userId) {
  if ( Date.now() - (lastAsk.get(userId) ?? 0) < COOLDOWN_MS - 1000 ) return false;
  lastAsk.set(userId, Date.now());
  return true;
}

/* ---------------- Asking ---------------- */

/**
 * Show emotion was picked: { emotion } (or { toggleOff } while acting). The GM's plays a cameo; a player's acts
 * (straight to the GM's screen, which applies it) or asks for a cameo.
 */
function askShow(src, pick) {
  if ( !src?.img ) return;
  const mode = showMode(src);
  if ( !mode ) return;
  const own = puppetOf(src);                          // a puppet whose emotion icon is disabled shows nothing: no cameo on it (acting is only warned about: staging)
  if ( own?.emotionOff && !pick.toggleOff && pick.emotion && (mode !== "act") ) { warnEmotionsOff(own.id); return; }
  if ( game.user.isGM ) { if ( getEmotion(pick.emotion) ) broadcast(src, pick.emotion); return; }
  if ( mode === "act" ) {
    const p = puppetOf(src);
    if ( !p ) return;
    if ( warnStagePaused() ) return;                    // PAT-35f: the stage is paused: a player's change is ignored, with a notice
    if ( !takeEmotionTurn() ) return;
    if ( !pick.toggleOff && pick.emotion ) warnEmotionsOff(p.id);
    game.socket.emit(CHANNEL, pick.toggleOff ? { type: "playerEmotionOff", id: p.id } : { type: "playerEmotion", id: p.id, emotion: pick.emotion || "", mode: pick.mode });
    return;
  }
  if ( !getEmotion(pick.emotion) ) return;
  if ( playerMutes().cameos || (Date.now() < playerMutedUntil()) ) { ui.notifications.info(loc("Request.MutedTip")); return; }
  if ( !takeEmotionTurn() ) return;
  game.socket.emit(CHANNEL, { type: "cameoRequest", tokenUuid: src.tokenUuid ?? null, actorUuid: src.actorUuid ?? null, emotion: pick.emotion });
  if ( !game.settings.get(MOD, "cameoAutoAccept") ) ui.notifications.info(loc("Cameo.Sent"));
}

/* ---------------- The GM's side ---------------- */

function reply(userId, result) {
  game.socket.emit(CHANNEL, { type: "cameoReply", to: userId, result, until: result === "muted" ? Date.now() + MUTE_MS : 0 });
}

function onRequest(msg, userId) {
  if ( !game.user.isGM || (game.users.activeGM !== game.user) || !userId ) return;
  const user = game.users.get(userId);
  // Rebuilt here from the documents (the picture and name aren't taken from the player's message).
  const doc = msg.tokenUuid ? fromUuidSync(msg.tokenUuid) : null;
  const src = doc ? sourceFromToken(doc) : sourceFromActor(msg.actorUuid ? fromUuidSync(msg.actorUuid) : null);
  if ( !src?.img || !getEmotion(msg.emotion) || !mayCameo(src, user) ) return;
  if ( !game.settings.get(MOD, "playersCameo") || playerMutes().cameos || userMuted(userId) ) { reply(userId, "muted"); return; }
  const s = getState();
  if ( puppetOf(src, s)?.emotionOff ) return;          // its emotion icon is disabled: no cameo (the player was warned)
  if ( stageLive(s) && !acting(src, s) && !game.settings.get(MOD, "playersStealShow") ) { reply(userId, "notAllowed"); return; }
  if ( !gmEmotionTurn(userId) ) return;
  if ( game.settings.get(MOD, "cameoAutoAccept") ) { broadcast(src, msg.emotion); return; }   // no approval popup
  showCard({
    userId, key: `cameo|${src.tokenUuid || src.actorUuid}`, img: src.img,
    html: loc("Cameo.Asks", { player: esc(user?.name ?? "?"), name: esc(src.label || "?"), emotion: esc(emotionName(msg.emotion)) }),
    onAccept: () => broadcast(src, msg.emotion),
    onReject: () => reply(userId, "rejected"),
    onMuted: () => reply(userId, "muted")
  });
}

/* ---------------- The emotion picker ---------------- */

let picker = null;
const screenBox = () => ({ top: 0, bottom: window.innerHeight });

function closePicker() {
  closeSearch(picker);
  picker?.remove();
  picker = null;
}

/**
 * Open Show emotion's list for this subject near (x, y): the grouped emotions (as in Backstage). For a cameo there's
 * no <clear>; while acting it's the emoji button's menu (the current emotion, Hide / Show emotion, <clear>).
 */
export function openCameoPicker(src, { x = window.innerWidth / 2, y = window.innerHeight / 3 } = {}) {
  closePicker();
  const mode = showMode(src);
  if ( !src?.img || !mode ) return;
  if ( game.user.isGM ) requestFaces([src.img]);       // usually already found (player characters are checked ahead)
  const p = mode === "act" ? puppetOf(src) : null;
  const cur = p?.emotion || "";
  const top = (p && cur) ? `<button type="button" class="pat-emo-hide"><i class="fa-solid ${p.emotionOff ? "fa-eye" : "fa-eye-slash"} pat-emo-badge" inert></i>
      ${loc(p.emotionOff ? "PlayerEmotion.Show" : "PlayerEmotion.Hide")}</button><div class="pat-fx-sep"></div>` : "";
  picker = document.createElement("div");
  picker.className = `pat-backstage pat-cameo-picker ${p ? "acting" : ""}`;
  picker.innerHTML = `<div class="pat-cameo-head"><i class="${ICON}" inert></i> ${loc("Cameo.Title")}: <b>${esc(src.label || "")}</b></div>
    ${emotionMenuHTML(cur, { open: true, compact: true, top, off: !!p?.emotionOff, modes: !!p, search: "cameo" })}`;   // acting: pin / stopwatch / 1× (PAT-41b); a cameo is already a one-off
  document.body.append(picker);
  picker.style.left = `${Math.max(4, Math.min(x, window.innerWidth - 220))}px`;
  picker.style.top = `${Math.max(4, Math.min(y, window.innerHeight - 120))}px`;
  const head = picker.querySelector(".pat-cameo-head");
  placeEmotionList(picker.querySelector(".pat-emo-menu"), screenBox(), head);
  picker.addEventListener("pat-search", () => placeEmotionList(picker.querySelector(".pat-emo-menu"), screenBox(), head));   // PAT-44d
  openSearch(picker);
  picker.addEventListener("pointerover", event => placeEmotionSub(event.target.closest?.(".pat-fx-row"), screenBox()));
  picker.addEventListener("scroll", event => {
    if ( event.target.classList?.contains("pat-fx-list") ) placeEmotionSub(event.target.querySelector(".pat-fx-row:hover"), screenBox());
  }, true);
  picker.addEventListener("click", event => {
    if ( event.target.closest(".pat-emo-hide") ) { closePicker(); askShow(src, { toggleOff: true }); return; }
    const modeBtn = event.target.closest(".pat-emo-mode");
    if ( modeBtn ) { closePicker(); askShow(src, { emotion: modeBtn.dataset.emotion, mode: modeBtn.dataset.mode }); return; }
    const item = event.target.closest(".pat-emo-item");
    if ( !item ) return;
    const act = picker.classList.contains("acting") && !!item.dataset.emotion;   // acting: the name plays it once (PAT-41b); a cameo is already a one-off
    closePicker();
    askShow(src, act ? { emotion: item.dataset.emotion, mode: "once" } : { emotion: item.dataset.emotion });
  });
}

/* ---------------- The macro and the API ---------------- */

/**
 * The "Show Emotion" macro (and API): the given token or actor; else the selected token (one you own); else, for a
 * player, their assigned character (its token on this scene, or the actor itself).
 */
export function showEmotion(target = null) {
  let src = target ? subjectOf(target) : null;
  if ( !src ) {
    const tok = canvas?.tokens?.controlled?.find(t => game.user.isGM || t.document.isOwner);
    if ( tok ) src = sourceFromToken(tok.document);
    else if ( !game.user.isGM && game.user.character ) {
      const ch = game.user.character;
      const t = canvas?.tokens?.placeables?.find(t => t.actor?.id === ch.id);
      src = t ? sourceFromToken(t.document) : sourceFromActor(ch);
    }
  }
  if ( !src?.img || !mayCameo(src) ) { ui.notifications.warn(loc(game.user.isGM ? "Cameo.NoTokenGM" : "Cameo.NoCharacter")); return; }
  if ( !showMode(src) ) {                              // why not: the stage is the GM's now, or it's switched off
    const why = (stageLive(getState()) && !acting(src) && game.settings.get(MOD, "playersCameo")) ? "Cameo.NotAllowed" : "Cameo.Off";
    ui.notifications.warn(loc(why));
    return;
  }
  openCameoPicker(src);
}

const MACRO_IMG = `modules/${MOD}/art/show-emotion.svg`;   // the theatre masks, like Show emotion's button

/** GM, once per world: a "Show Emotion" macro everyone can see, for players to drag onto their hotbar. */
async function ensureMacro() {
  if ( !game.user.isGM || (game.users.activeGM !== game.user) ) return;
  // Made before the masks icon: switch its old smiley picture (only if it still has it).
  const made = game.macros.find(m => m.flags?.[MOD]?.cameoMacro);
  if ( made && (made.img === getEmotion("happy")?.badge) ) await made.update({ img: MACRO_IMG });
  if ( game.settings.get(MOD, "cameoMacroMade") ) return;
  await CONFIG.Macro.documentClass.create({
    name: loc("Cameo.MacroName"), type: "script", img: MACRO_IMG,
    command: `game.modules.get("${MOD}")?.api?.showEmotion();`,
    ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER }, flags: { [MOD]: { cameoMacro: true } }
  });
  await game.settings.set(MOD, "cameoMacroMade", true);
}

/* ---------------- Buttons: token HUDs and the Actor Lineup ---------------- */

/** The Actor Lineup's cameo button for this token ("" when this user can't). */
export function cameoButtonHTML(doc) {
  if ( !(game.user.isGM || doc?.isOwner) || !showMode(subjectOf(doc)) ) return "";
  const tip = esc(loc("Cameo.Title"));
  return `<button type="button" class="pat-al-cameo ${game.user.isGM ? "gm" : ""}" data-tooltip="${tip}" aria-label="${tip}"><i class="${ICON}" inert></i></button>`;
}

/** Open the picker beside a clicked button. */
function openBeside(el, src) {
  const r = el.getBoundingClientRect();
  openCameoPicker(src, { x: r.right + 6, y: r.top });
}

/**
 * The buttons a token HUD offers this user for this token, in order: players get Request spotlight (PAT-65j) and
 * Show emotion; the GM gets Show emotion (the GM's Add to stage is added by entry-points.js, or below for pf2e-hud).
 * Each: { cls, icon, tip, disabled, run(el) }.
 */
function hudActions(doc) {
  const src = subjectOf(doc);
  if ( !src ) return [];
  const list = [];
  const req = requestState(doc);
  if ( req ) list.push({ cls: "pat-request-spot", icon: REQUEST_ICON, tip: req.disabled ? req.tip : loc("Request.Title"), disabled: req.disabled,
    run: () => requestStage(doc) });
  if ( showMode(src) ) list.push({ cls: "pat-cameo", icon: ICON, tip: loc("Cameo.Title"), run: el => openBeside(el, src) });
  return list;
}

function registerHuds() {
  // Foundry's own token HUD (right-click a token): in the right column (after Add to stage for the GM).
  Hooks.on("renderTokenHUD", (hud, html) => {
    const doc = hud.document ?? hud.object?.document;
    const root = html instanceof HTMLElement ? html : (html?.[0] ?? hud.element);
    const col = root?.querySelector(".col.right") ?? root?.querySelector(".col.left");
    if ( !col ) return;
    for ( const a of hudActions(doc) ) {
      if ( col.querySelector(`.${a.cls}`) ) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `control-icon ${a.cls}`;
      btn.dataset.tooltip = a.tip;
      btn.setAttribute("aria-label", a.tip);
      btn.disabled = !!a.disabled;
      btn.innerHTML = `<i class="${a.icon}" inert></i>`;
      btn.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        const r = btn.getBoundingClientRect();
        hud.close?.();
        a.run({ getBoundingClientRect: () => r });
      });
      col.append(btn);
    }
  });

  // Axeom HUD PF2e (replaces Foundry's token HUD): rows after Add to stage / Target.
  Hooks.on("renderAxTokenHud", (hud, html) => {
    const doc = hud.document ?? hud.object?.document ?? hud.object;
    const root = html instanceof HTMLElement ? html : (html?.[0] ?? hud.element);
    if ( !root ) return;
    let after = root.querySelector(".pat-add-to-stage") ?? root.querySelector('.ax-th-menu-item[data-action="target"]');
    for ( const a of hudActions(doc) ) {
      if ( root.querySelector(`.${a.cls}`) ) continue;
      const row = document.createElement("div");
      row.className = `ax-th-menu-item ${a.cls} ${a.disabled ? "disabled" : ""}`;
      row.innerHTML = `<i class="${a.icon} ax-th-menu-icon" inert></i><span class="ax-th-menu-label"></span>`;
      row.querySelector(".ax-th-menu-label").textContent = a.tip;
      row.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        if ( !a.disabled ) a.run(row);
      });
      if ( after ) after.insertAdjacentElement("afterend", row);
      else root.querySelector(".ax-th-menu-item:last-of-type")?.insertAdjacentElement("afterend", row);
      after = row;
    }
  });

  // pf2e-hud's token HUD (left-click a token you own): at the end of its row of round icons (actions, items…);
  // the GM also gets Add to stage there.
  Hooks.on("renderTokenPF2eHUD", (app, element) => {
    const doc = app.token?.document;
    const src = subjectOf(doc);
    if ( !src ) return;
    const root = element instanceof HTMLElement ? element : (element?.[0] ?? app.element);
    const actions = hudActions(doc);
    if ( game.user.isGM ) actions.push({ cls: "pat-add-to-stage", icon: "pat-icon-add", tip: hudAddTip(), run: (el, event) => addFromTokenHud(doc, event) });   // PAT-18a–d
    for ( const row of new Set([...(root?.querySelectorAll("a[data-sidebar]") ?? [])].map(a => a.parentElement)) ) {
      if ( row.querySelector(".pat-hud-icon") ) continue;
      for ( const a of actions ) {
        const el = document.createElement("a");
        el.className = `pat-hud-icon ${a.cls} ${a.disabled ? "disabled" : ""}`;
        el.dataset.tooltip = a.tip;
        el.innerHTML = `<i class="${a.icon}" inert></i>`;
        el.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); if ( !a.disabled ) a.run(el, event); });
        row.append(el);
      }
    }
  });
}

/* ---------------- Wiring ---------------- */

export function registerCameos() {
  game.socket.on(CHANNEL, (msg, userId) => {
    if ( msg?.type === "cameoPlay" ) { playCameo(msg.cameo); return; }
    if ( msg?.type === "cameoRequest" ) { onRequest(msg, userId); return; }
    if ( (msg?.type === "cameoReply") && !game.user.isGM && (msg.to === game.user.id) ) {
      if ( msg.result === "rejected" ) ui.notifications.info(loc("Cameo.Rejected"));
      if ( msg.result === "muted" ) { ui.notifications.info(loc("Request.Muted")); noteMuted(msg.until); }
      if ( msg.result === "notAllowed" ) ui.notifications.info(loc("Cameo.NotAllowed"));
    }
  });
  registerHuds();
  document.addEventListener("pointerdown", event => { if ( picker && !picker.contains(event.target) ) closePicker(); }, true);
  onEscape(() => { if ( !picker ) return false; closePicker(); return true; });   // Esc closes the list, not Foundry's Game Menu

  if ( game.user.isGM ) {
    // Faces for player characters' portraits are found ahead (once each, kept), so their cameos have faces at once.
    const portraits = () => game.actors.filter(a => a.hasPlayerOwner && a.img).map(a => a.img);
    requestFaces(portraits());
    Hooks.on("updateActor", (actor, changes) => { if ( ("img" in changes) || ("ownership" in changes) ) requestFaces(portraits()); });
    Hooks.on("createActor", () => requestFaces(portraits()));
    ensureMacro().catch(err => console.warn(`${MOD} | Couldn't create the Show Emotion macro`, err));
  }
}
