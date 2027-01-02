---
title: Puppets and spots
nav_order: 5
---

# Puppets and spots

A puppet is any picture on the stage: an actor's portrait, a token's actor, or a plain image.

![Where to find it in Backstage: the six spot columns, where the puppets queue.](assets/shots/where-puppets.webp)
*Where to find it in Backstage: the six spot columns, where the puppets queue.*

---

## Adding a puppet

All of these are for the GM only.

| From | How |
|---|---|
| **A token on the map** | Right-click it; click **Add to stage** (masked-person-with-a-plus <img src="assets/icons/add-to-stage.png" alt="Add to stage icon" height="18">) in its HUD. With **Axeom HUD PF2e**, it's a row right after Target. Several tokens at once: see below. |
| **An actor sheet** | The masked-person-with-a-plus icon in the sheet's title bar. |
| **The Actors sidebar** | Right-click the actor; **Add to stage**. |
| **An image in a journal** | Rest the mouse on the image (view mode); the toolbar at its top has **Add to backdrop · Copy art path · Add to stage**. |
| **An image window** | Foundry's image popout (for example after clicking a sheet portrait) has the same three icons in its title bar. |
| **The Actor Lineup** | Rest the mouse on a token and click its masked-person-with-a-plus, or drag it onto a spot in Backstage. |
| **Quick Insert, the Actors sidebar or a compendium** | Drag a creature onto a spot in Backstage: it lands where the marker shows. A compendium creature is imported into your world first (the **Puppet Art Theater** actor folder). Items, loot and other non-creatures are refused. |
| **Backstage itself** | Rest the mouse on a spot and click the **+** tile at the top of its queue. |

The **+** tile opens **Add puppet** for that spot, with three ways in:

- **An actor:** type to search by name. It searches your world's actors first, then the actor compendiums (the system's bestiaries, modules' and your own), tagged with their compendium. Picking a compendium actor imports it into your world when you click Add, into an actor folder called **Puppet Art Theater**, so it works like any of your actors; picking it again later uses that same copy.
- **Browse Foundry Files…:** any image Foundry can reach.
- **Upload from this computer…:** the file goes into `worlds/<your world>/pat-puppets/`. A name that's already there gets a number; nothing is overwritten.

Puppets are still pictures: videos can't be puppets, because face detection needs a still image. Web addresses aren't accepted either, since most sites don't let other sites use their files. Save the picture first, then upload it.

### Which picture, which name

- A puppet made from an actor or token always uses the **actor's portrait**, never the token art (token art usually has a ring or border).
- Its **label** is the **token name**. From a token, that token's name; from a sheet or the sidebar, the actor's prototype token name. So a token renamed "Hooded Figure" shows as *Hooded Figure*, not the actor's real name.
- Labels **follow renames**: rename the token to "Lord Kestrel" for the reveal and the label changes on stage at once.
- Pictures **follow a new portrait**: change the actor's portrait and its puppets switch to it on stage at once, keeping their spot, label and settings. A puppet you added with a different picture of that character (from an image window) keeps its picture. The face is found again in the new picture; if you had placed the face by hand, place it again with **Mark the face**.
- A plain image has no label until you type one.

### Height

Puppets are all drawn the same height, so a dwarf would stand as tall as a human. The **Height** dropdown in the right panel lowers a shorter character: **Slightly shorter**, **Short** or **Very short** stand 10, 20 or 30% lower, their bottom hidden behind the floor bar (the card doesn't move). **Automatic** takes it from the size on the character's sheet in PF2e and D&D 5e: Small characters are Short, Tiny ones Very short. Dwarves are Medium in both systems, so set them to Slightly shorter. The height is kept on the character, so a new portrait keeps it, in every stage.

> **💡 Tip:** A disguised NPC shows its token name but its actor's portrait. Give such NPCs a disguised portrait, or a separate actor.

### No duplicates

A puppet is identified by its actor (or picture) **plus its label**. Adding something that's already on stage adds no copy: you get a short notice and the existing puppet flashes. To have two of the same actor (three goblins), give them different token names or labels.

## Spots and queues

The stage has **six spots** along the bottom of the screen, each in a fixed place. Empty spots leave a gap, and nobody moves or resizes when someone else enters or leaves.

- Each spot holds a **queue of up to four** puppets, so up to 24 can be lined up in Backstage, each one ready to have emotions applied or to be shown in the spot it is in.
- Only **one puppet per spot is visible** on stage at a time: the one with the **open eye** <img src="assets/icons/eye.png" alt="eye icon" height="18">.
- Opening another puppet's eye in the same spot, or double-clicking its thumbnail, swaps them, with transitions while live. That's how to cycle a crowd of speakers through one place.
- Clicking an open eye closes it, leaving that spot showing nobody.
- Double-clicking a thumbnail does the same as clicking its eye.

> **⚡ Shortcut:** **Double-click** a thumbnail to make that puppet visible; whoever was showing in its spot steps out. Double-click it again to hide it.

### Several tokens at once

Bring a whole group on in one go from the map:

1. Select the tokens: drag a box around them, or Shift+click each one.
2. Right-click **one of the selected tokens** (right-clicking a token that isn't selected picks just that one).
3. Click **Add to stage** in its HUD.

With several tokens selected, a small window asks what to do:

- **Add to existing \<name\> stage** (for example "Add to existing Tavern stage") puts them on the stage you're on, in the fill order, **switched off**, and leaves the stage as it is: a Stopped stage stays Stopped, a Live one stays Live. Arrange them, open the eyes you want, then go live. Tokens already on stage are skipped. One message says how it went, for example "Tavern: 4 added, 1 already on stage (Goblin)".
- **Show all in a new stage** makes a new stage with an automatic name (rename it by clicking Backstage's title), puts everyone on it **visible**, and goes live straight away, with no backdrop, so they stand in front of the map. The stage you were on keeps its changes. A stage shows one puppet per spot, so with more than six, the first six show and the rest wait behind them, switched off.

**Shift+click** Add to stage skips the question and goes straight to **Show all in a new stage**, for one token or several. The tooltip reminds you. With a single token, a plain click adds it straight away, as always.

The tokens are taken left to right by their place on the map, and each goes where the fill order puts it. This works the same from the Axeom HUD row and pf2e-hud's icon.

### Where a new puppet goes

New puppets place themselves:

1. While any spot is empty, the first empty one in the **fill order** is used. The setting **Fill order** offers two:
   - **Both edges first, then the middle fills in** (the default): 1, 6, 2, 3, 4, 5. The first two puppets take the edges, with a gap between them, and the middle fills in from the left.
   - **Left to right:** 1, 2, 3, 4, 5, 6.
2. Once every spot has a puppet, new ones queue **left to right**, carrying on from where the last one went.
3. Each spot's queue **builds upward**: the first puppet sits at the bottom of the column.
4. A new puppet's eye starts **closed**, so nothing appears until you open it. The exception: when **nobody is showing** (no puppet on the stage has its eye open), the puppets you add open their eyes, one per spot, and the stage goes live, while **Show newly added puppets when nobody is showing** is on (the default). From a Stopped stage they come up in front of the map, not an old backdrop; on a Live stage, the backdrop on screen stays.

> **💡 Tip:** Setting up behind a live backdrop? **Pause** the show first. Players keep seeing the stage as it was, and nothing you add reaches them until you resume.

### Arranging

**Drag** a thumbnail to any spot and any place in its queue. A marker shows where it will land.

- A full spot (four) refuses puppets from other spots: the marker turns red. Reordering within a full spot is fine.
- Moving a puppet whose eye is open to another spot keeps it shown: whoever was shown in the new spot steps out. While live, it leaves its old spot and enters the new one.
- A puppet with a closed eye moves silently.

> **⚡ Shortcut:** Drag a token from the **Actor Lineup** straight onto a spot in Backstage to choose exactly where it goes.

## The puppet's own settings

Select a puppet (click its thumbnail); the right panel shows:

- **Mirror:** flips the picture left to right, for example so a character faces the middle of the stage.
- **Label:** the name on the puppet's card. Empty means the automatic name (the token name). Typing makes it your own, which no longer follows token renames.
- **Hide puppet card:** hides just this puppet's card. (The module setting **Show puppet cards** switches all cards off.) See [Puppet cards](puppet-cards.md).
- **Half body**, **Face features**, **Mark face… / Adjust face…:** see [Faces and emotions](faces-emotions.md).

> **⚡ Shortcut:** **Click a puppet on the stage** to select it in Backstage: its thumbnail flashes and the right panel shows it.

## How puppets look on the stage

- **Size:** puppets are drawn up to **Puppet max height** (a setting, 40% of the screen height by default), keeping their shape. A very wide picture is drawn smaller so it fits its spot.
- **Floor bar:** a dark bar along the bottom (64 px) that the puppets stand on; their [cards](puppet-cards.md) sit inside it. It grows by itself when the active card design needs more room.
- **Raise the stage on this screen:** each player (and the GM) can move the floor bar and puppets up or down on their own screen: higher so a toolbar along the bottom doesn't cover them, lower if there is none. While you drag the slider, an example of your character shows the height.
- **Cut-out edge** (Backstage's bottom panel), for art with a transparent background:
  - **Dark outline:** a soft dark halo all the way round;
  - **Rim light** (the default): a warm rim along the top and left edges, like a spotlight from the top left;
  - **Bokeh:** the backdrop right around the figure goes out of focus, like a camera focusing on the puppet;
  - **None.**

## Transitions

Puppets **enter, move and leave** with the **Puppet transition** chosen in the bottom panel:

| Transition | Looks like |
|---|---|
| **Slide** | Slides in from the nearer edge (spots 1–3 from the left, 4–6 from the right) and back out the same way. |
| **Fade** | Fades in and out. |
| **Rise** | Rises up from below the bottom edge and sinks back down. |
| **Pop** | Grows in with a slight overshoot; shrinks away. |
| **Walk up** | Walks in from the distance with a little waddle; walks away to the other side. |
| **Flip** | Flips up like a pop-up book page, hinged at its bottom edge; flips down flat to leave. |
| **Cut** | Appears and goes at once. |
| **Random** | A different real transition each time (never Cut), the same on every screen. |

**Speed:** Very slow, Slow, Normal or Fast. Each transition's own length, and the Very slow, Slow and Fast speeds, are module settings.

## Hiding and removing

- **Hide › Hide puppets:** <img src="assets/icons/btn-hide.png" alt="Hide button" height="22"> no puppet is drawn, but every spot and eye is kept; the menu item then reads **Show puppets**. Rest on it for **NPCs · All**: hide only the NPCs (puppets whose actor has no player owner; plain pictures count as NPCs) or everyone. While puppets are hidden, Backstage writes *Puppets hidden* across the spots. The choice is kept through Hide all and saved with the stage, and the Hide menu is there while Stopped too, so you can always show them again before going live.
- **Hide › Hide all:** the whole stage goes for everyone. Nothing else changes, so the next Go live brings it all back.
- **The red ⓧ** <img src="assets/icons/remove.png" alt="red ⓧ icon" height="18"> removes one puppet, without asking. If it was on screen, it leaves with its transition.
- **Remove › Puppets** removes every puppet (it asks first). Rest on it for **NPCs · All**: NPCs only keeps the players' characters in their spots.
- **Remove › Remove all** removes every puppet and backdrop and hides the stage.

> **ℹ️ Note:** While the stage is **live**, Remove puppets, Remove backdrops and Remove all never change the saved stage: the stage first branches into a sub-stage ("The tavern – removed (1)"), and the removal happens there. See [Saved stages](stages.md#removing-while-live).
