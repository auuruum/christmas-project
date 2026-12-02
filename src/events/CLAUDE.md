# src/events/ – event bus, ShakeDirector, shake event pool

Typed `mitt` bus (`bus.ts`), ordered cancellable `HookBus` (`hooks.ts`), the `ShakeDirector`
and general shake events (`general/`). Design: `docs/PLAN.md` §3.5 and §3.14.

## Contract

- The `Events` and `Hooks` type maps in `bus.ts` define every event name. Add new events there
  with a typed payload; never emit untyped strings.
- `ShakeDirector.request(source, strength)` → hook `shake:before` (cancel/scale) → cooldown
  (`shake.cooldown` stat) → `GlobeShaker.kick` + control lock → at peak pick one `ShakeEventDef`
  (filter `condition`, `minGlobe`, `cooldownShakes`; weighted pick with `rng.fork('shake')`) →
  `apply` → `shake:peak` → on settle run cleanups → `shake:settled`.
- `registerEvent` / `registerTrigger` return disposers; rules call them through `RuleContext`.
- `force(eventId)` exists for the debug panel and tests.

## Invariants

- Sim events are queued during a tick and flushed at its end, in emit order. Handlers never run
  in the middle of a system.
- At most one shake at a time; requests during a shake are dropped or merged, never queued
  forever.
- Event selection is deterministic for a given globe seed and shake history.
- Shake events never move terrain colliders. Grid changes go through the grid API and trigger
  re-validation of reachability.
- Every cleanup returned by `apply` runs on settle or on rule teardown, whichever comes first.

## Pitfalls

- Emitting an event from a handler of the same event → loops; the per-tick queue prevents
  re-entry, keep it that way.
- Weight functions returning 0 for everything: the pick must handle an empty pool (no event,
  the shake still happens).
- Listeners added outside `RuleContext` leak across globes; use `ctx.on` or keep the disposer.
