// PAT-44b: players set their own puppet's emotion. While a player's mouse is over a puppet they own (made from
// their actor or token) on the live stage, a small emoji button shows at the picture's top left; it opens the same
// grouped Emotion menu as Backstage, with a hide / show at the top (like the GM's badge toggle). The player's
// screen sends the choice to the active GM's screen, which checks the ownership and applies it, so everyone sees
// it play. World setting "Players can set their puppet's emotion" (default on): off = no button at all. Every
// player emotion action shares one 10 s timer with Show emotion (PAT-95c).
// PAT-44c: the GM gets the same button on any puppet on the stage (not a cameo), live or Preview. The GM's choice is
// a real change, applied straight away exactly as in Backstage (no timer, no request, no frozen notice).
import { MOD } from "./constants.js";
import { onEscape } from "./escape-first.js";
import { STAGE_HOOK, getState } from "./state.js";
import { getStageLayer } from "./stage-layer.js";
import { emotionName, getEmotion } from "./emotions.js";
import { emotionMenuHTML, placeEmotionList, placeEmotionSub } from "./emotion-menu.js";
import { MUTES_HOOK, ownsPuppet, playerMutes } from "./speaking.js";
import { setEmotionTimed, setPuppet, toggleEmotion, warnEmotionsOff, warnStagePaused } from "./stage.js";
import { ownedPuppetAt, puppetAt, puppetScreenRect } from "./stage-renderer.js";
import { playEmotionOnce } from "./emotion-once.js";
import { gmEmotionTurn, takeEmotionTurn } from "./cameos.js";
import { closeSearch, openSearch, searchInUse } from "./menu-search.js";

const CHANNEL = `module.${MOD}`;
/** Allowed by the world setting, and not muted by the GM for this session (PAT-65i). */
const allowed = () => !!game.settings.get(MOD, "playersSetEmotion") && !playerMutes().emotions;
/** The button may show on this screen: always for the GM (PAT-44c), for a player only while allowed. */
const canShow = () => game.user.isGM || allowed();
const loc = key => game.i18n.localize(`PAT.${key}`);

let root = null;        // the button and its menu (a div over the stage)
let shownFor = null;    // the puppet it's showing for
let open = false;
let hideTimer = null;
let over = false;       // the mouse is over the button or its menu
let lastHTML = "";     // the menu as last drawn

/** The whole screen is the room the menu has (it isn't inside a window). */
const screenBox = () => ({ top: 0, bottom: window.innerHeight });

function render() {
  if ( !root ) return;
  const p = shownFor && getState().puppets[shownFor];
  if ( !p || !canShow() ) { hide(); return; }
  if ( !open ) closeSearch(root);                       // PAT-44d: a closed list forgets its search
  const cur = p.emotion || "";
  const top = cur ? `<button type="button" class="pat-emo-hide" data-off="${p.emotionOff ? "1" : ""}">
      <i class="fa-solid ${p.emotionOff ? "fa-eye" : "fa-eye-slash"} pat-emo-badge" inert></i> ${loc(p.emotionOff ? "PlayerEmotion.Show" : "PlayerEmotion.Hide")}</button>
      <div class="pat-fx-sep"></div>` : "";
  const html = emotionMenuHTML(cur, { open, compact: true, top, off: !!p.emotionOff, modes: true, search: "stage-emo" });   // PAT-41b: pin / stopwatch / 1×
  // A stage change that doesn't alter the menu (e.g. an emotion marked as played) keeps it as it is, so a scrolled
  // list doesn't jump back to the top under the mouse; a real change rebuilds it and keeps the scroll place.
  if ( html !== lastHTML ) {
    const scrollTop = root.querySelector(".pat-emo-list")?.scrollTop ?? 0;
    root.innerHTML = lastHTML = html;
    place();
    const list = root.querySelector(".pat-emo-list");
    if ( list ) list.scrollTop = scrollTop;
  }
  else place();
}

/** At the picture's top left (kept on screen); the open list under or over the button. */
function place() {
  const r = shownFor && puppetScreenRect(shownFor);
  if ( !r ) { hide(); return; }
  root.style.left = `${Math.max(4, Math.min(r.left + 6, window.innerWidth - 60))}px`;
  root.style.top = `${Math.max(4, Math.min(r.top + 6, window.innerHeight - 40))}px`;
  if ( open ) {                                         // measuring the list resets its scroll: keep the place
    const list = root.querySelector(".pat-emo-list"), scrollTop = list?.scrollTop ?? 0;
    placeEmotionList(root.querySelector(".pat-emo-menu"), screenBox());
    if ( list ) list.scrollTop = scrollTop;
  }
}

function show(id) {
  clearTimeout(hideTimer);
  if ( shownFor !== id ) { shownFor = id; open = false; }
  root.hidden = false;
  render();
}

function hide() {
  clearTimeout(hideTimer);
  shownFor = null;
  open = false;
  over = false;
  lastHTML = "";
  if ( root ) { root.hidden = true; root.innerHTML = ""; }
}

/** Leaving the puppet (and not onto the button or its open menu) hides it after a short grace. */
function scheduleHide() {
  if ( open || over || !shownFor ) return;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { if ( !open && !over ) hide(); }, 400);
}

function request(type, id, emotion, mode) {
  game.socket.emit(CHANNEL, { type, id, emotion, mode });
}

/** PAT-44c: the GM's choice, applied straight away as in Backstage. 1×: plays now (queued while frozen, waits for the icon). */
async function gmApply(id, emotion, mode) {
  if ( mode === "off" ) return toggleEmotion(id);
  if ( mode === "timed" ) { warnEmotionsOff(id); return setEmotionTimed(id, emotion); }
  if ( (mode === "once") || (mode === "name") ) {
    const result = await playEmotionOnce(id, emotion);
    if ( result === "queued" ) ui.notifications.info(loc("EmotionMode.OnceQueued"));
    else if ( result === "staged" ) warnEmotionsOff(id);
    else if ( result === "notOnScreen" ) { if ( mode === "name" ) setPuppet(id, { emotion }); else ui.notifications.info(loc("EmotionMode.NotOnStage")); }
    return;
  }
  if ( emotion ) warnEmotionsOff(id);
  return setPuppet(id, { emotion: emotion || "" });     // pin (or <clear>)
}

export function registerPlayerEmotes() {
  // The active GM applies players' requests (only for a puppet that player owns, and only while allowed).
  game.socket.on(CHANNEL, (msg, userId) => {
    if ( !["playerEmotion", "playerEmotionOff"].includes(msg?.type) ) return;
    if ( !game.user.isGM || (game.users.activeGM !== game.user) || !allowed() ) return;
    const user = game.users.get(userId);
    if ( !getState().puppets[msg.id] || !ownsPuppet(msg.id, user) ) return;
    if ( getState().paused ) return;                     // PAT-35f: paused: a player's change is ignored (they were told)
    if ( !gmEmotionTurn(userId) ) return;                // the shared timer (PAT-95c)
    if ( msg.type === "playerEmotion" ) {
      if ( (msg.mode === "timed") && getEmotion(msg.emotion) ) setEmotionTimed(msg.id, msg.emotion, { byPlayer: true });    // PAT-41b: held for the set time, then <clear>
      else if ( (msg.mode === "once") && getEmotion(msg.emotion) ) playEmotionOnce(msg.id, msg.emotion).then(r => { if ( r === "notOnScreen" ) setPuppet(msg.id, { emotion: msg.emotion }, { byPlayer: true }); });   // played once, then back (kept if it isn't on screen; waits if the icon is off)
      else setPuppet(msg.id, { emotion: msg.emotion || "" }, { byPlayer: true });
    }
    else toggleEmotion(msg.id, { byPlayer: true });
  });

  const layer = getStageLayer();
  if ( !layer ) return;
  root = document.createElement("div");
  root.className = "pat-backstage pat-player-emo";      // pat-backstage: the menu shares Backstage's look
  root.hidden = true;
  layer.append(root);

  root.addEventListener("pointerenter", () => { over = true; clearTimeout(hideTimer); });
  root.addEventListener("pointerleave", () => { over = false; scheduleHide(); });
  root.addEventListener("pat-search", () => place());   // PAT-44d: fewer or more rows: place the list again
  root.addEventListener("pointerover", event => placeEmotionSub(event.target.closest?.(".pat-fx-row"), screenBox()));
  root.addEventListener("scroll", event => {
    if ( event.target.classList?.contains("pat-fx-list") ) placeEmotionSub(event.target.querySelector(".pat-fx-row:hover"), screenBox());
  }, true);
  root.addEventListener("click", event => {
    const id = shownFor;
    if ( !id ) return;
    if ( game.user.isGM ) Hooks.callAll(`${MOD}.selectPuppet`, id);   // PAT-34g: using its button selects it in Backstage too
    if ( event.target.closest(".pat-emo-toggle") ) { open = !open; render(); if ( open ) openSearch(root); return; }
    if ( game.user.isGM ) {                              // PAT-44c: the GM's change is applied here, as in Backstage
      const modeBtn = event.target.closest(".pat-emo-mode");
      const pick = event.target.closest(".pat-emo-item");
      if ( event.target.closest(".pat-emo-hide") ) gmApply(id, "", "off");
      else if ( modeBtn ) gmApply(id, modeBtn.dataset.emotion, modeBtn.dataset.mode === "timed" ? "timed" : (modeBtn.dataset.mode === "once" ? "once" : "pin"));
      else if ( pick ) gmApply(id, pick.dataset.emotion, pick.dataset.emotion ? "name" : "pin");   // the name plays it once (pinned if nothing is on screen)
      else return;
      open = false; render(); return;
    }
    if ( event.target.closest(".pat-emo-hide") ) { open = false; if ( !warnStagePaused() && takeEmotionTurn() ) request("playerEmotionOff", id); render(); return; }
    const modeBtn = event.target.closest(".pat-emo-mode");
    if ( modeBtn ) { open = false; if ( !warnStagePaused() && takeEmotionTurn() ) { warnEmotionsOff(id); request("playerEmotion", id, modeBtn.dataset.emotion, modeBtn.dataset.mode); } render(); return; }
    const pick = event.target.closest(".pat-emo-item");
    if ( pick ) { open = false; if ( !warnStagePaused() && takeEmotionTurn() ) { if ( pick.dataset.emotion ) warnEmotionsOff(id); request("playerEmotion", id, pick.dataset.emotion, pick.dataset.emotion ? "once" : undefined); } render(); }   // the name plays it once (PAT-41b)
  });
  document.addEventListener("pointerdown", event => {
    if ( open && !root.contains(event.target) ) { open = false; render(); scheduleHide(); }
  }, true);
  onEscape(() => { if ( !open ) return false; open = false; render(); return true; });   // Esc closes the menu, not Foundry's Game Menu

  window.addEventListener("pointermove", event => {
    if ( !canShow() ) { if ( shownFor ) hide(); return; }
    if ( over ) return;
    if ( open && searchInUse(root) ) return;              // typing a search: stay on this puppet's menu
    const id = game.user.isGM ? puppetAt(event.clientX, event.clientY, event.target) : ownedPuppetAt(event.clientX, event.clientY);
    if ( id ) show(id);
    else scheduleHide();
  }, { passive: true });

  // The stage changed (an emotion was applied, the puppet moved or left, the setting changed): redraw or hide.
  Hooks.on(STAGE_HOOK, () => { if ( shownFor ) render(); });
  Hooks.on(`${MOD}.refreshStage`, () => { if ( shownFor ) render(); });
  Hooks.on(MUTES_HOOK, () => { if ( shownFor ) render(); });   // muted: the button goes
}
