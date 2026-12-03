import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { clearChannel } from '../../core/page/clearchannel.ts';
import { DEMO_LABEL } from '../../core/page/model.ts';
import type { Page } from '../../core/page/model.ts';
import { ClearChannelCard } from './ClearChannel.tsx';

afterEach(cleanup);

function p300(demo: boolean): Page {
  return {
    header: { page: 300, title: 'Flood warning', area: 'RIVERSIDE', event: 'FLW', issued: 1_793_455_320, expires: 1_793_498_520, issuer: 'CIVPROT', kid: '6e971fb8', lang: 'en', edition: 1, demo },
    body: {
      rows: [
        '^w P300 CIVPROT',
        '^R^k FLOOD WARNING · RIVERSIDE',
        '^y WHAT     ^wThe River Ash will flood',
        '^w          the Riverside district.',
        '^y DO THIS  ^wMove uphill now.',
        ...(demo ? [DEMO_LABEL] : []),
      ],
    },
  };
}

const noop = () => undefined;

describe('Clear Channel', () => {
  it('a demo alert keeps the DEMO label and is never announced assertively', () => {
    const view = clearChannel(p300(true))!;
    render(<ClearChannelCard view={view} issuer="CIVPROT" demoKey area="RIVERSIDE" issued={1_793_455_320} speech="idle" onRead={noop} onClose={noop} />);
    expect(screen.getByText('DEMO / FICTION · NOT A REAL ALERT')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('dialog').textContent).toContain('The River Ash will flood the Riverside district.');
    expect(screen.getByText('Move uphill now.')).toBeTruthy();
    expect(screen.getByText('01 NOV 02:02 UTC')).toBeTruthy();
  });

  it('only a page signed by a non-demo key and not marked demo is a real alert', () => {
    const view = clearChannel(p300(false))!;
    render(<ClearChannelCard view={view} issuer="CIVPROT" demoKey={false} area="RIVERSIDE" issued={1_793_455_320} speech="idle" onRead={noop} onClose={noop} />);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByText('DEMO / FICTION · NOT A REAL ALERT')).toBeNull();
  });

  it('a demo page signed with a real key, or a real page signed with the demo key, is still treated as a demo', () => {
    render(<ClearChannelCard view={clearChannel(p300(true))!} issuer="CIVPROT" demoKey={false} area="RIVERSIDE" issued={0} speech="idle" onRead={noop} onClose={noop} />);
    render(<ClearChannelCard view={clearChannel(p300(false))!} issuer="CIVPROT" demoKey area="RIVERSIDE" issued={0} speech="idle" onRead={noop} onClose={noop} />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getAllByText('DEMO / FICTION · NOT A REAL ALERT')).toHaveLength(2);
  });
});
