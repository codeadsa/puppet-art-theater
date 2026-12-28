// Image popout title bar (PAT-15a): Add to backdrop · Copy art path · Add to stage, as icons
// left of the ⋮ menu, GM only. Works when the popout is detached too. If the popout was
// opened from an actor's sheet, Add to stage treats it as that actor.
import { addToBackdrop, addToStage, backdropReady, copyArtPath } from "./actions.js";
import { pathOf } from "./image-overlay.js";
import { sourceFromActor } from "./entry-points.js";

const ACTIONS = [
  { id: "add-to-backdrop", icon: "fa-solid fa-panorama", tip: "PAT.Action.AddToBackdrop",
    enabled: backdropReady, disabledTip: "PAT.Action.AddToBackdropSoon" },
  { id: "copy-path", icon: "fa-solid fa-link", tip: "PAT.Action.CopyArtPath" },
  { id: "add-to-stage", icon: "fa-solid fa-user-plus", tip: "PAT.Action.AddToStage" }
];

/** The path Foundry uses for an image src (the same rule as the hover toolbar). */
const cleanPath = src => pathOf({ getAttribute: () => src ?? "" });

async function onAction(app, id, button) {
  const src = cleanPath(app.options.src);
  if ( id === "copy-path" ) return copyArtPath(src, button);
  if ( id === "add-to-backdrop" ) return addToBackdrop(src);
  if ( id === "add-to-stage" ) {
    const related = app.options.uuid ? await foundry.utils.fromUuid(app.options.uuid) : null;
    if ( related instanceof Actor ) {
      // Same rule as the sheet's own icon: a sheet opened from a token uses that token's name (PAT-21a).
      const source = sourceFromActor(related);
      if ( source ) return addToStage({ ...source, img: src });
    }
    return addToStage({ img: src });
  }
}

export function registerPopoutButtons() {
  Hooks.on("renderImagePopout", app => {
    if ( !game.user.isGM ) return;
    const header = app.window?.header;
    const menu = app.window?.controls;            // the ⋮ button
    if ( !header || !menu || header.querySelector(".pat-popout-action") ) return;
    for ( const a of ACTIONS ) {
      const enabled = a.enabled ? a.enabled() : true;
      const btn = document.createElement("button");
      btn.type = "button";
      // "header-control" keeps a click from starting a window drag.
      btn.className = `header-control icon ${a.icon} pat-popout-action`;
      btn.dataset.patAction = a.id;
      const tip = game.i18n.localize(enabled ? a.tip : (a.disabledTip ?? a.tip));
      btn.dataset.tooltip = tip;
      btn.setAttribute("aria-label", tip);
      if ( !enabled ) btn.classList.add("disabled");
      btn.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();
        if ( btn.classList.contains("disabled") ) return;
        onAction(app, a.id, btn).catch(err => {
          console.error("Puppet Art Theater popout |", err);
          ui.notifications.error(`Puppet Art Theater: ${err.message}`);
        });
      });
      menu.insertAdjacentElement("beforebegin", btn);
    }
  });
}
