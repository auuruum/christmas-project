# Master plan: snow-globe Christmas game

Source of truth for the whole challenge (2026-12-01 → 2027-01-04 23:59 Europe/Vilnius).
Working title: **Supurtytos Kalėdos** (see [Open questions](#14-open-questions)).
Disruption log: [`TRUKDZIAI.md`](TRUKDZIAI.md). Coding rules for agents: [`../CLAUDE.md`](../CLAUDE.md).

Versions below were checked on npm / GitHub on 2026-12-02.

---

## 1. Vision and pitch

**Pitch.** You are a small elf living inside a shelf of snow globes. The Grinch has cursed the globes:
their lights are out, their presents scattered. Jump into each globe, spread Christmas cheer, and
survive the Grinch's tantrums: every time the cheer gets too much for him, **he shakes the globe**,
and the world inside changes. Each daily "Grinčo trukdis" is one more curse he invents.

**Why it fits the challenge.** The Grinch is not just flavour; he is the system that produces
disruptions. Every disruption appears in-game as a **curse card** signed by the Grinch, so the
judge can see all of them in one list, and the shake is a natural in-world excuse for any change
(new zones, new enemies, flipped controls, fog, ...).

**Light story (5 beats).**

1. _Intro (menu room)._ A cozy room at night. On the windowsill, a row of snow globes; one is dark
   and smells of Grinch (the final globe, visible on the shelf from the start).
2. _Globes 1–4._ The elf restores each globe (lights, presents, tree). The Grinch watches from
   outside the glass, his meter of annoyance rising; he shakes the globe and leaves a curse.
   Short Grinch notes between globes (one line each, LT) tell his side: he hates the noise.
3. _Grinch's globe (final)._ A dark, windy mountain globe with one lonely house. All curses met so
   far can appear here. Goals: light his house, bring him a present, decorate his crooked tree.
4. _Ending._ On the last goal the Grinch's meter overflows into a heart; he stops shaking, the dark
   globe lights up on the shelf, camera pulls back to the whole lit shelf and the room.
5. _Credits._ Scroll with the list of every disruption ("Grinčo trukdžiai, kuriuos įveikei"),
   asset credits and the challenge mention.

Lithuanian flavour, low-cost: šiaudinukai (straw ornaments) as tree decorations, Kūčių table
in the Grinch's house, Kalėdų Senelis's sleigh in a background globe.

**IP note.** The challenge names "Grinčas", so we use the name, but his look is our own design
(not the Seuss/film character): no green fur, no film assets, no copied lines.

---

## 2. Core loop and progression

### Loop per globe

```
Enter globe (seeded) ──► goals shown (1–3) ──► play: walk, interact, collect
        ▲                         │ each cheer action fills the Grinch meter
        │                         ▼
        │            meter full ─► SHAKE ─► event fires (general or disruption)
        │                         │
        │                         ▼
        │                 all goals complete ─► pick 1 of 3 blessings ─► globe to shelf
        └──────────────────────────────────────────────────────────────── next globe
```

### Run structure (target 35–50 min for a first run)

| Globe | Name (LT, draft)      | Grid radius (tiles) | Goals                        | Active curses          | Target time |
| ----- | --------------------- | ------------------- | ---------------------------- | ---------------------- | ----------- |
| 1     | Kaimelis              | 11                  | 1 (tutorial: light 3 houses) | 1 (always #1)          | 4–6 min     |
| 2     | Pušynas               | 13                  | 2                            | 2                      | 6–8 min     |
| 3     | Ežeras                | 15                  | 2                            | 3                      | 7–9 min     |
| 4     | Miestelis             | 17                  | 3                            | 3–4                    | 8–10 min    |
| 5     | Grinčo kalnas (final) | 17                  | 3 fixed story goals          | all unlocked, 4 picked | 8–12 min    |

- **Goals** come from a data-driven pool (`src/goals/defs.ts`): light houses, collect presents
  and bring them to the tree, hang šiaudinukai on the central tree, wake sleeping reindeer with a
  bell, clear a road. Each goal is `GoalDef` data plus small logic; new goals are added as data.
- **Grinch meter** (0–100): fills from cheer actions (`grinch.meterGain` stat). When full → shake
  trigger `grinch-meter`, meter resets to 0. Expected 2–4 shakes per globe.
- **Blessings** (after each globe, pick 1 of 3, seeded): stat upgrades (speed, interact radius,
  meter fills slower), tools (snow shovel clears drifts; lantern widens view), curse counters
  (each counter reduces one active curse). Blessings are `Rule`s with `kind: 'blessing'`.
- **Curse selection per globe**: deterministic from the globe seed; each globe guarantees at least
  one curse the player has not seen yet (so a normal run shows many disruptions), weighted toward
  newer ones. The **Trukdžių katalogas** (menu → Grinčo trukdžiai) lists all 21 with a "Išbandyti"
  button that starts a short sandbox globe with only that curse on, so judges can see each one
  quickly (see open question 4).

### Win / lose

- **Win:** finish the Grinch's globe → ending → credits. Run is saved as completed; a new run can
  start with a new seed.
- **No hard game over** (stability and fun over punishment). Failure is local and recoverable:
  being hit by a hazard drops carried items at the spot, a "stuck" check offers
  **Grįžti prie eglės** (respawn at the central tree) from the pause menu at all times, and falling
  out of bounds respawns automatically. A disruption may add a time limit; when it runs out the
  Grinch steals progress on that goal (setback), never the whole run.

---

## 3. System design

### 3.0 Architecture overview

Two layers, enforced by folder rules:

- **Simulation** (headless, deterministic): world, entities, stats, zones, physics, events, rules,
  goals. Runs in Node under Vitest without a renderer or DOM. May import `three` _math_ classes
  (`Vector3`, `Quaternion`, `MathUtils`) but never `WebGLRenderer`, materials, loaders or DOM.
- **Presentation**: rendering, globe visuals, cameras, particles, UI, audio. Reads simulation
  state and listens to the event bus; never mutates simulation state except through input
  actions or explicit APIs.

```
            input actions                     events (mitt)
 Input ───────────────────► Simulation tick ──────────────────► View, HUD, Audio
 (keyboard, mouse,           (60 Hz fixed)                       (every frame,
  gamepad, test bot)         rules + systems                      interpolated)
                                   ▲
                    RuleManager ───┘ registers modifiers, zones, events, triggers, hooks
```

### 3.1 Core loop and fixed timestep (`src/core/loop.ts`, `src/core/time.ts`)

- The only place that reads wall-clock time (`performance.now()` via `THREE.Timer`).
- Fixed step `DT = 1/60`, accumulator, max 5 steps per frame (drop the rest, avoid the spiral of
  death), render interpolation `alpha = acc / DT`.
- Simulation time is `tick * DT`; all gameplay timers use `SimClock`.

```ts
export const DT = 1 / 60;

export interface SimClock {
  readonly tick: number; // increments once per fixed step
  readonly time: number; // tick * DT, seconds
  readonly timeScale: number; // 0 while paused; slow-mo stays deterministic by skipping ticks
}

export interface FixedLoop {
  start(): void;
  stop(): void;
  /** Advance exactly n ticks synchronously (tests, debug fast-forward, autoplay bot). */
  advance(n: number): void;
  onTick(fn: (clock: SimClock) => void): () => void; // simulation
  onFrame(fn: (alpha: number, frameDt: number) => void): () => void; // presentation only
}

export interface Scheduler {
  // sim-time timers, owned per globe, auto-cleared on teardown
  after(seconds: number, fn: () => void): () => void;
  every(seconds: number, fn: () => void): () => void;
}
```

Tick order (fixed, documented in `src/sim/tick.ts`):
`input → rules.preTick → movement (stats + zones) → physics.step → sensors → goals → shakeDirector → rules.postTick → bus flush`.

### 3.2 Game state machine (`src/app/state.ts`)

```
Boot ─► Loading ─► Menu ─► TransitionIn ─► Playing ⇄ Paused
                    ▲                          │
                    │                          ▼ (goals done)
                    │                   BlessingPick ─► TransitionOut ─► Shelf ─┬─► TransitionIn (next globe)
                    └──────────────────────────────────────────────────────────┴─► Ending ─► Credits ─► Menu
```

```ts
export type GameState =
  | 'Boot'
  | 'Loading'
  | 'Menu'
  | 'TransitionIn'
  | 'Playing'
  | 'Paused'
  | 'BlessingPick'
  | 'TransitionOut'
  | 'Shelf'
  | 'Ending'
  | 'Credits';

export interface StateMachine {
  readonly current: GameState;
  go(next: GameState, payload?: unknown): void; // throws on an illegal transition
  can(next: GameState): boolean;
}
```

Legal transitions are a table; an illegal transition throws in dev and is unit-tested.
`Loading` covers `await RAPIER.init()` and asset preloads, with a progress bar.

### 3.3 Input (`src/input/`)

Abstract actions; game code never reads keys.

```ts
export type Axis = 'moveX' | 'moveY';
export type Action =
  | 'interact'
  | 'useTool'
  | 'ringBell'
  | 'rotateCamLeft'
  | 'rotateCamRight'
  | 'pause'
  | 'confirm'
  | 'cancel'
  | 'toggleCurses';

export interface InputFrame {
  // sampled once per tick
  axes: Record<Axis, number>; // -1..1, already camera-relative after the iso transform
  pressed: ReadonlySet<Action>; // edge-triggered this tick (buffered between frames)
  held: ReadonlySet<Action>;
}

/** Rules can bend input (reversed controls, delay, drift). Applied in priority order. */
export interface InputTransform {
  id: string;
  priority: number;
  apply(frame: InputFrame, clock: SimClock): InputFrame;
}

export interface InputSystem {
  sample(clock: SimClock): InputFrame;
  addTransform(t: InputTransform): () => void;
  setSource(src: InputSource): void; // keyboard+mouse, gamepad, scripted (tests/bot)
}
```

Default bindings: WASD / arrows move, E or Space interact, F tool, B bell, Q/E rotate camera
(when E is interact, rotation uses Q/R; final mapping decided at scaffold), Esc pause, Tab curse
list. Mouse: UI and menu globe drag. Gamepad (Gamepad API) optional, same actions. Presses are
buffered until the next tick consumes them, so a key tap is never lost at low or high FPS.

### 3.4 Iso camera and CameraDirector (`src/camera/`)

- Gameplay: `OrthographicCamera`, true isometric: azimuth 45° + k·90°, elevation
  `atan(1/√2) ≈ 35.264°`. Q/R rotate in 90° steps with a 250 ms ease; input axes rotate with it.
- Follows the player with a critically damped spring; clamps to the globe circle.
- Occluders between camera and player (trees, houses) fade via a per-object `uOcclusion` uniform
  (raycast from camera to player each frame against tagged `occluder` meshes).

```ts
export type ShotId = 'room.wide' | 'room.globe' | 'globe.iso' | 'room.shelf' | 'ending.pullback';

export interface Shot {
  id: ShotId;
  camera: 'perspective' | 'ortho';
  position: Vector3;
  target: Vector3;
  fov?: number;
  orthoHeight?: number;
}

export interface CameraDirector {
  readonly active: THREE.Camera;
  cut(shot: ShotId): void;
  transition(to: ShotId, opts?: { duration?: number; skippable?: boolean }): Promise<void>;
  skip(): void; // jump to the end pose (click / Esc)
  addModifier(m: CameraModifier): () => void; // rules: zoom, lock rotation, wobble
}
```

**Fly-in (menu → gameplay).** `transition('globe.iso')`:

1. Path tween (Catmull-Rom over 3–4 control points) from the room shot towards the globe,
   ending on the iso direction (azimuth and elevation above).
2. Dolly zoom during the last 60 %: keep framing height `H` (globe diameter on screen) constant,
   `d = H / (2·tan(fov/2))`, FOV goes 50° → 6°, so perspective approaches orthographic.
   With a 0.3 m globe the end distance is ≈ 2.9 m, so the room must fit that pose (camera stays
   inside the room; walls single-sided facing in).
3. At FOV 6° swap to the ortho camera with `orthoHeight = H` at the target plane, so framing
   matches. At the same moment the globe interior group is reparented from the room scene
   (scaled down) to the gameplay scene (scale 1, 1 tile = 1 m). A snow burst through the glass
   (white particle flash, 200 ms) hides the swap.
4. Ortho zoom-in to gameplay zoom.

Duration 2.2 s; `prefers-reduced-motion` → 0.6 s crossfade with no path. Skippable. Fly-out is
the reverse, ending on `room.shelf` where the completed globe is placed on the shelf.

Camera modifiers let disruptions zoom, wobble or lock rotation without touching director code.

### 3.5 Event bus (`src/events/bus.ts`)

`mitt` with a typed event map for fire-and-forget notifications, plus a small ordered
`HookBus` for things a rule must be able to **change or cancel**.

```ts
export type Events = {
  'state:changed': { from: GameState; to: GameState };
  'globe:entered': { index: number; seed: number };
  'globe:completed': { index: number };
  'goal:progress': { goalId: string; current: number; target: number };
  'goal:completed': { goalId: string };
  cheer: { amount: number; source: string };
  'grinch:meter': { value: number; max: number };
  'shake:requested': { source: ShakeSource; strength: number };
  'shake:started': { strength: number };
  'shake:peak': { strength: number; eventId: string | null };
  'shake:settled': {};
  'zone:enter': { zoneId: string; entityId: EntityId; tags: readonly string[] };
  'zone:exit': { zoneId: string; entityId: EntityId; tags: readonly string[] };
  interact: { entityId: EntityId; targetId: EntityId };
  'item:picked': { entityId: EntityId; itemId: EntityId; kind: string };
  'item:dropped': { entityId: EntityId; itemId: EntityId; kind: string };
  'player:respawn': { reason: 'fell' | 'stuck' | 'hazard' };
  'rule:activated': { ruleId: string };
  'rule:deactivated': { ruleId: string };
  'blessing:chosen': { ruleId: string };
  'ui:toast': { key: StringKey; params?: Record<string, string | number> };
};

export type Bus = Emitter<Events>;

export type Hooks = {
  'interact:before': { actor: EntityId; target: EntityId; cancel(): void };
  'cheer:before': { amount: number; source: string; setAmount(n: number): void };
  'shake:before': {
    source: ShakeSource;
    strength: number;
    cancel(): void;
    setStrength(n: number): void;
  };
  'respawn:before': { reason: string; setPosition(p: Vector3): void };
};
export interface HookBus {
  tap<K extends keyof Hooks>(k: K, priority: number, fn: (e: Hooks[K]) => void): () => void;
  run<K extends keyof Hooks>(k: K, e: Hooks[K]): Hooks[K];
}
```

Simulation events are queued during a tick and flushed at the end (`bus flush`), so handlers
never run mid-system and order is deterministic.

### 3.6 Seeded RNG (`src/core/rng.ts`)

mulberry32 core; string-keyed **forks** so adding a new consumer never shifts another's sequence.

```ts
export interface Rng {
  next(): number; // [0, 1)
  int(minIncl: number, maxIncl: number): number;
  range(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  weighted<T>(items: readonly { item: T; weight: number }[]): T;
  shuffle<T>(items: T[]): T[];
  chance(p: number): boolean;
  fork(key: string): Rng; // seed = hash32(parentSeed, key)
}
export function createRng(seed: number): Rng;
export function hash32(...parts: (number | string)[]): number; // FNV-1a/murmur-style mix
```

Seeds: `runSeed` (random at new run, shown in pause menu, can be typed in `?seed=`),
`globeSeed = hash32(runSeed, globeIndex)`, streams `worldgen`, `shake`, `goals`, `blessings`,
`rule:<id>`, `fx` (cosmetic). ESLint bans `Math.random` outside `src/core/rng.ts`.

### 3.7 World generator (`src/world/`)

Pure function from seed + options to a `WorldData`. Pipeline of named stages so rules can hook in.

```ts
export interface WorldGenOptions {
  seed: number;
  globeIndex: number;
  radius: number; // tiles
  terraceLevels: number; // e.g. 4
  biomeSet: BiomeId[];
  goals: GoalDefId[];
}

export interface WorldDraft {
  // mutable during generation
  grid: TileGrid;
  pois: Poi[]; // tree (center), houses, lake, reindeer pen, spawn
  roads: TilePath[];
  props: PropSpawn[];
  goalTargets: GoalTargetSpawn[];
  zones: ZoneSpec[]; // initial zones (e.g. drifts) to create at load
  rng: Rng; // forked 'worldgen'
}

export type GenStage =
  'heightmap' | 'terraces' | 'biomes' | 'pois' | 'roads' | 'goals' | 'props' | 'rules' | 'validate';

export interface WorldGenHook {
  // registered by rules (stage 'rules' runs all of them)
  ruleId: string;
  stage: Exclude<GenStage, 'validate'>;
  apply(draft: WorldDraft, rng: Rng): void;
}

export function generateWorld(opts: WorldGenOptions, hooks: readonly WorldGenHook[]): WorldData;
```

Stages:

1. **heightmap**: simplex-noise fBm (3 octaves) × radial falloff that raises the rim slightly
   (bowl look against the glass).
2. **terraces**: quantise to `terraceLevels` (step 0.5 m); smooth so neighbouring tiles differ by at
   most one level; mark a ramp where a road or POI path crosses a level change.
3. **biomes**: second noise field: snowfield, pine forest, frozen lake (at level 0), village.
4. **POIs**: central tree on a flattened plaza at the centre; houses / pen / lake by Poisson-disk
   sampling with min distances; spawn near the tree.
5. **roads**: A* on the tile grid between tree and every POI (cost prefers flat tiles), carve road
   tiles, add ramps.
6. **goals**: place goal targets from the chosen `GoalDef`s near suitable POIs.
7. **props**: trees, rocks, fences, loose physics props (presents, barrels, sleds) by biome density.
8. **rules**: run `WorldGenHook`s of active rules in rule-id order (e.g. #1 places initial drifts
   on roads). Rules that change terrain do it here, _before_ validation.
9. **validate**: flood-fill from spawn over walkable tiles (same level or ramp); every POI and goal
   target must be reachable and the tree plaza must be clear. On failure regenerate with
   `seed + 1` (up to 20 attempts, logged in dev); after that fall back to a hand-made safe layout
   (`src/world/fallback.ts`), so generation can never block the game.

### 3.8 Tiles and pathfinding (`src/world/grid.ts`, `src/nav/`)

```ts
export const enum TileFlag {
  Walkable = 1,
  Road = 2,
  Water = 4,
  Ice = 8,
  Blocked = 16,
  Ramp = 32,
  Plaza = 64,
}

export interface TileGrid {
  readonly size: number; // square side, circle clipped by radius
  readonly radius: number;
  level: Uint8Array; // terrace level per tile
  flags: Uint16Array;
  biome: Uint8Array;
  idx(x: number, z: number): number;
  inGlobe(x: number, z: number): boolean;
  worldToTile(p: Vector3): { x: number; z: number } | null;
  tileCenter(x: number, z: number): Vector3;
  setFlag(x: number, z: number, f: TileFlag, on: boolean): void; // emits 'grid:changed'
}

export interface NavQuery {
  findPath(
    from: TileRef,
    to: TileRef,
    opts?: { costFn?: (t: TileRef) => number; maxNodes?: number },
  ): TileRef[] | null;
  reachable(from: TileRef): Uint8Array; // flood-fill mask, used by validation and the stuck check
}
```

A* uses a binary heap, 4-neighbour moves plus ramps; default cost adds the zone movement factor
(drift tiles cost 2) so NPCs avoid drifts too. `grid:changed` invalidates cached masks.

### 3.9 Entities (`src/entities/`)

Tag + component bags, no class hierarchies. Systems are plain functions that query by tags.

```ts
export type EntityId = number & { readonly __brand: 'EntityId' };

export interface Components {
  transform: { pos: Vector3; rotY: number };
  body: PhysicsHandle; // from src/physics
  mover: { baseSpeed: number; velocity: Vector3; controlLock: number };
  interactable: { radius: number; verb: StringKey };
  carryable: { kind: string };
  inventory: { items: EntityId[]; capacity: number };
  goalTarget: { goalId: string; done: boolean };
  light: { on: boolean; intensity: number };
  ai: { behavior: string; state: Record<string, unknown> };
  view: { model: string; scale?: number }; // presentation looks this up; sim never reads it
}

export interface EntityStore {
  create(tags: readonly string[], comps?: Partial<Components>): EntityId;
  destroy(id: EntityId): void;
  get<K extends keyof Components>(id: EntityId, k: K): Components[K] | undefined;
  set<K extends keyof Components>(id: EntityId, k: K, v: Components[K]): void;
  has(id: EntityId, tag: string): boolean;
  addTag(id: EntityId, tag: string): void;
  removeTag(id: EntityId, tag: string): void;
  query(tags: readonly string[]): Iterable<EntityId>; // AND of tags
  near(pos: Vector3, radius: number, tag?: string): EntityId[]; // spatial hash, cell 2 m
}
```

Common tags: `player`, `npc`, `prop`, `loose` (dynamic physics), `occluder`, `present`,
`house`, `tree`, `reindeer`, `hazard`. A rule adds behaviour by adding tags/components and a
system, never by subclassing.

### 3.10 Stat pipeline (`src/stats/`)

Every tunable number that a rule or blessing could change is a **stat**, read every tick.

```ts
export type StatId =
  | 'player.moveSpeed'
  | 'player.accel'
  | 'player.friction'
  | 'player.interactRadius'
  | 'player.carryCapacity'
  | 'player.scale'
  | 'player.controlLockOnShake'
  | 'grinch.meterGain'
  | 'grinch.meterMax'
  | 'shake.strength'
  | 'shake.cooldown'
  | 'shake.controlLock'
  | 'physics.gravityScale'
  | 'world.visibility'
  | 'world.snowRate'
  | 'camera.zoom'
  | 'audio.musicRate';

export type ModPhase = 'add' | 'mul' | 'cap' | 'final';

export interface StatModifier {
  id: string; // unique, e.g. 'trukdis-01:drift'
  stat: StatId;
  phase: ModPhase;
  op: 'add' | 'mul' | 'min' | 'max' | 'set';
  value: number | ((ctx: StatContext) => number);
  order?: number; // within a phase; ties broken by id (deterministic)
  source: string; // rule id, for the debug panel
  when?: (ctx: StatContext) => boolean;
}

export interface StatContext {
  entity: EntityId | null;
  clock: SimClock;
  zones: ZoneQuery;
  store: EntityStore;
}

export interface Stats {
  base(stat: StatId): number;
  setBase(stat: StatId, v: number): void;
  get(stat: StatId, entity?: EntityId | null): number;
  explain(
    stat: StatId,
    entity?: EntityId | null,
  ): { base: number; steps: { id: string; op: string; value: number; after: number }[] };
  addModifier(m: StatModifier): () => void;
}
```

Evaluation: `base → add → mul → cap (min/max) → final`. Within each phase sort by
`(order, id)`. `final` is for effects that must hold _exactly_ regardless of other modifiers;
disruption #1 uses `final` so "inside a drift = exactly 0.5 × the speed you'd have outside"
even with speed blessings and caps. `explain()` feeds the debug panel.

### 3.11 Zones and fields (`src/zones/`)

Gameplay areas live outside Rapier (cheap, deterministic, easy to test).

```ts
export type ZoneShape =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'rect'; x: number; z: number; hw: number; hd: number; rotY?: number }
  | { kind: 'tiles'; tiles: readonly number[] }; // grid indices

export interface Zone {
  id: string;
  tags: readonly string[]; // 'drift', 'ice', 'fog', 'portal', ...
  shape: ZoneShape;
  data?: Record<string, number | string>;
  source: string; // rule id
  expiresAt?: number; // sim time
}

export interface ZoneQuery {
  at(x: number, z: number, tag?: string): readonly Zone[];
  any(x: number, z: number, tag: string): boolean;
}

export interface ZoneSystem extends ZoneQuery {
  add(spec: Omit<Zone, 'id'> & { id?: string }): Zone;
  remove(id: string): void;
  removeWhere(pred: (z: Zone) => boolean): number;
  /** Per-entity membership with enter/exit events, run once per tick for tagged entities. */
  update(store: EntityStore): void;
}

/** Continuous per-tile values (snow depth, wind, warmth, fog density). */
export interface Field<T extends number | Vector2> {
  sample(x: number, z: number): T; // bilinear
  set(tileIdx: number, v: T): void;
}
```

Spatial index: uniform grid of buckets (cell = 2 tiles). Zones are queried by the player's foot
point (x, z). `zones.update` emits `zone:enter/exit` once per change.

### 3.12 Physics wrapper (`src/physics/`)

Rapier (`@dimforge/rapier3d-compat` 0.21.0) is imported **only** here. The rest of the game talks to:

```ts
export type PhysicsHandle = number & { readonly __brand: 'PhysicsHandle' };

export interface PhysicsWorld {
  /** Fixed 1/60 step; called by the sim tick only. */
  step(): void;
  setGravity(dir: Vector3, scale: number): void; // tilted during shakes
  addTerrain(grid: TileGrid): void; // heightfield or merged cuboids per terrace
  addDomeRing(radius: number, height: number, segments: number): void;
  addStaticBox(pos: Vector3, half: Vector3, rotY?: number): PhysicsHandle;
  addLoose(desc: {
    pos: Vector3;
    half: Vector3;
    mass: number;
    shape: 'box' | 'cylinder' | 'ball';
  }): PhysicsHandle;
  addSensor(pos: Vector3, radius: number, entity: EntityId): PhysicsHandle;
  addCharacter(pos: Vector3, radius: number, halfHeight: number): CharacterHandle;
  moveCharacter(c: CharacterHandle, desired: Vector3): { pos: Vector3; grounded: boolean };
  teleport(h: PhysicsHandle | CharacterHandle, pos: Vector3): void;
  applyImpulse(h: PhysicsHandle, impulse: Vector3): void;
  wakeAll(): void;
  getTransform(h: PhysicsHandle): { pos: Vector3; rot: Quaternion };
  drainSensorEvents(): { sensor: EntityId; other: EntityId; started: boolean }[];
  remove(h: PhysicsHandle): void;
  dispose(): void;
}
export function initPhysics(): Promise<void>; // wraps `await RAPIER.init()`
export function createPhysicsWorld(): PhysicsWorld;
```

Implementation notes (verified against the 0.21.0 typings):

- Character: `world.createCharacterController(offset)`, `enableAutostep(maxHeight, minWidth, includeDynamic)`
  (maxHeight 0.25 < terrace step 0.5, so terraces need ramps), `enableSnapToGround(0.3)`,
  `setMaxSlopeClimbAngle`, `setApplyImpulsesToDynamicBodies(true)`, then per tick
  `computeColliderMovement(collider, delta)` → `computedMovement()` / `computedGrounded()`.
- Terrain: `ColliderDesc.heightfield(nrows, ncols, heights, scale)`: heights are **column-major**.
  Terraces are flat steps, so the first version uses merged `cuboid` colliders per run of equal
  level (exact edges, no heightfield slope artefacts); heightfield is a later optimisation.
- Dome edge: ring of `cuboid` segments (48) at the circle radius, tall enough to keep props in.
- Fixed `world.timestep = 1/60`; one `step()` per sim tick.
- Shake: the **visual** globe tilts; physics stays in globe-local space. During a shake gravity is
  rotated by the inverse tilt and scaled, loose bodies get impulses, everything is woken. Terrain
  colliders never move.
- Snow particles, zones and pathfinding never go through Rapier.

### 3.13 Globe visuals and GlobeShaker (`src/globe/`)

`Globe` is one component used in both the menu room and gameplay:

- `GlobeView`: pedestal (wood + brass plaque with globe name), glass dome (sphere, fresnel rim
  `ShaderMaterial`, additive, no `transmission`), interior group (terrain mesh, props, entities).
- `SnowParticles`: `InstancedMesh` of small quads (billboards in the vertex shader), CPU sim in
  globe-local space; settled flakes stay on surfaces; during a shake flakes are lifted by
  `-globeAngularAccel × radius` and resettle. 4000 default / 1500 low.
- Terrain mesh: low-poly terraces built from the grid (top faces + side skirts, vertex colours per
  biome, flat shading), one draw call per globe.

```ts
export interface ShakeParams {
  stiffness: number;
  damping: number;
  maxTiltDeg: number;
  rattleHz: number;
}

export interface GlobeShaker {
  /** Add an impulse to the tilt spring (pitch/roll) with a small yaw rattle. */
  kick(strength: number, dir?: Vector2): void;
  update(dt: number): void; // damped spring, semi-implicit Euler, sim tick
  readonly tilt: { pitch: number; roll: number; yaw: number };
  readonly angularAccel: Vector3; // for snow particles and gravity tilt
  readonly energy: number; // 0 when settled; 'shake:settled' when < epsilon for 0.3 s
}
```

The shaker is simulation (it drives gravity and events); `GlobeView` only applies `tilt` to the
pedestal transform. Sound: glassy rattle loop with volume ∝ energy, a thump at kick.

### 3.14 ShakeDirector and event pool (`src/events/`)

```ts
export type ShakeSource = 'grinch-meter' | 'bell' | 'cursed-present' | 'debug' | `rule:${string}`;

export interface ShakeTrigger {
  id: string;
  source: ShakeSource;
  /** Called every tick; return a strength (0..1) to request a shake, or null. */
  check(ctx: RuleContext): number | null;
}

export interface ShakeEventDef {
  id: string;
  name: StringKey;
  kind: 'general' | 'disruption';
  weight: number | ((ctx: ShakeContext) => number);
  condition?: (ctx: ShakeContext) => boolean;
  cooldownShakes?: number; // can't repeat within N shakes
  minGlobe?: number;
  /** At shake peak. Return an optional cleanup that runs on 'shake:settled' or teardown. */
  apply(ctx: ShakeContext, strength: number): void | (() => void);
}

export interface ShakeContext extends RuleContext {
  shakeIndex: number;
  strength: number;
  history: readonly string[];
}

export interface ShakeDirector {
  request(source: ShakeSource, strength: number): void; // queued, runs hooks 'shake:before'
  registerEvent(def: ShakeEventDef): () => void;
  registerTrigger(t: ShakeTrigger): () => void;
  force(eventId: string, strength?: number): void; // debug + tests
  readonly busy: boolean;
}
```

Flow: trigger or `request()` → `shake:before` hook (cancel / scale) → global cooldown
(`shake.cooldown` stat, default 8 s) → `GlobeShaker.kick` + control lock (`shake.controlLock`,
default 0.6 s) → at peak, pick one event from the pool with `rng.fork('shake')`
(filter `condition`, `minGlobe`, cooldown; weighted pick; disruption events of active rules get
×2 weight) → `apply` → `shake:peak` → when settled, run cleanups that asked for it, emit
`shake:settled`. Requests during a shake are dropped (or merged into the current one).

General events (v1): `objects-shuffle` (impulses on loose bodies), `presents-scatter`,
`snow-settle` (adds snow depth; also feeds drifts), `lake-freeze-toggle`,
`terrain-chunk-rearrange` (swaps two non-critical prop clusters; terrain levels only change
through the grid API with re-validation).

### 3.15 Rule interface: disruptions, blessings, core rules (`src/disruptions/`, `src/rules/`)

The heart of adaptability. A rule is one folder, one default export.

```ts
export type RuleKind = 'disruption' | 'blessing' | 'core';

export interface RuleDef {
  id: string; // 'trukdis-01', 'blessing-shovel'
  kind: RuleKind;
  day?: number; // disruption number 1..21
  released?: string; // ISO date, disruptions only
  name: StringKey; // 'rules.trukdis01.name'
  description: StringKey; // what the player experiences
  task?: StringKey; // original Grinch task text (LT), for the curse card back
  icon: string; // UI icon id
  /** When this rule is active as a curse. Default: picked by the curse selector per globe. */
  activation?: { always?: boolean; minGlobe?: number; weight?: number };
  conflicts?: string[]; // rule ids that must not be active at the same time
  worldGen?: Omit<WorldGenHook, 'ruleId'>[];
  setup(ctx: RuleContext): void | (() => void);
}

export interface RuleContext {
  readonly ruleId: string;
  readonly rng: Rng; // forked 'rule:<id>' from the globe seed
  readonly clock: SimClock;
  readonly bus: Bus;
  readonly hooks: HookBus;
  readonly stats: Stats;
  readonly zones: ZoneSystem;
  readonly fields: FieldRegistry;
  readonly entities: EntityStore;
  readonly grid: TileGrid;
  readonly nav: NavQuery;
  readonly physics: PhysicsWorld;
  readonly shake: Pick<ShakeDirector, 'registerEvent' | 'registerTrigger' | 'request'>;
  readonly input: Pick<InputSystem, 'addTransform'>;
  readonly scheduler: Scheduler;
  readonly goals: GoalRegistry;
  /** Presentation hooks; undefined in headless tests. */
  readonly view?: RuleViewContext; // hud indicators, post-fx slots, camera mods, audio, particles
  onTick(fn: (clock: SimClock) => void, phase?: 'pre' | 'post'): void;
  on<K extends keyof Events>(type: K, fn: (e: Events[K]) => void): void;
  /** Register any extra cleanup. */
  own(dispose: () => void): void;
}
```

Every `register*`, `addModifier`, `on`, `onTick`, `zones.add` made through a `RuleContext` is
tracked by a per-rule `Disposer`, so **teardown is automatic**: a rule can be toggled live from
the debug panel and must leave no trace. Tests assert this (stat values, zone count, listener
count back to baseline after teardown).

`RuleManager`:

```ts
export interface RuleManager {
  all(): readonly RuleDef[]; // from src/disruptions/index.ts + src/rules/
  active(): readonly string[];
  activate(id: string): void;
  deactivate(id: string): void;
  selectForGlobe(globeIndex: number, seen: ReadonlySet<string>, rng: Rng): string[];
}
```

Curse cards (UI) are generated from `RuleDef` (`name`, `description`, `task`, `day`, `icon`),
so a new rule shows up in the in-game list automatically.

**Disruption #1 design (Klampios pusnys)**: `src/disruptions/01-klampios-pusnys/`

- `worldGen` hook (stage `rules`): 2–4 initial drift zones on road tiles so drifts exist from the
  start of every globe where the curse is active.
- Shake event `drifts-settle` (kind `disruption`): after a shake, sample 3–6 new drifts, 70 %
  biased toward road tiles (roads are where snow was blown), 30 % anywhere walkable; blobby shape
  as a `tiles` zone grown from a seed tile (radius 1–3). Drifts never cover the spawn tile or a
  goal target tile.
- Stat modifier on `player.moveSpeed` (and `npc` movers), phase `final`, op `mul`, value = the
  entity's current drift factor. Factor eases from 1 → 0.5 over 9 ticks (0.15 s) on entering and
  back on leaving, linearly per tick, landing **exactly** on 0.5 / 1 (no floating approach).
  Overlapping drifts do not stack: target factor = `min` over all drift zones at the point = 0.5.
- Visual: raised snow mesh with soft edges and sparkle; footprints + slower walk animation;
  puff particles on entry. HUD indicator "Klampu! ×0.5".
- Counter: blessing `blessing-shovel` (Sniego kastuvas): `useTool` clears drift zones within 2 m,
  8 s cooldown.
- Tests: speed exactly 0.5× after the ease; overlapping = still 0.5×; with a +50 % speed blessing
  inside = 0.5 × boosted speed; leaving restores 1×; teardown removes all drift zones and the
  modifier; drifts never on spawn/goal tiles across 200 seeds.

### 3.16 Goals (`src/goals/`)

```ts
export interface GoalDef {
  id: string; // 'light-houses'
  name: StringKey;
  minGlobe?: number;
  place(draft: WorldDraft, rng: Rng): GoalTargetSpawn[]; // called by world gen
  create(ctx: RuleContext): GoalInstance;
}
export interface GoalInstance {
  readonly id: string;
  progress(): { current: number; target: number };
  readonly done: boolean;
  dispose(): void;
}
export interface GoalRegistry {
  register(def: GoalDef): () => void;
  active(): readonly GoalInstance[];
}
```

Completion of all active goals → `BlessingPick`. Goals emit `cheer` on progress, which feeds
the Grinch meter. Rules can register new goal types (a disruption that asks for a new task).

### 3.17 Blessings and curse cards (`src/rules/blessings/`, `src/ui/curses/`)

- Blessing = `RuleDef` with `kind: 'blessing'`, active for the rest of the run once chosen.
  Offer: 3 options from `rng.fork('blessings')`, at least one counters an active curse if possible.
- Curse card UI: card front (icon, LT name, one-line effect), back (original task text, day
  number, date). Shown full-screen the first time a curse becomes active ("Grinčas sugalvojo
  naują trukdį!"), then as icons on the HUD; Tab opens the list of active curses. Menu has the
  full **katalogas** with all 21 (locked ones show "Dar neišleista" until their day's rule exists).

### 3.18 UI and HUD (`src/ui/`)

HTML/CSS overlay above the canvas, no framework (small typed DOM helpers). All text via `t()`.

- Menu: Žaisti, Tęsti (if a save exists), Grinčo trukdžiai (catalog), Nustatymai, Apie
  (credits, asset licences from `ASSETS.md` data).
- HUD: goals list with progress, Grinch meter (shakes the bar when near full), active curse icons,
  indicator stack (rules register indicators, e.g. drift), toasts, interaction prompt
  ("E – uždegti žiburį").
- Pause: Tęsti, Grįžti prie eglės, Nustatymai, seed display, Į meniu.
- Settings: volumes, quality preset (Žema/Vidutinė/Aukšta), screen-shake intensity (0–100 %),
  reduced motion (defaults from `prefers-reduced-motion`), key hints.

```ts
export interface HudIndicator {
  id: string;
  icon: string;
  text: () => string;
  visible: () => boolean;
  priority: number;
}
export interface Hud {
  addIndicator(i: HudIndicator): () => void;
  toast(key: StringKey, params?: object): void;
}
```

### 3.19 Audio (`src/audio/`)

Howler.js 2.2.4 behind a small manager; ids from a manifest; three buses.

```ts
export type Bus3 = 'music' | 'sfx' | 'ambience';
export interface AudioManager {
  play(id: SoundId, opts?: { volume?: number; rate?: number; loop?: boolean; bus?: Bus3 }): number;
  stop(id: SoundId | number): void;
  setBusVolume(bus: Bus3, v: number): void;
  setRate(bus: Bus3, rate: number): void; // rules: e.g. slowed music
  unlock(): void; // first user gesture
}
```

Audio reacts to bus events (`shake:started` → rattle, `goal:completed` → chime). Simulation
never calls audio directly.

### 3.20 i18n (`src/i18n/`)

```ts
// lt.ts: source of truth, flat dotted keys
export const lt = {
  'menu.play': 'Žaisti',
  'menu.continue': 'Tęsti',
  'rules.trukdis01.name': 'Klampios pusnys',
  'hud.presents': '{count} {count|dovana|dovanos|dovanų}',
  /* ... */
} as const;
export type StringKey = keyof typeof lt;
// en.ts later: `export const en: Record<StringKey, string> = { ... }` (compile error if a key is missing)

export function t(key: StringKey, params?: Record<string, string | number>): string;
export function setLocale(l: 'lt' | 'en'): void;
```

Plurals: Lithuanian integers have three forms; `{n|one|few|other}` resolved with
`Intl.PluralRules('lt')` (checked in Node 26: `one` = 1, 21, 31…; `few` = 2–9, 22–29…;
`other` = 0, 10–20, 30…; `many` is only for fractions, mapped to `other`). Unit-tested.
A lint rule (custom ESLint or a Vitest check) flags string literals passed to DOM text setters
in `src/ui/`.

### 3.21 Save / load (`src/save/`)

`localStorage` key `supurtytos-kaledos.save.v1`; settings separately in `...settings.v1`.
Saved only **between globes** (on `Shelf`) and on settings change, never mid-physics.

```ts
export interface SaveV1 {
  version: 1;
  runSeed: number;
  globeIndex: number; // next globe to play
  completedGlobes: { index: number; seed: number; name: string }[]; // shelf display
  blessings: string[];
  seenRules: string[];
  finished: boolean;
}
export interface SaveStore {
  load(): SaveV1 | null; // validates shape; corrupt → null + toast
  save(s: SaveV1): void; // try/catch (quota, private mode)
  clear(): void;
}
```

Migrations: `migrate(raw): SaveV1 | null` chain keyed by version. Removed rule ids in a save are
ignored, not fatal.

### 3.22 Debug panel (`src/debug/`)

lil-gui 0.21, lazy-loaded chunk, enabled in dev or with `?debug=1` (also in production builds, so
judges/testers can use it).

- Seed field + Regenerate, globe index selector, "Complete goal", "Skip globe".
- Force shake (strength slider) and force any registered shake event.
- Rule list with a checkbox per rule (live activate/deactivate).
- Show zones overlay (colour per tag), grid flags, nav reachability mask, physics colliders
  (Rapier `debugRender` lines).
- Stat table: current value + `explain()` steps for the player.
- Teleport (click on tile), time scale (pause / step one tick / ×4), FPS and `renderer.info`.
- `window.__game` test API (dev and `?debug=1` only):
  `{ state, sim: { advance(n) }, debug: { forceShake, completeGoal, teleport, setRule }, stats }`.

---

## 4. Folder structure

```
.
├── CLAUDE.md
├── README.md                    # LT, how to run and play, disruption table
├── ASSETS.md                    # every asset: source, author, licence, file
├── LICENSE
├── index.html
├── package.json / pnpm-lock.yaml / tsconfig.json / vite.config.ts
├── eslint.config.js / .prettierrc / vitest.config.ts / playwright.config.ts
├── .github/workflows/ci.yml     # lint, typecheck, test, build, e2e; deploy Pages on main
├── docs/
│   ├── PLAN.md                  # this file
│   └── TRUKDZIAI.md             # disruption log
├── public/
│   ├── models/                  # optimised .glb
│   ├── audio/                   # .ogg + .mp3 fallbacks
│   └── textures/
├── scripts/
│   └── optimize-assets.mjs      # gltf-transform pipeline
├── src/
│   ├── main.ts                  # boot only
│   ├── app/                     # Game, state machine, loading screen
│   ├── core/                    # loop, time, rng, disposer, hooks
│   ├── sim/                     # Simulation (headless), tick order
│   ├── input/                   # actions, sources, transforms
│   ├── camera/                  # CameraDirector, shots, iso rig, occlusion fade
│   ├── events/                  # bus types, ShakeDirector, general shake events
│   ├── world/                   # generator stages, TileGrid, fallback layout
│   ├── nav/                     # A*, reachability
│   ├── entities/                # EntityStore, components, systems (movement, carry, ai)
│   ├── stats/                   # Stats pipeline, stat ids and base values
│   ├── zones/                   # ZoneSystem, fields
│   ├── physics/                 # the only Rapier importer
│   ├── globe/                   # GlobeView, GlobeShaker, glass shader, snow particles
│   ├── room/                    # menu room scene, shelf
│   ├── render/                  # renderer, post-processing, quality presets
│   ├── goals/                   # GoalDefs and registry
│   ├── rules/                   # RuleManager, RuleContext, blessings/, core rules
│   ├── disruptions/             # index.ts registry + one folder per trukdis (NN-slug/)
│   ├── ui/                      # menu, hud, curses, pause, settings, styles
│   ├── audio/
│   ├── i18n/                    # lt.ts, (en.ts), t()
│   ├── save/
│   ├── debug/                   # lil-gui panel, window.__game
│   └── test-utils/              # headless sim harness, scripted input
└── tests/
    └── e2e/                     # Playwright smoke + playthrough
```

Unit tests sit next to the code (`*.test.ts`).

---

## 5. Disruption workflow (every morning Dec 2–22)

**Time box:** thin version shipped within **3 hours** of starting; whole day's disruption work
capped at **5 hours**. Anything beyond goes to the "deepen later" list in `TRUKDZIAI.md`.

**Thinnest viable version first:** the smallest change that honestly satisfies the literal task,
plays without bugs and is visible on a curse card. Creativity is added in a second pass the same
day if time allows, or during Dec 23 – Jan 1. Never ship a fancy half-working version.

Checklist:

1. **Read** the post. Copy the original LT text verbatim into `TRUKDZIAI.md` (row + section),
   add an English translation.
2. **Interpret** (≤ 30 min): how does it fit the globe/shake concept? Prefer: tie it to a shake
   event or the Grinch, make it visible and counterable. Write the interpretation, the literal
   requirement it satisfies, and the acceptance check in `TRUKDZIAI.md`.
3. **Map** it to systems using the adaptability table (§6). If it needs a new hook, add the
   hook to the core first in its own small commit (`feat(core): ...`) with tests.
4. **Implement** as `src/disruptions/NN-slug/index.ts` (default export `RuleDef`) and register in
   `src/disruptions/index.ts`. No edits to other disruptions' folders.
5. **Tests**: at least one unit test for the literal requirement (exact numbers), one for clean
   teardown, plus a headless run with all rules active (`allRules.test.ts`) still passing.
6. **Debug toggle**: automatic via the rule list; add any rule-specific debug controls.
7. **Curse card + LT strings**: `rules.trukdisNN.name/description/task` in `src/i18n/lt.ts`, icon.
8. **Docs**: fill the `TRUKDZIAI.md` row (files, status) and the README table.
9. **Verify**: `pnpm check` (lint, typecheck, unit, build, e2e smoke), then play the globe once
   with the curse on via `?debug=1`.
10. **One commit**: `feat(trukdis-NN): <LT name> – <what>`, body in English: interpretation,
    files, how to see it in game.
11. **Push** → CI green → Pages updated. Check the live build once.

If a disruption does not fit the concept at all: implement it literally as a separate
"Grinch's trick" mini-mode or HUD/meta effect, still as a `Rule`, and say so on the card.

---

## 6. Adaptability analysis

Plausible future disruption types and which system absorbs them. This is the reason the
interfaces in §3 exist; if a disruption needs a hook that is missing, add it to the core.

| #   | Kind                        | Example                            | Absorbed by                                        | Hook that must exist                              |
| --- | --------------------------- | ---------------------------------- | -------------------------------------------------- | ------------------------------------------------- |
| 1   | Slow zones                  | Deep snowdrifts (#1)               | Zones + stat `final` mul                           | `ZoneSystem`, `StatModifier.phase`                |
| 2   | Slippery ground             | Ice: momentum, can't stop          | Movement uses accel/friction stats                 | `player.accel`, `player.friction`, zone tag `ice` |
| 3   | Reversed / rotated controls | Left is right                      | Input transforms                                   | `InputTransform`                                  |
| 4   | Input delay / sticky keys   | 0.5 s lag                          | Input transform with a tick buffer                 | `InputTransform` + `SimClock`                     |
| 5   | Reduced visibility          | Fog, blizzard                      | Post-fx slot + `world.visibility` stat + fog field | `view.postFx.add`, `Field`                        |
| 6   | Darkness                    | Lights out, carry a lantern        | Lighting controller + `light` component            | `view.lighting`, entities                         |
| 7   | Chasing enemies             | Grinch's snowmen                   | Entities + `ai` component + nav                    | `EntityStore`, `NavQuery`, `respawn:before`       |
| 8   | Projectiles                 | Snowballs knock you back           | Loose physics bodies + sensor events               | `addLoose`, `drainSensorEvents`, control lock     |
| 9   | Time limit                  | Finish before midnight             | Scheduler on sim time + HUD timer + setback        | `Scheduler`, `HudIndicator`                       |
| 10  | Wind / forces               | Gusts push the elf                 | Vector field sampled in movement + impulses        | `Field<Vector2>`, movement reads forces           |
| 11  | Gravity change              | Low gravity, bouncy                | Physics gravity scale stat                         | `physics.gravityScale`, `setGravity`              |
| 12  | More shakes                 | Earthquake every 30 s              | New shake trigger                                  | `registerTrigger`, `shake.cooldown` stat          |
| 13  | Item theft                  | Grinch steals presents             | Inventory + events + hooks                         | `inventory`, `item:dropped`, scheduler            |
| 14  | Economy                     | Pay coins to open gates            | Counters + interact hooks                          | `interact:before` cancel, HUD indicator           |
| 15  | Audio                       | Music reversed / off-key           | Audio bus rate/volume                              | `view.audio.setRate`, `audio.musicRate`           |
| 16  | UI sabotage                 | HUD hidden, fake meter             | HUD visibility flags + indicator API               | `Hud` flags, `HudIndicator`                       |
| 17  | Camera sabotage             | Rotation locked, zoom out, flipped | Camera modifiers                                   | `CameraDirector.addModifier`                      |
| 18  | Portals / teleports         | Chimneys teleport                  | Zone `onEnter` + physics teleport                  | `zone:enter`, `teleport`                          |
| 19  | Fake / mimic objects        | Cursed presents                    | Tags + interact hooks + shake request              | `interact:before`, `shake.request`                |
| 20  | Breaking world              | Bridge collapses, lights go out    | Grid mutation + re-validation                      | `grid.setFlag`, `nav.reachable`, `grid:changed`   |
| 21  | Weather                     | Blizzard, thaw                     | Particles + fields + stats                         | `world.snowRate`, `Field`, view particles         |
| 22  | Extra objective             | Also find the Grinch's dog         | New goal type                                      | `GoalRegistry.register`                           |
| 23  | Story / dialogue            | Grinch taunts                      | Toasts / speech bubbles via i18n                   | `ui:toast`, `view.speech`                         |
| 24  | Size change                 | Elf shrinks                        | Scale stat → recreate character collider           | `player.scale`, physics re-add                    |
| 25  | Random chaos                | Random effect every N s            | Scheduler + force shake event                      | `Scheduler`, `ShakeDirector.force`                |
| 26  | Colour theft                | World goes grey                    | Post-fx slot (`HueSaturationEffect`)               | `view.postFx.add`                                 |
| 27  | Day / night                 | Time of day cycle                  | Lighting controller driven by sim time             | `view.lighting`, `SimClock`                       |
| 28  | Mini-game                   | Sled race inside a globe           | Mode inside `Playing` with its own goals           | `GoalRegistry`, rule `setup`                      |
| 29  | Meta / save                 | Grinch "steals" a shelf globe      | Save layer events                                  | `SaveStore`, shelf view                           |
| 30  | Second character            | Play as reindeer                   | Character config from stats + model swap           | `view.model` component, stats                     |

Design consequences baked into §3: movement reads all speed/accel/friction from stats and sums
external forces; every rule registration is disposable; there are ordered cancellable hooks for
interact / cheer / shake / respawn; presentation has slots (post-fx, camera, HUD, audio, lighting)
that rules can fill without touching core view code.

---

## 7. Testing and stability strategy

**Unit (Vitest 5, Node, `pnpm test`)**

- Core: RNG determinism and fork independence; fixed loop accumulator (max steps, alpha);
  state machine legal/illegal transitions; plural rules.
- Stats: phase order, tie-break by id, `final` exactness, `explain()`.
- Zones: shape containment, enter/exit once, removal.
- World gen: 500 seeds × each globe size → validation passes or falls back; no exceptions;
  generation is deterministic (same seed → same hash of grid + POIs).
- Physics (Rapier runs in Node): character on flat ground reaches expected position; can't climb
  a terrace without a ramp; loose bodies stay inside the dome ring under max shake.
- ShakeDirector: cooldown, condition filtering, weighted pick deterministic per seed, cleanups run.
- **Every rule**: ≥ 1 test of the literal requirement with exact numbers, 1 teardown test
  (stats, zones, listeners, triggers back to baseline). Example (#1): a walker in a drift moves at
  exactly 0.5× of its outside speed after 9 ticks; two overlapping drifts still 0.5×.
- **All rules together** (`src/rules/allRules.test.ts`): 3 globes × 20 seeds headless with
  scripted random input for 3 000 ticks each; asserts no exceptions, no NaN positions, player in
  bounds, goals still reachable after every shake. New disruptions are included automatically.
- **Determinism**: same seed + recorded input → identical state hash after 5 000 ticks.

**E2E (Playwright 1.65, `pnpm test:e2e`, Chromium, against `vite preview`)**

- `smoke.spec.ts`: open `/?seed=12345&debug=1`, wait for `Menu`, no console errors, click Žaisti,
  skip transition, hold W for 2 s → player moved, force a shake → `shake:settled` arrives,
  open curse list, pause and resume.
- `playthrough.spec.ts`: autoplay via `window.__game.debug`: per globe complete goals
  (`completeGoal`), pick first blessing, through the final globe to `Credits`; asserts the state
  sequence and no errors. Runs with fast-forwarded sim.

**Rules**

- No `Math.random()`, `Date.now()`, `performance.now()` in simulation code (ESLint
  `no-restricted-properties` / `no-restricted-globals`, allowed only in `src/core/`).
- Every bug fixed gets a regression test.
- **Regression checklist** before each disruption commit: `pnpm check` green; play globe 1 with
  the new curse on; open the catalog and try 3 older curses; shake 3 times; finish a globe.
- **Softlock defences**: validation after world gen and after any grid mutation; stuck detector
  (no progress and not reachable → offer respawn); out-of-bounds respawn; respawn always
  available in pause; goals never placed on tiles rules may block.

---

## 8. CI/CD and GitHub Pages

`.github/workflows/ci.yml` (versions checked 2026-12-02):

- Triggers: `push` (all branches), `pull_request`, `workflow_dispatch`.
- Job `check` (ubuntu-latest): `actions/checkout@v7` → `pnpm/action-setup@v6` (version from
  `packageManager` in `package.json`, pnpm 12.x) → `actions/setup-node@v7` (Node 24, cache pnpm)
  → `pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm typecheck` → `pnpm test` →
  `pnpm build` → `pnpm exec playwright install --with-deps chromium` → `pnpm test:e2e`.
  Upload `dist/` with `actions/upload-pages-artifact@v5` only on `main`.
- Job `deploy` (needs `check`, only `main`): `actions/configure-pages@v6`,
  `actions/deploy-pages@v5`; permissions `pages: write`, `id-token: write`; concurrency group
  `pages`, cancel-in-progress false.
- Repo settings: Pages source = GitHub Actions; branch protection on `main` requiring `check`
  for PRs (direct pushes by the owner stay allowed for daily commits).
- Vite `base: '/christmas-project/'`; all asset URLs via `import.meta.env.BASE_URL`.
- External PRs (other contributors): CI runs, no deploy; review (optionally CodeRabbit, free for
  public repos), **squash-merge** with a conventional subject so history stays one commit per
  change.

---

## 9. Performance budget

| Item                        | Budget                                                                                                |
| --------------------------- | ----------------------------------------------------------------------------------------------------- |
| Target                      | 60 FPS at 1080p on integrated GPU (Intel Iris Xe class); 30 FPS floor on "Žema"                       |
| Draw calls (gameplay)       | ≤ 150 (terrain 1, instanced props per type, particles 1)                                              |
| Triangles                   | ≤ 300 k gameplay, ≤ 400 k menu room                                                                   |
| Snow particles              | 4 000 (Aukšta 8 000, Žema 1 500), one `InstancedMesh`                                                 |
| Shadows                     | one directional light, 2048 map (Žema: 1024, or off)                                                  |
| Pixel ratio                 | `min(devicePixelRatio, 1.5)`; Žema 1.0                                                                |
| Post-fx                     | one `EffectPass` merging SMAA, Bloom, Vignette, ToneMapping (+ TiltShift on Aukšta)                   |
| Physics                     | ≤ 150 dynamic bodies, sleep enabled; step ≤ 2 ms                                                      |
| JS (gzip, excluding Rapier) | ≤ 600 KB                                                                                              |
| Rapier compat               | ≈ 1.65 MB gzip (WASM inlined as base64; 4.3 MB raw), separate chunk via dynamic import during Loading |
| Assets total                | ≤ 15 MB; models Draco/meshopt-compressed; audio .ogg ≤ 3 MB total music                               |
| Time to loading screen      | < 1 s (tiny HTML/CSS loader before any JS chunk)                                                      |

Quality preset auto-picked from a 2-second FPS probe in the menu, adjustable in settings.
Debug panel shows FPS, `renderer.info.render.calls`, triangles.

Renderer: `WebGLRenderer` (pmndrs `postprocessing` 6.39 targets WebGL; three's WebGPU renderer
is not used).

---

## 10. Art, audio and asset pipeline

**Style guide**

- Low-poly, flat-shaded, toy-like diorama. Rounded silhouettes, no textures beyond small
  gradients; vertex colours where possible.
- Palette: snow `#F4F7FB`, shadow blue `#9DB4D3`, pine `#2F5D50`, berry red `#C8323C`, warm light
  `#FFC874`, gold `#E9B949`, wood `#8A5A3B`, night sky `#1B2440`, Grinch accent `#6B8F3A`
  (sickly olive, used only for curse UI and his globe).
- Lighting: cool moonlight directional + warm point lights (windows, lanterns), hemisphere fill;
  ACES tone mapping; bloom on warm lights; vignette. Menu room: warm fireplace flicker.
- UI: paper-card look (cream cards, red ribbon accents), rounded serif headings with full LT
  diacritics coverage (check ą č ę ė į š ų ū ž), sans body.

**Assets**

- Models: Kenney (CC0), Quaternius (CC0), Poly Pizza (per-model licence, CC0/CC-BY only).
  Pipeline: `scripts/optimize-assets.mjs` with `@gltf-transform/cli` 4.5 (`optimize` with
  meshopt, texture resize ≤ 512) → `public/models/`.
- Sounds: Freesound (CC0 preferred, CC-BY credited), jsfxr for UI blips; music CC0/CC-BY.
- **`ASSETS.md`**: table `file | source URL | author | licence | changes`. A Vitest check fails if
  a file in `public/` is missing from `ASSETS.md`. "Apie" screen renders the same data.

---

## 11. Milestones and schedule (Europe/Vilnius)

| Date           | Milestone / focus                                                                                                           | Disruption |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------- |
| Wed Dec 2      | Plan + CLAUDE.md; scaffold (Vite, TS, three, CI, Pages); flat iso grid, capsule elf, drift zones 0.5× (thin)                | #1 thin    |
| Thu Dec 3      | Fixed loop, input actions, stat pipeline, Rule API; #1 retrofitted onto it                                                  | #2         |
| Fri Dec 4      | World generator v1 (heightmap → terraces → roads → validation)                                                              | #3         |
| Sat Dec 5      | Rapier wrapper, character controller, loose props, dome ring                                                                | #4         |
| Sun Dec 6      | Globe view, glass shader, GlobeShaker, snow particles                                                                       | #5         |
| Mon Dec 7      | ShakeDirector + general events, Grinch meter, goals v1                                                                      | #6         |
| Tue Dec 8      | HUD, curse cards, i18n wiring, save/load                                                                                    | #7         |
| **Wed Dec 9**  | **Core complete**: menu room + fly-in v1; one globe playable start to finish                                                | #8         |
| Dec 10–16      | Multiple globes, blessings, shelf, audio pass, art pass 1, deepen #1–#5                                                     | #9–#15     |
| Dec 17–22      | Grinch's globe + ending + credits skeleton, playthrough e2e, deepen #6–#12                                                  | #16–#21    |
| Dec 23 – Jan 1 | Story text, polish (animation, sound, juice), catch-up / deepen remaining disruptions, perf on a weak laptop, accessibility | catch-up   |
| **Sat Jan 2**  | **Feature freeze**: bug fixes, docs, screenshots only                                                                       | –          |
| Sun Jan 3      | Full regression (all 21 curses in catalog, 2 full runs, 3 browsers), README final                                           | –          |
| **Mon Jan 4**  | Final: tag `v1.0.0` by 20:00, only typo/README fixes after; 23:59 deadline                                                  | –          |

Daily rhythm Dec 2–22: morning disruption (time-boxed, §5) → commit + push → rest of the day on
the milestone. Early disruptions may ship thin on the scaffold and be deepened when the core
exists; each deepening is its own commit (`feat(trukdis-NN): ... – deepen ...`), which keeps the
history honest and daily.

---

## 12. Risk register

| Risk                                                            | Likelihood | Impact | Mitigation                                                                                                                             |
| --------------------------------------------------------------- | ---------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Scope creep (3D room, camera, physics, procgen, 21 disruptions) | High       | High   | Milestones with cuts: shelf animation, TiltShift, gamepad, heightfield, extra biomes are optional. Core first, thin disruptions always |
| A disruption doesn't fit the globe concept                      | Medium     | Medium | Rule API covers meta/UI/input/camera too; fallback "Grinch's trick" framing; literal version first                                     |
| Physics instability (tunnelling, jitter, props escaping)        | Medium     | High   | Fixed step, terrain colliders never move, dome ring, CCD on small props, clamp impulses, out-of-bounds respawn, tests under max shake  |
| Performance on weak laptops                                     | Medium     | High   | Budget §9, quality presets with FPS probe, instancing, Rapier sleeping, pixel ratio cap                                                |
| New disruption breaks earlier ones                              | High       | High   | Rules isolated in folders, auto-teardown, `allRules.test.ts`, per-rule tests forever, e2e smoke in CI, regression checklist            |
| Softlocks from procgen or shakes                                | Medium     | High   | Validation + fallback layout, re-validation on grid change, respawn at tree always available                                           |
| Rapier WASM loading fails / slow                                | Low        | High   | Loading screen with error message + retry; compat build (no separate .wasm fetch)                                                      |
| Missed days (illness, travel, holidays)                         | Medium     | Medium | Rules allow catch-up before Jan 4; thin version takes ≤ 3 h; keep notes per day                                                        |
| Burnout                                                         | Medium     | High   | 5 h cap on disruption work, one rest evening per week (core work only), freeze Jan 2                                                   |
| Toolchain churn (TS 7 vs typescript-eslint)                     | Medium     | Low    | Pin TS 6.0.x (typescript-eslint 8.74 supports `<6.1`), lockfile, no upgrades after Dec 20                                              |
| External PRs break history or code                              | Low        | Medium | Branch protection, CI required, squash-merge with convention                                                                           |
| IP (Grinch look, assets)                                        | Low        | Medium | Original Grinch design, CC0/CC-BY assets only, `ASSETS.md` check                                                                       |

---

## 13. Definition of Done

**A disruption is done when:**

- [ ] The literal task from the post is satisfied and checked by a unit test with exact values.
- [ ] It is a `Rule` in `src/disruptions/NN-slug/` with name, description, task text, icon.
- [ ] It appears in the curse catalog and can be tried from it; visible in normal play when active.
- [ ] Debug toggle works live; teardown test passes.
- [ ] `allRules.test.ts`, the full unit suite, build and e2e smoke pass (`pnpm check`).
- [ ] Played once by hand with the curse on; older curses still work (regression checklist).
- [ ] `TRUKDZIAI.md` row + section and README table updated.
- [ ] One commit `feat(trukdis-NN): <LT name> – <what>`, pushed, CI green, Pages updated.

**The final submission is done when:**

- [ ] All 21 disruptions are done by the definition above (or the missing ones are listed honestly).
- [ ] A full run (menu → 5 globes → ending → credits) works on the Pages build in Chrome,
      Firefox and one Chromium-based browser, without console errors; playthrough e2e green.
- [ ] No known softlock; respawn always available.
- [ ] README (LT): what it is, how to play online, how to run locally, controls, disruption
      table with links to commits, tech list, credits/licences; screenshots or a GIF.
- [ ] `ASSETS.md` complete; licence check passes.
- [ ] Tag `v1.0.0` before 2027-01-04 23:59 Europe/Vilnius.

---

## 14. Open questions

1. **Title.** Options: _Supurtytos Kalėdos_ (working title), _Stiklinės Kalėdos_,
   _Grinčas sniego rutulyje_. Which one?
2. **Run length.** 5 globes (~35–50 min) as proposed, or shorter (4 globes, ~25 min) to make it
   easier for judges to finish?
3. **Failure.** OK with "no hard game over, only setbacks"? Or do you want a lose state?
4. **How disruptions show up in normal play.** Proposed: a few curses per globe (seeded, favouring
   unseen ones) + a menu catalog with "Išbandyti" sandbox for each. Alternative: all released
   curses always active cumulatively (harder to balance, more chaotic).
5. **Other PR submitters.** Who are they (friends, the community, teammates)? Should external PRs
   be squash-merged with our commit convention? Enable CodeRabbit (free for public repos) on PRs,
   or keep review to you + Claude Code?
6. **Grinch design.** OK with an original look (not the Seuss/film Grinch)? Any preferred style?
7. **English locale.** Add `en.ts` before the deadline (judges are LT, but it costs little), or
   LT only?
8. **Debug panel in production** via `?debug=1`: fine for judges to see, or dev-only?
9. **Assets.** AI-generated assets allowed/wanted (rules allow AI tools), or only CC0/CC-BY packs?
   Music: CC0 tracks, or do you want something custom?
10. **Target hardware.** What is the weakest machine you want to support (for the perf budget)?
11. **`.gitignore`.** The current one is a Godot template. Replace it with a Node/Vite one in the
    scaffold commit?
12. **TypeScript version.** Pin TS 6.0.x for typescript-eslint support (TS 7.0.2 is latest but
    unsupported by typescript-eslint 8.74). OK?
13. **Tonight.** Scaffold + thin #1 today (Dec 2) so the history shows #1 on its day?
14. **Commit subject language.** Proposed `feat(trukdis-01): Klampios pusnys – snowdrift zones
halve movement speed` (LT name, English "what"). Or Lithuanian "what" too?
15. **Characters.** Name for the elf? Should the Grinch talk (short LT lines between globes)?
