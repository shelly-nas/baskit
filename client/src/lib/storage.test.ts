import { read, remove, write } from "./storage";

describe("storage", () => {
  it("keeps values the way the Flutter app did", () => {
    write("baskit.auth.token", "abc");
    expect(localStorage.getItem("flutter.baskit.auth.token")).toBe('"abc"');
    expect(read("baskit.auth.token")).toBe("abc");
    remove("baskit.auth.token");
    expect(read("baskit.auth.token")).toBeNull();
  });

  it("ignores values that are not a JSON string", () => {
    localStorage.setItem("flutter.a", "not json");
    localStorage.setItem("flutter.b", "42");
    expect(read("a")).toBeNull();
    expect(read("b")).toBeNull();
  });

  it("keeps working when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => write("k", "v")).not.toThrow();
    expect(() => remove("k")).not.toThrow();
  });
});
