// Build the Haunted City map from OpenStreetMap: one small real town's streets and river, cut to
// the 760 × 400 map, simplified, and written as a bundled module (no runtime API calls, tech.md).
// The data is © OpenStreetMap contributors under the ODbL 1.0; the output file carries that notice.
//
//   node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/osm-extract.ts [--refresh]
//
// The Overpass response is cached in .cache/osm/ so a rerun gives the same file without the network.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/paths.ts';

/** Bakewell, Derbyshire: a small market town on the River Wye. Only its street layout is used. */
const TOWN = { name: 'Bakewell, Derbyshire', south: 53.2105, west: -1.6828, north: 53.2155, east: -1.6655 };
const MAP_W = 760;
const MAP_H = 400;
const ROADS = /^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian)$/;
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const CACHE = join(ROOT, '.cache', 'osm', 'bakewell.json');
const OUT = join(ROOT, 'src', 'core', 'sim', 'osm-town.data.ts');

interface OsmNode { type: 'node'; id: number; lat: number; lon: number }
interface OsmWay { type: 'way'; id: number; nodes: number[]; tags?: Record<string, string> }
type Pt = { x: number; y: number };

async function fetchOsm(): Promise<(OsmNode | OsmWay)[]> {
  if (existsSync(CACHE) && !process.argv.includes('--refresh')) return (JSON.parse(readFileSync(CACHE, 'utf8')) as { elements: (OsmNode | OsmWay)[] }).elements;
  const box = `${TOWN.south},${TOWN.west},${TOWN.north},${TOWN.east}`;
  const query = `[out:json][timeout:90];(way["highway"](${box});way["waterway"~"^(river|stream)$"](${box}););(._;>;);out body;`;
  for (const endpoint of ENDPOINTS) {
    try {
      const response = await fetch(endpoint, { method: 'POST', body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(120_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      mkdirSync(join(ROOT, '.cache', 'osm'), { recursive: true });
      writeFileSync(CACHE, text);
      return (JSON.parse(text) as { elements: (OsmNode | OsmWay)[] }).elements;
    } catch (error) {
      console.error(`${endpoint}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  throw new Error('no Overpass endpoint answered');
}

const project = (lat: number, lon: number): Pt => ({ x: ((lon - TOWN.west) / (TOWN.east - TOWN.west)) * MAP_W, y: ((TOWN.north - lat) / (TOWN.north - TOWN.south)) * MAP_H });

/** Liang–Barsky: the part of segment p→q inside the map, or null. */
function clip(p: Pt, q: Pt): [Pt, Pt] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  for (const [pp, qq] of [[-dx, p.x], [dx, MAP_W - p.x], [-dy, p.y], [dy, MAP_H - p.y]] as const) {
    if (pp === 0) {
      if (qq < 0) return null;
      continue;
    }
    const r = qq / pp;
    if (pp < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return [{ x: p.x + t0 * dx, y: p.y + t0 * dy }, { x: p.x + t1 * dx, y: p.y + t1 * dy }];
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Douglas–Peucker on a polyline. */
function simplify(points: Pt[], tolerance: number): Pt[] {
  if (points.length < 3) return points;
  let worst = 0;
  let at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distToSegment(points[i]!, points[0]!, points.at(-1)!);
    if (d > worst) [worst, at] = [d, i];
  }
  if (worst <= tolerance) return [points[0]!, points.at(-1)!];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}

const elements = await fetchOsm();
const nodes = new Map<number, OsmNode>();
for (const e of elements) if (e.type === 'node') nodes.set(e.id, e);
const ways = elements.filter((e): e is OsmWay => e.type === 'way');
const roads = ways.filter((w) => ROADS.test(w.tags?.highway ?? ''));
const rivers = ways.filter((w) => w.tags?.waterway === 'river');

// 1. Road segments, clipped to the map, on a 0.1-unit grid so shared OSM nodes meet.
const key = (p: Pt) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`;
const points = new Map<string, Pt>();
const links = new Map<string, Set<string>>();
const bridgeWays: Pt[][] = [];
for (const way of roads) {
  const line = way.nodes.map((id) => nodes.get(id)).filter((n): n is OsmNode => !!n).map((n) => project(n.lat, n.lon));
  const kept: Pt[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const seg = clip(line[i]!, line[i + 1]!);
    if (!seg) continue;
    const [a, b] = seg;
    const ka = key(a);
    const kb = key(b);
    if (ka === kb) continue;
    points.set(ka, a);
    points.set(kb, b);
    if (!links.has(ka)) links.set(ka, new Set());
    if (!links.has(kb)) links.set(kb, new Set());
    links.get(ka)!.add(kb);
    links.get(kb)!.add(ka);
    kept.push(a, b);
  }
  if (way.tags?.bridge === 'yes' && kept.length > 0) bridgeWays.push(kept);
}

// 2. Largest connected component.
const seen = new Set<string>();
let biggest: string[] = [];
for (const start of links.keys()) {
  if (seen.has(start)) continue;
  const part: string[] = [];
  const queue = [start];
  seen.add(start);
  while (queue.length > 0) {
    const k = queue.pop()!;
    part.push(k);
    for (const n of links.get(k)!) if (!seen.has(n)) (seen.add(n), queue.push(n));
  }
  if (part.length > biggest.length) biggest = part;
}
const inGraph = new Set(biggest);

// 3. Simplify chains of degree-2 points between junctions and dead ends.
const isStop = (k: string) => links.get(k)!.size !== 2;
const index = new Map<string, number>();
const outNodes: Pt[] = [];
const outEdges: [number, number][] = [];
const nodeOf = (k: string) => {
  if (!index.has(k)) (index.set(k, outNodes.length), outNodes.push(points.get(k)!));
  return index.get(k)!;
};
const walked = new Set<string>();
for (const start of biggest) {
  if (!isStop(start)) continue;
  for (const next of links.get(start)!) {
    if (walked.has(`${start}>${next}`)) continue;
    const chain = [start];
    let prev = start;
    let here = next;
    while (true) {
      walked.add(`${prev}>${here}`);
      walked.add(`${here}>${prev}`);
      chain.push(here);
      if (isStop(here)) break;
      const onward = [...links.get(here)!].find((n) => n !== prev)!;
      prev = here;
      here = onward;
    }
    const simple = simplify(chain.map((k) => points.get(k)!), 1.2);
    const ids = simple.map((p) => nodeOf(key(p)));
    for (let i = 0; i + 1 < ids.length; i++) if (ids[i] !== ids[i + 1]) outEdges.push([ids[i]!, ids[i + 1]!]);
  }
}
const edgeSet = new Set(outEdges.map(([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`)));
const edges = [...edgeSet].map((s) => s.split('-').map(Number) as [number, number]);

// 4. The river: clipped, simplified, as an SVG path.
const riverLines: Pt[][] = [];
for (const way of rivers) {
  const line = way.nodes.map((id) => nodes.get(id)).filter((n): n is OsmNode => !!n).map((n) => project(n.lat, n.lon));
  let current: Pt[] = [];
  for (let i = 0; i + 1 < line.length; i++) {
    const seg = clip(line[i]!, line[i + 1]!);
    if (!seg) {
      if (current.length > 1) riverLines.push(current);
      current = [];
      continue;
    }
    if (current.length === 0) current.push(seg[0]);
    current.push(seg[1]);
  }
  if (current.length > 1) riverLines.push(current);
}
const river = riverLines.map((line) => simplify(line, 1.5));
const round = (n: number) => Math.round(n * 10) / 10;

// 5. Bridges over the river: the middle of each bridge way that lies near the river.
const nearRiver = (p: Pt) => Math.min(...river.flatMap((line) => line.slice(1).map((q, i) => distToSegment(p, line[i]!, q))));
const bridges = bridgeWays
  .map((line) => line[Math.floor(line.length / 2)]!)
  .filter((p) => river.length > 0 && nearRiver(p) < 12)
  .map((p) => ({ x: round(p.x), y: round(p.y) }));

const length = edges.reduce((sum, [a, b]) => sum + Math.hypot(outNodes[a]!.x - outNodes[b]!.x, outNodes[a]!.y - outNodes[b]!.y), 0);
const metresPerUnit = ((TOWN.east - TOWN.west) * 111_320 * Math.cos((((TOWN.north + TOWN.south) / 2) * Math.PI) / 180)) / MAP_W;
const file = `// GENERATED by scripts/osm-extract.ts. Do not edit by hand.
// Street and river layout of ${TOWN.name}, from OpenStreetMap.
// Map data © OpenStreetMap contributors, available under the Open Database License (ODbL) 1.0:
// https://www.openstreetmap.org/copyright. This extract is a derived database under the same licence.
// Only the layout is real. Every place name, page and event in Ghost Signal is fiction (DEMO).
// Bounding box ${TOWN.south},${TOWN.west},${TOWN.north},${TOWN.east}; 1 map unit ≈ ${metresPerUnit.toFixed(2)} m.
export const OSM_TOWN = ${JSON.stringify(TOWN.name)};
export const OSM_ATTRIBUTION = 'Streets © OpenStreetMap contributors';
export const OSM_METRES_PER_UNIT = ${metresPerUnit.toFixed(3)};
/** Node coordinates in map units, flat: x0, y0, x1, y1, … */
export const OSM_NODES: readonly number[] = ${JSON.stringify(outNodes.flatMap((p) => [round(p.x), round(p.y)]))};
/** Street segments as node index pairs, flat: a0, b0, a1, b1, … */
export const OSM_EDGES: readonly number[] = ${JSON.stringify(edges.flat())};
/** River centre lines in map units, one flat x, y list per line. */
export const OSM_RIVER: readonly (readonly number[])[] = ${JSON.stringify(river.map((line) => line.flatMap((p) => [round(p.x), round(p.y)])))};
/** Road bridges over the river. */
export const OSM_BRIDGES: readonly { readonly x: number; readonly y: number }[] = ${JSON.stringify(bridges)};
`;
writeFileSync(OUT, file);
console.log(`${TOWN.name}: ${roads.length} road ways, ${rivers.length} river ways → ${outNodes.length} nodes, ${edges.length} edges, ${Math.round(length)} units of street (${(length * metresPerUnit / 1000).toFixed(1)} km), ${river.length} river line(s), ${bridges.length} bridge(s). 1 unit ≈ ${metresPerUnit.toFixed(2)} m.`);
console.log(`Wrote ${OUT.replace(ROOT, '').replace(/\\/g, '/')} (${Math.round(file.length / 1024)} KB)`);
