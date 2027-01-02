# Puppet Art Theater

![Downloads (latest version)](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapi.github.com%2Frepos%2Fcodeadsa%2Fpuppet-art-theater%2Freleases%2Flatest&query=%24.assets%5B1%5D.download_count&label=Downloads%20%28latest%20version%29&color=2b82fc&style=for-the-badge) ![Foundry Version](https://img.shields.io/badge/dynamic/json.svg?url=https%3A%2F%2Fraw.githubusercontent.com%2Fcodeadsa%2Fpuppet-art-theater%2Fmain%2Fmodule.json&label=Foundry%20Version&query=$.compatibility.verified&colorB=orange&style=for-the-badge) ![Latest Release](https://img.shields.io/github/v/release/codeadsa/puppet-art-theater?label=LATEST%20RELEASE&color=red&style=for-the-badge) ![Total Downloads](https://img.shields.io/github/downloads/codeadsa/puppet-art-theater/total?label=TOTAL%20DOWNLOADS&color=4c1&style=for-the-badge)

> **A note on how this was made:** this Foundry VTT module was entirely *vibe designed and developed*: designed in conversation and written with an AI coding assistant, from the first requirement to the last test.

> [!NOTE]
> Puppet Art Theater is inspired by [Theatre Inserts](https://foundryvtt.com/packages/theatre), with its use of emoji expressions and presenting actors on the screen.

A Foundry VTT (v14) module that turns character art into a live stage over your map. The GM (the **Stage Manager**) runs the show from the **Backstage** window; the players (the **puppet actors**) watch their characters and NPCs step onto the stage, talk, react and emote, over a backdrop that sets the mood. Dynamic characters with idle blinking and expressions, backdrops with weather, creatures and one-time effects, and whole scenes saved as stages you can go live with in one click.

| An example backdrop… | …can express a variety of moods by adding filters |
|:---:|:---:|
| ![The forest backdrop](docs/guide/assets/media/forest-base.webp) | ![The same forest: stormy, birds and butterflies, warm, cold, dark, bloom](docs/guide/assets/media/forest-feels.webp) |

**The stage:** six puppets over the backdrop…

![Six puppets along the bottom of the forest backdrop: a dwarf, a samurai, a unicorn, Pagma, Foxit and an elf](docs/guide/assets/media/stage-layout.webp)

**…each with its own emotion,** drawn right onto the art: beaming, confused, rage, naughty, shocked, crying.

![The same six puppets, each showing a different emotion](docs/guide/assets/media/stage-emotions.webp)

| Example emotions playing on a puppet |
|:---:|
| ![Pagma playing Rage, Confused, Beaming and Love](docs/guide/assets/media/pagma-emotions.webp) |

## Quick start

**At a glance:** the Game Master's screen during a scene. Six puppets stand on the stage over a forest backdrop (Borin beaming, Pagma talking, Foxit up to no good), the Actor Lineup along the top holds the players' tokens and a goblin ambush, and **Backstage**, the Game Master's control window, runs it all. Players see the same stage, without Backstage.

[![The Game Master's screen: six puppets on the stage over a forest backdrop, the Backstage window at the top right, the Actor Lineup at the top and Foundry's hotbar at the bottom](docs/guide/assets/media/gm-screen.webp)](docs/guide/assets/media/gm-screen.webp)

1. Enable **Puppet Art Theater** in your world.
2. Press **B** (or the theatre-masks button in the token controls) to open **Backstage**.
3. Add a puppet: the **masked-person-with-a-plus** icon on an actor sheet's title bar, <img src="docs/guide/assets/icons/add-to-stage.png" alt="Add to stage icon" height="18"> **Add to stage** on an actor (right-click in the Actors sidebar) or a token (its HUD), or rest the mouse on a spot in Backstage and click its **+**.
4. Click the puppet's **eye** to show it, then **Go live**: your players see it step onto the stage.
5. Click its **talk** icon to give it the talk animation, or its **emotion** badge to pick an emotion.

New to it? The guide's **[Getting started](docs/guide/getting-started.md)** walks through a first scene and the words it uses. The whole guide: **[docs/guide](docs/guide/index.md)**. Hand out to your players the theatrical guidelines: **[A theatrical guideline on how to be a great actor](docs/guide/players.md)**.

## Features

### Puppets and the stage
- Any **actor, token or image** becomes a puppet, standing in one of **six spots** along the bottom of the screen.
- **Six spots, each with a queue of up to four:** line up to 24 puppets in Backstage before the scene starts, all in view at once. Only **one puppet per spot is visible** on stage at a time.
- **Swap in a click:** open another puppet's eye in the same spot, or double-click its thumbnail, and it swaps in, so you can cycle a crowd of speakers through one place.
- **Puppets place themselves:** the first two take the corners, the rest fill in, and new ones wait hidden until you show them. Drag any puppet to another spot or position, or add one straight into a spot with its **+**.
- **Puppet cards** (see below), mirroring, half-body framing, and a **cut-out edge** (dark outline, rim light or bokeh) for art with a transparent background.
- Puppets **enter, move and leave with transitions** (slide, fade, rise…) at the speed you choose.

*More in the guide:* [Puppets and spots](docs/guide/puppets.md) · [Backstage, part by part](docs/guide/backstage.md)

### Puppet cards
- Each puppet stands on a **card** with its name. For **player characters** it can show **live values from the character sheet**: AC, HP with a bar, speed, level and class, ability modifiers. It updates as they take damage or level up.
- Ready-made **designs** for PF2e, D&D 5e and any system, or make your own in the **Puppet card designer**: icons, an HP bar with temp HP, counters (Focus, Dying, Wounded, Hero Points…), up to four columns, a live preview, and a **background image** of your choice that keeps its frame crisp at any size (two framed backgrounds included).
- Choose who sees the numbers: everyone, only the character's owner and the GM, or nobody.

*More in the guide:* [Puppet cards](docs/guide/puppet-cards.md) · [Templates: layout, features and rules](docs/guide/puppet-card-templates.md) · [Making a plate that slices well](docs/guide/puppet-cards.md#making-a-plate-that-slices-well)

### Dynamic characters
- Faces are found in the art automatically, so puppets come alive: **idle blinking**, a **talking mouth**, and **expressions** drawn right onto the portrait.
- When auto-detection can't read a face (stylised art, animals, masks), **Mark the face** lets you place the eyes and mouth by hand: drag the markers onto the picture and the blinking, talking and expressions follow them.
- **Emotions** in groups from mild to strong (Rage, Confused, Beaming, Love and many more), each with its own effect, tint and motion: **pin** it, set a **stopwatch**, or play it **once** (1×).

*More in the guide:* [Faces and emotions](docs/guide/faces-emotions.md) · [Mark the face](docs/guide/faces-emotions.md#mark-the-face)

### Talk and spotlight
- **Hold a speaker** with the talk toggle, or rest the mouse on a puppet to pass the talk to it for a moment, in Backstage or on the stage itself.
- **Spotlight** puppets: everyone else dims.

*More in the guide:* [Talk and spotlight](docs/guide/talk-spotlight.md)

### Backdrops, Filters and Effects
- A row of up to **20 backdrops** (pictures or videos; browse Foundry's files or upload), one click to change.
- **Filters** set the mood and stack: weather (rain, snow, thunderstorm, fog, wind, sunbeams, falling leaves…), **creatures** (birds, crows, a seagull, a phoenix, butterflies, fairies, fireflies), FX (fire, smoke, embers, bloom, vignette, blur, flashback) and colour (warm, cool, tints, darken, saturation, contrast). **On now** keeps the active ones at the top of the list.
- One-time **Effects** for dramatic moments: earthquake, shockwave, lightning, flash, blood, jiggle, spirit swirl.
- **Entrance cues:** give a backdrop effects (and a sound) that play once by themselves every time it appears: a roar and a tremor as the cave comes in.
- No backdrop? The puppets and one-time effects play **over your map** instead.

*More in the guide:* [Backdrops](docs/guide/backdrops.md) · [Every filter and effect](docs/guide/filters-effects.md)

### The Actor Lineup
A backdrop covers the whole map, so vision, walls and fog don't matter while it's up. In lieu of the map, you perform token-like functions with the **Actor Lineup**, a row of token pictures at the top of the screen:

- **Select your own tokens:** click one to select the real token on the map, so your usual token HUD and macros work. Double-click to open its sheet.
- **Target with T:** rest the mouse on any token in the lineup and press **T** (**Shift+T** adds to your targets). It's a real Foundry target, shown with the usual arrows and coloured pips.
- **Roll checks against the target:** because the target is real, attacks, spells, damage and other checks you roll from the sheet or the HUD use it, just as on the map.
- **The GM shares tokens:** the GM's lineup shows every token on the scene; an eye on each shares it with the players (**Share all** at the start of combat). A shared token a player doesn't own can be targeted, but not selected or opened.
- **Straight onto the stage:** players ask with **Request spotlight** or pop in with **Show emotion** from their tokens; the GM adds any token as a puppet, or drags it onto a spot in Backstage.

![The GM's Actor Lineup in an ambush: the player's Elowen, then three goblins and two wolves, each shared with the players](docs/guide/assets/shots/actor-lineup.webp)

*More in the guide:* [The Actor Lineup](docs/guide/backdrops.md#the-actor-lineup)

### Sound
- **Ambience:** give each backdrop its own looping sound, either a playlist sound or a file of your own, with its own volume. It plays for everyone while that backdrop is live and crossfades when the backdrop changes. It keeps playing while the stage is frozen, and it's saved with your stages. A speaker icon on the thumbnail silences it.
- **Filter sounds:** a Thunderstorm's lightning comes with thunder. Close strikes crack at once and distant ones roll in a moment later. Every strike sounds a little different but is the same for everyone. Switch a filter's sound off in its menu.
- **Plays well with your mix:** the map's ambient sounds fade down while the stage has sound and come back after. Your playlists (music) are left alone. Thunder briefly lowers the ambience so it cuts through.
- Players can turn the backdrop's sound off for themselves. Foundry's Ambient volume sets how loud it is.

*More in the guide:* [Sound](docs/guide/sound.md)

### Stages
- **Save whole scenes** as stages and keep a **running order** (with sub-stages for variants); **Back** and **Next** step through it.
- **Freeze** the live stage, rearrange everything behind the curtain, and **Go live** when you're ready: only the differences animate.
- **Sneak Peek** previews the stage (or any saved one) on your screen only.
- Go live from the **Stage Manager**, or from a **stage link**.

*More in the guide:* [Going live and saved stages](docs/guide/stages.md) · [Stage links](docs/guide/stages.md#stage-links)

### For players
- Players can make **their own characters** talk and emote, and play **cameos** (one-off appearances) from the token HUD or the **Show Emotion** macro.
- The GM can mute players' talk, emotions, requests or cameos for the session.

*More in the guide:* [A theatrical guideline on how to be a great actor](docs/guide/players.md)

## Controls and settings
- **B** opens and closes Backstage (Configure Controls → Puppet Art Theater; GMs only; change it there).
- Everything else is under **Configure Settings → Puppet Art Theater**. Players can switch the backdrop filters and the backdrop's sound (see **Sound**) off for themselves, and raise the stage on their own screen.

*More in the guide:* [Every setting, with its default](docs/guide/settings.md) · [Macros and API](docs/guide/api.md) · [Questions and troubleshooting](docs/guide/faq.md)

## Requirements
- **Foundry VTT v14.**
- No other modules needed (no libWrapper, socketlib or Token Magic FX).
- At its core it's designed to be agnostic of any game system: it works with Foundry's own actors, tokens and images. It was developed alongside the Pathfinder Second Edition system, and adds its buttons to two PF2e token HUD modules (Axeom HUD PF2e and pf2e-hud) if they're installed.
- Filters and creatures are drawn on the GPU: on a slow machine, use fewer at once.

## Install
In Foundry, open **Add-on Modules → Install Module** and paste this manifest URL into the **Manifest URL** box at the bottom, then click **Install**:

```
https://github.com/codeadsa/puppet-art-theater/releases/latest/download/module.json
```

Or download `module.zip` from the latest release and unzip it into your Foundry `Data/modules` folder as `puppet-art-theater`. Then enable it in your world.

## Known limits and plans
- English only for now.
- Keyboard navigation inside Backstage is set aside for now.
- The full, in-depth guide: **[Puppet Art Theater guide](https://codeadsa.github.io/puppet-art-theater/)**.

## Credits
See **[CREDITS.md](CREDITS.md)** for the full list with the changes made to each work.

- Inspiration: [Theatre Inserts](https://foundryvtt.com/packages/theatre), which brings character art on screen for whoever is talking. Thanks to its authors and maintainers.
- Face and pose tracking: Google's [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache License 2.0).
- Creatures rendered from 3D models, all [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/): ["Animated Flying Fluttering Butterfly Loop"](https://skfb.ly/o9Bsw) by LasquetiSpice · ["Updated Bird Alex"](https://skfb.ly/oDvRX) by ahitch3 · ["Animated Crow"](https://skfb.ly/pJVLX) by emptypen2477 · ["seagull v1"](https://skfb.ly/6SIsY) by Julian Johnson-Mortimer · ["phoenix bird"](https://skfb.ly/6vLBp) by NORBERTO-3D.
- Thunder sound effects from [Pixabay](https://pixabay.com/sound-effects/) (Pixabay Content License) by u_q2hb2391vb, freesound_community, Aman Kumar, Universfield and Paul (PWLPL).
- README and guide images: the forest backdrop, the characters (the dwarf, the samurai, the unicorn, Pagma, Foxit, the Elf Maiden, the monk and the Anarchist) and the goblins and wolves were generated with **Nano Banana** (Google's Gemini image model).

## License
Free to use, change, fork and share for **non-commercial** purposes, with credit:

- **Code:** [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0).
- **The module's own art, images and text:** [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- **Works by others** keep their own licences (see [CREDITS.md](CREDITS.md)).

Full terms in **[LICENSE](LICENSE)**.

**Contributing:** by submitting a change, you agree that the maintainer may license your contribution under these terms or under other terms.
