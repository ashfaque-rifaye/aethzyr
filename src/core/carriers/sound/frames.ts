// Carousel frames: data bigger than one telegram (a full page) is cut into numbered frames of
// at most 140 bytes and repeated until stopped. Receivers fill gaps in any order.
// Frame: [magic 1][msgId 2][index 1][count 1][chunk ≤135]
import { concat } from '../../bytes.ts';

export const FRAME_MAX_BYTES = 140;
export const FRAME_MAGIC = 0xc7;
const FRAME_HEADER = 5;
export const FRAME_CHUNK_BYTES = FRAME_MAX_BYTES - FRAME_HEADER;
export const MAX_FRAMES = 255;

export function isCarouselFrame(bytes: Uint8Array): boolean {
  return bytes.length > FRAME_HEADER && bytes[0] === FRAME_MAGIC;
}

/**
 * Cut `data` into carousel frames of nearly equal size, so the last frame is never a short
 * stub (ggwave is unreliable under 16 bytes). Throws only for data over 255 frames (34 KB).
 */
export function toFrames(data: Uint8Array, msgId: number): Uint8Array[] {
  const count = Math.max(1, Math.ceil(data.length / FRAME_CHUNK_BYTES));
  if (count > MAX_FRAMES) throw new Error(`data needs ${count} frames, more than ${MAX_FRAMES}`);
  const base = Math.floor(data.length / count);
  const extra = data.length % count;
  const frames: Uint8Array[] = [];
  let offset = 0;
  for (let index = 0; index < count; index++) {
    const size = base + (index < extra ? 1 : 0);
    const header = new Uint8Array([FRAME_MAGIC, (msgId >> 8) & 255, msgId & 255, index, count]);
    frames.push(concat([header, data.subarray(offset, offset + size)]));
    offset += size;
  }
  return frames;
}

export interface Progress {
  readonly msgId: number;
  readonly received: number;
  readonly count: number;
  readonly bytes: number;
}

/** Collects frames in any order, ignores duplicates, and returns the data once every frame is in. */
export class Reassembler {
  private readonly messages = new Map<number, { count: number; chunks: Map<number, Uint8Array> }>();

  add(frame: Uint8Array): { done: Uint8Array | null; progress: Progress | null } {
    if (!isCarouselFrame(frame)) return { done: null, progress: null };
    const msgId = (frame[1]! << 8) | frame[2]!;
    const index = frame[3]!;
    const count = frame[4]!;
    if (count === 0 || index >= count) return { done: null, progress: null };
    let message = this.messages.get(msgId);
    if (!message || message.count !== count) {
      message = { count, chunks: new Map() };
      this.messages.set(msgId, message);
    }
    if (!message.chunks.has(index)) message.chunks.set(index, frame.slice(FRAME_HEADER));
    const bytes = [...message.chunks.values()].reduce((sum, chunk) => sum + chunk.length, 0);
    const progress = { msgId, received: message.chunks.size, count, bytes };
    if (message.chunks.size < count) return { done: null, progress };
    this.messages.delete(msgId);
    const ordered = Array.from({ length: count }, (_, i) => message.chunks.get(i)!);
    return { done: concat(ordered), progress };
  }
}
