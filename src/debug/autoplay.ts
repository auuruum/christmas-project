import type { Simulation } from '../sim/simulation';

/**
 * Plays the goals through the simulation API, for unit tests, the e2e playthrough and testers
 * (`?debug=1`). Moves by teleport, so it checks the rules of the goals, not the paths.
 */
export function useAt(sim: Simulation, id: string): boolean {
  waitForShake(sim);
  const it = sim.interactions.get(id);
  if (!it?.enabled()) return false;
  sim.teleport(it.x, it.z);
  sim.tick({ moveX: 0, moveZ: 0, pressed: new Set(['interact']) });
  return true;
}

/** Lets a running shake finish: the controls are locked and the elf tumbles meanwhile. */
export function waitForShake(sim: Simulation): void {
  for (let i = 0; i < 900 && sim.shake.phase !== 'idle'; i++) sim.tick({ moveX: 0, moveZ: 0 });
}

/** Walks the elf onto every landed shard (they need a moment to land). */
export function collectShards(sim: Simulation): void {
  const goals = sim.goals;
  if (!goals) return;
  for (let i = 0; i < 200 && goals.shards.some((s) => s.state !== 'collected'); i++) {
    const s = goals.shards.find((x) => x.state === 'waiting');
    if (s) sim.teleport(s.x, s.z);
    sim.tick({ moveX: 0, moveZ: 0 });
  }
}

/** Solves one goal by id the right way, then picks up its shard. */
export function solveGoal(sim: Simulation, goalId: string): void {
  const goals = sim.goals;
  const entry = goals?.get(goalId);
  if (!goals || entry?.status !== 'active') return;
  const st = entry.runtime.state;
  if (st.kind === 'light') {
    st.lit.forEach((_, i) => useAt(sim, `${goalId}/lamp:${i}`));
  } else if (st.kind === 'deliver') {
    st.presents.forEach((p, i) => {
      if (p.state === 'delivered') return;
      if (p.state === 'ground') useAt(sim, `${goalId}/present:${i}`);
      const house = st.houseColors.indexOf(p.color);
      useAt(sim, `${goalId}/house:${house}`);
    });
  } else {
    useAt(sim, `${goalId}/stone`);
    for (let k = st.step; k < st.order.length; k++) {
      const post = st.sizeAtPost.indexOf(st.order[k] ?? -1);
      useAt(sim, `${goalId}/bell:${post}`);
    }
  }
  collectShards(sim);
}

/** Every goal in unlock order: the globe ends complete. */
export function solveAll(sim: Simulation): void {
  const goals = sim.goals;
  if (!goals) return;
  for (let round = 0; round < goals.entries.length && !goals.complete; round++) {
    for (const e of goals.entries) solveGoal(sim, e.def.id);
  }
}
