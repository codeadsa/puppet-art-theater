// The Stage Manager (docs/stages.md STG-13 to 15): every saved stage, in the running order with its sub-stages, with
// sortable dates, search, drag / ↑ ↓ to rearrange (only while sorted by # with no search), and the row actions.
// Also the small dialogs Backstage's title bar shares: rename, copy, delete.
import { MOD } from "./constants.js";
import { STAGE_HOOK, getState } from "./state.js";
import {
  checkName, copyPuppetsFrom, copyStage, currentStage, deleteStages, dropStage, hasRehearsal, listStages, liveStage, newStage,
  promoteStage, renameStage, replaceStage, stageById, switchTo, variantName
} from "./stages.js";

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const loc = (k, data) => (data ? game.i18n.format(`PAT.${k}`, data) : game.i18n.localize(`PAT.${k}`));
const esc = s => foundry.utils.escapeHTML?.(String(s ?? "")) ?? String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const when = t => (t ? new Date(t).toLocaleString(game.i18n.lang, { dateStyle: "short", timeStyle: "short" }) : "—");

/* -------------------------------------------- */
/*  Dialogs                                     */
/* -------------------------------------------- */

/** Rename a stage (STG-14). */
export async function promptRename(id) {
  const st = stageById(id);
  if ( !st ) return;
  const name = await DialogV2.prompt({
    window: { title: loc("Stages.RenameTitle") }, rejectClose: false,
    content: `<label class="pat-dlg">${loc("Stages.RenamePrompt")}<input type="text" name="name" maxlength="50" value="${esc(st.name)}" autofocus></label>`,
    ok: { label: loc("Stages.ActRename"), callback: (event, button) => button.form.elements.name.value }
  });
  if ( name != null ) await renameStage(id, name);
}

/** Copy (STG-11): a name (suggested "<stage> – copy (1)") and sub-stage or new stage. `fromId`: a row's plain copy. */
export async function promptCopy({ fromId = null } = {}) {
  const src = fromId ? stageById(fromId) : currentStage();
  if ( !src ) return;
  const base = src.parent ? (stageById(src.parent)?.name ?? src.name) : src.name;
  const result = await DialogV2.prompt({
    window: { title: loc("Stages.CopyTitle") }, rejectClose: false,
    content: `<label class="pat-dlg">${loc("Stages.CopyName")}<input type="text" name="name" maxlength="50" value="${esc(variantName(src.name, loc("Stages.CopyWord")))}" autofocus></label>
      <label class="pat-dlg-row"><input type="radio" name="kind" value="sub" checked> ${loc("Stages.CopyAsSub", { name: esc(base) })}</label>
      <label class="pat-dlg-row"><input type="radio" name="kind" value="new"> ${loc("Stages.CopyAsNew")}</label>`,
    ok: { label: loc("Stages.ActCopy"), callback: (event, button) => ({ name: button.form.elements.name.value, asSub: button.form.elements.kind.value === "sub" }) }
  });
  if ( result ) await copyStage(result.name, { asSub: result.asSub, fromId });
}

/** Delete (STG-15): asks first; a mother offers Delete all or Delete only it. */
export async function confirmDelete(ids) {
  const list = listStages();
  const stages = ids.map(id => list.find(x => x.id === id)).filter(Boolean);
  if ( !stages.length ) return;
  const kids = list.filter(x => stages.some(m => x.parent === m.id) && !ids.includes(x.id));
  const withRehearsal = stages.filter(x => x.rehearsal || ((x.id === getState().stageId) && hasRehearsal()));
  const names = stages.map(x => esc(x.name)).join(", ");
  const extra = withRehearsal.length ? `<p>${loc("Stages.DeleteRehearsal", { names: withRehearsal.map(x => esc(x.name)).join(", ") })}</p>` : "";
  if ( kids.length ) {
    const choice = await DialogV2.wait({
      window: { title: loc("Stages.DeleteTitle") }, rejectClose: false,
      content: `<p>${loc("Stages.DeleteMotherAsk", { names, subs: kids.map(x => esc(x.name)).join(", ") })}</p>${extra}`,
      buttons: [
        { action: "all", label: loc("Stages.DeleteAll") },
        { action: "only", label: loc("Stages.DeleteOnly", { names }) },
        { action: "cancel", label: loc("Stages.Cancel"), default: true }
      ]
    });
    if ( (choice === "all") || (choice === "only") ) await deleteStages(ids, { mode: choice });
    return;
  }
  const ok = await DialogV2.confirm({ window: { title: loc("Stages.DeleteTitle") }, rejectClose: false, content: `<p>${loc("Stages.DeleteAsk", { names })}</p>${extra}` });
  if ( ok ) await deleteStages(ids);
}

/* -------------------------------------------- */
/*  The window                                  */
/* -------------------------------------------- */

export class StageManager extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: `${MOD}-stage-manager`,
    classes: ["pat-backstage", "pat-stagemgr"],
    tag: "div",
    window: { title: "PAT.Stages.ManagerTitle", icon: "fa-solid fa-list", resizable: true },
    position: { width: 760, height: 520 }
  };

  sortKey = "number";
  sortDir = 1;
  search = "";
  collapsed = new Set();
  selected = new Set();

  async _renderHTML() {
    const root = document.createElement("div");
    root.className = "pat-sm";
    root.innerHTML = this.#html();
    return root;
  }

  _replaceHTML(result, content) {
    const focused = document.activeElement?.name === "search";
    content.replaceChildren(result);
    if ( focused ) { const i = content.querySelector("input[name=search]"); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    const el = this.element.querySelector(".window-content") ?? this.element;
    el.addEventListener("click", event => this.#onClick(event));
    el.addEventListener("input", event => { if ( event.target.name === "search" ) { this.search = event.target.value; this.render(); } });
    el.addEventListener("change", event => {
      const box = event.target.closest("input[data-select]");
      if ( box ) { if ( box.checked ) this.selected.add(box.dataset.select); else this.selected.delete(box.dataset.select); this.render(); }
    });
    // Drag to rearrange (only while sorted by # ascending with no search: STG-13a).
    el.addEventListener("dragstart", event => {
      const row = event.target.closest?.("tr[data-id]");
      if ( !row || !this.#canDrag ) return;
      event.dataTransfer.setData("text/plain", row.dataset.id);
      this._dragId = row.dataset.id;
    });
    el.addEventListener("dragover", event => { if ( this._dragId && event.target.closest?.("tr[data-id]") ) event.preventDefault(); });
    el.addEventListener("drop", event => {
      const row = event.target.closest?.("tr[data-id]");
      if ( !row || !this._dragId ) return;
      event.preventDefault();
      const r = row.getBoundingClientRect();
      const before = event.clientY < (r.top + (r.height / 2));
      dropStage(this._dragId, row.dataset.id, before);
      this._dragId = null;
    });
    el.addEventListener("dragend", () => { this._dragId = null; });
  }

  get #canDrag() { return (this.sortKey === "number") && (this.sortDir === 1) && !this.search.trim(); }

  #rows() {
    const all = listStages();
    const s = getState();
    const liveId = liveStage()?.id ?? null;
    const mother = new Map(all.map(x => [x.id, x]));
    const q = this.search.trim().toLowerCase();
    const flat = q || (this.sortKey !== "number") || (this.sortDir === -1);
    let rows = all.map(x => ({
      ...x,
      rehearsal: (x.id === s.stageId) ? hasRehearsal(s) : !!x.rehearsal,
      live: x.id === liveId, current: x.id === s.stageId,
      kids: all.filter(c => c.parent === x.id).length, motherName: x.parent ? (mother.get(x.parent)?.name ?? "") : ""
    }));
    if ( q ) rows = rows.filter(x => x.name.toLowerCase().includes(q));
    if ( flat ) {
      const key = { name: x => x.name.toLowerCase(), created: x => x.created ?? 0, played: x => x.played ?? 0, updated: x => x.updated ?? 0,
        number: x => all.findIndex(y => y.id === x.id) }[this.sortKey];
      rows.sort((a, b) => { const A = key(a), B = key(b); return ((A < B) ? -1 : (A > B) ? 1 : 0) * this.sortDir; });
    } else {
      rows = rows.filter(x => !x.depth || !this.collapsed.has(x.parent));
    }
    return { rows, flat };
  }

  #html() {
    const { rows, flat } = this.#rows();
    const drag = this.#canDrag;
    const head = (key, label) => `<th data-sort="${key}" class="${this.sortKey === key ? "sorted" : ""}">${label}${this.sortKey === key ? (this.sortDir === 1 ? " ▲" : " ▼") : ""}</th>`;
    const icon = (act, fa, tip, extra = "") => `<button type="button" class="pat-sm-act" data-act="${act}" data-tooltip="${esc(tip)}" aria-label="${esc(tip)}" ${extra}><i class="fa-solid ${fa}" inert></i></button>`;
    const body = rows.map(x => {
      const arrow = (!flat && !x.depth && x.kids) ? `<a class="pat-sm-collapse" data-collapse="${x.id}">${this.collapsed.has(x.id) ? "▸" : "▾"}</a>` : "";
      const from = (flat && x.depth) ? ` <span class="pat-sm-from">${esc(loc("Stages.From", { name: x.motherName }))}</span>` : "";
      const name = `${arrow}<span class="pat-sm-name ${x.current ? "current" : ""}">${esc(x.name)}${x.rehearsal ? `<span class="pat-sm-star" data-tooltip="${esc(loc("Stages.RehearsalTip"))}">*</span>` : ""}</span>${from}`;
      const replace = x.live ? "" : icon("replace", "fa-file-import", loc("Stages.ActReplace"));
      const promote = x.depth ? icon("promote", "fa-arrow-up-right-from-square", loc("Stages.ActPromote")) : "";
      return `<tr data-id="${x.id}" class="${x.depth ? "sub" : ""} ${x.current ? "current" : ""}" ${drag ? "draggable=\"true\"" : ""}>
        <td class="pat-sm-gripcell">${drag ? `<i class="fa-solid fa-grip-vertical pat-sm-grip" inert></i>` : ""}</td>
        <td><input type="checkbox" data-select="${x.id}" ${this.selected.has(x.id) ? "checked" : ""}></td>
        <td class="pat-sm-num">${x.number}</td>
        <td class="pat-sm-namecell" style="padding-left:${x.depth ? 26 : 6}px">${name}</td>
        <td>${when(x.created)}</td><td>${when(x.played)}</td><td>${when(x.updated)}</td>
        <td class="pat-sm-live">${x.live ? `<span class="pat-sm-livemark" data-tooltip="${esc(loc("Stages.LiveMark"))}"><span class="pat-sm-dot"></span>${loc("Stages.LiveLabel")}</span>` : ""}</td>
        <td class="pat-sm-acts"><div class="pat-sm-actrow">${icon("live", "fa-play", loc("Stages.ActGoLive"))}${icon("load", "fa-download", loc("Stages.ActLoad"))}${replace}${icon("rename", "fa-pen", loc("Stages.ActRename"))}${icon("copy", "fa-clone", loc("Stages.ActCopy"))}${icon("copyIn", "fa-user-plus", loc("Stages.ActCopyIn"), x.current ? "disabled" : "")}${promote}${icon("delete", "fa-trash", loc("Stages.ActDelete"))}</div></td>
      </tr>`;
    }).join("");
    return `<div class="pat-sm-bar">
        <button type="button" data-act="new"><i class="fa-solid fa-plus" inert></i> ${loc("Stages.NewStage")}</button>
        <button type="button" data-act="deleteSelected" ${this.selected.size ? "" : "disabled"}><i class="fa-solid fa-trash" inert></i> ${loc("Stages.DeleteSelected")}</button>
        <input type="search" name="search" placeholder="${esc(loc("Stages.Search"))}" value="${esc(this.search)}">
      </div>
      ${drag ? "" : `<p class="pat-hint pat-sm-hint">${loc("Stages.SortHint")}</p>`}
      <table class="pat-sm-table"><thead><tr><th></th><th></th>${head("number", "#")}${head("name", loc("Stages.ColName"))}${head("created", loc("Stages.ColCreated"))}${head("played", loc("Stages.ColPlayed"))}${head("updated", loc("Stages.ColUpdated"))}<th></th><th></th></tr></thead>
        <tbody>${body || `<tr><td colspan="9" class="pat-hint">${loc("Stages.NoStages")}</td></tr>`}</tbody></table>`;
  }

  async #onClick(event) {
    const th = event.target.closest("th[data-sort]");
    if ( th ) {
      const key = th.dataset.sort;
      this.sortDir = (this.sortKey === key) ? -this.sortDir : 1;
      this.sortKey = key;
      return this.render();
    }
    const col = event.target.closest("[data-collapse]");
    if ( col ) { const id = col.dataset.collapse; if ( this.collapsed.has(id) ) this.collapsed.delete(id); else this.collapsed.add(id); return this.render(); }
    const btn = event.target.closest("[data-act]");
    if ( !btn ) return;
    const id = btn.closest("tr[data-id]")?.dataset.id;
    switch ( btn.dataset.act ) {
      case "new": return newStage();
      case "deleteSelected": { const ids = [...this.selected]; this.selected.clear(); return confirmDelete(ids); }
      case "live": return switchTo(id, { live: true });
      case "load": return switchTo(id, { live: false });
      case "replace": return replaceStage(id);
      case "rename": return promptRename(id);
      case "copy": return promptCopy({ fromId: id });
      case "copyIn": return copyPuppetsFrom(id);                             // STG-27
      case "promote": return promoteStage(id);
      case "delete": return confirmDelete([id]);
    }
  }
}

export function openStageManager() {
  if ( !game.user.isGM ) return;
  const existing = foundry.applications.instances.get(`${MOD}-stage-manager`);
  if ( existing ) return existing.render({ force: true });
  return new StageManager().render({ force: true });
}

/** Redraw the Stage Manager (and Backstage's title) when stages or the stage change. */
export function registerStageManagerHooks() {
  const redraw = () => {
    const sm = foundry.applications.instances.get(`${MOD}-stage-manager`);
    if ( sm?.rendered ) sm.render();
    const bs = foundry.applications.instances.get(`${MOD}-backstage`);
    if ( bs?.rendered ) bs.render();
  };
  let t = null;
  const soon = () => { clearTimeout(t); t = setTimeout(redraw, 60); };
  for ( const h of ["createJournalEntryPage", "updateJournalEntryPage", "deleteJournalEntryPage"] ) Hooks.on(h, page => { if ( page.getFlag?.(MOD, "stage") || page.parent?.getFlag?.(MOD, "stagesJournal") ) soon(); });
  Hooks.on(STAGE_HOOK, () => { const sm = foundry.applications.instances.get(`${MOD}-stage-manager`); if ( sm?.rendered ) soon(); });
}

export { checkName };
