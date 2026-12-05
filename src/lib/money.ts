// Money helpers. The database stores whole cents ($12.50 → 1250); forms and screens use dollars.

const CAD = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });

/** 1250 → "$12.50" */
export function formatMoney(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  return CAD.format(cents / 100);
}

/** 1250 → "12.50" (for filling in form inputs) */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return (cents / 100).toFixed(2);
}

/**
 * "12.5", "$12.50", "1,234.56" → cents. Blank → null. Not a number or negative → NaN.
 */
export function parseMoney(value: FormDataEntryValue | string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/[$,\s]/g, "");
  if (cleaned === "") return null;
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return NaN;
  return Math.round(Number(cleaned) * 100);
}

/** Estimated fee on an amount for a channel: percent of amount + fixed. */
export function estimateFee(amountCents: number, channel: { fee_percent: number; fee_fixed_cents: number } | null) {
  if (!channel || amountCents <= 0) return 0;
  return Math.round((amountCents * Number(channel.fee_percent)) / 100) + channel.fee_fixed_cents;
}

/** "42%" style margin, or "—" when price is zero. */
export function formatPercent(part: number, whole: number): string {
  if (!whole) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}
