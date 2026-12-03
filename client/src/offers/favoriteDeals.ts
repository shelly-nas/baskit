import { useEffect, useState } from "react";
import type { Favorite } from "../lists/types";
import { searchOffers } from "./api";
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
 * Per favorite the matches on offer right now (FR-010), through the
 * offer search; kept for 30 minutes. A favorite whose search fails has no deal.
 */
export async function favoriteDeals(favorites: Favorite[], now = Date.now()): Promise<FavoriteDeal[]> {
  const key = favorites.map((f) => f.name.toLowerCase()).join("|");
  if (cache && cache.key === key && now - cache.at < MAX_AGE_MS) return cache.deals;
  const found = await Promise.all(
    favorites.slice(0, MAX_FAVORITES).map(async (favorite) => {
      try {
        const page = await searchOffers(
          { text: favorite.name, supermarkets: [], category: null, sort: "discount", offersOnly: true },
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
  useEffect(() => {
    if (!favorites?.length) {
      setDeals([]);
      return;
    }
    let cancelled = false;
    void favoriteDeals(favorites).then((d) => !cancelled && setDeals(d));
    return () => {
      cancelled = true;
    };
  }, [favorites]);
  return deals;
}
