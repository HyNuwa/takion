# P05a — Pollar

What Pollar can do for Takion with **our own Solana signer** (ADR-003, "P05a check"). Findings are in [RESULTS.md](RESULTS.md).

## Layout

| Path | What |
|---|---|
| `src/ramp-states.ts` | Pollar v3 order snapshot → Takion internal ramp state (deny-by-default, duplicate/out-of-order safe) |
| `src/quote.ts` | Quote answer → integer atomic units, fees, validity, wallet-mode custody flags |
| `src/external-signer.ts` | Local `@solana/kit` keypair as Pollar ramp signing handler (`SOLANA`/`solana-v0-json`) and as a Solana `WalletAdapter` (devnet only) |
| `src/env.ts`, `src/server-api.ts` | Env loading by name (never prints values) and a minimal Server API v3 `fetch` client |
| `scripts/probe-capabilities.ts` | **Read-only**: `GET /v3/ramps/routes` both directions |
| `scripts/probe-quotes.ts` | **Quote-only, creates the Pollar external user record** (Pollar docs: "a quote creates the user"). Gated |
| `test/` | Offline vitest tests; fixtures follow the SDK OpenAPI types (source cited in each file) |

Pinned: `@pollar/core` 0.12.0 (npm `latest`), `@solana/kit` 8.6.0, `vitest` 5.1.2, `typescript` 5.9.3. Node ≥ 24.

## Offline checks

```sh
cd research/pocs/p05a-pollar
npm install
npm test
npx tsc --noEmit
```

## Live probes (you run them; Claude never calls Pollar)

1. Put these names in the repo-root `.env` (see `env.sample`; values never go to git, chat or logs):
   - `POLLAR_API_KEY`: the **secret** Server API key (`sec_testnet_...` / `sec_mainnet_...`). A publishable `pub_...` key is refused locally (Pollar answers 403 `API_KEY_TYPE_NOT_ALLOWED`).
   - `POLLAR_EXTERNAL_USER_ID`: any id for the probe user, e.g. `takion-p05a-probe` (1–128 of `A-Za-z0-9_.:@-`).
   - Optional `POLLAR_BASE_URL` (default `https://server.api.pollar.xyz/v3`).
2. `npm run probe:capabilities` — lists countries, rails, assets and chains, and prints `ARS on SOLANA: YES|NO`.
3. `POLLAR_ALLOW_SANDBOX_WRITES=1 npm run probe:quotes` — quotes USD 10 and 100 (as USDC) both directions for every route settling on Solana, and always attempts ARS ↔ USDC on Solana. With a non-testnet key it also needs `POLLAR_ALLOW_LIVE=1` (no funds move, but the user record is created on the live app). Solana swaps and the CCTP bridge are mainnet-only per Pollar's changelog, so Solana routes may appear only with a mainnet key.

Raw answers land in `out/` (git-ignored). Paste the console output (not `out/`) back for `RESULTS.md`. Nothing here creates orders or wallets or moves funds; missing env exits with code 2 before any network call.
