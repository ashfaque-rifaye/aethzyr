// Shelters from a signed page (P310): "OPEN North School Gym: pets welcome" plus indented detail rows.
import { visibleText } from '../../../core/page/model.ts';
import type { Page } from '../../../core/page/model.ts';
import { nearestLandmark } from '../../../core/sim/world.ts';
import type { World } from '../../../core/sim/world.ts';

export type ShelterStatus = 'OPEN' | 'FULL' | 'SHUT';

export interface Shelter {
  readonly status: ShelterStatus;
  readonly name: string;
  readonly details: string;
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

export function shelters(page: Page | null | undefined): Shelter[] {
  if (!page || !('rows' in page.body)) return [];
  const out: { status: ShelterStatus; name: string; details: string }[] = [];
  let open = false;
  for (const row of page.body.rows) {
    const text = visibleText(row) ?? '';
    const match = /^\s*(OPEN|FULL|SHUT)\s+([^:,]+)[:,]?\s*(.*)$/.exec(text);
    const last = out.at(-1);
    if (match) {
      out.push({ status: match[1] as ShelterStatus, name: tidy(match[2]!), details: tidy(match[3] ?? '') });
      open = true;
    } else if (open && last && /^\s{3,}\S/.test(text)) {
      last.details = tidy(`${last.details} ${text}`);
    } else {
      open = false;
    }
  }
  return out;
}

/** Where to pin a shelter on the demo map: the shelter node for a gym, else the landmark sharing a word with its name. */
export function pinFor(world: World, shelter: Shelter, index: number): { x: number; y: number } {
  if (/gym/i.test(shelter.name)) return world.shelter;
  const words = shelter.name.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  const landmark = world.landmarks.find((l) => words.some((w) => l.name.toLowerCase().includes(w)));
  if (landmark) return landmark;
  const fallback = nearestLandmark(world, 380, 110 + index * 40);
  return { x: fallback.x + 20, y: fallback.y - 20 };
}
