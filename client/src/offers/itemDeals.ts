import { useEffect, useState } from "react";
import type { ListItem } from "../lists/types";
import { checkName, searchOffers } from "./api";
import { useStores } from "./StoresContext";
import { byUnitPrice, type Offer } from "./types";

const MAX_ITEMS = 30;
const PER_ITEM = 10;
/** Offers change weekly, not by the minute. */
export const MAX_AGE_MS = 30 * 60 * 1000;

const cache = new Map<string, { at: number; offers: Offer[] }>();
const checks = new Map<string, { at: number; check: NameCheck }>();

/** Forget the kept answers (tests). */
export function clearItemDeals() {
  cache.clear();
  checks.clear();
}

/** The words of an item name that search can match: "Feta (blok)" searches "Feta blok". */
export const searchText = (name: string) => name.replace(/[^\p{L}\p{N}%'-]+/gu, " ").trim();

/**
 * The offers for one name at the shown stores ([] for all), cheapest per unit
 * first; kept for 30 minutes, none when it fails.
 */
async function offersFor(name: string, shown: string[], now: number): Promise<Offer[]> {
  const text = searchText(name).toLowerCase();
  const key = `${text}@${shown.join(",")}`;
  const kept = cache.get(key);
  if (kept && now - kept.at < MAX_AGE_MS) return kept.offers;
  try {
    const page = await searchOffers(
      { text, supermarkets: shown, category: null, sort: "unitPrice", offersOnly: true },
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

/** Items whose offers are looked up: still to buy (with an offer picked or not, to pick another). */
export const needsHint = (item: ListItem) => !item.is_completed && searchText(item.name) !== "";

/**
 * Per open item, the offers for its name at the stores the user does not hide
 * ("never"), right now (the hint on the list), by item id.
 */
export function useItemDeals(items: ListItem[]): Map<string, Offer[]> {
  const [deals, setDeals] = useState<Map<string, Offer[]>>(new Map());
  const { ready, shown } = useStores();
  const stores = shown.join(",");
  const wanted = items.filter(needsHint).slice(0, MAX_ITEMS);
  const key = wanted.map((i) => `${i.id}:${i.name}`).join("|");
  useEffect(() => {
    // Not before the stores are known: no hint for a store set to Never, not even for a moment.
    if (!ready) return;
    let cancelled = false;
    const now = Date.now();
    const targets = key ? key.split("|").map((part) => part.split(/:(.*)/s) as [string, string]) : [];
    const shown = stores ? stores.split(",") : [];
    void Promise.all(targets.map(async ([id, name]) => [id, await offersFor(name, shown, now)] as const)).then(
      (found) => !cancelled && setDeals(new Map(found.filter(([, offers]) => offers.length > 0))),
    );
    return () => {
      cancelled = true;
    };
  }, [key, stores, ready]);
  return deals;
}

/** Whether a store sells something by a name; when not, the name it probably meant. */
export type NameCheck = { found: boolean; suggestion: string | null };

/** The check of one name, kept for 30 minutes; a failed check counts as found (no mark). */
async function checkFor(name: string, now: number): Promise<NameCheck> {
  const key = searchText(name).toLowerCase();
  const kept = checks.get(key);
  if (kept && now - kept.at < MAX_AGE_MS) return kept.check;
  try {
    const { found, suggestion } = await checkName(key);
    const check = { found, suggestion: suggestion && suggestion.toLowerCase() !== key ? suggestion : null };
    checks.set(key, { at: now, check });
    return check;
  } catch {
    return { found: true, suggestion: null };
  }
}

/**
 * The open items that no store sells at all (usually a typo), by item id,
 * with the name they probably meant. Items on offer or with a picked offer
 * are sold, so they are not checked.
 */
export function useUnknownItems(items: ListItem[], deals: Map<string, Offer[]>): Map<string, NameCheck> {
  const [unknown, setUnknown] = useState<Map<string, NameCheck>>(new Map());
  const wanted = items
    .filter((i) => needsHint(i) && !i.offer && !deals.has(i.id))
    .slice(0, MAX_ITEMS);
  const key = wanted.map((i) => `${i.id}:${i.name}`).join("|");
  useEffect(() => {
    let cancelled = false;
    const now = Date.now();
    const targets = key ? key.split("|").map((part) => part.split(/:(.*)/s) as [string, string]) : [];
    void Promise.all(targets.map(async ([id, name]) => [id, await checkFor(name, now)] as const)).then(
      (checked) => !cancelled && setUnknown(new Map(checked.filter(([, check]) => !check.found))),
    );
    return () => {
      cancelled = true;
    };
  }, [key]);
  return unknown;
}
