import { describe, expect, it } from 'vitest';
import type { PageHeader } from '../../../core/page/model.ts';
import { freshLine, parsePageInput, shouldDim, sizeLine } from './model.ts';

const header: PageHeader = {
  page: 300,
  title: 'Flood warning',
  area: 'RIVERSIDE',
  event: 'FLW',
  issued: 1_793_455_320,
  expires: 1_793_455_320 + 12 * 3600,
  issuer: 'CIVPROT',
  kid: '6e971fb8',
  lang: 'en',
  edition: 1,
  demo: true,
};

describe('receiver model', () => {
  it('compares the page size with a typical web page', () => {
    expect(sizeLine(1047)).toBe('1,047 B · about 1,910× smaller than a typical 2 MB web page');
  });

  it('dims stale pages and pages for other areas, but never hides them', () => {
    expect(shouldDim(header, header.issued + 60, 'RIVERSIDE')).toBe(false);
    expect(shouldDim(header, header.expires, 'RIVERSIDE')).toBe(true);
    expect(shouldDim(header, header.issued + 60, 'HILLTOP')).toBe(true);
    expect(freshLine(header, header.expires + 1, 'RIVERSIDE')).toContain('STALE since 02:02');
  });

  it('accepts three-digit page numbers 100–899 only', () => {
    expect(parsePageInput('300')).toBe(300);
    expect(parsePageInput('099')).toBeNull();
    expect(parsePageInput('900')).toBeNull();
    expect(parsePageInput('3a0')).toBeNull();
  });
});
