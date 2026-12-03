// Pass It On: the relay chain of anonymous callsigns, the hop budget and the page's remaining life.
import { remainingSeconds } from '../../../core/page/freshness.ts';
import type { SignedPage } from '../../../core/page/model.ts';
import { envelope, forward, relayRule } from '../../../core/relay/mailbag.ts';
import type { Envelope } from '../../../core/relay/mailbag.ts';
import { MY_CALLSIGN } from '../types.ts';

/** The demo route: the issuer's page reached us through one neighbour. */
export const UPSTREAM = ['ECHO-7-4'] as const;

export interface RelayView {
  readonly env: Envelope;
  readonly canPassOn: boolean;
  readonly remaining: number;
}

export function relayView(signed: SignedPage, now: number, me = MY_CALLSIGN): RelayView {
  let env = envelope(signed);
  for (const callsign of [...UPSTREAM, me]) env = forward(env, callsign, 'genuine', now) ?? env;
  return { env, canPassOn: relayRule(env, 'genuine', now), remaining: remainingSeconds(signed.page.header, now) };
}

/** The candle: remaining life as HH:MM:SS. */
export function candle(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
