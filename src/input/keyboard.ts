const UP = new Set(['KeyW', 'ArrowUp']);
const DOWN = new Set(['KeyS', 'ArrowDown']);
const LEFT = new Set(['KeyA', 'ArrowLeft']);
const RIGHT = new Set(['KeyD', 'ArrowRight']);

export type KeyAction = 'rotateLeft' | 'rotateRight';

/** Screen-space axes from the keyboard; x right, y up. */
export class KeyboardInput {
  private readonly held = new Set<string>();
  private readonly pressed: KeyAction[] = [];

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      this.held.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyQ') this.pressed.push('rotateLeft');
      if (e.code === 'KeyE') this.pressed.push('rotateRight');
    });
    target.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
    });
    target.addEventListener('blur', () => {
      this.held.clear();
    });
  }

  axes(): { x: number; y: number } {
    const any = (set: Set<string>): number => ([...set].some((c) => this.held.has(c)) ? 1 : 0);
    return { x: any(RIGHT) - any(LEFT), y: any(UP) - any(DOWN) };
  }

  /** Edge-triggered actions since the last call. */
  drain(): KeyAction[] {
    return this.pressed.splice(0);
  }
}
