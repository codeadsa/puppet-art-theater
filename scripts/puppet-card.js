// Puppet cards (docs/puppet-card.md, CARD-nn): the plate under each puppet. For player characters it shows the
// active design's template (Handlebars plus short pieces), filled in with the character's live values; every
// other puppet shows just its name, exactly like the old label (CARD-02, CARD-40).
//
// Phase 1: templates, pieces, layout, bars, built-in designs, scaling, the floor bar's reserved height.
// The designer window, the Stage Manager's own designs (phase 2) and backgrounds (phase 3) come later.
import { MOD } from "./constants.js";
import { effectiveLabel, isPlayerPuppet } from "./state.js";

/** CARD-25: every size in a design is given as it looks on a screen this many pixels high. */
export const DESIGN_H = 1080;
const MARK = "\u0001";
const L = key => game.i18n.localize(`PAT.Card.${key}`);

/* -------------------------------------------- */
/*  Built-in designs (CARD-36)                  */
/* -------------------------------------------- */

const DARK_BOX = { fill: 0x000000, alpha: 0.75, radius: 4 };
/** Name only: today's label, exactly (CARD-40): Signika 18 px, white, 8 px beside the text and 2 px above and below. */
const NAME_ONLY_STYLE = { font: "", fontSize: 18, textColor: "#ffffff", align: "center", width: { mode: "fit", pct: 90 }, padX: 8, padY: 2, box: DARK_BOX };
const CARD_STYLE = { font: "", fontSize: 13, textColor: "#ffffff", align: "center", width: { mode: "puppet", pct: 90 }, padX: 10, padY: 6, box: DARK_BOX };

/**
 * CARD-33: the bundled frames (the author's, made with Nano Banana; see CREDITS.md). Insets: Parchment & iron as
 * tools/card-frame-insets.mjs guesses them; Slate & brass set by hand (its rivets hide where the corners end; the tool
 * guesses 150 / 91), on the image already cropped to the plate.
 */
const FRAME_ROOT = `modules/${MOD}/art/card-frames`;
const ICON_ROOT = `modules/${MOD}/art/card-icons`;   // CARD-13b: the Focus flame and the bleeding wound (drawn for the module)
const FRAMES = {
  parchment: { key: "Parchment", textColor: "#2a1e14", shadow: false,
    bg: { src: `${FRAME_ROOT}/parchment-iron.webp`, fit: "slice", crop: { x: 0, y: 0, w: 0, h: 0 }, insets: { l: 127, t: 112, r: 127, b: 112 }, frame: 20, opacity: 1 } },
  slate: { key: "Slate", textColor: "#f0e8d2", shadow: true,
    bg: { src: `${FRAME_ROOT}/slate-brass.webp`, fit: "slice", crop: { x: 0, y: 0, w: 0, h: 0 }, insets: { l: 150, t: 136, r: 150, b: 136 }, frame: 20, opacity: 1 } }
};
const framed = f => ({ ...CARD_STYLE, padX: 20, padY: 16, textColor: f.textColor, shadow: f.shadow, bg: foundry.utils.deepClone(f.bg) });

/** The built-ins, with their words taken from the language file when they're asked for (CARD-36). */
export function builtinDesigns() {
  const temp = "{{#if system.attributes.hp.temp}} (+{{system.attributes.hp.temp}}){{/if}}";
  const hpPf2 = `{{system.attributes.hp.value}}/{{system.attributes.hp.max}}${temp}`;
  // D&D 5e: the effective max includes a temporary change to max HP (tempmax).
  const hpDnd = `{{system.attributes.hp.value}}/{{#if system.attributes.hp.effectiveMax}}{{system.attributes.hp.effectiveMax}}{{else}}{{system.attributes.hp.max}}{{/if}}${temp}`;
  const pf2 = {
    ac: "{{system.attributes.ac.value}}", hp: hpPf2, speed: "{{system.movement.speeds.land.value}}",
    level: "{{system.details.level.value}}", cls: "{{#if class}}: {{class.name}}{{/if}}",
    // CARD-13b: Focus Points, Dying and Wounded (only while above 0), Hero Points.
    counters: `[pips:system.resources.focus:img=${ICON_ROOT}/focus-star.svg] [|] [pips:system.attributes.dying:img=${ICON_ROOT}/skull.svg:hide0] [|] `
      + `[pips:system.attributes.wounded:img=${ICON_ROOT}/blood-drop.svg:hide0] [|] [pips:system.resources.heroPoints:img=${ICON_ROOT}/d20.svg]`
  };
  const dnd = {
    ac: "{{system.attributes.ac.value}}", hp: hpDnd, speed: "{{system.attributes.movement.walk}}",
    level: "{{system.details.level}}", cls: "{{#if classes}}: {{#each classes}}{{name}}{{#unless @last}} / {{/unless}}{{/each}}{{/if}}",
    // CARD-13b: Heroic Inspiration; death-save failures and successes (only at 0 HP); Exhaustion (only while above 0).
    counters: `[pips:system.attributes.inspiration/1:star:#f2c94c] [|] {{#if (eq system.attributes.hp.value 0)}}[pips:system.attributes.death.failure/3:img=${ICON_ROOT}/skull.svg]{{/if}} [|] `
      + "{{#if (eq system.attributes.hp.value 0)}}[pips:system.attributes.death.success/3:heart-circle-check:#6abf40]{{/if}} [|] [pips:system.attributes.exhaustion/6:face-dizzy:#b48ee0:hide0]"
  };
  const abil = (path, keys) => keys.map(k => `${L(`Abil.${k}`)} {{#if ${path}.${k}.mod includeZero=true}}{{numberFormat ${path}.${k}.mod sign=true}}{{/if}}`);
  const classic = s => [
    "[large]{{name}}",
    `[fa-shield] ${s.ac} [|] [fa-heart] ${s.hp} [|] [fa-person-running] ${s.speed}`,
    "[hpbar]",
    `${L("Level")} ${s.level}${s.cls}`,
    s.counters
  ].filter(Boolean).join("\n");
  // Compact: the name, level and class, the HP bar with its numbers in it (CARD-60), and the counters.
  const compact = s => ["[large]{{name}}", `${L("Level")} ${s.level}${s.cls}`, "[hpbar:showValues]", s.counters].filter(Boolean).join("\n");
  const stat = (s, path) => {
    const a = abil(path, ["str", "dex", "con", "int", "wis", "cha"]);
    return [classic(s), `${a[0]} [|] ${a[1]} [|] ${a[2]}`, `${a[3]} [|] ${a[4]} [|] ${a[5]}`].join("\n");
  };
  const d = (id, nameKey, template, style = CARD_STYLE) => ({ id, builtin: true, name: L(`Design.${nameKey}`), pc: { template, ...foundry.utils.deepClone(style) } });
  const classics = [["pf2e", "ClassicPf2e", classic(pf2)], ["dnd5e", "ClassicDnd5e", classic(dnd)], ["generic", "ClassicGeneric", "[large]{{name}}\n[hpbar]\n[bar2]"]];
  const withFrames = Object.entries(FRAMES).flatMap(([fk, f]) => classics.map(([sys, nameKey, template]) => ({
    id: `builtin:classic-${sys}-${fk}`, builtin: true, name: `${L(`Design.${nameKey}`)} – ${L(`Frame.${f.key}`)}`, pc: { template, ...framed(f) }
  })));
  const compacts = [["pf2e", "CompactPf2e", compact(pf2)], ["dnd5e", "CompactDnd5e", compact(dnd)]];
  const compactFrames = Object.entries(FRAMES).flatMap(([fk, f]) => compacts.map(([sys, nameKey, template]) => ({
    id: `builtin:compact-${sys}-${fk}`, builtin: true, name: `${L(`Design.${nameKey}`)} – ${L(`Frame.${f.key}`)}`, pc: { template, ...framed(f) }
  })));
  return [
    d("builtin:name-only", "NameOnly", "{{name}}", NAME_ONLY_STYLE),
    d("builtin:name-hp", "NameHp", "[large]{{name}}\n[hpbar]"),
    d("builtin:classic-pf2e", "ClassicPf2e", classic(pf2)),
    d("builtin:classic-dnd5e", "ClassicDnd5e", classic(dnd)),
    d("builtin:classic-generic", "ClassicGeneric", "[large]{{name}}\n[hpbar]\n[bar2]"),
    d("builtin:stat-pf2e", "StatPf2e", stat(pf2, "system.abilities")),
    d("builtin:stat-dnd5e", "StatDnd5e", stat(dnd, "system.abilities")),
    ...compacts.map(([sys, nameKey, template]) => d(`builtin:compact-${sys}`, nameKey, template)),
    ...withFrames,
    ...compactFrames
  ];
}

export const NAME_ONLY_ID = "builtin:name-only";

/* -------------------------------------------- */
/*  Designs: the library (CARD-35 to 38)        */
/* -------------------------------------------- */

export const DESIGN_FORMAT = "puppet-art-theater.card-design";
export const DESIGN_VERSION = 1;

/** The Stage Manager's own designs (a hidden world setting; the built-ins live in the code, CARD-36). */
export function customDesigns() {
  const list = game.settings.get(MOD, "puppetCardDesigns");
  return Array.isArray(list) ? list.filter(d => d?.id && d?.pc) : [];
}

/** Every design: the built-ins first, then the Stage Manager's own. */
export const allDesigns = () => [...builtinDesigns(), ...customDesigns()];

/** The active design (CARD-37); a design that can't be found falls back to Name only. */
export function activeDesign() {
  const all = allDesigns();
  const id = game.settings.get(MOD, "puppetCardActive");
  return all.find(d => d.id === id) ?? all.find(d => d.id === NAME_ONLY_ID);
}

/** A name no other design has (built-ins included), adding " (2)", " (3)"… when taken (CARD-35, 38). */
export function uniqueName(name, { except = null } = {}) {
  const base = String(name ?? "").trim().slice(0, 60) || L("Designer.Untitled");
  const taken = new Set(allDesigns().filter(d => d.id !== except).map(d => d.name.toLowerCase()));
  if ( !taken.has(base.toLowerCase()) ) return base;
  for ( let i = 2; ; i++ ) { const n = `${base} (${i})`; if ( !taken.has(n.toLowerCase()) ) return n; }
}

/** Save (add or replace) one of the Stage Manager's own designs. Built-ins can't be saved over. */
export async function saveDesign(design) {
  if ( !design?.id || design.builtin || design.id.startsWith("builtin:") ) throw new Error("built-in designs can't be changed");
  const clean = { id: design.id, name: uniqueName(design.name, { except: design.id }), version: DESIGN_VERSION, pc: checkStyle(design.pc) };
  const list = customDesigns().filter(d => d.id !== clean.id);
  const at = customDesigns().findIndex(d => d.id === clean.id);
  list.splice(at < 0 ? list.length : at, 0, clean);
  await game.settings.set(MOD, "puppetCardDesigns", list);
  return clean;
}

/** Delete one of the Stage Manager's own designs; the active one can't be deleted (CARD-35). */
export async function deleteDesign(id) {
  if ( id === game.settings.get(MOD, "puppetCardActive") ) throw new Error("active");
  await game.settings.set(MOD, "puppetCardDesigns", customDesigns().filter(d => d.id !== id));
}

export const newDesignId = () => `d${foundry.utils.randomID(12)}`;

const ALIGNS = ["left", "center", "right"], WIDTHS = ["fit", "puppet", "fixed"];
const num = (v, lo, hi, dflt) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
/** A design's look, with only known fields and sensible values (used on save and import, CARD-38). */
export function checkStyle(pc = {}) {
  const base = CARD_STYLE;
  const colour = /^#[0-9a-f]{6}$/i.test(pc.textColor ?? "") ? pc.textColor : base.textColor;
  return {
    template: String(pc.template ?? "{{name}}").slice(0, 8000),
    font: String(pc.font ?? "").replace(/[;{}<>"]/g, "").slice(0, 100),
    fontSize: num(pc.fontSize, 6, 72, base.fontSize),
    textColor: colour,
    align: ALIGNS.includes(pc.align) ? pc.align : "center",
    width: { mode: WIDTHS.includes(pc.width?.mode) ? pc.width.mode : "fit", pct: num(pc.width?.pct, 20, 100, 90) },
    padX: num(pc.padX, 0, 60, base.padX), padY: num(pc.padY, 0, 60, base.padY),
    shadow: !!pc.shadow,
    box: { fill: num(pc.box?.fill, 0, 0xffffff, 0), alpha: num(pc.box?.alpha, 0, 1, 0.75), radius: num(pc.box?.radius, 0, 30, 4) },
    bg: checkBg(pc.bg)
  };
}

/** CARD-30 to 32: a background image and how it's fitted; src "" means the dark box. */
export function checkBg(bg = {}) {
  const src = String(bg?.src ?? "").replace(/["<>]/g, "").slice(0, 500);
  const int = (v, hi) => Math.round(num(v, 0, hi, 0));
  return {
    src, fit: bg?.fit === "tile" ? "tile" : "slice",
    crop: { x: int(bg?.crop?.x, 20000), y: int(bg?.crop?.y, 20000), w: int(bg?.crop?.w, 20000), h: int(bg?.crop?.h, 20000) },
    insets: { l: int(bg?.insets?.l, 10000), t: int(bg?.insets?.t, 10000), r: int(bg?.insets?.r, 10000), b: int(bg?.insets?.b, 10000) },
    frame: num(bg?.frame, 4, 80, 20), opacity: num(bg?.opacity, 0.1, 1, 1)
  };
}

/** A design as the file Export writes (CARD-38). */
export const exportData = d => ({ format: DESIGN_FORMAT, version: DESIGN_VERSION, design: { name: d.name, pc: checkStyle(d.pc) } });

/**
 * Read an imported file's text: refused unless it's a design file of a version this module knows, and not too big.
 * Returns the new design (not yet saved) or throws with a reason for the notice.
 */
export function parseImport(text) {
  if ( (text?.length ?? 0) > 64 * 1024 ) throw new Error(L("Designer.ImportTooBig"));
  let data;
  try { data = JSON.parse(text); } catch(err) { throw new Error(L("Designer.ImportNotDesign")); }
  if ( (data?.format !== DESIGN_FORMAT) || !data.design?.pc ) throw new Error(L("Designer.ImportNotDesign"));
  if ( !(Number(data.version) >= 1 && Number(data.version) <= DESIGN_VERSION) ) throw new Error(L("Designer.ImportVersion"));
  return { id: newDesignId(), name: uniqueName(data.design.name), pc: checkStyle(data.design.pc) };
}


/* -------------------------------------------- */
/*  Templates: pieces, Handlebars, filling in   */
/* -------------------------------------------- */

let HB = null;
/**
 * A Handlebars of our own (CARD-18, 19): only Handlebars' built-in helpers, Foundry's comparison and format helpers,
 * and PAT's pieces. Nothing that writes HTML.
 */
function handlebars() {
  if ( HB ) return HB;
  HB = Handlebars.create();
  for ( const k of ["eq", "ne", "lt", "lte", "gt", "gte", "not", "and", "or", "ifThen", "concat", "numberFormat"] ) {
    if ( Handlebars.helpers[k] ) HB.registerHelper(k, Handlebars.helpers[k]);
  }
  const mark = (kind, data) => `${MARK}${kind}:${JSON.stringify(data ?? null)}${MARK}`;
  HB.registerHelper("icon", name => mark("icon", String(name ?? "")));
  HB.registerHelper("col", () => mark("col"));
  HB.registerHelper("gap", () => mark("gap"));
  HB.registerHelper("align", a => mark("align", ["left", "center", "right"].includes(a) ? a : "center"));
  HB.registerHelper("size", a => mark("size", a === "large" ? 1.25 : a === "small" ? 0.8 : 1));
  /**
   * CARD-13a: an HP bar. No paths: the character's system.attributes.hp (value, max, temp), else the token's Bar 1.
   * One path: an HP object with value, max and temp inside. Two or three paths (joined by /): current, max, temp.
   * Green-red unless a colour is given. Temp HP shows as an extra segment (CARD-14).
   */
  HB.registerHelper("hpbar", function(spec, options) {
    const src = options.data?.pat, actor = src?.actor;
    if ( !actor ) return "";
    const style = String(options.hash?.style || "green-red");
    const get = p => foundry.utils.getProperty(actor, p);
    const fromObject = o => ((o && (typeof o === "object") && ("value" in o) && ("max" in o))
      ? { value: o.value, max: Number.isFinite(Number(o.effectiveMax)) && (Number(o.effectiveMax) > 0) ? o.effectiveMax : o.max, temp: o.temp } : null);
    const paths = String(spec ?? "").split("/").map(p => p.trim()).filter(Boolean);
    let hp = null;
    if ( !paths.length ) hp = fromObject(get("system.attributes.hp")) ?? barValues(src, "bar1");
    else if ( paths.length === 1 ) hp = fromObject(get(paths[0]));
    else hp = { value: get(paths[0]), max: get(paths[1]), temp: paths[2] ? get(paths[2]) : 0 };
    const value = Number(hp?.value), max = Number(hp?.max), tmp = Math.max(0, Number(hp?.temp) || 0);
    if ( !Number.isFinite(value) || !Number.isFinite(max) || (max <= 0) ) return "";
    return mark("bar", { value, max, temp: tmp, style, ...(options.hash?.values ? { values: true, heart: true } : {}) });   // CARD-60
  });
  /**
   * CARD-13b: a counter: `max` icons, the first `value` of them lit, the rest dimmed. `spec` is a path to an object with
   * value and max, or "valuePath/maxPath" (max may be a number). hide0: not shown while the value is 0. A max of 0: not shown.
   */
  HB.registerHelper("pips", function(spec, options) {
    const actor = options.data?.pat?.actor;
    if ( !actor ) return "";
    const get = p => (/^-?\d+$/.test(p) ? Number(p) : foundry.utils.getProperty(actor, p));
    const paths = String(spec ?? "").split("/").map(p => p.trim()).filter(Boolean);
    let value, max;
    if ( paths.length === 1 ) { const o = get(paths[0]); value = o?.value; max = o?.max; }
    else { value = get(paths[0]); max = get(paths[1]); }
    value = Number(value === true ? 1 : value === false ? 0 : value); max = Math.round(Number(max));
    if ( !Number.isFinite(value) || !Number.isFinite(max) || (max <= 0) ) return "";
    value = Math.max(0, Math.min(max, Math.round(value)));
    if ( options.hash?.hide0 && (value < 1) ) return "";
    return mark("pips", { value, max: Math.min(max, 10), icon: String(options.hash?.icon ?? "circle"), color: String(options.hash?.color ?? "") });
  });
  HB.registerHelper("bar", function(...args) {
    const options = args.pop();
    const style = String(options.hash?.style ?? "");
    let value, max;
    if ( (args.length === 1) && ((args[0] === "bar1") || (args[0] === "bar2")) ) ({ value, max } = barValues(options.data?.pat, args[0]));
    else [value, max] = args;
    value = Number(value); max = Number(max);
    if ( !Number.isFinite(value) || !Number.isFinite(max) || (max <= 0) ) return "";   // CARD-13: a bar that isn't set shows nothing
    return mark("bar", { value, max, style, ...(options.hash?.values ? { values: true } : {}) });   // CARD-60
  });
  return HB;
}

/** CARD-13: a token's Bar 1 / Bar 2 attribute: the token the puppet came from, else the actor's prototype token. */
function barValues(src, which) {
  const actor = src?.actor;
  const attr = (src?.token ?? actor?.prototypeToken)?.[which]?.attribute;
  if ( !actor || !attr ) return {};
  const data = foundry.utils.getProperty(actor.system, attr);
  if ( (data && (typeof data === "object")) && ("value" in data) && ("max" in data) ) return { value: data.value, max: data.max };
  return {};
}

/**
 * The short pieces (CARD-19) become PAT's helpers before Handlebars reads the template. Square brackets inside
 * `{{ }}` are Handlebars' own (e.g. `{{system.[odd key]}}`) and are left alone; an unknown `[word]` stays as typed.
 */
export function expandPieces(src) {
  // A bar's options after its name, in any order: a colour (or green-red) and showValues (CARD-60).
  const barOpts = rest => {
    let colour = "", values = false;
    for ( const part of rest ) {
      if ( /^showvalues$/i.test(part) ) values = true;
      else if ( /^(#[0-9a-f]{3,6}|[a-z][a-z0-9-]*)$/i.test(part) ) colour = part;
      else return null;
    }
    return `${colour ? ` style="${colour}"` : ""}${values ? " values=true" : ""}`;
  };
  const piece = body => {
    let m;
    if ( (m = body.match(/^fa-([a-z0-9-]+)$/i)) ) return `{{icon "${m[1]}"}}`;
    if ( (m = body.match(/^(bar[12])((?::[#a-z0-9-]+)*)$/i)) ) {
      const opts = barOpts(m[2].split(":").slice(1));
      return opts === null ? null : `{{bar "${m[1].toLowerCase()}"${opts}}}`;
    }
    if ( (m = body.match(/^bar:([\w.\-[\]]+)\/([\w.\-[\]]+)((?::[#a-z0-9-]+)*)$/i)) ) {
      const opts = barOpts(m[3].split(":").slice(1));
      return opts === null ? null : `{{bar ${m[1]} ${m[2]}${opts}}}`;
    }
    if ( /^hpbar(?::|$)/i.test(body) ) {                  // [hpbar], [hpbar:paths], [hpbar:#c33], [hpbar:paths:#c33], + :showValues
      let spec = "", colour = "", values = false;
      for ( const part of body.split(":").slice(1) ) {
        if ( /^showvalues$/i.test(part) ) values = true;
        else if ( /^(#[0-9a-f]{3,6}|green-red)$/i.test(part) ) colour = part;
        else if ( /^[\w.\-[\]\/ ]+$/.test(part) ) spec = part;
        else return null;
      }
      return `{{hpbar "${spec}"${colour ? ` style="${colour}"` : ""}${values ? " values=true" : ""}}}`;
    }
    if ( /^pips:/i.test(body) ) {                           // [pips:spec:icon(:colour)(:hide0)]
      const [, spec, ...rest] = body.split(":");
      if ( !/^[\w.\-[\]\/ ]+$/.test(spec ?? "") ) return null;
      let icon = "circle", colour = "", hide0 = false;
      for ( const part of rest ) {
        if ( part === "hide0" ) hide0 = true;
        else if ( /^#[0-9a-f]{3,6}$/i.test(part) ) colour = part;
        else if ( /^img=[^"{}<>]+$/i.test(part) || /^[a-z0-9-]+$/i.test(part) ) icon = part;
        else return null;
      }
      return `{{pips "${spec}" icon="${icon}"${colour ? ` color="${colour}"` : ""}${hide0 ? " hide0=true" : ""}}}`;
    }
    if ( body === "|" ) return "{{col}}";
    if ( ["left", "center", "right"].includes(body) ) return `{{align "${body}"}}`;
    if ( (body === "large") || (body === "small") ) return `{{size "${body}"}}`;
    if ( body === "gap" ) return "{{gap}}";
    return null;
  };
  let out = "", i = 0;
  while ( i < src.length ) {
    if ( src.startsWith("{{", i) ) {                       // copy a whole {{ … }} unchanged
      const end = src.indexOf("}}", i + 2);
      const stop = end < 0 ? src.length : end + 2;
      out += src.slice(i, stop); i = stop; continue;
    }
    if ( src[i] === "[" ) {
      const end = src.indexOf("]", i + 1);
      const rep = end > i ? piece(src.slice(i + 1, end)) : null;
      if ( rep ) { out += rep; i = end + 1; continue; }
    }
    out += src[i]; i++;
  }
  return out;
}

const compiled = new Map();   // template source -> compiled function (or { error })
/** Compile once per template (CARD-11, Handlebars check item 5). Returns { fn } or { error }. */
export function compileTemplate(src) {
  if ( compiled.has(src) ) return compiled.get(src);
  let result;
  try {
    const fn = handlebars().compile(expandPieces(src), { noEscape: true });
    fn({}, RUN_OPTIONS);                                     // parse now, so a broken template is caught here
    result = { fn };
  } catch(err) {
    result = { error: String(err?.message ?? err).split("\n").slice(0, 3).join("\n") };
  }
  if ( compiled.size > 50 ) compiled.clear();
  compiled.set(src, result);
  return result;
}
/** CARD-18: computed properties (getters) may be read; methods are never called. */
const RUN_OPTIONS = { allowProtoPropertiesByDefault: true, allowProtoMethodsByDefault: false };

/** The puppet's actor and token (an unlinked token's own copy of the actor, CARD-11). */
export function puppetSource(p) {
  const tok = p?.tokenUuid ? fromUuidSync(p.tokenUuid, { strict: false }) : null;
  const token = tok?.documentName === "Token" ? tok : null;
  const actor = token?.actor ?? (p?.actorUuid ? fromUuidSync(p.actorUuid, { strict: false }) : null);
  return { actor: actor?.documentName === "Actor" ? actor : null, token };
}

/** CARD-11: `{{name}}` is the puppet's label; `{{actor}}` is the actor; every other path reaches the actor. */
function contextFor(actor, label) {
  return new Proxy(actor, {
    get(t, k) { if ( k === "name" ) return label; if ( k === "actor" ) return t; return Reflect.get(t, k, t); },
    has(t, k) { return (k === "name") || (k === "actor") || (k in t); }
  });
}

/**
 * Fill a template in for one puppet. Returns lines: [{ align, size, gap, parts: [[segment…]…] }], where a segment is
 * { t: "text", s } | { t: "icon", name } | { t: "bar", value, max, style }. Lines that fill in as nothing are left out
 * (CARD-17). A broken template gives { error }.
 */
export function fillTemplate(src, { actor, token, label }) {
  const c = compileTemplate(src);
  if ( c.error ) return { error: c.error, lines: [] };
  let out = "";
  try { out = actor ? c.fn(contextFor(actor, label), { ...RUN_OPTIONS, data: { pat: { actor, token } } }) : ""; }
  catch(err) { return { error: String(err?.message ?? err), lines: [] }; }
  return { lines: parseOutput(out) };
}

function parseOutput(out) {
  const lines = [];
  for ( const raw of out.split("\n") ) {
    const line = { align: null, size: 1, gap: false, parts: [[]] };
    const re = new RegExp(`${MARK}(\\w+):(.*?)${MARK}`, "g");
    let last = 0, m;
    const text = s => { if ( s ) line.parts.at(-1).push({ t: "text", s }); };
    while ( (m = re.exec(raw)) ) {
      text(raw.slice(last, m.index)); last = re.lastIndex;
      let data = null; try { data = JSON.parse(m[2]); } catch(err) { /* ignore */ }
      switch ( m[1] ) {
        case "icon": line.parts.at(-1).push({ t: "icon", name: data }); break;
        case "bar": line.parts.at(-1).push({ t: "bar", ...data }); break;
        case "pips": line.parts.at(-1).push({ t: "pips", ...data }); break;
        case "col": if ( line.parts.length < 4 ) line.parts.push([]); else text("[|]"); break;   // CARD-28: up to four columns; a fourth divider shows as text
        case "gap": line.gap = true; break;
        case "align": line.align = data; break;
        case "size": line.size = data; break;
      }
    }
    text(raw.slice(last));
    for ( const part of line.parts ) trimPart(part);
    const hasContent = line.parts.some(part => part.some(seg => (seg.t === "bar") || (seg.t === "pips") || ((seg.t === "text") && seg.s.trim())));
    if ( hasContent || line.gap ) lines.push(line);
  }
  return lines;
}

function trimPart(part) {
  const first = part.find(s => s.t === "text"), lastT = part.findLast(s => s.t === "text");
  if ( (part[0] === first) && first ) first.s = first.s.replace(/^\s+/, "");
  if ( (part.at(-1) === lastT) && lastT ) lastT.s = lastT.s.replace(/\s+$/, "");
  for ( let i = part.length - 1; i >= 0; i-- ) if ( (part[i].t === "text") && !part[i].s ) part.splice(i, 1);
}

/* -------------------------------------------- */
/*  Who sees what                               */
/* -------------------------------------------- */

/** CARD-02, CARD-20: does this viewer get the full card for this puppet (or just the name)? */
export function showsFullCard(p, actor) {
  if ( !actor || !isPlayerPuppet(p) ) return false;
  const who = game.settings.get(MOD, "puppetCardWho");
  if ( who === "nobody" ) return false;
  if ( who === "owner" ) return game.user.isGM || !!actor.isOwner;
  return true;
}

/** CARD-25: this screen's size factor: screen height ÷ 1080, times this player's Card scale. */
export function cardScale() {
  const k = Number(game.settings.get(MOD, "puppetCardScale")) || 1;
  return (window.innerHeight / DESIGN_H) * k;
}

/* -------------------------------------------- */
/*  Icons (CARD-12)                             */
/* -------------------------------------------- */

const glyphs = new Map();
let iconFamily = null;
/** An icon's character and font, read from Foundry's own Font Awesome CSS (no icon list in the module). */
function glyph(name) {
  if ( glyphs.has(name) ) return glyphs.get(name);
  let ch = "";
  try {
    const el = document.createElement("i");
    el.className = `fa-solid fa-${name}`;
    el.style.cssText = "position:absolute;left:-9999px;top:-9999px;visibility:hidden";
    document.body.appendChild(el);
    const before = getComputedStyle(el, "::before").content;
    iconFamily ??= getComputedStyle(el).fontFamily;
    el.remove();
    // Font Awesome 7 gives `"<icon>" / ""` (the icon, then its alt text): take the first quoted string only.
    const q = (before && (before !== "none") && (before !== "normal")) ? before.match(/^(["'])((?:\\.|(?!\1).)*)\1/) : null;
    const s = q ? q[2] : "";
    ch = (s && (s.codePointAt(0) >= 0xE000)) ? s : "";      // a real icon is in the private-use area
  } catch(err) { ch = ""; }
  glyphs.set(name, ch);
  return ch;
}

/* -------------------------------------------- */
/*  Drawing                                     */
/* -------------------------------------------- */

const BAR_H = 8;                    // a bar's thickness, px at design size
const BAR_MIN_W = 120;              // CARD-13
const VALUE_K = 0.85;               // CARD-60: the numbers in a bar, as a share of the line's font size
const valueBarH = (fs, s) => Math.max(BAR_H * s, (fs * VALUE_K * 1.3) + (2 * s));   // a bar tall enough for its numbers
/** CARD-60: what a bar with showValues says: current/max, with temp HP added to the current as +N (292+26/386). */
const valueText = x => `${Math.round(Number(x.value))}${(Number(x.temp) > 0) ? `+${Math.round(Number(x.temp))}` : ""}/${Math.round(Number(x.max))}`;
const GAP_K = 0.6;
const PIPS_K = 1.35;                // a counter icon's size, × the line's font size (CARD-13b)                  // a [gap] line's height, × the font size
const SEG_GAP = 4;                  // between segments (an icon and its text), px at design size
const COL_GAP = 10;                 // the least space between columns, px at design size

const GREEN_RED = [[0, 0xc0392b], [0.5, 0xe6b422], [1, 0x6abf40]];
/** CARD-14: the green-red scheme: green when full, yellow at half, red when empty. */
function greenRed(frac) {
  const f = Math.max(0, Math.min(1, frac));
  for ( let i = 1; i < GREEN_RED.length; i++ ) {
    const [f1, c1] = GREEN_RED[i - 1], [f2, c2] = GREEN_RED[i];
    if ( f <= f2 ) {
      const k = (f - f1) / (f2 - f1);
      const ch = sh => Math.round((((c1 >> sh) & 255) * (1 - k)) + (((c2 >> sh) & 255) * k));
      return (ch(16) << 16) | (ch(8) << 8) | ch(0);
    }
  }
  return GREEN_RED.at(-1)[1];
}
const barColour = (style, frac) => (style === "green-red") ? greenRed(frac)
  : /^#[0-9a-f]{3,6}$/i.test(style) ? Number.parseInt(style.length === 4 ? style.slice(1).split("").map(c => c + c).join("") : style.slice(1), 16)
  : 0xd4a94a;                                                 // CARD-14: a neutral gold by default

/**
 * CARD-26: the height a design's card can reach, from its template's lines (each counted as if shown), at size `s`.
 * The floor bar is sized from this, so it never changes when a line appears or hides.
 */
export function reservedHeight(design, s) {
  const st = design.pc;
  const src = expandPieces(st.template ?? "");
  let h = 0;
  for ( const line of src.split("\n") ) {
    const size = /{{size "large"}}/.test(line) ? 1.25 : /{{size "small"}}/.test(line) ? 0.8 : 1;
    const fs = st.fontSize * size * s;
    const barOnly = /{{(hp)?bar /.test(line) && !line.replace(/{{[^}]*}}/g, "").trim();
    const pipsH = /{{pips /.test(line) ? (fs * PIPS_K) + (2 * ICON_OUTLINE * s) + (2 * s) : 0;   // counters: as tall as their icons
    const valH = /values=true/.test(line) ? valueBarH(fs, s) + (2 * s) : 0;                          // CARD-60: numbers in the bar
    h += /^\s*{{gap}}\s*$/.test(line) ? fs * GAP_K : barOnly ? Math.max(BAR_H * s, fs * 0.9, valH) : Math.max(textLineH(st, fs), pipsH, valH);
  }
  h += 2 * st.padY * s;
  if ( st.bg?.src && (st.bg.fit !== "tile") ) h = Math.max(h, (2 * (st.bg.frame ?? 20) * s) + 2);   // CARD-30: never shorter than its corners
  return h;
}

const measure = new Map();
/** A text line's height at font size fs, exactly as PIXI lays text out (so Name only matches the old label, CARD-40). */
function textLineH(st, fs) {
  const key = `${st.font}|${Math.round(fs * 10)}`;
  if ( !measure.has(key) ) {
    const t = new PIXI.Text("Hg", textStyle(st, fs));
    measure.set(key, t.height); t.destroy();
  }
  return measure.get(key);
}

function textStyle(st, fs, colour) {
  const style = { fontFamily: st.font ? `${st.font}, Signika, sans-serif` : "Signika, sans-serif", fontSize: fs, fill: colour ?? st.textColor ?? "#ffffff", align: "left" };
  if ( st.shadow ) Object.assign(style, { dropShadow: true, dropShadowColor: "#000000", dropShadowAlpha: 0.85, dropShadowBlur: Math.max(1, fs / 6), dropShadowDistance: Math.max(1, fs / 12), dropShadowAngle: Math.PI / 2 });
  return style;
}

/* -------------------------------------------- */
/*  Backgrounds (CARD-30)                       */
/* -------------------------------------------- */

const visibleBoxes = new Map();
/** The part of a texture that isn't transparent, in its own pixels (so narrow icons space like wide ones, CARD-13b). */
function visibleBox(tex) {
  const f = tex.frame, key = `${tex.baseTexture.uid}|${f.x},${f.y},${f.width},${f.height}`;
  if ( visibleBoxes.has(key) ) return visibleBoxes.get(key);
  let box = { x: 0, y: 0, w: tex.width, h: tex.height };
  try {
    const src = tex.baseTexture.resource?.source;
    if ( src ) {
      const r = (src.width || tex.baseTexture.realWidth) / tex.baseTexture.width || 1;
      const W = Math.max(1, Math.round(f.width * r)), H = Math.max(1, Math.round(f.height * r));
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(src, f.x * r, f.y * r, f.width * r, f.height * r, 0, 0, W, H);
      const a = ctx.getImageData(0, 0, W, H).data;
      let x0 = W, y0 = H, x1 = -1, y1 = -1, lum = 0, n = 0;
      for ( let y = 0; y < H; y++ ) for ( let x = 0; x < W; x++ ) {
        const i = ((y * W) + x) * 4;
        if ( a[i + 3] <= 20 ) continue;
        if ( x < x0 ) x0 = x; if ( x > x1 ) x1 = x; if ( y < y0 ) y0 = y; if ( y > y1 ) y1 = y;
        lum += ((0.299 * a[i]) + (0.587 * a[i + 1]) + (0.114 * a[i + 2])) / 255; n++;
      }
      // lum: the visible pixels' average brightness, so every dimmed icon can be brought to the same grey (CARD-13b).
      if ( x1 >= x0 ) box = { x: x0 / r, y: y0 / r, w: (x1 - x0 + 1) / r, h: (y1 - y0 + 1) / r, lum: n ? lum / n : 0.5 };
    }
  } catch(err) { /* keep the whole texture */ }
  visibleBoxes.set(key, box);
  return box;
}

const iconTextures = new Map();  // src -> PIXI.Texture, a Promise while it loads, or false when it can't be loaded
/**
 * A counter's image icon (CARD-13b), or null while it loads; `then` runs once it's ready. Loaded here rather than through
 * Foundry's texture loader (one of several icons loading at once could stall there, leaving a placeholder forever): the
 * image is drawn onto a canvas 256 px on its longer side (crisp for SVGs), with one retry if it takes over 5 s.
 */
function iconTexture(src, then) {
  const have = iconTextures.get(src);
  if ( have && !(have instanceof Promise) ) return have;
  if ( !have ) {
    const once = () => new Promise((res, rej) => {
      const img = new Image();
      const timer = setTimeout(() => rej(new Error("timed out")), 5000);
      img.onload = () => { clearTimeout(timer); res(img); };
      img.onerror = () => { clearTimeout(timer); rej(new Error("not found")); };
      img.src = src;
    });
    iconTextures.set(src, (async () => {
      let img;
      try { img = await once(); } catch(err) { try { img = await once(); } catch(err2) {
        console.warn(`${MOD} | Could not load the counter icon ${src}`, err2); iconTextures.set(src, false); return false; } }
      const w = img.naturalWidth || 128, h = img.naturalHeight || 128, k = 256 / Math.max(w, h);
      const cv = document.createElement("canvas"); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      const tex = PIXI.Texture.from(cv);
      // The dimmed version, made once: every pixel grey, scaled so the icon's average matches DIM_GREY whatever its colour
      // (inner detail kept, transparency kept).
      const box = visibleBox(tex);
      const f = Math.min(3, Math.max(0.3, DIM_LUM / Math.max(0.05, box.lum ?? 0.5)));
      const data = ctx.getImageData(0, 0, cv.width, cv.height), p = data.data;
      for ( let i = 0; i < p.length; i += 4 ) {
        const g = Math.min(255, Math.round(((0.299 * p[i]) + (0.587 * p[i + 1]) + (0.114 * p[i + 2])) * f));
        p[i] = p[i + 1] = p[i + 2] = g;
      }
      const dv = document.createElement("canvas"); dv.width = cv.width; dv.height = cv.height;
      dv.getContext("2d").putImageData(data, 0, 0);
      tex.patDim = PIXI.Texture.from(dv);
      iconTextures.set(src, tex);
      return tex;
    })());
  }
  Promise.resolve(iconTextures.get(src)).then(t => { if ( t ) then?.(); });
  return iconTextures.get(src) === false ? false : null;
}

const bgTextures = new Map();   // src|crop -> PIXI.Texture, or a Promise while it loads
/** The background's texture (cropped, CARD-31), or null while it loads; `then` runs once it's ready. */
function bgTexture(bg, then) {
  const c = bg.crop ?? {};
  const key = `${bg.src}|${c.x},${c.y},${c.w},${c.h}`;
  const have = bgTextures.get(key);
  if ( have && !(have instanceof Promise) ) return have;
  if ( !have ) {
    bgTextures.set(key, (async () => {
      try {
        const tex = await foundry.canvas.loadTexture(bg.src);
        if ( !tex ) throw new Error("no texture");
        const bw = tex.baseTexture.width, bh = tex.baseTexture.height;
        const r = c.w ? new PIXI.Rectangle(Math.min(c.x, bw - 1), Math.min(c.y, bh - 1), Math.min(c.w, bw - c.x), Math.min(c.h, bh - c.y)) : null;
        const out = r ? new PIXI.Texture(tex.baseTexture, r) : tex;
        bgTextures.set(key, out);
        return out;
      } catch(err) {
        console.warn(`${MOD} | Could not load the card background ${bg.src}`, err);
        bgTextures.set(key, false);                      // a missing image: the dark box (CARD-38)
        return false;
      }
    })());
  }
  Promise.resolve(bgTextures.get(key)).then(t => { if ( t ) then?.(); });
  return bgTextures.get(key) === false ? false : null;
}

/**
 * The card's drawing: a container holding the box and the lines. `draw()` rebuilds it when what it shows changes.
 * Its origin is the card's top centre.
 */
export class CardView {
  /**
   * `onLate` runs when a late image arrives and the card has been drawn again: the stage re-places the card and repaints
   * (it only repaints while something moves).
   */
  constructor({ tween, onLate } = {}) {
    this.root = new PIXI.Container();
    this.box = new PIXI.Graphics();
    this.bgLayer = new PIXI.Container();             // the background image (CARD-30), in place of the box
    this.content = new PIXI.Container();
    this.root.addChild(this.box, this.bgLayer, this.content);
    this.tween = tween;
    this.onLate = onLate;
    this.bars = [];                 // the last drawn fraction of each bar, in order, so a change slides (CARD-22)
    this.sig = null;
    this.height = 0;
    this.width = 0;
  }

  destroy() { this.root.destroy({ children: true }); }

  /** An image (background or icon) arrived after the card was drawn: draw again, and have the stage repaint. */
  #redrawLate() {
    if ( !this.last || this.root.destroyed ) return;
    this.sig = null;
    this.draw(...this.last);
    this.onLate?.();
  }

  /**
   * @param {object} st       the design's pc style (font, fontSize, textColor, align, width, padX, padY, box)
   * @param {object[]} lines  from fillTemplate
   * @param {object} o        { s: size factor, puppetW, spotW, resolution }
   */
  draw(st, lines, { s, puppetW, spotW, resolution }) {
    this.last = [st, lines, { s, puppetW, spotW, resolution }];
    const sig = JSON.stringify([st, lines.map(l => ({ ...l, parts: l.parts.map(p => p.map(x => (x.t === "bar" ? { t: "bar", style: x.style, values: !!x.values, heart: !!x.heart } : x))) })), Math.round(s * 1000), Math.round(puppetW), Math.round(spotW)]);
    const fracs = lines.flatMap(l => l.parts.flat().filter(x => x.t === "bar").map(barState));
    const texts = lines.flatMap(l => l.parts.flat().filter(x => x.t === "bar").map(x => (x.values ? valueText(x) : null)));   // CARD-60
    if ( sig === this.sig ) { this.#slideBars(fracs, { texts }); return; }
    this.sig = sig;
    for ( const c of this.content.removeChildren() ) c.destroy({ children: true });
    const padX = st.padX * s, padY = st.padY * s, segGap = SEG_GAP * s, colGap = COL_GAP * s;
    // 1. Build each line's parts and measure them.
    const built = lines.map(line => {
      const fs = st.fontSize * (line.size || 1) * s;
      const parts = line.parts.map(part => part.map(seg => {
        if ( seg.t === "text" ) { const o = new PIXI.Text(seg.s, textStyle(st, fs)); o.resolution = resolution; o.patText = true; return { seg, o, w: o.width }; }
        if ( seg.t === "icon" ) {
          const ch = glyph(seg.name);
          if ( !ch ) return null;
          const o = new PIXI.Text(ch, { ...textStyle(st, fs), fontFamily: iconFamily || "\"Font Awesome 7 Pro\"", fontWeight: "900" });
          o.resolution = resolution; return { seg, o, w: o.width };
        }
        if ( seg.t === "pips" ) { const o = this.#pips(seg, fs, s, resolution); return { seg, o, w: o.width, pips: true }; }
        // CARD-60: with showValues the bar carries its numbers (a heart first on an HP bar) and is tall enough for them.
        const o = new PIXI.Graphics();
        const lbl = seg.values ? barLabel(st, fs, s, resolution, seg.heart) : null;
        if ( lbl ) { lbl.set(valueText(seg)); o.addChild(lbl.root); }
        const bh = lbl ? valueBarH(fs, s) : BAR_H * s;
        return { seg, o, w: Math.max(BAR_MIN_W * s, lbl ? lbl.root.width + (bh * 1.5) : 0), bar: true, bh, lbl };
      }).filter(Boolean));
      const partW = parts.map(p => p.reduce((a, x) => a + x.w, 0) + (Math.max(0, p.length - 1) * segGap));
      const hasBar = parts.some(p => p.some(x => x.bar));
      const barOnly = hasBar && parts.every(p => p.every(x => x.bar));
      let h = line.gap && !parts.some(p => p.length) ? fs * GAP_K : barOnly ? Math.max(BAR_H * s, fs * 0.9) : textLineH(st, fs);
      // A line with counters is tall enough for their icons (taller than text), so they never overlap the line above.
      const pipsH = Math.max(0, ...parts.flat().filter(x => x.pips).map(x => x.o.height));
      if ( pipsH ) h = Math.max(h, pipsH + (2 * s));
      const valH = Math.max(0, ...parts.flat().filter(x => x.lbl).map(x => x.bh));                  // CARD-60
      if ( valH ) h = Math.max(h, valH + (2 * s));
      return { line, fs, parts, partW, h };
    });
    // 2. The card's inner width (CARD-29), capped at the spot's width (CARD-24).
    const natural = Math.max(0, ...built.map(b => b.partW.reduce((a, w) => a + w, 0) + (Math.max(0, b.parts.length - 1) * colGap * 2)));
    const cap = Math.max(20, (spotW * 0.96) - (2 * padX));
    const mode = st.width?.mode ?? "fit", pct = (st.width?.pct ?? 90) / 100;
    let inner = mode === "puppet" ? (puppetW * pct) - (2 * padX) : mode === "fixed" ? (spotW * pct) - (2 * padX) : natural;
    inner = Math.min(cap, Math.max(inner, 10));
    // 3. Place each line.
    let y = padY;
    const barsOut = [];
    for ( const b of built ) {
      const align = b.line.align ?? st.align ?? "center";
      const cols = b.parts.length;
      const slots = cols === 1 ? [{ x0: 0, w: inner, align }]
        : cols === 2 ? [{ x0: 0, w: (inner / 2) - (colGap / 2), align: "left" }, { x0: (inner / 2) + (colGap / 2), w: (inner / 2) - (colGap / 2), align: "right" }]
          : cols === 3 ? this.#threeSlots(inner, b.partW, colGap)
            : [0, 1, 2, 3].map(i => ({ x0: (inner / 4) * i, w: inner / 4, align: "center" }));   // CARD-28: four, each centred in its quarter
      b.parts.forEach((part, i) => this.#placePart(part, slots[i], y, b.h, segGap, st, b.fs, s, barsOut, inner));
      y += b.h;
    }
    this.width = inner + (2 * padX);
    this.height = lines.length ? y + padY : 0;
    let top = 0;
    // CARD-30: a framed card is never shorter (or narrower) than its corners; the lines stay centred inside.
    if ( lines.length && st.bg?.src && (st.bg.fit !== "tile") ) {
      const f = (st.bg.frame ?? 20) * s;
      const minH = (2 * f) + 2, minW = (2 * f) + 2;
      if ( this.height < minH ) { top = (minH - this.height) / 2; this.height = minH; }
      this.width = Math.max(this.width, minW);
    }
    this.content.position.set(-inner / 2, top);
    this.box.clear();
    for ( const c of this.bgLayer.removeChildren() ) c.destroy();
    if ( lines.length ) {
      const drawn = st.bg?.src ? this.#drawBg(st.bg, s) : false;
      if ( !drawn ) {
        const bx = st.box ?? DARK_BOX;
        this.box.beginFill(bx.fill, bx.alpha).drawRoundedRect(-this.width / 2, 0, this.width, this.height, (bx.radius ?? 4) * Math.min(1, s)).endFill();
      }
    }
    this.barViews = barsOut;
    this.#slideBars(fracs, { instant: this.bars.length !== fracs.length, texts });
  }

  /**
   * CARD-30: the background image, 9-slice (the corners drawn at the Frame size, whatever the image's resolution) or
   * tiled. Returns false when there's none to draw (still loading, or missing: the dark box shows meanwhile).
   */
  #drawBg(bg, s) {
    const tex = bgTexture(bg, () => this.#redrawLate());
    if ( !tex ) return false;
    const W = this.width, H = this.height, f = (bg.frame ?? 20) * s;
    let o;
    if ( bg.fit === "tile" ) {
      o = new PIXI.TilingSprite(tex, W, H);
      const k = (f * 4) / Math.max(1, Math.min(tex.width, tex.height));
      o.tileScale.set(k);
    } else {
      const ins = bg.insets ?? {};
      const l = ins.l || Math.round(tex.width * 0.25), t = ins.t || Math.round(tex.height * 0.25);
      const r = ins.r || l, b = ins.b || t;
      const k = f / Math.max(1, l, t, r, b);              // the largest corner is drawn Frame size
      o = new PIXI.NineSlicePlane(tex, l, t, r, b);
      o.scale.set(k);
      o.width = W / k; o.height = H / k;
    }
    o.alpha = bg.opacity ?? 1;
    o.position.set(-W / 2, 0);
    this.bgLayer.addChild(o);
    return true;
  }

  /**
   * CARD-13b: a counter's icons in a row: the first `value` lit, the rest dimmed (greyed and faded). A Font Awesome icon
   * takes the counter's colour; an image (img=path) keeps its own colours, greyed when dimmed.
   */
  #pips(seg, fs, s, resolution) {
    const c = new PIXI.Container();
    const gap = Math.max(1, 2.5 * s), size = fs * PIPS_K, d = ICON_OUTLINE * s;
    const isImg = seg.icon.startsWith("img=");
    const tex = isImg ? iconTexture(seg.icon.slice(4), () => this.#redrawLate()) : null;
    const ch = isImg ? "" : glyph(seg.icon);
    // Icons sit side by side by what's actually drawn (an image's transparent margins don't count), the same gap between
    // every pair, all the same height (CARD-13b).
    const box = (isImg && tex) ? visibleBox(tex) : null;
    let x = 0;
    for ( let i = 0; i < seg.max; i++ ) {
      const lit = i < seg.value;
      let o, w;
      if ( box ) {
        // A black outline whatever the image (in case the card's background is a similar colour): black silhouettes of the
        // image, nudged all round, behind it.
        o = new PIXI.Container();
        const k = size / Math.max(box.w, box.h);
        const ox = d - (box.x * k), oy = d + ((size - (box.h * k)) / 2) - (box.y * k);
        for ( const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [0, d], [-d, -d], [d, -d], [-d, d], [d, d]] ) {
          const back = new PIXI.Sprite(tex); back.scale.set(k); back.tint = 0x000000; back.position.set(ox + dx, oy + dy); o.addChild(back);
        }
        // Dimmed: the icon's own grey version (made once when it loaded), so every dimmed icon is the same grey.
        const front = new PIXI.Sprite((!lit && tex.patDim) ? tex.patDim : tex); front.scale.set(k); front.position.set(ox, oy);
        o.addChild(front);
        o.position.set(x, -d);
        w = (box.w * k) + (2 * d);
      } else if ( !isImg && ch ) {
        o = new PIXI.Text(ch, { fontFamily: iconFamily || "\"Font Awesome 7 Pro\"", fontWeight: "900", fontSize: fs, fill: lit ? (seg.color || "#ffffff") : DIM_GREY,
          stroke: "#000000", strokeThickness: 2 * ICON_OUTLINE * s, lineJoin: "round" });   // the same black outline (half the stroke shows outside)
        o.resolution = resolution;
        o.position.set(x, (size - o.height) / 2);
        w = o.width;
      } else {                                           // an image still loading (or a missing icon): a dot
        o = new PIXI.Graphics().lineStyle(d, 0x000000).beginFill(lit ? 0xffffff : 0x5c5c5c).drawCircle(size / 2, size / 2, size / 3).endFill();
        o.position.set(x, 0);
        w = size;
      }
      // CARD-13b: a dimmed icon is solid dark grey (not see-through), so its black outline stays at full strength.
      c.addChild(o);
      x += w + gap;
    }
    return c;
  }

  /** CARD-28: left part at the left edge, right part at the right edge, the middle centred on the card. */
  #threeSlots(inner, partW, colGap) {
    const [lw, , rw] = partW;
    const room = Math.max(0, Math.min((inner / 2) - lw - colGap, (inner / 2) - rw - colGap) * 2);
    return [{ x0: 0, w: Math.min(lw, inner / 3), align: "left", keep: true }, { x0: (inner - room) / 2, w: room, align: "center" },
      { x0: inner - Math.min(rw, inner / 3), w: Math.min(rw, inner / 3), align: "right", keep: true }];
  }

  #placePart(part, slot, y, h, segGap, st, fs, s, barsOut) {
    if ( !part.length || (slot.w <= 0) ) { for ( const x of part ) x.o.destroy(); return; }
    const bars = part.filter(x => x.bar);
    const fixedW = part.filter(x => !x.bar).reduce((a, x) => a + x.w, 0) + (Math.max(0, part.length - 1) * segGap);
    // A bar fills what its slot leaves (never under its minimum); text that doesn't fit ends in "…" (CARD-24).
    if ( bars.length ) {
      const each = Math.max(BAR_MIN_W * s * 0.5, (slot.w - fixedW) / bars.length);
      for ( const x of bars ) x.w = each;
    }
    let total = part.reduce((a, x) => a + x.w, 0) + (Math.max(0, part.length - 1) * segGap);
    const pipsW = part.filter(x => x.pips).reduce((a, x) => a + x.w, 0);
    if ( (total > slot.w) && pipsW ) {                   // CARD-13b: a long counter (Exhaustion 6) shrinks to fit its column
      const k = Math.max(0.4, (slot.w - (total - pipsW)) / pipsW);
      for ( const x of part.filter(p => p.pips) ) { x.o.scale.set(k); x.w *= k; }
      total = part.reduce((a, x) => a + x.w, 0) + (Math.max(0, part.length - 1) * segGap);
    }
    if ( total > slot.w ) {
      const lastText = part.findLast(x => x.seg.t === "text");
      if ( lastText ) { total -= lastText.w; lastText.w = fitText(lastText.o, Math.max(0, slot.w - total)); total += lastText.w; }
    }
    let x = slot.align === "right" ? slot.x0 + slot.w - total : slot.align === "center" ? slot.x0 + ((slot.w - total) / 2) : slot.x0;
    for ( const seg of part ) {
      if ( seg.bar ) {
        const bh = seg.bh ?? (BAR_H * s);
        seg.o.position.set(x, y + ((h - bh) / 2));
        barsOut.push({ g: seg.o, w: seg.w, h: bh, style: seg.seg.style, lbl: seg.lbl });
      } else {
        seg.o.position.set(x, y + ((h - seg.o.height) / 2));
      }
      this.content.addChild(seg.o);
      x += seg.w + segGap;
    }
  }

  /** Draw each bar at its state; a change of value slides there (CARD-22). Temp HP is a light blue segment after the fill. */
  #slideBars(states, { instant = false, texts = [] } = {}) {
    const views = this.barViews ?? [];
    const clamp = x => Math.max(0, Math.min(1, x));
    states.forEach((to, i) => {
      const v = views[i];
      if ( !v ) return;
      if ( v.lbl && !v.lbl.root.destroyed ) {            // CARD-60: the numbers change at once (the fill slides)
        if ( texts[i] ) v.lbl.set(texts[i]);
        // A bar narrower than its numbers (a narrow card or column) shrinks them to fit inside it.
        const root = v.lbl.root;
        root.scale.set(1);
        const k = Math.min(1, Math.max(0.3, (v.w - (v.h * 0.8)) / Math.max(1, root.width)));
        root.scale.set(k);
        root.position.set((v.w - root.width) / 2, (v.h - root.height) / 2);
      }
      const from = instant ? to : (this.bars[i] ?? to);
      const paint = st => {
        if ( v.g.destroyed ) return;
        // The corner radius stays just under half the height: at exactly half, PIXI leaves a hairline seam along the middle.
        const r = v.h * 0.45;
        v.g.clear().beginFill(0x000000, 0.55).drawRoundedRect(0, 0, v.w, v.h, r).endFill();
        const tw = clamp(st.t) * v.w, fw = clamp(st.f) * v.w;
        if ( tw > fw + 0.5 ) v.g.beginFill(TEMP_COLOUR).drawRoundedRect(0, 0, tw, v.h, Math.min(r, tw / 2)).endFill();
        if ( fw > 0 ) v.g.beginFill(barColour(v.style, st.c)).drawRoundedRect(0, 0, fw, v.h, Math.min(r, fw / 2)).endFill();
      };
      const same = ["c", "f", "t"].every(k => Math.abs(from[k] - to[k]) < 0.001);
      if ( same || !this.tween ) paint(to);
      else this.tween({ duration: 450, update: k => paint({ c: from.c + ((to.c - from.c) * k), f: from.f + ((to.f - from.f) * k), t: from.t + ((to.t - from.t) * k) }) });
    });
    this.bars = states;
  }
}

/** CARD-13b: every counter icon's black outline, the width visible outside its shape, px at design size (1080p). */
const ICON_OUTLINE = 1.1;
const DIM_GREY = "#5c5c5c";       // a dimmed counter icon's fill
const DIM_LUM = 0x5c / 255;        // …and its brightness, which dimmed image icons are brought to on average
const TEMP_COLOUR = 0x7fc8ff;         // CARD-14: temp HP, a light blue "shield" after the fill
/**
 * A bar's state: c, how full it is for its colour (current ÷ max); f and t, where the fill and the temp segment end along
 * the bar. With temp HP past max, the whole bar rescales so everything fits (CARD-13a).
 */
function barState(x) {
  const temp = Math.max(0, Number(x.temp) || 0), total = Math.max(x.max, x.value + temp);
  return { c: x.value / x.max, f: x.value / total, t: (x.value + temp) / total };
}

/**
 * CARD-60: the numbers drawn inside a bar: white with a black outline (readable on green and red alike), in the design's
 * font, a little smaller than the line's text; an HP bar puts a red heart first, outlined like the counter icons.
 */
function barLabel(st, fs, s, resolution, heart) {
  const fsV = fs * VALUE_K, outline = 2 * ICON_OUTLINE * s;
  const root = new PIXI.Container();
  const num = new PIXI.Text("", { ...textStyle(st, fsV), fill: "#ffffff", stroke: "#000000", strokeThickness: outline, dropShadow: false });
  num.resolution = resolution;
  let icon = null;
  const ch = heart ? glyph("heart") : null;
  if ( ch ) {
    icon = new PIXI.Text(ch, { fontFamily: iconFamily || "\"Font Awesome 7 Pro\"", fontWeight: "900", fontSize: fsV * 0.9, fill: "#e5394d",
      stroke: "#000000", strokeThickness: outline });
    icon.resolution = resolution;
    root.addChild(icon);
  }
  root.addChild(num);
  const set = text => {
    num.text = text;
    const gap = icon ? fsV * 0.3 : 0;
    if ( icon ) icon.position.set(0, (num.height - icon.height) / 2);
    num.position.set(icon ? icon.width + gap : 0, 0);
  };
  return { root, set, get text() { return num.text; }, get heart() { return !!icon; } };
}

/** Shorten a PIXI.Text until it fits `maxW`, ending in "…". Returns its new width. */
function fitText(o, maxW) {
  if ( o.width <= maxW ) return o.width;
  const full = o.text;
  let lo = 0, hi = full.length;
  while ( lo < hi ) {
    const mid = Math.ceil((lo + hi) / 2);
    o.text = `${full.slice(0, mid).trimEnd()}…`;
    if ( o.width <= maxW ) lo = mid; else hi = mid - 1;
  }
  o.text = lo ? `${full.slice(0, lo).trimEnd()}…` : "";
  return o.width;
}

/** What one puppet's card shows, for this viewer: { design style, lines } (a name-only card for everyone else). */
export function cardFor(p) {
  const label = effectiveLabel(p);
  const design = activeDesign();
  const { actor, token } = puppetSource(p);
  if ( design.id !== NAME_ONLY_ID && showsFullCard(p, actor) ) {
    const r = fillTemplate(design.pc.template, { actor, token, label });
    // A template that fills in as nothing (every line hidden) falls back to the name, so a character never loses its card.
    if ( !r.error && r.lines.length ) return { st: design.pc, lines: r.lines, actor, token };
  }
  return { st: builtinDesigns()[0].pc, lines: label ? [{ align: null, size: 1, gap: false, parts: [[{ t: "text", s: label }]] }] : [], actor, token };
}

/**
 * CARD-26: the room the active design's cards can need on this screen (every template line counted), the same for every
 * viewer whatever they may see; with Full card shown to Nobody, just a name.
 */
export function floorReserved() {
  const design = game.settings.get(MOD, "puppetCardWho") === "nobody" ? builtinDesigns()[0] : activeDesign();
  const key = `${design.id}|${design.pc.template}|${cardScale().toFixed(4)}`;
  if ( reservedCache.key !== key ) { reservedCache.key = key; reservedCache.h = reservedHeight(design, cardScale()); }
  return reservedCache.h;
}
const reservedCache = { key: null, h: 0 };

/**
 * CARD-26: how tall the floor bar must be on this screen: 64 px, or more when the cards need it, but never more than 40% of
 * the screen's height (a very long template would otherwise push the puppets off the top).
 */
/** CARD-58: the cards sit on the stage, resting on the floor bar, like subtitles (not in the bar). */
export const cardsOnStage = () => game.settings.get(MOD, "puppetCardPosition") === "stage";

export function floorNeeded(base) {
  if ( !game.settings.get(MOD, "showLabels") || cardsOnStage() ) return base;   // on the stage, the bar needn't grow
  return Math.max(base, Math.min(Math.ceil(floorReserved() + 12), Math.round(window.innerHeight * 0.4)));
}
