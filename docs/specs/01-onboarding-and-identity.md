# SPEC-ONB: Onboarding, login and profile identity

| Field | Value |
|---|---|
| Spec ID prefix | `ONB` |
| Status | **Decided** in principle (PROJECT_PLAN §3, recovery-r2-lite §7); signer choice depends on ADR-004 / P16 |
| Phase | MVP |
| Related specs | [02 Wallet custody and recovery](02-wallet-custody-and-recovery.md), [06 Fiat ramp](06-fiat-ramp.md), [09 Signing guard and session](09-signing-guard-and-session.md) |

## 1. Purpose

Get a person from "installed the app" to "has a profile and a wallet that is protected by a recovery method" with a familiar login, while keeping the login **completely separate** from authority over funds.

## 2. Status and decision context

| Topic | Status | Source |
|---|---|---|
| Familiar login on onboarding | Decided | `docs/plan/PROJECT_PLAN.md` §3 "Onboarding with a familiar login" |
| Recovery setup mandatory before the first send | Decided | PROJECT_PLAN §3; ADR-004 "Sends are blocked until a recovery method exists" |
| Social login identifies the profile only, never key material | Decided for R2 Lite | `docs/design/recovery-r2-lite.md` §2 item 8, §7 |
| Wallet model (R2 Lite local wallet vs Para MPC vs MWA external) | **Open** (R2 Lite is the candidate; Para fallback) | ADR-004 "User decision 2026-11-28"; ADR-002 |
| Concrete login providers (Google, Apple, email) | Named as examples only | recovery-r2-lite §7 "Login (Google, Apple, email)" |
| Auth backend/vendor | **Open** (ADR-008 pending) | `docs/adr/README.md` |

## 3. Scope

In scope:

- Welcome and login (profile identity).
- Wallet creation or connection (handed off to SPEC-REC for R2 Lite, or to an external wallet via MWA on Android).
- Recovery setup gate before the first send (enforced by SPEC-REC `REC-040..REC-043`).
- Profile data that lives behind the login.

Out of scope:

- Partner KYC screens (owned by SPEC-RMP; KYC is run by the ramp partner).
- Pollar-managed or social-login-created wallets (forbidden, see `ONB-008`).
- Passkey PRF as a required door (optional, research only; recovery-r2-lite §2 "Deferred").

## 4. Actors

| Actor | Role |
|---|---|
| User | Person in Argentina using the consumer app (`docs/research/README.md` decision log: "People (Conta-like)") |
| Identity provider | Google, Apple, email (examples from recovery-r2-lite §7) |
| Takion backend | Stores the profile; never stores key material |
| External wallet (Android only) | Phantom/Solflare/Seed Vault wallet via Mobile Wallet Adapter (ADR-002) |

## 5. Requirements

| ID | Requirement | Source |
|---|---|---|
| ONB-001 | The app MUST offer a familiar login (social or email) during onboarding. | PROJECT_PLAN §3 |
| ONB-002 | The login MUST identify the **profile** only: name, contacts, goals, preferences, partner KYC references. | recovery-r2-lite §7 |
| ONB-003 | The login MUST NOT hold, derive or unlock key material. Losing the login account loses the profile, never the money; a stolen login account cannot move funds. | recovery-r2-lite §7 |
| ONB-004 | Recovery screens MUST say "your money is protected by your 12 words or your backup file, not by your email". | recovery-r2-lite §7 (verbatim) |
| ONB-005 | Onboarding MUST lead the user to create a wallet (R2 Lite path, SPEC-REC) or, on Android, to use an existing wallet through MWA. | recovery-r2-lite §8 "Seeker user"; ADR-002 "Alternative signer" |
| ONB-006 | Until a recovery method exists, the wallet MUST sign nothing but its own setup. | PROJECT_PLAN §3 (Vaquita/Pollar rule, verbatim: "until one method exists the wallet signs nothing but its own setup") |
| ONB-007 | Onboarding MUST NOT show network, token or gas jargon in the normal path ("no seed phrase in the normal path, no gas, no network or token jargon"). | PROJECT_PLAN §1 |
| ONB-008 | The app MUST NOT create a Pollar-managed wallet, a Pollar rail (Turnkey) wallet, or any wallet whose key is held by a ramp vendor. | ADR-003 "Never create a Pollar-managed wallet for our users"; `research/pocs/p05a-pollar/RESULTS.md` "Custody drift" |
| ONB-009 | iOS users MUST use the in-app wallet path (MWA is Android only). | ADR-002 "Platform: Android only; iOS users always use Para" (the in-app signer is R2 Lite if P16 passes, see §9 Q1) |
| ONB-010 | When an external MWA wallet is active, the UI MUST show which account is active and MUST NOT merge its balance with another wallet's balance without labelling the source. | ADR-002 "UI" row |
| ONB-011 | For MWA users the app MUST say that recovery is owned by their wallet and MUST NOT promise in-app recovery. | ADR-002 "Recovery" row |
| ONB-012 | **Proposed (not decided):** a non-Web3 user SHOULD complete setup (wallet + backup) in under 3 minutes. Rationale: this is the P16 test target, not yet a product SLA. | recovery-r2-lite §9 row 12 "target < 3 min" |
| ONB-013 | The app MUST be a native Expo app for iOS and Android. | PROJECT_PLAN §2 "Platform: native Expo (iOS + Android)" |

## 6. Flow

```mermaid
stateDiagram-v2
    [*] --> Welcome
    Welcome --> Login: familiar login (ONB-001)
    Login --> ProfileReady
    ProfileReady --> ChooseWallet
    ChooseWallet --> CreateLocalWallet: R2 Lite (SPEC-REC)
    ChooseWallet --> RestoreLocalWallet: words or backup file
    ChooseWallet --> ConnectMWA: Android only
    CreateLocalWallet --> RecoverySetup
    RestoreLocalWallet --> Home
    RecoverySetup --> Home: words confirmed OR file saved (REC-040)
    ConnectMWA --> Home: recovery owned by external wallet
    Home --> [*]
```

`Home` before recovery setup is allowed for viewing and receiving (Proposed, see §9 Q3); sends are blocked (`REC-040`).

## 7. Data model: Profile (backend)

Fields named in recovery-r2-lite §7. Types are **Proposed (not decided)**.

| Field | Type | Constraint | Source |
|---|---|---|---|
| `profileId` | UUID | server-generated | Proposed |
| `loginSubject` | string | IdP subject; unique per provider | Proposed |
| `displayName` | string | | recovery-r2-lite §7 "name" |
| `contacts` | list of contact refs | see SPEC-PAY | recovery-r2-lite §7 "contacts" |
| `goals` | list of Goal (SPEC-SAV) | | recovery-r2-lite §7 "goals" |
| `preferences` | object | | recovery-r2-lite §7 "preferences" |
| `partnerKycRefs` | map partner → external id | no KYC documents stored by us | recovery-r2-lite §7 "partner KYC references" |
| `walletAddresses` | list of base58 public keys | public data only; never secrets | Proposed (needed to link profile ↔ wallet) |

The profile MUST NOT contain any of: mnemonic, entropy, private key, vault key, backup password, backup file ciphertext (from `ONB-003`).

## 8. Acceptance criteria

- **AC-ONB-1** Given a user who lost access to their Google account, when they reinstall and restore with their 12 words, then their funds are available and only profile data is missing.
- **AC-ONB-2** Given an attacker who controls the user's email, when they log in on a new device, then they cannot sign any transaction without the 12 words or the backup file plus its password.
- **AC-ONB-3** Given a new user with no recovery method, when they try to send, then the send is blocked and the app routes them to recovery setup.
- **AC-ONB-4** Given an Android user connected through MWA, when Home renders, then the active account source is labelled and no in-app recovery promise is shown.
- **AC-ONB-5** Given any onboarding screen, when it renders, then no text contains "seed", "private key", "gas", "network" or a chain name (copy rule `ONB-007`, NFR-COPY).

## 9. Open questions

| # | Question | Decided by |
|---|---|---|
| Q1 | In-app signer: R2 Lite local wallet or Para MPC? ADR-002 still says "iOS users always use Para" while PROJECT_PLAN §2 makes R2 Lite the candidate. | ADR-004 after P16 (and P02/P09) |
| Q2 | Which login providers ship in the MVP and which auth backend runs them? | ADR-008 |
| Q3 | Can a user without a recovery method receive or add money? Sources only block sends. **Proposed:** allow receive and view; block send. | User / ADR-004 |
| Q4 | One recovery method (recovery-r2-lite §8) or at least two (ADR-004 product rules)? See SPEC-REC §11. | User / ADR-004 |

## 10. Sources

- `docs/plan/PROJECT_PLAN.md` §1, §2, §3
- `docs/adr/ADR-002-signing-provider.md` "Alternative signer: Mobile Wallet Adapter / Seed Vault"
- `docs/adr/ADR-003-fiat-ramp-partner.md` "User decision 2026-11-28" risk table
- `docs/adr/ADR-004-recovery.md` "Decision rule", "Product rules"
- `docs/design/recovery-r2-lite.md` §2, §7, §8, §9
- `research/pocs/p05a-pollar/RESULTS.md` "Custody drift"
