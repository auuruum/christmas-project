import type { GlobeTheme } from '../globe/defs';

export const SAVE_KEY = 'supurtytos-kaledos.save.v1';

/** What survives a reload (PLAN §3.21): which globes are done. */
export interface SaveData {
  version: 1;
  completed: GlobeTheme[];
}

const THEMES: readonly GlobeTheme[] = ['forest', 'lakes', 'bridges', 'cave'];

export function emptySave(): SaveData {
  return { version: 1, completed: [] };
}

/** Reads the save; anything missing, broken or from another version gives an empty one. */
export function parseSave(raw: string | null): SaveData {
  if (!raw) return emptySave();
  try {
    const data = JSON.parse(raw) as Partial<SaveData> | null;
    if (data?.version !== 1 || !Array.isArray(data.completed)) return emptySave();
    const completed = THEMES.filter((t) => data.completed?.includes(t));
    return { version: 1, completed };
  } catch {
    return emptySave();
  }
}

export function withCompleted(save: SaveData, theme: GlobeTheme): SaveData {
  if (save.completed.includes(theme)) return save;
  return { version: 1, completed: THEMES.filter((t) => t === theme || save.completed.includes(t)) };
}

export function loadSave(storage: Pick<Storage, 'getItem'> | null = safeStorage()): SaveData {
  try {
    return parseSave(storage?.getItem(SAVE_KEY) ?? null);
  } catch {
    return emptySave();
  }
}

export function storeSave(
  save: SaveData,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Private mode or full storage: the progress still holds for this page.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
