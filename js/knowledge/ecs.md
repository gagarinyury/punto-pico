# Systems inside a feature (IWSDK-shaped ECS on PICO)

Per-frame code is a system registered in the setup (`world.registerSystem(class extends createSystem({}) {...})`);
its `update(delta, time)` runs every frame, and it goes away with the file.

- `world.createTransformEntity(object, parent?)`; remove with `entity.dispose()`. Parts that move together are one
  Three.js group made one entity; move parts inside it by their `position` / `rotation` / `scale`.
- `world.camera` is the player's head (`world.camera.getWorldPosition(v)`, `getWorldDirection(v)`).
- Keep the game's state in variables of the setup; do not declare components; no queries.
