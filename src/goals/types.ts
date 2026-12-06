import type { Rng } from '../core/rng';
import type { PresentColor, EventBus } from '../events/bus';
import type { StringKey } from '../i18n';
import type { Interactable } from '../sim/interact';
import type { GoalSites, LakeSites, Point, WorldData } from '../world/types';

export type GoalKind = 'light' | 'deliver' | 'sequence' | 'break' | 'pattern' | 'letter';

interface GoalBase {
  id: string;
  kind: GoalKind;
  title: StringKey;
  /** One line of help under the title on the goal list. */
  hint: StringKey;
  compactHint?: StringKey;
  /** Goals whose shard must be collected first; none = active from the start (tutorial). */
  after: readonly string[];
  /** Cheer for the Grinch meter: per step and when solved. */
  cheer: { step: number; solved: number };
}

/** Light every target with the elf's lantern (the tutorial). */
export interface LightGoalDef extends GoalBase {
  kind: 'light';
}

/** Carry each present to the house whose wreath bow has its colour. */
export interface DeliverGoalDef extends GoalBase {
  kind: 'deliver';
  colors: readonly PresentColor[];
}

/** Ring the bells in the order carved on the stone; a wrong bell starts over. */
export interface SequenceGoalDef extends GoalBase {
  kind: 'sequence';
}

/** Break every ice block by sliding into it fast enough (lakes, the tutorial of the ice). */
export interface BreakGoalDef extends GoalBase {
  kind: 'break';
}

/** Skate the Guiding Star: touch its points in drawing order, the pattern closes on the first. */
export interface PatternGoalDef extends GoalBase {
  kind: 'pattern';
}

/** Catch the letter the wind blows over the ice by running into it. */
export interface LetterGoalDef extends GoalBase {
  kind: 'letter';
}

export type GoalDef =
  LightGoalDef | DeliverGoalDef | SequenceGoalDef | BreakGoalDef | PatternGoalDef | LetterGoalDef;

export type GoalStatus = 'locked' | 'active' | 'solved' | 'done';

export interface LightState {
  kind: 'light';
  lit: boolean[];
}

export interface PresentState {
  color: PresentColor;
  x: number;
  z: number;
  state: 'ground' | 'carried' | 'delivered';
  house: number | null;
}

export interface DeliverState {
  kind: 'deliver';
  presents: PresentState[];
  /** Wreath bow colour of each house, by house index. */
  houseColors: PresentColor[];
}

export interface SequenceState {
  kind: 'sequence';
  /** Bell sizes (0 small … 2 large) in the order to ring them, as carved on the stone. */
  order: number[];
  /** Bell size hanging on each post. */
  sizeAtPost: number[];
  /** Bells rung right so far. */
  step: number;
  awake: boolean;
}

export interface BlockState {
  x: number;
  z: number;
  color: PresentColor;
  /** Weak hits so far (0..2), for the cracks. */
  cracks: number;
  broken: boolean;
}

export interface BreakState {
  kind: 'break';
  blocks: BlockState[];
}

export interface PatternState {
  kind: 'pattern';
  centre: Point;
  points: Point[];
  /** Point indices in drawing order; the last is the first again (the pattern closes). */
  order: number[];
  /** Points of `order` touched so far; lines drawn = touched - 1. */
  touched: number;
}

export interface LetterState {
  kind: 'letter';
  x: number;
  z: number;
  /** Where the wind is carrying it, null when it lies still. */
  flight: {
    fromX: number;
    fromZ: number;
    toX: number;
    toZ: number;
    t: number;
    time: number;
  } | null;
  caught: boolean;
}

export type GoalState =
  LightState | DeliverState | SequenceState | BreakState | PatternState | LetterState;

export interface ShardSpawn extends Point {
  /** Where it flies from (star, chimney, reindeer), for the view. */
  fromX: number;
  fromY: number;
  fromZ: number;
}

/** What a goal kind sees; interactables registered here are only usable while it is active. */
export interface GoalContext {
  readonly def: GoalDef;
  readonly world: WorldData;
  /** Forest goal sites (null in the lakes). */
  readonly sites: GoalSites | null;
  /** Lakes goal sites (null in the forest). */
  readonly lakes: LakeSites | null;
  readonly rng: Rng;
  readonly events: EventBus;
  readonly player: { readonly x: number; readonly z: number };
  isActive(): boolean;
  interact(item: Interactable): void;
  progress(n: number, total: number): void;
  cheer(amount: number): void;
  solve(shard: ShardSpawn): void;
}

export interface GoalRuntime {
  readonly state: GoalState;
  progress(): { n: number; total: number };
  /** Runs every tick after the elf moved (goals that react to where he is). */
  update?(): void;
}
