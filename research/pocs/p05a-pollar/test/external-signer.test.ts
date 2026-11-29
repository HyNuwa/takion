/**
 * Offline proof that Pollar hands us a TRANSACTION to sign, never a key.
 * Drives the real @pollar/core 0.12.0 `PollarClient.signRampLeg` (pollar-xyz/pollar@761ed60513
 * packages/core/src/client/client.ts:4945-4974) against a mocked fetch. The SIGNATURE action shape is
 * schema.d.ts:16566-16578; the SOLANA `solana-v0-json` payload `{ from, unsignedTransaction }` (base64)
 * is what Pollar's own RampWidget signs (packages/react/src/components/ramp-widget/RampWidget.tsx:147-155).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AccountRole,
  address,
  appendTransactionMessageInstruction,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  generateKeyPairSigner,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getTransactionDecoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  verifySignature,
  type Address,
  type KeyPairSigner,
} from '@solana/kit';
import { PollarClient, type RampSignatureAction } from '@pollar/core';
import { createRampSigningHandler, localSolanaWalletAdapter, signSolanaV0JsonAction } from '../src/external-signer.ts';

const SPONSOR = address('9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin'); // stands in for Pollar's fee payer
const DEST = address('BPFLoaderUpgradeab1e11111111111111111111111');

/** A v0 transfer-shaped transaction: Pollar's sponsor pays the fee, our key authorizes the transfer. */
function unsignedTransfer(owner: Address): string {
  const data = new Uint8Array(12);
  data.set([2, 0, 0, 0]); // SystemProgram::Transfer
  new DataView(data.buffer).setBigUint64(4, 1_000n, true);
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(SPONSOR, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: blockhash('EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k'), lastValidBlockHeight: 1_000n },
        m,
      ),
    (m) =>
      appendTransactionMessageInstruction(
        {
          programAddress: address('11111111111111111111111111111111'),
          accounts: [
            { address: owner, role: AccountRole.WRITABLE_SIGNER },
            { address: DEST, role: AccountRole.WRITABLE },
          ],
          data,
        },
        m,
      ),
  );
  return getBase64EncodedWireTransaction(compileTransaction(message));
}

function action(signer: KeyPairSigner, overrides: Partial<RampSignatureAction> = {}, from: string = signer.address) {
  return {
    kind: 'SIGNATURE',
    actionId: 'act_1',
    legIndex: 0,
    chain: 'SOLANA',
    payload: { encoding: 'solana-v0-json', value: JSON.stringify({ from, unsignedTransaction: unsignedTransfer(signer.address) }) },
    summary: 'Send 0.000001 SOL',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    ...overrides,
  } as RampSignatureAction;
}

async function assertSignedByUsOnly(signedBase64: string, signer: KeyPairSigner) {
  const tx = getTransactionDecoder().decode(getBase64Encoder().encode(signedBase64));
  const ours = tx.signatures[signer.address];
  expect(ours).toBeTruthy();
  expect(await verifySignature(signer.keyPair.publicKey, ours!, tx.messageBytes)).toBe(true);
  expect(tx.signatures[SPONSOR]).toBeNull(); // Pollar adds the fee payer's signature on submit
}

afterEach(() => vi.unstubAllGlobals());

describe('PollarClient.signRampLeg with our local signer', () => {
  it('passes a transaction to our handler and submits only the signed transaction', async () => {
    const signer = await generateKeyPairSigner();
    const pending = action(signer);
    const submitted: unknown[] = [];
    const fetchMock = vi.fn(async (input: Request | string | URL, init?: RequestInit) => {
      const req = input instanceof Request ? input : new Request(input, init);
      const url = new URL(req.url);
      if (req.method === 'GET' && url.pathname.endsWith('/ramps/orders/ord_1'))
        return Response.json({
          code: 'SDK_RAMPS_ORDER',
          success: true,
          content: { id: 'ord_1', state: 'awaiting_payment', legs: [], pendingAction: pending, failure: null, nextPollAfter: null },
        });
      if (req.method === 'POST' && url.pathname.endsWith('/ramps/orders/ord_1/legs/0/signature')) {
        submitted.push(await req.json());
        return Response.json({
          code: 'SDK_RAMPS_ORDER',
          success: true,
          content: { id: 'ord_1', state: 'processing', legs: [], pendingAction: null, failure: null, nextPollAfter: null },
        });
      }
      return Response.json({ success: false, code: 'NOT_MOCKED' }, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const client = new PollarClient({ apiKey: 'pub_testnet_offline_fixture' } as never);
    const seen: RampSignatureAction[] = [];
    const handler = createRampSigningHandler(signer);
    client.registerRampSigningHandler('SOLANA', 'solana-v0-json', async (a) => {
      seen.push(a);
      return handler(a);
    });

    const order = await client.signRampLeg('ord_1', 'act_1');

    expect(order.state).toBe('processing');
    // What the SDK handed us: the action, whose payload is an unsigned transaction. No key material.
    expect(Object.keys(seen[0]!).sort()).toEqual(['actionId', 'chain', 'expiresAt', 'kind', 'legIndex', 'payload', 'summary']);
    expect(Object.keys(JSON.parse(seen[0]!.payload.value)).sort()).toEqual(['from', 'unsignedTransaction']);
    // What went back to Pollar: actionId + signed transaction.
    expect(submitted).toHaveLength(1);
    const body = submitted[0] as { actionId: string; signedPayload: string };
    expect(body.actionId).toBe('act_1');
    await assertSignedByUsOnly(body.signedPayload, signer);
  });
});

describe('signSolanaV0JsonAction guards', () => {
  it('refuses a payload built for another wallet', async () => {
    const signer = await generateKeyPairSigner();
    const other = await generateKeyPairSigner();
    await expect(signSolanaV0JsonAction(action(signer, {}, other.address), signer)).rejects.toThrow(/not built for this wallet/);
  });

  it('refuses a transaction our key is not a required signer of', async () => {
    const signer = await generateKeyPairSigner();
    const other = await generateKeyPairSigner();
    const a = action(signer);
    a.payload.value = JSON.stringify({ from: signer.address, unsignedTransaction: unsignedTransfer(other.address) });
    await expect(signSolanaV0JsonAction(a, signer)).rejects.toThrow(/not a required signer/);
  });

  it('refuses another chain, another encoding and an expired action', async () => {
    const signer = await generateKeyPairSigner();
    await expect(signSolanaV0JsonAction(action(signer, { chain: 'STELLAR' }), signer)).rejects.toThrow(/SOLANA/);
    const wrongEncoding = action(signer);
    wrongEncoding.payload.encoding = 'xdr';
    await expect(signSolanaV0JsonAction(wrongEncoding, signer)).rejects.toThrow(/solana-v0-json/);
    const expired = action(signer, { expiresAt: new Date(Date.now() - 1).toISOString() });
    await expect(signSolanaV0JsonAction(expired, signer)).rejects.toThrow(/expired/);
  });
});

describe('localSolanaWalletAdapter (sendPayment / swapSolana / earnSolana* path)', () => {
  it('signs the bytes Pollar built and returns signed bytes', async () => {
    const signer = await generateKeyPairSigner();
    const adapter = localSolanaWalletAdapter(signer);
    expect(adapter.chain).toBe('SOLANA');
    expect(adapter.custody).toBe('external');
    const unsigned = getBase64Encoder().encode(unsignedTransfer(signer.address));
    const signed = await adapter.signSolanaTransaction!(new Uint8Array(unsigned), 'solana:devnet');
    const tx = getTransactionDecoder().decode(signed);
    expect(await verifySignature(signer.keyPair.publicKey, tx.signatures[signer.address]!, tx.messageBytes)).toBe(true);
  });

  it('refuses to sign for mainnet: this POC signer is devnet-only', async () => {
    const signer = await generateKeyPairSigner();
    const adapter = localSolanaWalletAdapter(signer);
    const unsigned = getBase64Encoder().encode(unsignedTransfer(signer.address));
    await expect(adapter.signSolanaTransaction!(new Uint8Array(unsigned), 'solana:mainnet')).rejects.toThrow(/devnet/);
  });
});
