import { config } from "../config";

/** An offer or product as the supermarket-scraper public API returns it. */
export interface ScraperProduct {
  id: number;
  name: string;
  supermarket: { key: string; name: string };
  discount?: { expireDate: string | null } | null;
  currentDiscount?: { expireDate: string | null; active?: boolean } | null;
  /** On `products/:id`: the same product at the other supermarkets, each with its `discount`. */
  sameProduct?: ScraperProduct[];
}

export interface ScraperStore {
  key: string;
  name: string;
  kind?: string;
  /** When the store's newest offer was added; null without offers. */
  lastUpdated: string | null;
}

/** What the notifications need from the supermarket-scraper. */
export interface Scraper {
  /** Products on offer now matching a name, at these stores. */
  search(name: string, stores: string[]): Promise<ScraperProduct[]>;
  /** One product with its current offer and the same product elsewhere; null when it is gone. */
  product(id: number): Promise<ScraperProduct | null>;
  stores(): Promise<ScraperStore[]>;
}

async function get<T>(path: string): Promise<T | null> {
  const res = await fetch(`${config.scraperApiUrl}/${path}`, { signal: AbortSignal.timeout(15_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`supermarket-scraper ${path}: ${res.status}`);
  return (await res.json()) as T;
}

/** The supermarket-scraper public API (SCRAPER_API_URL). */
export const scraper: Scraper = {
  async search(name, stores) {
    const params = new URLSearchParams({ q: name, supermarket: stores.join(","), sort: "discount", limit: "5" });
    return (await get<{ items: ScraperProduct[] }>(`search?${params}`))?.items ?? [];
  },
  product: (id) => get<ScraperProduct>(`products/${id}`),
  async stores() {
    return (await get<ScraperStore[]>("supermarkets")) ?? [];
  },
};
