import { describe, expect, it } from 'vitest';
import { createPublicKey, verify } from 'node:crypto';
import { base64 } from '@scure/base';
import { getBase64Encoder, getTransactionDecoder, blockhash } from '@solana/kit';
import {
  VaultError,
  buildSignedSolTransfer,
  createVault,
  deriveAccount,
  openVault,
  parseSolToLamports,
} from '../src/index';

const MNEMONIC = 'legal winner thank year wave sausage worth useful legal winner thank yellow';
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

describe('device vault (§4): AES-256-GCM(entropy) under a random 32-byte VaultKey', () => {
  it('round-trips and returns account 0', () => {
    const { vault, vaultKey } = createVault({ mnemonic: MNEMONIC, random });
    expect(vaultKey).toHaveLength(32);
    expect(vault).not.toContain('legal');
    expect(openVault(vault, vaultKey)).toEqual({ mnemonic: MNEMONIC, address: deriveAccount(MNEMONIC).address });
  });

  it('fails with decrypt_failed under another VaultKey (e.g. after re-sealing)', () => {
    const { vault } = createVault({ mnemonic: MNEMONIC, random });
    expect(() => openVault(vault, random(32))).toThrow(VaultError);
    try {
      openVault(vault, random(32));
    } catch (e) {
      expect((e as VaultError).code).toBe('decrypt_failed');
    }
  });

  it('fails with decrypt_failed when the header is tampered', () => {
    const { vault, vaultKey } = createVault({ mnemonic: MNEMONIC, random });
    const v = JSON.parse(vault);
    v.addressCheck = deriveAccount(MNEMONIC, 1).address;
    expect(() => openVault(JSON.stringify(v), vaultKey)).toThrow(/decrypt_failed/);
  });

  it('rejects malformed vault records and wrong key lengths', () => {
    const { vault, vaultKey } = createVault({ mnemonic: MNEMONIC, random });
    expect(() => openVault('{', vaultKey)).toThrow(/invalid_vault/);
    expect(() => openVault(JSON.stringify({ ...JSON.parse(vault), version: 2 }), vaultKey)).toThrow(/invalid_vault/);
    expect(() => openVault(vault, vaultKey.subarray(0, 16))).toThrow(/invalid_vault/);
  });
});

describe('SOL transfer (offline build and sign, @solana/kit + noble signer)', () => {
  const account = deriveAccount(MNEMONIC, 0);
  const destination = deriveAccount(MNEMONIC, 1).address;
  const latestBlockhash = {
    blockhash: blockhash('EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N'),
    lastValidBlockHeight: 100n,
  };

  it('produces a transaction whose fee payer signature verifies with an independent ed25519 (OpenSSL)', async () => {
    const { signature, wireTransactionBase64 } = await buildSignedSolTransfer({
      account,
      destination,
      lamports: 1_000_000n,
      latestBlockhash,
    });
    const tx = getTransactionDecoder().decode(getBase64Encoder().encode(wireTransactionBase64));
    expect(Object.keys(tx.signatures)).toEqual([account.address]);
    const sig = tx.signatures[account.address]!;
    const spki = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), account.publicKey]);
    const pub = createPublicKey({ key: spki, format: 'der', type: 'spki' });
    expect(verify(null, tx.messageBytes as unknown as Uint8Array, pub, sig as unknown as Uint8Array)).toBe(true);
    expect(signature.length).toBeGreaterThan(80);
    expect(base64.decode(wireTransactionBase64).length).toBeLessThan(1232);
  });

  it('rejects an invalid destination address and non-positive amounts', async () => {
    await expect(
      buildSignedSolTransfer({ account, destination: 'not-an-address', lamports: 1n, latestBlockhash }),
    ).rejects.toThrow();
    await expect(buildSignedSolTransfer({ account, destination, lamports: 0n, latestBlockhash })).rejects.toThrow();
  });

  it.each([
    ['1', 1_000_000_000n],
    ['0.5', 500_000_000n],
    ['0.000000001', 1n],
    [' 2.25 ', 2_250_000_000n],
  ])('parses %s SOL to lamports', (input, expected) => {
    expect(parseSolToLamports(input)).toBe(expected);
  });

  it.each(['', '-1', '1.0000000001', 'abc', '1e9', '0'])('rejects %j as an amount', (input) => {
    expect(() => parseSolToLamports(input)).toThrow();
  });
});
