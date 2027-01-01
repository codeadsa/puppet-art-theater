---
title: Puppet card templates
nav_order: 5.6
---
<!-- {% raw %} (the examples below use {{ }}, which the guide site would otherwise read as its own templating) -->

# Puppet card templates: layout, features and rules

This is the full reference for writing a card design's **template** in the [Puppet card designer](puppet-cards.md#the-designer). For choosing a design, who sees the numbers and backgrounds, start with [Puppet cards](puppet-cards.md).

> **💡 Tip:** The **?** button in the designer's title bar opens this page.

## How a card is built

A template is plain text. Each **line** of the template is one **line** of the card, drawn top to bottom. A line holds text, **values** in double braces (`{{…}}`) and **pieces** in square brackets (`[…]`). A line can be split into up to four **columns** with `[|]`.

```
[large]{{name}}                                                              ← line 1: the name, a little bigger
[fa-shield] {{system.attributes.ac.value}} [|] [fa-heart] {{system.attributes.hp.value}}/{{system.attributes.hp.max}}   ← line 2: two columns
[hpbar]                                                                      ← line 3: an HP bar across the card
Level {{system.details.level.value}}                                         ← line 4
[pips:system.resources.focus:img=modules/puppet-art-theater/art/card-icons/focus-star.svg] [|] [pips:system.resources.heroPoints:img=modules/puppet-art-theater/art/card-icons/d20.svg]   ← line 5: two counters
```

Three rules hold everywhere:
- **Values are read, never run.** A template can show anything about a character, but it can't change anything.
- **A line that fills in as nothing is hidden**, so a missing value or a condition that doesn't hold leaves no gap (see [Lines](#lines)).
- **Sizes are design sizes:** every size is given as it looks on a 1080-pixel-high screen, and the card scales with each screen (see [Sizes](#sizes-and-scaling)).

## Lines

| Rule | Details |
|---|---|
| One template line, one card line | Lines are drawn in order, top to bottom. |
| Empty lines hide | A line with no text left after filling in (only spaces, or only icons) and no bar or counter isn't drawn. |
| `[gap]` | A deliberate empty line (about half a line high). Use it when you *want* a gap. |
| `[large]` / `[small]` | At the start of a line: that line's text is 1.25× or 0.8× the design's font size. |
| `[left]` / `[center]` / `[right]` | At the start of a line: aligns that line, overriding the design's **Align**. Lines with columns ignore it. |

Pieces at the start of a line combine: `[large][center]{{name}}`.

## Columns

`[|]` splits a line into parts. How the parts are placed depends on how many there are:

| Parts | Placement |
|---|---|
| 1 (no divider) | The whole width, aligned by the design's **Align** or the line's `[left]` / `[center]` / `[right]` |
| 2 (`A [\|] B`) | A on the left, B on the right |
| 3 (`A [\|] B [\|] C`) | A on the left, C on the right, B **centred on the card** (so middle values line up from row to row) |
| 4 (`A [\|] B [\|] C [\|] D`) | Each part **centred in its own quarter** of the card |

- **An empty part keeps its place:** `A [|] B [|]` is left + centre, and a hidden counter leaves its quarter empty. Nothing shifts sideways.
- **When parts don't fit,** with three parts the middle one gives way first and ends in "…", while left and right stay whole. Counters shrink to fit their column before any text is cut.
- **A fifth part isn't made:** a fourth divider shows as `[|]` text.

## Width

The design's **Width** setting decides how wide the card is:

| Width | The card is… | Good for |
|---|---|---|
| **Fit the text** | as wide as its widest line | Name only (like the old label) |
| **Match the puppet (%)** | a percentage of its puppet's drawn width (default 90%) | Framed plates that should sit under the puppet like a plaque |
| **Fixed (% of the spot)** | a percentage of the spot's width (default 85%) | Every card on stage exactly the same width |

Whatever the setting, a card is **never wider than its spot**, the sixth of the screen its puppet stands in. Text that still doesn't fit ends in "…".

## Sizes and scaling

- **Design size:** every size in a design (font size, padding, frame size, bar thickness, icon size, outline) is given as it looks on a **1080-pixel-high** screen. On other screens the whole card scales with the screen's height, as the puppets do.
- **Font size** (the **Look** settings): the size of a normal line. `[large]` and `[small]` lines are 1.25× and 0.8× of it.
- **Card size on this screen** (Game Settings) multiplies everything on *that* screen only, for a player whose text is too small or too big.
- **The floor bar** is 64 px, and grows by itself to fit the active design's card with **every** template line counted. So it's the same height for every viewer, and it doesn't move when a line appears or hides mid-scene.

## Values

Values use **Handlebars**, the template language Foundry itself uses.

| Write | Shows |
|---|---|
| `{{name}}` | The puppet's name: its token name, or the name typed in Backstage |
| `{{actor.name}}` | The actor's own name |
| `{{system.attributes.hp.value}}` | Any value of the character, by its path (see [Finding a path](#finding-a-path)) |
| `{{class.name}}` | Values a game system works out (here PF2e's class) can be read too |

**A path that doesn't exist fills in as nothing**, never an error. To show something else instead, use a condition: `{{#if class}}{{class.name}}{{else}}—{{/if}}`.

For a puppet from an **unlinked token**, values come from that token's own copy of the actor, so each goblin shows its own HP.

### Conditions

| Write | Meaning |
|---|---|
| `{{#if x}} … {{/if}}` | Only when `x` has a value (not empty, not 0, not false) |
| `{{#if x}} … {{else}} … {{/if}}` | One thing or the other |
| `{{#unless x}} … {{/unless}}` | Only when `x` has no value |
| `(eq a b)` `(ne a b)` | Equal, not equal |
| `(lt a b)` `(lte a b)` `(gt a b)` `(gte a b)` | Less than, less or equal, greater than, greater or equal |
| `(and a b)` `(or a b)` `(not a)` | Combine conditions |
| `{{#if x includeZero=true}}` | Counts 0 as a value (handy for modifiers) |

Example, "Bloodied" at half HP or less: `{{#if (lte system.attributes.hp.value 15)}}[fa-droplet-degree] Bloodied{{/if}}` (compare with a number; Handlebars has no maths).

### Formatting and lists

| Write | Shows |
|---|---|
| `{{numberFormat value sign=true}}` | A number with its sign: `+3`, `-1`, `+0` |
| `{{numberFormat value decimals=1}}` | A number with a fixed number of decimals |
| `{{#each list}}{{name}}{{#unless @last}} / {{/unless}}{{/each}}` | Each item of a list, e.g. D&D 5e's classes: "Fighter / Wizard" |

> **ℹ️ Note:** A value that isn't a number gives `NaN` in `numberFormat`: wrap it in `{{#if}}` when it might be missing.

### Safety

- A template can only **read** values. Document functions are blocked, so `{{delete}}` or `{{actor.update}}` fill in as nothing and do nothing.
- The result is drawn as **text**, never as a web page: `<b>` shows as `<b>`.
- Only the GM can edit designs. An imported design gets the same protection.

## Icons

`[fa-name]` draws a **Font Awesome** icon from the set Foundry ships (Font Awesome 7, solid style), in the text colour, the size of the line's text. Search [fontawesome.com](https://fontawesome.com/icons) for names: `[fa-shield]`, `[fa-heart]`, `[fa-person-running]`, `[fa-hat-wizard]`. An unknown name shows nothing.

## Bars

### The HP bar

`[hpbar]` draws an HP bar across its line (or its column).

| Write | Reads |
|---|---|
| `[hpbar]` | The character's `system.attributes.hp` (`value`, `max`, `temp`), where PF2e, D&D 5e and most d20 systems keep HP. D&D 5e's effective max (with a temporary max change) is used when there is one. **If there's no such value, the token's Bar 1.** |
| `[hpbar:system.health]` | An HP object elsewhere, with `value`, `max` and `temp` inside |
| `[hpbar:currentPath/maxPath/tempPath]` | Three paths (temp optional) |

- **Temp HP** shows as a **light blue** segment right after the fill. When current + temp passes max, the whole bar rescales so everything fits. Damage takes the blue part first.
- **Colour:** green (full) to yellow (half) to red (empty), unless you give one: `[hpbar:#c33]`, `[hpbar:path:#c33]`.
- No HP to show (no max, or max 0): no bar, and the line hides if nothing else is on it.

### Numbers in the bar: `:showValues`

Add `:showValues` to a bar and it carries its numbers inside it, so the card needs no separate HP line:

| Write | Shows |
|---|---|
| `[hpbar:showValues]` | A red heart, then **229/250** in the middle of the bar; with temp HP, **292+26/386** (current + temp / max) |
| `[hpbar:#c33:showValues]` | The same in a fixed colour (the options can come in any order) |
| `[hpbar:system.health:showValues]` | The numbers from an HP object elsewhere |
| `[bar1:showValues]`, `[bar:valuePath/maxPath:showValues]` | Any other bar's numbers, without the heart |

- The numbers are white with a black outline, so they read on green, yellow and red alike. The heart has the same outline as the counter icons.
- The bar grows to the height of its numbers (they're a little smaller than the card's text); a plain bar stays thin.
- When HP changes, the numbers change at once and the fill slides to its new length.
- A bar narrower than its numbers (a narrow card or column) shrinks the numbers to fit inside it.
- Spelled differently (`:showvalues`, `:SHOWVALUES`) it still works; anything else after the colon that isn't a colour leaves the piece as typed text, so a typo shows up on the card.

### Other bars

| Write | Reads |
|---|---|
| `[bar1]` / `[bar2]` | The token's **Bar 1** / **Bar 2** attribute (the same value as the bar on the map): the token the puppet came from, or the actor's prototype token. For other resources, such as spell points. |
| `[bar:valuePath/maxPath]` | Any two values |
| `:green-red` or `:#c33` after it | The colour. It only colours; it never chooses the value. Without it, a neutral gold. |
| `:showValues` after it | Its numbers inside it (see [Numbers in the bar](#numbers-in-the-bar-showvalues)) |

All bars: at least 120 px wide (design size), filling their line or column; when a value changes, the bar slides to it.

## Counters

`[pips:path:icon]` draws a **row of icons**, one per point up to the max: the current number **lit** (full colour), the rest **dimmed**.

```
[pips:system.resources.heroPoints:img=modules/puppet-art-theater/art/card-icons/d20.svg]   ← Hero Points: 1 of 3 = one red d20, two grey
```

| Part | Meaning |
|---|---|
| `path` | A path to an object with `value` and `max` (`system.resources.heroPoints`), or `valuePath/maxPath`. Either side can be a number: `system.attributes.inspiration/1`, or `2/4` for a fixed example. A yes/no value counts as 1 or 0. |
| `icon` | A Font Awesome name (`star`, `skull`…) or **`img=path`** to an image |
| `#c33` (optional) | The lit colour of a Font Awesome icon (images keep their own colours) |
| `hide0` (optional) | Not shown while the value is 0, then like any counter (Dying, Wounded) |

Rules:
- **A max of 0 isn't shown** (a character with no focus pool shows no Focus icons).
- At most **10** icons are drawn; the value is kept between 0 and the max.
- **Dimmed icons are all the same mid-grey**, whatever their colour, and solid, not see-through, so they read on any background. An image keeps its inner detail when greyed.
- **Every counter icon has the same 1.1 px black outline** (design size), lit or dimmed, in case the card's background is a similar colour.
- Icons sit side by side by their **visible** width (an image's transparent margins don't count), the same gap between every pair, all the same height.
- A counter that doesn't fit its column shrinks to fit.

**Your own icons:** **Upload icon…** (beside the template) uploads a **JPG, PNG or SVG** into your world's `puppet-cards` folder and writes `img=its-path` at the cursor. PNG or SVG with a transparent background look best, since the outline follows the image's shape; a JPG gets a square outline.

**The module's icons**, ready to use:

| Icon | Path |
|---|---|
| Focus star (two-tone purple) | `img=modules/puppet-art-theater/art/card-icons/focus-star.svg` |
| Skull (white) | `img=modules/puppet-art-theater/art/card-icons/skull.svg` |
| Blood drop (red) | `img=modules/puppet-art-theater/art/card-icons/blood-drop.svg` |
| d20 (red) | `img=modules/puppet-art-theater/art/card-icons/d20.svg` |

## Finding a path

Open the browser console (F12) and look at a character: `game.actors.getName("Borin").system`. Follow the names down, joined by dots. Common paths:

| | PF2e | D&D 5e |
|---|---|---|
| AC | `system.attributes.ac.value` | `system.attributes.ac.value` |
| HP | `system.attributes.hp` (`.value`, `.max`, `.temp`) | `system.attributes.hp` (`.value`, `.max`, `.temp`, `.effectiveMax`) |
| Speed | `system.movement.speeds.land.value` | `system.attributes.movement.walk` |
| Level | `system.details.level.value` | `system.details.level` |
| Class | `{{class.name}}` | `{{#each classes}}{{name}}{{/each}}` |
| Ability modifier | `system.abilities.str.mod` | `system.abilities.str.mod` |
| Focus Points | `system.resources.focus` | — |
| Hero Points | `system.resources.heroPoints` | — |
| Dying / Wounded | `system.attributes.dying` / `system.attributes.wounded` | — |
| Inspiration | — | `system.attributes.inspiration` (yes/no) |
| Death saves | — | `system.attributes.death.success` / `.failure` (0–3) |
| Exhaustion | — | `system.attributes.exhaustion` (0–6) |

## Recipes

**A compact card** (the built-in Compact (PF2e) design): the name, level and class, HP with its numbers in the bar, and the counters:
```
[large]{{name}}
Level {{system.details.level.value}}{{#if class}}: {{class.name}}{{/if}}
[hpbar:showValues]
[pips:system.resources.focus:img=modules/puppet-art-theater/art/card-icons/focus-star.svg] [|] [pips:system.attributes.dying:img=modules/puppet-art-theater/art/card-icons/skull.svg:hide0] [|] [pips:system.attributes.wounded:img=modules/puppet-art-theater/art/card-icons/blood-drop.svg:hide0] [|] [pips:system.resources.heroPoints:img=modules/puppet-art-theater/art/card-icons/d20.svg]
```

**PF2e counters** (the built-in Classic line): Focus, Dying and Wounded only while above 0, Hero Points:
```
[pips:system.resources.focus:img=modules/puppet-art-theater/art/card-icons/focus-star.svg] [|] [pips:system.attributes.dying:img=modules/puppet-art-theater/art/card-icons/skull.svg:hide0] [|] [pips:system.attributes.wounded:img=modules/puppet-art-theater/art/card-icons/blood-drop.svg:hide0] [|] [pips:system.resources.heroPoints:img=modules/puppet-art-theater/art/card-icons/d20.svg]
```

**D&D 5e death saves, only at 0 HP:**
```
{{#if (eq system.attributes.hp.value 0)}}[pips:system.attributes.death.failure/3:img=modules/puppet-art-theater/art/card-icons/skull.svg] [|] [pips:system.attributes.death.success/3:heart-circle-check:#6abf40]{{/if}}
```

**Any system, from the token's bars:**
```
[large]{{name}}
[hpbar]
[bar2:#4a90e2]
```

**Ability modifiers in three columns:**
```
Str {{numberFormat system.abilities.str.mod sign=true}} [|] Dex {{numberFormat system.abilities.dex.mod sign=true}} [|] Con {{numberFormat system.abilities.con.mod sign=true}}
```

**A warning only when it matters:**
```
{{#if (eq system.attributes.hp.value 0)}}[center][fa-skull-crossbones] Down!{{/if}}
```

## Troubleshooting

| You see | Check |
|---|---|
| Only the name | The active design is *Name only*; or the puppet isn't a player character (it needs a player owner); or **Full card shown to** is *Nobody*, or *Only its owner and the GM* and you're another player. |
| A value is blank | The path is wrong for this game system: check it in the console ([Finding a path](#finding-a-path)). |
| `NaN` | `numberFormat` got something that isn't a number: wrap it in `{{#if}}`. |
| No bar | That value has no max (or max 0). For `[bar1]`, the token has no Bar 1 attribute set. |
| A grey dot instead of an icon | The image couldn't be found: check the `img=` path (after an import, copy the image into this world). |
| "The template can't be read" | A block isn't closed (`{{#if}}` without `{{/if}}`), or braces don't match. The designer shows the error under the box and won't save until it's fixed. |
| A counter is missing | Its max is 0, or it has `hide0` and the value is 0. |

<!-- {% endraw %} -->
