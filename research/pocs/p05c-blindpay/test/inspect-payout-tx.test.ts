// BlindPay's docs (https://blindpay.com/docs/payout-solana.md, read 2026-11-29) say POST
// /prepare-delegate-solana returns a base64 serialized VersionedTransaction that "delegates the quoted
// amount to BlindPay", but publish no sample bytes ("AQAAA..."), no delegate address and no fee payer.
// These fixtures are therefore SYNTHETIC, built with @solana/kit + @solana-program/token, modelling the
// expected shape (SPL Token ApproveChecked owner -> BlindPay delegate). Replace with a real
// `out/delegation-tx-*.json` from `npm run probe:delegation-tx` once the user runs it.
import {
  appendTransactionMessageInstructions,
  blockhash,
  compileTransaction,
  createTransactionMessage,
  getAddressDecoder,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Instruction,
} from '@solana/kit';
import {
  findAssociatedTokenPda,
  getApproveCheckedInstruction,
  getApproveInstruction,
  getSetAuthorityInstruction,
  getTransferCheckedInstruction,
  AuthorityType,
  TOKEN_PROGRAM_ADDRESS,
} from '@solana-program/token';
import { describe, expect, it } from 'vitest';
import { checkDelegationTx, inspectTransaction } from '../src/inspect-payout-tx.js';

const addr = (n: number): Address => getAddressDecoder().decode(new Uint8Array(32).fill(n));
const OWNER = addr(7);
const DELEGATE = addr(9);
const ATTACKER = addr(11);
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' as Address;
const QUOTE_ATOMIC = 10_100_000n; // 10.10 USDC, the docs payout quote example

async function ownerAta(): Promise<Address> {
  const [ata] = await findAssociatedTokenPda({ owner: OWNER, mint: USDC, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  return ata;
}

function wire(instructions: Instruction[], feePayer: Address = OWNER): string {
  const msg = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(feePayer, m),
    (m) =>
      setTransactionMessageLifetimeUsingBlockhash(
        { blockhash: blockhash('11111111111111111111111111111111'), lastValidBlockHeight: 0n },
        m,
      ),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  return getBase64EncodedWireTransaction(compileTransaction(msg));
}

async function approveChecked(amount = QUOTE_ATOMIC, owner: Address = OWNER) {
  return getApproveCheckedInstruction({
    source: await ownerAta(),
    mint: USDC,
    delegate: DELEGATE,
    owner,
    amount,
    decimals: 6,
  });
}

const expectation = { owner: OWNER, mint: USDC, maxAmountAtomic: QUOTE_ATOMIC };

describe('inspectTransaction', () => {
  it('lists fee payer, signers, programs and the decoded approval', async () => {
    const tx = wire([await approveChecked()]);
    const r = inspectTransaction(tx);
    expect(r.version).toBe(0);
    expect(r.feePayer).toBe(OWNER);
    expect(r.requiredSigners).toEqual([OWNER]);
    expect(r.presignedBy).toEqual([]);
    expect(r.programs).toEqual([TOKEN_PROGRAM_ADDRESS]);
    expect(r.instructions).toHaveLength(1);
    expect(r.instructions[0]).toMatchObject({
      program: TOKEN_PROGRAM_ADDRESS,
      kind: 'ApproveChecked',
      source: await ownerAta(),
      mint: USDC,
      delegate: DELEGATE,
      authority: OWNER,
      amount: QUOTE_ATOMIC,
      decimals: 6,
    });
  });
});

describe('checkDelegationTx (signing-guard feed)', () => {
  it('passes a single ApproveChecked for the quoted amount from the owner ATA', async () => {
    const r = await checkDelegationTx(wire([await approveChecked()]), expectation);
    expect(r.violations).toEqual([]);
    expect(r.delegate).toBe(DELEGATE);
    expect(r.amount).toBe(QUOTE_ATOMIC);
  });

  it('flags a delegated amount above the quote', async () => {
    const r = await checkDelegationTx(wire([await approveChecked(QUOTE_ATOMIC + 1n)]), expectation);
    expect(r.violations).toContain('amount_exceeds_quote');
  });

  it('flags a delegate other than the pinned BlindPay delegate', async () => {
    const r = await checkDelegationTx(wire([await approveChecked()]), { ...expectation, expectedDelegate: ATTACKER });
    expect(r.violations).toContain('unexpected_delegate');
  });

  it('flags an approval signed by someone other than the owner', async () => {
    const r = await checkDelegationTx(wire([await approveChecked(QUOTE_ATOMIC, ATTACKER)]), expectation);
    expect(r.violations).toContain('unexpected_authority');
  });

  it('flags an extra transfer hidden next to the approval', async () => {
    const extra = getTransferCheckedInstruction({
      source: await ownerAta(),
      mint: USDC,
      destination: ATTACKER,
      authority: OWNER,
      amount: 1n,
      decimals: 6,
    });
    const r = await checkDelegationTx(wire([await approveChecked(), extra]), expectation);
    expect(r.violations).toContain('forbidden_instruction:TransferChecked');
  });

  it('flags an authority change', async () => {
    const extra = getSetAuthorityInstruction({
      owned: await ownerAta(),
      owner: OWNER,
      authorityType: AuthorityType.AccountOwner,
      newAuthority: ATTACKER,
    });
    const r = await checkDelegationTx(wire([await approveChecked(), extra]), expectation);
    expect(r.violations).toContain('forbidden_instruction:SetAuthority');
  });

  it('flags an unknown program', async () => {
    const foreign: Instruction = { programAddress: ATTACKER, accounts: [], data: new Uint8Array([1]) };
    const r = await checkDelegationTx(wire([await approveChecked(), foreign]), expectation);
    expect(r.violations).toContain(`unexpected_program:${ATTACKER}`);
  });

  it('checks a plain Approve (no mint field) against the derived owner ATA', async () => {
    const okIx = getApproveInstruction({ source: await ownerAta(), delegate: DELEGATE, owner: OWNER, amount: QUOTE_ATOMIC });
    expect((await checkDelegationTx(wire([okIx]), expectation)).violations).toEqual([]);
    const badIx = getApproveInstruction({ source: ATTACKER, delegate: DELEGATE, owner: OWNER, amount: QUOTE_ATOMIC });
    expect((await checkDelegationTx(wire([badIx]), expectation)).violations).toContain('unexpected_source_account');
  });

  it('flags a transaction with no approval at all', async () => {
    const foreign: Instruction = { programAddress: ATTACKER, accounts: [], data: new Uint8Array([1]) };
    const r = await checkDelegationTx(wire([foreign]), expectation);
    expect(r.violations).toContain('expected_exactly_one_approval');
  });

  it('reports a non-owner fee payer and flags it while its signature is still missing', async () => {
    const r = await checkDelegationTx(wire([await approveChecked()], DELEGATE), expectation);
    expect(r.feePayerIsOwner).toBe(false);
    expect(r.violations).toEqual([`unexpected_required_signer:${DELEGATE}`]);
  });
});
