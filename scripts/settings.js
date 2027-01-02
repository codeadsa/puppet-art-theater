// Module settings (requirements §9b). All are world settings listed directly under
// Configure Settings → Puppet Art Theater (PAT-39c). Settings used by later phases are
// registered now too, so the list is complete from the start (step 1.1).
import { MOD, PUPPET_DURATIONS, BACKDROP_DURATIONS, DEFAULT_BACKDROP } from "./constants.js";
import { reloadState } from "./state.js";
import { NAME_ONLY_ID } from "./puppet-card.js";
import { PuppetCardDesigner } from "./designer.js";

const L = key => `PAT.Settings.${key}`;

function world(key, data) {
  game.settings.register(MOD, key, {
    name: `${L(key)}.Name`,
    hint: `${L(key)}.Hint`,
    scope: "world",
    config: true,
    ...data
  });
}

export function registerSettings() {
  // Puppets and stage
  const refresh = () => Hooks.callAll(`${MOD}.refreshStage`);
  world("puppetHeight", { type: Number, default: 40, range: { min: 10, max: 90, step: 1 }, onChange: refresh });
  // PAT-30c: each player (and the GM) moves the stage up or down on their own screen (the floor bar itself is a fixed 64 px).
  game.settings.register(MOD, "stageRaise", { name: "PAT.Settings.stageRaise.Name", hint: "PAT.Settings.stageRaise.Hint",
    scope: "client", config: true, type: Number, default: 50, range: { min: 0, max: 300, step: 2 }, onChange: refresh });
  world("puppetEdge", { type: String, default: "rim", onChange: refresh, config: false, choices: {   // PAT-24a: chosen in Backstage's bottom panel
    none: "PAT.Settings.puppetEdge.Choices.none", glow: "PAT.Settings.puppetEdge.Choices.glow", rim: "PAT.Settings.puppetEdge.Choices.rim",
    bokeh: "PAT.Settings.puppetEdge.Choices.bokeh" } });
  world("activateOnFirst", { type: Boolean, default: true });   // PAT-32c: shown as "Show newly added puppets when nobody is showing" (key kept for old worlds)
  world("fillOrder", { type: String, default: "edges", choices: {   // PAT-32g
    edges: "PAT.Settings.fillOrder.Choices.edges", ltr: "PAT.Settings.fillOrder.Choices.ltr" } });
  world("hideOnSceneChange", { type: Boolean, default: false });
  // STG-20: when a loaded stage has no emotion for an NPC already on stage.
  world("npcEmotionCarry", { type: String, default: "off", choices: {
    off: "PAT.Settings.npcEmotionCarry.Choices.off", continue: "PAT.Settings.npcEmotionCarry.Choices.continue" } });

  // Puppet cards (docs/puppet-card.md), under their own heading.
  world("showLabels", { type: Boolean, default: true, onChange: refresh });
  // Puppet cards (docs/puppet-card.md): the active design (CARD-37), who sees the full card (CARD-20), and each
  // player's own card size (CARD-25).
  // CARD-37: no fixed choices: the list grows with the Stage Manager's own designs, so the dropdown is drawn when
  // Game Settings opens (designer.js); the value is a design id, and an unknown id falls back to Name only.
  world("puppetCardActive", { type: String, default: NAME_ONLY_ID, onChange: refresh });
  // CARD-35: the Stage Manager's own designs (built-ins live in the code); edited in the Puppet card designer.
  game.settings.register(MOD, "puppetCardDesigns", { scope: "world", config: false, type: Array, default: [], onChange: refresh });
  // CARD-08, CARD-09: the designer window (a sub-form, allowed by the amended PAT-39c).
  game.settings.registerMenu(MOD, "puppetCardDesigner", { name: "PAT.Settings.puppetCardDesigner.Name", label: "PAT.Settings.puppetCardDesigner.Label",
    hint: "PAT.Settings.puppetCardDesigner.Hint", icon: "fa-solid fa-id-card", type: PuppetCardDesigner, restricted: true });
  world("puppetCardWho", { type: String, default: "everyone", onChange: refresh, choices: {
    everyone: "PAT.Settings.puppetCardWho.Choices.everyone", owner: "PAT.Settings.puppetCardWho.Choices.owner",
    nobody: "PAT.Settings.puppetCardWho.Choices.nobody" } });
  // CARD-58: where the cards sit: in the floor bar, or on the stage just above it, like subtitles.
  world("puppetCardPosition", { type: String, default: "stage", onChange: refresh, choices: {
    bar: "PAT.Settings.puppetCardPosition.Choices.bar", stage: "PAT.Settings.puppetCardPosition.Choices.stage" } });
  game.settings.register(MOD, "puppetCardScale", { name: "PAT.Settings.puppetCardScale.Name", hint: "PAT.Settings.puppetCardScale.Hint",
    scope: "client", config: true, type: Number, default: 1, range: { min: 0.5, max: 2, step: 0.05 }, onChange: refresh });

  // Speaking and spotlight
  world("hoverDelay", { type: Number, default: 450, range: { min: 0, max: 2000, step: 50 } });
  world("stageHoverDelay", { type: Number, default: 700, range: { min: 0, max: 3000, step: 50 } });   // PAT-51e: puppets on the stage (GM and players)
  world("gmHoverTalk", { type: Boolean, default: true });   // PAT-51d: the GM talks by resting the mouse on a puppet on the stage
  world("playersHoverTalk", { type: Boolean, default: true, onChange: refresh });   // PAT-51c (Backstage redraws its Talk mute box)
  // PAT-51f: talking by voice. Each player's own microphone (their screen only; the sound never leaves it)…
  game.settings.register(MOD, "voiceTalk", { name: "PAT.Settings.voiceTalk.Name", hint: "PAT.Settings.voiceTalk.Hint",
    scope: "client", config: true, type: Boolean, default: false, onChange: () => import("./voice.js").then(m => m.syncVoice({ ask: true })) });
  game.settings.register(MOD, "voiceNoticeSeen", { scope: "client", config: false, type: Boolean, default: false });   // the notice before the browser asks, once
  game.settings.register(MOD, "voiceSensitivity", { name: "PAT.Settings.voiceSensitivity.Name", hint: "PAT.Settings.voiceSensitivity.Hint",
    scope: "client", config: true, type: Number, default: 50, range: { min: 0, max: 100, step: 1 } });
  // …and Foundry's own voice chat, for tables that use it (it already knows who is speaking).
  world("voiceFromAV", { type: Boolean, default: true });
  world("playersSetEmotion", { type: Boolean, default: true, onChange: refresh });   // PAT-44b
  world("playersRequestStage", { type: Boolean, default: true, onChange: () => { refresh(); ui.controls?.render?.({ reset: true }); } });   // PAT-65j (players' token-controls button follows it; reset re-asks getSceneControlButtons)
  world("playersCameo", { type: Boolean, default: true, onChange: refresh });   // PAT-95
  world("playersStealShow", { type: Boolean, default: true, onChange: refresh });   // PAT-95: players' cameos while the stage is showing
  world("cameoAutoAccept", { type: Boolean, default: true });   // PAT-95a: players' cameos play with no approval popup
  world("spotlightSpeaking", { type: Boolean, default: true, onChange: refresh });
  world("spotlightDim", { type: Number, default: 50, range: { min: 10, max: 100, step: 1 }, onChange: refresh });

  // Face (detected eyes and mouth: PAT-46 to 49)
  world("faceFeatures", { type: Boolean, default: true, onChange: refresh });   // master switch (PAT-46a)
  world("faceExpression", { type: Boolean, default: true, onChange: refresh });
  world("mouthFlap", { type: String, default: "mouth", choices: {
    none: "PAT.Settings.mouthFlap.Choices.none", mouth: "PAT.Settings.mouthFlap.Choices.mouth", mouthBlink: "PAT.Settings.mouthFlap.Choices.mouthBlink" }, onChange: refresh });
  world("idleBlink", { type: Boolean, default: true, onChange: refresh });
  world("halfBody", { type: Boolean, default: true, onChange: refresh });
  world("emotionHoldSeconds", { type: Number, default: 30, range: { min: 5, max: 300, step: 5 }, onChange: refresh });   // PAT-41b: the stopwatch button

  // Backdrop
  // PAT-67: this player's own choice (weaker machines can switch the moving effects off).
  game.settings.register(MOD, "backdropFx", { name: "PAT.Settings.backdropFx.Name", hint: "PAT.Settings.backdropFx.Hint",
    scope: "client", config: true, type: Boolean, default: true, onChange: refresh });
  // PAT-90: each player can switch backdrop ambience off for themselves (Foundry's Ambient slider sets how loud).
  game.settings.register(MOD, "backdropAmbience", { name: "PAT.Settings.backdropAmbience.Name", hint: "PAT.Settings.backdropAmbience.Hint",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => import("./ambience.js").then(m => m.resyncAmbience()) });
  world("defaultBackdrop", { type: String, default: DEFAULT_BACKDROP, filePicker: "image", onChange: refresh });

  // Transition speed
  world("verySlowSpeed", { type: Number, default: 50, range: { min: 10, max: 100, step: 5 } });
  world("slowSpeed", { type: Number, default: 75, range: { min: 10, max: 100, step: 5 } });
  world("fastSpeed", { type: Number, default: 125, range: { min: 100, max: 400, step: 5 } });

  // Puppet transition durations (seconds)
  for (const [key, value] of Object.entries(PUPPET_DURATIONS)) {
    world(`dur_${key}`, { type: Number, default: value, range: { min: 0, max: 5, step: 0.05 } });
  }
  // Backdrop transition durations (seconds)
  for (const [key, value] of Object.entries(BACKDROP_DURATIONS)) {
    world(`bdDur_${key}`, { type: Number, default: value, range: { min: 0, max: 5, step: 0.05 } });
  }

  // Not shown in the list (§9b): the saved stage and Backstage's current choices.
  game.settings.register(MOD, "stageState", {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => reloadState()               // every client redraws when the GM changes the stage
  });
  game.settings.register(MOD, "backstageChoices", {
    scope: "world", config: false, type: Object,
    default: { transition: "random", speed: "normal", bdTransition: "random", bdSpeed: "normal" }
  });
  // PAT-48a, PAT-23a: each picture's zoom (and a plain image's height), set in Backstage.
  game.settings.register(MOD, "pictureFraming", { scope: "world", config: false, type: Object, default: {}, onChange: () => Hooks.callAll(`${MOD}.refreshStage`) });
  // PAT-46: faces found per picture (remembered, so each picture is checked once ever).
  game.settings.register(MOD, "faceData", {
    scope: "world", config: false, type: Object, default: {},
    onChange: () => Hooks.callAll(`${MOD}.facesChanged`)
  });
  // Backstage's size and position, per GM on this browser (PAT-70).
  game.settings.register(MOD, "backstagePosition", { scope: "client", config: false, type: Object, default: {} });
  // Whether Backstage was open, so it opens again after F5 (PAT-70; per GM, on this browser).
  game.settings.register(MOD, "backstageOpen", { scope: "client", config: false, type: Boolean, default: false });
  game.settings.register(MOD, "cameoMacroMade", { scope: "world", config: false, type: Boolean, default: false });   // PAT-95d: made once
}
