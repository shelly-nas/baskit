import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { anna, fakeServer, storeSignIn } from "../test/api";
import { compareVersions, notesFor, RELEASE_NOTES } from "../lib/releaseNotes";

function open(path: string, user: object, routes: Record<string, any> = {}) {
  storeSignIn(user);
  const fetch = fakeServer({
    "GET auth/me": { body: user },
    "GET lists": { body: [] },
    "GET favorites": { body: [] },
    "GET health": { body: { version: "1.0.0" } },
    "PATCH auth/me": (body: any) => ({ body: { ...user, tour_done: body.tourDone } }),
    ...routes,
  });
  window.history.pushState({}, "", path);
  render(<App />);
  return fetch;
}

const card = () => screen.findByRole("dialog");

describe("the walkthrough", () => {
  it("shows a new account around once, and notes that it did", async () => {
    const fetch = open("/lists", { ...anna, tour_done: false });
    expect(within(await card()).getByRole("heading", { name: "Welcome to Baskit" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show me" }));
    expect(within(await card()).getByRole("heading", { name: "Start with a list" })).toBeInTheDocument();
    expect(screen.getByText("2 of 12")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(within(await card()).getByRole("heading", { name: "Welcome to Baskit" })).toBeInTheDocument();
    // Through every step to the end; it goes to the pages it explains.
    for (let i = 0; i < 11; i++) {
      await userEvent.click(within(await card()).getByRole("button", { name: /^(Show me|Next)$/ }));
    }
    expect(within(await card()).getByRole("heading", { name: "Find this again" })).toBeInTheDocument();
    expect(window.location.pathname).toBe("/profile");
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(window.location.pathname).toBe("/lists");
    const patch = fetch.mock.calls.find(([url, init]) => url === "/api/auth/me" && init?.method === "PATCH");
    expect(JSON.parse(String(patch![1]!.body))).toEqual({ tourDone: true });
  });

  it("can be skipped, and stays in the profile", async () => {
    open("/lists", { ...anna, tour_done: false });
    await card();
    await userEvent.click(screen.getByRole("button", { name: "Skip" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("link", { name: "Profile" }));
    await userEvent.click(await screen.findByRole("button", { name: "How Baskit works" }));
    expect(within(await card()).getByRole("heading", { name: "Welcome to Baskit" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("does not start for someone who saw it", async () => {
    open("/lists", { ...anna, tour_done: true });
    await screen.findByRole("heading", { name: "Lists" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("what's new", () => {
  // The newest release that changes how Baskit works.
  const latest = RELEASE_NOTES.find((n) => n.tour)!;

  it("shows what changed after an update that changes how Baskit works, once per device", async () => {
    open("/lists", { ...anna, tour_done: true }, { "GET health": { body: { version: latest.version } } });
    const dialog = await card();
    expect(within(dialog).getByRole("heading", { name: `What's new in Baskit ${latest.version}` })).toBeInTheDocument();
    expect(within(dialog).getByText(latest.notes[0])).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Show me around" }));
    expect(within(await card()).getByRole("heading", { name: "Welcome to Baskit" })).toBeInTheDocument();
    expect(localStorage.getItem("baskit.notes.seen")).toBe(latest.version);
  });

  it("is not shown again, nor to a new account, and stays under App in the profile", async () => {
    localStorage.setItem("baskit.notes.seen", latest.version);
    open("/profile", { ...anna, tour_done: true }, { "GET health": { body: { version: latest.version } } });
    const notes = await screen.findByText(`What's new in ${latest.version}`);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(notes);
    expect(screen.getByText(latest.notes[0])).toBeVisible();
  });

  it("finds the notes of a version, or of the newest one before it", () => {
    expect(compareVersions("2.10.0", "2.9.1")).toBe(1);
    expect(compareVersions("2.3.0", "2.3.0")).toBe(0);
    expect(notesFor("2.3.5")?.version).toBe("2.3.0");
    expect(notesFor("0.9.0")).toBeNull();
    expect(notesFor("abc1234")).toBeNull();
    expect(notesFor(null)).toBeNull();
  });
});
