// The Actor Lineup (PAT-65 to 65i): while a backdrop covers the map, a row of token pictures at the
// top centre of the map area, so players still reach their tokens. Players see the tokens they own,
// then the ones the GM shares; the GM sees every token, with an eye to share it, Share all, Add to
// stage (icon or drag into Backstage), and a cameo button (PAT-95). Click = select the real token, double-click = its sheet,
// hover + T = target (Shift+T adds). Token-anchored HUDs are hidden meanwhile (PAT-65i).
import { MOD } from "./constants.js";
import { STAGE_HOOK, commit, getState } from "./state.js";
import { sourceFromToken } from "./entry-points.js";
import { addToStage } from "./actions.js";
import { MUTES_HOOK } from "./speaking.js";
import { REQUESTS_HOOK, requestButtonHTML, requestStage } from "./stage-requests.js";
import { cameoButtonHTML, openCameoPicker } from "./cameos.js";

export const LINEUP_DRAG_TYPE = "application/x-pat-lineup-token";
const loc = key => game.i18n.localize(`PAT.${key}`);
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

let lineup = null;        // the lineup element (inside the stage layer)
let shown = false;
let hoverId = null;      // the lineup token under the mouse (for T)
let queued = false;

/* -------------------------------------------- */
/*  Showing and hiding                          */
/* -------------------------------------------- */

/** Called by the stage renderer: a backdrop covers the map on this screen (true) or not. */
export function setLineupVisible(on) {
  on = !!on && !!canvas?.ready;
  document.body.classList.toggle("pat-backdrop-up", !!on);   // PAT-65i: token-anchored HUDs hide (CSS)
  if ( on === shown ) return;
  shown = on;
  if ( !lineup ) return;
  lineup.hidden = !on;
  if ( on ) render();
  else hoverId = null;
}

/** Redraw soon (several changes in a row are drawn once). */
function refresh() {
  if ( !shown || queued ) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; render(); });
}

/* -------------------------------------------- */
/*  Which tokens, in which order                */
/* -------------------------------------------- */

const isShared = doc => getState().sharedTokens?.includes(doc.uuid);

/** { mine, shared } for this user (PAT-65, 65c, 65d). */
function tokensFor() {
  const all = canvas?.tokens?.placeables ?? [];
  if ( game.user.isGM ) {
    const party = all.filter(t => t.document.hasPlayerOwner);
    const others = all.filter(t => !t.document.hasPlayerOwner);
    return { mine: party, shared: others };
  }
  const visible = all.filter(t => !t.document.hidden);   // hidden tokens never show to players
  return {
    mine: visible.filter(t => t.document.isOwner),
    shared: visible.filter(t => !t.document.isOwner && isShared(t.document))
  };
}

/* -------------------------------------------- */
/*  Drawing                                     */
/* -------------------------------------------- */

/** Foundry's target marker: four arrows pointing in at the corners. */
const TARGET_ARROWS = `<svg class="pat-al-target" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
  <g fill="#ff9829" stroke="#000" stroke-width="3" stroke-linejoin="round">
    <path d="M2,2 L24,2 L2,24 Z"/><path d="M98,2 L76,2 L98,24 Z"/><path d="M2,98 L24,98 L2,76 Z"/><path d="M98,98 L76,98 L98,76 Z"/>
  </g></svg>`;

function tokenHTML(t, { gmOther = false } = {}) {
  const doc = t.document;
  const owner = game.user.isGM || doc.isOwner;
  // Like the map (PAT-65f b): your own target gets Foundry's corner arrows, other users' targets their coloured pips.
  const mine = t.targeted.has(game.user);
  const pips = [...t.targeted].filter(u => u !== game.user).slice(0, 4)
    .map(u => `<span class="pat-al-pip" style="background:${esc(u.color?.css ?? u.color ?? "#fff")}"></span>`).join("");
  const shared = isShared(doc);
  return `
    <div class="pat-al-token ${t.controlled ? "selected" : ""} ${doc.hidden ? "is-hidden" : ""} ${owner ? "" : "target-only"}"
      data-token="${doc.id}" data-tooltip="${esc(doc.name)}" ${game.user.isGM ? `draggable="true"` : ""}>
      <img src="${esc(doc.texture?.src)}" alt="" draggable="false">
      ${mine ? TARGET_ARROWS : ""}
      ${pips ? `<div class="pat-al-pips">${pips}</div>` : ""}
      ${gmOther ? `<button type="button" class="pat-al-eye ${shared ? "on" : ""}" data-tooltip="${esc(loc(shared ? "Lineup.SharedTip" : "Lineup.ShareTip"))}">
        <i class="fa-solid ${shared ? "fa-eye" : "fa-eye-slash"}" inert></i></button>` : ""}
      ${game.user.isGM ? `<button type="button" class="pat-al-add" data-tooltip="${esc(loc("Action.AddToStage"))}"><i class="fa-solid fa-user-plus" inert></i></button>` : requestButtonHTML(doc)}
      ${cameoButtonHTML(doc)}
    </div>`;
}

function render() {
  if ( !lineup || !shown ) return;
  const { mine, shared } = tokensFor();
  const gm = game.user.isGM;
  const parts = [];
  parts.push(mine.map(t => tokenHTML(t)).join(""));
  if ( mine.length && shared.length ) parts.push(`<span class="pat-al-sep"></span>`);
  parts.push(shared.map(t => tokenHTML(t, { gmOther: gm })).join(""));
  // PAT-65f(a): Share all, which turns into Hide all once every token the players don't own is shared
  // (their own tokens always show to them and aren't affected).
  if ( gm && shared.length ) {
    const all = shared.every(t => isShared(t.document));
    parts.push(`<button type="button" class="pat-al-shareall" data-share="${all ? "hide" : "share"}" data-tooltip="${esc(loc(all ? "Lineup.HideAllTip" : "Lineup.ShareAllTip"))}">
      <i class="fa-solid ${all ? "fa-eye-slash" : "fa-eye"}" inert></i> ${loc(all ? "Lineup.HideAll" : "Lineup.ShareAll")}</button>`);
  }
  const empty = !mine.length && !shared.length;
  lineup.innerHTML = empty ? "" : `<div class="pat-al-row">${parts.join("")}</div>`;
  lineup.classList.toggle("empty", empty);
  place();
}

/** PAT-65, 65f(c): centred at the top of the map area, between Foundry's side panels, scrolling when crowded. */
function place() {
  if ( !lineup ) return;
  const mid = document.getElementById("ui-middle")?.getBoundingClientRect();
  const left = mid?.width ? mid.left : 0;
  const width = mid?.width ? mid.width : window.innerWidth;
  lineup.style.left = `${left + 8}px`;
  lineup.style.width = `${Math.max(100, width - 16)}px`;
  lineup.style.top = `${(mid?.top ?? 0) + 8}px`;
}

/* -------------------------------------------- */
/*  Interaction                                 */
/* -------------------------------------------- */

const tokenOf = el => {
  const id = el?.closest?.(".pat-al-token")?.dataset.token;
  return id ? canvas.tokens?.get(id) : null;
};

async function toggleShare(doc) {
  await commit(s => {
    const list = new Set(s.sharedTokens ?? []);
    if ( list.has(doc.uuid) ) list.delete(doc.uuid); else list.add(doc.uuid);
    s.sharedTokens = [...list];
  });
}

/** Share (or stop sharing) every token on this scene that the players don't own. */
async function shareAll(on = true) {
  const docs = new Set((canvas.tokens?.placeables ?? []).filter(t => !t.document.hasPlayerOwner).map(t => t.document.uuid));
  await commit(s => {
    const list = new Set(s.sharedTokens ?? []);
    for ( const u of docs ) { if ( on ) list.add(u); else list.delete(u); }
    s.sharedTokens = [...list];
  });
}

function wire() {
  lineup.addEventListener("click", event => {
    const all = event.target.closest(".pat-al-shareall");
    if ( all ) return game.user.isGM && shareAll(all.dataset.share !== "hide");
    const t = tokenOf(event.target);
    if ( !t ) return;
    if ( event.target.closest(".pat-al-eye") ) return game.user.isGM && toggleShare(t.document);
    if ( event.target.closest(".pat-al-add") ) return game.user.isGM && addToStage(sourceFromToken(t.document));
    if ( event.target.closest(".pat-al-request") ) return requestStage(t.document);   // PAT-65j: Request spotlight
    const cam = event.target.closest(".pat-al-cameo");                                // PAT-95: show a cameo
    if ( cam ) { const r = cam.getBoundingClientRect(); return openCameoPicker(sourceFromToken(t.document), { x: r.right + 6, y: r.bottom + 4 }); }
    // PAT-65a, 65e: selecting needs ownership; shared tokens the player doesn't own can only be targeted.
    if ( !(game.user.isGM || t.document.isOwner) ) return;
    t.control({ releaseOthers: !event.shiftKey });
  });
  lineup.addEventListener("dblclick", event => {
    if ( event.target.closest("button") ) return;
    const t = tokenOf(event.target);
    if ( t && (game.user.isGM || t.document.isOwner) ) t.actor?.sheet?.render(true);
  });
  lineup.addEventListener("pointerover", event => { hoverId = event.target.closest?.(".pat-al-token")?.dataset.token ?? null; });
  lineup.addEventListener("pointerleave", () => { hoverId = null; });
  // PAT-65h: drag a lineup token into Backstage (GM).
  lineup.addEventListener("dragstart", event => {
    const t = tokenOf(event.target);
    if ( !t || !game.user.isGM ) return;
    event.dataTransfer.setData(LINEUP_DRAG_TYPE, t.document.uuid);
    event.dataTransfer.setData("text/plain", t.document.name ?? "");
    event.dataTransfer.effectAllowed = "copy";
  });
  // PAT-65e: hover + T targets (Shift+T adds), caught before Foundry's own target key (which only sees the map).
  window.addEventListener("keydown", event => {
    if ( !shown || !hoverId || event.repeat ) return;
    if ( (event.key !== "t") && (event.key !== "T") ) return;
    if ( event.ctrlKey || event.altKey || event.metaKey ) return;
    const a = document.activeElement;
    if ( a && (a.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(a.tagName)) ) return;
    const t = canvas.tokens?.get(hoverId);
    if ( !t ) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    t.setTarget(!t.isTargeted, { releaseOthers: !event.shiftKey });
  }, { capture: true });
}

/* -------------------------------------------- */
/*  Set-up                                      */
/* -------------------------------------------- */

export function initActorLineup(layer) {
  if ( !layer || lineup ) return;
  lineup = document.createElement("div");
  lineup.className = "pat-actor-lineup";
  lineup.hidden = true;
  layer.append(lineup);
  wire();
  for ( const hook of ["createToken", "updateToken", "deleteToken", "controlToken", "targetToken", "updateActor", "canvasReady", STAGE_HOOK] ) {
    Hooks.on(hook, refresh);
  }
  Hooks.on("collapseSidebar", () => { place(); setTimeout(place, 400); });
  Hooks.on(MUTES_HOOK, refresh);                 // a players' requests mute hides or shows their Request spotlight
  Hooks.on(REQUESTS_HOOK, refresh);
  Hooks.on(`${MOD}.refreshStage`, refresh);   // e.g. the world setting that offers Request spotlight
  window.addEventListener("resize", place);
}
