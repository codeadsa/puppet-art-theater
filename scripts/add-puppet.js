// PAT-34h: the Add puppet window, opened from the + tile in a spot (shown while the mouse is over that spot). The
// puppet goes straight into that spot. Four ways in: an actor (a search over the world's actors: its portrait and
// name, as Add to stage from a sheet), Foundry's file browser, an upload from this computer (into the world's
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

/** Actors whose name matches, best first (names starting with it, then containing it), at most 8. */
export function findActors(query) {
  const q = String(query ?? "").trim().toLowerCase();
  if ( !q ) return [];
  const norm = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const nq = norm(q);
  return (game.actors?.contents ?? [])
    .map(a => ({ a, n: norm(a.name) }))
    .filter(x => x.n.includes(nq))
    .sort((x, y) => (Number(!x.n.startsWith(nq)) - Number(!y.n.startsWith(nq))) || x.n.localeCompare(y.n))
    .slice(0, MAX_HITS)
    .map(x => x.a);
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
    u.hits.innerHTML = list.map(a => `<button type="button" class="pat-addpup-hit" data-uuid="${esc(a.uuid)}" role="option"><img src="${esc(a.img)}" alt=""> <span>${esc(a.name)}</span></button>`).join("")
      || (u.find.value.trim() ? `<p class="pat-addpup-none">${loc("AddPuppet.NoActor")}</p>` : "");
  };
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: loc("AddPuppet.Title", { n: spot + 1 }), icon: "fa-solid fa-user-plus" },
    classes: ["pat-addbd-window", "pat-addpup-window"],
    content,
    buttons: [{ action: "add", label: loc("AddPuppet.AddToSpot", { n: spot + 1 }), icon: "fa-solid fa-user-plus", default: true }],
    render: (event, dialog) => {
      const root = dialog.element ?? event?.target?.element;
      if ( !root ) return;
      const u = ui_(root);
      if ( u.add ) u.add.disabled = true;                 // until something is chosen
      u.find.addEventListener("input", () => showHits(root));
      u.hits.addEventListener("click", event => {
        const b = event.target.closest(".pat-addpup-hit");
        if ( !b ) return;
        const actor = fromUuidSync(b.dataset.uuid);
        if ( !actor ) return;
        u.src.value = "";
        for ( const h of u.hits.querySelectorAll(".pat-addpup-hit") ) h.classList.toggle("chosen", h === b);
        reset(root);
        ready(root, actorSource(actor), loc("AddPuppet.ActorChosen", { name: actor.name }));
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
  return addPuppetToSpot(chosen, spot);
}
