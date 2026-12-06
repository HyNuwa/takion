# Takion

Takion is a mobile-first consumer payments + savings account for Argentina (then LATAM) whose balance is USDC on Solana, shown in pesos, with Web3 kept invisible. This file is the project glossary: use these terms in code, issues, tests and docs, and do not drift to the words listed under _Avoid_.

Format per term: definition (one or two sentences), _Avoid_ (synonyms not to use), _Defined in_ (where the repo defines or first uses it), _Related_. Only terms that appear in the repository are listed. Convention: `docs/agents/domain.md`.

---

## Product and balances

**Takion**:
The project and product name, adopted 2026-11-29.
_Avoid_: "the app", "Conta-like wallet" as a name
_Defined in_: `docs/plan/PROJECT_PLAN.md` §2; `odd/tasks/takion-phase1-pocs.md` S1
_Related_: Pillar

**Pillar**:
One of the two equal-weight halves of the MVP: the everyday wallet (payments) and savings with yield.
_Avoid_: "core job" (superseded wording: "payments first, savings later")
_Defined in_: `docs/plan/PROJECT_PLAN.md` §1, §2 (2026-11-28 entry)
_Related_: Bridge feature

**Total balance**:
The user's whole balance shown on Home in ARS, with the source and time of the exchange rate, split into available balance and saving balance.
_Avoid_: "wallet balance", "USDC balance" in UI copy
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3
_Related_: Available balance, Saving balance, Ledger projection

**Available balance**:
The part of the total balance the user can spend, send or withdraw right now.
_Avoid_: "checking", "wallet funds", "liquid"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3, §4 ("Smart balances")
_Related_: Saving balance, Smart balances

**Saving balance**:
The part of the total balance placed in an allowlisted savings venue, earning a variable yield.
_Avoid_: "vault", "deposit", "staked", "earn position" in UI copy
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3, §3b
_Related_: Savings venue, Goal, Round-up

**Goal**:
A named target (name, amount, optional date) shown as a progress bar; in the MVP it is a label over the saving balance, not a segregated on-chain account.
_Avoid_: "pot", "sub-account", "bucket" (for goals), "vault"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3, §3b
_Related_: Saving balance, Milestone

**Milestone**:
A celebrated goal progress point (25 / 50 / 75 / 100%); with streaks, the MVP's only gamification. No money-based penalties.
_Avoid_: "reward" (rewards are money; milestones are not)
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3b
_Related_: Streak, Goal

**Streak**:
A count of consecutive saving weeks shown as gamification.
_Avoid_: "commitment" (commitment terms are not in the MVP)
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3b
_Related_: Milestone

**Flexible savings**:
Savings the user can deposit into and withdraw from at any time, with yield shown as "variable, not guaranteed" plus the rate's date and source.
_Avoid_: "fixed-term", "guaranteed yield", "APY" without explanation
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3, §3b
_Related_: Savings venue, Utilization pause

**Round-up**:
The small extra amount added to a payment and moved into the user's own saving balance, signed together with the payment so no standing permission is needed. The only bridge feature in the MVP.
_Avoid_: "spare change", "tip", "cashback"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3, §4; `docs/design/qr-payment-and-round-up.md`
_Related_: Round-up leg, Composite intent, Bridge feature

**Bridge feature**:
A feature that links the payments and savings pillars (round-up, rewards into savings, goals linked to purchases, smart balances, auto-save on receive, recurring auto-save, AI agent).
_Avoid_: "integration feature"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §4
_Related_: Round-up, Delegation

**Smart balances**:
MVP+ behaviour: if a payment exceeds the available balance, the app offers to withdraw the gap from savings in the same flow with one signature.
_Avoid_: "overdraft"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §4
_Related_: Available balance, Saving balance

**Auto-save on receive / Recurring auto-save**:
Phase 2 bridge features that move money into savings without a per-transaction signature, which therefore need a capped delegation.
_Avoid_: "autopilot", "subscription" (reserved for the Subscriptions program)
_Defined in_: `docs/plan/PROJECT_PLAN.md` §4; `docs/adr/ADR-007-automation-permissions.md`
_Related_: Delegation, Leash, Subscriptions program

**Corridor**:
A country plus its local fiat rail; Argentina (ARS) is the first corridor.
_Avoid_: "market", "region" when meaning the rail
_Defined in_: `docs/plan/PROJECT_PLAN.md` §2; `docs/HANDOFF.md`
_Related_: Ramp, CVU, QR 3.0

**Invisible Web3**:
The product rule that normal flows show no seed phrases, gas, network names or token jargon.
_Avoid_: "gasless" as a synonym (gasless is one mechanism of it)
_Defined in_: `docs/HANDOFF.md` "Goal"; `docs/plan/PROJECT_PLAN.md` §1
_Related_: Sponsored fees, Plain naming

**Plain naming**:
The copy rule: "Add money", "Save", "recovery words", "backup file"; never "private key", "seed", "deposit to vault", "PDA" or unexplained "APY" in normal flows.
_Avoid_: the forbidden words themselves
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3b, §5b item 4
_Related_: Recovery words, Backup file

---

## Money units and assets

**USDC**:
Circle's USD stablecoin (legacy SPL Token, 6 decimals); Takion's ledger unit, displayed in ARS.
_Avoid_: "dollars" in copy without saying it is not a bank deposit; "digital dollars"
_Defined in_: `docs/research/benchmarks-and-solana-infra.md` §4.5; `docs/plan/PROJECT_PLAN.md` §1, §3b
_Related_: Atomic units, USDT, USDB

**USDT**:
Tether's stablecoin on Solana; only in scope as a possible USDC↔USDT swap. Whether to support it is open.
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3; `docs/research/README.md` §4 item 5
_Related_: USDC

**USDB**:
BlindPay's test token on `solana_devnet` development instances; its devnet mint address is not published. Never a product asset.
_Avoid_: treating it as USDC in tests of production pricing
_Defined in_: `research/pocs/p05c-blindpay/RESULTS.md` §3; `docs/adr/ADR-003-fiat-ramp-partner.md` "P05c findings"
_Related_: Development instance

**ARS**:
Argentine peso; the display currency and the fiat side of every Argentine ramp.
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3
_Related_: Corridor, Ramp

**Atomic units**:
Integer amounts in the token's smallest unit (bigint), used for every amount; floats are never used.
_Avoid_: "decimal amount", float math
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 6; `research/pocs/p05c-blindpay/src/quotes.ts`; `research/pocs/p05a-pollar/src/quote.ts`
_Related_: Quote

---

## Intents and state machines

**Financial intent**:
The core domain object: one user operation (`Payment`, `Receive`, `SavingsDeposit`, `SavingsWithdraw`, `RampIn`, `RampOut`, `Swap`) with its own deny-by-default state machine.
_Avoid_: "transaction" (a Solana transaction is one artifact of an intent), "order" (a partner's object)
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 1
_Related_: Payment intent, Composite intent, Deny-by-default

**Payment intent**:
The Cosmos Pay pattern Takion reuses: a payment record that moves only through declared state transitions.
_Avoid_: "checkout", "invoice"
_Defined in_: `docs/research/cosmos-pay-deep-dive.md` §C.1; `docs/HANDOFF.md` "Key technical conclusions"
_Related_: Financial intent

**Composite intent**:
An intent with more than one leg, each with its own state machine, such as payment + round-up in one transaction.
_Avoid_: "batch"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 1; `docs/design/qr-payment-and-round-up.md` §3
_Related_: QrPaymentIntent, Payment leg, Round-up leg

**QrPaymentIntent**:
The composite intent for paying an Argentine QR code: a payment leg plus a round-up leg.
_Defined in_: `docs/design/qr-payment-and-round-up.md` §3
_Related_: QR 3.0, Just-in-time funding

**Payment leg**:
The QR payment's state machine: `DRAFT → QUOTED → AWAITING_SIGNATURE → SUBMITTED → ONCHAIN_CONFIRMED → MERCHANT_SETTLED`, with branches `QUOTE_EXPIRED`, `FAILED`, `MERCHANT_FAILED → REFUND_PENDING → REFUNDED`, `REQUIRES_REVIEW`.
_Defined in_: `docs/design/qr-payment-and-round-up.md` §3
_Related_: On-chain leg, Fiat leg

**On-chain leg / Fiat leg**:
The two settlement layers of a QR payment: the atomic Solana transfer to the partner, and the later, off-chain ARS payout to the merchant that can fail independently.
_Defined in_: `docs/design/qr-payment-and-round-up.md` §1
_Related_: Payment leg

**Round-up leg**:
The round-up's state: `NONE | INCLUDED` (same transaction) `| DEFERRED` (separate transaction after `ONCHAIN_CONFIRMED`), then `SAVED → KEPT | REVERSED`. Default after a refunded payment is `KEPT`.
_Avoid_: "rollback" for `REVERSED`
_Defined in_: `docs/design/qr-payment-and-round-up.md` §3, §4
_Related_: Round-up

**Internal ramp state**:
Takion's provider-neutral ramp status, one of 11: `QUOTED`, `AWAITING_KYC`, `AWAITING_PAYMENT`, `PROCESSING`, `ONCHAIN_CONFIRMED`, `COMPLETED`, `EXPIRED`, `FAILED`, `REQUIRES_REVIEW`, `REFUND_PENDING`, `REFUNDED`. The design adds `REFUND_IN_PARTNER_BALANCE` and `REFUND_WITHDRAWING` for Manteca.
_Avoid_: using a partner's raw status names in the domain
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 5; `docs/design/qr-payment-and-round-up.md` §5b; `research/pocs/*/src/ramp-states.ts`
_Related_: Ramp adapter, Deny-by-default

**Deny-by-default**:
A state machine rule: only declared transitions apply; duplicates are no-ops, older events are stale, unknown partner values go to `REQUIRES_REVIEW`. Transitions are compare-and-swap.
_Defined in_: `docs/design/qr-payment-and-round-up.md` §3 rules; `research/pocs/p05a-pollar/RESULTS.md` item 5; `research/pocs/p05c-blindpay/RESULTS.md` §5
_Related_: Internal ramp state

**REQUIRES_REVIEW**:
The terminal-until-human state for anything unexpected (unknown status, mismatched refund, timeout); never auto-closed.
_Defined in_: `docs/design/qr-payment-and-round-up.md` §4
_Related_: Deny-by-default

**Idempotency key**:
A per-intent key; a replay with a different payload returns 409.
_Defined in_: `docs/design/qr-payment-and-round-up.md` §3 rule 4; `docs/research/README.md` §2 item 6
_Related_: Financial intent

**Webhook outbox**:
A durable outbox from which Takion publishes domain events and outgoing webhooks, signed Stripe-style (`t=,v1=` HMAC).
_Avoid_: "event bus", "queue" as synonyms
_Defined in_: `docs/research/README.md` §2 item 6; `docs/plan/PROJECT_PLAN.md` §5 item 2
_Related_: Domain event

**Domain event**:
A fact published from the outbox, e.g. `PaymentSucceeded`, `FundsReceived`, `GoalReached`.
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 2
_Related_: Rules engine

**Rules engine**:
A subscriber to domain events that only emits suggestions in the MVP and emits intents under a delegation in Phase 2.
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 2
_Related_: Delegation

**Ledger projection**:
Available balance, saving balance and goals computed from and reconciled against chain and provider state; Takion keeps no second ledger.
_Avoid_: "internal ledger", "book balance"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 6
_Related_: Reconciliation

**Reconciliation**:
Checking projections and partner orders against on-chain evidence (signature + balance delta) and partner status; success states always need on-chain evidence, never a webhook alone.
_Defined in_: `docs/design/qr-payment-and-round-up.md` §3 rules 1–2; `docs/research/benchmarks-and-solana-infra.md` §4.7
_Related_: Ledger projection

**Quote**:
A partner's price for a conversion with fees, spread and an expiry; Takion never auto-signs at a new rate.
_Avoid_: "rate" (a rate is one field of a quote)
_Defined in_: `docs/design/qr-payment-and-round-up.md` §4; `research/pocs/p05c-blindpay/RESULTS.md` §1
_Related_: Fee breakdown, Binding quote

**Binding quote / Indicative quote**:
BlindPay's two quote kinds: indicative FX quotes create nothing; binding quotes need a bank account or wallet id and expire in 5 minutes.
_Defined in_: `research/pocs/p05c-blindpay/RESULTS.md` §1
_Related_: Quote

**Fee breakdown**:
The confirmation view shown before signing: network fee (sponsored or not), partner spread/fee, Takion's fee, final ARS amount and the quote's expiry.
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5b item 1
_Related_: Quote, Sponsored fees

---

## Fiat ramps and Argentine rails

**Ramp**:
Conversion between local fiat and USDC on Solana through a licensed partner. Takion never holds fiat.
_Avoid_: "exchange", "bank transfer" as synonyms
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `docs/research/README.md` §2 item 8
_Related_: On-ramp, Off-ramp, Stablecoin sandwich

**On-ramp (RampIn) / Payin**:
ARS → USDC delivered to the user's Solana address. "Payin" is BlindPay's term; in the domain use RampIn / on-ramp. UI copy: "Add money".
_Avoid_: "deposit" in the domain (overloaded with savings deposits)
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 1; `research/pocs/p05c-blindpay/RESULTS.md` §3
_Related_: Off-ramp

**Off-ramp (RampOut) / Payout**:
USDC → ARS to the user's bank account. "Payout" is BlindPay's term. UI copy: "Withdraw".
_Avoid_: "cash out", "redeem"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 item 1; `research/pocs/p05c-blindpay/RESULTS.md` §3
_Related_: Delegation transaction

**Stablecoin sandwich**:
Local rail in → USDC on Solana → local rail out, through a licensed partner that runs KYC.
_Defined in_: `docs/research/benchmarks-and-solana-infra.md` §7.3 item 4
_Related_: Ramp

**Partner**:
An external licensed provider behind an adapter (ramp partners: Pollar, Manteca, BlindPay, Ripio).
_Avoid_: "vendor" for ramp partners; "provider" is acceptable in generic text
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`
_Related_: Adapter

**Adapter**:
A provider-neutral seam that hides one partner's API behind Takion's own states and capabilities: account adapter, ramp adapter, savings venue adapter.
_Avoid_: "plugin", "integration", "connector"
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5 items 3–5
_Related_: Partner, Internal ramp state, Signer kind

**Pollar**:
Payments SDK / Server API; the user's first financial integration, limited to routes it actually supports. Its Argentine provider is Anclap on Stellar, so it offers no ARS flow on Solana.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `research/pocs/p05a-pollar/RESULTS.md`
_Related_: EXTERNAL mode, P05a

**EXTERNAL mode**:
Pollar's wallet mode in which Takion's own signer signs every Solana leg; the only allowed mode. `INTERNAL`, `APP_CUSTODY`, `COSIGNED`, `SELF_CUSTODY` are forbidden.
_Defined in_: `research/pocs/p05a-pollar/RESULTS.md` "Custody drift"; `research/pocs/p05a-pollar/src/quote.ts`
_Related_: Rail wallet, Custody drift

**Rail wallet**:
A Pollar-created (Turnkey) wallet in the app's custody for a chain the route passes through; forbidden for Takion.
_Defined in_: `research/pocs/p05a-pollar/RESULTS.md` "Custody drift"
_Related_: EXTERNAL mode

**Custody drift**:
The risk that a partner feature silently creates a wallet the partner or Takion controls.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md` (P05a risk table)
_Related_: EXTERNAL mode, Non-custodial

**Manteca**:
Argentine ramp and QR partner (CNV PSAV No. 21): per-user named CVU, ramp-on/off synthetics, QR 3.0 payments that debit a custodial Manteca balance. P05b not run.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`
_Related_: Just-in-time funding, Partner balance

**BlindPay**:
Multi-country ramp partner: ARS payins via a shared collection account matched by CUIT + exact amount; Solana payouts via a prepared delegation transaction; Svix webhooks. No AR QR product.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `research/pocs/p05c-blindpay/RESULTS.md`
_Related_: Delegation transaction, Development instance

**Ripio (Sell-and-Pay)**:
Candidate QR partner that returns a per-transaction deposit address with `expiresAt` and `refundAddress`; Solana support unverified (P05d).
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`
_Related_: QR 3.0

**Just-in-time funding**:
Keeping a QR payment self-custodial with Manteca: the user's transaction deposits exactly the locked amount, then the backend executes the lock, so funds sit at the partner only for seconds.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md` "Custody consequence"
_Related_: Payment lock, Partner balance

**Payment lock**:
Manteca's step that fixes a QR payment's amount against USDC/USDT before execution (`payment-locks` → `qr-payment`).
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md` "Findings from primary docs"
_Related_: Just-in-time funding

**Partner balance**:
Funds held in a custodial account at a partner (e.g. Manteca refunds); a state the user must see and the backend must withdraw back.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `docs/design/qr-payment-and-round-up.md` §5b
_Related_: Internal ramp state

**Delegation transaction**:
BlindPay's prepared Solana transaction (`/prepare-delegate-solana`) the user signs and submits so BlindPay can pull the off-ramp amount; its instructions are undocumented, so the signing guard must inspect it.
_Avoid_: "approval" alone
_Defined in_: `research/pocs/p05c-blindpay/RESULTS.md` §3; `research/pocs/p05c-blindpay/src/inspect-payout-tx.ts`
_Related_: Signing guard, Off-ramp

**Development instance**:
BlindPay's sandbox environment: `solana_devnet`, USDB, auto-approved KYC, 40 req/min.
_Defined in_: `research/pocs/p05c-blindpay/RESULTS.md` §3 and "Contradictions" item 5
_Related_: USDB

**CVU / CBU / Alias**:
Argentine account identifiers ("CBU/CVU/Alias") that ramps pay ARS to and collect ARS from; Manteca gives each user a named CVU.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `docs/research/benchmarks-and-solana-infra.md` §5
_Related_: Transferencias 3.0

**CUIT / CUIL**:
Argentine tax ids; BlindPay matches an ARS payin by the payer's CUIT/CUIL plus the exact amount.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `research/pocs/p05c-blindpay/RESULTS.md` §3
_Related_: On-ramp

**Transferencias 3.0**:
Argentina's bank-transfer rail used for ARS payins and payouts to CBU/CVU/alias (BlindPay rail key `transfers_3`).
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `research/pocs/p05c-blindpay/RESULTS.md` §1
_Related_: CVU, QR 3.0

**QR 3.0**:
Argentina's payment QR rail; paying arbitrary AR QR 3.0 codes from USDC needs Manteca or Ripio (BlindPay has no QR product).
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `docs/design/qr-payment-and-round-up.md`
_Related_: QrPaymentIntent

**KYC**:
Identity verification run by the ramp partner for each end user (Manteca, BlindPay, Pollar's providers), not by Takion.
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`
_Related_: AWAITING_KYC

**PSAV**:
Argentine virtual asset service provider registration with the CNV; Manteca holds No. 21. Whether Takion needs its own is ADR-009 (needs counsel).
_Defined in_: `docs/adr/ADR-003-fiat-ramp-partner.md`; `docs/adr/README.md`
_Related_: Partner

---

## Wallet, custody and signing

**Account architecture (A1 / A2 / A3)**:
ADR-001 options for who holds assets: **A1** conventional wallet for payments and savings; **A2** one shared Swig smart account; **A3** conventional wallet for payments + separate Swig account for programmable savings. Direction: A1 now, A3 as evolution.
_Avoid_: "wallet type"
_Defined in_: `docs/adr/ADR-001-account-architecture.md`
_Related_: Smart account, Signer

**Conventional wallet**:
A plain Ed25519 address whose key signs directly (Para, R2 Lite or an MWA wallet).
_Avoid_: "EOA" (EVM term)
_Defined in_: `docs/adr/ADR-001-account-architecture.md`
_Related_: A1

**Smart account**:
An on-chain program account (a PDA) with roles and permissions, such as Swig or Squads Smart Account.
_Avoid_: "smart wallet" when meaning the on-chain account
_Defined in_: `docs/adr/ADR-001-account-architecture.md`; `docs/adr/ADR-007-automation-permissions.md`
_Related_: PDA, Swig, Squads

**PDA**:
Program-derived address; off-curve, cannot sign by itself. Never shown to users.
_Defined in_: `docs/adr/ADR-001-account-architecture.md`; `research/pocs/p05c-blindpay/RESULTS.md` §4
_Related_: Smart account, P06

**Swig**:
Smart-account program (AGPL-3.0, TS SDK Apache-2.0) considered for A2/A3 and for AI agents; Squads Smart Account is the fallback.
_Defined in_: `docs/adr/ADR-001-account-architecture.md`; `docs/adr/ADR-007-automation-permissions.md`
_Related_: Squads, A3

**Squads**:
Squads Smart Account (fallback smart account) and Squads multisig (required for leash upgrade authority with a timelock).
_Defined in_: `docs/adr/ADR-001-account-architecture.md`; `docs/adr/ADR-007-automation-permissions.md` "Requirements"
_Related_: Swig, Leash

**Signer / Signing provider**:
Whatever produces the user's transaction signatures; the account adapter exposes the signer kind (`para-mpc`, `mwa-external`) and capabilities.
_Avoid_: "wallet provider" when meaning the signer
_Defined in_: `docs/adr/ADR-002-signing-provider.md`; `docs/plan/PROJECT_PLAN.md` §5 item 3
_Related_: Para, MWA, R2 Lite

**Para**:
MPC 2-of-2 embedded wallet; provisional signer (ADR-002) and the R1 recovery model; fallback if P16 fails. P02/P09 blocked on an API key.
_Defined in_: `docs/adr/ADR-002-signing-provider.md`; `docs/adr/ADR-004-recovery.md`
_Related_: R1, MPC, solana-import

**MPC**:
Multi-party computation key split; Para's exported Solana key is an MPC-Ed25519 scalar, not a standard seed, so it derives a different address in Phantom.
_Defined in_: `docs/adr/ADR-004-recovery.md` "P09 design"
_Related_: Para

**MWA / Seed Vault / Seeker**:
Mobile Wallet Adapter lets Solana Mobile users (Seeker, Saga) sign with their existing wallet; Seed Vault holds those keys and never exposes them. Android only.
_Avoid_: storing Takion's own key "in Seed Vault" (not possible)
_Defined in_: `docs/adr/ADR-002-signing-provider.md` "Alternative signer"; `docs/design/recovery-r2-lite.md` §8
_Related_: Signer

**Non-custodial / Self-custody**:
Takion and its backend never hold unilateral, unlimited authority over user funds (ADR-001 non-negotiable criterion 1).
_Avoid_: "secure wallet", "bank-grade"
_Defined in_: `docs/adr/ADR-001-account-architecture.md` "Non-negotiable criteria"
_Related_: Custody drift, Just-in-time funding

**Signing guard**:
A pure module that decodes every transaction before signing and checks, per intent type, programs, recipients, mints, account closes, delegations/authority changes, fees, extra instructions, quote-bounded amounts and simulated balance deltas. Runs in app and backend.
_Avoid_: "transaction validator" (vague), "assertSafeToSign" (Cosmos Pay's name)
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5b item 2; prototype checks in `research/pocs/p05c-blindpay/src/inspect-payout-tx.ts`
_Related_: Delegation transaction, Fee breakdown

**Idle auto-lock**:
Locking the vault session after inactivity.
_Defined in_: `docs/plan/PROJECT_PLAN.md` §5b item 3
_Related_: Vault

**Social login / Profile**:
Google, Apple or email login that identifies the profile only (name, contacts, goals, preferences, partner KYC references); it never holds, derives or unlocks key material.
_Avoid_: "account login" implying fund access
_Defined in_: `docs/design/recovery-r2-lite.md` §7
_Related_: R2 Lite

---

## Recovery

**R1 / R2 / R2 Lite**:
The three recovery models in ADR-004. **R1**: Para holds the key. **R2**: local BIP-39 wallet, Cosmos Pay-inspired, with backup doors, two-server escrow and easy recovery. **R2 Lite**: local BIP-39 wallet, biometric-bound vault key, user-held encrypted backup file and an open-source recovery tool; no escrow servers. R2 Lite is the candidate; R1 is the fallback.
_Avoid_: "R3", "Para recovery" for R2
_Defined in_: `docs/adr/ADR-004-recovery.md`; `docs/design/recovery-cosmos-style.md` §3; `docs/design/recovery-r2-lite.md`
_Related_: P16

**Recovery words**:
The 12 BIP-39 words (128-bit entropy, empty passphrase, path `m/44'/501'/0'/0'`) that restore the wallet in any standard Solana wallet.
_Avoid_: "seed", "seed phrase", "private key", "mnemonic" in UI copy (fine in code)
_Defined in_: `docs/design/recovery-r2-lite.md` §2, §4; `docs/plan/PROJECT_PLAN.md` §5b item 4
_Related_: Backup file v1

**Vault**:
The on-device encrypted copy of the recovery-word entropy (AES-256-GCM, AAD = header) under the VaultKey. Not a savings concept.
_Avoid_: using "vault" for savings or goals
_Defined in_: `docs/design/recovery-r2-lite.md` §4; `research/pocs/p16-r2-lite/core/src/vault.ts`
_Related_: VaultKey

**VaultKey**:
32 random bytes stored only in `expo-secure-store` with `requireAuthentication`, so each read costs one biometric prompt; invalidated when biometrics change or the screen lock is removed.
_Defined in_: `docs/design/recovery-r2-lite.md` §3–§4, §8; `research/pocs/p16-r2-lite/app/src/vaultStore.ts`
_Related_: Vault, Invalidated key

**Invalidated key**:
The state when the VaultKey read returns `null` after an enrolment change or lock removal; the user restores from file or words.
_Defined in_: `docs/design/recovery-r2-lite.md` §8; `research/pocs/p16-r2-lite/RESULTS.md` row 4
_Related_: Restore

**Backup file v1**:
The user-held JSON file (`format: "r2lite-backup"`, `version: 1`) holding the entropy encrypted with AES-256-GCM under scrypt(N=2^17, r=8, p=1) of the backup password, AAD = canonical header, with an `addressCheck`.
_Avoid_: "keystore", "cloud backup"
_Defined in_: `docs/design/recovery-r2-lite.md` §5; `research/pocs/p16-r2-lite/README.md`
_Related_: Backup password, addressCheck, Recovery tool

**Backup password**:
A password separate from biometrics that opens the backup file; P16 encodes it as UTF-8 of the NFKC form.
_Defined in_: `docs/design/recovery-r2-lite.md` §4; `research/pocs/p16-r2-lite/RESULTS.md` deviation 5
_Related_: Backup file v1

**addressCheck**:
The base58 address of account 0 stored in the backup file; after decryption the derived address must match, else `address_mismatch`.
_Defined in_: `docs/design/recovery-r2-lite.md` §5
_Related_: Backup file v1

**Recovery tool**:
Open-source, offline tool that opens a backup file without Takion: `recover.html` (single static file, CSP `default-src 'none'`) and the `r2lite-recover` CLI.
_Avoid_: "export tool" (that is Para's term)
_Defined in_: `docs/design/recovery-r2-lite.md` §6; `research/pocs/p16-r2-lite/recover/`
_Related_: Backup file v1

**Recovery-before-money rule**:
No send until a recovery method exists: in R2 Lite, the backup file saved (password confirmed once) or the 12 words confirmed.
_Avoid_: "onboarding gate" without naming the rule
_Defined in_: `docs/design/recovery-r2-lite.md` §8; `docs/adr/ADR-004-recovery.md`; `docs/plan/PROJECT_PLAN.md` §3
_Related_: Recovery words, Backup file v1

**Restore**:
Re-creating the wallet on a device from the backup file + password or from the 12 words; a restore never wipes the old vault before the new seal succeeds.
_Defined in_: `docs/design/recovery-r2-lite.md` §8; `odd/tasks/takion-phase1-pocs.md` L7–L9
_Related_: Invalidated key

**Export (recovery words)**:
Showing the 12 words as a last resort, behind biometrics, with screen capture blocked.
_Defined in_: `docs/design/recovery-r2-lite.md` §2 item 6; `research/pocs/p16-r2-lite/RESULTS.md` row 13
_Related_: Recovery words

**Exit path**:
A tested way for the user to move funds with Takion's backend off and without the vendor's normal flow (for Para: portal export + `solana-import`).
_Defined in_: `docs/adr/ADR-002-signing-provider.md`; `docs/adr/ADR-004-recovery.md` "P09 design"
_Related_: P09, solana-import

**solana-import**:
Para's MIT static site that transfers SOL/SPL with an already exported key; cannot build arbitrary transactions.
_Defined in_: `docs/adr/ADR-004-recovery.md`
_Related_: Exit path

**Door / Two-server escrow / Easy recovery**:
R2 (not R2 Lite) mechanisms: backup "doors" (password, passkey PRF, escrow) over envelope encryption; a recovery key XOR-split across two servers; device-to-device QR transfer. Deferred.
_Defined in_: `docs/design/recovery-cosmos-style.md` §1, §5; `docs/design/recovery-r2-lite.md` §2 ("Deferred")
_Related_: R2

---

## Solana infrastructure

**Sponsored fees**:
Takion (or a vendor) pays network fees and token-account rent so users need no SOL. Choice is ADR-006.
_Avoid_: "free transactions", "gasless" in copy
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3; `docs/adr/README.md` (ADR-006)
_Related_: Kora, Fee payer, ATA rent

**Fee payer**:
The account that pays a transaction's fee; under sponsorship, Takion's key co-signs (hence MWA uses `signTransactions`, not sign-and-send).
_Defined in_: `docs/adr/ADR-002-signing-provider.md`; `docs/research/benchmarks-and-solana-infra.md` §4.1
_Related_: Sponsored fees

**Kora**:
Solana Foundation's self-hosted fee paymaster; v3.0.0 (2026-11-25) has breaking changes and its audit covers only up to commit `8c592591`. Must run with a locked policy.
_Avoid_: calling it KYC or a wallet
_Defined in_: `docs/research/benchmarks-and-solana-infra.md` §4.1, §7.3; `docs/HANDOFF.md`
_Related_: Sponsored fees, P10

**ATA rent**:
The recoverable SOL deposit for an associated token account; the main sponsorship cost.
_Defined in_: `docs/research/benchmarks-and-solana-infra.md` §7.3 item 2; `docs/adr/ADR-001-account-architecture.md`
_Related_: Sponsored fees

**Solana Pay reference**:
A reference key in a Solana Pay transfer request used to detect and validate a payment; extra instructions are allowed.
_Defined in_: `docs/research/README.md` §2 item 2; `docs/design/qr-payment-and-round-up.md` §5
_Related_: QR

**Savings venue**:
An allowlisted on-chain yield source (candidates: Jupiter Lend USDC Earn, Kamino curated USDC) behind the savings venue adapter. Choice is ADR-005 (P07).
_Avoid_: "vault", "pool", "protocol" in copy
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3, §5 item 4
_Related_: Receipt token, Utilization pause

**Receipt token**:
A fungible token minted to the user's ATA for a savings position (Jupiter Lend jlTokens, Kamino kTokens); transferable, so the position can be rescued in a standard wallet.
_Defined in_: `docs/adr/ADR-007-automation-permissions.md`; `docs/adr/ADR-004-recovery.md` "P09 extension"
_Related_: Savings venue

**Utilization pause**:
A venue state where withdrawals pause briefly because the pool is fully borrowed (Jupiter Lend at 100% utilization).
_Defined in_: `docs/plan/PROJECT_PLAN.md` §3b, §5 item 4
_Related_: Flexible savings

**Delegation**:
A standing, capped permission to move the user's tokens without a per-transaction signature; needed only for Phase 2 automation.
_Avoid_: "approval" alone, "allowance" in copy
_Defined in_: `docs/plan/PROJECT_PLAN.md` §4; `docs/adr/ADR-007-automation-permissions.md`
_Related_: Subscriptions program, Leash

**Subscriptions program**:
Solana Foundation program (`De1egAFM…`, MIT, Cantina-audited, v0.5.0 on mainnet) for capped recurring delegations on a conventional wallet.
_Avoid_: "subscription" for product plans
_Defined in_: `docs/adr/ADR-007-automation-permissions.md`
_Related_: Leash, P08

**Leash**:
Sprouts' small value-invariant program that binds a pull to a proven receipt-token deposit; Takion plans its own, with a Squads multisig + timelock upgrade authority.
_Defined in_: `docs/adr/ADR-007-automation-permissions.md`; `docs/research/benchmarks-and-solana-infra.md` §1.3
_Related_: Subscriptions program

**Devnet**:
Solana's test cluster; all POC on-chain activity runs there (or a mainnet fork). No real funds.
_Defined in_: `docs/design/recovery-r2-lite.md` §9; `research/pocs/p16-r2-lite/README.md`

---

## Process and evidence

**POC (P02 … P16)**:
An isolated experiment under `research/pocs/<id>/` that decides an ADR. P02 Para on Expo; P03 Para as Swig authority; P05a Pollar, P05b Manteca, P05c BlindPay, P05d Ripio; P06 ramp to/from a PDA; P07 yield venue from wallet and Swig PDA; P08 Subscriptions delegation; P09 exit without backend and Para (P09a export, P09b spend); P10 fee sponsorship; P14 round-up composite transaction size; P16 R1 vs R2 vs R2 Lite recovery.
_Avoid_: "spike", "prototype" for these
_Defined in_: `docs/plan/PROJECT_PLAN.md` §6; `docs/adr/ADR-004-recovery.md` (P09a/b)
_Related_: ADR

**ADR**:
Architecture decision record under `docs/adr/` with status (Proposed, Accepted provisionally, Blocking, Pending).
_Defined in_: `docs/adr/README.md`
_Related_: POC

**Evidence level (1–6)**:
Normative hierarchy where the higher level wins: 1 source code with file/lines/commit; 2 executed reproducible tests; 3 official docs; 4 vendor claims; 5 external reports; 6 inference. Written L1–L6 in POC results.
_Defined in_: `docs/research/README.md` "Evidence hierarchy"
_Related_: Evidence label

**Evidence label**:
[C] confirmed (primary source), [CC] company claim, [I] inference, [U] unverified.
_Defined in_: `docs/design/recovery-r2-lite.md` header; `docs/research/README.md`
_Related_: Evidence level

**POC status**:
Result tags in `RESULTS.md`: `passed-automated`, `pending-device`, `pending-manual` (P16); `answered-by-source`, `answered-by-docs`, `pending-live-run` (P05a/P05c).
_Defined in_: `research/pocs/p16-r2-lite/RESULTS.md`; `research/pocs/p05c-blindpay/RESULTS.md`
_Related_: Evidence level

**ODD feature document**:
`odd/tasks/<feature>.md` with Specs (S#), Tasks (T#) and a Log (L#) that records user words verbatim.
_Defined in_: `odd/tasks/takion-phase1-pocs.md`
_Related_: POC

**Phase 2 / Phase 3**:
Phase 2 = automation (recurring auto-save, auto-save on receive) under delegation; Phase 3+ = AI agents with scoped roles.
_Defined in_: `docs/plan/PROJECT_PLAN.md` §4; `docs/adr/ADR-007-automation-permissions.md`
_Related_: Delegation, Swig

## Flagged ambiguities

- "Deposit" is overloaded (ramp payin vs savings deposit vs Manteca funding deposit). Use RampIn / SavingsDeposit / just-in-time funding.
- "Vault" means the device key vault only; savings copy must not use it (`docs/plan/PROJECT_PLAN.md` §3b).
- "Para" appears as the signer in ADR-001/002 but as the fallback (R1) in ADR-004 and the plan §2; treat R2 Lite as the candidate until P16 decides.
