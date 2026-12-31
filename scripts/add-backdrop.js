// PAT-71l: the Add backdrop tile's window. Two ways in: Foundry's file browser, or a web address to an image or
// video file. The address is tried before it can be added: a preview, or a plain reason why not (it couldn't load,
// the site doesn't let other sites use its files, it's a web page, or it's a live stream, which needs the stream
// player). Very large images get a warning (some screens can't draw them) but can still be added.

import { addBackdrop } from "./stage.js";

const loc = (key, data) => (data ? game.i18n.format(`PAT.${key}`, data) : game.i18n.localize(`PAT.${key}`));
const esc = s => foundry.utils.escapeHTML(String(s ?? ""));
const BIG_PX = 4096;                    // bigger than this on a side: some screens can't draw it
const BIG_BYTES = 20 * 1024 * 1024;     // a file bigger than this is slow for players to download

const VIDEO_EXT = () => Object.keys(CONST.VIDEO_FILE_EXTENSIONS ?? { webm: 1, mp4: 1, m4v: 1, ogv: 1 });
const extOf = src => (String(src).split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
export const isVideoPath = src => VIDEO_EXT().includes(extOf(src));
const isStream = src => extOf(src) === "m3u8";
const isPage = src => ["html", "htm", "php", "asp", "aspx"].includes(extOf(src)) || (/^https?:\/\/[^/]+\/?$/i.test(src));
const isRemote = src => /^https?:\/\//i.test(src) && !src.startsWith(window.location.origin);

/**
 * Try a source as a backdrop. Resolves { ok, kind: "image" | "video", w, h, warn? } or { ok: false, why }.
 * Remote files are loaded the way the stage needs them (allowed for use by other sites); if that fails but a plain
 * load works, the site doesn't allow it.
 */
export async function probeBackdrop(src) { return probeMedia(src, { video: true }); }

/** Try a source (shared by the backdrop and puppet windows). `video`: whether video files are allowed. */
export async function probeMedia(src, { video: allowVideo = true, kind = "backdrop" } = {}) {
  src = String(src ?? "").trim();
  if ( !src ) return { ok: false, why: "" };
  if ( isStream(src) ) return { ok: false, why: loc(allowVideo ? "AddBackdrop.ErrStream" : "AddPuppet.ErrVideo") };
  if ( isPage(src) ) return { ok: false, why: loc("AddBackdrop.ErrPage") };
  const video = isVideoPath(src);
  if ( video && !allowVideo ) return { ok: false, why: loc("AddPuppet.ErrVideo") };
  const tryLoad = cors => new Promise(resolve => {
    const el = video ? document.createElement("video") : new Image();
    if ( cors ) el.crossOrigin = "anonymous";
    const done = ok => { clearTimeout(timer); resolve(ok ? { w: el.naturalWidth || el.videoWidth, h: el.naturalHeight || el.videoHeight } : null); };
    const timer = setTimeout(() => done(false), 12000);
    if ( video ) { el.muted = true; el.preload = "metadata"; el.onloadedmetadata = () => done(true); }
    else el.onload = () => done(true);
    el.onerror = () => done(false);
    el.src = src;
  });
  const got = await tryLoad(isRemote(src));
  if ( !got ) {
    if ( isRemote(src) && (await tryLoad(false)) ) return { ok: false, why: loc(kind === "puppet" ? "AddPuppet.ErrCors" : "AddBackdrop.ErrCors") };
    return { ok: false, why: loc("AddBackdrop.ErrLoad") };
  }
  const warns = [];
  if ( Math.max(got.w, got.h) > BIG_PX ) warns.push(loc("AddBackdrop.WarnPixels", { w: got.w, h: got.h, max: BIG_PX }));
  try {                                                 // the file size, where the server says (best effort)
    const r = await fetch(src, { method: "HEAD" });
    const n = Number(r.headers.get("content-length"));
    if ( n > BIG_BYTES ) warns.push(loc("AddBackdrop.WarnBytes", { mb: Math.round(n / 1048576) }));
  } catch {}
  return { ok: true, kind: video ? "video" : "image", w: got.w, h: got.h, warn: warns.join(" ") };
}

const FP = () => foundry.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
/** Where uploaded backdrops go: a folder in this world, so they travel with its backups and exports. */
export const uploadFolder = () => `worlds/${game.world.id}/pat-backdrops`;
export const canUpload = () => !!game.user?.can?.("FILES_UPLOAD");

/**
 * Upload a file from this computer into the world's backdrop folder (made the first time). A name already there
 * isn't overwritten: the new file gets a number (castle-2.webp). Resolves the uploaded file's path, or null.
 */
export async function uploadBackdropFile(file) { return uploadFile(file, uploadFolder()); }

/** Upload into a folder of this world (shared by the backdrop and puppet windows). */
export async function uploadFile(file, folder) {
  if ( !file || !canUpload() ) return null;
  try { await FP().createDirectory("data", folder, {}); } catch {}            // already there
  let existing = [];
  try { existing = ((await FP().browse("data", folder)).files ?? []).map(f => decodeURIComponent(f.split("/").pop()).toLowerCase()); } catch {}
  const dot = file.name.lastIndexOf(".");
  const base = (dot > 0 ? file.name.slice(0, dot) : file.name).replace(/[^\w\- ]+/g, "").trim() || "backdrop";
  const ext = dot > 0 ? file.name.slice(dot) : "";
  let name = `${base}${ext}`;
  for ( let n = 2; existing.includes(name.toLowerCase()); n++ ) name = `${base}-${n}${ext}`;
  const named = (name === file.name) ? file : new File([file], name, { type: file.type });
  const res = await FP().upload("data", folder, named, {}, { notify: false });
  return res?.path ?? (res?.status === "success" ? `${folder}/${name}` : null);
}

/** Open the Add backdrop window (GM only). Resolves the new backdrop's id, or null. */
export async function openAddBackdrop() {
  if ( !game.user.isGM ) return null;
  let last = null, gen = 0;
  const content = `<div class="pat-addbd">
    <div class="pat-addbd-buttons">
      <button type="button" class="pat-addbd-browse"><i class="fa-solid fa-folder-open" inert></i> ${loc("AddBackdrop.Browse")}</button>
      <button type="button" class="pat-addbd-upload" ${canUpload() ? "" : "disabled"} data-tooltip="${esc(canUpload() ? loc("AddBackdrop.UploadTip", { folder: uploadFolder() }) : loc("AddBackdrop.UploadNoPermission"))}"><i class="fa-solid fa-upload" inert></i> ${loc("AddBackdrop.Upload")}</button>
      <input type="file" class="pat-addbd-file" accept="image/*,video/*" hidden>
    </div>
    <input type="hidden" name="src" class="pat-addbd-src">
    <p class="pat-addbd-hint">${loc("AddBackdrop.Hint")}</p>
    <div class="pat-addbd-preview"></div>
    <p class="pat-addbd-msg" role="status"></p>
  </div>`;
  const check = async root => {
    const input = root.querySelector(".pat-addbd-src");
    const prev = root.querySelector(".pat-addbd-preview"), msg = root.querySelector(".pat-addbd-msg");
    const buttons = [...root.querySelectorAll('footer button, .form-footer button')].filter(b => ["show", "row"].includes(b.dataset.action));
    const src = input.value.trim();
    const my = ++gen;
    last = null;
    buttons.forEach(b => { b.disabled = true; });
    prev.replaceChildren();
    msg.className = "pat-addbd-msg";
    msg.textContent = src ? loc("AddBackdrop.Checking") : "";
    if ( !src ) return;
    const res = await probeBackdrop(src);
    if ( my !== gen ) return;
    if ( !res.ok ) { msg.textContent = res.why; msg.classList.add("error"); return; }
    last = src;
    prev.innerHTML = res.kind === "video" ? `<video src="${esc(src)}" muted autoplay loop playsinline></video>` : `<img src="${esc(src)}" alt="">`;
    msg.textContent = res.warn || loc("AddBackdrop.Ready", { w: res.w, h: res.h });
    if ( res.warn ) msg.classList.add("warn");
    buttons.forEach(b => { b.disabled = false; });
  };
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: loc("AddBackdrop.Title"), icon: "fa-solid fa-panorama" },
    classes: ["pat-addbd-window"],
    content,
    buttons: [
      { action: "show", label: loc("Backdrop.ShowNow"), icon: "fa-solid fa-eye", default: true },
      { action: "row", label: loc("Backdrop.AddToRow"), icon: "fa-solid fa-plus" }
    ],
    render: (event, dialog) => {
      const root = dialog.element ?? event?.target?.element;
      if ( !root ) return;
      const input = root.querySelector(".pat-addbd-src");
      let timer = null;
      input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => check(root), 450); });
      input.addEventListener("change", () => { clearTimeout(timer); check(root); });
      root.querySelector(".pat-addbd-browse").addEventListener("click", () => {
        new (FP())({ type: "imagevideo", current: input.value || "", callback: path => { input.value = path; check(root); } }).render(true);
      });
      // Upload from this computer: the system file chooser, then into the world's backdrop folder.
      const fileInput = root.querySelector(".pat-addbd-file");
      root.querySelector(".pat-addbd-upload").addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", async () => {
        const file = fileInput.files?.[0];
        fileInput.value = "";
        if ( !file ) return;
        const msg = root.querySelector(".pat-addbd-msg");
        msg.className = "pat-addbd-msg";
        msg.textContent = loc("AddBackdrop.Uploading", { name: file.name });
        let path = null;
        try { path = await uploadBackdropFile(file); } catch(err) { console.warn("puppet-art-theater | Upload failed", err); }
        if ( !path ) { msg.textContent = loc("AddBackdrop.UploadFailed"); msg.classList.add("error"); return; }
        input.value = path;
        check(root);
      });
      check(root);                                       // buttons start greyed out until something is chosen
    },
    rejectClose: false
  });
  if ( ((choice !== "show") && (choice !== "row")) || !last ) return null;
  return addBackdrop(last, { show: choice === "show" });
}

