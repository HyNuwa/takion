/**
 * Parses Pollar v3 quote answers into integer atomic units (PROJECT_PLAN §5 item 6).
 * Shape: pollar-xyz/pollar@761ed60513 packages/core/src/api/schema.d.ts:15664-15800.
 * Pollar sends amounts as decimal strings ("Exact amount strings keep their precision",
 * packages/core/README.md:866). We never round: an amount with more precision than the
 * unit allows is an error to investigate, not a value to truncate.
 */

/** Minor units per unit. Assets by code (USDC/USDT are 6 on Solana); fiat per ISO 4217. */
const DECIMALS: Record<string, number> = {
  USDC: 6,
  USDT: 6,
  ARS: 2,
  BRL: 2,
  BOB: 2,
  MXN: 2,
  COP: 2,
  PEN: 2,
  USD: 2,
};

/** Pollar-held (INTERNAL), app-held or Pollar/Turnkey device wallets: never used for Takion users. */
const FORBIDDEN_MODES = new Set(['INTERNAL', 'APP_CUSTODY', 'COSIGNED', 'SELF_CUSTODY']);

export interface AtomicAmount {
  unit: string;
  chain: string | null;
  decimals: number;
  atomic: bigint;
}

export interface ParsedQuote {
  quoteId: string;
  expiresAt: number;
  etaSeconds: number | null;
  amountIn: AtomicAmount;
  amountOut: AtomicAmount;
  providerFees: Array<{ legIndex: number; currency: string; atomic: bigint; beneficiary: string }>;
  legKinds: string[];
  chains: string[];
  walletModes: string[];
  forbiddenWalletModes: string[];
}

export interface RejectedRoute {
  fiat: string | null;
  country: string | null;
  rail: string | null;
  chains: string[];
  code: string;
  resolutionAction: string;
}

const DECIMAL = /^(0|[1-9]\d*)(\.\d+)?$/;

export function toAtomic(value: string, decimals: number): bigint {
  if (typeof value !== 'string' || !DECIMAL.test(value)) throw new Error(`Invalid amount ${JSON.stringify(value)}`);
  const [whole, fraction = ''] = value.split('.') as [string, string?];
  const frac = fraction ?? '';
  if (frac.length > decimals) throw new Error(`Invalid amount ${JSON.stringify(value)}: more than ${decimals} decimals`);
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, '0') || '0');
}

type Side = { kind: 'fiat'; currency: string; rail: string; country: string } | { kind: 'asset'; code: string; chain: string };

function unitOf(side: Side): { unit: string; chain: string | null } {
  return side.kind === 'fiat' ? { unit: side.currency, chain: null } : { unit: side.code, chain: side.chain };
}

function decimalsOf(unit: string): number {
  const d = DECIMALS[unit.toUpperCase()];
  if (d === undefined) throw new Error(`Unknown decimals for unit ${unit}; add it from a primary source before parsing`);
  return d;
}

function amount(value: string, side: Side): AtomicAmount {
  const { unit, chain } = unitOf(side);
  const decimals = decimalsOf(unit);
  return { unit, chain, decimals, atomic: toAtomic(value, decimals) };
}

interface RawLeg {
  index: number;
  kind: string;
  from: Side;
  to: Side;
  providerFees?: Array<{ amount: string; currency: string; beneficiary: string }>;
  wallet?: { mode: string } | null;
}

function chainsOf(legs: RawLeg[]): string[] {
  const chains: string[] = [];
  for (const leg of legs)
    for (const side of [leg.from, leg.to]) if (side.kind === 'asset' && !chains.includes(side.chain)) chains.push(side.chain);
  return chains;
}

export function parseQuotesResponse(body: unknown): { quotes: ParsedQuote[]; rejected: RejectedRoute[] } {
  const b = body as { code?: string; success?: boolean; content?: { quotes?: unknown[]; rejected?: unknown[] } };
  if (b?.code !== 'SDK_RAMPS_QUOTES' || b.success !== true || !b.content)
    throw new Error(`Expected an SDK_RAMPS_QUOTES answer, got ${String(b?.code)}`);

  const quotes = (b.content.quotes ?? []).map((raw) => {
    const q = raw as { quoteId: string; expiresAt: string; etaSeconds: number | null; amountIn: string; amountOut: string; legs: RawLeg[] };
    const first = q.legs[0];
    const last = q.legs[q.legs.length - 1];
    if (!first || !last) throw new Error(`Quote ${q.quoteId} has no legs`);
    const expiresAt = Date.parse(q.expiresAt);
    if (Number.isNaN(expiresAt)) throw new Error(`Quote ${q.quoteId} has no valid expiresAt`);
    const walletModes = [...new Set(q.legs.flatMap((l) => (l.wallet ? [l.wallet.mode] : [])))].sort();
    return {
      quoteId: q.quoteId,
      expiresAt,
      etaSeconds: q.etaSeconds,
      amountIn: amount(q.amountIn, first.from),
      amountOut: amount(q.amountOut, last.to),
      providerFees: q.legs.flatMap((l) =>
        (l.providerFees ?? []).map((f) => ({
          legIndex: l.index,
          currency: f.currency,
          atomic: toAtomic(f.amount, decimalsOf(f.currency)),
          beneficiary: f.beneficiary,
        })),
      ),
      legKinds: q.legs.map((l) => l.kind),
      chains: chainsOf(q.legs),
      walletModes,
      forbiddenWalletModes: walletModes.filter((m) => FORBIDDEN_MODES.has(m)),
    };
  });

  const rejected = (b.content.rejected ?? []).map((raw) => {
    const r = raw as { legs: RawLeg[]; failure: { code: string; resolutionAction: string } };
    const fiat = r.legs.flatMap((l) => [l.from, l.to]).find((s): s is Extract<Side, { kind: 'fiat' }> => s.kind === 'fiat');
    return {
      fiat: fiat?.currency ?? null,
      country: fiat?.country ?? null,
      rail: fiat?.rail ?? null,
      chains: chainsOf(r.legs),
      code: r.failure.code,
      resolutionAction: r.failure.resolutionAction,
    };
  });

  return { quotes, rejected };
}
