// Spec 06-retro-os-shell, Property 5: reduced motion. With the Plain mood or prefers-reduced-motion,
// the real shell components render no scanlines, no static and no moving rewind, and the only CSS
// that moves for longer than 200 ms belongs to those effects.
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import fc from 'fast-check';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { BroadcastApp } from '../apps/broadcast/App.tsx';
import { SignalLostApp } from '../apps/signallost/App.tsx';
import { testEdition, testPage } from '../apps/test-edition.ts';
import type { AppCtx } from '../apps/types.ts';
import { Intro } from './Intro.tsx';
import { CALM_MAX_MS, EFFECT_CLASSES, isCalm } from './motion.ts';
import { Rewind } from './Tapes.tsx';
import type { TapeId } from './Tapes.tsx';
import { VhsFrame } from './VhsFrame.tsx';
import type { Mood } from './VhsFrame.tsx';

const realMatchMedia = window.matchMedia;
afterEach(() => {
  cleanup();
  window.matchMedia = realMatchMedia;
});

/** Pretend the operating system's reduce-motion setting is on or off. */
function reducedMotion(on: boolean): void {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes('prefers-reduced-motion: reduce'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

let ctx: AppCtx = { edition: null, now: 1_793_457_000, variant: 'p8', openPage: () => undefined, openApp: () => undefined, close: () => undefined };
beforeAll(async () => {
  // A small signed edition, so Ghost Broadcast has pages for its carousel and ticker.
  const { edition } = await testEdition((kid) => [testPage(100, kid, 'Index', ['^w P100', '^w Index']), testPage(300, kid, 'Flood warning', ['^w P300', '^R FLOOD WARNING'])]);
  ctx = { ...ctx, edition };
});

function Screen({ mood, tape, from, frozen, lost, osd }: { mood: Mood; tape: string; from: TapeId; frozen: number | undefined; lost: boolean; osd: number }) {
  return (
    <>
      <VhsFrame tape={tape} mood={mood} osdLeft={osd} osdTop={osd}>
        {lost ? <SignalLostApp ctx={ctx} /> : <p>desktop</p>}
        {/* Ghost Broadcast on the news channel, whose ticker scrolls when not calm. */}
        <BroadcastApp ctx={ctx} initialChannel={2} />
      </VhsFrame>
      <Rewind from={from} to={from === 'A' ? 'B' : 'A'} mood={mood} frozenAt={frozen} onDone={() => undefined} />
      {/* The intro's first, full version: the one with the most effects. */}
      <Intro mood={mood} seen={false} onDone={() => undefined} />
    </>
  );
}

function effectsIn(container: HTMLElement): string[] {
  return EFFECT_CLASSES.filter((name) => container.querySelector(`.${name}`) !== null);
}

/** Every rule in a stylesheet, with @media and @supports opened up and @keyframes skipped. */
function cssRules(css: string): { selector: string; body: string }[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@(import|charset)[^;]*;/g, '');
  const rules: { selector: string; body: string }[] = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    const selector = text.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < text.length && depth > 0) {
      if (text[j] === '{') depth++;
      else if (text[j] === '}') depth--;
      j++;
    }
    const body = text.slice(open + 1, j - 1);
    if (selector.startsWith('@media') || selector.startsWith('@supports')) rules.push(...cssRules(body));
    else if (!selector.startsWith('@keyframes')) rules.push({ selector, body });
    i = j;
  }
  return rules;
}

/** The longest duration or delay, in ms, in a rule's animation and transition declarations. */
function longestMotionMs(body: string): number {
  let longest = 0;
  for (const declaration of body.matchAll(/(?:^|[;{\s])(animation|transition)(?:-duration|-delay)?\s*:\s*([^;}]+)/g)) {
    for (const time of declaration[2]!.matchAll(/(\d*\.?\d+)(ms|s)\b/g)) {
      longest = Math.max(longest, Number(time[1]) * (time[2] === 's' ? 1000 : 1));
    }
  }
  return longest;
}

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? cssFiles(path) : entry.name.endsWith('.css') ? [path] : [];
  });
}

describe('06-retro-os-shell · reduced motion', () => {
  it('the effects exist in the Haunted mood, so the checks below can see them', () => {
    reducedMotion(false);
    const { container } = render(<Screen mood="haunted" tape="GHOST OS 98" from="A" frozen={0.5} lost osd={20} />);
    const before = effectsIn(container);
    // Changing channel rolls the picture (and leaves the news channel's scrolling ticker behind).
    fireEvent.click(within(container).getByRole('button', { name: '1 · Teletext' }));
    const after = effectsIn(container);
    expect(EFFECT_CLASSES.filter((name) => before.includes(name) || after.includes(name))).toEqual([...EFFECT_CLASSES]);
  });

  it('06-retro-os-shell, Property 5: with the Plain mood or reduced motion, no scanlines, static, flicker or moving rewind is rendered (frame, rewind, Signal Lost, intro), and nothing is animated inline', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.record({ mood: fc.constant<Mood>('plain'), reduced: fc.boolean() }),
          fc.record({ mood: fc.constantFrom<Mood>('haunted', 'plain'), reduced: fc.constant(true) }),
        ),
        fc.string({ maxLength: 24 }),
        fc.constantFrom<TapeId>('A', 'B'),
        fc.option(fc.double({ min: 0, max: 1, noNaN: true }), { nil: undefined }),
        fc.boolean(),
        fc.integer({ min: 0, max: 400 }),
        ({ mood, reduced }, tape, from, frozen, lost, osd) => {
          reducedMotion(reduced);
          expect(isCalm(mood, reduced)).toBe(true);
          const { container, unmount } = render(<Screen mood={mood} tape={tape} from={from} frozen={frozen} lost={lost} osd={osd} />);
          try {
            expect(effectsIn(container)).toEqual([]);
            // A channel change on Ghost Broadcast must not roll the picture either.
            fireEvent.click(within(container).getByRole('button', { name: '1 · Teletext' }));
            expect(effectsIn(container)).toEqual([]);
            for (const el of container.querySelectorAll<HTMLElement>('[style]')) expect(el.getAttribute('style') ?? '').not.toMatch(/animation|transition/);
          } finally {
            unmount();
          }
        },
      ),
      { numRuns: 60 },
    );
  });

  it('the intro title flickers at most 3 times a second (safety.md)', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'ui', 'shell', 'intro.css'), 'utf8');
    const rule = /\.intro-flicker\s*\{[^}]*animation:\s*intro-flicker\s+([\d.]+)s/.exec(css);
    const frames = /@keyframes intro-flicker\s*\{([\s\S]*?)\n\}/.exec(css);
    expect(rule && frames).toBeTruthy();
    const seconds = Number(rule?.[1]);
    const dips = (frames?.[1]?.match(/opacity:\s*0\.\d+/g) ?? []).length;
    expect(dips).toBeGreaterThan(0);
    expect(dips / seconds).toBeLessThanOrEqual(3);
  });

  it(`06-retro-os-shell, Property 5 (CSS): every animation or transition longer than ${CALM_MAX_MS} ms belongs to an effect a calm shell never renders`, () => {
    // Vitest runs from the repo root (under jsdom, import.meta.url is not a file URL).
    const files = cssFiles(join(process.cwd(), 'src', 'ui'));
    expect(files.length).toBeGreaterThan(5);
    const long = files.flatMap((file) =>
      cssRules(readFileSync(file, 'utf8'))
        .filter((rule) => longestMotionMs(rule.body) > CALM_MAX_MS)
        .map((rule) => ({ file, selector: rule.selector })),
    );
    // The check is not vacuous: the rewind's own animations are longer than 200 ms.
    expect(long.length).toBeGreaterThan(0);
    for (const { file, selector } of long) {
      const ok = selector.split(',').every((part) => EFFECT_CLASSES.some((name) => new RegExp(`\\.${name}(?![\\w-])`).test(part)));
      expect(ok, `${file}: "${selector}" moves for longer than ${CALM_MAX_MS} ms but is not a calm-hidden effect`).toBe(true);
    }
  });
});
