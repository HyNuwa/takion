# QR payment with round-up: states, failures and refunds

Last updated: 2026-11-28. Status: **design proposal**; provider-specific rows are confirmed by P05/P14.

## 1. The problem

A QR payment has two settlement layers:

1. **On-chain leg**: the user's USDC moves to the ramp partner (for example to a per-order deposit address). Solana makes this atomic: all instructions in the transaction succeed or none do.
2. **Fiat leg**: the partner converts and pays the merchant in ARS over Transferencias 3.0. This happens later, off-chain, and can fail.

A round-up instruction in the same Solana transaction is atomic with leg 1 only, **never with leg 2**. So the round-up can be saved while the merchant payment is still pending, or after it failed.

## 2. Principle

The round-up never leaves the user's ownership: it goes into the user's own savings position. So a failed fiat leg can never *lose* the round-up. The question is only what the product does with it: keep it or undo it.

## 3. Composite intent

`QrPaymentIntent` has two legs with their own deny-by-default state machines (Cosmos Pay pattern, `docs/research/cosmos-pay-deep-dive.md` §C.1).

Payment leg:

```text
DRAFT → QUOTED → AWAITING_SIGNATURE → SUBMITTED → ONCHAIN_CONFIRMED → MERCHANT_SETTLED
                     │                    │               │
                     └→ QUOTE_EXPIRED      └→ FAILED       ├→ MERCHANT_FAILED → REFUND_PENDING → REFUNDED
                                                          └→ REQUIRES_REVIEW (timeout, mismatch)
```

Round-up leg:

```text
NONE | INCLUDED (same tx) | DEFERRED (separate tx after ONCHAIN_CONFIRMED)
INCLUDED/DEFERRED → SAVED → KEPT | REVERSED
```

Rules:

1. `SUCCEEDED` states always need on-chain evidence (signature + balance delta), never only a webhook.
2. `MERCHANT_SETTLED` needs the partner's settled status **and** reconciliation of our order ID.
3. Transitions are compare-and-swap; duplicate or out-of-order partner webhooks are no-ops.
4. Idempotency key per intent; a replay with a different payload returns 409.

## 4. Failure cases

| Case | What happens on-chain | Product behaviour |
|---|---|---|
| Quote expires before the user signs | Nothing | Rebuild the quote; show the new ARS amount; never auto-sign at a new rate |
| Quote expires between signing and landing | Depends on the partner: settle at a new rate, reject, or refund | Mapped per partner (P05). If refunded: payment leg → `REFUND_PENDING`; round-up stays `SAVED` |
| Not enough balance for payment + round-up | We build the transaction | **Drop the round-up first**; the payment has priority. Never fail a purchase because of a round-up |
| Transaction fails on-chain | Nothing moves (atomic) | Payment `FAILED`, round-up `NONE`; safe to retry with a fresh blockhash and the same intent |
| Merchant payment pending for long | USDC with partner, round-up saved | Show "payment in progress"; round-up visible as "saved, pending purchase"; alert after the partner's SLA |
| Merchant payment fails, refund arrives | Partner returns USDC (address and asset per partner) | Payment `REFUNDED`. Round-up: **default KEPT**, with a one-tap "undo round-up" that withdraws it to available |
| Refund arrives in a different asset or amount | Partner rules | `REQUIRES_REVIEW`; never auto-close |
| Partner rejects the transaction shape | — | Fall back to `DEFERRED` round-up (§5) |

Why the default is KEPT: it is the user's own money, already in their savings, and reversing costs a transaction and withdrawal risk (utilization pauses). The user can undo it. Copy example: "We kept 0.60 USD from your cancelled payment in your savings. Move it back?"

## 5. Extra instructions: must be confirmed per partner

The round-up only fits in the same transaction if the partner detects payment by **watching a deposit address or reference** and not by requiring a transaction it built and signed as-is.

| Partner payment model | Same-transaction round-up? |
|---|---|
| Per-order deposit address, balance watched | Likely yes, if the partner matches the received amount, not the transaction shape |
| Solana Pay transfer request with `reference` | Yes; `validateTransfer` checks the reference and the destination delta, extra instructions are allowed |
| Partner returns an unsigned transaction to sign as-is | No; use `DEFERRED` |
| Partner requires exact single-instruction transfers or a memo position | Verify; otherwise `DEFERRED` |

`DEFERRED` mode: after `ONCHAIN_CONFIRMED`, build a second transaction with the round-up. It needs a second signature. With Para this may need a second confirmation (P02 must check whether two signatures can be requested in one user approval). With MWA it is a second wallet prompt, so for MWA users batch round-ups into the next user-signed action instead.

Also check per transaction: size under 1,232 bytes with fee payer, payment and yield-venue deposit (address lookup tables if needed), and compute limits (P14).

## 5b. Provider findings (2026-11-28, see ADR-003)

- **Manteca**: the QR payment itself is an **API call** (lock → execute) that debits a custodial Manteca balance. No on-chain transaction is tied to the QR execution. So the round-up goes in the **funding** transaction (USDC deposit to Manteca + round-up deposit into the yield venue), and the QR execution runs after the deposit is credited. That removes the extra-instruction risk from the payment itself; only the deposit detection must accept a multi-instruction transaction (P05b item 7). Refunds probably return to the Manteca balance: add state `REFUND_IN_PARTNER_BALANCE` → `REFUND_WITHDRAWING` → `REFUNDED`.
- **BlindPay**: no AR QR product. Its Solana payout uses a BlindPay-prepared delegation transaction that BlindPay screens; treat it as "sign as-is" until proven otherwise, so round-ups use `DEFERRED` with BlindPay.
- **Ripio Sell-and-Pay**: per-order deposit address with `refundAddress` matches the "deposit address, balance watched" row above, if Solana is supported.

## 6. What P05 and P14 must record

- The partner's payment detection model and whether a transaction with an extra deposit instruction is accepted.
- Quote validity, the late-payment rule, the refund address and asset, partner timeouts.
- Webhook events and how each maps to the states above.
