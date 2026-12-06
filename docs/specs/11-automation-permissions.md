# SPEC-AUT: Automation permissions (post-MVP)

| Field | Value |
|---|---|
| Spec ID prefix | `AUT` |
| Status | **Proposed** (ADR-007, Phase 2; validated by P08, not run). **Not in the MVP.** |
| Phase | Phase 2 (auto-save), Phase 3+ (AI agents) |
| Related specs | [07 Savings](07-savings-and-goals.md), [09 Signing guard](09-signing-guard-and-session.md), [10 Backend platform](10-backend-platform.md) (rules engine) |

> Do not implement anything in this file for the MVP. It exists so MVP seams (domain events, rules engine, capability-based account adapter) do not block Phase 2 (PROJECT_PLAN §5).

## 1. Purpose

Let savings happen without the user signing each time (recurring auto-save, save X% of incoming payments, daily batched round-ups), with on-chain caps that bound what our server can ever move.

## 2. Status

| Topic | Status | Source |
|---|---|---|
| Recurring savings on the conventional wallet with Subscriptions + our own leash-like program | Proposed | ADR-007 "Decision direction" |
| Swig reserved for agents, authority rotation, segregated savings | Proposed | ADR-007 "Where Swig earns its place" |
| Automation does not by itself require a smart account | Finding | PROJECT_PLAN §4 "Key finding" |
| Out of MVP: recurring auto-save, auto-save on receive, AI agents | Decided | PROJECT_PLAN §3 |

## 3. Features and phases (PROJECT_PLAN §4)

| Feature | Phase | Needs delegation |
|---|---|---|
| Rewards into savings | MVP+ | No |
| Goals linked to purchases | MVP+ | No |
| Smart balances (withdraw gap from savings in the same flow) | MVP+ | No |
| Auto-save on receive (suggestion with one tap in MVP+; standing permission later) | Phase 2 | Later, yes |
| Recurring auto-save | Phase 2 | Yes |
| AI agent (deterministic validator + on-chain limits decide) | Phase 3+ | Yes (scoped roles) |

## 4. Requirements (Phase 2)

| ID | Requirement | Source |
|---|---|---|
| AUT-001 | Recurring auto-save MUST run on the user's conventional wallet using the Solana Foundation Subscriptions program (mainnet `De1egAFMkMWZSN5rYXRj9CAdheBamobVNubTsi9avR44`) plus our own leash-like program. | ADR-007 |
| AUT-002 | The leash upgrade authority and admin MUST be a Squads multisig with a timelock from day one. | ADR-007 "Requirements" item 1 |
| AUT-003 | Caps MUST be per user, not one global cap. | ADR-007 item 2 |
| AUT-004 | Setup transactions MUST use a recent blockhash, never durable nonces. | ADR-007 item 3 |
| AUT-005 | Before each pull, a collectability check MUST run; when the delegate was cleared (e.g. another app's `Approve` or a "revoke approvals" tool), the app MUST show a re-link flow and MUST NOT retry silently. | ADR-007 item 4 and Evidence ("single SPL delegate with `u64::MAX`") |
| AUT-006 | Guards MUST be mutation-tested and externally audited before mainnet. | ADR-007 item 5 |
| AUT-007 | The tested Subscriptions program version MUST be pinned and diffed against the audited commit before upgrades. | ADR-007 item 6 |
| AUT-008 | The settle step MUST prove the user's receipt-token ATA grew by at least a priced floor (Sprouts pattern: pull → settle bound by instruction introspection). | ADR-007 "Sprouts leash" |
| AUT-009 | Only venues minting a fungible receipt token to the user's ATA are eligible. | ADR-007 "Venue constraint" |
| AUT-010 | For "save X% of each incoming payment", the X% MUST be enforced off-chain by our server; on-chain only the cap per period holds. Copy MUST not claim more. | ADR-007 "Feasibility" table |
| AUT-011 | In the MVP, rules MUST only emit suggestions; in Phase 2 the same rules emit intents that run under a delegation. | PROJECT_PLAN §5 item 2 |
| AUT-012 | Safety copy SHOULD state the bound as a plain promise (Sprouts example: "even if our server is hacked, it can only move your daily round-up (max $5) into your own savings"). | benchmarks §1.5 |

## 5. P08 acceptance (verbatim from ADR-007)

Allowed pull + deposit + settle succeeds; over-cap, wrong destination, CPI wrapping, stale signed create after revoke, and cleared delegate all fail or are detected.

## 6. Open questions

| # | Question | Decided by |
|---|---|---|
| Q1 | Do Subscriptions' acknowledged audit findings (High 3.1.1 "old signed creates restore revoked permissions") block use? | P08, ADR-007 |
| Q2 | A1 → A3 (separate Swig savings account) timing | ADR-001 |
| Q3 | Single-delegate conflict with BlindPay's per-quote `Approve` off-ramp on the same USDC account | ADR-003 + ADR-007 (not addressed in sources) |

## 7. Sources

- `docs/adr/ADR-007-automation-permissions.md`
- `docs/adr/ADR-001-account-architecture.md` "Savings types, kept apart", "Migration cost"
- `docs/plan/PROJECT_PLAN.md` §3, §4, §5
- `docs/research/benchmarks-and-solana-infra.md` §1.3, §1.5, §7.3
