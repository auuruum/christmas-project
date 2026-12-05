import { isQualityLevel, type QualityLevel } from '../render/quality';

type MenuPreference = 'sound' | 'vibration';
type StorageKey = MenuPreference | 'volume' | 'quality';
const DEFAULT_VOLUME = 25;

function readValue(name: StorageKey): string | null {
  try {
    return localStorage.getItem(`kaledos.menu.${name}`);
  } catch {
    return null;
  }
}

function writeValue(name: StorageKey, value: string): void {
  try {
    localStorage.setItem(`kaledos.menu.${name}`, value);
  } catch {
    // The preference still works for the current page when storage is disabled.
  }
}

export function readMenuPreference(name: MenuPreference, fallback: boolean): boolean {
  const value = readValue(name);
  return value === 'on' ? true : value === 'off' ? false : fallback;
}

export function writeMenuPreference(name: MenuPreference, enabled: boolean): void {
  writeValue(name, enabled ? 'on' : 'off');
}

export function readMenuVolume(): number {
  const saved = readValue('volume');
  if (saved !== null && /^\d{1,3}$/.test(saved) && Number(saved) <= 100) return Number(saved);
  // Preserve the mute choice from public preview builds that used a checkbox.
  return readMenuPreference('sound', true) ? DEFAULT_VOLUME : 0;
}

export function writeMenuVolume(percent: number): void {
  writeValue('volume', String(percent));
}

/** The chosen graphics profile, or null before the first-run FPS probe has picked one. */
export function readQuality(): QualityLevel | null {
  const saved = readValue('quality');
  return isQualityLevel(saved) ? saved : null;
}

export function writeQuality(level: QualityLevel): void {
  writeValue('quality', level);
}
