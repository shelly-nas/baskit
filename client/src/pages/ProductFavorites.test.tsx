import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { clearFavoriteDeals } from "../offers/favoriteDeals";
import { fakeBackend, rawOffer } from "../test/backend";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

beforeEach(clearFavoriteDeals);

const ah = { id: 101, supermarket_key: "albert-heijn", supermarket_name: "Albert Heijn" };
const jumbo = { key: "jumbo", name: "Jumbo" };
const byName = { id: "f1", name: "Pindakaas", quantity: null, created_at: "", product: null };
const product = { id: "f2", name: "Calvé pindakaas", quantity: null, created_at: "", product: ah };

const running = { discountPrice: 2.99, originalPrice: 4.29, specialDiscount: "1+1 gratis", expireDate: "2099-01-01T00:00:00Z", active: true };

/** The product endpoint of the scraper: the product at Albert Heijn and the same product at Jumbo. */
const detail = ({ here = false, atJumbo = false } = {}) => ({
  ...rawOffer("Calvé pindakaas", false, { id: 101 }),
  currentDiscount: here ? running : null,
  sameProduct: [rawOffer("Calvé pindakaas 350g", atJumbo, { id: 202, supermarket: jumbo })],
});

describe("favorites by name and for this product", () => {
  it("shows the two kinds apart, each with what it matches", async () => {
    fakeBackend({ favorites: [byName, product], products: { 101: detail() } });
    open("/favorites");
    const names = await screen.findByRole("region", { name: "By name" });
    expect(within(names).getByText(/every product with this name at your stores, any brand/i)).toBeInTheDocument();
    expect(within(names).getByText("Pindakaas")).toBeInTheDocument();
    const products = screen.getByRole("region", { name: "This product" });
    expect(within(products).getByText(/exactly this product, at each of your stores/i)).toBeInTheDocument();
    expect(within(products).getByText("Calvé pindakaas")).toBeInTheDocument();
    expect(within(names).queryByText("Calvé pindakaas")).not.toBeInTheDocument();
  });

  it("searches like Products, and a tap opens the product to favorite it", async () => {
    const { state } = fakeBackend({
      offers: [rawOffer("Calvé pindakaas", false, { id: 101 }), rawOffer("Pindakaas naturel", true, { id: 303 })],
    });
    open("/favorites");
    await screen.findByRole("heading", { name: "No favorites yet" });
    await userEvent.type(screen.getByRole("searchbox", { name: "Search a product to favorite" }), "pindakaas{Enter}");
    expect(await screen.findByText(/cheapest per unit first/)).toBeInTheDocument();
    expect(window.location.search).toBe("?q=pindakaas");
    // The same Filters as a search in Products.
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /^Calvé pindakaas, Albert Heijn/ }));
    const sheet = await screen.findByRole("dialog", { name: "Calvé pindakaas" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Favorite this product" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Calvé pindakaas is a favorite");
    expect(state.favorites[0]).toMatchObject({ name: "Calvé pindakaas", product: ah });

    // By name, the searched word is the name it suggests.
    await userEvent.click(within(sheet).getByRole("button", { name: "Favorite by name" }));
    const dialog = await screen.findByRole("dialog", { name: "Favorite by name" });
    expect(within(dialog).getByLabelText("Name")).toHaveValue("pindakaas");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(state.favorites).toHaveLength(2));
    expect(state.favorites[1]).toMatchObject({ name: "pindakaas", product: null });
    await userEvent.click(within(await screen.findByRole("dialog", { name: "Calvé pindakaas" })).getByRole("button", { name: "Close" }));
    expect(screen.getByText(/“pindakaas” is a favorite by name/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(await screen.findByRole("region", { name: "This product" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search a product to favorite" })).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Filters" })).not.toBeInTheDocument();
  });

  it("makes the searched name a favorite in one tap", async () => {
    const { state } = fakeBackend({ offers: [rawOffer("Pindakaas naturel")] });
    open("/favorites?q=Pindakaas");
    await userEvent.click(await screen.findByRole("button", { name: "Favorite “Pindakaas” by name" }));
    await waitFor(() => expect(state.favorites).toMatchObject([{ name: "Pindakaas", product: null }]));
    expect(await screen.findByRole("status")).toHaveTextContent("Pindakaas is a favorite by name");
  });

  it("says why a name cannot be a favorite", async () => {
    fakeBackend({ favorites: [], fail: { "POST favorites": [409, "Pindakaas is already a favorite"] } });
    open("/favorites?q=Pindakaas");
    await userEvent.click(await screen.findByRole("button", { name: "Favorite “Pindakaas” by name" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Pindakaas is already a favorite");
  });

  it("finds a product favorite on offer at any of the user's stores, cheapest first", async () => {
    fakeBackend({ favorites: [product], products: { 101: detail({ here: true, atJumbo: true }) } });
    open("/favorites");
    await userEvent.click(await screen.findByRole("button", { name: "Calvé pindakaas On offer" }));
    const where = screen.getByRole("list", { name: "Calvé pindakaas on offer" });
    expect(within(where).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Calvé pindakaas 350g, Jumbo, €1,99",
      "Calvé pindakaas, Albert Heijn, €2,99",
    ]);
    const tab = within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Favorites" });
    await waitFor(() => expect(tab).toHaveAccessibleDescription("1 favorite on offer"));
  });

  it("finds it on offer at another store when its own store has no offer", async () => {
    fakeBackend({ favorites: [product], products: { 101: detail({ atJumbo: true }) } });
    open("/favorites");
    await userEvent.click(await screen.findByRole("button", { name: "Calvé pindakaas On offer" }));
    expect(screen.getByRole("button", { name: "Calvé pindakaas 350g, Jumbo, €1,99" })).toBeInTheDocument();
  });

  it("shows no offer for a product favorite that is nowhere on offer", async () => {
    fakeBackend({ favorites: [product], products: { 101: detail() } });
    open("/favorites");
    expect(await screen.findByText("Calvé pindakaas")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("On offer")).not.toBeInTheDocument());
  });

  it("makes an offer in Products a favorite, as this product or by name", async () => {
    const { state } = fakeBackend({ offers: [rawOffer("Calvé pindakaas", true, { id: 101 })] });
    open("/offers");
    await userEvent.click(await screen.findByRole("button", { name: /^Calvé pindakaas/ }));
    const sheet = await screen.findByRole("dialog", { name: "Calvé pindakaas" });

    await userEvent.click(within(sheet).getByRole("button", { name: "Favorite this product" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Calvé pindakaas is a favorite");
    expect(state.favorites[0]).toMatchObject({ name: "Calvé pindakaas", product: ah });

    await userEvent.click(within(sheet).getByRole("button", { name: "Favorite by name" }));
    const dialog = await screen.findByRole("dialog", { name: "Favorite by name" });
    expect(within(dialog).getByText(/every product with this name at your stores, any brand/i)).toBeInTheDocument();
    const name = within(dialog).getByLabelText("Name");
    // Without a search, the product's name without its size and brand-specific words.
    await userEvent.clear(name);
    await userEvent.type(name, "Pindakaas");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(state.favorites).toHaveLength(2));
    expect(state.favorites[1]).toMatchObject({ name: "Pindakaas", product: null });

    // Back from the dialog the sheet is drawn again.
    const again = await screen.findByRole("dialog", { name: "Calvé pindakaas" });
    await userEvent.click(within(again).getByRole("button", { name: "Remove this product from favorites" }));
    await waitFor(() => expect(state.favorites.map((f) => f.name)).toEqual(["Pindakaas"]));
  });
});
