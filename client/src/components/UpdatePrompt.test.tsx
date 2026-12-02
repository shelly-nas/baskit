import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppVersion, UpdatePrompt } from "./UpdatePrompt";
import * as newBuild from "../lib/newBuild";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("offers an update once a new build is out, and reloads on request", async () => {
  let report = () => {};
  vi.spyOn(newBuild, "watchForNewBuild").mockImplementation((onNewBuild) => {
    report = onNewBuild;
    return () => {};
  });
  const reload = vi.spyOn(newBuild, "reloadApp").mockResolvedValue();
  render(<UpdatePrompt />);
  expect(screen.queryByText("A new version is available")).not.toBeInTheDocument();

  act(() => report());
  expect(screen.getByRole("status")).toHaveTextContent("A new version is available");
  await userEvent.click(screen.getByRole("button", { name: "Update" }));
  expect(reload).toHaveBeenCalled();
});

it("shows the running version with a Reload button", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ status: "healthy", version: "f1c5b4e" }))));
  const reload = vi.spyOn(newBuild, "reloadApp").mockResolvedValue();
  render(<AppVersion />);
  expect(await screen.findByText("Version f1c5b4e")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(reload).toHaveBeenCalled();
});

it("says the version is unknown when the server does not answer", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 502 })));
  render(<AppVersion />);
  expect(await screen.findByText("Version unknown")).toBeInTheDocument();
});

it("says the version is unknown when offline", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
  render(<AppVersion />);
  expect(await screen.findByText("Version unknown")).toBeInTheDocument();
});
