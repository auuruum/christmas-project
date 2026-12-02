# src/physics/ – the only place that imports Rapier

Wraps `@dimforge/rapier3d-compat` (0.21.x) behind the `PhysicsWorld` interface. Design:
`docs/PLAN.md` §3.12.

## Contract

- `initPhysics()` wraps `await RAPIER.init()`; called once during `Loading`.
- `createPhysicsWorld()` → `PhysicsWorld` with opaque `PhysicsHandle` / `CharacterHandle`.
  No Rapier type leaves this folder.
- `step()` runs exactly one fixed 1/60 s step, called only from the sim tick.
- Character: kinematic character controller (`createCharacterController`,
  `computeColliderMovement` → `computedMovement`, `computedGrounded`); autostep max height below
  the terrace step (0.5 m), so terraces need ramps.
- Sensors report through `drainSensorEvents()` once per tick.

## Invariants

- Terrain and dome-ring colliders are static and never move. A shake = rotated/scaled gravity +
  impulses on loose bodies + `wakeAll()`; the visual globe tilts, physics space does not.
- Zones, snow particles and pathfinding do not use Rapier.
- Deterministic for the same inputs: same creation order, fixed timestep, no wall-clock reads.
- Nothing escapes the dome: ring colliders + an out-of-bounds check (respawn/remove) every tick.
- `dispose()` frees all WASM objects (`world.free()`); called on globe teardown.

## Pitfalls

- `ColliderDesc.heightfield` expects heights in **column-major** order.
- Rapier objects are WASM-backed: keep handles, free removed bodies/colliders, never touch a body
  after `removeRigidBody`.
- The compat build inlines the WASM (~1.65 MB gzip): import it dynamically so it becomes a
  separate chunk loaded behind the loading screen.
- Small fast props can tunnel: enable CCD on them and clamp shake impulses.
- Changing the character's size means recreating its collider, not mutating it.
