import { describe, expect, it } from 'vitest';
import { check, fitsOneFrame } from '../../../core/relay/radiogram.ts';
import { shelters } from '../shelters/model.ts';
import { SAMPLE_WORDS, shorten } from './model.ts';

const P310_ROWS = [
  '^w P310 CIVPROT',
  '^g OPEN ^wNorth School Gym: pets welcome',
  '^w      Uphill on Hill Road, past the',
  '^w      water tower. 180 beds.',
  '^g OPEN ^wSt Brendan Hall, Church Street',
  '^w      60 beds, hot food.',
  '^y FULL ^wLibrary basement',
  '^c Bring: ID, medicines.',
];

describe("I'm Safe", () => {
  it('reads the shelters from the signed page, with their detail rows', () => {
    const list = shelters({ header: {} as never, body: { rows: P310_ROWS } });
    expect(list.map((s) => [s.status, s.name])).toEqual([
      ['OPEN', 'North School Gym'],
      ['OPEN', 'St Brendan Hall'],
      ['FULL', 'Library basement'],
    ]);
    expect(list[0]?.details).toBe('pets welcome Uphill on Hill Road, past the water tower. 180 beds.');
  });

  it("shortens the person's words into a radiogram that fits one frame", () => {
    const text = shorten(SAMPLE_WORDS, ['North School Gym', 'St Brendan Hall'], ['NEED WATER']);
    expect(text).toBe('ALL SAFE X AT NORTH SCHOOL GYM X WITH DOG X BATTERY LOW X WILL CALL TOMORROW X NEED WATER');
    expect(check(text)).toBe(20);
    expect(fitsOneFrame(text)).toBe(true);
    expect(fitsOneFrame(shorten('help '.repeat(80), []))).toBe(true);
  });
});
