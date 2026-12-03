// DEMO ONLY · NOT A SECRET.
// These keys sign the fictional demo edition of Ghost Signal (every page is labelled
// "DEMO / FICTION · NOT A REAL ALERT"). They are published on purpose and must never sign a real alert.
// Regenerate with: node --experimental-strip-types scripts/gen-demo-keys.ts
import type { TrustEntry } from '../core/seal/keys.ts';

export const DEMO_ISSUER = 'CIVPROT';

/** Uncompressed P-256 public key (65 bytes), base64url. */
export const DEMO_ISSUER_PUBLIC_KEY = 'BJE7ZkoKMCkwuPK0J3X_rCF8FzVxMqzlEfSEd-O1WKfLR7z2zj_UOjGN4VLD2kD2NI75aMrUwYFCnjZ-QNQM4i8';
export const DEMO_ISSUER_KID = '6e971fb8';
/** Read these four words aloud to compare the key with the printed area card. */
export const DEMO_ISSUER_KEY_WORDS = ["PYRGATE","OAKRIDGE","ELMWELL","HOLGATE"] as const;

/**
 * DEMO ONLY. Used by scripts/sign-pages.ts to sign the demo edition.
 * The app never imports it; the build check in scripts/verify-pages.ts proves it is not in dist/.
 */
export const DEMO_ISSUER_PRIVATE_JWK: JsonWebKey = {
  "kty": "EC",
  "crv": "P-256",
  "x": "kTtmSgowKTC48rQndf-sIXwXNXEyrOUR9IR347VYp8s",
  "y": "R7z2zj_UOjGN4VLD2kD2NI75aMrUwYFCnjZ-QNQM4i8",
  "d": "CQ_Y54f5ku2NrcX7sCPcrAaltJbwU1OSSDwwNnth0Ig"
};

/** DEMO ONLY family passphrase for the sealed page P712 (printed on the demo key card). */
export const DEMO_FAMILY_KEY = 'RAVEN-0417';

/** The receiver's trust store for the demo: one issuer, flagged as demo so nothing it signs is shown as a real alert. */
export const DEMO_TRUST: readonly TrustEntry[] = [{ issuer: DEMO_ISSUER, publicKey: DEMO_ISSUER_PUBLIC_KEY, demo: true }];
