// Type-ahead search in the Emotion lists (PAT-44d: Backstage, the emoji button on the stage, Show emotion / cameos,
// the players' acting menu) and Backstage's Effects list (PAT-67b). Each list has a search box at its top, focused when
// the list opens. From 3 letters the list filters live: every match shows as its own row at the top (with its pin /
// stopwatch / 1× buttons, or an effect's degrees), and the group rows that hold a match stay below, so hovering them
// opens their whole submenu ("anger" → Anger, and the Anger row with Annoyed · Mad · Anger · Rage). Names and each
// item's other names (PAT-44e: the language file's EmotionAka / FxAka lists) are matched, so "peeved" finds Annoyed.
// ↑ / ↓ move through the matches, Enter does what a click on the name does, Esc clears the text before anything closes.
import { emotionName } from "./emotions.js";
import { onEscape } from "./escape-first.js";

export const SEARCH_MIN = 3;                 // letters before the list filters
const store = new Map();                     // search text per list kind, kept while the list redraws
let focusKind = null;                        // the list whose search box has the focus (so a redraw can give it back)

const loc = (k, data) => (data ? game.i18n.format(`PAT.${k}`, data) : game.i18n.localize(`PAT.${k}`));
const esc = s => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const norm = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

/** An item's other names from the language file ("" or a missing key = none). */
export function akaOf(key) {
  const full = `PAT.${key}`;
  const s = game.i18n.localize(full);
  return (!s || (s === full)) ? [] : s.split(",").map(w => w.trim()).filter(Boolean);
}

/**
 * How well `q` matches a name and its other names (lower rank = better), or null:
 * 0 the name · 1 the name's start · 2 a word's start in the name · 3 another name · 4 another name's start (or a word's) ·
 * 5 inside the name · 6 inside another name. `aka` is the other name that matched (shown as "≈ peeved").
 */
export function matchRank(q, name, akas = []) {
  q = norm(q);
  if ( q.length < SEARCH_MIN ) return null;
  const n = norm(name);
  const words = s => s.split(/[\s\-()]+/).filter(Boolean);
  if ( n === q ) return { rank: 0 };
  if ( n.startsWith(q) ) return { rank: 1 };
  if ( words(n).some(w => w.startsWith(q)) ) return { rank: 2 };
  const A = akas.map(a => [a, norm(a)]);
  for ( const [a, na] of A ) if ( na === q ) return { rank: 3, aka: a };
  for ( const [a, na] of A ) if ( na.startsWith(q) || words(na).some(w => w.startsWith(q)) ) return { rank: 4, aka: a };
  if ( n.includes(q) ) return { rank: 5 };
  for ( const [a, na] of A ) if ( na.includes(q) ) return { rank: 6, aka: a };
  return null;
}

/** The search box at the top of a list. `kind` names the list (its text is kept while the list redraws). */
export function searchBoxHTML(kind) {
  return `<div class="pat-search"><i class="fa-solid fa-magnifying-glass" inert></i><input type="text" class="pat-menu-search" data-search="${esc(kind)}"
    value="${esc(store.get(kind) ?? "")}" placeholder="${esc(loc("Search.Placeholder"))}" aria-label="${esc(loc("Search.Placeholder"))}" autocomplete="off" spellcheck="false"></div>`;
}

const listOf = input => input?.closest(".pat-fx-list");
const changed = list => list?.dispatchEvent(new CustomEvent("pat-search", { bubbles: true }));

/** Filter the list this search box sits in (fewer than 3 letters: the whole list, as it was). */
export function applySearch(input) {
  const list = listOf(input);
  if ( !list ) return;
  store.set(input.dataset.search, input.value);
  list.querySelector(":scope > .pat-search-results")?.remove();
  const kids = [...list.children].filter(c => !c.classList.contains("pat-search"));
  for ( const c of kids ) c.classList.remove("pat-search-hide", "pat-search-group");
  const q = norm(input.value);
  const on = q.length >= SEARCH_MIN;
  list.classList.toggle("pat-searching", on);
  if ( !on ) { changed(list); return; }

  const results = [], groups = new Set();
  if ( list.classList.contains("pat-emo-list") ) {
    const seen = new Set();
    for ( const b of list.querySelectorAll(".pat-emo-item") ) {
      const id = b.dataset.emotion ?? "";
      const inSub = !!b.closest(".pat-fx-sub");
      if ( !inSub && b.parentElement?.classList.contains("pat-fx-row") ) continue;   // a group's own row: its emotion is also in its submenu
      if ( seen.has(id) ) continue;
      if ( getComputedStyle(b).display === "none" ) continue;          // left out of this list (a cameo's has no No emotion)
      seen.add(id);
      const name = emotionName(id || "clear");
      const m = matchRank(q, name, akaOf(`EmotionAka.${id || "clear"}`));
      if ( !m ) continue;
      results.push({ unit: b.closest(".pat-emo-line") ?? b, name, ...m });
      if ( inSub ) groups.add(b.closest(".pat-fx-row"));
    }
  } else {
    for ( const row of list.querySelectorAll(":scope > .pat-fx-row:not(.pat-fx-pinrow)") ) {   // Filters' "On now" copies aren't searched twice
      const el = row.querySelector("[data-fx], [data-action-fx], [data-amb]");
      const key = el?.dataset.fx ?? el?.dataset.actionFx ?? el?.dataset.amb;
      if ( !key ) continue;
      const name = el.dataset.name ?? loc(`Fx.${key}`);              // Ambience rows carry their sound's name (PAT-90)
      const m = matchRank(q, name, el.dataset.amb ? [] : akaOf(`FxAka.${key}`));
      if ( m ) results.push({ unit: row, name, ...m });
    }
  }
  results.sort((a, b) => (a.rank - b.rank) || a.name.localeCompare(b.name, game.i18n.lang));
  for ( const c of kids ) c.classList.add(groups.has(c) ? "pat-search-group" : "pat-search-hide");

  const box = document.createElement("div");
  box.className = "pat-search-results";
  for ( const r of results ) {
    const c = r.unit.cloneNode(true);
    c.classList.remove("pat-search-hide", "pat-search-group");        // the original row is hidden while searching; its copy isn't
    c.classList.add("pat-search-hit");
    const nameBtn = c.matches(".pat-emo-item, .pat-fx-item, .pat-fx-action") ? c : c.querySelector(".pat-emo-item, .pat-fx-item, .pat-fx-action");
    nameBtn?.classList.remove("pat-fx-degree");                      // a submenu member shown as a row of its own
    if ( r.aka && nameBtn ) {
      const tag = document.createElement("span");
      tag.className = "pat-search-aka";
      tag.textContent = loc("Search.Aka", { word: r.aka });
      (nameBtn.querySelector(".pat-fx-more") ? nameBtn.querySelector(".pat-fx-more").before(tag) : nameBtn.append(tag));
    }
    box.append(c);
  }
  if ( !results.length ) box.innerHTML = `<div class="pat-search-none">${esc(loc("Search.None"))}</div>`;
  else if ( groups.size ) box.insertAdjacentHTML("beforeend", `<div class="pat-fx-sep pat-search-sep">${esc(loc("Search.InMenu"))}</div>`);
  list.querySelector(":scope > .pat-search").after(box);
  changed(list);
}

/** The list opened: an empty search box with the focus, ready for typing. */
export function openSearch(container) {
  const input = container?.querySelector(".pat-menu-search");
  if ( !input ) return;
  input.value = "";
  applySearch(input);
  focusKind = input.dataset.search;
  input.focus({ preventScroll: true });
}

/** The list closed: forget the text and give the focus back (typing mustn't go into a hidden box). */
export function closeSearch(container) {
  const input = container?.querySelector(".pat-menu-search");
  if ( !input ) return;
  store.delete(input.dataset.search);
  if ( input.value ) { input.value = ""; applySearch(input); }
  if ( document.activeElement === input ) input.blur();
  if ( focusKind === input.dataset.search ) focusKind = null;
}

/** The search box is in use (focused or holding text): the list shouldn't close just because the mouse left it. */
export function searchInUse(container) {
  const input = container?.querySelector(".pat-menu-search");
  return !!input && ((document.activeElement === input) || !!input.value);
}

/** ↑ / ↓ through the matches; Enter does what a click on the name does (the first match if none is picked). */
function onKey(event) {
  const input = event.target;
  const list = listOf(input);
  if ( !list ) return;
  if ( !["ArrowDown", "ArrowUp", "Enter"].includes(event.key) ) return;
  const hits = [...list.querySelectorAll(".pat-search-results .pat-search-hit")].map(h => (h.matches(".pat-emo-item, .pat-fx-item, .pat-fx-action") ? h : h.querySelector(".pat-emo-item, .pat-fx-item, .pat-fx-action"))).filter(Boolean)
    .filter(b => b.offsetParent);                                    // a cameo's list leaves out No emotion
  if ( !hits.length ) return;
  event.preventDefault();
  event.stopPropagation();
  let i = hits.findIndex(b => b.classList.contains("pat-search-active"));
  if ( event.key === "Enter" ) { (hits[i] ?? hits[0]).click(); return; }
  hits[i]?.classList.remove("pat-search-active");
  i = (event.key === "ArrowDown") ? Math.min(hits.length - 1, i + 1) : Math.max(0, i - 1);
  hits[i].classList.add("pat-search-active");
  hits[i].scrollIntoView({ block: "nearest" });
}

let wired = false;
export function registerMenuSearch() {
  if ( wired ) return;
  wired = true;
  // Esc clears the search text first; with no text it goes on (the list closes as before).
  onEscape(() => {
    const input = document.activeElement;
    if ( !input?.matches?.(".pat-menu-search") || !input.value ) return false;
    input.value = "";
    applySearch(input);
    return true;
  });
  document.addEventListener("input", event => { if ( event.target.matches?.(".pat-menu-search") ) applySearch(event.target); }, true);
  document.addEventListener("keydown", event => { if ( event.target.matches?.(".pat-menu-search") ) onKey(event); }, true);
  document.addEventListener("focusin", event => { if ( event.target.matches?.(".pat-menu-search") ) focusKind = event.target.dataset.search; });
  document.addEventListener("focusout", event => {
    const input = event.target;
    if ( !input.matches?.(".pat-menu-search") ) return;
    setTimeout(() => {
      if ( !input.isConnected ) return;                              // the list redrew: the new box takes the focus back
      if ( !document.activeElement?.matches?.(".pat-menu-search") ) focusKind = null;
    }, 0);
  });
  // A list redraws (the stage changed while typing): filter the new list the same way and give its box the focus back.
  new MutationObserver(records => {
    for ( const r of records ) for ( const n of r.addedNodes ) {
      if ( n.nodeType !== 1 ) continue;
      const inputs = n.matches?.(".pat-menu-search") ? [n] : (n.querySelectorAll?.(".pat-menu-search") ?? []);
      for ( const input of inputs ) {
        if ( norm(input.value).length >= SEARCH_MIN ) applySearch(input);
        if ( (focusKind === input.dataset.search) && (document.activeElement !== input) && input.offsetParent ) {
          input.focus({ preventScroll: true });
          input.setSelectionRange(input.value.length, input.value.length);
        }
      }
    }
  }).observe(document.body, { childList: true, subtree: true });
}
