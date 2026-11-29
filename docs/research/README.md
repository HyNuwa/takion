# Takion — research index (LATAM stablecoin payments/savings on Solana, "invisible Web3")

Cut-off: 2026-11-27. Audience: the planning agent that will organize the new project.
Read this file first, then open the detailed reports only for the section you need.

| File | Scope | Evidence base |
|---|---|---|
| [cosmos-pay-deep-dive.md](cosmos-pay-deep-dive.md) | Cosmos Pay (cosmospay.lat), the main inspiration: stack, domain model, Solana implementation, wallet, UX, DX/AX, business, gaps, reuse/avoid list | 12 public repos read at pinned SHAs + official pages |
| [benchmarks-and-solana-infra.md](benchmarks-and-solana-infra.md) | Sprouts, Vaquita, Conta.vc; Solana infra (Kora, wallets, smart accounts, kit, stablecoins, yield, indexing); LATAM ramps; regulation; stack options with cost | Public repos (Sprouts, Vaquita), terms/docs, DefiLlama, vendor pricing pages |

Evidence labels in both reports: Confirmed (primary) / Company claim / Inference / Unverified. Treat the original Downloads reports as superseded where the correction tables disagree.

## 1. What the benchmarks actually are

| | Cosmos Pay | Sprouts | Vaquita | Conta.vc |
|---|---|---|---|---|
| Job | Merchant payments API + wallet | Auto-savings via round-ups | Gamified commitment savings | BRL payments account over Pix |
| Chain | Stellar-first; Solana bolted on | Solana | Stellar (Base shut down) | **Base** (not Solana) |
| Invisible-Web3 lever | Wallet (passkey PRF vault, biometrics, backups) + "no provider names" copy rule; checkout still shows network/address/memo | Bounded delegation ("leash") so no daily signing; server pays planting fees | Pollar passkey wallet; Privy + gas sponsorship on Base | Privy passkeys; no crypto vocabulary; fees "may" be sponsored |
| Fiat | BlindPay, El Dorado (P2P), Koywe | None | Anclap SEP-24 (~3%) | Woovi Pix + Avenia (BRLA) |
| Verifiable traction | Tiny (46 extension users, ~250 SDK downloads/week) | Hackathon win; no public user counts | TVL $28.3k | No public metrics |

Takeaway: nobody combines **Solana + local fiat rail + passkeys + sponsored fees + habit mechanics**. That gap is the opportunity.

## 2. Converged recommendations (both reports agree)

1. **Solana-only, USDC as ledger unit, local currency on screen.** Local stablecoins on Solana are illiquid; skip 36-network scope.
2. **`@solana/kit` + Solana Pay reference keys**, not Cosmos Pay's hand-rolled RPC/serializers.
3. **Sponsor fees and ATA rent** (Kora v3 self-hosted with a locked policy, or vendor sponsorship). This is Cosmos Pay's biggest Solana gap: a USDC-only user cannot pay there.
4. **Passkeys with mandatory recovery** (≥2 methods). Avoid Conta's "no recovery".
5. **Bounded delegation for automation** (Subscriptions program + small value-invariant program, Sprouts-style), upgrade authority on multisig + timelock.
6. **Backend patterns from Cosmos Pay to reuse as spec**: deny-by-default payment-intent state machine, Idempotency-Key with request match, durable webhook outbox with Stripe-style `t=,v1=` HMAC, Postgres-only infra for MVP, generated OpenAPI gated in CI.
7. **Payment detection**: polling for MVP → Helius webhooks + periodic reconciliation.
8. **Stablecoin sandwich via a licensed partner** that runs KYC (Manteca — CNV PSAV No. 21 — or BlindPay with sandbox). Do not hold fiat.
9. **Agent-ready DX from day one**: `llms.txt`, per-page Markdown, OpenAPI, MCP server, SKILL.md.
10. **Decide the license up front** (Cosmos Pay core repos ship none).

## 3. Stack options (cost detail in benchmarks report §7.2)

| Option | Wallet / gas | ~Cost @500 MAU | ~Cost @5k MAU | Main tradeoff |
|---|---|---|---|---|
| A. Embedded wallet | Privy or Para; vendor sponsorship or Kora | $110–410 | $0.6k–3.6k | Fastest; per-MAU/signature cost cliffs, key vendor lock-in |
| B. Passkey smart wallet | Swig or Squads Smart Account (secp256r1) + self-hosted Kora | $130–170 + audit/eng | $0.2k–1.2k | Cheapest at scale; you own paymaster security |
| C. Managed accounts | Squads Grid | $49–550 | $0.6k–1.1k | Least engineering; no LATAM ramps included |

Avoid Turnkey for frequent automated signing (per-signature pricing).

## Evidence hierarchy (normative, 2026-11-28)

When sources conflict, the higher level wins. Every claim in ADRs and design docs carries its level.

1. Source code verified with file, lines and commit.
2. Executed, reproducible tests (POC results).
3. Official technical documentation.
4. Vendor commercial claims.
5. External research reports.
6. Inferences and hypotheses pending validation.

Secondary, **partially incorrect and non-normative** references: `cosmos-pay-competitive-report.es.md` (13 errata in its header) and `wallets-smart-accounts-pollar.es.md` (unverified claims, automation over-weighted). Use them for ideas only.

## 4. Open product decisions (must be answered before planning)

Decision log:
- 2026-11-28 — Core job first: **payments account** (savings habit deferred). User answer: "Payments account".
- 2026-11-28 — Audience: **people** (consumer account). User answer: "People (Conta-like)".
- 2026-11-28 — First corridor: **Argentina**. User answer: "argentina".
- 2026-11-28 — Platform: **native Expo** (iOS + Android). User answer: "Expo,dale".
- 2026-11-28 — **Vision corrected**: payments and savings are equal MVP pillars (supersedes "payments first"). Inspirations: Cosmos Pay first, Vaquita second. Para is the provisional signer; account architecture open. See `docs/plan/PROJECT_PLAN.md` and `docs/adr/`.
- 2026-11-28 — A1 accepted as initial architecture, A3 as possible evolution; MWA/Seed Vault kept as alternative signer; Vaquita-style savings integral to MVP. Research results recorded in ADR-003, ADR-004, ADR-007 and `docs/design/qr-payment-and-round-up.md`.
- Added source: `cosmos-pay-competitive-report.es.md` (Spanish, user-supplied deep research on beating Cosmos Pay; 13 errata against code-verified findings listed in its header; code-verified docs win).
- Added source: `wallets-smart-accounts-pollar.es.md` (Spanish, user-supplied, unverified claims; its matrix over-weights automation, see ADR-001).

1. ~~**Core job first**: payments account / merchant payments, or savings habit?~~ Decided: payments account for **people** (Conta-like consumer account, not merchant collection).
2. **First corridor**: Argentina (ARS, CVU/QR 3.0) or Brazil (Pix)?
3. **Custody posture**: embedded vendor (A/C) or on-chain passkey smart wallet (B)?
4. **Platform**: PWA/web or native Expo (Solana Mobile reach, widgets); iOS at launch?
5. **Assets**: USDC only, or USDC + USDT?
6. **Yield**: at launch or later; which venues; user share?
7. **Revenue**: FX/ramp spread, explicit fee, subscription, or yield share?
8. **Regulatory posture in AR**: fully partner-operated vs own PSAV registration (needs local counsel).

## 5. Known gaps in the evidence

Legal entity / PSAV status of Cosmos Pay; Sprouts user metrics; Vaquita SCF amounts; Swig/Grid per-transaction pricing; BlindPay prices; AlfredPay Bre-B; Ripio and Lemon Solana support; Brazil IOF/eFX details. Kora v3.0.0 (2026-11-25) is newer than its audited commit — re-check before relying on it.

Local source clones used (read-only, nothing executed) live in the session scratchpad, not in this repo.
