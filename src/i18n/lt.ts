export const lt = {
  'game.title': 'Supurtytos Kalėdos',
  'game.tagline': 'Grinčas užkeikė sniego gaublius. Įšok į vidų ir išgelbėk Kalėdas!',
  'menu.play': 'Žaisti',
  'menu.controls': 'WASD / rodyklės – judėti · Q / E – sukti kamerą',
  'menu.noWebgl': 'Tavo naršyklė nepalaiko WebGL, todėl žaidimo paleisti nepavyko.',
  'hud.curses': 'Grinčo prakeiksmai',
  'hud.noCurses': 'Kol kas jokių',
} as const;

export type StringKey = keyof typeof lt;
