import { LedgerEntryType, LedgerReferenceType } from '@prisma/client';
import { DomainError } from '../../shared/domain/domain-error';
import { Money } from '../../shared/domain/money';
import { LedgerEntryFactory, type LedgerEntryInput } from './ledger-entry-factory';

const factory = new LedgerEntryFactory();
const input = (kurus: number): LedgerEntryInput => ({
  workshopId: 'w1',
  referenceId: 'doc-1',
  amount: Money.fromKurus(kurus),
  createdById: 'u1',
  description: 'Document 1',
});

describe('LedgerEntryFactory', () => {
  it('creates an INVOICE entry as a positive debit referencing the invoice', () => {
    const entry = factory.invoice(input(12_500));
    expect(entry).toMatchObject({
      type: LedgerEntryType.INVOICE,
      referenceType: LedgerReferenceType.INVOICE,
      referenceId: 'doc-1',
      reversesEntryId: null,
      workshopId: 'w1',
      createdById: 'u1',
    });
    expect(entry.amount.toKurus()).toBe(12_500);
  });

  it('creates a PAYMENT entry as a negative credit referencing the payment', () => {
    const entry = factory.payment(input(4_000));
    expect(entry.type).toBe(LedgerEntryType.PAYMENT);
    expect(entry.referenceType).toBe(LedgerReferenceType.PAYMENT);
    expect(entry.amount.toKurus()).toBe(-4_000);
  });

  it('creates a RETURN_CREDIT entry as a negative credit referencing the return', () => {
    const entry = factory.returnCredit(input(1_500));
    expect(entry.type).toBe(LedgerEntryType.RETURN_CREDIT);
    expect(entry.referenceType).toBe(LedgerReferenceType.RETURN);
    expect(entry.amount.toKurus()).toBe(-1_500);
  });

  it('keeps the business date given by the caller', () => {
    const at = new Date('2026-11-01T10:00:00Z');
    expect(factory.invoice({ ...input(100), createdAt: at }).createdAt).toBe(at);
  });

  it.each([
    ['zero', 0],
    ['negative', -100],
  ])('refuses a %s amount, so the caller cannot flip the sign', (_label, kurus) => {
    expect(() => factory.invoice(input(kurus))).toThrow(DomainError);
    expect(() => factory.payment(input(kurus))).toThrow(DomainError);
    expect(() => factory.returnCredit(input(kurus))).toThrow(DomainError);
  });

  describe('reversal', () => {
    const original = {
      id: 'e1',
      workshopId: 'w1',
      amount: Money.fromKurus(-4_000),
      description: 'Payment P-1',
    };

    it('creates an entry with the opposite sign that links to the original', () => {
      const entry = factory.reversal(original, { createdById: 'admin', reason: 'Bounced cheque' });
      expect(entry).toMatchObject({
        type: LedgerEntryType.REVERSAL,
        referenceType: LedgerReferenceType.LEDGER_ENTRY,
        referenceId: 'e1',
        reversesEntryId: 'e1',
        createdById: 'admin',
      });
      expect(entry.amount.toKurus()).toBe(4_000);
      expect(entry.description).toContain('Bounced cheque');
    });

    it('makes the original and the reversal add up to zero', () => {
      const debit = { ...original, amount: Money.fromKurus(9_999) };
      const entry = factory.reversal(debit, { createdById: 'admin', reason: 'Wrong amount' });
      expect(entry.amount.add(debit.amount).isZero()).toBe(true);
    });

    it('refuses to reverse a zero entry', () => {
      const zero = { ...original, amount: Money.ZERO };
      expect(() => factory.reversal(zero, { createdById: 'a', reason: 'x' })).toThrow(DomainError);
    });
  });
});
