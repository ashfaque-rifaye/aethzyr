// The World shape, and the synthetic grid town: a street graph split by a river, crossed by two
// bridges. The Haunted City now runs on a real street layout from OpenStreetMap (osm-town.ts); this
// grid stays as the hand-drawn pin board in Shelters and as the fixed world of the sim's property tests.
export const MAP_W = 760;
export const MAP_H = 400;

export interface Node {
  readonly x: number;
  readonly y: number;
}

export interface Edge {
  readonly a: number;
  readonly b: number;
  readonly len: number;
}

export interface Landmark {
  readonly name: string;
  readonly x: number;
  readonly y: number;
}

export type District = 'NORTH' | 'CENTRE' | 'EAST' | 'RIVERSIDE';

export interface World {
  readonly name: string;
  readonly nodes: readonly Node[];
  readonly edges: readonly Edge[];
  /** Edge ids touching each node. */
  readonly adjacency: readonly (readonly number[])[];
  readonly shelter: Node;
  readonly riverside: Node;
  readonly landmarks: readonly Landmark[];
  /** SVG path of the river, for drawing. */
  readonly riverPath: string;
  /** The district at a map point. Worlds without one use the grid town's `districtAt`. */
  readonly district?: (x: number, y: number) => District;
  /** Credit to show wherever the map is drawn (OpenStreetMap data). */
  readonly attribution?: string;
  /** River width for drawing, in map units (default 36). */
  readonly riverWidth?: number;
}

/** Districts of the synthetic grid town. */
export function districtAt(x: number, y: number): District {
  if (y > 300) return 'RIVERSIDE';
  if (x > 520 && y < 255) return 'EAST';
  if (y < 140) return 'NORTH';
  return 'CENTRE';
}

/** The district at a point of any world. */
export function districtOf(world: World, x: number, y: number): District {
  return (world.district ?? districtAt)(x, y);
}

const XS = [80, 180, 280, 380, 480, 580, 680];
const YS = [50, 110, 170, 230, 340];
const BRIDGES = new Set([180, 480]);

export function demoWorld(): World {
  const nodes: Node[] = [];
  const index = new Map<string, number>();
  for (const y of YS) {
    for (const x of XS) {
      index.set(`${x},${y}`, nodes.length);
      nodes.push({ x, y });
    }
  }
  const edges: Edge[] = [];
  const add = (p: Node, q: Node) => {
    const a = index.get(`${p.x},${p.y}`)!;
    const b = index.get(`${q.x},${q.y}`)!;
    edges.push({ a, b, len: Math.hypot(q.x - p.x, q.y - p.y) });
  };
  for (const y of YS) for (let i = 0; i + 1 < XS.length; i++) add({ x: XS[i]!, y }, { x: XS[i + 1]!, y });
  for (const x of XS) {
    for (let j = 0; j + 1 < YS.length; j++) {
      const crossesRiver = YS[j] === 230 && YS[j + 1] === 340;
      if (!crossesRiver || BRIDGES.has(x)) add({ x, y: YS[j]! }, { x, y: YS[j + 1]! });
    }
  }
  const adjacency: number[][] = nodes.map(() => []);
  edges.forEach((edge, id) => {
    adjacency[edge.a]!.push(id);
    adjacency[edge.b]!.push(id);
  });
  return {
    name: 'Hollowmere (fictional)',
    nodes,
    edges,
    adjacency,
    shelter: { x: 180, y: 110 },
    riverside: { x: 580, y: 340 },
    landmarks: [
      { name: 'the Mill Lane bridge', x: 180, y: 285 },
      { name: 'the Old Mill Bridge', x: 480, y: 285 },
      { name: 'the bus depot', x: 580, y: 170 },
      { name: 'the market square', x: 380, y: 110 },
      { name: 'the Riverside bus stop', x: 380, y: 340 },
      { name: 'St Brendan Hall', x: 280, y: 230 },
      { name: 'the water tower', x: 80, y: 50 },
      { name: 'the Low Road', x: 680, y: 340 },
    ],
    riverPath: 'M0 285 C 140 255, 240 315, 380 290 S 620 250, 760 270',
  };
}

export function nearestLandmark(world: World, x: number, y: number): Landmark {
  return world.landmarks.reduce((best, l) => (Math.hypot(l.x - x, l.y - y) < Math.hypot(best.x - x, best.y - y) ? l : best));
}
