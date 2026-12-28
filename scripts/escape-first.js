// Esc closes the topmost thing of ours first (PAT-35d, 35g, 44a, 44b, 67, 95e). Foundry's own Esc handling (on the
// window) closes the topmost window or opens the Game Menu, so a menu that closed itself on Esc used to close its
// window too. One listener on the document, in the capture phase, runs before Foundry's: when something of ours is
// open it closes that one thing and swallows the key; with nothing open the key goes on to Foundry as usual.

const closers = new Set();
let wired = false;

/**
 * Register a way to close something on Esc.
 * @param {() => boolean} close  closes the thing if it's open and returns true; returns false when nothing was open
 * @returns {() => void} unregister
 */
export function onEscape(close) {
  closers.add(close);
  if ( !wired ) {
    wired = true;
    document.addEventListener("keydown", event => {
      if ( event.key !== "Escape" ) return;
      for ( const fn of closers ) {
        let closed = false;
        try { closed = !!fn(event); } catch(err) { console.warn("puppet-art-theater | Esc handler failed", err); }
        if ( closed ) { event.stopImmediatePropagation(); event.preventDefault(); return; }
      }
    }, true);
  }
  return () => closers.delete(close);
}
