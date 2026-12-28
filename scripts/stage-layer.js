// The stage's own layer (step 1.1: empty). It sits over the map and under all of
// Foundry's interface (PAT-66, PAT-66a): Foundry draws the map at --z-index-canvas and its
// panels and windows higher up. The layer is placed straight after the map canvas, before
// the token HUD (same level), so the HUD and everything else stay on top.
import { MOD } from "./constants.js";

let layer = null;

export function createStageLayer() {
  if (layer?.isConnected) return layer;
  const board = document.getElementById("board");
  layer = document.createElement("div");
  layer.id = `${MOD}-stage`;
  layer.classList.add("pat-stage");
  if (board?.parentElement) board.insertAdjacentElement("afterend", layer);
  else document.body.prepend(layer);
  return layer;
}

export function getStageLayer() {
  return layer;
}
