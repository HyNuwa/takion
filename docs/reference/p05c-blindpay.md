# P05c: BlindPay code reference

Package: `research/pocs/p05c-blindpay/` (`p05c-blindpay`, private, ESM, Node >= 24). Never imported by apps.
Findings: [`RESULTS.md`](../../research/pocs/p05c-blindpay/RESULTS.md). Index: [README](README.md).

## Purpose

P05c answers [ADR-003](../adr/ADR-003-fiat-ramp-partner.md) "POC acceptance" items **1, 3, 4 and 5** for
BlindPay (Argentina ARS rails, Solana delivery), spec **S4** of `odd/tasks/takion-phase1-pocs.md` (task T3,
also S2 secrets and S7 evidence levels).

| ADR-003 item | Code |
|---|---|
| 1. Quotes ARS <-> USDC, USD 10 / 100, spread, fees, validity | `src/quotes.ts`, `scripts/probe-quotes.ts` |
| 3. Deposit to / withdrawal from a plain Solana address | `src/inspect-payout-tx.ts`, `scripts/probe-delegation-tx.ts`, `scripts/inspect-tx.ts`, `scripts/sandbox-writes.ts` |
| 4. Smart-account PDA | analysis only (RESULTS.md); devnet payin to a PDA possible with `sandbox:writes` |
| 5. Webhook authenticity, duplicates, out-of-order to internal states | `src/webhook.ts`, `src/ramp-states.ts` |

Status: offline layer done (59 tests, tsc clean per ODD log L5). No live call has been made; the user runs probes.

## Directory tree

```text
p05c-blindpay/
├── .gitignore                    node_modules/, out/, *.log, .env
├── env.sample                    env var names only
├── package.json                  scripts, pinned deps
├── tsconfig.json                 strict, NodeNext, exactOptionalPropertyTypes, noEmit
├── vitest.config.ts              test/**/*.test.ts; forces BLINDPAY_API_KEY and BLINDPAY_INSTANCE_ID to ''
├── README.md                     env table, run commands, module list
├── RESULTS.md                    status per acceptance item, mapping table, open questions
├── src/
│   ├── client.ts                 fetch client; key redacted; refuses write POSTs unless allowWrites
│   ├── quotes.ts                 quote / FX parsing into bigint units from exact JSON number text
│   ├── ramp-states.ts            BlindPay status + tracking -> internal ramp state; dedupe, ordering
│   ├── webhook.ts                Svix signature verification through the svix library
│   ├── inspect-payout-tx.ts      decodes the Solana delegation tx; guard checks for the signing guard
│   └── sandbox-gate.ts           flag + development-instance gate for writes
├── scripts/
│   ├── _shared.ts                clientOrExit, record, writeOut, instanceType helpers
│   ├── probe-capabilities.ts     read-only GETs (instance, rails, bank details, fees, webhooks)
│   ├── probe-quotes.ts           FX quotes (indicative) and optional binding quotes
│   ├── probe-delegation-tx.ts    development only: prepares (never signs) the delegation tx and decodes it
│   ├── inspect-tx.ts             offline decode of a base64 tx or saved out/ file
│   └── sandbox-writes.ts         development only, gated: customer, wallet, bank-account, payin
└── test/
    ├── client.test.ts
    ├── quotes.test.ts
    ├── ramp-states.test.ts
    ├── webhook.test.ts
    ├── inspect-payout-tx.test.ts
    ├── sandbox-gate.test.ts
    └── fixtures/webhook-payloads.ts   payloads derived from BlindPay docs/OpenAPI (synthetic updated_at)
```

## Dependencies

| Package | Version | Why |
|---|---|---|
| `@solana/kit` | 8.6.0 | Decode transactions and compiled messages (no signing). |
| `@solana-program/token` | 0.18.0 | `parseTokenInstruction`, `TokenInstruction`, `findAssociatedTokenPda`, `TOKEN_PROGRAM_ADDRESS`. |
| `svix` | 2.10.0 | Official webhook verification (constant time, multi-signature, 5 min tolerance). No custom crypto. |
| `tsx` (dev) | 4.23.15 | Runs scripts (`node --import tsx`). |
| `typescript` (dev) | 7.0.2 | `npm run typecheck`. |
| `vitest` (dev) | 5.1.0 | Test runner. |
| `@types/node` (dev) | 24.19.2 | Node types. |

Imports between files use `.js` extensions (NodeNext resolution).

## Configuration

Names from `env.sample`, the README and the scripts. Values only in the repo-root `.env`, loaded with
`node --env-file-if-exists=../../../.env`.

| Name | Used by | Notes |
|---|---|---|
| `BLINDPAY_API_KEY` | all live scripts | Bearer key scoped to one instance. A `read_only` key is enough for FX and capabilities. |
| `BLINDPAY_INSTANCE_ID` | all live scripts | Must match `/^in_[A-Za-z0-9]{12}$/`. |
| `BLINDPAY_BANK_ACCOUNT_ID` | `probe:quotes` (optional) | Enables binding payout quotes. |
| `BLINDPAY_BLOCKCHAIN_WALLET_ID`, `BLINDPAY_PAYER_CUIT` | `probe:quotes` (optional), `sandbox:writes payin` | Enable binding ARS `transfers` payin quotes. |
| `BLINDPAY_SOLANA_OWNER_ADDRESS` | `probe:delegation-tx`, `sandbox:writes wallet` | Public address only, never a secret key. |
| `BLINDPAY_QUOTE_ID` or `BLINDPAY_SOLANA_TOKEN_MINT` | `probe:delegation-tx` | One of them is required. |
| `BLINDPAY_ALLOW_SANDBOX_WRITES` | `sandbox:writes` | Must be exactly `1`. |
| `BLINDPAY_TOS_ID` | `sandbox:writes customer` | Not in `env.sample` (see Discrepancies). |
| `BLINDPAY_CUSTOMER_ID` | `sandbox:writes wallet`, `bank-account` | Not in `env.sample`. |
| `BLINDPAY_TEST_CVU` | `sandbox:writes bank-account` | 22-digit CVU. Not in `env.sample`. |

Base URL is fixed: `https://api.blindpay.com` for both development and production; the environment is the
instance `type` returned by `GET /v1/instances/{id}`.

## Scripts

| Command | Network | Gate | What it does |
|---|---|---|---|
| `npm test` | none | — | `vitest run`, offline; credentials are blanked by `vitest.config.ts`. |
| `npm run typecheck` | none | — | `tsc --noEmit`. |
| `npm run probe:capabilities` | BlindPay, GET only | key + instance | `GET /v1/instances/{id}` (type), `/v1/available/rails` (AR rails), `/v1/available/bank-details?rail=transfers_bitso`, `/billing/fees` (prints `transfers_3` and `solana`), `/partner-fees`, `/webhook-endpoints` (never fetches secrets). Writes `out/capabilities-<time>.json`. |
| `npm run probe:quotes` | BlindPay, GET + quote POSTs | key + instance | Instance type, then FX for 1000 and 10000 cents both ways: `POST /quotes/fx` (`{from: token, to: ARS, currency_type: sender}`) and `POST /payin-quotes/fx` (`{from: ARS, to: token, currency_type: receiver}`). Tokens: `USDB` and `USDC` on development, `USDC` on production. Optional binding `POST /quotes` (if bank account id) and `POST /payin-quotes` (if wallet id and CUIT); network `solana_devnet` or `solana`. Prints parsed values; writes `out/quotes-<time>.json`. Binding quotes create a quote object only; no money moves. |
| `npm run probe:delegation-tx` | BlindPay | key + instance, owner address, quote id or mint; **development instance only** (exit 3 otherwise) | `POST /prepare-delegate-solana` with `{owner_address, quote_id}` or `{owner_address, token_address, amount: "1"}`; decodes the returned transaction with `inspectTransaction`; with a mint it also runs `checkDelegationTx` with `maxAmountAtomic = 1_000_000n`. Never signs or submits. Writes `out/delegation-tx-<time>.json`. |
| `npm run inspect:tx -- <base64 \| out/delegation-tx-*.json>` | none | — | Offline decode; prints the `Inspection` JSON (bigints as strings). Exit 2 without an argument. |
| `npm run sandbox:writes -- <customer\|wallet\|bank-account\|payin>` | BlindPay writes | `BLINDPAY_ALLOW_SANDBOX_WRITES=1` **and** instance `type === 'development'` (exit 3 otherwise) | One step per run, each with a random `Idempotency-Key`: `customer` (AR individual, standard KYC, placeholder data; auto-approved on development), `wallet` (`solana_devnet`, `is_account_abstraction: true`, direct address), `bank-account` (`transfers_bitso`, CVU), `payin` (payin quote of 1000 cents USDB via `transfers`, then `POST /payins/evm`). No step creates a payout. Writes `out/sandbox-<step>-<time>.json`. |

Exit codes: 2 = missing env or bad usage (before any network call); 3 = gate refused.

## Module API

### `src/client.ts`

| Symbol | Line | Signature / behaviour |
|---|---|---|
| `BASE_URL` | `client.ts:13` | `'https://api.blindpay.com'` |
| `SAFE_POSTS` (internal) | `client.ts:17` | `/quotes/fx`, `/payin-quotes/fx`, `/quotes`, `/payin-quotes`, `/prepare-delegate-solana`: create no customer/payin/payout and move no money. |
| `BlindPayConfig` | `client.ts:25` | `new BlindPayConfig(apiKey, instanceId)`. Key in a private `#apiKey` field; `authorization()` returns `Bearer <key>`; `toJSON()` and `toString()` redact the key. |
| `loadConfig(env = process.env)` | `client.ts:44` | Returns `BlindPayConfig`. Throws `missing BLINDPAY_API_KEY ...`, `missing BLINDPAY_INSTANCE_ID ...` or a format error for the instance id. Messages never contain values. |
| `redactHeaders(h)` | `client.ts:53` | Copies headers, replacing any `authorization` (any case) with `[REDACTED]`. |
| `BlindPayHttpError` | `client.ts:59` | `Error` with `method`, `path`, `status`, `body`; message truncates the body to 500 chars; never includes the key. |
| `RawResponse` | `client.ts:71` | `{ status: number; text: string; headers: Record<string,string> }` |
| `BlindPayClient` | `client.ts:79` | `new BlindPayClient(cfg, fetchFn = fetch, opts: { allowWrites?: boolean } = {})` |
| `.instanceId` | `client.ts:86` | getter |
| `.get(path)` | `client.ts:91` | GET `/v1/instances/{id}{path}` |
| `.getAbsolute(path)` | `client.ts:96` | GET an absolute API path |
| `.post(path, body, idempotencyKey?)` | `client.ts:101` | Throws `refusing write endpoint POST <path>` unless `path` is in `SAFE_POSTS` or `allowWrites` is set. POST `/v1/instances/{id}{path}`. |

The private `request` (`client.ts:108`) sends `Authorization`, `Accept: application/json`, optional
`Content-Type` and `Idempotency-Key`, reads the body as text (raw, never float-parsed), throws
`BlindPayHttpError` on non-2xx, and returns redacted response headers.

### `src/quotes.ts`

No floats touch money. Units: quote amounts are integer **cents**; USDC/USDT on Solana have 6 decimals, so
1 cent = `10_000n` atomic units (`CENT_TO_ATOMIC`, `quotes.ts:16`). Quotations (fiat minor units per 1 USD,
e.g. `495` = 4.95 BRL) are kept as **micro** values (6 extra fractional digits).

| Symbol | Line | Signature / behaviour |
|---|---|---|
| `parseJsonExact(text)` | `quotes.ts:22` | `JSON.parse` with a reviver that returns every number as its exact source text (ES2025 JSON.parse source text access). Throws if the runtime lacks `context.source`. |
| `PayoutQuote` | `quotes.ts:110` | Common fields + `senderUsdcAtomic` (stablecoin to delegate/send), `receiverFiatMinor` (ARS centavos). |
| `parsePayoutQuote(text)` | `quotes.ts:118` | For `POST /quotes` (stablecoin -> fiat). |
| `PayinQuote` | `quotes.ts:135` | Common fields + `senderFiatMinor` (ARS centavos to transfer), `receiverUsdcAtomic`. |
| `parsePayinQuote(text)` | `quotes.ts:143` | For `POST /payin-quotes` (fiat -> stablecoin). |
| `FxQuote` | `quotes.ts:152` | `commercialQuotationMicro`, `blindpayQuotationMicro`, `resultAmountMinor`, `instanceFlatFeeMinor: bigint \| null`, `instancePercentageFeeBps`, `spreadBps`. |
| `parseFxQuote(text)` | `quotes.ts:163` | For `/quotes/fx` and `/payin-quotes/fx` (indicative; allowed for read-only keys). |
| `isQuoteExpired(q, nowMs)` | `quotes.ts:177` | `nowMs >= q.expiresAtMs`. Uses the response's `expires_at`, not an assumed TTL. |

Common quote fields (`common`, `quotes.ts:92`): `id` (string), `expiresAtMs` (from `expires_at`, epoch ms),
`commercialQuotationMicro`, `blindpayQuotationMicro`, `spreadBps = |commercial - blindpay| * 10000 / commercial`
(truncated; throws if commercial is 0), and `flatFeeUsdcAtomic`, `partnerFeeUsdcAtomic`,
`billingFeeUsdcAtomic` (from `flat_fee`, `partner_fee_amount`, `billing_fee_amount` cents; missing or null = 0).
Errors: missing field, null required field, non-integer amount, non-plain decimal, more than 6 decimals, body not an object.

### `src/ramp-states.ts`

| Symbol | Line | Signature |
|---|---|---|
| `RAMP_STATES` / `RampState` | `ramp-states.ts:19` / `:33` | same 11 states as P05a |
| `RampKind` | `ramp-states.ts:34` | `'payin' \| 'payout'` |
| `BlindPaySnapshot` | `ramp-states.ts:48` | `{ webhook_event?, status?, payment_method?, updated_at? }` plus optional `tracking_transaction`, `tracking_payment`, `tracking_liquidity`, `tracking_complete`, `tracking_documents` (`{ step?, status?, transaction_hash? }`) |
| `mapBlindPaySnapshot(kind, s)` | `ramp-states.ts:65` | `(kind: RampKind, s: BlindPaySnapshot) => RampState` (pure) |
| `mapCustomerKycStatus(kycStatus)` | `ramp-states.ts:100` | `(kycStatus: string) => RampState \| null` |
| `RampRecord` | `ramp-states.ts:146` | `{ kind; state; seenEventIds: readonly string[]; lastUpdatedAtMs: number \| null }` |
| `newRampRecord(kind, state)` | `ramp-states.ts:155` | empty seen list, no timestamp |
| `ApplyOutcome` / `ApplyResult` | `ramp-states.ts:159-165` | `'applied' \| 'duplicate' \| 'stale' \| 'denied'`; `{ outcome, record, from, to }` |
| `applyBlindPayEvent(record, { eventId, snapshot })` | `ramp-states.ts:184` | pure; `eventId` is the `svix-id` |

Mapping (`mapBlindPaySnapshot`), in order:

| Condition | State |
|---|---|
| any `tracking_*.step` outside `processing`, `on_hold`, `pending_review`, `pending_refund_review`, `completed` | `REQUIRES_REVIEW` |
| `status` `completed` / `failed` / `refunded` | `COMPLETED` / `FAILED` / `REFUNDED` |
| `status` other than `processing` / `on_hold` | `REQUIRES_REVIEW` |
| any `tracking_*.step === 'pending_refund_review'` | `REFUND_PENDING` |
| payout with `tracking_transaction.step === 'completed'` (tokens pulled on-chain) | `ONCHAIN_CONFIRMED` |
| payout otherwise | `PROCESSING` |
| payin with non-empty `tracking_complete.transaction_hash` | `ONCHAIN_CONFIRMED` |
| payin with fiat leg done (`tracking_transaction.status` or `.step` `completed`) | `PROCESSING` |
| payin otherwise | `AWAITING_PAYMENT` |

The event name is only used to tell payin from payout (`kindOf`, `ramp-states.ts:167`), because BlindPay
docs disagree on which event fires for failed/refunded. The payin reading
"`tracking_transaction` = fiat leg, `tracking_complete` = on-chain delivery" is an inference (L6).

KYC (`mapCustomerKycStatus`): `approved`, `approved_rfi` -> `null` (no change); `verifying`,
`pending_review`, `compliance_request` -> `AWAITING_KYC`; `rejected` -> `FAILED`; anything else -> `REQUIRES_REVIEW`.

Edges (`EDGES`, `ramp-states.ts:117`, anything else denied or stale):

| From | Allowed to |
|---|---|
| `AWAITING_KYC` | `QUOTED`, `FAILED`, `EXPIRED`, `REQUIRES_REVIEW` |
| `QUOTED` | `AWAITING_KYC`, `AWAITING_PAYMENT`, `PROCESSING`, `ONCHAIN_CONFIRMED`, `COMPLETED`, `EXPIRED`, `FAILED`, `REFUNDED`, `REFUND_PENDING`, `REQUIRES_REVIEW` |
| `AWAITING_PAYMENT` | `PROCESSING`, `ONCHAIN_CONFIRMED`, `COMPLETED`, `EXPIRED`, `FAILED`, `REFUND_PENDING`, `REFUNDED`, `REQUIRES_REVIEW` |
| `PROCESSING` | `ONCHAIN_CONFIRMED`, `COMPLETED`, `FAILED`, `REFUND_PENDING`, `REFUNDED`, `REQUIRES_REVIEW` |
| `ONCHAIN_CONFIRMED` | `COMPLETED`, `FAILED`, `REFUND_PENDING`, `REFUNDED`, `REQUIRES_REVIEW` |
| `REFUND_PENDING` | `REFUNDED`, `FAILED`, `REQUIRES_REVIEW` |
| `REQUIRES_REVIEW` | `AWAITING_PAYMENT`, `PROCESSING`, `ONCHAIN_CONFIRMED`, `COMPLETED`, `FAILED`, `REFUND_PENDING`, `REFUNDED` (resolves on a later known status) |
| `FAILED`, `COMPLETED`, `EXPIRED`, `REFUNDED` | none, except the revival below |

Unlike P05a, `REQUIRES_REVIEW` is **not** sticky here and the initial state may be `AWAITING_KYC` (rank 0,
below `QUOTED`).

`applyBlindPayEvent` order:

1. `eventId` already seen: `duplicate`, record unchanged (same object).
2. Event name says payin but record is payout (or vice versa): `denied`.
3. `updated_at` older than `lastUpdatedAtMs`: `stale`.
4. Mapped state equal to current: `duplicate`.
5. **Revival**: `FAILED -> PROCESSING` is allowed only for a `payin` with `payment_method === 'transfers'` and
   an `updated_at` strictly newer than the last applied one (documented late ARS deposit).
6. Edge not in `EDGES`: `stale` if it points backwards by `RANK` from a non-terminal, non-failed state, else `denied`.
7. Otherwise `applied`; `lastUpdatedAtMs` becomes the event's `updated_at` when present.

For steps 2-6 the event id is appended to `seenEventIds`, so a redelivery is later a duplicate.

`EXPIRED` is never produced from a BlindPay payload; RESULTS maps it to "quote `expires_at` passed before
execution (local)". `REFUND_IN_PARTNER_BALANCE` / `REFUND_WITHDRAWING` are not used: BlindPay refunds go on-chain.

### `src/webhook.ts`

| Symbol | Line | Signature |
|---|---|---|
| `TOLERANCE_SECONDS` | `webhook.ts:15` | `300` |
| `VerifyFailure` | `webhook.ts:17` | `'missing_headers' \| 'stale_timestamp' \| 'invalid_signature' \| 'invalid_json'` |
| `VerifyResult` | `webhook.ts:19` | `{ ok: true; eventId; duplicate: boolean; payload: unknown } \| { ok: false; reason: VerifyFailure }` |
| `VerifyInput` | `webhook.ts:23` | `{ secret: string (whsec_..., never log); rawBody: string (exact bytes as received); headers: Record<string, string \| string[] \| undefined>; isProcessed?: (eventId) => boolean }` |
| `verifyBlindPayWebhook(input)` | `webhook.ts:39` | `(input: VerifyInput) => VerifyResult`, never throws |

Verification scheme (Svix): headers `svix-id`, `svix-timestamp`, `svix-signature` (read case-insensitively;
arrays use the first value); HMAC-SHA256 over `${id}.${timestamp}.${rawBody}` keyed with the base64 part of
`whsec_...`; several space-delimited `v1,<sig>` values accepted (secret rotation). Steps: missing header ->
`missing_headers`; timestamp not an integer or more than 300 s from now in either direction ->
`stale_timestamp`; `new Webhook(secret).verify(...)` throws -> `invalid_signature`; body not JSON ->
`invalid_json`. `duplicate` comes from the caller's `isProcessed(svix-id)`; this module never marks an id as
processed (the caller does it after its own handling commits). `svix-id` is stable across retries and replays.

### `src/inspect-payout-tx.ts`

Decodes the `prepare-delegate-solana` transaction (base64 VersionedTransaction) and checks it before the
user signs. Feeds the signing guard (PROJECT_PLAN §5b item 2). No signing, no custom crypto.

| Symbol | Line | Signature |
|---|---|---|
| `COMPUTE_BUDGET_PROGRAM` | `inspect-payout-tx.ts:23` | `ComputeBudget111111111111111111111111111111` |
| `InspectedInstruction` | `:27` | `{ program; kind (token instruction name, 'ComputeBudget' or 'unknown'); accounts; source?; mint?; delegate?; destination?; authority?; amount?: bigint; decimals?; dataHex? }` |
| `Inspection` | `:42` | `{ version: 'legacy' \| number; feePayer; requiredSigners; presignedBy (slots with a non-zero signature); programs; instructions }` |
| `inspectTransaction(base64Tx)` | `:86` | `(base64Tx: string) => Inspection`. Throws if the message uses address lookup tables (cannot be resolved offline). |
| `DelegationExpectation` | `:125` | `{ owner; mint; maxAmountAtomic: bigint; expectedDelegate?: Address }` |
| `DelegationCheck` | `:136` | `{ violations: string[]; delegate; amount; feePayerIsOwner; inspection }` |
| `checkDelegationTx(base64Tx, exp)` | `:144` | `async`, returns `DelegationCheck` (does not throw on violations) |

Violation codes from `checkDelegationTx`:

| Code | Meaning |
|---|---|
| `unexpected_program:<addr>` | a program other than SPL Token or ComputeBudget |
| `forbidden_instruction:<kind>` | any token instruction other than `Approve` / `ApproveChecked` |
| `expected_exactly_one_approval` | zero or several approvals |
| `unexpected_authority` | approval authority is not the owner |
| `unexpected_source_account` | source is not the owner's ATA for the mint (derived with `findAssociatedTokenPda`) |
| `unexpected_mint` | `ApproveChecked` mint differs (plain `Approve` has no mint field) |
| `amount_exceeds_quote` | amount missing or above `maxAmountAtomic` |
| `unexpected_delegate` | delegate differs from `expectedDelegate` (only enforced when pinned) |
| `unexpected_required_signer:<addr>` | a required signer that is neither the owner nor already pre-signed |

`feePayerIsOwner` is reported, not enforced (a partner fee payer is allowed if it already signed).

### `src/sandbox-gate.ts`

`sandboxWriteGate(env, instanceType)` (`sandbox-gate.ts:9`) returns `{ allowed: true }` only when
`env.BLINDPAY_ALLOW_SANDBOX_WRITES === '1'` **and** `instanceType === 'development'`; otherwise
`{ allowed: false, reason }`. Development instances "move no real money".

### `scripts/_shared.ts`

| Symbol | Line | Behaviour |
|---|---|---|
| `OUT_DIR` | `_shared.ts:6` | `<package>/out` |
| `clientOrExit(opts?)` | `_shared.ts:9` | Builds a `BlindPayClient` from `process.env`; on config error prints `[p05c] <message>` (names only) and exits 2. |
| `Recorded` | `_shared.ts:18` | `{ label; request { method, path, body? }; ok; status: number \| null; text (raw); headers? }` |
| `record(label, request, call)` | `_shared.ts:28` | Runs the call; converts `BlindPayHttpError` and other errors into a `Recorded` with `ok: false`. Never throws. |
| `writeOut(name, data)` | `_shared.ts:42` | Writes `out/<name>-<time>.json`, bigints as strings. Returns the path. |
| `instanceType(rec)` | `_shared.ts:49` | `'development' \| 'production' \| 'unknown'` from the instance GET response. |

## Tests (`npm test`, offline, 59 tests)

| File | Pins |
|---|---|
| `test/client.test.ts` | Missing variable named without values; malformed instance id rejected; key absent from `String`/JSON forms; `Authorization` redacted in any case; bearer token sent to the instance-scoped path with raw text returned; HTTP error carries status and body but not the key; write endpoints refused without `allowWrites`. |
| `test/quotes.test.ts` | `parseJsonExact` keeps exact number text; payout quote (documented example) into atomic units; fractional ARS quotation kept exact; non-integer amount and missing field rejected; payin quote maps ARS centavos and USDC atomic; FX shape; expiry uses `expires_at`. |
| `test/ramp-states.test.ts` | Exact 11-state union; mapping of documented payloads; `pending_refund_review` -> `REFUND_PENDING`; failed/refunded by status not event name; unknown status/step -> `REQUIRES_REVIEW`; KYC map; payout happy path; redelivered `svix-id` no-op; different id with same state no-op; late older event never moves back; older `updated_at` ignored; `transfers` payin revival only for newer events; no revival for payouts; terminal states stay; `REQUIRES_REVIEW` resolves on a later known status; payin event on a payout record denied. |
| `test/webhook.test.ts` | Valid signature accepted with id and payload; any of several signatures matches; the docs' illustrative signature is **rejected** (it does not verify against the docs' own secret); body modified after signing (even whitespace) rejected; other secret rejected; timestamp older than 5 min or too far in the future rejected; missing headers; duplicate flag from `isProcessed`; case-insensitive headers. |
| `test/inspect-payout-tx.test.ts` | Synthetic transactions: lists fee payer, signers, programs, decoded approval; passes a single `ApproveChecked` within the quote from the owner ATA; flags amount above quote, unpinned/other delegate, non-owner authority, extra transfer, authority change, unknown program, plain `Approve` checked against the derived ATA, no approval, non-owner fee payer whose signature is missing. |
| `test/sandbox-gate.test.ts` | Refused without the flag; refused on production/unknown even with the flag; allowed only flag=1 on development. |

## Data formats

- **FX request**: `{ from, to, request_amount (cents), currency_type: 'sender' \| 'receiver' }`. Response:
  `commercial_quotation`, `blindpay_quotation`, `result_amount`, `instance_flat_fee`, `instance_percentage_fee`.
- **Binding payout quote** (`POST /quotes`): `{ bank_account_id, network, token, request_amount, currency_type: 'sender', cover_fees: false }`.
- **Binding payin quote** (`POST /payin-quotes`): `{ blockchain_wallet_id, payment_method: 'transfers', token, request_amount, currency_type: 'receiver', cover_fees: false, payer_rules: { transfers_allowed_tax_id: <CUIT> } }`.
- **Delegation**: `POST /prepare-delegate-solana` returns `{ success, transaction }` (base64). The user signs and
  submits it, then `POST /payouts/solana` with `{ quote_id, sender_wallet_address, signed_transaction }`
  (documented flow; not automated here).
- **ARS payin model**: shared collection account, matched by payer CUIT/CUIL and exact `sender_amount`;
  waits up to 30 min then `failed`; a late matching deposit revives it to `processing`.

## Known limitations and follow-ups

- No live run: real ARS numbers, delegation tx shape and webhook delivery are `pending-live-run`.
- Development instances quote only `USDB` on `solana_devnet`; the USDB devnet mint address is not published.
- The delegation tx instructions, delegate address, fee payer, pre-signatures and revocation are undocumented;
  the inspector reports what arrives. Pin `expectedDelegate` once BlindPay confirms it in writing.
- PDA withdrawal is likely unsupported as-is (L6); PDA delivery needs a devnet payin.
- No ordering guarantee or sequence number for webhooks; `updated_at` is used as the ordering key.
- Development instances: 40 requests/min; amounts `66600` -> failed, `77700` -> refunded.
- Open questions for BlindPay: RESULTS.md "Open questions for BlindPay".

## Discrepancies found while writing this reference

- `README.md:17` and `scripts/sandbox-writes.ts:8-14` use `BLINDPAY_TOS_ID`, `BLINDPAY_CUSTOMER_ID` and
  `BLINDPAY_TEST_CVU`, but `env.sample` does not list them.
- `sandbox-writes.ts` `payin` step posts to `/payins/evm` (`sandbox-writes.ts:108`) for a Solana devnet wallet;
  the endpoint name is as written in code and is not verified by any test.
