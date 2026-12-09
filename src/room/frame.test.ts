import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  BASE_FOV,
  insetView,
  nearbyTouchHit,
  ROOM_NEAR_MAX,
  ROOM_NEAR_MIN,
  roomNear,
  roomShot,
} from './frame';

describe('nearbyTouchHit', () => {
  it('uses the nearer target even when it is opposite the first compass direction', () => {
    const hit = nearbyTouchHit(0, 0, 400, 800, (x, y) => {
      if (Math.abs(y) > 0.005) return null;
      if (x < -0.015) return 'near-left';
      if (x >= 0.04) return 'far-right';
      return null;
    });
    expect(hit).toBe('near-left');
  });

  it('scales the radius in CSS pixels and does not probe off-screen', () => {
    expect(nearbyTouchHit(0, 0, 400, 800, (_, y) => (y >= 0.039 ? 'above' : null))).toBe('above');
    expect(nearbyTouchHit(0, 0, 400, 800, (_, y) => (y > 0.041 ? 'too-far' : null))).toBeNull();
    expect(nearbyTouchHit(1, 0, 400, 800, (x) => (x > 1 ? 'off-screen' : null))).toBeNull();
  });
});

describe('insetView', () => {
  it('keeps pixels square: visible frustum width / pixel width equals height ratio', () => {
    const w = 1600;
    const h = 900;
    const v = insetView(w, h, 400);
    // Three.js shows the slice [offsetX, offsetX + w] of a frustum whose width is aspect * height.
    const visibleFrustumWidth = v.aspect * (w / v.fullWidth);
    expect(visibleFrustumWidth / w).toBeCloseTo(1 / h);
    expect(v.offsetX).toBe(400);
  });

  it('is the plain screen aspect without an inset and ignores negative insets', () => {
    expect(insetView(1280, 720, 0).aspect).toBeCloseTo(1280 / 720);
    expect(insetView(1280, 720, -50).offsetX).toBe(0);
  });
});

describe('roomNear', () => {
  it('keeps the near plane far (depth precision on the sill) until the camera nears a globe', () => {
    expect(roomNear(Infinity, 0.2)).toBe(ROOM_NEAR_MAX);
    expect(roomNear(4.5, 0.2)).toBe(ROOM_NEAR_MAX);
    expect(roomNear(0.3, 0.2)).toBeCloseTo(0.05);
    expect(roomNear(0.21, 0.2)).toBe(ROOM_NEAR_MIN);
    expect(roomNear(0.05, 0.2)).toBe(ROOM_NEAR_MIN);
  });
});

describe('roomShot', () => {
  const base = {
    position: new Vector3(0.55, 1.6, 2.3),
    target: new Vector3(-0.35, 1.05, -1.5),
    fov: BASE_FOV,
  };

  it('is the modelled shot on a wide screen, swaying with the pointer', () => {
    const shot = roomShot(base, { aspect: 16 / 9, height: 1080, stacked: false }, { x: 1, y: -1 });
    expect(shot.fov).toBe(BASE_FOV);
    expect(shot.position.toArray()).toEqual([0.55 + 0.08, 1.6 - 0.04, 2.3]);
    expect(shot.target.equals(base.target)).toBe(true);
  });

  it('pulls back and widens for a phone in portrait', () => {
    const shot = roomShot(base, { aspect: 412 / 915, height: 915, stacked: true }, { x: 0, y: 0 });
    expect(shot.position.distanceTo(base.target)).toBeGreaterThan(
      base.position.distanceTo(base.target) * 1.4,
    );
    expect(shot.fov).toBe(90);
  });
});
