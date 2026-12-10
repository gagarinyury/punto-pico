# Punto for PICO

Punto — "say it, and it appears in your room" — ported from WebXR (IWSDK, Meta Quest) to the
**PICO Spatial SDK** (Android/Kotlin, PICO OS 6). Entry for the PICO Space Program, Android track.

## How the port works

- `js/` — Punto's JS side, unchanged where possible: three.js as the scene description, Punto's
  hand-painted toy style library (`js/src/punto/`), and a stand-in for `@iwsdk/core` (`js/src/host/iwsdk.ts`).
  Bundled by esbuild into `android/app/src/main/assets/punto.js`.
- `android/` — the PICO app. V8 ([Javet](https://github.com/caoccao/Javet)) runs the bundle;
  `engine/Mirror.kt` mirrors every visible three.js mesh into a Spatial SDK `Entity` with a
  `ModelComponent` (MeshModel with vertex colours, PBR/Unlit materials), once a frame from `SceneEvents.Update`.

## Build

```sh
cd js && npm install && npm run build          # → android/app/src/main/assets/punto.js
cd ../android && ./gradlew assembleDebug        # JDK 21
```

## License

Source-available, all rights reserved — see [LICENSE](LICENSE). Third-party materials (three.js, Kenney sounds,
PICO agent skills) keep their own licenses, listed there.
