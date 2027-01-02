---
title: Backdrops and the Actor Lineup
nav_order: 8
---

# Backdrops and the Actor Lineup

A backdrop covers the map behind the puppets, like a curtain, and sets the scene.

![Where to find it in Backstage: the backdrop row along the top, with the backdrop transition and speed at its right end.](assets/shots/where-backdrops.webp)
*Where to find it in Backstage: the backdrop row along the top, with the backdrop transition and speed at its right end.*

---

## What a backdrop is

- A **picture or a video** (webm, mp4) that fills the whole map area behind the puppets. Videos play looping and muted on every screen.
- If its shape doesn't match the screen, the gaps are filled with a blurred, enlarged copy of the picture.
- It covers **everything on the map**: the scene, tiles, tokens and lighting. So vision, walls and fog don't matter while it's up, and nobody can click a hidden token by accident.
- The map keeps running underneath: tokens, combat, dice, weather and effects, and its **sounds** (a weather loop is still heard). While the backdrop fully covers the screen, the map simply isn't drawn, which saves the graphics card; it's drawn again as soon as the backdrop starts to leave.
- Foundry's interface (sidebar, chat, hotbar, sheets) stays on top and usable. Players can still open sheets and roll.
- A backdrop is optional. Without one, the puppets simply stand over the live map.

## The backdrop row

Each backdrop's name is its file name (rest the mouse on it to see it), and names are unique within a stage: a second picture with the same file name is called, say, `night (2).jpg`.

The row along the top of Backstage holds up to **twenty** backdrops. The default backdrop counts as one of them, so while it's set there's room for nineteen of your own. When they don't all fit, the row scrolls sideways.

| Action | Result |
|---|---|
| **Click** a backdrop | It becomes the active backdrop. While live, it changes over with the backdrop transition; while stopped, it's the one shown on the next Go live. |
| **Double-click** the active one | Hides it: no backdrop, the map shows. The row is kept. |
| **Drag** | Reorders the row, so you can lay backdrops out in the order you'll use them. |
| **Filters icon** <img src="assets/icons/bd-filters.png" alt="Filters icon" height="18"> (top left, on a backdrop with filters) | Switches that backdrop's filters off, and on again with a second click. They're kept, not removed; while off, the icon is grey. On the backdrop that's showing, they fade out or in for everyone. |
| **Link icon** (left edge, between the Filters icon and the speaker; shows while the mouse is on the backdrop) | Copies a [backdrop link](stages.md#backdrop-links) for a journal page, like `@Stage[Forest:Night_Scene.jpg]`: it goes live with this stage showing this backdrop. It doesn't select the backdrop. |
| **Speaker** <img src="assets/icons/bd-ambient.png" alt="speaker icon" height="18"> (bottom left, on a backdrop with ambience) | Silences that backdrop's ambience, and plays it again with a second click. The sound is kept; while silenced, the speaker is crossed out <img src="assets/icons/bd-ambient-off.png" alt="crossed-out speaker icon" height="18">. |
| **Clapperboard** <img src="assets/icons/clapper.svg" alt="clapperboard" height="18"> (beside the Filters icon, on a backdrop with an entrance cue) | Shows that this backdrop has an [entrance cue](filters-effects.md#entrance-cues): something that plays once, by itself, as it appears. Rest the mouse on it to see what plays; clicking it does nothing. |
| **Red ⓧ** <img src="assets/icons/remove.png" alt="red ⓧ icon" height="18"> | Removes that backdrop (no question). Removing the active one shows the map again. |
| **Remove › Backdrops** | Empties the row, except the default backdrop (it asks first). |

**Hide all** hides the backdrop with the rest of the stage but keeps it active, so the next Go live brings it back. For puppets over the live map (a quick word in combat), hide the backdrop before going live.

> **⚡ Shortcut:** **Double-click** the active backdrop to hide it and show the map; click any other to change to it.

> **ℹ️ Note:** Clicking the Filters icon or the speaker only switches them: it doesn't select the backdrop, so you can prepare one that isn't showing (switch off its filters, or silence it) before you change to it.

### Adding a backdrop

- **From an image in a journal or description:** rest the mouse on it and click **Add to backdrop** in its toolbar. The same icon is in the title bar of Foundry's image window.
- **From Backstage:** the dashed **+** tile <img src="assets/icons/bd-add.png" alt="add backdrop tile" height="24"> in the row opens **Add backdrop**:
  - **Browse Foundry Files…** (images and videos);
  - **Upload from this computer…**: the file goes into `worlds/<your world>/pat-backdrops/`, so it travels with the world's backups. A name already there gets a number; nothing is overwritten.

Either way, you then choose **Show now** (make it the active backdrop) or **Add to row** (keep it for later, for example to prepare the next scene while this one is live). A picture that's already in the row adds no copy; the existing one flashes.

> **⚠️ Watch out:** A picture bigger than 4,096 px on a side, or a file over 20 MB, gets a warning: some players' screens can't draw very large pictures, and big files take a while to download the first time. It can still be added.

> **ℹ️ Note:** Web addresses aren't accepted: most sites don't let their files be used inside other sites. Save the picture to your computer, then upload it.

### The default backdrop

The leftmost place in the row can hold a **default backdrop**, marked with a pin <img src="assets/icons/bd-pin.png" alt="pin icon" height="18">: a neutral backdrop (the module ships a curtain) for when a scene's own backdrop doesn't fit. It's never shown on its own, only when you click it. It can't be removed or moved, and it stays through Remove backdrops and Remove all. Change it, or empty it to turn it off, in the setting **Default backdrop**.

In a new world the curtain starts with the **Dust motes** Filter, so it has a little life from the start. Change its Filters however you like and your choice is kept; a default picture of your own starts with none.

### Filters, sound and entrance cues go with the backdrop

Each backdrop keeps its own **filters** (rain, birds, a warm tint…) and its own **ambience** (a looping sound). They show and play only while that backdrop is on screen, and change with it. See [Filters and Effects](filters-effects.md) and [Sound](sound.md).

A backdrop can also have an **entrance cue**: effects, and a sound, that play **once, by themselves, every time it appears**, like a thunderclap as the storm scene comes in or a roar as the cave appears. Set it with the **clapperboards** <img src="assets/icons/clapper.svg" alt="clapperboard" height="18"> in the **Effects** list ([Entrance cues](filters-effects.md#entrance-cues)) and the **Ambience** list ([Entrance cue sound](sound.md#entrance-cue-sound)). It's saved with the backdrop and in your stages, like its filters.

## Backdrop transitions

The two dropdowns at the right of the backdrop row set how backdrops change, separately from puppets:

| Transition | Looks like |
|---|---|
| **Crossfade** | The new backdrop fades in over the old one. |
| **Black fade** | The old one darkens most of the way to black, then the new one fades up. |
| **Slide left · Slide right** | Film-reel style: the old slides off to one side as the new slides in from the other. |
| **Slide up · Slide down** | The same, vertically. |
| **Cut** | Switches at once. |
| **Random** | A different real transition each time (never Cut), the same on every screen. |

**Speed:** Very slow, Slow, Normal or Fast. Each backdrop transition's length is a module setting.

On **Go live**, the backdrop comes in first and the puppets start entering once it's mostly in. On **Hide all** it's the reverse: the puppets leave, then the backdrop.

A backdrop's [entrance cue](filters-effects.md#entrance-cues) plays once its transition finishes, on each screen as its own transition ends.

## The Actor Lineup

While a backdrop covers the map, players can't see their tokens. The **Actor Lineup** brings them back: a row of token pictures at the top of the screen.

![The GM's Actor Lineup in an ambush: the player's Elowen, then three goblins and two wolves, each with a share eye, and Hide all](assets/shots/actor-lineup.webp)

> **ℹ️ Note:** The lineup shows each **token's own image**, not the actor's portrait, so a character may look different here than on the stage (puppets always use the portrait). That's on purpose: each lineup picture stands in for a token on the map (click it to select, **T** to target); goblins made from one actor can still each have their own look; and a disguised NPC (a token renamed "Hooded Figure") doesn't give itself away with its real portrait. To change how a character looks in the lineup, change its token's image.

**For players**, it shows each token on the scene that they **own**, plus any the GM shares.

- **Click** a token: selects the real token on the map, so your usual token HUD and macros work.
- **Double-click:** opens the actor's sheet, for rolls.
- **T** while the mouse is over a token targets it (**Shift+T** adds to your targets), a real Foundry target that attacks and damage use. Shared tokens you don't own can only be targeted.
- Buttons on your own tokens: **Request spotlight** (the lightbulb) <img src="assets/icons/request.png" alt="Request spotlight icon" height="18"> and **Show emotion** (theatre masks) <img src="assets/icons/show-emotion.png" alt="Show emotion icon" height="18">. See [A theatrical guideline on how to be a great actor](players.md).

**For the GM**, the lineup shows **every** token on the scene.

- The **eye** on each token <img src="assets/icons/lineup-eye.png" alt="share eye icon" height="18"> the players don't own shares it into the players' lineups (an open eye) or not. **Share all** opens every eye (for example at the start of combat); then it reads **Hide all**. Tokens hidden in Foundry are never shown to players.
- **Add to stage:** the masked-person-with-a-plus on a token <img src="assets/icons/add-to-stage.png" alt="Add to stage icon" height="18"> adds it as a puppet. Or drag a token onto a spot in Backstage to choose exactly where it goes.

Lineup tokens show targets like the map: your own target with Foundry's orange corner arrows, other users' targets as coloured pips.

> **⚡ Shortcut:** Rest the mouse on a lineup token and press **T** to target it (**Shift+T** adds a target). **Double-click** a token to open its sheet.<br>GM: **drag** a lineup token onto a spot in Backstage to add it as a puppet exactly there.

> **ℹ️ Note:** While a backdrop is up, HUDs that follow a token's position on the map (Foundry's token HUD, and the token parts of **pf2e-hud** and **Axeom HUD PF2e**) stay hidden, since they'd pop up over the backdrop. HUDs docked to the screen still show.
