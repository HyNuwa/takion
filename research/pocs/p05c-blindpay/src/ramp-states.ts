/**
 * BlindPay payin/payout statuses and webhook events -> Takion internal ramp states
 * (docs/plan/PROJECT_PLAN.md §5 item 5).
 *
 * Sources (read 2026-11-29):
 * - https://blindpay.com/docs/payins.md   (status lifecycle, Argentina `transfers`, late-deposit revival)
 * - https://blindpay.com/docs/payouts.md  (status lifecycle, no auto-refund on `failed`)
 * - https://blindpay.com/docs/learn/webhooks-events.md (event catalog)
 * - https://api.blindpay.com/doc (OpenAPI: `status`, `tracking_*.step`, `updated_at`)
 *
 * BlindPay refunds return stablecoins on-chain to the sender wallet (or `refund_wallet_address`),
 * so the optional REFUND_IN_PARTNER_BALANCE / REFUND_WITHDRAWING states are not needed here.
 *
 * Event names disagree between docs pages (payouts.md says `payout.complete` fires on failed;
 * webhooks-events.md says a failed payout fires `payout.update`). We therefore map from the
 * payload `status` + `tracking_*` fields and use the event name only to pick payin vs payout.
 */

export const RAMP_STATES = [
  'QUOTED',
  'AWAITING_KYC',
  'AWAITING_PAYMENT',
  'PROCESSING',
  'ONCHAIN_CONFIRMED',
  'COMPLETED',
  'EXPIRED',
  'FAILED',
  'REQUIRES_REVIEW',
  'REFUND_PENDING',
  'REFUNDED',
] as const;

export type RampState = (typeof RAMP_STATES)[number];
export type RampKind = 'payin' | 'payout';

const TERMINAL: ReadonlySet<RampState> = new Set(['COMPLETED', 'EXPIRED', 'REFUNDED']);

const KNOWN_STEPS = new Set(['processing', 'on_hold', 'pending_review', 'pending_refund_review', 'completed']);
const TRACKING_KEYS = [
  'tracking_transaction',
  'tracking_payment',
  'tracking_liquidity',
  'tracking_complete',
  'tracking_documents',
] as const;

type Tracking = { step?: unknown; status?: unknown; transaction_hash?: unknown };
export type BlindPaySnapshot = {
  webhook_event?: unknown;
  status?: unknown;
  payment_method?: unknown;
  updated_at?: unknown;
} & { [K in (typeof TRACKING_KEYS)[number]]?: Tracking | null | undefined };

function trackings(s: BlindPaySnapshot): Tracking[] {
  const out: Tracking[] = [];
  for (const k of TRACKING_KEYS) {
    const t = s[k];
    if (t && typeof t === 'object') out.push(t);
  }
  return out;
}

/** Pure mapping of one BlindPay payin/payout snapshot. Unknown input -> REQUIRES_REVIEW. */
export function mapBlindPaySnapshot(kind: RampKind, s: BlindPaySnapshot): RampState {
  const tr = trackings(s);
  if (tr.some((t) => t.step !== undefined && t.step !== null && !KNOWN_STEPS.has(String(t.step)))) {
    return 'REQUIRES_REVIEW';
  }
  switch (s.status) {
    case 'completed':
      return 'COMPLETED';
    case 'failed':
      return 'FAILED';
    case 'refunded':
      return 'REFUNDED';
    case 'processing':
    case 'on_hold':
      break;
    default:
      return 'REQUIRES_REVIEW';
  }
  if (tr.some((t) => t.step === 'pending_refund_review')) return 'REFUND_PENDING';

  if (kind === 'payout') {
    // tracking_transaction = stablecoin pull from the sender wallet (OpenAPI status: found|failed).
    return s.tracking_transaction?.step === 'completed' ? 'ONCHAIN_CONFIRMED' : 'PROCESSING';
  }
  // Payin: tracking_complete carries the on-chain delivery hash; tracking_transaction the fiat leg
  // (docs: its `status` is null while the fiat leg is pending, then failed|completed).
  if (typeof s.tracking_complete?.transaction_hash === 'string' && s.tracking_complete.transaction_hash) {
    return 'ONCHAIN_CONFIRMED';
  }
  const fiat = s.tracking_transaction;
  if (fiat?.status === 'completed' || fiat?.step === 'completed') return 'PROCESSING';
  return 'AWAITING_PAYMENT';
}

/** Customer `kyc_status` (https://blindpay.com/docs/kb/kyc.md). `null` = KYC cleared, no ramp-state change. */
export function mapCustomerKycStatus(kycStatus: string): RampState | null {
  switch (kycStatus) {
    case 'approved':
    case 'approved_rfi':
      return null;
    case 'verifying':
    case 'pending_review':
    case 'compliance_request':
      return 'AWAITING_KYC';
    case 'rejected':
      return 'FAILED';
    default:
      return 'REQUIRES_REVIEW';
  }
}

/** Allowed edges; anything else is denied (or stale, when it points backwards). */
const EDGES: Readonly<Record<RampState, readonly RampState[]>> = {
  AWAITING_KYC: ['QUOTED', 'FAILED', 'EXPIRED', 'REQUIRES_REVIEW'],
  QUOTED: ['AWAITING_KYC', 'AWAITING_PAYMENT', 'PROCESSING', 'ONCHAIN_CONFIRMED', 'COMPLETED', 'EXPIRED', 'FAILED', 'REFUNDED', 'REFUND_PENDING', 'REQUIRES_REVIEW'],
  AWAITING_PAYMENT: ['PROCESSING', 'ONCHAIN_CONFIRMED', 'COMPLETED', 'EXPIRED', 'FAILED', 'REFUND_PENDING', 'REFUNDED', 'REQUIRES_REVIEW'],
  PROCESSING: ['ONCHAIN_CONFIRMED', 'COMPLETED', 'FAILED', 'REFUND_PENDING', 'REFUNDED', 'REQUIRES_REVIEW'],
  ONCHAIN_CONFIRMED: ['COMPLETED', 'FAILED', 'REFUND_PENDING', 'REFUNDED', 'REQUIRES_REVIEW'],
  REFUND_PENDING: ['REFUNDED', 'FAILED', 'REQUIRES_REVIEW'],
  REQUIRES_REVIEW: ['AWAITING_PAYMENT', 'PROCESSING', 'ONCHAIN_CONFIRMED', 'COMPLETED', 'FAILED', 'REFUND_PENDING', 'REFUNDED'],
  // FAILED is not terminal only because of the documented `transfers` payin revival (special-cased below).
  FAILED: [],
  COMPLETED: [],
  EXPIRED: [],
  REFUNDED: [],
};

const RANK: Readonly<Record<RampState, number>> = {
  AWAITING_KYC: 0,
  QUOTED: 1,
  AWAITING_PAYMENT: 2,
  PROCESSING: 3,
  ONCHAIN_CONFIRMED: 4,
  REFUND_PENDING: 5,
  REQUIRES_REVIEW: 5,
  FAILED: 9,
  COMPLETED: 9,
  EXPIRED: 9,
  REFUNDED: 9,
};

export interface RampRecord {
  readonly kind: RampKind;
  readonly state: RampState;
  /** svix-id values already processed (dedupe across redeliveries). */
  readonly seenEventIds: readonly string[];
  /** Epoch ms of the newest applied BlindPay `updated_at`, if any. */
  readonly lastUpdatedAtMs: number | null;
}

export function newRampRecord(kind: RampKind, state: RampState): RampRecord {
  return { kind, state, seenEventIds: [], lastUpdatedAtMs: null };
}

export type ApplyOutcome = 'applied' | 'duplicate' | 'stale' | 'denied';
export interface ApplyResult {
  readonly outcome: ApplyOutcome;
  readonly record: RampRecord;
  readonly from: RampState;
  readonly to: RampState;
}

function kindOf(s: BlindPaySnapshot): RampKind | null {
  const e = typeof s.webhook_event === 'string' ? s.webhook_event : '';
  if (e.startsWith('payin.')) return 'payin';
  if (e.startsWith('payout.')) return 'payout';
  return null;
}

function parseUpdatedAt(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Apply one verified webhook (eventId = svix-id) to a record. Pure; returns the same record
 * object for every outcome other than `applied` (only the seen-id list grows on stale/denied).
 */
export function applyBlindPayEvent(
  record: RampRecord,
  input: { eventId: string; snapshot: BlindPaySnapshot },
): ApplyResult {
  const { eventId, snapshot } = input;
  const from = record.state;
  if (record.seenEventIds.includes(eventId)) {
    return { outcome: 'duplicate', record, from, to: from };
  }
  const seen = [...record.seenEventIds, eventId];
  const evKind = kindOf(snapshot);
  if (evKind !== null && evKind !== record.kind) {
    return { outcome: 'denied', record: { ...record, seenEventIds: seen }, from, to: from };
  }
  const to = mapBlindPaySnapshot(record.kind, snapshot);
  const at = parseUpdatedAt(snapshot.updated_at);

  if (at !== null && record.lastUpdatedAtMs !== null && at < record.lastUpdatedAtMs) {
    return { outcome: 'stale', record: { ...record, seenEventIds: seen }, from, to };
  }
  if (to === from) {
    return { outcome: 'duplicate', record: { ...record, seenEventIds: seen }, from, to };
  }

  const revival =
    from === 'FAILED' &&
    to === 'PROCESSING' &&
    record.kind === 'payin' &&
    snapshot.payment_method === 'transfers' &&
    at !== null &&
    record.lastUpdatedAtMs !== null &&
    at > record.lastUpdatedAtMs;

  if (!revival && !EDGES[from].includes(to)) {
    const backwards = !TERMINAL.has(from) && from !== 'FAILED' && RANK[to] < RANK[from];
    return { outcome: backwards ? 'stale' : 'denied', record: { ...record, seenEventIds: seen }, from, to };
  }
  return {
    outcome: 'applied',
    record: {
      kind: record.kind,
      state: to,
      seenEventIds: seen,
      lastUpdatedAtMs: at ?? record.lastUpdatedAtMs,
    },
    from,
    to,
  };
}
