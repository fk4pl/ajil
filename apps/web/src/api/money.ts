const formatter = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });

/** The API sends money as integer kuruş; convert only for display. */
export function formatMoney(kurus: number): string {
  return formatter.format(kurus / 100);
}
