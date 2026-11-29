// SLIP-0010 ed25519 derivation. All cryptography comes from audited/pinned libraries:
// micro-key-producer (slip10), @noble/curves (ed25519), @scure/bip39 (seed).
import { HDKey } from 'micro-key-producer/slip10.js';
import { ed25519 } from '@noble/curves/ed25519.js';
import { mnemonicToSeedSync } from '@scure/bip39';
import { base58 } from '@scure/base';
import type { Address } from '@solana/kit';
import { assertValidMnemonic } from './mnemonic';

export interface DerivedNode {
  path: string;
  chainCode: Uint8Array;
  /** 32-byte ed25519 private seed (RFC 8032 "private key"). */
  secretKey: Uint8Array;
  /** 32-byte ed25519 public key. */
  publicKey: Uint8Array;
}

export interface SolanaAccount extends DerivedNode {
  index: number;
  address: Address;
}

/** Phantom's default Solana path: m/44'/501'/{index}'/0'. */
export function solanaPath(index: number): string {
  if (!Number.isSafeInteger(index) || index < 0 || index >= 0x80000000) {
    throw new RangeError(`account index out of range: ${index}`);
  }
  return `m/44'/501'/${index}'/0'`;
}

/** Derives a SLIP-0010 ed25519 node from a BIP-39 seed. Hardened-only. */
export function deriveFromSeed(seed: Uint8Array, path: string): DerivedNode {
  const node = HDKey.fromMasterSeed(seed).derive(path);
  return {
    path,
    chainCode: node.chainCode,
    secretKey: node.privateKey,
    publicKey: ed25519.getPublicKey(node.privateKey),
  };
}

/** Derives Solana account `index` from a 12/24-word mnemonic with an empty passphrase. */
export function deriveAccount(mnemonic: string, index = 0): SolanaAccount {
  const normalized = assertValidMnemonic(mnemonic);
  const node = deriveFromSeed(mnemonicToSeedSync(normalized, ''), solanaPath(index));
  return { ...node, index, address: addressFromPublicKey(node.publicKey) };
}

export function addressFromPublicKey(publicKey: Uint8Array): Address {
  if (publicKey.length !== 32) throw new Error('ed25519 public key must be 32 bytes');
  // A Solana address is the base58 encoding of the 32-byte ed25519 public key.
  return base58.encode(publicKey) as Address;
}
