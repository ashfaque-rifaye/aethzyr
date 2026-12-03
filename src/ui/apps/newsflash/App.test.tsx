import { describe, expect, it } from 'vitest';
import { layout } from './model.ts';

describe('Seal Inspector', () => {
  it('splits a telegram into fields that cover every byte, with the 64-byte signature last', () => {
    const bytes = new Uint8Array(137);
    bytes[15] = 9;
    const fields = layout(bytes);
    expect(fields.reduce((sum, f) => sum + f.length, 0)).toBe(137);
    expect(fields.at(-1)).toMatchObject({ name: 'P-256 signature', offset: 73, length: 64 });
    expect(fields.find((f) => f.name === 'text')?.length).toBe(137 - 16 - 9 - 64);
  });
});
