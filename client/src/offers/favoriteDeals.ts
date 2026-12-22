import { useEffect, useState } from "react";
import type { Favorite } from "../lists/types";
import { getProductEverywhere, lookupNames, searchOffers } from "./api";
import { useStores } from "./StoresContext";
import { isOnOffer, type Offer } from "./types";

/** A favorite on offer: the best match, and every match on offer (best first, at most 5). */
export type FavoriteDeal = { favorite: Favorite; offer: Offer; offers: Offer[] };

const MAX_FAVORITES = 20;
/** Offers change weekly, not by the minute. */
export const MAX_AGE_MS = 30 * 60 * 1000;

let cache: { key: string; at: number; deals: Promise<FavoriteDeal[]> } | null = null;

/** Forget the kept answer (tests). */
export function clearFavoriteDeals() {
  cache = null;
}

/**
 * Per favorite the matches on offer right now (FR-010); kept for 30 minutes,
 * and shared by the screens that ask at the same time. A favorite for any
 * name searches the offers of every store by that name; a favorite for one
 * product looks at that product at every store that sells it. The names go in one request (POST
 * lookup); when that fails, each name is searched on its own. A favorite whose
 * lookup fails has no deal.
 */
export function favoriteDeals(favorites: Favorite[], shown: string[] = [], now = Date.now()): Promise<FavoriteDeal[]> {
  const key = `${favorites.map((f) => (f.product ? `#${f.product.id}` : f.name.toLowerCase())).join("|")}@${shown.join(",")}`;
  if (cache && cache.key === key && now - cache.at < MAX_AGE_MS) return cache.deals;
  const deals = findDeals(favorites.slice(0, MAX_FAVORITES), shown);
  cache = { key, at: now, deals };
  return deals;
}

async function findDeals(favorites: Favorite[], shown: string[]): Promise<FavoriteDeal[]> {
  const names = [...new Set(favorites.filter((f) => !f.product && f.name.trim()).map((f) => f.name.trim()))];
  const looked: Promise<Map<string, Offer[]>> = names.length
    ? lookupNames(names, shown, { sort: "discount", limit: 5, check: false }).then(
        (results) => new Map(results.map((r) => [r.name, r.offers])),
        () => new Map(),
      )
    : Promise.resolve(new Map());
  const found = await Promise.all(
    favorites.map(async (favorite) => {
      try {
        if (favorite.product) {
          // This product at every store that sells it, but not at a store set to Never; cheapest first.
          const offers = (await getProductEverywhere(favorite.product.id))
            .filter((p) => isOnOffer(p) && (!shown.length || shown.includes(p.supermarket.key)))
            .sort((a, b) => a.price - b.price);
          return offers.length ? { favorite, offer: offers[0], offers } : null;
        }
        const offers = ((await looked).get(favorite.name.trim()) ?? (await searchByName(favorite.name, shown))).filter(isOnOffer);
        return offers.length ? { favorite, offer: offers[0], offers } : null;
      } catch {
        return null;
      }
    }),
  );
  return found.filter((d): d is FavoriteDeal => d !== null);
}

/** The best 5 offers for one name, as before the lookup (its fallback). */
const searchByName = async (text: string, shown: string[]) =>
  (await searchOffers({ text, supermarkets: shown, category: null, sort: "discount", offersOnly: true }, 0, 5)).items;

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
