import type { Simulation } from '../sim/simulation';

export interface TestApi {
  readonly state: string;
  readonly sim: Simulation;
  teleport(x: number, z: number): void;
}

declare global {
  interface Window {
    __game?: TestApi;
  }
}

export function debugEnabled(params: URLSearchParams): boolean {
  return import.meta.env.DEV || params.get('debug') === '1';
}

/** Exposed in dev and with ?debug=1 (also in the published build) for tests and testers. */
export function installTestApi(api: TestApi): void {
  window.__game = api;
}
