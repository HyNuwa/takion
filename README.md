# Takion

Takion is a mobile-first consumer fintech for Argentina (first corridor) and later LATAM, built on Solana. It joins two pillars of equal weight: an **everyday wallet** (balance, send, receive, QR payments, local fiat in and out) and **savings with yield** (flexible savings, personal goals, gamification). Web3 stays invisible: no seed phrase in the normal path, no gas, no network or token jargon. The balance is USDC on Solana, shown in Argentine pesos (ARS). Fiat enters and leaves through licensed ramp partners; Takion never holds fiat. Sources: `docs/plan/PROJECT_PLAN.md` §1, §3; `docs/HANDOFF.md` "Goal".

> **Phase: research + proof of concept.** There is no production code. Everything under `research/pocs/` is throwaway POC code that is never imported by apps (`docs/plan/PROJECT_PLAN.md` §5, repository layout). No real funds may be used anywhere (ADR-004 decision rule; `research/pocs/p16-r2-lite/README.md`).

Companion documents:

- [`CONTEXT.md`](CONTEXT.md): domain glossary. Use its terms; do not drift to the synonyms it lists under _Avoid_.
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): target MVP architecture (Decided / Proposed / Open), trust boundaries, key flows, POC architectures.
- [`docs/specs/README.md`](docs/specs/README.md): product specs.
- [`docs/reference/README.md`](docs/reference/README.md): code reference for the POCs.

---

## 1. Current status (as of 2026-11-29)

Source of truth for status: `odd/tasks/takion-phase1-pocs.md` (tasks T1–T5 and log L1–L12), each POC's `RESULTS.md`, and the ADR index `docs/adr/README.md`.

### 1.1 Done

| Item | Evidence |
|---|---|
| Research on benchmarks (Cosmos Pay, Sprouts, Vaquita, Conta.vc), Solana infra, LATAM ramps, regulation | `docs/research/README.md`, `docs/research/cosmos-pay-deep-dive.md`, `docs/research/benchmarks-and-solana-infra.md` |
| Product decisions: Argentina first, native Expo, payments + savings as equal MVP pillars, project name Takion | `docs/plan/PROJECT_PLAN.md` §2 |
| ADRs drafted: 001 (account), 002 (signer), 003 (ramps), 004 (recovery), 007 (automation) | `docs/adr/` |
| Design notes: QR payment + round-up states; recovery R2 (Cosmos Pay-style); recovery R2 Lite | `docs/design/` |
| P05a Pollar: offline code + 58 tests, source-level findings (no ARS on Solana) | `research/pocs/p05a-pollar/RESULTS.md`; ODD T4, L4 |
| P05c BlindPay: offline code + 59 tests, docs-level findings | `research/pocs/p05c-blindpay/RESULTS.md`; ODD T3, L5 |
| P16 R2 Lite automated layers: core 69/69 tests, recover tool 6/6 tests, app type-checks, `expo-doctor` 20/20, Hermes bundle compiles; independent verification passed after one correction batch; native review of source commit `0477b6a` approved | `research/pocs/p16-r2-lite/RESULTS.md`; ODD T2, L6–L10 |

### 1.2 Pending

| Item | Who / what unblocks it | Evidence |
|---|---|---|
| P05a live probes (`probe:capabilities`, `probe:quotes`) | User runs them with real keys | `research/pocs/p05a-pollar/README.md` "Live probes" |
| P05c live probes (`probe:capabilities`, `probe:quotes`, `probe:delegation-tx`, optional `sandbox:writes`) | User runs them | `research/pocs/p05c-blindpay/RESULTS.md` "What the user must run and paste back" |
| P16 device rows (biometrics, screen lock, per-operation prompt, Hermes scrypt timing, export screen, devnet send) and manual rows (Phantom/Solflare import, offline browser, UX timing) | Physical Android phone (Moto G17, Android 15) + debug build | `research/pocs/p16-r2-lite/RESULTS.md` §9 matrix |
| P05b Manteca, P05d Ripio, P06, P07, P08, P10, P14, P03 | Not started; need sandbox access or prior POCs | `docs/plan/PROJECT_PLAN.md` §6, §7 |
| ADR-005, 006, 008, 009, 010 | Not written ("Pending") | `docs/adr/README.md` |
| Follow-ups: corrupt active vault pointer blocks restore; repo-root `.gitattributes`; recover test leaves `/tmp/r2lite-crlf-*` dirs | Not scheduled | `odd/tasks/takion-phase1-pocs.md` L9 and "Next" |

### 1.3 Blocked

| Item | Blocker | Evidence |
|---|---|---|
| T5: P02 / P09 Para | User has no Para API key ("no pude con Para de momento") | `odd/tasks/takion-phase1-pocs.md` S6, T5 |
| P16 native Android build | Less than 1 GB free on C: when Gradle would start; last measured about 1.7 GB free. SDK is installed; resume the ARM64 debug build without reinstalling | `odd/tasks/takion-phase1-pocs.md` L11, L12; `research/pocs/p16-r2-lite/RESULTS.md` "Local Windows build preparation" |
| Real user funds | ADR-004 is **Blocking** until every recovery scenario has an observed result | `docs/adr/ADR-004-recovery.md` "Decision rule" |
| Production launch | ADR-009 (AR regulatory posture) is blocking and needs counsel | `docs/adr/README.md` |

---

## 2. Read in this order (for agents arriving cold)

1. **This README** (status, map, rules).
2. [`CONTEXT.md`](CONTEXT.md): vocabulary. Learn the difference between available and saving balance, intent vs order, R1/R2/R2 Lite, A1/A2/A3.
3. [`docs/plan/PROJECT_PLAN.md`](docs/plan/PROJECT_PLAN.md): vision, decided table (§2), MVP scope (§3), bridge features (§4), architecture seams (§5, §5b), POC list (§6).
4. [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): how the pieces fit, what is decided vs open.
5. [`docs/adr/README.md`](docs/adr/README.md), then the ADR for the area you touch (ADR-004 and ADR-003 are the most active).
6. [`docs/design/`](docs/design/): `recovery-r2-lite.md` (candidate wallet), `qr-payment-and-round-up.md` (composite intent states).
7. [`odd/tasks/takion-phase1-pocs.md`](odd/tasks/takion-phase1-pocs.md): the live logbook. Read the Log to the end before acting.
8. The POC you are working on: its `README.md`, then `RESULTS.md`, then [`docs/reference/README.md`](docs/reference/README.md).
9. [`docs/specs/README.md`](docs/specs/README.md) when implementing product behaviour.
10. Only when needed: `docs/research/README.md` (index + evidence hierarchy), then the specific research section it points to.

Do **not** start from `docs/HANDOFF.md`: it says "Source of truth now: `docs/plan/PROJECT_PLAN.md`, `docs/adr/` and `docs/design/`" and parts of it are historical (for example "No git repo yet, no app code yet").

---

## 3. Repository map

### 3.1 Top level

| Path | What it is | Notes |
|---|---|---|
| `README.md` | This file | |
| `CONTEXT.md` | Domain glossary | Convention: `docs/agents/domain.md` |
| `AGENTS.md` | Agent conventions: issue tracker, triage labels, domain docs | Points to `docs/agents/*` |
| `docs/` | All project documentation | See §3.2 |
| `odd/` | Organic Driven Development feature documents (logbooks) | See §3.3 |
| `research/pocs/` | Isolated POCs, each with its own `package.json` and `RESULTS.md` | See §3.4 |
| `.agents/skills/solana-dev/` | Solana developer skill (real files: `SKILL.md` + `references/`) | Source `solana-foundation/solana-dev-skill` per `skills-lock.json` (`docs/HANDOFF.md`) |
| `.claude/skills/` | Project-level agent skills (Solana kit, Helius, Surfpool, Squads, Para, Phantom, Privy, Solana Mobile, Seeker, Jupiter, Light compressed-token, vulnhunter, ...); `solana-dev` is a symlink to `.agents/skills/solana-dev` | `docs/HANDOFF.md` decision 4. ADR-002: do not follow the Para skill's global CLI install during research |
| `.atl/` | Skill registry for agent tooling (`skill-registry.md`) | Tooling, not product |
| `.codegraph/` | Local code-intelligence index | Tooling, not tracked product content |
| `.mcp.json` | MCP server config: Solana Developer MCP (`https://mcp.solana.com/mcp`) | |
| `skills-lock.json` | Lock for installed skills | |
| `.gitignore` | Ignores `.env`, `.env.*`, keys, `node_modules/`, `.expo/`, `android/`, `ios/`, `coverage/`, `research/pocs/**/out/` | `out/` may contain partner responses with personal data |
| `.env` | Repo-root secrets file (git-ignored). **Never read, print or commit it** | See §5 |

### 3.2 `docs/`

| Path | Content | Status / authority |
|---|---|---|
| `docs/HANDOFF.md` | First-session handoff: goal, early decisions 1–8, key technical conclusions, working rules | Partly historical; defers to plan/ADRs/design |
| `docs/plan/PROJECT_PLAN.md` | Vision, decided table, long-term differentiation, MVP scope, savings experience, bridge features, architecture seams, trust features, proposed repo layout, POC list and order | **Source of truth** for scope and decisions |
| `docs/adr/README.md` | ADR index with statuses (001–011) | Index; ADR-005, 006, 008, 009, 010 have no file yet |
| `docs/adr/ADR-001-account-architecture.md` | A1 / A2 / A3 account architectures, weighted matrix, migration cost | Proposed: A1 now, A3 as evolution |
| `docs/adr/ADR-002-signing-provider.md` | Para as provisional signer; MWA / Seed Vault alternative | Accepted provisionally (conditional on P02, P09) |
| `docs/adr/ADR-003-fiat-ramp-partner.md` | Pollar / Manteca / BlindPay / Ripio comparison, split by operation, P05a and P05c findings, POC acceptance list | Proposed (decided by P05a/b/c) |
| `docs/adr/ADR-004-recovery.md` | Recovery scenarios, Para export limits, R1 vs R2 vs R2 Lite | **Blocking** for real funds; R2 Lite is the candidate |
| `docs/adr/ADR-007-automation-permissions.md` | Subscriptions program + own leash on A1; Swig for agents | Proposed (Phase 2, validated by P08) |
| `docs/adr/ADR-011-repository-strategy.md` | One repository per tool (polyrepo) with mandatory drift guards; repository map | Accepted (strategy); map Proposed |
| `docs/design/qr-payment-and-round-up.md` | `QrPaymentIntent` composite intent: payment leg and round-up leg state machines, failure cases, per-partner findings | Design proposal |
| `docs/design/recovery-cosmos-style.md` | Cosmos Pay recovery mechanisms from code, Para limits, R1 vs R2, original P16 | Research + POC design |
| `docs/design/recovery-r2-lite.md` | R2 Lite: scope, library stack, key hierarchy, backup file v1, recovery tool, social login separation, P16 extended matrix (§9) | Design + POC plan (implemented by P16) |
| `docs/research/README.md` | Research index, converged recommendations, stack options, **evidence hierarchy**, decision log, evidence gaps | Normative for the evidence hierarchy |
| `docs/research/cosmos-pay-deep-dive.md` | Cosmos Pay from source (12 repos); §K = reuse/avoid patterns | Code-verified research |
| `docs/research/benchmarks-and-solana-infra.md` | Sprouts, Vaquita, Conta.vc; Kora, wallets, stablecoins, yield venues, indexing; LATAM ramps; regulation; §7 synthesis | Research |
| `docs/research/cosmos-pay-competitive-report.es.md` | User-supplied Spanish report; 13 errata in its header | **Non-normative**, level 5 |
| `docs/research/wallets-smart-accounts-pollar.es.md` | User-supplied Spanish report on wallets, custody, Swig, LazorKit, Pollar | **Non-normative**, unverified, over-weights automation (ADR-001) |
| `docs/agents/domain.md` | How agents consume `CONTEXT.md` and ADRs | Convention |
| `docs/agents/issue-tracker.md` | GitHub Issues via `gh` CLI | Convention |
| `docs/agents/triage-labels.md` | `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix` | Convention |
| `docs/ARCHITECTURE.md` | Target architecture and flows | This onboarding set |
| `docs/specs/` | Product specs | Written separately; index `docs/specs/README.md` |
| `docs/reference/` | POC code reference | Written separately; index `docs/reference/README.md` |

### 3.3 `odd/`

| Path | Content |
|---|---|
| `odd/tasks/takion-phase1-pocs.md` | Phase 1 POC feature document: specs S1–S7, tasks T1–T5 (route, status, commit), log L1–L12, "Next" line. The running logbook; append, do not rewrite history |

### 3.4 `research/pocs/`

| POC | Folder | Decides | State | Tests |
|---|---|---|---|---|
| **P05a Pollar** | `research/pocs/p05a-pollar/` | ADR-003 ("P05a check") | Offline done; live probes pending user. Verdict: no Argentine flow on Pollar | 58 offline (vitest) |
| **P05c BlindPay** | `research/pocs/p05c-blindpay/` | ADR-003 POC acceptance items 1, 3, 4, 5 | Offline done; live probes pending user | 59 offline (vitest) |
| **P16 R2 Lite** | `research/pocs/p16-r2-lite/{core,recover,app}` | ADR-004 | Automated layers pass; device and manual rows pending; native build blocked by disk space | core 69, recover 6 |

Inside each POC:

- `p05a-pollar/`: `src/ramp-states.ts` (Pollar order → internal ramp state), `src/quote.ts` (quote → integer atomic units, forbidden wallet modes), `src/external-signer.ts` (local `@solana/kit` keypair as Pollar ramp signing handler and `WalletAdapter`, devnet), `src/env.ts`, `src/server-api.ts`, `scripts/probe-*.ts`, `test/`, `env.sample` (names only).
- `p05c-blindpay/`: `src/client.ts` (refuses writes unless allowed), `src/quotes.ts`, `src/ramp-states.ts`, `src/webhook.ts` (Svix verification), `src/inspect-payout-tx.ts` (signing-guard checks on the delegation tx), `src/sandbox-gate.ts`, `scripts/*.ts`, `test/`, `env.sample`.
- `p16-r2-lite/core/`: BIP-39, SLIP-0010 derivation, device vault, backup file v1, canonical JSON, devnet SOL transfer, scrypt bench (`src/index.ts` re-exports `random`, `mnemonic`, `derive`, `canonical`, `backup`, `vault`, `solana`, `bench`).
- `p16-r2-lite/recover/`: build script producing `dist/recover.html` (CSP `default-src 'none'`) and `dist/recover-cli.mjs`; fixture `test/fixtures/backup-v1.json`.
- `p16-r2-lite/app/`: Expo SDK 58 app; `src/screens.tsx` (Welcome, Create, Backup, Home, Send, Restore, RevealWords, Bench), `src/vaultStore.ts` (vault key in `expo-secure-store`), `src/backupIO.ts`, `src/random.ts`, `src/polyfills.ts`.

Details: [`docs/reference/README.md`](docs/reference/README.md).

---

## 4. Running the POCs

Common requirements: Node ≥ 24 (`engines` in P05a/P05c `package.json`; P16 RESULTS "How to run on Android"). Each POC is its own npm package; run commands from its folder. Offline tests need no credentials.

### 4.1 P05a Pollar (`research/pocs/p05a-pollar/`)

```sh
cd research/pocs/p05a-pollar
npm install
npm test             # vitest run, offline
npm run typecheck    # tsc --noEmit
```

Live probes (the **user** runs them; agents never call Pollar):

```sh
npm run probe:capabilities                          # read-only GET /v3/ramps/routes; prints "ARS on SOLANA: YES|NO"
POLLAR_ALLOW_SANDBOX_WRITES=1 npm run probe:quotes  # creates the Pollar external user record; non-testnet key also needs POLLAR_ALLOW_LIVE=1
```

Env names (values only in repo-root `.env`): `POLLAR_API_KEY` (secret `sec_` key; `pub_` is refused), `POLLAR_EXTERNAL_USER_ID`, optional `POLLAR_BASE_URL`, gates `POLLAR_ALLOW_SANDBOX_WRITES`, `POLLAR_ALLOW_LIVE`. Missing env exits with code 2 before any network call. Raw answers go to `out/` (git-ignored); paste the console output, not `out/`. Source: `research/pocs/p05a-pollar/README.md`, `package.json`.

### 4.2 P05c BlindPay (`research/pocs/p05c-blindpay/`)

```sh
cd research/pocs/p05c-blindpay
npm install
npm test             # offline, 59 tests
npx tsc --noEmit
```

Live (user runs, e.g. `! npm run probe:quotes` inside Claude Code):

```sh
npm run probe:capabilities   # read-only GETs
npm run probe:quotes         # FX for USD 10 / 100 both directions; binding quotes if ids are set
npm run probe:delegation-tx  # development only: prepares (never signs) the Solana delegation tx and decodes it
npm run inspect:tx -- out/delegation-tx-<timestamp>.json   # offline decode
npm run sandbox:writes -- <customer|wallet|bank-account|payin>   # dev instance only, needs BLINDPAY_ALLOW_SANDBOX_WRITES=1
```

Env names: `BLINDPAY_API_KEY`, `BLINDPAY_INSTANCE_ID`, optional `BLINDPAY_BANK_ACCOUNT_ID`, `BLINDPAY_BLOCKCHAIN_WALLET_ID`, `BLINDPAY_PAYER_CUIT`, `BLINDPAY_SOLANA_OWNER_ADDRESS`, `BLINDPAY_QUOTE_ID`, `BLINDPAY_SOLANA_TOKEN_MINT`, `BLINDPAY_ALLOW_SANDBOX_WRITES`, `BLINDPAY_TOS_ID`, `BLINDPAY_CUSTOMER_ID`, `BLINDPAY_TEST_CVU`. Source: `research/pocs/p05c-blindpay/README.md`, `package.json`.

### 4.3 P16 R2 Lite (`research/pocs/p16-r2-lite/`)

Install `core` first: the app links it with `"@takion/p16-core": "file:../core"`.

```bash
cd research/pocs/p16-r2-lite/core && npm install && npm test && npx tsc --noEmit && npm run bench
cd ../recover && npm install && npm test && npx tsc --noEmit   # npm test builds dist/ first
cd ../app && npm install && npx tsc --noEmit && npx expo-doctor
```

On a physical Android phone (development build, **not** Expo Go; strong Class 3 biometric enrolled):

```bash
cd research/pocs/p16-r2-lite/app
npx expo run:android            # builds and installs a debug dev build
npx expo start --dev-client     # later sessions
```

Offline recovery: `node recover/dist/recover-cli.mjs backup.json [--show-words]`, or open `recover/dist/recover.html` offline. Fixture password: `takion-fixture-password`. Optional RPC override: `EXPO_PUBLIC_DEVNET_RPC`. Devnet only. Source: `research/pocs/p16-r2-lite/README.md`, `RESULTS.md` "Commands" and "How to run on Android".

---

## 5. Secrets rules

From `odd/tasks/takion-phase1-pocs.md` S2 and L3, `.gitignore`, and each POC README:

1. API keys live **only** in the repo-root `.env`. Never in git, chat or logs.
2. `.env` and `.env.example` are read-denied for agents by a local rule. Do not read, print, `cat`, grep or copy them.
3. Scripts read env vars **by name** and never print values. POC `package.json` scripts load the root file with `node --env-file-if-exists=../../../.env`.
4. **Live partner calls are run by the user**, not by agents (`! npm run probe:...`). The user pastes the console output back; agents record it in `RESULTS.md` with its evidence level.
5. `research/pocs/**/out/` is git-ignored because raw partner responses may contain personal data. Review before pasting anywhere.
6. Write-capable probes are gated by explicit flags (`POLLAR_ALLOW_SANDBOX_WRITES`, `POLLAR_ALLOW_LIVE`, `BLINDPAY_ALLOW_SANDBOX_WRITES` + development-instance check).
7. The P16 vault and backup are devnet-only; never use them with real funds.

---

## 6. Conventions

| Topic | Rule | Source |
|---|---|---|
| Language | Talk to the user in Spanish (Rioplatense); all artifacts (code, docs, commits) in English | `docs/HANDOFF.md` "Working rules" |
| Commits | Conventional Commits (`docs(...)`, `test(...)`, `chore(...)`), as in the git history | git log |
| Workflow | ODD: feature document under `odd/tasks/<feature>.md` with Specs (S#), Tasks (T#), Log (L#); log user requests verbatim; record commits per task | `odd/tasks/takion-phase1-pocs.md` |
| Branch | Phase 1 work happens on `poc/phase-1`; push / PR are user decisions | `odd/tasks/takion-phase1-pocs.md` header |
| POC isolation | Each POC has its own `package.json`, `RESULTS.md`, offline `vitest` tests; never imported by apps | ODD header; `docs/plan/PROJECT_PLAN.md` §5 |
| Evidence hierarchy | 1 source code (file, lines, commit) > 2 executed tests > 3 official docs > 4 vendor claims > 5 external reports > 6 inference. Every claim in ADRs, designs and `RESULTS.md` carries its level | `docs/research/README.md` "Evidence hierarchy"; ODD S7 |
| Evidence labels | [C] confirmed, [CC] company claim, [I] inference, [U] unverified | `docs/design/recovery-r2-lite.md` header; `docs/research/README.md` |
| ADRs | State context, criteria, alternatives, dated evidence, what would change it; rejected options stay in the file | `docs/adr/README.md` |
| Cryptography | No custom cryptographic algorithms; use audited libraries and native modules | ODD S3 (user quote) |
| Solana code | Load the `solana-dev` skill before any Solana code; use `@solana/kit`, not a hand-rolled stack | `docs/HANDOFF.md` |
| Amounts | Integer atomic units (bigint); no floats | `docs/plan/PROJECT_PLAN.md` §5 item 6; POC `quote.ts` / `quotes.ts` |
| Copy | Plain language ("Add money", "Save", "recovery words", "backup file"); never "private key", "seed", "deposit to vault", "PDA", unexplained "APY" | `docs/plan/PROJECT_PLAN.md` §3b, §5b item 4 |
| Issues | GitHub Issues via `gh`; triage labels in `docs/agents/triage-labels.md` | `AGENTS.md` |

---

## 7. Key links

- Plan: [`docs/plan/PROJECT_PLAN.md`](docs/plan/PROJECT_PLAN.md)
- ADRs: [`docs/adr/README.md`](docs/adr/README.md) · [001](docs/adr/ADR-001-account-architecture.md) · [002](docs/adr/ADR-002-signing-provider.md) · [003](docs/adr/ADR-003-fiat-ramp-partner.md) · [004](docs/adr/ADR-004-recovery.md) · [007](docs/adr/ADR-007-automation-permissions.md) · [011](docs/adr/ADR-011-repository-strategy.md)
- Design: [QR + round-up](docs/design/qr-payment-and-round-up.md) · [Recovery R2](docs/design/recovery-cosmos-style.md) · [Recovery R2 Lite](docs/design/recovery-r2-lite.md)
- Research: [index](docs/research/README.md) · [Cosmos Pay deep dive](docs/research/cosmos-pay-deep-dive.md) · [Benchmarks and Solana infra](docs/research/benchmarks-and-solana-infra.md)
- Logbook: [`odd/tasks/takion-phase1-pocs.md`](odd/tasks/takion-phase1-pocs.md)
- POC results: [P05a](research/pocs/p05a-pollar/RESULTS.md) · [P05c](research/pocs/p05c-blindpay/RESULTS.md) · [P16](research/pocs/p16-r2-lite/RESULTS.md)
- Agent conventions: [`AGENTS.md`](AGENTS.md) · [`docs/agents/`](docs/agents/)
- Specs: [`docs/specs/README.md`](docs/specs/README.md) · Code reference: [`docs/reference/README.md`](docs/reference/README.md)

## 8. Known documentation inconsistencies

Read these before trusting an older document literally:

1. `docs/HANDOFF.md` "Current state of the folder" says "No git repo yet, no app code yet"; the repo exists and POC code is committed on `poc/phase-1`.
2. ADR-001 and ADR-002 are still framed around Para as the signer, while `docs/plan/PROJECT_PLAN.md` §2 and ADR-004 make **R2 Lite the candidate** with Para (R1) as fallback. ADR-002 also says "iOS users always use Para".
3. `.gitignore` comment says "Copy research/pocs/env.sample to the repo-root .env", but env samples exist per POC (`research/pocs/p05a-pollar/env.sample`, `research/pocs/p05c-blindpay/env.sample`).
4. ADR-001 mentions a POC "P13" that is not defined in `docs/plan/PROJECT_PLAN.md` §6 (only the non-normative `docs/research/wallets-smart-accounts-pollar.es.md` uses P11–P15).
