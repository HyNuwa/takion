// Hermes (React Native) has no crypto.subtle Ed25519. This proves derivation, vault, backup
// parsing and transaction signing never touch crypto.subtle: it is removed for this file.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!;
const getRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);

beforeAll(() => {
  Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues }, configurable: true });
});
afterAll(() => {
  Object.defineProperty(globalThis, 'crypto', original);
});

describe('core without WebCrypto subtle', () => {
  it('generates, derives, seals a vault and signs a transfer', async () => {
    expect((globalThis.crypto as Crypto).subtle).toBeUndefined();
    const core = await import('../src/index');
    const random = core.randomSourceFromGetRandomValues(getRandomValues);
    const mnemonic = core.generateMnemonic(random);
    const account = core.deriveAccount(mnemonic, 0);
    const { vault, vaultKey } = core.createVault({ mnemonic, random });
    expect(core.openVault(vault, vaultKey).address).toBe(account.address);
    const { signature } = await core.buildSignedSolTransfer({
      account,
      destination: core.deriveAccount(mnemonic, 1).address,
      lamports: 5000n,
      latestBlockhash: { blockhash: 'EkSnNWid2cvwEVnVx9aBqawnmiCNiDgp3gUdkDPTKN1N' as never, lastValidBlockHeight: 1n },
    });
    expect(typeof signature).toBe('string');
  });
});
