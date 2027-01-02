// Shared names for the whole module.
export const MOD = "puppet-art-theater";

// Built-in transition durations in seconds (requirements §9a). Cut is always instant.
export const PUPPET_DURATIONS = { slide: 0.8, fade: 0.5, rise: 0.7, pop: 0.45, walkUp: 1.6, flip: 0.7 };
export const BACKDROP_DURATIONS = { crossfade: 0.8, fadeBlack: 1.0, slideLeft: 1.0, slideRight: 1.0, slideUp: 1.0, slideDown: 1.0 };

// The neutral backdrop shipped with the module (PAT-71i).
/** PAT-53a: puppets that aren't spotlit get this many pixels shorter (width follows). */
export const SPOTLIGHT_SHRINK_PX = 5;
/** How many spots the stage has (columns in Backstage); each has a fixed place on the stage (PAT-30b). */
export const SPOTS = 6;
/** How many puppets one spot's queue holds (PAT-32). */
export const SPOT_QUEUE = 4;
/** PAT-32a, PAT-32g: the orders empty spots can be filled in (the world setting "Fill order" picks one):
 *  edges: both edges first (1, 6), then the middle fills in left to right (2–5); ltr: left to right (1–6). */
export const FILL_ORDERS = { edges: [0, 5, 1, 2, 3, 4], ltr: [0, 1, 2, 3, 4, 5] };

export const DEFAULT_BACKDROP = `modules/${MOD}/art/default-backdrop.svg`;
