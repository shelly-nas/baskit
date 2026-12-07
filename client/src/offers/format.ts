/** Display formatting, in Dutch conventions (comma as decimal separator). */

export const price = (value: number) => `€${value.toFixed(2).replace(".", ",")}`;

export type PricePerUnit = { value: number; unit: "kg" | "l" | "stuk" };

/** "€3,98/kg", "€1,20/l" or "€0,25 each": what the compare ranks products on. */
export const perUnit = ({ value, unit }: PricePerUnit) =>
  unit === "stuk" ? `${price(value)} each` : `${price(value)}/${unit}`;

/**
 * The deal itself ("50% KORTING"), without the explanation supermarkets put
 * after a bar ("| Alle AH Donuts van de bakkerij"); for small labels. The
 * full text stays in the offer details.
 */
export function dealLabel(deal: string): string {
  const tidy = (text: string) => text.trim().replace(/\s+/g, " ");
  const [first, ...rest] = deal.split("|");
  return tidy(first) || tidy(rest.join("|"));
}

/** "Ends today", "Ends tomorrow", "Ends in 3 days" or "Until 5-12". */
export function expiry(expireDate: string, now = new Date()): string {
  const end = new Date(expireDate);
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(end) - day(now)) / 86_400_000);
  if (days <= 0) return "Ends today";
  if (days === 1) return "Ends tomorrow";
  if (days < 7) return `Ends in ${days} days`;
  return `Until ${end.getDate()}-${end.getMonth() + 1}`;
}

/** "2", "2x" or "3 stuks" is a count; a size such as "500 g" is not. */
export function countFromQuantity(quantity: string | null): number {
  const match = quantity?.match(/^\s*(\d{1,2})\s*(x|st|stuk|stuks|pcs|pieces)?\s*$/i);
  return match ? Math.max(1, Number(match[1])) : 1;
}
