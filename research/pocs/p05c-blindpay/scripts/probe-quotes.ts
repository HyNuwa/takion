/**
 * npm run probe:quotes  (run by the user; never by agents)
 *
 * Read-only / quote-only. Calls:
 *   GET  /v1/instances/{id}                 -> instance type (development|production)
 *   POST /quotes/fx        USDC->ARS         -> indicative payout (off-ramp) rate, creates nothing
 *   POST /payin-quotes/fx  ARS->USDC         -> indicative payin (on-ramp) rate, creates nothing
 * Optional binding quotes (create a quote object only; no money moves, expires in ~5 min):
 *   POST /quotes        if BLINDPAY_BANK_ACCOUNT_ID is set (approved transfers_bitso bank account)
 *   POST /payin-quotes  if BLINDPAY_BLOCKCHAIN_WALLET_ID and BLINDPAY_PAYER_CUIT are set
 * Amounts: USD 10 and USD 100 (1000 and 10000 cents). Raw responses go to out/ (git-ignored).
 */
import { parseFxQuote, parsePayinQuote, parsePayoutQuote } from '../src/quotes.js';
import { clientOrExit, instanceType, record, writeOut, type Recorded } from './_shared.js';

const client = clientOrExit();
const AMOUNTS = [1000, 10000] as const;

const micro = (v: bigint) => {
  const s = v.toString().padStart(7, '0');
  return `${s.slice(0, -6)}.${s.slice(-6)}`.replace(/\.?0+$/, '');
};
const cents = (v: bigint) => {
  const neg = v < 0n;
  const s = (neg ? -v : v).toString().padStart(3, '0');
  return `${neg ? '-' : ''}${s.slice(0, -2)}.${s.slice(-2)}`;
};

const results: Recorded[] = [];
const inst = await record('instance', { method: 'GET', path: '/v1/instances/{id}' }, () =>
  client.getAbsolute(`/v1/instances/${client.instanceId}`),
);
results.push(inst);
const type = instanceType(inst);
console.log(`[p05c] instance type: ${type}${inst.ok ? '' : ` (GET instance failed: HTTP ${inst.status})`}`);

// Development instances only know USDB; FX may still accept USDC. Try both on development.
const tokens = type === 'development' ? (['USDB', 'USDC'] as const) : (['USDC'] as const);
const network = type === 'development' ? 'solana_devnet' : 'solana';

for (const token of tokens) {
  for (const amount of AMOUNTS) {
    const off = { from: token, to: 'ARS', request_amount: amount, currency_type: 'sender' };
    results.push(await record(`fx_offramp_${token}_${amount}`, { method: 'POST', path: '/quotes/fx', body: off }, () =>
      client.post('/quotes/fx', off),
    ));
    const on = { from: 'ARS', to: token, request_amount: amount, currency_type: 'receiver' };
    results.push(await record(`fx_onramp_${token}_${amount}`, { method: 'POST', path: '/payin-quotes/fx', body: on }, () =>
      client.post('/payin-quotes/fx', on),
    ));
  }
}

const bankAccountId = process.env.BLINDPAY_BANK_ACCOUNT_ID?.trim();
const walletId = process.env.BLINDPAY_BLOCKCHAIN_WALLET_ID?.trim();
const cuit = process.env.BLINDPAY_PAYER_CUIT?.trim();
const quoteToken = type === 'development' ? 'USDB' : 'USDC';
for (const amount of AMOUNTS) {
  if (bankAccountId) {
    const body = { bank_account_id: bankAccountId, network, token: quoteToken, request_amount: amount, currency_type: 'sender', cover_fees: false };
    results.push(await record(`quote_payout_${amount}`, { method: 'POST', path: '/quotes', body }, () => client.post('/quotes', body)));
  }
  if (walletId && cuit) {
    const body = {
      blockchain_wallet_id: walletId,
      payment_method: 'transfers',
      token: quoteToken,
      request_amount: amount,
      currency_type: 'receiver',
      cover_fees: false,
      payer_rules: { transfers_allowed_tax_id: cuit },
    };
    results.push(await record(`quote_payin_${amount}`, { method: 'POST', path: '/payin-quotes', body }, () => client.post('/payin-quotes', body)));
  }
}
if (!bankAccountId) console.log('[p05c] skip binding payout quotes: BLINDPAY_BANK_ACCOUNT_ID not set');
if (!(walletId && cuit)) console.log('[p05c] skip binding payin quotes: BLINDPAY_BLOCKCHAIN_WALLET_ID / BLINDPAY_PAYER_CUIT not set');

const now = Date.now();
for (const r of results.slice(1)) {
  if (!r.ok) {
    console.log(`${r.label.padEnd(26)} FAILED HTTP ${r.status}: ${r.text.slice(0, 200)}`);
    continue;
  }
  try {
    if (r.label.startsWith('fx_')) {
      const q = parseFxQuote(r.text);
      console.log(
        `${r.label.padEnd(26)} commercial=${micro(q.commercialQuotationMicro)} blindpay=${micro(q.blindpayQuotationMicro)} ` +
          `spread=${q.spreadBps}bps result=${cents(q.resultAmountMinor)} flat_fee=${q.instanceFlatFeeMinor === null ? 'null' : cents(q.instanceFlatFeeMinor)} pct_fee=${q.instancePercentageFeeBps}bps (indicative, no expiry)`,
      );
    } else if (r.label.startsWith('quote_payout')) {
      const q = parsePayoutQuote(r.text);
      console.log(
        `${r.label.padEnd(26)} send=${q.senderUsdcAtomic} atomic receive=${cents(q.receiverFiatMinor)} ARS spread=${q.spreadBps}bps ` +
          `flat=${q.flatFeeUsdcAtomic} billing=${q.billingFeeUsdcAtomic} partner=${q.partnerFeeUsdcAtomic} atomic, valid ${Math.round((q.expiresAtMs - now) / 1000)}s`,
      );
    } else if (r.label.startsWith('quote_payin')) {
      const q = parsePayinQuote(r.text);
      console.log(
        `${r.label.padEnd(26)} pay=${cents(q.senderFiatMinor)} ARS receive=${q.receiverUsdcAtomic} atomic spread=${q.spreadBps}bps ` +
          `flat=${q.flatFeeUsdcAtomic} billing=${q.billingFeeUsdcAtomic} atomic, valid ${Math.round((q.expiresAtMs - now) / 1000)}s`,
      );
    }
  } catch (e) {
    console.log(`${r.label.padEnd(26)} PARSE ERROR: ${(e as Error).message}`);
  }
}

const file = writeOut('quotes', { instanceType: type, ranAt: new Date().toISOString(), results });
console.log(`[p05c] raw responses written to ${file}`);
