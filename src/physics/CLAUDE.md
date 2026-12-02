# src/physics/ – vienintelė vieta, importuojanti Rapier

Apgaubia `@dimforge/rapier3d-compat` (0.21.x) sąsaja `PhysicsWorld`. Projektas: `docs/PLAN.md`
§3.12. (Aplankas dar tuščias – planas 12-05; ESLint jau draudžia Rapier importą kitur.)

## Sutartis

- `initPhysics()` apgaubia `await RAPIER.init()`; kviečiama vieną kartą per `Loading`.
- `createPhysicsWorld()` → `PhysicsWorld` su nepermatomais `PhysicsHandle` / `CharacterHandle`.
  Joks Rapier tipas neišeina iš šio aplanko.
- `step()` atlieka lygiai vieną fiksuotą 1/60 s žingsnį, kviečiamas tik iš simuliacijos žingsnio.
- Veikėjas: kinematinis veikėjo valdiklis (`createCharacterController`,
  `computeColliderMovement` → `computedMovement`, `computedGrounded`); autostep aukštis mažesnis už
  terasos žingsnį (0,5 m), todėl terasoms reikia rampų.
- Jutikliai praneša per `drainSensorEvents()` kartą per žingsnį.

## Invariantai

- Reljefo ir kupolo žiedo kolaideriai statiški ir niekada nejuda. Purtymas = pasukta / sustiprinta
  gravitacija + impulsai laisviems kūnams + `wakeAll()`; sukasi vaizdas, ne fizikos erdvė.
- Zonos, sniego dalelės ir kelio paieška Rapier nenaudoja.
- Deterministiška su tais pačiais įvesties duomenimis: ta pati kūrimo tvarka, fiksuotas žingsnis,
  joks realaus laiko skaitymas.
- Niekas neiškrenta iš kupolo: žiedo kolaideriai + ribų patikra kiekvieną žingsnį.
- `dispose()` atlaisvina visus WASM objektus (`world.free()`), kviečiama išjungiant gaublį.

## Spąstai

- `ColliderDesc.heightfield` aukščius tikisi **stulpelių tvarka**.
- Rapier objektai gyvena WASM: laikyk rankenas, atlaisvink pašalintus kūnus / kolaiderius, nelietk
  kūno po `removeRigidBody`.
- Compat versija įterpia WASM (~1,65 MB gzip): importuok dinamiškai, kad būtų atskiras gabalas,
  įkeliamas už įkėlimo ekrano.
- Maži greiti daiktai gali „pratekėti“: įjunk CCD ir ribok purtymo impulsus.
- Veikėjo dydžio pakeitimas reikalauja naujo kolaiderio, ne esamo keitimo.
