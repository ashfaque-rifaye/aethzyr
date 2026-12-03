// Dial-Up Connection: the internet is down in the story, so it never gets a carrier.
// It points people to the carrier that does work: Ghost Signal by sound.
import { useState } from 'react';
import { ModemIcon } from '../../skins/os98/icons.tsx';

export function DialUpApp({ onListen }: { onListen: () => void }) {
  const [dialing, setDialing] = useState(false);

  function redial() {
    setDialing(true);
    window.setTimeout(() => setDialing(false), 2500);
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, padding: '10px 8px', fontSize: 14, alignItems: 'center' }}>
        <ModemIcon />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }} aria-live="polite">
          <span>Dialing INTERNET…</span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 24, color: '#8a1208' }}>{dialing ? 'WAITING FOR CARRIER' : 'NO CARRIER'}</span>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, padding: '0 8px 8px' }}>
        <button type="button" className="raised" onClick={redial} disabled={dialing}>
          Redial
        </button>
        <button type="button" className="raised os98-default" onClick={onListen}>
          Listen for Ghost Signal
        </button>
      </div>
    </div>
  );
}
