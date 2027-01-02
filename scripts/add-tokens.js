// Add to stage from the token HUD with several tokens (PAT-18a to 18d): the prompt, Shift+click and Show all in a new stage.
import { addPuppets } from "./stage.js";
import { openBackstage } from "./backstage.js";
import { currentStage, newStage, switchTo } from "./stages.js";
import { sourceFromToken } from "./entry-points.js";
import { addToStage } from "./actions.js";

const loc = (key, data) => data ? game.i18n.format(`PAT.${key}`, data) : game.i18n.localize(`PAT.${key}`);

/** The HUD button's tooltip: it names the Shift+click shortcut (PAT-18c). */
export const hudAddTip = () => loc("Action.AddToStageHud");

/**
 * PAT-18a: the tokens a token HUD's Add to stage acts on: every selected token when the right-clicked one is among
 * them, else that one alone. Sorted left to right on the map (then top to bottom), the order the fill order takes them in.
 */
export function hudTokens(doc) {
  const sel = canvas.tokens?.controlled?.map(t => t.document) ?? [];
  const list = ((sel.length > 1) && sel.some(d => d.id === doc?.id)) ? sel : (doc ? [doc] : []);
  return [...list].sort((a, b) => (a.x - b.x) || (a.y - b.y));
}

/**
 * The token HUD's Add to stage (Foundry's HUD, Axeom's row, pf2e-hud's icon), PAT-18a–c:
 * Shift+click: Show all in a new stage, no prompt · one token: added straight away · several: the prompt.
 */
export async function addFromTokenHud(doc, event) {
  if ( !game.user.isGM ) return;
  const sources = hudTokens(doc).map(d => sourceFromToken(d)).filter(s => s?.img);
  if ( !sources.length ) return;
  if ( event?.shiftKey ) return showInNewStage(sources);
  if ( sources.length === 1 ) return addToStage(sources[0]);
  return promptAdd(sources);
}

/**
 * PAT-18b: the prompt for several tokens, two buttons side by side: Add to existing <name> stage (a plain add: fill
 * order, eyes closed, the stage left as it is) or Show all in a new stage (PAT-18d).
 */
async function promptAdd(sources) {
  const name = currentStage()?.name ?? "";
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: loc("AddTokens.Title", { n: sources.length }), icon: "pat-icon-add" },
    classes: ["pat-multi-window"],
    position: { width: 560 },                                // wide: the two choices side by side
    buttons: [
      { action: "existing", label: loc("AddTokens.Existing", { name }), icon: "pat-icon-add", default: true, callback: () => ({ action: "existing" }) },
      { action: "new", label: loc("AddTokens.New"), icon: "fa-solid fa-plus", callback: () => ({ action: "new" }) }
    ],
    rejectClose: false
  });
  if ( choice?.action === "new" ) return showInNewStage(sources);
  if ( choice?.action !== "existing" ) return;
  await openBackstage();
  const r = await addPuppets(sources, { autoShow: false });
  report(loc("AddTokens.Added", { name, n: r.ids.length }), r);
}

/**
 * PAT-18d: Show all in a new stage: a blank stage with an automatic name (STG-12) becomes the current backstage, the
 * tokens go in by the fill order with their eyes open (one per spot; the rest wait disabled), and it goes live
 * straight away without a backdrop. The stage left behind keeps its changes (STG-09); players see the new one.
 */
export async function showInNewStage(sources) {
  if ( !game.user.isGM || !sources?.length ) return;
  await openBackstage();
  const id = await newStage();                              // while live, players keep the old stage until the go-live below
  if ( !id ) return;
  const r = await addPuppets(sources, { show: true, goLive: false });
  await switchTo(id, { live: true, quiet: true });
  report(loc("AddTokens.NewLive", { name: currentStage()?.name ?? "", n: r.ids.length }), r);
}

/** One notice for a batch: "Tavern: 4 added, 2 showing, 1 already on stage (Goblin)". */
function report(head, r) {
  const parts = [head];
  if ( r.showing ) parts.push(loc("AddTokens.Showing", { n: r.showing }));
  if ( r.already.length ) parts.push(loc("AddTokens.Already", { n: r.already.length, names: r.already.map(x => x.name).join(", ") }));
  if ( r.full.length ) parts.push(loc("AddTokens.Full", { n: r.full.length, names: r.full.join(", ") }));
  ui.notifications[(r.already.length || r.full.length) ? "warn" : "info"](parts.join(", "));
}
