// Cross-checks deriveAccount against an independent chain built only from
// devDependencies and Node built-ins:
//   BIP-39 seed  : node:crypto PBKDF2-HMAC-SHA512("mnemonic", 2048 rounds)   (BIP-39 spec)
//   SLIP-0010    : ed25519-hd-key@2.0.0 derivePath
//   ed25519 pub  : node:crypto (OpenSSL) from a PKCS#8-wrapped raw seed
//   base58       : @scure/base (kit's own address codec is not used here)
import { describe, expect, it } from 'vitest';
import { createPrivateKey, createPublicKey, pbkdf2Sync } from 'node:crypto';
import { derivePath } from 'ed25519-hd-key';
import { base58 } from '@scure/base';
import { deriveAccount, generateMnemonic } from '../src/index';

const PKCS8_ED25519_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

function independentAddress(mnemonic: string, index: number): string {
  const seed = pbkdf2Sync(Buffer.from(mnemonic.normalize('NFKD')), Buffer.from('mnemonic'), 2048, 64, 'sha512');
  const { key } = derivePath(`m/44'/501'/${index}'/0'`, seed.toString('hex'));
  const priv = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, key]), format: 'der', type: 'pkcs8' });
  const spki = createPublicKey(priv).export({ format: 'der', type: 'spki' });
  return base58.encode(new Uint8Array(spki.subarray(spki.length - 32)));
}

const ABANDON = 'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

describe('Solana address cross-check (independent implementation)', () => {
  it('matches for the BIP-39 "abandon…about" mnemonic, accounts 0..4', () => {
    for (let i = 0; i < 5; i++) {
      expect(deriveAccount(ABANDON, i).address).toBe(independentAddress(ABANDON, i));
    }
  });

  it('matches for 20 random mnemonics at account 0', () => {
    const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
    for (let i = 0; i < 20; i++) {
      const m = generateMnemonic(random);
      expect(deriveAccount(m, 0).address).toBe(independentAddress(m, 0));
    }
  });

  it('pins the account-0 address of the "abandon…about" mnemonic (regression literal)', () => {
    // Literal produced by independentAddress() on 2026-11-29. The same mnemonic imported in
    // Phantom/Solflare must show this address: RESULTS.md row 1 (pending-manual).
    expect(deriveAccount(ABANDON, 0).address).toBe('HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk');
    expect(deriveAccount(ABANDON, 0).path).toBe("m/44'/501'/0'/0'");
  });
});
