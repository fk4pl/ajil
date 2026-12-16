const formatter = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });

/** The API sends money as integer kuruş; convert only for display. */
export function formatMoney(kurus: number): string {
  return formatter.format(kurus / 100);
}

/**
 * Reads an amount typed in lira ("1250", "1250.5", "1250,50") and returns
 * integer kuruş, or null if it is not a valid positive amount. Works on the
 * digits as text, so no floating-point rounding can happen.
 */
export function parseLiraToKurus(input: string): number | null {
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  const kurus = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return kurus > 0 ? kurus : null;
}
