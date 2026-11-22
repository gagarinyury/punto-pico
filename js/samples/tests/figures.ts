import { createSystem, Group } from '@iwsdk/core';
import { animate, figure } from '../figures.js';
import { feature } from '../live.js';
import { inFrontOfPlayer } from '../place.js';

// a test: a knight, a zombie and a wizard in a row; the knight walks on the spot, the zombie shambles, the wizard waves
feature(import.meta, (world) => {
  const row = new Group();
  const spot = inFrontOfPlayer(world, { distance: 1.4, below: 1.4 });
  row.position.copy(spot.point);
  row.quaternion.copy(spot.facing);
  const people = [figure('knight', { height: 0.9 }), figure('zombie', { height: 0.9 }), figure('wizard', { height: 0.9 })];
  people.forEach((p, i) => { p.position.x = (i - 1) * 0.5; row.add(p); });
  world.createTransformEntity(row);
  const anims = ['walk', 'walk', 'wave'] as const;
  let t = 0;
  world.registerSystem(class Move extends createSystem({}) {
    update(delta: number): void {
      t += delta;
      people.forEach((p, i) => animate(p, anims[i], t));
    }
  });
});
