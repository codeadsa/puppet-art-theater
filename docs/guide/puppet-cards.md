---
title: Puppet cards
nav_order: 5.5
---
<!-- {% raw %} (the Handlebars examples below use {{ }}, which the guide site would otherwise read as its own templating) -->

# Puppet cards

Every puppet stands on a small card in the floor bar. For most puppets it's just their name, as the old label was. For your **player characters**, the card can show live numbers from their character sheet (AC, HP with a bar, level and class, ability scores), on a background that fits your adventure.

![Two framed puppet cards on stage](assets/shots/cards-on-stage.webp)

## Choosing a design

A **design** is a whole card look: which lines it shows, its layout, its font and its background. Pick the one every player character's card uses in **Game Settings → Puppet Art Theater → Puppet Cards → Active puppet card design**.

The module comes with these built-in designs:

| Design | Shows |
|---|---|
| **Name only** (the default) | Just the name, exactly like the old label |
| **Name + HP bar** | The name and an HP bar with temp HP (any game system) |
| **Classic (PF2e)** / **Classic (D&D 5e)** | Name; AC, HP (with temp HP) and speed in three columns; an HP bar; level and class; a row of counters (PF2e: Focus Points, Dying and Wounded when above 0, Hero Points; D&D 5e: Inspiration, death saves at 0 HP, Exhaustion when above 0) |
| **Classic (Generic)** | Name and the token's two bars (any game system) |
| **Stat block (PF2e)** / **Stat block (D&D 5e)** | Classic, plus the six ability modifiers |
| **Compact (PF2e)** / **Compact (D&D 5e)** | Name; level and class; an HP bar with its numbers inside (a heart and 229/250, or 292+26/386 with temp HP); the counters. Classic without its AC / HP / Speed line |
| **Classic … / Compact … – Parchment & iron** / **– Slate & brass** | Classic or Compact, on a framed background |

Only player characters get the full card: a puppet whose token or actor has a player owner. NPCs and plain pictures always show just their name.

> **ℹ️ Note:** The card updates by itself as the character changes: damage, healing, a level-up, a new class.

## Who sees the numbers

**Full card shown to** decides who sees a player character's full card:
- **Everyone** (the default)
- **Only its owner and the GM**: other players see just the name.
- **Nobody (name only)**: everyone sees names only, the GM included.

> **⚠️ Watch out:** "Only its owner and the GM" hides the card in normal play, but Foundry sends every actor's data to every player's computer. A determined player could still read the numbers from the browser's developer console.

**Show puppet cards** is the master switch: off, no card shows at all, not even names. Each puppet can also hide its own card with **Hide puppet card** in Backstage's right panel.

## Where cards sit

The **Card position** setting puts the cards **on the stage, like subtitles** (the default): each card rests on the floor bar's top edge, in front of the bottom of its puppet, and every card sits on the same line. Or **in the floor bar**, under each puppet, with the bar growing to fit the design. Either way a card waits until its puppet has finished entering, then fades in; when the puppet leaves, its card fades out first.

## Card size

Cards grow and shrink with each screen, just like the puppets: they keep the same proportions on a laptop and on a 4K monitor.

If the text is too small (or too big) on your screen, change **Card size on this screen**. It's a personal setting: it changes only your own screen, not anyone else's.

> **💡 Tip:** A player on a small laptop (1366×768) may want about 1.4.

The floor bar grows by itself to fit the active design's tallest card, so puppets always stand on it and cards never cover their feet. It doesn't move when a line appears or hides mid-scene.

## The designer

Open **Game Settings → Puppet Art Theater → Puppet card designer** to make your own designs. The **?** button in its title bar opens the [template reference](puppet-card-templates.md).

![The Puppet card designer](assets/shots/card-designer.webp)

- **Design** (top): pick a design to edit. Built-in designs can't be changed, but you can edit one freely and **Save as new design…**.
  - **New** starts from Name only. **Duplicate** copies the design you're looking at, with your changes.
  - **Rename** and **Delete** work on your own designs. The active design can't be deleted: switch to another first.
  - **Export** saves the design as a small file. **Import** loads one, for example from another world or another GM.
- **Template** (left): what the card shows, one line per card line. See [Writing a template](#writing-a-template). **Upload icon…** beside it adds an image for a counter.
- **Look**: alignment, width, font size, font, text colour, text shadow and padding.
- **Preview** (right): the card, filled in for the character you pick, drawn as on a 1080p screen.
- **Background** (below): an image behind the card. See [Backgrounds](#backgrounds).
- **Save** keeps the design and leaves the designer open. **Save and make active** also switches every player character's card to it, and closes the designer. These buttons stay at the bottom of the window however much you scroll.

> **ℹ️ Note:** Exported files carry the background's file path, not the image itself. In another world, copy the image to the same path, or the card shows the dark box.

## Writing a template

A template is text with values in double braces, one line per card line. It uses **Handlebars**, the template language Foundry itself uses, plus short pieces in square brackets for icons, bars, counters and layout. This is the built-in *Classic (PF2e)*:

```
[large]{{name}}
[fa-shield] {{system.attributes.ac.value}} [|] [fa-heart] {{system.attributes.hp.value}}/{{system.attributes.hp.max}}{{#if system.attributes.hp.temp}} (+{{system.attributes.hp.temp}}){{/if}} [|] [fa-person-running] {{system.movement.speeds.land.value}}
[hpbar]
Level {{system.details.level.value}}{{#if class}}: {{class.name}}{{/if}}
[pips:system.resources.focus:img=…/focus-star.svg] [|] [pips:system.attributes.dying:img=…/skull.svg:hide0] [|] [pips:system.attributes.wounded:img=…/blood-drop.svg:hide0] [|] [pips:system.resources.heroPoints:img=…/d20.svg]
```

The essentials:

| Write | To get |
|---|---|
| `{{name}}` · `{{system.…}}` | The puppet's name · any value of the character |
| `{{#if …}} … {{/if}}` | Something only when a condition holds |
| `[fa-heart]` | A Font Awesome icon |
| `[hpbar]` | An HP bar, with temp HP as a light blue segment |
| `[bar1]` `[bar2]` | The token's Bar 1 / Bar 2 |
| `[pips:path:icon]` | A counter: one icon per point, the current number lit (add `:hide0` to show it only above 0) |
| `[\|]` | Columns: up to four on a line |
| `[large]` `[small]` · `[left]` `[center]` `[right]` · `[gap]` | Size or align a line · an empty line |

**Every piece, every rule and many examples are in [Puppet card templates: layout, features and rules](puppet-card-templates.md)**, which the **?** button in the designer's title bar opens.

> **💡 Tip:** A line that fills in as nothing is hidden, so a value a character doesn't have, or a condition that doesn't hold, leaves no gap. A template can read a character's values but never change anything.

### Counter icons

Counters draw one icon per point: lit in colour for the current number, the rest the same mid-grey. Every counter icon has the same thin black outline, so it reads on any background. Four icons come with the module, drawn for it: a two-tone purple **star** (Focus Points), a white **skull** (Dying, D&D 5e's failed death saves), a **blood drop** (Wounded) and a red **d20** (Hero Points).

For your own, **Upload icon…** (beside the template) uploads a JPG, PNG or SVG into your world's `puppet-cards` folder and writes `img=its-path` at the cursor, ready to use in a counter. PNG or SVG with a transparent background look best.

## Backgrounds

Click **Upload…** next to **Image** to upload a picture from your computer: it goes into your world's `puppet-cards` folder (so it travels with the world's backups) and becomes the background at once. To use an image already in Foundry, choose it with the file picker button beside it. No image means the dark box.

- **Fit: 9-slice (frames)** keeps a framed image's corners crisp however tall or wide the card gets: the image is cut into a 3×3 grid, the corners stay as drawn, the edges stretch, and the middle fills the rest. **Fit: Tile (textures)** repeats the image like wallpaper instead.
- **Frame size** is how big the corners are drawn (20 px on a 1080p screen by default). A card is never shorter than its corners.
- **Opacity** fades the image behind the text.

When you pick an image, the designer:
- **crops off a plain surround** (a wall or margin around the plate) automatically. **Undo crop** puts it back.
- **guesses where the corners end** and shows four pink slice lines over the image. Drag a line to correct it. With **Symmetric** ticked, the opposite line moves with it. **Guess again** starts over.

If no frame is found in the image, the designer suggests Tile.

> **💡 Tip:** Watch the one-line and four-line sample cards in the preview while you drag: if the corners look squashed or stretched on either, move the lines.

Two framed backgrounds come with the module: **Parchment & iron** and **Slate & brass**.

### Making a plate that slices well

Whether you draw it yourself or ask an AI image generator, a plate works best like this:

1. **Keep the ornaments in the corners:** all decoration (filigree, rivets, wax seals) inside the four corner squares, about 1/8 of the image width each.
2. **Keep the edges straight and even:** a plain band, line or rope along each side. **No ornament in the middle of the top or bottom edge**: it smears when stretched.
3. **Keep the middle plain:** evenly lit, with no vignette, no gradient and no text. The card's text goes here.
4. **Face it head-on:** no perspective, no shadow outside the frame, nothing cut off at the edges.
5. **Wide is best, about 2:1** (e.g. 1024×512). A square works too if its middle is plain.
6. **Fill the image edge to edge:** image generators rarely make real transparency. If a plain surround sneaks in anyway, the designer crops it off.
7. **Keep text and runes off the edges:** they shrink to texture on a card, but a plain band stretches better and is easier for the corner guess.

**A prompt to reuse** (swap the parts in brackets):

> A flat, front-facing UI nameplate frame for a fantasy game, [weathered parchment with dark iron corner brackets]. The frame fills the entire image edge to edge: no background, table, wall or margin around it. All ornamentation is confined to the four corners, each corner decoration fitting within a square about 1/8 of the image width. The top, bottom, left and right edges are simple, straight, uniform borders with no central ornaments, no text and no runes, suitable for stretching. The large centre area is a plain, evenly lit [parchment] surface with no text, no symbols, no vignette and no gradient. No perspective, no drop shadow, no text. 1024×512, high detail, game UI asset, 9-slice ready.

Theme ideas: *dark slate framed in aged brass, with blue gemstone corner pieces* · *polished brass with rivets* · *black iron with red wax seal corners* (villains) · *carved wood with vine corners* · *grey stone with runes in the corners* · *faded jade with gold corner caps*.

> **💡 Tip:** Pick a text colour that reads on the plate: dark text on parchment, light text (with **Text shadow**) on dark stone or slate.

<!-- {% endraw %} -->
