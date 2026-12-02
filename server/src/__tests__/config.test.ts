import { test } from "node:test";
import assert from "node:assert/strict";
import { appVersion, config, positiveInt } from "../config";

test("positiveInt uses the default when the variable is not set", () => {
  assert.equal(positiveInt("AUTH_RATE_LIMIT", undefined, 20), 20);
  assert.equal(positiveInt("AUTH_RATE_LIMIT", "", 20), 20);
});

test("positiveInt reads a whole number", () => {
  assert.equal(positiveInt("AUTH_RATE_LIMIT", "1000", 20), 1000);
});

// A typo must not silently switch the sign-in limit off (NaN never exceeds).
test("positiveInt refuses anything but a positive whole number", () => {
  for (const value of ["abc", "0", "-5", "1.5", "10x"]) {
    assert.throws(() => positiveInt("AUTH_RATE_LIMIT", value, 20), /AUTH_RATE_LIMIT/);
  }
});

test("appVersion shortens a commit and falls back to the package version", () => {
  assert.equal(appVersion("f1c5b4e0123456789abcdef0123456789abcdef0", "1.0.0"), "f1c5b4e");
  assert.equal(appVersion("acc-test", "1.0.0"), "acc-test");
  assert.equal(appVersion(undefined, "1.0.0"), "1.0.0");
  assert.equal(appVersion("  ", "1.0.0"), "1.0.0");
  // Without APP_VERSION the server reports its package.json version.
  if (!process.env.APP_VERSION) assert.equal(config.version, "1.0.0");
});
