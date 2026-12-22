import { fakeBackend, rawOffer } from "../test/backend";
import { clearFavoriteDeals, favoriteDeals, MAX_AGE_MS } from "./favoriteDeals";

const milk = { id: "f1", name: "Melk", quantity: null, created_at: "" };
const soap = { id: "f2", name: "Zeep", quantity: null, created_at: "" };

beforeEach(clearFavoriteDeals);

it("finds a favorite on offer and keeps the answer for a while", async () => {
  const { fetch } = fakeBackend({ offers: [rawOffer("Melk"), rawOffer("Zeep", false)] });
  const deals = await favoriteDeals([milk, soap], [], 0);
  expect(deals.map((d) => [d.favorite.name, d.offer.name])).toEqual([["Melk", "Melk"]]);
  expect(deals[0].offers.map((o) => o.name)).toEqual(["Melk"]);
  const calls = fetch.mock.calls.length;
  await favoriteDeals([milk, soap], [], MAX_AGE_MS - 1);
  expect(fetch.mock.calls.length).toBe(calls);
  await favoriteDeals([milk, soap], [], MAX_AGE_MS);
  expect(fetch.mock.calls.length).toBeGreaterThan(calls);
});

it("looks up every name in one request, the biggest discount first", async () => {
  const { fetch } = fakeBackend({ offers: [rawOffer("Melk"), rawOffer("Zeep")] });
  const deals = await favoriteDeals([milk, soap, { ...milk, id: "f3" }], ["albert-heijn"]);
  expect(deals.map((d) => d.favorite.id)).toEqual(["f1", "f2", "f3"]);
  const calls = fetch.mock.calls.filter(([url]) => String(url).startsWith("/api/discounts/"));
  expect(calls).toHaveLength(1);
  expect(JSON.parse(String((calls[0][1] as RequestInit).body))).toEqual({
    names: ["Melk", "Zeep"],
    supermarkets: ["albert-heijn"],
    sort: "discount",
    limit: 5,
    check: false,
  });
});

it("shares one answer between screens that ask at the same time", async () => {
  const { fetch } = fakeBackend({ offers: [rawOffer("Melk")] });
  const [a, b] = await Promise.all([favoriteDeals([milk], [], 0), favoriteDeals([milk], [], 1)]);
  expect(a).toBe(b);
  expect(fetch.mock.calls.filter(([url]) => String(url).startsWith("/api/discounts/"))).toHaveLength(1);
});

it("searches each name on its own when the lookup fails", async () => {
  const { fetch } = fakeBackend({ offers: [rawOffer("Melk")], fail: { "POST discounts/lookup": [502, "x"] } });
  expect((await favoriteDeals([milk], ["albert-heijn"])).map((d) => d.offer.name)).toEqual(["Melk"]);
  expect(fetch).toHaveBeenCalledWith("/api/discounts/search?sort=discount&limit=5&offset=0&q=Melk&supermarket=albert-heijn", undefined);
});

it("leaves out a favorite whose lookup and search fail", async () => {
  fakeBackend({ offers: [rawOffer("Melk")], fail: { "POST discounts/lookup": [502, "x"], "GET discounts/search.*": [502, "x"] } });
  expect(await favoriteDeals([milk])).toEqual([]);
});

it("finds a product favorite on offer at every shown store that sells it, not at a store set to Never", async () => {
  const ah = { id: 101, supermarket_key: "albert-heijn", supermarket_name: "Albert Heijn" };
  const same = (key: string, name: string, onOffer: boolean, price: number) =>
    rawOffer("Calvé pindakaas", onOffer, { id: price * 100, supermarket: { key, name }, discount: onOffer ? { discountPrice: price } : null });
  fakeBackend({
    products: {
      101: {
        ...rawOffer("Calvé pindakaas", false, { id: 101 }),
        currentDiscount: { discountPrice: 2.99 },
        sameProduct: [same("jumbo", "Jumbo", true, 2.49), same("dirk", "Dirk", true, 1.99), same("plus", "PLUS", false, 3)],
      },
    },
  });
  const deals = await favoriteDeals([{ ...milk, name: "Calvé pindakaas", product: ah }], ["albert-heijn", "jumbo", "plus"]);
  expect(deals[0].offers.map((o) => [o.supermarket.name, o.price])).toEqual([
    ["Jumbo", 2.49],
    ["Albert Heijn", 2.99],
  ]);
});
