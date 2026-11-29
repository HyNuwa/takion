/**
 * Pollar v3 ramp order -> Takion internal ramp state (docs/plan/PROJECT_PLAN.md §5 item 5).
 *
 * Source of the Pollar side (level 1, pollar-xyz/pollar@761ed60513):
 * - order `state`: created | awaiting_payment | processing | settling_onchain | completed | failed | refunded
 *   (packages/core/src/api/schema.d.ts:15909; final states at packages/core/src/ramps/workflow.ts:524).
 * - `pendingAction.kind`: FIAT_PAYMENT | SIGNATURE | COSIGN_APPROVAL | KYC | NONE (schema.d.ts:16530-16590).
 * - `nextPollAfter: null` = "held until someone resolves it" (workflow.ts:522-525).
 * - failure `PROVIDER_ORDER_EXPIRED` = unpaid, nothing charged (docs.pollar.xyz core-concepts/ramps, level 3).
 *
 * Pollar has no refund-pending state and treats its own broadcast hash as non-final, so
 * ONCHAIN_CONFIRMED only comes from our own chain verification (applyChainConfirmation) and
 * REFUND_PENDING is never produced from a Pollar snapshot.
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

/** The fields of a Pollar order snapshot this mapper reads. Strings stay open: a newer backend may add values. */
export interface PollarOrderSnapshot {
  state: string;
  updatedAt: string;
  pendingAction: { kind: string } | null;
  failure: { code: string; resolutionAction?: string } | null;
  nextPollAfter: string | null;
  legs: unknown[];
}

export type Outcome = 'applied' | 'duplicate' | 'stale' | 'denied';

export interface RampTracker {
  state: RampState;
  /** ISO time of the last applied evidence. */
  updatedAt: string;
  outcome: Outcome;
}

const ACTIVE = new Set(['created', 'awaiting_payment', 'processing', 'settling_onchain']);
const WAITING_ACTIONS = new Set(['FIAT_PAYMENT', 'SIGNATURE', 'NONE']);

export function mapPollarOrder(order: PollarOrderSnapshot): RampState {
  const kind = order.pendingAction?.kind ?? null;
  // A co-signed Pollar wallet must never sign for a Takion user (ADR-003 custody drift).
  if (kind === 'COSIGN_APPROVAL') return 'REQUIRES_REVIEW';
  if (kind !== null && kind !== 'KYC' && !WAITING_ACTIONS.has(kind)) return 'REQUIRES_REVIEW';
  if (ACTIVE.has(order.state) && order.nextPollAfter === null) return 'REQUIRES_REVIEW';

  switch (order.state) {
    case 'created':
    case 'awaiting_payment':
      return kind === 'KYC' ? 'AWAITING_KYC' : 'AWAITING_PAYMENT';
    case 'processing':
    case 'settling_onchain':
      return 'PROCESSING';
    case 'completed':
      return 'COMPLETED';
    case 'failed':
      return order.failure?.code === 'PROVIDER_ORDER_EXPIRED' ? 'EXPIRED' : 'FAILED';
    case 'refunded':
      return 'REFUNDED';
    default:
      return 'REQUIRES_REVIEW';
  }
}

/** Deny by default: only these moves are legal. Terminal states and REQUIRES_REVIEW have none (manual resolution). */
const TRANSITIONS: Record<RampState, readonly RampState[]> = {
  QUOTED: ['AWAITING_KYC', 'AWAITING_PAYMENT', 'PROCESSING', 'COMPLETED', 'EXPIRED', 'FAILED', 'REQUIRES_REVIEW'],
  AWAITING_KYC: ['AWAITING_PAYMENT', 'PROCESSING', 'COMPLETED', 'EXPIRED', 'FAILED', 'REQUIRES_REVIEW'],
  AWAITING_PAYMENT: ['AWAITING_KYC', 'PROCESSING', 'COMPLETED', 'EXPIRED', 'FAILED', 'REQUIRES_REVIEW'],
  PROCESSING: ['ONCHAIN_CONFIRMED', 'COMPLETED', 'FAILED', 'REQUIRES_REVIEW', 'REFUND_PENDING', 'REFUNDED'],
  ONCHAIN_CONFIRMED: ['COMPLETED', 'FAILED', 'REQUIRES_REVIEW', 'REFUND_PENDING', 'REFUNDED'],
  FAILED: ['REFUND_PENDING', 'REFUNDED', 'REQUIRES_REVIEW'],
  REFUND_PENDING: ['REFUNDED', 'REQUIRES_REVIEW'],
  REQUIRES_REVIEW: [],
  COMPLETED: [],
  EXPIRED: [],
  REFUNDED: [],
};

export function canTransition(from: RampState, to: RampState): boolean {
  return TRANSITIONS[from].includes(to);
}

export function startFromQuote(quotedAt: string): RampTracker {
  return { state: 'QUOTED', updatedAt: quotedAt, outcome: 'applied' };
}

/**
 * Applies one order snapshot (from polling or after a `ramp.order.updated` webhook read).
 * Older snapshots never move state backwards; an identical repeat is a no-op.
 */
export function applyPollarSnapshot(current: RampTracker, order: PollarOrderSnapshot): RampTracker {
  const at = Date.parse(order.updatedAt);
  if (Number.isNaN(at)) return { ...current, outcome: 'denied' };
  const last = Date.parse(current.updatedAt);
  if (at < last) return { ...current, outcome: 'stale' };

  const next = mapPollarOrder(order);
  if (next === current.state) return { ...current, outcome: 'duplicate' };
  if (!canTransition(current.state, next)) return { ...current, outcome: 'denied' };
  return { state: next, updatedAt: order.updatedAt, outcome: 'applied' };
}

/** Our own RPC read verified the Solana delivery leg (mint, amount, destination, finalized). */
export function applyChainConfirmation(current: RampTracker): RampTracker {
  if (!canTransition(current.state, 'ONCHAIN_CONFIRMED')) return { ...current, outcome: 'denied' };
  return { ...current, state: 'ONCHAIN_CONFIRMED', outcome: 'applied' };
}
