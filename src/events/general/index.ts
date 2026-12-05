import { PLAYER_ID } from '../../sim/simulation';
import type { ShakeEventDef } from '../shake';

/** Seconds the elf lies in the snow after a tumble before he can walk again. */
export const TUMBLE_TIME = 1.2;

/** Presents still on the ground roll off to other reachable spots in the forest. */
const presentsTumble: ShakeEventDef = {
  id: 'presents-tumble',
  weight: (sim) => {
    const d = sim.goals?.deliver();
    if (!d || !sim.goals?.isActive('presents')) return 0;
    return d.state.presents.some((p) => p.state === 'ground') ? 3 : 0;
  },
  apply: (sim, rng) => {
    const d = sim.goals?.deliver();
    const spots = sim.world.sites?.presentSpots ?? [];
    if (!d || spots.length === 0) return;
    const taken = new Set<number>();
    d.state.presents.forEach((p, i) => {
      if (p.state !== 'ground') return;
      const free = spots
        .map((s, k) => ({ s, k }))
        .filter(({ s, k }) => !taken.has(k) && Math.hypot(s.x - p.x, s.z - p.z) > 1);
      if (free.length === 0) return;
      const { s, k } = rng.pick(free);
      taken.add(k);
      d.movePresent(i, s.x, s.z);
    });
  },
};

/** The elf loses grip: the carried present drops at his feet. */
const dropPresent: ShakeEventDef = {
  id: 'drop-present',
  weight: (sim) => (sim.goals?.deliver()?.carried() != null ? 4 : 0),
  apply: (sim) => {
    sim.goals?.deliver()?.dropCarried(sim.player.x, sim.player.z);
  },
};

/** Two bells trade posts and the tune starts over; the stone still tells the order. */
const bellsSwap: ShakeEventDef = {
  id: 'bells-swap',
  weight: (sim) => {
    const q = sim.goals?.sequence();
    return q && sim.goals?.isActive('bells') && !q.state.awake ? 3 : 0;
  },
  apply: (sim, rng) => {
    const q = sim.goals?.sequence();
    if (!q) return;
    const n = q.state.sizeAtPost.length;
    const a = rng.int(0, n - 1);
    const b = (a + rng.int(1, n - 1)) % n;
    q.swap(a, b);
  },
};

/** The elf is knocked off his feet: he slides along the tilt and lies stunned for a moment. */
const elfTumble: ShakeEventDef = {
  id: 'elf-tumble',
  weight: () => 1,
  apply: (sim, _rng, dir) => {
    const v = sim.stats.get('shake.tumbleSpeed', PLAYER_ID);
    sim.knockback(dir.x * v, dir.z * v);
    sim.stun(TUMBLE_TIME);
    sim.events.emit('player:tumble', { dirX: dir.x, dirZ: dir.z, time: TUMBLE_TIME });
  },
};

export const GENERAL_EVENTS: readonly ShakeEventDef[] = [
  presentsTumble,
  dropPresent,
  bellsSwap,
  elfTumble,
];
