# src/world/ – procedural globe generator and tile grid

Pure function `generateWorld(opts, hooks) → WorldData` plus `TileGrid`. Design:
`docs/PLAN.md` §3.7–3.8.

## Contract

- Stages in order: `heightmap → terraces → biomes → pois → roads → goals → props → rules →
  validate`. Rules hook in at stage `rules` (sorted by rule id) via `WorldGenHook`.
- `validate` flood-fills from spawn over walkable tiles (same terrace level or ramp). Every POI
  and goal target must be reachable and the tree plaza clear. Failure → retry with `seed + 1`
  (max 20) → hand-made `fallback.ts` layout. Generation never throws to the caller.
- Runtime `TileGrid` changes go through `setFlag` / level setters, which emit `grid:changed`.

## Invariants

- Deterministic: same `seed` + options + hooks → identical `WorldData` (tested by hashing).
  Randomness only from `draft.rng` (fork `worldgen`) or the `rng` passed to a hook.
- Headless: no three.js scene objects, no DOM. Meshes are built in presentation code from data.
- 1 tile = 1 m, terrace step 0.5 m, grid is a square clipped to a circle of `radius` tiles.
- Spawn, tree plaza and goal targets are never blocked by props, water or rule hooks.

## Pitfalls

- A new random call in an early stage shifts every later stage: give new features their own
  `fork(key)` so existing seeds keep their layout.
- Neighbouring terrace levels must differ by ≤ 1, or ramps can't connect them.
- Changing validation can silently break old seeds: run the 500-seed test.
