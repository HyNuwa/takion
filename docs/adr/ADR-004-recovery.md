# ADR-004 — Independent recovery

- Status: **Blocking** for real funds
- Date: 2026-11-28

## Decision rule

No real user funds until every scenario below has an observed result.

| Scenario | Required result |
|---|---|
| New phone, login account accessible | Access restored without creating a second account by mistake |
| Phone lost and email/Google lost | A backup method enrolled earlier works, or the limitation is shown to the user **before** they deposit |
| Para unavailable | A tested exit path, or the architecture is rejected for this requirement |
| Our backend off | The user can identify their account and move funds with an independent tool |
| Fee sponsor down | The user can still exit (possibly paying the fee) without extra custody |

Product rules carried from the research:

- At least two recovery methods, one of them not a passkey (Vaquita/Pollar pattern).
- Sends are blocked until a recovery method exists.
- Avoid Conta.vc's "no recovery" stance (`docs/research/benchmarks-and-solana-infra.md` §3).
- Support staff never gain spending authority through a recovery flow.

## P09 design after research (2026-11-28)

The premise "Para publishes a fully offline open-source export tool" **does not hold for Solana**:

| Tool | What it does | Fit for P09 |
|---|---|---|
| `getpara/mpc-export` (commit `adbe869`, 2025-01-31) | Offline Go CLI that rebuilds a key from the user share + the Backup Kit share | **EVM (secp256k1) only**, no Ed25519 path (`main.go:31,60,66-69`); **no license** (source-visible, not open source); written for the old Capsule Snap backup kit |
| `getpara/solana-import` (MIT, commit `f4aa32b`, 2026-05-08) | Static client-side site; signs and sends Solana transfers locally with an **already exported** key; needs only a public Solana RPC | Independent of Para **after** export |
| Para Solana export (`useExportPrivateKey` in `@getpara/react-native-wallet`) | Returns a URL to the Para portal, where the user reauthenticates and copies the key | **Depends on Para's services** |

Key facts [C]: the exported Solana key is an **MPC-Ed25519 signing scalar** (MPCS-v1 envelope or raw 32-byte FROST scalar), not an RFC 8032 seed. Pasted into Phantom or `solana-keygen` it derives a **different address**. Unclaimed pregenerated wallets and guest-mode wallets cannot be exported. Sources: repo READMEs; docs.getpara.com/v3/react-native/guides/export-private-key.md.

Consequence: independent recovery for Solana requires the user to **export ahead of time** and keep that key offline. That is equivalent to a seed-phrase backup, with the same exposure. P09 is split:

- **P09a (export, depends on Para, recorded as such)**: embedded Solana wallet on devnet in Expo → `useExportPrivateKey` → system browser → copy the key → store offline.
- **P09b (spend with no app, no backend, no Para)**: uninstall the app, stop the backend, block `*.getpara.com`; build `solana-import` at `f4aa32b` and serve `dist/` locally; check the displayed address matches; send devnet SOL and an SPL token to a third address; capture network traffic to prove no call to Para or to us.

### P09 extension: DeFi positions through `solana-import` (checked 2026-11-28)

`solana-import` (README, `src/` listing at HEAD of 2026-05-08) only does four things [C]: show SOL and SPL balances, **transfer SOL** (`SystemProgram.transfer`), **transfer SPL tokens** (`transferChecked`), sign a message. It **cannot build arbitrary transactions**, so it cannot call a lending venue's withdraw/redeem instruction.

Indirect path [I]: if the savings position is a **fungible receipt token** in the user's ATA (Jupiter Lend jlTokens, Kamino kTokens; ADR-007 venue constraint), the user can transfer that receipt token to a standard wallet (Phantom/Solflare) and redeem it there. Obligation-style positions that need the owner's signature cannot be rescued this way.

Extra caveat [C]: its mainnet default RPC (`solana-rpc.publicnode.com`) blocks `getParsedTokenAccountsByOwner`, so the SPL token list does not populate on mainnet; the user needs a custom RPC URL.

P09b adds: deposit USDC into the chosen venue on devnet (or a mainnet fork), then rescue the position through receipt-token transfer → redeem in Phantom, with our backend and Para blocked. Pass only if principal plus accrued yield is recovered.

This favours venues with transferable receipt tokens, for every recovery model.

Open [U]: whether Expo users get a Backup Kit at all (`recoverySecretStepEnabled` is a web ParaModal flag), and whether a 48-hour delay in Para recovery flows affects tests.

Product decision this forces (open): offer an optional "export a backup key" step for users who want full independence, with plain-language warnings; or accept that Para availability is part of the recovery story and say so before the first deposit. This is the main remaining gap versus Cosmos Pay's on-device key model.

## Can Para produce an encrypted emergency backup programmatically? (2026-11-28)

**No.** Documented limitation:

| Finding | Evidence |
|---|---|
| `exportPrivateKey` / `useExportPrivateKey` returns only `{url, popupWindow?}`; the key is rebuilt and shown in plaintext on Para's portal ("view and copy"), never returned to the app; no encrypted-file option | `@getpara/core-sdk@3.30.0` `dist/types/types/coreApi.d.ts:209-221`, `dist/esm/ParaCore.js:3941-3975`; docs v3 export guides [C] |
| On React Native, `getPrivateKey` and `getED25519PrivateKey` throw `'Method not implemented.'` | `@getpara/react-native-wallet@3.30.0` `dist/react-native/ReactNativeUtils.js:132-137` [C, spot-checked] |
| `getUserShare()` is public and returns the user MPC share, but a share cannot sign alone and Para has no offline combiner for Ed25519 | `core-sdk WalletService.js:519-536`; key-management docs [C] |
| By default the **user share also lives in Para's secure enclave** and the Para share in its HSMs | docs v3 concepts/key-management [C] |
| Recovery secret, 48-hour recovery delay and Backup Kit are portal or server flows; RN `keygen` ignores the backup-kit email props | docs v3 security; `ReactNativeUtils.js:110,252` [C/CC] |
| Unclaimed pregenerated and guest wallets cannot be exported | `ParaCore.js:3950-3956` [C] |
| If Para is offline, docs say users "can wait for service restoration"; Para does not address ceasing operations | docs v3 compliance [CC] |

Verdict: (a) programmatic client export on Expo: **no**; (b) without our backend touching key material: **yes, only via the portal**; (c) independent of Para after export: **yes** (`solana-import`); (d) independent of Para if it vanishes before the user exported: **no, funds unrecoverable**.

Para's "non-custodial" claim rests on hardware isolation inside Para and on SOC 2 / audit statements with no published report [CC].

## Open decision: R1 (Para) vs R2 (local wallet, Cosmos Pay-inspired)

Kept open by the user (2026-11-28): "no quiero cerrar la decisión entre exportar una llave sensible o depender permanentemente de Para." Full comparison, scenario matrix (routine re-login, lost device, our backend gone, Para gone) and the R2 design without SEP-30 are in `docs/design/recovery-cosmos-style.md`. New POC **P16** (Cosmos Pay-style recovery on Expo, Android/Seeker first) is defined there.

Third alternative added 2026-11-28: **R2 Lite** (local BIP-39 wallet, biometric-bound vault key, user-held encrypted backup file, open-source recovery tool, social login separated from funds; no escrow servers, no social recovery, no QR transfer). Design, library stack and the extended P16 comparing R1 / R2 / R2 Lite are in `docs/design/recovery-r2-lite.md`. Para stays the fast alternative during the tests.

User decision 2026-11-28: **R2 Lite is the candidate architecture; 12 words and the encrypted backup file ship in the MVP.** R1 (Para) remains the fallback if P16 fails. Final status changes to Accepted only after P16 passes.

Decide after P02, P09 and P16.

## Inputs

P02 (Para recovery), P09 (independent exit). For A3 (ADR-001), the savings smart account needs its own backup authority, enrolled at creation.
