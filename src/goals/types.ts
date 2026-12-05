import type { Rng } from '../core/rng';
import type { PresentColor, EventBus } from '../events/bus';
import type { StringKey } from '../i18n';
import type { Interactable } from '../sim/interact';
import type { GoalSites, Point, WorldData } from '../world/types';

export type GoalKind = 'light' | 'deliver' | 'sequence';

interface GoalBase {
  id: string;
  kind: GoalKind;
  title: StringKey;
  /** One line of help under the title on the goal list. */
  hint: StringKey;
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

export type GoalDef = LightGoalDef | DeliverGoalDef | SequenceGoalDef;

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

export type GoalState = LightState | DeliverState | SequenceState;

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
  readonly sites: GoalSites;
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
}
