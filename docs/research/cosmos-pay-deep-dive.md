# Cosmos Pay (cosmospay.lat) — source-level deep dive

Research cut-off: 2026-11-27. Scope: Cosmos Pay, Salta/Argentina (`cosmospay.lat`, GitHub org `CosmosPay`). Not Cosmos Network (ATOM), not BitCanna's plugin, not `cosmos-pay.vercel.app`.
Purpose: give a planning agent a verified map of how Cosmos Pay is built, so a new LATAM stablecoin payments/savings product on **Solana** can reuse what works and avoid what does not.

**Evidence labels** used on every claim: **[C]** Confirmed from a primary source (code or official page) · **[CC]** Company claim (published by Cosmos Pay, not independently verified) · **[I]** Inference (my reading of the evidence) · **[U]** Unverified.
**Code citations** use `repo@sha:path:line`. Short SHAs (all cloned 2026-11-27, depth 50):

| Short | Repo | Commit read |
|---|---|---|
| CS | CosmosPay-Community-Server | `3571b3a` (3571b3a46166f3bef42e03ae39157f67621a9e63) |
| DP | CosmosPay-Developer-Platform | `dc959ca` (dc959ca90777c4b60a91f8bb927909b0d62102b0) |
| W | CosmosPay-Wallet | `7eabf8d` (7eabf8d8ebe32f3e5a4fd35639df43ac4c7412c7) |
| SDK | CosmosJS_SDK | `6adb026` (6adb02636eddd0458156a011a75961ac6021337c) |
| MCP | CosmosPay-MCP | `6640311` (66403112a6cc335d2f1479ca42680b9cc0368bca) |
| SK | CosmosPay-Skill | `6e806c2` (6e806c2d19ef23900df477eb96811949f6e4fe54) |
| SN | Stellar-Snap | `fac3c02` (fac3c02ae382b3903e4be8558bf3c008ae913893) |
| SUM | cosmos-pay-summary | `9ec99a0` (9ec99a0eb367d5089a8c21dc277335c23e6e3cc0) |
| BR | cosmos-app-bridge | `b5a6772` |
| RT | cosmos-app-runtime | `bc8ceeb` |
| ARC | cosmos-pay-arc | `06cb320` |
| GH | .github | `b0e715f` |

---

## TL;DR

1. **[C] It is a Stellar-first, polyrepo TypeScript system**: NestJS 12 + Prisma 7/PostgreSQL API behind Apache APISIX, an Astro 7 + React 19 multi-domain web app (site, gateway/checkout, dashboard), and an Astro + React + **Tauri 2** wallet (web, MV3 extension, desktop, Android, iOS code). Solana, Monad and Arc were bolted onto a Stellar core via `Record<Chain, …>` tables. No Redis/queues: Postgres does locks, rate limits, webhooks outbox.
2. **[C] Solana is implemented without `@solana/web3.js` or `@solana/kit`**: hand-rolled JSON-RPC client, legacy-transaction builder, SPL/Token-2022, ATA-idempotent, Solana Pay `reference` key per intent, polling `getSignaturesForAddress` every 15 s at `confirmed` commitment. Payer pays all fees and ATA rent; there is **no fee payer / gasless relay on Solana**.
3. **[C] "Invisible Web3" is mostly a wallet + copy discipline, not a checkout feature.** The hosted checkout still shows network, address, memo and QR; the wallet hides seeds behind passkeys (WebAuthn PRF), OS-biometric sealing (custom Tauri plugin in Kotlin/Swift), encrypted cloud backup, SEP-30 two-server recovery and a QR "easy recovery". A product-owner rule bans naming any provider in UI/API text.
4. **[C] Fiat is three partners, not one**: BlindPay (KYC, on/off-ramp, CBU/CVU/alias via `transfers_bitso`), **El Dorado** P2P marketplace (ARS, PIX, Nequi, Yape…; widget + "direct" API flow) and **Koywe** (ARS bank transfer to a per-seller CVU). Input reports only knew BlindPay. ToS names only BlindPay.
5. **[C] Pollar custodial social login was removed** (server migration `20260927120000_remove_pollar`; README "Pollar was removed"). Current social sign-in (Authentik/Google/GitHub/email code) only unlocks a client-encrypted backup; keys stay on device. The input report's "hybrid custody via Pollar" is outdated.
6. **[C] The published payment fee (1.5% + 18¢ Starter) is not collected in code for native payment links**: the plan commission is applied only to swaps, cross-chain deposit routes, liquidity and USDT0; the platform's own CLAUDE.md says "nothing bills a plan yet" and billing "has no provider yet".
7. **[C] Real traction is tiny and partly self-published**: SDK ~250 npm downloads/week (3,482 in 2026), Chrome extension **46 users** / 4 ratings, 6 Stellar mainnet wallet accounts / 78 txs listed by the team on 2026-09-27; pitch deck claims 200 onboarded / 50 wallet users **[CC]**.
8. **[C] Engineering quality is unusually high for a 2-person startup**: 309 unit specs + 35 e2e files on the API, OpenAPI generated and CI-gated, 7-language READMEs CI-checked, security invariants written down per past finding. ~50% of sampled commits carry `Co-Authored-By: Claude`, one human committer dominates **[I: AI-assisted, bus-factor 1]**.
9. **[C] Licensing is mixed**: SDK and MCP Apache-2.0; Snap/runtime/bridge MIT; **the API server, dashboard and wallet ship no license** (server `package.json` says `UNLICENSED`). The Commons Clause claim is gone.
10. **[I] For our Solana product, copy the patterns (intent state machine, reference-key verification, outbox webhooks, provider-neutral copy, passkey-PRF vault, agent-ready docs) but not the scope** (36 networks, ZK payments, USDT0, plugins) and not the custom Solana stack — use `@solana/kit` + a fee-payer/sponsor design, which Cosmos Pay lacks.

---

## A. Repo map

Public repos in `github.com/CosmosPay` (12). Org created 2026-06-23 **[C]** (`gh api orgs/CosmosPay`). Two more private repos (`Cosmos-frontend`, `cosmos-backend`, "agency" site/backend) appear in `SUM@9ec99a0:README.md` **[C]**.

| Repo | Purpose | Lang / stack | License | Size (KB) | Created → last push | Stars/forks |
|---|---|---|---|---|---|---|
| CosmosPay-Community-Server | Payments API ("Community Server"): intents, links, swaps, webhooks, ramps, wallet sign-in/backup, SEP-10/30 recovery, ZK payments, plugins | TS, NestJS 12, Prisma 7, Postgres | **None** (`package.json` `"license": "UNLICENSED"`, no LICENSE) | 11,072 | 2026-06-21 → 2026-11-25 | 0/6 |
| CosmosPay-Developer-Platform (`paydev` v0.38.0) | One Astro app serving 3 domains: company site, payments gateway + hosted checkout, developer dashboard + docs | TS, Astro 7.4, React 19, Better Auth, Prisma 7 | **None** | 18,443 | 2026-06-23 → 2026-11-25 | 2/3 |
| CosmosPay-Wallet (v1.25.0) | Non-custodial multichain wallet: web, MV3 extension (Chrome/Edge/Firefox), Tauri desktop, Tauri Android/iOS | TS, Astro 7, React 19, Tauri 2 (Rust), Kotlin, Swift | **None** (`private: true`) | 31,606 | 2026-06-29 → 2026-11-25 | 1/12 |
| CosmosJS_SDK (`@cosmosapp/pay_sdk` 2.5.0) | Server + browser SDK | TS, tsup, zero runtime deps | Apache-2.0 | 1,162 | 2026-06-24 → 2026-11-25 | 0/2 |
| CosmosPay-MCP (`@cosmosapp/pay_mcp` 0.1.0) | MCP server, 9 tools | TS, `@modelcontextprotocol/sdk` ^1.32 | Apache-2.0 | 378 | 2026-11-01 → 2026-11-25 | 0/0 |
| CosmosPay-Skill | `SKILL.md` + 3 references for coding agents | Markdown | None | 298 | 2026-09-22 → 2026-11-07 | 0/0 |
| Stellar-Snap | MetaMask Snap for Stellar/Soroban + SEP-43 adapter | TS | MIT | 2,903 | 2026-10-07 → 2026-11-07 | 1/0 |
| cosmos-app-runtime | Declarative runtime: 3rd-party app in a Web Worker describes UI, host renders | TS, 0 deps | MIT | 328 | 2026-08-27 | 0/0 |
| cosmos-app-bridge | `postMessage` bridge with origin checks both ways | JS, 0 deps | MIT | 326 | 2026-08-27 | 0/0 |
| cosmos-pay-arc | Payment-intent contract on Circle's Arc (USDC gas) | HTML/Solidity | None | 303 | 2026-10-14 | 0/0 |
| cosmos-pay-summary | Activity log, changelog, **pitch deck** (PDF/PPTX), on-chain user snapshot | Markdown | None | 4,295 | 2026-09-27 | 0/0 |
| .github | Org profile | Markdown | — | 3,144 | 2026-06-28 | 0/1 |

Activity **[C]** (GitHub API, total commits via pagination): Developer-Platform ~668, Community-Server ~489, Wallet ~433, SDK ~102. Contributors in sampled history: `Emanuel250YT`/`@Emanuel250` ≈ 90% of human commits in CS, DP and W; a second author `Hexpod604` (29 commits) in W **[C]** (`git shortlog`). In the last 254/255/236 commits of CS/W/DP, 131/110/126 carry `Co-Authored-By: Claude` **[C]**.

---

## B. Stack per component

### B.1 Payments API (CS@3571b3a)

| Concern | Choice | Evidence |
|---|---|---|
| Runtime | Node ≥ 24.9, always `--no-node-snapshot` (needed by `isolated-vm`) | `package.json` engines/scripts |
| Framework | NestJS 12 (`@nestjs/core ^12.3.3`, swagger, terminus, event-emitter), class-validator DTOs, helmet | `package.json` |
| DB/ORM | PostgreSQL + Prisma 7.10 with `@prisma/adapter-pg`; 60 models, 83 migrations | `prisma/schema.prisma` (3,054 lines) |
| Cache/queues | **None external.** Postgres transaction-level advisory locks for timers, a Postgres rate-limit counter table, `webhook_delivery` rows as outbox, in-process `ReadThroughCache` (10 s) for analytics | `README.md:494-530`, `CLAUDE.md:943-969`, `src/common/rate-limit.constants.ts` |
| Chains | `@stellar/stellar-sdk ^17.4`; Solana/EVM via own JSON-RPC clients + `@noble/curves`/`@noble/hashes`; `solc 0.8.37` for EVM forwarder contracts; Soroban contracts in `contracts/soroban` | `package.json`, `src/solana/*`, `src/evm/*`, `contracts/` |
| Auth | Behind APISIX `key-auth`; guard requires `X-Gateway-Secret` (constant-time) + `X-Consumer-Username`; plan rate injected by gateway header | `README.md:21-57`, `src/common/guards/apisix.guard.ts:35-65`, `src/common/plan-commission.ts:34-53` |
| Identity (wallet) | Authentik OIDC (blueprint `deploy/authentik/wallet-sign-in.yaml`), Google/GitHub via Authentik, emailed codes (nodemailer / Resend) | `CLAUDE.md:686-752`, `README.md:1228-1250` |
| Plugins | Native plugins (`blindpay`, `defindex`, `eldorado`, `koywe`, `trustless-work`) toggled by `PLUGINS_ENABLED`; third-party signed plugins in a V8 isolate (`isolated-vm`) | `CLAUDE.md:312-350` |
| API contract | OpenAPI generated from decorators (`openapi/openapi.json|yaml`), CI fails on diff; custom extensions `x-cosmos-scopes`, `x-cosmos-rate-limit`, `x-cosmos-upstream`, `x-cosmos-public-key` | `CLAUDE.md:1021-1083` |
| Testing | Jest 30 + ts-jest (309 `*.spec.ts`), supertest e2e (35 files), CI job applying all migrations on `postgres:17` and asserting `prisma migrate diff --exit-code`, `npm audit --omit=dev` | `.github/workflows/ci.yml:20-133` |
| Docs/i18n | README in 7 languages (en, es, pt, de, fr, hi, zh), same skeleton enforced by `npm run readme:check` | `CLAUDE.md:179-221` |
| Deploy | PM2 on a host (port 3000), APISIX in Docker, Authentik in Docker, nginx TLS, Cloudflare in front. **No Dockerfile/compose for the API in the repo.** Multiple replicas supported (advisory locks) | `DP:COMMON_ISSUES.md:7-13`, repo file search |
| Release | git-cliff changelog (`cliff.toml`), `release.yml` workflow | repo root |

### B.2 Developer Platform (DP@dc959ca)

| Concern | Choice | Evidence |
|---|---|---|
| Framework | Astro 7.4.12 SSR with `@astrojs/node` standalone + `@astrojs/react` (React 19); **no Tailwind** — hand-written CSS per surface (`cosmos.css`, `institutional.css`, `checkout.css`, …) | `package.json`, `src/styles/` |
| Domains | One build serves `cosmospay.lat` (site), `dev.cosmospay.lat` (dashboard/docs), `payments.cosmospay.lat` (gateway + checkout) via host routing middleware | `CLAUDE.md:219-260` |
| Auth | Better Auth `^1.7.17` with Authentik as OIDC provider `ak`; host-only session cookie; strict email-verified account linking (after an account-takeover incident 2026-10-11) | `CLAUDE.md:379-433` |
| DB | Postgres + Prisma 7 (separate DB `cosmos_devplatform`) | `COMMON_ISSUES.md:130-200` |
| Wallet libs for dashboard signing | `@stellar/freighter-api`, `@lobstrco/signer-extension-api`, `@albedo-link/intent`, `@scure/btc-signer`, `@ton/core`, `@scure/starknet` | `package.json` |
| Other | `zod` 4 + `zod-to-openapi`, `gsap` (landing motion), `maxmind` (geo), `nodemailer`, `@resvg/resvg-js` + harfbuzz (OG images/brand kit at build) | `package.json` |
| Embed | `public/embed/cosmos-pay.js` built from `src/embed/*` with esbuild: custom elements `<cosmos-pay-button link=…>` (popup) and `<cosmos-pay-checkout link=…>` (inline) | `src/embed/index.ts:1-20` |
| Docs | Separate docs build (`docs/`, `scripts/build-docs.mjs`) mirrored at `/docs`; `llms.txt`, `llms-full.txt`, per-page `.md`, `/.well-known/agent-skills/index.json`, `/.well-known/api-catalog` | `CLAUDE.md:250-260` |
| i18n | 7 languages; message catalogs as TS objects (`src/lib/payments/i18n.ts`, 3,111 lines) selected by `Astro.locals.lang` | `src/components/payments/Checkout.astro:24-60` |
| Tests | `node:test` with `--experimental-strip-types` (97 test files), smoke server, OpenAPI coverage check | `package.json` scripts |
| Deploy | PM2 (`ecosystem.config.cjs`), nginx, Cloudflare; APISIX route synced by `npm run sync:route` | `ecosystem.config.cjs:1-30` |

### B.3 Wallet (W@7eabf8d)

| Concern | Choice | Evidence |
|---|---|---|
| UI | Astro 7 + Vite + React 19 TSX; flat/matte design tokens, no inline styles | `README.md:87-91`, `CLAUDE.md:17-118` |
| Packaging | MV3 extension (popup 400×600 + side panel; `extension-src/{sw,content,inpage}.js`), Tauri 2 desktop (Win/macOS/Linux), Tauri 2 mobile (Android build public as sideloaded APK; iOS scripts present) | `README.md:109-214`, `package.json` scripts |
| Native | `src-tauri/plugins/cosmos` (own plugin): Android Keystore key with `setUserAuthenticationRequired(true)`, `setInvalidatedByBiometricEnrollment(true)`, `BiometricPrompt` `CryptoObject`; iOS Keychain `.biometryCurrentSet` + `kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly`; a test checks the TS/Rust/Kotlin/Swift vocabularies match | `README.md:189-214` |
| Crypto | `bip39`, `ed25519-hd-key`, `@scure/bip32`, `@noble/*`, Web Crypto PBKDF2/AES-GCM, `@stellar/stellar-sdk ^17.3` | `package.json` |
| Dapp connectivity | Injected `window.cosmosWallet` (SEP-43-style), EVM provider, WalletConnect via `@reown/walletkit 1.6.0` | `README.md:36-39`, `CLAUDE.md:539-686` |
| Storage | `tauri-plugin-store` on desktop/mobile, `localStorage` on web/extension (vault is ciphertext) | `README.md:51-54` |
| Tests | `node:test` unit (102 files under `tests/`), Playwright e2e (sign-in, passkey, easy-recovery, WalletConnect relay, responsive) | `package.json` scripts |
| i18n | 5 UI languages (EN/ES/PT/DE/FR), "no Spanish in code" rule | `README.md:7-11`, `CLAUDE.md:1757` |

### B.4 SDK / MCP / Skill

| Item | Detail | Evidence |
|---|---|---|
| SDK architecture | discord.js-style: `Client extends EventEmitter`, `REST`, `*Manager` per resource (PaymentIntent, Swap, CrossChainSwap, Webhook, Kyc, Onramp, Offramp, Liquidity, Usdt0, PrivatePayment, Customer, Product, Analytics, Alias, Asset, Plugin, PublicKey, Health, Activity, Defindex), `structures/*` | `SDK@6adb026:src/managers/*`, `src/client/Client.ts:121` |
| SDK entry points | `.` (server), `./web` (Stellar browser wallets), `./swk` (Stellar Wallets Kit), `./wallets` (EIP-6963 EVM + Wallet Standard Solana); ships `llms/` inside the npm package | `package.json` exports/files |
| SDK deps | zero runtime deps; optional peer `@stellar/stellar-sdk >=11`; Node ≥ 18 | `package.json` |
| SDK default gateway | `https://api.cosmospay.lat/cosmos-api`; network chosen by key prefix (`dv_` → testnet, `prod_` → mainnet) | `src/util/Constants.ts:14`, `README.md:115-130` |
| MCP tools | `get_summary`, `get_balances`, `list_stellar_assets`, `get_payment`, `get_payment_history`, `list_payments`, `create_payment_link`, `validate_payment`, `delete_payment`; key only from env `COSMOS_PAY_API_KEY`; scope-limited keys; read-only mode | `MCP@6640311:src/tools/*.ts`, `README.md:74-85` |
| Skill | `SKILL.md` (frontmatter `name: cosmospay`), per-chain capability table, flow chooser → `references/{payments,wallets,operations}.md`; pinned to SDK 2.3 (stale vs 2.5) | `SK@6e806c2:SKILL.md:1-40` |

---

## C. Backend domain model

### C.1 Payment intent

- **Entity** `PaymentIntent` (`CS:prisma/schema.prisma:380-460`) **[C]**: `kind` (`TX` | `PAY`), `chain` (default `stellar`; any id of `PAYMENT_NETWORKS`), `source`, `destination`, `amount` (decimal string, optional for PAY), `asset` (`native` or code), `assetIssuer` (Stellar issuer / **SPL mint** / ERC-20), `assetDecimals` (read on-chain at create), `memo` (mandatory MEMO_ID, also the per-consumer idempotency key), `network` (`public`|`testnet`), `chainReference` (Solana Pay reference key / EVM CREATE2 deposit address), `networkFee`, `chainCursor` (EVM log scan), `msg`, `callback`, `status`, `xdr`, `uri`, `txHash`, `reference`, `checkoutTheme`, `expiresAt`, `checkoutSeenAt`, `checkoutWalletAt`, merchant fee columns.
- **Two intent kinds** **[C]**: `POST /v1/payment-intents/pay` (payer unknown → link + QR, any chain) and `POST /v1/payment-intents/tx` (payer known → unsigned Stellar XDR; Stellar only) (`CS:README.md:910-917`).
- **State machine** **[C]** (`CS:src/payment-intents/payment-intent-transitions.ts:8-72`): statuses `PENDING, SUBMITTED, SUCCEEDED, FAILED, CANCELLED, EXPIRED`; deny-by-default graph `PENDING→{SUBMITTED,SUCCEEDED,FAILED,CANCELLED,EXPIRED}`, `SUBMITTED→{SUCCEEDED,FAILED,CANCELLED,EXPIRED}`, terminal absorbing except **`EXPIRED→SUCCEEDED`** (a late on-chain payment heals a false expiry, only with `verifiedOnChain`). `SUCCEEDED` always requires a txHash. Status changes are compare-and-swap `updateMany` (`README.md:497-500`).
- **FAILED only with intent-bound evidence** **[C]**: only Stellar (memo) and Solana (reference) can report `failedOnChain`; a reverted EVM tx is a mismatch (anyone could revert a matching transfer) (`CS:CLAUDE.md:577-583`).

### C.2 Detection / confirmation

- **Polling, not websockets or indexers** **[C]**: `PaymentIntentObserverService` (extends `ScheduledJob`, Postgres advisory lock so one replica works per tick) runs every `OBSERVER_INTERVAL_MS` = **15,000 ms** default, max 10 intents per consumer per tick, concurrency 5 (`CS:src/payment-intents/payment-intent-observer.service.ts:25-48`, `src/config/configuration.ts:1199`, `payment-intents.constants.ts:21,41`). Rationale in code: survives restarts with no cursor/reconnect bookkeeping.
- Per chain: Stellar scans payments to destination via Horizon (≤ 5 pages × 200); **Solana reads `getSignaturesForAddress(reference, limit 20)`**; Monad/Arc read the CREATE2 deposit address balance or ERC-20 `Transfer` logs (`README.md:918-928`).
- Expiry re-checks the chain before marking `EXPIRED` (`README.md:557-569`).
- Manual path: `POST /v1/payment-intents/{id}/validate {txHash}`.
- **RPC providers** **[C]**: defaults are public endpoints (`api.mainnet-beta.solana.com`, `api.devnet.solana.com`), overridable by `SOLANA_RPC_URL_MAINNET/DEVNET`; README warns to use a provider in production. Every RPC is checked against the chain's **genesis hash** (Solana) / `eth_chainId` (EVM) / passphrase (Soroban) before use (`CS:src/config/config.constants.ts:31-36`, `src/solana/solana-rpc.client.ts:64-106`). No named commercial RPC (Helius, QuickNode, Triton) in code **[C]**.

### C.3 Deposit-address forwarding

- **EVM (Monad, Arc) only** **[C]**: per-intent `CREATE2` address of `contracts/PaymentForwarder.sol` (or `PaymentSplitForwarder.sol` with a merchant fee) via the deterministic deployment proxy; init code commits to merchant, asset, relayer and relayer fee, so the service "holds no key to the money". A relayer key (gas money only) deploys the forwarder once the balance covers the intent; constructor pays relayer fee then merchant. Artifact bytecode is committed and spec-checked (`CS:README.md:937-962`, `CLAUDE.md:485-514`).
- **Other ~32 networks** **[C]**: payer pays a deposit address issued by NEAR Intents 1Click (`EXACT_OUTPUT` quote per payer), polled by `PaymentDepositObserverService`; testnets use a sandbox settler with HD-derived deposit keys (`CLAUDE.md:383-458`).
- **Solana and Stellar have no forwarding**: payer pays merchant directly; identification by reference key / memo **[C]**.

### C.4 Swaps / routing

- Same-chain: Stellar DEX path payments (core), **Jupiter on Solana** (`https://lite-api.jup.ag/swap/v1` keyless default, `JUPITER_API_KEY` optional), Kuru Flow on Monad; cross-chain: NEAR Intents 1Click; USDT0 via LayerZero OFT from Stellar. Aggregators only price and build; the wallet signs; the server checks the signed tx is the one it built before broadcasting (`CS:CLAUDE.md:351-368`, `src/config/config.constants.ts:271-272`).
- Jupiter call: `wrapAndUnwrapSol: true`, `dynamicComputeUnitLimit: true`, commission as Jupiter `platformFeeBps` + `feeAccount` (`CS:src/jupiter/jupiter.client.ts:58-95`). A merchant fee transfer is **appended to Jupiter's v0 transaction** (lookup tables re-indexed, compute raised by 50k, route limited to 40 accounts to fit 1,232 bytes) (`src/solana/solana.constants.ts:64-81`, `README.md:1588`).

### C.5 Webhooks

- **Signature** **[C]**: header `X-Cosmos-Signature: t=<unixSeconds>,v1=<hex HMAC-SHA256(secret, "${t}.${body}")>` (Stripe-style) (`CS:src/webhooks/webhook-signature.ts:3-27`). Extra headers `x-cosmos-event`, `x-cosmos-event-id`, `x-cosmos-delivery`, UA `CosmosPay-Webhooks/1.0` (`webhook-dispatcher.service.ts:189-191,300-310`).
- **Payload** **[C]**: `{ id, type, createdAt, data }` (`webhook-events.ts:13-15`). Event types include `PAYMENT_INTENT_{CREATED,UPDATED,SUCCEEDED,FAILED,CANCELLED,DELETED}`, `PAYIN_*`, `PAYOUT_*`, `RECEIVER_UPDATED`, `SWAP_*`, `LIQUIDITY_*`, `CROSS_CHAIN_SWAP_*`, … (`prisma/schema.prisma:184-224`).
- **Delivery** **[C]**: durable outbox — terminal events claim a unique `(eventType, resourceId, settlementEpoch)` row and write `webhook_delivery` rows in the same transaction; in-process retries `WEBHOOK_MAX_ATTEMPTS`=3 with jittered backoff base 2,000 ms; a sweeper every 60 s re-sends (`RETRY_BUDGET_CYCLES`=3, batch 25); SSRF guard on destinations (`BLOCKED_HOSTNAMES`, `assertSafe`) (`webhook-events.ts:34-60`, `configuration.ts:1241,1279-1280`, `webhooks.constants.ts:4-14,66`).
- Inbound partner webhooks: BlindPay via Svix signature; El Dorado via `x-webhook-hash` (sha256) + RSA signature against per-network JWKS; Koywe via `Koywe-Signature` HMAC (`CLAUDE.md:618-672`).

### C.6 Idempotency, keys, rate limits, tenancy

- **Idempotency** **[C]**: `Idempotency-Key` header (or the memo for intents); a replay must match the stored request or `409 idempotency_conflict` (`README.md:487`, `CLAUDE.md:533-537`). BlindPay creates: row first in `pending_provider`, then provider call with the same key (`README.md:2009-2019`).
- **API keys** **[C]**: `dv_` / `prod_` + 64 hex, minted into APISIX consumers; key prefix decides network tier (`src/gateway-keys/gateway-keys.constants.ts:57`, `src/common/interfaces/gateway-consumer.interface.ts:12`). Role is server-decided, never `admin` for minted keys (`DP:CLAUDE.md`, Plans section).
- **Shared public key** **[C]**: one anonymous APISIX consumer used by the open-source wallet; allowlisted routes via `@AllowPublicKey()`; per-record **HMAC "record tokens"** (`X-Record-Token`) so anonymous users can read only their own rows (`README.md:1137-1210`).
- **Rate limiting** **[C]**: per-route budgets in Postgres, IETF `RateLimit-*` + `Retry-After` headers, per-client IP (/48 for IPv6, stored as HMAC) (`src/common/rate-limit.constants.ts:1-30`, `payment-intents.constants.ts:335-414`).
- **Multi-tenancy** **[C]**: every query filters by consumer AND network (`ownedWhere`), foreign rows answer 404 not 403 (`CLAUDE.md:564-576`).
- **OpenAPI** **[C]**: `CS:openapi/openapi.json|yaml`; public at `https://dev.cosmospay.lat/docs/openapi.json` (`SK:SKILL.md:13-17`).

---

## D. Solana specifics

| Topic | What Cosmos Pay does | Evidence |
|---|---|---|
| Libraries | **No `@solana/web3.js`, no `@solana/kit`, no `@solana/pay`.** Own `SolanaRpcClient` (raw JSON-RPC), `solana-transaction-builder.ts` (legacy tx serializer), `solana-message.ts` (v0 message parsing for Jupiter), `associated-token-account.ts` (PDA derivation with `@noble`) | **[C]** `CS:package.json`, `CS:src/solana/*` |
| Link format | Solana Pay transfer request `solana:<recipient>?amount=…&spl-token=<mint>&reference=<key>&memo=…`; with a merchant fee, a **transaction request** `solana:<API>/v1/payment-links/{id}/solana-pay` (wallet POSTs its account) | **[C]** `CS:README.md:972-978,1585` |
| Identification | Fresh `reference` public key per intent stored in `chainReference`; memo via SPL Memo v2 | **[C]** `README.md:918-927`, `solana.constants.ts:48-53` |
| Verification | Implements Solana Pay `validateTransfer`: reference in account keys, `blockTime ≥ createdAt − 60 s`, tx success, destination balance delta from `pre/postTokenBalances` (or lamports) equals amount exactly, fee leg equals fee; payer = first signer. Oldest successful attempt wins | **[C]** `CS:src/payment-intents/solana-verifier.service.ts:18-155` |
| SPL / Token-2022 | Both program ids accepted; token program read from mint owner at build | **[C]** `solana.constants.ts:1-13`, `solana-pay-transaction.builder.ts:76-83` |
| ATA creation | `createAssociatedTokenAccountIdempotent` for merchant and fee accounts inside the payer's tx | **[C]** `solana-pay-transaction.builder.ts:105-122` |
| Who pays fees/rent | **The payer** (network fee + ATA rent). "The payer signs and pays the network fee; this builds only." A SOL fee recipient must already exist | **[C]** `solana-pay-transaction.builder.ts:38-44`, `README.md:1585` |
| Fee payer / gasless | **None on Solana.** Only EVM relayers (Monad/Arc forwarders) and Stellar sponsorship for recovery setup exist | **[C]** grep `feePayer|sponsor` in `CS:src/solana`, `W:src/lib/solanaTx.ts:170` |
| Priority fees | **Not set** in payment builder (no `SetComputeUnitPrice`); Jupiter swaps use `dynamicComputeUnitLimit` only | **[C]** `solana-pay-transaction.builder.ts`, `jupiter.client.ts:94-95` |
| Commitment | Reads at `confirmed` ("finalized would add ~13 s"); `sendTransaction` with preflight at `confirmed`; status via `getSignatureStatuses(searchTransactionHistory)` | **[C]** `solana.constants.ts:21-26`, `solana-rpc.client.ts:265-300` |
| Swaps | Jupiter Swap API v1 lite tier; wallet simulates the Solana swap before signing and refuses if it would move more than confirmed | **[C]** `config.constants.ts:271-272`, `W:README.md:33` |
| Wallet derivation | `m/44'/501'/0'/0'` SLIP-10 ed25519 (Phantom-compatible) from the same BIP-39 phrase | **[C]** `W:src/lib/chainAddresses.ts:8-12` |
| Fiat on Solana | BlindPay settles on Solana; off-ramp builds unsigned Solana payout tx (`/v1/offramp/payouts/authorize`) | **[C]** `CS:README.md:1980-1983,2043` |

**[I]** Solana is a second-class citizen: no fee sponsorship, no priority-fee estimation, no websocket/Geyser subscriptions, public RPC defaults, legacy transactions for payments. Fine for low volume, weak for mainstream UX where users hold only USDC and no SOL.

---

## E. Wallet

| Area | Implementation | Evidence |
|---|---|---|
| Key generation | 12-word BIP-39 generated on device; Stellar SEP-5 `m/44'/148'/0'` (verified against SEP-5 vector); one address per network family (EVM `m/44'/60'/0'/0/0`, Solana `m/44'/501'/0'/0'`, Tron, XRP, UTXO, Starknet/Argent…) | **[C]** `W:README.md:21`, `src/lib/chainAddresses.ts:8-20` |
| Vault | AES-256-GCM, key = PBKDF2-SHA256 **600,000** iterations (old 210k boxes re-sealed on unlock); decrypt in memory only; session kept under a non-extractable browser key until idle auto-lock (15 min / 1 h / 1 day / 7 days) | **[C]** `W:README.md:22,47-64` |
| Passkeys | WebAuthn **PRF extension** (two PRF salts: backup + unlock labels), `userVerification: 'required'`; app password becomes 32 random bytes sealed under PRF output; same passkey opens cloud backup on a new device. No library (no SimpleWebAuthn) — native `navigator.credentials`. Android 9+, iOS 18+, browsers with PRF; others fall back to password | **[C]** `W:src/lib/passkey.ts:4-20,129-151,173-174,233-234`, `README.md:24,59-62` |
| Biometric sealing | Custom Tauri plugin (Kotlin/Swift) — see B.3; key destroyed on biometric-set change; password always works | **[C]** `W:README.md:189-214` |
| Cloud backup | Sign-in (Authentik, Google, GitHub, emailed code) stores a **client-encrypted** box; server accepts PBKDF2 v2/v3 or **Argon2id v4** doors within floors, re-seals at rest with `WALLET_BACKUP_ENCRYPTION_KEY` | **[C]** `CS:CLAUDE.md:711-717`, `W:README.md:31` |
| Recovery | SEP-30 with **two independent servers** (same codebase, `RECOVERY_ROLE=a|b`, boot refuses shared secrets); "email door" = random key split between both servers; "easy recovery" device-to-device via X25519 + 6-digit code, 5 attempts, 5 minutes | **[C]** `CS:CLAUDE.md:686-773`, `W:README.md:25` |
| Social login custody | **Pollar custodial login removed** 2026-09-27; wallets with a Pollar account are removed from devices, "funds stay with Pollar" | **[C]** `CS:README.md:3373-3388`, `CS:prisma/migrations/20260927120000_remove_pollar/` |
| Transaction guard | `assertSafeToSign` decodes every XDR not built locally, allowlists ops per flow, refuses `setOptions`, `accountMerge`, sponsorship, clawback, `invokeHostFunction`, fee-bumps; caps fee/op count; requires bounded validity window ≤ 15 min; amount bounded by the confirmed quote; passphrase from local config; `signMessage` signs a domain-separated digest | **[C]** `W:README.md:63-81`, `CLAUDE.md:467-539` |
| Provider | `window.cosmosWallet` (`getAddress`, `getNetwork`, `signTransaction`, `signMessage`, `requestPayment`), EVM provider, WalletConnect (Reown WalletKit) | **[C]** `W:README.md:38`, `CLAUDE.md:539-686` |
| Distribution | Web app, Chrome Web Store (v1.23.1, 46 users), unsigned Firefox build, Windows/macOS(Apple Silicon)/Linux binaries, Android **sideloaded APK (22 MB)**, **no iOS build** ("There is no iOS build yet") | **[C]** cosmospay.lat home, Chrome listing; iOS code exists in `W:package.json` scripts |
| Defaults | **Testnet is the default network** in the wallet | **[C]** `W:README.md:294-303` |
| Yield | "Earn" tab: DeFindex vaults (in-app) and Blend (external link) on Stellar | **[C]** `W:src/features/wallet/Earn.tsx:11-31` |

---

## F. UX/UI of "invisible Web3"

### F.1 What is actually invisible vs visible

| Hidden from the user | Still visible |
|---|---|
| Seed phrase (passkey/biometric/social-backup paths) **[C]** | Network names, addresses, memo and QR in the hosted checkout **[C]** (`DP:src/lib/payments/i18n.ts` checkout strings) |
| Provider names (NEAR Intents, Jupiter, BlindPay, El Dorado, Koywe, LayerZero…) in UI, API errors and OpenAPI — enforced by tests and by `AllExceptionsFilter` rewriting messages **[C]** (`CS:CLAUDE.md:989-1019`, `DP:CLAUDE.md:191-210`) | Testnet/mainnet pill; wallet defaults to testnet **[C]** |
| "ZK" — UI says "private payment" **[C]** (`CS:CLAUDE.md:777-782`) | SOL needed for fees on Solana; XLM reserve (≥1 XLM) on Stellar **[C]** |
| Stellar account activation (XLM send creates the destination) **[C]** | Freighter/G-address input when a merchant fee forces a Stellar tx request **[C]** |
| Address → **alias** handles (`emanuel250`), up to 20 addresses per alias **[C]** (`CS:README.md:1858-1910`) | — |

**[CC]** Pitch deck positioning: "Tu número es tu cuenta", "Tres pasos, y ninguno dice blockchain", "La conversión, la red y las comisiones quedan abajo del capó" (`SUM:pitch/cosmos-pay-pitch.pdf`, slides 1, 5). **[I]** The deck describes the consumer vision; the shipped checkout is a crypto-native merchant checkout.

### F.2 Hosted checkout (payments.cosmospay.lat/{id})

- **Shell** **[C]** (`DP:src/components/payments/Checkout.astro`): states `loading` → `not-found` | `error` (retry, backoff up to 60 s) | `link`; each design is a `<template>` filled by `src/scripts/payments/checkout.ts`; page polls `GET /v1/payment-links/{id}` while open and reports wallet events (`POST /v1/payment-links/{id}/events`).
- **Four designs** `classic`, `split`, `ticket`, `card` (`CS:src/payment-intents/payment-intents.constants.ts:243`), preview at `/preview/{design}` **[C]**.
- **Classic order** **[C]** (`DP:src/components/payments/checkout/Classic.astro`): Brand → Amount → Status → **EmailStep** (receipt email asked before any payment method) → PayerStep (Stellar account, only with merchant fee) → **CrossChainStep** ("Pay from another network") → QR + WalletActions ("Open in wallet", "Pay with Cosmos Pay Wallet" if extension present, one button per EIP-6963 EVM wallet, "Use the web wallet") → manual fields (Pay to, Memo) → Facts (network, expires, tx).
- **Copy** (EN catalog) **[C]**: phases "Awaiting payment / Confirming payment / Paid / Payment failed / Cancelled / Expired"; method labels "Scan QR code / Wallet app / Send manually"; notices "Check that your wallet shows the same amount, address and network as this page." and "Nobody from Cosmos Pay will ever ask for your secret key or recovery phrase."; cross-chain: "Pay with any token, on any network", "Your {network} address, for a refund", "Cosmos Pay fee (included)" (`DP:src/lib/payments/i18n.ts`, `checkout` block from line 23).
- **Fiat charge page** `/fiat/{id}` for ARS/local-money QR charges (bank transfer via Koywe CVU, or P2P via El Dorado "direct": email code → KYC steps → "whom to transfer to, until when") **[C]** (`CS:README.md:2344-2366`).
- **Embed**: `<script src="https://cosmospay.lat/embed/cosmos-pay.js">` + `<cosmos-pay-button>` / `<cosmos-pay-checkout>` **[C]**.

### F.3 Wallet onboarding

Screens (order from `W:src/lib/screens.ts:22-162`) **[C]**: `welcome` → choose `backup-choice` (words) or sign-in → `backup` → `verify` (word drag) → `profile-setup` (name, gender-aware greeting) → `password` (or passkey) → optional `device-auth` (biometrics) → `optional-consents` (diagnostics) → Home. Restore paths: `restore-choice`, `import`, `sign-in` → `sign-in-password`, `recover` (SEP-30). Home tabs: `home`, `wallet`, `earn`, `markets`, `profile`.

### F.4 Design system

- **Web (DP DESIGN.md)** **[C]**: three skins (brand: black/navy on white; institutional: `#F6F6F7`/`#0C0C10` canvases, ink `#13131A`, tertiary blue `#2346F4`); "never violet, never gradients"; one font family **Open Sauce One** (logo font "Cosmos Lazos"); 4 px spacing base; radii field 12 / card 20 / dialog 24, pill buttons; 44 px touch targets; inputs 16 px on touch (iOS zoom); sentence case, no em dash, "no provider names", "only checkable claims"; **no empty-state text** rule; every list is "the Payments table".
- **Wallet (theme.css)** **[C]**: flat matte, no gradients/blur/shadows; palette black, white, Dark Navy `#05064f`, Cosmic Blue `#000877`, accent `#4d66ff`; dark canvas `#000000`; WCAG AA on every text token; activity colors red send / green receive / blue swap / ink commission.
- **No component library, no Tailwind** in either app **[C]**.

---

## G. Developer & agent experience

- **SDK surface** **[C]**: `new Client({ apiKey })`, `client.paymentIntents.createPay/createTx`, `client.webhooks` (+ native `node:http` handler and Express `express.raw()` verification), `client.swaps`, `client.crossChainSwaps`, `client.usdt0`, `client.privatePayments`, `client.kyc`, `client.onramp`, `client.offramp`, `client.customers`, `client.products`, `client.analytics`; `Client.shared.baseURL` for self-hosting (`SDK:README.md:100-175`).
- **Changelog cadence** **[C]**: 1.0.1 (2026-06-25) → 2.0.0 (09-16) → 2.1.0 (10-07) → 2.2.x/2.3.x (11-01/02) → 2.4.0 (11-08) → 2.5.0 (11-25); 14 npm versions (`SDK:CHANGELOG.md`, npm registry).
- **MCP**: 9 tools (section B.4); listed on Glama as official, Apache-2.0, grades License A / Quality A / Maintenance B, updated 2026-11-18 **[C]**. **`@cosmosapp/pay_mcp` is not on npm** (registry 404) although the README tells users to `npx -y @cosmosapp/pay_mcp` **[C]**.
- **llms.txt** **[C]**: sections Guides (5), SDK (69), REST API (33), Translations (4), Optional (4: `llms-full.txt`, `llms-sdk.txt`, `llms-api.txt`, `openapi.json`); every page also at `.md` (dev.cosmospay.lat/docs/llms.txt). Plus `/.well-known/agent-skills/index.json`, `/.well-known/api-catalog`, `auth.md` (`DP:CLAUDE.md:250-256`).
- **Skill**: see B.4; says "when it and the live docs or OpenAPI spec disagree, the spec wins" **[C]**.
- **Contributor DX**: each repo has a long `CLAUDE.md`/`AGENTS.md` of rules dated by product-owner decision and security review (e.g. CS 1,098 lines, DP 2,380 lines, W 1,963 lines) **[C]**.

---

## H. Business

### H.1 Pricing (verified 2026-11-27)

| Plan | Payment fee | Swap | Monthly | Limits |
|---|---|---|---|---|
| Starter | 1.5% + 18¢ | 0.65% | $0 | 1 org, 2 members, 2 API keys, partial API |
| Essentials | 1.12% + 18¢ | 0.26% | $33 ($27.5 yearly) | 3 orgs, 10 members, ∞ keys |
| Growth | 0.75% + 18¢ | 0.13% | $99 ($82.5 yearly) | 10 orgs |
| Enterprise | custom | 0.07% | custom | ∞ |

Protected payments +1.95%, private payments 0.18%, public key swaps 0.65%; payer pays network fee; Monad/Arc relay fee deducted; "Cosmos Pay does not accept card or bank payments" **[C]** (cosmospay.lat/pricing, payments.cosmospay.lat/fees). Rule in code: **every rate = 75% of a named competitor's** (BitPay, MetaMask swaps, Railgun, Escrow.com) **[C]** (`DP:CLAUDE.md`, Plans).

### H.2 Where fees are taken in code

- **Swaps/cross-chain/liquidity/USDT0**: plan commission in bps, injected by APISIX per consumer (`X-Consumer-Plan` + swap-fee header), fails closed in production if missing; paid on-chain (Jupiter `platformFeeBps`, Kuru referrer, NEAR app fee, Stellar `payment` op, Soroban fee wrapper) **[C]** (`CS:src/common/plan-commission.ts:7-53`).
- **Payment links**: plan commission only on routed cross-chain deposits (`crossChainFeeBps`); **native Stellar/Solana/Monad payments carry no Cosmos Pay fee leg** **[C]** (`CS:src/payment-intents/payment-intents.service.ts:761-773`). DP: "nothing bills a plan yet", plan status "Billing has no provider yet" **[C]**. **[I]** The 1.5% + 18¢ is aspirational/off-chain billing not implemented.
- **Merchant fee** (B2B resale): `merchantFee {bps ≤ 1000, fixed, wallet, paidBy}` on every operation, paid on-chain in the same tx **[C]** (`CS:README.md:1570-1609`).
- **[CC]** Pitch model: 1% on fiat in/out "línea principal", 0.5–1.5% swaps, USD 33 SDK plan + 0.35%/tx, marketplace commission; "USD 1.000 que entran y salen dejan USD 20" (slide 9).

### H.3 Fiat ramps

| Partner | Role | Rails | Custody notes | Evidence |
|---|---|---|---|---|
| BlindPay | KYC receivers, payins/payouts, virtual accounts; one BlindPay instance per key env | ARS (`transfers_bitso`: CBU/CVU/alias), PIX/PIX Safe/TED, SPEI, ACH COL, ACH/wire/RTP, SEPA, SWIFT; settles on Stellar, Solana, EVM, Tron (not Monad) | service never holds keys; returns artifacts to sign; Svix webhooks | **[C]** `CS:README.md:1976-2060`, `src/native-plugins/blindpay/blindpay.constants.ts:41` |
| El Dorado (P2P) | Hosted widget buy/sell; QR payment requests in local money; "direct" ARS flow driven by API (email code, KYC, CVU/CBU check digits) | ARS transfer, PIX, Nequi, Bancolombia, Yape, Plin, Zelle…; delivers on 11 EVM chains | token goes from marketplace to seller address; payer token sealed AES-GCM, never stored | **[C]** `CS:README.md:2293-2366` |
| Koywe | Per-seller merchant + ARS CVU/alias (KYB), deposit → convert → send token | ARS bank transfer; USDC/USDT on Ethereum, Polygon, Base, BNB | optional **pooled mode** routes money through Cosmos Pay's own merchant account "for those minutes" (off by default) | **[C]** `CS:README.md:2367-2389` |

**[C]** ToS (updated 2026-11-03) names only BlindPay ("third-party regulated partners (e.g. BlindPay)"); KYC by partner; wallet age ≥ 13, fiat ≥ 18. **[I]** El Dorado and Koywe flows (personal data, CUIT/DNI HMAC) are not disclosed in ToS.

### H.4 Marketplace (Cosmos App)

`cosmos-app-runtime` (app in a Web Worker returns a UI tree; host treats every tree as hostile) and `cosmos-app-bridge` (iframe `postMessage` with origin checks) **[C]**; marketplace `cosmosapp.lat` in pitch **[CC]**; catalog/GMV **[U]**.

### H.5 Legal / regulatory

No legal entity, CUIT, address, governing law or CNV PSAV number on ToS, About or FAQ **[C]**. Contact `organization@cosmospay.lat` **[C]**. Chrome listing: non-trader **[C]**. PSAV status **[U]**.

---

## I. Traction: verifiable vs claimed

| Signal | Value | Label / source |
|---|---|---|
| npm `@cosmosapp/pay_sdk` | 250 last week (11-20→26), 1,812 last 30 days, 3,482 in 2026 | **[C]** api.npmjs.org (includes CI/mirror noise) |
| npm `@cosmosapp/stellar-snap` / adapter | 16 / 16 per week; 353 / 473 in 2026 | **[C]** api.npmjs.org |
| `@cosmosapp/pay_mcp` | not published | **[C]** registry 404 |
| Chrome extension | 46 users, 5.0 (4 ratings), v1.23.1, 2026-11-25 | **[C]** Chrome Web Store |
| GitHub | 0–2 stars per repo; 3 org followers | **[C]** GitHub API |
| On-chain wallet users | 6 Stellar mainnet accounts, 78 txs total, snapshot 2026-09-27 | **[C]**(team-published, on-chain checkable) `SUM:README.md` |
| Onboarded users | "200 personas en cripto", "50 usan la wallet" | **[CC]** pitch slide 8 |
| Awards | Instawards US$15k; Pulso win | **[CC]** founder portfolio per input reports; not re-verified **[U]** |
| Settlement "~5 s on Stellar", "0 chargebacks" | — | **[CC]** home page |

---

## J. Weaknesses, gaps and tech debt

1. **Bus factor 1 + AI-heavy authorship** **[C/I]**: one human writes ~90% of commits; ~half co-authored by Claude. Velocity is high, but review depth and long-term maintainability depend on the rule files.
2. **Scope sprawl** **[I]**: 36 payment networks, ZK payments (testnet), USDT0, liquidity pools, DeFindex, escrow, P2P, bank transfers, plugins (V8 isolates), marketplace, Snap — with 46 extension users. Large attack surface, no published audit **[C: none found]**.
3. **Revenue not wired** **[C]**: published payment fee not charged on native links; no billing provider.
4. **Centralization points** **[C]**: APISIX admin key (can rewrite every route) held by API pods; shared public API key for all anonymous wallets; auditor key that decrypts all private-payment amounts; EVM relayer keys; Koywe pooled mode; single host with PM2.
5. **Solana UX debt** **[C]**: no sponsored fees, no priority fees, public RPC defaults, polling-only (15 s + up to N intents per tick).
6. **Checkout not "invisible"** **[C]**: network/memo/address exposed; email asked before payment.
7. **Distribution friction** **[C]**: Android only as sideloaded APK, no iOS build, unsigned Firefox, version drift (site says wallet v1.8.0, extension 1.23.1, repo 1.25.0).
8. **Licensing/compliance** **[C]**: core repos unlicensed (not reusable legally); ToS omits El Dorado/Koywe; no entity disclosed.
9. **Docs drift** **[C]**: Skill pinned to SDK 2.3; MCP install command points to an unpublished package; input reports already disagree on PBKDF2 (210k vs 600k).
10. **Operational lessons recorded** **[C]** (`DP:COMMON_ISSUES.md`): Cloudflare challenges breaking server-to-server Authentik and public API calls; build-time vs runtime env vars; wrong domain typo `dev.cosmosapp.lat`; Authentik account-takeover via unverified email linking (fixed 2026-10-31).
11. **Good test discipline** **[C]**: not a weakness, but note `tsc --noEmit` over specs is not in CI (`CS:CLAUDE.md:17`).

---

## K. Patterns to reuse / avoid for our Solana project (prioritized)

| # | Cosmos Pay pattern | Recommendation for us | Tradeoff |
|---|---|---|---|
| 1 | Payment intent with declared, deny-by-default state machine + CAS updates + `EXPIRED→SUCCEEDED` heal | **Reuse** as the core domain model (pure module, tests on the graph) | None significant |
| 2 | Solana Pay `reference` key per intent + `validateTransfer`-style balance-delta check | **Reuse**, but with `@solana/kit` + `@solana/pay`-equivalent helpers instead of hand-rolled serializers | Less control vs much less custom crypto code |
| 3 | Polling observer with advisory lock | **Reuse for MVP**; add websocket (`logsSubscribe`/`signatureSubscribe`) or a webhook provider (Helius) later | Polling is simple and restart-safe; latency 15 s |
| 4 | Payer pays SOL fee + ATA rent | **Avoid**: users holding only USDC cannot pay. Use a server fee-payer (co-signed tx) or Solana Kora-style relayer, recoup cost in USDC | Fee-payer key is hot and needs abuse limits |
| 5 | Durable webhook outbox + Stripe-style `t=,v1=` HMAC header + jittered retries + sweeper | **Reuse** verbatim as spec | None |
| 6 | Idempotency-Key with request-match check (409 on mismatch) | **Reuse** | None |
| 7 | APISIX + Authentik + Better Auth + PM2 on a host | **Avoid for MVP**; managed gateway or app-level API keys, managed auth; containerize | Less self-hosting flexibility |
| 8 | "No provider names" + "private payment" wording, enforced by tests and error filter | **Reuse** the principle for invisible Web3 copy | Must still disclose partners in ToS (they did not fully) |
| 9 | Passkey with WebAuthn PRF wrapping the vault key; password fallback | **Reuse** if self-custodial; evaluate embedded-wallet vendors (Privy, Turnkey, Para) vs own PRF | Own PRF = no vendor fee but PRF support gaps (iOS < 18, some Android providers) |
| 10 | Custom Tauri plugin for biometric-bound keys | **Avoid initially**; prefer React Native/Expo (Solana Mobile, Seed Vault) or PWA + passkeys | Tauri mobile maturity, App Store path unproven by them |
| 11 | Two-server SEP-30 recovery / split-key "email door" | **Adapt** concept (2-of-2 or 2-of-3 shares) — SEP-30 is Stellar-specific | Complexity; consider MPC/Squads multisig instead |
| 12 | Merchant checkout showing network/memo/QR | **Avoid for consumers**; show amount in local currency + one "Pay" action; network hidden | Less flexibility for crypto-native payers |
| 13 | Fiat via partners behind a neutral interface (`PaymentRequestRails`, native plugins) | **Reuse the seam**; start with one AR partner (CVU in user name) | Partner lock-in; KYC cost |
| 14 | 36-network multichain from day 1 | **Avoid**: Solana-only + USDC (and maybe USDT) | Lose cross-chain pay-in reach |
| 15 | Agent-ready docs (`llms.txt`, `.md` per page, OpenAPI, MCP, SKILL.md) | **Reuse** early; cheap and differentiating | Must keep versions in sync (they drift) |
| 16 | Generated OpenAPI gated in CI; README route index check | **Reuse** | CI time |
| 17 | Postgres-only infra (locks, rate limits, outbox) | **Reuse** for MVP | Revisit at scale (queue) |
| 18 | Yield via third-party vaults (DeFindex/Blend on Stellar) | **Adapt** on Solana (Kamino, MarginFi, Lulo, Perena) with clear risk copy; "Cosmos Ahorro" goal-based savings contract is their stated direction **[CC]** | Regulatory exposure of yield products |
| 19 | Unlicensed core repos | **Decide license up front** (source-available vs OSS) | — |

---

## L. Open questions only the team can decide

1. Custody model: self-custodial (passkey/PRF vault), embedded MPC vendor, or custodial with a licensed partner?
2. Who pays Solana fees and ATA rent, and how is it recouped (spread, fixed USDC fee, subsidy)?
3. B2C savings app first, or B2B merchant payments API first (Cosmos Pay chose API-first and has little consumer traction)?
4. Which fiat partner and country first (AR CVU via BlindPay/Koywe-like, BR PIX, MX SPEI)? Accept KYC cost per user?
5. Assets: USDC only, or USDC + USDT (pitch says the region saves in USDT)?
6. Yield: offer it at all? Which protocol risk is acceptable, and how is it disclosed?
7. Regulatory posture in Argentina (CNV PSAV registration of our own entity vs fully partner-operated)?
8. Mobile strategy: PWA, React Native/Expo, or Solana Mobile dApp Store; iOS from day one?
9. Open-source license for which components?
10. Revenue model: FX spread vs explicit fee vs subscription (Cosmos Pay's published fee is not actually charged yet).

---

## Corrections to the input reports

| Topic | Input report claim | Corrected finding | Source |
|---|---|---|---|
| SDK license | Commons Clause (report 1/3) | Apache-2.0 in `package.json`, LICENSE and npm | `SDK@6adb026:package.json`, npm registry |
| Core repo licenses | "open source" generally | Server, dashboard, wallet have **no license**; server `UNLICENSED` | `CS:package.json`, repo trees |
| Custody / Pollar | Pollar custodial social login active, `PollarManager` in SDK (report 2) | **Removed** 2026-09-27 (migration + README); PollarManager absent from SDK src | `CS:README.md:3373-3388`, `SDK:CHANGELOG.md:97-99` (historic) |
| Vault KDF | PBKDF2 210,000 iterations | **600,000**; 210k boxes re-sealed; backups may use Argon2id v4 | `W:README.md:22`, `CS:CLAUDE.md:711-717` |
| Fiat | BlindPay only, or "fiat not live" (report 1) | BlindPay + **El Dorado P2P** + **Koywe bank transfer**, all implemented as native plugins | `CS:README.md:1976-2389` |
| Wallet stack | "Astro, React, Rust, Kotlin, Swift; WebView" | Tauri 2 (desktop + Android/iOS) with own Rust/Kotlin/Swift plugin; extension MV3; package description still says "Preact" but deps are React 19 | `W:package.json`, `README.md:87-91` |
| Solana libs | Implied standard libs | No `@solana/web3.js`/kit; custom RPC + tx builder | `CS:package.json`, `src/solana/` |
| Payment fee | 1.5% + $0.18 charged per payment | Published, but not taken on native payment links; billing has no provider yet | `CS:payment-intents.service.ts:761-773`, `DP:CLAUDE.md` Plans |
| Network count | 35 vs 36 unresolved | 36 payment networks = 4 native chains + 32 other NEAR-Intents networks; 35 for swaps (no Arc) | `CS:CLAUDE.md:369-389`, FAQ 2026-11-18 |
| iOS | "iOS 18+" support | Code and passkey support for iOS exist; **no public iOS build** | cosmospay.lat home |
| ToS date | 2026-10-09 | Current ToS updated **2026-11-03** | cosmospay.lat/tos |
| Founding | Mar 2025 vs Feb 2026 | GitHub org 2026-06-23; first repo 2026-06-21; earliest listed wallet mainnet tx 2026-03-16; 2025 per founder portfolio **[CC]** | GitHub API, `SUM:README.md` |
| Chrome extension | 4 ratings only | **46 users**, 4 ratings | Chrome Web Store |
| Dashboard stack | "Astro + Cloudflare" | Astro SSR on Node/PM2 behind nginx and Cloudflare proxy; Better Auth + Authentik | `DP:ecosystem.config.cjs`, `COMMON_ISSUES.md` |
| MCP | 8 tools, installable via npm | 9 tools (adds `validate_payment`); npm package not published | `MCP:src/tools/*`, npm registry |
| Checkout languages | 7 | Confirmed 7 (en, es, pt, fr, de, hi, zh); wallet 5 | `DP:CLAUDE.md:120`, `W:README.md` |

---

## Sources

Code (cloned to scratch, read-only): see SHA table above; GitHub org https://github.com/CosmosPay.

Official pages (fetched 2026-11-27):
- https://cosmospay.lat/ , https://cosmospay.lat/about , https://cosmospay.lat/pricing , https://cosmospay.lat/tos
- https://payments.cosmospay.lat/fees , https://payments.cosmospay.lat/faq
- https://dev.cosmospay.lat/docs/llms.txt
- Chrome Web Store listing "Cosmos Pay Wallet" (chromewebstore.google.com, search "Cosmos Pay Wallet"; viewed 2026-11-27)
- https://glama.ai/mcp/servers/CosmosPay/CosmosPay-MCP

Registries/APIs:
- https://api.npmjs.org/downloads/point/last-week/@cosmosapp/pay_sdk (and last-month, 2026 range; stellar-snap, stellar-metamask-adapter)
- https://registry.npmjs.org/@cosmosapp/pay_sdk , https://registry.npmjs.org/@cosmosapp/pay_mcp (404)
- GitHub REST `orgs/CosmosPay`, `repos/CosmosPay/*/commits`

Company documents in repo: `cosmos-pay-summary@9ec99a0:pitch/cosmos-pay-pitch.pdf` (12 slides, Spanish), `README.md` (activity + on-chain snapshot).

Input reports (hypotheses only): `Cosmos Pay y Benchmarks Web3.md`, `deep-research-cosmo.md`, `Research Report (2).md` (Downloads folder).

Not verified: legal entity/CUIT, CNV PSAV status, Instawards amount, Pulso win, ElevenLabs grant, marketplace GMV, active merchants, any third-party audit.
