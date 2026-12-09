import type { Rng } from '../core/rng';
import type { EventBus } from '../events/bus';
import type { Interactions } from '../sim/interact';
import { heightAt } from '../world/height';
import type { BridgeSites, GoalSites, LakeSites, WorldData } from '../world/types';
import {
  beaconsGoal,
  farLetterGoal,
  repairGoal,
  type BeaconsRuntime,
  type FarLetterRuntime,
  type RepairRuntime,
} from './bridgeKinds';
import {
  deliverGoal,
  lightGoal,
  sequenceGoal,
  type DeliverRuntime,
  type SequenceRuntime,
} from './kinds';
import {
  breakGoal,
  letterGoal,
  patternGoal,
  type BreakRuntime,
  type LetterRuntime,
  type PatternRuntime,
} from './lakeKinds';
import type { GoalContext, GoalDef, GoalRuntime, GoalStatus, ShardSpawn } from './types';

/** Seconds a shard flies before it can be picked up. */
export const SHARD_FLIGHT = 1.2;
/** The elf picks a landed shard up by walking within this distance. */
export const SHARD_PICKUP = 0.9;

export interface Shard extends ShardSpawn {
  goal: string;
  state: 'flying' | 'waiting' | 'collected';
  /** Tick from which it can be picked up. */
  readyAt: number;
}

export interface GoalEntry {
  def: GoalDef;
  status: GoalStatus;
  runtime: GoalRuntime;
}

interface GoalHost {
  readonly world: WorldData;
  readonly sites: GoalSites | null;
  readonly lakes: LakeSites | null;
  readonly bridges: BridgeSites | null;
  readonly rng: Rng;
  readonly events: EventBus;
  readonly interactions: Interactions;
  readonly player: { readonly x: number; readonly y: number; readonly z: number };
  tick(): number;
}

/**
 * The goals of one globe (PLAN §3.16), built from data (src/goals/globe1.ts). Each solved goal
 * releases a shard; picking all of them up completes the globe. No timers, no way to lose.
 */
export class GoalSystem {
  readonly entries: GoalEntry[] = [];
  readonly shards: Shard[] = [];
  cheer = 0;
  complete = false;

  constructor(
    private readonly host: GoalHost,
    defs: readonly GoalDef[],
  ) {
    for (const def of defs) {
      const entry = { def, status: 'locked' } as GoalEntry;
      entry.runtime = this.build(def, entry);
      this.entries.push(entry);
    }
    this.unlock();
  }

  get(id: string): GoalEntry | undefined {
    return this.entries.find((e) => e.def.id === id);
  }

  collected(): number {
    return this.shards.filter((s) => s.state === 'collected').length;
  }

  total(): number {
    return this.entries.length;
  }

  deliver(): DeliverRuntime | null {
    const e = this.entries.find((x) => x.def.kind === 'deliver');
    return e ? (e.runtime as DeliverRuntime) : null;
  }

  sequence(): SequenceRuntime | null {
    const e = this.entries.find((x) => x.def.kind === 'sequence');
    return e ? (e.runtime as SequenceRuntime) : null;
  }

  blocks(): BreakRuntime | null {
    return this.runtimeOf('break') as BreakRuntime | null;
  }

  pattern(): PatternRuntime | null {
    return this.runtimeOf('pattern') as PatternRuntime | null;
  }

  letter(): LetterRuntime | null {
    return this.runtimeOf('letter') as LetterRuntime | null;
  }

  repair(): RepairRuntime | null {
    return this.runtimeOf('repair') as RepairRuntime | null;
  }

  beacons(): BeaconsRuntime | null {
    return this.runtimeOf('beacons') as BeaconsRuntime | null;
  }

  farLetter(): FarLetterRuntime | null {
    return this.runtimeOf('farLetter') as FarLetterRuntime | null;
  }

  /** Whether the elf has something in his arms (a present, a plank): the carry pose. */
  carrying(): boolean {
    return this.deliver()?.carried() != null || this.repair()?.carried() != null;
  }

  private runtimeOf(kind: GoalDef['kind']): GoalRuntime | null {
    return this.entries.find((x) => x.def.kind === kind)?.runtime ?? null;
  }

  isActive(id: string): boolean {
    return this.get(id)?.status === 'active';
  }

  /** Shards land, and the elf picks up the ones in reach. */
  update(): void {
    for (const e of this.entries) if (e.status === 'active') e.runtime.update?.();
    const now = this.host.tick();
    const p = this.host.player;
    for (const s of this.shards) {
      if (s.state === 'flying' && now >= s.readyAt) s.state = 'waiting';
      if (s.state !== 'waiting') continue;
      if (Math.hypot(s.x - p.x, s.z - p.z) > SHARD_PICKUP) continue;
      // Like Simulation.nearbyAction: a shard a terrace above or below is out of reach.
      if (this.host.world.heights && Math.abs(heightAt(this.host.world, s.x, s.z) - p.y) >= 0.6) {
        continue;
      }
      s.state = 'collected';
      const entry = this.get(s.goal);
      if (entry) entry.status = 'done';
      const count = this.collected();
      this.host.events.emit('shard:collected', { goal: s.goal, count, total: this.total() });
      this.addCheer(SHARD_CHEER);
      this.unlock();
      if (count === this.total() && !this.complete) {
        this.complete = true;
        this.host.events.emit('globe:complete', {});
      }
    }
  }

  private addCheer(amount: number): void {
    this.cheer += amount;
    this.host.events.emit('cheer', { amount, total: this.cheer });
  }

  private unlock(): void {
    for (const e of this.entries) {
      if (e.status !== 'locked') continue;
      if (e.def.after.every((id) => this.get(id)?.status === 'done')) {
        e.status = 'active';
        this.host.events.emit('goal:unlocked', { goal: e.def.id });
      }
    }
  }

  private build(def: GoalDef, entry: GoalEntry): GoalRuntime {
    const host = this.host;
    const ctx: GoalContext = {
      def,
      world: host.world,
      sites: host.sites,
      lakes: host.lakes,
      bridges: host.bridges,
      rng: host.rng.fork(`goal:${def.id}`),
      events: host.events,
      player: host.player,
      isActive: () => entry.status === 'active',
      interact: (item) => {
        // Delegate instead of spreading: some items expose their position through getters.
        host.interactions.add({
          id: `${def.id}/${item.id}`,
          get x() {
            return item.x;
          },
          get z() {
            return item.z;
          },
          radius: item.radius,
          verb: item.verb,
          enabled: () => entry.status === 'active' && item.enabled(),
          act: () => {
            item.act();
          },
        });
      },
      progress: (n, total) => {
        host.events.emit('goal:progress', { goal: def.id, n, total });
      },
      cheer: (amount) => {
        this.addCheer(amount);
      },
      solve: (spawn) => {
        if (entry.status !== 'active') return;
        entry.status = 'solved';
        this.addCheer(def.cheer.solved);
        host.events.emit('goal:solved', { goal: def.id });
        this.shards.push({
          ...spawn,
          goal: def.id,
          state: 'flying',
          readyAt: host.tick() + Math.round(SHARD_FLIGHT * 60),
        });
        host.events.emit('shard:spawned', { goal: def.id, ...spawn });
      },
    };
    switch (def.kind) {
      case 'light':
        return lightGoal(ctx);
      case 'deliver':
        return deliverGoal(ctx, def);
      case 'sequence':
        return sequenceGoal(ctx);
      case 'break':
        return breakGoal(ctx);
      case 'pattern':
        return patternGoal(ctx);
      case 'letter':
        return letterGoal(ctx);
      case 'repair':
        return repairGoal(ctx);
      case 'beacons':
        return beaconsGoal(ctx);
      case 'farLetter':
        return farLetterGoal(ctx);
    }
  }
}

const SHARD_CHEER = 12;
