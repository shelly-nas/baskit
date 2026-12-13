import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { fakeBackend, rawOffer } from "../test/backend";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

const lidl = { key: "lidl", name: "Lidl" };
const plus = { key: "plus", name: "PLUS" };
const products = [
  rawOffer("Chocomel vol", false, { id: 1, price: 2.15, supermarket: plus, packSize: "1 liter", pricePerUnit: { value: 2.15, unit: "l" } }),
  rawOffer("Chocomel 1 liter", true, {
    id: 2,
    supermarket: lidl,
    packSize: "1 liter",
    pricePerUnit: { value: 1.39, unit: "l" },
    discount: { originalPrice: 1.99, discountPrice: 1.39, specialDiscount: null, discountPercentage: 30, expireDate: "2099-01-01T00:00:00Z" },
  }),
  rawOffer("Chocomel 200 ml", false, { id: 3, price: 0.49, supermarket: lidl, packSize: "200 ml", pricePerUnit: { value: 2.45, unit: "l" } }),
  rawOffer("Chocomel 6 x 200 ml", true, { id: 4, packSize: "1 liter", pricePerUnit: { value: 2.74, unit: "l" } }),
  rawOffer("Chocomel repen", false, { id: 5, price: 1.2, packSize: "4 stuks", pricePerUnit: { value: 0.3, unit: "stuk" } }),
  rawOffer("Chocomel in blik", false, { id: 6, price: 0.75, supermarket: lidl }),
];

const names = (region: string) =>
  within(screen.getByRole("region", { name: region }))
    .getAllByRole("button")
    .map((b) => b.getAttribute("aria-label"));

describe("compare products", () => {
  it("lists every product cheapest per unit first, offers marked", async () => {
    const { fetch } = fakeBackend({ offers: products });
    open("/offers?q=chocomel");
    expect(await screen.findByRole("region", { name: "Per litre" })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/discounts/search?sort=unitPrice&limit=100&offset=0&q=chocomel&scope=all", undefined);
    expect(names("Per litre")).toEqual([
      "Chocomel 1 liter, Lidl, €1,39/l",
      "Chocomel vol, PLUS, €2,15/l",
      "Chocomel 200 ml, Lidl, €2,45/l",
      "Chocomel 6 x 200 ml, Albert Heijn, €2,74/l",
    ]);
    const best = screen.getByRole("button", { name: "Chocomel 1 liter, Lidl, €1,39/l" });
    expect(within(best).getByText("Best value")).toBeInTheDocument();
    expect(within(best).getByText("On offer")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /6 x 200 ml/ })).getByText("2e halve prijs")).toBeInTheDocument();
    // Other units apart; no pack size: price only, last.
    expect(names("Per piece")).toEqual(["Chocomel repen, Albert Heijn, €0,30 each"]);
    expect(names("Pack size unknown")).toEqual(["Chocomel in blik, Lidl, €0,75"]);
    expect(screen.getByText("6 products, cheapest per unit first")).toBeInTheDocument();
    // An offer a regular price still beats per unit says so.
    expect(within(screen.getByRole("button", { name: /6 x 200 ml/ })).getByText("A regular price is cheaper")).toBeInTheDocument();
    expect(within(best).queryByText("A regular price is cheaper")).not.toBeInTheDocument();
  });

  it("leaves out stores set to Never and marks my own", async () => {
    const { fetch } = fakeBackend({
      offers: products,
      supermarkets: [{ key: "albert-heijn", name: "Albert Heijn" }, lidl, plus],
      levels: { plus: "never", lidl: "usual" },
    });
    open("/offers?q=chocomel");
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        "/api/discounts/search?sort=unitPrice&limit=100&offset=0&q=chocomel&supermarket=albert-heijn%2Clidl&scope=all",
        undefined,
      ),
    );
    await waitFor(() => expect(names("Per litre")).not.toContain("Chocomel vol, PLUS, €2,15/l"));
    expect(within(screen.getByRole("button", { name: "Chocomel 1 liter, Lidl, €1,39/l" })).getByText(/Your store/)).toBeInTheDocument();
    // No store filter here: that is Your stores in the profile.
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    const panel = await screen.findByRole("dialog", { name: "Filters" });
    expect(within(panel).queryByText(/stores/i)).not.toBeInTheDocument();
  });

  it("filters on a pack size and on offers only, in the Filters panel", async () => {
    fakeBackend({ offers: products });
    open("/offers?q=chocomel");
    await screen.findByRole("region", { name: "Per litre" });
    await userEvent.click(screen.getByRole("button", { name: "Filters" }));
    let panel = await screen.findByRole("dialog", { name: "Filters" });
    // Only sizes more than one product comes in.
    expect(within(panel).queryByRole("radio", { name: "200 ml" })).not.toBeInTheDocument();
    await userEvent.click(within(panel).getByRole("radio", { name: "1 liter" }));
    expect(names("Per litre")).toHaveLength(3);
    expect(screen.queryByRole("region", { name: "Per piece" })).not.toBeInTheDocument();
    await userEvent.click(within(panel).getByRole("switch", { name: "On offer only" }));
    expect(names("Per litre")).toEqual(["Chocomel 1 liter, Lidl, €1,39/l", "Chocomel 6 x 200 ml, Albert Heijn, €2,74/l"]);
    await userEvent.click(within(panel).getByRole("button", { name: "Done" }));
    // The button counts what is on; Clear filters puts everything back.
    expect(screen.getByRole("button", { name: "Filters, 2 on" })).toHaveTextContent("2");
    await userEvent.click(screen.getByRole("button", { name: "Filters, 2 on" }));
    panel = await screen.findByRole("dialog", { name: "Filters" });
    await userEvent.click(within(panel).getByRole("button", { name: "Clear filters" }));
    expect(within(panel).getByRole("radio", { name: "All sizes" })).toHaveAttribute("aria-checked", "true");
    expect(names("Per litre")).toHaveLength(4);
    expect(window.location.search).toBe("?q=chocomel&filters=1");
  });

  it("opens a product, and searches something else", async () => {
    fakeBackend({ offers: [...products, rawOffer("Pindakaas", false, { id: 7, packSize: "350 g", pricePerUnit: { value: 7.11, unit: "kg" } })] });
    open("/offers?q=chocomel");
    await userEvent.click(await screen.findByRole("button", { name: "Chocomel in blik, Lidl, €0,75" }));
    expect(await screen.findByRole("dialog", { name: "Chocomel in blik" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    const field = screen.getByRole("searchbox", { name: "Search products" });
    await userEvent.clear(field);
    await userEvent.type(field, "pinda{Enter}");
    expect(await screen.findByRole("button", { name: "Pindakaas, Albert Heijn, €7,11/kg" })).toBeInTheDocument();
    // One unit: no unit heading; one product: no "Best value".
    expect(screen.queryByText("Per kilo")).not.toBeInTheDocument();
    expect(screen.queryByText("Best value")).not.toBeInTheDocument();
  });

  it("retries after an error", async () => {
    fakeBackend({ offers: products, fail: { "GET discounts/search.*": [502, "Bad gateway"] } });
    open("/offers?q=chocomel");
    expect(await screen.findByRole("heading", { name: "Couldn't load products" })).toBeInTheDocument();
    fakeBackend({ offers: products });
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "Per litre" })).toBeInTheDocument();
  });

  it("says when nothing matches", async () => {
    fakeBackend({ offers: products });
    open("/offers?q=tandpasta");
    expect(await screen.findByRole("heading", { name: "No products found" })).toBeInTheDocument();
    expect(screen.getByText(/Nothing matches "tandpasta"/)).toBeInTheDocument();
  });

  it("says when there are more products than it shows", async () => {
    const many = Array.from({ length: 101 }, (_, i) => rawOffer(`Melk ${i}`, false, { id: 100 + i }));
    fakeBackend({ offers: many });
    open("/offers?q=melk");
    expect(await screen.findByText("The first 100 of 101 products, cheapest per unit first")).toBeInTheDocument();
  });
});
