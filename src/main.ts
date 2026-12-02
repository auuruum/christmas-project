import './style.css';
import { FixedLoop } from './core/loop';
import { randomSeed } from './core/rng';
import { debugEnabled, installTestApi } from './debug/testApi';
import { DISRUPTIONS } from './disruptions';
import { t } from './i18n';
import { KeyboardInput } from './input/keyboard';
import { screenToWorld } from './input/iso';
import { GameView } from './render/gameView';
import type { RuleDef } from './rules/rule';
import { Simulation } from './sim/simulation';
import { Hud } from './ui/hud';
import { showFatal, showStartScreen } from './ui/startScreen';

type AppState = 'Menu' | 'Playing';

function readSeed(params: URLSearchParams): number {
  const raw = params.get('seed');
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) ? n >>> 0 : randomSeed();
}

function boot(app: HTMLElement): void {
  const params = new URLSearchParams(location.search);
  const hud = new Hud(app);
  let view: GameView;
  try {
    view = new GameView(app, hud);
  } catch {
    showFatal(app, t('menu.noWebgl'));
    return;
  }

  let sim: Simulation;
  try {
    sim = new Simulation({ seed: readSeed(params), rules: DISRUPTIONS, view });
    view.attach(sim);
  } catch (err) {
    console.error(err);
    showFatal(app, t('menu.startFailed'));
    return;
  }
  hud.setCurses(
    sim.rules
      .activeIds()
      .map((id) => sim.rules.all().find((d) => d.id === id))
      .filter((d): d is RuleDef => d?.kind === 'disruption'),
  );

  let state: AppState = 'Menu';
  const keyboard = new KeyboardInput(window);
  const loop = new FixedLoop(
    () => {
      if (state !== 'Playing') return;
      for (const a of keyboard.drain()) view.rotate(a === 'rotateLeft' ? -1 : 1);
      const axes = keyboard.axes();
      const dir = screenToWorld(axes.x, axes.y, view.azimuth);
      sim.tick({ moveX: dir.x, moveZ: dir.z });
    },
    (alpha, frameDt) => {
      view.render(alpha, frameDt);
    },
  );
  loop.start();

  showStartScreen(app, () => {
    keyboard.drain();
    state = 'Playing';
  });

  if (debugEnabled(params)) {
    installTestApi({
      get state() {
        return state;
      },
      sim,
      teleport: (x, z) => {
        sim.teleport(x, z);
      },
    });
  }
}

const app = document.getElementById('app');
if (app) boot(app);
