# Credits

Puppet Art Theater was inspired by, or uses, the following works. Thank you to their authors.

## Inspiration

- **[Theatre Inserts](https://foundryvtt.com/packages/theatre)** (Foundry VTT module, id `theatre`). Puppet Art Theater was inspired by it: character art brought on screen for whoever is talking, with emotes. Puppet Art Theater is a new module built on that idea; it replaces Theatre Inserts rather than running beside it. Thanks to its authors and maintainers.

## Software

Face and pose tracking uses Google's [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache License 2.0; see `lib/mediapipe/LICENSE`).

## Creature sprite sheets

Each creature is rendered from a 3D model into sprite sheets by the tools in `tools/sprites/`. All models are licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/).

- The butterflies (`art/creatures/butterfly-*.webp`) are rendered from ["Animated Flying Fluttering Butterfly Loop"](https://skfb.ly/o9Bsw) by LasquetiSpice, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: one wingbeat of its hover animation rendered from nine angles into sprite sheets, with motion blur; recoloured (blue, white and yellow copies); and a "fae" version rendered with a custom see-through, glowing material and bloom.

- The birds (`art/creatures/bird-stubby.webp`, `bird-long.webp`) are rendered from ["Updated Bird Alex"](https://skfb.ly/oDvRX) by ahitch3, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: one wingbeat and a glide of its flight rendered from five angles into sprite sheets, as two greyscale layers (plumage and the rest) that are tinted in the game, with light motion blur; and a "long" version with a lengthened tail, wings and neck.

- The crow (`art/creatures/crow.webp`) is rendered from ["Animated Crow"](https://skfb.ly/pJVLX) by emptypen2477, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: its own flight clips (a wingbeat, a glide and the glide's opening as a transition) held in place, tilted to fly level and rendered from five angles into a sprite sheet.

- The seagull (`art/creatures/seagull.webp`) is rendered from ["seagull v1"](https://skfb.ly/6SIsY) by Julian Johnson-Mortimer, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: the model was given a wing rig and animated (a wingbeat and a glide, the motion taken from "Updated Bird Alex" by ahitch3), its legs hidden, and rendered from five angles into a sprite sheet with light motion blur.

- The phoenix (`art/creatures/phoenix.webp`) is rendered from ["phoenix bird"](https://skfb.ly/6vLBp) by NORBERTO-3D, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: one wingbeat of its flight rendered from nine angles into a sprite sheet (320 px frames), with light motion blur and a light bloom.

## Sound effects

The thunder for the Thunderstorm filter (`sounds/thunder/`), all from [Pixabay](https://pixabay.com/sound-effects/) under the [Pixabay Content License](https://pixabay.com/service/license-summary/). Changes: none to the files; the module plays them at slightly varied pitch and volume, and plays parts of some.

- `close-clap.mp3`: "Thunder Clap" by [u_q2hb2391vb](https://pixabay.com/users/u_q2hb2391vb-55487232/) from Pixabay.
- `close-big-clap.mp3`: "Big Thunder Clap" by [freesound_community](https://pixabay.com/users/freesound_community-46691455/) from Pixabay.
- `close-strike.mp3`: "Thunder Strike" by [Aman Kumar](https://pixabay.com/users/tanweraman-29554143/) from Pixabay.
- `middle-loud.mp3`: "Loud Thunder" by [Universfield](https://pixabay.com/users/universfield-28281460/) from Pixabay.
- `middle-loud-2.mp3`: "Loud Thunder Sound Effect" by [Paul (PWLPL)](https://pixabay.com/users/pwlpl-16464651/) from Pixabay.
- `distant-peals.mp3`: "Peals of Thunder" by [Universfield](https://pixabay.com/users/universfield-28281460/) from Pixabay.

## README and guide images

- The forest backdrop (`docs/guide/assets/media/forest-base.webp`, `forest-feels.webp`, `stage-layout.webp`, `stage-emotions.webp`; the original is `docs/media/source/Forest_Fantasy.jpeg`): generated with **Nano Banana** (Google's Gemini image model). The animated version shows the module's own filters over it.
- The characters (the dwarf, the samurai, the unicorn, Pagma, Foxit, the Elf Maiden, the monk and the Anarchist; originals in `docs/media/source/`): all generated with **Nano Banana** (Google's Gemini image model). They appear on the stage in the README and throughout the guide's screenshots (`docs/guide/assets/`); the emotions are the module's own, drawn on the art.
- Pagma on her own (`docs/guide/assets/media/pagma-emotions.webp`; the original is `docs/media/source/Pagma_Alpha.png`): generated with **Nano Banana**. The animation shows the module's own emotions on her.
- The goblins and wolves of the guide's ambush (`docs/media/source/Portrait_Goblin.png`, `Portrait_Wolf.png`): generated with **Nano Banana**.
