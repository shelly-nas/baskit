import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { anna, fakeServer, storeSignIn } from "./test/api";

function open(path = "/") {
  window.history.pushState({}, "", path);
  return render(<App />);
}

const signInScreen = () => screen.findByRole("heading", { name: "Sign in" });

describe("signing in", () => {
  it("starts on the sign-in screen", async () => {
    open();
    await signInScreen();
    expect(screen.getByRole("button", { name: "New here? Create an account" })).toBeInTheDocument();
  });

  it("signs in and keeps the token on the device", async () => {
    const fetch = fakeServer({ "POST auth/login": { body: { token: "t1", user: anna } } });
    open();
    await userEvent.type(await screen.findByLabelText("Email"), " anna@baskit.demo ");
    await userEvent.type(screen.getByLabelText("Password"), "baskit-demo");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Find the best offers across all supermarkets")).toBeInTheDocument();
    expect(JSON.parse(String(fetch.mock.calls[0][1]!.body))).toEqual({
      email: "anna@baskit.demo",
      password: "baskit-demo",
    });
    expect(localStorage.getItem("flutter.baskit.auth.token")).toBe('"t1"');
    expect(window.location.pathname).toBe("/offers");
  });

  it("shows why a sign-in is refused", async () => {
    fakeServer({ "POST auth/login": { status: 401, body: { error: "Email or password is incorrect" } } });
    open();
    await userEvent.type(await screen.findByLabelText("Email"), "anna@baskit.demo");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("creates an account", async () => {
    const fetch = fakeServer({
      "POST auth/register": { status: 201, body: { token: "t2", user: { ...anna, display_name: "Dana" } } },
    });
    open();
    await userEvent.click(await screen.findByRole("button", { name: "New here? Create an account" }));
    expect(screen.getByRole("heading", { name: "Create an account" })).toBeInTheDocument();
    expect(screen.getByText("At least 8 characters")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Name"), "Dana ");
    await userEvent.type(screen.getByLabelText("Email"), "dana@baskit.test");
    await userEvent.type(screen.getByLabelText("Password"), "secret-password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    await screen.findByText("Find the best offers across all supermarkets");
    expect(JSON.parse(String(fetch.mock.calls[0][1]!.body))).toEqual({
      displayName: "Dana",
      email: "dana@baskit.test",
      password: "secret-password",
    });
  });

  it("switches back from creating an account", async () => {
    open();
    await userEvent.click(await screen.findByRole("button", { name: "New here? Create an account" }));
    await userEvent.click(screen.getByRole("button", { name: "I already have an account" }));
    await signInScreen();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
  });
});

describe("a stored sign-in", () => {
  it("is checked with the server", async () => {
    storeSignIn();
    fakeServer({ "GET auth/me": { body: { ...anna, display_name: "Anna" } } });
    open("/profile");
    expect(await screen.findByText("Anna")).toBeInTheDocument();
  });

  it("is forgotten when the server refuses it", async () => {
    storeSignIn();
    fakeServer({ "GET auth/me": { status: 401, body: { error: "Sign in again" } } });
    open();
    await signInScreen();
    expect(localStorage.getItem("flutter.baskit.auth.token")).toBeNull();
  });

  it("is used without a connection", async () => {
    storeSignIn();
    fakeServer({ "GET auth/me": "offline" });
    open("/profile");
    expect(await screen.findByText("Anna de Vries")).toBeInTheDocument();
  });

  it("without a connection and no kept user shows the sign-in screen", async () => {
    localStorage.setItem("flutter.baskit.auth.token", JSON.stringify("t"));
    localStorage.setItem("flutter.baskit.auth.user", JSON.stringify("{broken"));
    fakeServer({ "GET auth/me": "offline" });
    open();
    await signInScreen();
  });
});

describe("the tab bar", () => {
  beforeEach(() => {
    storeSignIn();
    fakeServer({ "GET auth/me": { body: anna } });
  });

  it("goes between the tabs and marks the current one", async () => {
    open();
    const nav = await screen.findByRole("navigation", { name: "Main" });
    await waitFor(() =>
      expect(within(nav).getByRole("link", { name: "Offers" })).toHaveAttribute("aria-current", "page"),
    );
    await userEvent.click(within(nav).getByRole("link", { name: "Lists" }));
    expect(await screen.findByRole("heading", { name: "Lists" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Lists" })).toHaveAttribute("aria-current", "page");
    await userEvent.click(within(nav).getByRole("link", { name: "Favorites" }));
    expect(await screen.findByRole("heading", { name: "Favorites" })).toBeInTheDocument();
  });

  it("opens the profile from the button at the top", async () => {
    open();
    const profile = await screen.findByRole("link", { name: "Profile" });
    expect(profile).toHaveTextContent("AD");
    await userEvent.click(profile);
    expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
    expect(profile).toHaveAttribute("aria-current", "page");
    // No tab is current on the profile, so the tab bar shows no selection.
    expect(screen.getByRole("navigation", { name: "Main" }).querySelector(".tabbar-indicator")).toBeNull();
  });

  it("opens the search field and searches", async () => {
    open("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Search" }));
    expect(screen.queryByRole("link", { name: "Profile" })).not.toBeInTheDocument();
    const field = screen.getByRole("searchbox", { name: "Search products" });
    expect(field).toHaveFocus();
    await userEvent.type(field, "melk");
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(field).toHaveValue("");
    await userEvent.type(field, " melk {Enter}");
    expect(await screen.findByRole("heading", { name: 'Searching for "melk"' })).toBeInTheDocument();
    expect(window.location.search).toBe("?q=melk");
  });

  it("an empty search goes to the offers", async () => {
    open("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Search" }));
    await userEvent.type(screen.getByRole("searchbox"), "{Enter}");
    await waitFor(() => expect(window.location.pathname).toBe("/offers"));
    expect(window.location.search).toBe("");
  });

  it("closes the search field with the close button or Escape", async () => {
    open("/lists");
    await userEvent.click(await screen.findByRole("button", { name: "Search" }));
    await userEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Profile" })).toBeInTheDocument();
  });

  it("becomes compact while scrolling down", async () => {
    const { container } = open();
    await screen.findByRole("navigation", { name: "Main" });
    const dock = container.querySelector(".tabbar")!;
    const scrollTo = (y: number) => {
      Object.defineProperty(window, "scrollY", { value: y, configurable: true });
      window.dispatchEvent(new Event("scroll"));
    };
    scrollTo(4);
    expect(dock).not.toHaveClass("is-compact");
    scrollTo(200);
    await waitFor(() => expect(dock).toHaveClass("is-compact"));
    scrollTo(100);
    await waitFor(() => expect(dock).not.toHaveClass("is-compact"));
    scrollTo(0);
  });

  it("sends unknown paths to the offers", async () => {
    open("/nothing-here");
    await screen.findByText("Find the best offers across all supermarkets");
    expect(window.location.pathname).toBe("/offers");
  });
});
