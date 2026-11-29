/**
 * QUOTE-ONLY, but not write-free: per docs.pollar.xyz/docs/sdk-reference/server-api "a quote creates
 * the user", so this needs POLLAR_ALLOW_SANDBOX_WRITES=1 (and POLLAR_ALLOW_LIVE=1 on a non-testnet key).
 * It never creates orders or wallets and never moves funds.
 * Quotes USD 10 and 100 (as USDC) both directions for every route that settles on SOLANA, and
 * explicitly attempts ARS <-> USDC on SOLANA to record Pollar's real answer.
 */
import { loadOrExit } from '../src/env.ts';
import { callPollar, saveRaw } from '../src/server-api.ts';
import { parseQuotesResponse } from '../src/quote.ts';

const env = loadOrExit('creates-user');

const USDC_SOLANA =
  env.network === 'mainnet' ? 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' : '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
const AMOUNTS = ['10', '100'];

interface Route {
  fiat: { currency: string; rail: string; country: string };
  asset: { code: string; identifier: string | null; chain: string };
}
type Direction = 'ONRAMP' | 'OFFRAMP';
interface Ask {
  direction: Direction;
  fiat: Route['fiat'];
  asset: Route['asset'];
  value: string;
  label: string;
}

const asks: Ask[] = [];
const arsRails = new Set<string>();
for (const direction of ['ONRAMP', 'OFFRAMP'] as const) {
  const answer = await callPollar(env, 'GET', '/ramps/routes', { query: { direction } });
  saveRaw(`routes-${direction}`, { direction }, answer);
  if (answer.status !== 200) console.log(`routes ${direction}: HTTP ${answer.status}`);
  const routes = (answer.body as { content?: { routes?: Route[] } })?.content?.routes ?? [];
  for (const r of routes) {
    if (r.fiat.currency === 'ARS') arsRails.add(r.fiat.rail);
    if (r.asset.chain !== 'SOLANA') continue;
    for (const value of AMOUNTS) asks.push({ direction, fiat: r.fiat, asset: r.asset, value, label: 'route' });
  }
}
// The explicit ARS attempt, whatever the routes list says.
const rails = arsRails.size ? [...arsRails] : ['HOSTED', 'BANK_TRANSFER'];
for (const direction of ['ONRAMP', 'OFFRAMP'] as const)
  for (const rail of rails)
    for (const value of AMOUNTS)
      asks.push({
        direction,
        fiat: { currency: 'ARS', rail, country: 'AR' },
        asset: { code: 'USDC', identifier: USDC_SOLANA, chain: 'SOLANA' },
        value,
        label: 'ars-attempt',
      });

let n = 0;
for (const a of asks) {
  // USD 10/100 expressed as USDC: received on an on-ramp ("out"), sent on an off-ramp ("in").
  const body = {
    direction: a.direction,
    fiat: a.fiat,
    asset: a.asset,
    amount: { value: a.value, denomination: a.direction === 'ONRAMP' ? 'out' : 'in' },
  };
  const answer = await callPollar(env, 'POST', '/ramps/quotes', { body });
  const name = `quote-${++n}-${a.label}-${a.direction}-${a.fiat.currency}-${a.fiat.rail}-${a.value}`;
  const file = saveRaw(name, body, answer);
  const code = (answer.body as { code?: string })?.code ?? '';
  console.log(`\n[${a.label}] ${a.direction} ${a.fiat.currency}/${a.fiat.rail} ${a.value} USDC on ${a.asset.chain}: HTTP ${answer.status} ${code} -> ${file}`);
  if (answer.status === 200) {
    try {
      const parsed = parseQuotesResponse(answer.body);
      for (const q of parsed.quotes) {
        const ttl = Math.round((q.expiresAt - Date.now()) / 1000);
        const forbidden = q.forbiddenWalletModes.length ? `; FORBIDDEN wallet modes ${q.forbiddenWalletModes.join(',')}` : '';
        console.log(
          `  ${q.quoteId}: in ${q.amountIn.atomic} ${q.amountIn.unit} (x1e-${q.amountIn.decimals}) -> out ${q.amountOut.atomic} ${q.amountOut.unit} (x1e-${q.amountOut.decimals}); ` +
            `legs ${q.legKinds.join('>')}; chains ${q.chains.join('>')}; valid ${ttl}s; wallet modes ${q.walletModes.join(',') || 'none'}${forbidden}`,
        );
        for (const f of q.providerFees) console.log(`    fee leg ${f.legIndex}: ${f.atomic} ${f.currency} to ${f.beneficiary}`);
      }
      for (const r of parsed.rejected) console.log(`  rejected ${r.fiat ?? '?'} ${r.chains.join('>')}: ${r.code} (${r.resolutionAction})`);
    } catch (e) {
      console.log(`  could not parse: ${(e as Error).message}`);
    }
  } else if (answer.status === 429) {
    console.log(`  rate limited; retry-after ${answer.rateLimit['retry-after'] ?? '?'}s. Stopping.`);
    break;
  }
}
console.log(`\n${asks.length} quote requests. Raw answers in out/.`);
