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
