# src/stats/ – stat pipeline

Every tunable gameplay number a rule or blessing might change (speed, meter gain, shake
strength, gravity scale, visibility, ...) is a `StatId`, read through `stats.get()` each tick.
Design: `docs/PLAN.md` §3.10.

## Contract

- `base(stat)` / `setBase` hold defaults (in `base.ts`); `addModifier(m)` returns a disposer.
- Evaluation order: `base → add → mul → cap (min/max) → final`. Inside a phase, sort by
  `(order ?? 0, id)`. A modifier `value` may be a function of `StatContext` (entity, clock, zones).
- `explain(stat, entity)` returns every step; the debug panel shows it.

## Invariants

- Deterministic order: never depends on registration order or object iteration order.
- `final` is for effects that must hold exactly regardless of other modifiers (trukdis #1:
  inside a drift, speed is exactly 0.5 × the speed outside, even with blessings and caps).
- Modifier ids are unique (`<ruleId>:<name>`); a duplicate id throws in dev.
- Removing a modifier restores the previous value exactly (nothing cached).
- No game code hard-codes a number that has a stat.

## Pitfalls

- Two `final` multipliers multiply each other. If an effect must not stack with itself, combine
  its sources inside one modifier (`min` over sources), as #1 does with overlapping drifts.
- `set` in an early phase is overridden by later phases; use `final` + `set` for hard overrides.
- Function values run every tick per entity: keep them O(1) (zone lookups use the spatial index).
- A new `StatId` needs a base value and a debug-panel entry in the same commit.
