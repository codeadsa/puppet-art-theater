# Puppet Art Theater — Backdrop Layers (plan)

Working document for **backdrop layers** (2027-01-01, not built yet). `requirements.md` PAT-97 points here. It replaces the earlier "encounter cue" idea (see [Dropped](#dropped)).
Each requirement has an ID (`LYR-nn`) so we can say "change LYR-07" (`BL-nn` is the backlog's). Status: **Agreed** (you stated it) · **Proposed** (my suggestion) · **Open** (to decide, see [Open questions](#open-questions)) · **Dropped** (decided against; kept so it isn't suggested again).
Words like Stage Manager (the GM), puppet actors (players), Backstage, backdrop bar, thumbnail, Filters, Effects, Ambience and cue mean what `requirements.md` says.

**In one line:** each backdrop can have layers, pictures the Stage Manager shows and hides over it during a scene, so the scene can change while it's up: the party finds a sword and it appears on the forest floor with a gleam and a twinkle; the Ogre King looms over the cave with a roar; an illusionary tree fades away to reveal a passage; a closed door swings open. Resting the mouse on a backdrop's thumbnail lists its layers, ready to play.

## Glossary (additions)

| Term | Meaning |
|---|---|
| **Backdrop layer** | A picture that **belongs to one backdrop** and is shown over it, under the puppets, when the Stage Manager plays it during a scene. Where the word stands alone (a heading, the guide, a notice) it's **backdrop layer**, so it isn't mistaken for Foundry's own map layers (Tokens, Tiles, Lighting); short buttons say **layer** (*Add layer…*). Backdrops keep their name. |
| **Layers list** | The drop-down that opens under a backdrop's thumbnail when the mouse rests on it: that backdrop's layers, each with its play buttons and ✎. |
| **Play a layer** | Show it with one of its play buttons: **1×** (shows, then leaves by itself), **pin** (stays until clicked again) or **solo** (hides the others, then stays). |
| **Lined up** | A layer saved as a picture **the same size as its backdrop**, transparent except for the part it adds (the tree). It lines up with the painted backdrop by itself, on every screen. |
| **Placed freely** | A layer dragged to its place on its backdrop and sized in its window (the sword, a portrait). |
| **Picture effects** | Effects drawn on **one picture, following its shape**, e.g. **Gleam** (a shine sweeping across it). Separate from the backdrop's Filters and Effects, which cover the scenery or the whole stage. Built for layers; the same list can later serve puppets. |
| **Scenery** | The backdrop picture with its Filters (tints, fog, rain, particles), drawn together under the floor bar and puppets. |

## Requirements

### What a backdrop layer is

| ID | Requirement | Status |
|---|---|---|
| LYR-01 | **Name:** **backdrop layers** (buttons say *layer*; see the glossary). Backdrops keep their name; nothing is called "dynamic backdrops". | Agreed |
| LYR-02 | **Purpose:** make backdrops change during a scene: loot appearing (a sword on the forest floor), a boss looming (the Ogre King's portrait), an illusion dispelled (a tree fading away), a door opening. | Agreed |
| LYR-03 | **Each layer belongs to one backdrop,** like its Filters, entrance cue and ambience; there are no layers shared by every backdrop. The pinned default backdrop can have layers too. To use the same picture on another backdrop, copy the layer there (LYR-45). | Agreed |
| LYR-04 | **The picture comes from** an **actor** (a search over the world's actors: its portrait), any **image** (Foundry's file browser, an upload from this computer into **`worlds/<world>/pat-layers/`**, or a web address, tried first with a preview), as the Add puppet window does (PAT-34h), and an **item** (a search over the world's items: its picture) [Q5]. Still images; video is a later phase (LYR-90). | Agreed (items: Proposed) |
| LYR-05 | **Several layers can show at once** (the door open, the sword on the floor and the Ogre King looming). Their drawing order is set in each layer's window (**Bring forward** / **Send back**, LYR-45); the Layers list shows them in that order, the frontmost first. | Proposed |
| LYR-06 | **Starts shown:** a layer can be set to show as soon as its backdrop appears (the illusionary tree is simply part of the forest until it's dispelled). | Proposed |
| LYR-07 | **Saved with its backdrop:** in the world with the backdrop bar, and in every saved stage that has the backdrop. Removing a backdrop from the bar removes its layers (a saved stage keeps its own copy). What's showing at the moment isn't saved in stages; when the backdrop appears, its layers start as their *Starts shown* says. | Proposed |
| LYR-08 | **Limit:** up to 20 layers per backdrop; at 20, *Add layer…* is greyed out, with a tooltip saying to remove one first (as PAT-71l). | Proposed |

### The Layers list on a backdrop's thumbnail

| ID | Requirement | Status |
|---|---|---|
| LYR-10 | **Opened by resting the mouse on a backdrop's thumbnail** for **300 ms** (longer than the Filters, Effects and Ambience menus' 100 ms, so sweeping across the bar doesn't pop lists open): a drop-down right under the thumbnail, so a layer can be played with one move and one click, no small icon to hit. **Every** backdrop opens it, showing or not, so layers can be set up ahead of time; a backdrop with none shows just *+ Add layer…*. | Agreed |
| LYR-11 | **It stays out of the bar's other uses:** a click on the thumbnail (switching backdrops) or the start of a drag closes the list at once; double-clicking the active backdrop still hides it (PAT-71c). Moving off the thumbnail and the list closes it after the same short grace as the Filters list; the gap between them counts as inside. While the list is open, the thumbnail's name tooltip gives way to the list's heading. | Proposed |
| LYR-12 | **What's in it:** a heading *<Backdrop>: layers* with **⊘ Hide all** at its right; then one row per layer: a small thumbnail of its picture, its name, the play buttons **1× · pin · solo**, and **✎** (opens its window, LYR-40); then **+ Add layer…** (opens the window for a new layer on this backdrop). A row's pin is lit while the layer shows. **The list stays open** after a play button, so several can be played in a row (as PAT-67a). | Agreed |
| LYR-13 | **The play buttons,** like the Emotion list's (PAT-41b): **1×** shows the layer, plays its entrance cue, holds it for the time set in its window (default 5 s), then it leaves by itself with its exit cue (the Ogre King looming for a moment). **Pin** shows it and plays its entrance cue; it **stays until its pin is clicked again** (it leaves with its exit cue) or the backdrop changes. **Solo** hides every other showing layer of this backdrop (they fade out quietly, no exit cues, so cues don't pile up), then pins this one. | Agreed |
| LYR-14 | **Hide all** fades out every showing layer of this backdrop quietly (no exit cues); greyed out when none shows. | Agreed |
| LYR-15 | **A backdrop that isn't showing:** its list opens too, and **✎** and **+ Add layer…** work, so the cave's layers can be prepared while the forest is live; its play buttons and Hide all are greyed out, with the tooltip *Show this backdrop first* (a click never switches the scene by surprise). | Agreed |
| LYR-16 | **A layer with two pictures** (the door: *Closed* and *Open*) [Q1]: its row shows the picture that's showing (*Door: Closed*) and, on hover, a sub-list of its pictures, each with its own **1× · pin · solo** (like an effect's degrees in the Effects list). Playing the other picture crossfades to it, with that picture's cue. | Proposed |
| LYR-17 | **The mark on the thumbnail:** a backdrop with layers shows a small **layers icon** at its thumbnail's **bottom-right corner** (the Filters icon is top left, the entrance cue beside it, ⓧ top right, Ambience bottom left); it's lit with a count (▤2) while layers show. It only shows: the whole thumbnail opens the list. | Agreed |

### How a layer plays

| ID | Requirement | Status |
|---|---|---|
| LYR-20 | **Showing:** the layer comes in with its **entrance transition** (**Fade** by default; also **Dissolve** and **Cut**), with its Filters; **once it's in,** its **entrance cue** plays: its one-time Effects (PAT-67a), its picture effects set to **1×**, and its sound, together, once; its picture effects set to **pinned** start and keep going (LYR-30). The sound goes through the ambience channel at its own volume, the backdrop's loop dipping under it (as PAT-96a). | Proposed |
| LYR-21 | **Leaving** (its pin clicked again, or its 1× time up): its **exit cue** plays (Effects, picture effects, sound: the same kinds as the entrance cue) **as it starts to leave** with its **exit transition** (Fade by default), so the illusionary tree shimmers and chimes as it fades. Solo and Hide all leave quietly (LYR-13, 14). | Proposed |
| LYR-22 | **Where it's drawn:** between the backdrop and the floor bar and puppets: part of the scenery, the puppets in front (as a composed backdrop would be). A layer only shows with its own backdrop. | Proposed |
| LYR-23 | **A toggle: whether the backdrop affects the layer.** **On:** the layer sits inside the scenery, over the backdrop picture and under its Filters: a tint colours it, fog and rain drift in front of it, particles fly past it, Flashback or Underwater sway it with the scene (as if painted into the backdrop). **Off:** it sits above the scenery: clean and full-colour in front of a tinted or foggy backdrop, the rain falling behind it. Either way the whole-stage Effects (Earthquake, Jiggle, Shockwave and the flashes) reach it, as they reach the puppets. | Agreed |
| LYR-24 | **What the toggle covers:** the **backdrop's** Filters only; the layer's own Filters always reach it (they were chosen for it). **On by default** (it matches a composed backdrop). [Q3] | Proposed |
| LYR-25 | **A layer's Filters** are on while it shows, added on top of the backdrop's own: if the backdrop already has one of them, the layer's degree wins while it shows and the backdrop's returns after. The backdrop's Filters list doesn't change (its *On now* lists only the backdrop's). | Proposed |
| LYR-26 | **When the backdrop changes:** its showing layers leave with it (no exit cues); the new backdrop's layers start as their *Starts shown* says, with the backdrop (their entrance cues play with the backdrop's, after its transition, PAT-96). **Hide stage** hides every layer with the stage; at the next Go live the backdrop's layers start as set. | Proposed |

### Picture effects

| ID | Requirement | Status |
|---|---|---|
| LYR-30 | **Picture effects: 1× or pinned,** like the Emotion list's 1× and pin (PAT-41b): **1×** plays once, with the layer's entrance (or exit) cue; **pinned** starts with the entrance cue and repeats every few seconds until the layer leaves. Each has 1× and pin buttons beside it in the **Picture effects ▾** list (LYR-46). | Agreed |
| LYR-31 | **Gleam** [Q4] (the first picture effect): a bright shine that **follows the picture's edges and sweeps across it**, with a few star twinkles at its edges. On a cut-out (a transparent background) the edges come from the transparency, exactly; on a picture with a background, the module finds the edges in the picture itself, so the shine catches the blade rather than the whole rectangle (less exact; Soft edge helps). For the sword: **Gleam pinned**, so it catches the eye every few seconds while the party talks about it. | Agreed |
| LYR-32 | **Later picture effects:** **Glow** (a coloured aura: a cursed blade, a holy relic), **Float** (gently bobbing), **Pulse**. The same list can later be used on puppets (puppet effects, not built yet), chosen in Backstage's right panel. | Proposed |
| LYR-33 | **Code:** picture effects get a file of their own (`picture-fx.js`), separate from the backdrop's Filters and Effects (`backdrop-fx.js`), so puppets can use them later. | Proposed |

### The layer window

| ID | Requirement | Status |
|---|---|---|
| LYR-40 | **A window of its own** (a sub-form), like the face editor (PAT-46c) and the card designer. | Agreed |
| LYR-41 | **Title** *Layer: <name>* (*Layer: Sword*); for a new layer, *New layer* until it has a picture. Opened with **✎** on a layer's row, or **+ Add layer…** (which first asks for the picture: actor, item, file, upload or web address, LYR-04). | Agreed |
| LYR-42 | **Layout:** about **660 px wide**, not resizable, like the face editor: the preview at the left, the settings at the right, the buttons along the bottom. | Proposed |
| LYR-43 | **Preview:** the layer's **own backdrop** (showing or not) in the stage's shape, with the floor bar drawn, and the layer on it as LYR-23 says (the toggle changes it straight away). Effects aren't drawn here: **Try it on my screen** shows them (LYR-48). | Proposed |
| LYR-44 | **Picture and place:** its name (shown in the Layers list; from the actor, item or file), the picture, **Lined up with the backdrop** (for a picture the same size as the backdrop: nothing to place) or **Placed freely** (drag it in the preview, and a **Size** slider), kept relative to the backdrop's picture so it's the same spot of the painting on every screen size; **Soft edge** [Q2] (fades its edges so art that isn't a cut-out doesn't look like a pasted rectangle); **☑ The backdrop's filters affect it** (LYR-23), tooltip *On: the backdrop's tint, fog, rain and particles reach it, as if painted into the scene. Off: it stays clean in front of them.*; **Second picture…** adds the other state (LYR-16), each picture with its own name (*Closed*, *Open*) and its own cue. | Proposed |
| LYR-45 | **Order and copies:** **☐ Starts shown** (LYR-06), **Bring forward** / **Send back** (LYR-05), and **Copy to another backdrop…** (pick a backdrop from the bar; the layer is copied there with its cues and settings, each copy independent afterwards). | Agreed (Starts shown, order: Proposed) |
| LYR-46 | **Cues:** **Entrance** and **Exit** tabs, each with **Filters ▾** (the layer's, on while it shows; entrance only), **Effects ▾**, **Picture effects ▾** and **Ambience ▾**: the same lists as Backstage (LYR-50), each button showing what's chosen (*Effects: Earthquake (Tremor)*). Then the **transitions** (entrance and exit: Fade · Dissolve · Cut) and **1× holds for [5] s** (LYR-13). | Proposed |
| LYR-47 | **Caption** [Q6]: **☐ Show its name** under it, in the puppet cards' style (*Sword of the Silver Moon*). Off by default. | Proposed |
| LYR-48 | **Buttons:** **▶ Try it on my screen** plays it in and out (transitions, cues and picture effects) on the Stage Manager's screen only, as in Sneak Peek. **Remove layer** (with a confirmation), **Cancel** and **Save**. A change saved while it shows is used the next time it's played. | Proposed |

### The shared lists

| ID | Requirement | Status |
|---|---|---|
| LYR-50 | **Filters, Effects and Ambience become one shared piece,** like the Emotion list (PAT-44a, already shared by Backstage, the players' emoji button and cameos), used by **Backstage** (acting on the active backdrop, exactly as today) and the **layer window** (acting on the layer's cues). Same groups, icons, degrees, panels (PAT-67c/d), type-ahead search (PAT-67b) and filter sound switches (PAT-93) in both. **Picture effects ▾** is built with the same piece. | Agreed |
| LYR-51 | **Filters ▾ in the window:** a tick adds the filter to the layer at its degree (nothing changes on the stage); the top heading reads *On this layer* instead of *On now*. | Proposed |
| LYR-52 | **Effects ▾ in the window:** ▶ plays the effect **on the Stage Manager's screen only** (to try it); the clapperboard adds it to the cue being edited (entrance or exit) at that degree, as PAT-96. | Proposed |
| LYR-53 | **Ambience ▾ in the window:** clicking a sound or its clapperboard makes it the cue's sound (another replaces it; the lit one takes it off), with its own **volume** (default 80%), **Browse audio file…** and **None**, as PAT-96a. There's no loop here. | Proposed |
| LYR-54 | **Backstage's lists don't change** in look or behaviour; the existing Filters, Effects, Ambience and entrance cue tests must still pass. | Agreed |

### Screens

| ID | Requirement | Status |
|---|---|---|
| LYR-60 | **Live only,** like the Effects (PAT-67a): layers play while the stage is showing, and in **Sneak Peek** on the Stage Manager's screen only. While Stopped without Sneak Peek, **pin** and **solo** set what shows at the next Go live (as clicking a backdrop does, PAT-71c) and **1×** is greyed out (it plays on the live stage). **Frozen:** playing or hiding waits until Go live (as PAT-96). | Proposed |
| LYR-61 | **Showing is part of the stage:** a player who reloads (F5) or joins sees the layers that are showing (and a two-picture layer's current picture), with their Filters and pinned picture effects, but no cue replays. A 1× layer that's showing keeps its remaining time. | Proposed |
| LYR-62 | **Players' own switches:** with *Backdrop effects on this screen* off (PAT-67) a player sees the layers but no Effects, Filters or picture effects; with *Backdrop sound on this screen* off (PAT-90) they don't hear the cue sounds. | Proposed |

### Later phases

| ID | Requirement | Status |
|---|---|---|
| LYR-90 | **Animated layers:** a short looping video with a transparent background (WebM) as a layer: a flickering torch on the cave wall, a waterfall, a flag in the wind. Backdrops already play video, so this is a small step. Recommended as the next phase. [Q7] | Open |
| LYR-91 | **Moving layers:** a layer that slides across as it enters or leaves (a ship sailing past, a cart rolling in), using the backdrop slide transitions on one layer. [Q7] | Open |
| LYR-92 | **Backdrop states:** the door's two pictures (LYR-16) applied to a whole backdrop: *Day*, *Night* and *Burning* versions of the same forest, switched with one click, keeping its Filters, layers and ambience. [Q7] | Open |

## Scenarios

| # | Situation | Action | Result |
|---|---|---|---|
| S1 | The forest is live; its layer *Sword* (placed freely on the forest floor, Gleam pinned, a Twinkle sound) | Rest the mouse on the forest's thumbnail, click the Sword's **pin** | After 300 ms the list opens; the sword fades in, the twinkle plays and a gleam sweeps across the blade, then again every few seconds; its pin is lit and the thumbnail shows ▤1 |
| S2 | The sword is showing | Click its pin again | It fades out; the gleam stops |
| S3 | Sweeping the mouse across the backdrop bar without stopping | — | No list opens |
| S4 | A list is open | Click another backdrop's thumbnail | The list closes and that backdrop comes in |
| S5 | The forest's layer *Illusionary tree* (lined up, Starts shown; exit cue: Spirit swirl and a chime) | Switch to the forest | The forest comes in with the tree already part of it; nothing plays for the tree |
| S6 | The tree is showing | Click its pin | The wisps swirl and the chime sounds as the tree fades, revealing the passage painted behind it |
| S7 | The tavern's layer *Door* with two pictures, *Closed* (showing) and *Open* (entrance cue: a creak) | Hover the Door row, pin *Open* | It crossfades to the open door and the creak plays; the row reads *Door: Open* |
| S8 | The cave's layer *Ogre King* (Earthquake (Tremor), Red tint, a Roar; 1× holds 5 s) | Click his **1×** | His portrait fades in, the cave turns red, the stage shakes and the roar plays; after 5 s he fades out with his exit cue |
| S9 | The sword and the Ogre King are showing | Click the Illusionary tree's **solo** | The sword and the Ogre King fade out quietly; the tree shows with its entrance cue |
| S10 | Several layers showing | **Hide all** | They all fade out quietly |
| S11 | The cave has Fog; the Ogre King's toggle is **on** | Play him | The fog drifts in front of his portrait |
| S12 | The same, toggle **off**, and his layer has Red tint | Play him | He's clear of the fog but tinted red |
| S13 | The sword is showing in the forest | Switch to the cave | The sword goes with the forest; the cave's layers start as set |
| S14 | The forest is live; the cave isn't showing | Rest on the cave's thumbnail | Its list opens; ✎ and *+ Add layer…* work; its play buttons are greyed out (*Show this backdrop first*) |
| S15 | The cave has no layers yet | Rest on its thumbnail, *+ Add layer…*, search actors, pick the Ogre King | The layer window opens with the cave and his portrait on it |
| S16 | Stopped, no Sneak Peek, the forest active | Pin the sword | It's set to show at the next Go live; nothing on the players' screens; its 1× is greyed out |
| S17 | Frozen | Pin the sword, then Go live | Nothing until Go live; then it shows and its cue plays |
| S18 | Sneak Peek on | Play the sword | Only the Stage Manager sees it |
| S19 | The sword and the open door are showing | A player reloads (F5) | Both are there, the gleam going; no twinkle, no creak |
| S20 | A player with *Backdrop effects on this screen* off | The Ogre King is played | Sees his portrait; no tint, no shake |
| S21 | In the window | Drag the sword onto the forest floor, make it smaller, Save | On a wide screen and a small laptop it's on the same spot of the forest floor |
| S22 | In the sword's window | **Copy to another backdrop…**, pick the dungeon | The dungeon gets its own Sword layer with the same cues; changing one doesn't change the other |
| S23 | In the window, a square painting | Tick *Soft edge* | Its edges fade into the backdrop in the preview |
| S24 | In the window | **Try it on my screen** | The Stage Manager sees it come in and go out, with its cues; players see nothing |
| S25 | In the window, Effects ▾ | Earthquake › Tremor ▶ | Only the Stage Manager's screen shakes |
| S26 | — | Use Backstage's Filters, Effects and Ambience lists | They work exactly as before |

## Open questions

Each Proposed row above is written with the recommended answer.

| # | Question | Simple | Recommended |
|---|---|---|---|
| Q1 | The door's two states | Two separate layers (solo *Open* to replace *Closed*) | **One layer with two pictures**, each with its own play buttons in a hover sub-list |
| Q2 | Soft edge | Not offered (use cut-out art) | **Offered** (for art with a background) |
| Q3 | What the backdrop toggle covers, and its default | **All** Filters on screen (the backdrop's and the layer's) | **The backdrop's only**; **on** by default |
| Q4 | The shine's name (**Glint** is already Flash's first strength) | Keep *Glint* and rename Flash's first strength (*Spark*) | **Gleam** (nothing existing changes). Also possible: *Shine*, *Glisten* |
| Q5 | Search the world's items for a picture | Actors and files only | **Items too** (the sword from the Items directory) |
| Q6 | A caption under a layer | None | **A checkbox, off by default** |
| Q7 | Later phases to plan | None yet | **Animated layers next** (LYR-90); moving layers and backdrop states after |

## Dropped

| ID | Idea | Why |
|---|---|---|
| LYR-D1 | **Encounter cue:** a character's showcase, kept on the character and shown with a clapperboard on the puppet's tile (the first version of this plan). | It's a backdrop feature, and the same thing serves loot, illusions and doors, not only characters. |
| LYR-D2 | **Only one shown at a time.** | The door, the sword and a boss can be up together. |
| LYR-D3 | Names **set pieces**, **overlays**, **overlay cue**, **props**, **dynamic backdrops**; a window called **Layer cue**. | **Backdrop layers** chosen; backdrops keep their name; the window edits the whole layer (its cues are tabs in it). |
| LYR-D4 | **Free layers**, shown over any backdrop. | Layers are specific to their backdrop; *Copy to another backdrop…* covers reuse. |
| LYR-D5 | **A layers row** under the backdrop bar, with a tile per layer. | A list off each backdrop's thumbnail is closer to where layers belong and takes no room. |
| LYR-D6 | **A general Layers ▾ button** beside Filters, Effects and Ambience. | Layers belong to a backdrop, so their list comes off that backdrop's thumbnail. |
| LYR-D7 | Opening the list from a **small layers icon** only, or by **right-click**. | Playing a layer quickly shouldn't need hitting a 20 px icon; right-click is hidden. |
| LYR-D8 | A layer's play button **switching to its backdrop** when that backdrop isn't showing. | One click mid-scene would change the backdrop in front of everyone. |
| LYR-D9 | **Solo** playing the others' exit cues. | Several cues would pile up; they fade quietly. |
| LYR-D10 | Copy the Filters, Effects and Ambience lists' code into the window. | The two copies would drift apart the first time one changes. |
| LYR-D11 | No lists in the window: while it's open, Backstage's own lists edit the layer, with a banner. | During a live show a click could land on the layer instead of the stage, or the other way round. |

## Build phases (checklist)

- [ ] **1. The shared lists (LYR-50 to 54):** move Filters, Effects and Ambience out of Backstage into one shared piece; Backstage unchanged.
  - ✅ **Validate:** the Filters, Effects, Ambience and entrance cue tests pass; the lists look and work as before.
- [ ] **2. Layers on the stage (LYR-01 to 26, 60 to 62):** layers saved with their backdrop, the Layers list on the thumbnail (300 ms), 1× · pin · solo, Hide all, the thumbnail mark, transitions, entrance and exit cues, layer Filters, the backdrop toggle, two-picture layers, and the rules for Stopped, Frozen, Sneak Peek, reloads, backdrop changes and players' switches.
  - ✅ **Validate (GM + player):** scenarios S1 to S20.
- [ ] **3. The layer window and Add layer (LYR-04, 40 to 48, 51 to 53):** the picture sources (actors, items, files, upload, web address), preview, Lined up / Placed freely, Soft edge, the toggle, Starts shown, order, Copy to another backdrop, the cue tabs, transitions, 1× time, caption, Try, Remove, Save.
  - ✅ **Validate:** scenarios S21 to S26.
- [ ] **4. Picture effects (LYR-30 to 33):** the Picture effects list with 1× and pin, and Gleam.
  - ✅ **Validate:** S1 and S2 (the gleam on a cut-out and on a picture with a background).
- [ ] **5. Guide and tests:** a guide section with pictures, and a test suite covering the scenarios.
