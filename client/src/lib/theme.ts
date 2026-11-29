/**
 * Light or dark mode. index.html sets the class before the first paint; this
 * module changes it later. Without a choice of the user the app follows the
 * system setting, also when it changes while the app is open.
 */
export type ThemeChoice = "system" | "light" | "dark";

const KEY = "baskit.theme";
const media = () => window.matchMedia("(prefers-color-scheme: dark)");

export function themeChoice(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    if (value === "light" || value === "dark") return value;
  } catch {
    // Blocked storage: follow the system.
  }
  return "system";
}

export function applyTheme(choice: ThemeChoice = themeChoice()): void {
  const dark = choice === "dark" || (choice === "system" && media().matches);
  document.documentElement.classList.toggle("theme-dark", dark);
  document.documentElement.classList.toggle("theme-light", !dark);
}

export function setThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // The choice holds for this visit only.
  }
  applyTheme(choice);
}

/** Follow a change of the system setting while there is no own choice. */
export function followSystemTheme(): () => void {
  const listener = () => {
    if (themeChoice() === "system") applyTheme("system");
  };
  const query = media();
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}
