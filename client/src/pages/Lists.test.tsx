import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import App from "../App";
import { HOLD_MS } from "./Lists";
import { REFRESH_MS } from "../lists/ListsContext";
import { fakeBackend, item, list, rawOffer } from "../test/backend";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

describe("lists overview", () => {
  const names = () => screen.getAllByRole("link", { name: /items? completed/ }).map((a) => a.getAttribute("aria-label")!.split(",")[0]);

  it("keeps the lists in the order the user dragged them in", async () => {
    // jsdom has no layout: every list card is 80px high with 20px between them.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const index = this.tagName === "LI" ? [...this.parentElement!.children].indexOf(this) : 0;
      return { top: index * 100, height: 80, bottom: index * 100 + 80, left: 0, right: 300, width: 300, x: 0, y: index * 100, toJSON() {} } as DOMRect;
    });
    const { state } = fakeBackend({ lists: [list("Weekend"), list("Drogisterij"), list("Supermarket", [item("Milk")])] });
    open("/lists");
    await screen.findByRole("link", { name: /^Supermarket,/ });
    expect(names()).toEqual(["Weekend", "Drogisterij", "Supermarket"]);

    const card = screen.getByRole("link", { name: /^Supermarket,/ }).closest("li")!;
    fireEvent.pointerDown(card, { clientX: 10, clientY: 240, pointerId: 1 });
    await act(() => new Promise((r) => setTimeout(r, HOLD_MS + 50)));
    fireEvent.pointerMove(card, { clientX: 10, clientY: 20, pointerId: 1 });
    fireEvent.pointerUp(card, { clientX: 10, clientY: 20, pointerId: 1 });
    fireEvent.click(screen.getByRole("link", { name: /^Supermarket,/ }));

    expect(names()).toEqual(["Supermarket", "Weekend", "Drogisterij"]);
    await waitFor(() => expect(state.lists.map((l) => l.name)).toEqual(["Supermarket", "Weekend", "Drogisterij"]));
    // The drop is not a tap: the list did not open.
    expect(screen.getByRole("heading", { name: "Lists", level: 1 })).toBeInTheDocument();
  });

  it("a quick tap or a scroll does not drag", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend"), list("Supermarket")] });
    open("/lists");
    const card = (await screen.findByRole("link", { name: /^Supermarket,/ })).closest("li")!;
    fireEvent.pointerDown(card, { clientX: 10, clientY: 140, pointerId: 1 });
    fireEvent.pointerMove(card, { clientX: 10, clientY: 60, pointerId: 1 });
    await act(() => new Promise((r) => setTimeout(r, HOLD_MS + 50)));
    fireEvent.pointerUp(card, { clientX: 10, clientY: 60, pointerId: 1 });
    expect(names()).toEqual(["Weekend", "Supermarket"]);
    expect(state.lists.map((l) => l.name)).toEqual(["Weekend", "Supermarket"]);
  });

  it("moves a list with Alt and an arrow key", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend"), list("Drogisterij"), list("Supermarket")] });
    open("/lists");
    const card = await screen.findByRole("link", { name: /^Weekend,/ });
    card.focus();
    await userEvent.keyboard("{Alt>}{ArrowDown}{ArrowDown}{/Alt}");
    expect(names()).toEqual(["Drogisterij", "Supermarket", "Weekend"]);
    await waitFor(() => expect(state.lists.map((l) => l.name)).toEqual(["Drogisterij", "Supermarket", "Weekend"]));
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(names()).toEqual(["Drogisterij", "Supermarket", "Weekend"]);
  });

  it("puts a red dot on a shared list where someone else added items, until you look", async () => {
    const { state } = fakeBackend({
      lists: [list("Household", [item("Milk")], { added_by_name: "Bram" }), list("Weekend")],
    });
    open("/lists");
    const card = await screen.findByRole("link", { name: /^Household, Bram added items,/ });
    expect(within(card).getByText(/Bram added items/)).toBeInTheDocument();
    const tab = within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Lists" });
    expect(tab).toHaveTextContent("1");
    expect(tab).toHaveAccessibleDescription("items added to 1 shared list");
    await userEvent.click(card);
    await screen.findByRole("heading", { name: "Household", level: 1 });
    await waitFor(() => expect(state.lists[0].added_by_name).toBeNull());
    expect(tab).not.toHaveTextContent("1");
  });

  it("marks a list shared with you as new until you open it, with a red count on the tab", async () => {
    const { state } = fakeBackend({
      lists: [
        list("Household", [item("Milk")], {
          role: "editor",
          is_new: true,
          owner: { id: "u2", display_name: "Bram", email: "bram@baskit.demo" },
        }),
      ],
    });
    open("/lists");
    const card = await screen.findByRole("link", { name: /^Household, new,/ });
    expect(within(card).getByText("New")).toBeInTheDocument();
    const tab = within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Lists" });
    expect(tab).toHaveTextContent("1");
    expect(tab).toHaveAccessibleDescription("1 new list shared with you");
    await userEvent.click(card);
    await screen.findByRole("heading", { name: "Household", level: 1 });
    await waitFor(() => expect(state.lists[0].is_new).toBe(false));
    expect(tab).not.toHaveTextContent("1");
  });

  it("shows the lists with progress and who shares them", async () => {
    fakeBackend({
      lists: [
        list("Weekend", [item("Coffee", { is_completed: true }), item("Bread")]),
        list("Household", [], {
          role: "editor",
          owner: { id: "u2", display_name: "Bram", email: "bram@baskit.demo" },
        }),
        list("Party", [item("Chips")], {
          members: [
            { id: "u2", display_name: "Bram", email: "b@x" },
            { id: "u3", display_name: "Cees", email: "c@x" },
          ],
        }),
      ],
    });
    open("/lists");
    expect(await screen.findByRole("link", { name: "Weekend, 1/2 items completed" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Household, 0/0 items completed, Shared by Bram" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Party, 0/1 item completed, Shared with 2 people" })).toBeInTheDocument();
  });

  it("creates a list from the New list button at the top", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Melk")])] });
    open("/lists");
    await screen.findByRole("link", { name: /Weekend/ });
    expect(screen.getAllByRole("button", { name: "New list" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    const dialog = await screen.findByRole("dialog", { name: "New list" });
    expect(window.location.search).toBe("");
    await userEvent.type(within(dialog).getByLabelText("Name"), "Party");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("heading", { name: "Party", level: 1 })).toBeInTheDocument();
  });

  it("shows New list at the top only on Lists", async () => {
    fakeBackend({ lists: [list("Weekend")] });
    open("/favorites");
    await screen.findByRole("heading", { name: "Favorites" });
    expect(screen.queryByRole("button", { name: "New list" })).not.toBeInTheDocument();
  });

  it("invites to create the first list and opens it", async () => {
    fakeBackend();
    open("/lists");
    expect(await screen.findByRole("heading", { name: "No lists yet" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give the list a name");
    await userEvent.type(within(dialog).getByLabelText("Name"), "Weekend");
    await userEvent.click(within(dialog).getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("heading", { name: "Weekend", level: 1 })).toBeInTheDocument();
    expect(window.location.pathname).toMatch(/^\/lists\/[0-9a-f-]{36}$/);
  });

  it("explains when the lists cannot be loaded, and tries again", async () => {
    const { fetch } = fakeBackend({ fail: { "GET lists": [500, "Internal server error"] } });
    open("/lists");
    expect(await screen.findByRole("heading", { name: "Couldn't load your lists" })).toBeInTheDocument();
    fetch.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(fetch).toHaveBeenCalledWith("/api/lists", expect.anything());
  });

  it("fetches the lists again while the app is in view", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Coffee")])] });
    open("/lists");
    await screen.findByRole("link", { name: /^Weekend/ });
    state.lists[0].items.push(item("Milk"));
    await act(() => vi.advanceTimersByTimeAsync(REFRESH_MS));
    expect(await screen.findByRole("link", { name: "Weekend, 0/2 items completed" })).toBeInTheDocument();
    // Coming back to the app fetches at once.
    state.lists[0].items.push(item("Tea"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(await screen.findByRole("link", { name: "Weekend, 0/3 items completed" })).toBeInTheDocument();
    vi.useRealTimers();
  });
});

describe("favorites tab", () => {
  it("adds and removes favorites", async () => {
    fakeBackend({ favorites: [{ id: "f1", name: "Milk", quantity: null, created_at: "" }] });
    open("/favorites");
    expect(await screen.findByText("Milk")).toBeInTheDocument();
    // A favorite's star is filled: it marks one, it is not a button.
    expect(document.querySelector(".favorite-star svg")).toHaveAttribute("fill", "currentColor");
    const field = screen.getByRole("textbox", { name: "Add a favorite" });
    await userEvent.type(field, "Coffee{Enter}");
    expect(await screen.findByText("Coffee")).toBeInTheDocument();
    expect(field).toHaveValue("");
    await userEvent.type(field, "milk{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("milk is already a favorite");
    await userEvent.click(screen.getByRole("button", { name: "Remove Milk from favorites" }));
    await waitFor(() => expect(screen.queryByText("Milk")).not.toBeInTheDocument());
  });

  it("suggests products from the whole catalog and adds one as a favorite", async () => {
    const { state } = fakeBackend({ offers: [rawOffer("Hagelslag puur", false), rawOffer("Pindakaashagelslag")] });
    open("/favorites");
    await screen.findByRole("heading", { name: "No favorites yet" });
    await userEvent.type(screen.getByRole("textbox", { name: "Add a favorite" }), "hagel");
    const products = await screen.findByLabelText("Products");
    expect(within(products).getByRole("button", { name: /Pindakaashagelslag/ })).toHaveTextContent("2e halve prijs");
    await userEvent.click(within(products).getByRole("button", { name: /Hagelslag puur/ }));
    await waitFor(() => expect(state.favorites.map((f) => f.name)).toEqual(["Hagelslag puur"]));
    expect(screen.getByRole("textbox", { name: "Add a favorite" })).toHaveValue("");
    expect(screen.queryByLabelText("Products")).not.toBeInTheDocument();
  });

  it("invites to add the first favorite", async () => {
    fakeBackend();
    open("/favorites");
    expect(await screen.findByRole("heading", { name: "No favorites yet" })).toBeInTheDocument();
  });

  it("shows why favorites cannot be loaded", async () => {
    fakeBackend({ fail: { "GET favorites": [500, "Internal server error"] } });
    open("/favorites");
    expect(await screen.findByText("Internal server error")).toBeInTheDocument();
  });

  it("puts a removed favorite back when the server refuses", async () => {
    fakeBackend({
      favorites: [{ id: "f1", name: "Milk", quantity: null, created_at: "" }],
      fail: { "DELETE favorites/f1": [500, "Try again later"] },
    });
    open("/favorites");
    await userEvent.click(await screen.findByRole("button", { name: "Remove Milk from favorites" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Try again later");
    expect(await screen.findByText("Milk")).toBeInTheDocument();
  });
});
