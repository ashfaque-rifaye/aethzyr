// GhostOS 98: an original desktop skin (designs/retro-os/OS98.dc.html, OS98Start.dc.html).
// Desktop icons, draggable windows, a taskbar with the "Haunt" menu, and the Signal Integrity dialog.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { DialUpApp } from '../../apps/dialup/App.tsx';
import { OperatorApp } from '../../apps/operator/App.tsx';
import { ReceiverApp } from '../../apps/receiver/App.tsx';
import { SoundApp } from '../../apps/sound/App.tsx';
import type { Tab } from '../../apps/sound/model.ts';
import { useConnectionLost } from '../../data/online.ts';
import { genuinePages, useEdition, useTapeNow } from '../../data/useEdition.ts';
import { hhmm } from '../../clock.ts';
import { appForScreen, REGISTRY, registryApp } from '../../apps/registry.tsx';
import type { AppCtx } from '../../apps/types.ts';
import { useClearChannel } from '../../shell/ClearChannel.tsx';
import { VhsFrame } from '../../shell/VhsFrame.tsx';
import type { Mood } from '../../shell/VhsFrame.tsx';
import { Window } from '../../shell/Window.tsx';
import { deskReducer, EMPTY_DESK } from '../../shell/windows.ts';
import type { AppId, Desk } from '../../shell/windows.ts';
import { GhostIcon, GraveyardIcon, MailbagIcon, MenuIcon, OperatorIcon, ReceiverIcon, TapeIcon, TelegramIcon, WarningIcon } from './icons.tsx';
import './os98.css';

export interface ExtraApp {
  readonly id: AppId;
  readonly title: string;
  readonly width: number;
  readonly menu?: readonly string[];
  readonly render: (ctx: DesktopContext) => ReactNode;
}

export interface DesktopContext {
  readonly open: (id: AppId) => void;
  readonly close: (id: AppId) => void;
  readonly showForged: (from: string) => void;
}

interface AppMeta {
  readonly title: string;
  readonly width: number;
  readonly x: number;
  readonly y: number;
  readonly menu?: readonly string[];
  readonly dialog?: boolean;
  readonly tone?: 'danger';
}

const META: Record<AppId, AppMeta> = {
  city: { title: 'Haunted City · Blackout Simulator', width: 780, x: 160, y: 48, menu: ['File', 'Simulate', 'View', 'Help'] },
  receiver: { title: 'My Receiver · Teletext', width: 760, x: 160, y: 48, menu: ['File', 'Page', 'View', 'Help'] },
  telegram: { title: 'Telegram Office · Newsflash by sound', width: 430, x: 520, y: 120 },
  operator: { title: 'The Operator · AI', width: 410, x: 968, y: 48 },
  dialup: { title: 'Dial-Up Connection', width: 410, x: 968, y: 368 },
  integrity: { title: 'Signal Integrity', width: 420, x: 520, y: 530, dialog: true, tone: 'danger' },
  control: { title: 'Control Panel', width: 360, x: 400, y: 200 },
  challenge: { title: 'Haunted City · Light Up the Town: 90-second drill', width: 1080, x: 150, y: 56 },
};

/** 'OS98', 'OS98Start', 'OS98Challenge', a registry app's design name, or 'desktop'. */
export type DesktopScreen = string;

function metaOf(id: AppId): AppMeta {
  const builtIn = META[id];
  if (builtIn) return builtIn;
  const app = registryApp(id);
  return app ? { title: app.title, width: app.width, x: app.x, y: app.y } : { title: id, width: 480, x: 200, y: 60 };
}

function initialDesk(screen: DesktopScreen, hasCity: boolean): Desk {
  const open = (desk: Desk, id: AppId, at?: { x: number; y: number }) =>
    deskReducer(desk, { type: 'open', id, x: at?.x ?? metaOf(id).x, y: at?.y ?? metaOf(id).y });
  let desk = EMPTY_DESK;
  const linked = appForScreen(screen);
  if (linked) {
    desk = open(desk, linked.id);
  } else if (screen === 'OS98') {
    desk = open(desk, hasCity ? 'city' : 'receiver');
    desk = open(desk, 'operator');
    desk = open(desk, 'dialup');
    desk = open(desk, 'integrity');
  } else if (screen === 'OS98Start') {
    desk = open(desk, 'receiver', { x: 330, y: 48 });
    desk = open(desk, 'telegram', { x: 950, y: 250 });
  } else if (screen === 'OS98Challenge') {
    desk = open(desk, 'challenge');
  } else {
    desk = open(desk, hasCity ? 'city' : 'receiver');
    desk = open(desk, 'operator');
    desk = open(desk, 'telegram', { x: 968, y: 368 });
  }
  return desk;
}

export interface DesktopProps {
  readonly screen: DesktopScreen;
  readonly mood: Mood;
  readonly onMood: (mood: Mood) => void;
  readonly extraApps?: readonly ExtraApp[];
  readonly onSwitchTape?: () => void;
  /** Sign Off Air…: eject the tape back to the boot screen. */
  readonly onSignOff?: () => void;
  /** Run Drill…: reset the Haunted City to a fresh drill (the desktop then opens it). */
  readonly onRunDrill?: () => void;
  /** The page open in the Receiver, kept by the shell so it survives a tape swap. */
  readonly page: number;
  readonly onPage: (page: number) => void;
}

export function Desktop({ screen, mood, onMood, extraApps = [], onSwitchTape, onSignOff, onRunDrill, page: receiverPage, onPage: setReceiverPage }: DesktopProps) {
  const hasCity = extraApps.some((app) => app.id === 'city');
  const [desk, dispatch] = useReducer(deskReducer, undefined, () => initialDesk(screen, hasCity));
  const [menu, setMenu] = useState<'closed' | 'start' | 'programs'>(screen === 'OS98Start' ? 'programs' : 'closed');
  const [soundTab, setSoundTab] = useState<Tab>('send');
  const [listening, setListening] = useState(false);
  const [forgedFrom, setForgedFrom] = useState('RIVERSIDE');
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

  const open = (id: AppId) => {
    dispatch({ type: 'open', id, x: metaOf(id).x, y: metaOf(id).y });
    setMenu('closed');
  };
  const close = (id: AppId) => dispatch({ type: 'close', id });
  useConnectionLost(() => open('signallost'));
  const ctx: DesktopContext = {
    open,
    close,
    showForged: (from) => {
      setForgedFrom(from);
      open('integrity');
    },
  };

  const clear = useClearChannel();
  const goToPage = (page: number) => {
    setReceiverPage(page);
    clear.show(page);
  };
  const openPage = (page: number) => {
    goToPage(page);
    open('receiver');
  };

  const appCtx: AppCtx = {
    edition,
    now,
    variant: 'os98',
    screen,
    openPage,
    openApp: (target) => {
      if (target === 'listen') {
        setSoundTab('listen');
        open('telegram');
      } else if (META[target] || registryApp(target)) {
        open(target);
      }
    },
  };

  function content(id: AppId): ReactNode {
    const extra = extraApps.find((app) => app.id === id);
    if (extra) return extra.render(ctx);
    switch (id) {
      case 'receiver':
        return <ReceiverApp edition={edition} page={receiverPage} now={now} onPage={goToPage} />;
      case 'telegram':
        return (
          <SoundApp
            tab={soundTab}
            onTab={setSoundTab}
            viewer={null}
            onViewer={(page) => page !== null && openPage(page)}
            onListening={setListening}
          />
        );
      case 'operator':
        return (
          <OperatorApp
            pages={pages}
            now={now}
            onCite={openPage}
            opening={screen === 'OS98' ? ['where can I sleep tonight? I have a dog'] : []}
            draft="where is clean water?"
          />
        );
      case 'dialup':
        return (
          <DialUpApp
            onListen={() => {
              setSoundTab('listen');
              open('telegram');
            }}
          />
        );
      case 'integrity':
        return (
          <div>
            <div style={{ display: 'flex', gap: 12, padding: '12px 10px', fontSize: 15, lineHeight: 1.4 }}>
              <WarningIcon />
              <span>
                A forged P300 arrived from {forgedFrom}. Its seal does not match CIVPROT, so it was rejected and will not be relayed.
              </span>
            </div>
            <p className="os98-demo-note">DEMO / FICTION · NOT A REAL ALERT</p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, padding: '0 0 10px' }}>
              <button type="button" className="raised os98-default" style={{ width: 90 }} onClick={() => close('integrity')}>
                OK
              </button>
              <button
                type="button"
                className="raised"
                style={{ width: 90 }}
                onClick={() => {
                  close('integrity');
                  openPage(300);
                }}
              >
                Details…
              </button>
            </div>
          </div>
        );
      case 'control':
        return (
          <fieldset style={{ border: 0, margin: 0, padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <legend style={{ fontWeight: 600, padding: 0 }}>Mood</legend>
            {(['haunted', 'plain'] as const).map((m) => (
              <label key={m} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 32 }}>
                <input type="radio" name="mood" checked={mood === m} onChange={() => onMood(m)} />
                {m === 'haunted' ? 'Haunted: scanlines, static and rewind' : 'Plain: no effects (also set by reduce motion)'}
              </label>
            ))}
          </fieldset>
        );
      default: {
        const app = registryApp(id);
        return app ? app.render({ ...appCtx, close: () => close(id) }) : null;
      }
    }
  }

  const visible = desk.wins.filter((w) => !w.minimized);
  const title = (id: AppId) => extraApps.find((a) => a.id === id)?.title ?? metaOf(id).title;

  return (
    <VhsFrame tape="GHOST OS 98" mood={mood} osdLeft={screen === 'OS98Start' || screen === 'OS98Challenge' ? 60 : 170}>
      <div className="os98" ref={surface} onPointerDown={(e) => menu !== 'closed' && !(e.target as HTMLElement).closest('.os98-start-menu, .os98-programs, .os98-start') && setMenu('closed')}>
        <svg className="os98-watermark" width="420" height="420" viewBox="0 0 10 9" aria-hidden="true">
          <path fill="#ffffff" d="M3 0h4v1h-4z M1 1h8v1h-8z M0 2h10v1h-10z M0 3h2v1h-2z M4 3h2v1h-2z M8 3h2v1h-2z M0 4h2v1h-2z M4 4h2v1h-2z M8 4h2v1h-2z M0 5h10v3h-10z M0 8h2v1h-2z M3 8h2v1h-2z M6 8h2v1h-2z M9 8h1v1h-1z" />
        </svg>

        {screen !== 'OS98Start' && screen !== 'OS98Challenge' ? (
          <nav className="os98-icons" aria-label="Desktop icons">
            <button type="button" className={`os98-icon${desk.focus === 'city' ? ' is-selected' : ''}`} onClick={() => open(hasCity ? 'city' : 'receiver')}>
              <GhostIcon />
              <span>Haunted City.exe</span>
            </button>
            <button type="button" className="os98-icon" onClick={() => open('receiver')}>
              <ReceiverIcon />
              <span>My Receiver</span>
            </button>
            <button type="button" className="os98-icon" onClick={() => open('telegram')}>
              <TelegramIcon />
              <span>Telegram Office</span>
            </button>
            <button type="button" className="os98-icon" onClick={() => open('operator')}>
              <OperatorIcon />
              <span>The Operator</span>
            </button>
            <button type="button" className="os98-icon" onClick={() => open('mailbag')}>
              <MailbagIcon />
              <span>Mailbag</span>
            </button>
            <button type="button" className="os98-icon" onClick={onSwitchTape} disabled={!onSwitchTape} title={onSwitchTape ? 'Switch Tape' : 'Switch Tape (soon)'}>
              <TapeIcon />
              <span>Switch Tape</span>
            </button>
            {/* Expired pages rest here: the Mailbag keeps them under Stale and never passes them on. */}
            <button type="button" className="os98-icon" onClick={() => open('mailbag')} title="Graveyard: expired pages, in the Mailbag under Stale">
              <GraveyardIcon />
              <span>Graveyard</span>
            </button>
          </nav>
        ) : null}

        {visible.map((w) => {
          const meta = metaOf(w.id);
          const extra = extraApps.find((a) => a.id === w.id);
          if (!extra && registryApp(w.id)?.takeover) {
            return (
              <div key={w.id} className="gs-takeover">
                {content(w.id)}
              </div>
            );
          }
          return (
            <Window
              key={w.id}
              id={w.id}
              title={title(w.id)}
              icon={w.id === 'city' ? <GhostIcon size={16} color="#ffffff" /> : undefined}
              x={w.x}
              y={w.y}
              z={w.z}
              width={extra?.width ?? meta.width}
              focused={desk.focus === w.id}
              tone={meta.tone}
              dialog={meta.dialog}
              bounds={bounds}
              menu={extra?.menu ?? meta.menu}
              canMaximize={w.id === 'city' || w.id === 'receiver'}
              onFocus={() => dispatch({ type: 'focus', id: w.id })}
              onClose={() => close(w.id)}
              onMinimize={meta.dialog ? undefined : () => dispatch({ type: 'minimize', id: w.id })}
              onMove={(x, y) => dispatch({ type: 'move', id: w.id, x, y })}
            >
              {content(w.id)}
            </Window>
          );
        })}

        {menu !== 'closed' ? (
          <nav className="os98-start-menu raised" aria-label="Haunt menu">
            <div className="os98-start-banner" aria-hidden="true">
              <span>
                Ghost<em>OS</em> 98
              </span>
            </div>
            <div className="os98-menu-list">
              <button type="button" className={`os98-mi${menu === 'programs' ? ' is-on' : ''}`} aria-expanded={menu === 'programs'} onClick={() => setMenu(menu === 'programs' ? 'start' : 'programs')}>
                <MenuIcon kind="programs" />
                Programs <span style={{ marginLeft: 'auto' }}>▸</span>
              </button>
              <button type="button" className="os98-mi" onClick={() => open('mailbag')}>
                <MenuIcon kind="mailbag" />
                Mailbag
              </button>
              <button type="button" className="os98-mi" onClick={() => open('receiver')}>
                <MenuIcon kind="find" />
                Find Page…
              </button>
              <button type="button" className="os98-mi" onClick={() => open('control')}>
                <MenuIcon kind="control" />
                Control Panel
              </button>
              <button
                type="button"
                className="os98-mi"
                disabled={!hasCity}
                onClick={() => {
                  onRunDrill?.();
                  close('challenge');
                  open('city');
                }}
              >
                <MenuIcon kind="drill" />
                Run Drill…
              </button>
              <span className="os98-menu-sep" />
              <button type="button" className="os98-mi" onClick={onSwitchTape} disabled={!onSwitchTape}>
                <MenuIcon kind="tape" />
                Switch Tape…
              </button>
              <button
                type="button"
                className="os98-mi"
                disabled={!onSignOff}
                onClick={() => {
                  setMenu('closed');
                  onSignOff?.();
                }}
              >
                <MenuIcon kind="power" />
                Sign Off Air…
              </button>
            </div>
          </nav>
        ) : null}

        {menu === 'programs' ? (
          <nav className="os98-programs raised" aria-label="Programs">
            <button type="button" className="os98-mi is-on" onClick={() => open(hasCity ? 'city' : 'receiver')} disabled={!hasCity}>
              <GhostIcon size={20} color="#e8f7ff" />
              Haunted City
            </button>
            <button type="button" className="os98-mi" onClick={() => open('receiver')}>
              ▣ Receiver
            </button>
            <button type="button" className="os98-mi" onClick={() => open('operator')}>
              ▣ The Operator
            </button>
            <button type="button" className="os98-mi" onClick={() => open('telegram')}>
              ▣ Telegram Office
            </button>
            <button
              type="button"
              className="os98-mi"
              onClick={() => {
                setSoundTab('listen');
                open('telegram');
              }}
            >
              ▣ Listen
            </button>
            {REGISTRY.map((app) => (
              <button key={app.id} type="button" className="os98-mi" onClick={() => open(app.id)}>
                ▣ {app.label}
              </button>
            ))}
          </nav>
        ) : null}

        <footer className="os98-taskbar raised">
          <button type="button" className="os98-start raised" aria-expanded={menu !== 'closed'} aria-haspopup="menu" onClick={() => setMenu(menu === 'closed' ? 'start' : 'closed')}>
            <GhostIcon size={20} color="#0a1f6e" />
            Haunt
          </button>
          {desk.wins.map((w) => (
            <button key={w.id} type="button" className="os98-task raised" aria-pressed={desk.focus === w.id && !w.minimized} onClick={() => dispatch({ type: 'task', id: w.id })}>
              {title(w.id).split(' · ')[0]}
            </button>
          ))}
          <span className="os98-tray sunken">
            <span className={`os98-lamp${listening || pages.length > 0 ? ' os98-lamp--on' : ''}`} title={pages.length > 0 ? 'Ghost Signal locked: signed pages verified' : 'No signal yet'} />
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#000000" strokeWidth="2" aria-hidden="true">
              <path d="M4 9v6h4l5 4V5L8 9z" />
            </svg>
            <span aria-label="Tape time">{now ? hhmm12(now) : '--:--'}</span>
          </span>
        </footer>
      </div>
    </VhsFrame>
  );
}

function hhmm12(unix: number): string {
  const [h, m] = hhmm(unix).split(':').map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
