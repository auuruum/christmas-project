import { DT } from '../core/loop';

export interface SimClock {
  readonly tick: number;
  readonly time: number;
}

export class MutableClock implements SimClock {
  tick = 0;

  get time(): number {
    return this.tick * DT;
  }
}
