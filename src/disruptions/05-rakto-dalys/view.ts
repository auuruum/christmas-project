import * as THREE from 'three';
import { t } from '../../i18n';
import { disposeTree } from '../../render/dispose';
import { loadModels } from '../../render/kit';
import type { RuleContext } from '../../rules/rule';
import { heightAt } from '../../world/height';
import { KEY_PARTS, type GateLayout } from './logic';

export function showGate(
  ctx: RuleContext,
  layout: GateLayout,
  has: (i: number) => boolean,
  count: () => number,
): void {
  const view = ctx.view;
  if (!view) return;
  const root = new THREE.Group();
  root.name = 'Key_Gate';
  view.addToWorld(root);
  let alive = true;
  ctx.own(() => {
    alive = false;
    disposeTree(root);
  });
  view.addIndicator({
    id: 'key-parts',
    text: () =>
      count() === KEY_PARTS
        ? t('hud.keyGateOpen')
        : t('hud.keyParts', { n: count(), total: KEY_PARTS }),
    visible: () => true,
  });
  let door: THREE.Object3D | null = null;
  const parts: THREE.Group[] = [];
  void loadModels(import.meta.env.BASE_URL).then(
    ({ kit }) => {
      if (!alive) return;
      const gate = kit.compact('Gate', ['Gate_Door']);
      const { x, z, dirX, dirZ, kind } = layout.gate;
      gate.position.set(x, heightAt(ctx.world, x, z), z);
      gate.rotation.y = Math.atan2(dirX, dirZ);
      if (kind === 'door') gate.scale.x = 1.75;
      door = gate.getObjectByName('Gate_Door') ?? null;
      root.add(gate);
      layout.parts.forEach((p, i) => {
        const part = kit.compact(`Key_Part_${i + 1}`);
        part.position.set(p.x, heightAt(ctx.world, p.x, p.z) + 0.12, p.z);
        part.scale.setScalar(1.7);
        part.visible = !has(i);
        parts.push(part);
        root.add(part);
      });
    },
    () => {
      // The app reports a failed kit load; the simulation still owns the gate and keys.
    },
  );
  view.onFrame(() => {
    if (door && count() === KEY_PARTS) door.visible = false;
    parts.forEach((part, i) => {
      part.visible = !has(i);
      part.rotation.y = ctx.clock.time * 2 + i;
    });
  });
}
