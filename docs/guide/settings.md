---
title: Settings
nav_order: 12
---

# Settings

Every module setting is listed directly under **Game Settings → Configure Settings → Puppet Art Theater**, grouped under headings. Each setting's hint states its default, so it's easy to put back.

---

Settings marked **(you)** are client settings: each player and the GM sets their own, and they only affect that computer. The rest are world settings, set by the GM for everyone.

## Puppets & Stage

| Setting | Default | What it does |
|---|---|---|
| **Puppet max height (% of screen height)** | 40 | The tallest a puppet is drawn, keeping its shape. A very wide image is drawn smaller to fit its spot. |
| **Stage floor bar height (px)** | 64 | The dark bar the puppets stand on; their labels sit inside it. 0 = no bar. |
| **Raise the stage on this screen (px)** (you) | 50 | Lifts the floor bar and puppets on your screen only, clear of a toolbar along the bottom. |
| **Show name labels under puppets** | On | The master switch for labels. Each puppet can still hide its own. |
| **Activate stage when first puppet is added** | On | Adding a puppet to an empty stage shows it and goes live at once, without a backdrop. |
| **Hide stage when the scene changes** | Off | Hides the stage when the GM activates a different scene (just viewing one doesn't count). |
| **NPC emotion when a loaded stage has none** | Switch emotion off | When a stage goes live with no emotion for an NPC already on stage: switch it off (kept) or keep showing it. See [Saved stages](stages.md#what-happens-to-characters-in-both-stages). |

The **Cut-out edge** (None, Dark outline, Rim light, Bokeh) is chosen in Backstage's bottom panel, not here.

## Talk Animation & Spotlight

| Setting | Default | What it does |
|---|---|---|
| **Hover delay before talk animation (ms)** | 450 | How long the mouse rests on a Backstage thumbnail before that puppet talks. |
| **Hover delay on the stage (ms)** | 700 | The same for puppets on the stage (the GM's hover on any, a player's on their own). |
| **GM hover-to-talk on the stage** | On | The GM resting the mouse on a puppet on the stage makes it talk. |
| **Players can talk by hovering their puppet** | On | See [A theatrical guideline on how to be a great actor](players.md). |
| **Players can set their puppet's emotion** | On | The emoji button on their own puppet. |
| **Players can request to be on stage** | On | Request spotlight. |
| **Players can show cameos** | On | Cameos from the token HUD, Actor Lineup or the Show Emotion macro. |
| **Players can steal the show** | On | Cameos while the stage is live and their character isn't on it. |
| **Auto-accept players' cameos** | On | Off: each cameo shows the GM an approval card first. |
| **Spotlight the puppet during its talk animation** | On | Whoever talks is spotlit automatically. Spotlights set by the GM always work. |
| **Spotlight: others dim to (% brightness)** | 50 | How bright the other puppets stay while someone is spotlit. |

## Face

| Setting | Default | What it does |
|---|---|---|
| **Face features** | On | The master switch: face detection, face expressions, half-body zoom, mouth flap and blinking. Off: none of these, and nothing is loaded. |
| **Face expressions on the puppet's face** | On | Draws the emotion on the puppet's own face. |
| **Mouth flap during the talk animation** | Mouth only | None · Mouth only · Mouth + blinking. |
| **Idle blink** | On | Puppets blink now and then while not talking. |
| **Auto-zoom to half-body portrait** | On | Zooms full-body art to head-to-waist where a face is found. Each puppet can switch it off. |
| **Timed emotion length (sec)** | 30 | How long the stopwatch holds an emotion. |

## Backdrop

| Setting | Default | What it does |
|---|---|---|
| **Backdrop effects on this screen** (you) | On | Shows the backdrop filters on this computer. Switch off on a slow machine. |
| **Backdrop sound on this screen** (you) | On | Plays the backdrop's ambience and filter sounds on this computer. Foundry's Ambient volume sets how loud. |
| **Default backdrop** | The shipped curtain | Pinned leftmost in the backdrop row. Empty = none. |

## Puppet Transition Animation

| Setting | Default |
|---|---|
| **Very slow speed (%)** | 50 |
| **Slow speed (%)** | 75 |
| **Fast speed (%)** | 125 |
| **Duration: Slide (sec)** | 0.8 |
| **Duration: Fade (sec)** | 0.5 |
| **Duration: Rise (sec)** | 0.7 |
| **Duration: Pop (sec)** | 0.45 |
| **Duration: Walk up (sec)** | 1.6 |
| **Duration: Flip (sec)** | 0.7 |

The speeds are playback speeds (100% = normal) and apply to backdrop transitions too.

## Backdrop Transition Animation

| Setting | Default |
|---|---|
| **Duration: backdrop Crossfade (sec)** | 0.8 |
| **Duration: backdrop Black fade (sec)** | 1.0 |
| **Duration: backdrop Slide left (sec)** | 1.0 |
| **Duration: backdrop Slide right (sec)** | 1.0 |
| **Duration: backdrop Slide up (sec)** | 1.0 |
| **Duration: backdrop Slide down (sec)** | 1.0 |

## Controls

**Configure Controls → Puppet Art Theater → Open / close Backstage**: default **B**, GMs only.
