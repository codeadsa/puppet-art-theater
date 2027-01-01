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

/** The built-ins, with their words taken from the language file when they're asked for (CARD-36). */
export function builtinDesigns() {
  const hp5 = "{{system.attributes.hp.value}}/{{system.attributes.hp.max}}";
  const pf2 = {
    ac: "{{system.attributes.ac.value}}", hp: hp5, speed: "{{system.movement.speeds.land.value}}",
    level: "{{system.details.level.value}}", cls: "{{#if class}}: {{class.name}}{{/if}}"
  };
  const dnd = {
    ac: "{{system.attributes.ac.value}}", hp: hp5, speed: "{{system.attributes.movement.walk}}",
    level: "{{system.details.level}}", cls: "{{#if classes}}: {{#each classes}}{{name}}{{#unless @last}} / {{/unless}}{{/each}}{{/if}}"
  };
  const abil = (path, keys) => keys.map(k => `${L(`Abil.${k}`)} {{#if ${path}.${k}.mod includeZero=true}}{{numberFormat ${path}.${k}.mod sign=true}}{{/if}}`);
  const classic = s => [
    "[large]{{name}}",
    `[fa-shield] ${s.ac} [|] [fa-heart] ${s.hp} [|] [fa-person-running] ${s.speed}`,
    "[bar1:hp]",
    `${L("Level")} ${s.level}${s.cls}`
  ].join("\n");
  const stat = (s, path) => {
    const a = abil(path, ["str", "dex", "con", "int", "wis", "cha"]);
    return [classic(s), `${a[0]} [|] ${a[1]} [|] ${a[2]}`, `${a[3]} [|] ${a[4]} [|] ${a[5]}`].join("\n");
  };
  const d = (id, nameKey, template, style = CARD_STYLE) => ({ id, builtin: true, name: L(`Design.${nameKey}`), pc: { template, ...foundry.utils.deepClone(style) } });
  return [
    d("builtin:name-only", "NameOnly", "{{name}}", NAME_ONLY_STYLE),
    d("builtin:name-hp", "NameHp", "[large]{{name}}\n[bar1:hp]"),
    d("builtin:classic-pf2e", "ClassicPf2e", classic(pf2)),
    d("builtin:classic-dnd5e", "ClassicDnd5e", classic(dnd)),
    d("builtin:classic-generic", "ClassicGeneric", "[large]{{name}}\n[bar1:hp]\n[bar2]"),
    d("builtin:stat-pf2e", "StatPf2e", stat(pf2, "system.abilities")),
    d("builtin:stat-dnd5e", "StatDnd5e", stat(dnd, "system.abilities"))
  ];
}

export const NAME_ONLY_ID = "builtin:name-only";
/** The Active design dropdown's choices (language keys, so Foundry translates them when the settings open). */
export const BUILTIN_CHOICES = {
  "builtin:name-only": "PAT.Card.Design.NameOnly", "builtin:name-hp": "PAT.Card.Design.NameHp",
  "builtin:classic-pf2e": "PAT.Card.Design.ClassicPf2e", "builtin:classic-dnd5e": "PAT.Card.Design.ClassicDnd5e",
  "builtin:classic-generic": "PAT.Card.Design.ClassicGeneric", "builtin:stat-pf2e": "PAT.Card.Design.StatPf2e",
  "builtin:stat-dnd5e": "PAT.Card.Design.StatDnd5e"
};

/** The active design (CARD-37); a design that can't be found falls back to Name only. */
export function activeDesign() {
  const all = builtinDesigns();
  const id = game.settings.get(MOD, "puppetCardActive");
  return all.find(d => d.id === id) ?? all.find(d => d.id === NAME_ONLY_ID);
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
  HB.registerHelper("bar", function(...args) {
    const options = args.pop();
    const style = String(options.hash?.style ?? "");
    let value, max;
    if ( (args.length === 1) && ((args[0] === "bar1") || (args[0] === "bar2")) ) ({ value, max } = barValues(options.data?.pat, args[0]));
    else [value, max] = args;
    value = Number(value); max = Number(max);
    if ( !Number.isFinite(value) || !Number.isFinite(max) || (max <= 0) ) return "";   // CARD-13: a bar that isn't set shows nothing
    return mark("bar", { value, max, style });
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
  const piece = body => {
    let m;
    if ( (m = body.match(/^fa-([a-z0-9-]+)$/i)) ) return `{{icon "${m[1]}"}}`;
    if ( (m = body.match(/^(bar[12])(?::([#a-z0-9]+))?$/i)) ) return `{{bar "${m[1].toLowerCase()}"${m[2] ? ` style="${m[2]}"` : ""}}}`;
    if ( (m = body.match(/^bar:([\w.\-[\]]+)\/([\w.\-[\]]+)(?::([#a-z0-9]+))?$/i)) ) return `{{bar ${m[1]} ${m[2]}${m[3] ? ` style="${m[3]}"` : ""}}}`;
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
        case "col": if ( line.parts.length < 3 ) line.parts.push([]); else text("[|]"); break;   // CARD-28: a third divider shows as text
        case "gap": line.gap = true; break;
        case "align": line.align = data; break;
        case "size": line.size = data; break;
      }
    }
    text(raw.slice(last));
    for ( const part of line.parts ) trimPart(part);
    const hasContent = line.parts.some(part => part.some(seg => (seg.t === "bar") || ((seg.t === "text") && seg.s.trim())));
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
const GAP_K = 0.6;                  // a [gap] line's height, × the font size
const SEG_GAP = 4;                  // between segments (an icon and its text), px at design size
const COL_GAP = 10;                 // the least space between columns, px at design size

const HP_COLOURS = [[0, 0xc0392b], [0.5, 0xe6b422], [1, 0x6abf40]];
function hpColour(frac) {
  const f = Math.max(0, Math.min(1, frac));
  for ( let i = 1; i < HP_COLOURS.length; i++ ) {
    const [f1, c1] = HP_COLOURS[i - 1], [f2, c2] = HP_COLOURS[i];
    if ( f <= f2 ) {
      const k = (f - f1) / (f2 - f1);
      const ch = sh => Math.round((((c1 >> sh) & 255) * (1 - k)) + (((c2 >> sh) & 255) * k));
      return (ch(16) << 16) | (ch(8) << 8) | ch(0);
    }
  }
  return HP_COLOURS.at(-1)[1];
}
const barColour = (style, frac) => (style === "hp") ? hpColour(frac)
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
    const barOnly = /{{bar /.test(line) && !line.replace(/{{[^}]*}}/g, "").trim();
    h += /^\s*{{gap}}\s*$/.test(line) ? fs * GAP_K : barOnly ? Math.max(BAR_H * s, fs * 0.9) : textLineH(st, fs);
  }
  return h + (2 * st.padY * s);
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
  return { fontFamily: st.font ? `${st.font}, Signika, sans-serif` : "Signika, sans-serif", fontSize: fs, fill: colour ?? st.textColor ?? "#ffffff", align: "left" };
}

/**
 * The card's drawing: a container holding the box and the lines. `draw()` rebuilds it when what it shows changes.
 * Its origin is the card's top centre.
 */
export class CardView {
  constructor({ tween } = {}) {
    this.root = new PIXI.Container();
    this.box = new PIXI.Graphics();
    this.content = new PIXI.Container();
    this.root.addChild(this.box, this.content);
    this.tween = tween;
    this.bars = [];                 // the last drawn fraction of each bar, in order, so a change slides (CARD-22)
    this.sig = null;
    this.height = 0;
    this.width = 0;
  }

  destroy() { this.root.destroy({ children: true }); }

  /**
   * @param {object} st       the design's pc style (font, fontSize, textColor, align, width, padX, padY, box)
   * @param {object[]} lines  from fillTemplate
   * @param {object} o        { s: size factor, puppetW, spotW, resolution }
   */
  draw(st, lines, { s, puppetW, spotW, resolution }) {
    const sig = JSON.stringify([st, lines.map(l => ({ ...l, parts: l.parts.map(p => p.map(x => (x.t === "bar" ? { t: "bar", style: x.style } : x))) })), Math.round(s * 1000), Math.round(puppetW), Math.round(spotW)]);
    const fracs = lines.flatMap(l => l.parts.flat().filter(x => x.t === "bar").map(x => x.value / x.max));
    if ( sig === this.sig ) { this.#slideBars(fracs); return; }
    this.sig = sig;
    for ( const c of this.content.removeChildren() ) c.destroy({ children: true });
    const padX = st.padX * s, padY = st.padY * s, segGap = SEG_GAP * s, colGap = COL_GAP * s;
    // 1. Build each line's parts and measure them.
    const built = lines.map(line => {
      const fs = st.fontSize * (line.size || 1) * s;
      const parts = line.parts.map(part => part.map(seg => {
        if ( seg.t === "text" ) { const o = new PIXI.Text(seg.s, textStyle(st, fs)); o.resolution = resolution; return { seg, o, w: o.width }; }
        if ( seg.t === "icon" ) {
          const ch = glyph(seg.name);
          if ( !ch ) return null;
          const o = new PIXI.Text(ch, { ...textStyle(st, fs), fontFamily: iconFamily || "\"Font Awesome 7 Pro\"", fontWeight: "900" });
          o.resolution = resolution; return { seg, o, w: o.width };
        }
        return { seg, o: new PIXI.Graphics(), w: BAR_MIN_W * s, bar: true };
      }).filter(Boolean));
      const partW = parts.map(p => p.reduce((a, x) => a + x.w, 0) + (Math.max(0, p.length - 1) * segGap));
      const hasBar = parts.some(p => p.some(x => x.bar));
      const barOnly = hasBar && parts.every(p => p.every(x => x.bar));
      const h = line.gap && !parts.some(p => p.length) ? fs * GAP_K : barOnly ? Math.max(BAR_H * s, fs * 0.9) : textLineH(st, fs);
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
          : this.#threeSlots(inner, b.partW, colGap);
      b.parts.forEach((part, i) => this.#placePart(part, slots[i], y, b.h, segGap, st, b.fs, s, barsOut, inner));
      y += b.h;
    }
    this.width = inner + (2 * padX);
    this.height = lines.length ? y + padY : 0;
    this.content.position.set(-inner / 2, 0);
    this.box.clear();
    if ( lines.length ) {
      const bx = st.box ?? DARK_BOX;
      this.box.beginFill(bx.fill, bx.alpha).drawRoundedRect(-this.width / 2, 0, this.width, this.height, (bx.radius ?? 4) * Math.min(1, s)).endFill();
    }
    this.barViews = barsOut;
    this.#slideBars(fracs, { instant: this.bars.length !== fracs.length });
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
    if ( total > slot.w ) {
      const lastText = part.findLast(x => x.seg.t === "text");
      if ( lastText ) { total -= lastText.w; lastText.w = fitText(lastText.o, Math.max(0, slot.w - total)); total += lastText.w; }
    }
    let x = slot.align === "right" ? slot.x0 + slot.w - total : slot.align === "center" ? slot.x0 + ((slot.w - total) / 2) : slot.x0;
    for ( const seg of part ) {
      if ( seg.bar ) {
        const bh = BAR_H * s;
        seg.o.position.set(x, y + ((h - bh) / 2));
        barsOut.push({ g: seg.o, w: seg.w, h: bh, style: seg.seg.style });
      } else {
        seg.o.position.set(x, y + ((h - seg.o.height) / 2));
      }
      this.content.addChild(seg.o);
      x += seg.w + segGap;
    }
  }

  /** Draw each bar at its fraction; a change of value slides there (CARD-22). */
  #slideBars(fracs, { instant = false } = {}) {
    const views = this.barViews ?? [];
    fracs.forEach((to, i) => {
      const v = views[i];
      if ( !v ) return;
      const from = instant ? to : (this.bars[i] ?? to);
      const paint = f => {
        if ( v.g.destroyed ) return;
        v.g.clear().beginFill(0x000000, 0.55).drawRoundedRect(0, 0, v.w, v.h, v.h / 2).endFill();
        const fw = Math.max(0, Math.min(1, f)) * v.w;
        if ( fw > 0 ) v.g.beginFill(barColour(v.style, f)).drawRoundedRect(0, 0, fw, v.h, v.h / 2).endFill();
      };
      if ( (Math.abs(from - to) < 0.001) || !this.tween ) paint(to);
      else this.tween({ duration: 450, update: k => paint(from + ((to - from) * k)) });
    });
    this.bars = fracs;
  }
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
    if ( !r.error ) return { st: design.pc, lines: r.lines, actor, token };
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

/** CARD-26: how tall the floor bar must be on this screen: 64 px, or more when the cards need it. */
export function floorNeeded(base) {
  if ( !game.settings.get(MOD, "showLabels") ) return base;
  return Math.max(base, Math.ceil(floorReserved() + 12));
}
