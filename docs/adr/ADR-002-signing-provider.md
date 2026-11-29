# ADR-002 — Signing provider: Para (provisional)

- Status: **Accepted provisionally**, conditional on P02 and P09
- Date: 2026-11-28

## Decision

Use **Para** (MPC embedded wallet) as the signing provider for the MVP, behind our own account adapter. It is accepted only if it passes:

| Gate | Pass condition |
|---|---|
| Security | No company-side key can move funds alone; the share distribution of the chosen Para configuration is documented |
| Recovery | Access restored on a second device; behaviour documented when the login method (email/Google) is lost (ADR-004) |
| Export / exit | A tested path to move funds without our backend and without Para's normal flow (P09) |
| DeFi compatibility | Para signs the yield venue's deposit and withdraw transactions and the round-up composite transaction (P07, P14) |
| Expo | Works in a development build on iOS and Android, including deep links and background return |

## Why Para over Privy

| | Para | Privy |
|---|---|---|
| Pricing (official page, 2026-11-27) | Free ≤1,200 MAU; Starter USD 200 (2.5k); Growth USD 500 (10k) | Free ≤499 MAU; USD 299 (500–2,499); USD 499 (2,500–9,999); above 50k signatures/month USD 2,000 base + USD 0.01/signature |
| Signature billing | None in the plans described | Overage after 50k signatures, which hurts round-ups and automation |
| Smart-account path | Documented integration as a Swig authority | Not checked |

Source: `docs/research/benchmarks-and-solana-infra.md` §4.2. Re-check prices before signing a contract.

## Relation to Cosmos Pay

Cosmos Pay keeps keys on the device (passkey PRF vault, encrypted backup, two-server recovery) and **removed** its Pollar custodial social login on 2026-09-27 (`docs/research/cosmos-pay-deep-dive.md` §E). Para MPC 2-of-2 is non-custodial in the sense that neither side signs alone, but it depends on Para's availability. That is a weaker self-custody posture than Cosmos Pay's. We accept it for MVP speed only if the P09 exit path passes. If it fails, the fallback is the Cosmos Pay-style on-device key (ADR-001, "considered").

## Alternative signer: Mobile Wallet Adapter / Seed Vault

Solana Mobile users (Seeker, Saga) can sign with the wallet they already have, through Mobile Wallet Adapter (MWA), with keys in Seed Vault where the wallet supports it. **They are not required to create a Para wallet.**

| Concern | Rule |
|---|---|
| Account | Their existing address is the asset account (A1 applies unchanged) |
| Signing | Per-transaction approval in their wallet app; use `signTransactions` (not sign-and-send) so our fee payer can co-sign sponsored transactions |
| Round-up | Same-transaction round-up works; `DEFERRED` round-ups are batched into the next signed action to avoid extra prompts |
| Recovery | Owned by their wallet; the app shows that clearly and does not promise Para-style recovery (ADR-004) |
| Automation | Subscriptions delegation set up once from their wallet, same as Para users |
| Platform | Android only; iOS users always use Para |
| UI | Show which account is active; never merge a Para balance and an external wallet balance without labelling the source |

The account adapter exposes the signer kind (`para-mpc` or `mwa-external`) and its capabilities, so flows can adapt (for example, fewer prompts).

## Consequences

- The skill `.claude/skills/para/SKILL.md` asks the agent to install a global CLI and log in. Do not follow that during research; install only inside a POC, with the user's consent.
- Client API keys stay in the app only if Para marks them publishable; secret keys stay in the backend.
