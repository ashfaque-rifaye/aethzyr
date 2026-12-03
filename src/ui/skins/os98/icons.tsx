// Pixel icons for GhostOS 98, from the original designs in designs/retro-os/.
/** The ghost on a 10 × 9 pixel grid (also drawn on the test card). */
export const GHOST =
  'M3 0h4v1h-4z M1 1h8v1h-8z M0 2h10v1h-10z M0 3h2v1h-2z M4 3h2v1h-2z M8 3h2v1h-2z M0 4h2v1h-2z M4 4h2v1h-2z M8 4h2v1h-2z M0 5h10v3h-10z M0 8h2v1h-2z M3 8h2v1h-2z M6 8h2v1h-2z M9 8h1v1h-1z';

export function GhostIcon({ size = 36, color = '#e8f7ff' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size * 0.9} viewBox="0 0 10 9" style={{ shapeRendering: 'crispEdges' }} aria-hidden="true">
      <path fill={color} d={GHOST} />
    </svg>
  );
}

export function ReceiverIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <rect x="4" y="10" width="28" height="20" rx="2" fill="#3a2b20" />
      <rect x="8" y="14" width="20" height="12" fill="#000000" />
      <rect x="10" y="16" width="16" height="8" fill="#49c5b6" />
      <line x1="12" y1="10" x2="6" y2="2" stroke="#c0c0c0" strokeWidth="2" />
      <line x1="24" y1="10" x2="30" y2="2" stroke="#c0c0c0" strokeWidth="2" />
    </svg>
  );
}

export function TelegramIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <rect x="6" y="4" width="24" height="28" fill="#f4f1e6" stroke="#000000" />
      <line x1="10" y1="12" x2="26" y2="12" stroke="#000000" />
      <line x1="10" y1="17" x2="26" y2="17" stroke="#000000" />
      <line x1="10" y1="22" x2="22" y2="22" stroke="#000000" />
      <rect x="6" y="4" width="24" height="5" fill="#ffd36e" />
    </svg>
  );
}

export function MailbagIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <rect x="4" y="12" width="28" height="18" fill="#c9a24d" stroke="#5a4420" />
      <rect x="4" y="8" width="28" height="6" fill="#e0c47a" stroke="#5a4420" />
      <rect x="14" y="16" width="8" height="3" fill="#5a4420" />
    </svg>
  );
}

export function TapeIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <rect x="2" y="8" width="32" height="20" rx="2" fill="#1b1b1f" />
      <rect x="6" y="10" width="24" height="8" fill="#ff9398" />
      <circle cx="12" cy="23" r="3" fill="#e8e8e8" />
      <circle cx="24" cy="23" r="3" fill="#e8e8e8" />
    </svg>
  );
}

export function GraveyardIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <path d="M10 32 V14 a8 8 0 0 1 16 0 V32 Z" fill="#9a9aa4" stroke="#3a3a44" />
      <line x1="18" y1="16" x2="18" y2="26" stroke="#3a3a44" strokeWidth="2" />
      <line x1="14" y1="20" x2="22" y2="20" stroke="#3a3a44" strokeWidth="2" />
      <rect x="6" y="31" width="24" height="3" fill="#2f5a2f" />
    </svg>
  );
}

export function OperatorIcon() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <rect x="6" y="8" width="24" height="18" rx="3" fill="#f4f1e6" stroke="#000000" />
      <path d="M12 26 L10 32 L18 26 Z" fill="#f4f1e6" stroke="#000000" />
      <circle cx="13" cy="17" r="2" fill="#0a1f6e" />
      <circle cx="18" cy="17" r="2" fill="#0a1f6e" />
      <circle cx="23" cy="17" r="2" fill="#0a1f6e" />
    </svg>
  );
}

export function MenuIcon({ kind }: { kind: 'programs' | 'mailbag' | 'find' | 'control' | 'drill' | 'tape' | 'power' }) {
  switch (kind) {
    case 'programs':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4" width="18" height="14" fill="#2a8f9f" stroke="#000" />
          <rect x="6" y="7" width="12" height="8" fill="#ffffff" />
        </svg>
      );
    case 'mailbag':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="3" width="14" height="18" fill="#f4f1e6" stroke="#000" />
          <path d="M8 8h8 M8 12h8 M8 16h5" stroke="#000" />
        </svg>
      );
    case 'find':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10" cy="10" r="6" fill="#ffffff" stroke="#000" strokeWidth="2" />
          <path d="M14 14l6 6" stroke="#000" strokeWidth="3" />
        </svg>
      );
    case 'control':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="#c3c3c3" stroke="#000" />
          <circle cx="12" cy="12" r="3" fill="#000" />
        </svg>
      );
    case 'drill':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 L22 20 H2 Z" fill="#ffd400" stroke="#000" />
        </svg>
      );
    case 'tape':
      return <TapeIcon size={22} />;
    case 'power':
      return (
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v9 M6 7a8 8 0 1 0 12 0" fill="none" stroke="#9a0e06" strokeWidth="2.5" />
        </svg>
      );
  }
}

export function WarningIcon() {
  return (
    <svg width="40" height="36" viewBox="0 0 40 36" aria-hidden="true">
      <path d="M20 2 L38 34 H2 Z" fill="#ffd400" stroke="#000000" strokeWidth="2" />
      <rect x="18" y="12" width="4" height="12" fill="#000000" />
      <rect x="18" y="27" width="4" height="4" fill="#000000" />
    </svg>
  );
}

export function ModemIcon() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
      <rect x="4" y="18" width="36" height="16" rx="2" fill="#d8d8d8" stroke="#404040" />
      <circle cx="12" cy="26" r="2" fill="#ff3b2a" />
      <circle cx="18" cy="26" r="2" fill="#404040" />
      <path d="M14 16 q8 -10 16 0" fill="none" stroke="#404040" strokeWidth="2" />
    </svg>
  );
}
