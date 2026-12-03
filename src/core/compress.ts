// deflate-raw compression. Uses the built-in CompressionStream when it exists, with a pure-TS
// fallback: stored (uncompressed) blocks to compress, and a full inflater to decompress.
import { concat } from './bytes.ts';

/** Pages are at most 2 KB, so anything inflating past 1 MiB is corrupt or hostile. */
export const MAX_INFLATED_BYTES = 1 << 20;

async function pump(stream: CompressionStream | DecompressionStream, input: Uint8Array, limit: number): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const writing = writer
    .write(new Uint8Array(input))
    .then(() => writer.close())
    .catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) {
        await reader.cancel().catch(() => undefined);
        throw new Error('inflated output is too large');
      }
      chunks.push(value);
    }
  } finally {
    await writing;
  }
  return concat(chunks);
}

/** Valid deflate-raw made of stored blocks: no compression, but any inflater can read it. */
export function storedDeflateRaw(input: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  let offset = 0;
  do {
    const size = Math.min(65535, input.length - offset);
    const final = offset + size >= input.length;
    const header = new Uint8Array([final ? 1 : 0, size & 255, size >> 8, ~size & 255, (~size >> 8) & 255]);
    parts.push(header, input.subarray(offset, offset + size));
    offset += size;
  } while (offset < input.length);
  return concat(parts);
}

export async function deflateRaw(input: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'function') {
    try {
      return await pump(new CompressionStream('deflate-raw'), input, Number.MAX_SAFE_INTEGER);
    } catch {
      // Older engines know CompressionStream but not "deflate-raw".
    }
  }
  return storedDeflateRaw(input);
}

/** Inflate deflate-raw bytes. Returns null for corrupt input. */
export async function inflateRaw(input: Uint8Array, limit = MAX_INFLATED_BYTES): Promise<Uint8Array | null> {
  let stream: DecompressionStream | null = null;
  if (typeof DecompressionStream === 'function') {
    try {
      stream = new DecompressionStream('deflate-raw');
    } catch {
      stream = null;
    }
  }
  if (!stream) return inflateRawSync(input, limit);
  try {
    return await pump(stream, input, limit);
  } catch {
    return null;
  }
}

// ---- Pure-TS inflate (RFC 1951), after the structure of zlib's puff.c ----

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CODE_LENGTH_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const MAX_BITS = 15;

class InflateError extends Error {}

class BitReader {
  private pos = 0;
  private buf = 0;
  private count = 0;
  private readonly data: Uint8Array;
  constructor(data: Uint8Array) {
    this.data = data;
  }

  bits(n: number): number {
    while (this.count < n) {
      if (this.pos >= this.data.length) throw new InflateError('unexpected end of data');
      this.buf |= this.data[this.pos++]! << this.count;
      this.count += 8;
    }
    const value = this.buf & ((1 << n) - 1);
    this.buf >>>= n;
    this.count -= n;
    return value;
  }

  /** Drop the rest of the current byte (stored blocks start on a byte boundary). */
  align(): void {
    this.buf = 0;
    this.count = 0;
  }

  byte(): number {
    if (this.pos >= this.data.length) throw new InflateError('unexpected end of data');
    return this.data[this.pos++]!;
  }
}

interface Huffman {
  readonly counts: Uint16Array;
  readonly symbols: Uint16Array;
}

function huffman(lengths: ArrayLike<number>, n: number): Huffman {
  const counts = new Uint16Array(MAX_BITS + 1);
  for (let i = 0; i < n; i++) counts[lengths[i]!]!++;
  counts[0] = 0;
  let left = 1;
  for (let len = 1; len <= MAX_BITS; len++) {
    left = left * 2 - counts[len]!;
    if (left < 0) throw new InflateError('over-subscribed code');
  }
  const offsets = new Uint16Array(MAX_BITS + 1);
  for (let len = 1; len < MAX_BITS; len++) offsets[len + 1] = offsets[len]! + counts[len]!;
  const symbols = new Uint16Array(n);
  for (let symbol = 0; symbol < n; symbol++) {
    const len = lengths[symbol]!;
    if (len !== 0) symbols[offsets[len]!++] = symbol;
  }
  return { counts, symbols };
}

function decodeSymbol(reader: BitReader, h: Huffman): number {
  let code = 0;
  let first = 0;
  let index = 0;
  for (let len = 1; len <= MAX_BITS; len++) {
    code |= reader.bits(1);
    const count = h.counts[len]!;
    if (code - count < first) return h.symbols[index + (code - first)]!;
    index += count;
    first = (first + count) << 1;
    code <<= 1;
  }
  throw new InflateError('invalid Huffman code');
}

class Output {
  private data = new Uint8Array(1024);
  length = 0;
  private readonly limit: number;
  constructor(limit: number) {
    this.limit = limit;
  }

  push(byte: number): void {
    if (this.length >= this.limit) throw new InflateError('inflated output is too large');
    if (this.length === this.data.length) {
      const bigger = new Uint8Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data[this.length++] = byte;
  }

  copy(distance: number, length: number): void {
    if (distance > this.length) throw new InflateError('distance too far back');
    for (let i = 0; i < length; i++) this.push(this.data[this.length - distance]!);
  }

  bytes(): Uint8Array {
    return this.data.slice(0, this.length);
  }
}

let fixedTables: { lit: Huffman; dist: Huffman } | null = null;
function fixed(): { lit: Huffman; dist: Huffman } {
  if (!fixedTables) {
    const lengths = new Uint8Array(288);
    lengths.fill(8, 0, 144);
    lengths.fill(9, 144, 256);
    lengths.fill(7, 256, 280);
    lengths.fill(8, 280, 288);
    fixedTables = { lit: huffman(lengths, 288), dist: huffman(new Uint8Array(30).fill(5), 30) };
  }
  return fixedTables;
}

function dynamic(reader: BitReader): { lit: Huffman; dist: Huffman } {
  const nlen = reader.bits(5) + 257;
  const ndist = reader.bits(5) + 1;
  const ncode = reader.bits(4) + 4;
  if (nlen > 286 || ndist > 30) throw new InflateError('bad code counts');
  const lengths = new Uint8Array(320);
  for (let i = 0; i < ncode; i++) lengths[CODE_LENGTH_ORDER[i]!] = reader.bits(3);
  const lencode = huffman(lengths, 19);
  const all = new Uint8Array(nlen + ndist);
  let index = 0;
  while (index < nlen + ndist) {
    const symbol = decodeSymbol(reader, lencode);
    if (symbol < 16) {
      all[index++] = symbol;
      continue;
    }
    let value = 0;
    let repeat: number;
    if (symbol === 16) {
      if (index === 0) throw new InflateError('repeat with no previous length');
      value = all[index - 1]!;
      repeat = 3 + reader.bits(2);
    } else if (symbol === 17) {
      repeat = 3 + reader.bits(3);
    } else {
      repeat = 11 + reader.bits(7);
    }
    if (index + repeat > nlen + ndist) throw new InflateError('too many lengths');
    while (repeat--) all[index++] = value;
  }
  if (all[256] === 0) throw new InflateError('no end-of-block code');
  return { lit: huffman(all.subarray(0, nlen), nlen), dist: huffman(all.subarray(nlen), ndist) };
}

function inflateBlock(reader: BitReader, out: Output, tables: { lit: Huffman; dist: Huffman }): void {
  for (;;) {
    let symbol = decodeSymbol(reader, tables.lit);
    if (symbol < 256) {
      out.push(symbol);
    } else if (symbol === 256) {
      return;
    } else {
      symbol -= 257;
      if (symbol >= 29) throw new InflateError('bad length code');
      const length = LENGTH_BASE[symbol]! + reader.bits(LENGTH_EXTRA[symbol]!);
      const dsym = decodeSymbol(reader, tables.dist);
      if (dsym >= 30) throw new InflateError('bad distance code');
      out.copy(DIST_BASE[dsym]! + reader.bits(DIST_EXTRA[dsym]!), length);
    }
  }
}

/** Pure-TS inflate. Returns null for corrupt or oversized input, never throws. */
export function inflateRawSync(input: Uint8Array, limit = MAX_INFLATED_BYTES): Uint8Array | null {
  const reader = new BitReader(input);
  const out = new Output(limit);
  try {
    let last = 0;
    while (!last) {
      last = reader.bits(1);
      const type = reader.bits(2);
      if (type === 0) {
        reader.align();
        const len = reader.byte() | (reader.byte() << 8);
        const nlen = reader.byte() | (reader.byte() << 8);
        if (len !== (~nlen & 0xffff)) throw new InflateError('stored block length check failed');
        for (let i = 0; i < len; i++) out.push(reader.byte());
      } else if (type === 1) {
        inflateBlock(reader, out, fixed());
      } else if (type === 2) {
        inflateBlock(reader, out, dynamic(reader));
      } else {
        throw new InflateError('invalid block type');
      }
    }
    return out.bytes();
  } catch (error) {
    if (error instanceof InflateError) return null;
    throw error;
  }
}
