/**
 * npm run sandbox:writes -- <step>   (DEVELOPMENT INSTANCES ONLY; not run by agents)
 *
 * Creates test resources on a BlindPay development instance (USDB, solana_devnet, no real money).
 * Refuses unless BLINDPAY_ALLOW_SANDBOX_WRITES=1 AND GET /v1/instances/{id} returns type=development.
 *
 * Steps (one per run, so each id can be pasted into the repo-root .env before the next):
 *   customer       needs BLINDPAY_TOS_ID (accept ToS in a browser first, see README)
 *                  -> AR individual, kyc_type standard, placeholder docs (auto-approved on development)
 *   wallet         needs BLINDPAY_CUSTOMER_ID, BLINDPAY_SOLANA_OWNER_ADDRESS
 *                  -> blockchain wallet, network solana_devnet, is_account_abstraction true (direct address)
 *   bank-account   needs BLINDPAY_CUSTOMER_ID, BLINDPAY_TEST_CVU (22 digits)
 *                  -> transfers_bitso bank account (type CVU)
 *   payin          needs BLINDPAY_BLOCKCHAIN_WALLET_ID, BLINDPAY_PAYER_CUIT
 *                  -> payin quote (transfers, 10 USDB receiver) + payin; on development it auto-completes
 *                     in ~30 s and delivers USDB to the wallet address (ADR-003 item 3, devnet evidence)
 * No step creates a payout: that needs the owner's signature on the delegation (not automated here).
 */
import { randomUUID } from 'node:crypto';
import { sandboxWriteGate } from '../src/sandbox-gate.js';
import { clientOrExit, instanceType, record, writeOut, type Recorded } from './_shared.js';

const step = process.argv[2];
const STEPS = ['customer', 'wallet', 'bank-account', 'payin'];
if (!step || !STEPS.includes(step)) {
  console.error(`usage: npm run sandbox:writes -- <${STEPS.join('|')}>`);
  process.exit(2);
}
if (process.env.BLINDPAY_ALLOW_SANDBOX_WRITES !== '1') {
  console.error('[p05c] refusing: BLINDPAY_ALLOW_SANDBOX_WRITES is not 1');
  process.exit(3);
}
const client = clientOrExit({ allowWrites: true });
const inst = await record('instance', { method: 'GET', path: '/v1/instances/{id}' }, () =>
  client.getAbsolute(`/v1/instances/${client.instanceId}`),
);
const gate = sandboxWriteGate(process.env, instanceType(inst));
if (!gate.allowed) {
  console.error(`[p05c] refusing: ${gate.reason}`);
  process.exit(3);
}

function need(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) {
    console.error(`[p05c] missing ${name}`);
    process.exit(2);
  }
  return v;
}

const results: Recorded[] = [];
async function post(label: string, path: string, body: unknown) {
  const r = await record(label, { method: 'POST', path, body }, () => client.post(path, body, randomUUID()));
  results.push(r);
  console.log(`${label}: ${r.ok ? 'OK' : `FAILED HTTP ${r.status}`} ${r.text.slice(0, 400)}`);
  return r;
}

if (step === 'customer') {
  await post('customer', '/customers', {
    tos_id: need('BLINDPAY_TOS_ID'),
    type: 'individual',
    kyc_type: 'standard',
    email: 'takion-poc@example.com',
    tax_id: '20123456786',
    address_line_1: 'Av. Corrientes 1234',
    city: 'Buenos Aires',
    state_province_region: 'CABA',
    country: 'AR',
    postal_code: 'C1043',
    first_name: 'Takion',
    last_name: 'Poc',
    date_of_birth: '1990-01-01T00:00:00Z',
    id_doc_country: 'AR',
    id_doc_type: 'ID_CARD',
    id_doc_front_file: 'https://example.com/id-front.jpg',
    selfie_file: 'https://example.com/selfie.jpg',
  });
} else if (step === 'wallet') {
  await post('blockchain_wallet', `/customers/${need('BLINDPAY_CUSTOMER_ID')}/blockchain-wallets`, {
    name: 'Takion POC devnet',
    network: 'solana_devnet',
    is_account_abstraction: true,
    address: need('BLINDPAY_SOLANA_OWNER_ADDRESS'),
    is_self_custody: true,
  });
} else if (step === 'bank-account') {
  await post('bank_account', `/customers/${need('BLINDPAY_CUSTOMER_ID')}/bank-accounts`, {
    type: 'transfers_bitso',
    name: 'Takion POC CVU',
    transfers_type: 'CVU',
    transfers_account: need('BLINDPAY_TEST_CVU'),
    beneficiary_name: 'Takion Poc',
  });
} else if (step === 'payin') {
  const q = await post('payin_quote', '/payin-quotes', {
    blockchain_wallet_id: need('BLINDPAY_BLOCKCHAIN_WALLET_ID'),
    payment_method: 'transfers',
    token: 'USDB',
    request_amount: 1000,
    currency_type: 'receiver',
    cover_fees: false,
    payer_rules: { transfers_allowed_tax_id: need('BLINDPAY_PAYER_CUIT') },
  });
  if (q.ok) {
    const id = (JSON.parse(q.text) as { id?: string }).id;
    if (id) await post('payin', '/payins/evm', { payin_quote_id: id });
  }
}
console.log(`[p05c] written to ${writeOut(`sandbox-${step}`, { ranAt: new Date().toISOString(), results })}`);
