import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { fakeBackend, item, list, rawOffer } from "../test/backend";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

const urls = (fetch: { mock: { calls: unknown[][] } }) => fetch.mock.calls.map(([url]) => String(url));
/** The bodies of the POST discounts/lookup requests. */
const lookups = (fetch: { mock: { calls: unknown[][] } }) =>
  fetch.mock.calls
    .filter(([url]) => url === "/api/discounts/lookup")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
const row = (name: string) => screen.getByRole("group", { name });
/** How far a row is slid sideways ("" when closed): its Delete button is under it. */
const slid = (name: string) => row(name).querySelector<HTMLElement>(".item-row")!.style.transform;
const heading = (name: string) => screen.findByRole("heading", { name, level: 1 });

/** Drags an item's row sideways by [dx] pixels, as a finger would. */
function swipe(name: string, dx: number, dy = 0) {
  const target = within(row(name)).getByRole("button", { name: `Open ${name}` });
  fireEvent.pointerDown(target, { clientX: 300, clientY: 100, button: 0, pointerId: 1 });
  fireEvent.pointerMove(target, { clientX: 300 + dx / 2, clientY: 100 + dy / 2, pointerId: 1 });
  fireEvent.pointerMove(target, { clientX: 300 + dx, clientY: 100 + dy, pointerId: 1 });
  fireEvent.pointerUp(target, { clientX: 300 + dx, clientY: 100 + dy, pointerId: 1 });
  fireEvent.click(target);
}

describe("a list", () => {
  it("adds items and groups them in the order of the shop", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Wc-papier")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    const field = screen.getByRole("textbox", { name: "Add an item" });
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
    await userEvent.type(field, "Appels");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(field).toHaveValue("");
    const sections = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"));
    expect(sections).toEqual(["Vegetables and fruit", "Household and pets"]);
    await waitFor(() => expect(state.lists[0].items.map((i) => i.name)).toEqual(["Wc-papier", "Appels"]));
  });

  it("sorts as added, and remembers it", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Wc-papier"), item("Appels")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sort as added" }));
    expect(screen.queryByRole("region", { name: "Household and pets" })).not.toBeInTheDocument();
    const names = screen.getAllByRole("group").map((g) => g.getAttribute("aria-label"));
    expect(names).toEqual(["Wc-papier", "Appels"]);
    expect(localStorage.getItem("baskit.lists.sort_by_layout")).toBe("false");
    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sort by shop layout" }));
    expect(screen.getByRole("region", { name: "Household and pets" })).toBeInTheDocument();
  });

  it("checks off an item, and undoes it", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Coffee")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(within(row("Coffee")).getByRole("checkbox", { name: "Mark as done" }));
    expect(screen.getByRole("heading", { name: "Completed (1)" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Checked off Coffee");
    await waitFor(() => expect(state.lists[0].items[0].is_completed).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(within(row("Coffee")).getByRole("checkbox", { name: "Mark as done" })).not.toBeChecked();
    await waitFor(() => expect(state.lists[0].items[0].is_completed).toBe(false));
  });

  it("deletes an item with a long swipe to the left, and undoes it", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Coffee", { quantity: "2 bags" }), item("Tea")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    swipe("Coffee", -200);
    // It slides out first, then goes.
    expect(row("Coffee")).toHaveClass("is-leaving");
    await waitFor(() => expect(screen.queryByRole("group", { name: "Coffee" })).not.toBeInTheDocument());
    // The click that ends the swipe does not open the item.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Removed Coffee");
    await waitFor(() => expect(state.lists[0].items.map((i) => i.name)).toEqual(["Tea"]));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("2 bags")).toBeInTheDocument();
    await waitFor(() => expect(state.lists[0].items.map((i) => i.name)).toContain("Coffee"));
    expect(state.lists[0].items.find((i) => i.name === "Coffee")!.quantity).toBe("2 bags");
  });

  it("shows the Delete button after a short swipe, and closes it on a tap", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Coffee"), item("Tea")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    expect(slid("Coffee")).toBe("");
    swipe("Coffee", -80);
    expect(slid("Coffee")).toBe("translateX(-88px)");
    await userEvent.click(within(row("Coffee")).getByRole("button", { name: "Open Coffee" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(slid("Coffee")).toBe("");

    swipe("Coffee", -80);
    await userEvent.click(screen.getByRole("button", { name: "Delete Coffee" }));
    await waitFor(() => expect(screen.queryByRole("group", { name: "Coffee" })).not.toBeInTheDocument());
  });

  it("opens the row to its Delete button with the keyboard, and closes it when leaving", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Coffee"), item("Tea")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    act(() => within(row("Coffee")).getByRole("button", { name: "Delete Coffee" }).focus());
    expect(slid("Coffee")).toBe("translateX(-88px)");
    act(() => within(row("Tea")).getByRole("button", { name: "Delete Tea" }).focus());
    expect(slid("Coffee")).toBe("");
    expect(slid("Tea")).toBe("translateX(-88px)");
  });

  it("leaves the row alone when scrolling, a tiny move or a cancelled swipe", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Coffee")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    swipe("Coffee", -30, 200);
    swipe("Coffee", -20);
    expect(slid("Coffee")).toBe("");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    const target = within(row("Coffee")).getByRole("button", { name: "Open Coffee" });
    fireEvent.pointerDown(target, { clientX: 300, clientY: 100, button: 0 });
    fireEvent.pointerMove(target, { clientX: 100, clientY: 100 });
    fireEvent.pointerCancel(target);
    expect(row("Coffee")).toBeInTheDocument();
    expect(slid("Coffee")).toBe("");
    // A right-button press is not a swipe.
    fireEvent.pointerDown(target, { clientX: 300, clientY: 100, button: 2 });
    fireEvent.pointerMove(target, { clientX: 50, clientY: 100 });
    fireEvent.pointerUp(target);
    expect(row("Coffee")).toBeInTheDocument();
  });

  it("hints at offers for an item, and notes the one picked behind it", async () => {
    const lidl = { key: "lidl", name: "Lidl" };
    const offers = [
      rawOffer("Chocomel 6 x 200 ml", true, { id: 1, packSize: "6 x 200 ml", pricePerUnit: { value: 2.74, unit: "l" } }),
      rawOffer("Chocomel in blik", true, { id: 2, supermarket: lidl }),
      rawOffer("Chocomel 1 liter", true, { id: 3, supermarket: lidl, packSize: "1 liter", pricePerUnit: { value: 1.99, unit: "l" } }),
    ];
    const { state, fetch } = fakeBackend({
      offers,
      lists: [list("Weekend", [item("Chocomel", { quantity: "2" }), item("Tandpasta"), item("Chocomel bar", { is_completed: true })])],
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(await within(row("Chocomel")).findByRole("button", { name: "Chocomel is on offer" }));
    // One request for the whole list, not one per item.
    expect(lookups(fetch)).toEqual([{ names: ["chocomel", "tandpasta"], supermarkets: [], sort: "unitPrice", limit: 10, check: true }]);
    expect(urls(fetch).filter((url) => /discounts\/(search|check-name)/.test(url))).toEqual([]);
    // No offers, or checked off: no hint.
    expect(within(row("Tandpasta")).queryByRole("button", { name: /is on offer/ })).not.toBeInTheDocument();
    expect(within(row("Chocomel bar")).queryByRole("button", { name: /is on offer/ })).not.toBeInTheDocument();

    const sheet = await screen.findByRole("dialog", { name: "Chocomel on offer" });
    expect(within(sheet).getByText(/3 offers this week/)).toBeInTheDocument();
    const picks = within(sheet).getAllByRole("button", { name: /^Pick / }).map((b) => b.getAttribute("aria-label"));
    expect(picks).toEqual([
      "Pick Chocomel 1 liter at Lidl",
      "Pick Chocomel 6 x 200 ml at Albert Heijn",
      "Pick Chocomel in blik at Lidl",
    ]);
    expect(within(sheet).getByText("Lidl · size unknown")).toBeInTheDocument();
    expect(within(sheet).getByText("per unit unknown")).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Pick Chocomel 1 liter at Lidl" }));

    // The item keeps its name and quantity; the offer is noted behind it, and the tag names its store.
    expect(screen.getByRole("status")).toHaveTextContent("Lidl offer noted on Chocomel");
    expect(within(row("Chocomel")).getByText("€1,99")).toBeInTheDocument();
    const tag = within(row("Chocomel")).getByRole("button", { name: "Chocomel: offer at Lidl" });
    expect(tag).toHaveTextContent("@ Lidl");
    await waitFor(() => expect(state.lists[0].items[0].offer?.supermarket_name).toBe("Lidl"));
    expect(state.lists[0].items[0]).toMatchObject({ name: "Chocomel", quantity: "2", category: "dairy" });

    // Pick another, then unpick it.
    await userEvent.click(tag);
    let again = await screen.findByRole("dialog", { name: "Chocomel on offer" });
    expect(within(again).getByText(/You picked the one at Lidl/)).toBeInTheDocument();
    await userEvent.click(within(again).getByRole("button", { name: "Pick Chocomel 6 x 200 ml at Albert Heijn" }));
    await userEvent.click(within(row("Chocomel")).getByRole("button", { name: "Chocomel: offer at Albert Heijn" }));
    again = await screen.findByRole("dialog", { name: "Chocomel on offer" });
    await userEvent.click(within(again).getByRole("button", { name: "Unpick Chocomel 6 x 200 ml at Albert Heijn" }));
    expect(screen.getByRole("status")).toHaveTextContent("Albert Heijn offer taken off Chocomel");
    expect(within(row("Chocomel")).getByRole("button", { name: "Chocomel is on offer" })).toHaveTextContent("On offer");
    await waitFor(() => expect(state.lists[0].items[0].offer).toBeNull());
  });

  it("unpicks an offer that is no longer on offer", async () => {
    const snapshot = {
      product_id: 9,
      supermarket_key: "dirk",
      supermarket_name: "Dirk",
      price: 0.99,
      original_price: null,
      special_discount: "1 + 1 gratis",
      expire_date: "2099-01-01T00:00:00Z",
    };
    const { state } = fakeBackend({ offers: [], lists: [list("Weekend", [item("Hagelslag", { offer: snapshot })])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(within(row("Hagelslag")).getByRole("button", { name: "Hagelslag: offer at Dirk" }));
    const sheet = await screen.findByRole("dialog", { name: "Hagelslag on offer" });
    expect(within(sheet).getByText("No offers this week.", { exact: false })).toBeInTheDocument();
    expect(within(sheet).getByText("Dirk · picked earlier")).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Unpick the offer at Dirk" }));
    await waitFor(() => expect(state.lists[0].items[0].offer).toBeNull());
    // Not on offer anywhere now: no tag.
    expect(within(row("Hagelslag")).queryByRole("button", { name: /offer/ })).not.toBeInTheDocument();
  });

  it("shows the server's message when picking an offer fails", async () => {
    fakeBackend({
      offers: [rawOffer("Feta blok", true, { id: 1 })],
      lists: [list("Weekend", [item("Feta (blok)", { category: "cheeseAndCuts" })])],
      fail: { "PATCH lists/.*": [409, "This list changed"] },
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(await screen.findByRole("button", { name: "Feta (blok) is on offer" }));
    const sheet = await screen.findByRole("dialog", { name: "Feta (blok) on offer" });
    expect(within(sheet).getByText(/^1 offer this week/)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Pick Feta blok at Albert Heijn" }));
    expect(await screen.findByText("This list changed")).toBeInTheDocument();
  });

  it("unchecks a completed item, and puts it back when its name is added again", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Coffee", { is_completed: true })])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.type(screen.getByRole("textbox", { name: "Add an item" }), "coffee{Enter}");
    expect(within(row("Coffee")).getByRole("checkbox", { name: "Mark as done" })).toBeInTheDocument();
    expect(state.lists[0].items).toHaveLength(1);
    await userEvent.click(within(row("Coffee")).getByRole("checkbox", { name: "Mark as done" }));
    await userEvent.click(within(row("Coffee")).getByRole("checkbox", { name: "Mark as not done" }));
    expect(screen.queryByRole("heading", { name: /Completed/ })).not.toBeInTheDocument();
  });

  it("suggests earlier items while typing", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Tea")])], suggestions: ["Coffee", "Coffee beans", "Tea"] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.type(screen.getByRole("textbox", { name: "Add an item" }), "e");
    const suggestions = await screen.findByLabelText("Suggestions");
    // Tea is already on the list.
    expect(
      within(suggestions)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Coffee", "Coffee beans"]);
    await userEvent.click(within(suggestions).getByRole("button", { name: "Coffee" }));
    expect(row("Coffee")).toBeInTheDocument();
    expect(screen.queryByLabelText("Suggestions")).not.toBeInTheDocument();
  });

  it("puts favorites on offer on the list from the tag, and takes one off again", async () => {
    const { state } = fakeBackend({
      lists: [list("Weekend", [item("Tea"), item("Bread", { is_completed: true })])],
      favorites: [
        { id: "f1", name: "Milk", quantity: null, created_at: "" },
        { id: "f2", name: "Tea", quantity: null, created_at: "" },
        { id: "f3", name: "Bread", quantity: null, created_at: "" },
        { id: "f4", name: "Coffee", quantity: null, created_at: "" },
      ],
      // Coffee is not on offer: it stays out of the sheet.
      offers: [rawOffer("Milk", true, { id: 1 }), rawOffer("Tea", true, { id: 2 }), rawOffer("Bread", true, { id: 3 })],
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    // Nothing above the list: the favorites on offer sit behind the tag in the add field, counted.
    expect(screen.queryByRole("button", { name: "Add Milk" })).not.toBeInTheDocument();
    const tag = await screen.findByRole("button", { name: "Favorites on offer, 2 not on the list" });
    expect(tag).toHaveTextContent("2");
    await userEvent.click(tag);
    const sheet = await screen.findByRole("dialog", { name: "Favorites on offer" });
    expect(within(sheet).queryByText("Coffee")).not.toBeInTheDocument();
    expect(within(sheet).getAllByText("Albert Heijn €1,99")).toHaveLength(3);
    // Tea is on the list already: a check, not a +.
    expect(within(sheet).getByRole("button", { name: "Tea is on the list. Take it off" })).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Add Milk" }));
    expect(await within(sheet).findByRole("button", { name: "Milk is on the list. Take it off" })).toBeInTheDocument();
    // A checked-off favorite goes back on the list.
    await userEvent.click(within(sheet).getByRole("button", { name: "Add Bread" }));
    await waitFor(() => expect(state.lists[0].items.find((i) => i.name === "Bread")?.is_completed).toBe(false));
    await userEvent.click(within(sheet).getByRole("button", { name: "Tea is on the list. Take it off" }));
    expect(await within(sheet).findByRole("button", { name: "Add Tea" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Removed Tea");
    await waitFor(() => expect(state.lists[0].items.some((i) => i.name === "Tea")).toBe(false));
  });

  it("says so when no favorite is on offer, and points to Favorites", async () => {
    fakeBackend({ lists: [list("Weekend")], favorites: [{ id: "f1", name: "Milk", quantity: null, created_at: "" }] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(screen.getByRole("button", { name: "Favorites on offer" }));
    const sheet = await screen.findByRole("dialog", { name: "Favorites on offer" });
    expect(within(sheet).getByText(/None of your favorites is on offer/)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Go to Favorites" }));
    await waitFor(() => expect(window.location.pathname).toBe("/favorites"));
  });

  it("makes an item a favorite, sets its quantity and removes it", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Coffee")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(screen.getByRole("button", { name: "Open Coffee" }));
    let sheet = await screen.findByRole("dialog", { name: "Coffee" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Add to favorites" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Added Coffee to favorites");
    await waitFor(() => expect(state.favorites.map((f) => f.name)).toEqual(["Coffee"]));

    await userEvent.click(screen.getByRole("button", { name: "Open Coffee" }));
    sheet = await screen.findByRole("dialog", { name: "Coffee" });
    await userEvent.type(within(sheet).getByLabelText("Quantity"), "2 bags");
    await userEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("2 bags")).toBeInTheDocument();
    await waitFor(() => expect(state.lists[0].items[0].quantity).toBe("2 bags"));

    await userEvent.click(screen.getByRole("button", { name: "Open Coffee" }));
    sheet = await screen.findByRole("dialog", { name: "Coffee" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Remove from favorites" }));
    await waitFor(() => expect(state.favorites).toEqual([]));

    await userEvent.click(screen.getByRole("button", { name: "Open Coffee" }));
    sheet = await screen.findByRole("dialog", { name: "Coffee" });
    await userEvent.click(within(sheet).getByRole("button", { name: "Remove from list" }));
    expect(screen.queryByRole("group", { name: "Coffee" })).not.toBeInTheDocument();
    expect(screen.getByText(/This list is empty/)).toBeInTheDocument();
  });

  it("closes the item sheet", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Coffee")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(screen.getByRole("button", { name: "Open Coffee" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open Coffee" }));
    (await screen.findByRole("dialog")).dispatchEvent(new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("removes the completed items", async () => {
    fakeBackend({ lists: [list("Weekend", [item("Coffee", { is_completed: true }), item("Tea")])] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Remove completed items" }));
    expect(screen.queryByRole("group", { name: "Coffee" })).not.toBeInTheDocument();
    expect(row("Tea")).toBeInTheDocument();
  });

  it("renames and deletes the list", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend")] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    let dialog = await screen.findByRole("dialog");
    const field = within(dialog).getByLabelText("Name");
    await userEvent.clear(field);
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Give the list a name");
    await userEvent.type(field, "Saturday");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await heading("Saturday")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete list" }));
    dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(window.location.pathname).toBe("/lists"));
    expect(state.lists).toHaveLength(0);
  });

  it("shares the list and stops sharing", async () => {
    const { state } = fakeBackend({ lists: [list("Household", [item("Milk")])] });
    open("/lists/l-Household");
    await heading("Household");
    await userEvent.click(screen.getByRole("button", { name: "Share list" }));
    const sheet = await screen.findByRole("dialog", { name: 'Share "Household"' });
    const email = within(sheet).getByLabelText("Email address");
    await userEvent.type(email, "nobody@baskit.demo");
    await userEvent.click(within(sheet).getByRole("button", { name: "Share" }));
    expect(await within(sheet).findByRole("alert")).toHaveTextContent(
      "nobody@baskit.demo has no Baskit account yet. Ask them to create one, then share again.",
    );
    await userEvent.clear(email);
    await userEvent.type(email, "bram@baskit.demo");
    await userEvent.click(within(sheet).getByRole("button", { name: "Share" }));
    expect(await within(sheet).findByText("Bram")).toBeInTheDocument();
    expect(screen.getByText("Shared with Bram")).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Stop sharing with Bram" }));
    await waitFor(() => expect(within(sheet).queryByText("Bram")).not.toBeInTheDocument());
    await waitFor(() => expect(state.lists[0].members).toHaveLength(0));
  });

  it("lets someone it is shared with leave it", async () => {
    const { state } = fakeBackend({
      lists: [list("Household", [], { role: "editor", owner: { id: "u2", display_name: "Bram", email: "b@x" } })],
    });
    open("/lists/l-Household");
    await heading("Household");
    expect(screen.getByText("Shared by Bram")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Share list" }));
    expect(await screen.findByText("Only Bram can share this list with others.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Leave list" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Leave" }));
    await waitFor(() => expect(window.location.pathname).toBe("/lists"));
    expect(state.lists).toHaveLength(0);
  });

  it("shows the server's message and the real state when a change fails", async () => {
    fakeBackend({
      lists: [list("Weekend", [item("Coffee")])],
      fail: { "PATCH lists/l-Weekend/items/i-Coffee": [403, "Not allowed"] },
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.click(within(row("Coffee")).getByRole("checkbox", { name: "Mark as done" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Not allowed"));
    expect(within(row("Coffee")).getByRole("checkbox", { name: "Mark as done" })).not.toBeChecked();
  });

  it("goes back to the lists, and closes the menu on Escape or a tap outside", async () => {
    fakeBackend({ lists: [list("Weekend")] });
    open("/lists/l-Weekend");
    await heading("Weekend");
    // The list has its own buttons at the top instead of search and profile.
    expect(screen.queryByRole("link", { name: "Profile" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.click(screen.getByRole("heading", { name: "Weekend" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("link", { name: /^Weekend/ })).toBeInTheDocument();
  });

  it("says so when the list is gone", async () => {
    fakeBackend({ lists: [] });
    open("/lists/l-Gone");
    expect(await screen.findByRole("heading", { name: "This list no longer exists" })).toBeInTheDocument();
  });
});

describe("offers in a list", () => {
  it("suggests plain names from the catalog and adds one in its shop section", async () => {
    const { state } = fakeBackend({
      lists: [list("Weekend")],
      offers: [
        rawOffer("AH Halfvolle melk 1 liter", true, { id: 1 }),
        rawOffer("Campina Halfvolle melk 1,5 l", false, { id: 2 }),
        rawOffer("Hagelslag puur", false, { id: 3 }),
      ],
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await userEvent.type(screen.getByRole("textbox", { name: "Add an item" }), "melk");
    const suggestions = await screen.findByLabelText("Suggestions");
    // A name, not one product at one store; names without the typed word are left out.
    await waitFor(() =>
      expect(within(suggestions).getAllByRole("button").map((b) => b.textContent)).toEqual(["Halfvolle melk"]),
    );
    await userEvent.click(within(suggestions).getByRole("button", { name: "Halfvolle melk" }));
    await waitFor(() => expect(state.lists[0].items[0]).toMatchObject({ name: "Halfvolle melk", category: "dairy", offer: null }));
    // Matched in the background: on offer, nothing picked.
    expect(await within(row("Halfvolle melk")).findByRole("button", { name: "Halfvolle melk is on offer" })).toHaveTextContent(
      "On offer",
    );
  });

  it("puts a typed item in the shop section the catalog gives it, when its words give none", async () => {
    const { state } = fakeBackend({
      lists: [list("Weekend", [item("Labneh"), item("Melk"), item("Tzatziki")])],
      // Melk has a section from its word already: the catalog does not overrule it.
      categories: { labneh: "dairy", melk: "sweets" },
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await waitFor(() => expect(state.lists[0].items.find((i) => i.name === "Labneh")?.category).toBe("dairy"));
    expect(within(await screen.findByRole("region", { name: "Dairy and eggs" })).getByText("Labneh")).toBeInTheDocument();
    expect(state.lists[0].items.find((i) => i.name === "Melk")?.category).toBeNull();
    // No category in the catalog either: it stays under Other.
    expect(state.lists[0].items.find((i) => i.name === "Tzatziki")?.category).toBeNull();
    expect(within(screen.getByRole("region", { name: "Other" })).getByText("Tzatziki")).toBeInTheDocument();
  });

  it("marks an item no store sells, and fixes the typo in one tap", async () => {
    const { state, fetch } = fakeBackend({
      lists: [list("Weekend", [item("Chocomle"), item("Something for Sunday")])],
      offers: [rawOffer("Chocomel vol", false)],
      unknown: { chocomle: "Chocomel", "something for sunday": null },
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    const typo = await screen.findByRole("button", { name: "Open Chocomle, not found in any store" });
    expect(screen.getByRole("button", { name: "Open Something for Sunday, not found in any store" })).toBeInTheDocument();
    // The lookup of the list's offers answered the checks too.
    expect(urls(fetch).filter((url) => url.includes("check-name"))).toEqual([]);
    await userEvent.click(typo);
    const sheet = await screen.findByRole("dialog", { name: "Chocomle" });
    expect(within(sheet).getByText(/No store sells "Chocomle"/)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole("button", { name: "Change to Chocomel" }));
    await waitFor(() => expect(state.lists[0].items[0].name).toBe("Chocomel"));
    expect(await screen.findByRole("button", { name: "Open Chocomel" })).toBeInTheDocument();
    // No suggestion: check the spelling, or rename it by hand.
    await userEvent.click(screen.getByRole("button", { name: "Open Something for Sunday, not found in any store" }));
    const other = await screen.findByRole("dialog", { name: "Something for Sunday" });
    expect(within(other).getByText(/Check the spelling, or keep it as it is/)).toBeInTheDocument();
    const name = within(other).getByLabelText("Name");
    await userEvent.clear(name);
    await userEvent.type(name, "Taart");
    await userEvent.click(within(other).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(state.lists[0].items[1].name).toBe("Taart"));
  });

  it("only hints at offers of stores that are not set to Never", async () => {
    const { fetch } = fakeBackend({
      lists: [list("Weekend", [item("Chocomel")])],
      offers: [rawOffer("Chocomel vol", true, { supermarket: { key: "lidl", name: "Lidl" } })],
      supermarkets: [
        { key: "albert-heijn", name: "Albert Heijn" },
        { key: "lidl", name: "Lidl" },
      ],
      levels: { lidl: "never" },
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    await waitFor(() => expect(lookups(fetch)).toHaveLength(1));
    // Not even for a moment: no lookup ran before the stores were known.
    expect(lookups(fetch)[0]).toMatchObject({ names: ["chocomel"], supermarkets: ["albert-heijn"] });
    expect(within(row("Chocomel")).queryByRole("button", { name: /on offer/ })).not.toBeInTheDocument();
  });

  it("asks per item as before when the lookup fails", async () => {
    const { fetch } = fakeBackend({
      lists: [list("Weekend", [item("Chocomel"), item("Chocomle")])],
      offers: [rawOffer("Chocomel vol"), rawOffer("Chocomel blik", true, { supermarket: { key: "lidl", name: "Lidl" } })],
      supermarkets: [
        { key: "albert-heijn", name: "Albert Heijn" },
        { key: "lidl", name: "Lidl" },
      ],
      levels: { lidl: "never" },
      unknown: { chocomle: "Chocomel" },
      fail: { "POST discounts/lookup": [502, "Bad gateway"] },
    });
    open("/lists/l-Weekend");
    await heading("Weekend");
    expect(await within(row("Chocomel")).findByRole("button", { name: "Chocomel is on offer" })).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Open Chocomle, not found in any store" })).toBeInTheDocument();
    expect(urls(fetch)).toEqual(
      expect.arrayContaining([
        "/api/discounts/search?sort=unitPrice&limit=10&offset=0&q=chocomel&supermarket=albert-heijn",
        "/api/discounts/check-name?q=chocomle",
      ]),
    );
    // Never a search at all stores (Lidl is Never).
    expect(urls(fetch).filter((url) => url.includes("discounts/search")).every((url) => url.includes("supermarket="))).toBe(true);
  });

});
