import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { client, dbContext, resetDatabase, signUp, startServer, TestServer } from "./helpers";

let server: TestServer;

before(async () => {
  server = await startServer();
});
after(async () => {
  await server.close();
  await dbContext.pool.end();
});
beforeEach(resetDatabase);

test("add, list and remove favorites", async () => {
  const user = await signUp(server.url, "a@b.nl");
  const id = crypto.randomUUID();
  const created = await user.call("POST", "/favorites", { id, name: " Melk ", quantity: "2" });
  assert.equal(created.status, 201);
  assert.deepEqual(
    { id: created.body.id, name: created.body.name, quantity: created.body.quantity },
    { id, name: "Melk", quantity: "2" }
  );
  // Retried create (offline queue): same favorite, no duplicate.
  assert.equal((await user.call("POST", "/favorites", { id, name: "Melk" })).status, 201);
  await user.call("POST", "/favorites", { name: "Brood" });

  const all = await user.call("GET", "/favorites");
  assert.deepEqual(all.body.map((f: { name: string }) => f.name), ["Brood", "Melk"]);

  assert.equal((await user.call("DELETE", `/favorites/${id}`)).status, 204);
  assert.deepEqual((await user.call("GET", "/favorites")).body.map((f: { name: string }) => f.name), ["Brood"]);
  // Deleting again is fine (also from an offline queue).
  assert.equal((await user.call("DELETE", `/favorites/${id}`)).status, 204);
});

test("one favorite per name, in any case", async () => {
  const user = await signUp(server.url, "a@b.nl");
  assert.equal((await user.call("POST", "/favorites", { name: "Melk" })).status, 201);
  const again = await user.call("POST", "/favorites", { name: "melk" });
  assert.equal(again.status, 409);
  assert.equal(again.body.error, "Melk is already a favorite");

  // At the same time: one gets it, the other a clear answer.
  const both = await Promise.all([
    user.call("POST", "/favorites", { name: "Brood" }),
    user.call("POST", "/favorites", { name: "brood" }),
  ]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
});

test("favorites are private and validated", async () => {
  const a = await signUp(server.url, "a@b.nl");
  const b = await signUp(server.url, "b@b.nl");
  const fav = (await a.call("POST", "/favorites", { name: "Kaas" })).body;

  assert.deepEqual((await b.call("GET", "/favorites")).body, []);
  assert.equal((await b.call("DELETE", `/favorites/${fav.id}`)).status, 204);
  assert.equal((await a.call("GET", "/favorites")).body.length, 1);

  assert.equal((await client(server.url).call("GET", "/favorites")).status, 401);
  assert.equal((await a.call("POST", "/favorites", { name: "  " })).status, 400);
  assert.equal((await a.call("POST", "/favorites", { name: "x".repeat(256) })).status, 400);
  assert.equal((await a.call("POST", "/favorites", { id: "nope", name: "x" })).status, 400);
  assert.equal((await a.call("DELETE", "/favorites/nope")).status, 400);
});

test("a favorite for one product at one store, next to the favorite for any store", async () => {
  const user = await signUp(server.url, "a@b.nl");
  const product = { id: 42, supermarket_key: "albert-heijn", supermarket_name: "Albert Heijn" };
  const generic = await user.call("POST", "/favorites", { name: "Pindakaas" });
  assert.equal(generic.status, 201);
  assert.equal(generic.body.product, null);

  // The same name as a product favorite is a different favorite.
  const specific = await user.call("POST", "/favorites", { name: "Pindakaas", product });
  assert.equal(specific.status, 201);
  assert.deepEqual(specific.body.product, product);

  // One favorite per product; the same product under another name too.
  const again = await user.call("POST", "/favorites", { name: "AH pindakaas", product });
  assert.equal(again.status, 409);
  assert.equal(again.body.error, "Pindakaas at Albert Heijn is already a favorite");
  // The same name at another store is fine.
  const jumbo = { id: 7, supermarket_key: "jumbo", supermarket_name: "Jumbo" };
  assert.equal((await user.call("POST", "/favorites", { name: "Pindakaas", product: jumbo })).status, 201);
  // And the generic one stays one per name.
  assert.equal((await user.call("POST", "/favorites", { name: "pindakaas" })).status, 409);

  const all = (await user.call("GET", "/favorites")).body;
  assert.deepEqual(
    all.map((f: { name: string; product: { supermarket_key: string } | null }) => [f.name, f.product?.supermarket_key ?? null]),
    [
      ["Pindakaas", null],
      ["Pindakaas", "albert-heijn"],
      ["Pindakaas", "jumbo"],
    ]
  );

  for (const bad of [
    { id: "42", supermarket_key: "ah", supermarket_name: "AH" },
    { id: 0, supermarket_key: "ah", supermarket_name: "AH" },
    { id: 1, supermarket_key: "", supermarket_name: "AH" },
    { id: 1, supermarket_key: "ah" },
  ]) {
    assert.equal((await user.call("POST", "/favorites", { name: "x", product: bad })).status, 400, JSON.stringify(bad));
  }
});

test("rename a favorite, one name per favorite by name, only your own", async () => {
  const user = await signUp(server.url, "a@b.nl");
  const other = await signUp(server.url, "c@d.nl");
  const pinda = (await user.call("POST", "/favorites", { name: "Pindakaas" })).body;
  await user.call("POST", "/favorites", { name: "Melk" });
  const product = (
    await user.call("POST", "/favorites", { name: "Calvé", product: { id: 7, supermarket_key: "jumbo", supermarket_name: "Jumbo" } })
  ).body;

  const renamed = await user.call("PATCH", `/favorites/${pinda.id}`, { name: " Pindakaas crunchy " });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, "Pindakaas crunchy");
  assert.equal(renamed.body.product, null);

  const clash = await user.call("PATCH", `/favorites/${pinda.id}`, { name: "MELK" });
  assert.equal(clash.status, 409);
  assert.equal(clash.body.error, "Melk is already a favorite");
  // A product favorite is matched by its product: its name may be anything.
  const label = await user.call("PATCH", `/favorites/${product.id}`, { name: "Melk" });
  assert.equal(label.status, 200);
  assert.deepEqual(label.body.product, { id: 7, supermarket_key: "jumbo", supermarket_name: "Jumbo" });

  assert.equal((await user.call("PATCH", `/favorites/${pinda.id}`, { name: " " })).status, 400);
  assert.equal((await other.call("PATCH", `/favorites/${pinda.id}`, { name: "Mine" })).status, 404);
  assert.equal((await user.call("PATCH", `/favorites/${crypto.randomUUID()}`, { name: "Gone" })).status, 404);
  assert.deepEqual((await user.call("GET", "/favorites")).body.map((f: { name: string }) => f.name), ["Melk", "Melk", "Pindakaas crunchy"]);
});
