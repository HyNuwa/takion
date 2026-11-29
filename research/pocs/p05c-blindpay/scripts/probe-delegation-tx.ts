/**
 * npm run probe:delegation-tx  (run by the user; never by agents)
 *
 * Asks BlindPay to PREPARE (not sign, not send) the Solana delegation transaction and decodes it, to
 * learn the real instruction list, delegate address and fee payer for the signing guard.
 *   POST /v1/instances/{id}/prepare-delegate-solana
 *     { owner_address, quote_id }                       if BLINDPAY_QUOTE_ID is set, else
 *     { owner_address, token_address, amount: "1" }     with BLINDPAY_SOLANA_TOKEN_MINT
 * The transaction is never signed or submitted here; nothing moves without the owner's signature.
 * Development instances only (refuses on production or unknown).
 */
import type { Address } from '@solana/kit';
import { checkDelegationTx, inspectTransaction } from '../src/inspect-payout-tx.js';
import { clientOrExit, instanceType, record, writeOut } from './_shared.js';

const owner = process.env.BLINDPAY_SOLANA_OWNER_ADDRESS?.trim();
const quoteId = process.env.BLINDPAY_QUOTE_ID?.trim();
const mint = process.env.BLINDPAY_SOLANA_TOKEN_MINT?.trim();
if (!owner) {
  console.error('[p05c] missing BLINDPAY_SOLANA_OWNER_ADDRESS (a devnet address you control; never its secret key)');
  process.exit(2);
}
if (!quoteId && !mint) {
  console.error('[p05c] set BLINDPAY_QUOTE_ID (solana_devnet payout quote) or BLINDPAY_SOLANA_TOKEN_MINT (USDB devnet mint)');
  process.exit(2);
}
const client = clientOrExit();
const inst = await record('instance', { method: 'GET', path: '/v1/instances/{id}' }, () =>
  client.getAbsolute(`/v1/instances/${client.instanceId}`),
);
if (instanceType(inst) !== 'development') {
  console.error(`[p05c] refusing: instance type is ${instanceType(inst)}, this probe runs on development only`);
  process.exit(3);
}

const body = quoteId ? { owner_address: owner, quote_id: quoteId } : { owner_address: owner, token_address: mint, amount: '1' };
const r = await record('prepare_delegate_solana', { method: 'POST', path: '/prepare-delegate-solana', body }, () =>
  client.post('/prepare-delegate-solana', body),
);
const out: Record<string, unknown> = { ranAt: new Date().toISOString(), response: r };
if (!r.ok) {
  console.log(`[p05c] prepare-delegate-solana FAILED HTTP ${r.status}: ${r.text.slice(0, 300)}`);
} else {
  const tx = (JSON.parse(r.text) as { transaction?: string }).transaction;
  if (!tx) {
    console.log('[p05c] response has no `transaction` field');
  } else {
    try {
      const inspection = inspectTransaction(tx);
      out.inspection = inspection;
      console.log(JSON.stringify(inspection, (_k, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
      if (!quoteId && mint) {
        const check = await checkDelegationTx(tx, { owner: owner as Address, mint: mint as Address, maxAmountAtomic: 1_000_000n });
        out.check = { violations: check.violations, delegate: check.delegate, amount: check.amount, feePayerIsOwner: check.feePayerIsOwner };
        console.log('[p05c] guard check (amount "1" = 1_000_000 atomic if 6 decimals):', out.check);
      }
    } catch (e) {
      console.log(`[p05c] could not decode: ${(e as Error).message}`);
    }
  }
}
console.log(`[p05c] written to ${writeOut('delegation-tx', out)}`);
