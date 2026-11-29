# P05c — BlindPay (Argentina, Solana)

Isolated POC for ADR-003 "POC acceptance" items 1, 3, 4 and 5 with BlindPay. Never imported by apps.
Findings and status per item: [RESULTS.md](RESULTS.md).

## Environment

Real values live only in the repo-root `.env` (git-ignored). Names are listed in [env.sample](env.sample).

| Variable | Needed by | Notes |
|---|---|---|
| `BLINDPAY_API_KEY` | all live scripts | Bearer key of one instance. A `read_only` key is enough for `probe:quotes` FX calls and `probe:capabilities` |
| `BLINDPAY_INSTANCE_ID` | all live scripts | `in_` + 12 chars |
| `BLINDPAY_BANK_ACCOUNT_ID` | `probe:quotes` (optional) | approved `transfers_bitso` bank account, enables binding payout quotes |
| `BLINDPAY_BLOCKCHAIN_WALLET_ID`, `BLINDPAY_PAYER_CUIT` | `probe:quotes` (optional) | enables binding ARS `transfers` payin quotes |
| `BLINDPAY_SOLANA_OWNER_ADDRESS` + `BLINDPAY_QUOTE_ID` or `BLINDPAY_SOLANA_TOKEN_MINT` | `probe:delegation-tx` | public address only, never a secret key |
| `BLINDPAY_ALLOW_SANDBOX_WRITES=1`, `BLINDPAY_TOS_ID`, `BLINDPAY_CUSTOMER_ID`, `BLINDPAY_TEST_CVU` | `sandbox:writes` | development instances only |

Scripts never print secret values. Raw responses go to `out/` (git-ignored); review them before pasting
anywhere (they contain ids, not secrets; `Authorization` is never stored).

## Run (from this directory)

```bash
npm install
npm test                    # offline, no credentials
npx tsc --noEmit

npm run probe:capabilities  # read-only GETs
npm run probe:quotes        # FX for USD 10 / USD 100, both directions; binding quotes if ids are set
npm run probe:delegation-tx # development only: prepares (never signs) the Solana delegation tx and decodes it
npm run inspect:tx -- out/delegation-tx-<timestamp>.json   # offline decode of a saved tx
```

In Claude Code, run them yourself with the `!` prefix, e.g. `! npm run probe:quotes`, then paste the
console output (not the `.env`).

### Writes (development instance only, optional)

`npm run sandbox:writes -- <customer|wallet|bank-account|payin>` refuses unless
`BLINDPAY_ALLOW_SANDBOX_WRITES=1` **and** `GET /v1/instances/{id}` reports `type: "development"`.
Order: accept ToS in a browser (`POST /v1/e/instances/{id}/tos`, see
https://blindpay.com/docs/quickstart-payin.md) and set `BLINDPAY_TOS_ID` → `customer` → set
`BLINDPAY_CUSTOMER_ID` → `wallet` (devnet address) → `bank-account` → `payin`. No step creates a payout.

## Modules

| File | What |
|---|---|
| `src/client.ts` | fetch client; refuses write endpoints unless `allowWrites` |
| `src/quotes.ts` | quote / FX parsing into bigint atomic units (exact JSON number text, no floats) |
| `src/ramp-states.ts` | BlindPay status → internal ramp state; deny-by-default transitions, dedupe, ordering |
| `src/webhook.ts` | Svix signature verification via the `svix` library |
| `src/inspect-payout-tx.ts` | decode the delegation tx with `@solana/kit`; guard checks for the signing guard |
| `src/sandbox-gate.ts` | flag + development-instance gate for writes |
