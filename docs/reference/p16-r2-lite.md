# P16: R2 Lite code reference

Folder: `research/pocs/p16-r2-lite/` with three packages: `core/` (`@takion/p16-core`), `recover/`
(`r2lite-recover`) and `app/` (`takion-p16-app`, Expo SDK 58). **Devnet only. Never use with real funds.**
Findings and the §9 test matrix: [`RESULTS.md`](../../research/pocs/p16-r2-lite/RESULTS.md). Index: [README](README.md).

## Purpose

P16 implements the R2 Lite recovery architecture, Takion's candidate for
[ADR-004](../adr/ADR-004-recovery.md) (independent recovery; status **Blocking** for real funds), exactly as
specified in [`docs/design/recovery-r2-lite.md`](../design/recovery-r2-lite.md) §2-§6 and tested against its §9
"R2 Lite" column. ODD spec **S3** (task T2, also S7 evidence levels) in `odd/tasks/takion-phase1-pocs.md`.
User constraint (S3): "No implementemos algoritmos criptográficos propios" — all cryptography comes from
audited/pinned libraries; the code is glue.

What R2 Lite means:

```text
12 words (128-bit BIP-39 entropy)
 ├─ device vault: AES-256-GCM(entropy) under VaultKey (32 random bytes), AAD = canonical header
 │    └─ VaultKey only in expo-secure-store, requireAuthentication: true (one biometric prompt per read)
 └─ backup file v1: AES-256-GCM(entropy) under scrypt(UTF-8(NFKC(password)), salt; N=2^17, r=8, p=1, dkLen=32)
Account i = SLIP-0010 ed25519 at m/44'/501'/i'/0' (Phantom default); the tools use account 0 only.
```

Recovery needs no Takion software: import the 12 words in Phantom/Solflare, use
`solana-keygen pubkey 'prompt://?key=0/0'`, or open the backup file with the offline `recover.html` / CLI.

Status (RESULTS.md, ODD log L6-L12): automated layers pass (core 69 tests, recover 6 tests, app tsc clean,
`expo-doctor` 20/20, Hermes bundle compiles). Every row that needs a real Keystore/biometric sensor or
Phantom/Solflare is `pending-device` / `pending-manual`. The local Android build is blocked by disk space.
ADR-004 stays open.

## Directory tree

```text
p16-r2-lite/
├── README.md                       layout, key hierarchy, backup v1 summary, recovery without Takion, security notes
├── RESULTS.md                      §9 matrix, extra checks, how to run on Android, pinned versions, deviations
├── core/                           TypeScript glue around audited libraries (no custom crypto)
│   ├── package.json                main/types = src/index.ts (consumed as TS source)
│   ├── tsconfig.json               ES2022, bundler resolution, strict, noEmit
│   ├── vitest.config.ts            testTimeout 30 s (scrypt N=2^17 in pure JS)
│   ├── bench/scrypt.bench.ts       `npm run bench`: RUNS (default 3) scrypt runs, prints median
│   ├── src/
│   │   ├── index.ts                barrel: re-exports every module, base64, type Address
│   │   ├── random.ts               RandomSource type, adapter from getRandomValues
│   │   ├── mnemonic.ts             BIP-39 generate/normalize/validate, entropy <-> words
│   │   ├── derive.ts               SLIP-0010 ed25519 derivation, Solana path and address
│   │   ├── canonical.ts            canonical JSON used as AES-GCM AAD
│   │   ├── backup.ts               backup file v1: create, strict parse, open
│   │   ├── vault.ts                device vault record: create, open
│   │   ├── solana.ts               devnet SOL transfer, balance, airdrop, SOL<->lamports
│   │   └── bench.ts                benchScrypt shared by Node bench and the app
│   └── test/                       derive, address-crosscheck, backup, vault-and-transfer, no-webcrypto
├── recover/                        independent offline recovery tool built from core
│   ├── package.json                bin r2lite-recover -> dist/recover-cli.mjs
│   ├── tsconfig.json, vitest.config.ts (testTimeout 60 s), .gitignore (node_modules/, dist/)
│   ├── scripts/build.mjs           esbuild: dist/recover.html (inline, CSP hashes) + dist/recover-cli.mjs + sha256
│   ├── scripts/make-fixture.ts     regenerates test/fixtures/backup-v1.json
│   ├── src/recover-ui.ts           browser glue for recover.html
│   ├── src/cli.ts                  Node CLI
│   ├── src/recover.template.html   page template with __CSP__, /*__STYLE__*/, /*__SCRIPT__*/ placeholders
│   ├── src/recover.css             page style
│   ├── test/recover.test.ts        tests the BUILT dist files (jsdom + CLI)
│   ├── test/build-reproducible.test.ts  CRLF assets give a byte-identical page
│   └── test/fixtures/backup-v1.json     public test fixture (never use with funds)
└── app/                            Expo SDK 58 / React Native 0.88 Android+iOS app
    ├── package.json, app.json, tsconfig.json (extends expo/tsconfig.base, strict)
    ├── metro.config.js             watches ../core and resolves core/node_modules
    ├── index.ts                    loads polyfills first, registers App
    ├── App.tsx                     route state, initial route, renders screens
    └── src/
        ├── polyfills.ts            expo-crypto getRandomValues on globalThis.crypto
        ├── random.ts               `random` RandomSource from expo-crypto
        ├── vaultStore.ts           VaultKey and vault storage in expo-secure-store; generations; recovery flag
        ├── backupIO.ts             share sheet export, document picker import
        ├── screens.tsx             all screens and the Route/Nav types
        └── ui.tsx                  tiny UI kit (Screen, Button, Field, Body, Mono, Warning, Busy, styles)
```

Generated and git-ignored: `recover/dist/` (build output), `app/android/` and `app/ios/` (Expo prebuild
output; `app/.gitignore:40-44`), all `node_modules/`.

## Dependencies

### core (exact pins)

| Package | Version | Why |
|---|---|---|
| `@scure/bip39` | 2.4.0 | Mnemonic generation/validation, seed (Cure53-audited). |
| `micro-key-producer` | 0.10.2 | SLIP-0010 `HDKey` (hardened-only ed25519). |
| `@noble/curves` | 2.4.0 | ed25519 public key and signing (no WebCrypto). |
| `@noble/hashes` | 2.4.0 | `scryptAsync` for the backup KDF and the benchmark. |
| `@noble/ciphers` | 2.4.0 | AES-256-GCM. |
| `@scure/base` | 2.4.0 | base58, base64. |
| `@solana/kit` | 8.6.0 | Transaction message building, RPC, signer interfaces. |
| `@solana-program/system` | 0.16.0 | `getTransferSolInstruction`. |
| dev: `vitest` 5.1.2, `typescript` 7.0.2, `tsx` 4.23.15, `@types/node` 26.6.11, `ed25519-hd-key` 2.0.0 (independent derivation in the cross-check test only) | | |

### recover (dev only)

`esbuild` 0.28.2 (bundle), `jsdom` 29.1.1 (drive the built page in tests), `vitest` 5.1.2, `typescript` 7.0.2,
`@types/node`, `@types/jsdom`. It imports core sources by relative path (`../../core/src/backup`), so
`core/node_modules` must be installed.

### app (Expo `~` ranges; resolved versions pinned in its lockfile)

`@takion/p16-core` (`file:../core`), `expo` ~58.1.0, `react` 19.3.0, `react-native` 0.88.1, `expo-crypto`
(CSPRNG), `expo-secure-store` (biometric-bound key), `expo-screen-capture` (block screenshots),
`expo-sharing` + `expo-file-system` (export), `expo-document-picker` (import), `expo-dev-client`,
`expo-status-bar`. Dev: `typescript` ~6.0.3, `@types/react`.
Deliberately **not** used: `expo-local-authentication` (no CryptoObject, cannot gate keys),
`@solana/webcrypto-ed25519-polyfill` (core never calls `crypto.subtle`), `expo-clipboard` (words never copied).

## Configuration

No secrets. The only environment variable is `EXPO_PUBLIC_DEVNET_RPC` (app, optional; read at
`app/src/screens.tsx:51`), defaulting to `DEFAULT_DEVNET_RPC` = `https://api.devnet.solana.com`
(`core/src/solana.ts:26`). The RPC URL is also editable on the Send screen. `npm run bench` reads `RUNS`
(default 3).

App identity (`app/app.json`): name "Takion P16 R2 Lite", package/bundle id `com.takion.p16r2lite`, scheme
`takionp16`, portrait. Plugins: `expo-secure-store` (`faceIDPermission`, `configureAndroidBackup: true`) and
`expo-sharing`.

## Scripts

| Package | Command | Network | What it does |
|---|---|---|---|
| core | `npm test` | none | `vitest run` (69 tests). |
| core | `npm run typecheck` | none | `tsc --noEmit`. |
| core | `npm run bench` | none | `tsx bench/scrypt.bench.ts`: scrypt N=2^17 r=8 p=1, `RUNS` times; prints runs and median. RESULTS: Node v24.14.0 median 692 ms. |
| recover | `npm run build` | none | `node scripts/build.mjs`: writes `dist/recover.html`, `dist/recover-cli.mjs`, `dist/recover.html.sha256`; prints size and sha256. Options `--assets <dir>` and `--out <dir>` (used by tests). |
| recover | `npm test` | none | Builds first, then `vitest run` (6 tests) against the built files. |
| recover | `npm run typecheck` | none | `tsc --noEmit`. |
| recover | `../core/node_modules/.bin/tsx scripts/make-fixture.ts` | none | Regenerates the fixture (new random salt/nonce, fixed `createdAt`). |
| app | `npm start` | Metro | `expo start --dev-client`. |
| app | `npm run android` / `ios` | builds | `expo run:android` / `expo run:ios` (prebuild, compile, install on device). |
| app | `npm run typecheck` | none | `tsc --noEmit`. |
| app | `npm run doctor` | npm registry | `expo-doctor`. |

Runtime network use of the app: Solana devnet RPC only (balance, airdrop, send). No Takion backend exists.

## core: module API

All exported through `core/src/index.ts` (`index.ts:1-10`), which also re-exports `base64` from
`@scure/base` and the `Address` type from `@solana/kit`.

### `random.ts`

| Symbol | Line | Signature / behaviour |
|---|---|---|
| `RandomSource` | `random.ts:5` | `(length: number) => Uint8Array`. Injected CSPRNG; core never picks one. |
| `randomSourceFromGetRandomValues(getRandomValues)` | `random.ts:8` | Wraps a WebCrypto-style filler. Throws `random source returned all zeros` when `length >= 16` and every byte is 0. |

### `mnemonic.ts`

| Symbol | Line | Behaviour |
|---|---|---|
| `generateMnemonic(random)` | `mnemonic.ts:7` | 16 random bytes -> 12 English words. Throws unless the source returns a 16-byte `Uint8Array`. |
| `normalizeMnemonic(m)` | `mnemonic.ts:16` | trim, lowercase, collapse whitespace (NFKD is applied inside `@scure/bip39`). |
| `isValidMnemonic(m)` | `mnemonic.ts:20` | boolean (word list + checksum + length). |
| `assertValidMnemonic(m)` | `mnemonic.ts:25` | returns the normalized mnemonic or throws `invalid BIP-39 mnemonic`. |
| `mnemonicToEntropyBytes(m)` | `mnemonic.ts:31` | validated words -> entropy bytes. |
| `entropyBytesToMnemonic(e)` | `mnemonic.ts:35` | entropy -> words. |

### `derive.ts`

| Symbol | Line | Behaviour |
|---|---|---|
| `DerivedNode` | `derive.ts:10` | `{ path; chainCode; secretKey (32-byte ed25519 seed); publicKey (32 bytes) }` |
| `SolanaAccount` | `derive.ts:19` | `DerivedNode & { index; address: Address }` |
| `solanaPath(index)` | `derive.ts:25` | `m/44'/501'/${index}'/0'`; throws `RangeError` unless `0 <= index < 2^31` and a safe integer. |
| `deriveFromSeed(seed, path)` | `derive.ts:33` | `HDKey.fromMasterSeed(seed).derive(path)`; hardened-only (non-hardened segments throw). |
| `deriveAccount(mnemonic, index = 0)` | `derive.ts:44` | validates, seed with **empty passphrase**, derives, base58 address. Returns the secret key: callers should `fill(0)` it after use. |
| `addressFromPublicKey(pk)` | `derive.ts:50` | base58 of the 32-byte key; throws for other lengths. |

Pinned literal (RESULTS row 1): "abandon ×11 about" -> `HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk` at `m/44'/501'/0'/0'`.

### `canonical.ts`

`canonicalJson(value)` (`canonical.ts:6`): object keys sorted with default `Array.prototype.sort` (UTF-16 code
unit order), no whitespace, primitives via `JSON.stringify`. Allowed: strings, booleans, safe integers, nested
plain objects. Throws on `null`, arrays, non-safe-integer numbers and other types. Used as the AES-GCM AAD for
both the backup file and the vault.

### `backup.ts` — backup file v1

| Symbol | Line | Signature / behaviour |
|---|---|---|
| `BACKUP_FORMAT`, `BACKUP_VERSION` | `backup.ts:11-12` | `'r2lite-backup'`, `1` |
| `MAX_BACKUP_FILE_CHARS` | `backup.ts:14` | `65536`, checked before `JSON.parse` |
| `ALLOWED_KDF_PARAMS` | `backup.ts:21` | only `{ N: 131072, r: 8, p: 1, dkLen: 32 }` |
| `BackupErrorCode` | `backup.ts:31` | `invalid_json`, `unsupported_format`, `unsupported_version`, `invalid_field`, `kdf_not_allowed`, `decrypt_failed`, `address_mismatch` |
| `BackupError` | `backup.ts:40` | `Error` with `code`; message `"<code>: <detail>"` |
| `BackupHeaderV1`, `BackupFileV1` | `backup.ts:50`, `:61` | see format below |
| `OpenedBackup` | `backup.ts:65` | `{ mnemonic; address; path }` |
| `KdfProgress` | `backup.ts:71` | `{ onProgress?: (p: number in [0,1]) => void }` |
| `CreateBackupOptions` | `backup.ts:76` | `KdfProgress & { mnemonic; password; random: RandomSource; createdAt?: Date }` |
| `createBackupFile(options)` | `backup.ts:105` | `Promise<string>` (pretty JSON). Throws on empty password, non-12-word mnemonic, wrong random lengths. Zeroes key and entropy buffers after use. |
| `parseBackupFile(text)` | `backup.ts:134` | Strict validation of an untrusted file **without running the KDF**; returns `BackupFileV1` or throws `BackupError`. |
| `openBackupFile(text, password, progress?)` | `backup.ts:183` | parse -> scrypt -> GCM decrypt (`decrypt_failed` on any failure; wrong password and tampering are indistinguishable) -> words -> derive account 0 -> compare with `addressCheck` (`address_mismatch`). Returns `OpenedBackup`. |

Backup file v1 fields (all required, no extra keys allowed at any level):

| Field | Value / rule |
|---|---|
| `format` | `"r2lite-backup"` (else `unsupported_format`) |
| `version` | `1` (else `unsupported_version`) |
| `createdAt` | ISO date string, at most 40 chars |
| `network` | `"solana"` |
| `derivation` | `{ scheme: "bip39+slip10-ed25519", path: "m/44'/501'/0'/0'", accounts: 1..100 }` (writer always emits `accounts: 1`) |
| `addressCheck` | base58 of a 32-byte key, at most 44 chars: account 0's address |
| `kdf` | `{ alg: "scrypt", N: 131072, r: 8, p: 1, dkLen: 32, salt: base64(16 bytes) }`; any other algorithm or parameters -> `kdf_not_allowed` before scrypt runs (a malicious file cannot force huge memory) |
| `cipher` | `{ alg: "AES-256-GCM", nonce: base64(12 bytes), aad: "header" }` |
| `ciphertext` | base64 of 32 bytes = 16-byte entropy + 16-byte GCM tag |

- Plaintext: the 16-byte BIP-39 entropy (so the file maps to the 12 words any standard wallet accepts).
- Key: `scrypt(UTF-8(NFKC(password)), salt)` with `asyncTick: 10` and progress callback.
- AAD: `canonicalJson` of every field except `ciphertext`. Changing any header field (including `createdAt`
  or `derivation.accounts`) makes decryption fail.

### `vault.ts` — device vault record

| Symbol | Line | Behaviour |
|---|---|---|
| `VAULT_FORMAT`, `VAULT_VERSION`, `VAULT_KEY_BYTES` | `vault.ts:11-13` | `'r2lite-vault'`, `1`, `32` |
| `VaultErrorCode`, `VaultError` | `vault.ts:15`, `:17` | `invalid_vault`, `decrypt_failed`, `address_mismatch` |
| `CreatedVault` | `vault.ts:34` | `{ vault: string (JSON, safe to store unauthenticated); vaultKey: Uint8Array (store biometric-bound only) }` |
| `createVault({ mnemonic, random })` | `vault.ts:41` | random 32-byte VaultKey and 12-byte nonce; seals. |
| `openVault(vault, vaultKey)` | `vault.ts:61` | validates key length and record, decrypts, checks account-0 `addressCheck`; returns `{ mnemonic, address }`. |

Vault record: `{ format: "r2lite-vault", version: 1, addressCheck, cipher: { alg: "AES-256-GCM", nonce, aad: "header" }, ciphertext }`,
max 4096 chars, exact key sets, nonce 12 bytes, ciphertext 32 bytes; AAD = canonical header (all fields but
`ciphertext`). No KDF: the key is random.

### `solana.ts` — devnet transfer

| Symbol | Line | Behaviour |
|---|---|---|
| `DEFAULT_DEVNET_RPC`, `LAMPORTS_PER_SOL` | `solana.ts:26-27` | `https://api.devnet.solana.com`, `1_000_000_000n` |
| `createAccountSigner(account)` | `solana.ts:32` | kit `TransactionPartialSigner` signing message bytes with `@noble/curves` ed25519 (no WebCrypto). |
| `buildSignedSolTransfer(req)` | `solana.ts:54` | Offline: v0 message, fee payer = sender, given blockhash, one System transfer; returns `{ signature, wireTransactionBase64 }`. Throws on invalid destination or non-positive lamports. |
| `sendSolTransfer(req)` | `solana.ts:79` | **Network**: latest blockhash, send (base64, preflight `confirmed`), poll `getSignatureStatuses` every 1.5 s until `confirmed`/`finalized` or `timeoutMs` (default 60 s). Throws on transaction error or timeout. |
| `getBalanceLamports(owner, rpcUrl?)` | `solana.ts:102` | **Network**, commitment `confirmed`. |
| `requestDevnetAirdrop(owner, rpcUrl?)` | `solana.ts:108` | **Network**, 1 SOL; rate-limited by the public RPC. |
| `parseSolToLamports(input)` | `solana.ts:113` | `/^(\d{1,10})(?:\.(\d{1,9}))?$/`, must be > 0. |
| `formatLamports(value)` | `solana.ts:122` | lamports -> SOL string without trailing zeros. |

### `bench.ts`

`benchScrypt(runs = 3, now = Date.now)` (`bench.ts:13`) runs scrypt with `ALLOWED_KDF_PARAMS[0]`, a fixed
password and an all-zero 16-byte salt; returns `{ N, r, p, runsMs, medianMs }`.

## recover: offline tool

| Symbol | Line | Behaviour |
|---|---|---|
| `recover(fileText, password, onProgress?)` | `recover/src/recover-ui.ts:7` | `openBackupFile` wrapper; also exposed as `window.r2liteRecover.recover`. |
| `KEYGEN_HINT` | `recover-ui.ts:5`, `cli.ts:7` | `solana-keygen pubkey 'prompt://?key=0/0'` |
| `describeError(e)` (internal) | `recover-ui.ts:17` | User text for `decrypt_failed`, `address_mismatch`, `kdf_not_allowed`, other codes. |
| `setup()` (internal) | `recover-ui.ts:33` | File input fills the textarea; "Open backup" shows progress, then address, path and keygen hint; the 12 words are rendered into a hidden `<ol>` and shown only after "Reveal 12 words". |
| `main(argv)` (CLI) | `recover/src/cli.ts:27` | `r2lite-recover <backup.json> [--password-stdin] [--show-words]`. |

The page bundles only `core/src/backup` (no RPC code). CLI behaviour: password from stdin when
`--password-stdin` or stdin is not a TTY (one trailing newline removed), otherwise an echo-less prompt on
stderr. Prints `address:` and `path:` and the keygen hint; prints the words (with a warning) only with
`--show-words`. Exit codes: 0 ok (or `--help`), 1 `BackupError` (e.g. wrong password) or unexpected error,
2 bad usage or unreadable file.

Build (`recover/scripts/build.mjs`): esbuild minified IIFE for the page, ESM for the CLI (`#!/usr/bin/env node`
banner). Template and CSS line endings are normalised to LF and `</script` is escaped, so the page hash is
reproducible. CSP inserted into the page:
`default-src 'none'; script-src 'sha256-<script>'; style-src 'sha256-<css>'; form-action 'none'; base-uri 'none'`.
The page also sets `referrer: no-referrer`. `dist/recover.html.sha256` holds the hex hash (RESULTS reports
`a8838908ce041e3f112cd3fc5e7c31992b536390d09153e265383c55af5fd460`).

## app: screens, navigation and storage

### Navigation

No router library. `App.tsx` keeps `route: Route | null` in state and renders one screen per `route.name`
(`App.tsx:56-63`). `Nav` (`screens.tsx:44`) = `{ go(route), refresh(), address, recoveryConfirmed }`.
`refresh` re-reads the active address and the recovery flag without a biometric prompt. Initial route
(`App.tsx:38-44`): `home` if an active vault pointer exists, else `welcome`.

`Route` (`screens.tsx:34`): `welcome`, `create`, `backup { mnemonic? }`, `home`, `restore { reason?: 'invalidated' }`,
`send`, `bench`, `words`.

```text
welcome ──Create──> create ──confirm 3 words + seal──> backup{mnemonic} ──Continue/Skip──> home
   │──Restore──> restore ──seal──> home
   └──Benchmark──> bench
home ──> send | backup | bench | words | restore
any VaultKeyInvalidatedError (backup, home check, send, words) ──> restore{reason:'invalidated'}
```

### Screens (`app/src/screens.tsx`)

| Screen | Line | Behaviour |
|---|---|---|
| `WelcomeScreen` | `:65` | Devnet notice, "money is protected by your 12 words or backup file, not by your email"; warning if no strong biometrics; buttons Create, Restore, Benchmark. |
| `CreateScreen` | `:82` | Blocks screenshots. Generates the mnemonic once; step `show` (words grid) -> `confirm` (type 3 random distinct word positions, `pickDistinct` `:144`) -> `sealing` (`sealVault`, then `markRecoveryConfirmed('words')`) -> `backup` with the mnemonic. Errors return to `confirm`. |
| `BackupScreen` | `:152` | Password (min 10 chars, `MIN_PASSWORD` `:52`) typed twice; uses the passed mnemonic or `unlockMnemonic()`; `createBackupFile` with progress; `shareBackupFile`; then asks "Did you save the file somewhere other than this phone?" -> "Yes" sets `markRecoveryConfirmed('backup-file')`. "Skip for now"/"Continue" go home. |
| `HomeScreen` | `:218` | Shows address (`m/44'/501'/0'/0'`) and balance; Send disabled until recovery is confirmed; refresh balance; airdrop 1 SOL; Export backup; "Check vault key (biometric)" (unlock and compare address); Benchmark; Show recovery words; Restore another wallet. |
| `SendScreen` | `:276` | Refuses to render the form without `recoveryConfirmed`; re-reads the flag before sending; parses SOL; one biometric unlock; `deriveAccount(…, 0)`; `sendSolTransfer`; zeroes the secret key; shows signature and Explorer link (devnet). |
| `RestoreScreen` | `:348` | Blocks screenshots. Mode file (pick file + password, `openBackupFile`) or words (validate). If the restored address differs from the current one, shows "Replace the wallet on this phone?" and requires explicit confirmation. Seals with `sealVault`, sets `markRecoveryConfirmed('restored')`. With `reason: 'invalidated'` the title is "Confirm it is you" with the enrolment-change explanation. On failure, says the current wallet was not changed. |
| `RevealWordsScreen` | `:484` | Blocks screenshots. Warning, biometric unlock through the vault, words hidden until "Show the 12 words now"; clears the mnemonic on Done/unmount; no clipboard. |
| `BenchScreen` | `:543` | Runs `benchScrypt(3)` and prints OS, version, engine (Hermes or other), runs and median. Target <= ~1 s (design §9 row 9). |

`errorText` (`screens.tsx:54`) maps `BackupError` codes to user text.

### `vaultStore.ts`

Stores in `expo-secure-store`:

| Item | Options | Content |
|---|---|---|
| `r2lite_vault_key_v2` | `requireAuthentication: true`, `keychainService: r2lite_vault_key_<generation>` | base64 VaultKey of one generation |
| `r2lite_vault_active_v2` | plain service `r2lite_plain_service_v2` | JSON pointer `{ generation, vault, address }` |
| `r2lite_recovery_confirmed_v2` | plain service | `'backup-file' \| 'words' \| 'restored'` |

| Symbol | Line | Behaviour |
|---|---|---|
| `VaultKeyInvalidatedError` | `vaultStore.ts:37` | The OS invalidated the key (new fingerprint/face, screen lock removed): restore needed. |
| `AuthFailedError` | `:45` | Prompt cancelled/failed (`cancel\|authenticat\|lockout\|timeout\|biometric` in the native message); retryable. |
| `VaultReadError` | `:53` | Unclassified native read error; retryable, never treated as invalidation. |
| `canUseBiometricVault()` | `:60` | `SecureStore.canUseBiometricAuthentication()`. |
| `hasVault()` / `getActiveAddress()` | `:76` / `:81` | Read the plain pointer, no prompt. A corrupt pointer throws. |
| `sealVault(mnemonic)` | `:102` | Requires biometrics. New random generation id; `createVault`; write the key under the new generation's service; read it back through biometrics and open the vault; only then write the active pointer (atomic swap); then delete the previous generation's key, and clear the recovery flag if the address changed. Any failure deletes only the new generation and leaves the previous vault active. Android costs two prompts (write + read-back), iOS one. |
| `unlockMnemonic()` | `:147` | One prompt. `null` key for an existing vault, or a key that no longer opens it -> `VaultKeyInvalidatedError`. Zeroes the key bytes. |
| `markRecoveryConfirmed(how)` / `getRecoveryConfirmed()` | `:164` / `:168` | Recovery-before-money flag (ADR-004 "sends are blocked until a recovery method exists"). |

### Other app modules

- `backupIO.ts`: `shareBackupFile(json)` (`:7`) writes `takion-backup-YYYY-MM-DD.json` to the cache, opens the
  share sheet, then deletes the cache copy; `pickBackupFile()` (`:27`) returns the text or `null` if cancelled,
  refuses files larger than `MAX_BACKUP_FILE_CHARS`, deletes the cached copy.
- `polyfills.ts`: installs `expo-crypto` `getRandomValues` on `globalThis.crypto` (defence in depth; core
  receives randomness by injection). No WebCrypto Ed25519 polyfill.
- `random.ts`: `random = randomSourceFromGetRandomValues(expo-crypto getRandomValues)`.
- `ui.tsx`: `Screen`, `Button` (`primary`/`secondary`/`danger`), `Field` (`sensitive` disables autocorrect,
  spell-check, autofill, context menu, and uses `visible-password` keyboard on Android), `Body`, `Mono`,
  `Warning`, `Busy`, `styles`.

## Tests

### core (`npm test`, 69 tests)

| File | Pins |
|---|---|
| `test/derive.test.ts` | Official SLIP-0010 ed25519 vectors (both seeds, all chains); non-hardened segments rejected. |
| `test/address-crosscheck.test.ts` | `deriveAccount` equals an independent chain (node:crypto PBKDF2 seed + `ed25519-hd-key` + OpenSSL ed25519 + base58) for "abandon…about" accounts 0..4 and 20 random mnemonics; pinned regression literal for account 0. |
| `test/backup.test.ts` | Round-trip; opens a file from an independent §5 encoder written in the test (format interoperability); wrong password -> `decrypt_failed`; tampering `createdAt`, `derivation.accounts`, `addressCheck`, nonce, salt, ciphertext -> `decrypt_failed`; correctly sealed file with wrong `addressCheck` -> `address_mismatch`; N=2^30, 2^20, 2^10, r=64, p=16, dkLen=64, argon2id -> `kdf_not_allowed` in < 100 ms; strict parsing errors; empty password and invalid mnemonic refused at creation. |
| `test/vault-and-transfer.test.ts` | Vault round-trip; other key and header tampering -> `decrypt_failed`; malformed records and key lengths rejected. Offline SOL transfer whose fee-payer signature verifies with OpenSSL ed25519; invalid destination and non-positive amounts rejected; `parseSolToLamports` table and rejects `''`, `-1`, `1.0000000001`, `abc`, `1e9`, `0`. |
| `test/no-webcrypto.test.ts` | With `globalThis.crypto` reduced to `getRandomValues`: generate, derive, seal a vault and sign a transfer still work (Hermes has no WebCrypto Ed25519). |

### recover (`npm test`, 6 tests; builds first)

| File | Pins |
|---|---|
| `test/recover.test.ts` | Built `recover.html` is one static file with the no-network CSP and no external references or `fetch`/`XMLHttpRequest`/`WebSocket`; jsdom run opens the fixture and shows address, path, keygen hint and words only after Reveal; wrong password shows an error and no result. CLI prints address and path, words only with `--show-words`; exit 1 on wrong password, 2 on bad usage. |
| `test/build-reproducible.test.ts` | CRLF template/CSS produce a page byte-identical to `dist/recover.html` with no CR bytes. Creates `r2lite-crlf-assets-*` and `r2lite-crlf-out-*` directories in the OS temp dir and does not remove them. |

Fixture `test/fixtures/backup-v1.json`: mnemonic "legal winner thank year wave sausage worth useful legal
winner thank yellow", password `takion-fixture-password`, `addressCheck`
`BLeUXTx9thHGT7VJUtF9vHEmfMDgW1nnKZ9UVer2CoLX`. Public test material only.

### app

No unit tests. Checks are `npx tsc --noEmit`, `npx expo-doctor` (20/20 reported) and an Android export to
Hermes bytecode (719 modules, 2.7 MB, per RESULTS). Device rows are manual.

## Known limitations, deviations and follow-ups

From RESULTS.md "Deviations" and the ODD log:

1. No WebCrypto Ed25519 polyfill; signing through `@noble/curves`.
2. No `expo-clipboard`.
3. Optional native Argon2id (`react-native-quick-crypto`) not built; only scrypt is benchmarked. Hermes timing pending.
4. v1 accepts only 12-word backups and only path `m/44'/501'/0'/0'`; `accounts` may be 1..100 but tools show account 0.
5. Password is NFKC-normalised before UTF-8; proposed addition to design §5.
6. "Confirmed the 12 words" = typing 3 random positions; "saved the backup file" = user answers "Yes, I saved it"
   (expo-sharing returns no result). The Send screen re-checks the gate.
7. Seal/restore costs two biometric prompts on Android, one on iOS.
8. Word inputs reduce IME learning; a malicious third-party keyboard can still log keystrokes.
9. The JS heap holds the mnemonic while a screen uses it; zeroisation is not guaranteed in JS.
10. Follow-ups (ODD L9, Next): a corrupt active pointer makes `readActive` throw, which blocks `sealVault` and
    therefore restore on that device (`vaultStore.ts:73`, `:106`); v1 secure-store item names are orphaned;
    add a repo-root `.gitattributes` (LF for this POC); the reproducibility test leaves temp dirs.
11. Not built: Seeker MWA/Seed Vault (row 8), DeFi position recovery (row 3).
12. Device and manual rows pending: Phantom/Solflare import, biometric enrolment change, screen lock removal,
    lost device on hardware, per-operation prompt and Class 2 face rejection, real-browser offline page,
    setup time < 3 min. The local Android build stopped on disk space (RESULTS "Local Windows build preparation").
13. `pickDistinct` (`screens.tsx:144`) uses `random(1)[0] % 12`, a slightly non-uniform choice of word
    positions; it only selects which words to confirm.

## Discrepancies found while writing this reference

- `README.md:44-45` tells readers to open `recover/dist/recover.html` and run `recover/dist/recover-cli.mjs`,
  but `recover/.gitignore` ignores `dist/`; a fresh checkout must run `npm run build` (or `npm test`) first.
- The locally generated (git-ignored) `app/android/app/src/main/AndroidManifest.xml:14` references
  `@xml/secure_store_backup_rules` and `@xml/secure_store_data_extraction_rules`, but no `res/xml/` directory
  exists under `app/android/app/src/main/res/`. This is consistent with the incomplete prebuild/build recorded in
  RESULTS; rerun `npx expo prebuild` / `expo run:android` before trusting that folder.
