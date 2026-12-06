# SPEC-PAY: Send, receive and QR payments

| Field | Value |
|---|---|
| Spec ID prefix | `PAY` |
| Status | P2P send/receive and Solana Pay QR: **Decided** (PROJECT_PLAN §3). AR QR 3.0 merchant payment: **Proposed** design (`qr-payment-and-round-up.md`), partner **Open** (ADR-003, P05b/P05d). Alias system: **Open**. |
| Phase | MVP |
| Related specs | [05 Round-up](05-round-up.md), [06 Fiat ramp](06-fiat-ramp.md), [08 Fees](08-fees-and-sponsorship.md), [09 Signing guard](09-signing-guard-and-session.md), [10 Backend platform](10-backend-platform.md) |

## 1. Purpose

Let users move money: send USDC to another user by alias or contact, receive, pay or charge with a Solana Pay QR, and pay Argentine merchant QR codes (QR 3.0) where the merchant receives pesos.

## 2. Status and decision context

| Topic | Status | Source |
|---|---|---|
| Send and receive USDC between users (alias or contact) | Decided | PROJECT_PLAN §3 |
| Solana Pay QR to pay and to charge | Decided | PROJECT_PLAN §3 |
| `@solana/kit` + Solana Pay `reference` keys; no hand-rolled stack | Decided | research README §2 item 2; HANDOFF "Key technical conclusions"; cosmos-pay-deep-dive §K #2 |
| Consumer checkout hides network/memo; amount in local currency + one "Pay" action | Decided (adopted pattern) | PROJECT_PLAN §1 table "What we do not adopt: checkout that shows network/memo"; cosmos-pay-deep-dive §K #12 |
| AR QR 3.0 merchant payment via partner | **Proposed** design; partner open (Manteca JIT or Ripio Sell-and-Pay; BlindPay has no QR) | `docs/design/qr-payment-and-round-up.md`; ADR-003 "Provisional direction" |
| Alias namespace and resolution | **Open** | not specified beyond "alias or contact" |
| Swaps | Out of scope except USDC↔USDT if needed | PROJECT_PLAN §3 |

## 3. Scope

In scope:

- P2P send of USDC to an alias, a saved contact, or a scanned Solana Pay QR.
- Receive: show the user's own QR / alias; detect incoming transfers.
- Charge: generate a Solana Pay transfer request with a `reference` for a specific amount.
- Pay an AR QR 3.0 merchant code through a ramp partner (composite intent, may include a round-up).

Out of scope (MVP): merchant API, cards, cross-chain pay-in, swaps beyond USDC↔USDT, smart balances "withdraw the gap from savings" (MVP+, PROJECT_PLAN §4).

## 4. Actors

| Actor | Role |
|---|---|
| Payer | Takion user signing the transfer |
| Payee | Another Takion user, any Solana wallet, or an AR merchant (via partner) |
| QR partner | Manteca (QR3 lock → execute, custodial balance funded just in time) or Ripio Sell-and-Pay (per-order deposit address) |
| Fee sponsor | Pays SOL fee and ATA rent (SPEC-FEE) |
| Takion backend | Builds/validates intents, detects payments, reconciles |

## 5. Requirements

### 5.1 P2P send and receive

| ID | Requirement | Source |
|---|---|---|
| PAY-001 | The user MUST be able to send USDC to another user identified by alias or contact. | PROJECT_PLAN §3 |
| PAY-002 | The user MUST be able to receive USDC (show own alias/QR; detect incoming funds). | PROJECT_PLAN §3 |
| PAY-003 | Sends MUST be blocked until the recovery gate is satisfied. | ADR-004; SPEC-REC `REC-040` |
| PAY-004 | Every send MUST be a `Payment` financial intent with a deny-by-default state machine (SPEC-PLT). | PROJECT_PLAN §5 item 1 |
| PAY-005 | Every transaction MUST pass the signing guard for its intent type before the user signs (SPEC-SGD). | PROJECT_PLAN §5b item 2 |
| PAY-006 | The confirmation screen MUST show the fee breakdown and final ARS amount before signing (SPEC-FEE). | PROJECT_PLAN §5b item 1 |
| PAY-007 | Network fees and the recipient's token-account rent MUST be sponsored (user needs no SOL). | PROJECT_PLAN §3; research README §2 item 3 |
| PAY-008 | Incoming payments MUST raise a `FundsReceived` domain event. | PROJECT_PLAN §5 item 2 |
| PAY-009 | **Proposed (not decided):** an alias SHOULD resolve server-side to exactly one plain Solana address of a Takion user, and the confirmation screen SHOULD show the payee's display name. Rationale: needed to implement PAY-001; Cosmos Pay maps aliases to up to 20 addresses (cosmos-pay-deep-dive §F.1), which we do not adopt without a decision. | gap |
| PAY-010 | Transfers to an off-curve (PDA) address entered manually MUST be warned against or blocked, because "receiving to the wrong derived address can lose funds". | ADR-001 "UX" |

### 5.2 Solana Pay QR (pay and charge)

| ID | Requirement | Source |
|---|---|---|
| PAY-020 | A charge MUST be a Solana Pay transfer request with a fresh `reference` public key per intent (`solana:<recipient>?amount=…&spl-token=<mint>&reference=<key>`). | cosmos-pay-deep-dive §D "Link format", "Identification"; §K #2 |
| PAY-021 | Payment detection MUST verify like Solana Pay `validateTransfer`: reference in account keys, transaction success, destination balance delta equals the amount exactly. Extra instructions in the payer's transaction are allowed. | cosmos-pay-deep-dive §D "Verification"; qr-payment-and-round-up §5 table |
| PAY-022 | A `SUCCEEDED`/confirmed state MUST require on-chain evidence (signature + balance delta), never only a webhook. | qr-payment-and-round-up §3 rule 1 |
| PAY-023 | Scanning a Solana Pay QR to pay MUST show amount in ARS and one "Pay" action; network, mint and memo stay hidden. | PROJECT_PLAN §1; cosmos-pay-deep-dive §K #12 |
| PAY-024 | Detection for the MVP MUST use polling (or a provider webhook) **plus** periodic reconciliation by `getSignaturesForAddress`. | research README §2 item 7; benchmarks §4.7; cosmos-pay-deep-dive §K #3 |

### 5.3 AR QR 3.0 merchant payment (composite intent)

| ID | Requirement | Source |
|---|---|---|
| PAY-040 | A merchant QR payment MUST be a `QrPaymentIntent` with a payment leg and a round-up leg, each with its own deny-by-default state machine. | qr-payment-and-round-up §3 |
| PAY-041 | `MERCHANT_SETTLED` MUST require the partner's settled status **and** reconciliation of our order ID. | qr-payment-and-round-up §3 rule 2 |
| PAY-042 | Transitions MUST be compare-and-swap; duplicate or out-of-order partner webhooks are no-ops. | qr-payment-and-round-up §3 rule 3 |
| PAY-043 | Each intent MUST have an idempotency key; a replay with a different payload returns 409. | qr-payment-and-round-up §3 rule 4 |
| PAY-044 | When the quote expires before the user signs, the app MUST rebuild the quote and show the new ARS amount; it MUST never auto-sign at a new rate. | qr-payment-and-round-up §4 |
| PAY-045 | When the on-chain transaction fails, the payment leg MUST go to `FAILED` (round-up `NONE`) and retry MUST be safe with a fresh blockhash and the **same** intent. | qr-payment-and-round-up §4 |
| PAY-046 | While the merchant payment is pending, the app MUST show "payment in progress" and alert after the partner's SLA. | qr-payment-and-round-up §4 |
| PAY-047 | A refund in a different asset or amount MUST go to `REQUIRES_REVIEW` and MUST never auto-close. | qr-payment-and-round-up §4 |
| PAY-048 | With Manteca, the user's transaction MUST deposit exactly the locked stablecoin amount ("just in time"); the backend executes the lock after the deposit is credited, so money sits at Manteca only for the seconds between deposit and execution. | ADR-003 "Custody consequence"; qr-payment-and-round-up §5b |
| PAY-049 | With Manteca, refunds that land in the custodial Manteca balance MUST be withdrawn back to the user's wallet by our backend, through states `REFUND_IN_PARTNER_BALANCE → REFUND_WITHDRAWING → REFUNDED`, and the user MUST see that state. | ADR-003 "Custody consequence"; qr-payment-and-round-up §5b |
| PAY-050 | BlindPay MUST NOT be used for QR payments (no AR QR product). | ADR-003 "Findings" table; qr-payment-and-round-up §5b |
| PAY-051 | With a per-order deposit address partner (Ripio), the intent MUST record `depositAddress`, `expiresAt` and the `refundAddress` (our user's wallet). | ADR-003 "Findings" table (Ripio); qr-payment-and-round-up §5b |
| PAY-052 | Partner names MUST NOT appear in user-facing copy (provider-neutral copy). | PROJECT_PLAN §1 table ("provider-neutral copy"); cosmos-pay-deep-dive §K #8 |

## 6. State machine: QR payment leg

From `docs/design/qr-payment-and-round-up.md` §3 and §5b. Partner-specific refund states (`REFUND_IN_PARTNER_BALANCE`, `REFUND_WITHDRAWING`) apply to Manteca only.

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> QUOTED
    QUOTED --> AWAITING_SIGNATURE
    AWAITING_SIGNATURE --> QUOTE_EXPIRED
    AWAITING_SIGNATURE --> SUBMITTED
    SUBMITTED --> FAILED
    SUBMITTED --> ONCHAIN_CONFIRMED
    ONCHAIN_CONFIRMED --> MERCHANT_SETTLED
    ONCHAIN_CONFIRMED --> MERCHANT_FAILED
    ONCHAIN_CONFIRMED --> REQUIRES_REVIEW: timeout, mismatch
    MERCHANT_FAILED --> REFUND_PENDING
    REFUND_PENDING --> REFUNDED
    REFUND_PENDING --> REFUND_IN_PARTNER_BALANCE: Manteca
    REFUND_IN_PARTNER_BALANCE --> REFUND_WITHDRAWING
    REFUND_WITHDRAWING --> REFUNDED
    REFUND_PENDING --> REQUIRES_REVIEW: different asset or amount
    MERCHANT_SETTLED --> [*]
    REFUNDED --> [*]
    FAILED --> [*]
    QUOTE_EXPIRED --> [*]
```

Notes:

- `QUOTED → AWAITING_SIGNATURE` and `QUOTE_EXPIRED` handling: a new quote creates a new `QUOTED` state on the same intent or a new intent; **Proposed (not decided):** re-quote on the same intent with a version counter, because the design says "rebuild the quote" without saying which.
- "Quote expires between signing and landing" is partner-specific (settle at new rate, reject, or refund); P05 maps it (qr-payment-and-round-up §4).
- `REFUND_PENDING → REFUND_IN_PARTNER_BALANCE` placement is inferred from §5b ("add state ... → `REFUNDED`"); the exact entry edge is not drawn in the design.

## 7. Data model: QrPaymentIntent (Proposed field list)

Fields marked "source" are named in the sources; types are Proposed.

| Field | Type | Source |
|---|---|---|
| `intentId` | UUID | — |
| `idempotencyKey` | string | qr-payment §3 rule 4 |
| `paymentState` | enum (§6) | qr-payment §3 |
| `roundUpState` | enum (SPEC-RUP) | qr-payment §3 |
| `partner` | enum `manteca` \| `ripio` | ADR-003 |
| `partnerOrderId` / lock id | string | qr-payment §3 rule 2 ("our order ID") |
| `qrPayload` | string (raw QR) | ADR-003 Manteca `payment-locks` "raw QR" |
| `amountArs` | integer minor units | — |
| `amountUsdcAtomic` | integer | PROJECT_PLAN §5 item 6 |
| `quoteExpiresAt` | timestamp | qr-payment §4, §6 |
| `depositAddress` | base58 (Ripio) | ADR-003 Ripio |
| `refundAddress` | base58 | ADR-003 Ripio |
| `txSignature` | string | qr-payment §3 rule 1 |
| `feeBreakdown` | object (SPEC-FEE) | PROJECT_PLAN §5b item 1 |
| `version` | integer | for compare-and-swap (qr-payment §3 rule 3) |

## 8. Error and edge cases

| Case | Behaviour | Source |
|---|---|---|
| Quote expires before signing | Rebuild quote, show new ARS, never auto-sign | qr-payment §4 |
| On-chain failure | Nothing moves; `FAILED`; retry with same intent | qr-payment §4 |
| Merchant pending long | "payment in progress"; alert after SLA | qr-payment §4 |
| Merchant fails, refund arrives | `REFUNDED`; round-up default KEPT (SPEC-RUP) | qr-payment §4 |
| Refund different asset/amount | `REQUIRES_REVIEW`, never auto-close | qr-payment §4 |
| Partner rejects multi-instruction tx | Round-up falls back to `DEFERRED` | qr-payment §4, §5 |
| Duplicate/out-of-order webhooks | No-op | qr-payment §3 rule 3 |
| Insufficient balance for payment + round-up | Drop the round-up first | qr-payment §4 |

## 9. Acceptance criteria

- **AC-PAY-1** Given a charge QR with a reference, when a payer's transaction transfers exactly the amount to the destination and includes the reference, then the intent becomes confirmed only after the on-chain balance delta is verified.
- **AC-PAY-2** Given a QR payment quote that expired before signing, when the user returns to the confirmation, then a new quote with the new ARS amount is shown and nothing is signed automatically.
- **AC-PAY-3** Given a QR payment intent and the same Idempotency-Key with a different amount, when it is submitted, then the API answers 409.
- **AC-PAY-4** Given a partner webhook "settled" received twice, when processed, then the second one changes nothing.
- **AC-PAY-5** Given a Manteca refund credited to the partner balance, when the backend withdraws it, then the user sees the refund state until `REFUNDED`.
- **AC-PAY-6** Given a user without a recovery method, when they try to send to an alias, then the send is blocked.

## 10. Open questions

| # | Question | Decided by |
|---|---|---|
| Q1 | QR partner: Manteca (JIT, custodial seconds) or Ripio (deposit address, Solana unconfirmed) | ADR-003; P05b, P05d |
| Q2 | Does Manteca credit SPL transfers inside a multi-instruction transaction? Static or per-deposit address? Lock TTL? Refund destination/asset? | ADR-003 acceptance item 7 (P05b) |
| Q3 | Alias format, uniqueness and whether non-Takion addresses can be saved as contacts | User / product |
| Q4 | Partner SLA for merchant settlement (drives PAY-046 alert) | P05b timing (ADR-003 acceptance item 8) |
| Q5 | Polling vs Helius webhooks for MVP detection | ADR-008 |

## 11. Sources

- `docs/plan/PROJECT_PLAN.md` §1, §3, §4, §5, §5b
- `docs/design/qr-payment-and-round-up.md` §1–§6
- `docs/adr/ADR-003-fiat-ramp-partner.md` "Findings from primary docs", "Custody consequence", "Provisional direction"
- `docs/adr/ADR-001-account-architecture.md` "Why these scores" (UX)
- `docs/research/cosmos-pay-deep-dive.md` §C.1, §C.2, §D, §F.1, §K
- `docs/research/benchmarks-and-solana-infra.md` §4.7
