// Haunted City blackout simulator. Pure and seeded: step(state) returns a new state, and the same
// seed and inputs always give the same run. Relaying uses the app's own relay rule (spec 03).
// Spec: .kiro/specs/04-haunted-city
import type { SignedPage } from '../page/model.ts';
import { MAX_HOPS, relayRule } from '../relay/mailbag.ts';
import type { Envelope, SealStatus } from '../relay/mailbag.ts';
import { Rng } from './prng.ts';
import { MAP_H, MAP_W, districtOf } from './world.ts';
import type { District, World } from './world.ts';

/** Fixed time step: 0.25 simulated seconds. */
export const DT_SECONDS = 0.25;
export const CHALLENGE_TICKS = 360; // 90 s
export const CHALLENGE_POSTERS = 3;
export const TOWER_COUNT = 14;

export interface SimConfig {
  readonly seed: number;
  readonly population: number;
  /** Share of residents with the app (0–1). */
  readonly appShare: number;
  /** Share of app users willing to relay (0–1). */
  readonly willingness: number;
  /** Seal checks on (normal) or off (teaching mode: forged pages spread in red). */
  readonly signed: boolean;
  readonly maxHops: number;
  /** Page lifetime in simulated seconds. */
  readonly pageLifetime: number;
  readonly carriers: { readonly sound: boolean; readonly qr: boolean };
}

export const DEFAULT_CONFIG: SimConfig = {
  seed: 2026,
  population: 2000,
  appShare: 0.8,
  willingness: 0.85,
  signed: true,
  maxHops: MAX_HOPS,
  pageLifetime: 6 * 3600,
  carriers: { sound: true, qr: true },
};

/** Model constants (map units; probabilities are per 0.25 s tick). Calibrated so phones alone fall short of 90% in 90 s. */
export const TUNING = {
  soundRange: 6,
  soundP: 0.12,
  shelterRange: 20,
  shelterP: 0.3,
  posterRange: 14,
  posterP: 0.25,
  forgedRange: 30,
  forgedP: 0.5,
  towerRange: 60,
  cellP: 0.004,
  towerDownMaxTicks: 120,
  radioShare: 0.34,
  radioTick: 40,
};
const SOUND_RANGE = TUNING.soundRange;
const SHELTER_RANGE = TUNING.shelterRange;
const POSTER_RANGE = TUNING.posterRange;
const FORGED_RANGE = TUNING.forgedRange;
const TOWER_RANGE = TUNING.towerRange;
const RADIO_TICK = TUNING.radioTick;
const CELL = 9;
const GRID_W = Math.ceil(MAP_W / CELL);
const GRID_H = Math.ceil(MAP_H / CELL);

export interface Agents {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly edge: Int32Array;
  readonly t: Float32Array;
  readonly dir: Int8Array;
  /** Tick the genuine page arrived, or -1 if still waiting. */
  readonly reachedAt: Int32Array;
  /** Hops of the copy this resident holds (0 = from the source, a poster or a tower). */
  readonly hops: Int8Array;
  /** Teaching mode only: accepted the forged page. */
  readonly forged: Uint8Array;
  /** Saw the forged page and rejected it (seal check). */
  readonly rejected: Uint8Array;
  /** Cell-only baseline: got the alert from a working tower. */
  readonly cell: Uint8Array;
}

export interface Constants {
  readonly speed: Float32Array;
  readonly hasApp: Uint8Array;
  readonly relays: Uint8Array;
  readonly radio: Uint8Array;
}

export interface Tower {
  readonly x: number;
  readonly y: number;
  readonly downAt: number;
}

export interface Poster {
  readonly x: number;
  readonly y: number;
  readonly placedAt: number;
}

export interface ForgedSource {
  readonly x: number;
  readonly y: number;
  readonly from: District;
  readonly until: number;
}

export interface Transfer {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly forged: boolean;
}

export interface SimState {
  readonly tick: number;
  readonly rng: number;
  readonly agents: Agents;
  readonly constants: Constants;
  readonly towers: readonly Tower[];
  readonly posters: readonly Poster[];
  readonly forgedSources: readonly ForgedSource[];
  readonly forgedBlocked: number;
  readonly forgedAccepted: number;
  /** First tick at which 90% were reached, or -1. */
  readonly time90: number;
  /** A few of this tick's transfers, for drawing relay paths. */
  readonly transfers: readonly Transfer[];
  /** Reached count after each tick, for the comparison chart. */
  readonly history: { readonly ghost: readonly number[]; readonly cell: readonly number[] };
  /** The world's district rule, so stats and forged sources name the right part of town. */
  readonly district: (x: number, y: number) => District;
}

export interface SealVerdicts {
  /** The real seal check's result for the genuine bulletin (computed once with WebCrypto). */
  readonly genuine: SealStatus;
  /** The real seal check's result for the forged bulletin. */
  readonly forged: SealStatus;
}

export interface SimContext {
  readonly world: World;
  readonly config: SimConfig;
  /** The genuine bulletin; its header gives the freshness used by the relay rule. */
  readonly page: SignedPage;
  readonly verdicts: SealVerdicts;
}

function positionOn(world: World, edgeId: number, t: number): { x: number; y: number } {
  const edge = world.edges[edgeId]!;
  const a = world.nodes[edge.a]!;
  const b = world.nodes[edge.b]!;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function createSim(ctx: SimContext): SimState {
  const { world, config } = ctx;
  const n = config.population;
  const rng = new Rng(config.seed);
  const agents: Agents = {
    x: new Float32Array(n),
    y: new Float32Array(n),
    edge: new Int32Array(n),
    t: new Float32Array(n),
    dir: new Int8Array(n),
    reachedAt: new Int32Array(n).fill(-1),
    hops: new Int8Array(n),
    forged: new Uint8Array(n),
    rejected: new Uint8Array(n),
    cell: new Uint8Array(n),
  };
  const constants: Constants = {
    speed: new Float32Array(n),
    hasApp: new Uint8Array(n),
    relays: new Uint8Array(n),
    radio: new Uint8Array(n),
  };
  for (let i = 0; i < n; i++) {
    agents.edge[i] = rng.int(world.edges.length);
    agents.t[i] = Math.fround(rng.next());
    agents.dir[i] = rng.next() < 0.5 ? 1 : -1;
    const p = positionOn(world, agents.edge[i]!, agents.t[i]!);
    agents.x[i] = p.x;
    agents.y[i] = p.y;
    constants.speed[i] = 0.8 + rng.next() * 0.8;
    constants.hasApp[i] = rng.next() < config.appShare ? 1 : 0;
    constants.relays[i] = constants.hasApp[i] && rng.next() < config.willingness ? 1 : 0;
    constants.radio[i] = rng.next() < TUNING.radioShare ? 1 : 0;
  }
  const towers: Tower[] = Array.from({ length: TOWER_COUNT }, () => ({
    x: 30 + rng.next() * (MAP_W - 60),
    y: 20 + rng.next() * (MAP_H - 40),
    downAt: rng.int(TUNING.towerDownMaxTicks),
  }));
  return {
    tick: 0,
    rng: rng.state,
    agents,
    constants,
    towers,
    posters: [],
    forgedSources: [],
    forgedBlocked: 0,
    forgedAccepted: 0,
    time90: -1,
    transfers: [],
    history: { ghost: [], cell: [] },
    district: (x, y) => districtOf(world, x, y),
  };
}

function copyAgents(a: Agents): Agents {
  return {
    x: a.x.slice(),
    y: a.y.slice(),
    edge: a.edge.slice(),
    t: a.t.slice(),
    dir: a.dir.slice(),
    reachedAt: a.reachedAt.slice(),
    hops: a.hops.slice(),
    forged: a.forged.slice(),
    rejected: a.rejected.slice(),
    cell: a.cell.slice(),
  };
}

/** Unix time for a tick: the bulletin's issue time plus simulated time. */
export function simNow(ctx: SimContext, tick: number): number {
  return ctx.page.page.header.issued + Math.floor(tick * DT_SECONDS);
}

function move(world: World, next: Agents, consts: Constants, i: number, rng: Rng): void {
  let edgeId = next.edge[i]!;
  let edge = world.edges[edgeId]!;
  let t = next.t[i]! + (next.dir[i]! * consts.speed[i]!) / edge.len;
  let guard = 0;
  while ((t > 1 || t < 0) && guard++ < 4) {
    const atNode = t > 1 ? edge.b : edge.a;
    const overflow = (t > 1 ? t - 1 : -t) * edge.len;
    const options = world.adjacency[atNode]!;
    let choice = options[rng.int(options.length)]!;
    if (choice === edgeId && options.length > 1) choice = options[(options.indexOf(choice) + 1) % options.length]!;
    edgeId = choice;
    edge = world.edges[edgeId]!;
    const forward = edge.a === atNode;
    next.dir[i] = forward ? 1 : -1;
    t = forward ? overflow / edge.len : 1 - overflow / edge.len;
  }
  t = Math.min(1, Math.max(0, t));
  next.edge[i] = edgeId;
  next.t[i] = t;
  const p = positionOn(world, edgeId, t);
  next.x[i] = p.x;
  next.y[i] = p.y;
}

function buildGrid(agents: Agents, n: number): { start: Int32Array; items: Int32Array } {
  const counts = new Int32Array(GRID_W * GRID_H + 1);
  const cellOf = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const cx = Math.min(GRID_W - 1, Math.max(0, Math.floor(agents.x[i]! / CELL)));
    const cy = Math.min(GRID_H - 1, Math.max(0, Math.floor(agents.y[i]! / CELL)));
    const c = cy * GRID_W + cx;
    cellOf[i] = c;
    counts[c + 1]!++;
  }
  for (let c = 0; c < GRID_W * GRID_H; c++) counts[c + 1]! += counts[c]!;
  const fill = counts.slice(0, GRID_W * GRID_H);
  const items = new Int32Array(n);
  for (let i = 0; i < n; i++) items[fill[cellOf[i]!]!++] = i;
  return { start: counts, items };
}

function forEachNear(
  grid: { start: Int32Array; items: Int32Array },
  x: number,
  y: number,
  range: number,
  visit: (j: number, d: number) => void,
  agents: Agents,
): void {
  const r = Math.ceil(range / CELL);
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  for (let gy = Math.max(0, cy - r); gy <= Math.min(GRID_H - 1, cy + r); gy++) {
    for (let gx = Math.max(0, cx - r); gx <= Math.min(GRID_W - 1, cx + r); gx++) {
      const c = gy * GRID_W + gx;
      for (let k = grid.start[c]!; k < grid.start[c + 1]!; k++) {
        const j = grid.items[k]!;
        const d = Math.hypot(agents.x[j]! - x, agents.y[j]! - y);
        if (d < range) visit(j, d);
      }
    }
  }
}

/** One fixed time step (0.25 simulated seconds). Pure: the input state is never changed. */
export function step(state: SimState, ctx: SimContext): SimState {
  const { world, config } = ctx;
  const n = config.population;
  const rng = new Rng(state.rng);
  const prev = state.agents;
  const next = copyAgents(prev);
  const consts = state.constants;
  const tick = state.tick + 1;
  const now = simNow(ctx, tick);

  for (let i = 0; i < n; i++) move(world, next, consts, i, rng);
  const grid = buildGrid(next, n);

  // The app's relay rule, evaluated once per hop count for this tick.
  const env: Envelope = { signed: ctx.page, hops: 0, maxHops: config.maxHops, via: [] };
  const allowed = Array.from({ length: MAX_HOPS + 1 }, (_, hops) => relayRule({ ...env, hops }, ctx.verdicts.genuine, now));
  const forgedAllowed = Array.from({ length: MAX_HOPS + 1 }, (_, hops) => relayRule({ ...env, hops }, ctx.verdicts.forged, now));
  const transfers: Transfer[] = [];
  const receive = (j: number, hops: number) => {
    if (next.reachedAt[j]! >= 0) return false;
    next.reachedAt[j] = tick;
    next.hops[j] = hops;
    return true;
  };

  // Shelter broadcast (hops 0).
  if (config.carriers.sound && allowed[0]) {
    forEachNear(grid, world.shelter.x, world.shelter.y, SHELTER_RANGE, (j) => {
      if (consts.hasApp[j] && rng.next() < TUNING.shelterP) receive(j, 0);
    }, next);
  }

  // Phone to phone by sound, using last tick's holders as senders.
  if (config.carriers.sound) {
    for (let i = 0; i < n; i++) {
      if (prev.reachedAt[i]! < 0 || !consts.relays[i]) continue;
      const hops = prev.hops[i]!;
      if (!allowed[hops]) continue;
      forEachNear(grid, next.x[i]!, next.y[i]!, SOUND_RANGE, (j, d) => {
        if (j === i || !consts.hasApp[j] || next.reachedAt[j]! >= 0) return;
        if (rng.next() < TUNING.soundP * (1 - d / SOUND_RANGE) && receive(j, hops + 1) && transfers.length < 40) {
          transfers.push({ x1: next.x[i]!, y1: next.y[i]!, x2: next.x[j]!, y2: next.y[j]!, forged: false });
        }
      }, next);
    }
  }

  // QR posters: anyone passing can scan them (a fresh copy, hops 0), but only if the page passes the seal check.
  if (config.carriers.qr && allowed[0]) {
    for (const poster of state.posters) {
      forEachNear(grid, poster.x, poster.y, POSTER_RANGE, (j) => {
        if (rng.next() < TUNING.posterP) receive(j, 0);
      }, next);
    }
  }

  // Working cell towers: the cell-only baseline, and a source while they last.
  for (const tower of state.towers) {
    if (tick >= tower.downAt) continue;
    forEachNear(grid, tower.x, tower.y, TOWER_RANGE, (j) => {
      if (!next.cell[j] && rng.next() < TUNING.cellP) {
        next.cell[j] = 1;
        receive(j, 0);
      }
    }, next);
  }

  // Forged pages: offered near their source, then (teaching mode only) relayed onward.
  let forgedBlocked = state.forgedBlocked;
  let forgedAccepted = state.forgedAccepted;
  const offerForged = (j: number, hops: number) => {
    if (!consts.hasApp[j] || next.rejected[j] || next.forged[j]) return false;
    if (forgedAllowed[hops] || ctx.verdicts.forged === 'genuine' || !config.signed) {
      next.forged[j] = 1;
      forgedAccepted += 1;
      return true;
    }
    next.rejected[j] = 1;
    forgedBlocked += 1;
    return false;
  };
  for (const source of state.forgedSources) {
    if (tick > source.until) continue;
    forEachNear(grid, source.x, source.y, FORGED_RANGE, (j) => {
      if (rng.next() < TUNING.forgedP) offerForged(j, 0);
    }, next);
  }
  if (!config.signed) {
    for (let i = 0; i < n; i++) {
      if (!prev.forged[i] || !consts.relays[i]) continue;
      forEachNear(grid, next.x[i]!, next.y[i]!, SOUND_RANGE, (j, d) => {
        if (j !== i && rng.next() < TUNING.soundP * (1 - d / SOUND_RANGE) && offerForged(j, 1) && transfers.length < 60) {
          transfers.push({ x1: next.x[i]!, y1: next.y[i]!, x2: next.x[j]!, y2: next.y[j]!, forged: true });
        }
      }, next);
    }
  }

  let reached = 0;
  let cell = 0;
  for (let i = 0; i < n; i++) {
    if (next.reachedAt[i]! >= 0) reached += 1;
    if (next.cell[i]) cell += 1;
  }
  const time90 = state.time90 < 0 && reached >= 0.9 * n ? tick : state.time90;

  return {
    ...state,
    tick,
    rng: rng.state,
    agents: next,
    forgedBlocked,
    forgedAccepted,
    time90,
    transfers,
    history: { ghost: [...state.history.ghost, reached], cell: [...state.history.cell, cell] },
  };
}

export function placePoster(state: SimState, x: number, y: number): SimState {
  return { ...state, posters: [...state.posters, { x, y, placedAt: state.tick }] };
}

export function injectForged(state: SimState, x: number, y: number, seconds = 20): SimState {
  const source: ForgedSource = { x, y, from: state.district(x, y), until: state.tick + Math.round(seconds / DT_SECONDS) };
  return { ...state, forgedSources: [...state.forgedSources, source] };
}

export interface SimStats {
  readonly population: number;
  readonly reached: number;
  readonly waiting: number;
  readonly reachedPct: number;
  readonly cellReached: number;
  readonly radioReached: number;
  readonly forgedBlocked: number;
  readonly forgedAccepted: number;
  readonly averageHops: number;
  readonly towersUp: number;
  readonly time90: number;
  readonly seconds: number;
  readonly byDistrict: Readonly<Record<District, { reached: number; total: number }>>;
}

export function stats(state: SimState): SimStats {
  const a = state.agents;
  const n = a.reachedAt.length;
  let reached = 0;
  let waiting = 0;
  let hopSum = 0;
  let cell = 0;
  let radio = 0;
  const byDistrict: Record<District, { reached: number; total: number }> = {
    NORTH: { reached: 0, total: 0 },
    CENTRE: { reached: 0, total: 0 },
    EAST: { reached: 0, total: 0 },
    RIVERSIDE: { reached: 0, total: 0 },
  };
  for (let i = 0; i < n; i++) {
    const d = byDistrict[state.district(a.x[i]!, a.y[i]!)];
    d.total += 1;
    if (a.reachedAt[i]! >= 0) {
      reached += 1;
      hopSum += a.hops[i]!;
      d.reached += 1;
    } else {
      waiting += 1;
    }
    if (a.cell[i]) cell += 1;
    if (state.constants.radio[i] && state.tick >= RADIO_TICK) radio += 1;
  }
  return {
    population: n,
    reached,
    waiting,
    reachedPct: n === 0 ? 0 : Math.min(100, Math.max(0, (reached / n) * 100)),
    cellReached: cell,
    radioReached: radio,
    forgedBlocked: state.forgedBlocked,
    forgedAccepted: state.forgedAccepted,
    averageHops: reached === 0 ? 0 : hopSum / reached,
    towersUp: state.towers.filter((t) => state.tick < t.downAt).length,
    time90: state.time90,
    seconds: state.tick * DT_SECONDS,
    byDistrict,
  };
}

/** Stars for the challenge: 90% in at most 60 s = 3, 75 s = 2, 90 s = 1, otherwise 0. */
export function stars(time90Ticks: number): 0 | 1 | 2 | 3 {
  if (time90Ticks < 0) return 0;
  const seconds = time90Ticks * DT_SECONDS;
  if (seconds <= 60) return 3;
  if (seconds <= 75) return 2;
  if (seconds <= 90) return 1;
  return 0;
}

/** FNV-1a over every changing array, for the determinism property. */
export function stateHash(state: SimState): number {
  let h = 0x811c9dc5;
  const mix = (bytes: Uint8Array) => {
    for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i]!, 0x01000193);
  };
  const a = state.agents;
  for (const arr of [a.x, a.y, a.edge, a.t, a.dir, a.reachedAt, a.hops, a.forged, a.rejected, a.cell]) {
    mix(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength));
  }
  mix(Uint8Array.from([state.tick & 255, state.forgedBlocked & 255, state.forgedAccepted & 255]));
  return (h ^ state.rng) >>> 0;
}

/** Run a whole scenario: posters and forged injections are applied at their ticks. */
export function runScenario(
  ctx: SimContext,
  ticks: number,
  actions: readonly ({ tick: number; kind: 'poster' | 'forged'; x: number; y: number })[] = [],
): SimState {
  let state = createSim(ctx);
  for (let t = 0; t < ticks; t++) {
    for (const action of actions) {
      if (action.tick !== state.tick) continue;
      state = action.kind === 'poster' ? placePoster(state, action.x, action.y) : injectForged(state, action.x, action.y);
    }
    state = step(state, ctx);
  }
  return state;
}
