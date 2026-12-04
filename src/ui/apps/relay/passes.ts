// Reach count for Pass It On (spec 03 task 8). This device can only know what it did itself, so it
// counts its own passes (sound sends and printed posters) per page, kept in localStorage. Nothing
// leaves the device. Downstream reach is an estimate from the Haunted City model, labelled as such.

export type PassKind = 'sound' | 'poster';
export interface Passes {
  readonly sound: number;
  readonly poster: number;
}
const KEY = 'gs.relay.passes';

function store(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function parsePasses(raw: string | null): Record<string, Passes> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== 'object') return {};
    const out: Record<string, Passes> = {};
    for (const [k, p] of Object.entries(v as Record<string, unknown>)) {
      const o = p as Partial<Passes> | null;
      const sound = Number.isInteger(o?.sound) && o!.sound! >= 0 ? o!.sound! : 0;
      const poster = Number.isInteger(o?.poster) && o!.poster! >= 0 ? o!.poster! : 0;
      if (/^[1-8][0-9]{2}$/.test(k)) out[k] = { sound, poster };
    }
    return out;
  } catch {
    return {};
  }
}

export function addPass(all: Record<string, Passes>, page: number, kind: PassKind): Record<string, Passes> {
  const cur = all[String(page)] ?? { sound: 0, poster: 0 };
  return { ...all, [String(page)]: { ...cur, [kind]: cur[kind] + 1 } };
}

export function passesFor(page: number, s: Storage | null = store()): Passes {
  return parsePasses(s?.getItem(KEY) ?? null)[String(page)] ?? { sound: 0, poster: 0 };
}

export function recordPass(page: number, kind: PassKind, s: Storage | null = store()): void {
  if (!s) return;
  try {
    s.setItem(KEY, JSON.stringify(addPass(parsePasses(s.getItem(KEY)), page, kind)));
  } catch {
    /* storage full or blocked: the count is a nicety, never an error */
  }
}

/** Scale a model run's reached count to the town's 2,000 residents, rounded to the nearest 10. */
export function estimateReach(reached: number, modelPopulation: number, town = 2000): number {
  if (modelPopulation <= 0) return 0;
  return Math.round(((Math.max(0, Math.min(reached, modelPopulation)) / modelPopulation) * town) / 10) * 10;
}
