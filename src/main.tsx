import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadGGWave } from './core/carriers/sound/modem.ts';
import { App } from './ui/App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline first: the service worker precaches the whole app, and the sound modem loads as soon as
// the page is idle. A phone switched to airplane mode right after loading can still send and listen.
window.addEventListener('load', () => {
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  }
  window.setTimeout(() => void loadGGWave().catch(() => undefined), 1500);
});
