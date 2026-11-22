// First light: a few of Punto's ready things built by the unchanged style library, standing in front of the
// player, slowly turning — proves three.js → Spatial SDK mirroring, vertex colours and flat toy shading.
import { createSystem, Group, type World } from './host/iwsdk.js';
import { block, evenFaces, PALETTE, planet, rocket, roundTree, toy } from './punto/style.js';

export function probe(world: World): void {
  const row = new Group();
  row.position.set(0, 1.2, -1.2);
  const things = [
    toy(block(0.2, 0.2, 0.2), evenFaces(PALETTE.red), { vary: 0 }),
    roundTree(0.45),
    planet({ radius: 0.12 }),
    rocket({ height: 0.35 }),
  ];
  things.forEach((t, i) => {
    t.position.x = (i - 1.5) * 0.4;
    row.add(t);
  });
  world.createTransformEntity(row);
  console.log('probe: things', things.length);

  world.registerSystem(
    class Turn extends createSystem() {
      update(delta: number): void {
        for (const t of things) t.rotation.y += delta * 0.5;
      }
    },
  );
}
