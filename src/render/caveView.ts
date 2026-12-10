import * as THREE from 'three';
import { createRng, hash32 } from '../core/rng';
import { slabsOf } from '../events/general';
import type { Simulation } from '../sim/simulation';
import { TileFlag } from '../world/grid';
import { heightAt } from '../world/height';
import type { CaveSites, WorldData } from '../world/types';
import { terrain } from './bridgesView';
import { hingeAtBase, isMesh, type Kit } from './kit';
import { PALETTE } from './palette';

/** Seconds the icicle curtain takes to melt once the lantern burns. */
const MELT_TIME = 1.6;
/** How faded the summit's rock is while it hides the elf, and in the cave. */
const FADED = 0.28;
/** Where the hung ornaments sit on the spruce, in its own space (x across, y up, z out). */
const SPRUCE_SLOTS: readonly [number, number, number][] = [
  [0.2, 0.47, 0.24],
  [-0.17, 0.72, 0.2],
  [0.08, 0.97, 0.16],
];
/** The Kūčių items on the table, in its own space. */
const TABLE_SLOTS: readonly [number, number, number][] = [
  [-0.36, 0.75, 0.06],
  [0.0, 0.75, -0.12],
  [0.36, 0.75, 0.06],
];
const ITEM_MODELS = ['Kucios_Bowl', 'Kucios_Candle', 'Kucios_Hay'] as const;
/** Footprints of the Grinch along the path, one per this many path tiles. */
const PRINT_EVERY = 2;

type Flicker = (time: number, lit?: boolean) => number;

function flame(model: THREE.Object3D, name: string, phase: number): Flicker | undefined {
  const node = model.getObjectByName(name);
  if (!node) return undefined;
  const base = hingeAtBase(node);
  return (time, lit = true) => {
    base.visible = lit;
    if (!lit) return 1;
    const t = time + phase;
    const flicker = 1 + 0.12 * Math.sin(t * 11) + 0.07 * Math.sin(t * 19);
    base.scale.set(1 + 0.08 * Math.sin(t * 7), flicker, 1 + 0.06 * Math.cos(t * 9));
    return flicker;
  };
}

function glassOf(model: THREE.Object3D, name: string): THREE.MeshStandardMaterial | null {
  let found: THREE.MeshStandardMaterial | null = null;
  model.getObjectByName(name)?.traverse((o) => {
    if (!found && isMesh(o)) found = o.material as THREE.MeshStandardMaterial;
  });
  return found;
}

/** Height of the summit's rock (and the cave roof) at a point: jagged, highest at the summit. */
function peakTop(s: CaveSites, x: number, z: number): number {
  const d = Math.hypot(x - s.summit.x, z - s.summit.z);
  const n = (hash32(Math.round(x * 2), Math.round(z * 2)) % 1000) / 1000;
  return s.floor + s.ceiling + 0.5 + Math.max(0, 4 - d) * 0.55 + n * 0.45;
}

/**
 * The summit's rock with the cave inside: a top of snow and rock over every rock and cave tile,
 * walls down to the rings outside and to the cave floor inside. `roof` = only the part over the
 * cave (it hides while the elf is in there); otherwise the rock around it.
 */
function summitMesh(world: WorldData, s: CaveSites, roof: boolean): THREE.Mesh {
  const { grid } = world;
  const inside = new Set(s.interior);
  const rock = (i: number): boolean =>
    i >= 0 && grid.has(i, TileFlag.Blocked) && Math.hypot(...xz(world, i)) <= 12.8;
  const mine = (i: number): boolean => (roof ? inside.has(i) : rock(i));
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  const put = (v: readonly number[], color: THREE.Color): void => {
    pos.push(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0);
    col.push(color.r, color.g, color.b);
  };
  for (const i of grid.indices(mine)) {
    const [cx, cz] = xz(world, i);
    const corner = (k: number): [number, number, number] => {
      const x = cx + (k & 1 ? 0.5 : -0.5);
      const z = cz + (k & 2 ? 0.5 : -0.5);
      return [x, peakTop(s, x, z), z];
    };
    const q = [corner(0), corner(1), corner(2), corner(3)];
    c.set(hash32(world.seed, i) % 3 === 0 ? PALETTE.snowAlt : PALETTE.snow);
    if (!roof && hash32(i, 7) % 4 === 0) c.set(PALETTE.caveRockLight);
    for (const k of [0, 2, 3, 0, 3, 1]) put(q[k] as number[], c);
    const p = grid.pos(i);
    for (const [dx, dz, a, b] of [
      [-1, 0, 2, 0],
      [1, 0, 1, 3],
      [0, -1, 0, 1],
      [0, 1, 3, 2],
    ] as const) {
      const j = grid.inGlobe(p.x + dx, p.z + dz) ? grid.idx(p.x + dx, p.z + dz) : -1;
      if (j >= 0 && (rock(j) || inside.has(j))) continue;
      // Down to the ground outside (the rings), or to the lintel over the cave mouth.
      const low = roof
        ? s.floor + s.ceiling
        : j >= 0 && grid.has(j, TileFlag.Walkable)
          ? heightAt(world, ...xz(world, j))
          : s.floor - 1;
      const va = q[a] as [number, number, number];
      const vb = q[b] as [number, number, number];
      const la: [number, number, number] = [va[0], low, va[2]];
      const lb: [number, number, number] = [vb[0], low, vb[2]];
      c.set(hash32(i, dx + 2, dz + 5) % 3 === 0 ? PALETTE.caveRockLight : PALETTE.caveRock);
      for (const v of [va, vb, la, vb, lb, la]) put(v, c);
    }
    // Inside walls of the cave: from the rock's top down to the cave floor.
    if (!roof) {
      for (const [dx, dz, a, b] of [
        [-1, 0, 2, 0],
        [1, 0, 1, 3],
        [0, -1, 0, 1],
        [0, 1, 3, 2],
      ] as const) {
        const j = grid.inGlobe(p.x + dx, p.z + dz) ? grid.idx(p.x + dx, p.z + dz) : -1;
        if (j < 0 || !inside.has(j)) continue;
        const va = q[a] as [number, number, number];
        const vb = q[b] as [number, number, number];
        const la: [number, number, number] = [va[0], s.floor, va[2]];
        const lb: [number, number, number] = [vb[0], s.floor, vb[2]];
        c.set(PALETTE.caveRockLight).lerp(new THREE.Color(PALETTE.wood), 0.15);
        for (const v of [va, vb, la, vb, lb, la]) put(v, c);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      side: THREE.DoubleSide,
    }),
  );
  mesh.name = roof ? 'Cave_Roof' : 'Cave_Peak';
  mesh.castShadow = !roof;
  mesh.receiveShadow = true;
  return mesh;
}

function xz(world: WorldData, i: number): [number, number] {
  const p = world.grid.pos(i);
  const c = world.grid.tileCenter(p.x, p.z);
  return [c.x, c.z];
}

/** A clawed footprint: a long sole and three claws, lying flat (+z = toes). */
function footprintGeometry(): THREE.BufferGeometry {
  const sole = new THREE.Shape();
  sole.absellipse(0, 0, 0.055, 0.12, 0, Math.PI * 2, false, 0);
  const parts: THREE.ShapeGeometry[] = [new THREE.ShapeGeometry(sole, 8)];
  for (const k of [-1, 0, 1]) {
    const claw = new THREE.Shape();
    claw.moveTo(k * 0.035 - 0.014, 0.1);
    claw.lineTo(k * 0.05, 0.2);
    claw.lineTo(k * 0.035 + 0.014, 0.1);
    parts.push(new THREE.ShapeGeometry(claw));
  }
  const merged = new THREE.BufferGeometry();
  const pos: number[] = [];
  for (const p of parts) {
    const a = p.toNonIndexed().getAttribute('position');
    for (let i = 0; i < a.count; i++) pos.push(a.getX(i), a.getY(i), a.getZ(i));
    p.dispose();
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // Shape space (x, y) onto the ground (x, z), toes along +z.
  merged.rotateX(Math.PI / 2);
  merged.computeVertexNormals();
  return merged;
}

/**
 * The cave globe (docs/ISTORIJA.md, Grinčo ola): the Ice Mountain's terraces in the dark, the
 * summit's rock with the cave inside (faded while it hides the elf), the old campfire, the big
 * lantern and its icicle curtain, the Kūčių table and the crooked spruce, the Grinch's green eyes
 * in the dark and his clawed footprints down the path. Presentation only.
 */
export class CaveView {
  readonly root = new THREE.Group();
  private readonly sites: CaveSites;
  private readonly peak: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly roof: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly fireEmber: THREE.Object3D | null;
  private readonly fireGlow: Flicker | undefined;
  private readonly lantern: THREE.Group;
  private readonly lanternFlame: Flicker | undefined;
  private readonly lanternGlass: THREE.MeshStandardMaterial | null;
  private readonly curtain: THREE.Group;
  private readonly pot: THREE.Group;
  private readonly potFlame: Flicker | undefined;
  private readonly items: THREE.Group[];
  private readonly candleFlame: Flicker | undefined;
  private readonly straws: THREE.Group[];
  private readonly spruce: THREE.Group;
  private readonly table: THREE.Group;
  private readonly slabs: THREE.Group[] = [];
  private readonly eyes: THREE.Group;
  private readonly lights: {
    elf: THREE.PointLight;
    fire: THREE.PointLight;
    lantern: THREE.PointLight;
    cave: THREE.PointLight;
  };
  private readonly cameraAt = new THREE.Vector3();
  private readonly head = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly hits: THREE.Intersection[] = [];
  private time = 0;
  /** Seconds since the curtain began to melt (-1: still whole). */
  private melt = -1;
  private blinkAt = 2;
  private readonly offs: (() => void)[] = [];

  constructor(
    private readonly sim: Simulation,
    kit: Kit,
  ) {
    const { world } = sim;
    if (!world.cave || !world.heights) throw new Error('Missing cave layout');
    const s = world.cave;
    this.sites = s;
    const { grid } = world;
    this.root.name = 'Cave';
    const onPath = new Set(s.path);
    const inside = new Set(s.interior);
    const ground = (i: number): boolean =>
      grid.has(i, TileFlag.Walkable) || inside.has(i) || s.curtain.includes(i);
    const tiles = grid.indices((i) => ground(i) && !grid.has(i, TileFlag.Chasm));
    const rings = terrain(world, {
      tiles,
      solid: ground,
      rock: [PALETTE.caveRockLight, PALETTE.stone, PALETTE.caveRock],
      colors: (i, top) => {
        if (grid.has(i, TileFlag.Fragile)) top.set(PALETTE.iceBridge);
        else if (grid.has(i, TileFlag.Slippery)) top.set(PALETTE.caveIce);
        else if (inside.has(i) || s.curtain.includes(i)) top.set(PALETTE.caveRockLight);
        // The path reads a little lighter in the dark.
        else if (onPath.has(i)) top.set(PALETTE.snow);
        else if (!s.ramps.includes(i)) top.set(PALETTE.plaza);
      },
    });
    rings.name = 'Cave_Terraces';
    // Never pitch black: the snow keeps a faint glow of its own.
    rings.material.emissive.set(0x141c26);
    this.root.add(rings);
    this.root.add(
      terrain(world, { tiles: grid.indices((i) => grid.has(i, TileFlag.Blocked)), rim: true }),
    );
    this.peak = summitMesh(world, s, false) as typeof this.peak;
    this.roof = summitMesh(world, s, true) as typeof this.roof;
    this.root.add(this.peak, this.roof);

    const yawOut = Math.atan2(-s.inX, -s.inZ);
    const place = (obj: THREE.Object3D, x: number, z: number, yaw = 0, y?: number): void => {
      obj.position.set(x, y ?? heightAt(world, x, z), z);
      obj.rotation.y = yaw;
      this.root.add(obj);
    };

    // The rock lips over the ledges (the icicles of #2 hang under them).
    const lips = world.overhangs.filter((o) => o.ground < s.floor);
    const lipMesh = new THREE.InstancedMesh(
      kit.instanced('Overhang_Lip').body,
      kit.vertexColorMaterial,
      Math.max(1, lips.length),
    );
    lipMesh.name = 'Overhang_Lip';
    const m = new THREE.Matrix4();
    lips.forEach((o, k) => {
      // From the cliff's top edge, jutting out over the ledge below.
      const yaw = Math.atan2(o.nx, o.nz);
      m.makeRotationY(yaw).setPosition(o.x - o.nx * 0.28, o.y + 0.04, o.z - o.nz * 0.28);
      lipMesh.setMatrixAt(k, m);
    });
    lipMesh.count = lips.length;
    lipMesh.castShadow = true;
    this.root.add(lipMesh);

    const fire = kit.compact('Old_Campfire', ['Old_Campfire_Ember']);
    place(fire, s.fire.x, s.fire.z);
    this.fireEmber = fire.getObjectByName('Old_Campfire_Ember') ?? null;
    this.fireGlow = flame(fire, 'Old_Campfire_Ember', 0.4);
    for (const p of world.props) {
      if (p.kind !== 'logs') continue;
      place(kit.compact('Logs'), p.x, p.z, p.rotY);
    }

    this.lantern = kit.compact('Big_Lantern', ['Big_Lantern_Glass', 'Big_Lantern_Flame']);
    place(this.lantern, s.lantern.x, s.lantern.z, yawOut);
    this.lanternFlame = flame(this.lantern, 'Big_Lantern_Flame', 1.1);
    this.lanternGlass = glassOf(this.lantern, 'Big_Lantern_Glass');

    // The curtain hangs from the top of the mouth; it melts upwards into its lintel.
    const [mx, mz] = xz(world, s.curtain[0] ?? 0);
    this.curtain = new THREE.Group();
    this.curtain.name = 'Cave_Curtain';
    const icicles = kit.compact('Icicle_Curtain');
    icicles.position.y = -(s.ceiling + 0.1);
    this.curtain.add(icicles);
    place(this.curtain, mx, mz, yawOut, s.floor + s.ceiling + 0.1);
    const arch = kit.compact('Cave_Arch');
    place(arch, mx - s.inX * 0.5, mz - s.inZ * 0.5, yawOut, s.floor);

    this.table = kit.compact('Kucios_Table');
    place(this.table, s.table.x, s.table.z, s.table.rotY);
    place(kit.compact('Grinch_Stool'), s.seat.x, s.seat.z, s.table.rotY);
    this.spruce = kit.compact('Crooked_Spruce');
    place(this.spruce, s.spruce.x, s.spruce.z, yawOut);

    this.pot = kit.compact('Ember_Pot', ['Ember_Pot_Glow']);
    this.pot.scale.setScalar(1.6);
    this.potFlame = flame(this.pot, 'Ember_Pot_Glow', 0.2);
    this.root.add(this.pot);
    this.items = ITEM_MODELS.map((name) => {
      const obj = kit.compact(name, name === 'Kucios_Candle' ? ['Kucios_Candle_Flame'] : []);
      this.root.add(obj);
      return obj;
    });
    const candle = this.items[1];
    this.candleFlame = candle ? flame(candle, 'Kucios_Candle_Flame', 0.7) : undefined;
    this.straws = s.straws.map(() => {
      const obj = kit.compact('Straw_Ornament');
      this.root.add(obj);
      return obj;
    });

    // The Grinch's eyes in the dark at the back of the cave: two green sparks that blink.
    this.eyes = new THREE.Group();
    const eyeMat = new THREE.MeshBasicMaterial({ color: PALETTE.grinchEye });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMat);
      eye.scale.set(1.4, 0.7, 0.5);
      eye.position.x = side * 0.09;
      this.eyes.add(eye);
    }
    this.eyes.name = 'Grinch_Eyes';
    place(this.eyes, s.eyes.x, s.eyes.z, yawOut, s.floor + 1.35);

    this.addFootprints(world, s);

    const light = (color: number, distance: number): THREE.PointLight => {
      const l = new THREE.PointLight(color, 0, distance, 1.6);
      this.root.add(l);
      return l;
    };
    this.lights = {
      elf: light(PALETTE.warm, 4.5),
      fire: light(PALETTE.flame, 3.5),
      lantern: light(PALETTE.warm, 7),
      cave: light(PALETTE.warm, 5.5),
    };
    this.lights.fire.position.set(s.fire.x, 0.6, s.fire.z);
    this.lights.lantern.position.set(s.lantern.x, s.floor + 1.6, s.lantern.z);
    this.lights.cave.position.set(s.summit.x, s.floor + 1.7, s.summit.z);

    this.offs.push(
      sim.events.on('lantern:lit', () => {
        this.melt = 0;
      }),
    );
    this.update(0, false);
  }

  dispose(): void {
    for (const off of this.offs.splice(0)) off();
  }

  /** Blackened snow and long clawed green prints from the cave down the path. */
  private addFootprints(world: WorldData, s: CaveSites): void {
    const { grid } = world;
    const inside = new Set(s.interior);
    const marks: THREE.Matrix4[] = [];
    const rng = createRng(world.seed).fork('cave-prints');
    for (let k = 1; k + 1 < s.path.length; k += PRINT_EVERY) {
      const i = s.path[k] as number;
      const next = s.path[k + 1] as number;
      if (inside.has(i) || s.ramps.includes(i) || grid.has(i, TileFlag.Fragile)) continue;
      const [x, z] = xz(world, i);
      const [nx, nz] = xz(world, next);
      // Walking down from the cave: the toes point back along the path.
      const yaw = Math.atan2(x - nx, z - nz);
      const side = (k / PRINT_EVERY) % 2 === 0 ? 1 : -1;
      const px = x + Math.cos(yaw) * 0.14 * side + rng.range(-0.05, 0.05);
      const pz = z - Math.sin(yaw) * 0.14 * side + rng.range(-0.05, 0.05);
      marks.push(
        new THREE.Matrix4().makeRotationY(yaw).setPosition(px, heightAt(world, px, pz), pz),
      );
    }
    const soot = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.2, 9).rotateX(-Math.PI / 2).scale(0.85, 1, 1.25),
      new THREE.MeshBasicMaterial({
        color: 0x1a1d22,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
      Math.max(1, marks.length),
    );
    const prints = new THREE.InstancedMesh(
      footprintGeometry(),
      new THREE.MeshBasicMaterial({ color: PALETTE.grinch }),
      Math.max(1, marks.length),
    );
    const lift = new THREE.Matrix4();
    marks.forEach((mark, k) => {
      soot.setMatrixAt(k, lift.makeTranslation(0, 0.012, 0).multiply(mark));
      prints.setMatrixAt(k, lift.makeTranslation(0, 0.026, 0).multiply(mark));
    });
    soot.count = prints.count = marks.length;
    soot.name = 'Grinch_Soot';
    prints.name = 'Grinch_Prints';
    soot.renderOrder = 1;
    this.root.add(soot, prints);
  }

  update(dt: number, cheap: boolean, camera?: THREE.Camera, elf?: THREE.Object3D): void {
    this.time += dt;
    const goals = this.sim.goals;
    const ember = goals?.runtime('ember')?.state.ember ?? 'fire';
    const lit = ember === 'lit';
    // The campfire's ember: always a new one glowing while the elf does not carry one.
    if (this.fireEmber) this.fireEmber.visible = ember !== 'carried';
    const fire = this.fireGlow?.(this.time, ember !== 'carried') ?? 1;
    this.lanternFlame?.(this.time, lit);
    if (this.lanternGlass) this.lanternGlass.emissiveIntensity = lit ? 2.2 : 0.08;

    const carried = this.potFlame?.(this.time, ember === 'carried') ?? 1;
    this.pot.visible = ember === 'carried';
    if (ember === 'carried' && elf) this.inHands(this.pot, elf, 0.62);

    // The curtain melts upwards into its lintel, then is gone.
    if (this.melt >= 0) this.melt += dt;
    const k = lit ? (this.melt < 0 ? 1 : Math.min(1, this.melt / MELT_TIME)) : 0;
    this.curtain.scale.y = Math.max(0.001, 1 - k);
    this.curtain.visible = k < 1;

    this.updateItems(elf);
    this.updateStraws(elf);
    this.updateSlabs();

    // Green eyes in the dark, blinking now and then.
    this.blinkAt -= dt;
    if (this.blinkAt < -0.15) this.blinkAt = 2.5 + ((this.time * 7.3) % 3);
    this.eyes.scale.y = this.blinkAt < 0 ? 0.1 : 1;

    const l = this.lights;
    l.elf.intensity = cheap ? 0 : ember === 'carried' ? 5 * carried : 2.2;
    if (elf) l.elf.position.set(elf.position.x, elf.position.y + 1.1, elf.position.z);
    l.fire.intensity = cheap || ember === 'carried' ? 0 : 3 * fire;
    l.lantern.intensity = cheap || !lit ? 0 : 9;
    l.cave.intensity = cheap || !lit ? 0 : 6 + (this.candleLit() ? 2 : 0);
    if (camera && elf) this.fade(camera, elf, dt, cheap);
  }

  private candleLit(): boolean {
    return this.sim.goals?.runtime('kucios')?.state.items[1]?.state === 'placed';
  }

  private inHands(obj: THREE.Object3D, elf: THREE.Object3D, y: number): void {
    const yaw = elf.rotation.y;
    obj.rotation.y = yaw;
    obj.position.copy(elf.position);
    obj.position.x += Math.sin(yaw) * 0.27;
    obj.position.z += Math.cos(yaw) * 0.27;
    obj.position.y += y;
  }

  private updateItems(elf?: THREE.Object3D): void {
    const st = this.sim.goals?.runtime('kucios')?.state;
    const world = this.sim.world;
    this.items.forEach((obj, k) => {
      const t = st?.items[k];
      obj.visible = !!t;
      if (!t) return;
      obj.scale.setScalar(1.5);
      if (t.state === 'carried' && elf) {
        this.inHands(obj, elf, 0.6);
      } else if (t.state === 'placed') {
        const slot = TABLE_SLOTS[k] ?? [0, 0.75, 0];
        const local = new THREE.Vector3(...slot).applyAxisAngle(
          THREE.Object3D.DEFAULT_UP,
          this.table.rotation.y,
        );
        obj.position.copy(this.table.position).add(local);
        obj.rotation.y = this.table.rotation.y;
        obj.scale.setScalar(1);
      } else {
        obj.position.set(t.x, heightAt(world, t.x, t.z), t.z);
        obj.rotation.y = k * 1.7;
      }
    });
    this.candleFlame?.(this.time, this.candleLit());
  }

  private updateStraws(elf?: THREE.Object3D): void {
    const st = this.sim.goals?.runtime('ornaments')?.state;
    const world = this.sim.world;
    let hung = 0;
    this.straws.forEach((obj, k) => {
      const t = st?.straws[k];
      obj.visible = !!t;
      if (!t) return;
      if (t.state === 'carried' && elf) {
        this.inHands(obj, elf, 0.55);
        obj.scale.setScalar(1.3);
      } else if (t.state === 'placed') {
        const slot = SPRUCE_SLOTS[hung++] ?? [0, 0.8, 0.2];
        const local = new THREE.Vector3(...slot).applyAxisAngle(
          THREE.Object3D.DEFAULT_UP,
          this.spruce.rotation.y,
        );
        obj.position.copy(this.spruce.position).add(local);
        obj.position.y -= 0.32;
        obj.rotation.y = this.time * 0.8 + k;
        obj.scale.setScalar(1);
      } else {
        obj.position.set(t.x, heightAt(world, t.x, t.z) + 0.05, t.z);
        obj.rotation.y = this.time * 0.5 + k;
        obj.scale.setScalar(1.5);
      }
    });
  }

  private updateSlabs(): void {
    const lying = slabsOf(this.sim);
    while (this.slabs.length < lying.length) {
      const first = this.slabs[0];
      const obj = first ? first.clone() : new THREE.Group();
      this.root.add(obj);
      this.slabs.push(obj);
    }
    this.slabs.forEach((obj, k) => {
      const s = lying[k];
      obj.visible = !!s;
      if (s) obj.position.set(s.x, heightAt(this.sim.world, s.x, s.z), s.z);
    });
  }

  /** Called once by the game view: the slab model comes from the kit. */
  setSlabModel(kit: Kit): void {
    if (this.slabs.length > 0) return;
    const obj = kit.compact('Snow_Slab');
    obj.visible = false;
    this.root.add(obj);
    this.slabs.push(obj);
  }

  /** The summit's rock fades while it hides the elf; in the cave its roof is lifted off. */
  private fade(camera: THREE.Camera, elf: THREE.Object3D, dt: number, cheap: boolean): void {
    const { grid } = this.sim.world;
    const here = grid.worldToIndex(this.sim.player.x, this.sim.player.z);
    const inCave = this.sites.interior.includes(here);
    camera.getWorldPosition(this.cameraAt);
    this.head.copy(elf.position);
    this.head.y += 0.65;
    this.root.localToWorld(this.head);
    this.ray.ray.origin.copy(this.cameraAt);
    const direction = this.ray.ray.direction.subVectors(this.head, this.cameraAt);
    this.ray.far = direction.length();
    direction.normalize();
    for (const mesh of [this.peak, this.roof]) {
      this.hits.length = 0;
      if (!inCave && !this.sim.fall) {
        mesh.updateWorldMatrix(true, false);
        mesh.raycast(this.ray, this.hits);
      }
      const hidden = inCave || this.hits.length > 0;
      const target = hidden ? (mesh === this.roof ? 0 : FADED) : 1;
      const material = mesh.material;
      const opacity = cheap ? target : THREE.MathUtils.damp(material.opacity, target, 12, dt);
      const faded = opacity < 0.995;
      material.opacity = faded ? opacity : 1;
      mesh.visible = opacity > 0.01;
      if (material.transparent !== faded) {
        material.transparent = faded;
        material.depthWrite = !faded;
        material.needsUpdate = true;
      }
    }
  }
}
