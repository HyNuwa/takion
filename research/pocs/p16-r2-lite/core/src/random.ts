/**
 * Injected CSPRNG. The app passes expo-crypto's getRandomValues; Node and the
 * recovery tool pass globalThis.crypto.getRandomValues. Core never picks one itself.
 */
export type RandomSource = (length: number) => Uint8Array;

/** Adapts any WebCrypto-style getRandomValues (fills the array in place). */
export function randomSourceFromGetRandomValues(
  getRandomValues: (array: Uint8Array<ArrayBuffer>) => unknown,
): RandomSource {
  return (length) => {
    const out = new Uint8Array(length);
    getRandomValues(out);
    if (length >= 16 && out.every((b) => b === 0)) throw new Error('random source returned all zeros');
    return out;
  };
}
