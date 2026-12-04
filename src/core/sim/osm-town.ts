// The Haunted City on a real street layout: Bakewell, Derbyshire, from OpenStreetMap (osm-town.data.ts,
// built by scripts/osm-extract.ts). Only the streets and the river are real. The place names below
// are the demo's fictional ones, pinned to nearby junctions, and every event is DEMO / FICTION.
// Map data © OpenStreetMap contributors (ODbL 1.0).
import { OSM_ATTRIBUTION, OSM_EDGES, OSM_NODES, OSM_RIVER, OSM_TOWN } from './osm-town.data.ts';
import type { District, Edge, Landmark, Node, World } from './world.ts';

type Pt = { readonly x: number; readonly y: number };

function pairs(flat: readonly number[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push({ x: flat[i]!, y: flat[i + 1]! });
  return out;
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Where segment p→q crosses segment a→b, or null. */
function crossing(p: Pt, q: Pt, a: Pt, b: Pt): Pt | null {
  const d = (q.x - p.x) * (b.y - a.y) - (q.y - p.y) * (b.x - a.x);
  if (d === 0) return null;
  const t = ((a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x)) / d;
  const u = ((a.x - p.x) * (q.y - p.y) - (a.y - p.y) * (q.x - p.x)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) } : null;
}

const RIVER: readonly Pt[][] = OSM_RIVER.map(pairs);
/** The longest river line is the main channel; the others are side channels and the mill stream. */
const MAIN = [...RIVER].sort((a, b) => b.length - a.length)[0] ?? [];

/** Distance from a point to the nearest river line, in map units (1 unit ≈ 1.5 m). */
export function riverDistance(p: Pt): number {
  let best = Infinity;
  for (const line of RIVER) for (let i = 0; i + 1 < line.length; i++) best = Math.min(best, distToSegment(p, line[i]!, line[i + 1]!));
  return best;
}

/** The main channel's x at height y (it runs north to south), for telling the banks apart. */
function riverX(y: number): number {
  for (let i = 0; i + 1 < MAIN.length; i++) {
    const a = MAIN[i]!;
    const b = MAIN[i + 1]!;
    if ((y - a.y) * (y - b.y) <= 0 && a.y !== b.y) return a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
  }
  const end = MAIN.reduce((best, p) => (Math.abs(p.y - y) < Math.abs(best.y - y) ? p : best), MAIN[0] ?? { x: 760, y });
  return end.x;
}

/** Riverside is the low ground within about 60 m of the water; East is across the river; North is the upper town. */
export function townDistrict(x: number, y: number): District {
  if (riverDistance({ x, y }) < 40) return 'RIVERSIDE';
  if (x > riverX(y)) return 'EAST';
  if (y < 150) return 'NORTH';
  return 'CENTRE';
}

/**
 * Fictional names pinned to real junctions (map units); each snaps to the nearest street node.
 * The market square, the bus depot and the school gates are the three junctions a greedy search
 * over every junction picked for the challenge (scripts/dev/city-calibrate.ts --search).
 */
const PLACES: readonly (Landmark & { readonly role?: 'shelter' | 'riverside' })[] = [
  { name: 'North School Gym', x: 178.8, y: 123, role: 'shelter' },
  { name: 'the school gates', x: 178.6, y: 128 },
  { name: 'the water tower', x: 119, y: 113.5 },
  { name: 'the market square', x: 311.3, y: 202.1 },
  { name: 'the bus depot', x: 384.9, y: 126.9 },
  { name: 'St Brendan Hall', x: 239.4, y: 241.7 },
  { name: 'the Riverside bus stop', x: 462, y: 283, role: 'riverside' },
  { name: 'the Low Road', x: 448, y: 306 },
];

let cached: World | null = null;

export function townWorld(): World {
  if (cached) return cached;
  const nodes: Node[] = pairs(OSM_NODES);
  const edges: Edge[] = [];
  for (let i = 0; i + 1 < OSM_EDGES.length; i += 2) {
    const a = OSM_EDGES[i]!;
    const b = OSM_EDGES[i + 1]!;
    edges.push({ a, b, len: Math.hypot(nodes[b]!.x - nodes[a]!.x, nodes[b]!.y - nodes[a]!.y) });
  }
  const adjacency: number[][] = nodes.map(() => []);
  edges.forEach((edge, id) => {
    adjacency[edge.a]!.push(id);
    adjacency[edge.b]!.push(id);
  });
  const snap = (p: Pt): Node => nodes.reduce((best, n) => (Math.hypot(n.x - p.x, n.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? n : best));
  // Bridges: where a street crosses the main channel. The first is "the Old Mill Bridge".
  const bridges: Pt[] = [];
  for (const edge of edges) {
    const p = nodes[edge.a]!;
    const q = nodes[edge.b]!;
    for (let i = 0; i + 1 < MAIN.length; i++) {
      const hit = crossing(p, q, MAIN[i]!, MAIN[i + 1]!);
      if (hit && bridges.every((b) => Math.hypot(b.x - hit.x, b.y - hit.y) > 20)) bridges.push(hit);
    }
  }
  bridges.sort((a, b) => a.y - b.y);
  const landmarks: Landmark[] = [
    ...bridges.slice(0, 2).map((b, i) => ({ name: i === 0 ? 'the Old Mill Bridge' : 'the Mill Lane bridge', x: Math.round(b.x), y: Math.round(b.y) })),
    ...PLACES.filter((p) => p.role !== 'shelter').map((p) => {
      const at = snap(p);
      return { name: p.name, x: at.x, y: at.y };
    }),
  ];
  const shelter = snap(PLACES.find((p) => p.role === 'shelter')!);
  const riverside = snap(PLACES.find((p) => p.role === 'riverside')!);
  const riverPath = RIVER.map((line) => line.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ')).join(' ');
  // The Wye here is about 15 m across: 10 map units at 1.5 m each.
  cached = { name: `${OSM_TOWN} (real streets, fictional events)`, nodes, edges, adjacency, shelter, riverside, landmarks, riverPath, district: townDistrict, attribution: OSM_ATTRIBUTION, riverWidth: 10 };
  return cached;
}

const poster = (x: number, y: number) => ({ tick: 0, kind: 'poster' as const, x, y });

/** The forger strikes at the Low Road, in Riverside, 30 s in. */
export const TOWN_FORGED = { tick: 120, kind: 'forged' as const, x: 448, y: 306 };

/** The tape cued at T+00:47 (GhostOS 98 deep link): posters at the school gates and the market square, and the forger. */
export const TOWN_OS98_ACTIONS = [poster(178.6, 128), poster(311.3, 202.1), TOWN_FORGED];

/**
 * The best of the 56 three-landmark placements for seed 2026 with the forger at the Low Road:
 * the school gates, the market square and the bus depot (90.4%, 90% at 1:23). Phones alone reach
 * 80.9%. Found with scripts/dev/city-calibrate.ts; tests/sim/osm-town.test.ts keeps it true.
 */
export const TOWN_CHALLENGE_ACTIONS = [poster(178.6, 128), poster(311.3, 202.1), poster(384.9, 126.9), TOWN_FORGED];
