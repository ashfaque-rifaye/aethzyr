import { useEffect, useState, useSyncExternalStore } from 'react';
import type { SignedPage } from '../../core/page/model.ts';
import { tapeNow } from '../clock.ts';
import { currentEdition, loadEdition, subscribeEdition } from './edition.ts';
import type { Edition } from './edition.ts';

/** The pages this device holds (null while loading). Re-renders when a page arrives or is forgotten. */
export function useEdition(): Edition | null {
  const edition = useSyncExternalStore(subscribeEdition, currentEdition, currentEdition);
  useEffect(() => {
    void loadEdition();
  }, []);
  return edition;
}

/** Tape time, ticking once a second (0 until the edition has loaded). */
export function useTapeNow(edition: Edition | null): number {
  const issued = edition?.issued ?? null;
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (issued === null) return;
    const tick = () => setNow(tapeNow(issued));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [issued]);
  return now;
}

/** Pages that passed the seal check. Only these are shown as genuine, relayed or quoted. */
export function genuinePages(edition: Edition | null): SignedPage[] {
  if (!edition) return [];
  return [...edition.pages.values()].flatMap((entry) => (entry.received.kind === 'genuine' ? [entry.received.signed] : []));
}
