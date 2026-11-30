# P16 · R2 Lite: results

Date: 2026-11-29. Scope: R2 Lite column of `docs/design/recovery-r2-lite.md` §9. Specs: S3, S7 in
`odd/tasks/takion-phase1-pocs.md`.

Evidence levels (`docs/research/README.md`, "Evidence hierarchy"): **1** source code with file/lines,
**2** executed reproducible tests, **3** official docs, **4** vendor claims, **5** external reports,
**6** inference pending validation. Status: **passed-automated** (ran here, level 2),
**pending-device** (needs a physical phone), **pending-manual** (needs a person or a third-party app).

## Summary

The automated layer passes: derivation matches the official SLIP-0010 vectors and an independent
implementation, the backup file v1 behaves as specified (round-trip, wrong password, tampering, AAD,
`addressCheck`, strict validation, KDF allowlist), the offline tool opens a fixture from its built
bundle, and the app type-checks, passes `expo-doctor` and compiles to Hermes bytecode. Everything that
depends on a real Keystore/biometric sensor or on Phantom/Solflare is **pending-device / pending-manual**.
ADR-004 stays open until those rows are run.

## §9 matrix, R2 Lite column

| # | Test | Status | Level | Evidence / how to run |
|---|---|---|---|---|
| 1 | Same address in Phantom and Solflare from the exit material | Derivation: passed-automated. Wallet import: pending-manual | 2 (derivation); — (wallets) | `cd core && npm test`: `test/derive.test.ts` (12 official SLIP-0010 ed25519 vectors, both seeds, all chains) and `test/address-crosscheck.test.ts` (accounts 0..4 of the BIP-39 "abandon…about" mnemonic and 20 random mnemonics match an independent chain: node:crypto PBKDF2 seed + `ed25519-hd-key@2.0.0` + OpenSSL Ed25519 + `@scure/base` base58). Pinned literal: "abandon ×11 about" → `HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk` at `m/44'/501'/0'/0'`. Manual: import that mnemonic (or the app's words) in Phantom and Solflare and compare the first address. No published Phantom/Solflare vector with a citable source was found, so the wallet check stays manual. |
| 2 | Recover liquid funds with our backend off | File/phrase: passed-automated. On device: pending-device | 2; — | The POC has no backend at all. Automated: backup round-trip and interoperability with an independent §5 encoder (`core/test/backup.test.ts`); offline tool opens the fixture (`recover/test/recover.test.ts`). Device: restore from file or words in the app, then send devnet SOL (Send screen). |
| 3 | Recover DeFi position (import phrase in Phantom → redeem) | pending-manual (not built in this POC) | — | Needs the ADR-007 venue with a transferable receipt token on devnet. Out of this POC's code scope. |
| 4 | Biometric enrolment change → `null` → restore path works | Code path built. pending-device | 1 (lib), 6 (app) | `expo-secure-store@58.0.3` catches `KeyPermanentlyInvalidatedException` and returns `null` (`android/src/main/java/expo/modules/securestore/SecureStoreModule.kt:156-158`) [1]. App: `app/src/vaultStore.ts` `unlockMnemonic()` maps `null` to `VaultKeyInvalidatedError` → Restore screen ("Confirm it is you"). Device steps: create wallet → add a fingerprint in Android settings → Home → "Check vault key" → expect the restore screen → restore → send works. |
| 5 | Screen lock removed → keys lost → restore | pending-device | 6 | Same path as row 4. Device steps: remove the screen lock, set it again, re-enrol biometrics, open the app → "Check vault key". |
| 6 | Lost device → file or phrase | File/phrase: passed-automated. On device: pending-device | 2; — | As row 2, plus `recover-cli` on another machine. Device: uninstall, reinstall, restore from file (document picker) and from words. |
| 7 | Vendor disappears | n/a | — | No vendor in the key path. |
| 8 | Seeker: MWA + Seed Vault, `KeyInfo` security level, local wallet behaviour | pending-device (not built) | — | Not implemented in this POC. The local wallet part is the same app on a Seeker. |
| 9 | Hermes timings: scrypt N=2^17 (target ≤ ~1 s) | Node: passed-automated. Hermes: pending-device | 2 (Node only) | `cd core && npm run bench` on Node v24.14.0 (Windows dev machine): runs [625, 738, 692] ms, median **692 ms**. Device: Benchmark screen (3 runs, prints OS, version, engine). Pure-JS scrypt on Hermes is expected to be several times slower than V8 [6]; if it misses ~1 s, see the design's optional native Argon2id row (not built). |
| 10 | Per-operation biometric prompt; Class 2 face unlock rejected on Android | pending-device | 1 (lib), 6 (device) | Every unlock/send does one `SecureStore.getItemAsync(..., { requireAuthentication: true })` (`app/src/vaultStore.ts`). Device: send twice and count prompts; on a phone with Class 2 face unlock only, confirm face is refused. |
| 11 | Offline `recover.html` restores the file | passed-automated (jsdom + CLI). Real browser offline: pending-manual | 2 | `cd recover && npm test`: checks the built page has CSP `default-src 'none'; script-src 'sha256-…'; style-src 'sha256-…'; form-action 'none'; base-uri 'none'`, no external references and no `fetch`/`XMLHttpRequest`/`WebSocket`; drives the UI with the fixture (address, path, `solana-keygen pubkey 'prompt://?key=0/0'` hint, 12 words hidden until "Reveal"); wrong password shows an error; the CLI prints address/path, words only with `--show-words`, exit 1 on wrong password, 2 on bad usage. Build is deterministic: line endings of the template and CSS are normalised to LF, `test/build-reproducible.test.ts` checks that CRLF assets produce a byte-identical page, and two consecutive builds gave `sha256=a8838908ce041e3f112cd3fc5e7c31992b536390d09153e265383c55af5fd460` (unchanged by the normalisation because the sources are LF). Follow-up for the parent: add a repo-root `.gitattributes` (e.g. `research/pocs/p16-r2-lite/** text eol=lf`) so TypeScript sources are also checked out LF; esbuild minification already removes CRs outside string literals. Manual: airplane mode, open `dist/recover.html` from disk in Chrome/Firefox/Safari, open `test/fixtures/backup-v1.json` with password `takion-fixture-password`. |
| 4b | Cancel the biometric prompt during a restore/re-seal: the old vault stays usable | pending-device | 6 | `app/src/vaultStore.ts` `sealVault()` writes a new generation (own keychainService, fresh Keystore key), reads it back through biometrics and only then swaps the single active pointer; the old generation is deleted last. Restoring a different wallet over an existing one needs an explicit confirmation (`RestoreScreen`). Unclassified native read errors raise `VaultReadError` (retry), never an implicit wipe. Device steps: with a funded wallet, Restore → words of another wallet → confirm replace → cancel the prompt → Home still shows the old address and "Check vault key" succeeds; repeat cancelling the second (read-back) prompt on Android. |
| 13 | Export of the 12 words as a last resort (design §2 item 6) | pending-device | 6 | Home → "Show recovery words" (`RevealWordsScreen`): plain-language warning → biometric unlock through the vault (not `expo-local-authentication`) → words hidden until "Show the 12 words now"; `usePreventScreenCapture`; no clipboard. Device steps: try a screenshot (blocked), cancel the prompt (no words), unlock (words match the paper). |
| 12 | Non-Web3 user completes setup (wallet + backup) in < 3 min | pending-manual | — | Time a first-time user from "Create a new wallet" to the backup file saved in Drive. |

### Extra automated checks

| Check | Status | Level | Command / file |
|---|---|---|---|
| Backup file v1: wrong password → `decrypt_failed`; tampering `createdAt`, `derivation.accounts`, `addressCheck`, nonce, salt, ciphertext → `decrypt_failed` (AAD/tag) | passed-automated | 2 | `core/test/backup.test.ts` |
| Correctly sealed file with a wrong `addressCheck` → `address_mismatch` | passed-automated | 2 | same (file built by an independent encoder) |
| KDF allowlist: N=2^30, 2^20, 2^10, r=64, p=16, dkLen=64, argon2id rejected as `kdf_not_allowed` in < 100 ms (before scrypt) | passed-automated | 2 | same |
| Strict parsing: non-JSON, arrays, > 64 KiB, unknown format/version, unknown/missing fields, bad lengths, bad base64/base58, other path/cipher | passed-automated | 2 | same |
| Device vault (§4): round-trip, other key fails, header tampering fails, malformed record rejected | passed-automated | 2 | `core/test/vault-and-transfer.test.ts` |
| SOL transfer: signature verifies with OpenSSL Ed25519; invalid destination/amount rejected; SOL amount parsing | passed-automated | 2 | same |
| Core runs with `crypto.subtle` removed (Hermes has no WebCrypto Ed25519) | passed-automated | 2 | `core/test/no-webcrypto.test.ts` |
| App type-checks; `expo-doctor` 20/20; Android bundle compiles to Hermes bytecode (719 modules, 2.7 MB `.hbc`) | passed-automated | 2 | `cd app && npx tsc --noEmit && npx expo-doctor && npx expo export --platform android --output-dir <tmp>` |
| Devnet send end to end | pending-device | — | Send screen |

## Commands (all from `research/pocs/p16-r2-lite/`)

```bash
cd core && npm install && npm test && npx tsc --noEmit && npm run bench
cd ../recover && npm install && npm test && npx tsc --noEmit   # npm test runs the build first
cd ../app && npm install && npx tsc --noEmit && npx expo-doctor
```

Observed on 2026-11-29: core 69/69 tests, recover 6/6 tests, all `tsc` clean, `expo-doctor` 20/20.

## How to run on Android

Prerequisites: Node 24, Android Studio (SDK + platform tools) or a JDK 17 + Android SDK, a physical
Android phone with USB debugging and a **strong (Class 3) biometric enrolled** (fingerprint is safest).

```bash
cd research/pocs/p16-r2-lite/core && npm install
cd ../app && npm install
npx expo run:android          # generates android/, builds a debug dev build, installs it on the USB phone
# later sessions: npx expo start --dev-client
```

Alternative without a local Android toolchain: `npx eas-cli build --profile development --platform android`
(needs an Expo account; not set up in this POC).

Optional RPC override: `EXPO_PUBLIC_DEVNET_RPC=https://… npx expo start --dev-client` (default
`https://api.devnet.solana.com`; also editable on the Send screen). Fund the address with the Home
screen airdrop button or https://faucet.solana.com.

**Use a development build, not Expo Go.** Evidence:

- Level 3 (official docs shipped in `expo-secure-store@58.0.3`, `build/SecureStore.d.ts:59-62`):
  "This option [`requireAuthentication`] is not supported in Expo Go when biometric authentication is
  available due to a missing NSFaceIDUsageDescription. In release builds or when using continuous native
  generation, make sure to use the `expo-secure-store` config plugin", and "This library requires a real
  device for testing since emulators/simulators do not require biometric authentication". The documented
  Expo Go limitation is iOS-specific (Face ID usage string).
- Level 6 (inference, not verified): on Android, Expo Go is one shared app for every project, so this
  app's `app.json` config plugins (`expo-secure-store` Android backup rules, package id) are not applied,
  and Keystore keys would belong to Expo Go rather than to our package. Results from Expo Go would not
  represent the shipped app, so rows 4, 5 and 10 must be run on the dev build.

Device checklist: Create wallet → write and confirm words (try a screenshot: it must be blocked) →
biometric prompt when sealing → Export backup file to Drive → Home shows address → airdrop → Send
(one prompt) → Benchmark → add a fingerprint → "Check vault key" → restore screen → restore from file →
send again → Show recovery words (row 13) → restore another wallet and cancel the prompt (row 4b). Record each result in this file with its level.

## Local Windows build preparation (2026-11-29)

The user reports a Moto G17 with Android 15 and explicitly accepted the Android SDK license.
Installed the official Command-line Tools 22.0, Platform Tools 37.0.3, Build Tools 37.0.0,
platform `android-37.0` revision 2 and NDK 27.1.12297006 under the standard local Android SDK path.
No emulator, system image or Android Studio was installed. The SDK installer exited 0.

Android-only Expo prebuild completed with dotenv disabled and without installing dependencies.
The generated native project is git-ignored; the checked versioned app/configuration hashes were unchanged.
The intended ARM64 debug build did **not** start: its disk guard found less than 1 GB free on C:.
The SDK installation initially used about 3.1 GB; the later drop in free space has no established cause.
An independent check confirmed the official archive hash, installed package versions, adb and all
seven unchanged app hashes. The parent repeated `adb version` successfully and removed only the
temporary installer files (about 156 MB), retaining the SDK. Last observed free space was about 1.7 GB.
No APK, physical-device result or passing post-install doctor result is claimed. Free disk space before
resuming Gradle, then run the existing physical-device checklist. ADR-004 remains open.

## Pinned versions and deviations from the design table

All runtime versions match the design's §3 table (`npm view` on 2026-11-29): `@scure/bip39@2.4.0`,
`micro-key-producer@0.10.2`, `@noble/curves@2.4.0`, `@noble/hashes@2.4.0`, `@noble/ciphers@2.4.0`,
`@solana/kit@8.6.0`, `expo-crypto@58.0.9`, `expo-secure-store@58.0.3`, `expo-screen-capture@58.0.6`.
Also used: `@scure/base@2.4.0`, `@solana-program/system@0.16.0`, `expo@58.1.0`, `react-native@0.88.1`,
`expo-sharing@58.0.24`, `expo-document-picker@58.0.5`, `expo-file-system@58.0.15`,
`expo-dev-client@58.0.22`. Dev only: `vitest@5.1.2`, `typescript@7.0.2` (core, recover; the app uses
Expo's `typescript@~6.0.3`), `tsx@4.23.15`, `esbuild@0.28.2`, `jsdom@29.1.1`, `ed25519-hd-key@2.0.0`.
Core pins exact versions; the app keeps Expo's `~` ranges (required by `expo install`/`expo-doctor`) and
its `package-lock.json` pins the resolved versions.

Deviations:

1. `@solana/webcrypto-ed25519-polyfill` is not installed: signing goes through `@noble/curves` and core
   never calls `crypto.subtle` (row "Core runs with crypto.subtle removed"). Fewer moving parts.
2. `expo-clipboard` is not used: the POC never copies words to the clipboard.
3. Optional device Argon2id (`react-native-quick-crypto`) is not built; only scrypt is benchmarked.
4. Format v1 accepts only 12-word (16-byte entropy) backups and only `derivation.path = m/44'/501'/0'/0'`,
   as in §5. `derivation.accounts` may be 1..100 but the tools only show account 0.
5. The password is NFKC-normalised before UTF-8 encoding; §5 did not specify an encoding. **Proposed addition to design §5**: "password bytes = UTF-8(NFKC(password))", so other implementations of the recovery tool derive the same key.
6. "Confirmed the 12 words" (recovery-before-money rule, §8) is implemented as typing 3 randomly chosen word positions after the words are shown. "Saved the backup file" is recorded only when the user answers "Yes, I saved it" after the share sheet closes, because `expo-sharing` returns no saved/cancelled result. The Send screen re-checks this gate itself.
7. A seal or restore costs two biometric prompts on Android (write + read-back) and one on iOS (iOS prompts on read only), in exchange for never replacing a working vault with an unverified one.
8. Word inputs disable autocorrect, spell-check, autofill and the context menu, and use `keyboardType="visible-password"` on Android to stop IME learning. Residual risk: a malicious third-party keyboard can still log keystrokes; `secureTextEntry` is not used because words must stay readable and it does not support multiline on Android.
