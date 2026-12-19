const formatter = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });

/** The API sends money as integer kuruş; convert only for display. */
export function formatMoney(kurus: number): string {
  return formatter.format(kurus / 100);
}

// Turkish format: "." groups thousands and "," separates kuruş, e.g. "10.000,50".
const TURKISH_AMOUNT = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;
// A dot followed by one or two digits is read as the decimal point, e.g. "125.50".
const DOT_DECIMAL_AMOUNT = /^(\d+)\.(\d{1,2})$/;
const MAX_LIRA = 999_999_999;

/**
 * Reads an amount typed in lira and returns integer kuruş, or null if it is
 * not a valid positive amount. Accepts the Turkish format the UI displays
 * ("10.000", "10.000,50", "10000", "10000,50") and a dot as decimal point
 * ("10000.50"). "10.000" is ten thousand: kuruş never have three digits, so
 * a dot before three digits can only be a thousands separator.
 * Works on the digits as text, so no floating-point rounding can happen.
 */
export function parseLiraToKurus(input: string): number | null {
  const text = input.trim();
  const match = TURKISH_AMOUNT.exec(text) ?? DOT_DECIMAL_AMOUNT.exec(text);
  if (!match) return null;
  const lira = Number(match[1].replaceAll('.', ''));
  if (lira > MAX_LIRA) return null;
  const kurus = lira * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return kurus > 0 ? kurus : null;
}

/** Integer kuruş to an editable Turkish-format string such as "125,50". */
export function kurusToLiraText(kurus: number): string {
  return `${Math.floor(kurus / 100)},${String(kurus % 100).padStart(2, '0')}`;
}
