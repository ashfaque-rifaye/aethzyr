// Setup (designs/retro-os/OS98Setup): the first-run wizard's steps and our own test card.
// The card is an original design: Teletext colour bars, eight grey steps, two finder squares and
// the ghost. It is not based on any broadcaster's test card.
import type { Lang } from '../../../core/page/model.ts';

export type StepId = 'area' | 'lang' | 'card' | 'drill';

export const STEPS: readonly { readonly id: StepId; readonly label: string }[] = [
  { id: 'area', label: 'Area' },
  { id: 'lang', label: 'Language' },
  { id: 'card', label: 'Test card' },
  { id: 'drill', label: 'Practice drill' },
];

export const AREA_NAMES: Readonly<Record<string, string>> = { RIVERSIDE: 'Riverside', NORTH: 'North', CENTRE: 'Centre', EAST: 'East' };
export const LANG_NAMES: Readonly<Record<Lang, string>> = { en: 'English', es: 'Español', fr: 'Français' };

/** The eight Teletext colours, in the order of the bars: white, yellow, cyan, green, magenta, red, blue, black. */
export const COLOUR_BARS = ['#ffffff', '#ffff00', '#00ffff', '#00ff00', '#ff00ff', '#ff0000', '#0000ff', '#000000'] as const;

/** Eight evenly spaced grey steps from black to white. A screen that shows all eight can show every page. */
export const GREY_STEPS: readonly string[] = Array.from({ length: 8 }, (_, i) => {
  const v = Math.round((i * 255) / 7)
    .toString(16)
    .padStart(2, '0');
  return `#${v}${v}${v}`;
});

/** ✓ for finished steps, ▸ for the current one, ○ for the rest. */
export function stepMark(index: number, current: number): '✓' | '▸' | '○' {
  return index < current ? '✓' : index === current ? '▸' : '○';
}

/** The design's deep link opens on the test card, with area and language already chosen. */
export function firstStep(screen: string | null | undefined): number {
  return screen === 'OS98Setup' ? STEPS.findIndex((s) => s.id === 'card') : 0;
}
