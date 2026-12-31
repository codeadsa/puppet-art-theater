// PAT-67a: one-time effects reach Foundry's map too when no backdrop covers it. The stage is its own transparent
// layer over the map, so its warps (Shockwave, Jiggle) and shake (Earthquake) can't move the map by themselves:
// for as long as an effect plays, the same warp is put on Foundry's canvas and the map's element shakes in step.
// Everything here is temporary and undone exactly: only the filters added here are taken off again (other modules'
// filters on the canvas, e.g. Token Magic's, stay as they are), and the element's own transform comes back.

const twins = new Map();          // stage filter key → the twin filter on Foundry's canvas
let savedArea = null;             // canvas.stage.filterArea before the first twin went on
let shaking = null;               // { el, transform } while the map shakes

/** Foundry's canvas stage, if a scene is drawn. */
const fvttStage = () => (globalThis.canvas?.ready && canvas.stage && !canvas.stage.destroyed) ? canvas.stage : null;

/**
 * Put a twin of a stage warp on Foundry's canvas. The twin uses the same displacement picture and copies the
 * stage filter's strength every time Foundry draws, so the map ripples exactly with the stage.
 */
export function addMapWarp(key, filter) {
  const stage = fvttStage();
  const DF = PIXI.DisplacementFilter ?? PIXI.filters?.DisplacementFilter;
  if ( !stage || !DF || !(filter instanceof DF) || twins.has(key) ) return;
  const twin = new DF(filter.maskSprite, 0);
  const apply = twin.apply.bind(twin);
  twin.apply = (...args) => { twin.scale.copyFrom(filter.scale); return apply(...args); };
  if ( !twins.size ) { savedArea = stage.filterArea ?? null; stage.filterArea = canvas.app.renderer.screen; }   // screen space, like the stage
  twins.set(key, twin);
  stage.filters = [...(stage.filters ?? []), twin];
}

/** Take a twin off again (only that one: filters others added since stay). */
export function removeMapWarp(key) {
  const twin = twins.get(key);
  if ( !twin ) return;
  twins.delete(key);
  const stage = fvttStage();
  if ( stage ) {
    const rest = (stage.filters ?? []).filter(f => f !== twin);
    stage.filters = rest.length ? rest : null;
    if ( !twins.size ) { stage.filterArea = savedArea; savedArea = null; }
  }
  twin.destroy?.();
}

/** Earthquake: shift the map's element by (x, y) screen pixels; (null) puts it back exactly as it was. */
export function shakeMap(x, y) {
  if ( x === null ) {
    if ( shaking ) { shaking.el.style.transform = shaking.transform; shaking = null; }
    return;
  }
  const el = document.getElementById("board");
  if ( !el ) return;
  shaking ??= { el, transform: el.style.transform };
  el.style.transform = `${shaking.transform} translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`.trim();
}

/** Undo everything at once (the scene changed, or the stage was torn down). */
export function clearMapFx() {
  for ( const key of [...twins.keys()] ) removeMapWarp(key);
  shakeMap(null);
}

/** For tests: what is on the map now. */
export function mapFxState() {
  const stage = fvttStage();
  return { warps: twins.size, canvasFilters: stage?.filters?.length ?? 0, shaking: !!shaking, boardTransform: document.getElementById("board")?.style.transform ?? "" };
}
