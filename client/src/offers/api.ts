import type { PricePerUnit } from "./format";
import type { Category, Offer, OfferPage, OfferQuery, Supermarket } from "./types";

/**
 * The supermarket-scraper public API, proxied by nginx under /api/discounts.
 * Its own fetch: the Baskit sign-in token never goes to another service.
 */
export class OffersError extends Error {}

async function get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams(params).toString();
  return send<T>(`/api/discounts/${path}${query ? `?${query}` : ""}`);
}

async function send<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new OffersError("Could not load offers. Check your connection and try again.");
  }
  if (!res.ok) throw new OffersError("Could not load offers. Try again in a moment.");
  return res.json() as Promise<T>;
}

type RawItem = {
  id: number;
  name: string;
  category?: string | null;
  baskitCategory?: string | null;
  supermarket: Supermarket;
  productUrl?: string | null;
  price?: number;
  packSize?: string | null;
  pricePerUnit?: PricePerUnit | null;
  discount?: {
    originalPrice?: number | null;
    discountPrice: number;
    unitPrice?: string | null;
    specialDiscount?: string | null;
    discountPercentage?: number | null;
    expireDate?: string | null;
  } | null;
};

export function offerFromJson(raw: RawItem): Offer {
  const d = raw.discount;
  return {
    productId: raw.id,
    name: raw.name,
    category: raw.category ?? "",
    baskitCategory: raw.baskitCategory ?? null,
    supermarket: raw.supermarket,
    productUrl: raw.productUrl ?? null,
    price: d ? d.discountPrice : raw.price!,
    originalPrice: d?.originalPrice ?? null,
    unitPrice: d?.unitPrice ?? null,
    packSize: raw.packSize ?? null,
    pricePerUnit: raw.pricePerUnit ?? null,
    specialDiscount: d?.specialDiscount ?? null,
    discountPercentage: d?.discountPercentage ?? null,
    expireDate: d ? (d.expireDate ?? new Date().toISOString()) : null,
  };
}

export const PAGE_SIZE = 25;

export async function searchOffers(query: OfferQuery, offset = 0, limit = PAGE_SIZE): Promise<OfferPage> {
  const params: Record<string, string> = { sort: query.sort, limit: String(limit), offset: String(offset) };
  if (query.text.trim()) params.q = query.text.trim();
  if (query.supermarkets.length) params.supermarket = query.supermarkets.join(",");
  if (query.category) params.baskitCategory = query.category;
  // Catalog products at their regular price too, when asked.
  if (!query.offersOnly) params.scope = "all";
  const json = await get<{ items: RawItem[]; total: number; offset: number }>("search", params);
  return { items: json.items.map(offerFromJson), total: json.total, offset: json.offset };
}

export const getSupermarkets = () => get<Supermarket[]>("supermarkets");

/** One product with its current offer, if it has one running. */
export async function getProduct(id: number): Promise<Offer> {
  const raw = await get<RawItem & { price: number; currentDiscount: RawItem["discount"] }>(`products/${id}`);
  return offerFromJson({ ...raw, discount: raw.currentDiscount ?? null });
}

/** Baskit's categories in shop order, with the number of offers (or of all products) in each. */
export const getCategories = (supermarkets: string[], offersOnly = true) =>
  get<Category[]>("baskit-categories", {
    ...(supermarkets.length ? { supermarket: supermarkets.join(",") } : {}),
    ...(offersOnly ? {} : { scope: "all" }),
  });

export type CompareItem = { id: string; query: string; count: number; productId?: number };

export type StoreComparison = {
  key: string;
  name: string;
  total: number;
  matched: number;
  missing: string[];
  lines: {
    itemId: string;
    count: number;
    lineTotal: number | null;
    /** pricePerUnit is null when the pack size is unknown; then the product is matched on price. */
    product: (RawItem & { price: number }) | null;
  }[];
};

export type Comparison = { itemCount: number; supermarkets: StoreComparison[] };

export const compare = (items: CompareItem[]) =>
  send<Comparison>("/api/discounts/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
