// Installs expo-crypto's CSPRNG (SecRandomCopyBytes / SecureRandom) as globalThis.crypto.getRandomValues
// before noble/scure/kit are imported. Core itself receives randomness by injection (src/random.ts);
// this global is defence in depth for any library that reads it directly.
// No WebCrypto Ed25519 polyfill is installed: core signs with @noble/curves and never calls
// crypto.subtle (proved by core/test/no-webcrypto.test.ts).
import { getRandomValues } from 'expo-crypto';

const g = globalThis as { crypto?: object };
if (g.crypto === undefined || g.crypto === null) {
  g.crypto = { getRandomValues };
} else if (typeof (g.crypto as { getRandomValues?: unknown }).getRandomValues !== 'function') {
  // Define the method on the existing object instead of replacing (spreading) it, so any other
  // members and its prototype are preserved.
  Object.defineProperty(g.crypto, 'getRandomValues', { value: getRandomValues, configurable: true, writable: true });
}
