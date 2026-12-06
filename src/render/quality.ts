/** WebGL renderer names of CPU rasterisers (no GPU: VMs, CI, blocked drivers). */
const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i;

export function isSoftwareRenderer(rendererName: string): boolean {
  return SOFTWARE_GL.test(rendererName);
}

/**
 * Pixel ratio for the canvas. Software rasterisers are fill-rate bound, so they render at half
 * resolution whatever the profile says.
 */
export function pixelRatioFor(devicePixelRatio: number, software: boolean, max = 1.5): number {
  return software ? 0.5 : Math.min(devicePixelRatio, max);
}

export function rendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = info
    ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
    : gl.getParameter(gl.RENDERER);
  return typeof name === 'string' ? name : '';
}

/** Graphics profiles (docs/ISTORIJA.md K11, K13; PLAN §9). */
export type QualityLevel = 'low' | 'medium' | 'high';
export const QUALITY_LEVELS: readonly QualityLevel[] = ['low', 'medium', 'high'];

export interface QualityProfile {
  level: QualityLevel;
  maxPixelRatio: number;
  /** Post-processing composer (tone mapping, vignette); off = plain renderer with ACES. */
  postFx: boolean;
  smaa: boolean;
  bloom: boolean;
  vignette: boolean;
  shadows: boolean;
  shadowMapSize: number;
  /** Snow flakes inside the in-game globe. */
  snow: number;
}

export const QUALITY: Record<QualityLevel, QualityProfile> = {
  low: {
    level: 'low',
    maxPixelRatio: 1,
    postFx: false,
    smaa: false,
    bloom: false,
    vignette: false,
    shadows: false,
    shadowMapSize: 1024,
    snow: 1500,
  },
  medium: {
    level: 'medium',
    maxPixelRatio: 1.5,
    postFx: true,
    smaa: true,
    bloom: true,
    vignette: true,
    shadows: true,
    shadowMapSize: 1024,
    snow: 4000,
  },
  high: {
    level: 'high',
    maxPixelRatio: 2,
    postFx: true,
    smaa: true,
    bloom: true,
    vignette: true,
    shadows: true,
    shadowMapSize: 2048,
    snow: 8000,
  },
};

export function isQualityLevel(v: unknown): v is QualityLevel {
  return v === 'low' || v === 'medium' || v === 'high';
}

/**
 * First-run guess before the FPS probe: CPU rendering gets Low, everything else starts at Medium
 * (the target laptop, PLAN §9) and the probe in the menu steps down if needed.
 */
export function initialQuality(software: boolean): QualityLevel {
  return software ? 'low' : 'medium';
}

/** Average FPS from the probe -> the level to keep. Only ever steps down from `current`. */
export function qualityAfterProbe(current: QualityLevel, fps: number): QualityLevel {
  if (fps >= 50) return current;
  if (fps >= 32) return current === 'high' ? 'medium' : current;
  return 'low';
}

/** Collects frame times for a short window and reports the average FPS once. */
export class FpsProbe {
  private elapsed = 0;
  private frames = 0;
  private done = false;

  constructor(
    private readonly seconds: number,
    private readonly onResult: (fps: number) => void,
    /** Frames ignored at the start (shader compile, model upload). */
    private warmup = 30,
  ) {}

  frame(dt: number): void {
    if (this.done) return;
    if (this.warmup > 0) {
      this.warmup--;
      return;
    }
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed >= this.seconds) {
      this.done = true;
      this.onResult(this.frames / this.elapsed);
    }
  }
}

/** Frame time the globe should stay under (45 fps) and the one that allows a step back up. */
const SLOW_FRAME = 1 / 45;
const FAST_FRAME = 1 / 55;
const AVERAGE_SECONDS = 0.16;
/** Seconds of slow (fast) frames before a step down (up): rare steps, a resize costs a frame. */
const SLOW_SECONDS = 2;
const FAST_SECONDS = 5;
/** Each step up that had to be undone doubles the wait before the next one, up to this. */
const MAX_FAST_SECONDS = 60;
const STEP = 0.85;
const MIN_SCALE = 0.6;
/** Ignore isolated hitches, but use real timings when multiple long frames arrive in a row. */
const HITCH = 0.25;
const MIN_LONG_FRAMES = 3;
const HITCH_WARMUP_FRAMES = 6;
/** A failed reduction may reflect a frame-rate cap or CPU load. Retry less often if it persists. */
const RETRY_SECONDS = 30;
const MAX_RETRY_SECONDS = 300;
/** A reduction must deliver at least this share of the expected gain from drawing fewer pixels. */
const MIN_GAIN = 0.5;

function resolutionScale(level: number): number {
  return Math.max(MIN_SCALE, STEP ** level);
}

/**
 * Dynamic resolution while playing: the quality probe only measures the lighter menu, so a globe
 * that runs slow lowers its pixel ratio a step at a time instead of stuttering.
 */
export class ResolutionGovernor {
  /** Steps below full resolution; the scale is STEP ** level, never under MIN_SCALE. */
  private level = 0;
  private avg = 1 / 60;
  private slowFor = 0;
  private fastFor = 0;
  private upAfter = FAST_SECONDS;
  private lastStepUp = false;
  private trial: { target: number; elapsed: number; total: number; samples: number } | null = null;
  private retryAfter = 0;
  private retryDelay = RETRY_SECONDS;
  private longFrames = 0;
  private warmup = HITCH_WARMUP_FRAMES;

  get scale(): number {
    return resolutionScale(this.level);
  }

  reset(): void {
    this.level = 0;
    this.avg = 1 / 60;
    this.slowFor = 0;
    this.fastFor = 0;
    this.upAfter = FAST_SECONDS;
    this.lastStepUp = false;
    this.trial = null;
    this.retryAfter = 0;
    this.retryDelay = RETRY_SECONDS;
    this.longFrames = 0;
    this.warmup = HITCH_WARMUP_FRAMES;
  }

  /** Feeds an unclamped frame time; returns the new scale when it changed, else null. */
  frame(dt: number): number | null {
    if (dt <= 0 || !Number.isFinite(dt)) return null;
    const warmingUp = this.warmup > 0;
    if (warmingUp) this.warmup--;
    if (dt < HITCH || warmingUp) this.longFrames = 0;
    if (dt >= HITCH && (warmingUp || ++this.longFrames < MIN_LONG_FRAMES)) return null;

    // Use the real sample for the average, but require several frames for any decision.
    const elapsed = Math.min(dt, HITCH);
    this.avg += (dt - this.avg) * (1 - Math.exp(-elapsed / AVERAGE_SECONDS));
    this.slowFor = this.avg > SLOW_FRAME ? this.slowFor + elapsed : 0;
    this.fastFor = this.avg < FAST_FRAME ? this.fastFor + elapsed : 0;
    this.retryAfter = Math.max(0, this.retryAfter - elapsed);

    const trial = this.trial;
    if (trial) {
      trial.elapsed += elapsed;
      trial.total += dt;
      trial.samples++;
      if (trial.elapsed < SLOW_SECONDS) return null;
      this.trial = null;
      if (trial.total / trial.samples > trial.target) {
        this.retryAfter = this.retryDelay;
        this.retryDelay = Math.min(this.retryDelay * 2, MAX_RETRY_SECONDS);
        // Keep reductions that already helped rather than dropping back to the original slow rate.
        return this.setLevel(this.level - 1);
      }
      this.retryDelay = RETRY_SECONDS;
    }

    if (this.slowFor >= SLOW_SECONDS && this.retryAfter === 0 && this.scale > MIN_SCALE) {
      if (this.lastStepUp) this.upAfter = Math.min(this.upAfter * 2, MAX_FAST_SECONDS);
      this.lastStepUp = false;
      const next = this.level + 1;
      const pixels = (resolutionScale(next) / this.scale) ** 2;
      this.trial = {
        target: this.avg * (1 - (1 - pixels) * MIN_GAIN),
        elapsed: 0,
        total: 0,
        samples: 0,
      };
      return this.setLevel(next);
    }
    if (this.fastFor >= this.upAfter && this.level > 0) {
      this.lastStepUp = true;
      return this.setLevel(this.level - 1);
    }
    return null;
  }

  private setLevel(level: number): number {
    this.level = level;
    this.slowFor = 0;
    this.fastFor = 0;
    return this.scale;
  }
}
