/**
 * npm run inspect:tx -- <base64 transaction | path to out/delegation-tx-*.json>
 * Offline: decodes and prints programs, instructions, delegate/authority and amount. No network.
 */
import { existsSync, readFileSync } from 'node:fs';
import { inspectTransaction } from '../src/inspect-payout-tx.js';

const arg = process.argv[2];
if (!arg) {
  console.error('usage: npm run inspect:tx -- <base64 tx | out/delegation-tx-*.json>');
  process.exit(2);
}
let tx = arg;
if (existsSync(arg)) {
  const saved = JSON.parse(readFileSync(arg, 'utf8')) as { response?: { text?: string } };
  tx = (JSON.parse(saved.response?.text ?? '{}') as { transaction?: string }).transaction ?? '';
}
console.log(JSON.stringify(inspectTransaction(tx), (_k, v) => (typeof v === 'bigint' ? v.toString() : v), 2));
