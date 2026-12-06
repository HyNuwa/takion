# SPEC-FEE: Fees, fee breakdown and sponsorship

| Field | Value |
|---|---|
| Spec ID prefix | `FEE` |
| Status | Sponsorship and fee breakdown **Decided** (PROJECT_PLAN §2, §3, §5b). Sponsor implementation **Open**: Kora v3 self-hosted vs vendor (ADR-006 pending, P10 not run). Our own fee amount and revenue model **Open**. |
| Phase | MVP |
| Related specs | [04 Send/QR](04-send-receive-and-qr.md), [06 Ramp](06-fiat-ramp.md), [09 Signing guard](09-signing-guard-and-session.md), [02 Recovery](02-wallet-custody-and-recovery.md) (exit with sponsor down) |

## 1. Purpose

Users hold USDC, not SOL. Takion pays Solana network fees and token-account rent under a locked policy, and shows every cost before the user confirms.

## 2. Status

| Topic | Status | Source |
|---|---|---|
| Sponsored fees and token-account rent | Decided | PROJECT_PLAN §3 |
| Kora v3 self-hosted with a locked policy, or the vendor's sponsorship | **Open** (ADR-006) | PROJECT_PLAN §3; `docs/adr/README.md` |
| Fee breakdown before confirming | Decided | PROJECT_PLAN §2 (2026-11-28), §5b item 1 |
| Our fee and revenue model | **Open** | research README §4 Q7 |

Note: with R2 Lite (no embedded-wallet vendor), "the vendor's sponsorship" may not apply; see §8 Q2.

## 3. Requirements

### 3.1 Fee breakdown

| ID | Requirement | Source |
|---|---|---|
| FEE-001 | Every confirmation MUST show: network fee (sponsored or not), partner spread/fee, our fee, and the final ARS amount, with the quote's expiry. | PROJECT_PLAN §5b item 1 |
| FEE-002 | The breakdown MUST be shown **before** the user signs. | PROJECT_PLAN §5b item 1 ("before signing") |
| FEE-003 | Fee amounts MUST be integer atomic/minor units; spread MUST be derived from the partner's quotation fields (e.g. `commercial_quotation` vs `blindpay_quotation`) and shown, not hidden. | P05c RESULTS §1; PROJECT_PLAN §5 item 6 |
| FEE-004 | Partner fees included in leg amounts (e.g. Pollar "Pollar and app fees are included in the leg amounts") MUST still be itemized when the partner returns them separately (`providerFees[]`, `fees[]`). | P05a RESULTS "Two sets of fees" |
| FEE-005 | If the quote expires before signing, the breakdown MUST be recomputed from a new quote; nothing is signed at the old values. | qr-payment §4 |

### 3.2 Sponsorship

| ID | Requirement | Source |
|---|---|---|
| FEE-010 | A user with no SOL MUST be able to complete a payment, a round-up and a savings deposit. | PROJECT_PLAN §6 P10 |
| FEE-011 | The sponsor MUST pay creation of recipient/user token accounts (ATA rent ≈ 0.00149 SOL ≈ USD 0.107 at 2026-11-27 prices), which is the dominant per-user cost. | benchmarks §4.1 |
| FEE-012 | The sponsor policy MUST be locked: every fee-payer outflow flag false, narrow `allowed_programs` / `allowed_tokens`, low `max_allowed_lamports`, auth through our backend (never a browser key), Prometheus alerts, Keychain/KMS signer, Kora pinned to a tag and diffed against the audited commit. | benchmarks §7.3 item 2 |
| FEE-013 | Sponsorship requests MUST be authenticated by our backend, and abuse MUST be rejected (P10 "abuse is rejected"). | PROJECT_PLAN §6 P10; benchmarks §7.3 item 2 |
| FEE-014 | The policy MUST prevent rent-refund drains: account-close instructions in sponsored transactions MUST be checked for where rent goes. **Proposed (not decided):** refuse any sponsored `CloseAccount` whose rent destination is not the sponsor that paid that rent. Rationale: the sources name the check and the drain risk, not the exact rule. | benchmarks §4.1 (Privy warning), §7.4 "Paymaster drain"; PROJECT_PLAN §5b item 2 ("account-close instructions and where rent goes") |
| FEE-015 | The fee-payer signature MUST be added by co-signing a transaction the user signed (`signTransactions`, not sign-and-send, for MWA). | ADR-002 "Signing" |
| FEE-016 | Kora v3.0.0 (2026-11-25) MUST NOT be relied on beyond its audited commit (`8c592591`) without a re-check. | benchmarks §4.1; research README §5; HANDOFF |
| FEE-017 | If the fee sponsor is down, the user MUST still be able to exit (possibly paying the fee themselves) without extra custody. | ADR-004 "Decision rule" |
| FEE-018 | Priority fees MUST be capped and checked by the signing guard. | PROJECT_PLAN §5b item 2 ("priority fee caps, fee payer") |

## 4. Data model: FeeBreakdown (Proposed)

| Field | Type | Source |
|---|---|---|
| `networkFeeLamports` | integer | PROJECT_PLAN §5b |
| `networkFeeSponsored` | boolean | PROJECT_PLAN §5b |
| `rentLamports` | integer | benchmarks §4.1 |
| `partnerFees` | list `{kind: flat\|partner\|billing\|provider, amountMinor, currency}` | P05a, P05c |
| `spreadBps` | integer | P05c `src/quotes.ts` |
| `ourFeeMinor` | integer | PROJECT_PLAN §5b ("our fee") |
| `finalArsMinor` | integer | PROJECT_PLAN §5b |
| `quoteExpiresAt` | timestamp | PROJECT_PLAN §5b |

## 5. Acceptance criteria

- **AC-FEE-1** Given a user with 0 SOL and 10 USDC, when they pay 5 USDC with a round-up, then the transaction lands and their SOL balance is still 0.
- **AC-FEE-2** Given a sponsored transaction that includes a `CloseAccount` sending rent to a third address, when submitted to the sponsor, then it is refused.
- **AC-FEE-3** Given any confirmation screen, when it renders, then it shows network fee (sponsored flag), partner fee/spread, our fee, final ARS and quote expiry.
- **AC-FEE-4** Given the sponsor is unreachable, when the user withdraws to an external wallet paying the fee themselves, then the withdrawal succeeds.

## 6. Error and edge cases

| Case | Behaviour | Source |
|---|---|---|
| Sponsor unavailable | Offer user-paid exit; never block funds | ADR-004 |
| Fee-payer key leak | Policy limits blast radius; alerts | benchmarks §7.4 |
| Kora upgrade with breaking changes | Pin version; re-audit diff | benchmarks §4.1 |

## 7. Open questions

| # | Question | Decided by |
|---|---|---|
| Q1 | Kora self-hosted vs vendor sponsorship vs own fee payer | ADR-006, P10 |
| Q2 | With R2 Lite there is no embedded-wallet vendor; which "vendor sponsorship" remains? | ADR-006 after ADR-004 |
| Q3 | Our fee: amount, where taken, and whether it is in USDC | Revenue decision (research README §4 Q7) |
| Q4 | Who pays rent for a payee's ATA on P2P sends to non-Takion wallets (sponsorship abuse vector) | ADR-006 |

## 8. Sources

- `docs/plan/PROJECT_PLAN.md` §2, §3, §5b, §6 (P10)
- `docs/adr/ADR-002-signing-provider.md` "Alternative signer"
- `docs/adr/ADR-004-recovery.md` "Decision rule"
- `docs/research/benchmarks-and-solana-infra.md` §4.1, §7.3, §7.4
- `docs/research/cosmos-pay-deep-dive.md` §K #4
- `research/pocs/p05a-pollar/RESULTS.md`, `research/pocs/p05c-blindpay/RESULTS.md` (quote fees)
