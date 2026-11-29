import { fakeServer } from "../test/api";
import { api, ApiError, setToken, setUnauthorizedHandler } from "./api";

/** The error a call rejects with. */
const failure = (call: Promise<unknown>) => call.then(() => { throw new Error("did not fail"); }, (e: ApiError) => e);

afterEach(() => {
  setToken(null);
  setUnauthorizedHandler(null);
});

describe("api", () => {
  it("sends JSON with the token and returns the reply", async () => {
    const fetch = fakeServer({ "POST lists": { status: 201, body: { id: "l1" } } });
    setToken("t1");
    await expect(api("POST", "lists", { name: "Week" })).resolves.toEqual({ id: "l1" });
    const init = fetch.mock.calls[0][1]!;
    expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: "Bearer t1" });
    expect(init.body).toBe('{"name":"Week"}');
  });

  it("returns nothing for 204", async () => {
    fakeServer({ "DELETE auth/me": { status: 204 } });
    await expect(api("DELETE", "auth/me")).resolves.toBeUndefined();
  });

  it("throws the server's message", async () => {
    fakeServer({ "POST auth/login": { status: 401, body: { error: "Email or password is incorrect" } } });
    const error = await failure(api("POST", "auth/login", {}));
    expect(error).toBeInstanceOf(ApiError);
    expect(error.message).toBe("Email or password is incorrect");
    expect(error.status).toBe(401);
    expect(error.isOffline).toBe(false);
  });

  it("falls back to a general message when the reply has none", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("oops", { status: 502 })));
    const error = await failure(api("GET", "auth/me"));
    expect(error.message).toBe("Something went wrong (502)");
    expect(error.isOffline).toBe(true);
  });

  it("reports a missing connection as status 0", async () => {
    fakeServer({ "GET auth/me": "offline" });
    const error = await failure(api("GET", "auth/me"));
    expect(error.status).toBe(0);
    expect(error.isOffline).toBe(true);
  });

  it("calls the unauthorized handler when a token is refused", async () => {
    fakeServer({ "GET auth/me": { status: 401, body: { error: "Sign in again" } } });
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    await api("GET", "auth/me").catch(() => {});
    expect(handler).not.toHaveBeenCalled(); // no token: nothing to forget
    setToken("old");
    await api("GET", "auth/me").catch(() => {});
    expect(handler).toHaveBeenCalledOnce();
  });
});
