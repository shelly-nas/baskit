/** Offers and products from the supermarket-scraper public API (`/api/discounts`). */
import { sectionLabel } from "../lib/storeLayout";
import type { PricePerUnit } from "./format";
/** A store: kind "drugstore" for DA, Etos, Kruidvat and Trekpleister, else a supermarket. */
export type Supermarket = {
  key: string;
  name: string;
  kind?: "supermarket" | "drugstore";
  activeDiscounts?: number;
  /** When its newest current offer came in. */
  lastUpdated?: string | null;
};
/** One of Baskit's own categories (the keys of `lib/storeLayout.ts` SECTIONS), with its product count. */
export type Category = { key: string; name: string; count: number };

/** A search result: on offer when it has a discount, else a product at its regular price. */
export type Offer = {
  productId: number;
  name: string;
  /** The supermarket's own category. */
  category: string;
  /** Baskit's category key, the same at every supermarket; null while the scraper has not set it. */
  baskitCategory: string | null;
  supermarket: Supermarket;
  productUrl: string | null;
  price: number;
  originalPrice: number | null;
  /** The supermarket's own unit price text, on offers only. */
  unitPrice: string | null;
  /** "6 x 200 ml", "1,5 liter"; null when the scraper does not know it. */
  packSize: string | null;
  /** The current price per kg, l or piece; null without a pack size. */
  pricePerUnit: PricePerUnit | null;
  specialDiscount: string | null;
  discountPercentage: number | null;
  /** null for a regular price. */
  expireDate: string | null;
};

export type OfferPage = { items: Offer[]; total: number; offset: number };

export type Sort = "relevance" | "price" | "unitPrice" | "discount" | "expiry" | "name";
export const SORTS: { value: Sort; label: string }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "price", label: "Lowest price" },
  { value: "unitPrice", label: "Price per unit" },
  { value: "discount", label: "Biggest discount" },
  { value: "expiry", label: "Ending soon" },
  { value: "name", label: "Name" },
];

export type OfferQuery = {
  text: string;
  supermarkets: string[];
  /** A Baskit category key. */
  category: string | null;
  sort: Sort;
  /** Offers only (the default), or all products at their current price. */
  offersOnly: boolean;
};

export const isOnOffer = (offer: Offer) => offer.expireDate !== null;

/** The category to show: Baskit's, or the supermarket's while Baskit's is not set. */
export const categoryLabel = (offer: Offer) => sectionLabel(offer.baskitCategory) ?? offer.category;

/** The category a list item keeps: Baskit's key, so it lands in that shop section. */
export const itemCategory = (offer: Offer) => offer.baskitCategory ?? (offer.category || null);

/** Brand colors of the supermarkets, for the accent bar on a card. */
const BRAND: Record<string, string> = {
  "albert-heijn": "#00A0E2",
  aldi: "#1E3B8B",
  dirk: "#E30613",
  hoogvliet: "#0067B1",
  jumbo: "#EEB717",
  lidl: "#0050AA",
  plus: "#6FAE2E",
  // Drugstores.
  da: "#009A44",
  etos: "#D6001C",
  kruidvat: "#E2001A",
  trekpleister: "#F39200",
};
export const brandColor = (key: string) => BRAND[key] ?? "var(--text-muted)";

/** Cheapest per kg, l or piece first; products without a known pack size last, by price. */
export function byUnitPrice(a: Offer, b: Offer): number {
  if (a.pricePerUnit && b.pricePerUnit) return a.pricePerUnit.value - b.pricePerUnit.value || a.price - b.price;
  if (a.pricePerUnit || b.pricePerUnit) return a.pricePerUnit ? -1 : 1;
  return a.price - b.price;
}

const STORE_WORDS = new Set(["ah", "jumbo", "plus", "dirk", "lidl", "aldi", "hoogvliet", "etos", "kruidvat", "da"]);
const SIZE = /\d+([.,]\d+)?\s*(x\s*\d+([.,]\d+)?\s*)?(g|gr|gram|kg|kilo|ml|cl|l|ltr|liter|stuks?|st)?\b/gi;

/**
 * What to compare a product with: its name without pack size and store brand,
 * at most two words ("AH Halfvolle melk 1 liter" is "Halfvolle melk").
 */
export function compareText(name: string): string {
  const words = name
    .replace(SIZE, " ")
    .replace(/[^\p{L}\p{N}%'-]+/gu, " ")
    .split(" ")
    .filter((w) => w && !STORE_WORDS.has(w.toLowerCase()));
  return words.slice(0, 2).join(" ") || name.trim();
}
