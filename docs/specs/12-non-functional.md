# SPEC-NFR: Non-functional requirements

| Field | Value |
|---|---|
| Spec ID prefix | `NFR` |
| Status | Only requirements stated in sources are **Decided**; i18n locale, accessibility level and observability stack are **Open** or **Proposed** as marked. |
| Phase | MVP |

This file lists cross-cutting requirements. Feature-specific security rules live in their specs (REC, SGD, FEE, PLT).

## 1. Security and custody

| ID | Requirement | Source |
|---|---|---|
| NFR-SEC-001 | Our company and backend MUST never hold unilateral, unlimited authority over user funds. | ADR-001 non-negotiable 1 |
| NFR-SEC-002 | Recovery MUST be tested before real money; no real funds until every ADR-004 scenario has an observed result. | ADR-001 non-negotiable 2; ADR-004 |
| NFR-SEC-003 | No custom cryptography; audited libraries and native modules only. | `odd/tasks/takion-phase1-pocs.md` S3 |
| NFR-SEC-004 | Takion MUST NOT hold fiat; the licensed partner runs KYC. | research README §2 item 8 |
| NFR-SEC-005 | Support staff MUST never gain spending authority through recovery. | ADR-004 |
| NFR-SEC-006 | Any on-chain program we deploy MUST have its upgrade authority on a multisig with timelock. | research README §2 item 5; ADR-007 item 1 |
| NFR-SEC-007 | External code versions that matter for security (Kora, Subscriptions, Swig) MUST be pinned and diffed against their audited commits before use or upgrade. | benchmarks §4.1; ADR-007 item 6 |
| NFR-SEC-008 | Every transaction MUST pass the signing guard (SPEC-SGD). | PROJECT_PLAN §5b |

## 2. Secrets

| ID | Requirement | Source |
|---|---|---|
| NFR-SCR-001 | API keys MUST live only in the repo-root `.env` (development) or the deployment secret store, never in git, chat or logs. | `odd/tasks/takion-phase1-pocs.md` S2 |
| NFR-SCR-002 | Scripts MUST read environment variables by name and never print values. | S2 |
| NFR-SCR-003 | Client-side keys stay in the app only if the vendor marks them publishable; secret keys stay in the backend. | ADR-002 "Consequences" |
| NFR-SCR-004 | Live partner calls are run by the user, not by agents; probes that create partner records are gated by explicit env flags (e.g. `POLLAR_ALLOW_SANDBOX_WRITES=1`, `BLINDPAY_ALLOW_SANDBOX_WRITES=1`). | `odd/tasks/takion-phase1-pocs.md` L3, L4; P05a/P05c READMEs |

## 3. Privacy

| ID | Requirement | Source |
|---|---|---|
| NFR-PRV-001 | Key material and recovery material MUST never leave the device except as the user-held encrypted backup file. | recovery-r2-lite §2, §7 |
| NFR-PRV-002 | The backend stores profile data and partner KYC **references**; KYC documents are held by the partner. | recovery-r2-lite §7; ADR-003 (partner runs KYC) |
| NFR-PRV-003 | **Proposed (not decided):** payer tax IDs (CUIT/CUIL) required for payin matching SHOULD be encrypted at rest and excluded from logs. Rationale: P05c requires storing the CUIT for matching; no privacy rule exists yet. | P05c RESULTS §1 |

## 4. Copy and language

| ID | Requirement | Source |
|---|---|---|
| NFR-COPY-001 | No seed phrase in the normal path, no gas, no network or token jargon. | PROJECT_PLAN §1 |
| NFR-COPY-002 | Provider-neutral copy: no partner/vendor names in UI, API errors or OpenAPI (disclose partners in legal terms). | PROJECT_PLAN §1 Cosmos Pay row; cosmos-pay-deep-dive §K #8 |
| NFR-COPY-003 | Plain naming of recovery material: "recovery words", "backup file", never "private key" or "seed" in normal flows. | PROJECT_PLAN §5b item 4 |
| NFR-COPY-004 | Plain savings language: "Add money", "Save", "Your savings grow with a variable rate"; never "deposit to vault", unexplained "APY", "PDA". | PROJECT_PLAN §3b |
| NFR-COPY-005 | Honesty: USDC is not a bank deposit in dollars; yield can change; withdrawals can pause. | PROJECT_PLAN §3b |
| NFR-COPY-006 | Generated technical artifacts (code, docs, commits) are in English; conversation with the user is in Rioplatense Spanish. | HANDOFF "Working rules" |
| NFR-COPY-007 | **Open:** the product UI locale. The first corridor is Argentina (PROJECT_PLAN §2), and ARS display is required (SPEC-BAL), but no source decides the UI language or a `es-AR` locale. **Proposed (not decided):** ship `es-AR` as default UI locale with number/currency formatting for ARS, with English strings kept in the catalog. | gap |

## 5. Reliability and observability

| ID | Requirement | Source |
|---|---|---|
| NFR-REL-001 | Reconciliation, operation tracking and recovery from failures are product goals. | PROJECT_PLAN §2b "Reliability" |
| NFR-REL-002 | No operation may silently disappear: unknown or mismatched states go to `REQUIRES_REVIEW`. | qr-payment §4; P05a/P05c ramp-state code |
| NFR-REL-003 | The fee sponsor MUST export metrics with alerts (Kora: Prometheus). | benchmarks §7.3 item 2 |
| NFR-REL-004 | **Open:** logging, tracing and alerting stack. | ADR-008 pending |

## 6. Portability and vendor independence

| ID | Requirement | Source |
|---|---|---|
| NFR-POR-001 | Providers MUST be replaceable without rebuilding the app (adapters). | PROJECT_PLAN §2b "Providers"; §5 |
| NFR-POR-002 | No irreversible dependency on our infrastructure; recovery works without us. | PROJECT_PLAN §2b "Portability", "Recovery" |
| NFR-POR-003 | Solana-only, USDC as ledger unit. | research README §2 item 1; HANDOFF |

## 7. Accessibility

| ID | Requirement | Source |
|---|---|---|
| NFR-A11Y-001 | **Open:** no accessibility level is decided. **Proposed (not decided):** WCAG 2.2 AA contrast on text tokens and 44 px minimum touch targets, as in the Cosmos Pay design system reference. | cosmos-pay-deep-dive §F.4 (reference only) |

## 8. Platform

| ID | Requirement | Source |
|---|---|---|
| NFR-PLT-001 | Native Expo app for iOS and Android. | PROJECT_PLAN §2 |
| NFR-PLT-002 | Security-relevant tests (biometrics, Keystore) MUST run on a development build on a physical device, not Expo Go or an emulator. | P16 RESULTS "How to run on Android" |
| NFR-PLT-003 | Mobile Wallet Adapter / Seed Vault is Android only. | ADR-002 |

## 9. Regulatory and legal

| ID | Requirement | Source |
|---|---|---|
| NFR-LEG-001 | Production launch is blocked until the AR regulatory posture is decided with counsel (partner-operated vs own PSAV). | `docs/adr/README.md` ADR-009; benchmarks §6 |
| NFR-LEG-002 | "Non-custodial" claims MUST match actual key and upgrade controls. | benchmarks §7.4 "Regulatory" |
| NFR-LEG-003 | License for our own code MUST be decided up front (affects the open-source recovery tool). | research README §2 item 10; ADR-010 pending |

## 10. Sources

- `docs/plan/PROJECT_PLAN.md` §1, §2, §2b, §3b, §5, §5b
- `docs/adr/ADR-001`, `ADR-002`, `ADR-004`, `ADR-007`, `docs/adr/README.md`
- `docs/design/recovery-r2-lite.md` §2, §7
- `docs/HANDOFF.md`
- `docs/research/README.md` §2; `docs/research/benchmarks-and-solana-infra.md` §4.1, §6, §7.3, §7.4; `docs/research/cosmos-pay-deep-dive.md` §F.4, §K
- `odd/tasks/takion-phase1-pocs.md` S2, S3, L3, L4
- `research/pocs/p16-r2-lite/RESULTS.md`; `research/pocs/p05c-blindpay/RESULTS.md`
