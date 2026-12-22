import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import App from "../App";
import { clearFavoriteDeals } from "../offers/favoriteDeals";
import { fakeBackend, list, rawOffer } from "../test/backend";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

beforeEach(clearFavoriteDeals);

const offers = [
  rawOffer("Halfvolle melk", true, { packSize: "1 liter", pricePerUnit: { value: 1.99, unit: "l" } }),
  rawOffer("Volle melk"),
  // Not yet given a Baskit category by the scraper.
  rawOffer("Koffiebonen", false, { category: "Koffie, thee", baskitCategory: null }),
];

describe("offers", () => {
  it("counts my stores with new offers on the tab, and shows where once opened", async () => {
    const { state } = fakeBackend({
      offers,
      offersSeenAt: "2026-12-10T00:00:00Z",
      supermarkets: [
        { key: "albert-heijn", name: "Albert Heijn", lastUpdated: "2026-12-11T06:00:00Z" },
        { key: "jumbo", name: "Jumbo", lastUpdated: "2026-12-09T06:00:00Z" },
        { key: "lidl", name: "Lidl", lastUpdated: "2026-12-11T06:00:00Z" },
      ],
      levels: { "albert-heijn": "usual", jumbo: "usual" },
    });
    open("/lists");
    const tab = await within(await screen.findByRole("navigation", { name: "Main" })).findByRole("link", { name: "Products" });
    // Only my stores count: Lidl is new too, but not one of them.
    await waitFor(() => expect(tab).toHaveAccessibleDescription("New offers at Albert Heijn"));
    expect(tab).toHaveTextContent("1");
    await userEvent.click(tab);
    await screen.findByRole("heading", { name: "Products", level: 1 });
    expect(await screen.findByText("New offers since your last visit at Albert Heijn.")).toBeInTheDocument();
    await waitFor(() => expect(tab).not.toHaveTextContent("1"));
    expect(new Date(state.offersSeenAt) > new Date("2026-12-11T06:00:00Z")).toBe(true);
  });

  it("shows the offers with their deal and price", async () => {
    const { fetch } = fakeBackend({ offers });
    open("/offers");
    const card = await screen.findByRole("button", { name: "Halfvolle melk, Albert Heijn, €1,99" });
    expect(within(card).getByText("2e halve prijs")).toBeInTheDocument();
    expect(within(card).getByText("€2,49")).toBeInTheDocument();
    expect(within(card).getByText("-20%")).toBeInTheDocument();
    // The price per kg, l or piece, to compare pack sizes.
    expect(within(card).getByText("€1,99/l")).toBeInTheDocument();
    // Baskit's category, the same at every supermarket.
    expect(within(card).getByText("Albert Heijn / Dairy and eggs")).toBeInTheDocument();
    expect(screen.getByText("2 offers")).toBeInTheDocument();
    // Products at their regular price only come with "On offer only" switched off, in the Filters panel.
    expect(screen.queryByRole("button", { name: /Koffiebonen/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    const panel = await screen.findByRole("dialog", { name: "Filters" });
    await userEvent.click(within(panel).getByRole("switch", { name: "On offer only" }));
    await userEvent.click(within(panel).getByRole("button", { name: "Done" }));
    expect(await screen.findByText("3 products")).toBeInTheDocument();
    // The category counts follow: all products now.
    expect(fetch).toHaveBeenCalledWith("/api/discounts/baskit-categories?scope=all", undefined);
    const regular = screen.getByRole("button", { name: "Koffiebonen, Albert Heijn, €2,49" });
    expect(within(regular).getByText("Regular price")).toBeInTheDocument();
    expect(within(regular).getByText("Albert Heijn / Koffie, thee")).toBeInTheDocument();
    // Without a pack size there is no price per unit.
    expect(within(regular).queryByText(/€[\d,]+\/(kg|l)| each$/)).not.toBeInTheDocument();
  });

  it("searches with the text from the top and clears it", async () => {
    fakeBackend({ offers });
    open("/offers?q=volle");
    expect(await screen.findByText('Results for "volle"')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Albert Heijn, €/ })).toHaveLength(2));
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(window.location.search).toBe("");
  });

  it("answers a search with the compare by price per unit", async () => {
    const { fetch } = fakeBackend({ offers });
    open("/offers?q=volle");
    expect(await screen.findByText(/cheapest per unit first/)).toBeInTheDocument();
    // Offers and regular prices together, with the compare's filters.
    expect(fetch).toHaveBeenCalledWith("/api/discounts/search?sort=unitPrice&limit=100&offset=0&q=volle&scope=all", undefined);
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(within(await screen.findByRole("dialog", { name: "Filters" })).getByRole("switch", { name: "On offer only" })).not.toBeChecked();
  });

  it("compares a product from its details, with what was searched", async () => {
    fakeBackend({ offers });
    open("/offers?q=volle");
    await userEvent.click(await screen.findByRole("button", { name: "Volle melk, Albert Heijn, €1,99" }));
    await userEvent.click(await screen.findByRole("button", { name: "Compare similar products" }));
    await waitFor(() => expect(window.location.pathname + window.location.search).toBe("/offers?q=volle"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("compares a product from its details by its name when nothing was searched", async () => {
    fakeBackend({ offers });
    open("/offers");
    await userEvent.click(await screen.findByRole("button", { name: "Halfvolle melk, Albert Heijn, €1,99" }));
    await userEvent.click(await screen.findByRole("button", { name: "Compare similar products" }));
    await waitFor(() => expect(window.location.search).toBe("?q=Halfvolle%20melk"));
  });

  it("filters by category and sort in the Filters panel", async () => {
    const { fetch } = fakeBackend({ offers });
    open("/offers");
    await screen.findByRole("button", { name: /Halfvolle melk/ });
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    const panel = await screen.findByRole("dialog", { name: "Filters" });
    expect(within(panel).getByRole("button", { name: "Clear filters" })).toBeDisabled();
    await userEvent.click(await within(panel).findByRole("radio", { name: "Dairy and eggs" }));
    await userEvent.click(within(panel).getByRole("radio", { name: "Lowest price" }));
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/discounts/search?sort=price&limit=25&offset=0&baskitCategory=dairy",
        undefined,
      ),
    );
    await userEvent.click(within(panel).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filters, 2 on" })).toBeInTheDocument();
    expect(window.location.search).toBe("?cat=dairy&sort=price");
  });

  it("says when nothing matches", async () => {
    fakeBackend({ offers });
    open("/offers?q=tandpasta");
    expect(await screen.findByRole("heading", { name: "No products found" })).toBeInTheDocument();
    expect(screen.getByText(/Nothing matches "tandpasta"/)).toBeInTheDocument();
  });

  it("only shows the stores that are not set to Never, without store filters", async () => {
    const { fetch } = fakeBackend({
      offers,
      supermarkets: [
        { key: "albert-heijn", name: "Albert Heijn" },
        { key: "jumbo", name: "Jumbo" },
        { key: "lidl", name: "Lidl" },
      ],
      levels: { lidl: "never", jumbo: "usual" },
    });
    open("/offers");
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/discounts/search?sort=relevance&limit=25&offset=0&supermarket=albert-heijn%2Cjumbo",
        undefined,
      ),
    );
    expect(screen.queryByRole("button", { name: "Jumbo" })).not.toBeInTheDocument();
  });

  it("explains a connection problem and tries again", async () => {
    fakeBackend({ offers, fail: { "GET discounts/search.*": [502, "Bad gateway"] } });
    open("/offers");
    expect(await screen.findByRole("heading", { name: "Couldn't load offers" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Couldn't load offers" })).toBeInTheDocument();
  });

  it("loads more offers", async () => {
    fakeBackend({ offers: Array.from({ length: 30 }, (_, i) => rawOffer(`Melk ${i}`, true, { id: i })) });
    open("/offers");
    expect(await screen.findByText("30 offers")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Melk/ })).toHaveLength(25);
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Melk/ })).toHaveLength(30));
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("loads more offers on its own when the end of the results scrolls into view", async () => {
    const seen: Array<(entries: Array<{ isIntersecting: boolean }>) => void> = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
          seen.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    fakeBackend({ offers: Array.from({ length: 30 }, (_, i) => rawOffer(`Melk ${i}`, true, { id: i })) });
    open("/offers");
    expect(await screen.findByText("30 offers")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Melk/ })).toHaveLength(25);
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
    act(() => seen[seen.length - 1]([{ isIntersecting: true }]));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /^Melk/ })).toHaveLength(30));
  });

  it("shows the details and adds an offer to a new list", async () => {
    const { state } = fakeBackend({ offers });
    open("/offers");
    await userEvent.click(await screen.findByRole("button", { name: /^Halfvolle melk/ }));
    const sheet = await screen.findByRole("dialog", { name: "Halfvolle melk" });
    expect(within(sheet).getByText("2e halve prijs | Alle melk")).toBeInTheDocument();
    expect(within(sheet).getByText("€0,50")).toBeInTheDocument();
    expect(within(sheet).getByRole("link", { name: "View at Albert Heijn" })).toHaveAttribute(
      "href",
      "https://www.ah.nl/p",
    );
    await userEvent.click(within(sheet).getByRole("button", { name: "Add to list" }));
    await userEvent.click(await screen.findByRole("button", { name: "New list" }));
    const dialog = await screen.findByRole("dialog", { name: "New list" });
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Groceries");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Added to Groceries");
    await waitFor(() => expect(state.lists[0].items.map((i) => i.name)).toEqual(["Halfvolle melk"]));
  });

  it("adds an offer to an existing list, and makes it a favorite", async () => {
    const { state } = fakeBackend({ offers, lists: [list("Weekend")] });
    open("/offers");
    await userEvent.click(await screen.findByRole("button", { name: /^Volle melk/ }));
    const sheet = await screen.findByRole("dialog", { name: "Volle melk" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Favorite at Albert Heijn only" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Volle melk at Albert Heijn is a favorite");
    expect(within(sheet).getByRole("button", { name: "Remove favorite at Albert Heijn" })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Add to list" }));
    await userEvent.click(await screen.findByRole("button", { name: "Weekend" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Added to Weekend");
    // The message on its own, next to its action, as the scenarios find it.
    expect(within(screen.getByRole("status")).getByText("Added to Weekend", { exact: true })).toBeInTheDocument();
    await waitFor(() => expect(state.lists[0].items[0].offer?.supermarket_key).toBe("albert-heijn"));
    // Straight on to that list from the message.
    await userEvent.click(screen.getByRole("button", { name: "Open list" }));
    expect(await screen.findByRole("heading", { name: "Weekend", level: 1 })).toBeInTheDocument();
    expect(window.location.pathname).toBe(`/lists/${state.lists[0].id}`);
  });

  it("shows the favorites on offer first", async () => {
    fakeBackend({ offers, favorites: [{ id: "f1", name: "Halfvolle melk", quantity: null, created_at: "" }] });
    open("/offers");
    const section = await screen.findByRole("region", { name: "Your favorites on offer" });
    expect(within(section).getByRole("button", { name: /^Halfvolle melk/ })).toBeInTheDocument();
  });
});
