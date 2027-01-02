---
title: Going live and saved stages
nav_order: 11
---

# Going live and saved stages

Prepare behind the curtain, go live when you're ready, and keep whole scenes to play again.

![Where to find it in Backstage: the stage's name and icons in the title bar, and Freeze / Go live, Back and Next in the bottom panel.](assets/shots/where-stages.webp)
*Where to find it in Backstage: the stage's name and icons in the title bar, and **Freeze** / **Go live**, **Back** and **Next** in the bottom panel.*

---

## Stopped, Live and Frozen

The stage is always in one of three states, shown in Backstage's title bar:

| State | Players see | You can |
|---|---|---|
| **Stopped** | Nothing (the map). | Build and arrange freely. **Go live ▶** <img src="assets/icons/golive.png" alt="Go live button" height="22"> shows the stage. |
| **Live** | The stage, changing as you change it. | Change things live, **Freeze**, or **Hide** it. |
| **Frozen** | The stage exactly as it was when you froze it. | Change everything behind the curtain, then **Go live** (only the differences animate) or **Return to frozen** (back to what players see). |

- **Go live** never needs a backdrop or sound: on a combat map, the puppets simply appear over the map.
- Clicking a puppet's eye **never** puts the stage live; only **Go live** does (and the first-puppet setting).
- **Hide › Hide all** goes back to Stopped and changes nothing else, so Go live → Hide all → Go live comes back exactly as it was: backdrop, spotlights and the held speaker included.

### Freeze

**Freeze** (while live) <img src="assets/icons/freeze.png" alt="Freeze button" height="22"> lets you rework the scene without players seeing a thing:

- Players keep seeing the stage as it was. Animations already running carry on: the speaker keeps talking, an emotion finishes and holds.
- You change whatever you like: puppets, eyes, spots, the backdrop, emotions, spotlights.
- **Go live** changes the players' stage over **with transitions, animating only what's different**: the backdrop first, then puppets leave, move and enter, then spotlights and talk.
- **Return to frozen** goes back to the stage players see and ends the freeze. Any unsaved changes to the frozen stage are thrown away. If you loaded a different stage while frozen, its changes aren't lost: they stay as that stage's rehearsal (\*) *unsaved changes*, ready for later.

While frozen, **Hide all** still hides the stage at once (hiding wins over a freeze), and the changes you'd made become the stopped stage. **Hide puppets / Show puppets** also act on the players' stage at once.

> **ℹ️ Note:** A player who changes their own puppet's emotion while the stage is frozen is told the stage is frozen; the change is ignored. Their cameos still play.

## Sneak Peek

**Sneak Peek** (the masquerade mask, in the bottom panel while Stopped or Frozen) <img src="assets/icons/sneakpeek.png" alt="Sneak Peek button" height="22"> shows the stage **on your screen only**, faded and tagged *SNEAK PEEK (GM only)*. Check sizes, mirroring, labels and the backdrop before anyone else sees them. Transitions, emotions, talk and spotlights all play in it, and the ambience plays for you alone.

Switching Sneak Peek off is a cut: it goes at once. It switches itself off whenever the stage goes live.

## Saved stages

A **stage** is everything you built in Backstage, saved under a name: every puppet (with its spot, eye, label, mirror, spotlight and emotion), the backdrop row with each backdrop's filters and ambience, and which backdrop is on screen. Playing a stage brings back exactly that. Only the differences animate.

Stages are stored in a hidden, GM-only journal (*Puppet Art Theater: stages*), one page per stage, so Foundry's own backups and exports include them.

> **ℹ️ Note:** Not saved with a stage, because they belong to the moment: whether it's Stopped, Live or Frozen; Hide puppets; who's talking; a stopwatch's running clock (a stopwatch emotion is saved as no emotion); a waiting 1×; cameos.

### The current stage and its name

Backstage always works on a saved stage, named in its title bar: *Backstage – The tavern*. A new stage gets an automatic name (*Untitled*, *Untitled (1)*…) until you rename it: **click the name** to rename. Names are up to 50 characters, unique, and can't contain `[ ] { }`.

> **⚡ Shortcut:** Click the stage's **name** in Backstage's title bar to rename it.

### Rehearsals: unsaved changes

While **Stopped** or **Frozen**, your changes are a **rehearsal**: the stage's name shows a **\*** until you save.

| Title-bar icon | What it does |
|---|---|
| **Save** <img src="assets/icons/stage-save.png" alt="Save icon" height="18"> | Keeps the changes. |
| **New stage** <img src="assets/icons/stage-new.png" alt="New stage icon" height="18"> | A blank stage with an automatic name becomes the current one. |
| **Copy** <img src="assets/icons/stage-copy.png" alt="Copy icon" height="18"> | Saves the current stage, changes included, under a new name (as a sub-stage or a stage of its own) and switches to the copy. |
| **Revert to saved** <img src="assets/icons/stage-revert.png" alt="Revert to saved icon" height="18"> | Throws the changes away. |
| **Copy stage link** <img src="assets/icons/stage-link.png" alt="Copy stage link icon" height="18"> | Copies a link to this stage, to paste into a journal page. See [Stage links](#stage-links). |
| **Stage Manager** <img src="assets/icons/stage-list.png" alt="Stage Manager icon" height="18"> | Opens the list of every stage. |

- **Switching stages never asks and never loses anything.** Each stage keeps its own rehearsal, even through a reload.
- **Going live saves:** whenever a stage goes live, its rehearsal is saved into it.
- **While live, every change is saved as it happens**, so what players see is always the stage's saved version. A live stage never has a rehearsal.
- A player changing their own puppet's emotion isn't saved into the stage (that belongs to the session). An accepted **Request spotlight** is the GM's decision, so it is saved.

### Removing while live

**Remove puppets**, **Remove backdrops** and **Remove all** are drastic, so while **live** they never touch the saved stage. The stage first **branches** into a sub-stage, *The tavern – removed (1)*, and the removal happens there. The original stays as it was saved. (Removing emotions or spotlights doesn't branch: they're quick to redo.)

## The Stage Manager list

![The Stage Manager list with a running order and sub-stages](assets/shots/stage-manager.webp)

Open it from the **list icon** <img src="assets/icons/stage-list.png" alt="Stage Manager icon" height="18"> in Backstage's title bar. It lists every stage, with a search box and sortable columns:

| Column | Meaning |
|---|---|
| **#** | The **running order**: your session's scenes in order. |
| **Name** | With **\*** for unsaved changes. A red dot and **LIVE** mark the stage players are seeing. |
| **Backdrops · Puppets** | How many of each. |
| **Created · Last played · Last updated** | Shown as "how long ago"; hover for the full date. |

Each row's icons, left to right: **Go live**, **Load**, **Replace with current**, **Rename**, **Copy**, **Copy its puppets into the current stage**, **Sneak Peek**, **Copy stage link** and **Delete** (plus **Make a stage** on sub-stages). Icons a row doesn't offer leave a gap, so each sits in one column down the list: the live stage has no Go live or Replace.

- **Go live** puts that stage in front of players now, animating only the differences.
- **Load** makes it the current stage without players seeing it. While live, loading freezes the stage: players keep what they see until you **Go live** or **Return to frozen**.
- **Sneak Peek** shows that stage on your screen only, for 5 seconds (click) or for as long as you hold the button. Players see nothing, and Backstage doesn't switch.
- **Copy its puppets into the current stage** brings that stage's puppets (only puppets) into the one you're working on. Puppets already here keep their places.
- **Replace with current** overwrites that stage with the current one.

Above the list: **New stage**, **Delete selected** (tick rows first) and **Remove empty** (the broom: removes empty stages, except the current one, the live one and any with sub-stages).

> **⚡ Shortcut:** In the Stage Manager, **click** a row's mask icon to peek at that stage for 5 seconds, or **hold** it to peek for as long as you hold. **Esc** ends a peek early.

### Running order, Back and Next

**Drag** a row by its handle to reorder (while the list is sorted by # with no search text). Then **Back** and **Next** in Backstage's bottom panel step through your session: they go live with the previous or next stage. While frozen, they **load** it instead, so you can prepare the next scene while players still see this one. Each button names the stage it goes to.

Back and Next **skip sub-stages**: they're variants of a scene, not the next scene. On *Castle*, with *Castle – dusk* under it, Next goes to the stage after Castle's group. From a sub-stage, they go to the stage before or after its parent's group. At the start or end of the running order, the button greys out; it doesn't wrap round.

> **⚡ Shortcut:** While frozen, **Back** and **Next** load the stage instead of going live, so you can line up the next scene behind the curtain.

### Sub-stages

A stage can have **sub-stages**: variants grouped under it, like *Tavern – dark* and *Tavern – morning* under *Tavern* (one level only). They come from **Copy** (as a sub-stage) or from a branch when removing while live. They're numbered under their stage (3.1, 3.2…) and move with it. Back and Next skip them. Drag one out of its group, or use **Make a stage**, to make it a stage of its own.

## What happens to characters in both stages

When a stage goes live (or loads), its puppets are matched with the ones already there: the **same actor** (or, with no actor, the same picture) is the same character. A matched puppet **moves** to its new spot instead of leaving and coming back.

Its emotion:

| | The new stage has an emotion for it | The new stage has none |
|---|---|---|
| **NPC** | The new emotion plays. | By the setting *NPC emotion when a loaded stage has none*: **switch it off** (kept, so one click on its badge brings it back; the default) or **keep showing it**. |
| **Player's character** | The new emotion plays. | Its emotion keeps showing. |
| **Not in the previous stage** | The new emotion plays. | No emotion. |

After each Go live or Load, a short notice sums up what changed: *The tavern live (rehearsal saved): 2 moved, 1 entered, 3 left*.

A stage whose actor has been deleted still loads, using the picture it saved; a picture that no longer exists leaves that puppet out. You get a warning listing them. An actor's **current** portrait is used, so a new portrait shows.

## Stage links

A **stage link** puts a stage in any journal page, as a button that goes live with it. Write:

```
@Stage[The tavern]{Enter the tavern}
```

In view mode, the GM (only) sees it as a small button: **▶** goes live with the stage, **⇩** loads it, followed by the label (or the stage's name, without a label). **Shift+click** ▶ or the label to load instead. **Loading brings Backstage up** (or to the front) on that stage, with its name flashing gold for a moment so you can see it loaded; going live leaves Backstage alone, so your journal stays in view. A link to a stage that doesn't exist shows in red with ⚠. Players see nothing of it.

![A stage link in a journal page](assets/shots/stage-link.webp)

Renaming a stage offers to update every stage link to it.

> **⚡ Shortcut:** **Shift+click** a stage link (▶ or its label) to load the stage instead of going live.

### Copying a stage link

You don't have to type the link yourself. Click the **link icon** <img src="assets/icons/stage-link.png" alt="Copy stage link icon" height="18"> on a stage's row in the Stage Manager, or the one in Backstage's title bar for the stage you're working on: it copies `@Stage[The tavern]` straight away. Paste it into any journal page, where it shows the stage's name.

Want other words on the button? Add them in the journal, in braces after the name: `@Stage[The tavern]{Enter the tavern}`.

### Backdrop links

A **backdrop link** is a stage link that also picks the backdrop: `@Stage[Forest:Night_Scene.jpg]` goes live with the Forest stage **showing Night_Scene.jpg**, a night scene you can jump to from your notes. It shows as **▶ ⇩ Forest: Night_Scene.jpg**, and works like a stage link: **▶** goes live, **⇩** (or Shift+click) loads.

- **Copy one** with the **link icon** on a backdrop's thumbnail in Backstage (its left edge, between the Filters icon and the speaker; it shows while the mouse is on the backdrop). It copies the link for the stage you're working on.
- The backdrop appears straight away, in the same step as the stage: players never see the stage's old backdrop first. If you're already on that stage, only the backdrop changes.
- The **default backdrop**'s link says `default` (`@Stage[Forest:default]`) and always means whatever the default backdrop is in the module settings.
- If the stage no longer has that backdrop, the link shows red with ⚠; clicking it still brings up the stage, with its own backdrop, and says so.
- Renaming the stage updates its backdrop links too, when you let it update its stage links.

## Backups

Right-click the *Puppet Art Theater: stages* journal → **Export Data** saves every stage to a file; **Import Data** brings them all back (replacing what's there).
