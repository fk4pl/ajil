import { DomainError } from '../../shared/domain/domain-error';
import { nextInvoiceNumber } from './invoice-number';

describe('nextInvoiceNumber', () => {
  it('starts at INV-00001 when no invoice exists', () => {
    expect(nextInvoiceNumber(null)).toBe('INV-00001');
  });

  it('adds one to the latest number and keeps the zero padding', () => {
    expect(nextInvoiceNumber('INV-00009')).toBe('INV-00010');
    expect(nextInvoiceNumber('INV-00123')).toBe('INV-00124');
  });

  it('keeps counting after 99999 instead of wrapping around', () => {
    expect(nextInvoiceNumber('INV-99999')).toBe('INV-100000');
  });

  it('refuses a number in an unknown format', () => {
    expect(() => nextInvoiceNumber('2026/17')).toThrow(DomainError);
  });
});
