# Takion — handoff

Last updated: 2026-11-28. Read this first, then `docs/research/README.md`.

## Goal

Build a consumer **payments account for people** in LATAM (Conta.vc-like) on **Solana**, with "invisible Web3": no seed phrases, no gas, no network/token jargon; balance in USDC shown in local currency, funded and withdrawn through a local fiat rail via a licensed partner. Main inspiration: Cosmos Pay (cosmospay.lat). Savings features (round-ups, commitment goals) are deferred to a later phase.

## Current state of the folder

- No git repo yet, no app code yet.
- Solana skill installed (same layout as the user's other projects):
  - `.agents/skills/solana-dev/` — real files (`SKILL.md` + `references/`)
  - `.claude/skills/solana-dev` — native Windows symlink → `../../.agents/skills/solana-dev`
  - `skills-lock.json` — source `solana-foundation/solana-dev-skill`
- Research (English, every claim cited and labelled Confirmed / Company claim / Inference / Unverified):
  - `docs/research/README.md` — index, converged recommendations, stack options with cost, **decision log**, evidence gaps
  - `docs/research/cosmos-pay-deep-dive.md` — Cosmos Pay from its source code (12 repos); §K = 19 reuse/avoid patterns
  - `docs/research/benchmarks-and-solana-infra.md` — Sprouts, Vaquita, Conta.vc, Solana infra, LATAM ramps, regulation; §7 = synthesis

## Decisions taken (user's own answers)

1. Core job first: **payments account** (savings later).
2. Audience: **people** (consumer account, not merchant collection).
3. First corridor: **Argentina**.
4. Platform: **native Expo** (iOS + Android). Project-level skills installed in `.claude/skills/` (Solana kit, Helius, Surfpool, Squads, Para, Phantom, Privy, Solana Mobile, Seeker, Jupiter, Light compressed-token, vulnhunter) and Solana Developer MCP in `.mcp.json`.

5. **Vision corrected (supersedes 1)**: payments and savings are equal MVP pillars; advanced automation and agents later. Inspirations: Cosmos Pay first, Vaquita second.
6. Para is the provisional signer; account architecture stays open (A1 now, A3 as evolution). Ramp chosen by POC: Manteca → BlindPay → Pollar.

7. Pollar is the first financial integration (user decision); Manteca, BlindPay and Ripio stay as adapters for AR operations Pollar lacks on Solana (ADR-003).
8. Recovery stays open between R1 (Para) and R2 (local wallet, Cosmos Pay-inspired); POC P16 defined (`docs/design/recovery-cosmos-style.md`).

**Source of truth now: `docs/plan/PROJECT_PLAN.md`, `docs/adr/` and `docs/design/`.** The section below is historical.

## Pending decision (historical — answered: Argentina)

3. **First corridor: Argentina or Brazil?** Context already given to the user:
   - Argentina: clear value (dollarize vs inflation), CVU/QR 3.0/Transferencias 3.0 rails, Manteca is CNV PSAV No. 21, runs KYC and settles on Solana; user is local.
   - Brazil: Pix is huge (Conta's market), but no liquid BRL token on Solana (Conta uses cBRL on Base), BCB rules + IOF on USD stablecoins work against a dollar account.

Then remaining open decisions (from `docs/research/README.md` §4): custody posture (embedded vendor vs passkey smart wallet), platform (PWA vs Expo; iOS at launch), assets (USDC only vs + USDT), yield (later?), revenue model, AR regulatory posture (partner-operated vs own PSAV — needs counsel).

## Key technical conclusions to carry forward

- Solana-only, USDC as ledger unit; local stablecoins on Solana are illiquid.
- `@solana/kit` + Solana Pay reference keys (Cosmos Pay hand-rolled its Solana stack — don't).
- Sponsor fees and ATA rent (Kora v3 self-hosted with locked policy, or vendor sponsorship). Kora v3.0.0 shipped 2026-11-25 with breaking changes; its audit covers only up to commit `8c592591`.
- Passkeys with mandatory multi-method recovery (Conta has none — avoid).
- Reuse Cosmos Pay backend patterns as spec: deny-by-default payment-intent state machine, Idempotency-Key, durable webhook outbox with Stripe-style `t=,v1=` HMAC, Postgres-only infra for MVP, CI-gated OpenAPI.
- Stablecoin sandwich via licensed ramp partner (Manteca or BlindPay); never hold fiat.
- Agent-ready docs from day one (`llms.txt`, OpenAPI, MCP, SKILL.md). Decide license up front.

## Working rules for the next session

- Talk to the user in Spanish (Rioplatense); write all artifacts (code, docs, commits) in English.
- Ask one question at a time and wait.
- After decisions are settled: create the planning feature doc (ODD) under `odd/tasks/`, `git init`, then scaffold. Load the `solana-dev` skill before any Solana code.
- Source clones used for research (read-only, may be wiped): session scratchpad `cosmospay-src/` and `benchmarks-src/` under `C:\Users\Usuario\AppData\Local\Temp\claude\7bf823f506725af8\00e96020-e591-4010-aeab-56073da1c3a5\scratchpad\`. Re-clone from GitHub if needed (`CosmosPay/*`, `donlucasx/sprouts`, `vaquita-fi/*`).
