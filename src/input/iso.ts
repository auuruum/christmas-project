/** Camera azimuth for a 90° rotation step: the camera sits at +x/+z for step 0. */
export function isoAzimuth(step: number): number {
  return Math.PI / 4 + step * (Math.PI / 2);
}

/** Converts screen axes (x right, y up) into a world x/z direction for an iso camera. */
export function screenToWorld(ax: number, ay: number, azimuth: number): { x: number; z: number } {
  const fx = -Math.sin(azimuth);
  const fz = -Math.cos(azimuth);
  const rx = Math.cos(azimuth);
  const rz = -Math.sin(azimuth);
  let x = fx * ay + rx * ax;
  let z = fz * ay + rz * ax;
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  return { x, z };
}
