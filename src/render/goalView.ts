import * as THREE from 'three';
import type { PresentColor } from '../events/bus';
import { SHARD_FLIGHT } from '../goals/goals';
import type { DeliverState, LightState, SequenceState } from '../goals/types';
import type { Simulation } from '../sim/simulation';
import { isMesh, type Kit } from './kit';
import type { LevelHandles } from './levelView';
import { PALETTE } from './palette';

export const PRESENT_COLORS: Record<PresentColor, number> = {
  red: PALETTE.berry,
  green: PALETTE.presentGreen,
  gold: PALETTE.gold,
};
const RIBBON: Record<PresentColor, number> = {
  red: PALETTE.gold,
  green: PALETTE.berry,
  gold: PALETTE.berry,
};
const LAMP_ON = 2.4;
const SHARD_Y = 0.75;
const BEACON_Y = 3.1;
const MAX_BEACONS = 12;
const SWING_TIME = 1.4;

interface ShardView {
  goal: string;
  obj: THREE.Group;
  t: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  gone: number;
}

/** Shows the goals' state on the level: lamps, the star, presents, bells, the reindeer, shards. */
export class GoalView {
  readonly root = new THREE.Group();
  private readonly lampGlass: THREE.MeshStandardMaterial[] = [];
  private readonly treeGlow: THREE.MeshStandardMaterial[] = [];
  private readonly presents: THREE.Group[] = [];
  private readonly shards: ShardView[] = [];
  private readonly beacons: THREE.InstancedMesh;
  private readonly swing: number[] = [];
  private readonly reindeerHead: THREE.Object3D | null;
  private readonly offs: (() => void)[] = [];
  private starGlow = 0;
  private time = 0;
  private wake = 0;
  private stoneDrawn = '';
  private readonly stoneFace: THREE.Mesh | null;

  constructor(
    private readonly sim: Simulation,
    private readonly kit: Kit,
    private readonly level: LevelHandles,
    private readonly elf: THREE.Object3D,
  ) {
    for (const lamp of level.lamps) {
      const glass = findMaterial(lamp, 'Lamp_Glass');
      if (glass) {
        glass.emissiveIntensity = 0.05;
        this.lampGlass.push(glass);
      }
    }
    for (const name of ['Tree_Lights', 'Tree_Star']) {
      const m = findMaterial(level.tree, name);
      if (m) {
        m.emissiveIntensity = 0.05;
        this.treeGlow.push(m);
      }
    }
    const deliver = sim.goals?.deliver();
    if (deliver) {
      deliver.state.houseColors.forEach((color, k) => {
        const house = level.houses[k];
        const bow = house ? findMaterialBySuffix(house, '_Wreath_Bow') : null;
        bow?.color.set(PRESENT_COLORS[color]);
      });
      for (const p of deliver.state.presents) {
        const obj = kit.clone('Present');
        obj.traverse((o) => {
          if (!isMesh(o)) return;
          const m = o.material as THREE.MeshStandardMaterial;
          m.color.set(m.name === 'berry' ? PRESENT_COLORS[p.color] : RIBBON[p.color]);
          o.castShadow = m.name === 'berry';
        });
        this.presents.push(obj);
        this.root.add(obj);
      }
    }
    this.swing = level.bells.map(() => 0);
    this.reindeerHead = level.reindeer?.getObjectByName('Reindeer_Head') ?? null;
    const face = level.stone?.getObjectByName('Sign_Face');
    this.stoneFace = face && isMesh(face) ? face : null;

    const diamond = new THREE.OctahedronGeometry(0.16, 0);
    diamond.scale(1, 1.6, 1);
    this.beacons = new THREE.InstancedMesh(
      diamond,
      new THREE.MeshBasicMaterial({ color: PALETTE.warm, transparent: true, opacity: 0.9 }),
      MAX_BEACONS,
    );
    this.beacons.frustumCulled = false;
    this.beacons.count = 0;
    this.root.add(this.beacons);

    const ev = sim.events;
    this.offs.push(
      ev.on('shard:spawned', (e) => {
        const obj = kit.clone('Shard');
        obj.scale.setScalar(1.3);
        this.root.add(obj);
        this.shards.push({
          goal: e.goal,
          obj,
          t: 0,
          from: new THREE.Vector3(e.fromX, e.fromY, e.fromZ),
          to: new THREE.Vector3(e.x, SHARD_Y, e.z),
          gone: -1,
        });
      }),
      ev.on('shard:collected', (e) => {
        const s = this.shards.find((x) => x.goal === e.goal);
        if (s) s.gone = 0;
      }),
      ev.on('bell:rung', (e) => {
        this.swing[e.post] = SWING_TIME;
      }),
      ev.on('present:rejected', (e) => {
        // The wrong house's bow gives a little shake.
        const house = level.houses[e.house];
        if (house) house.userData['shake'] = 0.5;
      }),
    );
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.root.removeFromParent();
  }

  update(dt: number): void {
    this.time += dt;
    const goals = this.sim.goals;
    if (!goals) return;
    for (const e of goals.entries) {
      const st = e.runtime.state;
      if (st.kind === 'light') this.updateLights(st, e.status !== 'active', dt);
      else if (st.kind === 'deliver') this.updatePresents(st);
      else this.updateBells(st, dt);
    }
    for (const house of this.level.houses) {
      const k = (house.userData['shake'] as number | undefined) ?? 0;
      if (k <= 0) continue;
      const left = Math.max(0, k - dt);
      house.userData['shake'] = left;
      house.rotation.z = Math.sin(left * 40) * 0.03 * left;
    }
    this.updateShards(dt);
    this.updateBeacons();
  }

  private updateLights(st: LightState, solved: boolean, dt: number): void {
    st.lit.forEach((on, i) => {
      const m = this.lampGlass[i];
      if (!m) return;
      const target = on ? LAMP_ON : 0.05;
      m.emissiveIntensity += (target - m.emissiveIntensity) * Math.min(1, dt * 6);
    });
    const goal = solved ? 1 : 0;
    this.starGlow += (goal - this.starGlow) * Math.min(1, dt * 2);
    for (const m of this.treeGlow) m.emissiveIntensity = 0.05 + this.starGlow * 2.4;
  }

  private updatePresents(st: DeliverState): void {
    const p = this.sim.player;
    st.presents.forEach((ps, i) => {
      const obj = this.presents[i];
      if (!obj) return;
      if (ps.state === 'carried') {
        // Held up in front of the elf.
        obj.position.set(
          this.elf.position.x + Math.sin(p.facing) * 0.25,
          this.elf.position.y + 0.62,
          this.elf.position.z + Math.cos(p.facing) * 0.25,
        );
        obj.rotation.y = p.facing;
        obj.scale.setScalar(0.75);
      } else if (ps.state === 'delivered') {
        obj.position.set(ps.x, 0, ps.z);
        obj.scale.setScalar(0.6);
      } else {
        obj.position.set(ps.x, 0, ps.z);
        obj.rotation.y = i * 1.3;
        obj.scale.setScalar(1);
      }
    });
  }

  private updateBells(st: SequenceState, dt: number): void {
    const sites = this.sim.world.sites;
    if (!sites) return;
    const scales = [0.7, 0.9, 1.15];
    this.level.bells.forEach((bell, k) => {
      bell.scale.setScalar(scales[st.sizeAtPost[k] ?? k] ?? 1);
      const left = Math.max(0, (this.swing[k] ?? 0) - dt);
      this.swing[k] = left;
      bell.children[0]?.rotation.set(Math.sin(left * 9) * 0.45 * (left / SWING_TIME), 0, 0);
    });
    const order = st.order.join(',');
    if (this.stoneFace && order !== this.stoneDrawn) {
      this.stoneDrawn = order;
      paintStone(this.stoneFace, st.order);
    }
    if (st.awake) this.wake = Math.min(1, this.wake + dt * 1.5);
    if (this.reindeerHead) this.reindeerHead.rotation.x = 0.55 * (1 - this.wake);
    const deer = this.level.reindeer;
    if (deer && st.awake) deer.position.y = Math.abs(Math.sin(this.time * 5)) * 0.15;
  }

  private updateShards(dt: number): void {
    for (const s of this.shards) {
      if (s.gone >= 0) {
        s.gone += dt;
        const k = Math.min(1, s.gone / 0.5);
        s.obj.position.lerpVectors(s.to, this.elf.position.clone().setY(1.2), k);
        s.obj.scale.setScalar(1.3 * (1 - k * 0.8));
        if (k >= 1) s.obj.visible = false;
        continue;
      }
      s.t = Math.min(SHARD_FLIGHT, s.t + dt);
      const k = s.t / SHARD_FLIGHT;
      s.obj.position.lerpVectors(s.from, s.to, k);
      // An arc up and over, then a gentle hover where it landed.
      s.obj.position.y += Math.sin(Math.PI * k) * 1.6;
      if (k >= 1) s.obj.position.y = SHARD_Y + Math.sin(this.time * 2.5) * 0.12;
      s.obj.rotation.y += dt * 2.2;
    }
  }

  /** A small warm diamond floats over everything the elf can still use for an active goal. */
  private updateBeacons(): void {
    const m = new THREE.Matrix4();
    let n = 0;
    const bob = Math.sin(this.time * 3) * 0.12;
    for (const it of this.sim.interactions.all()) {
      if (n >= MAX_BEACONS) break;
      if (it.id.includes('/house:') || !it.enabled()) continue;
      m.makeRotationY(this.time * 1.5);
      m.setPosition(it.x, BEACON_Y + bob, it.z);
      this.beacons.setMatrixAt(n++, m);
    }
    this.beacons.count = n;
    this.beacons.instanceMatrix.needsUpdate = true;
  }
}

function findMaterial(root: THREE.Object3D, name: string): THREE.MeshStandardMaterial | null {
  const node = root.getObjectByName(name);
  let found: THREE.MeshStandardMaterial | null = null;
  node?.traverse((o) => {
    if (!found && isMesh(o)) found = o.material as THREE.MeshStandardMaterial;
  });
  return found;
}

function findMaterialBySuffix(
  root: THREE.Object3D,
  suffix: string,
): THREE.MeshStandardMaterial | null {
  let found: THREE.MeshStandardMaterial | null = null;
  root.traverse((o) => {
    if (!found && o.name.endsWith(suffix)) found = findMaterial(o, o.name);
  });
  return found;
}

/** Carves the bell order into the stone: three bells, small to large, left to right in order. */
function paintStone(face: THREE.Mesh, order: readonly number[]): void {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 200;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.fillStyle = '#7a8396';
  g.fillRect(0, 0, 256, 200);
  g.strokeStyle = '#3c4352';
  g.fillStyle = '#4a5263';
  g.lineWidth = 6;
  g.lineJoin = 'round';
  order.forEach((size, i) => {
    const cx = 48 + i * 80;
    const r = 18 + size * 10;
    const base = 150;
    g.beginPath();
    g.moveTo(cx - r, base);
    g.quadraticCurveTo(cx - r * 0.8, base - r * 1.9, cx, base - r * 2.1);
    g.quadraticCurveTo(cx + r * 0.8, base - r * 1.9, cx + r, base);
    g.closePath();
    g.fill();
    g.stroke();
    g.font = 'bold 30px sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#2e3440';
    g.fillText(String(i + 1), cx, 190);
    g.fillStyle = '#4a5263';
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = face.material as THREE.MeshStandardMaterial;
  mat.map = tex;
  mat.color.set(0xffffff);
  mat.needsUpdate = true;
}
