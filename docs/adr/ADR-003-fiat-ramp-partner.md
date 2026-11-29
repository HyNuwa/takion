# ADR-003 — Fiat ramp partner for Argentina

- Status: **Proposed** (decided by P05a/b/c)
- Date: 2026-11-28

## Context

The ramp is the hardest external dependency: a great wallet is useless if adding and withdrawing pesos is hard. The candidates are compared on real tests, not on ease of integration.

## Comparison (desk research; every row must be confirmed by a POC)

| Criterion | Pollar | Manteca | BlindPay |
|---|---|---|---|
| ARS on/off-ramp **settling on Solana** | **Not listed.** README lists Solana ramps only for Bolivia (BOB) and Brazil (BRL Pix) | Yes: CBU/CVU/Alias, USDC/USDT on Solana, per-deposit addresses | Yes: AR Transfers 3.0 payins and payouts; payouts "from EVM chains, Solana, and Stellar" |
| QR payments (AR) | Not found | **QR 3.0** | Not found |
| KYC | Via integrated providers | Manteca runs end-user KYC (fits a non-custodial app) | BlindPay KYC/KYB for every end user |
| License in AR | Not found | **CNV PSAV No. 21** (Sixalime SAU), PSP 34,533 | Not found for AR |
| Costs | Usage credits; no per-operation price found | Not public | Monthly plan + per-transaction fee shown only in live quotes |
| Sandbox | Dashboard | `sandbox.manteca.dev` | Dev instances with auto-approved KYC and a test token |
| External / non-vendor wallets | Wallet Standard adapter (Phantom, Solflare, Backpack); external-wallet support described as preview in some versions | Deposits to any address | Returns artifacts for the wallet to sign |
| Used by our inspirations | Vaquita (Stellar wallet); **Cosmos Pay removed it** as custodial login on 2026-09-27 | — | Cosmos Pay (ARS via `transfers_bitso`, settles on Solana) |

Sources: Pollar `pollar-xyz/pollar` README, HEAD `761ed60513`, read 2026-11-28; Manteca and BlindPay from `docs/research/benchmarks-and-solana-infra.md` §5; Cosmos Pay from `docs/research/cosmos-pay-deep-dive.md` §H.3.

## Findings from primary docs (2026-11-28)

No single partner has to cover every operation. Split by operation:

| Operation | Manteca | BlindPay | Ripio B2B (new candidate) |
|---|---|---|---|
| Pay arbitrary AR QR 3.0 | **Yes** [C]: `POST /crypto/v2/payment-locks` (raw QR, `against` USDC/USDT) → `POST /crypto/v2/synthetics/qr-payment`; `type: "QR3"` | **No** [C]: Argentina is Transfers 3.0 to CBU/CVU/alias only; "Payables" are BRL boleto/PIX, "EVM networks only, for now" | **Yes** [C]: "Sell and Pay" takes `qrCode`, returns a **per-transaction `depositAddress`** with `expiresAt` and a `refundAddress`; **Solana not confirmed** [U] |
| How funds reach the partner for QR | **Debits a custodial Manteca user balance** [C]: "Execution debits the balance defined by `against`". The balance is funded by a separate deposit Manteca detects | — | Deposit per order to a unique address |
| On-ramp ARS → USDC on Solana | Yes [C]: ramp-on synthetic, per-user named CVU, Solana withdrawal | Yes [C]: shared collection account matched by sender CUIT/CUIL + **exact** amount, whole pesos, 30-min window | Not checked |
| Off-ramp USDC on Solana → ARS | Yes [C]: ramp-off synthetic, `depositAddress`, deposit within 30 min, auto REFUND stage on failure | Yes [C]: quote (5 min) + BlindPay-prepared SPL **delegation** tx the wallet signs, BlindPay pulls; or managed/offramp wallet (50 USDC min) | Not checked |
| Extra instructions in the user's tx | Plausible [I] (Manteca only watches deposits); detection of multi-instruction transfers **not documented** [U] | Unclear [U]: BlindPay "screens" the prepared delegation tx | Plausible [I] (deposit address) |
| Refunds | `PAYMENT_REFUND` webhook, partial or full; **destination and asset not documented** [U], likely the custodial balance [I] | `refunded` returns stablecoin to the origin wallet immediately; `failed` does **not** auto-refund [C] | To `refundAddress` [C] |
| Webhook signature | HMAC-SHA256 over sorted-key JSON, `md-webhook-signature`; 10 retries ≈ 17 h [C] | Svix (`svix-id`, `svix-timestamp`, `svix-signature`) [C] | Not checked |
| AR limits | ~8M–25M ARS/month, 20M–35M ARS/year by compliance level [C] | Not checked | Not checked |

Sources: developers.manteca.dev (qr-payments-overview, preview-payment, make-a-payment, payment-lifecycle, webhooks, ramps-*, recipes/ramp-off-synthetic); blindpay.com/docs (payables, payout-solana, llms-full.txt; changelog 2025-12-23 for AR on-ramp to Solana); docs.ripio.com/ramps-api/sell-and-pay. Bybit Pay reportedly uses Manteca for AR QR [CC].

### Custody consequence (important)

Manteca's QR payment works on a **custodial balance held at Manteca**. To keep the wallet self-custodial (Cosmos Pay posture), fund it **just in time**: the user's transaction deposits exactly the locked stablecoin amount, then our backend executes the lock. Money sits at Manteca only for the seconds between deposit and execution. Refunds may land in that custodial balance, so our backend must withdraw them back to the user's wallet, and the user must see that state. Record in P05b how long funds stay there and what happens on a failed withdrawal.

Ripio's per-order deposit address with a `refundAddress` fits self-custody better, if it supports Solana. Added as P05d.

## User decision 2026-11-28: Pollar as the first financial integration

User: "Por el momento quiero priorizar Pollar como primera integración financiera, debido a su facilidad de implementación y a su SDK. Mantengamos Manteca, BlindPay y Ripio como adaptadores candidatos, especialmente para cubrir las operaciones argentinas que Pollar todavía no soporta directamente sobre Solana."

Accepted, behind the ramp adapter. Known risks recorded so P05a checks them first:

| Risk | Evidence | P05a check |
|---|---|---|
| No ARS ramp on Solana | Pollar README (HEAD `761ed60513`) lists Solana ramps only for Bolivia (BOB) and Brazil (BRL Pix) | Ask Pollar for the AR roadmap; until then AR ramps and QR go through a candidate adapter |
| Pollar features may assume a Pollar wallet | Pollar wallets are Pollar-managed or Turnkey 2-of-2 co-signed; external wallets via Wallet Standard adapter, described as preview in some versions | Can `sendPayment`, ramps, swaps and Earn run with a **Para** (or MWA) signer, via `registerRampSigningHandler` or the adapter? If not, Pollar is limited to non-signing APIs |
| Custody drift | Cosmos Pay removed Pollar custodial login on 2026-09-27 ("funds stay with Pollar") | Never create a Pollar-managed wallet for our users; Para/MWA stays the signer (ADR-002) |
| Two sets of fees and limits | Usage credits, no per-operation price found | Get a real quote |

Scope for Pollar now: SDK integration patterns, quotes, routes, and whatever Solana operations it supports with our own signer. Argentine on/off-ramp and QR 3.0 stay on Manteca / Ripio / BlindPay adapters.

### P05a findings (2026-11-29, source-level; live probes pending)

Full evidence: `research/pocs/p05a-pollar/RESULTS.md` (repo `pollar-xyz/pollar@761ed60513`, `@pollar/core@0.12.0`, docs.pollar.xyz).

| Question | Answer | Level |
|---|---|---|
| ARS on Solana | **No.** Argentina is Anclap (SEP-24 on Stellar). Docs: "No ramp provider settles natively on Solana"; Solana only via a CCTP bridge leg, "no bridge route is live yet". Supersedes the README reading above (BOB/BRL on Solana may also be unavailable) | 1, 3 |
| Our own signer | **Yes.** `registerRampSigningHandler` receives `{from, unsignedTransaction}` (base64 v0); payments/swaps/Earn use `WalletAdapter.signSolanaTransaction`. Works with an R2 Lite key, not only Para/MWA. Wallet Standard package is labelled preview | 1, 2 (offline contract test) |
| Server-side API | Server API v3 with secret `sec_` key + `x-pollar-external-user-id`; **a quote creates the user record** | 3 |
| Forbidden paths | Social login wallet creation, `set_up_wallet` → Turnkey rail wallet, leg modes other than `EXTERNAL` | 1, 3 |
| Webhooks | Described in docs, absent from SDK schema ("upcoming") | 1, 3 |

Verdict: Pollar is limited to Server API routes and quotes with `EXTERNAL` signing on corridors that exist; **no Argentine flow on Pollar**. AR ramps and QR go to Manteca / Ripio / BlindPay.

### P05c findings (2026-11-29, docs-level; live probes pending)

Full evidence: `research/pocs/p05c-blindpay/RESULTS.md` (blindpay.com/docs/llms-full.txt and api.blindpay.com/doc, read 2026-11-29).

| Question | Answer | Level |
|---|---|---|
| Sandbox | Development instance: `solana_devnet`, test token **USDB** (devnet mint not published), KYC auto-approved, 40 req/min | 3 |
| ARS payin | Shared collection account, matched by payer CUIT/CUIL + exact whole-peso amount; `failed` after 30 min; **a late matching deposit revives `failed` → `processing`** | 3 |
| Quotes | `/quotes/fx`, `/payin-quotes/fx` indicative; binding quotes need a bank account or wallet id; integer cents; 5-min expiry; flat + partner + billing fees + spread; no public rate card | 3 |
| Solana payout | `POST /prepare-delegate-solana` returns a base64 tx the user signs **and submits**, then `POST /payouts/solana` with the signature. Instructions, delegate, fee payer and revocation **undocumented** → signing guard must inspect it (`src/inspect-payout-tx.ts`); round-up stays `DEFERRED` | 3, 6 |
| PDA | Delivery undocumented; withdrawal from a PDA likely unsupported | 6 |
| Refunds | On-chain to the sender or `refund_wallet_address`; `REFUND_IN_PARTNER_BALANCE` not needed | 3 |
| Webhooks | Svix (`svix-id` stable across retries); no ordering guarantee; event names inconsistent across pages, so map by `status` | 3, 2 (offline tests) |

## Provisional direction (before the user decision above)

- **QR payments**: Manteca (just-in-time funding), with Ripio Sell-and-Pay as the alternative if it supports Solana. BlindPay is out for QR.
- **On/off-ramp**: Manteca or BlindPay, decided by P05 quotes and UX. BlindPay's exact-amount + CUIT matching makes typos strand funds until manual support; Manteca's named per-user CVU is friendlier.
- **Pollar**: only if it confirms ARS on Solana (its README does not list it today).

## POC acceptance (P05a Pollar, P05b Manteca, P05c BlindPay)

1. Quote ARS → USDC and USDC → ARS for USD 10 and USD 100; record spread, fees and quote validity.
2. Complete KYC for a test user and record the screens and data required.
3. Deposit lands on a plain Solana address; withdrawal starts from it.
4. Delivery to and withdrawal from a smart-account PDA (feeds ADR-001, P06).
5. Webhooks: authenticity, duplicates and out-of-order events map to our internal ramp states.
6. Pay an AR QR 3.0 code from USDC (Manteca, Ripio).
7. Manteca: is the Solana deposit address static or per deposit (docs contradict each other)? Are SPL transfers inside a multi-instruction transaction credited? Lock TTL? Refund destination and asset? Get written confirmation.
8. Time the just-in-time flow end to end: deposit confirmed → lock executed → merchant settled.

## Consequences

The ramp lives behind the ramp adapter (`docs/plan/PROJECT_PLAN.md` §5), so a second partner can be added without changing the app.
