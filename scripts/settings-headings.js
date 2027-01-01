// Group headings in Configure Settings → Puppet Art Theater. The settings stay listed
// directly (PAT-39c); this only adds a heading and a divider line above each group.
import { MOD, BACKDROP_DURATIONS } from "./constants.js";

// Each group starts at its first setting; groups follow registration order (settings.js).
const GROUPS = [
  { first: "puppetHeight", label: "PAT.SettingsGroup.Stage" },
  { first: "showLabels", label: "PAT.SettingsGroup.Cards" },
  { first: "hoverDelay", label: "PAT.SettingsGroup.Talk" },
  { first: "faceFeatures", label: "PAT.SettingsGroup.Face" },
  { first: "backdropFx", label: "PAT.SettingsGroup.Backdrop" },
  { first: "verySlowSpeed", label: "PAT.SettingsGroup.PuppetTransitions" },
  { first: `bdDur_${Object.keys(BACKDROP_DURATIONS)[0]}`, label: "PAT.SettingsGroup.BackdropTransitions" }
];

export function registerSettingsHeadings() {
  Hooks.on("renderSettingsConfig", (app, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if ( !root ) return;
    for ( const g of GROUPS ) {
      const input = root.querySelector(`[name="${MOD}.${g.first}"]`);
      const row = input?.closest(".form-group");
      if ( !row || row.previousElementSibling?.classList.contains("pat-settings-heading") ) continue;
      const h = document.createElement("h3");
      h.className = "pat-settings-heading";
      h.textContent = game.i18n.localize(g.label);
      row.insertAdjacentElement("beforebegin", h);
    }
  });
}
