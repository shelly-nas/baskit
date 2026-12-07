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
const anyStore = { id: "f1", name: "Pindakaas", quantity: null, created_at: "", product: null };
const oneStore = { id: "f2", name: "Calvé pindakaas", quantity: null, created_at: "", product: ah };

/** The product endpoint of the scraper, with or without an offer running. */
const detail = (onOffer: boolean) => ({
  ...rawOffer("Calvé pindakaas", false, { id: 101 }),
  currentDiscount: onOffer
    ? { discountPrice: 2.99, originalPrice: 4.29, specialDiscount: "1+1 gratis", expireDate: "2099-01-01T00:00:00Z", active: true }
    : null,
});

describe("favorites for any store and for one product", () => {
  it("shows the two kinds apart, each with what it matches", async () => {
    fakeBackend({ favorites: [anyStore, oneStore], products: { 101: detail(false) } });
    open("/favorites");
    const any = await screen.findByRole("region", { name: "Any store" });
    expect(within(any).getByText(/every offer with this name, at all stores/)).toBeInTheDocument();
    expect(within(any).getByText("Pindakaas")).toBeInTheDocument();
    const one = screen.getByRole("region", { name: "One product at one store" });
    expect(within(one).getByText(/only this product, only at that store/i)).toBeInTheDocument();
    expect(within(one).getByText("Calvé pindakaas")).toBeInTheDocument();
    expect(within(one).getByText("Only at Albert Heijn")).toBeInTheDocument();
    expect(within(any).queryByText("Calvé pindakaas")).not.toBeInTheDocument();
  });

  it("adds a typed name for any store, and a picked product for its store only", async () => {
    const { state } = fakeBackend({ offers: [rawOffer("Calvé pindakaas", false, { id: 101 })] });
    open("/favorites");
    await screen.findByRole("heading", { name: "No favorites yet" });
    const field = screen.getByRole("textbox", { name: "Add a favorite" });
    await userEvent.type(field, "Pindakaas{Enter}");
    await waitFor(() => expect(state.favorites).toHaveLength(1));
    expect(state.favorites[0]).toMatchObject({ name: "Pindakaas", product: null });

    await userEvent.type(field, "calvé");
    const products = await screen.findByLabelText("Products");
    expect(screen.getByText(/to match it at every store, or pick one product to follow it at its store only/)).toBeInTheDocument();
    await userEvent.click(within(products).getByRole("button", { name: /Calvé pindakaas/ }));
    await waitFor(() => expect(state.favorites).toHaveLength(2));
    expect(state.favorites[1]).toMatchObject({ name: "Calvé pindakaas", product: ah });
  });

  it("finds a product favorite on offer at its own store only", async () => {
    fakeBackend({
      favorites: [oneStore],
      products: { 101: detail(true) },
      // The search would find it at Jumbo too: a product favorite does not search.
      offers: [rawOffer("Calvé pindakaas", true, { id: 202, supermarket: { key: "jumbo", name: "Jumbo" } })],
    });
    open("/favorites");
    const row = await screen.findByRole("button", { name: "Calvé pindakaas Only at Albert Heijn On offer" });
    await userEvent.click(row);
    const where = screen.getByRole("list", { name: "Calvé pindakaas on offer" });
    expect(within(where).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Calvé pindakaas, Albert Heijn, €2,99",
    ]);
    const tab = within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Favorites" });
    await waitFor(() => expect(tab).toHaveAccessibleDescription("1 favorite on offer"));
  });

  it("shows no offer for a product favorite whose product has none", async () => {
    fakeBackend({ favorites: [oneStore], products: { 101: detail(false) } });
    open("/favorites");
    expect(await screen.findByText("Only at Albert Heijn")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("On offer")).not.toBeInTheDocument());
  });

  it("makes an offer a favorite at its store, or under a name at any store", async () => {
    const { state } = fakeBackend({ offers: [rawOffer("Calvé pindakaas", true, { id: 101 })] });
    open("/offers");
    await userEvent.click(await screen.findByRole("button", { name: /^Calvé pindakaas/ }));
    const sheet = await screen.findByRole("dialog", { name: "Calvé pindakaas" });

    await userEvent.click(within(sheet).getByRole("button", { name: "Favorite at Albert Heijn only" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Calvé pindakaas at Albert Heijn is a favorite");
    expect(state.favorites[0]).toMatchObject({ name: "Calvé pindakaas", product: ah });
    expect(within(sheet).getByRole("button", { name: "Remove favorite at Albert Heijn" })).toBeInTheDocument();

    await userEvent.click(within(sheet).getByRole("button", { name: "Favorite at any store" }));
    const dialog = await screen.findByRole("dialog", { name: "Favorite at any store" });
    expect(within(dialog).getByText(/matches offers with this name at every store/i)).toBeInTheDocument();
    const name = within(dialog).getByLabelText("Name");
    expect(name).toHaveValue("Calvé pindakaas");
    await userEvent.clear(name);
    await userEvent.type(name, "Pindakaas");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(state.favorites).toHaveLength(2));
    expect(state.favorites[1]).toMatchObject({ name: "Pindakaas", product: null });

    // Back from the dialog the sheet is drawn again.
    const again = await screen.findByRole("dialog", { name: "Calvé pindakaas" });
    await userEvent.click(within(again).getByRole("button", { name: "Remove favorite at Albert Heijn" }));
    await waitFor(() => expect(state.favorites.map((f) => f.name)).toEqual(["Pindakaas"]));
  });
});
