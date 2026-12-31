// PAT-67c/d: filters whose choice has several parts, picked in one small panel (one hover level) instead of a submenu.
// A panel filter's choice is saved as its parts joined by dots, e.g. Blur "zoom.out.3", Birds "white.long.3.2". Each part
// is one group of buttons in the panel; a part's values may depend on another part (Blur's option on its type).
// A "range" part is a stretch of its values (a two-handle slider in the panel: the far end to the near end, both on one
// stop for a single value), saved as the values in it run together: Birds' distances "123" (Far – Closest), "2" (Near).
// A gap in an older saved set ("13") reads as the whole stretch it spans. (A "multi" part, toggles in any mix, is still
// understood, but no panel uses one now.)

const BIRD_COLOURS = ["black", "blue", "red", "yellow", "white"];   // the little birds' colours (PAT-67d)

export const PANELS = {
  // Blur: Type · Option (Motion: direction, Zoom: in / out; none for the others) · Strength
  blur: {
    default: "soft..2",
    parts: [
      { key: "type", cap: "type", values: () => ["soft", "tilt", "edges", "motion", "zoom"], label: v => `Type.${v}`,
        icons: { soft: "fa-circle", tilt: "fa-grip-lines", edges: "fa-bullseye", motion: "fa-wind", zoom: "fa-expand" } },
      { key: "opt", cap: c => c.type, values: c => ({ motion: ["right", "left", "up", "down"], zoom: ["in", "out"] })[c.type] ?? [], label: v => `Opt.${v}`, resetOn: "type",
        icons: { right: "fa-arrow-right", left: "fa-arrow-left", up: "fa-arrow-up", down: "fa-arrow-down", in: "fa-down-left-and-up-right-to-center", out: "fa-up-right-and-down-left-from-center" } },
      { key: "str", cap: "str", values: () => [1, 2, 3], label: v => `Str.${v}` }
    ]
  },
  // Birds: Colour · Shape (Stubby · Long; none for the Phoenix and the Seagull) · Size · Frequency
  // Birds: Bird first (the little birds' two shapes, or a special bird), then its Colour (Stubby and Long only), so a
  // click only ever changes what's below it.
  birds: {
    default: "stubby.black.2.2",
    labelOrder: ["bird", "colour", "freq", "size"],                     // the row: "Stubby · Black · Some · Near" 
    upgrade: g => {
      if ( (g.length === 3) && /^\d*$/.test(g[1]) ) g = [g[0], "", g[1], g[2]];               // before Shape: "white.13.3", "phoenix.2.3"
      if ( BIRD_COLOURS.includes(g[0]) ) return [g[1] || "stubby", g[0], g[2] ?? "", g[3] ?? ""];   // colour first: "black.stubby.2.2" → "stubby.black.2.2"
      return g;                                                                                   // bird first ("seagull..2.2" reads the same both ways)
    },
    parts: [
      { key: "bird", cap: "bird", values: () => ["stubby", "long", "crow", "seagull", "phoenix"], label: v => `Bird.${v}` },
      { key: "colour", cap: "colour", values: c => (["stubby", "long"].includes(c.bird) ? BIRD_COLOURS : []), label: v => `Colour.${v}`,
        swatch: { black: "#2a2a30", blue: "#3d8fe0", red: "#d8342a", yellow: "#f2c81e", white: "#f5f5f5" } },
      { key: "size", cap: "size", values: () => [0, 1, 2, 3], label: v => `Size.${v}`, range: true },   // any mix of distances; Frequency stays the total (X-small: 0, so 1 · 2 · 3 keep their meaning)
      { key: "freq", cap: "freq", values: () => [0, 1, 2, 3], label: v => `Freq.${v}` }   // One (0: a single bird at a time; saved as 0 so Few · Some · Many keep 1 · 2 · 3)
    ]
  },
  // Butterflies: Colour (Mixed: each one picks) · Size (toggles, like Birds) · Frequency · Wing speed
  butterflies: {
    default: "orange.2.2.1",
    labelOrder: ["colour", "freq", "size", "beat"],
    parts: [
      { key: "colour", cap: "colour", values: () => ["orange", "blue", "white", "yellow", "mixed", "fae"], label: v => `Colour.${v}`,
        swatch: { orange: "#f08a1c", blue: "#2f8ff0", white: "#f4f4f0", yellow: "#f5d63a", mixed: "conic-gradient(#f08a1c 0 25%, #2f8ff0 0 50%, #f4f4f0 0 75%, #f5d63a 0)",
          fae: "radial-gradient(circle, #40e8ff 0 30%, #ff4fc8 55%, #ffd23a 85%)" } },
      { key: "size", cap: "size", values: () => [1, 2, 3], label: v => `Size.${v}`, range: true },
      { key: "freq", cap: "freq", values: () => [1, 2, 3], label: v => `Freq.${v}` },
      { key: "beat", cap: "beat", values: () => [1, 2, 3], label: v => `Beat.${v}` }   // Slow (the default) · Medium · Fast
    ]
  },
  // Fairies: Glow (Mixed: each one picks) · Size (toggles) · Frequency
  fairies: {
    default: "gold.2.2",
    labelOrder: ["glow", "freq", "size"],
    parts: [
      { key: "glow", cap: "glow", values: () => ["gold", "pink", "blue", "green", "mixed"], label: v => `Glow.${v}`,
        swatch: { gold: "#ffd54f", pink: "#ff7ac8", blue: "#6ec6ff", green: "#7dff9a", mixed: "conic-gradient(#ffd54f 0 25%, #ff7ac8 0 50%, #6ec6ff 0 75%, #7dff9a 0)" } },
      { key: "size", cap: "size", values: () => [1, 2, 3], label: v => `Size.${v}`, range: true },
      { key: "freq", cap: "freq", values: () => [1, 2, 3], label: v => `Freq.${v}` }
    ]
  }
};

export const isPanelFx = key => key in PANELS;

/** A panel filter's choice taken apart, each part checked (an unknown value falls back to the part's default or first value). */
export function parseChoice(key, v) {
  const spec = PANELS[key];
  if ( !spec ) return {};
  const given = (spec.upgrade ?? (g => g))(String(v ?? spec.default).split("."));   // an older saved form brought up to date
  const fallback = String(spec.default).split(".");
  const out = {};
  spec.parts.forEach((p, i) => {
    const values = p.values(out).map(String);
    const want = given[i] ?? "";
    if ( p.range ) {                                         // a stretch: from the lowest valid value given to the highest; none → the default's
      const all = values;
      const idx = str => all.map((v, k) => (String(str).includes(v) ? k : -1)).filter(k => k >= 0);
      const got = idx(want).length ? idx(want) : (idx(fallback[i] ?? "").length ? idx(fallback[i]) : [0]);
      const set = all.slice(Math.min(...got), Math.max(...got) + 1);
      out[p.key] = (typeof p.values(out)[0] === "number") ? set.map(Number) : set;
      return;
    }
    if ( p.multi ) {                                         // a set of toggles: the valid ones, in order; none → the default's
      const pickSet = str => values.filter(v => String(str).includes(v));
      const set = pickSet(want).length ? pickSet(want) : (pickSet(fallback[i] ?? "").length ? pickSet(fallback[i]) : values.slice(0, 1));
      out[p.key] = (typeof p.values(out)[0] === "number") ? set.map(Number) : set;
      return;
    }
    const pick = values.includes(want) ? want : (values.includes(fallback[i]) ? fallback[i] : (values[0] ?? ""));
    out[p.key] = (typeof p.values(out)[0] === "number") && (pick !== "") ? Number(pick) : pick;
  });
  return out;
}

/** The saved value for a choice (parts checked again, so a new type gets a valid option). */
export function choiceValue(key, choice) {
  const spec = PANELS[key];
  const enc = (p, v) => ((p.multi || p.range) ? [].concat(v ?? []).join("") : (v ?? ""));
  const c = parseChoice(key, spec.parts.map(p => enc(p, choice[p.key])).join("."));
  return spec.parts.map(p => enc(p, c[p.key])).join(".");
}

/** "Zoom · Out · High": the row's reminder of the choice (its parts' names, empty parts left out). */
export function choiceLabel(key, v) {
  const spec = PANELS[key];
  if ( !spec ) return "";
  const c = parseChoice(key, v);
  const name = (p, v) => game.i18n.localize(`PAT.Fx.Panel.${key}.${p.label(v)}`);
  const label = p => {
    if ( p.range ) { const r = c[p.key]; return r.length > 1 ? `${name(p, r[0])} – ${name(p, r.at(-1))}` : name(p, r[0]); }   // "Far – Closest", or "Near"
    return p.multi ? c[p.key].map(v => name(p, v)).join(" + ") : name(p, c[p.key]);
  };
  // labelOrder: the row's own order where it differs from the panel's (the creatures read Frequency before Distance)
  const parts = spec.labelOrder ? spec.labelOrder.map(k => spec.parts.find(p => p.key === k)).filter(Boolean) : spec.parts;
  return parts.filter(p => c[p.key] !== "").map(label).join(" · ");
}
