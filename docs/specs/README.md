# Takion product and functional specs

Takion is a mobile-first consumer payments and savings app for Argentina on Solana with "invisible Web3" (`docs/plan/PROJECT_PLAN.md` §1). The project is in research and proof-of-concept phase; there is no production code yet.

These specs turn the decisions already recorded in `docs/plan/`, `docs/adr/`, `docs/design/` and the POC results into testable requirements, so a coding agent can build the MVP without re-deriving them. **They do not create new decisions.** Every requirement cites its source. Where a gap had to be filled to make a spec implementable, the requirement is marked **Proposed (not decided)** with its rationale.

Related docs: [`README.md`](../../README.md) (project overview), [`CONTEXT.md`](../../CONTEXT.md) (glossary), [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md), [`docs/reference/`](../reference/) (POC code reference).

## How to read these specs

1. Read [`docs/plan/PROJECT_PLAN.md`](../plan/PROJECT_PLAN.md) first: vision, MVP scope, seams.
2. Read the spec for the area you are building, then the specs it links to.
3. Before implementing a requirement whose status is **Open** or **Proposed**, check whether the named ADR or POC has since decided it. If it has, the ADR wins (see "Precedence").
4. Treat the "Sources" list at the end of each file as the evidence. If a spec and its source disagree, the source wins and the spec must be fixed.

## Index

| # | File | ID prefix | Area | Phase | Status |
|---|---|---|---|---|---|
| 01 | [01-onboarding-and-identity.md](01-onboarding-and-identity.md) | `ONB` | Login, profile, login separated from funds | MVP | Decided in principle; signer open |
| 02 | [02-wallet-custody-and-recovery.md](02-wallet-custody-and-recovery.md) | `REC` | R2 Lite wallet: 12 words, vault, backup file v1, restore, export, recovery tool | MVP | Decided as candidate; ADR-004 blocking until P16 device rows pass |
| 03 | [03-home-and-balances.md](03-home-and-balances.md) | `BAL` | Total in ARS, available vs saving, rate source/time | MVP | Decided; rate source open |
| 04 | [04-send-receive-and-qr.md](04-send-receive-and-qr.md) | `PAY` | P2P send/receive, Solana Pay QR, AR QR 3.0 composite intent | MVP | P2P/Solana Pay decided; QR 3.0 design proposed; partner open |
| 05 | [05-round-up.md](05-round-up.md) | `RUP` | Round-up into savings on payments | MVP | Feature decided; state design proposed; P14 pending |
| 06 | [06-fiat-ramp.md](06-fiat-ramp.md) | `RMP` | Add money / withdraw through a licensed partner | MVP | Feature decided; partner open (no ARS on Pollar) |
| 07 | [07-savings-and-goals.md](07-savings-and-goals.md) | `SAV` | Flexible yield, goals, progress, streaks, mascot | MVP | Decided; venue open (ADR-005, P07) |
| 08 | [08-fees-and-sponsorship.md](08-fees-and-sponsorship.md) | `FEE` | Fee breakdown before signing, sponsored fees and rent | MVP | Decided; sponsor open (ADR-006, P10) |
| 09 | [09-signing-guard-and-session.md](09-signing-guard-and-session.md) | `SGD` | Transaction guard, idle auto-lock | MVP | Decided; timeout and policy tables open |
| 10 | [10-backend-platform.md](10-backend-platform.md) | `PLT` | Intents, state machines, Idempotency-Key, outbox, HMAC webhooks, reconciliation | MVP | Patterns decided; infra open (ADR-008) |
| 11 | [11-automation-permissions.md](11-automation-permissions.md) | `AUT` | Subscriptions + leash auto-save, agents | **Post-MVP** | Proposed (ADR-007, P08) |
| 12 | [12-non-functional.md](12-non-functional.md) | `NFR` | Security, secrets, privacy, copy, reliability, portability, a11y, legal | MVP | Mixed; see file |

## Spec format

Every spec file has these sections, in this order (sections with no source content are omitted rather than invented):

1. Header table: ID prefix, status, phase, POCs that validate it, related specs.
2. **Purpose**: one paragraph.
3. **Status and decision context**: each topic with Decided / Proposed / Open and its source.
4. **Scope**: in scope and explicit out of scope.
5. **Actors** (when more than the user is involved).
6. **Requirements**: numbered tables `ID | Requirement | Source`. Requirements use MUST / MUST NOT / SHOULD / MAY as in RFC 2119.
7. **State machines** (Mermaid `stateDiagram-v2`) and **data models** where the sources define them.
8. **Error and edge cases**.
9. **Acceptance criteria** in Given / When / Then, IDs `AC-<PREFIX>-n`.
10. **Contradictions and open questions**, each naming the ADR or POC that decides it.
11. **Sources**: file paths and sections.

## Status legend

| Status | Meaning | Who can change it |
|---|---|---|
| **Decided** | Recorded as a user decision in PROJECT_PLAN §2, an ADR "Decision"/"User decision", or an ODD spec (`odd/tasks/`) | User, through an ADR or plan update |
| **Decided as candidate** | Chosen direction, but its ADR is not Accepted until a named POC passes | The named POC result |
| **Proposed** | Written in an ADR or design note marked Proposed, or a gap filled here and marked **Proposed (not decided)** | User / ADR |
| **Open** | Explicitly undecided; the spec names what decides it | The named ADR or POC |
| **Post-MVP** | Out of MVP scope by PROJECT_PLAN §3 | — |

Evidence levels inside specs follow the normative hierarchy in `docs/research/README.md`: 1 source code, 2 executed tests (POC results), 3 official docs, 4 vendor claims, 5 external reports, 6 inferences. Higher wins.

## ID scheme

- Requirement: `<PREFIX>-<NNN>`, three digits, stable. Numbers are grouped by subsection in tens (e.g. `REC-020..031` = backup file). NFR uses a sub-area: `NFR-<AREA>-<NNN>` (`SEC`, `SCR`, `PRV`, `COPY`, `REL`, `POR`, `A11Y`, `PLT`, `LEG`).
- Acceptance criterion: `AC-<PREFIX>-<n>`.
- Contradiction: `C<n>`; open question: `Q<n>` (local to the file).
- Never renumber or reuse an ID. Deleted requirements stay as `~~ID~~ Removed: <reason, date>`.
- Code, tests and commits that implement a requirement SHOULD cite its ID (e.g. a test named `REC-026 rejects malicious kdf params`).

## Precedence

When documents disagree: ADR decision (latest dated user decision) > PROJECT_PLAN §2 > design notes > POC RESULTS (for partner behaviour, at their evidence level) > these specs > research reports. `docs/HANDOFF.md` sections marked historical and the two non-normative research reports (`cosmos-pay-competitive-report.es.md`, `wallets-smart-accounts-pollar.es.md`) never override.

## Traceability

| Spec | Decision / plan source | Design source | Validating POC | POC state (2026-11-29) |
|---|---|---|---|---|
| ONB | PROJECT_PLAN §2, §3; ADR-002; ADR-004 | recovery-r2-lite §7 | P16 (row 12 UX timing) | pending-manual |
| REC | PROJECT_PLAN §2; ADR-004; ODD S3 | recovery-r2-lite §2–§9; recovery-cosmos-style §5 | **P16** `research/pocs/p16-r2-lite/` | automated layers passed (core 69/69, recover 6/6); device rows pending (Android build blocked by disk space) |
| BAL | PROJECT_PLAN §3, §5 | — | — | — |
| PAY | PROJECT_PLAN §3, §5; ADR-003 | qr-payment-and-round-up §3–§6 | P05b Manteca, P05d Ripio (QR 3.0) | not started |
| RUP | PROJECT_PLAN §3, §4 | qr-payment-and-round-up §2–§5b | P14 (tx size), P05b item 7 | not started |
| RMP | PROJECT_PLAN §3, §5; ADR-003 | — | **P05a** Pollar, **P05c** BlindPay, P05b Manteca, P05d Ripio | P05a and P05c offline done (58 and 59 tests), live probes pending; P05b/P05d not started |
| SAV | PROJECT_PLAN §3, §3b; ADR-007 venue constraint | — | P07 (venue), P16 row 3 (position recovery) | not started |
| FEE | PROJECT_PLAN §2, §3, §5b | — | P10 (sponsorship) | not started |
| SGD | PROJECT_PLAN §2, §5b | — | P05c `src/inspect-payout-tx.ts` (partial) | offline tests on synthetic txs |
| PLT | PROJECT_PLAN §5; research README §2 | cosmos-pay-deep-dive §C, §K | P05a/P05c `src/ramp-states.ts` (state handling only) | offline tests |
| AUT | ADR-007 (Proposed) | — | P08 | not started (Phase 2) |
| NFR | PROJECT_PLAN §1, §2b; ADR-001; ODD S2 | — | — | — |

## MVP release gates (from sources)

These are blockers, not features. Each is restated as a requirement in the linked spec.

| Gate | Source | Spec |
|---|---|---|
| Every ADR-004 recovery scenario has an observed result before real funds | ADR-004 | REC-080 |
| P16 device rows pass before ADR-004 becomes Accepted | ADR-004; P16 RESULTS | REC (status) |
| Ramp partner chosen by real tests | PROJECT_PLAN §2; ADR-003 | RMP (status) |
| AR regulatory posture decided with counsel | `docs/adr/README.md` ADR-009 | NFR-LEG-001 |
| Known P16 follow-up: corrupt active pointer blocks restore | `odd/tasks/takion-phase1-pocs.md` L9 | REC §9 |

## Open ADRs that these specs depend on

| ADR | Question | Status | Specs affected |
|---|---|---|---|
| ADR-001 | Account architecture (A1 now, A3 evolution) | Proposed | REC, SAV, AUT |
| ADR-002 | Signing provider (Para provisional) | Accepted provisionally; superseded in practice by R2 Lite candidate | ONB, REC, SGD |
| ADR-003 | Fiat partners | Proposed | RMP, PAY, RUP, FEE |
| ADR-004 | Recovery (R2 Lite candidate) | Blocking | REC, ONB |
| ADR-005 | Yield venue allowlist | Pending (P07) | SAV, RUP, SGD |
| ADR-006 | Fee sponsorship (Kora v3 vs vendor) | Pending (P10) | FEE |
| ADR-007 | Automation permissions | Proposed | AUT |
| ADR-008 | Backend, RPC, storage, observability | Pending | PLT, NFR |
| ADR-009 | AR regulatory posture | Blocking for production | NFR, RMP |
| ADR-010 | License for our code | Pending | REC (open-source tool), NFR |

## Cross-spec contradictions found while writing

| # | Contradiction | Sources | Spec reference |
|---|---|---|---|
| X1 | One recovery method (file **or** words) vs at least two methods, one not a passkey | recovery-r2-lite §8 vs ADR-004 product rules and recovery-cosmos-style §5.8 | REC §11 C1 |
| X2 | ADR-002 says iOS users always use Para and lists signer kinds `para-mpc` / `mwa-external`; PROJECT_PLAN §2 makes R2 Lite (local key) the candidate | ADR-002 vs PROJECT_PLAN §2, ADR-004 | ONB §9 Q1, REC §11 C2 |
| X3 | Two POCs implement different internal ramp transition graphs | P05a vs P05c `src/ramp-states.ts` | RMP §11 C1 |
| X4 | `Approve` allowed only in auto-save setup vs BlindPay off-ramp per-quote delegation | PROJECT_PLAN §5b vs P05c RESULTS §3 | SGD §6 C1, RMP §11 C2 |
| X5 | Idle auto-lock of a "vault session" vs R2 Lite per-operation biometric reads (no session key) | PROJECT_PLAN §5b vs recovery-r2-lite §2.4 | SGD §6 C2 |
| X6 | HANDOFF "Goal" still says no seed phrases and savings deferred; PROJECT_PLAN makes savings an MVP pillar and ships 12 words | `docs/HANDOFF.md` vs PROJECT_PLAN §2, §3 | — (HANDOFF names plan/ADRs as source of truth) |
| X7 | Ramp states list (11) lacks Manteca refund states used by QR design | PROJECT_PLAN §5 vs qr-payment §5b | RMP §11 C4 |
| X8 | ADR index still names Manteca/BlindPay/Ripio as direction while the user decision prioritises Pollar, which P05a shows has no ARS on Solana | `docs/adr/README.md`, ADR-003 | RMP §11 C3 |

## Sources for this index

- `docs/plan/PROJECT_PLAN.md`; `docs/adr/*.md`; `docs/design/*.md`; `docs/HANDOFF.md`; `docs/research/README.md`
- `odd/tasks/takion-phase1-pocs.md`
- `research/pocs/p05a-pollar/RESULTS.md`, `research/pocs/p05c-blindpay/RESULTS.md`, `research/pocs/p16-r2-lite/RESULTS.md`
