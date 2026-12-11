import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { anna, fakeServer, storeSignIn } from "../test/api";

const admin = { ...anna, role: "admin" as const };
let users: any[];
const fresh = () => [
  { ...admin, is_active: true, created_at: "", last_login_at: "2026-11-28T10:00:00Z", list_count: 2 },
  {
    id: "u2",
    email: "bram@baskit.demo",
    display_name: "Bram",
    role: "user",
    is_active: true,
    created_at: "",
    last_login_at: null,
    list_count: 1,
  },
];

function openAdmin(
  patch: (body: any) => { status?: number; body?: unknown } = (body) => {
    if (body.role) users[1].role = body.role;
    if (body.isActive !== undefined) users[1].is_active = body.isActive;
    return { body: users[1] };
  },
  routes: Parameters<typeof fakeServer>[0] = {},
  path = "/profile",
) {
  storeSignIn(admin);
  fakeServer({
    "GET auth/me": { body: admin },
    "GET lists": { body: [] },
    "GET favorites": { body: [] },
    "GET admin/stats": {
      body: { users: 4, active_users: 3, users_last_30_days: 2, lists: 5, shared_lists: 1, items: 12 },
    },
    "GET admin/users": { body: users },
    "PATCH admin/users/u2": patch,
    ...routes,
  });
  window.history.pushState({}, "", path);
  render(<App />);
}

beforeEach(() => {
  users = fresh();
});

describe("admin", () => {
  it("opens the users overview from the profile", async () => {
    openAdmin();
    await userEvent.click(await screen.findByRole("button", { name: "Users and usage" }));
    expect(await screen.findByRole("heading", { name: "Users and usage" })).toBeInTheDocument();
    expect(screen.getByText("Shared lists").nextSibling).toHaveTextContent("1");
    const bram = screen.getByRole("listitem", { name: "Bram, bram@baskit.demo" });
    expect(within(bram).getByText(/1 list · last signed in Never/)).toBeInTheDocument();
    // No options for your own account.
    expect(screen.queryByRole("button", { name: "Account options for Anna de Vries" })).not.toBeInTheDocument();
  });

  it("makes someone admin and disables an account", async () => {
    openAdmin();
    await userEvent.click(await screen.findByRole("button", { name: "Users and usage" }));
    await userEvent.click(await screen.findByRole("button", { name: "Account options for Bram" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Make admin" }));
    const bram = screen.getByRole("listitem", { name: "Bram, bram@baskit.demo" });
    expect(await within(bram).findByText("Admin")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Account options for Bram" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Disable account" }));
    expect(await within(bram).findByText("Disabled")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Account options for Bram" }));
    expect(screen.getByRole("menuitem", { name: "Enable account" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Remove admin role" })).toBeInTheDocument();
  });

  it("shows a refusal", async () => {
    openAdmin(() => ({ status: 400, body: { error: "Unknown role" } }));
    await userEvent.click(await screen.findByRole("button", { name: "Users and usage" }));
    await userEvent.click(await screen.findByRole("button", { name: "Account options for Bram" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Make admin" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Unknown role"));
  });

  it("resets a password and copies the temporary one", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    openAdmin(undefined, { "POST admin/users/u2/password": { body: { temporaryPassword: "abcd-efgh-jkmn" } } });
    await userEvent.click(await screen.findByRole("button", { name: "Users and usage" }));
    await userEvent.click(await screen.findByRole("button", { name: "Account options for Bram" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Reset password" }));

    // First a confirmation; cancelling changes nothing.
    const dialog = await screen.findByRole("dialog", { name: "Reset password" });
    expect(dialog).toHaveTextContent("Bram gets a temporary password");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Account options for Bram" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Reset password" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reset password" }));
    const shown = await screen.findByLabelText("Temporary password");
    expect(shown).toHaveTextContent("abcd-efgh-jkmn");
    await userEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeText).toHaveBeenCalledWith("abcd-efgh-jkmn");
    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error("denied"));
    await userEvent.click(screen.getByRole("button", { name: "Copied" }));
    expect(await screen.findByText(/Couldn't copy/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a refused reset", async () => {
    openAdmin(undefined, { "POST admin/users/u2/password": { status: 404, body: { error: "User not found" } } });
    await userEvent.click(await screen.findByRole("button", { name: "Users and usage" }));
    await userEvent.click(await screen.findByRole("button", { name: "Account options for Bram" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Reset password" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reset password" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("User not found"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("goes back to the profile", async () => {
    openAdmin();
    await userEvent.click(await screen.findByRole("button", { name: "Users and usage" }));
    await userEvent.click(await screen.findByRole("button", { name: "Back" }));
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
    // Back on the profile goes on to where the profile was opened from, not to the users again.
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByRole("heading", { name: "Offers" })).toBeInTheDocument();
  });

  it("goes back to the profile when opened directly", async () => {
    openAdmin(undefined, {}, "/admin");
    await userEvent.click(await screen.findByRole("button", { name: "Back" }));
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
  });
});

it("hides the admin menu from a normal user", async () => {
  storeSignIn();
  fakeServer({ "GET auth/me": { body: anna }, "GET lists": { body: [] }, "GET favorites": { body: [] } });
  window.history.pushState({}, "", "/profile");
  render(<App />);
  await screen.findByText("anna@baskit.demo");
  expect(screen.queryByRole("button", { name: "Users and usage" })).not.toBeInTheDocument();
});
