// Newsflash and Seal Inspector (designs/retro-os/P8Newsflash): what arrived by sound, every field of
// the telegram, and why the seal check says genuine or forged.
import { useEffect, useState } from 'react';
import { checkTelegram, parseTelegram } from '../../../core/carriers/telegram.ts';
import type { TelegramVerdict } from '../../../core/carriers/telegram.ts';
import { freshness } from '../../../core/page/freshness.ts';
import { hhmm } from '../../clock.ts';
import { soundSeconds } from '../safe/model.ts';
import { myArea } from '../../data/settings.ts';
import type { AppCtx } from '../types.ts';
import { layout } from './model.ts';

export function NewsflashApp({ ctx }: { ctx: AppCtx }) {
  const [forged, setForged] = useState(false);
  const [verdict, setVerdict] = useState<TelegramVerdict | null>(null);
  const bytes = forged ? ctx.edition?.forgedTelegram : ctx.edition?.telegram;
  useEffect(() => {
    let alive = true;
    if (bytes && ctx.edition) void checkTelegram(bytes, ctx.edition.store).then((v) => alive && setVerdict(v));
    return () => {
      alive = false;
    };
  }, [bytes, ctx.edition]);
  if (!bytes || !ctx.edition) return <p className="gs">No newsflash yet.</p>;
  const parsed = parseTelegram(bytes);
  if (!parsed.ok) return <p className="gs gs-bad">Unreadable telegram: {parsed.error}</p>;
  const t = parsed.value.telegram;
  const genuine = verdict?.status === 'genuine';
  const fresh = freshness(t, ctx.now) === 'fresh';
  const mine = t.area === myArea();
  const title = ctx.edition.pages.get(t.page)?.title ?? '';
  const rows: [string, string, boolean | null][] = [
    ['Kind', 'Telegram (newsflash)', null],
    ['Page', `${t.page} · ${title}`, null],
    ['Signed by', genuine ? `${verdict.key.issuer} ✓` : verdict?.status === 'forged' ? `✗ not ${verdict.key.issuer}` : '…', genuine],
    ['Key words', ctx.edition.keyWords.join(' · '), null],
    ['Area', `${t.area}${mine ? ' (yours)' : ' (not your area)'}`, mine],
    ['Issued', `${hhmm(t.issued)} · valid to ${hhmm(t.expires)}`, fresh],
    ['Route', 'Straight from the edition (hop 0 of 6)', null],
    ['Carrier', `Sound · ${bytes.length} bytes · about ${soundSeconds(bytes.length)} s`, null],
  ];
  return (
    <div className="gs newsflash">
      <p className="gs-big" style={{ margin: 0 }}>
        {genuine ? t.text : 'Content withheld: this telegram failed the seal check.'}
      </p>
      <p className={genuine ? 'gs-good' : 'gs-bad'} role="status">
        {genuine
          ? `Seal checked: ${verdict.key.issuer} ✓ · ${mine ? 'for your area' : `for ${t.area}, not your area`} · ${fresh ? `fresh until ${hhmm(t.expires)}` : 'expired'}`
          : 'FORGED – REJECTED · it will not be shown as genuine or passed on'}
      </p>
      <div className="gs-cols">
        <table className="gs-table gs-panel" aria-label="Seal inspector">
          <caption className="gs-label" style={{ textAlign: 'left' }}>
            Seal Inspector · P{t.page} telegram
          </caption>
          <tbody>
            {rows.map(([name, value, good]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td className={good === false ? 'gs-bad' : good ? 'gs-good' : undefined}>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="gs-table gs-panel" aria-label="Bytes">
          <caption className="gs-label" style={{ textAlign: 'left' }}>
            The {bytes.length} bytes
          </caption>
          <tbody>
            {layout(bytes).map((f) => (
              <tr key={f.name}>
                <th scope="row">{f.name}</th>
                <td>{f.length} B</td>
                <td className="gs-mono" style={{ fontSize: 15 }}>
                  {f.hex}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="gs-note">Compare the key words with the ones printed on your area card. If they match, the page is genuine.</p>
      <div className="gs-row">
        <button type="button" className="gs-btn gs-btn--primary" onClick={() => ctx.openApp('telegram')} disabled={!genuine}>
          Pass it on
        </button>
        <button type="button" className="gs-btn" onClick={() => ctx.openPage(t.page)} disabled={!genuine}>
          Open P{t.page}
        </button>
        <button type="button" className="gs-btn" aria-pressed={forged} onClick={() => setForged(!forged)}>
          Inspect the forged copy
        </button>
      </div>
      <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p>
    </div>
  );
}
