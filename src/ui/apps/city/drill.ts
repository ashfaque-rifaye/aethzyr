// "Light Up the Town": the 90-second drill in the Haunted City (spec 04, task 10). The wording lives
// here so the boot screen, the city and the results all say the same thing. The numbers match the
// sim's rules: 3 posters (CHALLENGE_POSTERS), 90% of residents, 90 seconds (CHALLENGE_TICKS).
export const DRILL_NAME = 'Light Up the Town: 90-second drill';

export const DRILL_BRIEF = 'The town is dark. Place 3 QR posters so the signed flood warning reaches 90% of residents in 90 seconds. Forged pages will try to spread.';

/** The three-step how-to, shown the first time the drill opens. */
export const DRILL_STEPS: readonly { readonly title: string; readonly text: string }[] = [
  { title: 'Place posters', text: 'Press ▦ Place QR poster, then click the map. You have 3; each one lights up the streets around it.' },
  { title: 'Press Run', text: '▶ Run starts the 90-second clock. Pause stops it; Reset starts the town again.' },
  { title: 'Watch the reach', text: 'The counter shows how many residents hold the signed warning. Forged pages are stopped by the seal check.' },
];

export const HOWTO_KEY = 'ghost-signal:drill-howto-seen';

/** Has this device already seen the how-to? Storage that fails counts as "seen", so it never nags. */
export function howtoSeen(storage: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return storage ? storage.getItem(HOWTO_KEY) === '1' : true;
  } catch {
    return true;
  }
}

export function markHowtoSeen(storage: Pick<Storage, 'setItem'> | null): void {
  try {
    storage?.setItem(HOWTO_KEY, '1');
  } catch {
    // Private mode: it may show again next time, which is harmless.
  }
}
