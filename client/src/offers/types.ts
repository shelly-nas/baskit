/** Offers and products from the supermarket-scraper public API (`/api/discounts`). */
export type Supermarket = { key: string; name: string; activeDiscounts?: number };
export type Category = { name: string; count: number };

/** A search result: on offer when it has a discount, else a product at its regular price. */
export type Offer = {
  productId: number;
  name: string;
  category: string;
  supermarket: Supermarket;
  productUrl: string | null;
  price: number;
  originalPrice: number | null;
  unitPrice: string | null;
  specialDiscount: string | null;
  discountPercentage: number | null;
  /** null for a regular price. */
  expireDate: string | null;
};

export type OfferPage = { items: Offer[]; total: number; offset: number };

export type Sort = "relevance" | "price" | "discount" | "expiry" | "name";
export const SORTS: { value: Sort; label: string }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "price", label: "Lowest price" },
  { value: "discount", label: "Biggest discount" },
  { value: "expiry", label: "Ending soon" },
  { value: "name", label: "Name" },
];

export type OfferQuery = {
  text: string;
  supermarkets: string[];
  category: string | null;
  sort: Sort;
  /** Offers only (the default), or all products at their current price. */
  offersOnly: boolean;
};

export const isOnOffer = (offer: Offer) => offer.expireDate !== null;

/** Brand colors of the supermarkets, for the accent bar on a card. */
const BRAND: Record<string, string> = {
  "albert-heijn": "#00A0E2",
  aldi: "#1E3B8B",
  dirk: "#E30613",
  hoogvliet: "#0067B1",
  jumbo: "#EEB717",
  lidl: "#0050AA",
  plus: "#6FAE2E",
};
export const brandColor = (key: string) => BRAND[key] ?? "var(--text-muted)";
