import { describe, expect, it } from 'vitest';
import {
  applyBlindPayEvent,
  mapBlindPaySnapshot,
  mapCustomerKycStatus,
  newRampRecord,
  RAMP_STATES,
} from '../src/ramp-states.js';
import {
  payinCompleteFromDocs,
  payinFailedTransfers,
  payinFiatReceivedTransfers,
  payinNewTransfers,
  payinRevivedTransfers,
  payoutCompleted,
  payoutFailedViaUpdate,
  payoutNew,
  payoutPendingRefundReview,
  payoutRefunded,
  payoutTokensPulled,
} from './fixtures/webhook-payloads.js';

describe('internal ramp state union', () => {
  it('is exactly the PROJECT_PLAN §5 item 5 union (BlindPay holds no refunds in a partner balance)', () => {
    expect([...RAMP_STATES].sort()).toEqual(
      [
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
      ].sort(),
    );
  });
});

describe('mapBlindPaySnapshot', () => {
  it('maps the documented payin.complete example to COMPLETED', () => {
    expect(mapBlindPaySnapshot('payin', payinCompleteFromDocs)).toBe('COMPLETED');
  });

  it('maps a new transfers payin waiting for the ARS deposit to AWAITING_PAYMENT', () => {
    expect(mapBlindPaySnapshot('payin', payinNewTransfers)).toBe('AWAITING_PAYMENT');
  });

  it('maps a payin whose fiat leg completed to PROCESSING', () => {
    expect(mapBlindPaySnapshot('payin', payinFiatReceivedTransfers)).toBe('PROCESSING');
  });

  it('maps a payout whose tokens were pulled on-chain to ONCHAIN_CONFIRMED', () => {
    expect(mapBlindPaySnapshot('payout', payoutTokensPulled)).toBe('ONCHAIN_CONFIRMED');
  });

  it('maps pending_refund_review on any tracking step to REFUND_PENDING', () => {
    expect(mapBlindPaySnapshot('payout', payoutPendingRefundReview)).toBe('REFUND_PENDING');
  });

  it('maps failed and refunded by status, not by event name', () => {
    expect(mapBlindPaySnapshot('payout', payoutFailedViaUpdate)).toBe('FAILED');
    expect(mapBlindPaySnapshot('payout', payoutRefunded)).toBe('REFUNDED');
  });

  it('maps a status BlindPay may add later to REQUIRES_REVIEW', () => {
    expect(mapBlindPaySnapshot('payout', { status: 'reversed' })).toBe('REQUIRES_REVIEW');
    expect(mapBlindPaySnapshot('payin', {})).toBe('REQUIRES_REVIEW');
  });

  it('maps an unknown tracking step to REQUIRES_REVIEW', () => {
    expect(
      mapBlindPaySnapshot('payout', { status: 'processing', tracking_payment: { step: 'teleporting' } }),
    ).toBe('REQUIRES_REVIEW');
  });
});

describe('mapCustomerKycStatus', () => {
  it('maps documented kyc_status values', () => {
    expect(mapCustomerKycStatus('verifying')).toBe('AWAITING_KYC');
    expect(mapCustomerKycStatus('pending_review')).toBe('AWAITING_KYC');
    expect(mapCustomerKycStatus('compliance_request')).toBe('AWAITING_KYC');
    expect(mapCustomerKycStatus('rejected')).toBe('FAILED');
    expect(mapCustomerKycStatus('approved')).toBeNull();
    expect(mapCustomerKycStatus('approved_rfi')).toBeNull();
    expect(mapCustomerKycStatus('something_new')).toBe('REQUIRES_REVIEW');
  });
});

describe('applyBlindPayEvent', () => {
  const ev = (id: string, snapshot: object) => ({ eventId: id, snapshot });

  it('walks a payout through the documented happy path', () => {
    let r = newRampRecord('payout', 'QUOTED');
    for (const [id, s] of [
      ['msg_1', payoutNew],
      ['msg_2', payoutTokensPulled],
      ['msg_3', payoutCompleted],
    ] as const) {
      const res = applyBlindPayEvent(r, ev(id, s));
      expect(res.outcome).toBe('applied');
      r = res.record;
    }
    expect(r.state).toBe('COMPLETED');
  });

  it('treats a redelivered svix-id as a no-op', () => {
    const r1 = applyBlindPayEvent(newRampRecord('payout', 'QUOTED'), ev('msg_1', payoutNew)).record;
    const again = applyBlindPayEvent(r1, ev('msg_1', payoutNew));
    expect(again.outcome).toBe('duplicate');
    expect(again.record).toBe(r1);
  });

  it('treats a different svix-id carrying the same state as a no-op', () => {
    const r1 = applyBlindPayEvent(newRampRecord('payout', 'QUOTED'), ev('msg_1', payoutNew)).record;
    const res = applyBlindPayEvent(r1, ev('msg_9', payoutNew));
    expect(res.outcome).toBe('duplicate');
    expect(res.record.state).toBe('PROCESSING');
  });

  it('never moves backwards when an older event arrives late', () => {
    let r = newRampRecord('payout', 'QUOTED');
    r = applyBlindPayEvent(r, ev('msg_1', payoutNew)).record;
    r = applyBlindPayEvent(r, ev('msg_3', payoutCompleted)).record;
    const late = applyBlindPayEvent(r, ev('msg_2', payoutTokensPulled));
    expect(late.outcome).toBe('stale');
    expect(late.record.state).toBe('COMPLETED');
  });

  it('ignores an event whose updated_at is older than the last applied one', () => {
    let r = newRampRecord('payin', 'QUOTED');
    r = applyBlindPayEvent(r, ev('m1', payinNewTransfers)).record;
    r = applyBlindPayEvent(r, ev('m2', payinFailedTransfers)).record;
    // An older processing snapshot delivered late must not "revive" the payin.
    const late = applyBlindPayEvent(r, ev('m3', payinFiatReceivedTransfers));
    expect(late.outcome).toBe('stale');
    expect(late.record.state).toBe('FAILED');
  });

  it('allows the documented transfers revival FAILED -> PROCESSING only for newer payin transfers events', () => {
    let r = newRampRecord('payin', 'QUOTED');
    r = applyBlindPayEvent(r, ev('m1', payinNewTransfers)).record;
    r = applyBlindPayEvent(r, ev('m2', payinFailedTransfers)).record;
    const revived = applyBlindPayEvent(r, ev('m4', payinRevivedTransfers));
    expect(revived.outcome).toBe('applied');
    expect(revived.record.state).toBe('PROCESSING');
  });

  it('denies FAILED -> PROCESSING for payouts', () => {
    let r = newRampRecord('payout', 'QUOTED');
    r = applyBlindPayEvent(r, ev('m1', payoutNew)).record;
    r = applyBlindPayEvent(r, ev('m2', payoutFailedViaUpdate)).record;
    const res = applyBlindPayEvent(r, ev('m3', { ...payoutNew, updated_at: '2026-06-01T11:00:00.000Z' }));
    expect(res.outcome).toBe('denied');
    expect(res.record.state).toBe('FAILED');
  });

  it('denies leaving a terminal state', () => {
    let r = newRampRecord('payout', 'QUOTED');
    r = applyBlindPayEvent(r, ev('m1', payoutNew)).record;
    r = applyBlindPayEvent(r, ev('m2', payoutRefunded)).record;
    const res = applyBlindPayEvent(r, ev('m3', { ...payoutCompleted, updated_at: '2026-06-02T00:00:00.000Z' }));
    expect(res.outcome).toBe('denied');
    expect(res.record.state).toBe('REFUNDED');
  });

  it('moves to REQUIRES_REVIEW on an unknown status and resolves on a later known one', () => {
    let r = newRampRecord('payout', 'QUOTED');
    r = applyBlindPayEvent(r, ev('m1', payoutNew)).record;
    r = applyBlindPayEvent(r, ev('m2', { status: 'mystery', updated_at: '2026-06-01T10:02:00.000Z' })).record;
    expect(r.state).toBe('REQUIRES_REVIEW');
    r = applyBlindPayEvent(r, ev('m3', payoutCompleted)).record;
    expect(r.state).toBe('COMPLETED');
  });

  it('denies a payin event applied to a payout record', () => {
    const r = newRampRecord('payout', 'QUOTED');
    const res = applyBlindPayEvent(r, ev('m1', payinNewTransfers));
    expect(res.outcome).toBe('denied');
    expect(res.record.state).toBe('QUOTED');
  });
});
