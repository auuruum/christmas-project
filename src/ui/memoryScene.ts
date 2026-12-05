import { createRng } from '../core/rng';
import { t, type StringKey } from '../i18n';

export interface MemoryDef {
  title: StringKey;
  lines: readonly StringKey[];
  draw(g: CanvasRenderingContext2D, w: number, h: number): void;
}

/**
 * The memory scene after a globe (docs/ISTORIJA.md K4): an illustration and a few lines of the
 * secret from 50 years ago. Placeholder art is painted on a canvas; real scenes can replace it.
 */
export class MemoryScene {
  private readonly root = el('div', 'memory');
  private readonly canvas = document.createElement('canvas');
  private readonly title = el('h2');
  private readonly text = el('div', 'memory-text');
  private readonly button = document.createElement('button');
  private onClose: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    const card = el('div', 'memory-card');
    this.canvas.className = 'memory-art';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.button.type = 'button';
    this.button.className = 'memory-continue';
    this.button.textContent = t('memory.continue');
    this.button.addEventListener('click', () => {
      this.close();
    });
    card.append(this.canvas, this.title, this.text, this.button);
    this.root.append(card);
    parent.append(this.root);
    this.root.setAttribute('aria-labelledby', 'memory-title');
    this.title.id = 'memory-title';
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  show(def: MemoryDef, onClose: () => void): void {
    this.onClose = onClose;
    this.title.textContent = t(def.title);
    this.text.replaceChildren(
      ...def.lines.map((key) => {
        const p = el('p');
        p.textContent = t(key);
        return p;
      }),
    );
    this.canvas.width = 640;
    this.canvas.height = 360;
    const g = this.canvas.getContext('2d');
    if (g) def.draw(g, 640, 360);
    this.root.hidden = false;
    this.button.focus();
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    const done = this.onClose;
    this.onClose = null;
    done?.();
  }
}

/** Globe 1, the forest: a small green child on a nameless icy mountain looks at a far star. */
export const MEMORY_FOREST: MemoryDef = {
  title: 'memory.forest.title',
  lines: ['memory.forest.line1', 'memory.forest.line2', 'memory.forest.line3'],
  draw(g, w, h) {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0d1430');
    sky.addColorStop(1, '#2b3a66');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    const rng = createRng(0x50).fork('memory-forest');
    g.fillStyle = '#dfe8ff';
    for (let i = 0; i < 90; i++) {
      g.globalAlpha = rng.range(0.3, 0.9);
      g.fillRect(rng.range(0, w), rng.range(0, h * 0.6), 1.5, 1.5);
    }
    g.globalAlpha = 1;
    // The Guiding Star, far to the right, with its light falling elsewhere.
    const sx = w * 0.8;
    const sy = h * 0.2;
    const glow = g.createRadialGradient(sx, sy, 0, sx, sy, 70);
    glow.addColorStop(0, 'rgba(255, 244, 214, 0.95)');
    glow.addColorStop(1, 'rgba(255, 244, 214, 0)');
    g.fillStyle = glow;
    g.fillRect(sx - 70, sy - 70, 140, 140);
    star(g, sx, sy, 14, 6, '#fff4d6');
    g.fillStyle = 'rgba(255, 244, 214, 0.12)';
    g.beginPath();
    g.moveTo(sx - 4, sy);
    g.lineTo(w * 0.98, h);
    g.lineTo(w * 0.62, h);
    g.closePath();
    g.fill();
    // The icy mountain on the left, in the dark.
    g.fillStyle = '#3c4a6b';
    g.beginPath();
    g.moveTo(0, h);
    g.lineTo(0, h * 0.45);
    g.lineTo(w * 0.22, h * 0.28);
    g.lineTo(w * 0.36, h * 0.5);
    g.lineTo(w * 0.52, h);
    g.closePath();
    g.fill();
    g.fillStyle = '#5a6a8f';
    g.beginPath();
    g.moveTo(w * 0.15, h * 0.33);
    g.lineTo(w * 0.22, h * 0.28);
    g.lineTo(w * 0.29, h * 0.38);
    g.lineTo(w * 0.22, h * 0.36);
    g.closePath();
    g.fill();
    // The small green child, sitting on a ledge, looking at the star.
    const cx = w * 0.3;
    const cy = h * 0.47;
    g.fillStyle = '#4a6a24';
    g.beginPath();
    g.ellipse(cx, cy, 9, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(cx + 3, cy - 16, 7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e9e1c8';
    g.fillRect(cx + 6, cy - 18, 2, 2);
    // Snowy foreground and a few firs.
    g.fillStyle = '#c9d6ea';
    g.beginPath();
    g.moveTo(0, h);
    g.quadraticCurveTo(w * 0.5, h * 0.78, w, h * 0.88);
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    g.fillStyle = '#1f3d36';
    for (const [x, s] of [
      [0.58, 1],
      [0.64, 0.7],
      [0.9, 1.2],
    ] as const) {
      g.beginPath();
      g.moveTo(w * x, h * 0.86 - 60 * s);
      g.lineTo(w * x - 18 * s, h * 0.9);
      g.lineTo(w * x + 18 * s, h * 0.9);
      g.closePath();
      g.fill();
    }
  },
};

function star(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r1: number,
  r2: number,
  c: string,
): void {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? r1 : r2;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
}

function el(tag: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}
