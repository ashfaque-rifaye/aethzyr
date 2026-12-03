// Receiver settings chosen in Setup: the area and the language. They are stored on this device only
// (localStorage) and never sent anywhere. The area is a district picked from a list, never a location.
import { useSyncExternalStore } from 'react';
import { LANGS } from '../../core/page/model.ts';
import type { Lang } from '../../core/page/model.ts';

export const AREAS = ['RIVERSIDE', 'NORTH', 'CENTRE', 'EAST'] as const;

export interface Settings {
  readonly area: string;
  readonly lang: Lang;
  /** Setup has been finished at least once. */
  readonly setupDone: boolean;
}

export const DEFAULT_SETTINGS: Settings = { area: 'RIVERSIDE', lang: 'en', setupDone: false };
const KEY = 'ghost-signal.settings';
const listeners = new Set<() => void>();
let current: Settings | null = null;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Accept only known values, so a damaged entry falls back to the defaults. */
export function parseSettings(text: string | null): Settings {
  if (!text) return DEFAULT_SETTINGS;
  try {
    const raw = JSON.parse(text) as Partial<Record<keyof Settings, unknown>>;
    return {
      area: typeof raw.area === 'string' && (AREAS as readonly string[]).includes(raw.area) ? raw.area : DEFAULT_SETTINGS.area,
      lang: typeof raw.lang === 'string' && (LANGS as readonly string[]).includes(raw.lang) ? (raw.lang as Lang) : DEFAULT_SETTINGS.lang,
      setupDone: raw.setupDone === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function getSettings(): Settings {
  current ??= parseSettings(storage()?.getItem(KEY) ?? null);
  return current;
}

export function saveSettings(patch: Partial<Settings>): void {
  current = { ...getSettings(), ...patch };
  try {
    storage()?.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode or a full disk: keep the setting for this session only.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, getSettings);
}

/** This receiver's area: pages for other areas are dimmed and marked "not your area". */
export function myArea(): string {
  return getSettings().area;
}
