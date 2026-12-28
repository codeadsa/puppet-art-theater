# MediaPipe (bundled)

Face detection for Puppet Art Theater (PAT-46) runs on Google's MediaPipe, shipped here so the
module works offline and runs no code from outside the module.

| File | Source |
|---|---|
| `vision_bundle.mjs` | npm `@mediapipe/tasks-vision` 0.10.14, two changes: the source-map comment is removed, and the engine loader no longer reads or clears a global `Module` (Foundry has its own global `Module` class; MediaPipe passed it to the engine as settings, which crashed, and then set it to `undefined`). |
| `wasm/vision_wasm_internal.js`, `wasm/vision_wasm_internal.wasm` | npm `@mediapipe/tasks-vision` 0.10.14 |
| `pose_landmarker_lite.task` | `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task` (head fallback when no believable face is found, PAT-46b) |
| `face_landmarker.task` | `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task` |

Copyright Google LLC. Licensed under the Apache License, Version 2.0 (see `LICENSE`).
Only the SIMD build of the engine is included (every browser Foundry v14 supports has WebAssembly SIMD).
