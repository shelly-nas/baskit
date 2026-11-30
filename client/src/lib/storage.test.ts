import { read, remove, removeWhere, write } from "./storage";

describe("storage", () => {
  it("keeps plain strings", () => {
    write("baskit.auth.token", "abc");
    expect(localStorage.getItem("baskit.auth.token")).toBe("abc");
    expect(read("baskit.auth.token")).toBe("abc");
    remove("baskit.auth.token");
    expect(read("baskit.auth.token")).toBeNull();
  });

  it("removes the keys that match", () => {
    write("baskit.lists.copy.u1", "[]");
    write("baskit.lists.outbox.u1", "[]");
    write("baskit.theme", "dark");
    removeWhere((key) => key.startsWith("baskit.lists."));
    expect(read("baskit.lists.copy.u1")).toBeNull();
    expect(read("baskit.theme")).toBe("dark");
  });

  it("keeps working when storage is blocked", () => {
    for (const method of ["getItem", "setItem", "removeItem", "key"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error("blocked");
      });
    }
    expect(read("k")).toBeNull();
    expect(() => write("k", "v")).not.toThrow();
    expect(() => remove("k")).not.toThrow();
    expect(() => removeWhere(() => true)).not.toThrow();
  });
});
