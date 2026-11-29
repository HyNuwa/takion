# Benchmarks (Sprouts, Vaquita, Conta.vc) and Solana "invisible Web3" infrastructure

Research date: 2026-11-27. Scope: the three secondary benchmarks, the Solana stack available in late 2026 for keyless/gasless UX, and LATAM fiat rails with APIs. Cosmos Pay is covered separately in `cosmos-pay-deep-dive.md`.

Evidence labels used throughout:

| Label | Meaning |
|---|---|
| **[C]** | Confirmed from a primary source: source code at a pinned commit, on-chain data, official docs, terms, or official pricing pages |
| **[CC]** | Company claim: stated by the company itself but not independently verifiable |
| **[I]** | Inference: my reasoning from confirmed facts |
| **[U]** | Unverified: secondary source only, or could not be checked |

Source IDs like (S12) refer to the Sources list at the end. Prices and APYs change often; each one carries its date.

---

## TL;DR

1. **Sprouts' "leash" is real, open source and verifiable** [C]. It is not a plain SPL `approve`. The user grants a **recurring delegation** (per-day cap, `periodLengthS = 86400`) through the Solana Foundation **Subscriptions program** (`De1egAFM…`) to a **PDA of Sprouts' own Pinocchio program**. That program only lets the server pull USDC when a `settle` instruction later in the same transaction proves that the user's own receipt account (lending receipt, stake or coin account) grew by at least 98.5% of the value (99.4% for USDC lending), priced with Pyth `price − conf` (S1–S6).
2. **The input reports got Conta.vc's chain wrong.** Its terms say the balance is **cBRL on Base**, backed 1:1 by **BRLA (Avenia)**. Wallets and passkeys come from **Privy**, Pix runs through **Woovi** (a BCB-authorized payment institution) and **Hodle**, and **Avenia** does conversion and KYC. It is not Solana, and Nora's BRS is not its current backing (S28, S32, S33) [C]. Conta is Colosseum-backed (S27, S34).
3. **Vaquita is now a Stellar product** with a Soroban `vaquita-pool` contract. The contract keeps the principal on early withdrawal and moves the interest into a pro-rata reward pool. The web app uses **Pollar** for passkey/email/device wallets and Anclap SEP-24 (S17–S21) [C]. Its Base version (now shut down) used **Privy email+passkey with `sponsor: true`** (S23) [C]. Measured TVL on 2026-11-27 was **$28.3k** (peak $42.4k on 2026-10-10) (S26) [C].
4. **On Solana, everything needed for invisible Web3 exists and is maintained in late 2026.** That includes Kora **v3.0.0**, released 2026-11-25 with breaking changes; `@solana/kit` 8.6; the Subscriptions program (Cantina-audited); Solana Keychain 2.0; and a secp256r1 precompile that has been **active on mainnet since slot 345,600,000 (2025-06-09)** (S36, S14, S49–S51) [C].
5. **The passkey-native smart wallets are at different maturity levels.** The **Squads Smart Account** has OtterSec and Certora audits plus formal verification. **Swig** has audits from Accretion (2025) and Halborn (Aug 2026, executive summary). **LazorKit** says "Pre-audit. Do not use in production." (S46–S48) [C].
6. **Embedded wallet pricing models do not compare directly.** Privy charges per MAU: free up to 499, $299 for 500–2,499, $499 for 2,500–9,999, with 50k signatures included. Para charges per MAU: free up to 1,200, then $200 and $500. Turnkey charges per signature ($0.05 on Pro). Squads Grid is free up to 1k MAU without sponsorship, and Pro costs $499 with fee sponsorship (S39–S45) [C].
7. **Local-currency stablecoins on Solana are almost absent.** USDC has $6.73B circulating on Solana. MXNe has ~417k units, COPM ~4k, and BRZ ~$87k. wARS/wBRL (Ripio), BRLA and MXNB (Bitso/Juno, on Arbitrum) are **not on Solana** (S55, S63, S64, S66) [C]. A Solana product should hold **USDC** and display local currency, or wrap like Conta's cBRL [I].
8. **Fiat rails that settle on Solana with public APIs and a sandbox:** BlindPay (Pix, SPEI, AR Transfers 3.0, PSE/Bre-B; dev instances auto-approve KYC), Manteca (AR CVU/QR 3.0, Pix, SPEI, Bre-B, Yape/Plin; **CNV PSAV No. 21**; runs end-user KYC itself), Koywe (Solana USDC/USDT; B2B), and AlfredPay (Solana USDC) (S60–S62, S65) [C/U].
9. **Regulation (not legal advice):** Argentina's PSAV regime is RG 994/2024 → RG 1058/2025 → RG 1172/2026 (in force 2026-10-16), which reportedly **excludes decentralized protocols without a controlling person** and sets individual thresholds (S67–S69) [C/U]. Brazil's BCB 519/520/521 took effect 2026-02-02 (S70) [U]. Conta's structure (a Delaware Inc. that says it "não é instituição financeira nem instituição de pagamento" plus licensed partners) is the clearest example of inheriting compliance from partners (S28) [C].
10. **Patterns to adopt:** bounded delegation (Subscriptions + a small value-invariant program), a sponsored fee payer with a locked policy (Kora `free`/`fixed` + Keychain/KMS), passkeys with **mandatory multi-method recovery** (Conta's "no recovery" is a liability), the stablecoin sandwich with a regulated ramp partner, and Helius webhooks for payment detection.

---

## 1. Sprouts (sprouts.money, `money.sprouts.app`)

### 1.1 Identity and status

| Item | Finding | Label / Source |
|---|---|---|
| Product | "Round-ups into SKR that your Seeker keeps and a yield manager grows… Acorns for the Solana Seeker." It rounds up every swap the linked wallets sign and plants the change each morning into SKR, stORE and lending. | [C] S1 |
| Hackathon | 1st place in Solana Mobile CLOCK IN, $30k USDC. Submission counts differ by source (438 / 469 / 659). | [U] S16 |
| Source | `donlucasx/sprouts` is **public**, at HEAD `fa6fadf048d21c4b998582e850206c83a591695e` (2026-11-27). `donlucasx/sprouts-apk` (`f7deb41`) contains only a README for APK distribution. | [C] S1, S15 |
| Licensing | `leash/` is Apache-2.0. `app/` and `api/` are FSL-1.1-ALv2 (no competing use; each release becomes Apache-2.0 after 2 years). Art and brand are all rights reserved. The `app/LICENSE` inherited from `expo-kit-wallet` (Apache) was "retained in error" until 2026-10-28. | [C] S12 |
| Access gate | Requires a Solana Mobile phone (Seeker or Saga) holding a **Genesis Token**. | [C] S11 (terms text in code) |

### 1.2 Architecture (from code)

| Layer | Stack | Label / Source |
|---|---|---|
| App | Expo SDK 57, React Native 0.86.2, React 19.2, `@solana/kit` ^7, `@wallet-ui/react-native-kit` (Mobile Wallet Adapter sign-in with the Seed Vault), `react-native-android-widget` (home-screen garden widget), `expo-background-task`, `expo-notifications`, MMKV, `heroui-native`, Uniwind/Tailwind. Built with EAS cloud builds. MWA needs a dev build, not Expo Go. The app "holds no key and no secret". | [C] S1, S8 |
| API | Next.js 15.5 on Vercel, Supabase Postgres, `@solana/kit` ^7.1 plus `@solana-program/*`, `@solana/subscriptions` 0.5.0, `@pythnetwork/pyth-solana-receiver` 0.16, Jupiter (quote and swap-instructions API), Helius enhanced webhook (`/api/webhooks/helius`) for booking round-ups, and SIWS-style auth (`auth/nonce`, `auth/verify`). | [C] S1, S8 |
| Jobs | Vercel crons: `/api/cron/swap-check` at 13:00 UTC and `/api/cron/plant` at 14:00 UTC daily. A `first-planting` cron also exists. | [C] S9 |
| AI | "AI Yield Manager's daily run (Claude Haiku, numbers in, a split out, code picks the lender)". The code comment says it moved to "Claude Haiku 5.5". | [C] S1, `api/src/lib/anthropic.ts` |
| On-chain | Pinocchio program `GyBmDLN72kg6xwAnZfj9c7fjeaJ3GvhkHNhFns83f8f7`, deployed at slot 453,625,877. The README reports an OtterSec `solana-verify` VERIFIED build. | [C] S1, S10, S13 |

### 1.3 "The leash": precise delegation design

How the user grants permission (`api/src/lib/subscriptions.ts`) [C] S5, S14:
1. The trading wallet signs **one transaction**, through Phantom or MWA, with the wallet as fee payer (`user-tx.ts`). It contains (a) `InitSubscriptionAuthority`, which makes the per-(user, mint) **Subscription Authority PDA** the single SPL delegate on the user's USDC ATA with a `u64::MAX` approval, and (b) `CreateRecurringDelegation` with `delegatee = leash PDA`, `amountPerPeriod = capRaw`, `periodLengthS = 86_400`, `expiryTs = 0` (no expiry) and a nonce.
2. The SA PDA can only move tokens when a Delegation PDA authorizes it. This is the Subscriptions program design: "as secure as traditional approval-based delegations while enabling multiple simultaneous delegations".

How the server pulls (`leash/program/src/lib.rs`) [C] S2:

| Guard | What it enforces |
|---|---|
| `GUARD:TOP_LEVEL` | Instructions must be top-level (stack height 1), so no CPI wrapping is possible. |
| `pull` | Only the configured `puller` key may call it. The leg must be enabled. The leash PDA is `["leash", delegator, user]`. Token, Subscriptions and USDC addresses are **pinned constants**. The receiver must be the puller's own USDC ATA. `0 < amount ≤ max_pull_raw` (header `max_pull_raw ≤ MAX_PULL_CEILING = 5_000_000`, which is 5 USDC). |
| Instruction introspection | Exactly one other leash instruction may appear in the transaction, after the pull: a `settle` whose data equals `[1][leg][pre][min_out][amount]`, with the exact account keys. |
| Floor | `floor = amount × (10000 − fee_bps − tol_bps)/10000`, converted at the Pyth **`price − conf`** (lower bound), with `max_age_s` 60 s (600 s for cbBTC) and a confidence cap. Lending legs also use the venue's exchange rate. |
| `settle` | Re-reads the receipt, price and rate. It reverts unless `post − pre ≥ min_out` **and** `≥ floor`. |
| CPI | `transferRecurring` on the Subscriptions program, signed by the leash PDA (`invoke_signed`). |
| Admin | `init_config`, `set_header` and `set_leg` require `ADMIN = GrHSwz…`, a key pinned in code. The `set_header` instruction handles puller rotation. |

Parameters (`api/src/lib/leash.ts`) [C] S6: every leg has `feeBps: 50`, which is the 0.5% planting fee. Non-lending legs have `tolBps: 100`, so the floor is 98.5%. USDC-lending legs (Kamino K-Lend, Jupiter Lend) have `tolBps: 10`, so the floor is 99.4%. These numbers match the input report's 98.5% and 99.4%. There are 8 legs: SKR stake, stORE, USDC K-Lend, USDC JLend, SOL K-Lend, SOL JLend, hSOL and cbBTC.

**Who enforces what** [I]: the **daily cap** is enforced by the Subscriptions program (`amountPerPeriod` per 86,400 s). The **destination and value** are enforced by the leash. The leash's upgrade authority is still the single key `GrHSwz…` on-chain (S13). The README itself says "A multisig is planned". A compromised upgrade key could therefore replace the leash and drop the destination check. Even then the Subscriptions period cap still bounds the loss to at most one day's cap per linked wallet. **Lesson:** put upgrade authority behind a multisig with a timelock (Vaquita's Soroban pool has `propose_upgrade`, `execute_upgrade` and `lock_upgrades_forever`; S18).

Operational gotcha found in the code [C] S5: a wallet's own "revoke approvals" tool can clear the SPL delegate while the SA and the delegation stay in place. Every pull then fails with token error `0x4`. Sprouts handles this by re-approving the SA during re-link.

### 1.4 Fees, gas and rent

| Item | Finding | Label / Source |
|---|---|---|
| Fee | 0.5% per planting (`PLANTING_FEE_BPS = 50`). No fee on yield or withdrawals per the terms. A Pro tier with Yield Manager, auto-lending and tax reports is free during launch. | [C] S6 for the fee; [U] input report for the Pro details |
| Who pays gas | **Planting** transactions use `setTransactionMessageFeePayerSigner(puller, …)`, so the server pays. The **link** transaction is paid by the user's wallet. There is **no Kora**; the server's puller keypair pays fees. | [C] S7 |
| Rent | Terms: "The coin and lending receipt accounts in your wallet need a small one-time rent in SOL. Whoever paid it, the rent stays with the account, and you get it back if you empty and close it." | [C] S11 |
| Address Lookup Tables | `alt.ts` is used to fit pull + swap + deposit + settle under 1,232 B (GATES.md documents 846–1,267 B attempts). | [C] S10 |

### 1.5 UX hooks

- The garden metaphor, with plants growing per position, plus an **Android home-screen widget** (`EnsoWidget.tsx`, `AddWidget.tsx`) [C] S8.
- **No daily signing**: the user signs once to link and again only to withdraw. Withdrawals are signed with the Seed Vault [C] S1.
- Safety copy is written as a plain promise: "even if our server is hacked, it can only move your daily round-up (max $5) into your own savings" [CC] S1.
- Traction: "2,000+ swaps rounded up" (X post) and 4.1★ from 10 reviews on SeekerTracker [U] input report.

### 1.6 What transfers to the new project

| Adopt | Avoid |
|---|---|
| Use the Subscriptions recurring delegation and a minimal value-invariant program instead of an unlimited `approve` to a hot key | A single-key upgrade authority |
| Pin every external address in code and use instruction introspection to bind pull→settle | Hardware gating (Seeker plus Genesis Token) for a mass LATAM audience |
| Batch to one asset per daily cycle so fees do not eat micro-deposits | Revenue that cannot cover costs: 0.5% of ≤$5/day is at most $0.025/day per wallet [I] |
| Gate each feature behind fork tests and mutation tests (GATES.md: 152/152 mutants RED) | |

---

## 2. Vaquita (vaquita.fi)

### 2.1 Repos and deployments

| Repo (commit) | What it is | Label / Source |
|---|---|---|
| `vaquita-labs/stellar` @ `1f2314ac2fdb` (2026-11-21) | The current monorepo. It holds `apps/web` (Next.js 16, R3F/Three.js, HeroUI, Zustand, TanStack Query, Stellar Wallets Kit 2.2, **Pollar SDK 0.12.1-rc.14**, PostHog, Ably), `apps/api` (Express plus Supabase), `apps/deployer` (DeFindex vault deployer), `admin`, `metrics`, `reconciler`, `observability`, and the Soroban contracts `vaquita-pool` and `vaquita-badges`. | [C] S17, S19 |
| `vaquita-fi/vaquita-base` @ `730534f` | The Solidity `VaquitaPool` (OpenZeppelin TransparentUpgradeableProxy) on top of a multi-strategy vault. | [C] S22 |
| `vaquita-fi/vaquita-eth-global` @ `e5889ed` | The Base/EVM frontend: Privy `loginMethods: ['email','passkey']`, `sendTransaction(…, { sponsor: true, uiOptions: { showWalletUIs: false } })`, wagmi/viem, R3F. Its README stack lists Express and **MongoDB**. | [C] S23 |
| `vaquita-fi/vaquita-lemon` @ `6744320` | A **Lemon Cash mini-app** on Base (`@lemoncash/mini-app-sdk` ^0.1.9, MiniKit/OnchainKit). It shows that local wallet super-apps can be a distribution channel. | [C] S24 |
| Other repos | Histories for Scroll, Worldchain, Lisk, Celo and Avalanche, plus a `vaults` fork. | [C] GitHub listing |

Deployments: DefiLlama methodology says "The Base deployment was shut down on 2026-08-06". Stellar TVL was **$28,342** on 2026-11-27, with a peak of **$42,386** on 2026-10-10. Base peaked at $4,777 on 2025-11-10. DefiLlama lists **0 audits** (S26) [C]. The contracts README links a **testnet** pool. The mainnet contract ID is not given in the repo README [C] S17.

### 2.2 Penalty and reward math (Soroban `vaquita-pool/src/lib.rs`) [C] S18

On `withdraw(caller, nonce)`:

```
gross    = vault.withdraw(shares)                      // DeFindex vault (Blend USDC strategy)
interest = max(gross - principal, 0)
if now < finalization_time:                            // early
    fee            = interest * early_withdrawal_fee / 10_000   -> protocol_fees
    reward_pool   += interest - fee                    // the rest of the forfeited interest goes to the pool
    pay            = gross - interest                  // principal is returned
else:                                                  // matured
    reward         = reward_pool[period] * principal / total_deposits[period]
    reward_pool   -= reward
    pay            = gross + reward
assert_solvent: contract balance >= total_reward_pool + protocol_fees
```

- The deposit ID is `sha256(caller_xdr || nonce)`, so a position is owned by construction, which prevents ID squatting [C].
- Upgrades go through `propose_upgrade` / `execute_upgrade` with a configurable timelock, and `lock_upgrades_forever` exists [C].
- Base version: `performanceFee` is charged on interest on **both** paths [C] S22. Its `_calculateReward` divides `rewardPool × position.shares` by `totalDeposits`, which mixes **shares with deposited amounts** [I: the result is skewed if the share price is not 1]. The Soroban version uses principal/deposits consistently [C].
- **Design caveat** [I]: the reward is pro-rata of the pool **at the moment of withdrawal**. Users who mature early take a share of a smaller pool than users who withdraw later, so payouts depend on withdrawal order. Penalties arriving after someone withdraws do not reach them. Copy this mechanic carefully: use epoch snapshots or index-based accrual.

### 2.3 Onboarding, gas and UX

| Item | Finding | Label / Source |
|---|---|---|
| Stellar wallet | Pollar (`@pollar/core` / `react`, `stellar-wallets-kit-adapter`). Recovery methods are add/remove passkeys, a confirmed email, approval from another device, and showing the recovery phrase. "Until one method exists the wallet signs nothing but its own setup." Device cosign is supported. | [C] S19 |
| EVM version | Privy email+passkey with native gas sponsorship (`sponsor: true`) and no wallet UI. | [C] S23 |
| Fiat | Next.js API routes for Anclap **SEP-10** challenge/token and **SEP-24** deposit/status. A team note reads: "Anclap takes 3% of the onramped money… There is no too many cheap options to onramp from ARS. And there is none for BOP." | [C] S21; [CC] S20 |
| Product | Terms of flexible, 1, 3 or 6 months; "Start with $1"; a 7.27% flexible APY shown as "today" with no date; principal is kept on early exit; streaks, coins, XP, trophies, a 3D island, and visiting friends' islands; "can't move, freeze or lend your savings anywhere you didn't choose." | [CC] S25 |
| Legal | The site names no legal entity, terms, countries or fee table. | [C] S25 |

### 2.4 What transfers to Solana

| Vaquita element | Solana equivalent | Label |
|---|---|---|
| Soroban `vaquita-pool` plus DeFindex vault | An Anchor/Pinocchio pool program depositing into Kamino or Jupiter Lend (or a Kamino vault) | [I] |
| Pollar passkey wallet | Swig, Squads Smart Account/Grid, or Privy/Para | [I] |
| Anclap SEP-24 | Solana has no SEP-24 equivalent. Use BlindPay, Manteca or Koywe REST APIs plus webhooks | [I] |
| `assert_solvent` invariant, upgrade timelock | Port them as is | [I] |

---

## 3. Conta.vc (+ Nora / BRS)

### 3.1 What the primary sources say (terms, docs, site, fetched 2026-11-27)

| Topic | Finding | Label / Source |
|---|---|---|
| Entity | "Conta Inc., a company organized under the laws of Delaware" | [C] S28 cl.1.1 |
| Not a bank | "A Conta.vc não é banco." "não é instituição financeira nem instituição de pagamento." The balance is not FGC-insured. There is no USD balance or US bank account. | [C] S28 cl.3.2–3.5 |
| Chain and token | The balance is **cBRL on Base**, "lastreado na proporção de 1 para 1 em stablecoins de real, atualmente a BRLA, emitida pela Avenia". Docs: "Na implantação atual na rede Base, o lastro configurado é BRLA." BRS (Nora) is mentioned only as "outra stablecoin de real compatível com o modelo". | [C] S28 cl.7, S32, S33 |
| Why cBRL | It wraps one or more BRL stablecoins so the balance does not depend on a single issuer. | [C] S33 |
| Admin powers | The cBRL contracts can pause, freeze and move cBRL "without the holder's signature" in listed cases (court orders etc.). | [C] S28 cl.7.3–7.5, S31 |
| Wallet and passkeys | "Wallet infrastructure and passkeys: **Privy**" (cl.1.4). Docs: "O conta.vc não mantém uma chave separada capaz de assinar por você"; users can register several passkeys. | [C] S28, S29 |
| Recovery | "A Conta.vc não tem meio de recuperar o acesso à conta." "A perda de todas as Passkeys e do acesso às suas cópias de segurança torna o saldo permanentemente inacessível." | [C] S28 cl.6.3 |
| Pix | Executed by **Woovi** (BCB-authorized IP, CNPJ 54.811.417/0001-63). The Pix gateway integration is by **Hodle**. Conversion and KYC are by **Avenia**. | [C] S28 cl.1.4, 2 |
| Gas | Network fees: the company "may sponsor them, and it can stop doing so". | [C] S28 cl.11.2 |
| Fees | R$0 monthly, Pix free (R$3,000 per transaction limit), **2.5%** on digital-dollar entry and exit, plus slippage. | [C] S30, S28 cl.11 |
| Backers | "Base Ecosystem Fund" and "Colosseum". | [C] S27 |
| Recognition | 1st place in the intermediate selection season of the Colosseum accelerator program (Blocknews, 2026-11-25). The article does not name a chain. | [C/U] S34 |
| Nora BRS | A BRL stablecoin that Nora says is "already live on Solana" with authorized minters and neobank partners. Its market cap is tiny. The input report's 10/20/40% yield share was not found in primary sources. | [U] S35 |

### 3.2 Takeaways

- Conta is the clearest **"inherit compliance from partners"** structure: a foreign software company with a non-custodial wallet, plus a licensed IP for Pix, plus a licensed issuer/converter that also runs KYC [C].
- Its **"no recovery" policy is a real product risk** for a mass audience. Treat it as an anti-pattern and adopt multi-method recovery (Pollar-style, or Swig/Squads roles) [I].
- Because Conta already uses Privy, which supports Solana, the same design is portable to Solana. The missing piece is a liquid BRL stablecoin on Solana [I] (S55).

---

## 4. Solana infrastructure for invisible Web3 (late 2026)

### 4.1 Fee sponsorship (gasless)

| Option | Status (2026-11-27) | Model | Notes | Label / Source |
|---|---|---|---|---|
| **Kora** (Solana Foundation) | **v3.0.0** (2026-11-25); TS SDK `@solana/kora` 0.3.0 | Self-hosted Rust JSON-RPC paymaster (`kora-cli`, Docker `ghcr.io/solana-foundation/kora`). Hosted providers include Openfort and Pimlico. | Pricing modes: `margin` (default: `total = (base + kora_sig + outflow + payment_ix + transfer_fee) × (1+margin)`), `fixed`, `free`. Signers: private key, Turnkey, Privy, Openfort, Vault (built on Keychain). Auth by API key or HMAC. Redis cache, Prometheus metrics. **v3 breaking changes:** removed `transferTransaction`, Crossmint signer, cluster-namespaced cache, a stricter fee-payer policy, and token transfers by the fee payer now require the mint in `allowed_tokens`. Audited by Runtime Verification through commit `8c592591`; **later commits are unaudited**. The README says `solana-keychain` "has not been audited", while the Keychain docs claim an OtterSec audit for specific commits, so check both. | [C] S36, S37, S38 |
| Privy native sponsorship | Live | Dashboard toggle plus `sponsor: true` (requires **TEE execution**) | Solana supports app-pays only. Privy warns that ATA-close rent refunds go to the owner and can **drain sponsorship**, so allowlist programs and cap amounts. | [C] S40 |
| Own fee payer (Sprouts style) | n/a | Server keypair as `feePayer` | The simplest approach, but you must build the policy checks yourself. | [C] S7 |
| Squads Grid Pro | Live | "fee sponsorship, where you sponsor all user fees billed in arrears" | $499/mo up to 5k MAU. | [C] S45 |
| Turnkey | Live | Gas sponsorship allowance per plan; "Solana rent sponsorship" on Enterprise | | [C] S41 |
| Octane (legacy) | Superseded by Kora | | | [I] |

Network cost inputs (mainnet RPC and Jupiter price, 2026-11-27) [C] S71: base fee is 5,000 lamports per signature. Rent-exempt minimum for a 165-byte token account is **1,488,440 lamports ≈ 0.00149 SOL ≈ $0.107** at SOL $71.93. Creating a user's USDC ATA is the dominant per-user sponsorship cost, not the per-transaction fees [I].

### 4.2 Keyless / embedded wallets and smart accounts

| Provider | Solana | Key model | Price (official page, 2026-11-27) | Label / Source |
|---|---|---|---|---|
| **Privy** (`@privy-io/react-auth` 3.52.1) | Yes | Embedded wallets, TEE execution | Free 0–499 MAU; **Core $299** (500–2,499); **Scale $499** (2,500–9,999). 50k signatures and $1M volume per month included. Above 10k MAU or 50k signatures: $2,000 base + $0.05/MAU + $0.01/signature. | [C] S39 |
| **Para** (`@getpara/react-sdk` 3.30) | Yes ("EVM, Solana, Stellar, Sui…") | MPC, native passkeys | Free ≤1,200 MAU; Starter $200 (2.5k); Growth $500 (10k); Scale $1,000 (25k) | [C] S42 |
| **Turnkey** | Yes | TEE key storage plus policy engine | Pay-as-you-go: 25 signatures free, then $0.10. **Pro $99**: up to 2k wallets, **$0.05/signature**. Enterprise from $0.0015/signature. | [C] S41 |
| **Dynamic** (now on fireblocks.com) | Yes ("Gasless Transactions (EVM & Solana)") | TSS-MPC | Growth $249/mo up to 5k MAU, +$0.05/MAU | [C] S43 |
| **Crossmint** | Yes | Custodial or smart wallets | Not checked. Kora v3 **removed** the Crossmint signer. | [U] / [C] S36 |
| **MetaMask Embedded Wallets** (ex-Web3Auth) | Native Solana | MPC | ~1k free, from ~$69/mo; sources conflict | [U] S44 |
| **Squads Smart Account / Grid** | Native | On-chain smart account (`SMRTzfY6…`), passkey signers; Grid creates a 1/1 passkey smart account | Grid Basic free ≤1k MAU (users pay fees in USDC/SOL); Pro $499 ≤5k; Enterprise adds ACH/SEPA/Wire ramps, virtual accounts and KYC | Audits: OtterSec plus Certora, with Certora formal verification [C] S45, S46 |
| **Swig** (`swigypWHEksbC64pWKwah1WTeh9JXwx8H1rJHLdbQMB`, `@swig-wallet/kit` 3.0.0) | Native | Smart wallet with role/authority model (passkey r1, session keys, server signer, program), plus Swig IDP (social login with ZK proof) and a paymaster | Pricing not checked | Audits: Accretion 2025, Halborn Aug 2026 (exec summary) [C] S47 |
| **LazorKit** (`@lazorkit/wallet` 3.4.1) | Native | Passkey smart wallet (Pinocchio program-v2), RBAC, spending limits | Open source | **"Pre-audit. Do not use in production."** [C] S48 |
| Pollar | Stellar only (as used by Vaquita) | Passkeys, email, device cosign, phrase | n/a | [C] S19 |

**secp256r1 / passkeys on-chain** [C] S49: feature `enable_secp256r1_precompile` (`srremy31J5Y25FrAApwVb9kZcfXbusYMMsvTK9aWv5q`, "SIMD-0075: Enable secp256r1 precompile") is active on mainnet at slot **345,600,000**, block time 2025-06-09. The precompile account `Secp256r1SigVerify1111111111111111111111111` exists. Agave also defines a separate `secp256r1_syscall_enabled` feature ("SIMD-0565"); I did not check its activation [U]. Passkeys cannot sign Ed25519 transactions directly. They authorize a smart-wallet program that verifies P-256 through the precompile, or an MPC/TEE signer [I].

### 4.3 Server-side signing: Solana Keychain

`@solana/keychain` **2.0.0** (2026-10-01; 2.1.0-beta.1 on 2026-11-25) gives one signer interface over AWS/GCP KMS, Vault, Privy, Turnkey, Fireblocks and others, in TypeScript, Rust, Python and Go. It provides Kit plugins `keychainSigner` / `keychainPayer`. It "checks the signing hop, not the transaction", so it does no simulation or policy checks. Use it for the Kora fee payer and any "puller" key [C] S38, S50.

### 4.4 Client libraries and mobile

| Item | Status | Label / Source |
|---|---|---|
| `@solana/kit` | **8.6.0** (2026-10-28). Plugin clients; transaction v1 is the default for new code per the Foundation skill. | [C] S50, S51 |
| `@solana/web3.js` | **3.2.1** (2026-11-10), a class API rebuilt on Kit. Use it for migration, not for new code. Sprouts still pulls 1.99 for the Pyth receiver. | [C] S50, S8 |
| Solana Pay | v1.1 spec. A **transfer request** is a `solana:<recipient>?amount&spl-token&reference&label&message&memo` URL. A **transaction request** is a `solana:<https-link>` where the wallet GETs the label/icon and POSTs the account to get a transaction to sign. `@solana/pay` 1.0.26. | [C] S52, S50 |
| Mobile Wallet Adapter | v2.2.1 (2026-11-09); protocol package 3.0.2 | [C] S53 |
| Seeker Connect | One-tap "Connect with Seeker" for Expo/RN, Kotlin and web (announced 2026-10-21) | [U] S53 |
| Subscriptions program | `De1egAFMkMWZSN5rYXRj9CAdheBamobVNubTsi9avR44` (executable on mainnet). TS client `@solana/subscriptions` **0.5.0** (2026-08-10). Supports fixed and recurring delegations and merchant plans. SPL and Token-2022 (transfer hooks forwarded; destinations requiring `MemoTransfer` not supported). Rent: SA 0.00162864, recurring delegation 0.00235944 SOL (recoverable). Cantina audits, the latest dated 2026-07-30. | [C] S14 |

### 4.5 Stablecoins on Solana

| Asset | Solana facts (2026-11-27) | Label / Source |
|---|---|---|
| USDC (Circle) | SPL Token (legacy program), 6 decimals. On-chain supply 8.42B; DefiLlama circulating $6.73B. | [C] S54, S55 |
| USDT | SPL Token; $2.09B circulating | [C] S54, S55 |
| PYUSD | **Token-2022** with `permanentDelegate`, `transferFeeConfig`, `confidentialTransferMint`, `transferHook`, `metadataPointer`; $724M | [C] S54 |
| USDG (Paxos/Global Dollar) | Token-2022 with the same extension set; $385M | [C] S54 |
| USDY (Ondo) | SPL; ~6.77M supply. Yield ~3.75% per DefiLlama. | [C] S54, S56 |
| EURC | $75M | [C] S55 |
| **LATAM local** | **MXNe ~416,749** (Solana) units; **COPM ~4,193**; **BRZ ~$87k** (search snippet citing DefiLlama; the mint authority is enabled). **wARS/wBRL/wMXN (Ripio): EVM-only.** **BRLA: Polygon/Celo/Gnosis.** **MXNB (Bitso/Juno): Arbitrum.** BRS (Nora): reportedly on Solana, tiny. | [C] S55, S63, S64; [U] S66, S35 |

Token-2022 relevance [I]: if the product issues its own wrapper (a cBRL-style "local balance" token), Mosaic (`@solana/mosaic-sdk` 0.2.0) gives stablecoin templates with Pausable, PermanentDelegate, DefaultAccountState and sRFC-37 allow/block lists. Issuing a token pushes you toward regulated issuance, so avoid it in an MVP (S37 mosaic.md, S50).

### 4.6 Yield sources for a savings feature (DefiLlama yields API, snapshot 2026-11-27)

| Pool | TVL | APY (30-day mean) | Risk note | Source |
|---|---|---|---|---|
| Jupiter Lend USDC "Earn" | $453.5M | 4.91% (5.24%) | Variable rate; withdrawals can pause at 100% utilization (Sprouts terms note this) | S56 |
| Jupiter Lend USDT Earn | $15.3M | 5.26% | Same | S56 |
| Kamino Lend USDC "Steakhouse USDC" (curated) | $16.0M | 3.88% (4.11%) | Curator and market-config risk | S56 |
| Kamino Lend USDC "RockawayX RWA USDC" | $47.5M | 5.95% | Exposure to RWA collateral | S56 |
| Kamino "Institutional Commodity Yield" USDC | $42.3M | 8.0% | Off-chain / institutional collateral, so higher counterparty risk | S56 |
| Kamino / Sentora PYUSD | $105M | 7.35% (3.19% base + 4.16% rewards) | Reward-driven, so not sustainable as a baseline | S56 |
| Ondo USDY | $7.8M | 3.75% | Tokenized T-bill note, issuer and redemption KYC [U] | S56 |
| Protocol TVLs | Kamino Lend $1.13B; Jupiter Lend $956M; Save $59M; Loopscale $54M; **marginfi $25.6M** | | marginfi is now small; do not use it as a default | S57 |

Recommendation [I]: present yield as "variable, not guaranteed". Integrate one or two venues behind your own allowlist, and copy Sprouts' 60% concentration cap and its rule against selling existing positions (input report; terms).

### 4.7 Payment detection and indexing

| Provider | Price (official, 2026-11-27) | Relevant limits | Label / Source |
|---|---|---|---|
| Helius | Free $0 (1M credits, 10 RPS); **Developer $49** (10M, 50 RPS); **Business $499** (100M, 200 RPS, LaserStream gRPC included); Professional $999 (200M, 500 RPS). Webhook push costs 1 credit; extra credits $5/M. | Developer plan gets LaserStream gRPC on devnet only | [C] S58 |
| QuickNode | Build $49 (80M credits, 50 RPS, 10 webhooks); Accelerate $249; Scale $499 (Solana gRPC included); Business $999. gRPC add-on costs $499 on lower tiers. | | [C] S59 |
| Triton | Not checked | | [U] |

Sprouts' pattern [C] S1/`helius.ts`: one enhanced webhook covering **all transaction types** (not just SWAP), with addresses added as wallets link. A webhook is enough for a payments MVP. Add reconciliation by `getSignaturesForAddress`, because webhooks can miss events [I].

---

## 5. LATAM fiat rails with APIs that settle on Solana

| Provider | Countries / rails | Solana | KYC owner | Pricing | Sandbox | Label / Source |
|---|---|---|---|---|---|---|
| **BlindPay** (YC W25) | Payouts: US ACH/RTP/wire/SWIFT, BR Pix/TED/Boleto, MX SPEI, CO ACH, **AR Transfers 3.0**, EU SEPA, UK FPS. Payins: Pix/TED, SPEI, AR Transfers 3.0, **CO PSE and Bre-B**, US. Virtual accounts: US, **MX CLABE**, **CO Bre-B key**. | Yes (payouts "from EVM chains, Solana, and Stellar") | BlindPay: "every end user… passes KYC or KYB". It describes itself as non-custodial for payout flows. | Monthly plan plus per-transaction fees shown **only in the live quote**. Basic includes 500 compliance checks (Nov 2026). Partner fees require Business plan. | Dev instances with auto-approved KYC and USDB test token | [C] S60 |
| **Manteca** | AR (CBU/CVU/Alias, **QR 3.0**), BR Pix, MX SPEI, CO Bre-B/ACH, PE CCE + Yape/Plin QR, BO QR, CL, CR, GT, PA, PY, VE (Pago Móvil QR) | Yes (USDC/USDT); per-deposit addresses on Solana | **End-user model: Manteca runs KYC** (fits non-custodial wallets). The Principal Accounts (KYC reliance) model is only for regulated partners. | Not public | `sandbox.manteca.dev` | [C] S61; licenses: AR **PSAV No. 21 (CNV)**, PSP 34,533, exchange agency 20,194 |
| **Koywe** | Local payments PSE, PIX, SPEI, Khipu; virtual accounts; on/off-ramp | Yes (SOL, USDC, USDT) | Merchant KYB (B2B model) | Not checked | Sandbox credentials documented | [C] S62 |
| **Ripio** (B2B Ramps / CaaS) | AR (CVU, **Mercado Pago**), MX SPEI, CO PSE/Bre-B/Nequi R2P, BR Pix; Sell-and-Pay QR (AR, CO) | wFiat is **EVM-only**; Solana deposit networks not verified | Ripio KYC per customer | Not checked | Yes | [C] S63; Solana [U] |
| **AlfredPay** | BRL Pix, MXN SPEI, COP Nequi/PSE, ARS COELSA, USD ACH/wire | Solana USDC listed | KYC/KYB via iframe or API | Not checked | `api-dev-services.alfredpay.app` | [U] S65 |
| **Bitso Business / Juno** | MXNB issuance and redemption via SPEI; BRL1 | MXNB on **Arbitrum** | Bitso | Not checked | | [C] S64 |
| Anclap (used by Vaquita) | AR via SEP-24 | Stellar only | Anclap | "3%" (team note) | | [CC] S20 |
| Lemon | Distribution via mini-apps (Vaquita on Base). No ramp API checked. | Lemon mini-app chain support for Solana not verified | | | | [C] S24 / [U] |

Implication [I]: for an Argentina-first Solana MVP, **Manteca** (local PSAV license, CVU and QR 3.0, Solana, runs KYC) and **BlindPay** (multi-country, Solana, clean dev sandbox) are the two best fits. For Brazil, both cover Pix. BRL-denominated balances on Solana would still need USDC plus FX quotes, or a new BRL token.

---

## 6. Regulation, briefly (NOT legal advice; confirm with local counsel)

| Jurisdiction | Instruments | What triggers registration | Inheriting from a partner | Label / Source |
|---|---|---|---|---|
| Argentina (CNV) | Ley 27.739 → **RG 994/2024** (PSAV registry, BO 25/3/2024) → **RG 1058/2025** (full PSAV regime, BO 14/3/2025; covers exchange VA↔fiat, VA↔VA, transfer and custody/administration; client asset segregation; foreign entities register via a local company) → RG 1118/2026 (title change) → **RG 1172/2026** (in force 2026-10-16: capital USD 35k–150k by category; ban on mixers; monthly form PSAV_014 from 2026-11-01; **decentralized protocols excluded if no person exercises sufficient control**; individuals only above 35,000 UVA/month) | Providing those services to Argentine residents | Using a registered PSAV (e.g., Manteca's Sixalime SAU, PSAV No. 21) for fiat↔crypto and custody, while the app stays a non-custodial interface, plausibly reduces your own exposure [I]. Whether "an app that routes users to a PSAV" itself needs registration is a counsel question. | RG 994 [C] S67; RG 1058 [C/U] S68; RG 1172 [U, law-firm summaries] S69 |
| Brazil (BCB) | Lei 14.478/2022; **Res. BCB 519** (authorization), **520** (operation/governance of SPSAVs), **521** (VA operations brought into the FX market), published 2025-11-10, mostly effective **2026-02-02** | Providing VA services (intermediation, custody, exchange) requires SPSAV authorization | Conta's model: non-custodial software plus Woovi (IP) for Pix plus Avenia for conversion and KYC [C] S28. Claims about an eFX stablecoin ban from 2026-10-01 and IOF of 3.5% on stablecoin FX were **not verified** [U]. | [U] S70 |

---

## 7. Synthesis for the planning agent

### 7.1 Benchmark comparison

| | **Sprouts** | **Vaquita** | **Conta.vc** |
|---|---|---|---|
| Chain | Solana mainnet | Stellar (Soroban); Base shut down 2026-08-06 | **Base** |
| Stack | Expo 57/RN 0.86 + Kit 7; Next.js 15 on Vercel; Supabase; Helius; Jupiter; Pyth; Pinocchio program | Next.js 16 + R3F + HeroUI; Express + Supabase; Soroban + DeFindex/Blend; Pollar; PostHog/Ably | Not public beyond Privy + Base + cBRL contracts |
| Custody | Self-custody (Seed Vault); bounded delegation (Subscriptions + leash) | Self-custody (Pollar passkey wallet); pooled contract positions | Self-custody (Privy passkeys); cBRL has admin freeze and move powers |
| Gas | Server puller pays planting fees; the user pays the link transaction | Base: Privy sponsorship. Stellar: not verified. | "may sponsor" network fees |
| Recovery | Seed Vault (hardware) | Passkeys + email + device + phrase | **None** ("permanentemente inacessível") |
| UX hook | Round-ups, garden, home-screen widget, no daily signing | Commitment terms, penalty pool, 3D island, streaks, social | Pix-native BRL account, no crypto vocabulary |
| Fiat | None | Anclap SEP-24 (~3%) | Woovi Pix + Avenia (BRLA) |
| Business model | 0.5% per planting; Pro later | Early-withdrawal fee on interest (configurable); performance fee | 2.5% on USD-stablecoin entry and exit; Pix free |
| Verifiable traction | Hackathon win; program verified on-chain; no public user counts | TVL $28.3k (2026-11-27), peak $42.4k | Colosseum backing and Colosseum selection win; no public metrics |
| Source | Public (FSL / Apache leash) | Public monorepo | Closed |

### 7.2 Solana reference stack options

Assumptions for cost [I]: 20 sponsored transactions per MAU per month at ~10,000 lamports each (base fee plus a modest priority fee), which is ~$0.0007 at SOL $71.93, and one new USDC ATA (~$0.107) per *new* user. Ramp fees are excluded (quote-based).

| | **A. Embedded-wallet fast path** | **B. Passkey smart wallet, self-operated** | **C. Managed accounts API** |
|---|---|---|---|
| Wallet | Privy (email/passkey, TEE) or Para | Swig (audited) or Squads Smart Account; signer is a passkey via secp256r1 | Squads Grid (passkey 1/1 smart accounts) |
| Gas | Privy native sponsorship, or Kora `free` | Kora v3 self-hosted, fee payer via Keychain plus KMS | Grid Pro sponsorship (billed in arrears) |
| Delegation (auto-save) | Subscriptions recurring delegation plus your leash-style program | Same, or smart-wallet session keys / roles | Grid "automation policies" |
| Data | Helius Developer → Business | Helius | Helius (and Grid's API) |
| Ramps | Manteca / BlindPay | Manteca / BlindPay | Grid Enterprise ramps are ACH/SEPA/Wire only, so you still need Manteca/BlindPay for LATAM |
| Cost @ 500 MAU / month | Privy Core **$299** (or Para **$0** ≤1,200) + Helius $49 + fees ~$7 + new ATAs ≤$54 ≈ **$110–410** | Kora VM + Redis ~$20–60 [I] + Helius $49 + fees ~$7 + ATAs ≤$54 + smart-account rent per user [U] ≈ **$130–170** + audit and engineering cost | Grid Basic **$0** (users pay fees in USDC) or Pro **$499**; + Helius $49 ≈ **$49–550** |
| Cost @ 5,000 MAU / month | Privy Scale **$499** if ≤50k signatures; at 100k signatures the FAQ overage rule implies ~$2,000 + $0.01/signature above 50k ≈ **$2.5k** [I]. Para Growth **$500**. + Helius $49–499 + fees ~$72 + ATAs ≤$535 ≈ **$0.6k–3.6k** | Kora ~$60 + Helius $49–499 + fees ~$72 + ATAs ≤$535 ≈ **$0.2k–1.2k** | Grid Pro **$499** (≤5k MAU) + sponsored fees + Helius ≈ **$0.6k–1.1k** |
| Pros | Fastest; same vendor model as Conta and Vaquita-Base; good docs | Lowest marginal cost; no per-MAU vendor; on-chain passkeys and recovery roles | Least engineering; audited and formally verified account program |
| Cons | Per-MAU and per-signature cost cliffs; vendor lock-in for keys | You own paymaster security and the smart-wallet integration; LazorKit is not production-ready | Vendor lock-in; LATAM ramps not included; pricing above 5k is custom |

Turnkey is a poor fit for frequent automated signing: 100k signatures at $0.05 is $5,000/month, and Pro caps at 2k wallets [C] S41.

### 7.3 Design patterns to adopt

1. **Bounded delegation instead of custody.** Use a Subscriptions recurring delegation (cap per period, no unlimited approve to a hot key) and a ~400-line value-invariant program that binds pull→settle with instruction introspection. Pin addresses in code and use the Pyth `price − conf` floor. Put upgrade authority on a multisig with a timelock (Sprouts S2/S5 plus Vaquita S18).
2. **Fee sponsorship with a locked policy.** Run Kora `free` or `fixed` with every fee-payer outflow flag set to false, narrow `allowed_programs`/`allowed_tokens`, a low `max_allowed_lamports`, auth through your backend (never a browser key), Prometheus alerts, and a Keychain/KMS signer. Pin Kora to a tag and diff it against the audited commit (S36, S37). Model **ATA rent** as the main cost, and watch for rent-refund drains (S40).
3. **Passkeys with recovery as a launch requirement.** Allow at least two credentials and at least one non-passkey path (email or guardian device), and block sends until a recovery method exists, as Vaquita/Pollar do (S19). Avoid Conta's "no recovery" stance (S28).
4. **Stablecoin sandwich.** Local rail in (Pix/CVU/SPEI) → **USDC on Solana** → local rail out, through a licensed partner that runs KYC (Manteca end-user model / BlindPay). Show amounts in local currency and keep USD as the ledger unit, because local stablecoins on Solana are illiquid (S55, S61).
5. **Habit mechanics with deterministic guardrails.** Use round-ups and commitment terms with forfeited yield (never principal). Pay rewards by snapshot or index rather than "pool at time of withdrawal". AI may only choose among allowlisted venues within caps (Sprouts S1; Vaquita S18).
6. **Detection and reconciliation.** Use a Helius webhook plus periodic signature reconciliation, idempotent fulfillment, and memo/reference correlation (S58; skill payments.md).

### 7.4 Risks

| Risk | Note |
|---|---|
| Regulatory | AR RG 1172 and BR BCB 520 tighten in late 2026. "Non-custodial" claims must match the actual key and upgrade controls [I]. |
| Vendor cost cliffs | Privy's signature overage; Grid custom pricing above 5k MAU [C]. |
| Paymaster drain | Fee-payer outflow, ATA-close rent games, and a leaked API key [C] S36, S40. |
| Upgrade authority | Single keys (Sprouts) undermine the safety story [C] S13. |
| Yield | Variable APYs, utilization locks, curator/RWA risk on Kamino markets, reward-driven APYs (PYUSD 4.16% rewards) [C] S56. |
| Local stablecoin liquidity | BRL/ARS/MXN on Solana are negligible today [C] S55. |
| Smart-wallet maturity | Pick audited code (Squads, Swig). LazorKit is pre-audit [C]. |
| Unit economics | Ramp spreads (Anclap ~3%, Conta charges 2.5%) dwarf on-chain fees. Revenue must come from the FX/ramp spread, a subscription, or a yield share [I]. |

### 7.5 Open product decisions for the user

1. **First corridor**: Argentina (ARS, CVU/QR 3.0, Manteca PSAV) or Brazil (Pix; no liquid BRL token on Solana)?
2. **Core job**: payments account (Conta-like) or savings habit (Sprouts/Vaquita-like)? Or which one ships first?
3. **Platform**: PWA/web (Privy/Para, passkeys) or native Expo app (MWA/Seeker reach, widgets)?
4. **Custody posture**: an embedded MPC/TEE vendor or an on-chain passkey smart wallet (Swig/Squads)?
5. **Balance unit**: USDC shown in local currency, or a wrapped local token (cBRL-style, regulated-issuance implications)?
6. **Yield**: offer it at launch (regulatory and marketing exposure) or later; which venues, and what share goes to the user?
7. **Revenue**: FX/ramp spread, subscription, or a share of yield/fees?

---

## Corrections to the input reports

| Input claim | Correction | Evidence |
|---|---|---|
| Conta.vc "opera principalmente sobre Solana", distributes **Nora $BRS**, and Nora shares 10/20/40% of yield | Conta runs **cBRL on Base**, backed by **BRLA (Avenia)**. BRS is only "compatible". Its wallet/passkeys are **Privy**, Pix is **Woovi** + **Hodle**. The yield share was not found. | S28, S32, S33 [C] |
| Conta's Pix partner is "ozav"/Nora network | Woovi (IP) + Hodle (gateway) + Avenia (conversion/KYC) | S28 [C] |
| Sprouts: "no existen repositorios públicos… código fuente inaccesible" | The full source is public at `fa6fadf`: app, API and leash program | S1 [C] |
| Sprouts leash = generic "autorización máxima" | It is a **Subscriptions recurring delegation (per-day cap) → leash PDA**, with a pull/settle value invariant. The per-pull cap is ≤5 USDC (`MAX_PULL_CEILING`). | S2, S3, S5 [C] |
| Sprouts "admin key never on the server" (implying safety) | True per the README, but the on-chain upgrade authority is a **single key** (`GrHSwz…`), with a multisig only "planned" | S1, S13 [C] |
| Sprouts covers gas for everything | The server pays **planting** transactions. The **link** transaction is paid by the user's wallet. No Kora is used. | S7 [C] |
| Sprouts' Seeker Connect usage unknown | The app uses `@wallet-ui/react-native-kit` (Mobile Wallet Adapter / Seed Vault sign-in), not Seeker Connect packages | S8 [C] |
| Vaquita's Soroban periods "7 días, 3 y 6 meses" | Lock periods are admin-configurable (`add_lock_period`). The site shows flexible, 1, 3 and 6 months. | S18, S25 [C] |
| Vaquita's Soroban onboarding "depende de Stellar Wallets Kit (Freighter, Albedo)" | The current web app adds the **Pollar** passkey/email/device wallet with recovery, on top of Stellar Wallets Kit | S19 [C] |
| Vaquita TVL "$30,479 al 26-nov-2026" | $28,342 on 2026-11-27 (DefiLlama API); peak $42,386 on 2026-10-10 confirmed | S26 [C] |
| Vaquita early-withdrawal penalty is "sobre el rendimiento" (unspecified) | The user forfeits **all** interest. The `early_withdrawal_fee` bps of that interest goes to the protocol, and the rest goes to the period's reward pool. Principal is returned. | S18 [C] |
| Privy free tier "0–499 MAU" | Confirmed. Note also the overage rule: above 50k signatures, $2,000 base + $0.01/signature | S39 [C] |
| Marginfi as a main Solana yield venue | marginfi Lending TVL is only $25.6M on 2026-11-27, against Kamino $1.13B and Jupiter Lend $956M | S57 [C] |
| Kamino USDC "4.44%" | No single "Kamino USDC" rate exists. Kamino now runs many curated markets at 3.9–8.0% (2026-11-27), and the top Solana USDC pool by TVL is Jupiter Lend at 4.91% | S56 [C] |
| Kora referenced generically / beta 2.2 | **Kora v3.0.0** shipped 2026-11-25 with breaking changes. Audit coverage is only through `8c592591`. | S36 [C] |
| AR regulation "RG 1173/2026 (idoneidad)" | RG 1172/2026 was confirmed by law-firm summaries. RG 1173 was not verified. | S69 [U] |
| Brazil: eFX stablecoin ban 2026-10-01, IOF 3.5%, VASP transition ended 2026-10-30 | Not verified in primary sources | [U] |
| `Research Report (2).md` | Its content is Cosmos Pay only, and it contains leaked model-reasoning text at the top. It is out of scope here and should not be used as evidence. | Local file [C] |

---

## Sources

Code (cloned read-only into `…/scratchpad/benchmarks-src/`):
- S1 `donlucasx/sprouts@fa6fadf048d21c4b998582e850206c83a591695e:README.md` — https://github.com/donlucasx/sprouts
- S2 `…@fa6fadf:leash/program/src/lib.rs`
- S3 `…@fa6fadf:leash/program/src/constants.rs`; S4 `…:leash/program/src/price.rs`
- S5 `…@fa6fadf:api/src/lib/subscriptions.ts`
- S6 `…@fa6fadf:api/src/lib/leash.ts` (LEG_SPEC), `api/src/lib/topup-cost.ts`
- S7 `…@fa6fadf:api/src/lib/planting.ts`, `api/src/lib/user-tx.ts`
- S8 `…@fa6fadf:api/package.json`, `app/package.json`, `app/src/garden/EnsoWidget.tsx`, `app/src/app/index.tsx`
- S9 `…@fa6fadf:api/vercel.json`
- S10 `…@fa6fadf:leash/GATES.md`
- S11 `…@fa6fadf:api/src/lib/terms-text.ts`
- S12 `…@fa6fadf:NOTICE`, `LICENSE.md`
- S15 `donlucasx/sprouts-apk@f7deb41443669df1a54ca13090efa518b6f29428`
- S17 `vaquita-labs/stellar@1f2314ac2fdb7aef15ee6f78e8c1145318bba853:README.md`, `contracts/README.md` — https://github.com/vaquita-labs/stellar
- S18 `…@1f2314a:contracts/vaquita-pool/src/lib.rs`, `accounting.rs`
- S19 `…@1f2314a:apps/web/package.json`, `apps/web/src/core-ui/components/organisms/WalletRecovery/WalletRecoveryModal.tsx`
- S20 `…@1f2314a:apps/web/PROJECT.md`
- S21 `…@1f2314a:apps/web/src/app/api/anclap/sep10/*`, `sep24/*`
- S22 `vaquita-fi/vaquita-base@730534f7d8d24e1f8553367c3bc9f5d76c9159c0:contracts/src/VaquitaPool.sol`
- S23 `vaquita-fi/vaquita-eth-global@e5889edc61f567bedad1cd4bd8bbc9703b1fab77:package.json`, `src/components/providers/Providers.tsx`, `src/networks/evm/privyWriteContract.ts`, `README.md`
- S24 `vaquita-fi/vaquita-lemon@674432018b1418193ba5b0308f9a4a5b0f42aacc:package.json`, `README.md`

On-chain (mainnet public RPC, 2026-11-27, slot ~474.7M):
- S13 ProgramData `EeFzH8uHTZJUzdLTXjTQoL7raDx9j4RK9fTR9kkSmAWv`: deploy slot 453,625,877, upgrade authority `GrHSwzYpgiFzuTpwR6539NpNXktXNEUfVU9UYvHdDKLY`
- S49 Feature `srremy31J5Y25FrAApwVb9kZcfXbusYMMsvTK9aWv5q` activated slot 345,600,000 (`getBlockTime` → 1749449639 = 2025-06-09); `anza-xyz/agave` `feature-set/src/lib.rs` (master)
- S54 Mints: USDC `EPjF…Dt1v`, USDT `Es9v…wNYB`, PYUSD `2b1k…4GXo`, USDG `2u1t…jGWH`, USDY `A1KL…Eto6` (jsonParsed)
- S71 `getMinimumBalanceForRentExemption(165)` = 1,488,440; Jupiter price API `lite-api.jup.ag/price/v3` SOL $71.93

Official docs, sites and APIs (fetched 2026-11-27):
- S14 https://github.com/solana-program/subscriptions (README, release ts-client-v0.5.0); https://solana.com/docs/payments/subscriptions/overview
- S16 https://solanacompass.com/news/solana-mobile-clock-in-hackathon-winners-sprouts-takes-30k-as-11-seeker-apps-split-135k ; https://www.kucoin.com/news/flash/solana-mobile-announces-clock-in-hackathon-winners
- S25 https://www.vaquita.fi/
- S26 https://api.llama.fi/protocol/vaquita-protocol
- S27 https://conta.vc ; S28 https://conta.vc/termos ; S29 https://conta.vc/seguranca ; S30 https://conta.vc/precos
- S31 https://docs.conta.vc/docs ; S32 https://docs.conta.vc/docs/dinheiro/lastro ; S33 https://docs.conta.vc/docs/dinheiro/cbrl
- S34 https://www.blocknews.com.br/financas-corporativo/superteam-brasil-lidera-participacao-em-hackathon-global-da-solana/
- S35 https://directory.plnetwork.io/teams/cmpd3odar0dzepi4gga84j05j (Nora, secondary)
- S36 https://github.com/solana-foundation/kora (README, releases v3.0.0, `audits/AUDIT_STATUS.md`, `.claude/skills/kora-operator/references/fees.md`)
- S37 Local Solana Foundation skill `.agents/skills/solana-dev/references/kora.md`, `payments.md`, `mosaic.md`, `keychain.md` (v2.8.0)
- S38 https://github.com/solana-foundation/solana-keychain (releases)
- S39 https://www.privy.io/pricing ; S40 https://docs.privy.io/wallets/gas-and-asset-management/gas/solana , https://docs.privy.io/wallets/gas-and-asset-management/gas/setup
- S41 https://www.turnkey.com/pricing ; S42 https://www.getpara.com/pricing ; S43 https://www.fireblocks.com/dynamic-pricing ; S44 https://markaicode.com/pricing/metamask-embedded-wallets-pricing/ (secondary), https://docs.metamask.io/embedded-wallets/connect-blockchain/solana/
- S45 https://developers.squads.so/grid/v1/pricing.md , https://developers.squads.so/grid/v1/accounts/introduction.md
- S46 https://github.com/Squads-Protocol/smart-account-program ; S47 https://github.com/anagrambuild/swig-wallet ; S48 https://github.com/lazor-kit/lazor-kit
- S50 npm registry (`registry.npmjs.org`) latest dist-tags for the listed packages
- S51 https://github.com/anza-xyz/kit/releases (v8.6.0)
- S52 https://solana.com/docs/tools/solana-pay/specification/version1-1
- S53 https://github.com/solana-mobile/mobile-wallet-adapter/releases ; https://solanacompass.com/news/solana-mobile-launches-seeker-connect-a-one-tap-connect-with-seeker-wallet-sdk-for-expo-kotlin-and-web-dapps (secondary)
- S55 https://stablecoins.llama.fi/stablecoins?includePrices=true
- S56 https://yields.llama.fi/pools
- S57 https://api.llama.fi/protocols
- S58 https://www.helius.dev/pricing ; S59 https://www.quicknode.com/pricing
- S60 https://blindpay.com/llms-full.txt (incl. /pricing, /global-payments, MCP pages)
- S61 https://manteca.dev/coverage , https://developers.manteca.dev/docs/supported-networks.md , https://developers.manteca.dev/docs/onboarding-models.md
- S62 https://docs.koywe.com/llms.txt , https://docs.koywe.com/en/crypto-operations/onramp
- S63 https://docs.ripio.com/ramps-api/overview/countries/overview.md , https://docs.ripio.com/index.md
- S64 https://docs.bitso.com/juno/docs/overview-of-basic-operations.md
- S65 https://alfredpay.readme.io/docs/supported-payment-methods (via search, secondary)
- S66 https://transfero.com/brz , https://defillama.com/rwa/asset/brz (via search, secondary)
- S67 https://www.argentina.gob.ar/normativa/nacional/norma-397598/texto (RG 994/2024)
- S68 https://www.argentina.gob.ar/normativa/nacional/norma-410635/texto (RG 1058/2025)
- S69 https://www.marval.com/Publicacion/se-actualiza-el-regimen-de-los-psav-17739 , https://abogados.com.ar/se-actualiza-el-regimen-de-los-psav/40466 (RG 1172/2026, secondary)
- S70 https://www.mattosfilho.com.br/unico/normas-regulamentacao-ativos-virtuais/ , https://normativos.bcb.gov.br (BCB 519/520/521, secondary)
