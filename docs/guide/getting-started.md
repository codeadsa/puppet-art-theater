---
title: Getting started
nav_order: 3
---

# Getting started

---

## Install

**Requirements:** Foundry VTT **v14**. No other modules are needed (no libWrapper, socketlib or Token Magic FX). At its core it's designed to be agnostic of any game system: it works with Foundry's own actors, tokens and images. It was developed alongside the Pathfinder Second Edition system, and adds its buttons to two PF2e token HUD modules if they're installed.

**From a manifest link:** in Foundry's setup screen, open **Add-on Modules → Install Module**. Paste this into **Manifest URL**, then click **Install**:

```
https://github.com/codeadsa/puppet-art-theater/releases/latest/download/module.json
```

**By hand:** download `module.zip` from the [latest release](https://github.com/codeadsa/puppet-art-theater/releases/latest). Unzip it into your Foundry `Data/modules` folder as `puppet-art-theater`.

Then open your world, go to **Game Settings → Manage Modules**, and enable **Puppet Art Theater**.

> **⚠️ Watch out:** If **Theatre Inserts** is active, the GM gets a notice when the world loads. Puppet Art Theater replaces it, and the two aren't designed to run side by side, so turn Theatre Inserts off.

## Your first scene in five minutes

1. **Open Backstage.** Press **B**, or click the **theatre-masks** <img src="assets/icons/masks.png" alt="theatre-masks button" height="18"> button in the token controls (the left toolbar). Backstage is the GM's window; players never see it.
2. **Add a puppet.** Any of these works:
   - right-click a token on the map and click **Add to stage** (the masked-person-with-a-plus icon) <img src="assets/icons/add-to-stage.png" alt="Add to stage icon" height="18"> in its HUD;
   - right-click an actor in the Actors sidebar and choose **Add to stage**;
   - click the masked-person-with-a-plus icon in an actor sheet's title bar;
   - in Backstage, rest the mouse on a spot and click the **+** tile at the top of it.
3. **Show it.** Click the puppet's **eye** (top left of its thumbnail) <img src="assets/icons/eye.png" alt="eye icon" height="18"> so it's open. An open eye means "this is the one shown in its spot".
4. **Go live.** Click **Go live ▶** <img src="assets/icons/golive.png" alt="Go live button" height="22"> in Backstage's bottom panel. Your players see the puppet step onto the stage.
5. **Make it talk.** Click the **talk** icon (bottom right of the thumbnail) <img src="assets/icons/talk.png" alt="talk icon" height="18">. The puppet shows a "…" speech bubble and its mouth moves while you do the voice.
6. **Give it an emotion.** Click the thumbnail to select it, then pick an emotion in the right panel. Or rest the mouse on the puppet on the stage and use the emoji button <img src="assets/icons/emoji-button.png" alt="emoji button" height="22"> at its top left.
7. **Back to the fight.** Open the **Hide** menu <img src="assets/icons/btn-hide.png" alt="Hide button" height="22"> in the bottom panel and click **Hide all**. Everything leaves, but nothing is lost: the next **Go live** brings the same stage back.

> **⚡ Shortcut:** **Double-click** a puppet's thumbnail in Backstage to make it visible, instead of aiming at its small eye. Double-click again to hide it.

> **💡 Tip:** When nobody is showing on the stage, the puppet you add goes live by itself, eye open, so a quick "this NPC says…" takes one click. If you'd rather prepare in silence, pause the show while you work, or switch off **Show newly added puppets when nobody is showing** in the [settings](settings.md).

> **⚡ Shortcut:** To bring a whole group on at once, select their tokens on the map, right-click one of them and click **Add to stage**. See [Several tokens at once](puppets.md#several-tokens-at-once).

## Adding a backdrop

A backdrop is a picture or video that covers the map behind the puppets, like a curtain.

- **From a journal image:** rest the mouse on the image (in view mode) and click **Add to backdrop** in the small toolbar at its top. Then choose **Show now** or **Add to row**.
- **From Backstage:** click the dashed **+** tile <img src="assets/icons/bd-add.png" alt="add backdrop tile" height="24"> in the backdrop row along the top. Browse Foundry's files or upload from your computer.

Click a backdrop's thumbnail to make it the active one. While the stage is live, it changes over with a transition. See [Backdrops](backdrops.md).

## The words this guide uses

| Word | Meaning |
|---|---|
| **Stage Manager** | The GM, who runs the show from Backstage. |
| **Puppet actor** | A player, acting for their own characters. |
| **Backstage** | The GM's control window. |
| **Stage** | What everyone sees: puppets and the backdrop over the map. |
| **Puppet** | A picture on the stage: an actor's portrait, a token's actor, or any image. |
| **Spot** | One of the six places along the bottom of the stage, numbered 1 to 6 from the left. |
| **Queue** | The puppets waiting in one spot (up to four). Only one per spot is shown at a time. |
| **Eye** | The toggle on each puppet that picks who's shown in its spot. In the interface it's also called *enabling* or *disabling* the puppet. |
| **Stopped · Live · Frozen** | The stage's states: hidden from players, showing, or showing while you prepare the next change behind the curtain. |
| **Sneak Peek** | A look at the stage on the GM's screen only, before players see it. |
| **Backdrop row** | The backdrops waiting along the top of Backstage (up to twenty). |
| **Actor Lineup** | The row of token pictures at the top of the screen while a backdrop covers the map. |
| **Saved stage** | A whole scene (puppets, backdrops, filters, sound) saved under a name, to play again with one click. |
| **Stage link** | `@Stage[name]{label}` in a journal page: a button (for the GM only) that goes live with that saved stage. |
