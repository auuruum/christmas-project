import type { RuleDef } from '../rules/rule';
import klampiosPusnys from './01-klampios-pusnys';

/** Every Grinch disruption, in day order. */
export const DISRUPTIONS: readonly RuleDef[] = [klampiosPusnys];
