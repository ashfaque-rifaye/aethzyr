// GhostPilot launcher (designs/retro-os/PDAHome.dc.html) and the Operator on the phone (PDAOperator):
// questions are answered offline, only from signed pages, with a citation for every answer.
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { answer } from '../../../core/operator/operator.ts';
import type { OperatorAnswer } from '../../../core/operator/operator.ts';
import { REGISTRY } from '../../apps/registry.tsx';
import { DemoLabel } from '../../apps/sound/App.tsx';
import { hhmm } from '../../clock.ts';
import { genuinePages, useEdition, useTapeNow } from '../../data/useEdition.ts';
import './pilot-home.css';

export type PilotTarget = 'send' | 'listen' | number | `app:${string}`;

/** Launcher icons for registry apps, reusing the design's pixel icons. */
const APP_ICONS: Readonly<Record<string, string>> = {
  safe: "I'm Safe",
  mailbag: 'Mailbag',
  morse: 'Morse',
  sealed: 'Sealed',
  setup: 'Settings',
  relay: 'Listen',
  onair: 'Operator',
  shelters: 'Receiver',
  newsflash: 'Telegram',
  signallost: 'Receiver',
  poster: 'Poster',
  scanner: 'QR',
  station: 'Station',
  broadcast: 'Receiver',
};

const ICONS: Record<string, string> = {
  Receiver: 'M2 4h13v10h-13z M3 5v8h11v-8z M5 7h7v4h-7z M5 1h1v3h-1z M11 1h1v3h-1z',
  Listen: 'M1 8h2v1h-2z M3 5h1v7h-1z M5 3h1v11h-1z M7 6h1v5h-1z M9 2h1v13h-1z M11 5h1v7h-1z M13 7h1v3h-1z M14 8h2v1h-2z',
  Operator: 'M5 2h7v6h-7z M6 3v4h5v-4z M7 8h3v5h-3z M4 13h9v2h-9z M8 4h1v2h-1z',
  Telegram: 'M2 2h13v13h-13z M3 3v11h11v-11z M4 5h9v1h-9z M4 8h9v1h-9z M4 11h6v1h-6z',
  "I'm Safe": 'M8 2h1v1h-1z M7 3h3v1h-3z M6 4h5v1h-5z M5 5h7v6h-7z M7 7h1v2h-1z M9 7h1v2h-1z M4 11h9v1h-9z M3 12h11v3h-11z',
  Mailbag: 'M2 4h13v3h-13z M3 7h11v8h-11z M4 8v6h9v-6z M7 9h3v1h-3z',
  Morse: 'M2 7h2v2h-2z M5 7h6v2h-6z M12 7h2v2h-2z M2 11h6v2h-6z M9 11h2v2h-2z M12 11h3v2h-3z M2 3h2v2h-2z M5 3h2v2h-2z M8 3h6v2h-6z',
  Sealed: 'M5 8h7v7h-7z M6 4h1v4h-1z M10 4h1v4h-1z M7 3h3v1h-3z M8 10h1v3h-1z',
  Settings: 'M7 1h3v3h-3z M7 13h3v3h-3z M1 7h3v3h-3z M13 7h3v3h-3z M5 5h7v7h-7z M7 7v3h3v-3z',
  Poster: 'M3 1h11v15h-11z M4 2v13h9v-13z M5 3h3v3h-3z M10 3h2v1h-2z M5 8h7v1h-7z M5 10h7v1h-7z M5 12h5v1h-5z',
  Station: 'M8 1h1v2h-1z M5 2h1v3h-1z M11 2h1v3h-1z M3 1h1v5h-1z M13 1h1v5h-1z M7 4h3v2h-3z M7 6h1v5h-1z M9 6h1v5h-1z M6 11h1v4h-1z M10 11h1v4h-1z M7 11h3v1h-3z M4 15h9v1h-9z',
  QR: 'M1 1h6v6h-6z M2 2v4h4v-4z M3 3h2v2h-2z M10 1h6v6h-6z M11 2v4h4v-4z M12 3h2v2h-2z M1 10h6v6h-6z M2 11v4h4v-4z M3 12h2v2h-2z M10 10h2v2h-2z M13 10h3v1h-3z M10 13h1v3h-1z M12 13h4v3h-4z',
};

export function PilotHome({ askFirst = false, onOpen }: { askFirst?: boolean; onOpen: (target: PilotTarget) => void }) {
  const edition = useEdition();
  const now = useTapeNow(edition);
  const pages = useMemo(() => genuinePages(edition), [edition]);
  const [asking, setAsking] = useState(askFirst);
  const [question, setQuestion] = useState('where is clean water?');
  const [reply, setReply] = useState<{ q: string; a: OperatorAnswer } | null>(null);

  function ask(event?: FormEvent) {
    event?.preventDefault();
    const q = question.trim();
    if (q && pages.length > 0) setReply({ q, a: answer(q, pages, now) });
  }

  // The deep link opens with the drafted question answered, once the signed pages have loaded.
  useEffect(() => {
    if (asking && !reply && pages.length > 0) setReply({ q: question.trim(), a: answer(question.trim(), pages, now) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages]);

  const apps: { name: string; icon: string; target?: PilotTarget | 'operator' }[] = [
    { name: 'Receiver', icon: 'Receiver', target: 100 },
    { name: 'Listen', icon: 'Listen', target: 'listen' },
    { name: 'Operator', icon: 'Operator', target: 'operator' },
    { name: 'Telegram', icon: 'Telegram', target: 'send' },
    ...REGISTRY.map((app) => ({ name: app.label, icon: APP_ICONS[app.id] ?? 'Settings', target: `app:${app.id}` as const })),
  ];

  return (
    <div className="pilot-home">
      <div className="lcd-head">
        <span>{asking ? 'Operator' : 'Ghost Signal ▾'}</span>
        <span>{now ? hhmm(now) : '--:--'} ▮▮▮▯</span>
      </div>
      {asking ? (
        <section className="pilot-operator" aria-label="Ask the Operator">
          <form onSubmit={ask} className="pilot-ask">
            <label htmlFor="pilot-q" className="visually-hidden">
              Your question
            </label>
            <input id="pilot-q" value={question} onChange={(e) => setQuestion(e.target.value)} />
            <button type="submit" className="lcd-btn lcd-btn--solid" disabled={pages.length === 0}>
              ASK
            </button>
          </form>
          <div className="pilot-answer" aria-live="polite">
            {reply ? (
              <>
                <p className="pilot-q">› {reply.q}</p>
                <ul>
                  {reply.a.sentences.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
                {reply.a.citations.length > 0 ? (
                  <p className="pilot-cite">
                    SOURCE:{' '}
                    {reply.a.citations.map((c) => (
                      <button key={c.page} type="button" className="lcd-link" onClick={() => onOpen(c.page)}>
                        P{c.page} ✓ {hhmm(c.issued)}
                      </button>
                    ))}{' '}
                    · OFFLINE
                  </p>
                ) : (
                  <p className="pilot-cite">NO SOURCE · NOTHING MADE UP</p>
                )}
              </>
            ) : (
              <p>Answers come only from signed pages on this phone, and always name the page.</p>
            )}
          </div>
          <button type="button" className="lcd-btn" onClick={() => setAsking(false)}>
            ◀ Apps
          </button>
        </section>
      ) : (
        <>
          <button type="button" className="pilot-alert" onClick={() => onOpen(300)}>
            ▲ P300 FLOOD WARNING · OPEN
          </button>
          <nav className="pilot-apps" aria-label="Apps">
            {apps.map((app) => (
              <button
                key={app.name}
                type="button"
                className="pilot-app"
                disabled={!app.target}
                onClick={() => {
                  if (app.target === 'operator') {
                    setAsking(true);
                    ask();
                  } else if (app.target !== undefined) {
                    onOpen(app.target);
                  }
                }}
              >
                <svg width="34" height="34" viewBox="0 0 17 17" style={{ shapeRendering: 'crispEdges' }} aria-hidden="true">
                  <path fill="#1c2414" d={ICONS[app.icon]} />
                </svg>
                <span>{app.name}</span>
                {!app.target ? <span className="pilot-soon">soon</span> : null}
              </button>
            ))}
          </nav>
          <div className="pilot-foot">
            <span>
              {edition?.pages.size ?? 0} pages · ED.1
            </span>
            <span>Tape: GhostPilot</span>
          </div>
        </>
      )}
      <DemoLabel />
    </div>
  );
}
