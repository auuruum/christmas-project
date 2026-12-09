import { MathUtils, type Vector3 } from 'three';
import { createFlyInPath, type CameraPose } from './flyIn';

/** Keep in sync with the stacked layout in style.css. */
export const STACKED_ROOM_MENU = '(max-aspect-ratio: 4/5) and (max-width: 900px)';

/** Probe the nearest rings first. The caller filters which targets can accept a near-miss. */
export function nearbyTouchHit<T>(
  x: number,
  y: number,
  width: number,
  height: number,
  sample: (x: number, y: number) => T | null,
): T | null {
  if (width <= 0 || height <= 0) return null;
  for (let radius = 4; radius <= 16; radius += 4) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const nx = x + (2 * radius * Math.cos(angle)) / width;
      const ny = y + (2 * radius * Math.sin(angle)) / height;
      if (Math.abs(nx) > 1 || Math.abs(ny) > 1) continue;
      const hit = sample(nx, ny);
      if (hit !== null) return hit;
    }
  }
  return null;
}

/**
 * Camera view offset that frames the room in the space left of a right-hand inset (the menu card).
 * The aspect must match the wider virtual frame, otherwise the picture is stretched horizontally.
 */
export function insetView(
  width: number,
  height: number,
  inset: number,
): { fullWidth: number; offsetX: number; aspect: number } {
  const fullWidth = width + Math.max(0, inset);
  return { fullWidth, offsetX: fullWidth - width, aspect: fullWidth / Math.max(1, height) };
}

/** Radius of a snow globe's glass on the sill, metres. */
export const SILL_GLOBE_RADIUS = 0.2;

/** Field of view of the menu room shot on a wide screen. */
export const BASE_FOV = 50;

export interface RoomScreen {
  /** Canvas width / height. */
  aspect: number;
  /** Canvas height in CSS pixels. */
  height: number;
  /** The stacked portrait menu (STACKED_ROOM_MENU) covers the bottom of the screen. */
  stacked: boolean;
}

/**
 * The menu room shot for a screen: the modelled camera (`base`) with a gentle parallax towards
 * the pointer (`sway`, -1..1), pulled back for portrait screens and the stacked menu.
 */
export function roomShot(
  base: CameraPose,
  screen: RoomScreen,
  sway: { x: number; y: number },
): CameraPose {
  const pos = base.position.clone();
  pos.x += sway.x * 0.08;
  pos.y += sway.y * 0.04;
  const aspect = screen.aspect;
  const target = base.target.clone();
  // For the stacked portrait menu, pull back to keep the fire and clock above the card.
  const portrait = aspect <= 0.8;
  if (screen.stacked) {
    const narrow = 1 - MathUtils.smoothstep(aspect, 0.44, 0.8);
    pos.lerpVectors(target, pos, 1.2 + 0.28 * narrow);
    const short = 1 - MathUtils.smoothstep(screen.height, 650, 820);
    target.y -= 0.48 + 0.45 * short;
    target.x += 0.25;
  } else if (portrait) {
    // A rotated monitor can keep the card on the right, with a much narrower room area.
    pos.lerpVectors(target, pos, 1.55);
    target.x += 0.15;
  }
  const fov =
    aspect < 1.4
      ? Math.min(portrait ? 90 : 75, BASE_FOV * (1.4 / aspect) ** 0.6)
      : screen.height <= 500
        ? 55
        : BASE_FOV;
  return { position: pos, target, fov };
}

/**
 * Every place the menu camera goes on a screen: the shot with the pointer anywhere, and the
 * fly-in to each globe until the snow curtain covers it. For the z-fighting check.
 */
export function roomCameraPositions(
  base: CameraPose,
  screen: RoomScreen,
  globes: readonly Vector3[],
  globeRadius: number,
): Vector3[] {
  const out: Vector3[] = [];
  for (const [x, y] of [
    [0, 0],
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const) {
    out.push(roomShot(base, screen, { x, y }).position);
  }
  const start = roomShot(base, screen, { x: 0, y: 0 });
  for (const centre of globes) {
    const path = createFlyInPath(start, centre, globeRadius);
    // Past 0.9 the snow curtain covers the screen.
    for (let k = 1; k <= 18; k++) out.push(path.pose(k * 0.05).position);
  }
  return out;
}

/** Nearest the room camera's near plane gets: inside a sill globe at the end of the fly-in. */
export const ROOM_NEAR_MIN = 0.01;
/** Near plane away from the globes: ten times the depth precision of ROOM_NEAR_MIN. */
export const ROOM_NEAR_MAX = 0.1;

/**
 * Near plane for a camera `distance` from a globe's centre: half the way to its glass, so the
 * sill and the room keep their depth precision (no z-fighting) until the camera is at the globe.
 */
export function roomNear(distance: number, globeRadius: number): number {
  return MathUtils.clamp((distance - globeRadius) * 0.5, ROOM_NEAR_MIN, ROOM_NEAR_MAX);
}

/** `roomNear` for a camera at `position`, by the nearest of the `globes` (glass centres). */
export function roomNearAt(
  position: Vector3,
  globes: readonly Vector3[],
  globeRadius: number,
): number {
  let distance = Infinity;
  for (const g of globes) distance = Math.min(distance, position.distanceTo(g));
  return roomNear(distance, globeRadius);
}
