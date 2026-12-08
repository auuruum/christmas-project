import { DT } from '../core/loop';
import type { EventBus } from '../events/bus';
import type { Stats } from '../stats/stats';
import { TileFlag } from '../world/grid';
import type { WorldData } from '../world/types';
import type { ZoneQuery } from '../zones/zones';
import type { SimClock } from './clock';

/** Zone tag: the tiles under the zone are fragile ice (a rule can make any ice fragile). */
export const FRAGILE_TAG = 'fragile';
/** Zone tag: safe ground on fragile ice (it never cracks here, e.g. the Grinch's green prints). */
export const FRAGILE_SAFE_TAG = 'fragile-safe';

export type FragileStage = 'cracked' | 'broken';

export interface FragileTile {
  stage: FragileStage;
  /** Tick the stage began. */
  since: number;
  /** A shake collapsed the deck, independent of temporary fragile zones. */
  collapsed: boolean;
  /** Tick it ends: a crack breaks, a hole freezes over again. */
  until: number;
}

interface FragileHost {
  readonly world: WorldData;
  readonly zones: ZoneQuery;
  readonly stats: Stats;
  readonly events: EventBus;
  readonly clock: SimClock;
}

/**
 * Fragile ice (core, docs/PLAN.md §6 row 20): a tile with `TileFlag.Fragile`, or under a zone
 * tagged 'fragile' and not 'fragile-safe', cracks once the elf has stood on it for
 * `fragile.crackTime` s and breaks at `fragile.breakTime` s from that same entry, then
 * freezes over again after `fragile.regrowTime` s. Walking across without stopping is safe.
 */
export class FragileIce {
  /** Cracked and broken tiles by index, in the order they cracked. */
  readonly tiles = new Map<number, FragileTile>();
  private standTile = -1;
  private standTicks = 0;

  constructor(private readonly host: FragileHost) {}

  /** Whether the tile is fragile ice right now (flag or zones; the safe tag wins). */
  isFragile(idx: number): boolean {
    const { grid } = this.host.world;
    const p = grid.pos(idx);
    const c = grid.tileCenter(p.x, p.z);
    const zones = this.host.zones;
    const fragile = grid.has(idx, TileFlag.Fragile) || zones.any(c.x, c.z, FRAGILE_TAG);
    return fragile && !zones.any(c.x, c.z, FRAGILE_SAFE_TAG);
  }

  isBroken(idx: number): boolean {
    return this.stage(idx) === 'broken';
  }

  stage(idx: number): FragileStage | null {
    const tile = this.tiles.get(idx);
    return tile && (tile.collapsed || this.isFragile(idx)) ? tile.stage : null;
  }

  /**
   * Breaks these tiles now, as if they had cracked through (a shake collapses a bridge span).
   * They freeze over again after `fragile.regrowTime`.
   */
  collapse(tiles: readonly number[]): void {
    for (const i of tiles) this.breakTile(i, true);
  }

  leave(): void {
    this.standTile = -1;
    this.standTicks = 0;
  }

  /** One tick, after the elf moved; `playerTile` is under his centre (-1 while he falls). */
  update(playerTile: number): void {
    const now = this.host.clock.tick;
    for (const [i, t] of this.tiles) {
      if (!t.collapsed && !this.isFragile(i)) {
        this.tiles.delete(i);
        if (t.stage === 'broken') this.emit('fragile:regrow', i);
      } else if (now >= t.until) {
        if (t.stage === 'cracked') this.breakTile(i, false);
        else {
          this.tiles.delete(i);
          this.emit('fragile:regrow', i);
        }
      }
    }
    if (playerTile < 0 || this.tiles.has(playerTile) || !this.isFragile(playerTile)) {
      this.leave();
      return;
    }
    this.standTicks = playerTile === this.standTile ? this.standTicks + 1 : 1;
    this.standTile = playerTile;
    if (this.standTicks < this.ticks('fragile.crackTime')) return;
    const left = this.ticks('fragile.breakTime') - this.standTicks;
    this.leave();
    this.tiles.set(playerTile, {
      stage: 'cracked',
      since: now,
      until: now + Math.max(1, left),
      collapsed: false,
    });
    this.emit('fragile:crack', playerTile);
  }

  private breakTile(i: number, collapsed: boolean): void {
    const now = this.host.clock.tick;
    this.tiles.set(i, {
      stage: 'broken',
      since: now,
      until: now + this.ticks('fragile.regrowTime'),
      collapsed,
    });
    this.emit('fragile:break', i);
  }

  private ticks(stat: 'fragile.crackTime' | 'fragile.breakTime' | 'fragile.regrowTime'): number {
    return Math.max(1, Math.round(this.host.stats.get(stat) / DT));
  }

  private emit(key: 'fragile:crack' | 'fragile:break' | 'fragile:regrow', tile: number): void {
    const { grid } = this.host.world;
    const p = grid.pos(tile);
    const c = grid.tileCenter(p.x, p.z);
    this.host.events.emit(key, { tile, x: c.x, z: c.z });
  }
}
