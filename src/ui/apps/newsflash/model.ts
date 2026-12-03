// Seal Inspector: the 140-byte telegram, field by field (layout in src/core/carriers/telegram.ts).
import { toHex } from '../../../core/bytes.ts';
import { TELEGRAM_SIG_BYTES } from '../../../core/carriers/telegram.ts';

export interface Field {
  readonly name: string;
  readonly offset: number;
  readonly length: number;
  readonly hex: string;
}

export function layout(bytes: Uint8Array): Field[] {
  const areaLength = bytes[15] ?? 0;
  const sigStart = bytes.length - TELEGRAM_SIG_BYTES;
  const parts: [string, number, number][] = [
    ['version and flags', 0, 1],
    ['page', 1, 2],
    ['issued (unix s)', 3, 4],
    ['valid (minutes)', 7, 2],
    ['key id', 9, 4],
    ['event', 13, 1],
    ['reserved', 14, 1],
    ['area length', 15, 1],
    ['area', 16, areaLength],
    ['text', 16 + areaLength, sigStart - 16 - areaLength],
    ['P-256 signature', sigStart, TELEGRAM_SIG_BYTES],
  ];
  return parts.map(([name, offset, length]) => {
    const slice = bytes.subarray(offset, offset + length);
    const hex = toHex(slice);
    return { name, offset, length, hex: hex.length > 24 ? `${hex.slice(0, 24)}…` : hex };
  });
}
