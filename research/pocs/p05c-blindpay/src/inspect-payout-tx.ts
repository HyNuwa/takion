/**
 * Decode the BlindPay Solana delegation transaction (POST /v1/instances/{id}/prepare-delegate-solana)
 * and check it before the user signs. Feeds the signing guard (docs/plan/PROJECT_PLAN.md §5b item 2).
 *
 * Docs (https://blindpay.com/docs/payout-solana.md, read 2026-11-29): the response is
 * `{ success, transaction }` with `transaction` a base64 serialized VersionedTransaction that delegates
 * the quote's `sender_amount` of the quote's token to BlindPay; BlindPay pulls it during the payout.
 * The docs do NOT publish the delegate address, fee payer, or exact instruction list, so this module
 * decodes whatever arrives and reports it instead of assuming.
 *
 * Decoding uses @solana/kit and @solana-program/token only. No custom crypto, no signing.
 */
import {
  decompileTransactionMessage,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  type Address,
  type Instruction,
} from '@solana/kit';
import { findAssociatedTokenPda, parseTokenInstruction, TokenInstruction, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';

export const COMPUTE_BUDGET_PROGRAM = 'ComputeBudget111111111111111111111111111111' as Address;
const ALLOWED_PROGRAMS: ReadonlySet<string> = new Set([TOKEN_PROGRAM_ADDRESS, COMPUTE_BUDGET_PROGRAM]);
const APPROVALS = new Set(['Approve', 'ApproveChecked']);

export interface InspectedInstruction {
  program: Address;
  /** Token instruction name, `ComputeBudget`, or `unknown`. */
  kind: string;
  accounts: Address[];
  source?: Address;
  mint?: Address;
  delegate?: Address;
  destination?: Address;
  authority?: Address;
  amount?: bigint;
  decimals?: number;
  dataHex?: string;
}

export interface Inspection {
  version: 'legacy' | number;
  feePayer: Address;
  requiredSigners: Address[];
  /** Signer slots that already carry a non-zero signature (e.g. a partner pre-signing as fee payer). */
  presignedBy: Address[];
  programs: Address[];
  instructions: InspectedInstruction[];
}

const hex = (b: ArrayLike<number>) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

function describeToken(ix: Parameters<typeof parseTokenInstruction>[0]): InspectedInstruction {
  const base: InspectedInstruction = {
    program: ix.programAddress as Address,
    kind: 'unknown',
    accounts: (ix.accounts ?? []).map((a) => a.address),
  };
  let parsed: ReturnType<typeof parseTokenInstruction>;
  try {
    parsed = parseTokenInstruction(ix);
  } catch {
    return { ...base, dataHex: hex(ix.data) };
  }
  const kind = TokenInstruction[parsed.instructionType] ?? 'unknown';
  const acc = (parsed as { accounts?: Record<string, { address: Address } | undefined> }).accounts ?? {};
  const data = (parsed as { data?: Record<string, unknown> }).data ?? {};
  const out: InspectedInstruction = { ...base, kind };
  const pick = (k: string) => acc[k]?.address;
  const source = pick('source') ?? pick('owned') ?? pick('account');
  if (source) out.source = source;
  const mint = pick('mint');
  if (mint) out.mint = mint;
  const delegate = pick('delegate');
  if (delegate) out.delegate = delegate;
  const destination = pick('destination');
  if (destination) out.destination = destination;
  const authority = pick('owner') ?? pick('authority');
  if (authority) out.authority = authority;
  if (typeof data.amount === 'bigint') out.amount = data.amount;
  if (typeof data.decimals === 'number') out.decimals = data.decimals;
  return out;
}

export function inspectTransaction(base64Tx: string): Inspection {
  const bytes = getBase64Encoder().encode(base64Tx);
  const tx = getTransactionDecoder().decode(bytes);
  const compiled = getCompiledTransactionMessageDecoder().decode(tx.messageBytes);
  const lookups = (compiled as { addressTableLookups?: unknown[] }).addressTableLookups ?? [];
  if (lookups.length > 0) {
    // Accounts behind lookup tables cannot be resolved offline; the guard must fetch them first.
    throw new Error('transaction uses address lookup tables; resolve them before inspection');
  }
  const message = decompileTransactionMessage(compiled);
  const signerCount = compiled.header.numSignerAccounts;
  const requiredSigners = compiled.staticAccounts.slice(0, signerCount);
  const presignedBy = Object.entries(tx.signatures)
    .filter(([, sig]) => sig !== null && Array.from(sig).some((b) => b !== 0))
    .map(([a]) => a as Address);

  const rawIxs = message.instructions as readonly Instruction[];
  const instructions: InspectedInstruction[] = rawIxs.map((ix) => {
    if (ix.programAddress === TOKEN_PROGRAM_ADDRESS && ix.data) {
      return describeToken(ix as Parameters<typeof parseTokenInstruction>[0]);
    }
    return {
      program: ix.programAddress,
      kind: ix.programAddress === COMPUTE_BUDGET_PROGRAM ? 'ComputeBudget' : 'unknown',
      accounts: (ix.accounts ?? []).map((a) => a.address),
      dataHex: hex(ix.data ?? new Uint8Array()),
    };
  });

  return {
    version: compiled.version,
    feePayer: message.feePayer.address,
    requiredSigners,
    presignedBy,
    programs: [...new Set(instructions.map((i) => i.program))],
    instructions,
  };
}

export interface DelegationExpectation {
  /** The user's wallet (prepare-delegate `owner_address`). */
  owner: Address;
  /** SPL mint of the quote token (USDC mainnet / USDB devnet). */
  mint: Address;
  /** Quote `sender_amount` in atomic units; the approval must not exceed it. */
  maxAmountAtomic: bigint;
  /** BlindPay delegate, once confirmed in writing. Unpinned -> reported, not enforced. */
  expectedDelegate?: Address;
}

export interface DelegationCheck {
  violations: string[];
  delegate: Address | null;
  amount: bigint | null;
  feePayerIsOwner: boolean;
  inspection: Inspection;
}

export async function checkDelegationTx(base64Tx: string, exp: DelegationExpectation): Promise<DelegationCheck> {
  const inspection = inspectTransaction(base64Tx);
  const violations: string[] = [];
  for (const p of inspection.programs) if (!ALLOWED_PROGRAMS.has(p)) violations.push(`unexpected_program:${p}`);

  const approvals = inspection.instructions.filter((i) => APPROVALS.has(i.kind));
  for (const i of inspection.instructions) {
    if (i.program === TOKEN_PROGRAM_ADDRESS && !APPROVALS.has(i.kind)) violations.push(`forbidden_instruction:${i.kind}`);
  }
  if (approvals.length !== 1) violations.push('expected_exactly_one_approval');

  const [ata] = await findAssociatedTokenPda({ owner: exp.owner, mint: exp.mint, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  const a = approvals.length === 1 ? approvals[0] : undefined;
  if (a) {
    if (a.authority !== exp.owner) violations.push('unexpected_authority');
    if (a.source !== ata) violations.push('unexpected_source_account');
    if (a.mint !== undefined && a.mint !== exp.mint) violations.push('unexpected_mint');
    if (a.amount === undefined || a.amount > exp.maxAmountAtomic) violations.push('amount_exceeds_quote');
    if (exp.expectedDelegate !== undefined && a.delegate !== exp.expectedDelegate) violations.push('unexpected_delegate');
  }
  for (const s of inspection.requiredSigners) {
    if (s !== exp.owner && !inspection.presignedBy.includes(s)) violations.push(`unexpected_required_signer:${s}`);
  }
  return {
    violations,
    delegate: a?.delegate ?? null,
    amount: a?.amount ?? null,
    feePayerIsOwner: inspection.feePayer === exp.owner,
    inspection,
  };
}
