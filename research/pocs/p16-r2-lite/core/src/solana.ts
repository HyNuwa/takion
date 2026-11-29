// Devnet SOL transfer built with @solana/kit. Signing uses @noble/curves ed25519 directly
// through a kit TransactionPartialSigner, so it needs no WebCrypto Ed25519 (absent on Hermes).
import { ed25519 } from '@noble/curves/ed25519.js';
import {
  address,
  appendTransactionMessageInstruction,
  assertIsAddress,
  createSolanaRpc,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  lamports as toLamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  signatureBytes,
  type Address,
  type Blockhash,
  type Signature,
  type TransactionPartialSigner,
} from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import type { SolanaAccount } from './derive';

export const DEFAULT_DEVNET_RPC = 'https://api.devnet.solana.com';
export const LAMPORTS_PER_SOL = 1_000_000_000n;

type SigningAccount = Pick<SolanaAccount, 'address' | 'secretKey'>;

/** kit signer backed by an in-memory ed25519 seed. Keep its lifetime as short as possible. */
export function createAccountSigner(account: SigningAccount): TransactionPartialSigner {
  return {
    address: account.address,
    async signTransactions(transactions) {
      return transactions.map((tx) => ({
        [account.address]: signatureBytes(ed25519.sign(tx.messageBytes as unknown as Uint8Array, account.secretKey)),
      }));
    },
  };
}

export interface LatestBlockhash {
  blockhash: Blockhash;
  lastValidBlockHeight: bigint;
}

export interface TransferRequest {
  account: SigningAccount;
  destination: string;
  lamports: bigint;
}

export async function buildSignedSolTransfer(
  req: TransferRequest & { latestBlockhash: LatestBlockhash },
): Promise<{ signature: Signature; wireTransactionBase64: string }> {
  assertIsAddress(req.destination);
  if (req.lamports <= 0n) throw new Error('amount must be positive');
  const signer = createAccountSigner(req.account);
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(req.latestBlockhash, m),
    (m) =>
      appendTransactionMessageInstruction(
        getTransferSolInstruction({
          source: signer,
          destination: address(req.destination),
          amount: toLamports(req.lamports),
        }),
        m,
      ),
  );
  const signed = await signTransactionMessageWithSigners(message);
  return { signature: getSignatureFromTransaction(signed), wireTransactionBase64: getBase64EncodedWireTransaction(signed) };
}

/** Signs and sends a SOL transfer, then polls until `confirmed` (HTTP only, no websockets). */
export async function sendSolTransfer(
  req: TransferRequest & { rpcUrl?: string; timeoutMs?: number },
): Promise<Signature> {
  const rpc = createSolanaRpc(req.rpcUrl ?? DEFAULT_DEVNET_RPC);
  const { value: latestBlockhash } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const { signature, wireTransactionBase64 } = await buildSignedSolTransfer({ ...req, latestBlockhash });
  await rpc
    .sendTransaction(wireTransactionBase64 as Parameters<typeof rpc.sendTransaction>[0], {
      encoding: 'base64',
      preflightCommitment: 'confirmed',
    })
    .send();
  const deadline = Date.now() + (req.timeoutMs ?? 60_000);
  while (Date.now() < deadline) {
    const { value } = await rpc.getSignatureStatuses([signature]).send();
    const status = value[0];
    if (status?.err) throw new Error(`transaction failed: ${JSON.stringify(status.err)}`);
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return signature;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`not confirmed within timeout: ${signature}`);
}

export async function getBalanceLamports(owner: Address, rpcUrl = DEFAULT_DEVNET_RPC): Promise<bigint> {
  const { value } = await createSolanaRpc(rpcUrl).getBalance(owner, { commitment: 'confirmed' }).send();
  return value;
}

/** Devnet faucet; rate-limited by the public RPC, may fail (use faucet.solana.com instead). */
export async function requestDevnetAirdrop(owner: Address, rpcUrl = DEFAULT_DEVNET_RPC): Promise<Signature> {
  return createSolanaRpc(rpcUrl).requestAirdrop(owner, toLamports(LAMPORTS_PER_SOL)).send();
}

/** Parses a positive decimal SOL amount (max 9 decimals) into lamports. */
export function parseSolToLamports(input: string): bigint {
  const s = input.trim();
  const m = /^(\d{1,10})(?:\.(\d{1,9}))?$/.exec(s);
  if (!m) throw new Error('amount must be a decimal number with at most 9 decimals');
  const value = BigInt(m[1]) * LAMPORTS_PER_SOL + BigInt((m[2] ?? '').padEnd(9, '0') || '0');
  if (value <= 0n) throw new Error('amount must be positive');
  return value;
}

export function formatLamports(value: bigint): string {
  const whole = value / LAMPORTS_PER_SOL;
  const frac = (value % LAMPORTS_PER_SOL).toString().padStart(9, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole.toString();
}
