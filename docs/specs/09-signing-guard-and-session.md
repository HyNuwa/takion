# SPEC-SGD: Signing guard and idle auto-lock

| Field | Value |
|---|---|
| Spec ID prefix | `SGD` |
| Status | **Decided** (PROJECT_PLAN §2 "Signing guard and idle auto-lock", §5b). Per-intent policy tables and the idle timeout value are **Open**. |
| Phase | MVP |
| Validated by | P05c `src/inspect-payout-tx.ts` (guard checks on a partner-prepared tx, synthetic tests, L2) |
| Related specs | [02 Recovery](02-wallet-custody-and-recovery.md) (vault unlock), [04 Send/QR](04-send-receive-and-qr.md), [06 Ramp](06-fiat-ramp.md), [08 Fees](08-fees-and-sponsorship.md) |

## 1. Purpose

Independent transaction validation before signing (PROJECT_PLAN §2b "Security"): the app and the backend decode every transaction and refuse anything outside what the user's operation needs. The vault session locks itself when idle.

## 2. Status

| Topic | Status | Source |
|---|---|---|
| Signing guard, Solana version of Cosmos Pay's `assertSafeToSign` | Decided | PROJECT_PLAN §5b item 2 |
| Pure module in the `takionpay-solana` library (formerly `packages/solana`) with its own tests; runs in app and backend | Decided | PROJECT_PLAN §5b item 2; ADR-011 |
| Idle auto-lock of the vault session | Decided | PROJECT_PLAN §5b item 3 |
| Idle timeout value | **Open** (Cosmos Pay offers 15 min / 1 h / 1 day / 7 days as a reference) | cosmos-pay-deep-dive §E "Vault" |
| Exact per-intent allowlists | **Open** until venue (ADR-005), partner (ADR-003) and sponsor (ADR-006) are chosen | — |

## 3. Requirements

### 3.1 Signing guard

| ID | Requirement | Source |
|---|---|---|
| SGD-001 | Every transaction MUST be decoded and checked by the guard before the user signs, per flow (intent type). | PROJECT_PLAN §5b item 2 |
| SGD-002 | The guard MUST check allowed Solana programs per intent type. | PROJECT_PLAN §5b item 2 |
| SGD-003 | The guard MUST check expected recipients and token mints. | PROJECT_PLAN §5b item 2 |
| SGD-004 | The guard MUST check account-close instructions (`CloseAccount`) and where rent goes. | PROJECT_PLAN §5b item 2 |
| SGD-005 | The guard MUST check delegations and authority changes (`Approve`, `SetAuthority`); these are allowed only in the auto-save setup flow (see §6 C1 for the ramp payout exception). | PROJECT_PLAN §5b item 2 |
| SGD-006 | The guard MUST check unexpected fees: priority fee caps, fee payer, extra transfers. | PROJECT_PLAN §5b item 2 |
| SGD-007 | The guard MUST refuse extra instructions unrelated to the operation. | PROJECT_PLAN §5b item 2 |
| SGD-008 | The guard MUST bound amounts by the confirmed quote. | PROJECT_PLAN §5b item 2 |
| SGD-009 | The guard MUST simulate the transaction with expected balance deltas per account; simulation is an extra layer, not a guarantee. | PROJECT_PLAN §5b item 2 |
| SGD-010 | The guard MUST be a pure module in the `takionpay-solana` library with its own tests, used by both the app and the backend, and both MUST run the same minor version. | PROJECT_PLAN §5b item 2; ADR-011 (G5) |
| SGD-011 | For partner-prepared off-ramp delegation transactions, the guard MUST enforce the P05c inspector checks: only Token/ComputeBudget programs; exactly one approval; authority = owner; source = owner ATA; mint matches; amount ≤ quote; pinned delegate; no unsigned non-owner signers. | P05c RESULTS §3 (`src/inspect-payout-tx.ts`) |
| SGD-012 | For ramp legs signed through a partner handler (e.g. Pollar `registerRampSigningHandler`), the handler MUST validate the payload before signing and return the signed payload without broadcasting. | P05a RESULTS ("must validate the payload… return the signed payload without broadcasting") |
| SGD-013 | **Proposed (not decided):** transactions SHOULD use a recent blockhash, never durable nonces, so a signed transaction cannot be replayed later. Rationale: ADR-007 requires this for delegation setup because of acknowledged stale-signature findings; extending it to every flow is not decided. | ADR-007 "Requirements" item 3 |
| SGD-014 | Signing MUST require a fresh biometric-authenticated vault read per operation (R2 Lite). | recovery-r2-lite §2.4; SPEC-REC REC-012 |

### 3.2 Idle auto-lock

| ID | Requirement | Source |
|---|---|---|
| SGD-020 | The vault session MUST lock automatically after inactivity. | PROJECT_PLAN §5b item 3 |
| SGD-021 | **Proposed (not decided):** default idle timeout 15 minutes, matching the shortest Cosmos Pay option. Rationale: a value is needed to test SGD-020; none is decided. | cosmos-pay-deep-dive §E |
| SGD-022 | After auto-lock, screens with balances or recovery material MUST require unlock again; the mnemonic MUST NOT stay in JS memory longer than the screen that uses it. | PROJECT_PLAN §5b item 3; P16 README "Security notes" (JS cannot guarantee zeroisation) |

## 4. Per-intent policy matrix (skeleton)

Rows are intent types from PROJECT_PLAN §5 item 1. Cells marked "TBD" depend on open ADRs.

| Intent | Allowed programs | Delegation/authority | Close account | Notes |
|---|---|---|---|---|
| `Payment` (P2P) | Token, Associated Token Account, ComputeBudget, (Memo if used) | Never | Never | recipient + mint must match intent |
| `QrPayment` funding (+ round-up) | Token, ATA, ComputeBudget, venue program (TBD, ADR-005) | Never | Never | amount = locked amount (Manteca JIT) |
| `SavingsDeposit` / `SavingsWithdraw` | Token, ATA, ComputeBudget, venue program (TBD) | Never | TBD | receipt mint must be the venue's |
| `RampOut` (BlindPay) | Token, ComputeBudget | One `Approve` bounded to quote, pinned delegate | Never | SGD-011 |
| `RampIn` | — (no user signature expected) | — | — | detection only |
| Auto-save setup (Phase 2) | Subscriptions program, leash program | Yes (only flow allowed by §5b) | — | SPEC-AUT |

The program lists for `Payment` and the "Never" cells are **Proposed (not decided)** derivations of SGD-002..SGD-007.

## 5. Acceptance criteria

- **AC-SGD-1** Given a `Payment` intent, when the transaction contains a `SetAuthority`, then the guard refuses it.
- **AC-SGD-2** Given a payout delegation whose amount exceeds the quote, when inspected, then signing is refused.
- **AC-SGD-3** Given a transaction with a priority fee above the cap, when inspected, then it is refused.
- **AC-SGD-4** Given a simulation whose balance deltas differ from the expected ones, when inspected, then signing is refused.
- **AC-SGD-5** Given the app idle past the timeout, when the user returns, then balances and signing require unlock.
- **AC-SGD-6** Given the same transaction bytes, when the guard runs in the app and in the backend, then both return the same verdict (shared pure module).

## 6. Contradictions and open questions

| # | Item | Sources | Decided by |
|---|---|---|---|
| C1 | §5b allows `Approve` only in auto-save setup; BlindPay off-ramp requires a per-quote `Approve` the user signs. | PROJECT_PLAN §5b; P05c RESULTS §3 | Guard policy revision when ADR-003 picks the partner |
| C2 | R2 Lite authenticates every operation with biometrics (no long-lived session key), so "idle auto-lock of the vault session" applies only to UI session state, not to key access. | recovery-r2-lite §2.4; PROJECT_PLAN §5b item 3 | User / design |
| Q1 | Idle timeout value and user configurability | User |
| Q2 | Which RPC simulates (and trust in it) | ADR-008 |

## 7. Sources

- `docs/plan/PROJECT_PLAN.md` §2, §2b, §5, §5b
- `docs/research/cosmos-pay-deep-dive.md` §E "Transaction guard", "Vault"
- `docs/research/cosmos-pay-competitive-report.es.md` errata header (ideas adopted) — non-normative
- `docs/design/recovery-r2-lite.md` §2.4
- `docs/adr/ADR-007-automation-permissions.md` "Requirements if we build the leash"
- `research/pocs/p05c-blindpay/RESULTS.md` §3; `research/pocs/p05a-pollar/RESULTS.md`
