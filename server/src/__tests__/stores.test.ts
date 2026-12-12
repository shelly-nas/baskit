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

test("store levels: sometimes by default, saved, replaced and validated", async () => {
  const user = await signUp(server.url, "a@b.nl");
  assert.deepEqual((await user.call("GET", "/stores")).body, { levels: {} });

  const saved = await user.call("PUT", "/stores", { levels: { jumbo: "usual", lidl: "never", plus: "sometimes" } });
  assert.equal(saved.status, 200);
  // "sometimes" is the default, so it is not kept.
  assert.deepEqual(saved.body, { levels: { jumbo: "usual", lidl: "never" } });

  await user.call("PUT", "/stores", { levels: { aldi: "never" } });
  assert.deepEqual((await user.call("GET", "/stores")).body, { levels: { aldi: "never" } });

  assert.equal((await user.call("PUT", "/stores", { levels: { jumbo: "always" } })).status, 400);
  assert.equal((await user.call("PUT", "/stores", { levels: { "Not A Key": "usual" } })).status, 400);
  assert.equal((await user.call("PUT", "/stores", { levels: ["jumbo"] })).status, 400);

  // Per user.
  const other = await signUp(server.url, "c@d.nl");
  assert.deepEqual((await other.call("GET", "/stores")).body, { levels: {} });
  assert.equal((await client(server.url).call("GET", "/stores")).status, 401);
});
