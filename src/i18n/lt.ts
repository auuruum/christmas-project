export const lt = {
  'game.title': 'Supurtytos Kalėdos',
  'game.tagline': 'Grinčas užkeikė sniego gaublius. Įšok į vidų ir išgelbėk Kalėdas!',
  'menu.play': 'Žaisti',
  'menu.controls': 'WASD / rodyklės – judėti · Q / E – sukti kamerą',
  'menu.noWebgl': 'Tavo naršyklė nepalaiko WebGL, todėl žaidimo paleisti nepavyko.',
  'menu.startFailed': 'Žaidimo paleisti nepavyko. Pabandyk perkrauti puslapį arba kitą sėklą.',
  'hud.curses': 'Grinčo prakeiksmai',
  'hud.noCurses': 'Kol kas jokių',
  'hud.drift': 'Klampu! ×0,5',
  'rules.trukdis01.name': 'Klampios pusnys',
  'rules.trukdis01.description': 'Ant kelių supustytos pusnys: jose elfas juda perpus lėčiau.',
  'rules.trukdis01.task':
    'Grinčas supustė sniegą ant kelių. Užduotis: sukurti zonas, kuriose veikėjas juda dvigubai lėčiau.',
} as const;

export type StringKey = keyof typeof lt;
