import { useEffect, useState } from "react";
import type { ListItem } from "../lists/types";
import { searchOffers } from "./api";
import { byUnitPrice, type Offer } from "./types";

const MAX_ITEMS = 30;
const PER_ITEM = 10;
/** Offers change weekly, not by the minute. */
export const MAX_AGE_MS = 30 * 60 * 1000;

const cache = new Map<string, { at: number; offers: Offer[] }>();

/** Forget the kept answers (tests). */
export function clearItemDeals() {
  cache.clear();
}

/** The words of an item name that search can match: "Feta (blok)" searches "Feta blok". */
export const searchText = (name: string) => name.replace(/[^\p{L}\p{N}%'-]+/gu, " ").trim();

/** The offers for one name at every store, cheapest per unit first; kept for 30 minutes, none when it fails. */
async function offersFor(name: string, now: number): Promise<Offer[]> {
  const key = searchText(name).toLowerCase();
  const kept = cache.get(key);
  if (kept && now - kept.at < MAX_AGE_MS) return kept.offers;
  try {
    const page = await searchOffers(
      { text: key, supermarkets: [], category: null, sort: "unitPrice", offersOnly: true },
      0,
      PER_ITEM,
    );
    const offers = [...page.items].sort(byUnitPrice);
    cache.set(key, { at: now, offers });
    return offers;
  } catch {
    return [];
  }
}

/** Items that get a hint: still to buy and no offer picked yet. */
export const needsHint = (item: ListItem) => !item.is_completed && !item.offer && searchText(item.name) !== "";

/**
 * Per open item without a picked offer, the offers for its name at every store
 * right now (the hint on the list), by item id.
 */
export function useItemDeals(items: ListItem[]): Map<string, Offer[]> {
  const [deals, setDeals] = useState<Map<string, Offer[]>>(new Map());
  const wanted = items.filter(needsHint).slice(0, MAX_ITEMS);
  const key = wanted.map((i) => `${i.id}:${i.name}`).join("|");
  useEffect(() => {
    let cancelled = false;
    const now = Date.now();
    const targets = key ? key.split("|").map((part) => part.split(/:(.*)/s) as [string, string]) : [];
    void Promise.all(targets.map(async ([id, name]) => [id, await offersFor(name, now)] as const)).then(
      (found) => !cancelled && setDeals(new Map(found.filter(([, offers]) => offers.length > 0))),
    );
    return () => {
      cancelled = true;
    };
  }, [key]);
  return deals;
}
