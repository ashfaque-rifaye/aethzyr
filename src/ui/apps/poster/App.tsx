// Poster Maker (spec 02, Requirement 1): prints one signed page as an A4 poster. The QR code holds
// the whole page in a #p= link, so any phone camera opens it in Ghost Signal and the data never
// reaches a server. Demo pages print with the DEMO / FICTION label at the top of the sheet.
import { useEffect, useMemo, useState } from 'react';
import { recordPass } from '../relay/passes.ts';
import { qrPayloadBytes, toQR } from '../../../core/carriers/qr.ts';
import type { QrMatrix } from '../../../core/carriers/qrdraw.ts';
import { isEmergency } from '../../../core/page/model.ts';
import type { SignedPage } from '../../../core/page/model.ts';
import { genuinePages } from '../../data/useEdition.ts';
import { appOrigin } from '../origin.ts';
import type { AppCtx } from '../types.ts';
import { posterText } from './model.ts';
import './poster.css';

const TABS = 8;

function QrCode({ matrix, path, label }: { matrix: QrMatrix; path: string; label: string }) {
  const side = matrix.size + 8;
  return (
    <svg className="poster-qr" viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <rect width={side} height={side} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}

export function PosterApp({ ctx }: { ctx: AppCtx }) {
  // Sorted, because the edition's map fills in whatever order the page files arrive.
  const pages = useMemo(
    () =>
      genuinePages(ctx.edition)
        .filter((p) => 'rows' in p.page.body)
        .sort((a, b) => a.page.header.page - b.page.header.page),
    [ctx.edition],
  );
  const [chosen, setChosen] = useState<number | null>(null);
  const signed: SignedPage | undefined = pages.find((p) => p.page.header.page === chosen) ?? pages.find((p) => isEmergency(p.page.header.page)) ?? pages[0];
  const [qr, setQr] = useState<{ url: string; matrix: QrMatrix; path: string } | null>(null);
  // 'failed' when the browser blocks the clipboard (plain http, no focus, or no permission): the
  // link then shows in a field to copy by hand, instead of the button silently doing nothing.
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');

  useEffect(() => {
    let alive = true;
    setQr(null);
    setCopied('no');
    if (!signed) return;
    void (async () => {
      const url = await toQR(signed, appOrigin());
      const { qrMatrix, qrPath } = await import('../../../core/carriers/qrdraw.ts');
      const matrix = qrMatrix(url);
      if (alive) setQr({ url, matrix, path: qrPath(matrix) });
    })();
    return () => {
      alive = false;
    };
  }, [signed]);

  if (!ctx.edition) return <p className="gs">Loading the edition…</p>;
  if (!signed) return <p className="gs">No signed pages to print yet.</p>;
  const h = signed.page.header;
  const text = posterText(signed.page);

  function print() {
    const root = document.documentElement;
    root.classList.add('printing-poster');
    const done = () => {
      root.classList.remove('printing-poster');
      window.removeEventListener('afterprint', done);
    };
    window.addEventListener('afterprint', done);
    recordPass(h.page, 'poster');
    window.print();
  }

  async function copy() {
    if (!qr) return;
    try {
      await navigator.clipboard.writeText(qr.url);
      setCopied('yes');
    } catch {
      setCopied('failed');
    }
  }

  return (
    <div className="gs poster">
      <div className="gs-row" role="group" aria-label="Page to print">
        {pages.map((p) => (
          <button key={p.page.header.page} type="button" className="gs-btn" aria-pressed={p === signed} onClick={() => setChosen(p.page.header.page)}>
            P{p.page.header.page}
          </button>
        ))}
      </div>
      <div className="poster-layout">
        <article className="poster-sheet" aria-label={`A4 poster for P${h.page}`}>
          {h.demo ? <p className="poster-demo">DEMO / FICTION · NOT A REAL ALERT</p> : null}
          <p className="poster-kicker">
            GHOST SIGNAL · P{h.page} · {h.area}
          </p>
          <h2 className="poster-headline">{text.headline}</h2>
          <div className="poster-middle">
            {qr ? <QrCode matrix={qr.matrix} path={qr.path} label={`QR code holding the whole signed page P${h.page}`} /> : <div className="poster-qr poster-qr--wait">Drawing the code…</div>}
            <p className="poster-scan">Scan with any phone camera. The page opens in Ghost Signal and its seal is checked on the phone. No internet needed.</p>
          </div>
          <ul className="poster-lines">
            {text.lines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          <p className="poster-seal">
            Sealed by {h.issuer}. Key words: {ctx.edition.keyWords.join(' ')}. Check them against your area card.
          </p>
          <div className="poster-tabs" aria-label="Tear-off tabs">
            {Array.from({ length: TABS }, (_, i) => (
              <span key={i} className="poster-tab">
                {/* On screen the tab shows the page number at a readable size; the print shows it all. */}
                <span className="poster-tab-short">{text.tab.split(' ')[0]}</span>
                <span className="poster-tab-long">{text.tab} · GHOST SIGNAL</span>
              </span>
            ))}
          </div>
        </article>
        <section className="gs-panel poster-info" aria-label="About this code">
          <div className="gs-label">One page, one code</div>
          {qr ? (
            <p style={{ margin: 0 }}>
              QR version {qr.matrix.version} ({qr.matrix.size} × {qr.matrix.size}) · level M · {qrPayloadBytes(qr.url)} bytes. The link carries the whole signed page, compressed. Nothing is fetched when it is scanned.
            </p>
          ) : (
            <p style={{ margin: 0 }}>Drawing the code…</p>
          )}
          <div className="gs-row">
            <button type="button" className="gs-btn gs-btn--primary" onClick={print} disabled={!qr}>
              Print A4 poster
            </button>
            <button type="button" className="gs-btn" onClick={() => void copy()} disabled={!qr}>
              {copied === 'yes' ? 'Link copied' : 'Copy link'}
            </button>
            <button type="button" className="gs-btn" onClick={() => ctx.openApp('scanner')}>
              Open the scanner
            </button>
          </div>
          {copied === 'failed' && qr ? (
            <div className="poster-link">
              <label htmlFor="poster-link">This browser blocked copying. Select the link and copy it:</label>
              <input id="poster-link" className="gs-field" readOnly value={qr.url} onFocus={(e) => e.currentTarget.select()} />
            </div>
          ) : null}
          <p className="gs-note">Print at 100% scale. The code is 6 cm wide; hold a phone about 15 cm away.</p>
        </section>
      </div>
    </div>
  );
}
