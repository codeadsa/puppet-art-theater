// Puppet Art Theater: entry point.
import { MOD } from "./constants.js";
import { registerSettings } from "./settings.js";
import { registerSettingsHeadings } from "./settings-headings.js";
import { registerDesignerSettingsUI } from "./designer.js";
import { createStageLayer } from "./stage-layer.js";
import { pathOf, registerButton, registerDefaultButtons, wireAllWindows, buttonsList } from "./image-overlay.js";
import { registerPopoutButtons } from "./popout-buttons.js";
import { reloadState, getState } from "./state.js";
import { openBackstage, registerBackstageHooks, registerBackstageKey } from "./backstage.js";
import { addToStage } from "./actions.js";
import { registerEntryPoints, sourceFromActor, sourceFromToken } from "./entry-points.js";
import { initStageRenderer } from "./stage-renderer.js";
import { registerEmotionTimers, registerSceneChangeHide } from "./stage.js";
import { loadEmotions } from "./emotions.js";
import { registerSpeaking } from "./speaking.js";
import { registerVoice } from "./voice.js";
import { registerAmbience } from "./ambience.js";
import { registerPlayerEmotes } from "./player-emotes.js";
import { registerMenuSearch } from "./menu-search.js";
import { registerStageRequests } from "./stage-requests.js";
import { faceStatus, registerFaceDetection } from "./face-data.js";
import { registerCameos, showEmotion } from "./cameos.js";
import * as Stages from "./stages.js";
import { openStageManager, registerStageManagerHooks } from "./stage-manager.js";

Hooks.once("init", () => {
  registerMenuSearch();                                 // PAT-44d: first, so Esc clears a search before anything closes
  registerSettings();
  registerSettingsHeadings();
  registerDesignerSettingsUI();                         // CARD-37: the Active design dropdown lists every design
  registerBackstageKey();                               // PAT-70: Configure Controls, "Open / close Backstage" (B)
  registerDefaultButtons();
  registerPopoutButtons();
  registerBackstageHooks();
  registerEntryPoints();
  registerSceneChangeHide();
  Stages.registerStagesInit();                          // STG-17: the stage link
  // Public API (PAT-16: the image overlay's button registry stays public).
  game.modules.get(MOD).api = {
    version: game.modules.get(MOD).version,
    imageOverlay: { register: registerButton, pathOf, get buttons() { return buttonsList(); } },
    openBackstage,
    addToStage,
    sourceFromActor,
    sourceFromToken,
    faceStatus,
    showEmotion,                                        // PAT-95: the Show Emotion macro
    stages: {                                           // saved stages (docs/stages.md)
      list: Stages.listStages, byName: Stages.stageByName, current: Stages.currentStage, goLive: (name) => { const st = Stages.stageByName(name); return st ? Stages.switchTo(st.id, { live: true }) : null; },
      load: (name) => { const st = Stages.stageByName(name); return st ? Stages.switchTo(st.id, { live: false }) : null; },
      next: Stages.goNext, save: Stages.saveCurrent, openManager: openStageManager
    },
    get state() { return foundry.utils.deepClone(getState()); }
  };
});

Hooks.once("ready", async () => {
  // The puppet edge choice "focus" was renamed "bokeh" (PAT-24a).
  if ( game.user.isGM && (game.settings.get(MOD, "puppetEdge") === "focus") ) await game.settings.set(MOD, "puppetEdge", "bokeh");
  await loadEmotions();
  reloadState();
  createStageLayer();
  initStageRenderer();
  registerSpeaking();
  registerVoice();                                      // PAT-51f: players' microphones
  registerAmbience();                                   // PAT-90: backdrop ambience follows the Ambient volume slider
  registerPlayerEmotes();
  registerStageRequests();
  registerEmotionTimers();                              // PAT-41b: the GM ends stopwatch emotions when their time is up
  registerFaceDetection();
  registerCameos();
  Stages.registerStages();                              // saved stages: live is the new baseline, the Remove guard, the stage links
  registerStageManagerHooks();
  wireAllWindows();
  // PAT-70: Backstage stays open across F5 (it reopens if it was open when the page reloaded).
  if ( game.user.isGM && game.settings.get(MOD, "backstageOpen") ) openBackstage();

  // PAT-5: this module replaces Theatre Inserts. One notice per load, GM only.
  if ( game.user.isGM && game.modules.get("theatre")?.active ) {
    ui.notifications.warn(game.i18n.localize("PAT.Notice.TheatreActive"));
  }
});
