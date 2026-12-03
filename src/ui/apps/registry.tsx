// Every Ghost Signal app beyond the built-in windows, in one list. GhostOS 98 (Haunt > Programs),
// Phantom System 8 (ghost menu) and the GhostPilot launcher all read it, and so do the
// /?screen=<design> deep links.
import type { ReactNode } from 'react';
import { MorseApp } from './morse/App.tsx';
import { NewsflashApp } from './newsflash/App.tsx';
import { OnAirApp } from './onair/App.tsx';
import { SheltersApp } from './shelters/App.tsx';
import { RelayApp } from './relay/App.tsx';
import { SafeApp } from './safe/App.tsx';
import { SealedApp } from './sealed/App.tsx';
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
  /** Design files (designs/retro-os/<name>.dc.html) whose deep link opens this app. */
  readonly designs: readonly string[];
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
];

export function registryApp(id: string): RegistryApp | undefined {
  return REGISTRY.find((app) => app.id === id);
}

export function appForScreen(screen: string | null): RegistryApp | undefined {
  return screen ? REGISTRY.find((app) => app.designs.includes(screen)) : undefined;
}
