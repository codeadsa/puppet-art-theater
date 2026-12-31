# Puppet Art Theater

> **A note on how this was made:** this Foundry VTT module was entirely *vibe designed and developed*: designed in conversation and written with an AI coding assistant, from the first requirement to the last test.

A Foundry VTT (v14) module that turns character art into a live stage over your map. The GM (the **Stage Manager**) runs the show from the **Backstage** window; the players (the **puppet actors**) watch their characters and NPCs step onto the stage, talk, react and emote, over a backdrop that sets the mood. Dynamic characters with idle blinking and expressions, backdrops with weather, creatures and one-time effects, and whole scenes saved as stages you can go live with in one click.

| One backdrop… | …many moods |
|:---:|:---:|
| ![The forest backdrop](docs/media/forest-base.webp) | ![The same forest: stormy, birds and butterflies, warm, cold, dark, bloom](docs/media/forest-feels.webp) |

**The stage:** six puppets over the backdrop…

![Six puppets along the bottom of the forest backdrop: a dwarf, a samurai, a unicorn, Pagma, Foxit and an elf](docs/media/stage-layout.webp)

**…each with its own emotion,** drawn right onto the art: beaming, confused, rage, naughty, shocked, crying.

![The same six puppets, each showing a different emotion](docs/media/stage-emotions.webp)

| One puppet, played once into each emotion |
|:---:|
| ![Pagma playing Rage, Confused, Beaming and Love](docs/media/pagma-emotions.webp) |

## Quick start

1. Enable **Puppet Art Theater** in your world.
2. Press **B** (or the theatre-masks button in the token controls) to open **Backstage**.
3. Add a puppet: the **person-with-a-plus** icon on an actor sheet's title bar, **Add to stage** on an actor (right-click in the Actors sidebar) or a token (its HUD), or rest the mouse on a spot in Backstage and click its **+**.
4. Click the puppet's **eye** to show it, then **Go live**: your players see it step onto the stage.
5. Click its **talk** icon to give it the talk animation, or its **emotion** badge to pick an emotion.

## Features

### Puppets and the stage
- Any **actor, token or image** becomes a puppet, standing in one of **six spots** along the bottom of the screen.
- **Six spots, each with a queue of up to four:** line up to 24 puppets in Backstage before the scene starts, all in view at once. Only **one puppet per spot is visible** on stage at a time.
- **Swap in a click:** open another puppet's eye in the same spot and it swaps in, so you can cycle a crowd of speakers through one place.
- **Puppets place themselves:** the first two take the corners, the rest fill in, and new ones wait hidden until you show them. Drag any puppet to another spot or position, or add one straight into a spot with its **+**.
- **Labels**, mirroring, half-body framing, and a **cut-out edge** (dark outline, rim light or bokeh) for art with a transparent background.
- Puppets **enter, move and leave with transitions** (slide, fade, rise…) at the speed you choose.

### Dynamic characters
- Faces are found in the art automatically, so puppets come alive: **idle blinking**, a **talking mouth**, and **expressions** drawn right onto the portrait.
- When auto-detection can't read a face (stylised art, animals, masks), **Mark the face** lets you place the eyes and mouth by hand: drag the markers onto the picture and the blinking, talking and expressions follow them.
- **Emotions** in groups from mild to strong (Rage, Confused, Beaming, Love and many more), each with its own effect, tint and motion: **pin** it, set a **stopwatch**, or play it **once** (1×).

### Talk and spotlight
- **Hold a speaker** with the talk toggle, or rest the mouse on a puppet to pass the talk to it for a moment, in Backstage or on the stage itself.
- **Spotlight** puppets: everyone else dims.

### Backdrops, Filters and Effects
- A row of up to **10 backdrops** (pictures or videos; browse Foundry's files or upload), one click to change.
- **Filters** set the mood and stack: weather (rain, snow, thunderstorm, fog, wind, sunbeams, falling leaves…), **creatures** (birds, crows, a seagull, a phoenix, butterflies, fairies, fireflies), FX (fire, smoke, embers, bloom, vignette, blur, flashback) and colour (warm, cool, tints, darken, saturation, contrast). **On now** keeps the active ones at the top of the list.
- One-time **Effects** for dramatic moments: earthquake, shockwave, lightning, flash, blood, jiggle, spirit swirl.
- No backdrop? The stage, filters and effects play **over your map** instead.

### Sound
- **Ambience:** give each backdrop its own looping sound, either a playlist sound or a file of your own, with its own volume. It plays for everyone while that backdrop is live and crossfades when the backdrop changes. It keeps playing while the stage is frozen, and it's saved with your stages. A speaker icon on the thumbnail silences it.
- **Filter sounds:** a Thunderstorm's lightning comes with thunder. Close strikes crack at once and distant ones roll in a moment later. Every strike sounds a little different but is the same for everyone. Switch a filter's sound off in its menu.
- **Plays well with your mix:** the map's ambient sounds fade down while the stage has sound and come back after. Your playlists (music) are left alone. Thunder briefly lowers the ambience so it cuts through.
- Players can turn the backdrop's sound off for themselves. Foundry's Ambient volume sets how loud it is.

### Stages
- **Save whole scenes** as stages and keep a **running order** (with sub-stages for variants); **Back** and **Next** step through it.
- **Freeze** the live stage, rearrange everything behind the curtain, and **Go live** when you're ready: only the differences animate.
- **Sneak Peek** previews the stage (or any saved one) on your screen only.
- Go live from the **Stage Manager**, or from a **journal link**.

### For players
- Players can make **their own characters** talk and emote, and play **cameos** (one-off appearances) from the token HUD or the **Show Emotion** macro.
- The GM can mute players' talk, emotions, requests or cameos for the session.

## Controls and settings
- **B** opens and closes Backstage (Configure Controls → Puppet Art Theater; GMs only; change it there).
- Everything else is under **Configure Settings → Puppet Art Theater**. Players can switch the backdrop filters and the backdrop's sound (see **Sound**) off for themselves, and raise the stage on their own screen.

## Requirements
- **Foundry VTT v14.**
- No other modules needed (no libWrapper, socketlib or Token Magic FX).
- Developed with the Pathfinder Second Edition system.
- Filters and creatures are drawn on the GPU: on a slow machine, use fewer at once.

## Install
Not yet in Foundry's package browser. To try it, copy this folder into your Foundry `Data/modules` folder as `puppet-art-theater` and enable it in your world.

## Known limits and plans
- **Playbills** (a stage as text you can paste into a journal) are planned, not built yet.
- English only for now.
- Keyboard navigation inside Backstage is set aside for now.
- A full, in-depth guide is coming as a wiki.

## Credits
See **[CREDITS.md](CREDITS.md)** for the full list with the changes made to each work.

- Face and pose tracking: Google's [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache License 2.0).
- Creatures rendered from 3D models, all [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/): ["Animated Flying Fluttering Butterfly Loop"](https://skfb.ly/o9Bsw) by LasquetiSpice · ["Updated Bird Alex"](https://skfb.ly/oDvRX) by ahitch3 · ["Animated Crow"](https://skfb.ly/pJVLX) by emptypen2477 · ["seagull v1"](https://skfb.ly/6SIsY) by Julian Johnson-Mortimer · ["phoenix bird"](https://skfb.ly/6vLBp) by NORBERTO-3D.
- Thunder sound effects from [Pixabay](https://pixabay.com/sound-effects/) (Pixabay Content License) by u_q2hb2391vb, freesound_community, Aman Kumar, Universfield and Paul (PWLPL).
- README images: the forest backdrop and all six characters (the dwarf, the samurai, the unicorn, Pagma, Foxit and the Elf Maiden) were generated with **Nano Banana** (Google's Gemini image model).

## License
Free to use, change, fork and share for **non-commercial** purposes, with credit:

- **Code:** [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0).
- **The module's own art, images and text:** [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).
- **Works by others** keep their own licences (see [CREDITS.md](CREDITS.md)).

Full terms in **[LICENSE](LICENSE)**.

**Contributing:** by submitting a change, you agree that the maintainer may license your contribution under these terms or under other terms.
