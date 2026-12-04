// GhostOS 98 with the Haunted City and the Challenge results registered as desktop apps.
// The city passes on the real signed P300, and uses the real seal-check verdicts for P300 and the forged copy.
import { useMemo, useState } from 'react';
import type { SealStatus } from '../core/relay/mailbag.ts';
import type { Received } from '../core/seal/sign.ts';
import { debrief } from '../core/sim/debrief.ts';
import { CHALLENGE_TICKS, DEFAULT_CONFIG, runScenario } from '../core/sim/sim.ts';
import { TOWN_CHALLENGE_ACTIONS, TOWN_FORGED, TOWN_OS98_ACTIONS, townWorld } from '../core/sim/osm-town.ts';
import { CityApp } from './apps/city/App.tsx';
import type { CityPreset } from './apps/city/App.tsx';
import { ChallengeResults } from './apps/city/Challenge.tsx';
import { DRILL_NAME } from './apps/city/drill.ts';
import { resultOf } from './apps/city/model.ts';
import type { ChallengeResult } from './apps/city/model.ts';
import { useEdition } from './data/useEdition.ts';
import type { Mood } from './shell/VhsFrame.tsx';
import { Desktop } from './skins/os98/Desktop.tsx';
import type { DesktopScreen, ExtraApp } from './skins/os98/Desktop.tsx';

function seal(received: Received | null | undefined): SealStatus {
  if (!received) return 'forged';
  return received.kind === 'genuine' ? 'genuine' : received.kind === 'unknown-issuer' ? 'unknown-issuer' : 'forged';
}

/** The tape cued at T+00:47: posters at the school gates and the market square, and a forged P300 in Riverside. */
export const OS98_PRESET: CityPreset = { ticks: 188, actions: TOWN_OS98_ACTIONS };

function challengeFixture(): ChallengeResult {
  const world = townWorld();
  const page = {
    page: {
      header: { page: 300, title: 'Flood warning', area: 'RIVERSIDE', event: 'FLW' as const, issued: 1_793_455_320, expires: 1_793_498_520, issuer: 'CIVPROT', kid: '00000000', lang: 'en' as const, edition: 1, demo: true },
      body: { rows: [] },
    },
    sig: new Uint8Array(64),
  };
  const ctx = { world, config: DEFAULT_CONFIG, page, verdicts: { genuine: 'genuine' as const, forged: 'forged' as const } };
  const final = runScenario(ctx, CHALLENGE_TICKS, TOWN_CHALLENGE_ACTIONS);
  const baseline = runScenario(ctx, CHALLENGE_TICKS, [TOWN_FORGED]);
  return resultOf(final, debrief(world, final, baseline));
}

export function HauntedDesktop({
  screen,
  mood,
  onMood,
  onSwitchTape,
  onSignOff,
  page,
  onPage,
}: {
  screen: DesktopScreen;
  mood: Mood;
  onMood: (m: Mood) => void;
  onSwitchTape?: () => void;
  /** Sign Off Air: back to the boot screen. */
  onSignOff?: () => void;
  /** The page open in the Receiver, kept by the shell so it survives a tape swap. */
  page: number;
  onPage: (page: number) => void;
}) {
  const edition = useEdition();
  const [result, setResult] = useState<ChallengeResult | null>(() => (screen === 'OS98Challenge' ? challengeFixture() : null));
  const [runKey, setRunKey] = useState(0);
  const p300 = edition?.pages.get(300)?.received;
  const bulletin = p300?.kind === 'genuine' ? p300.signed : null;
  const verdicts = useMemo(() => (edition ? { genuine: seal(p300), forged: seal(edition.forgedPage) } : null), [edition, p300]);

  const apps: ExtraApp[] = [
    {
      id: 'city',
      title: 'Haunted City · Blackout Simulator',
      width: 780,
      menu: ['File', 'Simulate', 'View', 'Help'],
      render: (ctx) => (
        <CityApp
          key={runKey}
          page={bulletin}
          verdicts={verdicts}
          glow={mood === 'haunted'}
          preset={screen === 'OS98' && runKey === 0 ? OS98_PRESET : undefined}
          onForged={(district) => ctx.showForged(district)}
          onFinished={(r) => {
            setResult(r);
            ctx.open('challenge');
          }}
        />
      ),
    },
    {
      id: 'challenge',
      title: `Haunted City · ${DRILL_NAME}`,
      width: 1080,
      render: (ctx) => (
        <ChallengeResults
          key={result ? `${result.stats.reached}-${result.stats.forgedBlocked}` : 'none'}
          result={result}
          onReplay={() => {
            setRunKey((k) => k + 1);
            ctx.close('challenge');
            ctx.open('city');
          }}
        />
      ),
    },
  ];

  return (
    <Desktop
      screen={screen}
      mood={mood}
      onMood={onMood}
      extraApps={apps}
      onSwitchTape={onSwitchTape}
      onSignOff={onSignOff}
      // Run Drill…: a fresh city (a new key drops the cued tape and any earlier run).
      onRunDrill={() => setRunKey((k) => k + 1)}
      page={page}
      onPage={onPage}
    />
  );
}
