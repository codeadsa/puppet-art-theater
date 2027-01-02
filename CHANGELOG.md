# Changelog

## 1.3.2 (2027-01-02)

### New
- **Backdrop links:** copy a link to a backdrop with the new link icon on its thumbnail, and paste it into a journal: `@Stage[Forest:Night_Scene.jpg]` shows **▶ ⇩ Forest: Night_Scene.jpg** and goes live with that stage showing that backdrop. Backdrop names (their file names) are now unique within a stage: a second `night.jpg` becomes `night (2).jpg`. The default backdrop's link follows the module setting.
- **Several tokens at once:** select tokens on the map, right-click one of them and click **Add to stage**. A small window asks: **Add to existing \<name\> stage** (they go in by the fill order, switched off, and the stage stays as it is, ready for you to arrange; one message for all of them) or **Show all in a new stage**. With one token, a click still adds it straight away.
- **Show all in a new stage:** a new, automatically named stage with everyone visible (one per spot; past six, the rest wait behind), no backdrop, live straight away. **Shift+click** Add to stage goes straight there, no question. The stage you were on keeps its changes.
- **Fill order setting:** **Both edges first, then the middle fills in** (1, 6, 2, 3, 4, 5, as before) or **Left to right** (1 to 6).
- **Add puppet finds compendium actors:** the actor search in a spot's **+** window now also looks in the actor compendiums (your system's bestiaries, modules' and your own), after your world's actors. Adding one imports it into your world, in an actor folder called **Puppet Art Theater**; picking it again later uses that copy.
- **Drag a creature onto a spot:** drag an actor from **Quick Insert**, the Actors sidebar or a compendium window onto a spot in Backstage, and it lands right there. Creatures only (not loot, vehicles, parties, hazards, armies or groups); a compendium creature is imported into your world first, like in Add puppet.
- **Side views and cyclopes:** a face can have just one visible eye. Pictures facing well to one side are recognised by themselves; in **Mark face… / Adjust face…** a new **Eyes** row picks **Both**, **Facing left**, **Facing right** or **One (in the middle)**. The puppet blinks with the eye that's there, emotions draw only on it (no lid, brow or tear floating on a hidden eye), and on a side view mouths are drawn narrower, turned the way the face looks. Pictures already checked are looked at again once, to spot side views.

### Changed
- **Copy stage link** copies `@Stage[name]` straight away, with no dialog asking for the button's text (stage names are unique, so the name is enough). For other words on the button, type them in the journal: `@Stage[name]{text}`.
- **Show newly added puppets when nobody is showing** (was "Activate stage when first puppet is added"): it now also works on a stage whose puppets are all switched off, not only an empty one. The puppets you add show (one per spot) and the stage goes live; while paused, only the queued stage changes. Adding several tokens with Add to existing never switches them on.
- **Add to stage has a new icon:** a person whose head is a smiling theatre mask, with a plus, in place of the plain person with a plus. It ties the button to the theatre while staying clearly different from Show emotion's two masks beside it. It is the same everywhere Add to stage appears: token HUD, actor sheet title bar, Actor Lineup, image toolbar and pop-outs, the Actors sidebar menu and the Add puppet window.

### Fixed
- **Hidden puppets while Stopped:** the Hide menu is now in Backstage's bottom panel in every state. Puppets (or NPCs) hidden with Hide puppets stay hidden through Hide all and are saved with the stage, but while Stopped there was no way to show them again. Stopped, the menu has just Hide puppets / Show puppets.
- The "stage is full" message said 30 places; it's 24.
- **Sneak Peek click on a busy screen:** a click on a stage's peek icon in the Stage Manager could show nothing if the screen took a moment to draw the peek: the late release was taken for the end of a hold. The click is now timed by when you pressed and let go, not by when the screen got to it.

### Guide
- **Backdrops** now mentions entrance cues: the clapperboard on a thumbnail, that a backdrop's entrance cue goes with it, and that it plays once its transition finishes, with links to the Effects and Sound pages.

## 1.3.1 (2027-01-02)

### Changed
- **Backdrop row:** now holds up to **20** backdrops (it was 10); the default backdrop still counts as one of them. The row scrolls sideways when they don't all fit.
- **One drop-down at a time in Backstage:** opening any of them (Hide, Remove, Ambience, Filters, Effects, Emotion) closes whichever other one was open. A list with a search typed in stays open when the mouse passes over another button; a click still switches.
- **Filters and Effects:** clicking a row's name (ticking Rain, switching Butterflies on, playing Lightning) closes that row's strengths or panel until the mouse leaves the row, so it no longer stays open under the mouse.

### Fixed
- Moving from one panel filter to another (Butterflies to Birds) no longer leaves the first one's panel open behind the second.

### Guide
- **The backdrop row** explains the Filters icon and the speaker on a thumbnail: click to switch a backdrop's filters off and on, or to silence and play its ambience, without selecting it. It also says the default backdrop counts toward the twenty.

## 1.3.0 (2027-01-01)

### New
- **Entrance cues:** give a backdrop an entrance cue, one or more one-time Effects (each at its own strength) that play once by themselves every time it appears, right after its transition: a thunderclap as the storm scene comes in. Set them with the **clapperboard** (a new open-clapperboard icon) beside each strength in the Effects list. With a backdrop selected, that list now opens even while the stage is Stopped, so cues can be set up before the show. A backdrop with an entrance cue shows a clapperboard on its thumbnail, beside the Filters icon. Each screen plays it when its own transition ends, so no one sees it twice and a reload doesn't replay it.
- **Entrance cue sound:** the cue can also have a sound that plays once, with its effects, like a monster's roar. Click the **clapperboard** beside any sound in the Ambience list; it has its own volume, and the backdrop's looping ambience dips while it plays.

### Changed
- **Sneak Peek:** a press shorter than half a second on a stage's peek icon now counts as a click (it was 0.35 s), so a slow click or a touchpad tap shows the 5 s peek instead of flashing it away.
- **Emotion search:** *frustrated* finds Anger.

### Guide
- The Filters and Effects page has a new **Entrance cues** section and the Sound page an **Entrance cue sound** section, each with a new picture.
- The players' guide shows all six of a player's settings in one picture, listed in the order the settings window shows them, and says that a stopwatch emotion ends on No emotion.
- The README's download badges read **Downloads (latest version)** and **Total downloads**.

## 1.2.0 (2027-01-01)

### New
- **Zoom** for half-body pictures: a slider in Backstage (50–250%) zooms each picture's half-body frame in or out around the head, so everyone's bust can be the same size. It belongs to the picture, so every puppet and saved stage using it follows.
- **Height:** Normal, Slightly shorter, Short or Very short. Shorter characters stand lower (10 · 20 · 30% of their height, hidden behind the floor bar), so a dwarf isn't as tall as a human. Kept on the character; Automatic takes it from the size on a PF2e or D&D 5e sheet (Small → Short, Tiny → Very short).
- **Card position:** puppet cards now sit **on the stage, like subtitles**, resting on the floor bar's top edge in front of their puppets, so the floor bar stays 64 px. The setting **Card position** puts them back **in the floor bar**. Cards also wait for their puppet's entrance to finish, then fade in, and fade out first when it leaves.
- **Numbers in the bar:** add `:showValues` to any bar (`[hpbar:showValues]`) and it shows its numbers inside it, like 229/250 (or 292+26/386 with temp HP), with a red heart on an HP bar. New **Compact** designs for PF2e and D&D 5e (also on the Parchment and Slate plates) use it: the name, level and class, the HP bar with its numbers, and the counters.
- **The default curtain comes alive:** in a new world, the module's curtain backdrop starts with the **Dust motes** Filter. Change its Filters and your choice is kept; a default picture of your own starts with none, and existing worlds are unchanged.
- **Talk with your voice:** players can turn on **Talk when I speak** so their puppet talks whenever their microphone hears them, with any voice app (Discord, or round the table). No sound leaves their computer. Both it and **Microphone sensitivity** are in Configure Settings, where a live meter shows the microphone's level against the point where talking starts, and a line under it names the microphone being monitored. Tables on Foundry's own voice chat get it with no setup (the Stage Manager talks by mouse-over, as before).
- **Lighter on the graphics card:** while a backdrop fully covers a live stage, the map underneath isn't drawn. Its effects, tokens and sounds keep running; it's drawn again as soon as the backdrop starts to leave.

### Changed
- **Puppets follow a new portrait:** change an actor's portrait and every puppet made from it switches to it straight away, on every screen, whether the stage is Stopped, Live or Frozen, keeping its spot, label and settings. A puppet that missed earlier changes catches up. A puppet added with a picture of its own (other art of that character) keeps it, and so does a plain image. Faces are found again in the new picture; a face placed by hand belongs to the old picture, so place it again if needed. (Before, a puppet kept the picture it was added with.)
- **Mark the face keeps the half-body zoom:** placing a face by hand on a picture detection had framed keeps detection's zoom; the markers only move the eyes and mouth. Before, a hand-placed face on stylised art (a big head on a small body) could switch the zoom off. Faces marked by hand on other pictures now measure the head the way detection does. For a face marked before this, use **Back to automatic**, then mark it again.

### Fixed
- A thin dark line no longer shows at the end of card bars (HP bars and others).

### Guide
- The players' guide has a new **Talk with your voice** section, with a picture of the settings, and its troubleshooting covers the microphone. Its talking picture now shows the mouth moving too.
- Settings, Puppets, Faces and emotions, Backdrops and the puppet card pages cover Zoom, Height, Card position, the Dust motes curtain and the map pause. The template guide explains `:showValues`.
- The README shows download, release and Foundry version badges.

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
