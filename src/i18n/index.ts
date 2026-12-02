import { lt, type StringKey } from './lt';

export type { StringKey };

const table: Record<StringKey, string> = lt;

export function format(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : m,
  );
}

export function t(key: StringKey, params?: Record<string, string | number>): string {
  return format(table[key], params);
}
