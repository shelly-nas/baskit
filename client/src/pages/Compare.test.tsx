import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { fakeBackend, item, list, rawOffer } from "../test/backend";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

const comparison = {
  itemCount: 2,
  supermarkets: [
    {
      key: "jumbo",
      name: "Jumbo",
      total: 4.1,
      matched: 1,
      missing: ["i-Brood"],
      lines: [
        { itemId: "i-Melk", count: 2, lineTotal: 4.1, product: { ...rawOffer("Jumbo melk", false), price: 2.05 } },
      ],
    },
    {
      key: "albert-heijn",
      name: "Albert Heijn",
      total: 5.48,
      matched: 2,
      missing: [],
      lines: [
        {
          itemId: "i-Melk",
          count: 2,
          lineTotal: 3.98,
          product: {
            ...rawOffer("AH melk", true, { packSize: "1 liter", pricePerUnit: { value: 1.99, unit: "l" } }),
            price: 1.99,
          },
        },
        { itemId: "i-Brood", count: 1, lineTotal: 1.5, product: { ...rawOffer("AH brood", false), price: 1.5 } },
      ],
    },
    { key: "lidl", name: "Lidl", total: 0, matched: 0, missing: ["i-Melk", "i-Brood"], lines: [] },
  ],
};

describe("compare prices", () => {
  it("shows the store with the most items first, with its lines", async () => {
    const { fetch } = fakeBackend({
      lists: [list("Weekend", [item("Melk", { quantity: "2" }), item("Brood"), item("Tea", { is_completed: true })])],
      comparison,
    });
    open("/lists/l-Weekend");
    await userEvent.click(await screen.findByRole("button", { name: "Compare prices" }));
    expect(await screen.findByRole("heading", { name: "Compare prices", level: 1 })).toBeInTheDocument();
    const stores = await screen.findAllByRole("group");
    expect(stores.map((s) => s.querySelector(".t-heading")!.textContent)).toEqual(["Albert Heijn", "Jumbo"]);
    expect(within(stores[0]).getByText("All 2 items found")).toBeInTheDocument();
    expect(within(stores[0]).getByText("Best choice")).toBeInTheDocument();
    expect(within(stores[0]).getByText("2 x Melk")).toBeInTheDocument();
    expect(within(stores[0]).getByText("AH melk")).toBeInTheDocument();
    expect(within(stores[0]).getByText("2e halve prijs")).toBeInTheDocument();
    expect(within(stores[0]).getByText("€3,98")).toBeInTheDocument();
    expect(within(stores[1]).getByText("1 of 2 items found")).toBeInTheDocument();
    expect(screen.getByText(/compared on price per kilo, liter or piece/)).toBeInTheDocument();
    expect(within(stores[0]).getByText("1 liter · €1,99/l")).toBeInTheDocument();
    expect(within(stores[0]).getByText("Price per unit unknown")).toBeInTheDocument();
    expect(within(stores[0]).getByText("1 item compared on price only")).toBeInTheDocument();
    expect(within(stores[1]).getByText("1 item compared on price only")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/discounts/compare", expect.objectContaining({ method: "POST" }));
    const body = JSON.parse(String(fetch.mock.calls.find((c) => c[0] === "/api/discounts/compare")![1]!.body));
    expect(body.items).toEqual([
      { id: "i-Melk", query: "Melk", count: 2 },
      { id: "i-Brood", query: "Brood", count: 1 },
    ]);
  });

  it("explains a failure and tries again", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Melk")])], fail: { "POST discounts/compare": [502, "x"] } });
    open("/lists/l-Weekend/compare");
    expect(await screen.findByRole("heading", { name: "Could not compare prices" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Could not compare prices" })).toBeInTheDocument();
  });

  it("says when no store has the items, and goes back to the list", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Melk")])], comparison: { itemCount: 1, supermarkets: [] } });
    open("/lists/l-Weekend/compare");
    expect(await screen.findByRole("heading", { name: "No prices found" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("heading", { name: "Weekend", level: 1 })).toBeInTheDocument();
  });

  it("has nothing to compare for a list that is done", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Melk", { is_completed: true })])] });
    open("/lists/l-Weekend/compare");
    expect(await screen.findByText("There is nothing left to buy on this list.")).toBeInTheDocument();
  });
});
