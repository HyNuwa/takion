// Fixtures derived from BlindPay public docs (read 2026-11-29).
// - payin.complete example payload: https://blindpay.com/docs/learn/webhooks-events.md ("Example payload")
// - payin/payout status and tracking `step` enums: https://api.blindpay.com/doc (OpenAPI 3.1,
//   GET /v1/instances/{instance_id}/payins/{id} and /payouts/{id})
// - status lifecycles: https://blindpay.com/docs/payins.md and https://blindpay.com/docs/payouts.md
// `updated_at` values are synthetic (the field exists in the OpenAPI schema; docs give no example value).

/** Verbatim from the docs example, plus `updated_at` (schema field) so ordering can be tested. */
export const payinCompleteFromDocs = {
  webhook_event: 'payin.complete',
  id: 'pi_000000000000',
  status: 'completed',
  customer_id: 're_000000000000',
  receiver_amount: 10000,
  sender_amount: 10000,
  payment_method: 'ach',
  partner_fee: 0,
  billing_fee_amount: 0,
  transaction_fee_amount: 250,
  memo_code: 'BP-AB12CD',
  pix_code: null,
  clabe: null,
  tracking_complete: { step: 'completed', completed_at: '2026-06-01T12:00:00.000Z' },
  tracking_payment: { step: 'completed', completed_at: '2026-06-01T11:58:00.000Z' },
  tracking_transaction: {
    step: 'completed',
    transaction_hash: '0x0000000000000000000000000000000000000000000000000000000000000',
    completed_at: '2026-06-01T11:59:00.000Z',
  },
  updated_at: '2026-06-01T12:00:00.000Z',
} as const;

export const payinNewTransfers = {
  webhook_event: 'payin.new',
  id: 'pi_000000000001',
  status: 'processing',
  payment_method: 'transfers',
  tracking_transaction: { step: 'processing', status: null },
  tracking_payment: { step: 'processing' },
  tracking_complete: { step: 'processing' },
  updated_at: '2026-06-01T11:00:00.000Z',
} as const;

export const payinFiatReceivedTransfers = {
  webhook_event: 'payin.update',
  id: 'pi_000000000001',
  status: 'processing',
  payment_method: 'transfers',
  tracking_transaction: { step: 'completed', status: 'completed' },
  tracking_payment: { step: 'processing' },
  tracking_complete: { step: 'processing' },
  updated_at: '2026-06-01T11:05:00.000Z',
} as const;

export const payinFailedTransfers = {
  webhook_event: 'payin.complete',
  id: 'pi_000000000001',
  status: 'failed',
  payment_method: 'transfers',
  updated_at: '2026-06-01T11:30:00.000Z',
} as const;

/** Docs (payins.md, "Argentina transfers"/settlement): a late `transfers` deposit revives a failed payin to processing. */
export const payinRevivedTransfers = {
  webhook_event: 'payin.update',
  id: 'pi_000000000001',
  status: 'processing',
  payment_method: 'transfers',
  tracking_transaction: { step: 'completed', status: 'completed' },
  updated_at: '2026-06-01T11:40:00.000Z',
} as const;

export const payoutNew = {
  webhook_event: 'payout.new',
  id: 'po_000000000000',
  status: 'processing',
  tracking_transaction: { step: 'processing', status: null },
  tracking_payment: { step: 'processing' },
  tracking_liquidity: { step: 'processing' },
  tracking_complete: { step: 'processing' },
  updated_at: '2026-06-01T10:00:00.000Z',
} as const;

export const payoutTokensPulled = {
  webhook_event: 'payout.update',
  id: 'po_000000000000',
  status: 'processing',
  tracking_transaction: { step: 'completed', status: 'found', transaction_hash: '5Sig...' },
  tracking_payment: { step: 'processing' },
  tracking_complete: { step: 'processing' },
  updated_at: '2026-06-01T10:01:00.000Z',
} as const;

export const payoutPendingRefundReview = {
  webhook_event: 'payout.update',
  id: 'po_000000000000',
  status: 'processing',
  tracking_transaction: { step: 'completed', status: 'found' },
  tracking_payment: { step: 'pending_refund_review' },
  updated_at: '2026-06-01T10:05:00.000Z',
} as const;

export const payoutRefunded = {
  webhook_event: 'payout.complete',
  id: 'po_000000000000',
  status: 'refunded',
  tracking_complete: { step: 'completed', status: 'tokens_refunded' },
  updated_at: '2026-06-01T10:10:00.000Z',
} as const;

export const payoutCompleted = {
  webhook_event: 'payout.complete',
  id: 'po_000000000000',
  status: 'completed',
  tracking_complete: { step: 'completed', status: 'paid' },
  updated_at: '2026-06-01T10:03:00.000Z',
} as const;

/** Docs (webhooks-events.md): a failed payout fires `payout.update`, not `payout.complete`. */
export const payoutFailedViaUpdate = {
  webhook_event: 'payout.update',
  id: 'po_000000000000',
  status: 'failed',
  updated_at: '2026-06-01T10:04:00.000Z',
} as const;
