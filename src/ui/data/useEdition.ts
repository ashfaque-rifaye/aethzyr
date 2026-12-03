import { useEffect, useState } from 'react';
import type { SignedPage } from '../../core/page/model.ts';
import { tapeNow } from '../clock.ts';
import { loadEdition } from './edition.ts';
import type { Edition } from './edition.ts';

export function useEdition(): Edition | null {
  const [edition, setEdition] = useState<Edition | null>(null);
  useEffect(() => {
    let alive = true;
    void loadEdition().then((loaded) => alive && setEdition(loaded));
    return () => {
      alive = false;
    };
  }, []);
  return edition;
}

/** Tape time, ticking once a second (0 until the edition has loaded). */
export function useTapeNow(edition: Edition | null): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!edition) return;
    const tick = () => setNow(tapeNow(edition.issued));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [edition]);
  return now;
}

/** Pages that passed the seal check. Only these are shown as genuine, relayed or quoted. */
export function genuinePages(edition: Edition | null): SignedPage[] {
  if (!edition) return [];
  return [...edition.pages.values()].flatMap((entry) => (entry.received.kind === 'genuine' ? [entry.received.signed] : []));
}
