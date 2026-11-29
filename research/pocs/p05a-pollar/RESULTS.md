# P05a — Pollar: results

Date: 2026-11-29. Spec: `odd/tasks/takion-phase1-pocs.md` T4 (S2, S5, S7).
Evidence levels (`docs/research/README.md`): **L1** source with file:line and commit, **L2** executed tests, **L3** official docs, **L4** vendor claim, **L6** inference.

Sources:
- `pollar-xyz/pollar` at `761ed60513f00265a6e703a505985cabc7e674bd` (2026-11-10), the same HEAD ADR-003 recorded. Paths below are relative to that repo.
- npm `@pollar/core`: `latest` = **0.12.0** (2026-10-24), `next` = 0.12.1-rc.32. The repo README calls 0.12.1 "current"; npm has not published it as `latest`.
- docs.pollar.xyz, read 2026-11-29: `sdk-reference/server-api`, `core-concepts/ramps`, `core-concepts/credits`, `operator-guide/ramps/signing`, `pollar.xyz/llms-full.txt` (first 100k chars).
- L2 = `npm test` in this folder (58 tests, offline).

## What Takion can use Pollar for today

**Verdict: Takion can use Pollar today for routes, quotes and ramp orders on whatever corridors the app has, through the Server API, with our own signer signing every Solana leg (`EXTERNAL` mode). Argentina on Solana is not offered: Pollar's AR provider is Anclap, a hosted SEP-24 flow on Stellar. Pollar's own docs also say no ramp provider settles natively on Solana. Solana is reached only through a CCTP bridge leg, and "no bridge route is live yet". Do not plan an ARS flow on Pollar. AR on/off-ramp and QR stay on Manteca, Ripio or BlindPay. The live probes decide whether any Solana route exists for this app at all.**

## ADR-003 Pollar risks

| Risk | Status | Level | Finding and sources |
|---|---|---|---|
| No ARS ramp on Solana | answered-by-source; live confirmation pending | L1, L3 | Pollar ADR: "The initial providers are Anclap in Argentina, Abroad in Brazil, and Stereum in Bolivia" (`docs/adr/0001-ramp-api-and-lifecycle.md:12`). Anclap is SEP-24 on Stellar (`:117`). The SDK tests use an ARS **Stellar** asset (`packages/core/tests/ramp-workflow.test.ts:329`). Docs: "No ramp provider settles natively on Solana"; Solana is reached by a CCTP bridge leg, and "no bridge route is live yet" (core-concepts/ramps). `probe:capabilities` prints `ARS on SOLANA`, and `probe:quotes` records Pollar's real answer to an ARS↔USDC/SOLANA quote. |
| Features may assume a Pollar wallet | answered-by-source | L1, L2 | **Ramps and bridge:** `registerRampSigningHandler(chain, encoding, handler)` (`packages/core/src/client/client.ts:4945`). `signRampLeg` hands the handler a `SIGNATURE` action and submits whatever it returns (`:4955-4974`). For Solana the payload is `solana-v0-json` `{from, unsignedTransaction}` (`packages/react/src/components/ramp-widget/RampWidget.tsx:147-155`). The handler "must validate the payload… return the signed payload without broadcasting" (`packages/core/src/ramps/workflow.ts:22-27`). **Payments:** an external Solana wallet signs the bytes from `/tx/build`, and Pollar submits them with its sponsor signature (`client.ts:4465-4508`, `:4517-4565`). **Swaps and Earn on Solana:** same path (`client.ts:5311-5316`, `:5511-5516`). CHANGELOG: "an external wallet signs it in the connected wallet; custodial wallets cannot swap on Solana" (`CHANGELOG.md:52-61`); Earn likewise (`:299-312`). Swaps are mainnet-only (Jupiter, Titan; `:53`). **L2:** `test/external-signer.test.ts` drives the real `@pollar/core` 0.12.0 `PollarClient.signRampLeg` with a local kit keypair. The SDK passed a transaction and no key; we returned a partially signed v0 transaction, and the fee-payer slot stayed empty for Pollar. The signer needs **transaction signing**; message signing is used only for the SIWS login fallback (`wallets/types.ts:158-164`). |
| External signer is preview | partly answered; ask Pollar | L1, L3 | `packages/core/README.md:97`: "external-wallet connect via `@pollar/solana-wallet-standard-adapter`, preview". `CHANGELOG.md:2127`: "(preview)". The docs give no preview label. The ramp handler hook itself carries no preview marker. Our adapter (`src/external-signer.ts`) implements core's `WalletAdapter` interface and does not use the preview package. |
| Custody drift | answered-by-source: real, avoidable by configuration | L1, L3 | Paths that create a wallet we must not use (**forbidden for Takion**): (1) email/Google/GitHub login creates a "Pollar-managed Solana wallet" (`README.md:12-13`), unless dashboard wallet creation is "never" or "on demand" (`packages/core/README.md:448-451`). (2) A quote rejected with `set_up_wallet` leads to `POST /ramps/wallets/{chain}`, which "creates my Turnkey wallet… in the app's custody" (`packages/core/src/api/schema.d.ts:2140-2141`). The docs say rail wallets are created when a route passes through a chain the app does not show (core-concepts/ramps). This is likely on any Solana route, since its first leg settles on Stellar or Polygon (L6). (3) Quote and leg wallet modes `INTERNAL` (Pollar holds the key), `APP_CUSTODY`, `COSIGNED` and `SELF_CUSTODY` (Turnkey device; `COSIGN_APPROVAL`) (server-api docs). Our guards: `src/quote.ts` flags any non-`EXTERNAL` mode (`forbiddenWalletModes`), and `src/ramp-states.ts` maps `COSIGN_APPROVAL` to `REQUIRES_REVIEW` (L2). |
| Two sets of fees and limits | pending-live-run | L3 | "100 credits = 1 USD". A ramp leg, a KYC check, a co-signed signature and a USDC move between networks are billable events, priced in the dashboard (Settings > Credits > Prices). Credits running out returns 402 `SDK_CREDITS_INSUFFICIENT` (core-concepts/credits). Quote fields: `quoteId`, `expiresAt`, `amountIn`, `amountOut` (decimal strings), `etaSeconds`, and per-leg `providerFees[]` (`basis`, `amount`, `currency`, `usdValue`) and `fees[]` (`schema.d.ts:15718-15760`). Docs: Pollar and app fees are included in the leg amounts. Rate limits: per app and per route, 429 with `Retry-After` (server-api). |

## ADR-003 POC acceptance (items applicable to Pollar)

| # | Item | Status | Level | Notes |
|---|---|---|---|---|
| 1 | Quotes ARS↔USDC, USD 10/100, spread, fees, validity | pending-live-run (ARS expected unsupported) | L2 parser, L3 | `npm run probe:quotes` quotes every Solana route plus the explicit ARS attempt. `src/quote.ts` turns the answer into integer atomic units and rejects any amount with more precision than the unit allows (L2). |
| 2 | KYC for a test user | pending-live-run | L3 | Hosted: "the user completes verification with the KYC provider on the provider's own page", via `/v3/ramps/kyc`, and an order can raise a `KYC` action. Options include Didit, and SEGIP for Bolivia. The docs do not name the regulated entity, so ask Pollar. |
| 3 | Deposit to and withdrawal from a plain Solana address | answered-by-source (shape); pending-live-run | L1, L3 | `EXTERNAL` mode: link the address with `PUT /v3/ramps/customers/wallets/SOLANA` (a write, not in our probes). Each spending step is a `SIGNATURE` action, and `src/external-signer.ts` signs it (L2). The first leg may still require a non-Solana rail wallet (see custody drift). |
| 4 | Smart-account PDA | unsupported as signer (L6); delivery pending | L6 | A PDA cannot produce the ed25519 signature a `SIGNATURE` action asks for. An off-ramp from a PDA would need Pollar to accept a transaction signed by the PDA's authority. Ask Pollar. Delivery to a PDA address is untested. |
| 5 | Webhooks: authenticity, duplicates, out-of-order → internal states | mapping answered (L2); authenticity pending | L1, L2, L3 | Server API docs: a `ramp.order.updated` webhook per change; read `GET /v3/ramps/orders/{id}` for the truth, and fall back to `nextPollAfter`. This conflicts with the SDK schema (`webhooks = Record<string, never>`, `schema.d.ts:2256`) and llms-full, which marks webhooks "upcoming". Signature scheme unknown. Order `state` comes from `schema.d.ts:15909` (`created`, `awaiting_payment`, `processing`, `settling_onchain`, `completed`, `failed`, `refunded`). `src/ramp-states.ts` maps those to the 11 internal states. Unknown values go to `REQUIRES_REVIEW`, transitions are deny-by-default, duplicates are no-ops, and older `updatedAt` is `stale` (L2). `ONCHAIN_CONFIRMED` comes only from our own chain read, because Pollar treats a broadcast hash as non-final (`docs/adr/0001-ramp-api-and-lifecycle.md:137`). `REFUND_PENDING` has no Pollar equivalent. |
| 6–8 | QR 3.0, Manteca questions, JIT timing | n/a | — | Not Pollar. |

## Server-side use without a Pollar wallet (finding c)

The Server API v3 (`https://server.api.pollar.xyz/v3`, secret key in `x-pollar-api-key`, user named by `x-pollar-external-user-id`) "can run ramps for users it manages, without an SDK session" (L3). "The Server API never signs for an end-user wallet." A quote **creates the user record** (L3). That is why `probe:quotes` is gated behind `POLLAR_ALLOW_SANDBOX_WRITES=1`. The docs are silent on whether `GET /ramps/routes` creates it. Payments, swaps and Earn were found only on the client SDK (session with DPoP), not on the Server API (L3, ask).

## Contradictions with ADR-003 (to fold into the ADR)

1. ADR-003 relies on the README's "Solana ramps for BOB and BRL". The newer docs say no provider settles natively on Solana, PagFinance is "not offered on any route yet", and no bridge route is live. Even BOB and BRL on Solana may be unavailable today.
2. ARS does exist in Pollar, but through Anclap SEP-24 on **Stellar** (hosted). "Not listed" is right for Solana only.
3. The ADR names Para or MWA as the signer. The hook is signer-agnostic: any key that signs a v0 transaction works, including R2 Lite (L2).
4. The "quote-only" probe is not write-free, because a quote creates the Pollar user.
5. Webhooks are documented on the Server API but absent from the SDK schema, and llms-full calls them "upcoming".

## Questions to send Pollar in writing

1. Argentina on Solana: is there a roadmap for ARS (Anclap or another provider) settling USDC on Solana, with a date? Is any bridge (CCTP) route live for our app today?
2. Can an app disable `INTERNAL`, `APP_CUSTODY`, `COSIGNED` and `SELF_CUSTODY` and force `EXTERNAL` only? Can a Solana route run with **no** rail wallet on Stellar or Polygon (no `set_up_wallet`)?
3. Is external Solana signing (`registerRampSigningHandler` `SOLANA`/`solana-v0-json`, `WalletAdapter.signSolanaTransaction`) stable for production? When does the Wallet Standard adapter leave preview? Is the `solana-v0-json` payload contract versioned?
4. Pricing: the per-event price list for a ramp leg, a bridge, a KYC check and Earn/swap builds, and how it adds to the provider spread in a quote.
5. KYC: which entity is the regulated party per corridor, and which provider runs KYC for AR?
6. Webhooks: are `ramp.order.updated` webhooks live? What is the signature scheme? Is there an order version counter beyond `updatedAt`?
7. Do payments, swaps and Earn on Solana exist on the Server API for external users, or only through a client session?
8. Can a smart-account PDA be the destination of an on-ramp, or the source of an off-ramp?
