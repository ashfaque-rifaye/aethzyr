// Window manager state for the desktop skins: open windows, positions, stacking and focus.
/** Built-in ids are 'city', 'receiver', 'telegram', 'operator', 'dialup', 'integrity', 'control' and 'challenge'; registry apps add their own. */
export type AppId = string;

export interface WinState {
  readonly id: AppId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly minimized: boolean;
}

export interface Desk {
  readonly wins: readonly WinState[];
  readonly focus: AppId | null;
  readonly nextZ: number;
}

export type DeskAction =
  | { readonly type: 'open'; readonly id: AppId; readonly x: number; readonly y: number }
  | { readonly type: 'close'; readonly id: AppId }
  | { readonly type: 'focus'; readonly id: AppId }
  | { readonly type: 'move'; readonly id: AppId; readonly x: number; readonly y: number }
  | { readonly type: 'minimize'; readonly id: AppId }
  | { readonly type: 'task'; readonly id: AppId };

export const EMPTY_DESK: Desk = { wins: [], focus: null, nextZ: 1 };

function top(wins: readonly WinState[]): AppId | null {
  const visible = wins.filter((w) => !w.minimized);
  if (visible.length === 0) return null;
  return visible.reduce((a, b) => (b.z > a.z ? b : a)).id;
}

function raise(desk: Desk, id: AppId, patch: Partial<WinState> = {}): Desk {
  // Only an open window can be raised or focused; anything else would leave a dangling focus.
  if (!desk.wins.some((w) => w.id === id)) return desk;
  return {
    wins: desk.wins.map((w) => (w.id === id ? { ...w, ...patch, z: desk.nextZ, minimized: false } : w)),
    focus: id,
    nextZ: desk.nextZ + 1,
  };
}

export function deskReducer(desk: Desk, action: DeskAction): Desk {
  switch (action.type) {
    case 'open': {
      if (desk.wins.some((w) => w.id === action.id)) return raise(desk, action.id);
      const win: WinState = { id: action.id, x: action.x, y: action.y, z: desk.nextZ, minimized: false };
      return { wins: [...desk.wins, win], focus: action.id, nextZ: desk.nextZ + 1 };
    }
    case 'close': {
      const wins = desk.wins.filter((w) => w.id !== action.id);
      return { ...desk, wins, focus: desk.focus === action.id ? top(wins) : desk.focus };
    }
    case 'focus':
      return desk.focus === action.id ? desk : raise(desk, action.id);
    case 'move':
      return { ...desk, wins: desk.wins.map((w) => (w.id === action.id ? { ...w, x: action.x, y: action.y } : w)) };
    case 'minimize': {
      const wins = desk.wins.map((w) => (w.id === action.id ? { ...w, minimized: true } : w));
      return { ...desk, wins, focus: top(wins) };
    }
    case 'task': {
      const win = desk.wins.find((w) => w.id === action.id);
      if (!win) return desk;
      if (desk.focus === action.id && !win.minimized) return deskReducer(desk, { type: 'minimize', id: action.id });
      return raise(desk, action.id);
    }
  }
}

/** Keep a window on the desktop: fully on screen across, and its title bar always reachable. */
export function clampPosition(x: number, y: number, width: number, bounds: { w: number; h: number }): { x: number; y: number } {
  return {
    x: Math.round(Math.min(Math.max(x, 0), Math.max(0, bounds.w - width))),
    y: Math.round(Math.min(Math.max(y, 0), bounds.h - 70)),
  };
}
