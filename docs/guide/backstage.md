---
title: Backstage
nav_order: 4
---

# Backstage

Backstage is the Stage Manager's window. Everything on the stage is prepared and run from here. Players never see it.

---

![Backstage with six puppets and a row of backdrops, its parts numbered](assets/shots/backstage-overview.webp)

1. **Title bar:** the stage's state and the saved stage you're working on.
2. **Backdrop row:** the backdrops waiting to be shown.
3. **Backdrop controls:** backdrop transition and speed, then **Ambience · Filters · Effects** for the backdrop on screen.
4. **Puppet spots:** six columns, one per place on the stage, each with its queue of puppets.
5. **Right panel:** settings for the selected puppet.
6. **Bottom panel:** settings and buttons for the whole stage.

## Opening it

- Press **B** (GMs only; change the key in **Configure Controls → Puppet Art Theater**). The key opens Backstage, brings it to the front when another window covers it, and closes it when it's already the front window.
- Or click the **theatre-masks** <img src="assets/icons/masks.png" alt="theatre-masks button" height="18"> button in the token controls.
- Adding anything to the stage (a puppet or a backdrop) opens it too, so the next step is right there.

Backstage remembers its size and place. If it was open when you reloaded the page, it opens again. It can be detached into its own window, but dragging tokens from the Actor Lineup into it only works while it's inside Foundry's main window.

> **⚡ Shortcut:** Press **B** anywhere to open Backstage, bring it to the front, or close it.

## 1. The title bar

- **Status pill:** **Stopped** (players see nothing), **Live** (players see the stage) or **Frozen** (players see the stage as it was when you froze it).
- **Stage name:** the saved stage you're working on, for example *Backstage – The tavern*. A **\*** after the name means unsaved changes (a *rehearsal*). Click the name to rename the stage.
- **Stage icons**, right after the name: **Save** <img src="assets/icons/stage-save.png" alt="Save icon" height="18">, **New stage** <img src="assets/icons/stage-new.png" alt="New stage icon" height="18">, **Copy** <img src="assets/icons/stage-copy.png" alt="Copy icon" height="18">, **Revert to saved** <img src="assets/icons/stage-revert.png" alt="Revert to saved icon" height="18">, **Copy stage link** (for a journal page) <img src="assets/icons/stage-link.png" alt="Copy stage link icon" height="18"> and **Stage Manager** <img src="assets/icons/stage-list.png" alt="Stage Manager icon" height="18"> (the list of every saved stage). See [Saved stages](stages.md#saved-stages).

The name and icons never start a window drag, so a slightly shaky click still counts. Drag the window by the rest of the bar.

> **⚡ Shortcut:** Click the stage's **name** in the title bar to rename it.

## 2. The backdrop row

Up to **twenty** backdrops (the default backdrop counts as one), each a small 16:9 thumbnail.

- **Click** a backdrop to make it the active one; **double-click** the active one to hide it (the map shows again).
- **Drag** to reorder the sequence of backdrops as you see fit.
- To **remove** a backdrop, click its red **ⓧ** <img src="assets/icons/remove.png" alt="red ⓧ icon" height="18">.
- The leftmost backdrop with a pin <img src="assets/icons/bd-pin.png" alt="pin icon" height="18"> is the **default backdrop** (a module setting). It can't be removed or moved.
- The dashed **+** tile <img src="assets/icons/bd-add.png" alt="add backdrop tile" height="24"> adds a backdrop from Foundry's files or your computer.
- Small icons on a thumbnail: **top left** the Filters icon <img src="assets/icons/bd-filters.png" alt="Filters icon" height="18"> (red and blue coloured-glass circles) when the backdrop has filters, **bottom left** a speaker <img src="assets/icons/bd-ambient.png" alt="speaker icon" height="18"> when it has ambience. Clicking either icon will toggle that backdrop feature on or off.

More in [Backdrops and the Actor Lineup](backdrops.md).

> **⚡ Shortcut:** **Double-click** the active backdrop to hide it, and the map shows again. Click any other backdrop to change to it.

## 3. Backdrop controls

At the right end of the backdrop row:

- **Backdrop transition** and **Backdrop speed** dropdowns (how backdrops change over).
- **Ambience** <img src="assets/icons/btn-ambience.png" alt="Ambience button" height="22">: a looping sound for the backdrop on screen. See [Sound](sound.md).
- **Filters** <img src="assets/icons/btn-filters.png" alt="Filters button" height="22">: weather, creatures, colour and other moods for the backdrop on screen. See [Filters and Effects](filters-effects.md).
- **Effects** <img src="assets/icons/btn-effects.png" alt="Effects button" height="22">: one-time effects (lightning, earthquake, blood…) that play once for everyone.

Each opens a list when you rest the mouse on it for a moment, or click it.

> **⚡ Shortcut:** Rest the mouse on **Ambience**, **Filters** or **Effects** for a moment to open its list; no click needed. **Esc** closes it.

## 4. The puppet spots

Six columns, one per spot on the stage, numbered 1 to 6 from the left. Each spot holds a **queue** of up to four puppets; only one per spot is on stage at a time.

![One puppet thumbnail with its corner icons](assets/shots/thumbnail-icons.webp)

Each puppet thumbnail has:

| Where | Icon | What it does |
|---|---|---|
| Top left | **Eye** <img src="assets/icons/eye.png" alt="eye icon" height="18"> | Open eye: this puppet is the one shown in its spot. Click to show or hide the puppet. |
| Top centre | **Emotion badge** <img src="assets/icons/badge.png" alt="emotion badge" height="18"> | Shows the puppet's emotion. Click to hide the emotion (it's kept) or show it again. |
| Top right | **Red ⓧ** <img src="assets/icons/remove.png" alt="red ⓧ icon" height="18"> | Removes the puppet from the stage. |
| Bottom left | **Spotlight** <img src="assets/icons/spotlight.png" alt="spotlight icon" height="18"> | Keeps this puppet bright while the others dim. Several puppets can share the spotlight, dimming all the others. |
| Bottom right | **Talk** <img src="assets/icons/talk.png" alt="talk icon" height="18"> | Holds the talk animation on this puppet. |

> **ℹ️ Note:** Toggle a puppet's **Talk** icon on, then rest the mouse on a different puppet to switch the talk animation to it for a moment. Moving the mouse off instantly gives the talk back to the puppet whose Talk icon is on.

And with the mouse:

| Action | Result |
|---|---|
| Rest the mouse on it | It talks while the mouse stays (after a short delay). |
| Click | Selects it: the right panel shows its settings. |
| Double-click | Toggles the eye icon along with showing or hiding the puppet on stage. |
| Drag | Moves it to another spot or place in a queue. |

Resting the mouse on a spot with room shows a **+** tile at the top of its queue, to add a puppet straight into that spot. See [Puppets and spots](puppets.md).

> **⚡ Shortcut:** **Double-click** a puppet's thumbnail to make it visible (or hide it again): the same as clicking its eye.<br>**Shift-click** a hidden puppet's talk icon for a solo: it's shown and talking, and every other puppet is hidden.<br>**Click a puppet on the stage** to select it here.

## 5. The right panel

Settings for the selected puppet:

- **Where it came from:** for an actor, its true name as a link that opens its sheet.
- **Emotion:** the emotion list (see [Faces and emotions](faces-emotions.md)).
- **Mirror:** flips the picture left to right.
- **Label** and **Hide puppet card:** the name on the puppet's [card](puppet-cards.md), and hiding that card.
- **Face features** and **Half body:** whether the face drawings and the half-body zoom are used for this puppet, with a note saying what was found in the picture.
- **Mark face… / Adjust face…:** <img src="assets/icons/markface.png" alt="Adjust face button" height="22"> place the eyes and mouth by hand.

## 6. The bottom panel

![Backstage's bottom panel while the stage is live](assets/shots/bottom-panel.webp)

From left to right. Only the buttons that make sense in the current state are shown.

| Button | What it does |
|---|---|
| **Go live ▶** <img src="assets/icons/golive.png" alt="Go live button" height="22"> | Puts the stage in front of players (while Stopped or Frozen). Its second line names the stage that will go live. |
| **Sneak Peek** <img src="assets/icons/sneakpeek.png" alt="Sneak Peek button" height="22"> | Shows the stage on your screen only, faded, while Stopped or Frozen. |
| **Hide** menu <img src="assets/icons/btn-hide.png" alt="Hide button" height="22"> | **Hide puppets** (puppets go, the backdrop stays) or **Hide all** (the whole stage goes; nothing is lost). It's there in every state: while Stopped it has just **Hide puppets / Show puppets**, so you can bring hidden puppets back, or hide the NPCs before going live. |
| **Freeze** <img src="assets/icons/freeze.png" alt="Freeze button" height="22"> | While Live: players keep what they see while you change things behind the curtain. |
| **Return to frozen** | While Frozen: goes back to the stage players see and ends the freeze. Any unsaved changes to the frozen stage are thrown away; another stage you loaded keeps its changes as a rehearsal (\*) *unsaved changes*. |
| **Back · Next** | The previous or next saved stage in your running order. The running order is the **#** order of the stages in the Stage Manager list (drag rows there to change it). |
| **Remove** menu <img src="assets/icons/btn-remove.png" alt="Remove button" height="22"> | **Emotions · Spotlights · Puppets · Backdrops · Remove all**. The first three can target **NPCs** only. |
| **Mute players** | For this session: stop players' **Talk**, **Emotions**, **Requests** or **Cameos**. See [A theatrical guideline on how to be a great actor](players.md#a-note-for-the-stage-manager). |
| **Puppet transition · Speed** | How puppets enter and leave, and how fast. |
| **Cut-out edge** | An edge for art with a transparent background: None, Dark outline, Rim light or Bokeh. |

The Hide and Remove menus open when you rest the mouse on them, and close when you leave, choose, press Esc or click elsewhere. Removing puppets, backdrops or everything asks first; removing emotions or spotlights doesn't (they're quick to redo).

> **⚡ Shortcut:** Rest the mouse on **Hide** or **Remove** to open them. In the Remove menu, click **Emotions**, **Spotlights** or **Puppets** for everyone, or rest on them and pick **NPCs**.

## Search in the lists

Every list that opens from Backstage (Emotion, Filters, Effects, Ambience) has a search box at the top, ready for typing. From three letters it filters as you type, matching names and other words for them: *peeved* finds **Annoyed**, *storm* finds **Rain** and **Thunderstorm**. **↑ / ↓** and **Enter** pick a result.

> **⚡ Shortcut:** When a list opens, just start typing: the search box already has the focus. **↑ / ↓** and **Enter** pick a result; **Esc** closes the list.
