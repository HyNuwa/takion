// BIP-39 glue around @scure/bip39 (Cure53-audited). Randomness is injected.
import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import type { RandomSource } from './random';

/** Generates a 12-word English mnemonic from 128 bits of injected randomness. */
export function generateMnemonic(random: RandomSource): string {
  const entropy = random(16);
  if (!(entropy instanceof Uint8Array) || entropy.length !== 16) {
    throw new Error('random source must return 16 bytes');
  }
  return entropyToMnemonic(entropy, wordlist);
}

/** Trims, lowercases and collapses whitespace; NFKD is applied by @scure/bip39. */
export function normalizeMnemonic(mnemonic: string): string {
  return mnemonic.trim().toLowerCase().split(/\s+/).join(' ');
}

export function isValidMnemonic(mnemonic: string): boolean {
  return validateMnemonic(normalizeMnemonic(mnemonic), wordlist);
}

/** Returns the normalized mnemonic or throws (bad word, bad checksum, bad length). */
export function assertValidMnemonic(mnemonic: string): string {
  const normalized = normalizeMnemonic(mnemonic);
  if (!validateMnemonic(normalized, wordlist)) throw new Error('invalid BIP-39 mnemonic');
  return normalized;
}

export function mnemonicToEntropyBytes(mnemonic: string): Uint8Array {
  return mnemonicToEntropy(assertValidMnemonic(mnemonic), wordlist);
}

export function entropyBytesToMnemonic(entropy: Uint8Array): string {
  return entropyToMnemonic(entropy, wordlist);
}
