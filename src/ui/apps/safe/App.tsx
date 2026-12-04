// I'm Safe · Welfare Radiogram (designs/retro-os/OS98Safe, PDASafe): your words become a radiogram
// with a CHECK word count, sealed with your family key. The key never leaves this device.
import { useMemo, useState } from 'react';
import { utf8 } from '../../../core/bytes.ts';
import type { SealedBody } from '../../../core/page/model.ts';
import { acceptRadiogram, check, formatRadiogram, PRECEDENCES } from '../../../core/relay/radiogram.ts';
import type { Precedence } from '../../../core/relay/radiogram.ts';
import { numberGroups, sealRows } from '../../../core/seal/family.ts';
import { hhmm } from '../../clock.ts';
import { useSettings } from '../../data/settings.ts';
import { shelters } from '../shelters/model.ts';
import type { AppCtx } from '../types.ts';
import { MY_CALLSIGN } from '../types.ts';
import { QUICK_ADDS, SAMPLE_WORDS, shorten, soundSeconds } from './model.ts';

export function SafeApp({ ctx }: { ctx: AppCtx }) {
  const [words, setWords] = useState(SAMPLE_WORDS);
  const [quick, setQuick] = useState<string[]>([]);
  const [precedence, setPrecedence] = useState<Precedence>('WELFARE');
  const [family, setFamily] = useState('RAVEN');
  const [key, setKey] = useState('');
  const [sealed, setSealed] = useState<SealedBody | null>(null);
  const [busy, setBusy] = useState(false);
  const { area } = useSettings();
  const p310 = ctx.edition?.pages.get(310)?.received;
  const names = useMemo(() => shelters(p310?.kind === 'genuine' ? p310.signed.page : null).map((s) => s.name), [p310]);
  const text = useMemo(() => shorten(words, names, quick), [words, names, quick]);
  // Only accepted text is sealed: radiogram style, at least one word, one 140-byte frame.
  const accepted = useMemo(() => acceptRadiogram(text), [text]);
  const bytes = utf8(text).length;
  const lines = formatRadiogram({
    nr: 7,
    precedence,
    from: MY_CALLSIGN,
    place: area,
    time: ctx.now ? hhmm(ctx.now).replace(':', '') : '0000',
    to: `${family.toUpperCase() || 'FAMILY'} FAMILY`,
    text: accepted.ok ? accepted.value : text,
  });
  const pilot = ctx.variant === 'pilot';

  async function seal() {
    if (!key.trim() || !accepted.ok) return;
    setBusy(true);
    try {
      setSealed(await sealRows(lines, key, { page: 712 }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gs safe">
      {!pilot ? (
        <section className="gs-panel">
          <div className="gs-label">1 · Say it in your own words</div>
          <label className="visually-hidden" htmlFor="safe-words">
            Your message
          </label>
          <textarea id="safe-words" className="gs-field" style={{ width: '100%' }} value={words} onChange={(e) => setWords(e.target.value)} />
          <p className="gs-note">The Operator shortens it to radiogram style, offline. You check it before sending.</p>
        </section>
      ) : null}
      <section className="gs-panel" aria-label="Radiogram">
        <div className="gs-label">{pilot ? "I'm Safe" : '2 · Check the radiogram'}</div>
        <div className="gs-mono">
          RADIOGRAM NR 0007 PREC {precedence[0]} CHECK {check(text)} {pilot ? '' : `PLACE ${area} `}TIME {lines[0]?.split(' ').at(-1)}
        </div>
        <div className="gs-mono">TO: {family.toUpperCase()} FAMILY · sealed with your family key</div>
        <p className="gs-mono" style={{ margin: '6px 0', fontWeight: 700 }}>
          {text}
        </p>
        <p className={accepted.ok ? 'gs-note' : 'gs-note gs-bad'}>
          {check(text)} words · {bytes} of 140 bytes · about {soundSeconds(bytes)} s of sound
          {accepted.ok ? '' : ` · ${accepted.error}`}
        </p>
      </section>
      <div className="gs-row" role="group" aria-label="Quick add">
        {QUICK_ADDS.map((add) => (
          <button
            key={add}
            type="button"
            className="gs-btn"
            aria-pressed={quick.includes(add)}
            onClick={() => setQuick((q) => (q.includes(add) ? q.filter((x) => x !== add) : [...q, add]))}
          >
            + {add}
          </button>
        ))}
      </div>
      <div className="gs-cols">
        <fieldset className="gs-panel" style={{ margin: 0 }}>
          <legend className="gs-label">Precedence</legend>
          {PRECEDENCES.map((p) => (
            <label key={p} className="gs-row">
              <input type="radio" name="precedence" checked={precedence === p} onChange={() => setPrecedence(p)} />
              {p[0]}
              {p.slice(1).toLowerCase()}
            </label>
          ))}
        </fieldset>
        <section className="gs-panel">
          <div className="gs-label">Seal with family key</div>
          <div className="gs-row">
            <label htmlFor="safe-family">Family</label>
            <input id="safe-family" className="gs-field" size={8} value={family} onChange={(e) => setFamily(e.target.value.replace(/[^A-Za-z-]/g, ''))} />
          </div>
          <div className="gs-row">
            <label htmlFor="safe-key">Key</label>
            <input
              id="safe-key"
              className="gs-field"
              value={key}
              autoComplete="off"
              placeholder="RAVEN-0417 (demo card)"
              onChange={(e) => {
                setKey(e.target.value);
                setSealed(null);
              }}
            />
          </div>
          <p className="gs-note">The key stays on this device.</p>
        </section>
      </div>
      <div className="gs-row">
        <button type="button" className="gs-btn gs-btn--primary" onClick={() => void seal()} disabled={!key.trim() || busy || !accepted.ok}>
          {busy ? 'Sealing…' : 'Seal radiogram'}
        </button>
        <button type="button" className="gs-btn" onClick={() => ctx.openApp('sealed')}>
          Numbers Station
        </button>
      </div>
      {sealed ? (
        <section className="gs-panel" aria-label="Sealed radiogram">
          <div className="gs-label">Sealed · only your family can read it</div>
          <p className="gs-mono">{numberGroups(sealed).slice(0, 12).join(' ')} …</p>
          <p className="gs-note">
            {Math.ceil((sealed.ct.length * 3) / 4)} bytes sealed · relayed by anyone, read only with the key
          </p>
        </section>
      ) : null}
    </div>
  );
}
