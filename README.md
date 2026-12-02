# Supurtytos Kalėdos

Izometrinis, procedūriškai generuojamas kalėdinis žaidimas, kuris vyksta **sniego gaublio
viduje**. Tu – mažas elfas, gyvenantis lentynoje su sniego gaubliais. Grinčas juos užkeikė:
užgeso žiburiai, išsibarstė dovanos. Įšok į kiekvieną gaublį, skleisk Kalėdų džiaugsmą ir
ištverk Grinčo pyktį – kai džiaugsmo pasidaro per daug, jis **supurto gaublį**, ir pasaulis
viduje pasikeičia. Kiekvienas kasdienis Grinčo trukdis žaidime virsta nauju prakeiksmu.

Žaidimas kuriamas lietuviškam kalėdiniam žaidimų kūrimo iššūkiui (2026-12-01 – 2027-01-04).

**Būsena:** kuriama.

## Paleidimas

Žaisti naršyklėje per GitHub Pages bus galima netrukus (nuoroda atsiras čia).

Savo kompiuteryje (reikia [Node.js](https://nodejs.org/) 24+ ir [pnpm](https://pnpm.io/) 12):

```sh
pnpm install
pnpm dev        # atidaryk adresą, kurį parodys Vite
```

Kitos komandos: `pnpm build` (versija `dist/` aplanke), `pnpm test` (testai), `pnpm check`
(visos patikros). Žaidimo adresui galima pridėti `?seed=123`, kad pasaulis būtų visada tas pats.

## Valdymas

| Klavišas    | Veiksmas     |
| ----------- | ------------ |
| WASD / ↑←↓→ | Judėti       |
| Q / E       | Sukti kamerą |

## Grinčo trukdžiai

Visas trukdžių žurnalas su interpretacijomis: [docs/TRUKDZIAI.md](docs/TRUKDZIAI.md).

| #   | Data       | Pavadinimas     | Kas žaidime                                                   | Būsena          |
| --- | ---------- | --------------- | ------------------------------------------------------------- | --------------- |
| 1   | 2026-12-02 | Klampios pusnys | Ant kelių supustytos pusnys, kuriose elfas juda perpus lėčiau | atlikta (plona) |

## Technologijos

Three.js, TypeScript, Vite, Rapier (fizika). Išsamiau – netrukus.
Projekto planas: [docs/PLAN.md](docs/PLAN.md).

## Licencija

Kodas – [MIT](LICENSE). Naudotų išteklių licencijos bus surašytos faile `ASSETS.md`.
