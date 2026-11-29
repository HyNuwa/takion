# ADR-001 — Account architecture: conventional wallet, smart account, or both

- Status: **Proposed** (open until P03, P06, P07 and P08 report)
- Date: 2026-11-28
- Review trigger: any of those POCs reports, or Phase 2 (automation) is scheduled

## Context

Payments and savings are equal MVP pillars (`docs/plan/PROJECT_PLAN.md` §1). Para is the provisional signer (ADR-002). The question is which **account** holds the user's assets: a conventional Ed25519 address signed through Para, a Swig smart account (PDA) with Para as an authority, or both.

The input document `docs/research/wallets-smart-accounts-pollar.es.md` ranked Para + Swig first, but gave **automation 25%** of the weight. Under the corrected vision, automation and agents are future capabilities and must not dominate the MVP choice.

## Non-negotiable criteria (pass/fail, not weighted)

1. Our company and backend never hold unilateral, unlimited authority over user funds.
2. Recovery is tested before real money (ADR-004).
3. The ramp partner can deliver to and withdraw from the asset address (P05/P06).
4. The yield venue accepts deposits and withdrawals from the asset address (P07).

## Alternatives

| ID | Architecture |
|---|---|
| **A1** | Para conventional wallet for both payments and DeFi savings |
| **A2** | Para + Swig from day one: one shared smart account for everything |
| **A3** | Para wallet for payments + a separate Swig account for programmable savings, one unified UI |

Considered and not prioritized:

- **Own on-device key, Cosmos Pay style** (BIP-39 on device, passkey PRF vault, encrypted backup, two-server recovery). This is the purest self-custody and matches our first inspiration. But Cosmos Pay needed two independent recovery servers and a custom biometric plugin, and WebAuthn PRF has gaps (iOS < 18, some Android providers). That is own crypto and recovery operations, which the MVP should avoid. Revisit if Para fails P02 or P09.
- **Squads Smart Account** instead of Swig. Its audits are stronger (OtterSec + Certora, with formal verification) than Swig's (Accretion 2025, Halborn Aug 2026 executive summary only). Keep it as the fallback smart account if Swig fails P03, P06 or P13.

## Weighted matrix (heuristic, 1–5; to be replaced by POC evidence)

Weights: security 20%, user experience 20%, recovery 15%, payments 15%, DeFi savings compatibility 15%, development speed 15%. **Automation is scored apart** and only breaks ties. Total = weighted sum × 2 (scale 0–10).

| | Security | UX | Recovery | Payments | DeFi savings | Speed | **Total** | Automation (separate) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A1 Para conventional | 3 | 5 | 3 | 5 | 5 | 5 | **8.6** | 3 |
| A2 Para + Swig shared | 4 | 4 | 4 | 3 | 3 | 2 | **6.8** | 5 |
| A3 Para payments + Swig savings | 4 | 3 | 3 | 5 | 3 | 3 | **7.0** | 5 |

Why these scores:

- **Security**: A1 depends on Para's 2-of-2 MPC configuration and has no on-chain limits. A2/A3 add on-chain roles but also program risk and upgrade-authority risk.
- **UX**: A1 has one address. A2 adds a PDA address (receiving to the wrong derived address can lose funds). A3 has two accounts and internal moves the UI must hide without lying about where money is.
- **Recovery**: A2 can register an independent backup authority on-chain. A3 has two recovery stories to explain and test.
- **Payments**: A1/A3 pay from a plain address that every ramp, Solana Pay wallet and explorer understands. A2 needs every ramp to accept a PDA (P06, unproven).
- **DeFi savings**: a plain address works with any venue. A PDA needs each venue to accept CPI from the smart-account program (P07, unproven).
- **Automation**: A1 is not zero. Capped recurring delegation through the Subscriptions program works on a plain wallet (Sprouts). Smart accounts score higher for agents, rotation and multiple roles.

## Savings types, kept apart

| Savings type | A1 | A2 | A3 |
|---|---|---|---|
| Flexible DeFi savings (user signs each deposit/withdrawal) | Yes, simplest | Yes, if P07 passes | Yes, if P07 passes |
| Round-up inside a payment (user signs the payment) | Yes | Yes | Needs a cross-account transfer in the same tx |
| Recurring auto-save | Subscriptions delegation (P08) | Swig roles | Swig roles |
| AI agents with scoped permissions | Weak (delegation is amount/period only) | Strong | Strong, and blast radius limited to savings |

## Migration cost: conventional wallet → smart account

The Para + Swig integration makes Para an **authority** of a new Swig account. It does **not** turn the existing Para address into a smart account. The asset address changes. Moving costs:

| Item | Cost or risk |
|---|---|
| Token balances | One transfer per token, plus a new token account in the PDA (~0.00149 SOL ≈ USD 0.107 rent each at 2026-11-27 prices) |
| DeFi positions | Withdraw and redeposit: can hit utilization pauses (Jupiter Lend), slippage, lost reward accrual or lockups |
| Ramp registrations | KYC'd deposit addresses and payout origins registered at the ramp partner must be re-registered or re-verified |
| Payment identifiers | Saved Solana Pay QR codes, aliases and contacts pointing at the old address must be remapped |
| Delegations | Any Subscriptions delegation on the old wallet must be revoked and re-granted |
| History and support | Activity spans two addresses; tax and support tooling must join them |
| User trust | Users must understand why "their account" moved; a migration bug here is a fund-loss bug |

**A3 avoids most of this.** The payments wallet never moves. Only savings positions move once, from the conventional wallet into the new savings account, when the user turns on automation. That makes A1 → A3 an **additive** path instead of a migration.

## Provisional direction (not a decision)

Start with **A1** for the MVP, and keep **A3** as the evolution path for Phase 2. Do not build A2 unless P06 and P07 show that ramps and venues treat a PDA like a plain address.

What would change this: P08 failing (automation then needs a smart account sooner), P06 + P07 passing cleanly (A2 becomes cheaper), or Para failing P02/P09 (revisit the signer, see ADR-002).

## Evidence checked on 2026-11-28

| Fact | Source |
|---|---|
| Swig program is AGPL-3.0; TS SDK `swig-ts` is Apache-2.0 | `anagrambuild/swig-wallet` README "License" (HEAD `c641278379`); `anagrambuild/swig-ts/LICENSE.txt` |
| Swig audits: Accretion 2025 and Halborn Aug 2026 (**executive summary only**) | `anagrambuild/swig-wallet/audits/` |
| Squads Smart Account program is also AGPL-3.0 | GitHub license metadata, `Squads-Protocol/smart-account-program` |
| AGPL applies to the on-chain program source. Calling a deployed program through the Apache SDK is the common case; modifying or redeploying the program triggers AGPL obligations. **Confirm with counsel.** | Inference |

## Consequences

- Positive: fastest path to a working payments + savings MVP; any ramp and venue works with a plain address.
- Negative: no on-chain spending limits in the MVP; recovery depends on Para (ADR-004).
- Follow-up: keep the account adapter capability-based (`docs/plan/PROJECT_PLAN.md` §5) so A3 plugs in without touching the payments flow.
