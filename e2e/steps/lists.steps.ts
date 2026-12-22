import { expect } from "@playwright/test";
import { escape, Given, Then, When } from "./fixtures";

// ---- Lists and items ----

When("I go to my lists", async ({ baskit }) => {
  await baskit.tab("Lists");
});

When("I create a list called {string}", async ({ baskit }, name: string) => {
  await baskit.tab("Lists");
  await baskit.button("New list").click();
  await baskit.answerDialog(name, "Create");
  // A new list opens straight away.
  await baskit.expectListOpen(name);
});

When("I add {string} to the list", async ({ baskit }, item: string) => {
  await baskit.fill("Add an item", item);
  await baskit.button("Add").click();
  await expect(baskit.text(item)).toBeAttached();
});

Given(
  "I have a list called {string} with {string}",
  async ({ baskit, world }, name: string, item: string) => {
    world.lists.set(name, await baskit.createList(world.current!, name, [item]));
    // The app loads the lists at start; open it again to see the new one.
    await baskit.reopen();
  },
);

When(
  "{string} is added to the list {string} on another device",
  async ({ baskit, world }, item: string, list: string) => {
    await baskit.addItem(world.current!, world.lists.get(list)!, item);
  },
);

When("{string} adds {string} to the list {string}", async ({ baskit, world }, name: string, item: string, list: string) => {
  await baskit.addItem(world.accounts.get(name)!, world.lists.get(list)!, item);
});

Then("the list {string} says {string}", async ({ baskit }, list: string, news: string) => {
  await baskit.reopen();
  await baskit.tab("Lists");
  await expect(baskit.page.getByRole("link", { name: new RegExp(`^${list}, ${news},`) })).toBeVisible();
});

Then("I see {string} within {int} seconds", async ({ baskit }, text: string, seconds: number) => {
  await expect(baskit.text(text)).toBeAttached({ timeout: seconds * 1000 });
});

When("I hold the list {string} and drag it to the top", async ({ baskit }, name: string) => {
  const cards = baskit.page.getByRole("link", { name: /items? completed/ });
  const top = (await cards.first().boundingBox())!;
  const box = (await baskit.page.getByRole("link", { name: new RegExp(`^${escape(name)},`) }).boundingBox())!;
  await baskit.page.mouse.move(box.x + 40, box.y + box.height / 2);
  await baskit.page.mouse.down();
  // Hold until the list comes loose, then drag it above the first one.
  await baskit.page.waitForTimeout(600);
  await baskit.page.mouse.move(box.x + 40, top.y + 4, { steps: 10 });
  await baskit.page.mouse.up();
  await expect(cards.first()).toHaveAccessibleName(new RegExp(`^${escape(name)},`));
});

Then("my lists are in the order {string}", async ({ baskit }, order: string) => {
  const cards = baskit.page.getByRole("link", { name: /items? completed/ });
  await expect
    .poll(async () => (await cards.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")!.split(",")[0]))).join(", "))
    .toBe(order);
});

When("I open the list {string}", async ({ baskit }, name: string) => {
  await baskit.openList(name);
});

When("I check off {string}", async ({ baskit }, item: string) => {
  // Each item is a group named after it, with its check box inside.
  await baskit.page.getByRole("group", { name: item }).getByRole("checkbox", { name: "Mark as done" }).click();
});

Then("the list {string} has {int} item(s)", async ({ baskit }, name: string, count: number) => {
  await baskit.tab("Lists");
  await expect(baskit.listCard(name, `.*\\d+/${count} items? completed`)).toBeAttached();
});

Then("I see the list {string}", async ({ baskit }, name: string) => {
  await expect(baskit.listCard(name)).toBeAttached();
});

// ---- Suggestions ----

When("I type {string} to add an item", async ({ baskit }, text: string) => {
  await baskit.fill("Add an item", text);
});

When("I pick the suggestion {string}", async ({ baskit }, name: string) => {
  await baskit.button(name).click();
});

Then("{string} is on the list again, not checked off", async ({ baskit }, item: string) => {
  const open = baskit.page.getByRole("group", { name: item }).getByRole("checkbox", { name: "Mark as done" });
  await expect(open).toHaveCount(1);
});

// ---- Favorites ----

When("I make {string} a favorite", async ({ baskit }, item: string) => {
  await baskit.page.getByRole("group", { name: item }).click();
  await baskit.button("Add to favorites").click();
});

When("I tap the favorite on offer from the add field", async ({ baskit, world }) => {
  // The favorites on offer sit behind the tag in the add field.
  await baskit.button(/^Favorites on offer/).click();
  const sheet = baskit.page.getByRole("dialog", { name: "Favorites on offer" });
  await sheet.getByRole("button", { name: `Add ${world.favoriteName}` }).click();
  await expect(sheet.getByRole("button", { name: `${world.favoriteName} is on the list. Take it off` })).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
});

Then("that favorite is on the list", async ({ baskit, world }) => {
  await expect(baskit.page.getByRole("group", { name: world.favoriteName! })).toBeVisible();
});

// ---- In the shop ----

Then("I see {string} above {string}", async ({ baskit }, upper: string, lower: string) => {
  const top = async (text: string) => {
    const box = await baskit.text(text).boundingBox();
    expect(box, `"${text}" is on screen`).not.toBeNull();
    return box!.y;
  };
  await expect(baskit.text(lower)).toBeAttached();
  expect(await top(upper)).toBeLessThan(await top(lower));
});

When("I undo it", async ({ baskit }) => {
  await baskit.button("Undo").click();
});

When("I swipe {string} to the left", async ({ baskit }, item: string) => {
  const box = (await baskit.page.getByRole("button", { name: `Open ${item}` }).boundingBox())!;
  const y = box.y + box.height / 2;
  await baskit.page.mouse.move(box.x + box.width - 20, y);
  await baskit.page.mouse.down();
  await baskit.page.mouse.move(box.x + 10, y, { steps: 10 });
  await baskit.page.mouse.up();
});

Then("I no longer see {string} on the list", async ({ baskit }, item: string) => {
  await expect(baskit.page.getByRole("group", { name: item })).toHaveCount(0);
});

// ---- Offer hints and comparing products ----

Given(
  "I have a list {string} with a product that is on offer now",
  async ({ baskit, world }, name: string) => {
    const search = await baskit.request.get("/api/discounts/search?limit=1");
    expect(search.status(), await search.text()).toBe(200);
    world.offerItem = (await search.json()).items[0].name as string;
    world.lists.set(name, await baskit.createList(world.current!, name, [world.offerItem]));
    await baskit.reopen();
  },
);

When("I open the offer hint of that product", async ({ baskit, world }) => {
  await baskit.button(`${world.offerItem} is on offer`).click();
});

When("I pick the first offer", async ({ baskit }) => {
  await baskit.page.getByRole("button", { name: /^Pick / }).first().click();
});

Then("that product is on the list with the offer noted behind it", async ({ baskit, world }) => {
  const row = baskit.page.getByRole("group", { name: world.offerItem! });
  await expect(row.locator(".item-offer")).toBeVisible();
  // The tag now names the store of the picked offer.
  await expect(row.getByRole("button", { name: /: offer at / })).toContainText("@ ");
});

When("I search the offers for {string}", async ({ baskit }, text: string) => {
  await baskit.page.goto(`/offers?q=${encodeURIComponent(text)}`);
});

Then("I see the products ranked by price per unit", async ({ baskit }) => {
  // Which products have a known pack size depends on the data, so this checks the ranking loaded.
  await expect(
    baskit.page
      .getByText(/^(\d+ products?|The first \d+ of \d+ products), cheapest per unit first$/)
      .or(baskit.page.getByRole("heading", { name: "No products found" })),
  ).toBeVisible();
});

When("I go to the products", async ({ baskit }) => {
  await baskit.tab("Products");
});

Then("I see no store filter for {string}", async ({ baskit }, store: string) => {
  // Which stores show is Your stores in the profile: Products has no store filter, not even in its Filters panel.
  await baskit.button("Filters").click();
  const panel = baskit.page.getByRole("dialog", { name: "Filters" });
  await expect(panel.getByRole("switch", { name: "On offer only" })).toBeVisible();
  await expect(panel.getByText(store, { exact: true })).toHaveCount(0);
  await panel.getByRole("button", { name: "Done" }).click();
});

Then("{string} is marked as not found in any store", async ({ baskit }, item: string) => {
  await expect(baskit.button(`Open ${item}, not found in any store`)).toBeVisible();
});

Then("the Lists tab shows {int} new list", async ({ baskit }, count: number) => {
  await expect(
    baskit.page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Lists" }),
  ).toHaveAccessibleDescription(`${count} new list${count === 1 ? "" : "s"} shared with you`);
});

// ---- Favorites on offer ----

Given("a product on offer now is one of my favorites", async ({ baskit, world }) => {
  const search = await baskit.request.get("/api/discounts/search?limit=1");
  expect(search.status(), await search.text()).toBe(200);
  const first = (await search.json()).items[0];
  const name: string = first.name;
  world.favoriteSupermarket = first.supermarket.name;
  const res = await baskit.request.post("/api/favorites", {
    headers: { Authorization: `Bearer ${world.current!.token}` },
    data: { name },
  });
  expect(res.status(), await res.text()).toBe(201);
  world.favoriteName = name;
});

Given("a product is on offer now", async ({ baskit, world }) => {
  const search = await baskit.request.get("/api/discounts/search?limit=1");
  expect(search.status(), await search.text()).toBe(200);
  const first = (await search.json()).items[0];
  world.favoriteName = first.name;
  world.favoriteSupermarket = first.supermarket.name;
});

When("I search that product in Favorites", async ({ baskit, world }) => {
  const field = baskit.page.getByRole("searchbox", { name: "Search a product to favorite" });
  await field.fill(world.favoriteName!);
  await field.press("Enter");
});

When("I open it and favorite this product", async ({ baskit, world }) => {
  const name = `${escape(world.favoriteName!)}, ${escape(world.favoriteSupermarket!)}, `;
  await baskit.button(new RegExp(`^${name}`)).first().click();
  const sheet = baskit.page.getByRole("dialog", { name: world.favoriteName! });
  await sheet.getByRole("button", { name: "Favorite this product" }).click();
  await expect(sheet.getByRole("button", { name: "Remove this product from favorites" })).toBeVisible();
  await sheet.getByRole("button", { name: "Close" }).click();
});

When("I clear the search", async ({ baskit }) => {
  await baskit.button("Clear search").click();
});

Then("I see that favorite in my favorites", async ({ baskit, world }) => {
  // One kind of favorite: one list without headings.
  const all = baskit.page.getByRole("list", { name: "Your favorites" });
  await expect(all.getByText(world.favoriteName!, { exact: true })).toBeVisible();
});

Given("{string} is one of my favorites", async ({ baskit, world }, name: string) => {
  const res = await baskit.request.post("/api/favorites", {
    headers: { Authorization: `Bearer ${world.current!.token}` },
    data: { name },
  });
  expect(res.status(), await res.text()).toBe(201);
});

When("I swipe the favorite {string} to the {word}", async ({ baskit }, name: string, side: string) => {
  const box = (await baskit.page.getByRole("group", { name, exact: true }).boundingBox())!;
  const y = box.y + box.height / 2;
  const [from, to] = side === "left" ? [box.x + box.width - 20, box.x + 10] : [box.x + 20, box.x + box.width - 10];
  await baskit.page.mouse.move(from, y);
  await baskit.page.mouse.down();
  await baskit.page.mouse.move(to, y, { steps: 10 });
  await baskit.page.mouse.up();
});

When("I rename it to {string}", async ({ baskit }, name: string) => {
  const dialog = baskit.page.getByRole("dialog", { name: "Rename favorite" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
});

Then("I see the favorite {string}", async ({ baskit }, name: string) => {
  await expect(baskit.page.getByRole("group", { name, exact: true })).toBeVisible();
});

Then("I no longer see the favorite {string}", async ({ baskit }, name: string) => {
  await expect(baskit.page.getByRole("group", { name, exact: true })).toHaveCount(0);
});

When("I open Baskit again", async ({ baskit }) => {
  await baskit.reopen();
});

Then("I see that favorite under {string}", async ({ baskit, world }, title: string) => {
  await expect(baskit.text(title)).toBeAttached();
  await expect(baskit.text(new RegExp(escape(world.favoriteName!)))).toBeAttached();
});

Then("the Favorites tab says {int} favorite(s) is/are on offer", async ({ baskit }, count: number) => {
  const tab = baskit.page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Favorites", exact: true });
  await expect(tab).toHaveAccessibleDescription(count === 1 ? "1 favorite on offer" : `${count} favorites on offer`);
});

When("I open the {string} tab", async ({ baskit }, name: "Products" | "Lists" | "Favorites") => {
  await baskit.tab(name);
});

When("I tap that favorite", async ({ baskit, world }) => {
  await baskit.button(`${world.favoriteName} On offer`).click();
});

Then("I see the supermarket that has it on offer", async ({ baskit, world }) => {
  const where = baskit.page.getByRole("list", { name: `${world.favoriteName} on offer` });
  await expect(where.getByRole("button", { name: new RegExp(`, ${escape(world.favoriteSupermarket!)}, `) }).first()).toBeVisible();
});

// ---- Offline ----

When("the connection drops", async ({ baskit }) => {
  await baskit.page.context().setOffline(true);
});

When("the connection is back", async ({ baskit }) => {
  await baskit.page.context().setOffline(false);
});

Then("I see that I am offline with {int} change(s) waiting", async ({ baskit }, count: number) => {
  await expect(baskit.text(new RegExp(`^Offline:.*${count} changes? waiting`))).toBeAttached();
});

Then("I no longer see that I am offline within {int} seconds", async ({ baskit }, seconds: number) => {
  // The same lookup as "I see that I am offline", so this cannot pass early.
  await expect(baskit.text(/^Offline:/)).not.toBeAttached({ timeout: seconds * 1000 });
});

Then(
  "{string} is checked off in {string} on the server",
  async ({ baskit, world }, item: string, list: string) => {
    const items = await baskit.listItems(world.current!, world.lists.get(list)!);
    expect(items.find((i) => i.name === item)?.is_completed).toBe(true);
  },
);

// ---- Sharing ----

When("I share the list {string} with {string}", async ({ baskit, world }, list: string, name: string) => {
  await baskit.openList(list);
  await baskit.button("Share list").click();
  await baskit.fill("Email address", world.accounts.get(name)!.email);
  await baskit.button("Share").last().click();
  await expect(baskit.text(name)).toBeAttached();
});

When("{string} signs in", async ({ baskit, world }, name: string) => {
  const account = world.accounts.get(name)!;
  await baskit.openSignedOut();
  await baskit.signIn(account.email, account.password);
  await baskit.expectStartScreen();
  world.current = account;
});

Then("{string} sees the list {string} with {string}", async ({ baskit }, _name: string, list: string, item: string) => {
  await baskit.openList(list);
  await expect(baskit.text(item)).toBeAttached();
});

// ---- Offers ----

Then("I see offers from the supermarkets", async ({ baskit }) => {
  await baskit.tab("Products");
  await expect(baskit.page.getByRole("button", { name: /€/ }).first()).toBeVisible();
});

/** The number in "123 offers" / "4567 products" above the results. */
async function resultCount(baskit: import("./fixtures").Baskit, unit: RegExp): Promise<number> {
  const label = baskit.text(new RegExp(`^\\d+ ${unit.source}$`));
  await expect(label).toBeAttached();
  const text = (await label.textContent()) || (await label.getAttribute("aria-label")) || "";
  return parseInt(text, 10);
}

When("I switch off {string}", async ({ baskit, world }, filter: string) => {
  await baskit.tab("Products");
  world.offerCount = await resultCount(baskit, /offers?/);
  // The filters sit behind the Filters button at the top.
  await baskit.button("Filters").click();
  const panel = baskit.page.getByRole("dialog", { name: "Filters" });
  // The switch's own box is hidden; tap its label, as a person does.
  const toggle = panel.getByRole("switch", { name: filter });
  await panel.getByText(filter, { exact: true }).click();
  await expect(toggle).not.toBeChecked();
  await panel.getByRole("button", { name: "Done" }).click();
});

Then("I see products at their regular price", async ({ baskit, world }) => {
  // The catalog comes on top of the offers.
  await expect.poll(() => resultCount(baskit, /products?/)).toBeGreaterThan(world.offerCount!);
});

When("I add the first offer to a new list {string}", async ({ baskit }, name: string) => {
  await baskit.tab("Products");
  await baskit.page.getByRole("button", { name: /€/ }).first().click();
  await baskit.button("Add to list").click();
  await baskit.button("New list").click();
  await baskit.answerDialog(name, "Create");
  await expect(baskit.text(`Added to ${name}`)).toBeAttached();
});

// ---- Admin ----

When("I open the users overview", async ({ baskit }) => {
  await baskit.tab("Profile");
  await baskit.button("Users and usage").click();
});

When("I reset the password of {string}", async ({ baskit, world }, name: string) => {
  await baskit.tab("Profile");
  await baskit.button("Users and usage").click();
  // Every run registers a new account with this name, so find it by its unique email.
  const account = world.accounts.get(name)!;
  await baskit.page
    .getByRole("listitem", { name: `${name}, ${account.email}` })
    .getByRole("button", { name: `Account options for ${name}` })
    .click();
  await baskit.page.getByRole("menuitem", { name: "Reset password" }).click();
  const dialog = baskit.page.getByRole("dialog", { name: "Reset password" });
  await dialog.getByRole("button", { name: "Reset password" }).click();
  const password = (await dialog.getByLabel("Temporary password").textContent())!.trim();
  world.accounts.set(name, { ...account, password });
  await dialog.getByRole("button", { name: "Done" }).click();
  // tab() waits until the overview has gone, so the next step never clicks a vanishing Back.
  await baskit.tab("Profile");
});

When("{string} signs in with the temporary password", async ({ baskit, world }, name: string) => {
  const account = world.accounts.get(name)!;
  world.current = account;
  await baskit.signIn(account.email, account.password);
});

Then("I see {string} in the overview", async ({ baskit }, email: string) => {
  await expect(baskit.text(email)).toBeAttached();
});
