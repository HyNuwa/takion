# SPEC-BAL: Home and balances

| Field | Value |
|---|---|
| Spec ID prefix | `BAL` |
| Status | **Decided** (PROJECT_PLAN §3, §5); rate source and refresh policy **Open** |
| Phase | MVP |
| Related specs | [07 Savings](07-savings-and-goals.md), [10 Backend platform](10-backend-platform.md) (projections, reconciliation) |

## 1. Purpose

Show the user one clear picture of their money: a total in Argentine pesos, split into **available** (spendable) and **saving** (in the yield venue), honest about the exchange rate used and about pending operations.

## 2. Status

| Topic | Status | Source |
|---|---|---|
| Ledger unit is USDC on Solana; displayed in local currency | Decided | PROJECT_PLAN §1; `docs/research/README.md` §2 item 1 |
| Home shows total in ARS with the rate's source and time | Decided | PROJECT_PLAN §3 |
| Split into available and saving | Decided | PROJECT_PLAN §3 |
| Balances are projections, not a second ledger; integer atomic units | Decided | PROJECT_PLAN §5 item 6 |
| Goal progress visible on Home | Decided | PROJECT_PLAN §3b "Progress" |
| ARS rate provider and refresh interval | **Open** | not in sources |
| USDT support | **Open** ("swaps beyond USDC↔USDT if needed" out of scope; assets question open) | PROJECT_PLAN §3; research README §4 Q5 |

## 3. Scope

In scope: total balance, available, saving, rate disclosure, goal progress summary, pending-operation indicators, activity list entry point.

Out of scope: multiple assets beyond USDC (unless decided), charts, cards, tax reports.

## 4. Definitions

| Term | Definition | Source |
|---|---|---|
| Available | USDC in the user's own token account (ATA) that can be spent | PROJECT_PLAN §3, §4 "Smart balances" |
| Saving | Value of the user's position in the allowlisted yield venue(s) | PROJECT_PLAN §3 |
| Total | Available + saving | PROJECT_PLAN §3 |
| Projection | A view computed from chain and provider state and reconciled against them; never an independent ledger | PROJECT_PLAN §5 item 6 |

## 5. Requirements

| ID | Requirement | Source |
|---|---|---|
| BAL-001 | Home MUST show the total balance in ARS. | PROJECT_PLAN §3 |
| BAL-002 | Every ARS amount derived from USDC MUST show the rate's **source and time**. | PROJECT_PLAN §3 "with source and time of the rate" |
| BAL-003 | Home MUST split the total into **available** and **saving**. | PROJECT_PLAN §3 |
| BAL-004 | All amounts MUST be stored and computed as integer atomic units (USDC has 6 decimals); conversion to display units happens only at presentation. | PROJECT_PLAN §5 item 6; `docs/research/benchmarks-and-solana-infra.md` §4.5 (USDC 6 decimals) |
| BAL-005 | Available, saving and goals MUST be projections reconciled against chain and provider state. | PROJECT_PLAN §5 item 6 |
| BAL-006 | Home MUST show savings progress (overall and per goal). | PROJECT_PLAN §3b "Progress" |
| BAL-007 | The UI MUST NOT show network, token or gas jargon in normal flows. | PROJECT_PLAN §1 |
| BAL-008 | Copy MUST NOT present USDC as a bank deposit in dollars. | PROJECT_PLAN §3b "Honesty" |
| BAL-009 | When an external MWA wallet is active, the balance MUST be labelled with its source and never merged unlabelled with another wallet. | ADR-002 "UI" |
| BAL-010 | Funds in transit (e.g. a QR payment with the partner, a round-up "saved, pending purchase", a refund in a partner balance) MUST be visible with their state, not silently dropped from or added to available. | `docs/design/qr-payment-and-round-up.md` §4, §5b; ADR-003 "Custody consequence" ("the user must see that state") |
| BAL-011 | **Proposed (not decided):** when the rate is older than a threshold or unavailable, Home SHOULD show the USD (USDC) amount with a "rate unavailable" note rather than a stale ARS value. Rationale: BAL-002 requires the time; a threshold value is not in the sources. | gap |
| BAL-012 | **Proposed (not decided):** the saving amount SHOULD be computed from the receipt-token balance times the venue's exchange rate read on-chain at display time. Rationale: required by REC-070 receipt-token model; exact formula depends on ADR-005 venue. | ADR-007 "Venue constraint"; ADR-005 pending |

## 6. Data model: balance snapshot (Proposed)

| Field | Type | Constraint |
|---|---|---|
| `walletAddress` | base58 | |
| `availableAtomic` | integer (u64) | USDC atomic units |
| `savingAtomic` | integer (u64) | USDC-equivalent atomic units |
| `pendingOutAtomic` | integer | sum of intents in non-terminal outbound states |
| `rate.arsPerUsd` | decimal string | never a float in storage |
| `rate.source` | string | provider name shown to the user only as a generic source label (see NFR-COPY) |
| `rate.asOf` | timestamp | displayed to the user |
| `computedAt` | timestamp | |

## 7. Acceptance criteria

- **AC-BAL-1** Given 10.000000 USDC available and 5.000000 USDC saving and a rate, when Home renders, then the total, available and saving appear in ARS with the rate source and timestamp.
- **AC-BAL-2** Given a QR payment in `ONCHAIN_CONFIRMED` awaiting merchant settlement, when Home renders, then the amount is shown as "payment in progress", not as available.
- **AC-BAL-3** Given any balance computation, when amounts are summed, then no floating-point type is used.

## 8. Open questions

| # | Question | Decided by |
|---|---|---|
| Q1 | Which ARS rate source (ramp partner quote, market feed) and how often it refreshes | ADR-003 (partner) / ADR-008 |
| Q2 | Show USD as a secondary figure? | User (product) |
| Q3 | USDC only or USDC + USDT | research README §4 Q5 |

## 9. Sources

- `docs/plan/PROJECT_PLAN.md` §1, §3, §3b, §4, §5
- `docs/adr/ADR-002-signing-provider.md` "UI"
- `docs/adr/ADR-003-fiat-ramp-partner.md` "Custody consequence"
- `docs/design/qr-payment-and-round-up.md` §4, §5b
- `docs/research/benchmarks-and-solana-infra.md` §4.5
