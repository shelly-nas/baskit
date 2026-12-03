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

const favorite = (id: string, name: string) => ({ id, name, quantity: null, created_at: "" });
const jumbo = { key: "jumbo", name: "Jumbo" };
const offers = [
  rawOffer("Pindakaas naturel", true, { id: 101 }),
  rawOffer("Pindakaas crunchy", true, { id: 102, supermarket: jumbo, discount: { discountPrice: 2.29, specialDiscount: null } }),
  rawOffer("Hagelslag puur", true, { id: 103 }),
  rawOffer("Koffiebonen", false, { id: 104 }),
];
const favorites = [favorite("f1", "Pindakaas"), favorite("f2", "Hagelslag"), favorite("f3", "Koffiebonen")];

describe("favorites on offer", () => {
  it("counts them on the Favorites tab", async () => {
    fakeBackend({ favorites, offers });
    open("/lists");
    const tabs = await screen.findByRole("navigation", { name: "Main" });
    // The tab keeps its name; the count is its description.
    const tab = within(tabs).getByRole("link", { name: "Favorites" });
    await waitFor(() => expect(tab).toHaveAccessibleDescription("2 favorites on offer"));
    expect(within(tab).getByText("2")).toBeInTheDocument();
  });

  it("shows no counter when none is on offer", async () => {
    fakeBackend({ favorites: [favorite("f3", "Koffiebonen")], offers });
    open("/lists");
    await screen.findByRole("heading", { name: "Lists" });
    const tab = within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Favorites" });
    expect(tab).not.toHaveAccessibleDescription();
    expect(tab.querySelector(".tab-badge")).toBeNull();
  });

  it("says so in the row of a favorite on offer, and shows where on a tap", async () => {
    fakeBackend({ favorites, offers });
    open("/favorites");
    const peanut = await screen.findByRole("button", { name: "Pindakaas On offer" });
    // Not on offer: no tag, nothing to open.
    expect(screen.queryByRole("button", { name: /^Koffiebonen/ })).not.toBeInTheDocument();
    expect(screen.getByText("Koffiebonen")).toBeInTheDocument();

    expect(peanut).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(peanut);
    expect(peanut).toHaveAttribute("aria-expanded", "true");
    const where = screen.getByRole("list", { name: "Pindakaas on offer" });
    expect(within(where).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Pindakaas naturel, Albert Heijn, €1,99",
      "Pindakaas crunchy, Jumbo, €2,29",
    ]);

    await userEvent.click(within(where).getByRole("button", { name: "Pindakaas crunchy, Jumbo, €2,29" }));
    expect(await screen.findByRole("dialog", { name: "Pindakaas crunchy" })).toBeInTheDocument();
  });

  it("closes the offers of a favorite on a second tap", async () => {
    fakeBackend({ favorites, offers });
    open("/favorites");
    const sprinkles = await screen.findByRole("button", { name: "Hagelslag On offer" });
    await userEvent.click(sprinkles);
    expect(screen.getByRole("list", { name: "Hagelslag on offer" })).toBeInTheDocument();
    await userEvent.click(sprinkles);
    expect(screen.queryByRole("list", { name: "Hagelslag on offer" })).not.toBeInTheDocument();
  });
});
