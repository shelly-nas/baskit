import { vi } from "vitest";

export type Reply = { status?: number; body?: unknown } | "offline";
type Handler = (body: any, init: RequestInit) => Reply;

/**
 * A fake Baskit server: routes like "POST auth/login" map to a reply. Returns
 * the fetch mock, so a test can check what was sent.
 */
export function fakeServer(routes: Record<string, Reply | Handler>) {
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? "GET"} ${url.replace(/^\/api\//, "")}`;
    const route = routes[key];
    if (route === undefined) throw new Error(`No fake route for ${key}`);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const reply = typeof route === "function" ? route(body, init) : route;
    if (reply === "offline") throw new TypeError("Failed to fetch");
    const status = reply.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(reply.body ?? {}), { status });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

export const anna = { id: "u1", email: "anna@baskit.demo", display_name: "Anna de Vries", role: "user" as const };

/** Store a sign-in the way the app (and the Flutter app before it) keeps it. */
export function storeSignIn(user: object = anna, token = "stored-token") {
  localStorage.setItem("flutter.baskit.auth.token", JSON.stringify(token));
  localStorage.setItem("flutter.baskit.auth.user", JSON.stringify(JSON.stringify(user)));
}
