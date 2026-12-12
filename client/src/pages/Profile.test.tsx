import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { anna, fakeServer, storeSignIn, type Reply } from "../test/api";

function openProfile(routes: Record<string, Reply | ((body: any) => Reply)> = {}, user: object = anna) {
  storeSignIn(user);
  const fetch = fakeServer({
    "GET auth/me": { body: user },
    "GET lists": { body: [] },
    "GET favorites": { body: [] },
    ...routes,
  });
  window.history.pushState({}, "", "/profile");
  render(<App />);
  return fetch;
}

const dialog = () => screen.findByRole("dialog");

describe("profile", () => {
  it("sets how often you shop at each store", async () => {
    const fetch = openProfile({
      "GET discounts/supermarkets": {
        body: [
          { key: "jumbo", name: "Jumbo", kind: "supermarket" },
          { key: "lidl", name: "Lidl", kind: "supermarket" },
          { key: "etos", name: "Etos", kind: "drugstore" },
        ],
      },
      "GET stores": { body: { levels: { jumbo: "usual" } } },
      "PUT stores": (body) => ({ body: { levels: body.levels } }),
    });
    const jumbo = await screen.findByRole("radiogroup", { name: "Jumbo" });
    expect(within(jumbo).getByRole("radio", { name: "My store" })).toHaveAttribute("aria-checked", "true");
    const lidl = screen.getByRole("radiogroup", { name: "Lidl" });
    // Every store starts at Sometimes.
    expect(within(lidl).getByRole("radio", { name: "Sometimes" })).toHaveAttribute("aria-checked", "true");
    expect(within(screen.getByRole("group", { name: "Drugstores" })).getByText("Etos")).toBeInTheDocument();
    await userEvent.click(within(lidl).getByRole("radio", { name: "Never" }));
    expect(within(lidl).getByRole("radio", { name: "Never" })).toHaveAttribute("aria-checked", "true");
    const put = fetch.mock.calls.find(([url, init]) => url === "/api/stores" && init?.method === "PUT");
    expect(JSON.parse(String(put![1]!.body))).toEqual({ levels: { jumbo: "usual", lidl: "never" } });
  });

  it("keeps at least one store you shop at", async () => {
    openProfile({
      "GET discounts/supermarkets": { body: [{ key: "jumbo", name: "Jumbo", kind: "supermarket" }] },
      "GET stores": { body: { levels: {} } },
    });
    const jumbo = await screen.findByRole("radiogroup", { name: "Jumbo" });
    await userEvent.click(within(jumbo).getByRole("radio", { name: "Never" }));
    expect(await screen.findByText("Keep at least one store you shop at")).toBeInTheDocument();
    expect(within(jumbo).getByRole("radio", { name: "Sometimes" })).toHaveAttribute("aria-checked", "true");
  });

  it("shows who is signed in", async () => {
    openProfile();
    expect(await screen.findByText("Anna de Vries")).toBeInTheDocument();
    expect(screen.getByText("anna@baskit.demo")).toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();
    expect(within(screen.getByRole("main")).getByText("AD")).toBeInTheDocument();
  });

  it("marks an admin", async () => {
    openProfile({}, { ...anna, role: "admin" });
    expect(await screen.findByText("Admin", { selector: ".badge" })).toBeInTheDocument();
  });

  it("changes the name", async () => {
    const fetch = openProfile({ "PATCH auth/me": (body) => ({ body: { ...anna, display_name: body.displayName } }) });
    await userEvent.click(await screen.findByRole("button", { name: "Change name" }));
    const field = within(await dialog()).getByLabelText("Name");
    expect(field).toHaveValue("Anna de Vries");
    await userEvent.clear(field);
    await userEvent.type(field, "Anna Bakker ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Anna Bakker")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Name changed");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(JSON.parse(String(fetch.mock.calls.at(-1)![1]!.body))).toEqual({ displayName: "Anna Bakker" });
  });

  it("changes the password and shows a refusal in the dialog", async () => {
    let tries = 0;
    openProfile({
      "PATCH auth/me": () =>
        ++tries === 1 ? { status: 400, body: { error: "Current password is incorrect" } } : { body: anna },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Change password" }));
    const box = await dialog();
    await userEvent.type(within(box).getByLabelText("Current password"), "wrong");
    await userEvent.type(within(box).getByLabelText("New password"), "new-password");
    await userEvent.click(within(box).getByRole("button", { name: "Change password" }));
    expect(await within(box).findByRole("alert")).toHaveTextContent("Current password is incorrect");
    await userEvent.click(within(box).getByRole("button", { name: "Change password" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("status")).toHaveTextContent("Password changed");
  });

  it("cancels a dialog", async () => {
    openProfile();
    await userEvent.click(await screen.findByRole("button", { name: "Change name" }));
    await userEvent.click(within(await dialog()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes a dialog with Escape", async () => {
    openProfile();
    await userEvent.click(await screen.findByRole("button", { name: "Change name" }));
    const box = await dialog();
    box.dispatchEvent(new Event("cancel", { cancelable: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("deletes the account with the password", async () => {
    const fetch = openProfile({ "DELETE auth/me": { status: 204 } });
    await userEvent.click(await screen.findByRole("button", { name: "Delete account…" }));
    const box = await dialog();
    await userEvent.type(within(box).getByLabelText("Password"), "baskit-demo");
    await userEvent.click(within(box).getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(JSON.parse(String(fetch.mock.calls.at(-1)![1]!.body))).toEqual({ password: "baskit-demo" });
    expect(localStorage.getItem("baskit.auth.token")).toBeNull();
  });

  it("signs out, and the next sign-in starts on the lists", async () => {
    openProfile({ "POST auth/login": { body: { token: "t2", user: anna } } });
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(localStorage.getItem("baskit.auth.user")).toBeNull();
    expect(window.location.pathname).toBe("/");
    await userEvent.type(screen.getByLabelText("Email"), "anna@baskit.demo");
    await userEvent.type(screen.getByLabelText("Password"), "baskit-demo");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("heading", { name: "Lists" })).toBeInTheDocument();
  });

  it("switches the theme", async () => {
    openProfile();
    const dark = await screen.findByRole("radio", { name: "Dark" });
    await userEvent.click(dark);
    expect(dark).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement).toHaveClass("theme-dark");
    await userEvent.click(screen.getByRole("radio", { name: "System" }));
    expect(document.documentElement).toHaveClass("theme-light");
  });
});
