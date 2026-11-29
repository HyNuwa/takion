// Device vault (docs/design/recovery-r2-lite.md §4): AES-256-GCM(entropy) under a random
// 32-byte VaultKey, AAD = canonical header. The VaultKey itself lives only in
// expo-secure-store with requireAuthentication (see app/src/vaultStore.ts).
import { gcm } from '@noble/ciphers/aes.js';
import { base58, base64 } from '@scure/base';
import { canonicalJson } from './canonical';
import { deriveAccount } from './derive';
import { entropyBytesToMnemonic, mnemonicToEntropyBytes } from './mnemonic';
import type { RandomSource } from './random';

export const VAULT_FORMAT = 'r2lite-vault';
export const VAULT_VERSION = 1;
export const VAULT_KEY_BYTES = 32;

export type VaultErrorCode = 'invalid_vault' | 'decrypt_failed' | 'address_mismatch';

export class VaultError extends Error {
  constructor(
    readonly code: VaultErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = 'VaultError';
  }
}

interface VaultHeaderV1 {
  format: typeof VAULT_FORMAT;
  version: typeof VAULT_VERSION;
  addressCheck: string;
  cipher: { alg: 'AES-256-GCM'; nonce: string; aad: 'header' };
}

export interface CreatedVault {
  /** Encrypted vault record (JSON). Safe to store without user authentication. */
  vault: string;
  /** Random key that must be stored biometric-bound and never persisted elsewhere. */
  vaultKey: Uint8Array;
}

export function createVault({ mnemonic, random }: { mnemonic: string; random: RandomSource }): CreatedVault {
  const vaultKey = random(VAULT_KEY_BYTES);
  const nonce = random(12);
  if (vaultKey.length !== VAULT_KEY_BYTES || nonce.length !== 12) throw new Error('random source returned wrong length');
  return { vault: sealVault(mnemonic, vaultKey, nonce), vaultKey };
}

function sealVault(mnemonic: string, vaultKey: Uint8Array, nonce: Uint8Array): string {
  const entropy = mnemonicToEntropyBytes(mnemonic);
  const header: VaultHeaderV1 = {
    format: VAULT_FORMAT,
    version: VAULT_VERSION,
    addressCheck: deriveAccount(mnemonic, 0).address,
    cipher: { alg: 'AES-256-GCM', nonce: base64.encode(nonce), aad: 'header' },
  };
  const ct = gcm(vaultKey, nonce, new TextEncoder().encode(canonicalJson(header))).encrypt(entropy);
  entropy.fill(0);
  return JSON.stringify({ ...header, ciphertext: base64.encode(ct) });
}

export function openVault(vault: string, vaultKey: Uint8Array): { mnemonic: string; address: string } {
  if (!(vaultKey instanceof Uint8Array) || vaultKey.length !== VAULT_KEY_BYTES) {
    throw new VaultError('invalid_vault', 'vault key must be 32 bytes');
  }
  const { header, ciphertext, nonce } = parseVault(vault);
  let entropy: Uint8Array;
  try {
    entropy = gcm(vaultKey, nonce, new TextEncoder().encode(canonicalJson(header))).decrypt(ciphertext);
  } catch {
    throw new VaultError('decrypt_failed', 'vault key does not open this vault or the vault was modified');
  }
  const mnemonic = entropyBytesToMnemonic(entropy);
  entropy.fill(0);
  const address = deriveAccount(mnemonic, 0).address;
  if (address !== header.addressCheck) throw new VaultError('address_mismatch', 'vault content does not match addressCheck');
  return { mnemonic, address };
}

function parseVault(vault: string): { header: VaultHeaderV1; ciphertext: Uint8Array; nonce: Uint8Array } {
  const bad = (why: string) => new VaultError('invalid_vault', why);
  if (typeof vault !== 'string' || vault.length > 4096) throw bad('not a vault record');
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(vault);
  } catch {
    throw bad('not JSON');
  }
  if (v === null || typeof v !== 'object' || v.format !== VAULT_FORMAT || v.version !== VAULT_VERSION) {
    throw bad('unknown format or version');
  }
  const keys = Object.keys(v).sort().join(',');
  if (keys !== 'addressCheck,cipher,ciphertext,format,version') throw bad('unexpected fields');
  const c = v.cipher as Record<string, unknown> | null;
  if (!c || typeof c !== 'object' || Object.keys(c).sort().join(',') !== 'aad,alg,nonce') throw bad('bad cipher');
  if (c.alg !== 'AES-256-GCM' || c.aad !== 'header' || typeof c.nonce !== 'string') throw bad('bad cipher');
  if (typeof v.addressCheck !== 'string' || typeof v.ciphertext !== 'string') throw bad('bad fields');
  try {
    const nonce = base64.decode(c.nonce);
    const ciphertext = base64.decode(v.ciphertext);
    if (base58.decode(v.addressCheck).length !== 32 || nonce.length !== 12 || ciphertext.length !== 32) {
      throw new Error('length');
    }
    const { ciphertext: _ct, ...header } = v;
    return { header: header as unknown as VaultHeaderV1, ciphertext, nonce };
  } catch {
    throw bad('bad encoding or length');
  }
}
