// Generate the DEMO issuer key pair and write src/demo/demo-keys.ts.
// Run once: node --experimental-strip-types scripts/gen-demo-keys.ts
// DEMO ONLY: these keys sign fiction. They are not secrets and must never sign a real alert.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { toBase64Url } from '../src/core/bytes.ts';
import { exportPublicRaw, generateIssuerKeys, keyId, keyWords } from '../src/core/seal/keys.ts';
import { ROOT } from './lib/paths.ts';

const pair = await generateIssuerKeys();
const raw = await exportPublicRaw(pair.publicKey);
const jwk = await globalThis.crypto.subtle.exportKey('jwk', pair.privateKey);
const kid = await keyId(raw);
const words = await keyWords(raw);

const source = `// DEMO ONLY · NOT A SECRET.
// These keys sign the fictional demo edition of Ghost Signal (every page is labelled
// "DEMO / FICTION · NOT A REAL ALERT"). They are published on purpose and must never sign a real alert.
// Regenerate with: node --experimental-strip-types scripts/gen-demo-keys.ts
import type { TrustEntry } from '../core/seal/keys.ts';

export const DEMO_ISSUER = 'CIVPROT';

/** Uncompressed P-256 public key (65 bytes), base64url. */
export const DEMO_ISSUER_PUBLIC_KEY = '${toBase64Url(raw)}';
export const DEMO_ISSUER_KID = '${kid}';
/** Read these four words aloud to compare the key with the printed area card. */
export const DEMO_ISSUER_KEY_WORDS = ${JSON.stringify(words)} as const;

/**
 * DEMO ONLY. Used by scripts/sign-pages.ts to sign the demo edition.
 * The app never imports it; the build check in scripts/verify-pages.ts proves it is not in dist/.
 */
export const DEMO_ISSUER_PRIVATE_JWK: JsonWebKey = ${JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, null, 2)};

/** DEMO ONLY family passphrase for the sealed page P712 (printed on the demo key card). */
export const DEMO_FAMILY_KEY = 'RAVEN-0417';

/** The receiver's trust store for the demo: one issuer, flagged as demo so nothing it signs is shown as a real alert. */
export const DEMO_TRUST: readonly TrustEntry[] = [{ issuer: DEMO_ISSUER, publicKey: DEMO_ISSUER_PUBLIC_KEY, demo: true }];
`;

writeFileSync(join(ROOT, 'src', 'demo', 'demo-keys.ts'), source);
console.log(`Wrote src/demo/demo-keys.ts · kid ${kid} · ${words.join(' ')}`);
