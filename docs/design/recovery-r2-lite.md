# R2 Lite: local Solana wallet with simple, independent recovery

Last updated: 2026-11-28. Status: **design + POC plan**; ADR-004 stays open. Companion to `recovery-cosmos-style.md`.

Labels: [C] confirmed (source/code), [CC] company claim, [I] inference, [U] unverified. Versions are npm `latest` on 2026-11-28.

## 1. Goal

Provider independence (Cosmos Pay), ease of use (Vaquita), and an MVP small enough to ship. Long-term savings make independence part of the product's identity: the user must be able to take their money and their savings positions out without us and without any vendor.

## 2. Scope

In the MVP:

1. Local BIP-39 (12 words) + SLIP-0010 Ed25519, path **`m/44'/501'/0'/0'`**, extra accounts `m/44'/501'/i'/0'`, empty passphrase. This is Phantom's default (`m/44'/501'/${index}'/0'`) [CC help.phantom.com]; Solflare lets the user pick a path on import [CC]. Same first address in both is expected [I, P16 step 1].
2. Vault encrypted locally with audited libraries; no custom cryptography.
3. Vault key in Android Keystore / iOS Keychain, bound to biometrics per use and invalidated on enrolment change.
4. Biometrics for unlock **and** for authorizing each operation (one secure-store read per signature = one prompt).
5. Encrypted backup **file** the user keeps in Drive, iCloud or external storage, created and restored without our backend.
6. Export of the 12 words as a last resort.
7. Independent, open-source, documented recovery tool.
8. Social login completely separate from fund authority.

Deferred: two-server escrow, social recovery, QR device transfer. Passkey PRF: researched, optional, never required.

## 3. Library stack

| Concern | Library@version | Why | Risk |
|---|---|---|---|
| Mnemonic | `@scure/bip39@2.4.0` | Cure53 audit (v1.0.0), minimal | Low |
| SLIP-10 Ed25519 | `micro-key-producer@0.10.2` (`slip10`) | Hardened-only (`src/slip10.ts:54`), noble-based, ~200 lines | Medium: no dedicated audit; pin and review. Note: `@scure/bip32` is secp256k1-only |
| Ed25519 | `@noble/curves@2.4.0` | Trail of Bits (v2.3.0, Aug 2026) and Cure53 audits | Low (JS not constant-time) |
| Solana tx | `@solana/kit@8.6.0` + `@solana/webcrypto-ed25519-polyfill@8.6.0` | Official SDK; Hermes has no WebCrypto Ed25519, polyfill uses noble | Medium |
| Randomness | `expo-crypto@58.0.9` `getRandomValues` | `SecRandomCopyBytes` / `SecureRandom`; install one global before noble/scure imports | Low |
| Backup KDF | `@noble/hashes@2.4.0` scrypt N=2^17, r=8, p=1 | In audited scope (argon2 is not); same code in the recovery tool | Speed on Hermes (P16) |
| Device KDF (optional) | `react-native-quick-crypto@1.1.10` Argon2id m=64 MiB, t=3, p=1 | Native OpenSSL 3.6.2; needs New Architecture | Binding layer not audited |
| AEAD | `@noble/ciphers@2.4.0` AES-256-GCM | Cure53 audit (v1.0.0); same code as the tool | Low |
| Vault key + biometrics | `expo-secure-store@58.0.3` with `requireAuthentication: true` | Android: `setUserAuthenticationRequired(true)` per use + `BiometricPrompt.CryptoObject(cipher)` + BIOMETRIC_STRONG check; iOS `.biometryCurrentSet` [C, spot-checked `AuthenticationPrompt.kt:42`, `AESEncryptor.kt:64`] | No StrongBox request; key lost if the screen lock is removed |
| Biometric UX checks only | `expo-local-authentication@58` | Hardware/enrolment state | **Never as the security gate**: no CryptoObject (`LocalAuthenticationModule.kt:233`) |
| Backup I/O | `expo-file-system`, `expo-sharing`, `expo-document-picker` (58.x) | Share sheet → Files / iCloud Drive / Google Drive | Low |
| Phrase screen | `expo-screen-capture@58.0.6`, `expo-clipboard@58.0.4` | FLAG_SECURE, iOS capture block, sensitive clipboard | Low |

Rejected for the vault key: `react-native-keychain@11` on Android, because its AES-GCM keys use a 5-second window that accepts the device PIN and no CryptoObject (`CipherStorageKeystoreAesGcm.kt:160-173`), so they are not invalidated by new enrolments.

## 4. Key hierarchy

```text
12 words (entropy, 128 bits)
 ├─ device vault: AES-256-GCM(entropy) under VaultKey (random 32 bytes, AAD = header)
 │    └─ VaultKey lives only in expo-secure-store, biometric-bound, per use
 └─ backup file: AES-256-GCM(entropy) under scrypt(backup password, salt), AAD = header
```

- Encrypt the **entropy/mnemonic**, never derived keys, so the file works with any standard wallet.
- The backup password is separate from biometrics. Without it the file is useless; with the 12 words the file is not needed.

## 5. Backup file format (v1)

```json
{"format":"r2lite-backup","version":1,"createdAt":"...","network":"solana",
 "derivation":{"scheme":"bip39+slip10-ed25519","path":"m/44'/501'/0'/0'","accounts":1},
 "addressCheck":"<base58 pubkey of account 0>",
 "kdf":{"alg":"scrypt","N":131072,"r":8,"p":1,"salt":"<b64 16B>","dkLen":32},
 "cipher":{"alg":"AES-256-GCM","nonce":"<b64 12B>","aad":"header"},
 "ciphertext":"<b64>"}
```

AAD = canonical JSON of every field except `ciphertext`. After decrypting, derive account 0 and compare with `addressCheck`.

## 6. Independent recovery tool

- `recover.html`: one static file, CSP `default-src 'none'` (no network), inlined pinned bundles of the same libraries as the app, ~150 lines of glue; output = 12 words (behind a warning), address, path, and the equivalent `solana-keygen pubkey 'prompt://?key=0/0'` command.
- `npx r2lite-recover file.json`: Node CLI from the same code.
- Open source, reproducible build, SRI hashes, published test vectors.
- Fallbacks that need no tool of ours: import the 12 words in Phantom or Solflare, or `solana-keygen` (`prompt://?key=0/0` gives `m/44'/501'/0'/0'`) [C docs.anza.xyz].

## 7. Social login separated from funds

Login (Google, Apple, email) identifies the **profile** only: name, contacts, goals, preferences, partner KYC references. It never holds, derives or unlocks key material. Losing the social account loses the profile, never the money; a stolen social account cannot move funds. In the app, recovery screens say "your money is protected by your 12 words or your backup file, not by your email".

## 8. Lifecycle edge cases

| Event | Behaviour |
|---|---|
| New fingerprint / Face ID re-enrolled | Secure-store read returns `null` (`KeyPermanentlyInvalidatedException` caught) → "Confirm it's you": restore from backup file or 12 words, then re-seal under a new VaultKey |
| Screen lock removed | Keys invalidated on both platforms → same restore path; detect on launch |
| Lost device | New device: import backup file (+ password) or 12 words |
| Our backend gone | Unchanged: the file and the words need no backend; the open-source tool and Phantom work |
| Seeker user | Offer "Use your Seed Vault wallet" via MWA (ADR-002). Seed Vault is for wallet apps and never exposes keys, so R2 Lite cannot store its own key there [CC docs.solanamobile.com]. Default local wallet behaves as on any Android |

Recovery-before-money rule (ADR-004): no send until the user has either saved the backup file (and confirmed the password once) or confirmed the 12 words.

## 9. P16 extended: R1 vs R2 vs R2 Lite

Devnet (or a mainnet fork) only. Same savings venue for all three, with a transferable receipt token (ADR-007).

| # | Test | R1 Para | R2 full | R2 Lite |
|---|---|---|---|---|
| 1 | Same address in Phantom and Solflare from the exit material | Expected fail (MPC scalar) | Expected pass | Expected pass |
| 2 | Recover **liquid funds** with our backend off | Portal export + `solana-import` | File/phrase | File/phrase |
| 3 | Recover **DeFi position** (principal + yield) with our backend off | Receipt-token transfer via `solana-import` → redeem in Phantom | Import phrase in Phantom → redeem | Import phrase in Phantom → redeem |
| 4 | Biometric enrolment change | Para's behaviour | Stale → password | `null` → restore path works |
| 5 | Screen lock removed | Para's behaviour | Keys lost → restore | Keys lost → restore |
| 6 | Lost device | Para login | Backup doors | File or phrase |
| 7 | Vendor disappears | Fail unless pre-exported | n/a | n/a |
| 8 | Seeker: MWA + Seed Vault wallet, `KeyInfo` security level, local wallet behaviour | Check | Check | Check |
| 9 | Hermes timings: scrypt N=2^17 vs Argon2id 64 MiB on low-end Android and Seeker | — | Check | Check (≤ ~1 s target) |
| 10 | Per-operation biometric prompt; Class 2 face unlock rejected on Android | Para's behaviour | Check | Check |
| 11 | Offline `recover.html` restores the file | — | — | Check |
| 12 | Non-Web3 user completes setup (wallet + backup) | Time it | Time it | Time it, target < 3 min |

Score each column against ADR-004's scenarios; the result drives the R1/R2/R2 Lite decision.

## 10. Beyond the MVP: how we beat Cosmos Pay

| Cosmos Pay today | Our later version |
|---|---|
| Backups only on its own server; backend gone = phrase only | User-held file from day one, plus an optional encrypted server copy |
| Two recovery servers trust the same IdP and inbox; restore without password | Escrow (if added) needs email **and** a second factor; independent IdPs and mail paths per server |
| SEP-30 on-chain recovery is Stellar-only | Solana-native equivalent: the local key as owner of a Squads/Swig savings account with a **time-locked backup authority** (ADR-001 A3) |
| 5-digit QR transfer code | ≥6 digits, same X25519 + HKDF + AES-GCM design |
| Core repos unlicensed; no published audit | Open-source recovery tool, reproducible builds, published external audit |
| Passkey-only device has no fallback | Passkey PRF as an extra door, never the only one |
| Payer pays gas on Solana | Sponsored fees (Kora) with a locked policy |
