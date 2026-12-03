// Pure view model for the sound app: what the seal banner and status lines say.
import type { Telegram, TelegramVerdict } from '../../../core/carriers/telegram.ts';
import { MAX_HOPS } from '../../../core/relay/mailbag.ts';
import { hhmm } from '../../clock.ts';

export type BannerTone = 'ok' | 'forged' | 'unverified' | 'invalid';

export interface SealBanner {
  readonly tone: BannerTone;
  readonly title: string;
  readonly detail: string;
}

export function bannerFor(verdict: TelegramVerdict, keyWords: readonly string[] = []): SealBanner {
  switch (verdict.status) {
    case 'genuine':
      return {
        tone: 'ok',
        title: 'SEAL OK',
        detail: `Signed by ${verdict.key.issuer}. Key words: ${keyWords.join(' ')}.`,
      };
    case 'forged':
      return {
        tone: 'forged',
        title: 'FORGED – REJECTED',
        detail: `Its seal does not match ${verdict.key.issuer}. It will not be shown as genuine or passed on.`,
      };
    case 'unknown-issuer':
      return {
        tone: 'unverified',
        title: 'UNVERIFIED',
        detail: `Unknown key ${verdict.telegram.kid}. Treat this message with caution.`,
      };
    case 'invalid':
      return { tone: 'invalid', title: 'NOT A TELEGRAM', detail: `Could not read it: ${verdict.reason}.` };
  }
}

export function freshLine(t: Telegram, now: number, hops = 0): string {
  return now >= t.expires ? `STALE SINCE ${hhmm(t.expires)}` : `FRESH TO ${hhmm(t.expires)} · HOP ${hops}/${MAX_HOPS}`;
}

export type Tab = 'send' | 'listen';

/** Deep links: PDATelegram opens on Send, PDAListen on Listen. */
export function tabForScreen(screen: string | null): Tab {
  return screen === 'PDATelegram' ? 'send' : 'listen';
}
