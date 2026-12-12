import { useEffect, useState } from "react";
import type { Favorite } from "../lists/types";
import { getProduct, searchOffers } from "./api";
import { useStores } from "./StoresContext";
import { isOnOffer, type Offer } from "./types";

/** A favorite on offer: the best match, and every match on offer (best first, at most 5). */
export type FavoriteDeal = { favorite: Favorite; offer: Offer; offers: Offer[] };

const MAX_FAVORITES = 20;
/** Offers change weekly, not by the minute. */
export const MAX_AGE_MS = 30 * 60 * 1000;

let cache: { key: string; at: number; deals: FavoriteDeal[] } | null = null;

/** Forget the kept answer (tests). */
export function clearFavoriteDeals() {
  cache = null;
}

/**
 * Per favorite the matches on offer right now (FR-010); kept for 30 minutes.
 * A favorite for any store searches the offers of every store by its name; a
 * favorite for one product only looks at that product. A favorite whose
 * lookup fails has no deal.
 */
export async function favoriteDeals(favorites: Favorite[], shown: string[] = [], now = Date.now()): Promise<FavoriteDeal[]> {
  const key = `${favorites.map((f) => (f.product ? `#${f.product.id}` : f.name.toLowerCase())).join("|")}@${shown.join(",")}`;
  if (cache && cache.key === key && now - cache.at < MAX_AGE_MS) return cache.deals;
  const found = await Promise.all(
    favorites.slice(0, MAX_FAVORITES).map(async (favorite) => {
      try {
        if (favorite.product) {
          // A store the user never visits is hidden.
          if (shown.length && !shown.includes(favorite.product.supermarket_key)) return null;
          const product = await getProduct(favorite.product.id);
          return isOnOffer(product) ? { favorite, offer: product, offers: [product] } : null;
        }
        const page = await searchOffers(
          { text: favorite.name, supermarkets: shown, category: null, sort: "discount", offersOnly: true },
          0,
          5,
        );
        const offers = page.items.filter(isOnOffer);
        return offers.length ? { favorite, offer: offers[0], offers } : null;
      } catch {
        return null;
      }
    }),
  );
  const deals = found.filter((d): d is FavoriteDeal => d !== null);
  cache = { key, at: now, deals };
  return deals;
}

export function useFavoriteDeals(favorites: Favorite[] | null): FavoriteDeal[] {
  const [deals, setDeals] = useState<FavoriteDeal[]>([]);
  const { ready, shown } = useStores();
  const stores = shown.join(",");
  useEffect(() => {
    // Not before the stores are known (see StoresContext.ready).
    if (!ready) return;
    if (!favorites?.length) {
      setDeals([]);
      return;
    }
    let cancelled = false;
    void favoriteDeals(favorites, stores ? stores.split(",") : []).then((d) => !cancelled && setDeals(d));
    return () => {
      cancelled = true;
    };
  }, [favorites, stores, ready]);
  return deals;
}
