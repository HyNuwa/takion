# ADR-007 — Automation permissions: Subscriptions + leash on a conventional wallet, Swig only where it adds value

- Status: **Proposed** (Phase 2; validated by P08)
- Date: 2026-11-28

## Decision direction

Recurring savings in Phase 2 run on the **conventional wallet** (ADR-001 A1) with the Solana Foundation **Subscriptions** program plus **our own small leash-like program** (Sprouts pattern). Swig is reserved for cases its roles and subaccounts really need (AI agents, authority rotation, segregated savings).

## Evidence (read 2026-11-28)

Subscriptions program [C]:

- Repo `solana-foundation/subscriptions`, MIT, HEAD `973ffd2f` (2026-11-23). npm `@solana/subscriptions` 0.5.0.
- Mainnet `De1egAFMkMWZSN5rYXRj9CAdheBamobVNubTsi9avR44`, last deployed slot 438,440,823 (2026-08-10, v0.5.0). Upgrade authority `DXtFpbPj…` is a PDA; the repo says upgrades go through a Squads multisig [CC; threshold not decoded].
- Cantina audits: 2026-04-07 (14 findings, all fixed), 2026-06-26 (51; 38 fixed, 13 acknowledged), **2026-07-30 baseline at `d6b3a5dc`** (9; 4 fixed, **5 acknowledged**, including High 3.1.1 "old signed creates restore revoked permissions"). Root cause of the open ones: signed transactions carry no freshness deadline. 44 commits on `main` after the audited fixes are unaudited; mainnet runs v0.5.0.
- **Destination is not restricted** for fixed and recurring delegations; only merchant Plans have a destination whitelist (≤4 owners). It only does `TransferChecked`, never a lending deposit.
- It sets a SubscriptionAuthority PDA as the **single SPL delegate with `u64::MAX`** on the user's USDC account. Any other app's `Approve`, or a wallet's "revoke approvals" tool, silently breaks pulls; the delegation still reads Active.
- Setup needs only a normal Ed25519 signer, so Para and MWA wallets fit [I]. USDC (legacy SPL Token) has no Token-2022 caveats.
- Rent (recoverable): SubscriptionAuthority 0.00162864 SOL, recurring delegation 0.00235944 SOL; a sponsor can pay.

Sprouts leash [C]:

- `leash/` is **Apache-2.0** (reusable); `app/` and `api/` are FSL-1.1-ALv2 (not reusable by a competitor); art all rights reserved.
- Guards: top-level only, pinned addresses, signed puller, pull cap ≤ 5 USDC, instruction introspection binding pull → settle, settle proves the **user's receipt-token ATA** grew by ≥ a Pyth-priced floor. Mutation testing: 152/152 guards RED.
- Weakness: upgrade authority and admin is a **single on-curve key** ("lives on the owner's laptop"). Not externally audited.

## Feasibility on a conventional wallet

| Feature | Verdict | Trust boundary |
|---|---|---|
| Recurring weekly auto-save into lending | Works with Subscriptions + leash | On-chain: cap per period and proof the receipt landed in the user's ATA |
| Save X% of each incoming payment | Works with Subscriptions + leash | On-chain: cap per period. **X% is enforced off-chain** by our server (payment and pull are different transactions) |
| Daily batched round-ups | Works with Subscriptions + leash (Sprouts runs this in production) | Same as above |

Venue constraint: only venues that mint a **fungible receipt token to the user's ATA** fit (Kamino kTokens, Jupiter Lend jlTokens). Obligation-style positions that need the owner's signature do not. Funds pass through our puller account inside one atomic transaction; if any step fails, everything reverts.

## Where Swig earns its place

Multiple scoped roles per wallet (agent keys with program and destination allowlists), key rotation and recovery without changing the address, subaccounts that segregate savings, permissions over any instruction (deposit signed as the owner, funds never touch our server), and no exposure to the single-delegate conflict. These are Phase 3 needs (agents), not Phase 2 auto-save.

## Requirements if we build the leash

1. Upgrade authority and admin behind a **Squads multisig with a timelock** from day one (fix Sprouts' single key).
2. Per-user caps, not one global cap.
3. Setup transactions with a recent blockhash, never durable nonces (acknowledged stale-signature findings).
4. A collectability check before each pull, and a re-link flow when the delegate was cleared (show the user, do not retry silently).
5. Mutation-tested guards (Sprouts `mutate.sh` pattern) and an external audit before mainnet.
6. Pin the Subscriptions program version we tested against; diff against the audited commit before upgrades.

## P08 acceptance

Allowed pull + deposit + settle succeeds; over-cap, wrong destination, CPI wrapping, stale signed create after revoke, and cleared delegate all fail or are detected.
