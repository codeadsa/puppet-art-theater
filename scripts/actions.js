// The three image actions (PAT-10 to 13), shared by the hover toolbar and the image popout.
import { addBackdrop, addPuppet } from "./stage.js";
import { openBackstage } from "./backstage.js";

const loc = (key, data) => data ? game.i18n.format(`PAT.${key}`, data) : game.i18n.localize(`PAT.${key}`);

/** Add to backdrop is available (the backdrop row exists since phase 3). */
export const backdropReady = () => true;

/** Copy a path to the clipboard; flash a tick on the button (in a detached window the notice shows in the main window). */
export async function copyArtPath(path, button) {
  await game.clipboard.copyPlainText(path);
  ui.notifications.info(loc("Notice.Copied", { path }));
  const icon = button?.querySelector("i");
  if ( !icon ) return;
  const was = icon.className;
  icon.className = "fa-solid fa-check";
  setTimeout(() => { icon.className = was; }, 900);
}

/**
 * Add something to the stage as a puppet, and open Backstage (PAT-12, 19).
 * @param {object} source  { img, actorUuid?, tokenUuid?, label? } where it came from (PAT-25)
 */
export async function addToStage(source) {
  await openBackstage();
  return addPuppet(source);
}

/**
 * PAT-13, 71e: add an image to the backdrop row. A small popup asks whether to show it now
 * (it becomes the active backdrop) or just add it to the row. Opens Backstage, like Add to stage.
 */
export async function addToBackdrop(path) {
  if ( !game.user.isGM || !path ) return;
  const esc = foundry.utils.escapeHTML;
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: loc("Backdrop.AddTitle"), icon: "fa-solid fa-panorama" },
    content: `<div class="pat-bd-add"><img src="${esc(path)}" alt=""><p>${loc("Backdrop.AddBody")}</p></div>`,
    buttons: [
      { action: "show", label: loc("Backdrop.ShowNow"), icon: "fa-solid fa-eye", default: true },
      { action: "row", label: loc("Backdrop.AddToRow"), icon: "fa-solid fa-plus" }
    ],
    rejectClose: false
  });
  if ( (choice !== "show") && (choice !== "row") ) return;
  await openBackstage();
  return addBackdrop(path, { show: choice === "show" });
}
