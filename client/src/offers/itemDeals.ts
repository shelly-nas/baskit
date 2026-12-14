import { useEffect, useState } from "react";
import { sectionOf } from "../lib/storeLayout";
import type { ListItem } from "../lists/types";
import { checkName, lookupNames, searchOffers } from "./api";
import { useStores } from "./StoresContext";
import { byUnitPrice, type Offer } from "./types";

const MAX_ITEMS = 30;
const PER_ITEM = 10;
/** Offers change weekly, not by the minute. */
export const MAX_AGE_MS = 30 * 60 * 1000;

const cache = new Map<string, { at: number; offers: Offer[] }>();
const checks = new Map<string, { at: number; check: NameCheck }>();
/** Names whose lookup is on its way, so their check waits for it instead of asking on its own. */
const looking = new Map<string, Promise<void>>();

/** Forget the kept answers (tests). */
export function clearItemDeals() {
  cache.clear();
  checks.clear();
  looking.clear();
}

/** The words of an item name that search can match: "Feta (blok)" searches "Feta blok". */
export const searchText = (name: string) => name.replace(/[^\p{L}\p{N}%'-]+/gu, " ").trim();

/**
 * The offers for one name at the shown stores ([] for all), cheapest per unit
 * first; kept for 30 minutes, none when it fails. Mostly lookUp already kept them.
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

/**
 * Looks up the offers and the check of every name not kept yet in one request
 * (POST lookup) and keeps the answers. When that fails nothing is kept, and
 * offersFor and checkFor ask per name as before.
 */
function lookUp(names: string[], shown: string[], now: number): Promise<void> {
  const texts = [...new Set(names.map((name) => searchText(name).toLowerCase()))].filter((text) => {
    const kept = cache.get(`${text}@${shown.join(",")}`);
    return !(kept && now - kept.at < MAX_AGE_MS);
  });
  if (texts.length === 0) return Promise.resolve();
  const done = lookupNames(texts, shown, { sort: "unitPrice", limit: PER_ITEM, check: true }).then(
    (results) => {
      for (const { name, offers, found, suggestion, category } of results) {
        cache.set(`${name}@${shown.join(",")}`, { at: now, offers: [...offers].sort(byUnitPrice) });
        if (found !== null) checks.set(name, { at: now, check: toCheck(name, found, suggestion, category) });
      }
    },
    () => undefined,
  );
  // Set before the first await, so a check in the same render waits for this answer.
  for (const text of texts) looking.set(text, done);
  void done.then(() => texts.forEach((text) => looking.get(text) === done && looking.delete(text)));
  return done;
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
    void lookUp(
      targets.map(([, name]) => name),
      shown,
      now,
    )
      .then(() => Promise.all(targets.map(async ([id, name]) => [id, await offersFor(name, shown, now)] as const)))
      .then((found) => !cancelled && setDeals(new Map(found.filter(([, offers]) => offers.length > 0))));
    return () => {
      cancelled = true;
    };
  }, [key, stores, ready]);
  return deals;
}

/**
 * Whether a store sells something by a name; when not, the name it probably
 * meant; when it does, the Baskit category most such products have.
 */
export type NameCheck = { found: boolean; suggestion: string | null; category?: string | null };

/** A check as kept: no suggestion that is the name itself. */
const toCheck = (key: string, found: boolean, suggestion: string | null, category?: string | null): NameCheck => ({
  found,
  suggestion: suggestion && suggestion.toLowerCase() !== key ? suggestion : null,
  category: found ? (category ?? null) : null,
});

/**
 * The check of one name, kept for 30 minutes; a failed check counts as found (no mark).
 * Mostly the lookup of the list's offers already answered it.
 */
async function checkFor(name: string, now: number): Promise<NameCheck> {
  const key = searchText(name).toLowerCase();
  await looking.get(key);
  const kept = checks.get(key);
  if (kept && now - kept.at < MAX_AGE_MS) return kept.check;
  try {
    const { found, suggestion, category } = await checkName(key);
    const check = toCheck(key, found, suggestion, category);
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
  // With the stores known, the lookup of useItemDeals (run before this, in the same render) answers the checks.
  const { ready } = useStores();
  const wanted = items
    .filter((i) => needsHint(i) && !i.offer && !deals.has(i.id))
    .slice(0, MAX_ITEMS);
  const key = wanted.map((i) => `${i.id}:${i.name}`).join("|");
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const now = Date.now();
    const targets = key ? key.split("|").map((part) => part.split(/:(.*)/s) as [string, string]) : [];
    void Promise.all(targets.map(async ([id, name]) => [id, await checkFor(name, now)] as const)).then(
      (checked) => !cancelled && setUnknown(new Map(checked.filter(([, check]) => !check.found))),
    );
    return () => {
      cancelled = true;
    };
  }, [key, ready]);
  return unknown;
}

/**
 * Open items typed by hand whose words put them in no shop section ("Other",
 * e.g. "labneh"), with the section the catalog gives that name, by item id.
 * The words go first: the catalog's majority can mislead ("melk" is in
 * chocolademelk too). The caller saves it on the item, so this runs once per item.
 */
export function useItemCategories(items: ListItem[]): Map<string, string> {
  const [found, setFound] = useState<Map<string, string>>(new Map());
  const { ready } = useStores();
  const wanted = items
    .filter((i) => needsHint(i) && !i.category && sectionOf(i) === "other")
    .slice(0, MAX_ITEMS);
  const key = wanted.map((i) => `${i.id}:${i.name}`).join("|");
  useEffect(() => {
    if (!ready || !key) return;
    let cancelled = false;
    const now = Date.now();
    const targets = key.split("|").map((part) => part.split(/:(.*)/s) as [string, string]);
    void Promise.all(targets.map(async ([id, name]) => [id, (await checkFor(name, now)).category] as const)).then(
      (checked) =>
        !cancelled &&
        setFound(new Map(checked.filter((c): c is readonly [string, string] => typeof c[1] === "string"))),
    );
    return () => {
      cancelled = true;
    };
  }, [key, ready]);
  return found;
}
