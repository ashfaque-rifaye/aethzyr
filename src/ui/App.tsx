// Deep-link router: /?screen=<design file name> opens the matching screen.
// Desktop: the VCR boot, then tape A (GhostOS 98) or tape B (Phantom System 8), with a rewind
// between them. Phones get GhostPilot.
import { useCallback, useReducer, useState } from 'react';
import { appForScreen, registryApp } from './apps/registry.tsx';
import { hasPageLink } from './apps/scanner/model.ts';
import { DemoLabel, SoundApp } from './apps/sound/App.tsx';
import { useEdition, useTapeNow } from './data/useEdition.ts';
import { tabForScreen } from './apps/sound/model.ts';
import type { Tab } from './apps/sound/model.ts';
import { HauntedDesktop } from './HauntedDesktop.tsx';
import { ClearChannelProvider, useClearChannel } from './shell/ClearChannel.tsx';
import { Intro, introSeen } from './shell/Intro.tsx';
import { initialShell, shellReducer } from './shell/session.ts';
import { isPhoneWidth } from './shell/stage.ts';
import { Stage } from './shell/Stage.tsx';
import { BootScreen, Rewind } from './shell/Tapes.tsx';
import { defaultMood } from './shell/VhsFrame.tsx';
import type { Mood } from './shell/VhsFrame.tsx';
import type { DesktopScreen } from './skins/os98/Desktop.tsx';
import { PhantomDesktop } from './skins/phantom8/Desktop.tsx';
import { PilotHome } from './skins/pilot/PilotHome.tsx';
import { PilotFrame } from './skins/pilot/PilotFrame.tsx';
import type { PilotButton } from './skins/pilot/PilotFrame.tsx';
import './styles/base.css';

const PAGE_ORDER = [100, 101, 300, 310, 320, 712];

function readParams() {
  const params = new URLSearchParams(window.location.search);
  const loop = params.get('loopback');
  const loopback: 'genuine' | 'forged' | null = loop === 'genuine' ? 'genuine' : loop === 'forged' ? 'forged' : null;
  // A poster's QR code opens /#p=<page>: go straight to the scanner, which reads and checks it.
  // Another receiver's page-list code opens /#inv=<list>: go to the Mailbag to swap.
  const phone = isPhoneWidth(window.innerWidth);
  const linked = hasPageLink(window.location.hash)
    ? phone
      ? 'PDAScanner'
      : 'OS98Scanner'
    : /(^#|&)inv=/.test(window.location.hash)
      ? phone
        ? 'PDAMailbag'
        : 'OS98Mailbag'
      : null;
  return { screen: params.get('screen') ?? linked, loopback };
}

export function PilotSound({ screen, loopback }: { screen: string | null; loopback: 'genuine' | 'forged' | null }) {
  const [tab, setTab] = useState<Tab>(tabForScreen(screen));
  const [viewer, setViewer] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  // A desktop deep link opened on a phone (?screen=OS98, OSBoot…) lands on the launcher, unless an
  // app matches it (OS98Safe opens I'm Safe).
  const [home, setHome] = useState(
    screen === 'PDAHome' || screen === 'PDAOperator' || !screen || (!screen.startsWith('PDA') && !appForScreen(screen) && screen !== 'OSAlert'),
  );
  const [app, setApp] = useState<string | null>(appForScreen(screen)?.id ?? null);
  const clear = useClearChannel();
  // Emergency pages (P300–P399) open in Clear Channel; the viewer keeps the page underneath.
  const openViewer = (page: number | null) => {
    setViewer(page);
    if (page !== null) clear.show(page);
  };

  function onButton(button: PilotButton) {
    setApp(button === 'mailbag' ? 'mailbag' : null);
    if (button === 'mailbag') {
      setHome(false);
    } else if (button === 'listen') {
      setHome(false);
      setViewer(null);
      setTab('listen');
    } else if (button === 'receiver') {
      setHome(false);
      openViewer(viewer ?? 100);
    } else if (button === 'operator') {
      setHome(true);
    } else if (button === 'up' || button === 'down') {
      setHome(false);
      const index = PAGE_ORDER.indexOf(viewer ?? 100);
      const next = (index + (button === 'up' ? -1 : 1) + PAGE_ORDER.length) % PAGE_ORDER.length;
      openViewer(PAGE_ORDER[next] ?? 100);
    }
  }

  return (
    <PilotFrame
      status={listening ? '● LISTENING' : '○ READY'}
      statusOn={listening}
      active={app === 'mailbag' ? 'mailbag' : app ? undefined : home ? 'operator' : viewer !== null ? 'receiver' : tab === 'listen' ? 'listen' : undefined}
      onButton={onButton}
      disabled={registryApp('mailbag') ? [] : ['mailbag']}
    >
      {home ? (
        <PilotHome
          askFirst={screen === 'PDAOperator'}
          onOpen={(target) => {
            setHome(false);
            if (target === 'send' || target === 'listen') {
              setViewer(null);
              setTab(target);
            } else if (typeof target === 'string') {
              setApp(target.slice(4));
            } else {
              openViewer(target);
            }
          }}
        />
      ) : app ? (
        <PilotRegistry
          id={app}
          screen={screen}
          onBack={() => {
            setApp(null);
            setHome(true);
          }}
          onPage={(page) => {
            setApp(null);
            openViewer(page);
          }}
          onApp={(target) => {
            if (target === 'telegram' || target === 'listen') {
              setApp(null);
              setViewer(null);
              setTab(target === 'listen' ? 'listen' : 'send');
            } else if (registryApp(target)) {
              setApp(target);
            }
          }}
        />
      ) : (
        <SoundApp tab={tab} onTab={setTab} autoLoopback={loopback} viewer={viewer} onViewer={openViewer} onListening={setListening} />
      )}
    </PilotFrame>
  );
}

function desktopScreen(screen: string | null): DesktopScreen {
  if (screen === 'OSAlert') return 'OS98';
  return screen ?? 'desktop';
}

/** A registry app on the GhostPilot LCD, with a way back to the launcher. */
function PilotRegistry({ id, screen, onBack, onPage, onApp }: { id: string; screen: string | null; onBack: () => void; onPage: (page: number) => void; onApp: (id: string) => void }) {
  const edition = useEdition();
  const now = useTapeNow(edition);
  const app = registryApp(id);
  if (!app) return null;
  return (
    <div className="pilot-app-host">
      <div className="lcd-head">
        <span>{app.label}</span>
        <button type="button" className="lcd-link" onClick={onBack}>
          ◀ Apps
        </button>
      </div>
      {app.render({ edition, now, variant: 'pilot', screen, openPage: onPage, openApp: onApp, close: onBack })}
      <DemoLabel />
    </div>
  );
}

export function App() {
  const { screen } = readParams();
  return (
    <ClearChannelProvider initial={screen === 'OSAlert' ? 300 : null}>
      <Screens />
    </ClearChannelProvider>
  );
}

function Screens() {
  const { screen, loopback } = readParams();
  // Tape, rewind, mood and the open page live here, above both desktops, so they survive a swap.
  const [shell, dispatch] = useReducer(shellReducer, screen, (s) => initialShell(s, defaultMood()));
  // The intro plays before the boot screen on a plain visit (deep links go straight to their screen).
  const [intro, setIntro] = useState(() => !screen || screen === 'OSIntro');
  const [seen] = useState(introSeen);
  const endIntro = useCallback(() => setIntro(false), []);
  const finishRewind = useCallback(() => dispatch({ type: 'rewound' }), []);
  const setMood = useCallback((mood: Mood) => dispatch({ type: 'mood', mood }), []);
  const setPage = useCallback((page: number) => dispatch({ type: 'page', page }), []);
  // Phones and narrow windows get GhostPilot: the desktop tapes would be too small to read there.
  const phone = screen?.startsWith('PDA') || isPhoneWidth(window.innerWidth);
  if (intro) {
    const opening = <Intro mood={shell.mood} seen={seen} phone={phone} onDone={endIntro} />;
    return phone ? opening : <Stage>{opening}</Stage>;
  }
  if (phone) return <PilotSound screen={screen} loopback={loopback} />;
  return <Stage>{desktopView()}</Stage>;

  function desktopView() {
    const { view, mood, page } = shell;
    switch (view.kind) {
      case 'boot':
        return <BootScreen onStart={(tape) => dispatch({ type: 'start', tape })} />;
      case 'rewind':
        return <Rewind from={view.from} to={view.to} mood={mood} frozenAt={view.frozen} onDone={finishRewind} />;
      case 'desk': {
        const swap = () => dispatch({ type: 'swap' });
        const signOff = () => dispatch({ type: 'eject' });
        return view.tape === 'A' ? (
          <HauntedDesktop screen={desktopScreen(screen)} mood={mood} onMood={setMood} onSwitchTape={swap} onSignOff={signOff} page={page} onPage={setPage} />
        ) : (
          <PhantomDesktop screen={screen} mood={mood} onMood={setMood} onSwitchTape={swap} onSignOff={signOff} page={page} onPage={setPage} />
        );
      }
    }
  }
}
