# SPEC-REC: Wallet custody and recovery (R2 Lite)

| Field | Value |
|---|---|
| Spec ID prefix | `REC` |
| Status | **Decided as candidate** (R2 Lite + 12 words + backup file ship in the MVP); ADR-004 status is **Blocking** until P16 device rows pass. Para (R1) is the fallback. |
| Phase | MVP |
| Validated by | P16 (`research/pocs/p16-r2-lite/`): automated layers passed (level 2); device rows pending |
| Related specs | [01 Onboarding](01-onboarding-and-identity.md), [09 Signing guard and session](09-signing-guard-and-session.md), [07 Savings](07-savings-and-goals.md) (DeFi position recovery) |

## 1. Purpose

Give every user a standard, portable Solana wallet whose funds and savings positions can be recovered **without Takion's backend and without any vendor**, with a setup simple enough for non-Web3 users.

## 2. Status and decision context

| Topic | Status | Source |
|---|---|---|
| R2 Lite is the candidate architecture | Decided (candidate) | PROJECT_PLAN §2; ADR-004 "User decision 2026-11-28" |
| 12 words + encrypted backup file in the MVP | Decided | PROJECT_PLAN §2; ADR-004 |
| No custom cryptography; audited libraries and native modules | Decided (user) | `odd/tasks/takion-phase1-pocs.md` S3: "No implementemos algoritmos criptográficos propios..." |
| Backup file format v1 | Decided in design; implemented and tested in P16 | recovery-r2-lite §5; P16 README "Backup file v1" |
| Password normalisation NFKC | **Proposed addition** to design §5 by P16 | P16 RESULTS "Deviations" item 5 |
| No real funds until every ADR-004 scenario has an observed result | Decided (blocking rule) | ADR-004 "Decision rule" |
| Final acceptance of R2 Lite | **Open** until P16 passes on device | ADR-004 "Final status changes to Accepted only after P16 passes" |
| Two-server escrow, social recovery, QR device transfer | Deferred | recovery-r2-lite §2 "Deferred" |
| Passkey PRF | Optional, never required | recovery-r2-lite §2 "Deferred" |

## 3. Scope

In scope (recovery-r2-lite §2 items 1–8):

1. Local BIP-39 12-word wallet, SLIP-0010 Ed25519 derivation.
2. Device vault encrypted locally with audited libraries.
3. Vault key in Android Keystore / iOS Keychain, biometric-bound per use, invalidated on enrolment change.
4. Biometrics for unlock and for each operation.
5. Encrypted backup file kept by the user, created and restored without our backend.
6. Export of the 12 words as a last resort.
7. Independent open-source recovery tool (`recover.html` + CLI).
8. Social login separate from fund authority (see SPEC-ONB).

Out of scope for the MVP: two-server escrow, social recovery, QR device-to-device transfer, required passkeys, server-side backup copy (recovery-r2-lite §2 and §10 "Our later version"), more than 12 words, derivation paths other than account 0 in the UI (P16 deviation 4).

## 4. Actors

| Actor | Role |
|---|---|
| User | Owns the 12 words, the backup file and its password |
| Device secure hardware | Android Keystore / iOS Keychain holding the VaultKey behind biometrics |
| Recovery tool | `recover.html` (offline static page) and `r2lite-recover` CLI |
| Third-party wallets | Phantom, Solflare, `solana-keygen`: independent exits |
| Takion backend | **No role** in key creation, backup or restore |

## 5. Key hierarchy and library stack

```text
12 words (entropy, 128 bits)
 ├─ device vault: AES-256-GCM(entropy) under VaultKey (random 32 bytes, AAD = header)
 │    └─ VaultKey lives only in expo-secure-store, biometric-bound, per use
 └─ backup file: AES-256-GCM(entropy) under scrypt(backup password, salt), AAD = header
```

(recovery-r2-lite §4, verbatim.)

| Concern | Library@version (pinned in P16) | Source |
|---|---|---|
| Mnemonic | `@scure/bip39@2.4.0` | recovery-r2-lite §3; P16 RESULTS "Pinned versions" |
| SLIP-10 Ed25519 | `micro-key-producer@0.10.2` | same |
| Ed25519 | `@noble/curves@2.4.0` | same |
| Solana tx | `@solana/kit@8.6.0` (no WebCrypto polyfill; signing through noble) | P16 deviation 1 |
| Randomness | `expo-crypto@58.0.9` `getRandomValues` | same |
| Backup KDF | `@noble/hashes@2.4.0` scrypt | same |
| AEAD | `@noble/ciphers@2.4.0` AES-256-GCM | same |
| Vault key + biometrics | `expo-secure-store@58.0.3`, `requireAuthentication: true` | same |
| Phrase screen | `expo-screen-capture@58.0.6` | same |
| Backup I/O | `expo-file-system`, `expo-sharing`, `expo-document-picker` (58.x) | same |

Forbidden as security gate: `expo-local-authentication` (no CryptoObject); `react-native-keychain@11` on Android for the vault key (recovery-r2-lite §3).

## 6. Requirements

### 6.1 Wallet creation and derivation

| ID | Requirement | Source |
|---|---|---|
| REC-001 | The wallet MUST generate 12 BIP-39 words (128-bit entropy) on the device using the platform CSPRNG (`expo-crypto.getRandomValues`), installed before any noble/scure import. | recovery-r2-lite §2.1, §3 |
| REC-002 | Account 0 MUST be derived with SLIP-0010 Ed25519 at path `m/44'/501'/0'/0'` with an empty passphrase. Extra accounts, when added, use `m/44'/501'/i'/0'`. | recovery-r2-lite §2.1 |
| REC-003 | The same words MUST produce the same first address as Phantom (and Solflare with the default path). Pinned vector: "abandon ×11 about" → `HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk`. | recovery-r2-lite §9 row 1; P16 RESULTS row 1 |
| REC-004 | The implementation MUST use audited libraries only; no custom cryptographic algorithm. | S3 user quote; recovery-r2-lite §2.2 |
| REC-005 | Vaults and backups MUST encrypt the **entropy/mnemonic**, never derived keys. | recovery-r2-lite §4 |

### 6.2 Device vault

| ID | Requirement | Source |
|---|---|---|
| REC-010 | The entropy MUST be stored on device as AES-256-GCM ciphertext under a random 32-byte VaultKey, with the canonical header as AAD. | recovery-r2-lite §4 |
| REC-011 | The VaultKey MUST live only in `expo-secure-store` with `requireAuthentication: true` (Android: per-use user authentication with `BiometricPrompt.CryptoObject` and BIOMETRIC_STRONG; iOS: `.biometryCurrentSet`). | recovery-r2-lite §2.3, §3 |
| REC-012 | Each unlock and each signature MUST perform one secure-store read, which equals one biometric prompt. | recovery-r2-lite §2.4; P16 RESULTS row 10 |
| REC-013 | Class 2 (weak) face unlock MUST NOT unlock the vault on Android. | recovery-r2-lite §9 row 10 |
| REC-014 | When the secure-store read returns `null` (key permanently invalidated by a biometric enrolment change or screen-lock removal), the app MUST route to the restore path ("Confirm it is you") and re-seal under a new VaultKey after restore. | recovery-r2-lite §8; P16 RESULTS row 4 |
| REC-015 | Sealing a new vault (create, restore, re-seal) MUST write a new generation, read it back through biometrics, and only then swap the active pointer; the previous generation is deleted last. A failure or cancelled prompt at any point MUST leave the previous vault usable. | `odd/tasks/takion-phase1-pocs.md` L8, L9 (blocker B1 fix); P16 RESULTS row 4b |
| REC-016 | Restoring a **different** wallet over an existing one MUST require an explicit confirmation. | P16 RESULTS row 4b; L8 |
| REC-017 | Unclassified native read errors MUST be surfaced as retryable (`VaultReadError`) and MUST NOT wipe the vault implicitly. | P16 RESULTS row 4b |
| REC-018 | The app MUST be a development or release build with the `expo-secure-store` config plugin; Expo Go results do not count as evidence. | P16 RESULTS "How to run on Android" |

### 6.3 Backup file v1

| ID | Requirement | Source |
|---|---|---|
| REC-020 | The backup file MUST follow format v1 exactly (§7). | recovery-r2-lite §5 |
| REC-021 | The plaintext MUST be the 16-byte BIP-39 entropy. | P16 README "Backup file v1" |
| REC-022 | The key MUST be `scrypt(password, salt)` with N=131072 (2^17), r=8, p=1, dkLen=32, 16-byte random salt; cipher AES-256-GCM with a 12-byte random nonce. | recovery-r2-lite §5 |
| REC-023 | The password bytes MUST be UTF-8 of the NFKC-normalised password. **Proposed (not decided):** recorded by P16 as a proposed addition to design §5; adopt so every implementation derives the same key. | P16 RESULTS deviation 5 |
| REC-024 | AAD MUST be the canonical JSON of every field except `ciphertext` (keys sorted, no whitespace). | recovery-r2-lite §5; P16 README |
| REC-025 | After decrypting, the reader MUST derive account 0 and compare it with `addressCheck`; a mismatch is `address_mismatch`. | recovery-r2-lite §5; P16 README |
| REC-026 | Untrusted files MUST be validated **before any KDF work**: size ≤ 64 KiB, exact key sets, `format`/`version`, path, base64 lengths (salt 16, nonce 12, ciphertext 32), base58 `addressCheck`, KDF parameters from an allowlist (only scrypt N=2^17, r=8, p=1, dkLen=32). | P16 README "Backup file v1" |
| REC-027 | Rejection by the KDF allowlist MUST happen in under 100 ms (before scrypt). | P16 RESULTS "Extra automated checks" |
| REC-028 | Error codes MUST be exactly: `invalid_json`, `unsupported_format`, `unsupported_version`, `invalid_field`, `kdf_not_allowed`, `decrypt_failed` (wrong password or tampering), `address_mismatch`. | P16 README |
| REC-029 | The backup password MUST be separate from biometrics. | recovery-r2-lite §4 |
| REC-030 | The file MUST be created and saved through the share sheet (Files / iCloud Drive / Google Drive) and restored through the document picker, without our backend. | recovery-r2-lite §2.5, §3 |
| REC-031 | v1 MUST accept only 12-word backups and only `derivation.path = m/44'/501'/0'/0'`; `derivation.accounts` may be 1..100 but tools show account 0 only. | P16 RESULTS deviation 4 |

### 6.4 Recovery-before-money gate

| ID | Requirement | Source |
|---|---|---|
| REC-040 | No send MUST be possible until the user has either saved the backup file (and confirmed the password once) or confirmed the 12 words. | recovery-r2-lite §8 "Recovery-before-money rule" |
| REC-041 | "Confirmed the 12 words" MUST be implemented as typing 3 randomly chosen word positions after the words are shown. | P16 RESULTS deviation 6 |
| REC-042 | "Saved the backup file" MUST be recorded only when the user answers "Yes, I saved it" after the share sheet closes (`expo-sharing` returns no saved/cancelled result). | P16 RESULTS deviation 6 |
| REC-043 | The Send flow MUST re-check this gate itself (not only the onboarding flow). | P16 RESULTS deviation 6; L7 advisory A2 |
| REC-044 | Support staff MUST never gain spending authority through any recovery flow. | ADR-004 "Product rules" |

### 6.5 Restore and export

| ID | Requirement | Source |
|---|---|---|
| REC-050 | The app MUST restore a wallet from the 12 words or from the backup file + password, on a new or the same device. | recovery-r2-lite §8 "Lost device" |
| REC-051 | Word inputs MUST disable autocorrect, spell-check, autofill and the context menu, and use `keyboardType="visible-password"` on Android. | P16 RESULTS deviation 8 |
| REC-052 | Export of the 12 words ("Show recovery words") MUST be a last resort behind a plain-language warning and a biometric unlock through the vault (not `expo-local-authentication`); words stay hidden until the user taps "Show the 12 words now". | recovery-r2-lite §2.6; P16 RESULTS row 13 |
| REC-053 | Screens that show the words MUST block screenshots and screen capture (`FLAG_SECURE` on Android, capture protection on iOS). | recovery-cosmos-style §5.7; P16 RESULTS row 13 |
| REC-054 | The app MUST NOT copy the words to the clipboard. | P16 RESULTS deviation 2 and row 13 |
| REC-055 | Normal flows MUST call recovery material "recovery words" and "backup file", never "private key" or "seed". | PROJECT_PLAN §5b item 4 |

### 6.6 Independent recovery tool

| ID | Requirement | Source |
|---|---|---|
| REC-060 | `recover.html` MUST be one static file with CSP `default-src 'none'; script-src 'sha256-…'; style-src 'sha256-…'; form-action 'none'; base-uri 'none'`, no external references and no `fetch`/`XMLHttpRequest`/`WebSocket`. | recovery-r2-lite §6; P16 RESULTS row 11 |
| REC-061 | The tool MUST be built from the same core code and pinned libraries as the app, with a reproducible build (byte-identical output across line-ending differences). | recovery-r2-lite §6; P16 RESULTS row 11 |
| REC-062 | The tool output MUST be: address, path, the equivalent `solana-keygen pubkey 'prompt://?key=0/0'` command, and the 12 words only behind a warning ("Reveal"). | recovery-r2-lite §6; P16 RESULTS row 11 |
| REC-063 | The CLI MUST print address and path, print words only with `--show-words`, exit 1 on wrong password and 2 on bad usage. | P16 RESULTS row 11 |
| REC-064 | The tool MUST be open source with published test vectors and SRI hashes. | recovery-r2-lite §6 |
| REC-065 | Documentation MUST list exits that need no Takion software: import the 12 words in Phantom or Solflare; `solana-keygen pubkey 'prompt://?key=0/0'`. | recovery-r2-lite §6; P16 README "Recovery without any Takion software" |

### 6.7 Savings position recovery

| ID | Requirement | Source |
|---|---|---|
| REC-070 | Savings venues MUST hold the position as a fungible receipt token in the user's ATA so the position can be redeemed from a standard wallet after importing the words. | ADR-004 "P09 extension"; ADR-007 "Venue constraint"; recovery-r2-lite §9 row 3 |
| REC-071 | Before real funds, a test MUST recover principal **plus accrued yield** of a savings position with our backend off (import phrase in Phantom → redeem). | ADR-004 "P09b adds..."; recovery-r2-lite §9 row 3 (P16 row 3 pending) |

### 6.8 ADR-004 release gate

| ID | Requirement | Source |
|---|---|---|
| REC-080 | No real user funds MUST be accepted until every ADR-004 scenario has an observed result: new phone; phone and email lost; vendor unavailable; our backend off; fee sponsor down. | ADR-004 "Decision rule" |
| REC-081 | When the fee sponsor is down, the user MUST still be able to exit, possibly paying the fee, without extra custody. | ADR-004 "Decision rule" |
| REC-082 | **Proposed (not decided):** scrypt N=2^17 unlock/restore SHOULD take ≤ ~1 s on a low-end Android device; if Hermes misses it, evaluate native Argon2id (design §3 optional row). Rationale: P16 target; Node median is 692 ms, Hermes unmeasured. | recovery-r2-lite §9 row 9; P16 RESULTS row 9 |

## 7. Data model: backup file v1

```json
{"format":"r2lite-backup","version":1,"createdAt":"...","network":"solana",
 "derivation":{"scheme":"bip39+slip10-ed25519","path":"m/44'/501'/0'/0'","accounts":1},
 "addressCheck":"<base58 pubkey of account 0>",
 "kdf":{"alg":"scrypt","N":131072,"r":8,"p":1,"salt":"<b64 16B>","dkLen":32},
 "cipher":{"alg":"AES-256-GCM","nonce":"<b64 12B>","aad":"header"},
 "ciphertext":"<b64>"}
```

| Field | Type | Constraint |
|---|---|---|
| `format` | string | exactly `r2lite-backup` |
| `version` | integer | exactly `1` |
| `createdAt` | string | ISO-8601 timestamp (covered by AAD) |
| `network` | string | `solana` |
| `derivation.scheme` | string | `bip39+slip10-ed25519` |
| `derivation.path` | string | exactly `m/44'/501'/0'/0'` in v1 |
| `derivation.accounts` | integer | 1..100 |
| `addressCheck` | string | base58 Ed25519 public key of account 0 |
| `kdf` | object | allowlist only: `scrypt`, N=131072, r=8, p=1, dkLen=32, salt 16 bytes base64 |
| `cipher` | object | `AES-256-GCM`, nonce 12 bytes base64, `aad: "header"` |
| `ciphertext` | string | base64; 32 bytes decoded (16-byte entropy + 16-byte GCM tag) |

File size limit: 64 KiB. Unknown or missing keys: `invalid_field`.

## 8. State machine: device vault

```mermaid
stateDiagram-v2
    [*] --> NoWallet
    NoWallet --> Sealing: create or restore
    Sealing --> Active: new generation read back OK, pointer swapped
    Sealing --> NoWallet: failure (no prior vault)
    Active --> Sealing: restore/replace (explicit confirm if different wallet)
    Sealing --> Active: failure or cancel keeps previous generation (REC-015)
    Active --> Invalidated: secure-store read returns null
    Invalidated --> Sealing: restore from words or backup file
    Active --> Active: unlock/sign (one biometric prompt each)
```

Recovery gate (orthogonal flag on the wallet): `RECOVERY_PENDING → RECOVERY_READY` when words are confirmed or the file is saved (`REC-040`).

## 9. Error and edge cases

| Event | Behaviour | Source |
|---|---|---|
| New fingerprint / Face ID re-enrolled | Secure-store read returns `null` → "Confirm it is you" → restore → re-seal | recovery-r2-lite §8 |
| Screen lock removed | Keys invalidated on both platforms → same restore path; detect on launch | recovery-r2-lite §8 |
| Lost device | Import backup file (+ password) or 12 words on the new device | recovery-r2-lite §8 |
| Backend gone | Unchanged: file, words, open-source tool and Phantom need no backend | recovery-r2-lite §8 |
| Wrong backup password | `decrypt_failed` (cannot be told apart from tampering) | P16 README |
| Malicious KDF parameters (e.g. N=2^30) | `kdf_not_allowed` before any scrypt work | P16 RESULTS |
| User cancels biometric during re-seal | Old vault stays usable | P16 RESULTS row 4b |
| Corrupt active pointer | **Known follow-up:** makes `sealVault` throw and blocks restore on that device; must be fixed before MVP | `odd/tasks/takion-phase1-pocs.md` L9 |
| Seed Vault | R2 Lite cannot store its own key in Seed Vault; offer MWA instead | recovery-r2-lite §8 |
| Malicious third-party keyboard | Residual risk; documented, not mitigated | P16 RESULTS deviation 8 |
| JS heap holds the mnemonic | JS cannot guarantee zeroisation; documented | P16 README "Security notes" |

## 10. Acceptance criteria

- **AC-REC-1** Given the mnemonic "abandon ×11 about", when account 0 is derived, then the address is `HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk`.
- **AC-REC-2** Given a backup file and its password, when `recover.html` is opened offline from disk, then it shows the same address as the app without any network request.
- **AC-REC-3** Given a backup file with `kdf.N = 1073741824`, when it is imported, then the result is `kdf_not_allowed` in under 100 ms.
- **AC-REC-4** Given a sealed file whose `addressCheck` differs from the derived address, when it is opened with the right password, then the result is `address_mismatch`.
- **AC-REC-5** Given a wallet with a new fingerprint enrolled, when the user unlocks, then the restore screen appears; after restoring from the file, a send succeeds.
- **AC-REC-6** Given a funded wallet, when the user restores another wallet, confirms the replacement and cancels the biometric prompt, then Home still shows the old address and unlocking works.
- **AC-REC-7** Given a wallet without confirmed words and without a saved file, when the user opens Send by any route, then the send is blocked.
- **AC-REC-8** Given the "Show recovery words" screen, when the user takes a screenshot, then it is blocked; when the user cancels the biometric prompt, then no word is shown.
- **AC-REC-9** Given our backend stopped and the vendor blocked, when the user imports the 12 words into Phantom, then liquid funds and the savings receipt token are spendable/redeemable.

## 11. Contradictions and open questions

| # | Item | Sources | Decided by |
|---|---|---|---|
| C1 | **Number of recovery methods.** ADR-004 product rules require "at least two recovery methods, one of them not a passkey"; recovery-cosmos-style §5.8 says "sends blocked until at least two doors exist"; recovery-r2-lite §8 and P16 accept **either** the file **or** the words. | ADR-004; `docs/design/recovery-cosmos-style.md` §5.8; `docs/design/recovery-r2-lite.md` §8 | User / ADR-004 final status |
| C2 | Signer kind enum in ADR-002 (`para-mpc`, `mwa-external`) has no value for an R2 Lite local key. | ADR-002 "Alternative signer"; PROJECT_PLAN §2 | ADR-002 revision after P16. **Proposed:** add `local-ed25519`. |
| Q1 | Final R1 vs R2 Lite decision. | ADR-004 | P16 device rows, P02, P09 |
| Q2 | Hermes scrypt timing on a low-end device (target ≤ ~1 s). | P16 row 9 | P16 device run |
| Q3 | Android seal costs two biometric prompts (write + read-back). Acceptable UX? | L9; P16 deviation 7 | P16 UX test (row 12) |
| Q4 | Optional server-side encrypted backup copy (post-MVP). | recovery-r2-lite §10 | Later ADR |

## 12. Sources

- `docs/adr/ADR-004-recovery.md` (all sections)
- `docs/adr/ADR-002-signing-provider.md` "Alternative signer"
- `docs/design/recovery-r2-lite.md` §2–§10
- `docs/design/recovery-cosmos-style.md` §5, §6
- `docs/plan/PROJECT_PLAN.md` §2, §5b
- `research/pocs/p16-r2-lite/README.md`, `research/pocs/p16-r2-lite/RESULTS.md`
- `odd/tasks/takion-phase1-pocs.md` S3, L6–L10
