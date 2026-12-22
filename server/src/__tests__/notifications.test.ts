import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { client, dbContext, resetDatabase, signUp, startServer, TestServer } from "./helpers";
import { config } from "../config";
import { message } from "../notifications/digest";
import { notifyAll, useSender, type Subscription } from "../notifications/notifier";
import type { Scraper, ScraperProduct } from "../notifications/scraper";

let server: TestServer;

before(async () => {
  server = await startServer();
});
after(async () => {
  useSender(null);
  await server.close();
  await dbContext.pool.end();
});
beforeEach(resetDatabase);

const device = (n = 1) => ({
  endpoint: `https://push.example.com/send/${n}`,
  keys: { p256dh: "BPublicKeyOfTheBrowser", auth: "secret" },
});

/** Pushes the fake push service received. */
let sent: { endpoint: string; payload: any }[] = [];
beforeEach(() => {
  sent = [];
  useSender(async (subscription: Subscription, payload: string) => {
    if (subscription.endpoint.endsWith("/gone")) throw Object.assign(new Error("Gone"), { statusCode: 410 });
    sent.push({ endpoint: subscription.endpoint, payload: JSON.parse(payload) });
  });
});

const ah = { key: "albert-heijn", name: "Albert Heijn" };
const jumbo = { key: "jumbo", name: "Jumbo" };
const kruidvat = { key: "kruidvat", name: "Kruidvat" };
const onOffer = (id: number, name: string, supermarket: { key: string; name: string }, end = "2099-01-07") =>
  ({ id, name, supermarket, discount: { expireDate: end } }) as ScraperProduct;

/** A scraper with fixed offers; search filters by name and store like the real one. */
function fakeScraper(offers: ScraperProduct[], products: Record<number, ScraperProduct> = {}, storesUpdated = "2026-12-07T06:00:00Z"): Scraper {
  return {
    async search(name, stores) {
      return offers.filter((o) => o.name.toLowerCase().includes(name.toLowerCase()) && stores.includes(o.supermarket.key));
    },
    async product(id) {
      return products[id] ?? null;
    },
    async stores() {
      return [ah, jumbo, kruidvat].map((s) => ({ ...s, lastUpdated: storesUpdated }));
    },
  };
}

const morning = new Date(2026, 11, 8, 9, 0);
const nextMorning = new Date(2026, 11, 9, 9, 0);

test("settings: defaults, saved and validated", async () => {
  const user = await signUp(server.url, "a@b.nl");
  const initial = await user.call("GET", "/notifications");
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body, { public_key: config.push.publicKey, stores: [], favorites: true, new_offers: false });

  const saved = await user.call("PUT", "/notifications", { stores: ["jumbo", "kruidvat", "jumbo"], favorites: false, new_offers: true });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body.stores, ["jumbo", "kruidvat"]);
  assert.deepEqual((await user.call("GET", "/notifications")).body.new_offers, true);

  for (const bad of [
    { stores: "jumbo", favorites: true, new_offers: true },
    { stores: ["Jumbo!"], favorites: true, new_offers: true },
    { stores: [], favorites: "yes", new_offers: true },
    { stores: [] },
  ]) {
    assert.equal((await user.call("PUT", "/notifications", bad)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await client(server.url).call("GET", "/notifications")).status, 401);
});

test("devices: added, moved to whoever signs in, removed", async () => {
  const a = await signUp(server.url, "a@b.nl");
  const b = await signUp(server.url, "b@b.nl");
  assert.equal((await a.call("POST", "/notifications/devices", device())).status, 201);
  // Again (the app asks on every start): no duplicate.
  assert.equal((await a.call("POST", "/notifications/devices", device())).status, 201);
  // The same browser, now signed in as b.
  assert.equal((await b.call("POST", "/notifications/devices", device())).status, 201);
  const rows = await dbContext.query("SELECT user_id FROM push_subscriptions");
  assert.equal(rows.rows.length, 1);

  // a cannot remove b's device; b can.
  await a.call("DELETE", "/notifications/devices", { endpoint: device().endpoint });
  assert.equal((await dbContext.query("SELECT 1 FROM push_subscriptions")).rows.length, 1);
  assert.equal((await b.call("DELETE", "/notifications/devices", { endpoint: device().endpoint })).status, 204);
  assert.equal((await dbContext.query("SELECT 1 FROM push_subscriptions")).rows.length, 0);

  assert.equal((await a.call("POST", "/notifications/devices", { ...device(), endpoint: "http://x" })).status, 400);
  assert.equal((await a.call("POST", "/notifications/devices", { endpoint: device().endpoint })).status, 400);
});

test("a test notification needs push set up and a device", async () => {
  const user = await signUp(server.url, "a@b.nl");
  const saved = { ...config.push };
  try {
    config.push.publicKey = null;
    assert.equal((await user.call("POST", "/notifications/test")).status, 503);
    config.push.publicKey = "public";
    config.push.privateKey = "private";
    assert.equal((await user.call("POST", "/notifications/test")).status, 409);
    await user.call("POST", "/notifications/devices", device());
    const ok = await user.call("POST", "/notifications/test");
    assert.equal(ok.status, 200);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].payload.body, "Notifications work on this device.");
  } finally {
    Object.assign(config.push, saved);
  }
});

test("favorites newly on offer at my stores: one notification a day, each offer once", async () => {
  const user = await signUp(server.url, "a@b.nl");
  await user.call("POST", "/favorites", { name: "Pindakaas" });
  await user.call("POST", "/favorites", { name: "Calvé pindakaas", product: { id: 7, ...{ supermarket_key: "albert-heijn", supermarket_name: "Albert Heijn" } } });
  await user.call("POST", "/favorites", { name: "Shampoo", product: { id: 9, supermarket_key: "kruidvat", supermarket_name: "Kruidvat" } });
  await user.call("PUT", "/notifications", { stores: ["albert-heijn", "jumbo"], favorites: true, new_offers: false });
  await user.call("POST", "/notifications/devices", device());

  const offers = [onOffer(1, "Pindakaas naturel", jumbo), onOffer(2, "Pindakaas", ah), onOffer(3, "Pindakaas extra", kruidvat)];
  const products = {
    7: { ...onOffer(7, "Calvé pindakaas", ah), currentDiscount: { expireDate: "2099-01-07", active: true } },
    // Kruidvat is not one of the chosen stores; the same shampoo at Jumbo is.
    9: {
      ...onOffer(9, "Shampoo", kruidvat),
      currentDiscount: { expireDate: "2099-01-07", active: true },
      sameProduct: [onOffer(19, "Shampoo 250ml", jumbo), { ...onOffer(29, "Shampoo", ah), discount: null }],
    },
  };
  const scraper = fakeScraper(offers, products);

  // Before 8 nothing goes out.
  assert.equal(await notifyAll(new Date(2026, 11, 8, 7, 59), scraper), 0);
  assert.equal(await notifyAll(morning, scraper), 1);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].payload, {
    title: "Your favorites are on offer",
    body: "On offer: Pindakaas (Jumbo and Albert Heijn), Calvé pindakaas (Albert Heijn), Shampoo (Jumbo).",
    url: "/favorites",
  });

  // Same day, a new offer: it waits for tomorrow.
  const more = fakeScraper([...offers, onOffer(4, "Pindakaas crunchy", jumbo)], products);
  assert.equal(await notifyAll(new Date(2026, 11, 8, 15, 0), more), 0);
  // Next day: only the new one.
  assert.equal(await notifyAll(nextMorning, more), 1);
  assert.equal(sent[1].payload.body, "On offer: Pindakaas (Jumbo).");
  // Nothing new the day after: no notification.
  assert.equal(await notifyAll(new Date(2026, 11, 10, 9, 0), more), 0);
  assert.equal(sent.length, 2);
});

test("new offers at my stores, and a device that is gone is forgotten", async () => {
  const user = await signUp(server.url, "a@b.nl");
  await user.call("PUT", "/notifications", { stores: ["kruidvat", "jumbo"], favorites: true, new_offers: true });
  await user.call("POST", "/notifications/devices", device(1));
  await user.call("POST", "/notifications/devices", { ...device(), endpoint: "https://push.example.com/gone" });

  assert.equal(await notifyAll(morning, fakeScraper([])), 1);
  assert.deepEqual(sent.map((s) => s.payload), [{ title: "New offers", body: "New offers at Jumbo and Kruidvat.", url: "/offers" }]);
  assert.deepEqual(
    (await dbContext.query("SELECT endpoint FROM push_subscriptions")).rows.map((r) => r.endpoint),
    [device(1).endpoint]
  );
  // The same offers the next day: told already.
  assert.equal(await notifyAll(nextMorning, fakeScraper([])), 0);
  // New offers again.
  assert.equal(await notifyAll(nextMorning, fakeScraper([], {}, "2026-12-09T06:00:00Z")), 1);
});

test("no notification without stores, switches or a device", async () => {
  const a = await signUp(server.url, "a@b.nl");
  await a.call("POST", "/notifications/devices", device(1));
  await a.call("PUT", "/notifications", { stores: [], favorites: true, new_offers: true });
  const b = await signUp(server.url, "b@b.nl");
  await b.call("POST", "/notifications/devices", device(2));
  await b.call("PUT", "/notifications", { stores: ["jumbo"], favorites: false, new_offers: false });
  const c = await signUp(server.url, "c@b.nl");
  await c.call("PUT", "/notifications", { stores: ["jumbo"], favorites: true, new_offers: true });
  assert.equal(await notifyAll(morning, fakeScraper([])), 0);
  assert.equal(sent.length, 0);
});

test("the message keeps long news short", () => {
  const offers = ["A", "B", "C", "D", "E"].map((name, i) => ({ kind: "offer" as const, key: `${i}`, favorite: name, store: "Jumbo" }));
  const stores = ["Jumbo", "Etos"].map((store) => ({ kind: "store" as const, key: store, store }));
  assert.equal(
    message([...offers, ...stores]).body,
    "On offer: A (Jumbo), B (Jumbo), C (Jumbo) and 2 more favorites. New offers at Jumbo and Etos."
  );
});
