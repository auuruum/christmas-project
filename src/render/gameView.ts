import * as THREE from 'three';
import { GameGlobe } from '../globe/gameGlobe';
import type { StringKey } from '../i18n';
import { isoAzimuth } from '../input/iso';
import type { HudIndicator, ViewHost } from '../rules/rule';
import { PLAYER_ID, type Simulation } from '../sim/simulation';
import type { Hud } from '../ui/hud';
import type { ElfClip, ElfRig, Models } from './kit';
import { GoalView } from './goalView';
import { buildLevel, type LevelHandles } from './levelView';
import { PALETTE } from './palette';
import type { PostFx } from './postFx';
import type { QualityProfile } from './quality';
import { screenDim } from './screenDim';
import { SnowPuff } from './snowPuff';
import { disposeTree } from './dispose';
import { orthoViewHeight } from './viewSize';

const ISO_ELEVATION = Math.atan(1 / Math.SQRT2);
const CAMERA_DISTANCE = 60;
const VIEW_HEIGHT = 9.5;
/** Seconds of the landing at the end of the fly-in (docs/ISTORIJA.md K16). */
export const LANDING_TIME = 1.6;
const ELF_FADE = 0.18;

export class GameView implements ViewHost {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  /** The level inside the globe; rules add their objects here. */
  readonly worldRoot = new THREE.Group();
  private globe: GameGlobe | null = null;
  private readonly frameFns = new Set<(alpha: number) => void>();
  private elf: ElfRig | null = null;
  private clip: ElfClip = 'idle';
  private readonly camTarget = new THREE.Vector3();
  private camStep = 0;
  private sim: Simulation | null = null;
  private readonly hemi = new THREE.HemisphereLight(PALETTE.shadowBlue, PALETTE.night, 1.6);
  private readonly moon = new THREE.DirectionalLight(0xdfe8ff, 1.6);
  /** Dark overlay driven by the `view.visibility` stat; under the HUD and touch controls. */
  private readonly dim: HTMLElement;
  private dimOpacity = 0;
  private profile: QualityProfile | null = null;
  private reducedMotion = false;
  /** 0 = gameplay framing on the elf, 1 = the whole globe in view. */
  private zoomOut = 0;
  private landingZoom = 0;
  /** The player's own zoom (wheel, pinch, - / =): 0 = on the elf, 1 = the whole globe. */
  private userZoomGoal = 0;
  private userZoom = 0;
  private landing = -1;
  /** The landing puff of this run has been thrown. */
  private landed = true;
  private aspect = 1;
  private goals: GoalView | null = null;
  private readonly offs: (() => void)[] = [];
  private readonly puff = new SnowPuff();
  /** What attach() put into worldRoot; rule objects there belong to their rules. */
  private readonly owned: THREE.Object3D[] = [];
  /** Seconds left of the interact gesture. */
  private interacting = 0;
  /** Level objects the goals change (lamps, star, bells…). */
  level: LevelHandles | null = null;
  /** Current (eased) camera azimuth; input is mapped relative to it. */
  azimuth = isoAzimuth(0);

  constructor(
    readonly renderer: THREE.WebGLRenderer,
    private readonly postFx: PostFx,
    private readonly parent: HTMLElement,
    private readonly hud: Hud,
  ) {
    this.dim = document.createElement('div');
    this.dim.className = 'screen-dim';
    this.dim.style.opacity = '0';
    this.renderer.domElement.after(this.dim);
    this.scene.add(this.hemi);
    this.moon.position.set(-12, 22, 8);
    this.moon.castShadow = true;
    const s = this.moon.shadow.camera;
    s.left = s.bottom = -16;
    s.right = s.top = 16;
    s.far = 60;
    this.scene.add(this.moon, this.moon.target);
    this.resize();
    window.addEventListener('resize', () => {
      this.resize();
    });
  }

  setQuality(profile: QualityProfile): void {
    this.profile = profile;
    this.globe?.setSnowCount(profile.snow);
    this.moon.castShadow = profile.shadows;
    this.moon.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    this.moon.shadow.map?.dispose();
    this.moon.shadow.map = null;
  }

  setReducedMotion(on: boolean): void {
    this.reducedMotion = on;
    this.globe?.setReducedMotion(on);
  }

  attach(sim: Simulation, models: Models, globeName: StringKey): void {
    this.detach();
    this.sim = sim;
    const globe = new GameGlobe(
      models.kit,
      sim.world.grid.radius,
      globeName,
      this.profile?.snow ?? 1500,
    );
    globe.setReducedMotion(this.reducedMotion);
    globe.content.add(this.worldRoot);
    this.scene.add(globe.tilt);
    this.scene.background = globe.background;
    this.globe = globe;
    this.buildWorld(sim, models);
    this.elf = models.elf.create();
    this.elf.actions.idle.play();
    this.own(this.elf.root, this.puff.mesh);
    this.clip = 'idle';
    if (this.level) {
      this.goals = new GoalView(sim, models.kit, this.level, this.elf.root);
      this.own(this.goals.root);
    }
    this.offs.push(
      sim.events.on('interact:done', () => {
        this.interacting = 0.45;
      }),
    );
    this.camTarget.set(sim.player.x, 0, sim.player.z);
  }

  /** Removes the previous run's globe and level (replay, another globe). */
  detach(): void {
    for (const off of this.offs.splice(0)) off();
    this.goals?.dispose();
    this.goals = null;
    // Only the view's own objects: the next run's rules have already added theirs (they are made
    // with the simulation, before attach), and old rules removed theirs when switched off.
    for (const o of this.owned.splice(0)) {
      o.removeFromParent();
      if (o !== this.puff.mesh) disposeTree(o);
    }
    if (this.elf) {
      this.elf.mixer.stopAllAction();
      this.elf.mixer.uncacheRoot(this.elf.mixer.getRoot());
    }
    if (this.globe) {
      this.worldRoot.removeFromParent();
      this.globe.tilt.removeFromParent();
      disposeTree(this.globe.tilt);
      this.globe.background.dispose();
    }
    this.globe = null;
    this.elf = null;
    this.level = null;
    this.sim = null;
    this.landing = -1;
    this.zoomOut = 0;
    this.landingZoom = 0;
    this.userZoom = 0;
    this.userZoomGoal = 0;
  }

  /** Zooms out (delta > 0) or in, towards the whole globe; presentation only. */
  zoomBy(delta: number): void {
    if (!Number.isFinite(delta) || delta === 0) return;
    this.userZoomGoal = Math.min(1, Math.max(0, this.userZoomGoal + delta));
  }

  /** Starts the landing: the whole globe in view, the elf drops in with a snow puff. */
  beginLanding(): void {
    this.landing = 0;
    this.landed = false;
    this.landingZoom = this.reducedMotion ? 0 : 1;
    this.zoomOut = this.landingZoom;
  }

  rotate(dir: -1 | 1): void {
    this.camStep += dir;
  }

  addToWorld(obj: THREE.Object3D): () => void {
    this.worldRoot.add(obj);
    return () => obj.removeFromParent();
  }

  addIndicator(ind: HudIndicator): () => void {
    return this.hud.addIndicator(ind);
  }

  onFrame(fn: (alpha: number) => void): () => void {
    this.frameFns.add(fn);
    return () => this.frameFns.delete(fn);
  }

  render(alpha: number, frameDt: number): void {
    const sim = this.sim;
    if (sim) {
      const p = sim.player;
      const x = p.prevX + (p.x - p.prevX) * alpha;
      const z = p.prevZ + (p.z - p.prevZ) * alpha;
      this.updateElf(x, z, p.facing, p.speed, frameDt);
      const follow = 1 - Math.exp(-6 * frameDt);
      const goalX = x * (1 - this.zoomOut);
      const goalZ = z * (1 - this.zoomOut);
      this.camTarget.x += (goalX - this.camTarget.x) * follow;
      this.camTarget.z += (goalZ - this.camTarget.z) * follow;
    }
    if (this.landing >= 0) {
      this.landing += frameDt;
      // Hold the whole globe for a moment, then glide in to the elf.
      const k = Math.min(1, Math.max(0, (this.landing - 0.35) / (LANDING_TIME - 0.35)));
      // Reduced motion: no camera glide, the elf's framing from the first frame.
      this.landingZoom = this.reducedMotion ? 0 : 1 - k * k * (3 - 2 * k);
      if (this.landing >= LANDING_TIME) this.landing = -1;
    }
    // A shake pulls the camera back so the whole globe and the Grinch's hands are in view.
    const grinch = sim ? sim.shake.grinch : 0;
    const ease = this.reducedMotion ? 1 : 1 - Math.exp(-10 * frameDt);
    this.userZoom += (this.userZoomGoal - this.userZoom) * ease;
    this.zoomOut = Math.max(this.landingZoom, grinch * 0.9, this.userZoom);
    const dark = 1 - grinch * 0.45;
    this.hemi.intensity = 1.6 * dark;
    this.moon.intensity = 1.6 * dark;
    const goal = isoAzimuth(this.camStep);
    this.azimuth += (goal - this.azimuth) * (1 - Math.exp(-12 * frameDt));
    this.updateProjection();
    this.placeCamera();
    this.globe?.setGlare(this.zoomOut);
    const shaker = sim?.shake.shaker;
    this.globe?.update(
      frameDt,
      shaker?.pitch ?? 0,
      shaker?.roll ?? 0,
      Math.min(1, (shaker?.angularSpeed ?? 0) / 1.2),
      grinch,
      this.azimuth,
    );
    this.goals?.update(frameDt);
    this.puff.update(frameDt);
    for (const fn of this.frameFns) fn(alpha);
    this.updateDim();
    this.hud.update();
    this.postFx.render(this.scene, this.camera, frameDt);
  }

  private updateElf(x: number, z: number, facing: number, speed: number, dt: number): void {
    const elf = this.elf;
    if (!elf) return;
    let y = 0;
    if (this.landing >= 0 && this.landing < 0.55) {
      const k = this.landing / 0.55;
      y = (1 - k * k) * 7;
    }
    elf.root.position.set(x, y, z);
    elf.root.visible = this.landing < 0 || this.landing > 0.05;
    if (this.landing >= 0.55 && !this.landed) {
      this.landed = true;
      this.puff.start(x, 0, z);
    }
    let diff = facing - elf.root.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    elf.root.rotation.y += diff * (1 - Math.exp(-14 * dt));
    const carrying = this.sim?.goals?.deliver()?.carried() != null;
    let next: ElfClip =
      speed > 0.2 ? (carrying ? 'carry' : 'walk') : carrying ? 'carry_idle' : 'idle';
    this.interacting = Math.max(0, this.interacting - dt);
    if (this.interacting > 0 && !carrying) next = 'interact';
    if (this.landing >= 0.55 && this.landing < 1.1) next = 'land';
    if (next !== this.clip) this.play(next);
    if (this.clip === 'walk' || this.clip === 'carry') {
      elf.actions[this.clip].timeScale = Math.max(0.6, speed / 2.6);
    }
    elf.mixer.update(dt);
  }

  private play(clip: ElfClip): void {
    const elf = this.elf;
    if (!elf) return;
    const from = elf.actions[this.clip];
    const to = elf.actions[clip];
    to.reset().play();
    from.crossFadeTo(to, ELF_FADE, false);
    this.clip = clip;
  }

  private updateDim(): void {
    const v = this.sim ? this.sim.stats.get('view.visibility', PLAYER_ID) : 1;
    const opacity = Math.round(screenDim(v) * 1000) / 1000;
    if (opacity === this.dimOpacity) return;
    this.dimOpacity = opacity;
    this.dim.style.opacity = String(opacity);
  }

  private updateProjection(): void {
    const play = orthoViewHeight(VIEW_HEIGHT, this.aspect);
    // The whole globe, pedestal included, fits the shorter side.
    const shape = this.globe?.shape;
    const r = shape ? shape.domeRadius : 13;
    const whole = Math.max(r * 2.7, (r * 2.6) / this.aspect);
    const h = play + (whole - play) * this.zoomOut;
    // The ball's centre is above the ground, the pedestal below it: centre the pair on screen.
    const lift = ((shape ? shape.domeY : 0) - r * 0.18) * Math.cos(ISO_ELEVATION) * this.zoomOut;
    this.camera.top = h / 2 + lift;
    this.camera.bottom = -h / 2 + lift;
    this.camera.left = (-h * this.aspect) / 2;
    this.camera.right = (h * this.aspect) / 2;
    this.camera.updateProjectionMatrix();
  }

  private placeCamera(): void {
    const horiz = Math.cos(ISO_ELEVATION) * CAMERA_DISTANCE;
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.azimuth) * horiz,
      Math.sin(ISO_ELEVATION) * CAMERA_DISTANCE,
      this.camTarget.z + Math.cos(this.azimuth) * horiz,
    );
    this.camera.lookAt(this.camTarget);
  }

  private resize(): void {
    const w = this.parent.clientWidth || window.innerWidth;
    const h = this.parent.clientHeight || window.innerHeight;
    this.aspect = w / h;
  }

  /** Objects rules put into the level (drifts, icicles, coal…), for tests. */
  ruleObjectCount(): number {
    return this.worldRoot.children.filter((o) => !this.owned.includes(o)).length;
  }

  private own(...objects: THREE.Object3D[]): void {
    this.worldRoot.add(...objects);
    this.owned.push(...objects);
  }

  private buildWorld(sim: Simulation, models: Models): void {
    const { root, handles } = buildLevel(sim.world, models.kit);
    this.own(root);
    this.level = handles;
  }
}
