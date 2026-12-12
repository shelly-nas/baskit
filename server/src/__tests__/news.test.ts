import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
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

test("offers seen: now on the first ask, moved on when Offers is opened", async () => {
  const user = await signUp(server.url, "a@b.nl");
  const first = (await user.call("GET", "/news")).body.offers_seen_at;
  assert.ok(Date.now() - new Date(first).getTime() < 60_000);
  // Asking again keeps it.
  assert.equal((await user.call("GET", "/news")).body.offers_seen_at, first);
  await new Promise((r) => setTimeout(r, 20));
  const seen = (await user.call("POST", "/news/offers-seen")).body.offers_seen_at;
  assert.ok(new Date(seen) > new Date(first));
  assert.equal((await user.call("GET", "/news")).body.offers_seen_at, seen);
  assert.equal((await client(server.url).call("GET", "/news")).status, 401);
});
