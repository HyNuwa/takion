# P16 · R2 Lite POC

Takion's candidate recovery architecture (ADR-004), implemented as specified in
`docs/design/recovery-r2-lite.md` §2–§6. Devnet only. Never use it with real funds.

Results and the §9 test matrix: [`RESULTS.md`](RESULTS.md).

## Layout

| Folder | What it is | Run |
|---|---|---|
| `core/` | TypeScript glue around audited libraries: BIP-39 words, SLIP-0010 Ed25519 derivation (`m/44'/501'/{i}'/0'`), device vault, backup file v1, devnet SOL transfer, scrypt benchmark. No custom cryptography. | `npm install && npm test && npm run bench` |
| `recover/` | Independent offline recovery tool built from `core`: a single static `dist/recover.html` (CSP `default-src 'none'`) and the `r2lite-recover` Node CLI. | `npm install && npm test` (builds, then tests the built files) |
| `app/` | Minimal Expo (SDK 58) Android/iOS app: create wallet, confirm words, biometric-bound vault key, backup file export/import, restore from words, devnet send, scrypt benchmark, invalidated-key restore path. | see "How to run on Android" in `RESULTS.md` |

Install `core` first: the app links it with `"@takion/p16-core": "file:../core"` and Metro
resolves core's dependencies from `core/node_modules`.

## Key hierarchy (design §4)

```text
12 words (128-bit entropy)
 ├─ device vault: AES-256-GCM(entropy) under VaultKey (32 random bytes), AAD = canonical header
 │    └─ VaultKey only in expo-secure-store, requireAuthentication: true (one prompt per read)
 └─ backup file v1: AES-256-GCM(entropy) under scrypt(password NFKC, salt; N=2^17, r=8, p=1)
```

## Backup file v1 (design §5)

- Plaintext: the 16-byte BIP-39 entropy (12 words), so the file works with any standard wallet.
- Password: UTF-8 of the NFKC-normalised string.
- AAD: canonical JSON of every field except `ciphertext` (keys sorted, no whitespace).
- After decrypting, account 0 is derived and compared with `addressCheck`.
- Untrusted files are validated before any KDF work: size ≤ 64 KiB, exact key sets, `format`/`version`,
  path, base64 lengths (salt 16, nonce 12, ciphertext 32), base58 `addressCheck`, and KDF parameters
  from an allowlist (only scrypt N=2^17, r=8, p=1, dkLen=32), so a malicious file cannot force huge memory.
- Errors: `invalid_json`, `unsupported_format`, `unsupported_version`, `invalid_field`, `kdf_not_allowed`,
  `decrypt_failed` (wrong password or tampering; GCM cannot tell them apart), `address_mismatch`.

## Recovery without any Takion software

1. Import the 12 words in Phantom or Solflare (default path `m/44'/501'/0'/0'`).
2. Or `solana-keygen pubkey 'prompt://?key=0/0'` and type the words (empty passphrase).
3. With only the backup file: open `recover/dist/recover.html` offline in any browser, or
   `node recover/dist/recover-cli.mjs backup.json [--show-words]`.

## Security notes for reviewers

- Randomness is injected (`RandomSource`); the app passes `expo-crypto.getRandomValues`.
- Signing uses `@noble/curves` through a `@solana/kit` `TransactionPartialSigner`; core never touches
  `crypto.subtle` (`core/test/no-webcrypto.test.ts`), so no WebCrypto Ed25519 polyfill is installed.
- `expo-local-authentication` is not used. The security gate is the Keystore/Keychain key behind
  `expo-secure-store` `requireAuthentication`.
- The JavaScript heap holds the mnemonic while a screen uses it; JS cannot guarantee zeroisation.
