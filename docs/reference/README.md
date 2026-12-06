# Takion POC code reference

Code-level reference for every proof of concept under `research/pocs/`. Read this before opening the code:
each page lists the files, the public API with `path:line` anchors, the scripts (and which ones touch the
network), the tests and what they pin, data formats, and known limitations.

Project overview, architecture and specs live elsewhere: [`README.md`](../../README.md),
[`CONTEXT.md`](../../CONTEXT.md), [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md), [`docs/specs/`](../specs/).
Decisions: [`docs/adr/`](../adr/). Phase-1 task log: `odd/tasks/takion-phase1-pocs.md`.

## POC index

| POC | Folder | Question it answers | Decision it feeds | Reference |
|---|---|---|---|---|
| P05a Pollar | `research/pocs/p05a-pollar/` | Can Pollar serve Takion with **our own Solana signer**? Is there ARS on Solana? Custody drift? Real quotes? | ADR-003 "P05a check", acceptance items 1, 3, 4, 5 (spec S5) | [p05a-pollar.md](p05a-pollar.md) |
| P05c BlindPay | `research/pocs/p05c-blindpay/` | ARS quotes, delivery to / withdrawal from a plain Solana address, PDA, webhook authenticity and state mapping | ADR-003 acceptance items 1, 3, 4, 5 (spec S4) | [p05c-blindpay.md](p05c-blindpay.md) |
| P16 R2 Lite | `research/pocs/p16-r2-lite/` (`core/`, `recover/`, `app/`) | Local Solana wallet with independent recovery: 12 words, biometric-bound device vault, encrypted backup file, offline recovery tool | ADR-004 (spec S3), design `docs/design/recovery-r2-lite.md` | [p16-r2-lite.md](p16-r2-lite.md) |

Not built: P05b Manteca (no package), P02/P09 Para (spec S6, blocked until a Para API key exists).

## How POCs are organised

- **Isolated packages.** Each POC (and each P16 sub-package) has its own `package.json`, lockfile,
  `tsconfig.json` and `node_modules`. Nothing outside `research/pocs/` imports them. P16 `app` links P16 `core`
  through `"@takion/p16-core": "file:../core"`, and `recover` imports `../../core/src/backup` directly.
- **`README.md` + `RESULTS.md` per POC.** README = layout and how to run. RESULTS = findings, each tagged with
  an evidence level from `docs/research/README.md`: L1 source with file:line, L2 executed tests, L3 official
  docs, L4 vendor claim, L5 external report, L6 inference. Status words: `answered-by-source`,
  `answered-by-docs`, `pending-live-run`, `passed-automated`, `pending-device`, `pending-manual`.
- **TypeScript, ESM, strict.** Node >= 24 (P05a/P05c declare `engines`). Tests use **vitest**, offline.
- **Raw partner answers go to `out/`** (git-ignored) in P05a and P05c. Review before pasting anywhere.
- **Agents never run live probes.** The user runs them (in Claude Code with the `!` prefix) and pastes the
  console output, not `.env` and not `out/`.

## Common conventions

### Environment variables (names only)

Values live only in the repo-root `.env` (git-ignored; agents must not read it). Scripts load it with
`node --env-file-if-exists=../../../.env` and read variables **by name**. Each POC ships an `env.sample` with
names and comments only.

| POC | Names |
|---|---|
| P05a | `POLLAR_API_KEY`, `POLLAR_EXTERNAL_USER_ID`, `POLLAR_BASE_URL`, `POLLAR_ALLOW_SANDBOX_WRITES`, `POLLAR_ALLOW_LIVE` |
| P05c | `BLINDPAY_API_KEY`, `BLINDPAY_INSTANCE_ID`, `BLINDPAY_BANK_ACCOUNT_ID`, `BLINDPAY_BLOCKCHAIN_WALLET_ID`, `BLINDPAY_PAYER_CUIT`, `BLINDPAY_SOLANA_OWNER_ADDRESS`, `BLINDPAY_QUOTE_ID`, `BLINDPAY_SOLANA_TOKEN_MINT`, `BLINDPAY_ALLOW_SANDBOX_WRITES`; sandbox steps also use `BLINDPAY_TOS_ID`, `BLINDPAY_CUSTOMER_ID`, `BLINDPAY_TEST_CVU` |
| P16 | `EXPO_PUBLIC_DEVNET_RPC` (optional, public RPC URL; no secrets), `RUNS` (bench) |

### Safety guards

| Guard | Where |
|---|---|
| Missing or invalid env exits with code **2** before any network call; messages name variables, never values | P05a `src/env.ts:51` (`loadOrExit`), P05c `scripts/_shared.ts:9` (`clientOrExit`) |
| Secret never printed or stored: P05a errors never include the key and saved requests omit it; P05c keeps the key in a private field with redacting `toJSON`/`toString`, and redacts `Authorization` in stored headers | P05a `src/env.ts`, `src/server-api.ts:55`; P05c `src/client.ts:25`, `:53` |
| Quote-only client: P05c refuses every POST outside quote/FX/prepare endpoints unless `allowWrites` | P05c `src/client.ts:17`, `:101` |
| Write gates: Pollar quotes need `POLLAR_ALLOW_SANDBOX_WRITES=1` (a quote creates the user) and `POLLAR_ALLOW_LIVE=1` on a non-testnet key; BlindPay writes need `BLINDPAY_ALLOW_SANDBOX_WRITES=1` **and** a `development` instance; the BlindPay delegation probe runs on development only (exit 3 otherwise) | P05a `src/env.ts:37`; P05c `src/sandbox-gate.ts:9`, `scripts/probe-delegation-tx.ts:31` |
| No redirects with the key (`redirect: 'error'`) and a 35 s timeout | P05a `src/server-api.ts:36` |
| Money as integers only: decimal strings or exact JSON number text into `bigint` atomic units; extra precision is an error, never rounded | P05a `src/quote.ts:56`; P05c `src/quotes.ts:22` |
| Deny-by-default ramp state machines; unknown values go to `REQUIRES_REVIEW` | P05a `src/ramp-states.ts:79`; P05c `src/ramp-states.ts:117` |
| Never sign or broadcast partner transactions in probes; inspect before signing | P05a `src/external-signer.ts` (signs but never broadcasts; devnet only); P05c `src/inspect-payout-tx.ts` (decode only) |
| No custom cryptography: audited libraries only (`@noble/*`, `@scure/*`, `micro-key-producer`, `svix`) | P16 `core/src/*`, P05c `src/webhook.ts` |
| Untrusted backup files validated before any KDF work; KDF parameter allowlist | P16 `core/src/backup.ts:134` |
| Devnet only for P16 and for the P05a test signer | P16 `core/src/solana.ts:26`; P05a `src/external-signer.ts:74` |

### Shared internal ramp states

P05a and P05c map partner states to the same 11-state union from PROJECT_PLAN §5 item 5:
`QUOTED`, `AWAITING_KYC`, `AWAITING_PAYMENT`, `PROCESSING`, `ONCHAIN_CONFIRMED`, `COMPLETED`, `EXPIRED`,
`FAILED`, `REQUIRES_REVIEW`, `REFUND_PENDING`, `REFUNDED`. Tracker outcomes are `applied`, `duplicate`,
`stale`, `denied`. The two transition tables differ (see each page): in P05a `REQUIRES_REVIEW` is final and
`ONCHAIN_CONFIRMED` only comes from our own chain read; in P05c `REQUIRES_REVIEW` can resolve, deduplication
is by `svix-id`, and a failed ARS `transfers` payin may revive to `PROCESSING`.

## Running tests and typecheck

Run inside each package after `npm install` (offline; no credentials needed):

| Package | Tests | Typecheck | Other offline commands |
|---|---|---|---|
| `research/pocs/p05a-pollar` | `npm test` | `npx tsc --noEmit` (or `npm run typecheck`) | — |
| `research/pocs/p05c-blindpay` | `npm test` | `npx tsc --noEmit` | `npm run inspect:tx -- <tx>` |
| `research/pocs/p16-r2-lite/core` | `npm test` | `npx tsc --noEmit` | `npm run bench` |
| `research/pocs/p16-r2-lite/recover` | `npm test` (builds `dist/` first) | `npx tsc --noEmit` | `npm run build` |
| `research/pocs/p16-r2-lite/app` | none | `npx tsc --noEmit` | `npx expo-doctor` (contacts the npm registry) |

Install P16 `core` before `app` and `recover`.

Observed on 2026-12-05 (existing `node_modules`, no install): P05a 58/58 tests (4 files), P05c 59/59 (6 files),
P16 core 69/69 (5 files), P16 recover 6/6 (2 files, run against the existing `dist/` without rebuilding);
`tsc --noEmit` clean in all five packages. These match the counts in each RESULTS.md and the ODD log.

## Network-touching commands (user-run only)

| Command | Hits | Gate |
|---|---|---|
| P05a `npm run probe:capabilities` | Pollar Server API (GET) | env present |
| P05a `npm run probe:quotes` | Pollar Server API (quotes create the user record) | `POLLAR_ALLOW_SANDBOX_WRITES=1` (+ `POLLAR_ALLOW_LIVE=1` off testnet) |
| P05c `npm run probe:capabilities` | BlindPay (GET) | env present |
| P05c `npm run probe:quotes` | BlindPay (GET + FX/quote POSTs) | env present |
| P05c `npm run probe:delegation-tx` | BlindPay (prepare only, never signs) | development instance |
| P05c `npm run sandbox:writes -- <step>` | BlindPay writes | `BLINDPAY_ALLOW_SANDBOX_WRITES=1` + development instance |
| P16 app (Home/Send) | Solana devnet RPC | on-device user action; sends need a confirmed recovery method |
