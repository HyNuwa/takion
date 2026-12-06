# P05a: Pollar code reference

Package: `research/pocs/p05a-pollar/` (`p05a-pollar`, private, ESM, Node >= 24).
Findings: [`RESULTS.md`](../../research/pocs/p05a-pollar/RESULTS.md). Index: [README](README.md).

## Purpose

P05a answers the "P05a check" table of [ADR-003](../adr/ADR-003-fiat-ramp-partner.md) (user decision
2026-11-28: Pollar first, behind the ramp adapter) and spec **S5** of `odd/tasks/takion-phase1-pocs.md`
(task T4, also S2 secrets and S7 evidence levels). It answers four questions:

| Question (ADR-003 risk) | Where it is answered |
|---|---|
| Is there an ARS ramp that settles on Solana? | `scripts/probe-capabilities.ts` (`ARS on SOLANA: YES\|NO`), `scripts/probe-quotes.ts` (explicit ARS attempt). Source-level answer in RESULTS: **no** (AR provider is Anclap SEP-24 on Stellar). |
| Do Pollar features need a Pollar wallet, or can our own signer sign? | `src/external-signer.ts` plus `test/external-signer.test.ts`, which drives the real `@pollar/core` 0.12.0 `PollarClient.signRampLeg`. Answer: our signer works (`EXTERNAL` mode). |
| Custody drift (a Pollar-held or co-signed wallet appears) | `src/quote.ts` (`forbiddenWalletModes`), `src/ramp-states.ts` (`COSIGN_APPROVAL` goes to `REQUIRES_REVIEW`). |
| Fees, limits, quote validity | `src/quote.ts` (integer atomic units, provider fees, `expiresAt`); live numbers pending. |

It also covers ADR-003 "POC acceptance" items 1 (quotes), 3 (plain Solana address, shape only),
4 (PDA, inference only) and 5 (order states to internal states).

Status: offline layer done (58 tests, tsc clean per the ODD log L4). Live probes are run by the user, never by agents.

## Directory tree

```text
p05a-pollar/
├── .gitignore                 ignores node_modules/ and out/
├── env.sample                 env var names only (copy names into repo-root .env)
├── package.json               scripts, pinned deps
├── tsconfig.json              strict, NodeNext, noEmit, allowImportingTsExtensions, erasableSyntaxOnly
├── README.md                  layout, offline checks, live probe instructions
├── RESULTS.md                 findings per ADR-003 risk and acceptance item, questions for Pollar
├── src/
│   ├── env.ts                 loads probe settings by name; refuses pub_ keys; write/live gates
│   ├── server-api.ts          minimal fetch client for the Pollar Server API v3; saves raw answers to out/
│   ├── quote.ts               quote answer -> integer atomic units, fees, validity, wallet-mode custody flags
│   ├── ramp-states.ts         Pollar order snapshot -> Takion internal ramp state; deny-by-default tracker
│   └── external-signer.ts     local @solana/kit keypair as Pollar ramp signing handler and WalletAdapter
├── scripts/
│   ├── probe-capabilities.ts  READ-ONLY: GET /ramps/routes both directions, prints ARS-on-Solana verdict
│   └── probe-quotes.ts        QUOTE-ONLY but creates the Pollar user record; gated
└── test/
    ├── env.test.ts            env loading, gates, key never in errors, scripts exit 2 without env
    ├── quote.test.ts          toAtomic and parseQuotesResponse
    ├── ramp-states.test.ts    mapping table and tracker outcomes
    ├── external-signer.test.ts real PollarClient.signRampLeg with a local signer; guard refusals
    └── fixtures/quotes-onramp-brl-solana.json   quotes answer fixture following the SDK OpenAPI types
```

`out/` (created at runtime by the probes) holds raw API answers and is git-ignored.

## Dependencies

| Package | Version | Why |
|---|---|---|
| `@pollar/core` | 0.12.0 (npm `latest`) | Types (`RampSignatureAction`, `RampSigningHandler`, `WalletAdapter`) and the real `PollarClient` used in the signer test. Not used for the probes (it is a client-session SDK with DPoP). |
| `@solana/kit` | 8.6.0 | Transaction decode/encode, partial signing, `signBytes`. |
| `typescript` (dev) | 5.9.3 | `npm run typecheck`. |
| `vitest` (dev) | 5.1.2 | Test runner. |
| `@types/node` (dev) | 24.10.1 | Node types. |

Scripts run TypeScript directly with `node --experimental-strip-types` (no `tsx`), so source files import
each other with `.ts` extensions.

## Configuration

Env var names (from `env.sample` and `src/env.ts`). Values live only in the repo-root `.env`, which scripts
load with `node --env-file-if-exists=../../../.env`.

| Name | Required by | Meaning |
|---|---|---|
| `POLLAR_API_KEY` | both probes | Server API **secret** key (`sec_testnet_...` or `sec_mainnet_...`). A `pub_...` key is refused locally. The substring `_testnet_` / `_mainnet_` sets `network`. |
| `POLLAR_EXTERNAL_USER_ID` | both probes | Backend id of the probe user, 1-128 chars of `A-Za-z0-9_.:@-`. Sent as `x-pollar-external-user-id`. |
| `POLLAR_BASE_URL` | optional | Default `https://server.api.pollar.xyz/v3`; trailing slashes are stripped. |
| `POLLAR_ALLOW_SANDBOX_WRITES` | `probe:quotes` | Must be exactly `1`. A quote creates the Pollar external user record. |
| `POLLAR_ALLOW_LIVE` | `probe:quotes` on a non-testnet key | Must be exactly `1` when the key is not a testnet key. |

## Scripts

| Command | Network | Gate | What it does |
|---|---|---|---|
| `npm test` | none | — | `vitest run` (offline). |
| `npm run typecheck` | none | — | `tsc --noEmit`. |
| `npm run probe:capabilities` | Pollar Server API, GET only | `POLLAR_API_KEY`, `POLLAR_EXTERNAL_USER_ID` | `GET /ramps/routes?direction=ONRAMP` and `OFFRAMP`. Prints every route, counts routes settling on `SOLANA` and ARS/AR routes, and prints `ARS on SOLANA: YES\|NO`. Exit 1 if any direction is not HTTP 200 with `content.routes`. Pollar docs do not say whether a routes read creates the user record. |
| `npm run probe:quotes` | Pollar Server API, GET + POST quotes | `POLLAR_ALLOW_SANDBOX_WRITES=1`, plus `POLLAR_ALLOW_LIVE=1` for a non-testnet key | Reads routes both directions, then `POST /ramps/quotes` for USD 10 and 100 (as USDC) for every route whose asset chain is `SOLANA`, plus an explicit ARS <-> USDC on SOLANA attempt for every ARS rail seen (or `HOSTED` and `BANK_TRANSFER` if none). Amount denomination is `out` for ONRAMP and `in` for OFFRAMP. Prints parsed quotes (atomic in/out, legs, chains, TTL, wallet modes, forbidden modes, fees) and rejected routes. Stops on HTTP 429. Never creates orders or wallets. |

Both probes exit with code **2** before any network call when env is missing or invalid
(`loadOrExit`, `src/env.ts:51`). Raw request/answer pairs are written to `out/<ISO-time>-<name>.json`; the
saved request never contains the key.

USDC mint used for the ARS attempt (`scripts/probe-quotes.ts:14`): mainnet
`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` when `network === 'mainnet'`, otherwise devnet
`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`.

## Module API

### `src/env.ts`

Reads probe settings by name; never puts a value in an error message.

| Symbol | Line | Signature / shape |
|---|---|---|
| `ProbeKind` | `env.ts:9` | `'read' \| 'creates-user'` |
| `ProbeEnv` | `env.ts:11` | `{ apiKey: string; externalUserId: string; baseUrl: string; network: 'testnet' \| 'mainnet' \| 'unknown' }` |
| `ProbeEnvError` | `env.ts:18` | `class extends Error` |
| `loadProbeEnv(env, kind)` | `env.ts:23` | `(env: Record<string, string \| undefined>, kind: ProbeKind) => ProbeEnv` |
| `loadOrExit(kind)` | `env.ts:51` | `(kind: ProbeKind) => ProbeEnv` |

`loadProbeEnv` checks, in order, and throws `ProbeEnvError`:

1. `POLLAR_API_KEY` and `POLLAR_EXTERNAL_USER_ID` present after trim; the message names every missing variable.
2. Key does not start with `pub_`.
3. External user id matches `/^[A-Za-z0-9_.:@-]{1,128}$/`.
4. For `kind === 'creates-user'`: `POLLAR_ALLOW_SANDBOX_WRITES === '1'`, and if `network !== 'testnet'`,
   `POLLAR_ALLOW_LIVE === '1'`.

Returns the trimmed values; `baseUrl` defaults to `https://server.api.pollar.xyz/v3` with trailing `/` removed.
No side effects. `loadOrExit` calls it with `process.env`, and on error writes `[p05a] <message>` to stderr
and calls `process.exit(2)`.

### `src/server-api.ts`

Minimal Server API v3 client (plain `fetch`, no SDK).

| Symbol | Line | Signature |
|---|---|---|
| `ApiAnswer` | `server-api.ts:10` | `{ status: number; body: unknown; rateLimit: Record<string, string> }` |
| `callPollar(env, method, path, options?)` | `server-api.ts:18` | `(env: ProbeEnv, method: 'GET' \| 'POST', path: string, options?: { query?: Record<string,string>; body?: unknown }) => Promise<ApiAnswer>` |
| `saveRaw(name, request, answer)` | `server-api.ts:55` | `(name: string, request: unknown, answer: ApiAnswer) => string` (file path) |

`callPollar` behaviour:

- URL = `env.baseUrl + path` plus query params.
- Headers: `x-pollar-api-key` (secret), `x-pollar-external-user-id`, `accept: application/json`, and
  `content-type: application/json` only when a body is given.
- `redirect: 'error'` (the key is never forwarded by a redirect) and a 35 s timeout (`AbortSignal.timeout(35_000)`).
- Never throws on HTTP errors: returns `status` and the body parsed as JSON, or the raw text if it is not JSON.
- Copies `ratelimit-limit`, `ratelimit-remaining`, `ratelimit-reset`, `ratelimit-policy`, `retry-after` into `rateLimit`.
- Network errors and timeouts propagate as thrown errors.

`saveRaw` side effect: creates `out/` and writes `{ request, status, body, rateLimit }` as pretty JSON to
`out/<ISO time with : and . replaced by ->-<name>.json`. Callers pass a request object without the key.

### `src/quote.ts`

Parses a Pollar `SDK_RAMPS_QUOTES` answer into integer atomic units. Never rounds: extra precision is an error.

| Symbol | Line | Signature / shape |
|---|---|---|
| `AtomicAmount` | `quote.ts:25` | `{ unit: string; chain: string \| null; decimals: number; atomic: bigint }` |
| `ParsedQuote` | `quote.ts:32` | `{ quoteId; expiresAt: number (epoch ms); etaSeconds: number \| null; amountIn: AtomicAmount; amountOut: AtomicAmount; providerFees: Array<{ legIndex; currency; atomic: bigint; beneficiary }>; legKinds: string[]; chains: string[]; walletModes: string[]; forbiddenWalletModes: string[] }` |
| `RejectedRoute` | `quote.ts:45` | `{ fiat: string \| null; country: string \| null; rail: string \| null; chains: string[]; code: string; resolutionAction: string }` |
| `toAtomic(value, decimals)` | `quote.ts:56` | `(value: string, decimals: number) => bigint` |
| `parseQuotesResponse(body)` | `quote.ts:98` | `(body: unknown) => { quotes: ParsedQuote[]; rejected: RejectedRoute[] }` |

Internal tables:

- `DECIMALS` (`quote.ts:10`): `USDC` 6, `USDT` 6, `ARS` 2, `BRL` 2, `BOB` 2, `MXN` 2, `COP` 2, `PEN` 2, `USD` 2.
  An unknown unit throws `Unknown decimals for unit X` (`decimalsOf`, `quote.ts:70`).
- `FORBIDDEN_MODES` (`quote.ts:23`): `INTERNAL`, `APP_CUSTODY`, `COSIGNED`, `SELF_CUSTODY`. Only `EXTERNAL` is acceptable for Takion.

`toAtomic` accepts only `/^(0|[1-9]\d*)(\.\d+)?$/` (no sign, exponent, comma, leading dot or space) and throws
`Invalid amount ...` otherwise, or when the fraction has more digits than `decimals`.

`parseQuotesResponse` throws unless `body.code === 'SDK_RAMPS_QUOTES'`, `success === true` and `content` exists.
Per quote: `amountIn` uses the first leg's `from` side, `amountOut` the last leg's `to` side (fiat side unit =
currency, asset side unit = code plus chain); throws if a quote has no legs or `expiresAt` is not a date;
`walletModes` is the sorted unique list of `leg.wallet.mode`; `forbiddenWalletModes` is its intersection
with `FORBIDDEN_MODES`; `chains` lists asset chains in leg order without duplicates. Rejected routes keep the
first fiat side found and `failure.code` / `failure.resolutionAction`.

### `src/ramp-states.ts`

Maps a Pollar v3 order snapshot to the Takion internal ramp state and tracks one order.

| Symbol | Line | Signature / shape |
|---|---|---|
| `RAMP_STATES` | `ramp-states.ts:16` | 11 states: `QUOTED`, `AWAITING_KYC`, `AWAITING_PAYMENT`, `PROCESSING`, `ONCHAIN_CONFIRMED`, `COMPLETED`, `EXPIRED`, `FAILED`, `REQUIRES_REVIEW`, `REFUND_PENDING`, `REFUNDED` |
| `RampState` | `ramp-states.ts:29` | union of `RAMP_STATES` |
| `PollarOrderSnapshot` | `ramp-states.ts:32` | `{ state: string; updatedAt: string; pendingAction: { kind: string } \| null; failure: { code: string; resolutionAction?: string } \| null; nextPollAfter: string \| null; legs: unknown[] }` |
| `Outcome` | `ramp-states.ts:41` | `'applied' \| 'duplicate' \| 'stale' \| 'denied'` |
| `RampTracker` | `ramp-states.ts:43` | `{ state: RampState; updatedAt: string; outcome: Outcome }` |
| `mapPollarOrder(order)` | `ramp-states.ts:53` | `(order: PollarOrderSnapshot) => RampState` |
| `canTransition(from, to)` | `ramp-states.ts:93` | `(from: RampState, to: RampState) => boolean` |
| `startFromQuote(quotedAt)` | `ramp-states.ts:97` | `(quotedAt: string) => RampTracker` (state `QUOTED`, outcome `applied`) |
| `applyPollarSnapshot(current, order)` | `ramp-states.ts:105` | `(current: RampTracker, order: PollarOrderSnapshot) => RampTracker` |
| `applyChainConfirmation(current)` | `ramp-states.ts:118` | `(current: RampTracker) => RampTracker` |

Mapping rules of `mapPollarOrder`, applied in order:

| Condition | Internal state |
|---|---|
| `pendingAction.kind === 'COSIGN_APPROVAL'` (Pollar co-signed wallet: forbidden custody) | `REQUIRES_REVIEW` |
| `pendingAction.kind` not in `KYC`, `FIAT_PAYMENT`, `SIGNATURE`, `NONE` | `REQUIRES_REVIEW` |
| Active state (`created`, `awaiting_payment`, `processing`, `settling_onchain`) and `nextPollAfter === null` (held) | `REQUIRES_REVIEW` |
| `created` / `awaiting_payment` with `KYC` action | `AWAITING_KYC` |
| `created` / `awaiting_payment` otherwise | `AWAITING_PAYMENT` |
| `processing` / `settling_onchain` | `PROCESSING` |
| `completed` | `COMPLETED` |
| `failed` with `failure.code === 'PROVIDER_ORDER_EXPIRED'` | `EXPIRED` |
| `failed` otherwise | `FAILED` |
| `refunded` | `REFUNDED` |
| any other `state` | `REQUIRES_REVIEW` |

`ONCHAIN_CONFIRMED` is never produced from a Pollar snapshot (Pollar treats its own broadcast hash as
non-final); only `applyChainConfirmation` sets it, after our own RPC read. `REFUND_PENDING` has no Pollar
equivalent and is never produced by the mapper.

Transition table `TRANSITIONS` (`ramp-states.ts:79`, deny by default):

| From | Allowed to |
|---|---|
| `QUOTED` | `AWAITING_KYC`, `AWAITING_PAYMENT`, `PROCESSING`, `COMPLETED`, `EXPIRED`, `FAILED`, `REQUIRES_REVIEW` |
| `AWAITING_KYC` | `AWAITING_PAYMENT`, `PROCESSING`, `COMPLETED`, `EXPIRED`, `FAILED`, `REQUIRES_REVIEW` |
| `AWAITING_PAYMENT` | `AWAITING_KYC`, `PROCESSING`, `COMPLETED`, `EXPIRED`, `FAILED`, `REQUIRES_REVIEW` |
| `PROCESSING` | `ONCHAIN_CONFIRMED`, `COMPLETED`, `FAILED`, `REQUIRES_REVIEW`, `REFUND_PENDING`, `REFUNDED` |
| `ONCHAIN_CONFIRMED` | `COMPLETED`, `FAILED`, `REQUIRES_REVIEW`, `REFUND_PENDING`, `REFUNDED` |
| `FAILED` | `REFUND_PENDING`, `REFUNDED`, `REQUIRES_REVIEW` |
| `REFUND_PENDING` | `REFUNDED`, `REQUIRES_REVIEW` |
| `REQUIRES_REVIEW`, `COMPLETED`, `EXPIRED`, `REFUNDED` | none (manual resolution / terminal) |

`applyPollarSnapshot` (pure, returns a new object):

1. `updatedAt` not parseable: same state, outcome `denied`.
2. `updatedAt` older than the tracker's: outcome `stale` (never moves backwards).
3. Mapped state equal to current: outcome `duplicate` (no-op).
4. Edge not in `TRANSITIONS`: outcome `denied`.
5. Otherwise: new state and `updatedAt`, outcome `applied`.

`applyChainConfirmation` moves to `ONCHAIN_CONFIRMED` (keeping `updatedAt`) if the edge is legal, else `denied`.

### `src/external-signer.ts`

Plugs a local `@solana/kit` `KeyPairSigner` (R2 Lite stand-in, **devnet only**) into Pollar's two signing
hooks. Pollar builds the transaction; we sign. No key leaves the module.

| Symbol | Line | Signature |
|---|---|---|
| `signSolanaV0JsonAction(action, signer)` | `external-signer.ts:36` | `(action: RampSignatureAction, signer: KeyPairSigner) => Promise<string>` (signed tx, base64 wire) |
| `createRampSigningHandler(signer)` | `external-signer.ts:56` | `(signer: KeyPairSigner) => RampSigningHandler`, for `client.registerRampSigningHandler('SOLANA', 'solana-v0-json', handler)` |
| `localSolanaWalletAdapter(signer)` | `external-signer.ts:61` | `(signer: KeyPairSigner) => WalletAdapter` |
| `signAsRequiredSigner(tx, signer)` (internal) | `external-signer.ts:29` | Throws unless `signer.address` is a key of `tx.signatures`; then `partiallySignTransaction` (fee-payer slot stays for Pollar's sponsor). |

`signSolanaV0JsonAction` throws when:

- `action.kind !== 'SIGNATURE'` or `action.chain !== 'SOLANA'`;
- `action.payload.encoding !== 'solana-v0-json'`;
- `action.expiresAt` is not in the future;
- `action.payload.value` is not JSON;
- `payload.from !== signer.address` ("not built for this wallet");
- `payload.unsignedTransaction` is not a string;
- our key is not a required signer.

It never broadcasts. A comment at `external-signer.ts:51` marks where the production Takion signing guard
(PROJECT_PLAN §5b item 2) must inspect the decoded transaction before signing.

`localSolanaWalletAdapter` returns a `WalletAdapter` with `type: 'takion-local'`, `custody: 'external'`,
`chain: 'SOLANA'`, always available; `connect`/`getPublicKey` return the signer address;
`signMessage` signs raw bytes (used only by Pollar's SIWS login fallback); `signSolanaTransaction(bytes, chain)`
throws unless `chain === 'solana:devnet'`, then decodes, partially signs and re-encodes.

## Tests (`npm test`, offline)

| File | Pins |
|---|---|
| `test/env.test.ts` | Missing variables are all named; read probe returns settings; a `pub_` key is refused; a bad external id is refused; `creates-user` needs `POLLAR_ALLOW_SANDBOX_WRITES=1`; a non-testnet key also needs `POLLAR_ALLOW_LIVE=1`; the key value never appears in any error. Spawns both probe scripts with an empty env and expects exit code 2 and the "Missing environment variables" message (no network). |
| `test/quote.test.ts` | `toAtomic` conversions; rejects `''`, `-1`, `1e3`, `1.2345678`, `1,5`, ` 1`, `NaN`, `.5` instead of rounding. `parseQuotesResponse` on the fixture: atomic amounts and units, quote id, validity, provider fees, leg kinds and chains, no custody flag for `EXTERNAL` legs, flags a forbidden mode, keeps rejected routes with failure code, refuses unknown currency decimals, refuses a non-quotes body. |
| `test/ramp-states.test.ts` | Mapping table; unknown state and unknown pending action go to `REQUIRES_REVIEW`; `COSIGN_APPROVAL` goes to `REQUIRES_REVIEW`; `PROVIDER_ORDER_EXPIRED` goes to `EXPIRED`; held active order goes to `REQUIRES_REVIEW`. Tracker: starts at `QUOTED`, exactly eleven states, legal forward move, duplicate no-op, older event is `stale`, unlisted edge `denied` even when newer, newer `PROCESSING` after our `ONCHAIN_CONFIRMED` is denied, `REQUIRES_REVIEW` is sticky, non-timestamp `updatedAt` denied. |
| `test/external-signer.test.ts` | Drives the real `@pollar/core` 0.12.0 `PollarClient.signRampLeg` against a mocked `fetch`: Pollar passes a transaction (never a key) to our handler and submits only the signed transaction; the fee-payer slot stays empty. Guards: other wallet, not a required signer, other chain, other encoding, expired action. Wallet adapter signs devnet bytes and refuses mainnet. |

Fixture: `test/fixtures/quotes-onramp-brl-solana.json` (BRL on-ramp to Solana, shaped after the SDK OpenAPI types).

## Data formats

- **Quote answer** (`SDK_RAMPS_QUOTES`): `content.quotes[]` with `quoteId`, `expiresAt` (ISO), `etaSeconds`,
  `amountIn`/`amountOut` (decimal strings), `legs[]` (`index`, `kind`, `from`/`to` sides, `providerFees[]`,
  `wallet.mode`), and `content.rejected[]` with `legs` and `failure { code, resolutionAction }`.
  A side is `{ kind: 'fiat', currency, rail, country }` or `{ kind: 'asset', code, chain }`.
- **SIGNATURE action** (`solana-v0-json`): `payload.value` is JSON `{ from, unsignedTransaction }`, the
  transaction being a base64 v0 wire transaction. The handler returns the signed transaction base64.
- **Order snapshot**: see `PollarOrderSnapshot`; `state` values `created`, `awaiting_payment`, `processing`,
  `settling_onchain`, `completed`, `failed`, `refunded`; `pendingAction.kind` values `FIAT_PAYMENT`,
  `SIGNATURE`, `COSIGN_APPROVAL`, `KYC`, `NONE`.
- **Webhooks**: none implemented. Pollar docs describe a `ramp.order.updated` webhook (read the order for the
  truth); the SDK schema has none and llms-full calls them "upcoming". Signature scheme unknown.

## Known limitations and follow-ups

- No live run yet: route lists, real quotes, KYC and fees are `pending-live-run` (RESULTS.md).
- `probe:quotes` is not write-free: a Pollar quote creates the external user record (hence the gate).
- ARS on Solana is not offered (Anclap SEP-24 on Stellar); Pollar docs say no provider settles natively on
  Solana and no bridge route is live. Do not plan an ARS flow on Pollar.
- The external signer is devnet-only and has no Takion signing guard yet (marked in code).
- A smart-account PDA cannot answer a `SIGNATURE` action (inference, RESULTS item 4).
- Payments, swaps and Earn were found only in the client SDK (session with DPoP), not in the Server API.
- Open questions for Pollar are listed in RESULTS.md ("Questions to send Pollar in writing").
