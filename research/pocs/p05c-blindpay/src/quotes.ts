/**
 * BlindPay quote parsing into integer atomic units. No floats touch money.
 *
 * Source (read 2026-11-29): OpenAPI https://api.blindpay.com/doc and
 * https://blindpay.com/docs/payout-quotes.md, https://blindpay.com/docs/payin-quotes.md,
 * https://blindpay.com/docs/kb/cut-off-times.md (quote expiry windows).
 * - Amounts on quotes are integer cents ("1000 represents 10.00").
 * - Quotations are "1 USD = 4.95 BRL" written as 495, i.e. fiat minor units per 1 USD. They may carry
 *   fractions, so they are kept at 6 extra fractional digits ("micro").
 * - `expires_at` is epoch ms (5 minutes after creation; can be shorter on some rails).
 * - Payout quote: sender = stablecoin, receiver = fiat. Payin quote: sender = fiat, receiver = stablecoin.
 *
 * USDC/USDT on Solana have 6 decimals, so 1 cent = 10_000 atomic units.
 */

const CENT_TO_ATOMIC = 10_000n;
const MICRO = 6;

type Raw = Record<string, unknown>;

/** JSON.parse that returns every number as its exact source text (ES2025 JSON.parse source text access). */
export function parseJsonExact(text: string): unknown {
  const reviver = function (_key: string, value: unknown, context?: { source?: string }) {
    if (typeof value === 'number') {
      if (context?.source === undefined) throw new Error('JSON source text access unavailable in this runtime');
      return context.source;
    }
    return value;
  };
  return JSON.parse(text, reviver as (this: unknown, key: string, value: unknown) => unknown);
}

const INT_RE = /^-?\d+$/;
const DEC_RE = /^(-?)(\d+)(?:\.(\d+))?$/;

function field(o: Raw, name: string): unknown {
  if (!(name in o) || o[name] === undefined) throw new Error(`quote field ${name} is missing`);
  return o[name];
}

function toInt(o: Raw, name: string, opts: { nullable?: boolean } = {}): bigint | null {
  const v = field(o, name);
  if (v === null) {
    if (opts.nullable) return null;
    throw new Error(`quote field ${name} is null`);
  }
  const s = typeof v === 'string' ? v : String(v);
  if (!INT_RE.test(s)) throw new Error(`quote field ${name} must be an integer amount, got ${s}`);
  return BigInt(s);
}

function optInt(o: Raw, name: string): bigint {
  if (!(name in o) || o[name] === null || o[name] === undefined) return 0n;
  return toInt(o, name) ?? 0n;
}

function toMicro(o: Raw, name: string): bigint {
  const v = field(o, name);
  const s = typeof v === 'string' ? v : String(v);
  const m = DEC_RE.exec(s);
  if (!m) throw new Error(`quote field ${name} must be a plain decimal, got ${s}`);
  const [, sign, whole = '0', frac = ''] = m;
  if (frac.length > MICRO) throw new Error(`quote field ${name} has more than ${MICRO} decimals`);
  const n = BigInt(whole + frac.padEnd(MICRO, '0'));
  return sign === '-' ? -n : n;
}

function spreadBps(commercial: bigint, blindpay: bigint): bigint {
  if (commercial === 0n) throw new Error('commercial_quotation is zero');
  const diff = commercial > blindpay ? commercial - blindpay : blindpay - commercial;
  return (diff * 10_000n) / commercial;
}

function asObject(text: string): Raw {
  const v = parseJsonExact(text);
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('quote body is not a JSON object');
  return v as Raw;
}

interface CommonQuote {
  id: string;
  expiresAtMs: number;
  commercialQuotationMicro: bigint;
  blindpayQuotationMicro: bigint;
  /** |commercial - blindpay| / commercial, basis points, truncated. */
  spreadBps: bigint;
  flatFeeUsdcAtomic: bigint;
  partnerFeeUsdcAtomic: bigint;
  billingFeeUsdcAtomic: bigint;
}

function common(o: Raw): CommonQuote {
  const id = field(o, 'id');
  if (typeof id !== 'string') throw new Error('quote field id must be a string');
  const exp = toInt(o, 'expires_at');
  const c = toMicro(o, 'commercial_quotation');
  const b = toMicro(o, 'blindpay_quotation');
  return {
    id,
    expiresAtMs: Number(exp),
    commercialQuotationMicro: c,
    blindpayQuotationMicro: b,
    spreadBps: spreadBps(c, b),
    flatFeeUsdcAtomic: optInt(o, 'flat_fee') * CENT_TO_ATOMIC,
    partnerFeeUsdcAtomic: optInt(o, 'partner_fee_amount') * CENT_TO_ATOMIC,
    billingFeeUsdcAtomic: optInt(o, 'billing_fee_amount') * CENT_TO_ATOMIC,
  };
}

export interface PayoutQuote extends CommonQuote {
  /** Stablecoin the sender wallet must delegate / send. */
  senderUsdcAtomic: bigint;
  /** Fiat (ARS centavos for Argentina) the bank account receives. */
  receiverFiatMinor: bigint;
}

/** POST /v1/instances/{instance_id}/quotes (stablecoin -> fiat). */
export function parsePayoutQuote(text: string): PayoutQuote {
  const o = asObject(text);
  const base = common(o);
  return {
    id: base.id,
    expiresAtMs: base.expiresAtMs,
    senderUsdcAtomic: (toInt(o, 'sender_amount') as bigint) * CENT_TO_ATOMIC,
    receiverFiatMinor: toInt(o, 'receiver_amount') as bigint,
    flatFeeUsdcAtomic: base.flatFeeUsdcAtomic,
    partnerFeeUsdcAtomic: base.partnerFeeUsdcAtomic,
    billingFeeUsdcAtomic: base.billingFeeUsdcAtomic,
    commercialQuotationMicro: base.commercialQuotationMicro,
    blindpayQuotationMicro: base.blindpayQuotationMicro,
    spreadBps: base.spreadBps,
  };
}

export interface PayinQuote extends CommonQuote {
  /** Fiat the payer must transfer (ARS centavos; ARS sender amounts are whole pesos). */
  senderFiatMinor: bigint;
  /** Stablecoin delivered to the destination wallet. */
  receiverUsdcAtomic: bigint;
}

/** POST /v1/instances/{instance_id}/payin-quotes (fiat -> stablecoin). */
export function parsePayinQuote(text: string): PayinQuote {
  const o = asObject(text);
  return {
    ...common(o),
    senderFiatMinor: toInt(o, 'sender_amount') as bigint,
    receiverUsdcAtomic: (toInt(o, 'receiver_amount') as bigint) * CENT_TO_ATOMIC,
  };
}

export interface FxQuote {
  commercialQuotationMicro: bigint;
  blindpayQuotationMicro: bigint;
  /** Minor units of the `to` currency. */
  resultAmountMinor: bigint;
  instanceFlatFeeMinor: bigint | null;
  instancePercentageFeeBps: bigint;
  spreadBps: bigint;
}

/** POST /quotes/fx and /payin-quotes/fx: indicative, creates nothing, allowed for read_only keys. */
export function parseFxQuote(text: string): FxQuote {
  const o = asObject(text);
  const c = toMicro(o, 'commercial_quotation');
  const b = toMicro(o, 'blindpay_quotation');
  return {
    commercialQuotationMicro: c,
    blindpayQuotationMicro: b,
    resultAmountMinor: toInt(o, 'result_amount') as bigint,
    instanceFlatFeeMinor: 'instance_flat_fee' in o ? toInt(o, 'instance_flat_fee', { nullable: true }) : null,
    instancePercentageFeeBps: toInt(o, 'instance_percentage_fee') as bigint,
    spreadBps: spreadBps(c, b),
  };
}

export function isQuoteExpired(q: { expiresAtMs: number }, nowMs: number): boolean {
  return nowMs >= q.expiresAtMs;
}
