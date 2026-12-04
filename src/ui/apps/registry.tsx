// Every Ghost Signal app beyond the built-in windows, in one list. GhostOS 98 (Haunt > Programs),
// Phantom System 8 (ghost menu) and the GhostPilot launcher all read it, and so do the
// /?screen=<design> deep links.
import type { ReactNode } from 'react';
import { BroadcastApp } from './broadcast/App.tsx';
import { MailbagApp } from './mailbag/App.tsx';
import { MorseApp } from './morse/App.tsx';
import { NewsflashApp } from './newsflash/App.tsx';
import { OnAirApp } from './onair/App.tsx';
import { PosterApp } from './poster/App.tsx';
import { ScannerApp } from './scanner/App.tsx';
import { SheltersApp } from './shelters/App.tsx';
import { RelayApp } from './relay/App.tsx';
import { SafeApp } from './safe/App.tsx';
import { SealedApp } from './sealed/App.tsx';
import { SetupApp } from './setup/App.tsx';
import { SignalLostApp } from './signallost/App.tsx';
import { StationApp } from './station/App.tsx';
import type { AppCtx } from './types.ts';
import './common.css';

export interface RegistryApp {
  readonly id: string;
  readonly title: string;
  /** Label in menus and on the launcher. */
  readonly label: string;
  readonly width: number;
  readonly x: number;
  readonly y: number;
  /**
   * Deep links (/?screen=<name>) that open this app: the design files in designs/retro-os/, plus
   * OS98…/PDA… names for apps that have no reference design.
   */
  readonly designs: readonly string[];
  /** Fills the whole screen instead of opening in a window (desktop skins only). */
  readonly takeover?: boolean;
  readonly render: (ctx: AppCtx) => ReactNode;
}

export const REGISTRY: readonly RegistryApp[] = [
  { id: 'safe', title: "I'm Safe · Welfare Radiogram", label: "I'm Safe", width: 720, x: 300, y: 56, designs: ['OS98Safe', 'PDASafe'], render: (ctx) => <SafeApp ctx={ctx} /> },
  { id: 'relay', title: 'Pass It On · P300 Flood warning', label: 'Pass It On', width: 640, x: 380, y: 56, designs: ['OS98Relay'], render: (ctx) => <RelayApp ctx={ctx} /> },
  { id: 'morse', title: 'Morse Beacon · readable with no app', label: 'Morse Beacon', width: 520, x: 420, y: 56, designs: ['OS98Morse'], render: (ctx) => <MorseApp ctx={ctx} /> },
  { id: 'sealed', title: 'Numbers Station', label: 'Numbers Station', width: 640, x: 360, y: 64, designs: ['P8Sealed'], render: (ctx) => <SealedApp ctx={ctx} /> },
  { id: 'onair', title: 'Read On Air', label: 'Read On Air', width: 760, x: 300, y: 56, designs: ['P8OnAir'], render: (ctx) => <OnAirApp ctx={ctx} /> },
  { id: 'shelters', title: 'Receiver · P310 Shelters', label: 'Shelters', width: 1040, x: 120, y: 56, designs: ['P8Shelters'], render: (ctx) => <SheltersApp ctx={ctx} /> },
  { id: 'newsflash', title: 'Seal Inspector · Newsflash', label: 'Newsflash', width: 960, x: 160, y: 56, designs: ['P8Newsflash'], render: (ctx) => <NewsflashApp ctx={ctx} /> },
  { id: 'mailbag', title: 'Mailbag · store and forward', label: 'Mailbag', width: 560, x: 420, y: 56, designs: ['PDAMailbag', 'OS98Mailbag'], render: (ctx) => <MailbagApp ctx={ctx} /> },
  { id: 'signallost', title: 'Signal Lost', label: 'Signal Lost', width: 640, x: 0, y: 0, designs: ['P8SignalLost'], takeover: true, render: (ctx) => <SignalLostApp ctx={ctx} /> },
  { id: 'setup', title: 'Ghost Signal Setup', label: 'Setup', width: 780, x: 316, y: 120, designs: ['OS98Setup'], render: (ctx) => <SetupApp ctx={ctx} /> },
  { id: 'poster', title: 'Poster Maker · a page as one QR code', label: 'Poster Maker', width: 860, x: 200, y: 48, designs: ['OS98Poster', 'PDAPoster'], render: (ctx) => <PosterApp ctx={ctx} /> },
  { id: 'scanner', title: 'QR Scanner · read a poster', label: 'QR Scanner', width: 760, x: 260, y: 56, designs: ['OS98Scanner', 'PDAScanner'], render: (ctx) => <ScannerApp ctx={ctx} /> },
  { id: 'station', title: 'The Station · Ghost Editor drafts', label: 'The Station', width: 1200, x: 100, y: 40, designs: ['OS98Station', 'PDAStation'], render: (ctx) => <StationApp ctx={ctx} /> },
  {
    id: 'broadcast',
    title: 'Ghost Broadcast · old TV, new news',
    label: 'Ghost Broadcast',
    width: 900,
    x: 250,
    y: 48,
    designs: ['Broadcast', 'OS98Broadcast', 'P8Broadcast', 'PDABroadcast'],
    render: (ctx) => <BroadcastApp ctx={ctx} />,
  },
];

export function registryApp(id: string): RegistryApp | undefined {
  return REGISTRY.find((app) => app.id === id);
}

export function appForScreen(screen: string | null): RegistryApp | undefined {
  return screen ? REGISTRY.find((app) => app.designs.includes(screen)) : undefined;
}
