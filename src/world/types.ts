import type { PresentColor } from '../events/bus';
import type { TileGrid } from './grid';
import type { HeightMap } from './height';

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

export type PropKind =
  'fence' | 'stump' | 'logs' | 'snowman' | 'sled' | 'hay' | 'boulder' | 'reeds' | 'boat';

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

/** A frozen lake of the second globe; its tiles are slippery ice. */
export interface Lake extends Point {
  /** Mean radius, metres (the shore wobbles around it). */
  r: number;
  /** Tile indices of its ice. */
  tiles: number[];
}

/** An ice block with a present frozen inside; a hard enough hit breaks it. */
export interface IceBlock extends Point {
  r: number;
  color: PresentColor;
  /** Index of its lake in `LakeSites.lakes`. */
  lake: number;
}

/** Goal sites of the lakes globe (docs/ISTORIJA.md, Užšalę ežerai). */
export interface LakeSites {
  /** The big lake first, then the two small ones. */
  lakes: Lake[];
  /** Three ice blocks, in the small lakes; each is also in `WorldData.obstacles`. */
  blocks: IceBlock[];
  /** Where a shake may slide a block to: deep enough in its lake, with a run-up. */
  blockSpots: (Point & { lake: number })[];
  /** The Guiding Star pattern on the big lake: its centre, radius and five points. */
  star: Point & { r: number; points: Point[] };
  /** Ice tiles of the big lake the wind may blow the letter to (clear of the shore). */
  letterTiles: number[];
  letter: Point;
  /** The lean-to on the shore where the elf starts, and its campfire. */
  shelter: Facing;
  fire: Point;
}

export type WorldTheme = 'forest' | 'lakes';

export interface WorldData {
  seed: number;
  /** Which globe's generator made it. */
  theme: WorldTheme;
  grid: TileGrid;
  /** Terrace level per tile index (0 = the walkable floor; higher levels are wooded plateaus). */
  levels: Uint8Array;
  spawn: Point;
  /** The big Christmas tree on the plaza (forest only). */
  tree: Point | null;
  houses: House[];
  rocks: Rock[];
  obstacles: Obstacle[];
  /** Tiles that rules must never cover or block (spawn, doorsteps, goal sites). */
  protectedTiles: ReadonlySet<number>;
  trees: TreeSpawn[];
  props: PropSpawn[];
  /** Goal sites; null in the plain flat world used by older tests. */
  sites: GoalSites | null;
  /** Goal sites of the lakes globe; null elsewhere. */
  lakes: LakeSites | null;
  /** Walkable terraces, ramps and the abyss (globe 3); null = the flat floor of the older globes. */
  heights: HeightMap | null;
  /** True when every seed failed validation and the hand-made layout is used. */
  fallback: boolean;
}
