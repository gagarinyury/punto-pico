# The player's real room (on PICO)

The real walls, tables and furniture are not known to the app yet. The floor is y = 0 at the player's feet.

## Where it goes (host helper, '../place.js')

```ts
const spot = inFrontOfPlayer(world, { distance: 1 });   // point before the eyes (`below` 0.15 m by default)
thing.position.copy(spot.point);
thing.quaternion.copy(spot.facing);                       // turns its front (+Z) toward the player
```

`await wantedPlace(world)` gives the same spot (the place the player asked for, when the room is known).
"Left", "higher", "closer" shift it as the player sees it (`new Vector3(1, 0, 0).applyQuaternion(spot.facing)` is
their right); a step without a number is a third of the thing's size, at least 0.2 m.

A habitat or a world (fish, birds, planets, rain) is spread around the player: positions relative to
`spot.point` and the head (`world.camera`), 0.5–2.5 m away, never under the floor.

## Rules

- The play area is 0.4–1.2 m in front of the seated player. Never cover the whole view: the room stays visible.
