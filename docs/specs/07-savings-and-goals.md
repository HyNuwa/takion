# SPEC-SAV: Flexible savings, goals and gamification

| Field | Value |
|---|---|
| Spec ID prefix | `SAV` |
| Status | Feature set **Decided** for MVP (PROJECT_PLAN §3, §3b). Venue choice **Open** (ADR-005 pending, P07 not run). Streak rules and milestone mechanics beyond 25/50/75/100% **Open**. |
| Phase | MVP |
| Related specs | [03 Balances](03-home-and-balances.md), [05 Round-up](05-round-up.md), [02 Recovery](02-wallet-custody-and-recovery.md) (position recovery), [11 Automation](11-automation-permissions.md) (post-MVP) |

## 1. Purpose

Savings is half of the product, not a settings screen. Users deposit into and withdraw from a flexible yield position any time, name goals, watch progress, and build a saving habit, with honest copy about variable yield and risk.

## 2. Status

| Topic | Status | Source |
|---|---|---|
| Flexible savings in one or two allowlisted venues | Decided | PROJECT_PLAN §3 |
| Venue candidates: Jupiter Lend USDC Earn, Kamino curated USDC | Candidates only | PROJECT_PLAN §3; benchmarks §4.6 |
| Venue must mint a fungible receipt token to the user's ATA | Decided (constraint from recovery and automation) | ADR-004 P09 extension; ADR-007 "Venue constraint" |
| Goals are labels over the saving balance, not segregated on-chain | Decided | PROJECT_PLAN §3, §3b |
| Milestones 25/50/75/100% | Decided | PROJECT_PLAN §3b |
| Streaks for saving weeks; no money-based penalties | Decided | PROJECT_PLAN §3b |
| Own brand and mascot | Decided | PROJECT_PLAN §3b |
| Final venue, concentration cap, allowlist content | **Open** | ADR-005 (pending, P07) |
| Revenue / yield share | **Open** | research README §4 Q6, Q7 |

## 3. Scope

In scope: deposit to venue, withdraw from venue, rate display, goals CRUD, progress, milestones, weekly streaks, mascot role, risk/honesty copy.

Out of scope for MVP: recurring auto-save, auto-save on receive, AI agents, rebalancing (PROJECT_PLAN §3); Vaquita's pooled early-withdrawal penalty (PROJECT_PLAN §3b); commitment terms; rewards into savings and goals linked to purchases (MVP+, PROJECT_PLAN §4).

## 4. Requirements

### 4.1 Venues and deposits/withdrawals

| ID | Requirement | Source |
|---|---|---|
| SAV-001 | The user MUST be able to deposit into and withdraw from savings at any time. | PROJECT_PLAN §3b "Flexible yield" |
| SAV-002 | Deposits MUST go only to venues on our allowlist (one or two venues in the MVP). | PROJECT_PLAN §3; §5 item 4 |
| SAV-003 | Each venue MUST mint a fungible receipt token to the user's own ATA (e.g. Jupiter Lend jlTokens, Kamino kTokens). Obligation-style positions are not allowed. | ADR-007 "Venue constraint"; ADR-004 P09 extension |
| SAV-004 | The savings venue adapter MUST expose an allowlist, concentration caps and a "withdrawal may pause at 100% utilization" state. | PROJECT_PLAN §5 item 4 |
| SAV-005 | Each deposit and withdrawal MUST be a `SavingsDeposit` / `SavingsWithdraw` intent signed by the user (no delegation in the MVP). | PROJECT_PLAN §5 item 1; ADR-001 "Savings types" |
| SAV-006 | Deposits and withdrawals MUST pass the signing guard for their intent type (only the allowlisted venue program and token program; expected mint and recipients). | PROJECT_PLAN §5b item 2 |
| SAV-007 | When the venue is at 100% utilization, the app MUST show that withdrawals can pause briefly, and the withdraw intent MUST stay retryable rather than fail silently. | PROJECT_PLAN §3b "Honesty"; benchmarks §4.6 |
| SAV-008 | **Proposed (not decided):** apply a per-venue concentration cap of 60% when two venues are live. Rationale: benchmarks §4.6 recommends copying Sprouts' 60% cap; ADR-005 has not decided. | benchmarks §4.6 |
| SAV-009 | Network fees and the receipt-token account rent MUST be sponsored. | PROJECT_PLAN §3; benchmarks §1.4 (rent note) |

### 4.2 Rate and honesty copy

| ID | Requirement | Source |
|---|---|---|
| SAV-010 | Yield MUST be shown as "variable, not guaranteed", with the rate's date and source. | PROJECT_PLAN §3, §3b |
| SAV-011 | Copy MUST use plain language: "Add money", "Save", "Your savings grow with a variable rate"; never "deposit to vault", "APY" without explanation, or "PDA". | PROJECT_PLAN §3b "Plain language" (verbatim) |
| SAV-012 | Copy MUST state that USDC is not a bank deposit in dollars, that yield can change, and that withdrawals can pause briefly when the venue is fully used. | PROJECT_PLAN §3b "Honesty" |
| SAV-013 | Principal MUST never be at risk from our own mechanics (no product penalty on principal). | PROJECT_PLAN §1 (Vaquita row); §3b "no money-based penalties" |
| SAV-014 | The product MUST show net yield and real risks (long-term transparency goal). | PROJECT_PLAN §2b "Transparency" |

### 4.3 Goals and progress

| ID | Requirement | Source |
|---|---|---|
| SAV-020 | A goal MUST have a name, a target and an optional date, and show a progress bar. | PROJECT_PLAN §3b "Goals" |
| SAV-021 | Goals MUST be labels over the saving balance; they are not segregated on-chain in the MVP. | PROJECT_PLAN §3, §3b |
| SAV-022 | Progress MUST be visible on Home and per goal. | PROJECT_PLAN §3b "Progress" |
| SAV-023 | The app MUST celebrate milestones at 25%, 50%, 75% and 100% of a goal. | PROJECT_PLAN §3b "Progress" |
| SAV-024 | Reaching a goal MUST emit a `GoalReached` domain event. | PROJECT_PLAN §5 item 2 |
| SAV-025 | **Proposed (not decided):** when the sum of goal targets' allocated amounts exceeds the saving balance (e.g. after a withdrawal), goals SHOULD show reduced progress rather than block the withdrawal. Rationale: goals are labels, not locks (SAV-021); allocation rule is not specified. | gap |

### 4.4 Gamification and identity

| ID | Requirement | Source |
|---|---|---|
| SAV-030 | The app MUST track streaks of saving weeks and simple milestones. | PROJECT_PLAN §3b "Gamification" |
| SAV-031 | Gamification MUST NOT include money-based penalties in the MVP. | PROJECT_PLAN §3b |
| SAV-032 | The brand and mascot MUST be our own; Vaquita is only a reference for the mascot's role (warmth, guidance, progress), not its art, name or look. | PROJECT_PLAN §3b "Visual identity and mascot" |
| SAV-033 | Vaquita's pooled early-withdrawal penalty MUST NOT be implemented. If commitment terms come later, use epoch snapshots or index-based accrual. | PROJECT_PLAN §3b |
| SAV-034 | **Proposed (not decided):** a "saving week" SHOULD count when the user's net savings deposits (including round-ups) in that calendar week are greater than zero. Rationale: needed to make streaks testable; not defined in sources. | gap |

## 5. Data model

### Goal (Proposed types; fields from PROJECT_PLAN §3b)

| Field | Type | Constraint |
|---|---|---|
| `goalId` | UUID | |
| `profileId` | UUID | owner |
| `name` | string | required |
| `targetAtomic` | integer (USDC atomic) | > 0 |
| `targetDate` | date | optional |
| `allocatedAtomic` | integer | projection, ≤ saving balance (Proposed) |
| `milestonesReached` | set of {25, 50, 75, 100} | |
| `createdAt`, `reachedAt` | timestamp | |

### Savings position (projection)

| Field | Type | Source |
|---|---|---|
| `venueId` | allowlist id | PROJECT_PLAN §5 item 4 |
| `receiptMint` | base58 | ADR-007 venue constraint |
| `receiptAmount` | integer | on-chain |
| `valueAtomic` | integer | computed |
| `rate`, `rateSource`, `rateAsOf` | decimal string, string, timestamp | SAV-010 |
| `withdrawalPaused` | boolean | SAV-004 |

## 6. State machine: savings withdraw intent (Proposed)

Based on the generic intent pattern (SPEC-PLT) plus the utilization state from PROJECT_PLAN §5 item 4.

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> AWAITING_SIGNATURE
    AWAITING_SIGNATURE --> SUBMITTED
    AWAITING_SIGNATURE --> PAUSED_BY_UTILIZATION: venue at 100%
    PAUSED_BY_UTILIZATION --> AWAITING_SIGNATURE: liquidity returns
    SUBMITTED --> SUCCEEDED: on-chain evidence
    SUBMITTED --> FAILED
    SUCCEEDED --> [*]
    FAILED --> [*]
```

## 7. Acceptance criteria

- **AC-SAV-1** Given a deposit request to a venue not on the allowlist, when the transaction is built or inspected, then it is refused.
- **AC-SAV-2** Given the savings screen, when it renders the rate, then it says the rate is variable and not guaranteed and shows the rate's date and source.
- **AC-SAV-3** Given a goal with target 100 and saving progress reaching 50, when progress updates, then the 50% milestone is celebrated once.
- **AC-SAV-4** Given a venue at 100% utilization, when the user withdraws, then the app explains that withdrawals can pause briefly and lets them retry.
- **AC-SAV-5** Given our backend is off, when the user imports their words into Phantom, then the receipt token is present and redeemable (SPEC-REC REC-071).
- **AC-SAV-6** Given any savings copy, when it is reviewed, then it contains none of "vault", "PDA", or an unexplained "APY".

## 8. Open questions

| # | Question | Decided by |
|---|---|---|
| Q1 | Which venue(s): Jupiter Lend USDC Earn, Kamino curated USDC | ADR-005, P07 |
| Q2 | Can the composite payment + venue deposit fit one transaction? | P14 |
| Q3 | Streak definition and rewards | User / product |
| Q4 | Revenue: yield share or not | research README §4 Q6–Q7 |
| Q5 | Rate source for "variable" yield display (venue on-chain rate vs DefiLlama) | ADR-005 |

## 9. Sources

- `docs/plan/PROJECT_PLAN.md` §1, §2b, §3, §3b, §4, §5, §5b
- `docs/adr/ADR-001-account-architecture.md` "Savings types, kept apart"
- `docs/adr/ADR-004-recovery.md` "P09 extension"
- `docs/adr/ADR-007-automation-permissions.md` "Venue constraint"
- `docs/research/benchmarks-and-solana-infra.md` §1.4, §2.2, §4.6, §7.3
