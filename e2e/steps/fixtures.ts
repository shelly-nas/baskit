import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { test as base, createBdd } from "playwright-bdd";

/** The password of every demo account in database/seed-demo.sql. */
export const DEMO_PASSWORD = "baskit-demo";

export type Account = { name: string; email: string; password: string; token?: string };

/**
 * What a scenario remembers between its steps: the accounts it created (by
 * name) and the one that is signed in in the browser.
 */
export class World {
  accounts = new Map<string, Account>();
  current?: Account;
  /** Lists made through the API, by name: their ids. */
  lists = new Map<string, string>();
  /** Number of offers before a filter changed. */
  offerCount?: number;
  /** A favorite made from a product on offer. */
  favoriteName?: string;
  /** The supermarket that has that favorite on offer. */
  favoriteSupermarket?: string;
  /** A list item named after a product on offer now. */
  offerItem?: string;
}

export const test = base.extend<{ world: World; baskit: Baskit }>({
  world: async ({}, use) => use(new World()),
  baskit: async ({ page, request }, use) => {
    // The "what's new" card after an update is for people, not for every scenario.
    await page.addInitScript(() => {
      try {
        localStorage.setItem("baskit.notes.seen", "999.0.0");
      } catch {
        // No storage: no card either.
      }
    });
    await use(new Baskit(page, request));
  },
});

export const { Given, When, Then } = createBdd(test);

/** A fresh email address per run, so scenarios never trip over each other. */
export function newEmail(name: string): string {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return `e2e-${name.toLowerCase().replace(/\W+/g, "-")}-${unique}@baskit.test`;
}

/**
 * Drives the Baskit web app (React). Controls are plain HTML with roles and
 * labels, so Playwright finds them the way a screen reader would.
 */
export class Baskit {
  constructor(
    readonly page: Page,
    readonly request: APIRequestContext,
  ) {}

  /** Open the app and wait until it shows the sign-in screen or a tab. */
  async open(): Promise<void> {
    await this.page.goto("/");
    await this.page.locator("main").first().waitFor();
  }

  /** Open the app on the sign-in screen, forgetting an earlier sign-in. */
  async openSignedOut(): Promise<void> {
    await this.page.goto("/");
    await this.page.evaluate(() => localStorage.clear());
    await this.reopen();
  }

  /** Close the app (unload it) and start it again; the browser storage stays. */
  async reopen(): Promise<void> {
    await this.page.goto("about:blank");
    await this.open();
  }

  button(name: string | RegExp) {
    return this.page.getByRole("button", { name, exact: typeof name === "string" });
  }

  /** A form field by its label; password fields have no textbox role. */
  field(name: string) {
    return this.page.getByLabel(name, { exact: true });
  }

  /** A text on screen, or the label of an element (a row in the users overview). */
  text(text: string | RegExp) {
    const label = typeof text === "string" ? new RegExp(escape(text)) : text;
    return this.page
      .getByText(text, { exact: typeof text === "string" })
      .or(this.page.getByLabel(label))
      .first();
  }

  async fill(name: string, value: string): Promise<void> {
    await this.type(this.field(name), value);
  }

  async type(field: Locator, value: string): Promise<void> {
    await field.fill(value);
  }

  /** Sign in and wait for the answer: the button is back once the server replied. */
  async signIn(email: string, password: string): Promise<void> {
    await this.fill("Email", email);
    await this.fill("Password", password);
    await this.button("Sign in").click();
  }

  async expectSignInScreen(): Promise<void> {
    await expect(this.button("New here? Create an account")).toBeVisible();
    await expect(this.field("Email")).toBeVisible();
  }

  /** Lists: where Baskit opens once signed in. */
  async expectStartScreen(): Promise<void> {
    await expect(this.page.getByRole("heading", { level: 1, name: "Lists", exact: true })).toBeVisible();
  }

  /**
   * Go to a tab in the bottom tab bar, or to the profile (the button at the
   * top right), first leaving the screens opened on top of the tabs (a list,
   * the profile, the users overview under it).
   */
  async tab(name: "Products" | "Lists" | "Favorites" | "Profile"): Promise<void> {
    const back = this.button("Back");
    const title = this.page.getByRole("heading", { level: 1 }).first();
    // A page still loading has no Back button yet; its title comes with it.
    await expect(title).toBeVisible();
    for (let depth = 0; depth < 3 && (await back.count()) > 0; depth++) {
      const from = await title.textContent();
      await back.click();
      // Wait for the page behind (which may have its own back button): the title just left is gone.
      if (from) await expect(this.page.getByRole("heading", { level: 1, name: from, exact: true })).toHaveCount(0);
      await expect(title).toBeVisible();
    }
    const area = name === "Profile" ? this.page : this.page.getByRole("navigation", { name: "Main" });
    await area.getByRole("link", { name, exact: true }).click();
    await expect(this.page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
  }

  async signOut(): Promise<void> {
    await this.tab("Profile");
    await this.button("Sign out").click();
    await this.expectSignInScreen();
  }

  /** Fill the last field of the open dialog and press its button. */
  async answerDialog(value: string, confirm: string): Promise<void> {
    const dialog = this.page.getByRole("dialog");
    await dialog.locator("input").last().fill(value);
    await dialog.getByRole("button", { name: confirm, exact: true }).click();
  }

  /**
   * A card on the Lists tab: a link whose label starts with the list name,
   * then "<done>/<total> items completed" and who shares it.
   */
  listCard(name: string, details = "") {
    const label = new RegExp(`^${escape(name)}\\b${details}`);
    return this.page.getByRole("link", { name: label }).first();
  }

  async openList(name: string): Promise<void> {
    await this.tab("Lists");
    await this.listCard(name).click();
    await this.expectListOpen(name);
  }

  /** The list screen's title: the name, and for a shared list who shares it. */
  async expectListOpen(name: string): Promise<void> {
    await expect(this.page.getByRole("heading", { name: new RegExp(`^${escape(name)}\\b`) })).toBeAttached();
  }

  // ---- Test data through the API, for the "Given" steps ----

  /** A new account; it has seen the walkthrough unless [tour], so other scenarios are not in its way. */
  async register(account: Account, tour = false): Promise<Account> {
    const res = await this.request.post("/api/auth/register", {
      data: { displayName: account.name, email: account.email, password: account.password },
    });
    expect(res.status(), await res.text()).toBe(201);
    account.token = (await res.json()).token;
    if (!tour) {
      const done = await this.request.patch("/api/auth/me", {
        headers: { Authorization: `Bearer ${account.token}` },
        data: { tourDone: true },
      });
      expect(done.status(), await done.text()).toBe(200);
    }
    return account;
  }

  async login(email: string, password: string) {
    return this.request.post("/api/auth/login", { data: { email, password } });
  }

  /** Returns the new list's id. */
  async createList(account: Account, name: string, items: string[]): Promise<string> {
    const headers = { Authorization: `Bearer ${account.token}` };
    const res = await this.request.post("/api/lists", { headers, data: { name } });
    expect(res.status(), await res.text()).toBe(201);
    const list = await res.json();
    for (const item of items) await this.addItem(account, list.id, item);
    return list.id;
  }

  async addItem(account: Account, listId: string, name: string): Promise<void> {
    const headers = { Authorization: `Bearer ${account.token}` };
    const res = await this.request.post(`/api/lists/${listId}/items`, { headers, data: { name } });
    expect(res.status(), await res.text()).toBe(201);
  }

  async listItems(account: Account, listId: string): Promise<{ name: string; is_completed: boolean }[]> {
    const res = await this.request.get(`/api/lists/${listId}`, {
      headers: { Authorization: `Bearer ${account.token}` },
    });
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()).items;
  }

  /** The sign-in token the app keeps in the browser. */
  async storedToken(): Promise<string | undefined> {
    return this.page.evaluate(() => localStorage.getItem("baskit.auth.token") ?? undefined);
  }
}

export function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
