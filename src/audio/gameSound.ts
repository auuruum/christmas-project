import { Howl } from 'howler';
import type { Simulation } from '../sim/simulation';

const THEME = 0.32;
/** Metres the elf walks between two footsteps. */
export const STEP_LENGTH = 0.75;

type Cue =
  | 'shard'
  | 'solved'
  | 'step'
  | 'shake'
  | 'bell-0'
  | 'bell-1'
  | 'bell-2'
  | 'clank'
  | 'lamp'
  | 'pickup'
  | 'deliver'
  | 'reject';

const GAINS: Record<Cue, number> = {
  shard: 0.7,
  solved: 0.6,
  step: 0.22,
  shake: 0.75,
  'bell-0': 0.55,
  'bell-1': 0.6,
  'bell-2': 0.65,
  clank: 0.5,
  lamp: 0.5,
  pickup: 0.5,
  deliver: 0.6,
  reject: 0.5,
};

/**
 * Sounds inside a globe (art/audio/globe1.py): the forest theme, footsteps and the goals' and
 * shakes' cues. The master volume and mute come from Howler (the menu's volume slider).
 */
export class GameSound {
  private readonly theme: Howl;
  private readonly cues = {} as Record<Cue, Howl>;
  private offs: (() => void)[] = [];
  private playing = false;
  private visible = true;
  private muted = false;
  private walked = 0;

  constructor(baseUrl: string) {
    const sound = (name: string, volume: number, loop = false): Howl =>
      new Howl({ src: [`${baseUrl}audio/${name}.mp3`], volume, loop, preload: true });
    this.theme = sound('forest-theme', THEME, true);
    for (const cue of Object.keys(GAINS) as Cue[]) this.cues[cue] = sound(cue, GAINS[cue]);
    this.theme.on('load', () => {
      this.syncTheme();
    });
  }

  /** Listens to a run's events; the previous run's listeners are dropped. */
  attach(sim: Simulation): void {
    for (const off of this.offs) off();
    const ev = sim.events;
    this.offs = [
      ev.on('lamp:lit', () => {
        this.play('lamp');
      }),
      ev.on('goal:solved', () => {
        this.play('solved');
      }),
      ev.on('shard:collected', () => {
        this.play('shard');
      }),
      ev.on('present:pickup', () => {
        this.play('pickup');
      }),
      ev.on('present:delivered', () => {
        this.play('deliver');
      }),
      ev.on('present:rejected', () => {
        this.play('reject');
      }),
      ev.on('bell:rung', (e) => {
        this.play(e.size === 0 ? 'bell-0' : e.size === 1 ? 'bell-1' : 'bell-2');
        if (!e.correct) this.play('clank');
      }),
      ev.on('shake:start', () => {
        this.play('shake');
        // The theme ducks under the Grinch's chord.
        if (this.theme.playing()) this.theme.fade(THEME, THEME * 0.3, 300);
      }),
      ev.on('shake:settled', () => {
        if (this.theme.playing()) this.theme.fade(this.theme.volume(), THEME, 900);
      }),
    ];
  }

  /** In the globe: the theme plays (while the page is visible). */
  setPlaying(on: boolean): void {
    this.playing = on;
    this.syncTheme();
  }

  /** 0 % switches the game sounds off entirely (nothing starts, not even silently). */
  setVolume(percent: number): void {
    this.muted = percent <= 0;
    this.syncTheme();
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.syncTheme();
    // Howler keeps playing cues already started; a hidden tab must go quiet at once.
    if (!on) for (const s of Object.values(this.cues)) s.stop();
  }

  /** Called every frame with the distance the elf moved; plays a footstep every stride. */
  walk(distance: number): void {
    if (distance <= 0 || distance > 1) return;
    this.walked += distance;
    if (this.walked < STEP_LENGTH) return;
    this.walked -= STEP_LENGTH;
    this.play('step', 0.9 + ((this.walked * 977) % 0.25));
  }

  private syncTheme(): void {
    const on = this.playing && this.visible && !this.muted;
    if (on && this.theme.state() === 'loaded' && !this.theme.playing()) {
      this.theme.volume(0);
      this.theme.play();
      this.theme.fade(0, THEME, 1200);
    } else if (!on && this.theme.playing()) {
      this.theme.stop();
    }
  }

  private play(cue: Cue, rate = 1): void {
    if (!this.playing || !this.visible || this.muted) return;
    const s = this.cues[cue];
    if (s.state() !== 'loaded') return;
    const id = s.play();
    s.rate(rate, id);
  }
}
