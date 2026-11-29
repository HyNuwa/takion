/**
 * npm run probe:capabilities  (run by the user; never by agents)
 *
 * Read-only GETs only:
 *   GET /v1/instances/{id}                          type, onboarding_step
 *   GET /v1/available/rails                         rails per country (expect transfers_bitso / AR)
 *   GET /v1/available/bank-details?rail=transfers_bitso   fields needed for an AR bank account
 *   GET /v1/instances/{id}/billing/fees             per-rail flat (cents) / percentage (bps) fees
 *   GET /v1/instances/{id}/partner-fees             partner fee schedules, if any
 *   GET /v1/instances/{id}/webhook-endpoints        registered endpoints (never fetches secrets)
 * Raw responses go to out/ (git-ignored).
 */
import { clientOrExit, instanceType, record, writeOut, type Recorded } from './_shared.js';

const client = clientOrExit();
const id = client.instanceId;
const results: Recorded[] = [];

const calls: [string, string, () => ReturnType<typeof client.get>][] = [
  ['instance', `/v1/instances/{id}`, () => client.getAbsolute(`/v1/instances/${id}`)],
  ['rails', '/v1/available/rails', () => client.getAbsolute('/v1/available/rails')],
  [
    'bank_details_transfers_bitso',
    '/v1/available/bank-details?rail=transfers_bitso',
    () => client.getAbsolute('/v1/available/bank-details?rail=transfers_bitso'),
  ],
  ['billing_fees', '/billing/fees', () => client.get('/billing/fees')],
  ['partner_fees', '/partner-fees', () => client.get('/partner-fees')],
  ['webhook_endpoints', '/webhook-endpoints', () => client.get('/webhook-endpoints')],
];
for (const [label, path, call] of calls) results.push(await record(label, { method: 'GET', path }, call));

for (const r of results) {
  if (!r.ok) {
    console.log(`${r.label.padEnd(30)} FAILED HTTP ${r.status}: ${r.text.slice(0, 200)}`);
    continue;
  }
  let summary = `${r.text.length} bytes`;
  try {
    const v: unknown = JSON.parse(r.text);
    if (r.label === 'instance') summary = `type=${instanceType(r)}`;
    if (r.label === 'rails' && Array.isArray(v)) {
      const ar = v.filter((x: { country?: string }) => x.country === 'AR').map((x: { value?: string }) => x.value);
      summary = `${v.length} rails; AR: ${ar.join(', ') || 'none'}`;
    }
    if (r.label === 'billing_fees' && v && typeof v === 'object') {
      const fees = v as Record<string, unknown>;
      summary =
        `rails: ${Object.keys(v).join(', ')}; transfers_3: ${JSON.stringify(fees.transfers_3 ?? 'not listed')}; ` +
        `solana: ${JSON.stringify(fees.solana ?? 'not listed')}`;
    }
    if (r.label === 'bank_details_transfers_bitso' && Array.isArray(v)) {
      summary = `fields: ${v.map((x: { key?: string }) => x.key).join(', ')}`;
    }
  } catch {
    /* keep byte count */
  }
  console.log(`${r.label.padEnd(30)} ${summary}`);
}
const file = writeOut('capabilities', { ranAt: new Date().toISOString(), results });
console.log(`[p05c] raw responses written to ${file}`);
