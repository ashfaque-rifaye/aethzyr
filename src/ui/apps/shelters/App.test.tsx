import { describe, expect, it } from 'vitest';
import { demoWorld } from '../../../core/sim/world.ts';
import { pinFor } from './model.ts';

describe('Shelters', () => {
  it('pins each shelter to the matching place on the demo map', () => {
    const world = demoWorld();
    expect(pinFor(world, { status: 'OPEN', name: 'North School Gym', details: '' }, 0)).toEqual(world.shelter);
    const hall = pinFor(world, { status: 'OPEN', name: 'St Brendan Hall', details: '' }, 1);
    expect(world.landmarks.find((l) => l.name === 'St Brendan Hall')).toMatchObject(hall);
    const other = pinFor(world, { status: 'FULL', name: 'Library basement', details: '' }, 2);
    expect(other.x).toBeGreaterThan(0);
    expect(other.y).toBeGreaterThan(0);
  });
});
