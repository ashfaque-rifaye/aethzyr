// mulberry32: a tiny seeded PRNG. The state is a plain uint32, so it lives inside the sim state
// and every run with the same seed is identical.
export function nextRandom(state: number): { value: number; state: number } {
  const s = (state + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: s };
}

/** A mutable view for use inside one step: draw numbers, then store `.state` back. */
export class Rng {
  state: number;
  constructor(seed: number) {
    this.state = seed >>> 0;
  }
  next(): number {
    const { value, state } = nextRandom(this.state);
    this.state = state;
    return value;
  }
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
}
