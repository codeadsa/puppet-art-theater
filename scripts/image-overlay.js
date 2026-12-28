// Image hover toolbar (PAT-10 to 17), moved here from kroy-tools (GM only).
//
// Hover an image inside journal pages or actor/item description text (view mode only;
// the same scope as the Share Media module) and a small toolbar appears at the image's
// top centre: Add to backdrop · Copy art path · Add to stage. Works in detached windows.
//
// The button registry is public, so other modules can add icons (PAT-16), after "init":
//   game.modules.get("puppet-art-theater").api.imageOverlay.register({
//     id: "my-button", icon: "fa-solid fa-eye", tooltip: "Do a thing",
//     order: 120,                        // lower = further left; Copy art path is 100
//     enabled: () => true,               // optional; false shows it greyed out
//     onClick: (src, media, event, button) => { ... }
//   });
import { addToBackdrop, addToStage, backdropReady, copyArtPath } from "./actions.js";

const CFG = {
  contexts: [".journal-entry-page:not(form)", ".editor-content:not(.ProseMirror)"],
  minSize: 24,          // images smaller than this (both sides) get no toolbar
  narrow: 120,          // narrower than this: drop below Share Media's top-left drawer
  showDelay: 120,
  hideDelay: 150
};

const buttons = [];

/** A copy of the registered buttons, in order. */
export const buttonsList = () => buttons.map(b => ({ ...b }));

export function registerButton(button) {
  if ( !button?.id || (typeof button.onClick !== "function") ) {
    throw new Error("Puppet Art Theater image overlay: a button needs an id and onClick.");
  }
  const at = buttons.findIndex(b => b.id === button.id);
  if ( at >= 0 ) buttons.splice(at, 1);
  buttons.push({ order: 100, icon: "fa-solid fa-circle", tooltip: button.id, ...button });
  buttons.sort((a, b) => a.order - b.order);
}

/** The path Foundry uses for this image: the stored src, minus host and route prefix. */
export function pathOf(media) {
  const raw = media.getAttribute("src") || media.querySelector?.("source[src]")?.getAttribute("src") || "";
  if ( !raw || raw.startsWith("data:") || raw.startsWith("blob:") ) return raw;
  let path = raw;
  try {
    const url = new URL(raw, window.location.href);
    if ( url.origin !== window.location.origin ) return raw;          // external link: keep it whole
    if ( /^[a-z]+:|^\//i.test(raw) ) path = url.pathname + url.search; // absolute: take the path part
  } catch(err) { return raw; }
  path = path.replace(/^\/+/, "");
  const prefix = (globalThis.ROUTE_PREFIX ?? "").replace(/^\/+|\/+$/g, "");
  if ( prefix && path.startsWith(prefix + "/") ) path = path.slice(prefix.length + 1);
  return path;
}

/** The built-in buttons, in PAT-10 order. */
export function registerDefaultButtons() {
  registerButton({
    id: "add-to-backdrop", order: 50, icon: "fa-solid fa-panorama",
    tooltip: game.i18n.localize("PAT.Action.AddToBackdrop"),
    enabled: backdropReady,
    disabledTooltip: game.i18n.localize("PAT.Action.AddToBackdropSoon"),
    onClick: src => addToBackdrop(src)
  });
  registerButton({
    id: "copy-path", order: 100, icon: "fa-solid fa-link",
    tooltip: game.i18n.localize("PAT.Action.CopyArtPath"),
    onClick: (src, media, event, btn) => copyArtPath(src, btn)
  });
  registerButton({
    id: "add-to-stage", order: 150, icon: "fa-solid fa-user-plus",
    tooltip: game.i18n.localize("PAT.Action.AddToStage"),
    onClick: src => addToStage({ img: src })
  });
}

/* -------------------------------------------- */
/*  The hover toolbar, one per window           */
/* -------------------------------------------- */

const wired = new WeakSet();

export function wireDocument(doc) {
  if ( !doc || wired.has(doc) ) return;
  wired.add(doc);

  const bar = doc.createElement("div");
  bar.className = "pat-img-overlay";
  let target = null;
  let showTimer = null;
  let hideTimer = null;

  const isValid = el => {
    if ( !((el.localName === "img") || (el.localName === "video")) ) return false;
    if ( el.closest("[contenteditable='true'], .ProseMirror, .pat-img-overlay") ) return false;
    if ( !el.parentElement?.closest(CFG.contexts.join()) ) return false;
    if ( (el.localName === "img") && !(el.complete && el.naturalWidth) ) return false;
    if ( (el.localName === "video") && (el.readyState < 2) ) return false;
    const r = el.getBoundingClientRect();
    return (r.width >= CFG.minSize) || (r.height >= CFG.minSize);
  };

  const hide = () => {
    clearTimeout(showTimer);
    target = null;
    bar.classList.remove("show");
    bar.remove();
  };

  const show = el => {
    if ( !el.isConnected || !buttons.length ) return;
    target = el;
    const container = el.closest(CFG.contexts.join()) ?? el.parentElement;
    if ( getComputedStyle(container).position === "static" ) container.style.position = "relative";

    bar.replaceChildren(...buttons.map(b => {
      const enabled = b.enabled ? b.enabled() : true;
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.dataset.patImgButton = b.id;
      btn.dataset.tooltip = enabled ? b.tooltip : (b.disabledTooltip ?? b.tooltip);
      btn.setAttribute("aria-label", btn.dataset.tooltip);
      if ( !enabled ) btn.classList.add("disabled");
      btn.innerHTML = `<i class="${b.icon}" inert></i>`;
      return btn;
    }));

    const cr = container.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    let top = r.top - cr.top + container.scrollTop + 4;
    if ( r.width < CFG.narrow ) top += 26;                         // below Share Media's buttons
    const left = r.left - cr.left + container.scrollLeft + (r.width / 2);
    bar.style.top = `${Math.max(0, top)}px`;
    bar.style.left = `${left}px`;
    container.append(bar);
    requestAnimationFrame(() => bar.classList.add("show"));
  };

  doc.addEventListener("pointerover", event => {
    if ( !game.user?.isGM ) return;
    const el = event.target;
    if ( bar.contains(el) || (el === target) ) { clearTimeout(hideTimer); return; }
    if ( !isValid(el) ) return;
    clearTimeout(hideTimer);
    clearTimeout(showTimer);
    showTimer = setTimeout(() => show(el), CFG.showDelay);
  }, true);

  doc.addEventListener("pointerout", event => {
    const el = event.target;
    if ( (el !== target) && !bar.contains(el) && !((el.localName === "img") || (el.localName === "video")) ) return;
    const next = event.relatedTarget;
    if ( next && (bar.contains(next) || (next === target)) ) return;
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, CFG.hideDelay);
  }, true);

  // Clicks on the toolbar never reach the image or the sheet underneath.
  for ( const type of ["pointerdown", "mousedown", "dblclick"] ) {
    bar.addEventListener(type, event => { event.preventDefault(); event.stopPropagation(); });
  }
  bar.addEventListener("click", async event => {
    event.preventDefault();
    event.stopPropagation();
    const btn = event.target.closest("button[data-pat-img-button]");
    const def = buttons.find(b => b.id === btn?.dataset.patImgButton);
    if ( !def || !target || btn.classList.contains("disabled") ) return;
    try { await def.onClick(pathOf(target), target, event, btn); }
    catch(err) {
      console.error("Puppet Art Theater image overlay |", err);
      ui.notifications.error(`Puppet Art Theater: ${err.message}`);
    }
  });

  // The bar sits inside the text area, so it scrolls with the image. If the page
  // re-renders and the image goes away, take the bar away too.
  new doc.defaultView.MutationObserver(() => { if ( target && !target.isConnected ) hide(); })
    .observe(doc.body, { childList: true, subtree: true });
}

/** Wire the main window and every detached window, now and later. */
export function wireAllWindows() {
  if ( !game.user?.isGM ) return;
  wireDocument(document);
  for ( const { window: win } of foundry.applications.detached?.windows?.values?.() ?? [] ) {
    if ( win && !win.closed ) wireDocument(win.document);
  }
  Hooks.on("openDetachedWindow", (id, win) => { if ( game.user?.isGM ) wireDocument(win?.document); });
}
