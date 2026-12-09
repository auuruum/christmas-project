/**
 * Finds z-fighting: two differently looking surfaces drawn in (almost) the same plane over a
 * shared area, where the depth buffer cannot tell which one is in front, so they flicker in
 * stripes as the camera moves. Used by the model tests (src/render/models.test.ts) and by the
 * scene check in the browser (`window.__game.zFighting()`, tests/e2e/z-fighting.spec.ts).
 *
 * Only faces that can be seen are reported: from the shared area a camera point (or, without
 * them, some ray leaving the scene) has to be reachable without hitting a solid face, so contacts
 * hidden inside a model (a cap pushed into a post, the bottom of a wall on its foundation) are
 * fine.
 */

export type Vec3 = [number, number, number];

export interface Face {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  /** What the face looks like (material, colour): faces that look alike cannot show a fight. */
  look: string;
  /** Where it comes from (mesh path), for the report. */
  source: string;
  /** Drawn from both sides. */
  doubleSided: boolean;
  /** Opaque and writes depth: hides what is behind it. Others only fight with solid faces. */
  solid: boolean;
}

/** Faces of one scene or model, all in one space. */
export class FaceSet {
  readonly faces: Face[] = [];

  add(
    a: Vec3,
    b: Vec3,
    c: Vec3,
    look: string,
    source: string,
    opts: { doubleSided: boolean; solid: boolean },
  ): void {
    this.faces.push({ a, b, c, look, source, ...opts });
  }
}

export interface ZFightOptions {
  /**
   * Surfaces closer than this fight (same units as the faces). A number, or a limit per point
   * (`at`) for a perspective camera whose depth steps grow with distance, never above `max`.
   */
  gap: number | { at: (p: Vec3) => number; max: number };
  /** Shared areas smaller than this are ignored. */
  minArea: number;
  /** The faces stand on an endless ground (a model on its own): rays going down stop there. */
  onGround?: boolean;
  /**
   * Where the camera can be. A shared area counts only if one of these points sees it; without
   * them, any ray leaving the scene does.
   */
  viewpoints?: readonly Vec3[];
}

export interface ZFight {
  /** Looks of the two faces, sorted. */
  looks: [string, string];
  sources: [string, string];
  /** A point of the shared area that can be seen, and the face normal there. */
  at: Vec3;
  normal: Vec3;
  /**
   * Largest distance between the two surfaces where they fight, and the area where they do,
   * summed over their faces.
   */
  gap: number;
  area: number;
}

interface Tri extends Face {
  id: number;
  n: Vec3;
  /** Plane offset: n · p for every point p of the face. */
  d: number;
  /** The same, measured from the scene's centre (`d` grows with the distance from the origin). */
  dc: number;
  min: Vec3;
  max: Vec3;
}

/** Faces within 1° of parallel are compared; steeper ones cross in a line too thin to flicker. */
const ANGLE = (1 * Math.PI) / 180;
const PARALLEL = Math.cos(ANGLE);
/** Normal grid for the candidate search: cells of 1/32 per component (~1.8°). */
const CELLS = 32;
const RAY_DIRS = fibonacciSphere(96);

export function findZFighting(set: FaceSet, opts: ZFightOptions): ZFight[] {
  const centre = sceneCentre(set.faces);
  const tris: Tri[] = [];
  for (const f of set.faces) {
    const t = prepare(f, tris.length, centre);
    if (t) tris.push(t);
  }
  const gapAt = typeof opts.gap === 'number' ? constant(opts.gap) : opts.gap.at;
  const maxGap = typeof opts.gap === 'number' ? opts.gap : opts.gap.max;
  // Two faces up to ANGLE apart, within maxGap somewhere, have plane offsets (from the centre)
  // at most this far apart.
  let radius = 0;
  for (const t of tris) {
    for (const p of [t.a, t.b, t.c]) radius = Math.max(radius, Math.hypot(...sub(p, centre)));
  }
  const window = maxGap + radius * ANGLE * 1.01;

  // Faces bucketed by normal direction, each bucket sorted by plane offset.
  const buckets = new Map<number, Tri[]>();
  for (const t of tris) {
    const k = cellKey(t.n, 0, 0, 0);
    const bucket = buckets.get(k);
    if (bucket) bucket.push(t);
    else buckets.set(k, [t]);
  }
  for (const bucket of buckets.values()) bucket.sort((x, y) => x.dc - y.dc);

  const bvh = new Bvh(tris.filter((t) => t.solid));
  const fights = new Map<string, ZFight>();

  for (const t of tris) {
    for (const facing of [1, -1]) {
      const n = scale(t.n, facing);
      const d = t.dc * facing;
      for (let ax = -1; ax <= 1; ax++) {
        for (let ay = -1; ay <= 1; ay++) {
          for (let az = -1; az <= 1; az++) {
            const bucket = buckets.get(cellKey(n, ax, ay, az));
            if (!bucket) continue;
            for (let k = lowerBound(bucket, d - window); k < bucket.length; k++) {
              const u = bucket[k];
              if (!u || u.dc > d + window) break;
              if (u.id <= t.id || u.look === t.look) continue;
              // Back to back, the faces only meet when one is drawn from behind too.
              if (facing < 0 && !t.doubleSided && !u.doubleSided) continue;
              if (!t.solid && !u.solid) continue;
              if (dot(t.n, u.n) * facing < PARALLEL) continue;
              const shared = overlap(t, u, gapAt);
              if (!shared || shared.area < opts.minArea) continue;
              const bothSides = facing < 0 || t.doubleSided || u.doubleSided;
              const seen = visiblePoint(bvh, shared, t, u, bothSides, opts);
              if (seen) record(fights, t, u, seen, shared.gap, shared.area);
            }
          }
        }
      }
    }
  }
  return [...fights.values()].sort((a, b) => b.area - a.area);
}

/** The middle of the faces' bounding box. */
function sceneCentre(faces: readonly Face[]): Vec3 {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const f of faces) {
    for (const p of [f.a, f.b, f.c]) {
      for (const k of [0, 1, 2] as const) {
        min[k] = Math.min(min[k], p[k]);
        max[k] = Math.max(max[k], p[k]);
      }
    }
  }
  return faces.length > 0 ? scale(add(min, max), 0.5) : [0, 0, 0];
}

function prepare(f: Face, id: number, centre: Vec3): Tri | null {
  const cross = crossV(sub(f.b, f.a), sub(f.c, f.a));
  const len = Math.hypot(...cross);
  if (len < 1e-14) return null;
  const n = scale(cross, 1 / len);
  const min: Vec3 = [
    Math.min(f.a[0], f.b[0], f.c[0]),
    Math.min(f.a[1], f.b[1], f.c[1]),
    Math.min(f.a[2], f.b[2], f.c[2]),
  ];
  const max: Vec3 = [
    Math.max(f.a[0], f.b[0], f.c[0]),
    Math.max(f.a[1], f.b[1], f.c[1]),
    Math.max(f.a[2], f.b[2], f.c[2]),
  ];
  return { ...f, id, n, d: dot(n, f.a), dc: dot(n, sub(f.a, centre)), min, max };
}

function cellKey(n: Vec3, ax: number, ay: number, az: number): number {
  const c = (v: number, o: number): number => Math.round(v * CELLS) + o + CELLS + 1;
  return c(n[0], ax) * 4900 + c(n[1], ay) * 70 + c(n[2], az);
}

function lowerBound(bucket: Tri[], value: number): number {
  let lo = 0;
  let hi = bucket.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((bucket[mid]?.dc ?? Infinity) < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function constant(v: number): () => number {
  return () => v;
}

function record(
  fights: Map<string, ZFight>,
  t: Tri,
  u: Tri,
  at: Vec3,
  gap: number,
  area: number,
): void {
  const [x, y] = t.look <= u.look ? [t, u] : [u, t];
  // One entry per plane, so separate places of the same two surfaces are reported apart.
  const plane = [...t.n, t.d].map((c) => Math.round(c * 100)).join(',');
  const key = `${x.look}\n${y.look}\n${x.source}\n${y.source}\n${plane}`;
  const f = fights.get(key);
  if (f) {
    f.area += area;
    f.gap = Math.max(f.gap, gap);
    return;
  }
  fights.set(key, {
    looks: [x.look, y.look],
    sources: [x.source, y.source],
    at,
    normal: t.n,
    gap,
    area,
  });
}

// --------------------------------------------------------------------------- shared area

type P2 = [number, number];

interface Shared {
  /** Where the faces cover each other and are closer than the gap there. */
  area: number;
  centroid: Vec3;
  /** Corners of that polygon, on the first face's plane. */
  corners: Vec3[];
  /** The gap limit there, and the largest distance between the faces inside it. */
  limit: number;
  gap: number;
}

/**
 * Where two (almost) parallel faces cover each other closer than the gap, in the plane of the
 * first one. Slightly tilted faces fight only in a band along the line where they cross.
 */
function overlap(t: Tri, u: Tri, gapAt: (p: Vec3) => number): Shared | null {
  const ex = normalize(sub(t.b, t.a));
  const ey = crossV(t.n, ex);
  const flat = (p: Vec3): P2 => {
    const r = sub(p, t.a);
    return [dot(r, ex), dot(r, ey)];
  };
  const lift = ([s, q]: P2): Vec3 => add(t.a, add(scale(ex, s), scale(ey, q)));
  let poly: P2[] = [flat(t.a), flat(t.b), flat(t.c)];
  const clipper: [P2, P2, P2] = [flat(u.a), flat(u.b), flat(u.c)];
  const turn = Math.sign(cross2(clipper[0], clipper[1], clipper[2]));
  if (turn === 0) return null;
  for (const [a, b] of edges(clipper)) poly = clip(poly, (p) => turn * cross2(a, b, p));
  const covered = measure(poly);
  if (!covered) return null;
  // Signed distance from the second face's plane, linear over the first face's plane.
  const s0 = dot(u.n, t.a) - u.d;
  const sx = dot(u.n, ex);
  const sy = dot(u.n, ey);
  const signed = ([x, y]: P2): number => s0 + sx * x + sy * y;
  const limit = gapAt(lift(covered.centroid));
  poly = clip(poly, (p) => limit - signed(p));
  poly = clip(poly, (p) => limit + signed(p));
  const band = measure(poly);
  if (!band) return null;
  return {
    area: band.area,
    centroid: lift(band.centroid),
    corners: poly.map(lift),
    limit,
    gap: Math.max(...poly.map((p) => Math.abs(signed(p)))),
  };
}

function measure(poly: P2[]): { area: number; centroid: P2 } | null {
  if (poly.length < 3) return null;
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  for (const [s, q] of edges(poly)) {
    const c = s[0] * q[1] - q[0] * s[1];
    area2 += c;
    cx += (s[0] + q[0]) * c;
    cy += (s[1] + q[1]) * c;
  }
  const area = Math.abs(area2) / 2;
  if (area < 1e-18) return null;
  return { area, centroid: [cx / (3 * area2), cy / (3 * area2)] };
}

/** Consecutive pairs of a closed polygon. */
function edges<T>(poly: readonly T[]): [T, T][] {
  const out: [T, T][] = [];
  poly.forEach((p, k) => {
    out.push([p, poly[(k + 1) % poly.length] ?? p]);
  });
  return out;
}

function cross2(a: P2, b: P2, c: P2): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** Sutherland–Hodgman: the part of `poly` where the linear function `side` is not negative. */
function clip(poly: P2[], side: (p: P2) => number): P2[] {
  const out: P2[] = [];
  for (const [s, q] of edges(poly)) {
    const ss = side(s);
    const sq = side(q);
    if (ss >= 0) out.push(s);
    if (ss >= 0 !== sq >= 0) {
      const k = ss / (ss - sq);
      out.push([s[0] + (q[0] - s[0]) * k, s[1] + (q[1] - s[1]) * k]);
    }
  }
  return out;
}

// --------------------------------------------------------------------------- visibility

/**
 * A point of the shared area from which a viewpoint (or the open sky) can be reached, or null.
 * Rays start just outside both planes; with `bothSides` the back of the area is tried too.
 */
function visiblePoint(
  bvh: Bvh,
  shared: Shared,
  t: Tri,
  u: Tri,
  bothSides: boolean,
  opts: ZFightOptions,
): Vec3 | null {
  const c = shared.centroid;
  const samples = [c, ...shared.corners.map((q) => add(c, scale(sub(q, c), 0.7)))];
  // Out of both surfaces: inside the band they are less than the limit apart.
  const lift = shared.limit + 1e-5;
  for (const side of bothSides ? [1, -1] : [1]) {
    const s = scale(t.n, side);
    for (const p of samples) {
      const o = add(p, scale(s, lift));
      if (opts.viewpoints) {
        for (const v of opts.viewpoints) {
          const toView = sub(v, o);
          if (dot(toView, s) <= 0) continue;
          if (!bvh.hits(o, toView, 1, t, u)) return p;
        }
        continue;
      }
      for (const d of RAY_DIRS) {
        if (dot(d, s) < 0.05 || (opts.onGround && d[1] < 0)) continue;
        if (!bvh.hits(o, d, Infinity, t, u)) return p;
      }
    }
  }
  return null;
}

function fibonacciSphere(count: number): Vec3[] {
  const out: Vec3[] = [];
  for (let k = 0; k < count; k++) {
    const y = 1 - ((k + 0.5) / count) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = k * 2.399963229728653;
    out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return out;
}

interface BvhNode {
  min: Vec3;
  max: Vec3;
  children: [BvhNode, BvhNode] | null;
  tris: Tri[];
}

/** A bounding volume tree over the solid faces, for "does this ray hit anything" queries. */
class Bvh {
  private readonly root: BvhNode | null;

  constructor(tris: Tri[]) {
    this.root = tris.length > 0 ? build(tris) : null;
  }

  /** Whether the segment o + dir * [0, tMax] hits a face other than `skipA` and `skipB`. */
  hits(o: Vec3, dir: Vec3, tMax: number, skipA: Tri, skipB: Tri): boolean {
    const stack: BvhNode[] = this.root ? [this.root] : [];
    const inv: Vec3 = [1 / dir[0], 1 / dir[1], 1 / dir[2]];
    for (let node = stack.pop(); node; node = stack.pop()) {
      if (!slab(node, o, inv, tMax)) continue;
      if (node.children) {
        stack.push(...node.children);
        continue;
      }
      for (const t of node.tris) {
        if (t !== skipA && t !== skipB && rayTriangle(t, o, dir, tMax)) return true;
      }
    }
    return false;
  }
}

function build(tris: Tri[]): BvhNode {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) {
    for (const k of [0, 1, 2] as const) {
      min[k] = Math.min(min[k], t.min[k]);
      max[k] = Math.max(max[k], t.max[k]);
    }
  }
  if (tris.length <= 8) return { min, max, children: null, tris };
  const size = sub(max, min);
  const axis = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2;
  const centre = (t: Tri): number => t.a[axis] + t.b[axis] + t.c[axis];
  const sorted = [...tris].sort((x, y) => centre(x) - centre(y));
  const half = sorted.length >> 1;
  return {
    min,
    max,
    children: [build(sorted.slice(0, half)), build(sorted.slice(half))],
    tris: [],
  };
}

function slab(node: BvhNode, o: Vec3, inv: Vec3, tMax: number): boolean {
  let t0 = 0;
  let t1 = tMax;
  for (const k of [0, 1, 2] as const) {
    const a = (node.min[k] - o[k]) * inv[k];
    const b = (node.max[k] - o[k]) * inv[k];
    if (Number.isNaN(a) || Number.isNaN(b)) {
      // Parallel to this slab and on its plane: inside it or not at all.
      if (o[k] < node.min[k] || o[k] > node.max[k]) return false;
      continue;
    }
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
}

/** Möller–Trumbore, both sides. */
function rayTriangle(t: Tri, o: Vec3, dir: Vec3, tMax: number): boolean {
  const e1 = sub(t.b, t.a);
  const e2 = sub(t.c, t.a);
  const p = crossV(dir, e2);
  const det = dot(e1, p);
  if (Math.abs(det) < 1e-18) return false;
  const inv = 1 / det;
  const s = sub(o, t.a);
  const u = dot(s, p) * inv;
  if (u < 0 || u > 1) return false;
  const q = crossV(s, e1);
  const v = dot(dir, q) * inv;
  if (v < 0 || u + v > 1) return false;
  const hit = dot(e2, q) * inv;
  return hit > 1e-9 && hit < tMax;
}

// --------------------------------------------------------------------------- vectors

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scale(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function crossV(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(a: Vec3): Vec3 {
  return scale(a, 1 / Math.hypot(...a));
}
