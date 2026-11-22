import { createSystem } from '@iwsdk/core';
import { feature } from '../live.js';
import { inFrontOfPlayer } from '../place.js';
import { showScore } from '../score.js';
import { sfx } from '../sfx.js';
import { block, evenFaces, PALETTE, toy } from '../style.js';

// a test: a cube that ticks — the board counts up and a sound plays every second
feature(import.meta, (world) => {
  const cube = toy(block(0.15, 0.15, 0.15), evenFaces(PALETTE.blue), { vary: 0 });
  const spot = inFrontOfPlayer(world, { distance: 0.8 });
  cube.position.copy(spot.point);
  world.createTransformEntity(cube);
  let n = 0, t = 0;
  showScore(world, { Score: 0, Lives: 3 });
  world.registerSystem(class Tick extends createSystem({}) {
    update(delta: number): void {
      cube.rotation.y += delta;
      t += delta;
      if (t > 1) { t = 0; n++; showScore(world, { Score: n, Lives: 3 }); sfx(world, 'impactSoft_heavy', cube.position); }
    }
  });
});
