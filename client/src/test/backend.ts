import { vi } from "vitest";
import type { Favorite, ListItem, ShoppingList } from "../lists/types";
import { anna, storeSignIn } from "./api";

const now = "2026-11-29T10:00:00.000Z";

export function item(name: string, extra: Partial<ListItem> = {}): ListItem {
  return {
    id: `i-${name}`,
    name,
    quantity: null,
    category: null,
    is_completed: false,
    offer: null,
    created_at: now,
    ...extra,
  };
}

/** A raw search item: on offer with a discount, else at its regular price. */
export function rawOffer(name: string, onOffer = true, extra: Record<string, unknown> = {}) {
  return {
    id: name.length,
    name,
    category: "Zuivel",
    baskitCategory: "dairy",
    supermarket: { key: "albert-heijn", name: "Albert Heijn" },
    productUrl: "https://www.ah.nl/p",
    price: 2.49,
    discount: onOffer
      ? {
          originalPrice: 2.49,
          discountPrice: 1.99,
          unitPrice: "€1,99 per liter",
          specialDiscount: "2e halve prijs | Alle melk",
          discountPercentage: 20,
          expireDate: "2099-01-01T00:00:00Z",
        }
      : null,
    ...extra,
  };
}

export function list(name: string, items: ListItem[] = [], extra: Partial<ShoppingList> = {}): ShoppingList {
  return {
    id: `l-${name}`,
    name,
    is_shared: false,
    created_at: now,
    updated_at: now,
    role: "owner",
    owner: { id: anna.id, display_name: anna.display_name, email: anna.email },
    members: [],
    items,
    ...extra,
  };
}

type Options = {
  lists?: ShoppingList[];
  favorites?: Favorite[];
  suggestions?: string[];
  /** Raw search items of the supermarket-scraper API. */
  offers?: unknown[];
  /** Product details of the supermarket-scraper API, by product id. */
  products?: Record<number, unknown>;
  /** The stores of GET discounts/supermarkets; Albert Heijn and Jumbo by default. */
  supermarkets?: unknown[];
  /** Store levels ("usual", "never"); every other store is "sometimes". */
  levels?: Record<string, string>;
  /** When the user last opened Offers (GET news); now by default. */
  offersSeenAt?: string;
  /** Names GET discounts/check-name (and POST discounts/lookup) does not find, with the suggestion it gives. */
  unknown?: Record<string, string | null>;
  /** The Baskit category the catalog gives a found name (check-name and lookup), by lower-case name. */
  categories?: Record<string, string>;
  /** Answer a request with an error instead: "METHOD path-regex" -> [status, message]. */
  fail?: Record<string, [number, string]>;
};

/**
 * A fake Baskit server that keeps lists and favorites in memory, so a test
 * can go through a whole flow. Signs Anna in.
 */
export function fakeBackend(options: Options = {}) {
  storeSignIn();
  const state = {
    lists: structuredClone(options.lists ?? []),
    favorites: structuredClone(options.favorites ?? []),
    users: [{ id: "u2", display_name: "Bram", email: "bram@baskit.demo" }],
    levels: structuredClone(options.levels ?? {}),
    offersSeenAt: options.offersSeenAt ?? new Date().toISOString(),
    /** True: every request fails as without a connection. */
    offline: false,
  };
  const reply = (status: number, body?: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body ?? {}), { status });
  const find = (id: string) => state.lists.find((l) => l.id === id);
  // The supermarket-scraper: every word of q in the name, on offer (or also in the catalog), at the given stores.
  const search = (q: string, stores: string[] | undefined, catalog: boolean) =>
    ((options.offers ?? []) as { name: string; discount?: unknown; supermarket: { key: string } }[]).filter(
      (o) =>
        q
          .toLowerCase()
          .split(" ")
          .every((word) => o.name.toLowerCase().includes(word)) &&
        (catalog || o.discount) &&
        (!stores || stores.includes(o.supermarket.key)),
    );
  const checkName = (q: string) => {
    const unknown = options.unknown ?? {};
    const key = q.toLowerCase();
    return key in unknown
      ? { found: false, suggestion: unknown[key], category: null }
      : { found: true, suggestion: null, category: options.categories?.[key] ?? null };
  };

  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    if (state.offline) throw new TypeError("Failed to fetch");
    const method = init.method ?? "GET";
    const path = url.replace(/^\/api\//, "");
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    for (const [key, [status, error]] of Object.entries(options.fail ?? {})) {
      const [m, pattern] = key.split(" ");
      if (m === method && new RegExp(`^${pattern}$`).test(path)) return reply(status, { error });
    }
    let m: RegExpMatchArray | null;
    if (method === "GET" && path === "auth/me") return reply(200, anna);
    if (method === "GET" && path === "lists") return reply(200, state.lists);
    if (method === "POST" && path === "lists") {
      const created = list(body.name, [], { id: body.id });
      state.lists.unshift(created);
      return reply(201, created);
    }
    if (method === "PUT" && path === "lists/order") {
      const ids = (body as { ids: string[] }).ids;
      const at = (l: ShoppingList) => (ids.includes(l.id) ? ids.indexOf(l.id) : -1);
      state.lists.sort((a, b) => at(a) - at(b));
      return reply(204);
    }
    if ((m = path.match(/^lists\/([^/]+)$/))) {
      const l = find(m[1]);
      if (!l) return reply(404, { error: "List not found" });
      if (method === "PATCH") {
        l.name = body.name;
        return reply(200, l);
      }
      if (method === "DELETE") {
        state.lists = state.lists.filter((x) => x !== l);
        return reply(204);
      }
    }
    if ((m = path.match(/^lists\/([^/]+)\/items$/)) && method === "POST") {
      const added = item(body.name, {
        id: body.id,
        category: body.category ?? null,
        offer: body.offer ?? null,
        quantity: body.quantity ?? null,
      });
      find(m[1])!.items.push(added);
      return reply(201, added);
    }
    if ((m = path.match(/^lists\/([^/]+)\/items\/([^/]+)$/))) {
      const l = find(m[1]);
      if (!l) return reply(404, { error: "List not found" });
      const it = l.items.find((i) => i.id === m![2]);
      if (method === "PATCH") {
        Object.assign(it!, body);
        return reply(200, it);
      }
      l.items = l.items.filter((i) => i !== it);
      return reply(204);
    }
    if ((m = path.match(/^lists\/([^/]+)\/members$/))) {
      const l = find(m[1])!;
      const user = state.users.find((u) => u.email === body.email);
      if (!user) return reply(404, { error: `${body.email} has no Baskit account yet. Ask them to create one, then share again.` });
      l.members.push(user);
      l.is_shared = true;
      return reply(200, l);
    }
    if ((m = path.match(/^lists\/([^/]+)\/seen$/)) && method === "POST") {
      const l = find(m[1]);
      if (l) {
        l.is_new = false;
        l.added_by_name = null;
      }
      return reply(204);
    }
    if ((m = path.match(/^lists\/([^/]+)\/members\/([^/]+)$/))) {
      const l = find(m[1])!;
      if (m[2] === "me") state.lists = state.lists.filter((x) => x !== l);
      else l.members = l.members.filter((u) => u.id !== m![2]);
      return reply(204);
    }
    if (path.startsWith("discounts/search")) {
      const params = new URLSearchParams(path.split("?")[1]);
      const matching = search(params.get("q") ?? "", params.get("supermarket")?.split(","), params.get("scope") === "all");
      const offset = Number(params.get("offset") ?? 0);
      const limit = Number(params.get("limit") ?? 25);
      return reply(200, { items: matching.slice(offset, offset + limit), total: matching.length, offset });
    }
    if (path.startsWith("discounts/check-name")) {
      const q = new URLSearchParams(path.split("?")[1]).get("q")!;
      return reply(200, { query: q, ...checkName(q) });
    }
    if (path === "discounts/lookup" && method === "POST") {
      const stores = body.supermarkets?.length ? body.supermarkets : undefined;
      const results = [...new Set<string>(body.names.map((n: string) => n.trim()))].map((name) => {
        const items = search(name, stores, false).slice(0, body.limit ?? 10);
        const check = !body.check
          ? { found: null, suggestion: null, category: null }
          : items.length
            ? { found: true, suggestion: null, category: options.categories?.[name.toLowerCase()] ?? null }
            : checkName(name);
        return { name, items, ...check };
      });
      return reply(200, { results });
    }
    if (path === "discounts/supermarkets" && options.supermarkets) return reply(200, options.supermarkets);
    if (path === "discounts/supermarkets")
      return reply(200, [
        { key: "albert-heijn", name: "Albert Heijn" },
        { key: "jumbo", name: "Jumbo" },
      ]);
    if (path.startsWith("discounts/baskit-categories"))
      return reply(200, [{ key: "dairy", name: "Dairy and eggs", count: 3 }]);
    if ((m = path.match(/^discounts\/products\/(\d+)$/))) {
      const product = options.products?.[Number(m[1])];
      return product ? reply(200, product) : reply(404, { error: "Product not found" });
    }
    if (path.startsWith("items/suggestions")) {
      const q = new URLSearchParams(path.split("?")[1]).get("q")!.toLowerCase();
      return reply(
        200,
        (options.suggestions ?? [])
          .filter((s) => s.toLowerCase().includes(q))
          .map((name) => ({ name, times_added: 1 })),
      );
    }
    if (path === "news" && method === "GET") return reply(200, { offers_seen_at: state.offersSeenAt });
    if (path === "news/offers-seen" && method === "POST") {
      state.offersSeenAt = new Date().toISOString();
      return reply(200, { offers_seen_at: state.offersSeenAt });
    }
    if (path === "stores" && method === "GET") return reply(200, { levels: state.levels });
    if (path === "stores" && method === "PUT") {
      state.levels = Object.fromEntries(
        Object.entries(body.levels as Record<string, string>).filter(([, l]) => l !== "sometimes"),
      );
      return reply(200, { levels: state.levels });
    }
    if (path === "favorites" && method === "GET") return reply(200, state.favorites);
    if (path === "favorites" && method === "POST") {
      const product = body.product ?? null;
      if (product && state.favorites.some((f) => f.product?.id === product.id))
        return reply(409, { error: `${body.name} at ${product.supermarket_name} is already a favorite` });
      if (!product && state.favorites.some((f) => !f.product && f.name.toLowerCase() === body.name.toLowerCase()))
        return reply(409, { error: `${body.name} is already a favorite` });
      const created = { id: body.id, name: body.name, quantity: null, created_at: now, product };
      state.favorites.push(created);
      return reply(201, created);
    }
    if ((m = path.match(/^favorites\/(.+)$/)) && method === "PATCH") {
      const favorite = state.favorites.find((f) => f.id === m![1]);
      if (!favorite) return reply(404, { error: "Favorite not found" });
      const clash = state.favorites.find(
        (f) => f.id !== favorite.id && !f.product && !favorite.product && f.name.toLowerCase() === body.name.toLowerCase(),
      );
      if (clash) return reply(409, { error: `${clash.name} is already a favorite` });
      favorite.name = body.name;
      return reply(200, favorite);
    }
    if ((m = path.match(/^favorites\/(.+)$/)) && method === "DELETE") {
      state.favorites = state.favorites.filter((f) => f.id !== m![1]);
      return reply(204);
    }
    throw new Error(`No fake route for ${method} ${path}`);
  });
  vi.stubGlobal("fetch", fetch);
  return { fetch, state };
}
