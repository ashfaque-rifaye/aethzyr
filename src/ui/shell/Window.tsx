// The shared Window: every app gets its chrome from here, so one app runs in every skin.
// Draggable by the title bar (pointer), or with the arrow keys when the title bar has focus.
// Windows always sit fully on the desktop, and a window taller than the room below it scrolls
// inside, so nothing is cut off at any window size (see stage.ts).
import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { useStageScale } from './Stage.tsx';
import { clampPosition } from './windows.ts';

export interface WindowProps {
  readonly id: string;
  readonly title: string;
  readonly icon?: ReactNode;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly focused: boolean;
  readonly tone?: 'normal' | 'danger';
  readonly dialog?: boolean;
  readonly bounds: { w: number; h: number };
  readonly menu?: readonly string[];
  readonly canMinimize?: boolean;
  readonly canMaximize?: boolean;
  readonly onFocus: () => void;
  readonly onClose: () => void;
  readonly onMinimize?: () => void;
  readonly onMove: (x: number, y: number) => void;
  readonly children: ReactNode;
}

/** Where a window is drawn, and how tall it may grow before its body scrolls. */
export function windowBox(x: number, y: number, width: number, bounds: { w: number; h: number }, reserveBelow: number): { left: number; top: number; maxHeight: number } {
  const { x: left, y: top } = clampPosition(x, y, width, bounds);
  return { left, top, maxHeight: Math.max(120, bounds.h - top - reserveBelow) };
}

/** Drag and keyboard-move handlers for any skin's title bar. Pointer moves are in screen pixels, so they are divided by the stage scale. */
export function useTitleBar(props: Pick<WindowProps, 'x' | 'y' | 'width' | 'bounds' | 'onFocus' | 'onMove'>) {
  const { width, bounds } = props;
  const { x, y } = clampPosition(props.x, props.y, width, bounds);
  const scale = useStageScale();
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button')) return;
    props.onFocus();
    drag.current = { dx: event.clientX / scale - x, dy: event.clientY / scale - y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const next = clampPosition(event.clientX / scale - drag.current.dx, event.clientY / scale - drag.current.dy, width, bounds);
    props.onMove(next.x, next.y);
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 40 : 10;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = delta[event.key];
    if (!move) return;
    event.preventDefault();
    const next = clampPosition(x + move[0], y + move[1], width, bounds);
    props.onMove(next.x, next.y);
  }

  return { onPointerDown, onPointerMove, onPointerUp, onKeyDown, tabIndex: 0 };
}

/** The GhostOS 98 taskbar is 44 px tall: windows stop above it. */
const OS98_RESERVE = 50;

export function Window(props: WindowProps) {
  const { id, title, icon, z, width, focused, tone = 'normal', dialog = false, bounds, menu } = props;
  const bar = useTitleBar(props);
  const box = windowBox(props.x, props.y, width, bounds, OS98_RESERVE);
  const titleId = `win-title-${id}`;

  return (
    <section
      className={`os98-window raised${focused ? ' is-focused' : ''}`}
      style={{ left: box.left, top: box.top, width, maxHeight: box.maxHeight, zIndex: 10 + z }}
      role={dialog ? 'dialog' : 'region'}
      aria-labelledby={titleId}
      onPointerDownCapture={() => !focused && props.onFocus()}
    >
      <div
        className={`os98-title${focused ? '' : ' os98-title--inactive'}${tone === 'danger' ? ' os98-title--danger' : ''}`}
        {...bar}
        aria-label={`${title} title bar. Arrow keys move the window.`}
      >
        <span className="os98-title-text" id={titleId}>
          {icon}
          {title}
        </span>
        <span className="os98-title-buttons">
          {props.canMinimize !== false && props.onMinimize ? (
            <button type="button" className="os98-tbtn raised" aria-label={`Minimise ${title}`} onClick={props.onMinimize}>
              _
            </button>
          ) : null}
          {props.canMaximize ? (
            <button type="button" className="os98-tbtn raised" aria-label={`Maximise ${title}`} disabled>
              □
            </button>
          ) : null}
          <button type="button" className="os98-tbtn raised" aria-label={`Close ${title}`} onClick={props.onClose}>
            ×
          </button>
        </span>
      </div>
      {menu ? (
        <div className="os98-menubar" aria-hidden="true">
          {menu.map((item) => (
            <span key={item}>
              <u>{item[0]}</u>
              {item.slice(1)}
            </span>
          ))}
        </div>
      ) : null}
      <div className="os98-window-body">{props.children}</div>
    </section>
  );
}
