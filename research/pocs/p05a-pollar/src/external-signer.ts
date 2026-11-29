/**
 * Plugs a local @solana/kit keypair (R2 Lite stand-in, DEVNET ONLY) into Pollar's two signing hooks:
 *
 * 1. Ramp legs and bridge steps: `client.registerRampSigningHandler('SOLANA', 'solana-v0-json', handler)`
 *    (pollar-xyz/pollar@761ed60513 packages/core/src/client/client.ts:4945). The handler receives a
 *    `SIGNATURE` action whose payload is `{ from, unsignedTransaction }` (base64 v0 transaction) and must
 *    return the signed transaction without broadcasting (packages/core/src/ramps/workflow.ts:22-27).
 *    The same action shape comes from the Server API (`GET /v3/ramps/orders/{id}`) for EXTERNAL legs, so
 *    `signSolanaV0JsonAction` also serves a backend that relays the action to the user's device.
 * 2. Payments, swaps and Earn: a `WalletAdapter` with `chain: 'SOLANA'` and `signSolanaTransaction(bytes)`
 *    (packages/core/src/wallets/types.ts:107-165; used at client.ts:4508, 5316, 5516).
 *
 * In both, Pollar builds the transaction and we sign it. No key ever leaves this module.
 */
import {
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getTransactionDecoder,
  getTransactionEncoder,
  partiallySignTransaction,
  signBytes,
  type KeyPairSigner,
  type Transaction,
} from '@solana/kit';
import type { RampSignatureAction, RampSigningHandler, WalletAdapter } from '@pollar/core';

const ENCODING = 'solana-v0-json';

async function signAsRequiredSigner(tx: Transaction, signer: KeyPairSigner): Promise<Transaction> {
  if (!(signer.address in tx.signatures)) throw new Error('This wallet is not a required signer of the transaction');
  // Partial: Pollar's sponsor (fee payer) adds its own signature when it submits.
  return partiallySignTransaction([signer.keyPair], tx);
}

/** Validates a Pollar SIGNATURE action and returns the signed transaction (base64), never broadcasting it. */
export async function signSolanaV0JsonAction(action: RampSignatureAction, signer: KeyPairSigner): Promise<string> {
  if (action.kind !== 'SIGNATURE' || action.chain !== 'SOLANA') throw new Error('Expected a SOLANA SIGNATURE action');
  if (action.payload.encoding !== ENCODING) throw new Error(`Expected payload encoding ${ENCODING}`);
  if (!(Date.parse(action.expiresAt) > Date.now())) throw new Error('The signature action expired; refresh the order');

  let payload: { from?: unknown; unsignedTransaction?: unknown };
  try {
    payload = JSON.parse(action.payload.value);
  } catch {
    throw new Error('The solana-v0-json payload is not JSON');
  }
  if (payload.from !== signer.address) throw new Error('The transaction was not built for this wallet');
  if (typeof payload.unsignedTransaction !== 'string') throw new Error('The payload carries no unsignedTransaction');

  const tx = getTransactionDecoder().decode(getBase64Encoder().encode(payload.unsignedTransaction));
  // Production: run the Takion signing guard (PROJECT_PLAN §5b item 2) on `tx` here, before signing.
  const signed = await signAsRequiredSigner(tx, signer);
  return getBase64EncodedWireTransaction(signed);
}

export function createRampSigningHandler(signer: KeyPairSigner): RampSigningHandler {
  return (action) => signSolanaV0JsonAction(action, signer);
}

/** A Pollar WalletAdapter backed by a local keypair. External custody: Pollar never holds this key. */
export function localSolanaWalletAdapter(signer: KeyPairSigner): WalletAdapter {
  return {
    type: 'takion-local',
    meta: { label: 'Takion' },
    custody: 'external',
    chain: 'SOLANA',
    isAvailable: async () => true,
    connect: async () => ({ address: signer.address }),
    disconnect: async () => undefined,
    getPublicKey: async () => signer.address,
    // SIWS fallback path: Pollar signs in by message signature when `signIn` is absent.
    signMessage: async (message) => ({ signature: new Uint8Array(await signBytes(signer.keyPair.privateKey, message)), signedMessage: message }),
    signSolanaTransaction: async (transaction, chain) => {
      if (chain !== 'solana:devnet') throw new Error('This POC signer is devnet-only');
      const tx = getTransactionDecoder().decode(transaction);
      const signed = await signAsRequiredSigner(tx, signer);
      return new Uint8Array(getTransactionEncoder().encode(signed));
    },
  };
}
