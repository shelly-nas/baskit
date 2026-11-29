import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { fakeBackend, item, list } from "../test/backend";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

const banner = () => screen.queryByText(/^Offline:/);
const goOnline = (state: { offline: boolean }) =>
  act(async () => {
    state.offline = false;
    window.dispatchEvent(new Event("online"));
  });

describe("offline", () => {
  it("keeps a change on the device and sends it when the connection is back", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Coffee"), item("Tea")])] });
    open("/lists/l-Weekend");
    await screen.findByRole("heading", { name: "Weekend", level: 1 });
    state.offline = true;
    const coffee = screen.getByRole("group", { name: "Coffee" });
    await userEvent.click(within(coffee).getByRole("checkbox", { name: "Mark as done" }));
    expect(await screen.findByText(/^Offline:.* 1 change waiting\.$/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Completed (1)" })).toBeInTheDocument();
    // A second change waits behind the first, even if the server were reachable.
    await userEvent.type(screen.getByRole("textbox", { name: "Add an item" }), "Milk{Enter}");
    expect(await screen.findByText(/2 changes waiting\.$/)).toBeInTheDocument();
    expect(JSON.parse(JSON.parse(localStorage.getItem("flutter.baskit.lists.outbox.u1")!))).toHaveLength(2);

    await goOnline(state);
    await waitFor(() => expect(banner()).not.toBeInTheDocument());
    expect(state.lists[0].items.find((i) => i.name === "Coffee")!.is_completed).toBe(true);
    expect(state.lists[0].items.map((i) => i.name)).toContain("Milk");
    expect(localStorage.getItem("flutter.baskit.lists.outbox.u1")).toBeNull();
  });

  it("opens with the lists kept on the device", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Coffee")])] });
    const first = open("/lists");
    await screen.findByRole("link", { name: /^Weekend/ });
    first.unmount();
    state.offline = true;
    open("/lists");
    expect(await screen.findByRole("link", { name: /^Weekend/ })).toBeInTheDocument();
    expect(await screen.findByText(/^Offline:/)).toBeInTheDocument();
  });

  it("sends changes that waited from an earlier visit", async () => {
    const { state } = fakeBackend({ lists: [list("Weekend", [item("Coffee")])] });
    localStorage.setItem(
      "flutter.baskit.lists.outbox.u1",
      JSON.stringify(
        JSON.stringify([
          { method: "PATCH", path: "lists/l-Gone/items/x", body: { is_completed: true } },
          { method: "PATCH", path: "lists/l-Weekend/items/i-Coffee", body: { is_completed: true } },
        ]),
      ),
    );
    open("/lists");
    // The first one is refused (the list is gone) and dropped; the second arrives.
    await waitFor(() => expect(state.lists[0].items[0].is_completed).toBe(true));
    expect(await screen.findByRole("link", { name: "Weekend, 1/1 item completed" })).toBeInTheDocument();
  });

  it("creates a list without a connection", async () => {
    const { state } = fakeBackend();
    open("/lists");
    await screen.findByRole("heading", { name: "No lists yet" });
    state.offline = true;
    await userEvent.click(screen.getByRole("button", { name: "New list" }));
    await userEvent.type(within(await screen.findByRole("dialog")).getByLabelText("Name"), "Camping");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("heading", { name: "Camping", level: 1 })).toBeInTheDocument();
    await goOnline(state);
    await waitFor(() => expect(state.lists.map((l) => l.name)).toEqual(["Camping"]));
  });

  it("forgets the lists on this device when signing out", async () => {
    fakeBackend({ lists: [list("Weekend")] });
    open("/profile");
    await screen.findByText("anna@baskit.demo");
    await waitFor(() => expect(localStorage.getItem("flutter.baskit.lists.copy.u1")).not.toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(localStorage.getItem("flutter.baskit.lists.copy.u1")).toBeNull();
  });
});
