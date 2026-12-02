# CLAUDE.md

Isometric, procedurally generated Christmas game inside a **snow globe** (Three.js + TypeScript +
Rapier), built for a Lithuanian month-long game-dev challenge. The player is an elf restoring
cursed globes; the Grinch shakes the globe when cheer rises, and each shake fires an event.
Every daily "Grinčo trukdis" (disruption) is a `Rule` module shown in game as a curse card.
**The full design is in [`docs/PLAN.md`](docs/PLAN.md); read the relevant section before
touching a system.** Disruption log: [`docs/TRUKDZIAI.md`](docs/TRUKDZIAI.md).

## Challenge rules that affect code

- 21 disruptions, posted each morning Dec 2–22. Final deadline **2027-01-04 23:59 Europe/Vilnius**;
  later commits are not judged. Feature freeze Jan 2.
- **New changes must never break earlier disruptions or features.** Judges score stability and
  playing start to finish without softlocks.
- **One commit per disruption.** Commit history is judged; keep it clean and consistent.
- Judging uses only this repo and its README (Lithuanian).

## Commands

```sh
pnpm install          # deps (pnpm 12, Node >= 24)
pnpm dev              # Vite dev server
pnpm build            # production build to dist/ (base /christmas-project/)
pnpm preview          # serve dist/
pnpm typecheck        # tsc --noEmit
pnpm lint             # eslint + prettier --check
pnpm format           # prettier --write
pnpm test             # vitest run (unit, headless sim, Rapier in Node)
pnpm test:e2e         # playwright smoke + playthrough against vite preview
pnpm check            # lint + typecheck + test + build + test:e2e (run before every commit)
```

Debug in the browser: `?debug=1` (lil-gui panel, `window.__game`), `?seed=<n>`.

## Architecture rules

- **Simulation is headless and deterministic.** Code under `src/{core,sim,world,nav,entities,stats,
  zones,events,rules,disruptions,goals,physics,input}` must run in Node: no DOM, no renderer, no
  loaders. `three` math classes (`Vector3`, `Quaternion`, `MathUtils`) are fine.
- **Fixed timestep 1/60 s.** Gameplay logic runs in sim ticks; rendering interpolates.
- **Gameplay never reads wall-clock time** (`Date.now`, `performance.now`, `setTimeout` for
  game logic). Use `SimClock` and `Scheduler`. Only `src/core/loop.ts` reads the clock.
- **All randomness from the seeded RNG** (`src/core/rng.ts`), via a named `fork()`. Never
  `Math.random()`. Add a new fork key instead of reusing another system's stream.
- **Rapier is imported only inside `src/physics/`.** Everything else uses the `PhysicsWorld`
  interface. Terrain colliders never move; shakes tilt gravity and apply impulses.
  Zones, snow particles and pathfinding never use Rapier.
- **Disruptions only via the Rule API** in `src/disruptions/NN-slug/`. A disruption must not edit
  another disruption's folder or patch core code paths with `if (ruleActive)`. If a hook is
  missing, add a generic hook to the core (own commit, with tests).
- **Every tunable number a rule might change is a stat** (`src/stats/`). Rules change behaviour
  through stat modifiers, zones, hooks, shake events/triggers, input transforms, view slots.
- **Everything a rule registers goes through its `RuleContext`** so teardown is automatic. A rule
  toggled off in the debug panel must leave no trace.
- **Player-facing text only through i18n**: `t('key')` with keys in `src/i18n/lt.ts`. No literal
  UI strings in code.
- Presentation (`render`, `globe` views, `camera`, `ui`, `audio`, `room`) reads sim state and bus
  events; it never mutates sim state except through input actions or explicit APIs.
- Asset URLs via `import.meta.env.BASE_URL`. Every file in `public/` is listed in `ASSETS.md`.
- Pinned toolchain: TypeScript 6.0.x (typescript-eslint does not support TS 7 yet). Don't
  upgrade dependencies after Dec 20 unless fixing a bug.

Module-specific contracts: `src/disruptions/CLAUDE.md`, `src/events/CLAUDE.md`,
`src/physics/CLAUDE.md`, `src/world/CLAUDE.md`, `src/stats/CLAUDE.md`.

## Disruption workflow (short form; full version in docs/PLAN.md §5)

Time box: thin version within 3 h, whole day ≤ 5 h. Thinnest viable version first.

1. Copy the original LT task text into `docs/TRUKDZIAI.md`; write the interpretation and
   acceptance check (fits globe/shake concept, visible, counterable).
2. Map it to systems (PLAN §6). Missing hook → add it to the core first, own commit.
3. Implement `src/disruptions/NN-slug/index.ts` (default export `RuleDef`), register it in
   `src/disruptions/index.ts`.
4. Tests: literal requirement with exact numbers + teardown test; `allRules.test.ts` still green.
5. LT strings `rules.trukdisNN.{name,description,task}` + icon → curse card and catalog.
6. Update `docs/TRUKDZIAI.md` row and the README table.
7. `pnpm check`, then play a globe with the curse on (`?debug=1`) and try 3 older curses.
8. One commit, push, confirm CI green and the Pages build updated.

## Before every commit

- `pnpm check` passes with no new warnings. Never commit failing or untested work.
- Bug fix → add a regression test.
- Things tests can't cover (visuals, sound, feel, camera transition, performance): say so and
  list what to check by hand.
- No generated files (`dist/`, `node_modules/`, `test-results/`, `playwright-report/`, coverage).
- No secrets, tokens or personal data.

## Commits

- Conventional Commits. Subject ≤ 72 chars, body in English (what and why, how to see it in game).
- Disruptions: `feat(trukdis-NN): <LT name> – <what>`, e.g.
  `feat(trukdis-01): Klampios pusnys – snowdrift zones halve movement speed`.
  Deepening later: `feat(trukdis-NN): <LT name> – deepen <what>`.
- Other scopes: `feat(core|world|physics|globe|ui|audio|camera)`, `fix(...)`, `test`, `docs`,
  `ci`, `chore`, `perf`, `refactor`.
- One feature per commit. No `Co-Authored-By` lines.
- External PRs are squash-merged with a subject that follows this convention.

## Language

- Code, identifiers, comments, commit bodies, docs/PLAN.md, CLAUDE.md files: **English**.
- Everything the player sees, README.md and docs/TRUKDZIAI.md: **Lithuanian** (correct diacritics:
  ą č ę ė į š ų ū ž). Keep i18n structured so `en.ts` can be added later.
- Comments only when the code can't say it (non-obvious reason, workaround, library quirk).

## When unsure

Read `docs/PLAN.md`. If it doesn't answer the question, ask instead of inventing scope. Don't add
features, globes, mechanics or dependencies that the plan or the current disruption doesn't need.
