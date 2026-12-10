import { createRng, type Rng } from '../core/rng';
import { canReach, passableMask, reachable } from '../nav/reach';
import { TileFlag, TileGrid } from './grid';
import { emptyHeightMap, heightStep, setFlat, setRamp, type HeightMap } from './height';
import { firstValid, GenError } from './shared';
import type {
  CaveSites,
  Chokepoint,
  Facing,
  Obstacle,
  Overhang,
  Point,
  PropSpawn,
  WorldData,
} from './types';

/** The last globe is as big as the bridges (PLAN §2). */
export const CAVE_RADIUS = 15;

/** Hand-tuned sizes of the cave globe (the Ice Mountain). */
export const CAVE = {
  /** Metres per terrace level. */
  step: 1,
  /** Depth of the abyss below level 0, metres. */
  abyss: 8,
  /** Tile centres farther than this from the middle are the icy slopes along the glass. */
  rim: 12.8,
  /** Rock of the summit around the cave (distance from the summit, metres). */
  peak: 3.9,
  /** Outer edge of the rings 3, 2 and 1 (distance from the summit); beyond is the foot (0). */
  rings: [6.0, 8.0, 10.0] as readonly number[],
  /** How far the summit sits from the globe's middle (the foot is widest across from it). */
  summitOffset: { min: 0.8, max: 1.8 },
  /** Half the arc of the foot (radians, around the summit) that is solid; the rest is abyss. */
  footArc: { min: 1.75, max: 2.3 },
  /** Height of the rock over the summit and of the cave's ceiling above its floor. */
  peakTop: 3.1,
  ceiling: 2.3,
  /** Rows of the cave behind its front row, and columns either side of its middle. */
  caveBack: 2,
  caveFront: 1,
  caveHalf: 2,
  fireRadius: 0.35,
  lanternRadius: 0.32,
  tableRadius: 0.55,
  seatRadius: 0.25,
  spruceRadius: 0.35,
  /** How close the elf must get to use something (validation; goals use REACH 1.35). */
  reach: 1.2,
  crevasses: { min: 1, max: 2 },
  icePatches: { min: 3, max: 5 },
  /** Icicle lips over the ledges of each lower ring, and in the cave ceiling. */
  ledgeOverhangs: 4,
  ceilingOverhangs: 3,
  itemSpots: 6,
} as const;

const TOP = 3;
const RIM_LEVEL = 3;
const PEAK_LEVEL = 6;
/** Seed of the hand-made layout used when every seed fails validation. */
const FALLBACK_SEED = 0xca7e;
const GOALS = ['lantern', 'table', 'spruce'] as const;

type Dir = readonly [number, number];
const DIRS: readonly Dir[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const enum Kind {
  Rim,
  Peak,
  Ring,
  Cave,
  Curtain,
}

interface Draft {
  seed: number;
  grid: TileGrid;
  levels: Uint8Array;
  heights: HeightMap;
  kind: Uint8Array;
  /** Summit tile coordinates and its world point. */
  sx: number;
  sz: number;
  summit: Point;
  /** Out of the cave (towards the mouth), and across it. */
  m: Dir;
  lat: Dir;
  footAngle: number;
  footArc: number;
  /** Spiral sense of the path: +1 or -1 radians per step round the summit. */
  sense: number;
  spawn: Point;
  fire: Point;
  lantern: Point;
  mouth: number;
  curtain: number[];
  interior: number[];
  ramps: { tile: number; dir: Dir; level: number }[];
  crevasse: Set<number>;
  obstacles: Obstacle[];
  props: PropSpawn[];
  table: Facing;
  seat: Point;
  spruce: Point;
  spruceSide: number;
  items: Point[];
  itemSpots: Point[];
  straws: Point[];
  strawFloor: Point[];
  slabSpots: Point[];
  overhangs: Overhang[];
  path: number[];
}

/**
 * Seed -> the cave globe („Grinčo ola“, docs/ISTORIJA.md): the Ice Mountain as rings of terraces
 * round a rocky summit, one ramp up from each ring, so the path spirals from the old campfire at
 * its foot to the cave mouth near the top. The cave is carved into the summit: an empty Kūčių
 * table and a crooked spruce, an icicle curtain over its mouth until the big lantern is lit. Part of
 * the foot breaks off into the abyss; crevasses with a strip of fragile ice cut the rings (a
 * shortcut, never the only way), patches of slippery ice lie about. Never throws: failed seeds
 * retry with seed + 1, then a fixed layout is used.
 */
export function generateCave(opts: { seed: number }): WorldData {
  const generated = firstValid(opts.seed, 'Cave', (seed) => {
    const world = finish(build(seed), opts.seed, false);
    return validateCave(world) ? world : null;
  });
  return generated ?? fixedCave(opts.seed);
}

/** The fixed layout: one known-good seed; `cave.test.ts` checks it always validates. */
export function fixedCave(seed: number): WorldData {
  return finish(build(FALLBACK_SEED), seed, true);
}

function build(seed: number): Draft {
  const rng = createRng(seed).fork('cave');
  const grid = new TileGrid(CAVE_RADIUS);
  const n = grid.flags.length;
  const d: Draft = {
    seed,
    grid,
    levels: new Uint8Array(n),
    heights: emptyHeightMap(n, CAVE.step, CAVE.abyss),
    kind: new Uint8Array(n),
    sx: 0,
    sz: 0,
    summit: { x: 0, z: 0 },
    m: [1, 0],
    lat: [0, 1],
    footAngle: 0,
    footArc: 0,
    sense: 1,
    spawn: { x: 0, z: 0 },
    fire: { x: 0, z: 0 },
    lantern: { x: 0, z: 0 },
    mouth: -1,
    curtain: [],
    interior: [],
    ramps: [],
    crevasse: new Set(),
    obstacles: [],
    props: [],
    table: { x: 0, z: 0, rotY: 0 },
    seat: { x: 0, z: 0 },
    spruce: { x: 0, z: 0 },
    spruceSide: 1,
    items: [],
    itemSpots: [],
    straws: [],
    strawFloor: [],
    slabSpots: [],
    overhangs: [],
    path: [],
  };
  const angles = rng.fork('angles');
  placeSummit(d, rng.fork('summit'));
  d.sense = angles.chance(0.5) ? 1 : -1;
  d.footAngle = Math.atan2(-d.summit.z, -d.summit.x) + angles.range(-0.5, 0.5);
  d.footArc = angles.range(CAVE.footArc.min, CAVE.footArc.max);
  const ramp0 = d.footAngle + d.sense * angles.range(0.7, 1.25);
  const ramp1 = ramp0 + d.sense * angles.range(1.7, 2.5);
  const ramp2 = ramp1 + d.sense * angles.range(1.7, 2.5);
  const mouth = ramp2 + d.sense * angles.range(1.5, 2.3);
  terraces(d);
  carveCave(d, mouth, rng.fork('cave-room'));
  placeCamp(d);
  for (const [level, a] of [ramp0, ramp1, ramp2].entries()) placeRamp(d, level, a);
  placeLantern(d, rng.fork('lantern'));
  cutCrevasses(d, rng.fork('crevasses'), [ramp0, ramp1, ramp2]);
  dropIslands(d);
  layIce(d, rng.fork('ice'));
  findPath(d);
  placeThings(d, rng.fork('things'));
  placeOverhangs(d, rng.fork('overhangs'));
  return d;
}

// --------------------------------------------------------------------------- layout

function centre(grid: TileGrid, i: number): Point {
  const p = grid.pos(i);
  return grid.tileCenter(p.x, p.z);
}

function fromSummit(d: Draft, i: number): number {
  const c = centre(d.grid, i);
  return Math.hypot(c.x - d.summit.x, c.z - d.summit.z);
}

function angleOf(d: Draft, p: Point): number {
  return Math.atan2(p.z - d.summit.z, p.x - d.summit.x);
}

function angleGap(a: number, b: number): number {
  const t = Math.abs(a - b) % (Math.PI * 2);
  return Math.min(t, Math.PI * 2 - t);
}

/** Tile index at summit-relative tile offset (along `m` by k, across by c). */
function local(d: Draft, k: number, c: number): number {
  const x = d.sx + d.m[0] * k + d.lat[0] * c;
  const z = d.sz + d.m[1] * k + d.lat[1] * c;
  return d.grid.inGlobe(x, z) ? d.grid.idx(x, z) : -1;
}

function localPoint(d: Draft, k: number, c: number): Point {
  return {
    x: d.summit.x + d.m[0] * k + d.lat[0] * c,
    z: d.summit.z + d.m[1] * k + d.lat[1] * c,
  };
}

function placeSummit(d: Draft, rng: Rng): void {
  const a = rng.range(0, Math.PI * 2);
  const r = rng.range(CAVE.summitOffset.min, CAVE.summitOffset.max);
  d.sx = Math.round(Math.cos(a) * r) + d.grid.radius;
  d.sz = Math.round(Math.sin(a) * r) + d.grid.radius;
  d.summit = d.grid.tileCenter(d.sx, d.sz);
}

function isFloor(d: Draft, i: number): boolean {
  return (
    i >= 0 &&
    d.grid.has(i, TileFlag.Walkable) &&
    !d.grid.has(i, TileFlag.Chasm) &&
    d.kind[i] !== Kind.Curtain
  );
}

/** Rings of terraces round the summit; the foot only on its arc, abyss on the rest. */
function terraces(d: Draft): void {
  const { grid } = d;
  const [r3, r2, r1] = CAVE.rings as [number, number, number];
  for (const i of grid.indices()) {
    const c = centre(grid, i);
    const ds = fromSummit(d, i);
    if (Math.hypot(c.x, c.z) > CAVE.rim) {
      grid.setFlag(i, TileFlag.Blocked, true);
      d.kind[i] = Kind.Rim;
      d.levels[i] = RIM_LEVEL;
      setFlat(d.heights, i, RIM_LEVEL * CAVE.step);
      continue;
    }
    if (ds < CAVE.peak) {
      grid.setFlag(i, TileFlag.Blocked, true);
      d.kind[i] = Kind.Peak;
      d.levels[i] = PEAK_LEVEL;
      setFlat(d.heights, i, TOP * CAVE.step + CAVE.peakTop);
      continue;
    }
    const level = ds < r3 ? 3 : ds < r2 ? 2 : ds < r1 ? 1 : 0;
    d.kind[i] = Kind.Ring;
    d.levels[i] = level;
    if (level === 0 && angleGap(angleOf(d, c), d.footAngle) > d.footArc) {
      grid.setFlag(i, TileFlag.Chasm, true);
      continue;
    }
    grid.setFlag(i, TileFlag.Walkable, true);
    setFlat(d.heights, i, level * CAVE.step);
  }
}

/** The cave room in the summit's rock, a corridor out towards `angle`, the curtain at its end. */
function carveCave(d: Draft, angle: number, rng: Rng): void {
  const { grid } = d;
  const out: Dir = [...DIRS].sort(
    (a, b) =>
      -(a[0] * Math.cos(angle) + a[1] * Math.sin(angle)) +
      (b[0] * Math.cos(angle) + b[1] * Math.sin(angle)),
  )[0] as Dir;
  d.m = out;
  d.lat = [-out[1], out[0]];
  const floor = TOP * CAVE.step;
  const open = (i: number, kind: Kind): void => {
    if (i < 0) throw new GenError('cave leaves the globe');
    d.kind[i] = kind;
    d.levels[i] = TOP;
    grid.setFlag(i, TileFlag.Blocked, false);
    grid.setFlag(i, TileFlag.Walkable, kind !== Kind.Curtain);
    setFlat(d.heights, i, floor);
  };
  for (let k = -CAVE.caveBack; k <= CAVE.caveFront; k++) {
    for (let c = -CAVE.caveHalf; c <= CAVE.caveHalf; c++) {
      const i = local(d, k, c);
      open(i, Kind.Cave);
      d.interior.push(i);
    }
  }
  // The corridor runs out through the rock; its last tile is the icicle curtain.
  let k = CAVE.caveFront + 1;
  const corridor: number[] = [];
  for (; ; k++) {
    const i = local(d, k, 0);
    if (i < 0) throw new GenError('mouth leaves the globe');
    if (d.kind[i] !== Kind.Peak) break;
    corridor.push(i);
  }
  const last = corridor.pop();
  if (last === undefined) throw new GenError('no corridor');
  for (const i of corridor) {
    open(i, Kind.Cave);
    d.interior.push(i);
  }
  open(last, Kind.Curtain);
  d.curtain = [last];
  d.interior.push(last);
  // Rock all round the room and the corridor: the cave is only entered through its mouth.
  for (const i of d.interior) {
    const p = grid.pos(i);
    // Round the curtain only its sides: the ring outside the mouth stays open.
    const ring = i === last ? 0 : 1;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        if (ring === 0 && dx * d.m[0] + dz * d.m[1] !== 0) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (d.kind[j] !== Kind.Ring) continue;
        d.kind[j] = Kind.Peak;
        d.levels[j] = PEAK_LEVEL;
        grid.setFlag(j, TileFlag.Walkable, false);
        grid.setFlag(j, TileFlag.Blocked, true);
        setFlat(d.heights, j, TOP * CAVE.step + CAVE.peakTop);
      }
    }
  }
  d.mouth = local(d, k, 0);
  if (!isFloor(d, d.mouth) || d.levels[d.mouth] !== TOP) throw new GenError('mouth off the top');

  d.spruceSide = rng.chance(0.5) ? 1 : -1;
  const yaw = Math.atan2(d.m[0], d.m[1]);
  d.table = { ...localPoint(d, -1, 0), rotY: yaw };
  d.seat = localPoint(d, -2, 0);
  d.spruce = localPoint(d, -2, 2 * d.spruceSide);
  d.obstacles.push(
    { ...d.table, r: CAVE.tableRadius },
    { ...d.seat, r: CAVE.seatRadius },
    { ...d.spruce, r: CAVE.spruceRadius },
  );
  const s = d.spruceSide;
  d.strawFloor = [localPoint(d, 0, 2 * s), localPoint(d, 1, s), localPoint(d, 0, s)];
}

/** The campfire and the spawn on the foot, on the side away from the summit. */
function placeCamp(d: Draft): void {
  const { grid } = d;
  const solid = (i: number): boolean => {
    const p = grid.pos(i);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const j = grid.inGlobe(p.x + dx, p.z + dz) ? grid.idx(p.x + dx, p.z + dz) : -1;
        if (!isFloor(d, j) || d.levels[j] !== 0) return false;
      }
    }
    return true;
  };
  // Halfway across the foot: from the first ring's edge to the slopes along the glass.
  const ux = Math.cos(d.footAngle);
  const uz = Math.sin(d.footAngle);
  const b = d.summit.x * ux + d.summit.z * uz;
  const toRim = -b + Math.sqrt(b * b - (d.summit.x ** 2 + d.summit.z ** 2 - CAVE.rim ** 2));
  const t = ((CAVE.rings[2] ?? 0) + toRim) / 2;
  const ideal = { x: d.summit.x + ux * t, z: d.summit.z + uz * t };
  const spawn = grid
    .indices((i) => isFloor(d, i) && d.levels[i] === 0 && solid(i))
    .map((i) => ({ i, c: centre(grid, i) }))
    .sort(
      (a, b) =>
        Math.hypot(a.c.x - ideal.x, a.c.z - ideal.z) -
          Math.hypot(b.c.x - ideal.x, b.c.z - ideal.z) || a.i - b.i,
    )[0];
  if (!spawn || Math.hypot(spawn.c.x - ideal.x, spawn.c.z - ideal.z) > 3) {
    throw new GenError('no room for the camp');
  }
  d.spawn = spawn.c;
  // The fire one tile round the ring from the spawn, against the spiral (the way up is ahead).
  const fire = grid
    .indices((i) => isFloor(d, i) && d.levels[i] === 0 && i !== spawn.i && !nearChasm(d, i))
    .map((i) => ({ i, c: centre(grid, i) }))
    .filter(({ c }) => Math.hypot(c.x - spawn.c.x, c.z - spawn.c.z) < 1.5)
    .sort((a, b) => {
      const back = (p: Point): number =>
        -d.sense * Math.sin(angleOf(d, p) - angleOf(d, spawn.c)) +
        Math.hypot(p.x - spawn.c.x, p.z - spawn.c.z) * 0.1;
      return back(b.c) - back(a.c) || a.i - b.i;
    })[0];
  if (!fire) throw new GenError('no room for the fire');
  d.fire = fire.c;
  d.obstacles.push({ ...d.fire, r: CAVE.fireRadius });
  const away = Math.atan2(d.fire.z - d.spawn.z, d.fire.x - d.spawn.x);
  d.props.push({
    kind: 'logs',
    x: d.fire.x + Math.cos(away + d.sense * 1.4) * 0.6,
    z: d.fire.z + Math.sin(away + d.sense * 1.4) * 0.6,
    rotY: away,
    scale: 0.7,
  });
}

/** A ramp from ring `level` up to the next, as near the angle as the tiles allow. */
function placeRamp(d: Draft, level: number, angle: number): void {
  const { grid } = d;
  const edge = (CAVE.rings[2 - level] ?? 0) + 0.5;
  const ideal = {
    x: d.summit.x + Math.cos(angle) * edge,
    z: d.summit.z + Math.sin(angle) * edge,
  };
  const at = (i: number, dir: Dir, k: number): number => {
    const p = grid.pos(i);
    const x = p.x + dir[0] * k;
    const z = p.z + dir[1] * k;
    return grid.inGlobe(x, z) ? grid.idx(x, z) : -1;
  };
  const lv = (i: number, want: number): boolean => isFloor(d, i) && d.levels[i] === want;
  let best: { i: number; dir: Dir; score: number } | null = null;
  for (const i of grid.indices((j) => lv(j, level))) {
    const c = centre(grid, i);
    const dist = Math.hypot(c.x - ideal.x, c.z - ideal.z);
    if (dist > 3.2) continue;
    for (const dir of DIRS) {
      const side: Dir = [-dir[1], dir[0]];
      if (!lv(at(i, dir, 1), level + 1) || !lv(at(i, dir, -1), level)) continue;
      // The sides of the slope are walls: never an open drop into the abyss.
      const hole = (j: number): boolean =>
        j < 0 || d.grid.has(j, TileFlag.Chasm) || d.grid.has(j, TileFlag.Fragile);
      if (hole(at(i, side, 1)) || hole(at(i, side, -1))) continue;
      if (d.ramps.some((r) => Math.abs(r.tile - i) < 1)) continue;
      // A longer landing on either end where the ring allows it.
      const roomy = Number(lv(at(i, dir, 2), level + 1)) + Number(lv(at(i, dir, -2), level));
      const score = dist - roomy * 0.6;
      if (!best || score < best.score - 1e-9) best = { i, dir, score };
    }
  }
  if (!best) throw new GenError('no room for a ramp');
  setRamp(d.heights, best.i, level * CAVE.step, CAVE.step, best.dir[0], best.dir[1]);
  d.ramps.push({ tile: best.i, dir: best.dir, level });
}

/** Tiles of the way on and off each ramp: two beyond either end. */
function rampEnds(d: Draft): Set<number> {
  const { grid } = d;
  const out = new Set<number>();
  for (const r of d.ramps) {
    const p = grid.pos(r.tile);
    out.add(r.tile);
    for (const k of [-2, -1, 1, 2]) {
      const x = p.x + r.dir[0] * k;
      const z = p.z + r.dir[1] * k;
      if (grid.inGlobe(x, z)) out.add(grid.idx(x, z));
    }
  }
  return out;
}

/** The big lantern by the mouth, on the top ring beside its first tile. */
function placeLantern(d: Draft, rng: Rng): void {
  const { grid } = d;
  const ends = rampEnds(d);
  const p = grid.pos(d.mouth);
  const sides = rng.chance(0.5) ? [1, -1] : [-1, 1];
  for (const s of sides) {
    const x = p.x + d.lat[0] * s;
    const z = p.z + d.lat[1] * s;
    if (!grid.inGlobe(x, z)) continue;
    const i = grid.idx(x, z);
    if (!isFloor(d, i) || d.levels[i] !== TOP || ends.has(i)) continue;
    const c = centre(grid, i);
    // Pushed a little towards the rock, out of the way along the ring.
    d.lantern = { x: c.x - d.m[0] * 0.2, z: c.z - d.m[1] * 0.2 };
    d.obstacles.push({ ...d.lantern, r: CAVE.lanternRadius });
    return;
  }
  throw new GenError('no room for the lantern');
}

/** Crevasses across a ring, each bridged by one tile of fragile ice (an optional shortcut). */
function cutCrevasses(d: Draft, rng: Rng, ramps: readonly number[]): void {
  const { grid } = d;
  const ends = rampEnds(d);
  const want = rng.int(CAVE.crevasses.min, CAVE.crevasses.max);
  const camp = angleOf(d, d.spawn);
  // At most one per ring: a ring cut twice would fall apart into halves.
  const levels = rng.shuffle([1, 2]).slice(0, want);
  let made = 0;
  for (let n = 0; n < 40 * levels.length && made < levels.length; n++) {
    const level = levels[made] as number;
    const a = rng.range(0, Math.PI * 2);
    // Away from the ramps of this ring, the mouth and the camp.
    const near = [ramps[level - 1] ?? 0, ramps[level] ?? 0, angleOf(d, d.lantern), camp];
    if (near.some((b) => angleGap(a, b) < 0.75)) continue;
    const inner = (CAVE.rings[2 - level] ?? CAVE.peak) + 0.4;
    const start = grid.worldToIndex(
      d.summit.x + Math.cos(a) * inner,
      d.summit.z + Math.sin(a) * inner,
    );
    if (!isFloor(d, start) || d.levels[start] !== level) continue;
    const dir = [...DIRS].sort(
      (p, q) =>
        -(p[0] * Math.cos(a) + p[1] * Math.sin(a)) + (q[0] * Math.cos(a) + q[1] * Math.sin(a)),
    )[0] as Dir;
    const line: number[] = [];
    let i = start;
    for (let k = 0; k < 6 && isFloor(d, i) && d.levels[i] === level; k++) {
      line.push(i);
      const p = grid.pos(i);
      i = grid.inGlobe(p.x + dir[0], p.z + dir[1]) ? grid.idx(p.x + dir[0], p.z + dir[1]) : -1;
    }
    if (line.length < 2 || line.length > 3) continue;
    // Clear of ramps and other crevasses, with solid ground on both sides along the ring.
    const side: Dir = [-dir[1], dir[0]];
    const ok = line.every((t) => {
      if (ends.has(t)) return false;
      const p = grid.pos(t);
      for (let s = -2; s <= 2; s++) {
        if (s === 0) continue;
        const x = p.x + side[0] * s;
        const z = p.z + side[1] * s;
        if (!grid.inGlobe(x, z)) return false;
        const j = grid.idx(x, z);
        if (Math.abs(s) === 1 && (!isFloor(d, j) || d.levels[j] !== level)) return false;
        if (d.crevasse.has(j)) return false;
      }
      return true;
    });
    if (!ok) continue;
    made++;
    const bridge = line[1] as number;
    for (const t of line) {
      d.crevasse.add(t);
      if (t === bridge) {
        grid.setFlag(t, TileFlag.Fragile, true);
      } else {
        grid.setFlag(t, TileFlag.Walkable, false);
        grid.setFlag(t, TileFlag.Chasm, true);
        setFlat(d.heights, t, 0);
      }
    }
  }
  if (made === 0) throw new GenError('no crevasse');
}

/** Floor the elf can never get to (cut off by the abyss) falls away into it. */
function dropIslands(d: Draft): void {
  const { grid } = d;
  // Without the obstacles: the tile under the campfire is still ground.
  const reach = caveReachOn(grid, d.heights, [], d.spawn, d.curtain, true, true);
  for (const i of grid.indices((j) => isFloor(d, j) && d.kind[j] === Kind.Ring)) {
    if (reach[i]) continue;
    grid.setFlag(i, TileFlag.Walkable, false);
    grid.setFlag(i, TileFlag.Fragile, false);
    grid.setFlag(i, TileFlag.Chasm, true);
    setFlat(d.heights, i, 0);
  }
}

function nearChasm(d: Draft, i: number, ring = 1): boolean {
  const { grid } = d;
  const p = grid.pos(i);
  for (let dz = -ring; dz <= ring; dz++) {
    for (let dx = -ring; dx <= ring; dx++) {
      if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
      const j = grid.idx(p.x + dx, p.z + dz);
      if (grid.has(j, TileFlag.Chasm) || grid.has(j, TileFlag.Fragile)) return true;
    }
  }
  return false;
}

/** Patches of slippery lake ice on the rings, never by a drop, a ramp, the camp or the mouth. */
function layIce(d: Draft, rng: Rng): void {
  const { grid } = d;
  const ends = rampEnds(d);
  const spawn = grid.worldToIndex(d.spawn.x, d.spawn.z);
  const keep = (i: number): boolean => {
    if (!isFloor(d, i) || d.kind[i] !== Kind.Ring || ends.has(i) || nearChasm(d, i, 2)) {
      return false;
    }
    const c = centre(grid, i);
    if (Math.hypot(c.x - d.spawn.x, c.z - d.spawn.z) < 2.5) return false;
    if (Math.hypot(c.x - d.lantern.x, c.z - d.lantern.z) < 2) return false;
    return i !== spawn && i !== d.mouth;
  };
  const want = rng.int(CAVE.icePatches.min, CAVE.icePatches.max);
  const seeds = rng.shuffle(grid.indices(keep).slice());
  let made = 0;
  for (const s of seeds) {
    if (made >= want) break;
    if (grid.has(s, TileFlag.Slippery)) continue;
    const size = rng.int(3, 6);
    const patch = [s];
    const level = d.levels[s];
    for (let k = 0; k < patch.length && patch.length < size; k++) {
      const p = grid.pos(patch[k] as number);
      for (const [dx, dz] of rng.shuffle([...DIRS])) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (patch.includes(j) || !keep(j) || d.levels[j] !== level) continue;
        patch.push(j);
        if (patch.length >= size) break;
      }
    }
    if (patch.length < 3) continue;
    for (const i of patch) grid.setFlag(i, TileFlag.Slippery, true);
    made++;
  }
}

/** Reachable tiles from the spawn: curtain open or shut, fragile ice used or avoided. */
function draftReach(d: Draft, open: boolean, fragile: boolean): Uint8Array {
  return caveReachOn(d.grid, d.heights, d.obstacles, d.spawn, d.curtain, open, fragile);
}

function caveReachOn(
  grid: TileGrid,
  heights: HeightMap,
  obstacles: readonly Obstacle[],
  spawn: Point,
  curtain: readonly number[],
  open: boolean,
  fragile: boolean,
): Uint8Array {
  const saved = curtain.map((i) => [i, grid.flags[i] ?? 0] as const);
  if (open) for (const i of curtain) grid.setFlag(i, TileFlag.Walkable, true);
  try {
    const passable = passableMask(grid, obstacles);
    if (!fragile) {
      for (let i = 0; i < passable.length; i++) {
        if (grid.has(i, TileFlag.Fragile)) passable[i] = 0;
      }
    }
    const world = { grid, heights } as WorldData;
    return reachable(grid, passable, spawn, heightStep(world));
  } finally {
    for (const [i, f] of saved) grid.flags[i] = f;
  }
}

/** The shortest walk (no fragile shortcut) from the spawn into the cave. */
function findPath(d: Draft): void {
  const { grid } = d;
  const reach = draftReach(d, true, false);
  const start = grid.worldToIndex(d.spawn.x, d.spawn.z);
  const goal = local(d, CAVE.caveFront, 0);
  const prev = new Int32Array(grid.flags.length).fill(-2);
  prev[start] = -1;
  const queue = [start];
  const step = heightStep({ grid, heights: d.heights } as WorldData);
  const saved = d.curtain.map((i) => [i, grid.flags[i] ?? 0] as const);
  for (const i of d.curtain) grid.setFlag(i, TileFlag.Walkable, true);
  try {
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q] as number;
      if (i === goal) break;
      const p = grid.pos(i);
      for (const [dx, dz] of DIRS) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (prev[j] !== -2 || !reach[j] || !step(i, dx, dz)) continue;
        prev[j] = i;
        queue.push(j);
      }
    }
  } finally {
    for (const [i, f] of saved) grid.flags[i] = f;
  }
  if (prev[goal] === -2) throw new GenError('no way into the cave');
  const path: number[] = [];
  for (let i = goal; i >= 0; i = prev[i] ?? -1) path.push(i);
  d.path = path.reverse();
}

/** Breadth-first steps from a set of tiles over reachable ground. */
function stepsFrom(d: Draft, from: readonly number[], reach: Uint8Array): Int32Array {
  const { grid } = d;
  const dist = new Int32Array(grid.flags.length).fill(-1);
  const queue = [...from];
  for (const i of from) dist[i] = 0;
  const step = heightStep({ grid, heights: d.heights } as WorldData);
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q] as number;
    const p = grid.pos(i);
    for (const [dx, dz] of DIRS) {
      if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
      const j = grid.idx(p.x + dx, p.z + dz);
      if (dist[j] !== -1 || !reach[j] || !step(i, dx, dz)) continue;
      dist[j] = (dist[i] ?? 0) + 1;
      queue.push(j);
    }
  }
  return dist;
}

/**
 * The three Kūčių items on the foot and the two rings above it, a bit off the path; the three
 * straw ornaments on the ledges farthest from the path (rings 1–3); spots a shake may slide an
 * item to; and the ramp feet a snow slab may slide down onto.
 */
function placeThings(d: Draft, rng: Rng): void {
  const { grid } = d;
  const reach = draftReach(d, false, false);
  const ends = rampEnds(d);
  const onPath = new Set(d.path);
  const fromPath = stepsFrom(d, d.path, reach);
  const spawn = grid.worldToIndex(d.spawn.x, d.spawn.z);
  const used: Point[] = [d.spawn, d.fire, d.lantern];
  const free = (i: number): boolean =>
    !!reach[i] &&
    d.kind[i] === Kind.Ring &&
    !ends.has(i) &&
    !onPath.has(i) &&
    i !== spawn &&
    i !== d.mouth &&
    !grid.has(i, TileFlag.Slippery) &&
    !nearChasm(d, i) &&
    d.obstacles.every((o) => Math.hypot(centre(grid, i).x - o.x, centre(grid, i).z - o.z) > 1.2);
  const spaced = (p: Point, gap: number): boolean =>
    used.every((q) => Math.hypot(p.x - q.x, p.z - q.z) >= gap);
  const pick = (level: number, score: (i: number) => number): Point => {
    const best = rng
      .shuffle(grid.indices((i) => free(i) && d.levels[i] === level).slice())
      .map((i) => ({ i, c: centre(grid, i), s: score(i) }))
      .filter(({ c }) => spaced(c, 3))
      .sort((a, b) => b.s - a.s)[0];
    if (!best) throw new GenError(`no room on ring ${level}`);
    used.push(best.c);
    return best.c;
  };
  for (const level of [1, 2, 3]) {
    d.straws.push(pick(level, (i) => fromPath[i] ?? 0));
  }
  for (const level of [0, 1, 2]) {
    // Two or three steps off the path: worth a look, not a trek.
    d.items.push(pick(level, (i) => -Math.abs((fromPath[i] ?? 0) - 3)));
  }
  const spots = rng
    .shuffle(grid.indices((i) => free(i) && (d.levels[i] ?? 0) <= 2).slice())
    .map((i) => centre(grid, i));
  for (const p of spots) {
    if (d.itemSpots.length >= CAVE.itemSpots) break;
    if (!spaced(p, 2) || d.itemSpots.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < 2)) continue;
    d.itemSpots.push(p);
  }
  if (d.itemSpots.length < 3) throw new GenError('no spots for sliding items');
  for (const r of d.ramps) {
    const p = grid.pos(r.tile);
    d.slabSpots.push(grid.tileCenter(p.x - r.dir[0], p.z - r.dir[1]));
  }
}

/** Icicle lips over the inner edge of the lower rings (along the path first), and in the cave. */
function placeOverhangs(d: Draft, rng: Rng): void {
  const { grid } = d;
  const ends = rampEnds(d);
  const onPath = new Set(d.path);
  const things = [...d.items, ...d.straws, ...d.itemSpots, ...d.slabSpots, d.spawn, d.fire];
  for (const level of [0, 1, 2]) {
    const candidates: (Overhang & { s: number })[] = [];
    for (const i of grid.indices((j) => isFloor(d, j) && d.levels[j] === level)) {
      if (ends.has(i) || nearChasm(d, i) || d.kind[i] !== Kind.Ring) continue;
      const c = centre(grid, i);
      if (things.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 1.2)) continue;
      const p = grid.pos(i);
      for (const [dx, dz] of DIRS) {
        if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
        const j = grid.idx(p.x + dx, p.z + dz);
        if (!isFloor(d, j) || d.levels[j] !== level + 1 || ends.has(j)) continue;
        candidates.push({
          x: c.x + dx * 0.22,
          z: c.z + dz * 0.22,
          y: (level + 1) * CAVE.step - 0.04,
          ground: level * CAVE.step,
          nx: -dx,
          nz: -dz,
          s: (onPath.has(i) ? 0 : 1) + rng.next() * 0.9,
        });
        break;
      }
    }
    candidates.sort((a, b) => a.s - b.s);
    const mine: Overhang[] = [];
    for (const c of candidates) {
      if (mine.length >= CAVE.ledgeOverhangs) break;
      if (mine.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < 3)) continue;
      mine.push({ x: c.x, z: c.z, y: c.y, ground: c.ground, nx: c.nx, nz: c.nz });
    }
    d.overhangs.push(...mine);
  }
  // From the cave ceiling, over the front of the room (not over the table, seat or spruce).
  const floor = TOP * CAVE.step;
  const clear = [d.table, d.seat, d.spruce, ...d.strawFloor, localPoint(d, 0, 0)];
  const spots = rng.shuffle(
    d.interior
      .filter((i) => !d.curtain.includes(i))
      .map((i) => centre(grid, i))
      .filter((c) => clear.every((q) => Math.hypot(q.x - c.x, q.z - c.z) > 0.9)),
  );
  for (const c of spots.slice(0, CAVE.ceilingOverhangs)) {
    d.overhangs.push({
      x: c.x,
      z: c.z,
      y: floor + CAVE.ceiling - 0.05,
      ground: floor,
      nx: d.m[0],
      nz: d.m[1],
    });
  }
}

// --------------------------------------------------------------------------- world data

function finish(d: Draft, seed: number, fallback: boolean): WorldData {
  const { grid } = d;
  const mouth = centre(grid, d.mouth);
  const sites: CaveSites = {
    summit: d.summit,
    ramps: d.ramps.map((r) => r.tile),
    fire: d.fire,
    lantern: d.lantern,
    curtain: d.curtain,
    mouth,
    inX: -d.m[0],
    inZ: -d.m[1],
    interior: d.interior,
    floor: TOP * CAVE.step,
    ceiling: CAVE.ceiling,
    table: d.table,
    seat: d.seat,
    spruce: d.spruce,
    items: d.items,
    itemSpots: d.itemSpots,
    straws: d.straws,
    strawFloor: d.strawFloor,
    slabSpots: d.slabSpots,
    eyes: localPoint(d, -CAVE.caveBack - 1.2, 0),
    path: d.path,
    shards: {
      lantern: mouth,
      table: localPoint(d, 0, 0),
      spruce: localPoint(d, -1, 2 * d.spruceSide),
    },
  };
  return {
    seed,
    theme: 'cave',
    grid,
    levels: d.levels,
    spawn: d.spawn,
    tree: null,
    houses: [],
    rocks: [],
    obstacles: d.obstacles,
    protectedTiles: protectedTiles(d, sites),
    trees: [],
    props: d.props,
    sites: null,
    lakes: null,
    bridges: null,
    cave: sites,
    overhangs: d.overhangs,
    chokepoints: chokepoints(d),
    laterFloor: d.curtain,
    heights: d.heights,
    fallback,
  };
}

/**
 * Tiles rules must leave alone: the camp, the lantern and the way into the cave, the cave itself,
 * every ramp with the way on and off it, goal and shake spots, fragile ice and every tile at the
 * edge of a drop (a lower ring or the abyss), so no sign or drift stands where the elf could fall.
 */
function protectedTiles(d: Draft, s: CaveSites): Set<number> {
  const { grid } = d;
  const out = new Set<number>(rampEnds(d));
  const at = (p: Point): void => {
    const i = grid.worldToIndex(p.x, p.z);
    if (i >= 0) out.add(i);
  };
  const spawn = grid.worldToIndex(d.spawn.x, d.spawn.z);
  const sp = grid.pos(spawn);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) out.add(grid.idx(sp.x + dx, sp.z + dz));
  }
  for (const p of [s.fire, s.lantern, ...s.items, ...s.straws, ...s.itemSpots, ...s.slabSpots]) {
    at(p);
  }
  for (const p of [s.shards.lantern, s.shards.table, s.shards.spruce]) at(p);
  for (const i of s.interior) out.add(i);
  const mp = grid.pos(d.mouth);
  for (let k = 0; k <= 2; k++) {
    for (let c = -1; c <= 1; c++) {
      const x = mp.x + d.m[0] * k + d.lat[0] * c;
      const z = mp.z + d.m[1] * k + d.lat[1] * c;
      if (grid.inGlobe(x, z)) out.add(grid.idx(x, z));
    }
  }
  for (const i of grid.indices((j) => isFloor(d, j))) {
    if (grid.has(i, TileFlag.Fragile) || nearChasm(d, i)) {
      out.add(i);
      continue;
    }
    const p = grid.pos(i);
    for (const [dx, dz] of DIRS) {
      if (!grid.inGlobe(p.x + dx, p.z + dz)) continue;
      const j = grid.idx(p.x + dx, p.z + dz);
      if (
        isFloor(d, j) &&
        (d.levels[j] ?? 0) < (d.levels[i] ?? 0) &&
        !d.ramps.some((r) => r.tile === j || r.tile === i)
      ) {
        out.add(i);
        break;
      }
    }
  }
  return out;
}

/** Every ramp (the only way up from its ring) and the cave mouth, with the goals beyond them. */
function chokepoints(d: Draft): Chokepoint[] {
  const { grid } = d;
  const out: Chokepoint[] = d.ramps.map((r) => ({
    kind: 'ramp',
    ...centre(grid, r.tile),
    tile: r.tile,
    dirX: r.dir[0],
    dirZ: r.dir[1],
    guards: [...GOALS],
  }));
  out.push({
    kind: 'mouth',
    ...centre(grid, d.mouth),
    tile: d.mouth,
    dirX: -d.m[0],
    dirZ: -d.m[1],
    guards: ['table', 'spruce'],
  });
  return out;
}

// --------------------------------------------------------------------------- validation

/**
 * Reachable tiles of a cave world from its spawn. `open`: the curtain melted; `fragile`: crossing
 * fragile ice allowed (it is only ever a shortcut).
 */
export function caveReach(world: WorldData, open: boolean, fragile = false): Uint8Array {
  const s = world.cave;
  if (!s || !world.heights) return new Uint8Array(world.grid.flags.length);
  return caveReachOn(
    world.grid,
    world.heights,
    world.obstacles,
    world.spawn,
    s.curtain,
    open,
    fragile,
  );
}

/**
 * Flood fill without the fragile shortcuts, curtain shut and open. Shut: the campfire, the
 * lantern, every item, straw and shake spot and the mouth. Open: the table, the spruce, the
 * shards, the straw floor and the whole cave.
 */
export function validateCave(world: WorldData): boolean {
  const s = world.cave;
  if (!s) return false;
  const { grid } = world;
  const tile = (p: Point): number => grid.worldToIndex(p.x, p.z);
  const shut = caveReach(world, false);
  if (!shut[tile(world.spawn)]) return false;
  if (![s.fire, s.lantern].every((p) => canReach(grid, shut, p, CAVE.reach))) return false;
  const outside = [...s.items, ...s.straws, ...s.itemSpots, ...s.slabSpots, s.mouth];
  if (!outside.every((p) => shut[tile(p)] === 1)) return false;
  if (s.curtain.some((i) => shut[i])) return false;
  const open = caveReach(world, true);
  if (![s.table, s.spruce].every((p) => canReach(grid, open, p, CAVE.reach))) return false;
  const inside = [s.shards.lantern, s.shards.table, s.shards.spruce, ...s.strawFloor];
  if (!inside.every((p) => open[tile(p)] === 1)) return false;
  const free = passableMask(grid, world.obstacles);
  if (!s.interior.every((i) => !free[i] || grid.has(i, TileFlag.Chasm) || open[i] === 1)) {
    return false;
  }
  // Fragile ice is a shortcut, never the only way somewhere.
  const iced = caveReach(world, true, true);
  return iced.every((v, i) => !v || open[i] === 1 || grid.has(i, TileFlag.Fragile));
}
