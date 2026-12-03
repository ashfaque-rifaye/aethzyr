// The browser's view of the connection. Ghost Signal works the same either way; these hooks only
// decide what the Signal Lost screen says and when it opens.
import { useEffect, useRef, useState } from 'react';

export function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(isOnline);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return online;
}

/** Run `onLost` each time the connection drops (not on load, so an offline start stays quiet). */
export function useConnectionLost(onLost: () => void): void {
  const callback = useRef(onLost);
  callback.current = onLost;
  useEffect(() => {
    const lost = () => callback.current();
    window.addEventListener('offline', lost);
    return () => window.removeEventListener('offline', lost);
  }, []);
}
