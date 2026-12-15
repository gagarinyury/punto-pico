// Run: node js/tools/push.mjs js/samples/hero-portal-world.ts  (NIGHT=true for the night version)
// Hero scene for the PICO demo (hand-authored with Punto's toy-style kit + the real room's planes, 14.12.2026).
// A portal opens IN the real wall above the bed; the toy world spills out and takes root on the real surfaces:
// grass and trees on the floor, a castle on the bed, a windmill and a campfire on the bench and table, little
// things on the niche shelves. Nothing floats free. NIGHT=true: the same world already grown, the real room dimmed
// by a night dome, stars, a moon, lanterns and fireflies over the grass.
import { createSystem, Group, Vector3, Mesh, MeshBasicMaterial, SphereGeometry, CircleGeometry, RingGeometry, BackSide, DoubleSide, AdditiveBlending, IcosahedronGeometry, OctahedronGeometry, MathUtils } from '@iwsdk/core';
import { feature } from '../live.js';
import { roomPlanes, type RoomPlane } from '../room.js';
import { PALETTE, block, blob, campfire, castle, flowers, ground, merge, mix, mushrooms, oakTree, pineTree, roundTree, taperedTube, tent, toy, windmill, fire } from '../style.js';

const NIGHT = false;

feature(import.meta, (world) => {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const head = new Vector3();
  world.camera.getWorldPosition(head);
  const fwd = new Vector3();
  world.camera.getWorldDirection(fwd).setY(0);
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  fwd.normalize();

  // ---- the real room
  const planes = roomPlanes() as readonly RoomPlane[];
  const area = (p: RoomPlane) => p.size[0] * p.size[1];
  const by = (label: string) => planes.filter((p) => p.label === label).sort((a, b) => area(b) - area(a));
  const floor = by('FLOOR')[0];
  const bed = by('BED')[0];
  const floorY = floor ? floor.centre.y : 0;
  const inPoly = (x: number, z: number, poly: Vector3[]) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
    }
    return inside;
  };
  const wallPick = planes
    .filter((p) => p.label === 'WALL' && area(p) > 1.2)
    .map((p) => {
      const to = p.centre.clone().sub(head).setY(0);
      const dist = to.length();
      const n = p.normal.clone().setY(0).normalize();
      if (n.dot(to) > 0) n.negate();
      return { p, n, dist, front: to.normalize().dot(fwd) };
    })
    .filter((c) => c.front > 0.55 && c.dist > 1.5)
    .sort((a, b) => area(b.p) - area(a.p))[0];
  const wallN = wallPick ? wallPick.n : fwd.clone().negate();
  const wallC = wallPick ? wallPick.p.centre.clone() : head.clone().addScaledVector(fwd, 3.6).setY(floorY + 1.9);
  const bedAt = bed ? bed.centre.clone() : head.clone().addScaledVector(fwd, 2.6).setY(floorY + 0.2);
  console.log(`[hero] head ${head.toArray().map((v) => v.toFixed(2)).join(',')} fwd ${fwd.toArray().map((v) => v.toFixed(2)).join(',')} floorY ${floorY.toFixed(2)} wall ${wallPick ? wallPick.p.size.map((v) => v.toFixed(2)).join('x') : 'none'} bed ${bed ? bed.centre.y.toFixed(2) : 'no'} night ${NIGHT}`);

  // ---- timeline + pop-in
  let clock = 0;
  const timeline: { at: number; run: () => void }[] = [];
  const at = (t: number, run: () => void) => timeline.push({ at: NIGHT ? 0 : t, run });
  const pops: { obj: Group | Mesh; start: number; dur: number; target: number }[] = [];
  const easeBack = (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const nightMats: any[] = [];
  const moonlit = (obj: Group | Mesh) => { if (!NIGHT) return; obj.traverse((c: any) => { if (c.material && c.material.color && !c.material.userData?.moonlit) { c.material = c.material.clone(); c.material.userData = { moonlit: true }; nightMats.push(c.material); } }); };
  const spawn = (obj: Group | Mesh, target = 1, dur = 0.8) => {
    moonlit(obj);
    world.createTransformEntity(obj);
    if (NIGHT) { obj.scale.setScalar(target); return; }
    obj.scale.setScalar(0.001);
    pops.push({ obj, start: clock, dur, target });
  };
  const safe = (name: string, f: () => void) => { try { f(); } catch (e) { console.error(`[hero] ${name} failed: ${e}`); } };

  // ---- the portal, in the wall: a wide stone oval that covers the picture, a tunnel running into the wall
  const portal = new Group();
  const RX = 0.95, RY = 0.72;
  const swirl = new Group();
  const tunnel: Mesh[] = [];
  // a dark floor deep in the opening (hides the picture on the wall), then glowing rings, soft and additive
  const floorDisc = new Mesh(new CircleGeometry(1, 56), new MeshBasicMaterial({ color: 0x07031c, side: DoubleSide }));
  floorDisc.scale.set(RX * 0.99, RY * 0.99, 1);
  floorDisc.position.z = 0.012;
  swirl.add(floorDisc);
  const hue = [0x7a4dff, 0x4d7dff, 0x3ab8ff, 0x3af0e0, 0x8affc8, 0xfff0a8, 0xffd070];
  hue.forEach((c, k) => {
    const sc = 0.97 - k * 0.12, z = 0.03 + k * 0.035;
    for (let q = 0; q < 2; q++) {
      const m = new MeshBasicMaterial({ color: mix(c, q ? 0xff8ad8 : 0xffffff, q ? 0.35 : 0.1), transparent: true, opacity: 0.4, blending: AdditiveBlending, side: DoubleSide, depthWrite: false });
      const ring = new Mesh(new RingGeometry(0.58, 1.0, 64, 1, q * Math.PI - 0.06, Math.PI * 1.06), m);
      ring.scale.set(RX * sc, RY * sc, 1);
      ring.position.z = z;
      swirl.add(ring);
      tunnel.push(ring);
    }
  });
  [0.34, 0.22, 0.12].forEach((r, i) => {
    const g = new Mesh(new CircleGeometry(1, 40), new MeshBasicMaterial({ color: i === 2 ? 0xffffff : 0xfff0c0, transparent: true, opacity: 0.55, blending: AdditiveBlending, side: DoubleSide, depthWrite: false }));
    g.scale.set(RX * r, RY * r, 1);
    g.position.z = 0.27 + i * 0.002;
    swirl.add(g);
  });
  swirl.position.z = 0.02;
  portal.add(swirl);
  const stones = new Group();
  const N = 46;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const x = RX * Math.cos(th), y = RY * Math.sin(th);
    const ang = Math.atan2(RY * Math.cos(th), -RX * Math.sin(th));
    const c = mix(0x8a7fa0, rnd() > 0.5 ? 0xffffff : 0x3a2f55, 0.18 + rnd() * 0.12);
    const b = toy(block(0.2 + rnd() * 0.04, 0.17 + rnd() * 0.05, 0.13 + rnd() * 0.04, [0, 0, 0], 0.2), c, { vary: 0.08, seed: i });
    b.position.set(x * 1.06, y * 1.06, 0.045);
    b.rotation.z = ang;
    stones.add(b);
  }
  const frame = merge(stones);
  const portalPos = wallC.clone().addScaledVector(wallN, 0.03);
  portal.position.copy(portalPos);
  portal.lookAt(portalPos.clone().add(wallN));
  world.createTransformEntity(portal);
  // the iris opens, the stones of the frame grow one after another
  if (!NIGHT) swirl.scale.setScalar(0.001);
  portal.add(frame);
  if (!NIGHT) { frame.scale.setScalar(0.001); at(0.3, () => pops.push({ obj: frame, start: clock, dur: 1.3, target: 1 })); }
  if (!NIGHT) at(1.6, () => pops.push({ obj: swirl, start: clock, dur: 1.5, target: 1 }));
  // ivy hanging from the top of the frame
  const ivy = new Group();
  for (let k = 0; k < 6; k++) {
    const th = Math.PI * (0.1 + k * 0.16), sx = RX * Math.cos(th) * 1.1, sy = RY * Math.sin(th) * 1.1, len = 0.3 + rnd() * 0.35;
    const pts = [new Vector3(sx, sy, 0.07)];
    for (let j = 1; j <= 5; j++) pts.push(new Vector3(sx + (rnd() - 0.5) * 0.05, sy - (len * j) / 5, 0.07 + (rnd() - 0.5) * 0.02));
    ivy.add(toy(taperedTube(pts, 0.014, 0.004, 5, 14), PALETTE.green, { seed: k }));
    for (let j = 1; j <= 4; j++) { const l = toy(blob(0.03, k * 7 + j, 1, 0.1), mix(PALETTE.leaf, 0xffffff, rnd() * 0.15), { seed: j }); l.position.set(pts[j].x + 0.025, pts[j].y, pts[j].z); ivy.add(l); }
  }
  const ivyMesh = merge(ivy);
  portal.add(ivyMesh);
  if (!NIGHT) { ivyMesh.scale.setScalar(0.001); at(3.2, () => pops.push({ obj: ivyMesh, start: clock, dur: 1.4, target: 1 })); }
  // sparks orbiting in the opening
  const sparks: { m: Mesh; a: number; s: number; r: number }[] = [];
  for (let i = 0; i < 12; i++) {
    const m = new Mesh(new OctahedronGeometry(0.014 + rnd() * 0.012, 0), new MeshBasicMaterial({ color: i % 3 ? 0xffffff : 0xffd05c, blending: AdditiveBlending, transparent: true, opacity: 0.9 }));
    portal.add(m);
    sparks.push({ m, a: rnd() * 6.28, s: 0.4 + rnd() * 0.8, r: 0.6 + rnd() * 0.45 });
  }

  // ---- the castle on the real bed
  const keep = castle({ size: 1.4, ground: false });
  keep.position.set(bedAt.x, bedAt.y, bedAt.z + 0.22);
  keep.rotation.y = Math.atan2(head.x - bedAt.x, head.z - bedAt.z);
  at(3.6, () => spawn(keep, 1, 1.6));

  // ---- grass, flowers and trees on the real floor, spreading from the portal
  const pts: Vector3[] = [];
  if (floor) {
    const offs: [number, number][] = [[-1.45, 0.25], [-1.15, -0.55], [-1.7, -0.3], [1.45, 0.25], [1.15, -0.55], [1.7, -0.3], [-0.95, 0.95], [0.95, 0.95], [-2.0, 0.6], [2.0, 0.6]];
    for (const [dx, dz] of offs) {
      const x = bedAt.x + dx, z = bedAt.z + dz;
      const ok = [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([ox, oz]) => inPoly(x + ox, z + oz, floor.world));
      if (ok) pts.push(new Vector3(x, floorY, z));
    }
  }
  pts.sort((a, b) => Math.hypot(a.x - wallC.x, a.z - wallC.z) - Math.hypot(b.x - wallC.x, b.z - wallC.z));
  const patchLights: Vector3[] = [];
  pts.forEach((p, i) => safe(`patch${i}`, () => {
    const patch = new Group();
    const r = 0.3 + rnd() * 0.18;
    patch.add(ground(r * 2, r * 1.8, { height: 0.045, seed: i + 3, round: true }));
    const kind = i % 4;
    if (kind === 0) { const t = oakTree(0.55 + rnd() * 0.3, { seed: i }); t.position.set(0, 0.0, 0); patch.add(t); }
    else if (kind === 1) { const t = pineTree(0.65 + rnd() * 0.3, { seed: i }); t.position.set(0.04, 0.0, 0); patch.add(t); }
    else if (kind === 2) { const f = flowers(0.36, { seed: i }); f.position.set(-0.04, 0.0, 0); patch.add(f); const m = mushrooms(0.24, { seed: i }); m.position.set(r * 0.5, 0.0, r * 0.3); patch.add(m); }
    else { const t = roundTree(0.5 + rnd() * 0.2, { seed: i }); t.position.set(-0.05, 0.0, 0.02); patch.add(t); const f = flowers(0.28, { seed: i + 9 }); f.position.set(r * 0.55, 0.0, -r * 0.3); patch.add(f); }
    const one = merge(patch);
    one.position.copy(p);
    one.rotation.y = rnd() * 6.28;
    patchLights.push(p.clone());
    at(2.2 + i * 0.32, () => spawn(one, 1, 0.8));
  }));

  // ---- the bench and the table at the left: a windmill and a campfire
  let sails: Mesh | undefined;
  let flame: Mesh | undefined;
  const bench = planes.filter((p) => (p.label === 'CABINET' || p.label === 'CHAIR') && p.orientation === 'HORIZONTAL_DOWNWARD' && p.centre.x < -3.5 && area(p) > 0.5 && p.centre.z < -3)[0];
  const table = planes.filter((p) => p.label === 'TABLE' && p.centre.x < -3.5 && p.centre.z < -3).sort((a, b) => area(b) - area(a))[0];
  if (bench) safe('mill', () => {
    const w = windmill({ size: 0.5, ground: false });
    w.position.set(bench.centre.x, bench.centre.y, bench.centre.z - 0.4);
    w.rotation.y = Math.PI / 2;
    sails = w.getObjectByName('Sails') as Mesh | undefined;
    at(6.0, () => spawn(w, 1, 1.0));
  });
  if (table) safe('fire', () => {
    const cf = campfire(0.34, { seed: 3 });
    cf.position.set(table.centre.x, table.centre.y, table.centre.z);
    flame = fire(0.16, { seed: 2 });
    flame.position.set(table.centre.x, table.centre.y + 0.02, table.centre.z);
    at(6.4, () => { spawn(cf, 1, 0.8); spawn(flame!, 1, 0.8); });
  });

  // ---- the niche shelves at the right: tiny things among the vases
  const shelves = planes.filter((p) => p.label === 'CABINET' && p.size[0] > 0.68 && p.size[0] < 0.82 && p.size[1] < 0.3).sort((a, b) => b.centre.y - a.centre.y);
  shelves.slice(0, 4).forEach((s, i) => safe(`shelf${i}`, () => {
    const g = new Group();
    const things = [() => mushrooms(0.16, { seed: i }), () => roundTree(0.26, { seed: i }), () => tent({ size: 0.22 }), () => flowers(0.2, { seed: i })];
    const t = things[i % things.length]();
    t.position.set((rnd() - 0.5) * 0.25, 0, 0.01);
    g.add(t);
    g.position.set(s.centre.x, s.centre.y, s.centre.z);
    at(7.2 + i * 0.35, () => spawn(g, 1, 0.7));
  }));

  // ---- night: the real room dimmed, stars, a moon, lanterns and fireflies over the grass
  let domeMat: MeshBasicMaterial | undefined;
  const flies: { m: Mesh; c: Vector3; r: number; s: number; ph: number }[] = [];
  if (NIGHT) {
    domeMat = new MeshBasicMaterial({ color: 0x02051a, transparent: true, opacity: 0, side: BackSide, depthWrite: false });
    const dome = new Mesh(new SphereGeometry(14, 24, 16), domeMat);
    dome.position.copy(head);
    world.createTransformEntity(dome);
    const stars = new Group();
    for (let i = 0; i < 420; i++) {
      const th = rnd() * 6.283, ph = Math.acos(rnd() * 1.1 - 0.15), R = 12.5, sz = 0.012 + rnd() * 0.035;
      const m = toy(new IcosahedronGeometry(sz, 0), rnd() < 0.2 ? 0xffe9b0 : 0xffffff, { emissive: 0xffffff });
      m.position.set(head.x + R * Math.sin(ph) * Math.cos(th), head.y + R * Math.cos(ph) * 0.9 + 1, head.z + R * Math.sin(ph) * Math.sin(th));
      stars.add(m);
    }
    world.createTransformEntity(merge(stars));
    const moon = new Group();
    moon.add(new Mesh(new SphereGeometry(0.55, 20, 14), new MeshBasicMaterial({ color: 0xfff3c8 })));
    moon.add(new Mesh(new SphereGeometry(0.95, 20, 14), new MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.14, blending: AdditiveBlending, depthWrite: false })));
    moon.position.set(head.x + fwd.x * 9 - fwd.z * 4.5, head.y + 3.2, head.z + fwd.z * 9 + fwd.x * 4.5);
    world.createTransformEntity(moon);
    const spots = [...patchLights, bedAt];
    for (let i = 0; i < 24; i++) {
      const c = spots[i % spots.length];
      const m = new Mesh(new IcosahedronGeometry(0.016, 0), new MeshBasicMaterial({ color: 0xffe36a }));
      world.createTransformEntity(m);
      flies.push({ m, c: new Vector3(c.x + (rnd() - 0.5) * 0.9, c.y + 0.25 + rnd() * 0.6, c.z + (rnd() - 0.5) * 0.9), r: 0.1 + rnd() * 0.25, s: 0.4 + rnd() * 0.8, ph: rnd() * 6.28 });
    }
  }

  world.registerSystem(
    class Hero extends createSystem({}) {
      update(delta: number): void {
        clock += Math.min(delta, 0.07);
        timeline.sort((a, b) => a.at - b.at);
        while (timeline.length && timeline[0].at <= clock) timeline.shift()!.run();
        for (const p of pops) {
          const t = MathUtils.clamp((clock - p.start) / p.dur, 0, 1);
          p.obj.scale.setScalar(Math.max(0.001, easeBack(t) * p.target));
        }
        tunnel.forEach((c, i) => { c.rotation.z += delta * (0.35 + Math.floor(i / 2) * 0.16) * (Math.floor(i / 2) % 2 ? -1 : 1); });
        for (const s of sparks) { const a = s.a + clock * s.s; s.m.position.set(Math.cos(a) * RX * s.r, Math.sin(a) * RY * s.r * 1.05, 0.14 + Math.sin(a * 2) * 0.04); }
        if (sails) sails.rotation.z += delta * 1.6;
        if (flame) { flame.scale.y = 1 + Math.sin(clock * 11) * 0.12; flame.rotation.y += delta * 3; }
        if (domeMat) {
          domeMat.opacity = Math.min(0.86, clock * 0.28);
          const k = Math.min(1, clock / 3.2);
          for (const m of nightMats) m.color.setRGB(1 + (0.6 - 1) * k, 1 + (0.68 - 1) * k, 1 + (0.9 - 1) * k);
        }
        for (const f of flies) {
          const a = clock * f.s + f.ph;
          f.m.position.set(f.c.x + Math.cos(a) * f.r, f.c.y + Math.sin(a * 1.7) * 0.12, f.c.z + Math.sin(a) * f.r);
          f.m.scale.setScalar(Math.min(1, clock / 3) * (0.4 + 0.6 * Math.max(0, Math.sin(clock * 3 + f.ph) * 0.5 + 0.5)));
        }
      }
    },
  );
});
import.meta.hot?.accept();
