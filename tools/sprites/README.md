# Creature sprite sheets (Puppet Art Theater, PAT-67d / PAT-67e)

Tools that render the module's `art/creatures/*.webp` sheets from 3D models. Nothing here ships with the module; only
the rendered sheets do. This folder is the whole workspace: the render server serves it as its root. It lives in the
module's repo (`tools/sprites/`) and is left out of release zips (`.gitattributes`). The tools, the models (`*-model/`)
and the renders (`sheets/`) are committed; only `node_modules` isn't (`npm install` brings it back). Each model's
original download is also kept in `C:\RPG\Temp` (named below).

```
sprites/
  README.md
  tools/              ← the renderer: render.html, render-phoenix.html, render-bird.html, render-gull.html, render.mjs, helpers, node_modules (three 0.170)
  crow-model/         ← the unzipped crow: source/Crow.fbx (it came as a zip inside the zip), textures/T_Crow_D.png
  seagull-model/      ← the unzipped seagull: source/base.fbx, textures/*.jpg
  bird-model/         ← the unzipped bird: source/bird_animations_alex (1).glb, textures/…
  butterfly-model/    ← the unzipped butterfly: source/Fluttering butterfly.glb, textures/…
  phoenix-model/      ← the unzipped phoenix: source/fly.fbx, textures/…
  sheets/
    seagull/          ← seagull-seagull.webp (in the module as seagull.webp), the full-size .png, seagull-check.png (frames over a sky)
    bird/             ← bird-stubby / bird-long: the sheets now in the module (.webp), full-size .png, tinted -preview.png
    butterfly/        ← the sheets now in the module (+ butterfly.png / butterfly-fae.png, the full-size renders)
      tried/          ← earlier versions, kept for comparison
    phoenix/          ← the sheet now in the module (+ phoenix.png)
      tried/          ← earlier versions (sharp, 160 px, heavier blurs)
```

## Setup
```
cd tools/sprites/tools          (from the module's folder)
npm install          (three@0.170.0, MIT; only used here to render; already installed)
```
`render.mjs` uses the PAT test driver (`tests/lib/drv.mjs`, in this repo) to run headless Edge, and serves the folder
named as its first argument on 127.0.0.1:8877. The page is `tools/render.html` unless `PAGE` says otherwise.

Usage: `node render.mjs <workspace> <out.png> "<options JSON>"` → writes `<out>.png` (full size) and `<out>-<name>.webp`
(plus `<out>-blue/white/yellow.webp` when `variants` is on, and `<out>-preview.png` from render-bird.html). All commands below run from `tools/`, with
`W=<module folder>/tools/sprites`.

## Butterfly (`art/creatures/butterfly-*.webp`, PAT-67e)
"Animated Flying Fluttering Butterfly Loop" by LasquetiSpice (https://skfb.ly/o9Bsw), CC BY 4.0 (credited in the module
README). Download kept at `C:\RPG\Temp\animated-flying-fluttering-butterfly-loop.zip`.

What the model needed:
* Its colours use KHR_materials_pbrSpecularGlossiness, which three.js dropped: `render.html` puts the colour
  (`gltf_embedded_0.png`) and normal (`gltf_embedded_2.png`) textures back on by hand.
* Its UVs are upside down (v from the bottom): the textures are loaded with `flipY = true`.
* Its "hover" clip (1.367 s) holds FIVE wingbeats: one beat is rendered (`from` 0.046 to `to` 0.242 of the clip, wing-high
  to wing-high). `track.mjs` prints the wingtip height through the clip if this needs checking again.
* Wing and body are told apart by the skin (bones named *wings*), for the Fae look.

Natural colours (orange render + blue, white, yellow recolours):
```
node render.mjs $W $W/sheets/butterfly/butterfly.png "{\"yawsDeg\":[0,22.5,45,67.5,90,112.5,135,157.5,180],\"frames\":32,\"cols\":16,\"cell\":384,\"out\":128,\"blur\":10,\"shutter\":2.5,\"from\":0.046,\"to\":0.242}"
```
Fae (its own material, bloom, no recolours):
```
node render.mjs $W $W/sheets/butterfly/butterfly-fae.png "{\"yawsDeg\":[0,22.5,45,67.5,90,112.5,135,157.5,180],\"frames\":32,\"cols\":16,\"cell\":384,\"out\":128,\"blur\":10,\"shutter\":2.5,\"from\":0.046,\"to\":0.242,\"look\":\"fae\",\"bloom\":1,\"variants\":false,\"name\":\"fae\"}"
```
(That writes `butterfly-fae-fae.webp`: rename it to `butterfly-fae.webp`.) Then copy
`butterfly-{orange,blue,white,yellow,fae}.webp` into the module's `art/creatures/`.

The game reads the layout from `BUTTERFLY_SHEET` in `scripts/backdrop-fx.js` (cell 128, 9 angles at 22.5°, 32 frames,
16 columns): change both together.

## Phoenix (`art/creatures/phoenix.webp`, PAT-67d)
"phoenix bird" by NORBERTO-3D (https://skfb.ly/6vLBp), CC BY 4.0 (credited in the module README). Download kept at
`C:\RPG\Temp\phoenix-bird.zip`. Rendered with `render-phoenix.html` (FBX; its .tga textures come as .tga.png and are put
on by hand, colour + glow per material, so the "TGA loader not found" warnings are expected; it's modelled at ~10,000×
the butterfly's scale, so the camera's near/far follow the model).
* Its one clip "Take 001" (3.333 s) holds FOUR wingbeats: one is rendered (0.05 → 0.30).
* It faces +X: turn 0 is the side view, so the angles are offset by −90 to match the butterfly layout (row 0 front).
* HD packed sheet (320 px frames) with the faintest motion blur: 4 snapshots across a quarter of a frame's time.
```
PAGE=render-phoenix.html node render.mjs $W $W/sheets/phoenix/phoenix.png "{\"clipName\":\"Take 001\",\"yawsDeg\":[-90,-67.5,-45,-22.5,0,22.5,45,67.5,90],\"frames\":16,\"cols\":12,\"pack\":true,\"cell\":640,\"out\":320,\"margin\":0.92,\"blur\":4,\"shutter\":0.25,\"from\":0.05,\"to\":0.30,\"bloom\":0.6,\"variants\":false,\"name\":\"phoenix\"}"
```
(In cmd: `set PAGE=render-phoenix.html` first.) Then copy `phoenix-phoenix.webp` to the module as
`art/creatures/phoenix.webp`. The game's layout: `PHOENIX_SHEET` (cell 320, 9 angles, 16 frames, 12 columns, packed:
cell = angle × 16 + frame) in `scripts/backdrop-fx.js`.

## Birds (`art/creatures/bird-stubby.webp`, `bird-long.webp`, PAT-67d)
"Updated Bird Alex" by ahitch3 (https://skfb.ly/oDvRX), CC BY 4.0 (credited in the module README). Download kept at
`C:\RPG\Temp\updated-bird-alex.zip`; unzipped into `bird-model/`. Rendered with `render-bird.html`.
* A kingfisher-like bird; one alpha-blended feather material (made alpha-cut so the feathers sort).
* Its ten clips are laid end to end on ONE timeline (fly1 0–3.77 s, fly2 3.77–7.33, fly3 7.33–10.27, …; each clip holds
  keys only for its own stretch), so times are given in seconds. fly1: a steady wingbeat 0.241 → 0.460 s (peak to
  peak), a level glide 0.96 → 1.34 s (`CLIP=fly1_bird PAGE=render-bird.html node track.mjs $W` shows the beats).
* **Two greyscale layers** per frame, which the game tints: the plumage (anything driven by the wing or tail bones, plus
  blue/teal fur elsewhere, e.g. the cap) and the rest (belly, chest, face; the beak and eyes stay dark under any tint).
  Each snapshot is drawn twice: lit grey (the plumage brightened by `gain`, so a tint reads at full strength) and an
  unlit plumage mask, then split. The page's own preview tints both layers in the five colours for a check.
* **Long**: joints moved apart (each joint's offset from its parent × k): tail 2.2, wings (everything under the
  clavicles) 1.45, neck 1.35 (the head keeps its size); see `LONG` in render-bird.html. Moved, not scaled, so the
  feathers lengthen without thickening. Long's sheet is framed smaller (box 4.73 vs 3.49): the game's
  `BIRD_SHEET.fill` gives it 0.376 (= 0.51 × 3.49 / 4.73) so both shapes keep the same body size.
* Seen from 8° below, with a light from beneath for the belly.
```
PAGE=render-bird.html node render.mjs $W $W/sheets/bird/stubby.png "{\"kind\":\"stubby\",\"beat0\":0.241,\"beat1\":0.460,\"glide0\":0.98,\"glide1\":1.30,\"name\":\"stubby\"}"
PAGE=render-bird.html node render.mjs $W $W/sheets/bird/long.png "{\"kind\":\"long\",\"beat0\":0.241,\"beat1\":0.460,\"glide0\":0.98,\"glide1\":1.30,\"name\":\"long\"}"
```
Defaults: angles 45 / 67.5 / 90 / 112.5 / 135, 24 wingbeat + 8 glide frames, cell 320 → 160 px, 18 columns, blur 4,
shutter 0.25, gain 1.8. Copy `stubby-stubby.webp` / `long-long.webp` to the module as `art/creatures/bird-stubby.webp` /
`bird-long.webp`. The game's layout: `BIRD_SHEET` (cell 160, 5 angles, 24 + 8 frames, 18 columns, packed: cell =
((layer × 5) + angle) × 32 + frame; layer 0 plumage, 1 the rest) and the tints in `BIRD_TINTS`, in `scripts/backdrop-fx.js`.
`measure.mjs $W sheets/bird/stubby.png 160 18 32 10` gives the fill (side view = angle 2).

## Seagull (`art/creatures/seagull.webp`, PAT-67d)
"seagull v1" by Julian Johnson-Mortimer (https://skfb.ly/6SIsY), CC BY 4.0 (credited in the module README). Download
kept at `C:\RPG\Temp\seagull-v1.zip`; unzipped into `seagull-model/`. Rendered with `render-gull.html`
(`preview-gull.html` renders plain stills of the model).
* **Static**: no skeleton, no animation; modelled wings up in a V (~35°), legs hanging, body ~20° nose-up (a landing
  pose): rendered turned 17° nose-down (`pitchDeg`), so it flies near level. Its textures are put on by
  material name (the FBX points at files it doesn't carry); the legs are hidden (and are 581,000 vertices).
* **Its rig** (made in the page): per wing, a shoulder at (±1.8, 0, −0.6), a wrist at x ±8.0 (where the leading edge
  turns forward), the tip at ±14.2. Each vertex follows the wing by how far out it is: eased in across the shoulder, and
  from arm to hand across the wrist (linear blend, normals turned too). The tail feathers (part of the feather mesh,
  below y −1.8) and the belly stay put. The rest pose's arm and hand angles are measured from the wing's vertices.
* **Its motion** is the general bird's (fly1: wingbeat 0.241 → 0.460 s, glide 1.06 → 1.30 s), measured from its shape:
  shoulder → wrist and wrist → finger tip as elevation and sweep, in its body frame (its upper spine's turn since the
  beat's start taken off). Put on the gull with the swing about the middle scaled: elevation × `depth` 0.85, sweep ×
  `sweepK` 0.4 (that bird's forearm folds far forward on the downstroke: a clap on a gull's long wing). The glide adds
  a gull's M: the hand `droop` 24° below the arm, plus a `sway` of 4° across its frames.
* **Settle frames** (after the glide's): 8 in-betweens easing the wing angles from wingbeat frame `match` 18 (the beat's
  pose nearest the glide's first, found by comparing angles: still ~20° off, hence the in-betweens) into the glide's
  first pose. The game goes into a glide only as the beat reaches frame 18, plays them (and backwards to come out).
* `analyse.mjs <workspace> render-gull.html "<expr>"` evaluates in the page, e.g. `window.rest()`,
  `window.alexWing(0.3)`, `window.analyse()` (the wing's vertex slices).
```
PAGE=render-gull.html node render.mjs $W $W/sheets/seagull/seagull.png "{\"name\":\"seagull\",\"margin\":0.85}"
```
Defaults: angles 45 / 67.5 / 90 / 112.5 / 135, 24 wingbeat + 16 glide + 8 settle frames, cell 480 → 240 px, 16 columns, blur 4,
shutter 0.25, 8° below. Margin 0.85 frames it as tight as it goes without a wingtip touching the edge
(`measure.mjs $W sheets/seagull/seagull.png 240 16 48 5`: side view 0.38). Copy `seagull-seagull.webp` to the module as
`art/creatures/seagull.webp`. The game's layout: `GULL_SHEET` (cell 240, 5 angles, 24 + 16 + 8 frames, match 18,
16 columns, packed: cell = angle × 48 + frame, fill 0.38) in `scripts/backdrop-fx.js`.

## Crow (`art/creatures/crow.webp`, PAT-67d)
"Animated Crow" by emptypen2477 (https://skfb.ly/pJVLX), CC BY 4.0 (credited in the module README). Download kept at
`C:\RPG\Temp\animated-crow.zip` (the FBX is in a second zip inside it); unzipped into `crow-model/`. Rendered with
`render-crow.html`.

What the model needed:
* Its texture is linked as a `.dds`, which three.js can't read; the FBX also links it as its transparency and other maps,
  which three.js fills with empty placeholders, and an empty transparency map cuts every pixel away. The page clears
  those and puts the included `T_Crow_D.png` on as the colour map.
* Its clips move the body through space (`Bip001` drifts forward through a wingbeat, and the glide sits elsewhere): the
  page pins that bone in place, keeping its rotation, so the crow stays put in its cell and the loop is clean.
* It flies nose-up as it comes: tilted 18° nose-down (on the model, inside the turn; on the turned pivot it would roll
  the side view instead). `pitchStrip()` draws a side-view comparison of several tilts.
* Real clips: `Crow_Fly` (12 wingbeats in 2.5 s) and `Crow_Float` (a downstroke, then the wings held out). The wingbeat
  is 0.61–1.03 s of `Crow_Fly`: two strokes, the stretch whose end matches its start best (compared bone by bone). The
  glide is 0.55–1.45 s of `Crow_Float`; its opening, 0.10–0.55 s, is the 8 settle frames, entered from wingbeat frame 41
  of 48 (the closest pose to 0.10 s).
* Sharp: no motion blur (`blur` 1). Averaged snapshots showed as see-through copies of the wings; the game shows one
  frame at a time too.

```
PAGE=render-crow.html node render.mjs $W $W/sheets/crow/crow.png "{\"name\":\"crow\",\"beat0\":0.61,\"beat1\":1.03,\"glide0\":0.55,\"glide1\":1.45,\"margin\":0.87}"
```
Defaults: angles 45 / 67.5 / 90 / 112.5 / 135, 48 wingbeat + 8 glide + 8 settle frames (settle0 0.10, settle1 0.55),
cell 400 → 200 px, 16 columns (3200 × 4000), pitch 18°, 8° below, blur 1. Margin 0.87 keeps every wingtip off the edge.
Copy `crow-crow.webp` to the module as `art/creatures/crow.webp`.

## Options (renderSheet in render.html / render-phoenix.html)
| option | meaning |
|---|---|
| yawsDeg | the angles, one per row block (0 front, 90 side facing right, 180 back); the game mirrors the other side |
| frames / cols | frames per wingbeat / frames per sheet row (an angle takes frames ÷ cols rows) |
| pack | lay frames end to end across angles (cell = angle × frames + frame) instead of each angle starting a new row |
| cell / out | render size / stored size per frame (rendered larger, scaled down) |
| margin | share of the cell the model may fill (phoenix) |
| blur / shutter | snapshots averaged per frame / how many frames' time they span (motion blur) |
| from / to | the stretch of the clip, as shares of it (one wingbeat) |
| clipName | which animation clip to use (phoenix) |
| look / bloom | "standard" or "fae" / glow strength (0 none) |
| variants / name | make the blue, white, yellow recolours / file name for the main sheet |

## Helpers in `tools/`
* `track.mjs`: wingtip height through a clip (finds where the wingbeats are).
* `measure.mjs`: how much of each cell the frames fill, and whether any touch the edge.
* `inspect.mjs <workspace> inspect-fbx.html`: an FBX's clips, meshes, materials and bones. `glbinfo.mjs` / `uvinfo.mjs`
  do the same for a GLB and its UVs.
