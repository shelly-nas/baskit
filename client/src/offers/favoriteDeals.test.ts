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

it("leaves out a favorite whose search fails", async () => {
  fakeBackend({ fail: { "GET discounts/search.*": [502, "x"] } });
  expect(await favoriteDeals([milk])).toEqual([]);
});
