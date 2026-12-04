// The other receiver's page list during a swap. The QR Scanner (or a #inv= link opened by a phone
// camera) puts it here, and the Mailbag reads it to work out what the other device is missing.
import { useSyncExternalStore } from 'react';
import type { InventoryItem } from '../../core/relay/inventory.ts';

export interface TheirList {
  readonly items: readonly InventoryItem[];
  readonly from: 'qr' | 'sound' | 'link';
}

let theirs: TheirList | null = null;
const listeners = new Set<() => void>();

export function setTheirList(next: TheirList | null): void {
  theirs = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheirList(): TheirList | null {
  return useSyncExternalStore(
    subscribe,
    () => theirs,
    () => theirs,
  );
}
