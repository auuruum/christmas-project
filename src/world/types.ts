import type { TileGrid } from './grid';

export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

/** A snowy rock outcrop ("uola"); its footprint is also an obstacle. */
export interface Rock {
  x: number;
  z: number;
  r: number;
  /** Height of the overhang in metres. */
  h: number;
  rotY: number;
}

export interface Point {
  x: number;
  z: number;
}

export interface House extends Point {
  rotY: number;
  /** Kit model: 0 = log cabin, 1 = plaster, 2 = tall. */
  variant: number;
  /** Where the elf stands to knock: in front of the door. */
  door: Point;
}

export type FirVariant = 0 | 1 | 2;

export interface TreeSpawn extends Point {
  variant: FirVariant;
  scale: number;
  rotY: number;
}

export type PropKind = 'fence' | 'stump' | 'logs' | 'snowman' | 'sled' | 'hay' | 'boulder';

export interface PropSpawn extends Point {
  kind: PropKind;
  rotY: number;
  scale: number;
}

export interface Facing extends Point {
  rotY: number;
}

/** Hand-authored goal sites the generator places (src/world/templates.ts). */
export interface GoalSites {
  /** Street lamps around the plaza (tutorial goal). */
  lamps: Point[];
  /** Where the three presents lie at the start. */
  presents: Point[];
  /** Reachable spots a shake may tumble presents to. */
  presentSpots: Point[];
  /** Bell posts, small to large; the bell hangs in front of the post (+z local). */
  bells: Facing[];
  /** The stone with the bell order carved on it. */
  bellStone: Facing;
  /** The reindeer pen: centre, gate direction (rotY) and fence radius. */
  pen: Facing & { radius: number };
  reindeer: Facing;
  /** Frozen pond (cosmetic ice), if one fitted. */
  pond: (Point & { r: number }) | null;
}

export interface WorldData {
  seed: number;
  grid: TileGrid;
  /** Terrace level per tile index (0 = the walkable floor; higher levels are wooded plateaus). */
  levels: Uint8Array;
  spawn: Point;
  tree: Point;
  houses: House[];
  rocks: Rock[];
  obstacles: Obstacle[];
  /** Tiles that rules must never cover or block (spawn, doorsteps, goal sites). */
  protectedTiles: ReadonlySet<number>;
  trees: TreeSpawn[];
  props: PropSpawn[];
  /** Goal sites; null in the plain flat world used by older tests. */
  sites: GoalSites | null;
  /** True when every seed failed validation and the hand-made layout is used. */
  fallback: boolean;
}
