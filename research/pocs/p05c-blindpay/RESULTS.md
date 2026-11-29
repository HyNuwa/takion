# P05c BlindPay — results

Date: 2026-11-29. Scope: ADR-003 "POC acceptance" items 1, 3, 4, 5 (spec S4). No live call has been made yet:
agents have no credentials; the user runs the probes. Evidence levels follow `docs/research/README.md`
(1 code, 2 executed tests, 3 official docs, 4 vendor claims, 5 external reports, 6 inference). Level 2 below
covers **our** code only (offline tests); partner behavior stays level 3 until a live run.

Primary sources (all read 2026-11-29): `https://blindpay.com/docs/llms-full.txt` (full docs dump; pages cited by
path below, e.g. `/docs/payout-solana.md` = `https://blindpay.com/docs/payout-solana.md`) and the OpenAPI 3.1 spec
`https://api.blindpay.com/doc`.

## Status per acceptance item

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Quotes ARS↔USDC, USD 10 / 100, spread, fees, validity | **answered-by-docs** (shape) / **pending-live-run** (numbers) | L3 docs; L2 parser tests |
| 3 | Deposit to a plain Solana address; withdrawal from it | **answered-by-docs** (mechanism) / **pending-live-run** (devnet tx) | L3 docs; L2 inspector tests on synthetic tx |
| 4 | Delivery to / withdrawal from a smart-account PDA | **pending-live-run** (delivery) / **likely unsupported as-is** (withdrawal, L6) | L3 + L6 |
| 5 | Webhook authenticity, duplicates, out-of-order → internal states | **answered-by-docs** + our mapping tested; real delivery **pending-live-run** | L3 docs; L2 tests (59 passing) |

### 1. Quotes

- Indicative, creates nothing: `POST /v1/instances/{id}/quotes/fx` (stablecoin→fiat) and `POST /payin-quotes/fx`
  (fiat→stablecoin), body `{from,to,request_amount,currency_type}`; response `commercial_quotation`,
  `blindpay_quotation`, `result_amount`, `instance_flat_fee`, `instance_percentage_fee` (OpenAPI). A `read_only` key may
  "request FX rates" (`/docs/learn/api-keys.md`). [L3]
- Binding: `POST /quotes` needs `bank_account_id` (payout) and `POST /payin-quotes` needs `blockchain_wallet_id` or
  `wallet_id` plus `payment_method: "transfers"` and `payer_rules.transfers_allowed_tax_id` (CUIT/CUIL) for ARS (OpenAPI,
  `/docs/payins.md`). [L3]
- Units: amounts are integer cents ("1000 represents 10.00"); quotations as fiat minor units per USD ("495 = 1 USD =
  4.95 BRL"). ARS sender amounts must be whole pesos (`request_amount_must_be_a_whole_currency_unit`); ARS payin min
  $10.00, max $100,000, capped by the customer's limit (KYC Standard: $10k/tx, $50k/day, $100k/month)
  (`/docs/payin-quotes.md`, `/docs/kb/cut-off-times.md`, `/docs/kb/kyc.md`). [L3]
- Validity: `expires_at` epoch ms, 5 minutes for payin and payout quotes; read the field, do not assume
  (`/docs/kb/cut-off-times.md`). [L3]
- Fees: `flat_fee`, `partner_fee_amount`, `billing_fee_amount` (invoiced monthly), plus the spread between
  `commercial_quotation` and `blindpay_quotation`. No public rate card: "every quote ... discloses the exact fee"
  (`/docs/learn/billing.md`). Per-rail schedule: `GET /billing/fees`, rail key `transfers_3` for Argentina. [L3]
- `src/quotes.ts` parses JSON numbers from their exact source text into bigint (USDC atomic = cents × 10,000), spread
  in bps. Tested with the OpenAPI example values. [L2]
- **Pending live run:** real ARS numbers. Development instances only quote `USDB` on testnets, so sandbox numbers may
  not reflect production pricing (`/docs/learn/sandbox-vs-production.md`) [L3]; a production read-only FX call would.

### 3. Plain Solana address

- Networks: development = `solana_devnet` with test token **USDB**; production = `solana` with USDC/USDT. Same host
  `https://api.blindpay.com`; environment = the key's instance (`/docs/learn/instances.md`,
  `/docs/learn/sandbox-vs-production.md`). The USDB devnet mint address is **not published**. [L3]
- On-ramp delivery: register the address as a blockchain wallet with `is_account_abstraction: true` ("the only option
  for stellar, solana, and tron"; server checks base58 format only, not ownership), set `blockchain_wallet_id` on the
  payin quote; BlindPay sends USDC/USDT on-chain once fiat arrives (`/docs/blockchain-wallets.md`, `/docs/payins.md`). [L3]
- ARS payin model (confirms ADR-003): one **shared** collection account, no memo; matched by payer CUIT/CUIL
  (`payer_rules.transfers_allowed_tax_id`) and **exact** `sender_amount`; unmatched funds "stay with BlindPay";
  waits up to 30 min then `failed`; **new:** a late matching deposit revives a `failed` payin to `processing`
  (`/docs/payins.md`). Our state machine allows exactly that edge. [L3; L2 for our edge]
- Off-ramp from a self-custodied wallet: quote with `network: solana` → `POST /prepare-delegate-solana`
  `{owner_address, quote_id}` → returns `{success, transaction}` (base64 VersionedTransaction) → user signs and
  **submits it themselves** (docs sample uses `connection.sendTransaction`) → `POST /payouts/solana`
  `{quote_id, sender_wallet_address, signed_transaction: <delegation signature>}`; BlindPay "screens it before
  pulling the funds"; one delegation per quote, "only authorizes the amount tied to that specific quote"
  (`/docs/payout-solana.md`). [L3]
- **Not documented:** the instruction list (assumed SPL `Approve`/`ApproveChecked`), the delegate address, the fee
  payer, whether the tx is partially pre-signed, and whether the delegation is revoked after the pull. Treat as
  "sign as-is" (consistent with design §5b: round-ups `DEFERRED` with BlindPay). [L6]
- `src/inspect-payout-tx.ts` decodes the tx with `@solana/kit` + `@solana-program/token` and flags: non Token/
  ComputeBudget programs, any token instruction other than one approval, authority ≠ owner, source ≠ owner ATA, mint
  mismatch, amount > quote, unpinned/unexpected delegate, unsigned non-owner signers. Tested on **synthetic** txs. [L2]
- **Pending live run:** `npm run probe:delegation-tx` on development to capture the real tx shape.

### 4. Smart-account PDA

- Delivery: a PDA is a valid base58 address, so registration by direct address should pass the format check [L6];
  whether delivery creates the ATA for an off-curve owner is not documented (only the USDB mint helper says "the
  associated token account is created automatically", `/docs/blockchain-wallets.md`) [L3/L6]. **pending-live-run**
  (devnet payin to a PDA) and written confirmation.
- Withdrawal: the delegation tx must be signed by `owner_address`; a PDA cannot sign a BlindPay-prepared tx. A smart
  account would have to execute the approval itself via CPI and pass that signature as `signed_transaction`; whether
  BlindPay's screening accepts a delegation it did not prepare is undocumented. **Likely unsupported as-is.** [L6]

### 5. Webhooks

- Svix: `svix-id`, `svix-timestamp`, `svix-signature`; HMAC-SHA256 of `${id}.${ts}.${raw body}` with the base64
  part of `whsec_...`; several space-delimited `v1,` signatures; 5-minute tolerance recommended; secret via
  `GET /webhook-endpoints/{id}/secret` (`/docs/learn/webhooks-verification.md`, `/docs/learn/webhooks.md`). [L3]
- Retries "with backoff over the following hours"; `svix-id` is stable across retries and dashboard replays
  (dedupe key). **No ordering guarantee and no sequence number are documented**; payloads carry `updated_at`
  (OpenAPI). Source IPs listed but "shared with other senders". [L3]
- Events: `payin.new|update|complete`, `payout.new|update|complete|partnerFee`, `customer.*` (KYC status) etc.
  (`/docs/learn/webhooks-events.md`). [L3]
- `src/webhook.ts` uses the `svix` library (constant-time, tolerance both ways); `src/ramp-states.ts` maps by
  `status` + `tracking_*.step`, dedupes by `svix-id`, drops events older than the last applied `updated_at`, denies
  undeclared edges, unknown status/step → `REQUIRES_REVIEW`. BlindPay refunds go on-chain to the sender wallet or
  `refund_wallet_address`, so `REFUND_IN_PARTNER_BALANCE`/`REFUND_WITHDRAWING` are not used. [L2 for our code]

| BlindPay | Internal |
|---|---|
| customer `verifying`, `pending_review`, `compliance_request` | `AWAITING_KYC` |
| customer `rejected` | `FAILED` |
| payin `processing`, fiat leg pending | `AWAITING_PAYMENT` |
| payin `processing`/`on_hold`, `tracking_transaction` completed | `PROCESSING` |
| payin `processing`, `tracking_complete.transaction_hash` set | `ONCHAIN_CONFIRMED` |
| payout `processing`/`on_hold` | `PROCESSING` |
| payout `processing`, `tracking_transaction.step = completed` (tokens pulled) | `ONCHAIN_CONFIRMED` |
| any `tracking_*.step = pending_refund_review` | `REFUND_PENDING` |
| `completed` / `failed` / `refunded` | `COMPLETED` / `FAILED` / `REFUNDED` |
| anything else | `REQUIRES_REVIEW` |
| quote `expires_at` passed before execution (local) | `EXPIRED` |

The payin `tracking_transaction` = fiat leg, `tracking_complete` = on-chain delivery reading is an inference from
field descriptions [L6]; confirm with the first live payin.

## Contradictions and corrections

1. Event names disagree: `/docs/payouts.md` says `payout.complete` fires on `completed`, `failed` or `refunded`;
   `/docs/learn/webhooks-events.md` says a failed payout fires `payout.update`. `/docs/payins.md` says
   `payin.complete` = completed only; the catalog says it also covers refunded/failed. → map from `status`, not event
   name. [L3 conflict]
2. The docs' sample `svix-signature` does not verify against the docs' own sample secret/payload (illustrative);
   our test asserts it is rejected. [L2]
3. `failed` is not final for ARS `transfers` payins (late-deposit revival). Not in ADR-003. [L3]
4. `/docs/payouts.md`: a `failed` payout does not auto-refund; contact support. Matches ADR-003. [L3]
5. Development instances: 40 requests/min per instance; KYC auto-approved; amounts `66600` → failed, `77700` →
   refunded (`/docs/learn/sandbox-vs-production.md`). [L3]

## What the user must run and paste back

1. `! npm run probe:capabilities` → console output (instance type, AR rails, `transfers_3`/`solana` fees).
2. `! npm run probe:quotes` → console output (8 FX lines on production, 16 on development).
3. Optional, development instance: set `BLINDPAY_SOLANA_OWNER_ADDRESS` + `BLINDPAY_SOLANA_TOKEN_MINT` (or a
   `solana_devnet` `BLINDPAY_QUOTE_ID`), run `! npm run probe:delegation-tx` → the printed inspection.
4. Optional, development instance: `sandbox:writes` steps (README) to get ids for binding quotes and a devnet payin
   to a plain address and to a PDA.

## Open questions for BlindPay (ask in writing)

1. Exact instructions in the `prepare-delegate-solana` tx: `Approve` or `ApproveChecked`? Delegate address (fixed
   per environment?), fee payer, any pre-signatures, compute-budget or memo instructions?
2. Is the delegation revoked after the pull, or does a residual allowance remain if the payout fails?
3. Will you accept a `signed_transaction` whose approval was executed by a smart-account program (PDA owner) instead
   of the prepared tx? Can a payout pull from a PDA-owned token account?
4. Payin delivery to an off-curve (PDA) owner: do you create the ATA, and who pays its rent?
5. Webhook ordering: any guarantee? Is `updated_at` monotonic per resource and safe as an ordering key?
6. Which event fires for each terminal status (resolve the docs conflict above)?
7. USDB mint address on `solana_devnet`.
8. Unmatched ARS deposits (wrong CUIT/amount): SLA and how funds are returned; refund destination for payin
   `refunded` (fiat back to payer bank account?).
9. AR license/regulatory status of the ARS rail provider ("Nvio Pagos" descriptor) for an AR consumer app.

## Reproduce offline

`npm test` (59 tests) and `npx tsc --noEmit`. Fixtures cite their doc source in-file.
