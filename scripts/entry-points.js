// Adding from sheets, the Actors sidebar and tokens (PAT-15b, 15c, 18, 21a, 21c, 21e, 25). GM only.
// Every puppet made from an actor or token uses the actor's portrait (PAT-15c); its label is
// the token name, or from a sheet/sidebar the prototype token's name (PAT-21a).
import { addToStage } from "./actions.js";
import { addFromTokenHud, hudAddTip } from "./add-tokens.js";
import { commit, getState } from "./state.js";

const tip = () => game.i18n.localize("PAT.Action.AddToStage");

/** Where a puppet comes from when made from a token (linked or not). */
export function sourceFromToken(token) {
  const doc = token?.document ?? token;
  if ( !doc ) return null;
  const base = game.actors.get(doc.actorId);
  return {
    img: doc.actor?.img || base?.img || doc.texture?.src,
    actorUuid: base?.uuid ?? null,
    tokenUuid: doc.uuid,
    label: doc.name ?? ""
  };
}

/** Where a puppet comes from when made from an actor (sheet or sidebar). */
export function sourceFromActor(actor) {
  if ( !actor ) return null;
  if ( actor.isToken && actor.token ) return sourceFromToken(actor.token); // sheet opened from an unlinked token
  return { img: actor.img, actorUuid: actor.uuid, label: actor.prototypeToken?.name || actor.name };
}

const addActor = actor => { const src = sourceFromActor(actor); if ( src?.img ) return addToStage(src); };

/* -------------------------------------------- */
/*  Actor sheet title bar (PAT-15b)             */
/* -------------------------------------------- */

function registerSheetButton() {
  // Older sheets (PF2e's): a header button, icon only, leftmost.
  Hooks.on("getActorSheetHeaderButtons", (app, buttons) => {
    if ( !game.user.isGM || !app.document ) return;
    buttons.unshift({
      label: "", class: "pat-add-to-stage", icon: "pat-icon-add",
      onclick: () => addActor(app.document)
    });
  });
  // Older sheets have no tooltip option for header buttons: add it after render.
  Hooks.on("renderActorSheet", app => {
    const el = app.element?.[0] ?? app.element;
    const btn = el?.querySelector?.(".header-button.pat-add-to-stage");
    if ( btn ) { btn.dataset.tooltip = tip(); btn.setAttribute("aria-label", tip()); }
  });

  // Newer (ApplicationV2) sheets: an icon left of the ⋮ menu.
  Hooks.on("renderActorSheetV2", app => {
    if ( !game.user.isGM || !app.document ) return;
    const header = app.window?.header;
    const menu = app.window?.controls;
    if ( !header || !menu || header.querySelector(".pat-add-to-stage") ) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "header-control icon pat-icon-add pat-add-to-stage";
    btn.dataset.tooltip = tip();
    btn.setAttribute("aria-label", tip());
    btn.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); addActor(app.document); });
    menu.insertAdjacentElement("beforebegin", btn);
  });
}

/* -------------------------------------------- */
/*  Actors sidebar right-click (PAT-15)         */
/* -------------------------------------------- */

function registerSidebarEntry() {
  Hooks.on("getActorContextOptions", (app, options) => {
    options.push({
      label: "PAT.Action.AddToStage",
      icon: "pat-icon-add",
      visible: () => game.user.isGM,
      onClick: (event, li) => addActor(game.actors.get(li.closest("[data-entry-id]")?.dataset.entryId))
    });
  });
}

/* -------------------------------------------- */
/*  Token HUD (PAT-18)                          */
/* -------------------------------------------- */

function registerTokenHud() {
  Hooks.on("renderTokenHUD", (hud, html) => {
    if ( !game.user.isGM ) return;
    const root = html instanceof HTMLElement ? html : (html?.[0] ?? hud.element);
    const col = root?.querySelector(".col.right") ?? root?.querySelector(".col.left");
    if ( !col || col.querySelector(".pat-add-to-stage") ) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "control-icon pat-add-to-stage";
    btn.dataset.tooltip = hudAddTip();                     // PAT-18c: names the Shift+click shortcut
    btn.setAttribute("aria-label", hudAddTip());
    btn.innerHTML = `<i class="pat-icon-add" inert></i>`;
    btn.addEventListener("click", event => {               // PAT-18a–d: every selected token, the prompt, Shift+click
      event.preventDefault();
      event.stopPropagation();
      addFromTokenHud(hud.document ?? hud.object?.document, event);
    });
    col.append(btn);
  });
}

/* -------------------------------------------- */
/*  Axeom HUD PF2e (replaces the token HUD)     */
/* -------------------------------------------- */

// Axeom HUD swaps Foundry's token HUD for its own menu (class AxTokenHud), so the button
// above never shows. Add a matching "Add to stage" row right after its "Target" row.
function registerAxeomHud() {
  Hooks.on("renderAxTokenHud", (hud, html) => {
    if ( !game.user.isGM ) return;
    const root = html instanceof HTMLElement ? html : (html?.[0] ?? hud.element);
    if ( !root || root.querySelector(".pat-add-to-stage") ) return;
    const target = root.querySelector('.ax-th-menu-item[data-action="target"]');
    const row = document.createElement("div");
    row.className = "ax-th-menu-item pat-add-to-stage";
    row.innerHTML = `<i class="pat-icon-add ax-th-menu-icon" inert></i><span class="ax-th-menu-label"></span>`;
    row.querySelector(".ax-th-menu-label").textContent = tip();
    row.dataset.tooltip = hudAddTip();
    row.addEventListener("click", event => {               // PAT-18a–d, as on Foundry's token HUD
      event.preventDefault();
      event.stopPropagation();
      addFromTokenHud(hud.document ?? hud.object?.document ?? hud.object, event);
    });
    if ( target ) target.insertAdjacentElement("afterend", row);
    else root.querySelector(".ax-th-menu-item:last-of-type")?.insertAdjacentElement("afterend", row);
  });
}

/* -------------------------------------------- */
/*  Labels follow renames (PAT-21c)             */
/* -------------------------------------------- */

function registerRenameFollow() {
  const relabel = (match, name) => {
    if ( !game.user.isGM || !name ) return;
    const hits = Object.values(getState().puppets).filter(p => match(p) && (p.label === null) && (p.autoLabel !== name));
    if ( !hits.length ) return;
    commit(s => { for ( const p of hits ) if ( s.puppets[p.id] ) s.puppets[p.id].autoLabel = name; });
  };
  // A token renamed: puppets made from that token.
  Hooks.on("updateToken", (doc, changes) => {
    if ( "name" in changes ) relabel(p => p.tokenUuid === doc.uuid, doc.name);
  });
  // A prototype token renamed: puppets made from that actor's sheet or sidebar entry.
  Hooks.on("updateActor", (actor, changes) => {
    const name = changes.prototypeToken?.name;
    if ( name !== undefined ) relabel(p => !p.tokenUuid && (p.actorUuid === actor.uuid), actor.prototypeToken.name);
  });
}

/* -------------------------------------------- */
/*  Pictures follow portrait changes (PAT-21e)  */
/* -------------------------------------------- */

function registerPortraitFollow() {
  // Every puppet made from this actor (or, for a token's own copy of its actor, that token) takes the portrait it now
  // shows, however far behind it was, unless it was added with a picture of its own (ownPicture, set by addPuppet).
  Hooks.on("updateActor", (actor, changes) => {
    if ( !("img" in changes) || !actor.img ) return;
    if ( !game.user.isGM || (game.users.activeGM && (game.users.activeGM !== game.user)) ) return;   // the active GM saves it
    const token = actor.isToken ? actor.token : null;
    const shown = p => (token ? actor.img : (p.tokenUuid && fromUuidSync(p.tokenUuid, { strict: false })?.actor?.img) || actor.img);
    const mine = p => !p.ownPicture && (token ? (p.tokenUuid === token.uuid) : (p.actorUuid === actor.uuid));
    const hits = Object.values(getState().puppets).filter(mine).map(p => [p.id, shown(p)]).filter(([id, img]) => img && (img !== getState().puppets[id].img));
    if ( !hits.length ) return;
    commit(st => { for ( const [id, img] of hits ) if ( st.puppets[id] ) st.puppets[id].img = img; });
  });
}

export function registerEntryPoints() {
  registerSheetButton();
  registerSidebarEntry();
  registerTokenHud();
  registerAxeomHud();
  registerRenameFollow();
  registerPortraitFollow();
}

