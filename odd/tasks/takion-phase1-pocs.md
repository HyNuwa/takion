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
| T2 | S3, S7 | delegated (parallel unit, disjoint surface `research/pocs/p16-r2-lite/`) | in progress | |
| T3 | S2, S4, S7 | delegated (parallel unit, `research/pocs/p05c-blindpay/`) | done offline (59 tests, tsc clean); live probes pending user | see git log |
| T4 | S2, S5, S7 | delegated (parallel unit, `research/pocs/p05a-pollar/`) | done offline (58 tests, tsc clean); live probes pending user | see git log |
| T5 | S6 | — | blocked: Para API key | |

## Log

- L1 (2026-11-29) user: "tengo a Pollar y lo de BlindPay pero no pude con Para de momento, como seguimos? si los apruebo con el nombre de proyecto Takion"
- L2 (2026-11-29) user: "nombre del proyecto, sip usa alguna de las skills de ser necesario para que este todo claro y delegar tareas a workers"
- L3 Root `.env` and `.env.example` are read-denied by a local rule; both are git-ignored and were not inspected. Live partner calls are run by the user (`! npm run probe` inside each POC), not by agents.
- L4 (2026-11-29) T4 result: Pollar has no ARS on Solana (Anclap on Stellar; no live Solana bridge route). External signer works (offline contract test). A quote creates a Pollar user record, so `probe:quotes` is gated by `POLLAR_ALLOW_SANDBOX_WRITES=1`. Env names: `POLLAR_API_KEY` (secret `sec_`), `POLLAR_EXTERNAL_USER_ID`, optional `POLLAR_BASE_URL`. Parent spot check: `npm test` 58 passed. ADR-003 updated.
- L5 (2026-11-29) T3 result: BlindPay dev instance uses `solana_devnet` + USDB; ARS payin matched by CUIT + exact amount; Solana payout = prepared delegation tx with undocumented instructions (inspector built for the signing guard). Env names: `BLINDPAY_API_KEY`, `BLINDPAY_INSTANCE_ID` (+ optional ids in `env.sample`). Parent spot check: `npm test` 59 passed; two doc claims matched the downloaded docs. ADR-003 updated.
