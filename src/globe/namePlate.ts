import * as THREE from 'three';

/** Paints the globe's name onto the brass plate of the pedestal (engraved dark letters). */
export function paintNamePlate(plate: THREE.Mesh, text: string): void {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f3d98a');
  g.addColorStop(0.45, '#c9a24a');
  g.addColorStop(1, '#8f6d24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(70, 45, 10, 0.7)';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  let size = 58;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  do {
    ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
    size -= 2;
  } while (ctx.measureText(text).width > w - 60 && size > 20);
  ctx.fillStyle = 'rgba(255, 240, 200, 0.55)';
  ctx.fillText(text, w / 2 + 1.5, h / 2 + 2.5);
  ctx.fillStyle = '#3b2708';
  ctx.fillText(text, w / 2, h / 2 + 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  // glTF UVs start at the top left (v down), like the canvas: no flip, or the text is upside down.
  tex.flipY = false;
  tex.anisotropy = 4;
  plate.material = new THREE.MeshStandardMaterial({
    map: tex,
    metalness: 0.55,
    roughness: 0.4,
  });
}
