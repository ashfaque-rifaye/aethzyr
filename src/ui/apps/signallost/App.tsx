// Signal Lost (designs/retro-os/P8SignalLost): opens when the connection drops and shows what still
// works offline. On the desktops it fills the screen. The noise backdrop is a still image that never
// flickers, and the Plain mood and reduced motion remove it along with the colour-split title.
import { useEffect, useMemo, useRef } from 'react';
import { hhmm } from '../../clock.ts';
import { useOnline } from '../../data/online.ts';
import { genuinePages } from '../../data/useEdition.ts';
import { useCalm } from '../../shell/VhsFrame.tsx';
import { GHOST } from '../../skins/os98/icons.tsx';
import type { AppCtx } from '../types.ts';
import { closesOnKey, offlineSummary } from './model.ts';
import './signallost.css';

export function SignalLostApp({ ctx }: { ctx: AppCtx }) {
  const online = useOnline();
  const pages = useMemo(() => genuinePages(ctx.edition), [ctx.edition]);
  const summary = offlineSummary(pages, ctx.now);
  const takeover = ctx.variant !== 'pilot';
  // The Plain mood and reduced motion: no static and no tracking bands at all.
  const calm = useCalm();
  const close = useRef(ctx.close);
  close.current = ctx.close;
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!takeover) return;
    primary.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      const onButton = event.target instanceof Element && event.target.closest('button') !== null;
      if (closesOnKey(event.key, onButton)) close.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [takeover]);

  const go = (id: string) => {
    if (takeover) close.current?.();
    ctx.openApp(id);
  };
  const device = takeover ? 'computer' : 'phone';
  const headline = online ? "No connection needed. That's what Ghost Signal is for." : "You're offline. That's what Ghost Signal is for.";
  const held = ctx.edition
    ? `${summary.count} pages from edition ${summary.edition} are on this ${device}.${summary.newest ? ` The newest was issued at ${hhmm(summary.newest)}.` : ''}`
    : 'Looking for saved pages…';
  const demo = pages.some((p) => p.page.header.demo);
  const actions = (
    <div className="signallost-actions">
      <button type="button" className="gs-btn" onClick={() => go('mailbag')}>
        Open Mailbag
      </button>
      <button type="button" className="gs-btn gs-btn--primary" ref={primary} onClick={() => go('listen')}>
        Listen nearby
      </button>
      <button type="button" className="gs-btn" onClick={() => go('morse')}>
        Morse beacon
      </button>
    </div>
  );
  const details = (
    <>
      {online ? <span className="signallost-preview">Preview: this {device} is online right now.</span> : null}
      <span>{held}</span>
      {summary.highlights.length > 0 ? (
        <ul>
          {summary.highlights.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
    </>
  );

  if (!takeover) {
    return (
      <div className="gs signallost-lcd">
        <p className="gs-big">SIGNAL LOST</p>
        <strong>{headline}</strong>
        {details}
        {actions}
      </div>
    );
  }
  return (
    <div className="signallost" role="dialog" aria-modal="true" aria-labelledby="signallost-title" aria-describedby="signallost-body">
      {!calm ? (
        <>
          <svg className="signallost-noise" aria-hidden="true">
            <filter id="signallost-static">
              <feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
            </filter>
            <rect width="100%" height="100%" filter="url(#signallost-static)" />
          </svg>
          <div className="signallost-band signallost-band--a" aria-hidden="true" />
          <div className="signallost-band signallost-band--b" aria-hidden="true" />
        </>
      ) : null}
      <div className="signallost-osd" aria-hidden="true">
        {online ? 'SIGNAL CHECK · CH 03' : 'NO SIGNAL · CH 03'}
      </div>
      <div className="signallost-osd signallost-osd--right" aria-hidden="true">
        SP --:--:--
      </div>
      <h1 className="signallost-title" id="signallost-title">
        SIGNAL LOST
      </h1>
      <section className="signallost-panel">
        <div className="signallost-bar">
          <button type="button" className="signallost-box" aria-label="Close and keep listening" onClick={() => close.current?.()} />
          <span>Ghost Signal</span>
        </div>
        <div className="signallost-body" id="signallost-body">
          <svg width="56" height="50" viewBox="0 0 10 9" style={{ shapeRendering: 'crispEdges', flex: 'none' }} aria-hidden="true">
            <path fill="#1a1a8a" d={GHOST} />
          </svg>
          <div className="signallost-text">
            <strong>{headline}</strong>
            {details}
          </div>
        </div>
        {actions}
        {demo ? <p className="gs-demo">DEMO / FICTION · NOT A REAL ALERT</p> : null}
      </section>
      <button type="button" className="signallost-foot" onClick={() => close.current?.()}>
        TRACKING ▒▒▒░░ · PRESS ANY KEY TO KEEP LISTENING
      </button>
    </div>
  );
}
