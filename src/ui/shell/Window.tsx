// The shared Window: every app gets its chrome from here, so one app runs in every skin.
// Draggable by the title bar (pointer), or with the arrow keys when the title bar has focus.
import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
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

/** Drag and keyboard-move handlers for any skin's title bar. */
export function useTitleBar(props: Pick<WindowProps, 'x' | 'y' | 'width' | 'bounds' | 'onFocus' | 'onMove'>) {
  const { x, y, width, bounds } = props;
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button')) return;
    props.onFocus();
    drag.current = { dx: event.clientX - x, dy: event.clientY - y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const next = clampPosition(event.clientX - drag.current.dx, event.clientY - drag.current.dy, width, bounds);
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

export function Window(props: WindowProps) {
  const { id, title, icon, x, y, z, width, focused, tone = 'normal', dialog = false, bounds, menu } = props;
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const titleId = `win-title-${id}`;

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button')) return;
    props.onFocus();
    drag.current = { dx: event.clientX - x, dy: event.clientY - y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const next = clampPosition(event.clientX - drag.current.dx, event.clientY - drag.current.dy, width, bounds);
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

  return (
    <section
      className={`os98-window raised${focused ? ' is-focused' : ''}`}
      style={{ left: x, top: y, width, zIndex: 10 + z }}
      role={dialog ? 'dialog' : 'region'}
      aria-labelledby={titleId}
      onPointerDownCapture={() => !focused && props.onFocus()}
    >
      <div
        className={`os98-title${focused ? '' : ' os98-title--inactive'}${tone === 'danger' ? ' os98-title--danger' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={onKeyDown}
        tabIndex={0}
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
