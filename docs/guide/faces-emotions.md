---
title: Faces and emotions
nav_order: 6
---

# Faces and emotions

Puppets come alive: they blink, their mouths move as they talk, and emotions are drawn right onto their faces.

![Where to find it in Backstage: the right panel, for the selected puppet: its Emotion list, the face checkboxes and Adjust face….](assets/shots/where-faces.webp)
*Where to find it in Backstage: the right panel, for the selected puppet: its **Emotion** list, the face checkboxes and **Adjust face…**.*

---

| Example emotions playing on a puppet |
|:---:|
| ![Pagma playing Rage, Confused, Beaming and Love](assets/media/pagma-emotions.webp) |

## Face detection

When a puppet is added, the GM's computer looks for its face in the picture: the eyes, brows and mouth. It uses Google's MediaPipe face model, which is **shipped inside the module**, so it works offline and runs no outside code. The result is saved per picture, so each picture is only checked once, ever, and players never run detection themselves.

With a face found, the puppet gets:

- **Idle blinking** every few seconds, each puppet on its own beat;
- a **talking mouth** during its talk animation;
- **face expressions**: the emotion drawn on its own face (heart eyes, angry brows, tears…), scaled, tilted and mirrored with it;
- the **half-body zoom** (see below).

When no face can be read, the module still tries to find the **head**: first from the body's pose, then (for cut-out art) from the top of the figure. A head is enough for the half-body zoom and for placing emotion effects and the speech bubble, but not for face drawings. The right panel says what was found:

| The right panel says | What you get |
|---|---|
| Face features and Half body checkboxes, **Adjust face…** | A face was found (automatically or by hand): everything works. |
| A note on how the head was found, **Mark face…** <img src="assets/icons/markface.png" alt="Adjust face button" height="22"> | Only a head: half-body zoom and effects by the head, no face drawings. |
| "No face found in this picture." **Mark face…** | Nothing: effects go at the top of the picture. |
| "Looking for a face…" | Still checking. |

> **ℹ️ Note:** Stylised art, animals and masked faces often aren't found automatically. That's what Mark the face is for.

## Mark the face

![The Mark the face window with its three markers](assets/shots/mark-face.webp)

**Mark face…** (or **Adjust face…**) in the right panel opens a window with the picture and three markers: **L** (the picture's left eye), **R** (its right eye) and **M** (the mouth). Drag each onto the middle of its feature.

- **Eyes:** **Both**, **Facing left**, **Facing right** or **One (in the middle)**. For a side view, pick the way the face looks (a dragon with its snout to the right is **Facing right**); for a character with one eye in the middle (a cyclops), pick **One**. Only one eye marker then stays, lettered **E**, plus the mouth. The puppet then blinks with that one eye, and emotions draw only on it: the hidden eye gets no lid, brow or tear, and on a side view the mouth is drawn narrower, turned the way the face looks. Side views facing well to one side are usually recognised by themselves; the right panel then says "Side view, facing right: one eye is drawn on", and **Adjust face…** changes it if it's wrong.
- **Try it:** pick an expression (Mad, Happy, Rage, Love…) to see it drawn on the picture the way the stage will show it, at the half-body zoom. **Back to editing** returns to the markers.
- **Save** keeps the face. It's saved for that picture, so every puppet using it, and every player's screen, uses it from then on, and automatic detection never replaces it.
- **Reset** puts the markers back; **Back to automatic** forgets the hand-placed face and checks the picture again.
- If detection had already framed the picture for the half-body zoom, marking the face by hand keeps that zoom: the markers only move the eyes and mouth. For a picture you marked before this, use **Back to automatic** and then mark it again.

> **⚡ Shortcut:** **Tab** picks the next marker and the **arrow keys** nudge it one pixel (**Shift**: five); a magnifier shows the picture around it. The **mouse wheel** zooms (up to 8×), dragging the background moves a zoomed picture, and a **double-click** fits it again.

## Half-body zoom

Full-body art is shown from just above the head to about the waist, centred on the face, so faces are big enough to read. Busts and half-body pictures are left as they are. Switch it off for one puppet with its **Half body** checkbox, or for everyone with the setting **Auto-zoom to half-body portrait**.

**Zoom:** art styles differ, so the same rule can leave one character's head small and another's big. With **Half body** ticked, the **Zoom** slider under it (50–250%) zooms that picture's frame in or out around the head, live on your screen while you drag (use Sneak Peek to do it privately); letting go saves it for everyone. It belongs to the picture, so every puppet and saved stage using it follows. Set each picture so everyone's bust is the same size; the reset button goes back to the automatic frame.

## Emotions

Every puppet can show an **emotion**: a badge on its thumbnail, an effect by its head (an anger vein, dizzy stars, a mushroom cloud for Rage…), a face expression, a tint and a motion. Choosing an emotion plays its effect **three times**, then the puppet settles into the emotion's **held pose**, which stays while the emotion is on. (Sigh is the exception: one slow breath.)

### The emotion list

Open it from the selected puppet's **Emotion** button in Backstage's right panel, or from the **emoji button <img src="assets/icons/emoji-button.png" alt="emoji button" height="22">** that appears at the top left of a puppet on the stage while your mouse is over it.

**No emotion** comes first, then the emotions A to Z. Stronger versions of one emotion share a row; rest on the row to open them, mildest to strongest:

| Row | Mildest → strongest |
|---|---|
| **Anger** | Annoyed · Mad · Anger · Rage |
| **Confused** | Confused · Dizzy |
| **Disgust** | Cringe · Disgust |
| **Happy** | Happy · Beaming · Laugh · Side-splitting |
| **Idea** | Thinking · Monocle · Idea |
| **Love** | Blush · Admire · Love · Starstruck |
| **Sad** | Sad · Cry · Bawling |
| **Sick** | Unwell · Woozy · Sick · Puke |
| **Surprise** | Surprise · Shock |
| **Tired** | Tired · Sleep |
| **Worried** | Sweat · Worried · Fear |
| On their own | Emotional · Naughty · Sigh · Smug · Tease (Akanbe) · Unamused |

Type to search: other words work too (*furious* finds Rage, *eww* finds Disgust).

> **⚡ Shortcut:** Rest the mouse on a puppet **on the stage** and click the emoji button at its top left to change its emotion without going to Backstage.

### How long it lasts: pin, stopwatch, 1×

Each emotion has three small buttons beside its name:

| Button | What it does |
|---|---|
| **Pin** | Keeps the emotion until you change it. |
| **Stopwatch** | Holds it for **Timed emotion length** (30 s by default), then back to no emotion. The time counts from when it first appears on the live stage, so it can't run out unseen. |
| **1×** | Plays it once, then the puppet goes back exactly as it was. Nothing is saved. |

**Clicking the emotion's name** is the same as **1×**. If the puppet isn't on screen (the stage is stopped, or its eye is closed), there's nothing to play it on, so the name click keeps the emotion instead.

An emotion set on a puppet that isn't on screen waits: its three plays run when the puppet first appears. The puppet arrives already wearing the emotion's face and tint.

> **⚡ Shortcut:** **Click an emotion's name** to play it once (1×): the quickest reaction, and nothing is saved.

### The emotion badge

The badge at the top of the thumbnail <img src="assets/icons/badge.png" alt="emotion badge" height="18"> is the puppet's **emotion switch**. Click it to **hide** the emotion: everything goes, but the chosen emotion is kept and the badge greys out. Click again to show it; it plays again. While it's hidden, nothing shows on that puppet by any route: choosing another emotion just changes which one is waiting, with a reminder.

> **⚡ Shortcut:** **Click the badge** on a thumbnail to hide the puppet's emotion without losing it; click again to bring it back.

### Removing emotions

**Remove › Emotions** in the bottom panel clears every puppet's emotion; rest on it for **NPCs** to keep the players' characters' emotions.

## Face settings

All in [Settings](settings.md#face):

- **Face features:** the master switch. Off: no detection, nothing loaded, no face drawings, no half-body zoom.
- **Face expressions on the puppet's face**.
- **Mouth flap during the talk animation:** None, Mouth only (default) or Mouth + blinking.
- **Idle blink**.
- **Auto-zoom to half-body portrait**.
- **Timed emotion length (sec)**.
