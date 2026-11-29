// Order snapshots follow the v3 `GET /ramps/orders/{id}` shape in
// pollar-xyz/pollar@761ed60513 packages/core/src/api/schema.d.ts:16404-16560
// (state enum at :15909, pendingAction kinds at :16530-16590).
import { describe, expect, it } from 'vitest';
import {
  RAMP_STATES,
  applyChainConfirmation,
  applyPollarSnapshot,
  mapPollarOrder,
  startFromQuote,
  type PollarOrderSnapshot,
} from '../src/ramp-states.ts';

function order(partial: Partial<PollarOrderSnapshot> & { updatedAt: string }): PollarOrderSnapshot {
  return { state: 'created', pendingAction: null, failure: null, nextPollAfter: '2026-11-29T10:00:05Z', legs: [], ...partial };
}

describe('mapPollarOrder', () => {
  it.each([
    ['created', null, 'AWAITING_PAYMENT'],
    ['created', 'KYC', 'AWAITING_KYC'],
    ['awaiting_payment', 'FIAT_PAYMENT', 'AWAITING_PAYMENT'],
    ['awaiting_payment', 'SIGNATURE', 'AWAITING_PAYMENT'],
    ['awaiting_payment', 'KYC', 'AWAITING_KYC'],
    ['processing', null, 'PROCESSING'],
    ['settling_onchain', null, 'PROCESSING'],
    ['completed', null, 'COMPLETED'],
    ['failed', null, 'FAILED'],
    ['refunded', null, 'REFUNDED'],
  ] as const)('maps state %s with action %s to %s', (state, kind, expected) => {
    const pendingAction = kind ? { kind } : null;
    expect(mapPollarOrder(order({ state, pendingAction, updatedAt: '2026-11-29T10:00:00Z' }))).toBe(expected);
  });

  it('maps an unknown state to REQUIRES_REVIEW', () => {
    expect(mapPollarOrder(order({ state: 'teleporting', updatedAt: '2026-11-29T10:00:00Z' }))).toBe('REQUIRES_REVIEW');
  });

  it('maps an unknown pending action to REQUIRES_REVIEW', () => {
    const pendingAction = { kind: 'SOMETHING_NEW' };
    expect(mapPollarOrder(order({ state: 'awaiting_payment', pendingAction, updatedAt: '2026-11-29T10:00:00Z' }))).toBe(
      'REQUIRES_REVIEW',
    );
  });

  it('maps COSIGN_APPROVAL (a Pollar co-signed wallet) to REQUIRES_REVIEW: forbidden custody for Takion', () => {
    const pendingAction = { kind: 'COSIGN_APPROVAL' };
    expect(mapPollarOrder(order({ state: 'awaiting_payment', pendingAction, updatedAt: '2026-11-29T10:00:00Z' }))).toBe(
      'REQUIRES_REVIEW',
    );
  });

  it('maps an unpaid provider expiry to EXPIRED', () => {
    const failure = { code: 'PROVIDER_ORDER_EXPIRED', resolutionAction: 'start_again' };
    expect(mapPollarOrder(order({ state: 'failed', failure, updatedAt: '2026-11-29T10:00:00Z' }))).toBe('EXPIRED');
  });

  it('maps an active order Pollar stopped polling (held) to REQUIRES_REVIEW', () => {
    expect(mapPollarOrder(order({ state: 'processing', nextPollAfter: null, updatedAt: '2026-11-29T10:00:00Z' }))).toBe(
      'REQUIRES_REVIEW',
    );
  });
});

describe('applyPollarSnapshot', () => {
  const quoted = startFromQuote('2026-11-29T09:59:00Z');

  it('starts at QUOTED and exposes exactly the eleven internal states', () => {
    expect(quoted.state).toBe('QUOTED');
    expect(RAMP_STATES).toEqual([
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
    ]);
  });

  it('applies a legal forward transition', () => {
    const next = applyPollarSnapshot(quoted, order({ state: 'awaiting_payment', updatedAt: '2026-11-29T10:00:00Z' }));
    expect(next).toMatchObject({ state: 'AWAITING_PAYMENT', outcome: 'applied', updatedAt: '2026-11-29T10:00:00Z' });
  });

  it('treats an exact duplicate as a no-op', () => {
    const snap = order({ state: 'processing', updatedAt: '2026-11-29T10:01:00Z' });
    const once = applyPollarSnapshot(quoted, snap);
    const twice = applyPollarSnapshot(once, snap);
    expect(twice.outcome).toBe('duplicate');
    expect(twice.state).toBe('PROCESSING');
    expect(twice.updatedAt).toBe(once.updatedAt);
  });

  it('never moves backwards on an older event', () => {
    const processing = applyPollarSnapshot(quoted, order({ state: 'processing', updatedAt: '2026-11-29T10:02:00Z' }));
    const late = applyPollarSnapshot(processing, order({ state: 'awaiting_payment', updatedAt: '2026-11-29T10:01:00Z' }));
    expect(late).toMatchObject({ state: 'PROCESSING', outcome: 'stale', updatedAt: '2026-11-29T10:02:00Z' });
  });

  it('denies a transition that is not listed, even when the event is newer', () => {
    const completed = applyPollarSnapshot(quoted, order({ state: 'completed', updatedAt: '2026-11-29T10:05:00Z' }));
    expect(completed.state).toBe('COMPLETED');
    const regress = applyPollarSnapshot(completed, order({ state: 'processing', updatedAt: '2026-11-29T10:06:00Z' }));
    expect(regress).toMatchObject({ state: 'COMPLETED', outcome: 'denied' });
  });

  it('denies a newer PROCESSING snapshot after our own ONCHAIN_CONFIRMED', () => {
    const processing = applyPollarSnapshot(quoted, order({ state: 'settling_onchain', updatedAt: '2026-11-29T10:02:00Z' }));
    const confirmed = applyChainConfirmation(processing);
    expect(confirmed).toMatchObject({ state: 'ONCHAIN_CONFIRMED', outcome: 'applied' });
    const again = applyPollarSnapshot(confirmed, order({ state: 'processing', updatedAt: '2026-11-29T10:03:00Z' }));
    expect(again).toMatchObject({ state: 'ONCHAIN_CONFIRMED', outcome: 'denied' });
    const done = applyPollarSnapshot(again, order({ state: 'completed', updatedAt: '2026-11-29T10:04:00Z' }));
    expect(done).toMatchObject({ state: 'COMPLETED', outcome: 'applied' });
  });

  it('moves to REQUIRES_REVIEW on an unknown status and then stays there', () => {
    const odd = applyPollarSnapshot(quoted, order({ state: 'teleporting', updatedAt: '2026-11-29T10:00:00Z' }));
    expect(odd).toMatchObject({ state: 'REQUIRES_REVIEW', outcome: 'applied' });
    const later = applyPollarSnapshot(odd, order({ state: 'completed', updatedAt: '2026-11-29T10:09:00Z' }));
    expect(later).toMatchObject({ state: 'REQUIRES_REVIEW', outcome: 'denied' });
  });

  it('denies a snapshot whose updatedAt is not a timestamp', () => {
    const bad = applyPollarSnapshot(quoted, order({ state: 'processing', updatedAt: 'yesterday' }));
    expect(bad).toMatchObject({ state: 'QUOTED', outcome: 'denied' });
  });
});
