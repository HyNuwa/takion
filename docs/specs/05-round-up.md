# SPEC-RUP: Round-up on payments

| Field | Value |
|---|---|
| Spec ID prefix | `RUP` |
| Status | Feature **Decided** for MVP (PROJECT_PLAN §3, §4); state model **Proposed** design (`qr-payment-and-round-up.md`); transaction fit **Open** until P14 |
| Phase | MVP |
| Validated by | P14 (size/compute with sponsorship and venue deposit) — not run; P05b (multi-instruction deposit detection) — not run |
| Related specs | [04 Send/receive/QR](04-send-receive-and-qr.md), [07 Savings](07-savings-and-goals.md), [08 Fees](08-fees-and-sponsorship.md), [09 Signing guard](09-signing-guard-and-session.md) |

## 1. Purpose

When the user pays, round the amount up and move the difference into their own savings position, in the same signed action, without any standing permission. It is the only MVP bridge feature between payments and savings.

## 2. Status

| Topic | Status | Source |
|---|---|---|
| Round-up is an MVP feature; needs no delegation | Decided | PROJECT_PLAN §3, §4 table "Round-up on payments" |
| Round-up never leaves the user's ownership | Decided (principle) | qr-payment-and-round-up §2 |
| Default after a failed merchant payment: KEPT, with one-tap undo | Proposed design | qr-payment-and-round-up §4 |
| Rounding increment (to the next whole ARS? USD?) | **Open** | not in sources |
| Opt-in/opt-out default | **Open** | not in sources |

## 3. Scope

In scope: round-up computation, inclusion in the payment transaction (`INCLUDED`) or a follow-up transaction (`DEFERRED`), keep/undo after failures.

Out of scope: daily batched round-ups via delegation (Phase 2, ADR-007), round-ups on incoming funds (auto-save on receive, Phase 2).

## 4. Requirements

| ID | Requirement | Source |
|---|---|---|
| RUP-001 | When the user pays, the app MUST be able to add a round-up transfer into the user's savings position. | PROJECT_PLAN §4 |
| RUP-002 | The round-up MUST go into the user's **own** savings position (receipt token in the user's ATA); it never leaves the user's ownership. | qr-payment §2; ADR-007 venue constraint |
| RUP-003 | The round-up MUST NOT require a standing permission or delegation; the user's signature of the payment covers it. | PROJECT_PLAN §4 |
| RUP-004 | If balance is insufficient for payment + round-up, the app MUST drop the round-up first; a purchase MUST never fail because of a round-up. | qr-payment §4 |
| RUP-005 | `INCLUDED` mode (same transaction) MUST be used only when the partner detects payment by watching a deposit address or reference, not by requiring a transaction it built and signed as-is. | qr-payment §5 |
| RUP-006 | When the partner returns an unsigned transaction to sign as-is (e.g. BlindPay delegation payout), the round-up MUST be `DEFERRED`. | qr-payment §5, §5b; ADR-003 P05c findings ("round-up stays `DEFERRED`") |
| RUP-007 | With Manteca, the round-up MUST go in the **funding** transaction (USDC deposit to Manteca + round-up deposit into the yield venue); the QR execution runs after the deposit is credited. | qr-payment §5b |
| RUP-008 | `DEFERRED` mode MUST build a second transaction after `ONCHAIN_CONFIRMED` of the payment. | qr-payment §5 |
| RUP-009 | For MWA users, `DEFERRED` round-ups MUST be batched into the next user-signed action instead of a separate wallet prompt. | ADR-002 "Round-up"; qr-payment §5 |
| RUP-010 | A composite transaction MUST stay under 1,232 bytes with fee payer, payment and yield-venue deposit (address lookup tables if needed) and within compute limits; otherwise fall back to `DEFERRED`. | qr-payment §5; PROJECT_PLAN §6 P14 |
| RUP-011 | When the merchant payment fails and a refund arrives, the round-up MUST default to `KEPT` and the app MUST offer a one-tap "undo round-up" that withdraws it to available. | qr-payment §4 |
| RUP-012 | Undo copy MUST follow the example: "We kept 0.60 USD from your cancelled payment in your savings. Move it back?" | qr-payment §4 (verbatim example) |
| RUP-013 | While the merchant payment is pending, the round-up MUST be shown as "saved, pending purchase". | qr-payment §4 |
| RUP-014 | The round-up deposit MUST be checked by the signing guard as part of the payment intent type (allowed programs: token program + allowlisted venue). | PROJECT_PLAN §5b item 2 |
| RUP-015 | A failed on-chain transaction MUST leave the round-up in `NONE` (atomic). | qr-payment §4 |
| RUP-016 | **Proposed (not decided):** the round-up amount SHOULD be shown on the confirmation screen as a separate line next to the fee breakdown, and the user SHOULD be able to switch it off per payment. Rationale: PROJECT_PLAN §5b requires a full breakdown before signing; the toggle is not decided. | gap |

## 5. State machine: round-up leg

```text
NONE | INCLUDED (same tx) | DEFERRED (separate tx after ONCHAIN_CONFIRMED)
INCLUDED/DEFERRED → SAVED → KEPT | REVERSED
```

(qr-payment-and-round-up §3, verbatim.)

```mermaid
stateDiagram-v2
    [*] --> NONE
    [*] --> INCLUDED: same transaction as payment/funding
    [*] --> DEFERRED: separate tx after ONCHAIN_CONFIRMED
    INCLUDED --> SAVED: tx confirmed
    INCLUDED --> NONE: tx failed (atomic)
    DEFERRED --> SAVED: second tx confirmed
    SAVED --> KEPT: merchant settled, or default after refund
    SAVED --> REVERSED: user taps undo
    KEPT --> REVERSED: user taps undo after refund
```

`KEPT → REVERSED` is inferred from "default KEPT, with a one-tap undo"; the design does not draw the edge explicitly.

## 6. Acceptance criteria

- **AC-RUP-1** Given available balance equal to the payment amount, when the user pays, then the payment proceeds without a round-up.
- **AC-RUP-2** Given a partner that requires a prepared transaction signed as-is, when the user pays, then the round-up is `DEFERRED` and not added to the partner's transaction.
- **AC-RUP-3** Given a merchant payment that failed and was refunded, when the user opens the activity, then the round-up shows as kept with a "Move it back?" action; tapping it withdraws the amount to available.
- **AC-RUP-4** Given an MWA user with a pending `DEFERRED` round-up, when they sign their next action, then the round-up is included in that action and no extra prompt appears.
- **AC-RUP-5** Given a composite transaction over 1,232 bytes, when it is built, then the builder falls back to `DEFERRED`.

## 7. Open questions

| # | Question | Decided by |
|---|---|---|
| Q1 | Rounding rule and unit (ARS display vs USDC atomic) | User / product |
| Q2 | Does a composite tx (sponsor + payment + venue deposit) fit? | P14 |
| Q3 | Does Manteca credit a deposit inside a multi-instruction tx? | P05b item 7 |
| Q4 | For R2 Lite, can two signatures (payment + `DEFERRED`) share one biometric prompt? (Design names Para P02 for this question.) | P16 / P02 |
| Q5 | Is a round-up into the venue worth its cost for very small amounts (venue minimums, fees)? | ADR-005 / P07 |

## 8. Sources

- `docs/plan/PROJECT_PLAN.md` §3, §4, §5b, §6 (P14)
- `docs/design/qr-payment-and-round-up.md` §2–§5b
- `docs/adr/ADR-002-signing-provider.md` "Round-up"
- `docs/adr/ADR-003-fiat-ramp-partner.md` P05c findings
- `docs/adr/ADR-007-automation-permissions.md` "Venue constraint"
