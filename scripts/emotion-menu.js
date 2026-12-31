// The grouped Emotion dropdown (PAT-44a), shared by Backstage's right panel and the players' own button on
// their puppets (PAT-44b): <clear> first, then the rows A to Z by name, each with its badge; emotions that are
// stronger versions of one another share a row, whose submenu (on hover) lists them mildest to strongest.
import { MOD } from "./constants.js";
import { emotionName, emotionsData, getEmotion } from "./emotions.js";
import { searchBoxHTML } from "./menu-search.js";

/** The groups: the row's emotion (the key) and its members, mildest to strongest. */
export const EMOTION_GROUPS = {
  anger: ["annoyed", "mad", "anger", "rage"], surprise: ["surprise", "shock"], love: ["blush", "admire", "love", "starstruck"],
  happy: ["happy", "beaming", "laugh", "sidesplitting"], sad: ["sad", "cry", "bawling"], idea: ["thinking", "monocle", "idea"],
  sick: ["unwell", "woozy", "sick", "puke"], worried: ["sweat", "worried", "fear"], tired: ["tired", "sleep"], confused: ["confused", "dizzy"], disgust: ["cringe", "disgust"]
};

const esc = s => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

/** An emotion's badge as an image (or a "none" mark for <clear>). */
export function emotionBadge(id, cls = "pat-emo-badge") {
  const e = getEmotion(id);
  return e ? `<img class="${cls}" src="${esc(e.badge)}" alt="" inert>` : `<i class="fa-solid fa-ban ${cls}" inert></i>`;
}

/**
 * The dropdown's HTML.
 * @param {string} cur              the emotion chosen now ("" = none)
 * @param {object} [opts]
 * @param {boolean} [opts.open]     drawn open
 * @param {boolean} [opts.compact]  the button shows only the badge (players' button on the stage)
 * @param {string}  [opts.top]      extra HTML at the top of the list (e.g. the players' hide/show)
 * @param {boolean} [opts.off]      the emotion is hidden (its badge greys out on the button)
 * @param {boolean} [opts.modes]    each emotion also gets its duration buttons (PAT-41b): 1× (play once, then back), a stopwatch
 *                                  (hold it for the set time, then <clear>) and a pin (keep it); clicking the text pins
 * @param {string}  [opts.timer]    extra HTML on the button (e.g. the time left on a stopwatch emotion)
 * @param {string}  [opts.search]   PAT-44d: which list this is, for its type-ahead search box (its text is kept while it redraws)
 */
export function emotionMenuHTML(cur, { open = false, compact = false, top = "", off = false, modes = false, timer = "", search = "emo" } = {}) {
  const known = new Set(emotionsData().emotions.map(e => e.id));
  const inGroup = new Set(Object.values(EMOTION_GROUPS).flat());
  const rowsTop = [...Object.keys(EMOTION_GROUPS).filter(id => known.has(id)), ...[...known].filter(id => !inGroup.has(id))]
    .sort((a, b) => emotionName(a).localeCompare(emotionName(b), game.i18n.lang));
  cur ||= "";
  const seconds = Number(game.settings.get(MOD, "emotionHoldSeconds")) || 30;
  const L = k => game.i18n.localize(`PAT.EmotionMode.${k}`);
  const modeButtons = id => `<span class="pat-emo-modes">
      <button type="button" class="pat-emo-mode" data-mode="pin" data-emotion="${id}" data-tooltip="${esc(L("Pin"))}" aria-label="${esc(L("Pin"))}"><i class="fa-solid fa-thumbtack" inert></i></button>
      <button type="button" class="pat-emo-mode" data-mode="timed" data-emotion="${id}" data-tooltip="${esc(game.i18n.format("PAT.EmotionMode.Timed", { n: seconds }))}" aria-label="${esc(L("TimedShort"))}"><i class="fa-solid fa-stopwatch" inert></i></button>
      <button type="button" class="pat-emo-mode" data-mode="once" data-emotion="${id}" data-tooltip="${esc(L("Once"))}" aria-label="${esc(L("Once"))}"><span class="pat-emo-once" inert>1×</span></button>
    </span>`;
  const item = (id, cls = "") => {
    const b = `<button type="button" class="pat-emo-item ${cls} ${cur === id ? "on" : ""}" data-emotion="${id}" role="menuitemradio" aria-checked="${cur === id}">
      ${emotionBadge(id)} ${esc(emotionName(id || "clear"))}</button>`;
    return (modes && id) ? `<div class="pat-emo-line">${b}${modeButtons(id)}</div>` : b;   // not <clear>
  };
  const rows = rowsTop.map(id => {
    const members = (EMOTION_GROUPS[id] ?? []).filter(m => known.has(m));
    if ( members.length < 2 ) return item(id);
    const chosen = members.includes(cur) && (cur !== id) ? `<span class="pat-fx-deg">${esc(emotionName(cur))}</span>` : "";
    return `<div class="pat-fx-row">
      <button type="button" class="pat-emo-item ${members.includes(cur) ? "on" : ""}" data-emotion="${id}" role="menuitemradio" aria-checked="${cur === id}">
        ${emotionBadge(id)} ${esc(emotionName(id))}${chosen}<i class="fa-solid fa-caret-left pat-fx-more" inert></i></button>
      <div class="pat-fx-sub" role="menu">${members.map(m => item(m, "pat-fx-degree")).join("")}</div>
    </div>`;
  }).join("");
  const label = compact ? "" : ` ${esc(emotionName(cur || "clear"))}`;
  return `<div class="pat-emo-menu ${open ? "open" : ""} ${compact ? "compact" : ""} ${off ? "off" : ""}">
    <button type="button" class="pat-emo-toggle" aria-haspopup="menu" aria-expanded="${!!open}" ${compact ? `data-tooltip="${esc(emotionName(cur || "clear"))}"` : ""}>${emotionBadge(cur)}${label}${timer}
      <i class="fa-solid fa-caret-down pat-emo-caret" inert></i></button>
    <div class="pat-fx-list pat-emo-list" role="menu">${searchBoxHTML(search)}${top}${item("")}<div class="pat-fx-sep"></div>${rows}</div>
  </div>`;
}

/**
 * Place an open dropdown's floating list under (or over) its button, inside `box` ({ top, bottom } in screen px),
 * scrolling if it's still too long. Works inside windows that shift fixed boxes (it measures where 0,0 lands).
 * `anchor`: place it by another element instead of the button (the cameo picker's heading, PAT-95).
 */
export function placeEmotionList(menu, box, anchor = null) {
  const list = menu?.querySelector(".pat-emo-list");
  const btn = anchor ?? menu?.querySelector(".pat-emo-toggle");
  if ( !list || !btn ) return;
  list.style.left = "0px"; list.style.top = "0px";
  const origin = list.getBoundingClientRect();
  const r = btn.getBoundingClientRect();
  list.style.minWidth = `${Math.max(r.width, 150)}px`;
  list.style.maxHeight = "none";
  const width = Math.max(r.width, list.offsetWidth);
  const left = Math.max(4, Math.min(r.left, window.innerWidth - width - 4));
  list.style.left = `${left - origin.left}px`;
  const want = list.scrollHeight, margin = 6;
  const below = box.bottom - r.bottom - margin - 3, above = r.top - box.top - margin - 3;
  const up = (want > below) && (above > below);
  const room = Math.max(80, up ? above : below);
  list.style.maxHeight = `${room}px`;
  const h = Math.min(want, room);
  list.style.top = `${(up ? r.top - 3 - h : r.bottom + 3) - origin.top}px`;
}

/** Place a group row's submenu beside its row (to the left, or the right if no room), inside `box`. */
export function placeEmotionSub(row, box) {
  const sub = row?.querySelector(".pat-fx-sub");
  if ( !sub ) return;
  sub.style.left = "0px"; sub.style.top = "0px";
  const origin = sub.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  const leftSide = r.left - sub.offsetWidth;
  const x = leftSide >= 4 ? leftSide : r.right;
  sub.dataset.side = leftSide >= 4 ? "left" : "right";      // the duration buttons sit on the side next to the parent list (PAT-41b)
  sub.style.left = `${x - origin.left}px`;
  const top = Math.max(box.top + 6, Math.min(r.top - 4, box.bottom - 6 - sub.offsetHeight));
  sub.style.top = `${top - origin.top}px`;
}
