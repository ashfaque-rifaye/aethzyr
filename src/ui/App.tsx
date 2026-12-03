// Deep-link router: /?screen=<design file name> opens the matching screen.
// Phones get GhostPilot; wider screens get the GhostOS 98 desktop.
import { useState } from 'react';
import { SoundApp } from './apps/sound/App.tsx';
import { tabForScreen } from './apps/sound/model.ts';
import type { Tab } from './apps/sound/model.ts';
import { HauntedDesktop } from './HauntedDesktop.tsx';
import { defaultMood } from './shell/VhsFrame.tsx';
import type { Mood } from './shell/VhsFrame.tsx';
import type { DesktopScreen } from './skins/os98/Desktop.tsx';
import { PilotFrame } from './skins/pilot/PilotFrame.tsx';
import type { PilotButton } from './skins/pilot/PilotFrame.tsx';
import './styles/base.css';

const PAGE_ORDER = [100, 101, 300, 310, 320, 712];

function readParams() {
  const params = new URLSearchParams(window.location.search);
  const loop = params.get('loopback');
  const loopback: 'genuine' | 'forged' | null = loop === 'genuine' ? 'genuine' : loop === 'forged' ? 'forged' : null;
  return { screen: params.get('screen'), loopback };
}

export function PilotSound({ screen, loopback }: { screen: string | null; loopback: 'genuine' | 'forged' | null }) {
  const [tab, setTab] = useState<Tab>(tabForScreen(screen));
  const [viewer, setViewer] = useState<number | null>(null);
  const [listening, setListening] = useState(false);

  function onButton(button: PilotButton) {
    if (button === 'listen') {
      setViewer(null);
      setTab('listen');
    } else if (button === 'receiver') {
      setViewer(viewer ?? 100);
    } else if (button === 'up' || button === 'down') {
      const index = PAGE_ORDER.indexOf(viewer ?? 100);
      const next = (index + (button === 'up' ? -1 : 1) + PAGE_ORDER.length) % PAGE_ORDER.length;
      setViewer(PAGE_ORDER[next] ?? 100);
    }
  }

  return (
    <PilotFrame
      status={listening ? '● LISTENING' : '○ READY'}
      statusOn={listening}
      active={viewer !== null ? 'receiver' : tab === 'listen' ? 'listen' : undefined}
      onButton={onButton}
      disabled={['operator', 'mailbag']}
    >
      <SoundApp tab={tab} onTab={setTab} autoLoopback={loopback} viewer={viewer} onViewer={setViewer} onListening={setListening} />
    </PilotFrame>
  );
}

function desktopScreen(screen: string | null): DesktopScreen {
  return screen === 'OS98' || screen === 'OS98Start' || screen === 'OS98Challenge' ? screen : 'desktop';
}

export function App() {
  const { screen, loopback } = readParams();
  const [mood, setMood] = useState<Mood>(defaultMood);
  const phone = screen?.startsWith('PDA') || (!screen && window.innerWidth < 760);
  if (phone) return <PilotSound screen={screen} loopback={loopback} />;
  return <HauntedDesktop screen={desktopScreen(screen)} mood={mood} onMood={setMood} />;
}
