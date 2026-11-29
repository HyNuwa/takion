# Takion — phase 1 POCs

Objective: run the POCs that decide ADR-003 and ADR-004 before any production code. Branch: `poc/phase-1`. Delivery: `ask-on-risk`. Runners: `vitest` per POC package (`npm test`).
Each POC is isolated under `research/pocs/<id>/`, has its own `package.json`, and records results in its `RESULTS.md`.

## Specs

- **S1** Project name is **Takion** (user: "nombre del proyecto, sip"). Docs use it.
- **S2** Secrets: API keys live only in the repo-root `.env`, never in git, chat or logs. Scripts read env vars by name and never print values.
- **S3** P16 R2 Lite per `docs/design/recovery-r2-lite.md` §2–§6 and §9: BIP-39 12 words, SLIP-10 Ed25519 `m/44'/501'/0'/0'`, backup file v1 (scrypt N=2^17,r=8,p=1 + AES-256-GCM, AAD = canonical header, `addressCheck`), vault key in `expo-secure-store` with `requireAuthentication`. User: "No implementemos algoritmos criptográficos propios. Evaluemos bibliotecas existentes y módulos nativos para las operaciones sensibles."
- **S4** P05c BlindPay per ADR-003 "POC acceptance" items 1, 3, 5 (quotes USD 10/100 both directions, Solana delivery/withdrawal shape, webhook authenticity/duplicates/out-of-order → internal ramp states).
- **S5** P05a Pollar per ADR-003 "P05a check" table: AR coverage on Solana, whether operations run with our own signer, real quote. User: "Integración limitada a rutas efectivamente soportadas".
- **S6** P02/P09 Para: blocked until the user gets a Para API key (user: "no pude con Para de momento").
- **S7** Evidence hierarchy (`docs/research/README.md`): every result in `RESULTS.md` carries its level; executed tests are level 2.

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S1, S2 | inline | done | baseline |
| T2 | S3, S7 | delegated (parallel unit, `research/pocs/p16-r2-lite/`) | automated layers done and verified (B1, B2 fixed); device rows pending | d33f42c (lockfiles), 0477b6a (source; native review approved) |
| T3 | S2, S4, S7 | delegated (parallel unit, `research/pocs/p05c-blindpay/`) | done offline (59 tests, tsc clean); live probes pending user | see git log |
| T4 | S2, S5, S7 | delegated (parallel unit, `research/pocs/p05a-pollar/`) | done offline (58 tests, tsc clean); live probes pending user | see git log |
| T5 | S6 | — | blocked: Para API key | |

## Log

- L1 (2026-11-29) user: "tengo a Pollar y lo de BlindPay pero no pude con Para de momento, como seguimos? si los apruebo con el nombre de proyecto Takion"
- L2 (2026-11-29) user: "nombre del proyecto, sip usa alguna de las skills de ser necesario para que este todo claro y delegar tareas a workers"
- L3 Root `.env` and `.env.example` are read-denied by a local rule; both are git-ignored and were not inspected. Live partner calls are run by the user (`! npm run probe` inside each POC), not by agents.
- L4 (2026-11-29) T4 result: Pollar has no ARS on Solana (Anclap on Stellar; no live Solana bridge route). External signer works (offline contract test). A quote creates a Pollar user record, so `probe:quotes` is gated by `POLLAR_ALLOW_SANDBOX_WRITES=1`. Env names: `POLLAR_API_KEY` (secret `sec_`), `POLLAR_EXTERNAL_USER_ID`, optional `POLLAR_BASE_URL`. Parent spot check: `npm test` 58 passed. ADR-003 updated.
- L5 (2026-11-29) T3 result: BlindPay dev instance uses `solana_devnet` + USDB; ARS payin matched by CUIT + exact amount; Solana payout = prepared delegation tx with undocumented instructions (inspector built for the signing guard). Env names: `BLINDPAY_API_KEY`, `BLINDPAY_INSTANCE_ID` (+ optional ids in `env.sample`). Parent spot check: `npm test` 59 passed; two doc claims matched the downloaded docs. ADR-003 updated.
- L6 (2026-11-29) T2 result: core + recover.html (reproducible build, CSP hashes, no network) + Expo SDK 58 app. scrypt N=2^17 median 692 ms on Node. Deviations: no webcrypto polyfill (noble signer), no clipboard, no Argon2id, NFKC password normalisation, v1 limited to 12 words and account path 0. Address vector for "abandon x11 about" is level 2 (independent implementation), no citable wallet vector yet. Risk: item 2 (key material, vault, backup format) → independent verifier.
- L7 (2026-11-29) T2 independent verify (commit 8cc96cf): S3 partial, S7 pass, S2 pass. Core crypto, backup v1 and recover tool passed every probe (address reproduced with node:crypto only; malicious kdf params rejected before scrypt; CSP no network). Blockers: B1 restore wipes the vault before the new seal succeeds (parent confirmed `screens.tsx:325-332`); B2 "export the 12 words" screen missing. One correction batch sent to the T2 writer with advisories A1 (CRLF build hash), A2 (backup-confirmed flag, Send gate), A3 (word input IME), A5 (polyfill).
- L8 (2026-11-29) T2 correction batch: B1 seal-to-new-generation then swap (no wipe before success; unknown errors retryable; confirm before replacing a different wallet); B2 RevealWordsScreen behind vault biometrics. A1/A2/A3/A5 fixed. Parent spot check: recover 6/6, app tsc clean, no stray CR, `wipeVault` removed. Recheck limited to B1/B2 requested.
- L9 (2026-11-29) T2 recheck at a6e5479: B1 fixed (every failure point keeps the old vault active), B2 fixed. New advisories (follow-ups, not blockers): corrupt active pointer makes `sealVault` throw and blocks restore on that device (`vaultStore.ts:73,106`); v1 item names orphaned; Android seal costs two biometric prompts.
- L10 (2026-11-29) Native review of the full P16 range failed preflight (`lens_context_budget_exceeded`, lockfiles ~14k lines). User chose to split: local branch rewritten (unpushed) into `d33f42c` lockfiles/icons + `0477b6a` source; trees identical to `backup/p16-before-split`. Review of `0477b6a` (lenses risk, reliability) approved and acknowledged (lineage review-870790c84953f999). Lockfile commit not reviewed by native review.
- Next: user runs BlindPay/Pollar probes and pastes summaries; P16 device rows on a physical Android (dev build); follow-ups: corrupt-pointer restore lockout, repo-root `.gitattributes`, recover test leaves `/tmp/r2lite-crlf-*` dirs.
