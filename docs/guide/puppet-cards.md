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
| **Name + HP bar** | The name and an HP bar (any game system) |
| **Classic (PF2e)** / **Classic (D&D 5e)** | Name; AC, HP and speed in three columns; an HP bar; level and class; counters (PF2e: Focus Points, Dying, Wounded, Hero Points; D&D 5e: Inspiration, death saves at 0 HP, Exhaustion) |
| **Classic (Generic)** | Name and the token's two bars (any game system) |
| **Stat block (PF2e)** / **Stat block (D&D 5e)** | Classic, plus the six ability modifiers |
| **Classic … – Parchment & iron** / **– Slate & brass** | Classic, on a framed background |

Only player characters get the full card: a puppet whose token or actor has a player owner. NPCs and plain pictures always show just their name.

> **ℹ️ Note:** The card updates by itself as the character changes: damage, healing, a level-up, a new class.

## Who sees the numbers

**Full card shown to** decides who sees a player character's full card:
- **Everyone** (the default)
- **Only its owner and the GM**: other players see just the name.
- **Nobody (name only)**: everyone sees names only, the GM included.

> **⚠️ Watch out:** "Only its owner and the GM" hides the card in normal play, but Foundry sends every actor's data to every player's computer. A determined player could still read the numbers from the browser's developer console.

**Show puppet cards** is the master switch: off, no card shows at all, not even names. Each puppet can also hide its own card with **Hide puppet card** in Backstage's right panel.

## Card size

Cards grow and shrink with each screen, just like the puppets: they keep the same proportions on a laptop and on a 4K monitor.

If the text is too small (or too big) on your screen, change **Card size on this screen**. It's a personal setting: it changes only your own screen, not anyone else's.

> **💡 Tip:** A player on a small laptop (1366×768) may want about 1.4.

The floor bar grows by itself to fit the active design's tallest card, so puppets always stand on it and cards never cover their feet. It doesn't move when a line appears or hides mid-scene.

## The designer

Open **Game Settings → Puppet Art Theater → Puppet card designer** to make your own designs.

![The Puppet card designer](assets/shots/card-designer.webp)

- **Design** (top): pick a design to edit. Built-in designs can't be changed, but you can edit one freely and **Save as new design…**.
  - **New** starts from Name only. **Duplicate** copies the design you're looking at, with your changes.
  - **Rename** and **Delete** work on your own designs. The active design can't be deleted: switch to another first.
  - **Export** saves the design as a small file. **Import** loads one, for example from another world or another GM.
- **Template** (left): what the card shows, one line per card line. See [Writing a template](#writing-a-template).
- **Look**: alignment, width, font size, font, text colour, text shadow and padding.
- **Preview** (right): the card, filled in for the character you pick, drawn as on a 1080p screen.
- **Background** (below): an image behind the card. See [Backgrounds](#backgrounds).
- **Save** keeps the design. **Save and make active** also switches every player character's card to it.

> **ℹ️ Note:** Exported files carry the background's file path, not the image itself. In another world, copy the image to the same path, or the card shows the dark box.

## Writing a template

A template is text with values in double braces. It uses **Handlebars**, the template language Foundry itself uses, plus a few short pieces in square brackets.

```
[large]{{name}}
[fa-shield] {{system.attributes.ac.value}} [|] [fa-heart] {{system.attributes.hp.value}}/{{system.attributes.hp.max}} [|] [fa-person-running] {{system.movement.speeds.land.value}}
[hpbar]
Level {{system.details.level.value}}{{#if class}}: {{class.name}}{{/if}}
```

| Write | To get |
|---|---|
| `{{name}}` | The puppet's name (its token name, or the name you typed in Backstage) |
| `{{actor.name}}` | The actor's own name |
| `{{system.…}}` | Any value of the character. The paths depend on the game system (see below). |
| `{{#if …}} … {{else}} … {{/if}}` | Something only when a condition holds, e.g. `{{#if (eq system.attributes.hp.value 0)}}[fa-skull] Dying{{/if}}` |
| `{{numberFormat value sign=true}}` | A number with its sign: `+3` |
| `[fa-heart]` | Any Font Awesome icon Foundry has (search [fontawesome.com](https://fontawesome.com/icons) for names) |
| `[hpbar]` | An HP bar: reads the character's HP (`system.attributes.hp`: current, max and temp), or the token's Bar 1 if it has none. Temp HP shows as a light blue segment after the fill. |
| `[hpbar:system.health]` | The same, from an HP object elsewhere (with `value`, `max` and `temp` inside) |
| `[hpbar:currentPath/maxPath/tempPath]` | The same, from three paths you give (temp is optional) |
| `[bar1]` `[bar2]` | A bar for the token's Bar 1 or Bar 2 (the same value as on the map): for other resources, such as Focus Points |
| `[pips:path:icon]` | A counter: one icon per point up to the max, the current number lit and the rest greyed, e.g. `[pips:system.resources.heroPoints:dice-d20:#d33]` for Hero Points. The path can also be `value/max`. |
| `:hide0` at the end of a counter | Only shown once it's above 0 (Dying, Wounded) |
| `img=path` as a counter's icon | An image instead of a Font Awesome icon: **Upload icon…** (beside the template) uploads a JPG, PNG or SVG and writes this at the cursor. PNG or SVG with a transparent background look best (the card outlines the image's shape). |
| `[bar:valuePath/maxPath]` | A bar for any two values |
| `:green-red` or `:#c33` after a bar | Colour only (it doesn't choose the value): green to red as it empties, or a colour of your choice. `[hpbar]` is green-red unless you give a colour. |
| `[\|]` | Columns: up to four on a line (with four, each is centred in its quarter) |
| `[left]` `[center]` `[right]` | Align one line |
| `[large]` `[small]` | Make one line bigger or smaller |
| `[gap]` | An empty line |

A line that fills in as nothing (a value the character doesn't have, or an `{{#if}}` that doesn't hold) is hidden. If a template can't be read (a missing `{{/if}}`, say), the designer shows the problem under the box and won't save it.

> **💡 Tip:** Handlebars can read a character's values but can never run anything. A template can't change or delete an actor.

**Finding a value's path:** open the character's actor in the browser console (`game.actors.getName("Borin").system`) and follow the names down. Some common ones:

| | PF2e | D&D 5e |
|---|---|---|
| AC | `system.attributes.ac.value` | `system.attributes.ac.value` |
| HP | `system.attributes.hp.value` / `.max` | `system.attributes.hp.value` / `.max` |
| Speed | `system.movement.speeds.land.value` | `system.attributes.movement.walk` |
| Level | `system.details.level.value` | `system.details.level` |
| Class | `{{class.name}}` | `{{#each classes}}{{name}}{{/each}}` |
| Strength modifier | `system.abilities.str.mod` | `system.abilities.str.mod` |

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
