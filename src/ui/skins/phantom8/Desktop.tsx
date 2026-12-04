// Phantom System 8: the second original desktop skin (designs/retro-os/OSPhantom.dc.html).
// A menu bar, silver windows with striped title bars, desktop icons on the right and a status strip.
// The same apps as GhostOS 98 run inside, through the shared window contract.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { freshness } from '../../../core/page/freshness.ts';
import { OperatorApp } from '../../apps/operator/App.tsx';
import { ReceiverApp } from '../../apps/receiver/App.tsx';
import { SoundApp } from '../../apps/sound/App.tsx';
import type { Tab } from '../../apps/sound/model.ts';
import { hhmm } from '../../clock.ts';
import { useConnectionLost } from '../../data/online.ts';
import { genuinePages, useEdition, useTapeNow } from '../../data/useEdition.ts';
import { appForScreen, REGISTRY, registryApp } from '../../apps/registry.tsx';
import type { AppCtx } from '../../apps/types.ts';
import { useClearChannel } from '../../shell/ClearChannel.tsx';
import { VhsFrame } from '../../shell/VhsFrame.tsx';
import type { Mood } from '../../shell/VhsFrame.tsx';
import { useTitleBar, windowBox } from '../../shell/Window.tsx';
import type { WindowProps } from '../../shell/Window.tsx';
import { deskReducer, EMPTY_DESK } from '../../shell/windows.ts';
import type { AppId, Desk } from '../../shell/windows.ts';
import { GhostIcon, GraveyardIcon, TapeIcon } from '../os98/icons.tsx';
import './phantom8.css';

/** 'receiver', 'telegram', 'operator', 'dialup' (the Mailbag table), or a registry app id. */
type P8App = AppId;

const META: Record<P8App, { title: string; width: number; x: number; y: number }> = {
  receiver: { title: 'Receiver', width: 560, x: 80, y: 72 },
  telegram: { title: 'Telegram Office', width: 440, x: 680, y: 92 },
  dialup: { title: 'Mailbag', width: 640, x: 420, y: 520 },
  operator: { title: 'Operator Stack', width: 420, x: 700, y: 120 },
};

function metaOf(id: P8App): { title: string; width: number; x: number; y: number } {
  const builtIn = META[id];
  if (builtIn) return builtIn;
  const app = registryApp(id);
  return app ? { title: app.title, width: app.width, x: app.x, y: app.y + 16 } : { title: id, width: 480, x: 200, y: 72 };
}

/** The status strip sits 30 px above the bottom edge: windows stop above it. */
const P8_RESERVE = 70;

function P8Window(props: WindowProps) {
  const bar = useTitleBar(props);
  const box = windowBox(props.x, props.y, props.width, props.bounds, P8_RESERVE);
  const titleId = `p8-title-${props.id}`;
  return (
    <section
      className={`p8-window${props.focused ? ' is-focused' : ''}`}
      style={{ left: box.left, top: box.top, width: props.width, maxHeight: box.maxHeight, zIndex: 10 + props.z }}
      role="region"
      aria-labelledby={titleId}
      onPointerDownCapture={() => !props.focused && props.onFocus()}
    >
      <div className={`p8-title${props.focused ? '' : ' p8-title--inactive'}`} {...bar} aria-label={`${props.title} title bar. Arrow keys move the window.`}>
        <button type="button" className="p8-box p8-box--close" aria-label={`Close ${props.title}`} onClick={props.onClose} />
        <span className="p8-title-text" id={titleId}>
          {props.title}
        </span>
        {props.onMinimize ? <button type="button" className="p8-box p8-box--collapse" aria-label={`Collapse ${props.title}`} onClick={props.onMinimize} /> : null}
      </div>
      <div className="p8-body">{props.children}</div>
    </section>
  );
}

function initial(screen: string | null): Desk {
  let desk = EMPTY_DESK;
  if (screen === 'OSPhantomMore') {
    // The design's layout: Listen on the right, and the Operator Stack in front on the left. With the
    // default positions the Operator opened directly behind the Telegram Office and could not be seen.
    desk = deskReducer(desk, { type: 'open', id: 'telegram', x: 910, y: 70 });
    return deskReducer(desk, { type: 'open', id: 'operator', x: 330, y: 70 });
  }
  const linked = appForScreen(screen);
  const ids: P8App[] = linked ? [linked.id] : ['receiver', 'telegram', 'dialup'];
  for (const id of ids) desk = deskReducer(desk, { type: 'open', id, x: metaOf(id).x, y: metaOf(id).y });
  return desk;
}

export interface PhantomDesktopProps {
  readonly screen: string | null;
  readonly mood: Mood;
  readonly onMood: (mood: Mood) => void;
  readonly onSwitchTape: () => void;
  /** Sign Off Air…: eject the tape back to the boot screen. */
  readonly onSignOff?: () => void;
  /** The page open in the Receiver, kept by the shell so it survives a tape swap. */
  readonly page: number;
  readonly onPage: (page: number) => void;
}

export function PhantomDesktop({ screen, mood, onMood, onSwitchTape, onSignOff, page, onPage: setPage }: PhantomDesktopProps) {
  const [desk, dispatch] = useReducer(deskReducer, undefined, () => initial(screen));
  const [tab, setTab] = useState<Tab>(screen === 'OSPhantomMore' ? 'listen' : 'send');
  const [menuOpen, setMenuOpen] = useState(false);
  const [bounds, setBounds] = useState({ w: 1412, h: 872 });
  const surface = useRef<HTMLDivElement>(null);
  const edition = useEdition();
  const now = useTapeNow(edition);
  const pages = useMemo(() => genuinePages(edition), [edition]);

  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const update = () => setBounds({ w: el.clientWidth, h: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const open = (id: P8App) => dispatch({ type: 'open', id, x: metaOf(id).x, y: metaOf(id).y });
  useConnectionLost(() => open('signallost'));
  const clear = useClearChannel();
  const goToPage = (n: number) => {
    setPage(n);
    clear.show(n);
  };
  const openPage = (n: number) => {
    goToPage(n);
    open('receiver');
  };

  function mailbag(): ReactNode {
    const entries = edition ? [...edition.pages.values()].sort((a, b) => a.number - b.number) : [];
    const bytes = entries.reduce((sum, e) => sum + e.bytes, 0);
    return (
      <div>
        <div className="p8-sub">
          {entries.length} items · {(bytes / 1024).toFixed(1)} KB on Ghost HD · swaps with receivers nearby · forged pages are never stored
        </div>
        <table className="p8-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Page</th>
              <th>Expires</th>
              <th>Seal</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const signed = e.received.kind === 'genuine' ? e.received.signed : null;
              const stale = signed ? freshness(signed.page.header, now) === 'stale' : false;
              const sealed = signed ? !('rows' in signed.page.body) : false;
              return (
                <tr key={e.number} className={`${e.number === page ? 'is-selected' : ''}${stale ? ' is-stale' : ''}`} onClick={() => openPage(e.number)}>
                  <td>
                    <button type="button" className="p8-row-button" onClick={() => openPage(e.number)}>
                      {sealed ? '✉' : '▣'} {e.title}
                      {sealed ? ' (sealed)' : ''}
                    </button>
                  </td>
                  <td>{e.number}</td>
                  <td>{signed ? (stale ? 'expired' : hhmm(signed.page.header.expires)) : '—'}</td>
                  <td>{e.received.kind === 'genuine' ? `${e.received.key.issuer} ✓${sealed ? ' · family key' : ''}` : 'rejected'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  const appCtx: AppCtx = {
    edition,
    now,
    variant: 'p8',
    screen,
    openPage,
    openApp: (target) => {
      if (target === 'listen') {
        setTab('listen');
        open('telegram');
      } else if (target === 'mailbag') {
        open(registryApp('mailbag') ? 'mailbag' : 'dialup');
      } else if (META[target] || registryApp(target)) {
        open(target);
      }
    },
  };

  function content(id: P8App): ReactNode {
    switch (id) {
      case 'receiver':
        return <ReceiverApp edition={edition} page={page} now={now} onPage={goToPage} size={18} />;
      case 'telegram':
        return <SoundApp tab={tab} onTab={setTab} viewer={null} onViewer={(n) => n !== null && openPage(n)} />;
      case 'operator':
        return <OperatorApp pages={pages} now={now} onCite={openPage} opening={screen === 'OSPhantomMore' ? ['where is clean water?'] : []} />;
      case 'dialup':
        return mailbag();
      default: {
        const app = registryApp(id);
        return app ? app.render({ ...appCtx, close: () => dispatch({ type: 'close', id }) }) : null;
      }
    }
  }

  const focusedTitle = desk.focus ? metaOf(desk.focus).title.split(' · ')[0]! : 'Ghost HD';
  return (
    <VhsFrame
      tape="PHANTOM SYSTEM 8"
      mood={mood}
      counterStart={12 * 60 + 49}
      osdLeft={80}
      osdTop={36}
      osdRight={180}
      background="repeating-linear-gradient(45deg, #4c5891 0 2px, #55629c 2px 4px)"
    >
      <div className="p8" ref={surface}>
        <header className="p8-menubar">
          <button type="button" className="p8-ghost" aria-label="Ghost menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            <GhostIcon size={18} color="#1a1a1a" />
          </button>
          <strong>{focusedTitle}</strong>
          {['File', 'Edit', 'View', 'Signal', 'Special'].map((m) => (
            <span key={m} aria-hidden="true">
              {m}
            </span>
          ))}
          <span className="p8-clock">{now ? hhmm(now) : '--:--'}</span>
          <span className="p8-switcher">
            <GhostIcon size={16} color="#1a1a8a" />
            {focusedTitle} ▾
          </span>
        </header>
        {menuOpen ? (
          <nav className="p8-menu" aria-label="Ghost menu">
            <button type="button" onClick={() => { setMenuOpen(false); open('receiver'); }}>Receiver</button>
            <button type="button" onClick={() => { setMenuOpen(false); setTab('send'); open('telegram'); }}>Telegram Office</button>
            <button type="button" onClick={() => { setMenuOpen(false); open('operator'); }}>Operator Stack</button>
            <button type="button" onClick={() => { setMenuOpen(false); setTab('listen'); open('telegram'); }}>Listen</button>
            {REGISTRY.map((app) => (
              <button key={app.id} type="button" onClick={() => { setMenuOpen(false); open(app.id); }}>
                {app.label}
              </button>
            ))}
            <button type="button" onClick={() => { setMenuOpen(false); onMood(mood === 'haunted' ? 'plain' : 'haunted'); }}>
              Mood: {mood === 'haunted' ? 'Haunted → Plain' : 'Plain → Haunted'}
            </button>
            <button type="button" onClick={() => { setMenuOpen(false); onSwitchTape(); }}>Swap Tape…</button>
            {onSignOff ? <button type="button" onClick={() => { setMenuOpen(false); onSignOff(); }}>Sign Off Air…</button> : null}
          </nav>
        ) : null}

        <nav className="p8-icons" aria-label="Desktop icons">
          <button type="button" className="p8-icon" onClick={() => open('dialup')}>
            <svg width="40" height="30" viewBox="0 0 40 30" aria-hidden="true">
              <rect x="2" y="6" width="36" height="20" fill="#d8d8d8" stroke="#1a1a1a" />
              <rect x="6" y="18" width="10" height="3" fill="#2fd47a" />
            </svg>
            <span>Ghost HD</span>
          </button>
          <button type="button" className="p8-icon" onClick={onSwitchTape}>
            <TapeIcon size={40} />
            <span>Swap Tape</span>
          </button>
          <button type="button" className="p8-icon" onClick={() => open('operator')}>
            <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
              <rect x="6" y="4" width="28" height="32" fill="#f4f1e6" stroke="#1a1a1a" />
              <rect x="10" y="10" width="20" height="3" fill="#1a1a1a" />
              <rect x="10" y="16" width="20" height="3" fill="#1a1a1a" />
              <rect x="10" y="22" width="14" height="3" fill="#1a1a1a" />
            </svg>
            <span>Operator Stack</span>
          </button>
        </nav>
        {/* Expired pages rest here: the Mailbag keeps them under Stale and never passes them on. */}
        <button type="button" className="p8-icon p8-icon--graveyard" onClick={() => open(registryApp('mailbag') ? 'mailbag' : 'dialup')} title="Graveyard: expired pages, in the Mailbag under Stale">
          <GraveyardIcon />
          <span>Graveyard</span>
        </button>

        {desk.wins
          .filter((w) => !w.minimized)
          .map((w) => {
            const id = w.id as P8App;
            if (registryApp(id)?.takeover) {
              return (
                <div key={id} className="gs-takeover">
                  {content(id)}
                </div>
              );
            }
            return (
              <P8Window
                key={id}
                id={id}
                title={id === 'receiver' ? `Receiver · P${page}` : metaOf(id).title}
                x={w.x}
                y={w.y}
                z={w.z}
                width={metaOf(id).width}
                focused={desk.focus === id}
                bounds={bounds}
                onFocus={() => dispatch({ type: 'focus', id })}
                onClose={() => dispatch({ type: 'close', id })}
                onMinimize={() => dispatch({ type: 'minimize', id })}
                onMove={(x, y) => dispatch({ type: 'move', id, x, y })}
              >
                {content(id)}
              </P8Window>
            );
          })}

        <div className="p8-strip" aria-label="Status strip">
          <span>
            <span className={`p8-lamp${pages.length > 0 ? ' is-on' : ''}`} aria-hidden="true" />
            {pages.length > 0 ? 'Signal locked' : 'No signal'}
          </span>
          <span>Edition 1</span>
          <button type="button" onClick={onSwitchTape}>
            Tape B ▸ A
          </button>
        </div>
      </div>
    </VhsFrame>
  );
}
