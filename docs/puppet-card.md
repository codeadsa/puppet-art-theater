# Puppet Art Theater — Puppet Cards (plan)

Working document for **puppet cards**, released in **v1.1.0** (2027-01-01). A puppet card replaces the name label under each puppet (`requirements.md` PAT-21 to 21d).
Each requirement has an ID (`CARD-nn`) so we can say "change CARD-07". Status: **Agreed** (you stated it) · **Proposed** (my suggestion) · **Open** (to decide) · **Dropped** (decided against; kept so it isn't suggested again).
Words like Stage Manager (the GM), puppet actors (players), Backstage, spot, eye and emotion mean what `requirements.md` says.

**In one line:** the Stage Manager writes one template (Handlebars, Foundry's own template language, plus short pieces for icons, bars and layout), one line per card line, and every player character's puppet shows it filled in with that character's numbers, on a background image of the Stage Manager's choosing, updating as the character changes.

## Glossary (additions)

| Term | Meaning |
|---|---|
| **Puppet card** | The plate under a puppet showing its name and, for player characters, the template's lines. It replaces the name label. With the default design, *Name only* (`{{name}}`), it looks exactly like today's label. |
| **Template** | The text the Stage Manager writes in the designer, one line per card line: plain text, **Handlebars** (values, conditions, formatting) and **pieces** (icons, bars, layout). E.g. `[fa-shield] AC {{system.attributes.ac.value}}`. |
| **Handlebars** | The template language that ships with Foundry (every sheet and chat card uses it): `{{path}}` fills in a value, `{{#if …}} … {{/if}}` shows something only when a condition holds, and helpers such as `{{numberFormat … sign=true}}` format numbers. |
| **Value** | `{{path}}`: a path looked up on the character's actor, e.g. `{{system.attributes.hp.value}}`. `{{name}}` is the puppet's label. |
| **Piece** | A short form in square brackets for what Handlebars can't draw: an **icon** `[fa-name]`, a **bar** `[bar1]`, or layout (`[left]`, `[center]`, `[right]`, `[\|]`, `[gap]`). Each also has a long Handlebars form (CARD-19). |
| **Bar** | A small filled bar, value ÷ max: `[bar1]` and `[bar2]` use the token's own Bar 1 / Bar 2 attribute, or `[bar:valuePath/maxPath]` any two values. |
| **Background** | An image behind the card, picked or uploaded with Foundry's file picker, fitted by **9-slice** or **tile**. |
| **9-slice** | The background is cut into a 3×3 grid by four **slice lines** (the **insets**): the corners stay as drawn, the edges stretch one way, the middle fills the rest. A framed plate keeps its look at any card size. |
| **Design size** | Every size in a design (font, frame, padding, bar width) is given **as it looks on a 1080-pixel-high screen**; cards scale with the screen's height, as puppets do (CARD-25). |
| **Frame size** | How big a background's corners are drawn on screen, in px at design size (default 20). Every card draws its corners at this size, whatever the image's resolution or shape. |
| **Tile** | The background repeats like wallpaper. For textures without a frame. |
| **Design** | A stored puppet card look: the template, alignment, width, font and background together, under a name ("Parchment, full stats"). One design is **active**; every player character's card uses it. |
| **Built-in design** | A design that ships with the module (e.g. *Name only*, *Classic (PF2e)*). It can't be changed; **Duplicate** it to make your own version. |
| **Party panel** | Placeholder name for a possible later panel showing every player character's card side by side (CARD-50); to be named properly when built. |

## Requirements

### What a puppet card is

| ID | Requirement | Status |
|---|---|---|
| CARD-01 | **Name:** the feature is the **puppet card**. It replaces the name label: the setting "Show labels" becomes "Show puppet cards", and a puppet's "Hide label" becomes "Hide puppet card". ("Cast card" was considered and dropped: "cast" isn't a term the module uses.) | Agreed |
| CARD-02 | **The Stage Manager customizes it for player characters only.** A player character is a puppet whose token or actor has a player (non-GM) owner, the same test as players' own talk and emotions (PAT-51c, 44b; also used by PAT-35j). Every other puppet's card shows just its name, as today (cards for NPCs were dropped: CARD-51). | Agreed |
| CARD-03 | **Dynamic character information in a template:** each line can mix text, Font Awesome icons and the character's live values, e.g. `[fa-shield] AC …`, `[fa-heart] HP … / …`, `Level …: …` (class). | Agreed |
| CARD-04 | **Bars:** a template line can hold a bar (like an HP bar) that fills to value ÷ max. | Agreed |
| CARD-05 | **Background image:** the Stage Manager can pick or upload an image as the card's background (a design that fits the adventure's theme). | Agreed |
| CARD-06 | **9-slice, guessed by a script:** a framed background keeps its corners when the card grows, and the module guesses where the frame's corners end (CARD-31). | Agreed |
| CARD-07 | **The guide explains how to make a plate that slices well**, including a prompt for AI image generators (see [For the guide](#for-the-guide-making-a-plate-that-slices-well)). | Agreed |
| CARD-08 | **Where the settings live:** the quick switches sit **directly in Game Settings → Puppet Art Theater**: Show puppet cards, **Active puppet card design** (a dropdown of all designs, CARD-37), **Full card shown to** (CARD-20) and **Card scale on this screen** (per player, CARD-25). Switching designs never needs the sub-form. Everything that needs room is in a **Puppet card designer** window (a sub-form: the first one in PAT, allowed by the amended PAT-39c), opened by a **"Puppet card designer…"** button in the same settings list (CARD-09). | Agreed |
| CARD-09 | **The Puppet card designer** (GM only), one window:<br>• **Design** (top): a dropdown of all designs, with **New**, **Duplicate**, **Rename**, **Delete**, **Export** and **Import** (CARD-35 to 38). Everything below edits the design chosen here.<br>• **Template** (left): the multi-line template box (CARD-10) and a short reference of values, conditions, formatting and the pieces (`{{path}}`, `{{#if}}`, `{{numberFormat}}`, `[fa-name]`, `[bar1]`, `[bar:…/…]`, colours, `[left]` `[center]` `[right]`, `[\|]`, `[gap]`).<br>• **Preview** (right): a player character picker and its card filled in live as you type (CARD-16), drawn exactly as on stage, background included.<br>• **Background** (below): the image picker, Fit, Text colour and shadow, Opacity, Padding, Font (CARD-25, CARD-30) and the slice editor (CARD-32), with its one-line and four-line preview cards.<br>• **Buttons:** **Save** (saves the design; if it's the active one, the stage changes at once, for everyone), **Save and make active** (then closes the designer), and **Cancel** (drops the changes). The buttons stay pinned to the bottom of the window; the rest scrolls above them. A built-in design can't be saved over: editing one offers **Save as new design…** instead.<br>• **?** in the title bar (before close) opens the guide's template reference, `docs/guide/puppet-card-templates.md` (layout, pieces, values, rules, recipes, troubleshooting), on the guide site. (Added 2027-01-01.) | Agreed |

### The template

| ID | Requirement | Status |
|---|---|---|
| CARD-10 | **The template comes from the active design** (CARD-35): one template for all player characters, edited in the Puppet card designer (CARD-09) as a multi-line text box, one card line per line. The default design is the built-in *Name only* (`{{name}}`), so nothing changes until the Stage Manager makes another design active. | Agreed |
| CARD-11 | **The template is Handlebars**, the template language that ships with Foundry, so nothing new to invent and many users already know it. **Values** `{{path}}` are looked up on the **actor itself** (for a puppet from an **unlinked token**, the token's own copy of the actor, so its own HP shows), reaching raw data (`system.…`) and also a game system's own computed values, such as PF2e's class item (`{{class.name}}`); it works the same in any game system. `{{name}}` is the puppet's label (its token name, or the Stage Manager's own label, PAT-21d); the actor's own name is `{{actor.name}}`. A path that doesn't exist fills in as nothing, never an error (Handlebars' own behaviour); use `{{#if}}` for a fallback, e.g. `{{#if class}}{{class.name}}{{else}}—{{/if}}`. See [The Handlebars check](#the-handlebars-check-card-11). | Agreed |
| CARD-12 | **Icons** `[fa-name]`: any Font Awesome icon Foundry ships (e.g. `[fa-shield]`, `[fa-heart]`, `[fa-hat-wizard]`). Drawn in the **solid** style; names are those of the Font Awesome version Foundry ships (checked before building, Handlebars check item 7). An unknown name shows nothing. | Agreed |
| CARD-13 | **Bars:** `[bar1]` / `[bar2]` use the attribute chosen as Bar 1 / Bar 2 (Foundry knows its value and max, in any game system, no paths needed): of the **token** the puppet came from, or, for a puppet made from an actor (sheet, sidebar, image popout), of the actor's **prototype token**. A bar that isn't set (no attribute chosen) shows nothing. `[bar:valuePath/maxPath]` takes any two values. **Width:** a bar fills the card's width between the padding, or, inside a column (CARD-28), that column's width; it is never narrower than **120 px** (design size, CARD-25), so a card whose widest line is a bar (Fit width, CARD-29) still has a size. Text after a bar on the same line follows it. | Agreed |
| CARD-13a | **`[hpbar]`: an HP bar named for what it shows** (2027-01-01). With no paths it reads the character's `system.attributes.hp` (`value`, `max`, `temp`; D&D 5e's `effectiveMax` when there is one, which includes a temporary change to max HP), where PF2e, D&D 5e and most d20-style systems keep HP, whatever the token's bars are set to; a system without it falls back to the token's Bar 1. `[hpbar:path]` reads an HP object elsewhere (with `value`, `max`, `temp` inside); `[hpbar:current/max/temp]` takes paths joined by `/` (temp optional), like `[bar:value/max]`. Green-red unless a colour is given: `[hpbar:#c33]`, `[hpbar:path:#c33]`. **Temp HP** is drawn as a light blue segment right after the fill; when current + temp passes max, the bar rescales so everything fits; damage takes the blue part first and the bar slides down through it. The built-in designs use `[hpbar]` and show temp HP in their text only when there is some: `24/31 (+5)`. `[bar1]` / `[bar2]` stay for other resources (Focus Points, spell slots). | Agreed |
| CARD-13b | **Counters** `[pips:path:icon]` (2027-01-01): a row of `max` icons, the first `value` of them **lit** (full colour) and the rest **dimmed**: the same mid-grey for every icon whatever its colour (#5c5c5c; an image's grey version is made once when it loads, scaled so its average brightness matches, inner detail kept), solid rather than see-through, keeping the full black outline, so an empty counter still shows a crisp shape on any background, like 3 dice for Hero Points with 1 lit. `path` points to an object with `value` and `max`, or is `value/max` (max may be a number, e.g. `system.attributes.inspiration/1`). The icon is a Font Awesome name (taking the counter's colour, e.g. `[pips:system.resources.heroPoints:dice-d20:#d33]`) or `img=path` (an image keeping its own colours, greyed when dimmed); the designer's **Upload icon…** uploads a **JPG, PNG or SVG** into the world's `puppet-cards` folder and writes `img=its-path` at the cursor (other types are refused). Icons sit side by side by their **visible** width (transparent margins don't count), with the same gap between every pair, all the same height. Image icons load through the module's own loader (drawn onto a 256 px canvas, one retry after 5 s), and a card drawn before an image arrives is drawn again, and the stage repainted, when it does. **`:hide0`**: not shown while the value is 0 (Dying, Wounded), then exactly like the first kind. A max of 0 isn't shown (no focus pool). Counters shrink to fit their column, and a line with counters is tall enough for their icons (which are taller than text), so they never overlap the line above. **Every icon has the same black outline, 1.1 px** visible outside its shape (at 1080p, scaled like everything else): a 2.2 px stroke centred on a Font Awesome icon's edge; black copies of an image nudged 1.1 px all round (so the shipped SVGs have no outer stroke of their own). In case the card's background is a similar colour. Four icons ship with the module, drawn for it as SVG in one style: a red faceted **d20** (Hero Points), a white **skull** (Dying, and D&D 5e's death-save failures; drawn because Font Awesome's skull didn't look right at card size), a two-tone purple **Focus star** (a dark outer star with a black outline around a light inner star; a star so it doesn't read as a purple blood drop) and a **blood drop** with one shine (Wounded). The PF2e built-ins add a line after the level: Focus Points (star), Dying (skull, hide0), Wounded (blood drop, hide0), Hero Points (the d20); the D&D 5e ones: Heroic Inspiration (star), death-save failures and successes (skull, heart; only at 0 HP), Exhaustion (hide0). | Agreed |
| CARD-14 | **Bar colour:** a fixed colour `[bar1:#c33]` (default: a neutral gold), or the **green-red** scheme `[bar1:green-red]`, which shades green → yellow → red as it drops. It only colours the bar; the value comes from `bar1` (the token's Bar 1 setting). (Named `:hp` until 2027-01-01; renamed because it looked like a data path.) | Agreed |
| CARD-15 | **Ready-made starting points** are the built-in designs (CARD-36), replacing a separate Load preset dropdown: pick one, or Duplicate it to make it your own. | Agreed |
| CARD-16 | **Live preview** beside the template in the designer: pick a player character and see its card filled in as you type. A template Handlebars can't read (say, an `{{#if}}` without its `{{/if}}`) shows the error under the box instead of the card; Save is refused until it's fixed, and the stage keeps the last good template. | Agreed |
| CARD-17 | **Empty lines hide:** a line that fills in as nothing (or only icons) isn't shown, so a missing value or an `{{#if}}` that doesn't hold leaves no gap. For a deliberate gap, use `[gap]`. If **every** line hides, the card falls back to just the name, so a character never loses its card (added 2027-01-01). | Agreed |
| CARD-18 | **Safe by design:** a template can **read** values but never **call** anything on a document. Handlebars normally calls a value that turns out to be a function (so `{{delete}}` would run `actor.delete()`); PAT compiles templates so document **methods are blocked** while computed **properties** (such as PF2e's `class`) can still be read (see [The Handlebars check](#the-handlebars-check-card-11), item 1). Only Handlebars' own helpers, Foundry's comparison and format helpers and PAT's few (CARD-19) run. The result is drawn as **text**, never as HTML, so nothing in a value can change the page. Only the GM can edit a template; an imported design (CARD-38) gets the same protection. | Agreed |
| CARD-19 | **Conditions and formatting come with Handlebars** (moved here from the backlog, CARD-55): `{{#if}} … {{else}} … {{/if}}`, `{{#unless}}`, comparisons with Foundry's `eq`, `ne`, `lt`, `gt` helpers (e.g. `{{#if (eq system.attributes.hp.value 0)}}[fa-skull] Dying{{/if}}`) and `{{numberFormat value sign=true}}` for `+3`. The **short pieces are shorthand** for PAT's own helpers, and either form works: `[fa-heart]` = `{{icon "heart"}}`, `[bar1:green-red]` = `{{bar "bar1" style="hp"}}`, `[bar:a/b]` = `{{bar a b}}`, `[\|]` = `{{col}}`, `[left]` = `{{align "left"}}`, `[gap]` = `{{gap}}`. | Agreed |

### Who sees it

| ID | Requirement | Status |
|---|---|---|
| CARD-20 | **Full card shown to:** one setting, **Everyone** (the default) / **Only its owner and the GM** / **Nobody (name only)**. Anyone not shown the full card sees the plain name, as today; with Nobody, everyone (the GM included) sees names only, and the designer's preview still shows the full card. Not to be confused with **Show puppet cards** off, which shows nothing at all (the PAT-21 master switch). The data itself reaches every client (as Foundry does for all world documents), so this is hiding in normal use, not a lock: accepted, like the GM-only stages journal (STG-03). | Agreed |
| CARD-21 | ~~Full card: Always / Never~~: merged into CARD-20 (2026-12-31). **No On hover:** showing the full card only while the pointer is over a puppet was considered and dropped; it needed pointer tracking for every player and had no answer for touch screens. | — |
| CARD-22 | **Live:** the card refreshes when its character changes (HP, level, class, items gained or lost) and when its token changes (its bar attributes, or a rename, PAT-21c), batched so a burst of changes redraws once. Bars slide to their new value rather than jumping. | Agreed |
| CARD-23 | **It follows its puppet:** it dims and shrinks with the puppet during a spotlight, stays readable (not mirrored) when the puppet is mirrored, sits clear of emotion effects, and shows for cameos from the Actor Lineup like any puppet. | Agreed |
| CARD-24 | **Crowding:** every card is capped at **its spot's width** (the same share of the screen its puppet may use, PAT-30b), whatever its width setting (CARD-29). Text that doesn't fit ends in "…". When many puppets stand side by side, all cards shrink alike, so Fixed cards still match each other. | Agreed |
| CARD-25 | **Sizes follow the screen, as puppets do:** puppets are sized by screen height (PAT-23), so a card's sizes are too. Every size in a design (font, frame, padding, the bar's minimum width) is given at **design size**, as it looks on a **1080-pixel-high** screen, and is multiplied by *screen height ÷ 1080*, then by **Card scale on this screen** (in the settings list: *Card size on this screen*): a **per-player** setting (default 1, from 0.5 to 2), like Raise the stage on this screen (PAT-30c), so a player on a small laptop can enlarge the cards without changing anyone else's (13 px at design size is only 9 px on a 1366×768 screen). A card then keeps the same proportions under its puppet on a 1366 laptop, a 1080p monitor and a 1440p or 4K screen. The **Font** is chosen in the designer, including fonts added in Foundry's font settings (a parchment plate wants a serif). Measured 2026-12-31: half-body art (3:4) is drawn 219 / 307 / 410 px wide on 1366×768 / 1920×1080 / 2560×1440, limited by its spot's width. | Agreed |
| CARD-25a | **Font size:** each design has a **Font size** (px at design size; *Name only* 18, the size of today's label; the other built-ins 13). A line starting with `[large]` (1.25×) or `[small]` (0.8×) is drawn bigger or smaller; they combine with the alignment pieces, e.g. `[large][center]{{name}}`. The framed built-ins put `[large]` on the name line (about 16 px). Previewed 2026-12-31 in Signika on both test plates: a 16 px name over 13 px lines reads best. | Agreed |
| CARD-26 | **Where it sits** (with Card position In the floor bar, CARD-58): inside the floor bar, centred under its puppet, at the top of the bar, as the label is now (PAT-21). The bar is 64 px (PAT-30, no setting) and **grows by itself** to fit the active design's **full template**: every line counted as if none were hidden (CARD-17), at the current size (screen height and Card scale, CARD-25). So the bar's height **doesn't depend on what a viewer may see** (the full card or the name only, CARD-20; viewers differ only by their own screen size and Card scale), doesn't move when a line such as "Dying" appears, and puppets never change height mid-scene; hidden lines just leave empty space below the card. Only switching designs, a viewer changing their own Card scale or resizing their window changes the bar's height (on that screen), and that change **animates**. The bar never grows past **40% of the screen's height** (a very long template would otherwise push the puppets off the top; added 2027-01-01). Each person's own lift (PAT-30c) moves the whole thing up or down on their screen. **No floor bar** (a cameo on a stopped stage, PAT-95): the card sits just above the bottom edge, as the label does today. | Agreed |
| CARD-58 | **Card position** (2027-01-01), a world setting in the Puppet Cards group: **On the stage, like subtitles** (the default) or **In the floor bar** (CARD-26). **On the stage:** each card rests on the floor line, its bottom on the floor bar's top edge, centred on its puppet and drawn **in front of the bottom of the puppet**; every card sits on the same line, whatever the puppet's height (a Short character's card doesn't sink with it, PAT-23a). The floor bar then stays **64 px** (it needn't grow), leaving the map more room. It still dims and shrinks with its puppet (CARD-23) and fades in and out with it (CARD-59). The card covers the bottom of the picture (the chest or waist of a half-body picture, the feet of full-body art); a taller design covers more.<br>**Scenarios:**<br>• Default, Classic design → cards rest on the floor line in front of the puppets; the bar is 64 px.<br>• A halfling (Short) beside a human → both cards on the same line.<br>• Switch to In the floor bar → the cards go back inside the bar, which grows to fit them. | Agreed |
| CARD-59 | **The card arrives after its puppet** (2027-01-01). A card stays hidden while its puppet's entrance transition plays (slide, fade, rise…), then **fades in over 0.3 s** once the puppet is in place; when the puppet leaves, the card **fades out over 0.2 s** as the exit starts, so it never rides a transition. A puppet that appears without animation (Cut, or a late joiner's screen) shows its card at once. The same on every screen, for cameos too. | Agreed |
| CARD-60 | **Numbers in the bar: `:showValues`** (2027-01-01). Any bar piece takes a `:showValues` option, in any order with its colour: `[hpbar:showValues]`, `[hpbar:#c33:showValues]`, `[hpbar:path:showValues]`, `[bar1:showValues]`, `[bar:value/max:showValues]`. The bar then carries its numbers centred inside it: **current/max**, with temp HP added to the current as **+N** on an HP bar (e.g. 229/250, or 292+26/386 with temp HP); an **HP bar** puts a **red heart** first. The numbers are white with a black outline (readable on green, yellow and red), in the design's font at 85% of the line's size; the heart has the counter icons' 1.1 px outline (CARD-13b). The bar grows to the numbers' height (a plain bar stays thin), and the line with it; a bar narrower than its numbers shrinks them to fit inside it. Bars are drawn with a corner radius just under half their height (at exactly half, the drawing leaves a hairline seam along the middle). When a value changes, the numbers change at once while the fill slides (CARD-22). An option that is neither a colour nor showValues leaves the piece as typed text. **Compact designs** use it: *Compact (PF2e)* and *Compact (D&D 5e)*, each also on the Parchment and Slate plates (CARD-36): the large name, Level and class, `[hpbar:showValues]`, and the system's counters (Classic without its AC / HP / Speed line). | Agreed |

### Layout

| ID | Requirement | Status |
|---|---|---|
| CARD-27 | **Text alignment:** a designer setting for the whole card, **Left / Centre / Right** (default Centre, like today's label). A line can override it by starting with `[left]`, `[center]` or `[right]`, e.g. the name centred with the stats left-aligned below it. | Agreed |
| CARD-28 | **Columns on one line:** the divider `[\|]` splits a line into parts, **up to four** (three dividers; four added 2027-01-01 for the counter line, CARD-13b): `A [\|] B` puts A on the left and B on the right; `A [\|] B [\|] C` puts A left, B **centred**, C right; an empty part leaves its place empty, so `A [\|] B [\|]` is left + centre and `[\|] B [\|] C` is centre + right. E.g. `[fa-shield] {{system.attributes.ac.value}} [\|] [fa-heart] {{system.attributes.hp.value}} [\|] [fa-bolt] {{system.movement.speeds.land.value}}`. The middle part is centred **on the card** (not in the space between its neighbours), so with a Fixed width (CARD-29) middle values line up from row to row and across cards. If parts would overlap, the middle one gives way first and ends in "…"; left and right stay whole. Lines without a divider follow the card's alignment or their own `[left]` / `[center]` / `[right]` (CARD-27). Columns keep cards shorter, so the floor bar grows less (CARD-26). With **four** parts, each sits centred in its own quarter, so a hidden counter leaves its quarter empty and the others never move. A fourth divider on a line is ignored (shown as text). | Agreed |
| CARD-29 | **Card width:** a designer setting, relative rather than in px:<br>• **Fit:** as wide as its widest line (*Name only* uses this, like today's label).<br>• **Match puppet:** a percentage of **its puppet's drawn width** (default 90%), like a plaque under a statue; a narrower puppet (full-body art) gets a narrower card. The default for the framed built-in designs. At 1080p that's about 275 px under half-body art, room for three columns.<br>• **Fixed:** a percentage of the **spot's width** (default 85%), so every card on stage is exactly the same width, even under narrower art.<br>Either way a card is capped at its spot's width (CARD-24); text too long for the width ends in "…". The card is always centred under its puppet and sits at the top of the floor bar, just under the puppet's feet. A cameo's card matches the cameo's size. | Agreed |

### The background

| ID | Requirement | Status |
|---|---|---|
| CARD-30 | **Each design has one background** (CARD-35), set in the designer (CARD-09): **Upload…** sends an image from the computer straight into the world's `puppet-cards` folder (`worlds/<world>/puppet-cards/`, made the first time, so uploads travel with the world's backups and exports) and makes it the background; the file picker button beside it chooses an image already in Foundry. (No drag-and-drop: decided 2027-01-01.) No image: the current dark rounded box (the default). With an image: **Fit** 9-slice or Tile; **Frame size** (9-slice: the corners' size on screen, px at design size, **default 20**, scaled like everything else, CARD-25; every card draws its corners at this size, whatever the image's resolution or shape, so one-line and many-line cards have the same frame thickness; the image's resolution only affects sharpness); **Text colour** (with an optional shadow); **Opacity**; **Padding** (keeps text inside a decorative frame). **Minimum height:** a card is never shorter than its top and bottom corners plus the padding, so corners never overlap on a one-line card. | Agreed |
| CARD-31 | **Slice guess:** when an image is picked, the module first **auto-crops** it: a plain surround (a wall, table or margin that image generators often add around the plate) is trimmed off, keeping just the plate; the designer shows the crop and it can be undone. Then it reads the pixels and guesses the insets: it finds the longest steady band of columns (and of rows) in the middle, where the image barely changes, and puts the slice lines where the band begins and ends. The frame is assumed **symmetric**: left and right get the same inset (the better-supported of the two), as do top and bottom, so decorative edges (runes, a break in a pattern) don't throw one side off. For a frame with a see-through middle, it uses transparency: the frame ends where pixels turn clear. No steady band (a busy texture): it falls back to 25% of the shorter side and suggests Tile. | Agreed |
| CARD-32 | **Slice editor** (in the designer's Background part): the guess places four draggable slice lines over the image. Beside it, a live preview shows a one-line and a four-line card, so the Stage Manager sees whether the corners hold. Drag to correct (a **Symmetric** checkbox, on by default, moves opposite lines together), or **Re-guess**. The Frame size (CARD-30) can be changed here too, with the previews following. The insets are saved with the background. | Agreed |
| CARD-33 | **Bundled frames:** two ready backgrounds ship with the module, so a themed look needs no art: **Parchment & iron** (from the test plate `Card_ParchmentIron.jpg`; dark text) and **Slate & brass** (from `Card_SlateBrass.png`, shipped already cropped to the plate; light text). Both were made by the author with Nano Banana and are credited in `CREDITS.md`. Their insets are set with the Node tool (CARD-34). | Agreed |
| CARD-34 | The same slice-guess code also runs as a Node tool (`tools/`), to set the bundled frames' insets. | Agreed |

### Designs

| ID | Requirement | Status |
|---|---|---|
| CARD-35 | **A design library:** the designer stores any number of **designs**, each a name plus the whole card look: template, alignment, width, font and background (CARD-10 to CARD-34). **New** (starts from *Name only*), **Duplicate**, **Rename** and **Delete** in the designer. Names are unique. The active design can't be deleted (switch first); deleting asks first. | Agreed |
| CARD-36 | **Built-in designs** ship with the module, read-only (19 since the Compact designs, CARD-60): *Name only* (today's label; the default) · *Name + HP bar* (name and `[bar1:green-red]`; any game system) · *Classic* in **PF2e** and **D&D 5e** versions (name; AC \| HP \| speed; a bar; Level: class) · *Classic (Generic)* (name, `[bar1]`, `[bar2]`; a generic design can't know AC or speed) · *Stat block* in **PF2e** and **D&D 5e** versions only (fuller, abilities in three columns). The three *Classic* designs also come in the two bundled frames (CARD-33): *Classic (PF2e) – Parchment & iron* and so on, 6 in all, 13 built-ins altogether. (Built 2027-01-01 with frames on the Classic designs only, to keep the list short.) They show first in the list, marked as built-in, and update with the module; Duplicate one to change it. Words in them ("Level", "AC") come from the module's language file when a built-in loads, so a translation can change them. | Agreed |
| CARD-37 | **One active design:** switched from the **Active puppet card design** dropdown in Game Settings (CARD-08) or **Save and make active** in the designer. Switching changes every player character's card at once, for everyone. Foundry fixes a setting's choices when the module starts, so the setting has no fixed choices and PAT **draws it as a dropdown of every design each time Game Settings opens** (new, renamed and deleted designs show), built-ins and your own in two groups. If the active design **can't be found** (removed from storage, a failed import), cards fall back to *Name only*. | Agreed |
| CARD-38 | **Export / Import:** a design saves as a small `.json` file and loads into another world (or another GM's). The file carries a **format version** (as saved stages do, STG-02), so older files can be upgraded; on import its content is **checked** (known fields only, sensible values, at most 64 KB) and refused with a notice if it isn't a design. The background is kept as its **path**; the image file itself doesn't travel, so a missing image falls back to the dark box with a notice; a missing font falls back to Foundry's default, with a notice. An imported template runs under the same protection as any other (CARD-18). An imported design whose name is taken gets "(2)" added. | Agreed |

### Existing worlds

| ID | Requirement | Status |
|---|---|---|
| CARD-40 | **Nothing changes on update, at 1080p:** the active design starts as the built-in *Name only* (`{{name}}`, Fit width, 18 px, the dark box), the "Show labels" setting becomes "Show puppet cards" with its value kept, and each puppet's Hide label and own label (in Backstage and in saved stages, STG-02) carry over as Hide puppet card and `{{name}}`. On a 1080-pixel-high screen the label looks exactly as before; **on other screens it now scales** with the puppets (CARD-25), a fix: it's no longer tiny on 4K or oversized on a small laptop. The internal setting and data names stay the same, so no saved data needs converting; only the wording changes. | Agreed |

### Later (backlog)

| ID | Requirement | Status |
|---|---|---|
| CARD-50 | **Party panel** (placeholder name): a panel listing every player character's card side by side (a party view), built from the same template. | Proposed |
| CARD-51 | ~~**NPC template:** a second template (and background) for puppets without a player owner, with its own Full card shown to~~. **Dropped** (2027-01-01): NPCs' cards aren't something players have open during fights, so NPCs keep showing just their name (CARD-02). | Dropped |
| CARD-52 | ~~**Condition words** `[state:bar1]`: *Unhurt / Hurt / Bloodied / Near death* instead of numbers~~. **Dropped** (2027-01-01) with CARD-51: it was mainly for NPCs' HP. | Dropped |
| CARD-53 | **Per-actor override:** a different template or background for one character (a summoner and eidolon, a special plate for the paladin). | Proposed |
| CARD-54 | **Bar extras:** tick marks (spell slots, hero points), a flash when a bar changes. (The temp-HP segment moved into v1.1.0 with `[hpbar]`, CARD-13a.) | Proposed |
| CARD-55 | ~~Conditions and formatting~~: moved into v1.1.0 with Handlebars (CARD-19). | — |
| CARD-56 | **A design per stage** (saved stages, `stages.md`): a stage can name a design, so going live in the dungeon switches every card to the dark stone plate and the tavern brings parchment back. Without one, the active design is used. | Proposed |
| CARD-57 | **Heart bar** `[heartbar:4]`: health as a row of hearts (here 4), with half hearts, instead of a bar, filled in proportion to current ÷ max HP. | Proposed |

## Scenario tables

### What a viewer sees (CARD-02, CARD-20, CARD-26)

Template: `{{name}}` / `[fa-heart] HP {{…hp.value}} / {{…hp.max}}` / `[bar1:green-red]`.

| Puppet | Viewer | Setting "Full card shown to" | They see |
|---|---|---|---|
| Borin (Player 1's PC) | Player 1 | Only its owner and the GM | Borin · HP 24 / 31 · bar |
| Borin | Player 2 | Only its owner and the GM | Borin (name only) |
| Borin | GM | Only its owner and the GM | Borin · HP 24 / 31 · bar |
| Borin | Player 2 | Everyone | Borin · HP 24 / 31 · bar |
| Borin | anyone, the GM included | Nobody (name only) | Borin (name only) |
| Snagtooth (NPC) | anyone | any | Snagtooth (name only) |
| Borin, Hide puppet card ticked | anyone | any | nothing |
| Any puppet, Show puppet cards off | anyone | any | nothing (the master switch) |

### The floor bar's height (CARD-26)

Active design: 4 template lines, the 4th being `{{#if (eq system.attributes.hp.value 0)}}[fa-skull] Dying{{/if}}`.

| What happens | Floor bar | Puppets |
|---|---|---|
| The stage goes live | Tall enough for 4 lines on every screen (GM, owner, other players alike; each at their own size) | Stand on it |
| Player 2 can only see names (Full card shown to: Only its owner and the GM) | The same height as if they saw the full card; the name sits at the top of the bar | Same positions as on a GM screen of the same size and Card scale |
| Borin drops to 0 HP: "Dying" appears | Unchanged (the line's space was already there) | Don't move |
| The Stage Manager switches to a 2-line design | Shrinks, animated | Glide down with it |
| Player 1 sets their Card scale 1 → 1.5 | Grows on Player 1's screen only, animated | Glide up on Player 1's screen; nobody else's changes |
| A cameo on a stopped stage (no floor bar) | — | The card sits just above the bottom edge |

### Card width by screen (CARD-25, CARD-29)

Half-body puppet art (3:4), Card scale 1. Card widths: Match puppet 90%, Fixed 85% of the spot.

| Screen | Spot | Puppet drawn | Match puppet | Fixed | Font 13 px at design size becomes |
|---|---|---|---|---|---|
| 1366×768 | 228 px | 219 px | 197 px | 194 px | 9 px |
| 1920×1080 | 320 px | 307 px | 276 px | 272 px | 13 px |
| 2560×1440 | 427 px | 410 px | 369 px | 363 px | 17 px |
| 1920×1080, full-body art (1:2) | 320 px | 216 px | 194 px | 272 px | 13 px |

On small screens the fonts get small (9 px on 1366×768); that player sets their own Card scale (e.g. 1.4 gives about 13 px) without changing anyone else's cards.

### Filling in a template (CARD-11, CARD-13, CARD-17, CARD-19, CARD-28) — PF2e

| Template line | Borin (level 3 fighter, AC 19, HP 24/31) | A character without a class item, at 0 HP |
|---|---|---|
| `[fa-shield] AC {{system.attributes.ac.value}}` | 🛡 AC 19 | 🛡 AC 15 |
| `Level {{system.details.level.value}}: {{class.name}}` | Level 3: Fighter | Level 1: |
| `Level {{system.details.level.value}}{{#if class}}: {{class.name}}{{/if}}` | Level 3: Fighter | Level 1 |
| `{{system.no.such.path}}` | (line hidden, CARD-17) | (line hidden) |
| `[bar1:green-red] {{system.attributes.hp.value}}/{{system.attributes.hp.max}}` | green-yellow bar · 24/31 | empty red bar · 0/18 |
| `{{#if (eq system.attributes.hp.value 0)}}[fa-skull] Dying{{/if}}` | (line hidden) | 💀 Dying |
| `[fa-shield] {{system.attributes.ac.value}} [\|] [fa-heart] {{system.attributes.hp.value}}` | 🛡 19 ······ ❤ 24 | 🛡 15 ······ ❤ 0 |
| `[fa-shield] {{system.attributes.ac.value}} [\|] [fa-heart] {{system.attributes.hp.value}} [\|] [fa-bolt] {{system.movement.speeds.land.value}}` | 🛡 19 ··· ❤ 24 ··· ⚡ 25 | 🛡 15 ··· ❤ 0 ··· ⚡ 20 |
| `{{name}} [\|] Lv {{system.details.level.value}} [\|]` | Borin ··· Lv 3 ··· (left + centre) | … |
| `Str {{numberFormat system.abilities.str.mod sign=true}}` | Str +4 | Str +0 |
| `[gap]` | (an empty line, kept) | (an empty line, kept) |
| `{{#if class}}` with no `{{/if}}` | the designer shows the error; Save is refused (CARD-16) | — |

### Designs (CARD-35 to 38)

| The Stage Manager… | Result |
|---|---|
| Opens the designer for the first time | *Name only* is active; the list shows the built-ins first |
| Picks *Classic (PF2e)* in Game Settings → Active puppet card design, then Save | Every player character's card shows the Classic lines at once, for everyone |
| Opens *Classic (PF2e)* in the designer and edits its template | Save is replaced by **Save as new design…** → names it "My classic"; the built-in stays as it was |
| Duplicates "My classic", renames it "My classic – stone", picks a stone background, **Save and make active** | Cards switch to the stone plate |
| Deletes the active design | Refused: "Switch to another design first" |
| Deletes "My classic" (not active) | Asks first, then removes it |
| Exports "My classic – stone", imports it in another world | It appears as "My classic – stone" (or "… (2)" if that name is taken); its background shows only if the same image path exists there, else the dark box and a notice |
| Updates the module | Built-ins update; the Stage Manager's own designs are untouched |

### The slice guess (CARD-31, CARD-32)

**Measured 2027-01-01** (the guess as built, in the designer and the Node tool): *Card_ParchmentIron* isn't cropped and gets 127 / 112 (by hand: about 128 / 105). *Card_SlateBrass* is cropped to 1205 × 413 at (70, 172) and gets 150 / 90ish; its corners really end about 136 down, but its rivets hide where, so the guess is a start and the slice editor's lines correct it (the bundled *Slate & brass* uses 150 / 136, set by hand). Without Symmetric, its runes push the right line to about 700.


| Picked image | Guess | What the Stage Manager does |
|---|---|---|
| A parchment plate with iron corners, plain middle | Lines just inside the corners | Nothing; the preview holds |
| A brass frame with a see-through middle | Lines where the brass ends (from transparency) | Nothing |
| A frame with a crest in the middle of the top edge | Lines inside the corners; the crest will stretch | Sees the stretched crest in the preview; uses a different image (the guide warns about this, rule 2) |
| A wood-grain texture, no frame | No steady band → 25% and "Try Tile" | Switches Fit to Tile |
| A plate on a grey stone surround (an AI image with a margin) | Auto-cropped to the plate, then lines inside the corners | Nothing; or undoes the crop if it cut too much |
| A brass frame with runes along its top and bottom edges, with a gap between rune groups | Without symmetry, the gap would end the steady band early (one test put the right line at 463 px instead of about 145); with symmetry, both sides get the left's 145 | Nothing; at card size the runes shrink to texture |
| Any plate, Frame size 20 → 12 | The same lines | Sees a slimmer frame in both previews; keeps whichever suits the plate |

## The Handlebars check (CARD-11)

To do **before building the template**:

1. **Computed values yes, methods no:** by default, Handlebars refuses to read values that come from a document's code rather than its stored data (such as PF2e's `class`, a getter). **Checked in Foundry v14's code (2026-12-31):** `renderTemplate` passes `allowProtoMethodsByDefault: true, allowProtoPropertiesByDefault: true`. PAT uses **`allowProtoPropertiesByDefault: true` only, with methods left blocked** (`allowProtoMethodsByDefault: false`): Handlebars calls a value that is a function, so with methods allowed `{{delete}}` or `{{actor.update}}` would run on every client that draws the card (CARD-18). Check that getters such as `class` still read, and that a template naming a method fills in as nothing. Foundry also registers the `eq`, `ne`, `lt`, `gt`, `not` and `numberFormat` helpers CARD-19 relies on. Note: `numberFormat` on a missing value gives `NaN`, so the built-in designs wrap it in `{{#if}}`.
2. **`{{name}}` is the puppet's label**, while every other path reaches the actor: e.g. a wrapper (Proxy) over the actor that answers `name` with the label and `actor` with the actor itself. Check it doesn't break getters that use private fields.
3. **Drawn as text:** compile without HTML escaping (`noEscape`), since the result is drawn with PIXI, not inserted as HTML; `&` must show as `&`, not `&amp;`.
4. **Pieces survive Handlebars:** the short pieces are turned into PAT's helpers before compiling; the helpers return private markers that the card's drawing code turns into icons, bars and layout. Check that a `[` typed as plain text (not a known piece) stays as it is, and that square brackets **inside** `{{ }}` are left alone (Handlebars uses them in paths, e.g. `{{system.[odd key]}}`).
5. **Speed:** compile once per template change (cached), fill in per character on each refresh.
6. **The Active design dropdown** (CARD-37): refresh its choices when Game Settings opens (e.g. on its render hook), so designs made since the module started appear.
7. **Icon names** (CARD-12): which Font Awesome version Foundry v14 ships, and that the solid style draws on the stage's canvas (PIXI) once the font has loaded.

**Tests to write** (run only when told), in `r-puppet-card.mjs`: each row of [Filling in a template](#filling-in-a-template-card-11-card-13-card-17-card-19-card-28--pf2e); a value containing `<b>` or `&` shows literally; `{{delete}}` and `{{actor.update}}` fill in as nothing and change nothing; `{{name}}` follows a renamed token (PAT-21c); a broken template is refused with the error shown.

**Result (2026-12-31),** run in Node against the Handlebars Foundry v14 ships (4.7.10), with a stand-in document class (stored data, a getter, a getter using a private field, and `delete` / `update` methods), wrapped in the Proxy from item 2, compiled with `noEscape` and run with `allowProtoPropertiesByDefault: true, allowProtoMethodsByDefault: false`:

| Template | Result | Item |
|---|---|---|
| `{{name}}` | the puppet's label ("Hooded Figure"), not the actor's name | 2 ✓ |
| `{{actor.name}}` | the actor's name | 2 ✓ |
| `{{class.name}}` | "Fighter" (a getter on the prototype) | 1 ✓ |
| a getter that uses a private field | its value (the Proxy reads with the document itself as receiver) | 2 ✓ |
| `{{delete}}`, `{{actor.update}}` | nothing; **neither method ran** | 1 ✓ |
| `{{delete}}` with Foundry's own options (methods allowed) | **the method ran**: confirms the danger CARD-18 guards against | 1 ✓ |
| `{{#if (eq system.hp.value 0)}}Dying{{/if}}` | "Dying" | ✓ |
| `{{numberFormat system.ac.value sign=true}}` | "+15" | ✓ |
| `{{no.such.path}}` | nothing | ✓ |
| `A & B <b>x</b>` (as text) | shown as typed, not escaped | 3 ✓ |
| `{{system.[hp].value}}` | the value: brackets inside `{{ }}` are Handlebars' own, so the piece pre-pass must skip `{{ … }}` | 4 (noted) |
| `{{#if class}}X` (no `{{/if}}`) | a parse error, for the designer to show (CARD-16) | ✓ |

**Item 7:** Foundry v14 ships **Font Awesome Pro 7.2.0**. The solid style is the family "Font Awesome 7 Pro" at weight 900 (`fa-solid-900.woff2`). An icon name is turned into its character at runtime by reading the CSS variable `--fa` of a hidden `<i class="fa-solid fa-NAME">`; no icon list is kept in the module. An unknown name has no `--fa`, so it shows nothing (CARD-12).

Items 5 (caching) and 6 (refreshing the dropdown) are settled while building.

## Tests to write

Run only when told. In a new `r-puppet-card.mjs`, besides those listed under the Handlebars check above:

- **Existing worlds** (CARD-40): after the update, with *Name only* active, the stage looks exactly as before: label text, position, Hide label, own labels, saved stages.
- **Layout** (CARD-27 to 29): each alignment and per-line override; `[|]` with two and three parts, empty parts, the middle part centred on the card and giving way first; a third divider shown as text; Fit, Match puppet and Fixed width; each row of [Card width by screen](#card-width-by-screen-card-25-card-29) (window sizes 1366×768, 1920×1080, 2560×1440); `[large]` and `[small]`; Card scale is per player (Player 1's 1.5 leaves the GM's cards and floor bar unchanged); the cap at the spot's width on a narrow window (CARD-24); *Name only* identical to today's label at 1080p (CARD-40).
- **Bars** (CARD-13, 14): bar1 from a token and from a prototype token; an unset bar shows nothing; two paths; colours and the hp style; the 120 px minimum; a bar inside a column; sliding on change.
- **Floor bar** (CARD-26): each row of [The floor bar's height](#the-floor-bars-height-card-26).
- **Visibility** (CARD-20): each row of [What a viewer sees](#what-a-viewer-sees-card-02-card-20-card-26).
- **Interactions and edge cases:** `tests/suites/zc-card-edges.mjs` (see its header).
- **Live refresh** (CARD-22): HP change, level-up, class change, an unlinked token's own HP, a token rename; a burst of changes redraws once.
- **Designs** (CARD-35 to 38): each row of [Designs](#designs-card-35-to-38); the Game Settings dropdown lists a design made after start; a missing active design falls back to *Name only*; a bad import file is refused; a version 1 file imports.
- **Background** (CARD-30 to 32), using the two test plates in the test world's `pat-test-art/` (both made with Nano Banana; they now also ship as the bundled frames, CARD-33, credited in `CREDITS.md`): **`Card_SlateBrass.png`** (1344×756, a plate on a grey surround with runes along its edges: tests auto-crop and symmetric insets; expected crop about 1205×413, insets about 150 across, as measured; the corners really end about 136 down, which the slice editor fixes) and **`Card_ParchmentIron.jpg`** (1024×512, edge to edge, plain edges: the clean case; expected insets about 127 / 112). 9-slice keeps the corners at one and four lines, drawn at the Frame size; a one-line card is never shorter than its corners plus padding; auto-crop of a plate on a surround; symmetric insets on a plate with runes along its edges; tile; opacity, padding and text colour; each row of [The slice guess](#the-slice-guess-card-31-card-32).
- **Built-in designs** (CARD-36): each fills in without errors in **PF2e** and in **D&D 5e** (needs a D&D 5e test world, see the build checklist) and the Generic ones in a system without either.

## For the guide: making a plate that slices well

For the puppet card guide page (CARD-07). It applies to plates made by hand or by an AI image generator.

1. **Keep the ornaments in the corners:** all decoration (filigree, rivets, wax seals) inside the four corner squares, about 1/8 of the image width each.
2. **Keep the edges straight and even:** a plain band, line or rope along each side. **No ornament in the middle of the top or bottom edge**; it smears when stretched.
3. **Keep the middle plain:** evenly lit, no vignette, no gradient, no text. The text goes here, and it stretches most.
4. **Face it head-on:** no perspective, no drop shadow outside the frame, nothing cut off at the edges.
5. **Wide is best, about 2:1 (e.g. 1024×512)**: it already looks like a card, and image generators make nameplates wide. A square works too if its middle is plain. Corners about **1/8 of the shorter side**. The resolution only affects sharpness: cards draw the corners at the Frame size (20 px at 1080p by default, more on bigger screens), and a card is about 200–370 px wide depending on the screen, so a 1024 px image stays crisp even on 1440p and 4K.
6. **Fill the image edge to edge:** image generators rarely make real transparency, so ask for no background outside the frame. If a plain surround sneaks in anyway, the designer crops it off (CARD-31).
7. **Keep text and runes off the edges:** they look fine at card size (they shrink to texture), but a plain or evenly repeating band stretches better and is easier for the slice guess.

**A prompt to reuse** (swap the parts in brackets):

> A flat, front-facing UI nameplate frame for a fantasy game, [weathered parchment with dark iron corner brackets]. The frame fills the entire image edge to edge: no background, table, wall or margin around it. All ornamentation is confined to the four corners, each corner decoration fitting within a square about 1/8 of the image width. The top, bottom, left and right edges are simple, straight, uniform borders with no central ornaments, no text and no runes, suitable for stretching. The large centre area is a plain, evenly lit [parchment] surface with no text, no symbols, no vignette and no gradient. No perspective, no drop shadow, no text. 1024×512, high detail, game UI asset, 9-slice ready.

Theme ideas: *dark slate framed in aged brass, with blue gemstone corner pieces* (tried 2026-12-31: slices well at Frame size 20, light text) · *weathered parchment with dark iron corner brackets* (tried 2026-12-31: slices cleanly, dark text) · *polished brass with rivets* · *black iron with red wax seal corners* (villains) · *carved wood with vine corners* · *grey stone with runes in the corners* · *faded jade with gold corner caps*.

**Check it:** imagine the image cut into a 3×3 grid about 1/8 in from each side. Each edge strip must stretch without looking wrong, and the middle must be plain.

## Data (sketch)

Internal names stay as they are today where they exist (CARD-40).

```js
// Settings shown in Game Settings (CARD-08): world (GM only) except puppetCardScale
showLabels:      true,                        // shown as "Show puppet cards"
puppetCardWho:   "everyone" | "owner" | "nobody",  // CARD-20, shown as "Full card shown to"
puppetCardScale: 1,                           // CARD-25: per player (client setting), like stageRaise

puppetCardActive: "builtin:name-only",         // CARD-37; shown in Game Settings as a dropdown (choices refreshed on open);
                                               // not found → Name only

// World setting (GM only), edited in the Puppet card designer (CARD-09),
// not listed in Game Settings itself; a "Puppet card designer…" menu button opens it.
// Only the Stage Manager's own designs are stored; built-ins live in the module's code (CARD-36).
puppetCardDesigns: [
  { id: "k3j9…", name: "My classic – stone", version: 1,   // format version (CARD-38)
    pc: {                                     // player characters' cards (NPCs show just their name, CARD-02)
      template: "{{name}}\n…",               // CARD-10 (Handlebars, CARD-11)
      align: "center",                        // CARD-27
      width: { mode: "fit" | "puppet" | "fixed", pct: 90 },  // CARD-29: % of the puppet or of the spot
      fontSize: 13,                           // CARD-25a, px at design size (1080p)
      font: "",                               // "" = Foundry's default (CARD-25)
      bg: {                                   // CARD-30; src "" = the dark box
        src: "…/stone-plate.webp", fit: "slice" | "tile",
        crop: { x: 0, y: 0, w: 0, h: 0 },     // auto-crop (CARD-31); w 0 = none
        frame: 20,                            // Frame size, px on screen (CARD-30)
        insets: { l: 0, t: 0, r: 0, b: 0 },   // image pixels (CARD-31, 32)
        textColor: "#ffffff", shadow: true, opacity: 1, padding: 8
      }
    }
  }
]
// Per puppet (unchanged): label, hideLabel
```

## Effect on `requirements.md`

- PAT-21 to 21d: "label" becomes "puppet card" in the wording; the rules stay, and point here for player characters.
- The settings table and its count (41, after the floor bar height setting was removed) gain the new settings.
- STG-02 (what a stage holds): "label and Hide label" reads "label and Hide puppet card".
- The backlog gains CARD-50 to 54, 56 and 57.
- PAT-39c (the rule for module settings) is amended: a setting may sit behind a button that opens a form (a sub-form) when the design needs room, flagged in advance; the Puppet card designer is the first (CARD-08). **Done 2026-12-31.**

## Open questions

None for the plan (all agreed 2026-12-31). Before building:
- Release v1.0.1 first (the stage link Load change already on `main`), after the STG-17 tests run. The puppet card work lives on the `puppet-card` branch until v1.1.0.

## Build phases (checklist)

Build stops after each phase for the Stage Manager to look. Tests are written with each phase and run only when told.

- [x] Agree on this plan (2026-12-31).

**Phase 1: the core** (cards usable with the built-in designs)
- [x] The Handlebars check (CARD-11); results recorded in its section (2027-01-01).
- [x] Template: Handlebars compile and fill in (methods blocked), the short pieces and PAT's helpers, empty lines and `[gap]`, drawing; `{{name}}` default identical to today's label.
- [x] Layout: alignment and per-line overrides, `[|]` columns (up to three), Fit / Match puppet / Fixed widths, font size with `[large]` / `[small]`; every size scaled by screen height and Card scale.
- [x] Bars: bar1/bar2 (token or prototype token) and two paths, colours, the 120 px minimum, sliding.
- [x] Game Settings: Show puppet cards, Active puppet card design (choices refreshed on open), Full card shown to (world), Card scale on this screen (per player); live refresh (actor and token).
- [x] Following the puppet (spotlight, mirror, cameos); crowding and the spot-width cap.
- [x] Floor bar: height from the active design's full template, per screen; animated when the design or scale changes; no-floor-bar cameos.
- [x] Built-in designs without frames (*Name only*, *Name + HP bar*, *Classic* PF2e / 5e / Generic, *Stat block* PF2e / 5e), words from the language file.
- [x] A **D&D 5e test world**: `pat-5e` in the test Foundry (dnd5e 6.1.2; users Gamemaster and Player 1), made 2027-01-01. Checked there with a level 3 Fighter built from dnd5e's own class ("Borin (5e card test)", kept as a fixture): *Classic* and *Stat block (D&D 5e)* fill in AC, HP, the HP bar, "Level 3: Fighter" and the ability modifiers, with no errors. Speed reads 0 on that bare character because dnd5e 6 takes walking speed from the species. The suite runs in `pat-test` (PF2e); to check the 5e designs, start the test Foundry with `--world=pat-5e`.
- [x] Existing worlds: *Name only* identical to today's label at 1080p (CARD-40): checked 2027-01-01 in the test Foundry (centred 32 px below the feet, 25 px tall).
- [x] Phase 1 tests written: `tests/suites/za-puppet-card.mjs` (not run yet).

**Phase 2: designs**
- [x] Puppet card designer window (`scripts/designer.js`; menu button in Game Settings, under the Active design): design dropdown, template box, piece reference, look settings, live preview, Save / Save and make active / Cancel.
- [x] Designs: the library (New, Duplicate, Rename, Delete), the Active design dropdown, Export / Import (format version, checks).
- [x] Phase 2 and 3 tests written: `tests/suites/zb-card-designs.mjs` (not run yet).

**Phase 3: backgrounds**
- [x] Background in the designer: file picker, 9-slice and tile, Frame size, text colour, opacity, padding, font; minimum card height.
- [x] Slice guess (`scripts/slice-guess.js`: auto-crop, symmetric insets) and slice editor (Symmetric checkbox, Frame size); Node tool (`tools/card-frame-insets.mjs`).
- [x] Bundled frames (`art/card-frames/`): *Parchment & iron* and *Slate & brass*, and framed versions of the Classic designs; credits.
- [x] Phase 3 tests: in `zb-card-designs.mjs` with phase 2's.

**Then**
- [x] Wording changes (label → puppet card) in the UI, `requirements.md`, `stages.md` and the guide; the guide page `docs/guide/puppet-cards.md` with the plate section, and the in-depth reference `docs/guide/puppet-card-templates.md` (opened by the designer's ? button); README, CREDITS and CHANGELOG (1.1.0, unreleased).
- [ ] All tests per [Tests to write](#tests-to-write), run only when told.
