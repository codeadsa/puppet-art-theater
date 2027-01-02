// PAT-34h: the Add puppet window, opened from the + tile in a spot (shown while the mouse is over that spot). The
// puppet goes straight into that spot. Four ways in: an actor (a search over the world's actors and the actor
// compendiums: its portrait and name, as Add to stage from a sheet; a compendium actor is imported into the world when
// added), Foundry's file browser, an upload from this computer (into the world's
// pat-puppets folder), or a web address to an image (tried first, with a preview). Images only: face detection and
// the cut-out check need a still picture.

import { SPOT_QUEUE } from "./constants.js";
import { getState } from "./state.js";
import { addPuppet, movePuppet } from "./stage.js";
import { canUpload, probeMedia, uploadFile } from "./add-backdrop.js";

const loc = (key, data) => (data ? game.i18n.format(`PAT.${key}`, data) : game.i18n.localize(`PAT.${key}`));
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const FP = () => foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
const MAX_HITS = 8;

/** Where uploaded puppet pictures go: a folder in this world, apart from the backdrops. */
export const puppetFolder = () => `worlds/${game.world.id}/pat-puppets`;

/** An actor as a puppet source: its portrait and name (the same as Add to stage from its sheet, PAT-15c). */
const actorSource = actor => ({ img: actor.img, actorUuid: actor.uuid, label: actor.prototypeToken?.name || actor.name });

/** The compendium an actor in the world was imported from (its UUID there), or null. */
const importedFrom = a => a?._stats?.compendiumSource ?? a?.flags?.core?.sourceId ?? null;

/**
 * Actors whose name matches, at most 8, as { uuid, name, img, pack } (pack: the compendium's title, or null for one in
 * the world). World actors come first, then the actor compendiums' (PAT-34h); within each, names starting with the
 * text come before names containing it. A compendium actor already imported into the world is only listed once, as
 * the world's. Compendium indexes are already in memory, so this stays instant.
 */
export function findActors(query) {
  const q = String(query ?? "").trim().toLowerCase();
  if ( !q ) return [];
  const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const nq = norm(q);
  const world = (game.actors?.contents ?? []).map(a => ({ uuid: a.uuid, name: a.name, img: a.img, pack: null }));
  const inWorld = new Set((game.actors?.contents ?? []).map(importedFrom).filter(Boolean));
  const packs = (game.packs?.contents ?? []).filter(p => (p.documentName === "Actor") && (p.visible !== false));
  const comp = packs.flatMap(p => [...(p.index?.values?.() ?? [])].map(e => ({
    uuid: e.uuid ?? `Compendium.${p.collection}.Actor.${e._id}`, name: e.name, img: e.img || CONST.DEFAULT_TOKEN, pack: p.title
  }))).filter(x => !inWorld.has(x.uuid));
  return [...world, ...comp]
    .map(x => ({ x, n: norm(x.name) }))
    .filter(y => y.n.includes(nq))
    .sort((a, b) => (Number(!!a.x.pack) - Number(!!b.x.pack)) || (Number(!a.n.startsWith(nq)) - Number(!b.n.startsWith(nq))) || a.n.localeCompare(b.n))
    .slice(0, MAX_HITS)
    .map(y => y.x);
}

/** PAT-34h: the world folder compendium actors are imported into ("Puppet Art Theater"), made the first time it's needed. */
async function importFolder() {
  const name = loc("AddPuppet.ImportFolder");
  return game.folders.find(f => (f.type === "Actor") && (f.name === name) && !f.folder)
    ?? Folder.implementation.create({ name, type: "Actor" });
}

/**
 * PAT-34h: a compendium actor as a world actor: the one already imported from it, else imported now into the
 * "Puppet Art Theater" folder. Null if it can't be read or imported.
 */
export async function worldActorFor(uuid) {
  const existing = game.actors.find(a => importedFrom(a) === uuid);
  if ( existing ) return existing;
  const doc = await fromUuid(uuid).catch(() => null);
  if ( !doc ) return null;
  const folder = await importFolder();
  const data = game.actors.fromCompendium(doc);
  data.folder = folder?.id ?? null;
  return Actor.implementation.create(data).catch(err => { console.warn("puppet-art-theater | Import failed", err); return null; });
}

/** Add a puppet into a spot: added, then moved to the top of that spot's queue. An existing one stays where it is. */
export async function addPuppetToSpot(source, spot) {
  const s0 = getState();
  if ( (s0.spots[spot]?.length ?? 0) >= SPOT_QUEUE ) { ui.notifications.warn(loc("Notice.SpotFull", { n: spot + 1 })); return null; }
  const before = new Set(Object.keys(s0.puppets));
  const id = await addPuppet(source);
  if ( !id || before.has(id) ) return id;                 // the same picture or actor is already on stage (it flashes)
  await movePuppet(id, spot, getState().spots[spot]?.length ?? 0);
  return id;
}

/** Open the Add puppet window for a spot (0-based). Resolves the puppet's id, or null. */
export async function openAddPuppet(spot) {
  if ( !game.user.isGM ) return null;
  let chosen = null, gen = 0;
  const content = `<div class="pat-addbd pat-addpup">
    <label class="pat-addbd-label">${loc("AddPuppet.Actor")}
      <input type="text" class="pat-addpup-find" placeholder="${esc(loc("AddPuppet.ActorPlaceholder"))}" autocomplete="off" spellcheck="false"></label>
    <div class="pat-addpup-hits" role="listbox"></div>
    <div class="pat-addbd-buttons">
      <button type="button" class="pat-addbd-browse"><i class="fa-solid fa-folder-open" inert></i> ${loc("AddBackdrop.Browse")}</button>
      <button type="button" class="pat-addbd-upload" ${canUpload() ? "" : "disabled"} data-tooltip="${esc(canUpload() ? loc("AddBackdrop.UploadTip", { folder: puppetFolder() }) : loc("AddBackdrop.UploadNoPermission"))}"><i class="fa-solid fa-upload" inert></i> ${loc("AddBackdrop.Upload")}</button>
      <input type="file" class="pat-addbd-file" accept="image/*" hidden>
    </div>
    <input type="hidden" class="pat-addbd-src">
    <p class="pat-addbd-hint">${loc("AddPuppet.Hint")}</p>
    <div class="pat-addbd-preview pat-addpup-preview"></div>
    <p class="pat-addbd-msg" role="status"></p>
  </div>`;
  const ui_ = root => ({
    find: root.querySelector(".pat-addpup-find"), hits: root.querySelector(".pat-addpup-hits"), src: root.querySelector(".pat-addbd-src"),
    prev: root.querySelector(".pat-addbd-preview"), msg: root.querySelector(".pat-addbd-msg"),
    add: [...root.querySelectorAll("footer button, .form-footer button")].find(b => b.dataset.action === "add")
  });
  const ready = (root, source, text) => {
    const u = ui_(root);
    chosen = source;
    u.prev.innerHTML = `<img src="${esc(source.img)}" alt="">`;
    u.msg.className = "pat-addbd-msg";
    u.msg.textContent = text;
    if ( u.add ) u.add.disabled = false;
  };
  const reset = root => {
    const u = ui_(root);
    chosen = null; ++gen;
    u.prev.replaceChildren();
    u.msg.className = "pat-addbd-msg"; u.msg.textContent = "";
    if ( u.add ) u.add.disabled = true;
  };
  const checkAddress = async root => {
    const u = ui_(root);
    const src = u.src.value.trim();
    reset(root);
    if ( !src ) return;
    const my = gen;
    u.msg.textContent = loc("AddBackdrop.Checking");
    const res = await probeMedia(src, { video: false, kind: "puppet" });
    if ( my !== gen ) return;
    if ( !res.ok ) { u.msg.textContent = res.why; u.msg.classList.add("error"); return; }
    ready(root, { img: src }, res.warn || loc("AddBackdrop.Ready", { w: res.w, h: res.h }));
    if ( res.warn ) u.msg.classList.add("warn");
  };
  const showHits = root => {
    const u = ui_(root);
    const list = findActors(u.find.value);
    u.hits.innerHTML = list.map(a => `<button type="button" class="pat-addpup-hit ${a.pack ? "from-pack" : ""}" data-uuid="${esc(a.uuid)}" ${a.pack ? `data-pack="${esc(a.pack)}" data-tooltip="${esc(loc("AddPuppet.FromPackTip", { pack: a.pack, folder: loc("AddPuppet.ImportFolder") }))}"` : ""} role="option"><img src="${esc(a.img)}" alt=""> <span>${esc(a.name)}</span>${a.pack ? `<small class="pat-addpup-pack">${esc(loc("AddPuppet.FromPack", { pack: a.pack }))}</small>` : ""}</button>`).join("")
      || (u.find.value.trim() ? `<p class="pat-addpup-none">${loc("AddPuppet.NoActor")}</p>` : "");
  };
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: loc("AddPuppet.Title", { n: spot + 1 }), icon: "pat-icon-add" },
    classes: ["pat-addbd-window", "pat-addpup-window"],
    content,
    buttons: [{ action: "add", label: loc("AddPuppet.AddToSpot", { n: spot + 1 }), icon: "pat-icon-add", default: true }],
    render: (event, dialog) => {
      const root = dialog.element ?? event?.target?.element;
      if ( !root ) return;
      const u = ui_(root);
      if ( u.add ) u.add.disabled = true;                 // until something is chosen
      u.find.addEventListener("input", () => showHits(root));
      u.hits.addEventListener("click", event => {
        const b = event.target.closest(".pat-addpup-hit");
        if ( !b ) return;
        const actor = fromUuidSync(b.dataset.uuid);   // a compendium hit gives its index entry (name and picture)
        if ( !actor ) return;
        u.src.value = "";
        for ( const h of u.hits.querySelectorAll(".pat-addpup-hit") ) h.classList.toggle("chosen", h === b);
        reset(root);
        if ( b.dataset.pack ) ready(root, { img: actor.img || CONST.DEFAULT_TOKEN, compendium: b.dataset.uuid, name: actor.name },
          loc("AddPuppet.PackChosen", { name: actor.name, pack: b.dataset.pack, folder: loc("AddPuppet.ImportFolder") }));
        else ready(root, actorSource(actor), loc("AddPuppet.ActorChosen", { name: actor.name }));
      });
      let timer = null;
      const fromAddress = () => { for ( const h of u.hits.querySelectorAll(".chosen") ) h.classList.remove("chosen"); checkAddress(root); };
      u.src.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(fromAddress, 450); });
      u.src.addEventListener("change", () => { clearTimeout(timer); fromAddress(); });
      root.querySelector(".pat-addbd-browse").addEventListener("click", () => {
        new (FP())({ type: "image", current: u.src.value || "", callback: path => { u.src.value = path; fromAddress(); } }).render(true);
      });
      const fileInput = root.querySelector(".pat-addbd-file");
      root.querySelector(".pat-addbd-upload").addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        fileInput.value = "";
        if ( !file ) return;
        reset(root);
        u.msg.textContent = loc("AddBackdrop.Uploading", { name: file.name });
        let path = null;
        try { path = await uploadFile(file, puppetFolder()); } catch(err) { console.warn("puppet-art-theater | Upload failed", err); }
        if ( !path ) { u.msg.textContent = loc("AddBackdrop.UploadFailed"); u.msg.classList.add("error"); return; }
        u.src.value = path;
        fromAddress();
      });
      u.find.focus();
    },
    rejectClose: false
  });
  if ( (choice !== "add") || !chosen ) return null;
  if ( chosen.compendium ) {                               // PAT-34h: imported into the world only now, on Add
    if ( (getState().spots[spot]?.length ?? 0) >= SPOT_QUEUE ) { ui.notifications.warn(loc("Notice.SpotFull", { n: spot + 1 })); return null; }   // nothing imported for nothing
    const actor = await worldActorFor(chosen.compendium);
    if ( !actor ) { ui.notifications.warn(loc("AddPuppet.ImportFailed", { name: chosen.name })); return null; }
    chosen = actorSource(actor);
  }
  return addPuppetToSpot(chosen, spot);
}
