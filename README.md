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

## Status

Working in the emulator (PICO OS 6 AVD):

- three.js scenes and Punto's toy-style library run in V8 inside the Kotlin app and are mirrored into Spatial SDK entities.
- Room planes from PICO plane detection reach the JS world (57 labelled planes in the emulator's bedroom).
- An LLM coder (Claude, called through `claude -p`) writes scene code from a chat phrase; `tsc` checks it against the ported modules before it runs.
- A remote page streams the coder's work: timer, stages, the code as it is written, the log. A phrase can also be pushed with `adb`.
- A game going sweeps the scene when replaced: entities and timers it left behind are removed.

Planned: gestures (ray press / grab), `InstancedMesh`, Punto the robot (`features/punto.ts`), effects, hands.

## Build

```sh
cd js && npm install && npm run build          # → android/app/src/main/assets/punto.js
cd ../android && ./gradlew assembleDebug        # JDK 21
```

## License

Source-available, all rights reserved — see [LICENSE](LICENSE). Third-party materials (three.js, Kenney sounds,
PICO agent skills) keep their own licenses, listed there.
