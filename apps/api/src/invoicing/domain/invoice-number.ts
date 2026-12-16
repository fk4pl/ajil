import { DomainError } from '../../shared/domain/domain-error';

const PREFIX = 'INV-';
const DIGITS = 5;

/**
 * Invoice numbers are sequential: INV-00001, INV-00002, ...
 * `latest` is the highest number issued so far (null if there is none).
 * Five digits keep the numbers the same length, so sorting them as text
 * (ORDER BY number DESC) finds the latest one; that is enough for 99,999 invoices.
 */
export function nextInvoiceNumber(latest: string | null): string {
  if (latest === null) return format(1);
  const match = /^INV-(\d+)$/.exec(latest);
  if (!match) {
    throw new DomainError('INVALID_INVOICE_NUMBER', `Unexpected invoice number "${latest}".`);
  }
  return format(Number(match[1]) + 1);
}

function format(sequence: number): string {
  return `${PREFIX}${String(sequence).padStart(DIGITS, '0')}`;
}
