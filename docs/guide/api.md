---
title: Macros and API
nav_order: 13
---

# Macros and API

For GMs who write their own macros, and for other modules.

---

## The Show Emotion macro

The module creates a **Show Emotion** macro once, in the world's Macros folder, which every player can use. It opens the emotion list for a cameo (or for acting, while the character is on stage), for:

1. the **selected token**, if you own it (the GM: any token);
2. otherwise, for a player, their **assigned character** (its token on this scene, or the actor itself).

Drag it onto the hotbar for one-click emotions. Its code is just:

```js
game.modules.get("puppet-art-theater")?.api?.showEmotion();
```

## The API

Everything is under `game.modules.get("puppet-art-theater").api`, available once the world is ready. Most of it is for the GM's client.

### Backstage and puppets

```js
const pat = game.modules.get("puppet-art-theater").api;

pat.openBackstage();                                   // open Backstage (GM)

// Add a puppet, the same as Add to stage from a sheet or token:
await pat.addToStage(pat.sourceFromActor(game.actors.getName("Mira Thorn")));
await pat.addToStage(pat.sourceFromToken(canvas.tokens.controlled[0]));

// Or any picture, with your own label:
await pat.addToStage({ img: "worlds/my-world/art/abe-fox.webp", label: "Abe" });

pat.showEmotion();                                     // the Show Emotion list for the selected token
pat.state;                                             // a copy of the current stage state (read only)
pat.version;                                           // the module's version
```

### Saved stages

```js
pat.stages.list();                                     // every saved stage
pat.stages.current();                                  // the stage Backstage is working on
pat.stages.byName("The tavern");                       // one stage, by name

await pat.stages.goLive("The tavern");                 // go live with it (like the Stage Manager's Go live)
await pat.stages.load("The castle");                   // load it (players don't see it; freezes a live stage)
await pat.stages.next();                               // the Next button
await pat.stages.save();                               // Save the current stage
pat.stages.openManager();                              // open the Stage Manager list
```

> **💡 Tip:** For a button in a journal, `@Stage[The tavern]{Enter the tavern}` does the same as `goLive` without a macro. See [Stage links](stages.md#stage-links).

### Adding a button to the image toolbar

The small toolbar that appears over images in journals (Add to backdrop · Copy art path · Add to stage) takes buttons from other modules. Register yours after Foundry's `init` hook:

```js
Hooks.once("ready", () => {
  game.modules.get("puppet-art-theater")?.api?.imageOverlay.register({
    id: "my-module-show-players",
    icon: "fa-solid fa-eye",
    tooltip: "Show to players",
    order: 120,                    // lower = further left; Copy art path is 100
    enabled: () => true,           // optional: false shows it greyed out
    onClick: (src, media, event, button) => {
      // src: the image's Foundry path; media: the <img> or <video> element
      new ImagePopout({ src }).render(true);
    }
  });
});
```

`api.imageOverlay.buttons` lists the registered buttons; `api.imageOverlay.pathOf(element)` gives the Foundry path of an image element.

### Diagnostics

```js
pat.faceStatus();   // is face detection on and its model loaded, and what was found in each picture checked
```
