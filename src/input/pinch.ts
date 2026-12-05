/** Zoom per doubling of the finger spread: pinching in by half zooms out by this much. */
export const PINCH_ZOOM = 0.6;

/**
 * Zoom delta for a two-finger pinch going from `from` to `to` pixels apart: fingers closing
 * (smaller spread) zoom out (> 0), spreading zooms in (< 0). Scale-free: only the ratio counts.
 */
export function pinchZoomDelta(from: number, to: number): number {
  if (!(from > 0) || !(to > 0)) return 0;
  return Math.log2(from / to) * PINCH_ZOOM;
}

/** Zoom delta for one wheel event (deltaY in pixels; lines and pages scaled up). */
export function wheelZoomDelta(deltaY: number, deltaMode = 0): number {
  if (!Number.isFinite(deltaY)) return 0;
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.max(-0.25, Math.min(0.25, px * 0.0015));
}
