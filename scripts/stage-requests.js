// PAT-65j: a player asks to be on stage: "Request spotlight" (players' wording; a lightbulb) on each of the player's
// own tokens in their Actor Lineup and token HUD sends a request to the GM; a card on the GM's screen offers Accept,
// Reject and Mute 5 min (cards stack, newest on top). Accept turns that character's puppet on if it's already on
// stage, or adds it and turns it on, and spotlights it; the stage itself is left as it is. World setting "Players can request to be on stage" (default on), and the
// GM's session mute in Backstage (PAT-65i). The cards themselves are shared with cameo requests (PAT-95).
import { MOD } from "./constants.js";
import { STAGE_HOOK, getState, isHiddenPuppet } from "./state.js";
import { addPuppet, toggleEye, togglePuppetsHidden, toggleSpotlight } from "./stage.js";
import { sourceFromActor, sourceFromToken } from "./entry-points.js";
import { MUTES_HOOK, playerMutes } from "./speaking.js";

const CHANNEL = `module.${MOD}`;
export const REQUESTS_HOOK = `${MOD}.requestsChanged`;
export const MUTE_MS = 5 * 60 * 1000;
const loc = (key, data) => data ? game.i18n.format(`PAT.${key}`, data) : game.i18n.localize(`PAT.${key}`);
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const allowed = () => !!game.settings.get(MOD, "playersRequestStage") && !playerMutes().requests;

/* ---------------- The player's side ---------------- */

const pending = new Set();   // token uuids with a request waiting for the GM
let mutedUntil = 0;          // the GM muted this player's requests until then (ms)

/** Players: the GM's "Mute 5 min" pauses this player's stage requests and cameos alike (PAT-65j, 90). */
export const playerMutedUntil = () => mutedUntil;
export function noteMuted(until) {
  mutedUntil = Math.max(mutedUntil, until || 0);
  Hooks.callAll(REQUESTS_HOOK);
  setTimeout(() => Hooks.callAll(REQUESTS_HOOK), Math.max(0, mutedUntil - Date.now()) + 50);   // Request spotlight comes back
}

/** A request is for a token, or (from the token controls' button, with no token on the scene) for an actor. */
const isActor = doc => doc?.documentName === "Actor";
const actorUuidOf = doc => (isActor(doc) ? doc.uuid : ((doc?.actorId && game.actors.get(doc.actorId)?.uuid) || null));

/** This character is already acting: the stage is showing and a puppet made from its token (or its actor) is turned on. */
function alreadyOn(doc) {
  const s = getState();
  if ( s.stage !== "showing" ) return false;
  const actorUuid = actorUuidOf(doc);
  return Object.values(s.puppets).some(p => p.eye && !isHiddenPuppet(s, p) && ((p.tokenUuid === doc.uuid) || (actorUuid && (p.actorUuid === actorUuid))));
}

export const REQUEST_ICON = "fa-solid fa-lightbulb";

/**
 * Request spotlight for one of the player's own tokens: null when it isn't offered (requests off, not theirs, or
 * already acting), else { waiting, muted, disabled, tip }.
 */
export function requestState(doc) {
  if ( game.user.isGM || !allowed() || !doc?.isOwner || alreadyOn(doc) ) return null;
  const muted = Date.now() < mutedUntil;
  const waiting = pending.has(doc.uuid);
  const tip = muted ? loc("Request.MutedTip") : (waiting ? loc("Request.WaitingTip") : loc("Request.AskTip"));
  return { waiting, muted, disabled: muted || waiting, tip };
}

/** The Actor Lineup's Request spotlight button for this token ("" when it isn't offered). */
export function requestButtonHTML(doc) {
  const r = requestState(doc);
  if ( !r ) return "";
  return `<button type="button" class="pat-al-request ${r.waiting ? "waiting" : ""}" ${r.disabled ? "disabled" : ""} data-tooltip="${esc(r.tip)}" aria-label="${esc(r.tip)}">
    <i class="${REQUEST_ICON}" inert></i></button>`;
}

/**
 * The player asked for the spotlight for this token (or actor). Returns what happened: "sent", or why not ("off",
 * "notYours", "acting", "muted", "waiting"); with `notify`, the player is told why when it wasn't sent.
 */
export function requestStage(doc, { notify = false } = {}) {
  const why = game.user.isGM ? "off" : !allowed() ? (playerMutes().requests ? "muted" : "off") : !doc?.isOwner ? "notYours"
    : alreadyOn(doc) ? "acting" : (Date.now() < mutedUntil) ? "muted" : pending.has(doc.uuid) ? "waiting" : null;
  if ( why ) {
    if ( notify ) ui.notifications.info(loc({ off: "Request.Off", notYours: "Request.NoCharacter", acting: "Request.Acting", muted: "Request.MutedTip", waiting: "Request.WaitingTip" }[why], { name: doc?.name ?? "" }));
    return why;
  }
  pending.add(doc.uuid);
  game.socket.emit(CHANNEL, { type: "stageRequest", tokenUuid: doc.uuid });
  ui.notifications.info(loc("Request.Sent"));
  Hooks.callAll(REQUESTS_HOOK);
  return "sent";
}

/**
 * PAT-65j: the players' Request spotlight button in the token controls (the same theatre masks that open Backstage for
 * the GM). Which character: the selected token if the player owns it; else their assigned character (its token on
 * this scene if it has one, else the actor); else, if they own just one character that one, or a short list to pick from.
 */
export async function requestFromControls() {
  if ( game.user.isGM ) return;
  const token = canvas?.tokens?.controlled?.find(t => t.document?.isOwner)?.document;
  let doc = token ?? null;
  if ( !doc && game.user.character?.isOwner ) {
    const a = game.user.character;
    doc = canvas?.tokens?.placeables?.find(t => (t.document.actorId === a.id) && t.document.isOwner)?.document ?? a;
  }
  if ( !doc ) {
    const mine = game.actors.filter(a => a.isOwner && a.hasPlayerOwner && (a.type === "character"));
    const list = mine.length ? mine : game.actors.filter(a => a.isOwner);
    if ( !list.length ) { ui.notifications.info(loc("Request.NoCharacter")); return; }
    if ( list.length === 1 ) doc = list[0];
    else {
      const id = await foundry.applications.api.DialogV2.wait({
        window: { title: loc("Request.Title") }, rejectClose: false,
        content: `<p>${esc(loc("Request.Pick"))}</p>`,
        buttons: list.slice(0, 8).map((a, i) => ({ action: a.id, label: a.name, default: i === 0 }))
      });
      doc = id ? game.actors.get(id) : null;
      if ( !doc ) return;
    }
  }
  return requestStage(doc, { notify: true });
}

/* ---------------- The GM's side ---------------- */

const userMutedUntil = new Map();   // GM: user id -> muted until (ms)
let box = null;                     // the stack of request cards

/** GM: this player's requests (stage and cameo) are paused with Mute 5 min. */
export const userMuted = userId => Date.now() < (userMutedUntil.get(userId) ?? 0);

function answer(userId, tokenUuid, result) {
  game.socket.emit(CHANNEL, { type: "stageReply", to: userId, tokenUuid, result, until: result === "muted" ? Date.now() + MUTE_MS : 0 });
}

/** Accept: the character's puppet on, adding it first if it isn't on stage, and spotlit (the stage is left as it is). */
async function accept(tokenUuid) {
  const doc = fromUuidSync(tokenUuid);
  if ( !doc ) return;
  const s = getState();
  const actorUuid = actorUuidOf(doc);
  let p = Object.values(s.puppets).find(x => x.tokenUuid === tokenUuid) ?? (actorUuid ? Object.values(s.puppets).find(x => x.actorUuid === actorUuid) : null);
  let id = p?.id ?? await addPuppet(isActor(doc) ? sourceFromActor(doc) : sourceFromToken(doc));   // no token on the scene: from the actor
  if ( !id ) return;
  if ( !getState().puppets[id]?.eye ) await toggleEye(id);
  if ( isHiddenPuppet(getState(), getState().puppets[id]) ) await togglePuppetsHidden(false);   // accepting means "on stage now" (PAT-35g); NPCs hidden alone stay hidden
  if ( !getState().puppets[id]?.spotlight ) await toggleSpotlight(id);   // they asked for the spotlight
}

/**
 * A card: the character's picture, a line of text (HTML) and Accept · Reject · Mute 5 min. Mute pauses that player's
 * stage requests and cameos for 5 minutes and answers their other waiting cards as muted.
 * @param {object} c  { userId, key, img, html, onAccept, onReject, onMuted }
 */
function card(c) {
  const el = document.createElement("div");
  el.className = "pat-request";
  el.innerHTML = `<img src="${esc(c.img)}" alt="">
    <div class="pat-request-body">
      <div class="pat-request-text">${c.html}</div>
      <div class="pat-request-buttons">
        <button type="button" data-r="accept"><i class="fa-solid fa-check" inert></i> ${loc("Request.Accept")}</button>
        <button type="button" data-r="reject"><i class="fa-solid fa-xmark" inert></i> ${loc("Request.Reject")}</button>
        <button type="button" data-r="mute"><i class="fa-solid fa-bell-slash" inert></i> ${loc("Request.Mute")}</button>
      </div>
    </div>`;
  el.addEventListener("click", async event => {
    const r = event.target.closest("button")?.dataset.r;
    if ( !r ) return;
    el.remove();
    if ( r === "accept" ) await c.onAccept?.();
    else if ( r === "reject" ) c.onReject?.();
    else { userMutedUntil.set(c.userId, Date.now() + MUTE_MS); c.onMuted?.(); dropRequestsFrom(c.userId); }
  });
  el.patMuted = c.onMuted;
  el.dataset.user = c.userId;
  el.dataset.key = c.key;
  return el;
}

/** Muting a player also clears their other waiting cards (they're answered as muted). */
function dropRequestsFrom(userId) {
  for ( const el of box?.querySelectorAll(`.pat-request[data-user="${userId}"]`) ?? [] ) { el.patMuted?.(); el.remove(); }
}

/**
 * Where the cards sit: at the right of the middle area (left of the sidebar), just under the Actor Lineup's row
 * when it's showing (so they never cover it, however long it gets), else near the top. They stack above
 * Foundry's notifications (CSS), so a notification can't cover Accept / Reject.
 */
function placeBox() {
  if ( !box ) return;
  const mid = document.getElementById("ui-middle")?.getBoundingClientRect();
  const right = mid?.width ? (window.innerWidth - mid.right) : 0;
  const row = document.querySelector(".pat-actor-lineup:not([hidden]) .pat-al-row")?.getBoundingClientRect();
  const top = row?.height ? row.bottom : (mid?.top ?? 0);
  box.style.right = `${right + 8}px`;
  box.style.top = `${top + 8}px`;
}

/** GM: show a card (the same key from the same player replaces its card: no duplicates; newest on top). */
export function showCard(c) {
  if ( !box ) {
    box = document.createElement("div");
    box.className = "pat-requests";
    document.body.append(box);
  }
  box.querySelector(`.pat-request[data-user="${c.userId}"][data-key="${CSS.escape(c.key)}"]`)?.remove();
  box.prepend(card(c));
  placeBox();
}

function showRequest({ userId, tokenUuid }) {
  const doc = fromUuidSync(tokenUuid);
  const user = game.users.get(userId);
  showCard({
    userId, key: `stage|${tokenUuid}`, img: doc?.actor?.img || doc?.img || doc?.texture?.src || "",
    html: loc("Request.Asks", { player: esc(user?.name ?? "?"), name: esc(doc?.name ?? "?") }),
    onAccept: async () => { answer(userId, tokenUuid, "accepted"); await accept(tokenUuid); },
    onReject: () => answer(userId, tokenUuid, "rejected"),
    onMuted: () => answer(userId, tokenUuid, "muted")
  });
}

/* ---------------- Wiring ---------------- */

export function registerStageRequests() {
  // Keep the cards under the lineup as the window, the sidebar or the lineup (shown, hidden, redrawn) changes.
  window.addEventListener("resize", placeBox);
  Hooks.on("collapseSidebar", () => { placeBox(); setTimeout(placeBox, 400); });
  for ( const hook of [STAGE_HOOK, REQUESTS_HOOK, MUTES_HOOK] ) Hooks.on(hook, () => requestAnimationFrame(placeBox));
  game.socket.on(CHANNEL, (msg, userId) => {
    if ( msg?.type === "stageRequest" ) {
      if ( !game.user.isGM || (game.users.activeGM !== game.user) || !userId ) return;
      const user = game.users.get(userId);
      const doc = fromUuidSync(msg.tokenUuid);
      if ( !doc?.testUserPermission?.(user, "OWNER") ) return;             // only for their own token (or character)
      if ( !allowed() || userMuted(userId) ) { answer(userId, msg.tokenUuid, "muted"); return; }
      showRequest({ userId, tokenUuid: msg.tokenUuid });
      return;
    }
    if ( (msg?.type === "stageReply") && !game.user.isGM && (msg.to === game.user.id) ) {
      pending.delete(msg.tokenUuid);
      const note = { accepted: "Request.Accepted", rejected: "Request.Rejected", muted: "Request.Muted" }[msg.result];
      if ( note ) ui.notifications.info(loc(note));
      if ( msg.result === "muted" ) noteMuted(msg.until);
      else Hooks.callAll(REQUESTS_HOOK);
    }
  });
}
