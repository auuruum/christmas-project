# Žodynėlis

Projekto sąvokos, kad kode, dokumentuose ir žaidime jos reikštų tą patį.

| Sąvoka              | Reikšmė                                                                                                                     | Kode                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| **Gaublys**         | Vienas iš keturių sniego gaublių ant palangės; viduje – vienas pasaulis (miškas, ežerai, tiltai, ola).                      | `GLOBES`, `globeIndex`          |
| **Užduotis**        | Darbas gaublio viduje, už kurį gaunama šukė (pvz. „Įšalusios dovanos“). Gaublyje jų trys. Žaidėjui rodoma HUD „Užduotys“.   | `GoalDef`, `GoalSystem`         |
| **Šukė**            | Kelrodės žvaigždės gabalas; viena už užduotį, trys gaublyje, dvylika iš viso.                                               | `Shard`                         |
| **Trukdis**         | Kasdienis organizatorių („Grinčo“) iššūkio punktas; žaidime – prakeiksmas, `Rule` modulis.                                  | `src/disruptions/NN-*`          |
| **Trukdžio sąlyga** | Pažodinis organizatorių trukdžio tekstas (`docs/TRUKDZIAI.md`). Ne tas pats, kas užduotis.                                  | –                               |
| **Prakeiksmas**     | Kaip trukdis rodomas žaidėjui: kortelė ir sąrašas „Grinčo prakeiksmai“.                                                     | `RuleDef` (`disruption`)        |
| **Purtymas**        | Grinčas papurto gaublį, kai džiaugsmo per daug; kiekvienas purtymas sukelia įvykį (pvz. luitai nuslysta).                   | `ShakeDirector`, `shake:*`      |
| **Ledas**           | Branduolio mechanika: slidžios plytelės, kuriose elfas įsibėgėja lėtai ir slysta. Ne trukdis.                               | `TileFlag.Slippery`, `ice.*`    |
| **Prisiminimas**    | Scena po kiekvieno įveikto gaublio, po gabalėlį atskleidžianti 50 metų paslaptį.                                            | `MemoryDef`                     |
| **Sėkla**           | Skaičius, iš kurio generuojamas gaublio pasaulis; ta pati sėkla – tas pats pasaulis.                                        | `seed`, `?seed=`                |
| **Trapus ledas**    | Branduolio mechanika: pastovėjus ledas įtrūksta, lūžta ir po kurio laiko vėl užšąla. Pereiti nesustojant saugu. Ne trukdis. | `TileFlag.Fragile`, `fragile.*` |
