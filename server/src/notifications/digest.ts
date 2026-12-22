import type { Scraper, ScraperProduct } from "./scraper";

export interface Settings {
  stores: string[];
  favorites: boolean;
  new_offers: boolean;
}

export interface FavoriteRow {
  name: string;
  product_id: number | null;
}

/** Something to tell: a favorite on offer, or a store with new offers. `key` makes it told once. */
export type News =
  | { kind: "offer"; key: string; favorite: string; store: string }
  | { kind: "store"; key: string; store: string };

/** At most this many favorites are looked up per user and day. */
const MAX_FAVORITES = 30;

const offerKey = (product: ScraperProduct, expireDate: string | null | undefined) =>
  `offer:${product.id}:${expireDate ?? ""}`;

/**
 * What is new for one user at their stores: favorites on offer (a favorite
 * by name searches that name, a product favorite looks at its product and
 * the same product at the other stores, both only at the chosen stores) and stores with new offers, minus what they were
 * told before. A lookup that fails is skipped; the next run tries again.
 */
export async function collectNews(
  settings: Settings,
  favorites: FavoriteRow[],
  told: Set<string>,
  scraper: Scraper
): Promise<News[]> {
  const stores = new Set(settings.stores);
  if (stores.size === 0) return [];
  const news: News[] = [];
  const seen = new Set<string>();
  const add = (item: News) => {
    if (told.has(item.key) || seen.has(item.key)) return;
    seen.add(item.key);
    news.push(item);
  };

  if (settings.favorites) {
    for (const favorite of favorites.slice(0, MAX_FAVORITES)) {
      try {
        if (favorite.product_id !== null) {
          const product = await scraper.product(favorite.product_id);
          if (!product) continue;
          const offer = product.currentDiscount;
          const everywhere = [
            ...(offer && offer.active !== false ? [{ product, expireDate: offer.expireDate }] : []),
            ...(product.sameProduct ?? []).filter((p) => p.discount).map((p) => ({ product: p, expireDate: p.discount!.expireDate })),
          ];
          for (const { product: p, expireDate } of everywhere) {
            if (!stores.has(p.supermarket.key)) continue;
            add({ kind: "offer", key: offerKey(p, expireDate), favorite: favorite.name, store: p.supermarket.name });
          }
        } else {
          for (const product of await scraper.search(favorite.name, [...stores])) {
            if (!product.discount || !stores.has(product.supermarket.key)) continue;
            add({
              kind: "offer",
              key: offerKey(product, product.discount.expireDate),
              favorite: favorite.name,
              store: product.supermarket.name,
            });
          }
        }
      } catch {
        // The scraper is down or slow: this favorite waits for the next run.
      }
    }
  }

  if (settings.new_offers) {
    try {
      for (const store of await scraper.stores()) {
        if (stores.has(store.key) && store.lastUpdated) {
          add({ kind: "store", key: `store:${store.key}:${store.lastUpdated}`, store: store.name });
        }
      }
    } catch {
      // As above.
    }
  }
  return news;
}

/** "a", "a and b", "a, b and c". */
function joined(parts: string[]): string {
  return parts.length <= 1 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** Up to three, then "and N more"; favorites by commas, as they carry an "and" of their own. */
function some(parts: string[], noun: string, join = joined): string {
  if (parts.length <= 3) return join(parts);
  return `${parts.slice(0, 3).join(", ")} and ${parts.length - 3} more ${noun}`;
}

/** One notification for everything new: favorites first, then stores. */
export function message(news: News[]): { title: string; body: string; url: string } {
  const offers = news.filter((n) => n.kind === "offer");
  const stores = [...new Set(news.filter((n) => n.kind === "store").map((n) => n.store))];
  // One line per favorite, with the stores that have it.
  const byFavorite = new Map<string, Set<string>>();
  for (const offer of offers) {
    if (offer.kind !== "offer") continue;
    byFavorite.set(offer.favorite, (byFavorite.get(offer.favorite) ?? new Set()).add(offer.store));
  }
  const favoriteParts = [...byFavorite].map(([name, at]) => `${name} (${joined([...at])})`);

  const lines: string[] = [];
  if (favoriteParts.length) lines.push(`On offer: ${some(favoriteParts, "favorites", (p) => p.join(", "))}.`);
  if (stores.length) lines.push(`New offers at ${some(stores, "stores")}.`);
  return {
    title: favoriteParts.length ? "Your favorites are on offer" : "New offers",
    body: lines.join(" "),
    url: favoriteParts.length ? "/favorites" : "/offers",
  };
}
