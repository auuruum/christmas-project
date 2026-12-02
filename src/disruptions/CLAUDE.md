# src/disruptions/ – Grinch disruptions (Grinčo trukdžiai)

One folder per daily disruption: `NN-slug/` (e.g. `01-klampios-pusnys/`), default export a
`RuleDef` with `kind: 'disruption'`, registered in `index.ts`. Rule API and context:
`docs/PLAN.md` §3.15. Log of every disruption: `docs/TRUKDZIAI.md`.

## Contract

- `id: 'trukdis-NN'`, `day: NN`, `released: 'YYYY-MM-DD'`; `name`/`description`/`task` are i18n
  keys `rules.trukdisNN.*` in `src/i18n/lt.ts` (task = the original Grinch post, verbatim).
- `setup(ctx)` registers everything through `ctx` (stat modifiers, zones, shake events/triggers,
  input transforms, hooks, `onTick`, view slots). Terrain/layout changes go in `worldGen` hooks
  (they run before reachability validation).
- Files inside the folder: `index.ts`, optional `logic.ts` (pure, testable), `view.ts`
  (presentation, only via `ctx.view`, which is undefined in headless tests), `*.test.ts`.

## Invariants

- Never edit another disruption's folder. Never add `if (isActive('trukdis-xx'))` to core code;
  add a generic hook instead (own commit, with tests).
- Teardown is complete: after `deactivate`, stats, zones, listeners, triggers and entities are
  back to baseline. Every rule has a teardown test.
- Works combined with every other rule (`src/rules/allRules.test.ts` covers this automatically)
  and with any seed. Must not create softlocks: never block spawn, goal targets or the only path
  to them.
- Deterministic: randomness only from `ctx.rng`, time only from `ctx.clock` / `ctx.scheduler`.
- The literal task from the post is satisfied exactly and asserted with exact numbers in a test.

## Pitfalls

- Using `ctx.view` without checking it exists → crashes headless tests.
- An ease/lerp that only approaches its target: land exactly on it (fixed tick count) so tests
  and the literal requirement hold.
- Stacking: decide explicitly whether overlapping effects stack (#1 uses `min`, no stacking).
- Missing curse-card strings or README/TRUKDZIAI rows means the disruption is not done.
