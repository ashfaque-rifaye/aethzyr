// Teletext page view: real text in a 40-column grid (never a canvas). Mosaic blocks are aria-hidden.
import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { PALETTE } from '../../core/page/model.ts';
import type { Cell, Color, Page } from '../../core/page/model.ts';
import { render } from '../../core/page/render.ts';
import './teletext.css';

interface Run {
  readonly text: string;
  readonly fg: Color;
  readonly bg: Color;
  readonly mosaic: boolean;
}

const isMosaic = (ch: string) => {
  const cp = ch.codePointAt(0) ?? 0;
  return cp >= 0x2580 && cp <= 0x259f;
};

function runs(row: readonly Cell[]): Run[] {
  const out: Run[] = [];
  for (const cell of row) {
    const mosaic = isMosaic(cell.ch);
    const last = out.at(-1);
    if (last && last.fg === cell.fg && last.bg === cell.bg && last.mosaic === mosaic) {
      out[out.length - 1] = { ...last, text: last.text + cell.ch };
    } else {
      out.push({ text: cell.ch, fg: cell.fg, bg: cell.bg, mosaic });
    }
  }
  return out;
}

/**
 * Dimmed colours for stale pages. Every pair is at least 4.5:1: #c0c0c0 on black 11.6:1,
 * #c0c0c0 on #3a3a3a 6.3:1, black on #a0a0a0 8.0:1.
 */
export function dimColors(fg: Color, bg: Color): { color: string; background: string } {
  if (fg === 'k') return { color: '#000000', background: '#a0a0a0' };
  return { color: '#c0c0c0', background: bg === 'k' ? '#000000' : '#3a3a3a' };
}

export interface TeletextPageProps {
  readonly page: Page;
  /** Font size in px. 40 columns of VT323 are about 20 em wide. */
  readonly size?: number;
  /** Stale pages and pages for other areas are dimmed, never hidden. */
  readonly dim?: boolean;
}

export function TeletextPage({ page, size = 18, dim = false }: TeletextPageProps) {
  const grid = useMemo(() => render(page), [page]);
  const style = { '--tt-size': `${size}px` } as CSSProperties;
  return (
    <div
      className={`teletext${dim ? ' teletext--dim' : ''}`}
      style={style}
      role="document"
      aria-label={`Page ${page.header.page}: ${page.header.title}`}
      lang={page.header.lang}
    >
      {grid.map((row, r) => (
        <div className="tt-row" key={r}>
          {runs(row).map((run, i) => (
            <span
              key={i}
              style={dim ? dimColors(run.fg, run.bg) : { color: PALETTE[run.fg], background: PALETTE[run.bg] }}
              aria-hidden={run.mosaic || undefined}
            >
              {run.text}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
