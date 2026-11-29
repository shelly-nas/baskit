import { applyTheme, followSystemTheme, setThemeChoice, themeChoice } from "./theme";

const root = document.documentElement;

function systemDark(dark: boolean) {
  const listeners: (() => void)[] = [];
  const query = {
    matches: dark,
    addEventListener: (_: string, l: () => void) => listeners.push(l),
    removeEventListener: vi.fn(),
  };
  vi.spyOn(window, "matchMedia").mockReturnValue(query as unknown as MediaQueryList);
  return { query, listeners };
}

describe("theme", () => {
  it("follows the system without a choice", () => {
    systemDark(true);
    expect(themeChoice()).toBe("system");
    applyTheme();
    expect(root).toHaveClass("theme-dark");
    expect(root).not.toHaveClass("theme-light");
  });

  it("remembers a choice and forgets it again", () => {
    systemDark(false);
    setThemeChoice("dark");
    expect(localStorage.getItem("baskit.theme")).toBe("dark");
    expect(themeChoice()).toBe("dark");
    expect(root).toHaveClass("theme-dark");
    setThemeChoice("system");
    expect(localStorage.getItem("baskit.theme")).toBeNull();
    expect(root).toHaveClass("theme-light");
  });

  it("follows a system change only without a choice", () => {
    const { query, listeners } = systemDark(false);
    const stop = followSystemTheme();
    query.matches = true;
    listeners[0]();
    expect(root).toHaveClass("theme-dark");
    setThemeChoice("light");
    listeners[0]();
    expect(root).toHaveClass("theme-light");
    stop();
    expect(query.removeEventListener).toHaveBeenCalled();
  });

  it("works when storage is blocked", () => {
    systemDark(false);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(themeChoice()).toBe("system");
    setThemeChoice("dark");
    expect(root).toHaveClass("theme-dark");
  });
});
