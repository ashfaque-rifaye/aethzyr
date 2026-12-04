// The shell's own state: which tape is in the deck, the rewind between tapes, the mood, and the page
// open in the Receiver. Both desktops read the open page from here, so swapping tapes keeps it
// (spec 06, requirement 2.2 and Property 3). The Mailbag and the keys live in the edition store
// (data/edition.ts), outside the shell and outside every desktop, so no shell action can drop them.
import type { TapeId } from './Tapes.tsx';
import type { Mood } from './VhsFrame.tsx';

export type View =
  | { readonly kind: 'boot' }
  | { readonly kind: 'desk'; readonly tape: TapeId }
  | { readonly kind: 'rewind'; readonly from: TapeId; readonly to: TapeId; readonly frozen?: number };

export interface Shell {
  readonly view: View;
  readonly mood: Mood;
  /** The page open in the Receiver: the same page on both tapes. */
  readonly page: number;
}

export type ShellAction =
  /** PRESS START on the boot screen. */
  | { readonly type: 'start'; readonly tape: TapeId }
  /** Swap Tape: rewind to the other tape. */
  | { readonly type: 'swap' }
  /** The rewind has finished. */
  | { readonly type: 'rewound' }
  /** Sign Off Air: eject the tape and go back to the boot screen. The page and the mood stay. */
  | { readonly type: 'eject' }
  | { readonly type: 'mood'; readonly mood: Mood }
  | { readonly type: 'page'; readonly page: number };

export function otherTape(tape: TapeId): TapeId {
  return tape === 'A' ? 'B' : 'A';
}

export function initialView(screen: string | null): View {
  if (screen === 'OSBoot') return { kind: 'boot' };
  if (screen === 'OSRewind') return { kind: 'rewind', from: 'A', to: 'B', frozen: 0.68 };
  if (screen === 'OSPhantom' || screen === 'OSPhantomMore' || screen?.startsWith('P8')) return { kind: 'desk', tape: 'B' };
  if (screen?.startsWith('OS98') || screen === 'OSAlert' || screen === 'Broadcast') return { kind: 'desk', tape: 'A' };
  return { kind: 'boot' };
}

/**
 * The page the Receiver opens on. Emergency pages open in Clear Channel, so normal use starts on
 * the index; only the design deep links show another page, as their reference screens do.
 */
export function initialPage(screen: string | null): number {
  if (screen === 'OS98Start') return 310;
  if (screen === 'OSPhantom') return 300;
  return 100;
}

export function initialShell(screen: string | null, mood: Mood): Shell {
  return { view: initialView(screen), mood, page: initialPage(screen) };
}

/** Switch to tape `to` (the other tape by default) through the rewind. Only the view changes. */
export function switchOS(shell: Shell, to?: TapeId): Shell {
  if (shell.view.kind !== 'desk') return shell;
  const target = to ?? otherTape(shell.view.tape);
  if (target === shell.view.tape) return shell;
  return { ...shell, view: { kind: 'rewind', from: shell.view.tape, to: target } };
}

export function shellReducer(shell: Shell, action: ShellAction): Shell {
  switch (action.type) {
    case 'start':
      return shell.view.kind === 'boot' ? { ...shell, view: { kind: 'desk', tape: action.tape } } : shell;
    case 'swap':
      return switchOS(shell);
    case 'rewound':
      return shell.view.kind === 'rewind' ? { ...shell, view: { kind: 'desk', tape: shell.view.to } } : shell;
    case 'eject':
      return shell.view.kind === 'desk' ? { ...shell, view: { kind: 'boot' } } : shell;
    case 'mood':
      return shell.mood === action.mood ? shell : { ...shell, mood: action.mood };
    case 'page':
      return shell.page === action.page ? shell : { ...shell, page: action.page };
  }
}
