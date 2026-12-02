import { BASE_STATS, type StatId } from './base';

export type { StatId };

export type ModPhase = 'add' | 'mul' | 'cap' | 'final';
export type ModOp = 'add' | 'mul' | 'min' | 'max' | 'set';

export interface StatContext {
  entity: number | null;
}

export interface StatModifier {
  id: string;
  stat: StatId;
  phase: ModPhase;
  op: ModOp;
  value: number | ((ctx: StatContext) => number);
  order?: number;
  source: string;
}

export interface StatStep {
  id: string;
  op: ModOp;
  value: number;
  after: number;
}

const PHASE_INDEX: Record<ModPhase, number> = { add: 0, mul: 1, cap: 2, final: 3 };

function compare(a: StatModifier, b: StatModifier): number {
  return (
    PHASE_INDEX[a.phase] - PHASE_INDEX[b.phase] ||
    (a.order ?? 0) - (b.order ?? 0) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

function applyOp(current: number, op: ModOp, v: number): number {
  switch (op) {
    case 'add':
      return current + v;
    case 'mul':
      return current * v;
    case 'min':
      return Math.min(current, v);
    case 'max':
      return Math.max(current, v);
    case 'set':
      return v;
  }
}

export class Stats {
  private readonly bases = new Map<StatId, number>();
  private readonly mods = new Map<StatId, StatModifier[]>();
  private readonly byId = new Map<string, StatModifier>();

  constructor() {
    for (const [id, v] of Object.entries(BASE_STATS)) this.bases.set(id as StatId, v);
  }

  base(stat: StatId): number {
    return this.bases.get(stat) ?? 0;
  }

  setBase(stat: StatId, v: number): void {
    this.bases.set(stat, v);
  }

  get(stat: StatId, entity: number | null = null): number {
    let v = this.base(stat);
    const list = this.mods.get(stat);
    if (!list) return v;
    const ctx: StatContext = { entity };
    for (const m of list)
      v = applyOp(v, m.op, typeof m.value === 'number' ? m.value : m.value(ctx));
    return v;
  }

  explain(stat: StatId, entity: number | null = null): { base: number; steps: StatStep[] } {
    const base = this.base(stat);
    const ctx: StatContext = { entity };
    let v = base;
    const steps: StatStep[] = [];
    for (const m of this.mods.get(stat) ?? []) {
      const value = typeof m.value === 'number' ? m.value : m.value(ctx);
      v = applyOp(v, m.op, value);
      steps.push({ id: m.id, op: m.op, value, after: v });
    }
    return { base, steps };
  }

  addModifier(m: StatModifier): () => void {
    if (this.byId.has(m.id)) throw new Error(`Duplicate stat modifier id: ${m.id}`);
    this.byId.set(m.id, m);
    const list = this.mods.get(m.stat) ?? [];
    list.push(m);
    list.sort(compare);
    this.mods.set(m.stat, list);
    return () => {
      if (this.byId.get(m.id) !== m) return;
      this.byId.delete(m.id);
      const cur = this.mods.get(m.stat);
      if (!cur) return;
      const i = cur.indexOf(m);
      if (i >= 0) cur.splice(i, 1);
      if (cur.length === 0) this.mods.delete(m.stat);
    };
  }

  modifierCount(): number {
    return this.byId.size;
  }
}
