# Changelog

## 1.1.0 (2027-01-01)

### New: puppet cards
- The name label under each puppet is now a **puppet card**. For player characters it can show live values from the character sheet: AC, HP with a bar, speed, level and class, ability modifiers. It updates as the character changes. NPCs still show just their name.
- **Designs:** 13 built-in designs (Name only, the default, looks exactly like the old label; Name + HP bar; Classic and Stat block for PF2e and D&D 5e; Classic Generic; and framed versions), plus your own in the new **Puppet card designer**: a template in Handlebars (Foundry's own template language) with short pieces for icons, bars, columns, alignment and size, a live preview, Export and Import.
- **HP bar and counters:** `[hpbar]` draws a green-to-red HP bar with temporary HP as an extra segment. Counters draw a row of icons, lit and dimmed: the PF2e designs show Focus Points, Dying, Wounded and Hero Points, and the D&D 5e designs show Heroic Inspiration, death saves and Exhaustion. Four icons come with the module (a Focus star, a skull, a blood drop and a red d20), and **Upload icon…** adds your own (JPG, PNG or SVG).
- **Template guide:** a full guide to writing card templates, opened from the **?** button in the designer's title bar.
- **Backgrounds:** any image behind the card, fitted by 9-slice (corners stay crisp) or tiled. The designer crops off a plain surround and guesses where the corners end; drag the slice lines to correct it. Two framed backgrounds come with the module: Parchment & iron and Slate & brass.
- **Who sees the numbers:** Everyone, only the character's owner and the GM, or nobody.
- Cards grow and shrink with each screen like the puppets, and each player can set **Card size on this screen**.
- The floor bar grows by itself to fit the active design's cards.

### Changed
- The **Stage floor bar height** setting is gone: the bar is 64 px (or taller for cards), and each person raises or lowers it with **Raise the stage on this screen**. A height set with the old setting isn't carried over, so a floor bar you had changed goes back to 64 px after updating.
- "Show name labels under puppets" is now **Show puppet cards**; "Hide label" in Backstage is now **Hide puppet card**.

## 1.0.1 (2026-12-31)

### Changed
- **Stage links:** the ⇩ Load icon in a journal's stage link (or Shift+click) now brings Backstage up showing the loaded stage, with its name flashing gold in the title bar, so you can see at once that it loaded and which stage it is. ▶ Go live still leaves the journal in view.

### Guide
- Each main guide page opens with a picture of where that part of Backstage is.
- The Actor Lineup page explains why the lineup shows token images rather than portraits.
- The README opens its Quick start with an "at a glance" GM screen and points GMs to the players' guide to hand out.

## 1.0.0 (2026-12-31)

The first public release of Puppet Art Theater. Everything below is new.

Install from Foundry's **Add-on Modules → Install Module** with the manifest URL `https://github.com/codeadsa/puppet-art-theater/releases/latest/download/module.json`. The full guide: [docs/guide](https://github.com/codeadsa/puppet-art-theater/tree/main/docs/guide).

### The stage
- Any actor, token or image becomes a puppet, in one of six spots along the bottom of the screen. Each spot has a queue of up to four, and only one puppet per spot is visible at a time.
- Puppets place themselves (corners first), start hidden, and can be dragged to any spot or place in a queue.
- Seven puppet transitions (Slide, Fade, Rise, Pop, Walk up, Flip, Cut) plus Random, at four speeds.
- Labels from token names that follow renames; mirroring; half-body framing; a cut-out edge (Dark outline, Rim light or Bokeh) for art with a transparent background.
- Stopped, Live and Frozen: prepare behind the curtain, then go live animating only the differences. Sneak Peek shows the stage to the GM alone.
- Hide puppets (all or NPCs only), Hide all, and Remove menus aimed at NPCs or everyone.

### Faces and emotions
- Faces found automatically (Google's MediaPipe, shipped with the module): idle blinking, a talking mouth, and expressions drawn on the face.
- Mark the face: place the eyes and mouth by hand when detection can't read the art.
- 39 emotions in strength groups, each with an effect, a held pose, a tint and a motion; pin, stopwatch or play once (1×). Type-ahead search with other words for each emotion.

### Talk and spotlight
- Hold a speaker with the talk toggle, or rest the mouse on a puppet (in Backstage or on the stage) to pass the talk for a moment.
- Spotlights: everyone else dims and shrinks.

### Backdrops
- A row of up to ten backdrops (pictures or videos), with a default backdrop, seven backdrop transitions plus Random, and a blurred fill for other shapes.
- Filters saved with each backdrop: weather, creatures (birds, crows, a seagull, a phoenix, butterflies, fairies, fireflies), FX and colour, with degrees and an On now section.
- One-time effects: earthquake, shockwave, lightning, flash, blood, jiggle, spirit swirl.
- The Actor Lineup: players reach, select and target their tokens while a backdrop covers the map; the GM shares tokens into it.

### Sound
- Backdrop ambience: a looping sound per backdrop, crossfading with it and saved with stages; the map's ambient sounds fade down meanwhile.
- Thunderstorm thunder, matched to each strike and the same for everyone.
- Players can switch the backdrop's sound off for themselves.

### Saved stages
- Whole scenes saved by name, with rehearsals (unsaved changes), a running order with Back and Next, sub-stages, Sneak Peek of any stage, copying puppets between stages, and stage links for journal pages (`@Stage[name]{label}`), copied from the Stage Manager or Backstage's title bar with one click.

### Players
- Talk by hovering their own puppet, set its emotion, Request spotlight (also from the token controls), and cameos through Show emotion or the Show Emotion macro.
- The GM's world settings, session mutes and approval cards keep the stage in the GM's hands.

### Also
- Image toolbar on journal images and in image windows: Add to backdrop · Copy art path · Add to stage. Other modules can add buttons to it.
- A key for Backstage (B by default).
- An API for macros, including saved stages.
