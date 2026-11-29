/**
 * READ-ONLY. Lists the ramp routes this Pollar app offers, both directions.
 * GET /v3/ramps/routes quotes nothing (pollar-xyz/pollar@761ed60513 schema.d.ts:1996). Pollar docs say
 * a *quote* creates the external user; they are silent on whether a routes read does (see RESULTS.md).
 */
import { loadOrExit } from '../src/env.ts';
import { callPollar, saveRaw } from '../src/server-api.ts';

const env = loadOrExit('read');

interface Route {
  fiat: { currency: string; rail: string; country: string };
  asset: { code: string; identifier: string | null; chain: string };
  legs: string[];
}

let failed = false;
for (const direction of ['ONRAMP', 'OFFRAMP'] as const) {
  const answer = await callPollar(env, 'GET', '/ramps/routes', { query: { direction } });
  const file = saveRaw(`routes-${direction}`, { method: 'GET', path: '/ramps/routes', direction }, answer);
  const body = answer.body as { code?: string; content?: { routes?: Route[] } };
  console.log(`\n${direction}: HTTP ${answer.status} ${body?.code ?? ''} -> ${file}`);
  if (answer.status !== 200 || !body?.content?.routes) {
    failed = true;
    continue;
  }
  const routes = body.content.routes;
  for (const r of routes)
    console.log(`  ${r.fiat.country} ${r.fiat.currency}/${r.fiat.rail} <-> ${r.asset.code} on ${r.asset.chain} (${r.legs.join(' > ')})`);
  const solana = routes.filter((r) => r.asset.chain === 'SOLANA');
  const ars = routes.filter((r) => r.fiat.currency === 'ARS' || r.fiat.country === 'AR');
  const arsChains = [...new Set(ars.map((r) => r.asset.chain))].join(', ') || 'none';
  console.log(`  routes: ${routes.length}; settling on SOLANA: ${solana.length}; ARS/AR: ${ars.length} (chains: ${arsChains})`);
  console.log(`  ARS on SOLANA: ${ars.some((r) => r.asset.chain === 'SOLANA') ? 'YES' : 'NO'}`);
}
process.exit(failed ? 1 : 0);
