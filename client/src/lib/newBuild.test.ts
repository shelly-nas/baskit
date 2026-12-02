import { entryScript, isNewBuild, reloadApp, watchForNewBuild } from "./newBuild";

const page = (script: string) =>
  `<html><head><script>theme()</script><script type="module" crossorigin src="${script}"></script></head></html>`;

describe("entryScript", () => {
  it("finds the module script of a build", () => {
    expect(entryScript(page("/assets/index-abc.js"))).toBe("/assets/index-abc.js");
    expect(entryScript(page("http://baskit.local/assets/index-abc.js?v=1"))).toBe("/assets/index-abc.js");
  });

  it("returns null without a module script", () => {
    expect(entryScript("<script>inline()</script><script src='/x.js'></script>")).toBeNull();
    expect(entryScript("<script type='module'>inline()</script>")).toBeNull();
  });
});

it("isNewBuild compares the running and the fresh entry script", () => {
  expect(isNewBuild("/assets/index-abc.js", page("/assets/index-def.js"))).toBe(true);
  expect(isNewBuild("/assets/index-abc.js", page("/assets/index-abc.js"))).toBe(false);
  expect(isNewBuild(null, page("/assets/index-def.js"))).toBe(false);
  expect(isNewBuild("/assets/index-abc.js", "<html>maintenance</html>")).toBe(false);
});

describe("watchForNewBuild", () => {
  let visibility: DocumentVisibilityState;

  beforeEach(() => {
    visibility = "visible";
    vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
    document.head.innerHTML = '<script type="module" src="/assets/index-abc.js"></script>';
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.head.innerHTML = "";
  });

  const serve = (html: string | Error) => {
    const fetch = vi.fn(async () => {
      if (html instanceof Error) throw html;
      return new Response(html);
    });
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };
  const comeBack = async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.runAllTicks();
    await Promise.resolve();
    await Promise.resolve();
  };

  it("reports each new build once, when the app comes back to the foreground", async () => {
    const fetch = serve(page("/assets/index-def.js"));
    const onNewBuild = vi.fn();
    const stop = watchForNewBuild(onNewBuild);

    visibility = "hidden";
    await comeBack();
    expect(fetch).not.toHaveBeenCalled();

    visibility = "visible";
    await comeBack();
    await vi.waitFor(() => expect(onNewBuild).toHaveBeenCalledTimes(1));
    expect(onNewBuild).toHaveBeenCalledWith("/assets/index-def.js");
    expect(fetch).toHaveBeenCalledWith("/", { cache: "no-store" });

    // The same new build is reported once; an even newer one again.
    await comeBack();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(onNewBuild).toHaveBeenCalledTimes(1);
    serve(page("/assets/index-ghi.js"));
    await comeBack();
    await vi.waitFor(() => expect(onNewBuild).toHaveBeenCalledWith("/assets/index-ghi.js"));
    expect(onNewBuild).toHaveBeenCalledTimes(2);
    stop();
  });

  it("checks every quarter of an hour and stays quiet for the same build", async () => {
    const fetch = serve(page("/assets/index-abc.js"));
    const onNewBuild = vi.fn();
    const stop = watchForNewBuild(onNewBuild);
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onNewBuild).not.toHaveBeenCalled();
    stop();
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("tries again later when offline", async () => {
    const fetch = serve(new TypeError("Failed to fetch"));
    const onNewBuild = vi.fn();
    const stop = watchForNewBuild(onNewBuild);
    await comeBack();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(onNewBuild).not.toHaveBeenCalled();
    stop();
  });

  it("does nothing in a page without a build (the dev server)", () => {
    document.head.innerHTML = "";
    const fetch = serve(page("/assets/index-def.js"));
    watchForNewBuild(vi.fn())();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("reloadApp", () => {
  const original = window.location;
  let reload: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    reload = vi.fn();
    Object.defineProperty(window, "location", { value: { ...original, reload }, configurable: true });
  });
  afterEach(() => {
    Object.defineProperty(window, "location", { value: original, configurable: true });
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("empties the browser caches, keeps the sign-in and reloads", async () => {
    localStorage.setItem("baskit.auth.token", "token");
    const remove = vi.fn(async () => true);
    vi.stubGlobal("caches", { keys: async () => ["a", "b"], delete: remove });
    await reloadApp();
    expect(remove).toHaveBeenCalledWith("a");
    expect(remove).toHaveBeenCalledWith("b");
    expect(reload).toHaveBeenCalled();
    expect(localStorage.getItem("baskit.auth.token")).toBe("token");
  });

  it("reloads even when the caches cannot be read", async () => {
    vi.stubGlobal("caches", { keys: async () => Promise.reject(new Error("denied")), delete: vi.fn() });
    await expect(reloadApp()).rejects.toThrow("denied");
    expect(reload).toHaveBeenCalled();
  });
});
