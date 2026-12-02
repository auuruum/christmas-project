import { lt, type StringKey } from './lt';

export type { StringKey };

const table: Record<StringKey, string> = lt;

export function t(key: StringKey, params?: Record<string, string | number>): string {
  const s = table[key];
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
}
