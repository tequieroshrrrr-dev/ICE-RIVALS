# Browser face reconstruction runtime

- Package: `@mediapipe/tasks-vision@0.10.22-rc.20250304` (Google MediaPipe, Apache 2.0).
- Registry archive: https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.22-rc.20250304.tgz
- Registry integrity: `sha512-dElxVXMFGthshfIj+qAVm8KE2jmNo2p8oXFib8WzEjb7GNaX/ClWBc8UJfoSZwjEMVrdHJ4YUfa7P3ifl6MIWw==`
- `vision_bundle.mjs` renamed to `vision_bundle.js` for consistent JavaScript MIME on static hosts. Contents unchanged.
- Both SIMD and non-SIMD loaders/binaries included. The package resolver selects the supported variant.
- Face Landmarker model copied byte-for-byte from the existing game's `tools/face_landmarker.task`. Anatomical fitting model copied from `tools/scan-data/head-fit-model.json`.
- All runtime/model requests are same-origin. User photos are processed by a Web Worker and are not uploaded.
- API reference: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js
- Numerical solver and provenance gates are in `../../player-scan-fit.js` and `../../player-scan-worker.js`. This is constrained parametric fitting, not a measured photogrammetry scan.
