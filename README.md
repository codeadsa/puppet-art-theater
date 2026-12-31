# Puppet Art Theater

A Foundry VTT (v14) module that turns character art into a live stage over the map. The GM (the Stage Manager) runs the show from the **Backstage** window; players see puppets, emotions, talk animations and backdrops appear on their screens.

## Features

- **Puppets:** any token, actor or image becomes a puppet in one of six spots along the bottom of the screen, with labels, mirroring, spotlights and transitions.
- **Emotions:** a grouped emotion list (pin, stopwatch or play once), with face features drawn on portraits.
- **Talk animation:** hold a speaker, or hover a puppet to pass the talk; players can talk and set emotions on their own characters.
- **Backdrops:** full-scene backdrops over the map, with effects.
- **Saved stages:** save whole scenes, keep a running order, rehearse while frozen, go live with one click from the Stage Manager or a journal link, and copy puppets between stages.
- **Cameos:** quick one-off appearances from the token HUD, the actor lineup or a macro.

## Install

Not yet listed in Foundry's package browser. To try it, copy this folder into your Foundry `Data/modules` folder as `puppet-art-theater` and enable it in your world.

## Requirements

- Foundry VTT v14.

## Credits

Face and pose tracking uses Google's [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache License 2.0; see `lib/mediapipe/LICENSE`).

The butterflies (`art/creatures/butterfly-*.webp`) are rendered from ["Animated Flying Fluttering Butterfly Loop"](https://skfb.ly/o9Bsw) by LasquetiSpice, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: one wingbeat of its hover animation rendered from nine angles into sprite sheets, with motion blur; recoloured (blue, white and yellow copies); and a "fae" version rendered with a custom see-through, glowing material and bloom.

The birds (`art/creatures/bird-stubby.webp`, `bird-long.webp`) are rendered from ["Updated Bird Alex"](https://skfb.ly/oDvRX) by ahitch3, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: one wingbeat and a glide of its flight rendered from five angles into sprite sheets, as two greyscale layers (plumage and the rest) that are tinted in the game, with light motion blur; and a "long" version with a lengthened tail, wings and neck.

The crow (`art/creatures/crow.webp`) is rendered from ["Animated Crow"](https://skfb.ly/pJVLX) by emptypen2477, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: its own flight clips (a wingbeat, a glide and the glide's opening as a transition) held in place, tilted to fly level and rendered from five angles into a sprite sheet.

The seagull (`art/creatures/seagull.webp`) is rendered from ["seagull v1"](https://skfb.ly/6SIsY) by Julian Johnson-Mortimer, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: the model was given a wing rig and animated (a wingbeat and a glide, the motion taken from "Updated Bird Alex" by ahitch3), its legs hidden, and rendered from five angles into a sprite sheet with light motion blur.

The phoenix (`art/creatures/phoenix.webp`) is rendered from ["phoenix bird"](https://skfb.ly/6vLBp) by NORBERTO-3D, licensed under [Creative Commons Attribution 4.0](http://creativecommons.org/licenses/by/4.0/). Changes: one wingbeat of its flight rendered from nine angles into a sprite sheet (320 px frames), with light motion blur and a light bloom.
