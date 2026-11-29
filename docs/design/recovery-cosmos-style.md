# Recovery: Cosmos Pay mechanisms, Para limits, and a local-wallet alternative

Last updated: 2026-11-28. Status: **research + POC design**; the decision stays open in ADR-004.

## 1. How Cosmos Pay does it (from code)

Repos read: `CosmosPay-Wallet` HEAD `7eabf8d8` (2026-11-25), `CosmosPay-Community-Server` HEAD `3571b3a4` (2026-11-25). Paths: W/ = wallet, S/ = server.

| Mechanism | What it protects and how | Evidence |
|---|---|---|
| Local BIP-39 | 12 words generated on device; box holds `{secret, mnemonic}` (Stellar-first) | W/src/lib/vault.ts:8,65-66 |
| Local vault | AES-256-GCM, random 12-byte IV, key = PBKDF2-SHA256(password, 16-byte salt, 600k; legacy 210k); box `{v, salt, iv, data, iter}`; one VaultKey per device held in session; old boxes re-sealed after unlock (compare-and-swap); failed-password backoff 0…300 s. **No AAD** | W/src/lib/crypto.ts:206-260; W/src/constants/crypto.ts:25,34,88; vault.ts:512-560; attempts.ts:41 |
| Passkey PRF | Two PRF salts per ceremony (`cosmos-wallet/backup/v1`, `cosmos-wallet/unlock/v1`); unlock output seals 32 random bytes that replace the password; backup output is used directly as an AES key for a backup slot; RP ID `cosmospay.lat`; no PRF → password fallback; iOS 18+, Android Credential Manager (provider-dependent) | W/src/constants/passkey.ts:140,150-151; passkeyUnlock.ts:56-99; cloudBackup.ts:187-188 |
| Biometric sealing | The **VaultKey** is sealed under a random wrap key kept in Keystore/Keychain; Android `setUserAuthenticationRequired(true)`, per-use auth, BIOMETRIC_STRONG, `setInvalidatedByBiometricEnrollment(true)`; iOS `.biometryCurrentSet` + `WhenPasscodeSetThisDeviceOnly`; biometric change → "stale", password re-enables; no PIN tier on purpose | W/src/lib/deviceAuth.ts:4-54,434,477-504; DeviceAuth.kt:30-44; DeviceAuth.swift:119-122 |
| Cloud backup | Envelope encryption (v4): random data key sealed per "door": password (Argon2id m=64 MiB, t=2, p=1), passkey (PRF), recovery (split key). Server enforces KDF floors, ≤8 slots, ≤1 recovery slot, never recovery-only; re-seals at rest with an env key (AAD `chain:address`); writes authenticated by a signature of the box's own address; reads after proving the email | W/src/lib/cloudBackup.ts:28-31,167-196; S/src/wallet-auth/wallet-auth-core.ts:655-745; backup-cipher.ts:98-140 |
| Two-server escrow ("email door") | Client makes random K, XOR-splits `a`, `b = K⊕a`, files one half per independent server, authenticated by an account-key signature; each server releases its half after its own email proof (OIDC token or its own code: 15 min, 5 attempts, 10/day); client XOR-joins and opens the recovery slot. Servers refuse shared secrets; wallet refuses same-origin pairs | W/src/lib/backupRecovery.ts:31-171; S/src/recovery/*; S/prisma/schema.prisma:2152-2164 |
| SEP-30 | Stellar on-chain signer weights (device 10, each server 5, threshold 10). **Not portable to Solana** | W/CLAUDE.md:1033-1040 |
| Easy recovery | New device shows QR (session id + X25519 public key); old device seals the phrase with ephemeral X25519 + HKDF-SHA256 + AES-GCM and posts it with a random **5-digit** code; server releases on the right code; 5 attempts then burn; 5-minute TTL | W/src/lib/easyRecovery.ts:14-163; W/src/constants/easyRecovery.ts:13 (spot-checked) |
| Export | Settings → Export behind password or passkey; shows phrase and keys with copy buttons and a warning; onboarding forces "saved" + word check. No screenshot blocking found | W/src/features/settings/Export.tsx:32-110; i18n.ts:439-454,1553-1555 |

Weak points to fix if we copy it:

1. **Backend gone is a gap**: backups live only on Cosmos Pay's deployment, the app data is excluded from iCloud on purpose, so the written phrase is the only exit (W/src/lib/storage.ts:70-93).
2. **Both escrow servers trust the same IdP and the same inbox**: whoever controls the email (or the IdP) passes both. The product restores **without the password** once the inbox is proven.
3. Whoever gets the backup DB plus the env key, or the user's inbox, can brute-force the Argon2id password door offline.
4. No AAD on local boxes; escrow halves appear stored without at-rest sealing [I].

## 2. What Para can and cannot do (see ADR-004)

No programmatic client export on Expo; export only through Para's portal as plaintext; the exported Solana key is an MPC scalar, not a standard seed; by default Para stores both shares; if Para vanishes before export, funds are unrecoverable.

So a Cosmos Pay-style "encrypted emergency backup the user keeps outside our app" **is not possible with Para as the key holder**. The best Para can offer is: the user exports through the portal and pastes the key into their own password manager.

## 3. Two candidate models

| | **R1: Para (current provisional)** | **R2: local wallet, Cosmos Pay-inspired** |
|---|---|---|
| Key | MPC 2-of-2, both shares on Para infrastructure by default | Standard BIP-39 on device, Solana path `m/44'/501'/0'/0'` |
| Who builds the crypto | Para | Us (vault, KDFs, backups, escrow): needs an external audit |
| Exit format | MPC scalar; restore via `solana-import` only | Standard 12/24 words; restore in Phantom, Solflare, Seed Vault wallets |
| Vendor cost | Free ≤1,200 MAU, then per MAU | None for keys; we run two escrow services |

## 4. Scenarios

| Scenario | R1 Para | R2 local wallet |
|---|---|---|
| Routine re-login, same device | Para login (email, OAuth, passkey) | Biometric-sealed VaultKey, passkey PRF, or password |
| Lost device | Para login on the new phone | Passkey (synced by Apple/Google) opens the backup; or password door; or email escrow; or easy recovery from another device |
| **Our backend disappears** | Signing still works through Para; the app's sponsorship stops, so the user needs SOL for fees or Para's portal; export still possible | **User-held encrypted backup file** (our addition, see §5) + passkey or password, or the written phrase. Cosmos Pay's own design fails here |
| **Para disappears** | Funds lost unless exported earlier | Not applicable |
| User forgets password | Para's recovery flows (portal, 48-hour delay) | Passkey door or email escrow; otherwise phrase |
| Email/IdP compromised | Para account takeover risk depends on Para's factors | Escrow must require a second factor (see §5.3), not email alone |

## 5. R2 design adapted to Solana and Expo (no SEP-30)

1. **Vault**: AES-256-GCM with AAD (`app/v1/vault/<address>`), Argon2id for the password (memory parameters measured on low-end Android/Seeker), PBKDF2 only as a fallback; versioned boxes; re-seal on unlock.
2. **Device unlock**: VaultKey sealed under a Keystore/Keychain wrap key requiring BIOMETRIC_STRONG per use and invalidated on enrolment change. `expo-secure-store` with `requireAuthentication` may cover it; if it does not bind a CryptoObject with BIOMETRIC_STRONG, write a small Expo native module (Cosmos Pay's Kotlin/Swift shows the exact flags).
3. **Backup with doors** (envelope encryption): password (Argon2id), passkey (WebAuthn PRF via `react-native-passkey` ≥3.3 [README claim]; RP ID on **our own domain** with `assetlinks.json` and `apple-app-site-association`), and an escrow door. The escrow door must need **email + a second factor** (for example an existing passkey on another device, or a recovery code), unlike Cosmos Pay.
4. **Remote copy**: ciphertext stored on our backend (re-sealed at rest) **and** a **user-held encrypted file** saved by the user to Files / iCloud Drive / Google Drive (share sheet). This closes Cosmos Pay's "backend gone" gap.
5. **Two-server escrow**: XOR split as in Cosmos Pay, writes authorized by an Ed25519 signed-message challenge (replacing SEP-10), two deployments with **different identity providers or mail paths**, shares sealed at rest.
6. **Easy recovery**: QR with X25519 public key, HKDF + AES-GCM, code of at least 6 digits, 5 attempts, 5-minute TTL; the server only ever sees ciphertext.
7. **Export as last resort**: phrase behind biometric + password, `FLAG_SECURE` on Android and capture protection on iOS, plain-language warning.
8. **Recovery before money**: sends blocked until at least two doors exist (one not passkey), matching ADR-004.

Seeker users still prefer MWA + Seed Vault (ADR-002); R2 is for users without an existing wallet.

## 6. POC P16: Cosmos Pay-style recovery on Expo (Android/Seeker first)

Goal: measure whether R2 is buildable and usable, to compare with R1 in ADR-004. Devnet only, no real funds.

| Step | Pass condition |
|---|---|
| 1. Generate BIP-39, derive the Solana address | Same address as Phantom/Solflare for the same phrase |
| 2. Vault seal/unseal with Argon2id | Unlock time ≤ 1.5 s on a Seeker and a low-end Android; record parameters |
| 3. Biometric unlock | Wrap key bound to BIOMETRIC_STRONG; enrolling a new fingerprint makes it stale and the password re-enables it |
| 4. Passkey PRF door on our RP domain | Works on Android (provider-dependent) and iOS 18+; failure falls back cleanly to password |
| 5. Backup upload + user-held file | Restore on a second device from the server copy **and** from the file with the backend stopped |
| 6. Two-server escrow with SIWS-style auth | Neither server alone opens the box; email alone is not enough |
| 7. Easy recovery QR | Phrase moves device to device; wrong code 5 times burns the session; server logs show ciphertext only |
| 8. Export | Phrase restores in Phantom; screenshots blocked |
| 9. UX test | A non-Web3 user completes setup with two recovery methods in under 3 minutes |

Libraries to verify inside the POC (capabilities are README claims until tested): `react-native-quick-crypto` (Argon2id, HKDF, AES-GCM, X25519, PBKDF2), `@scure/bip39` / `@noble/*`, `react-native-passkey` ≥3.3, `expo-secure-store`, `expo-camera`, `expo-sharing`.

## 7. Open decision (ADR-004)

R1 is faster and needs no own crypto, but its exit depends on a pre-export and on Para surviving. R2 gives the user a standard, portable exit and fixes Cosmos Pay's gaps, at the cost of building and auditing a key-management stack. A hybrid is possible later: R2 key as a backup authority of a Swig/Squads account with Para as the daily signer (A3), but that needs a smart account. Decide after P02, P09 and P16.
