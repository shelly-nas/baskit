import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AppVersion, UpdatePrompt } from "./UpdatePrompt";
import * as newBuild from "../lib/newBuild";

let report: (script: string) => void;
let watching: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  watching = vi.fn<() => void>();
  vi.spyOn(newBuild, "watchForNewBuild").mockImplementation((onNewBuild) => {
    watching();
    report = onNewBuild;
    return () => {};
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const health = (version: string) =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ status: "healthy", version }))));

it("offers an update once a new build is out, and reloads on request", async () => {
  const reload = vi.spyOn(newBuild, "reloadApp").mockResolvedValue();
  render(<UpdatePrompt />);
  expect(screen.queryByText("A new version is available")).not.toBeInTheDocument();

  act(() => report("/assets/index-new.js"));
  expect(screen.getByRole("status")).toHaveTextContent("A new version is available");
  await userEvent.click(screen.getByRole("button", { name: "Update" }));
  expect(reload).toHaveBeenCalled();
});

it("can be dismissed for that build, and asks again for a newer one", async () => {
  const { unmount } = render(<UpdatePrompt />);
  act(() => report("/assets/index-new.js"));
  await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(screen.queryByText("A new version is available")).not.toBeInTheDocument();
  expect(localStorage.getItem("baskit.update.dismissed")).toBe("/assets/index-new.js");

  // Still dismissed after the app opens again with the same new build out.
  unmount();
  render(<UpdatePrompt />);
  act(() => report("/assets/index-new.js"));
  expect(screen.queryByText("A new version is available")).not.toBeInTheDocument();

  act(() => report("/assets/index-newer.js"));
  expect(screen.getByText("A new version is available")).toBeInTheDocument();
});

it("watches once for the prompt and the profile together", () => {
  health("f1c5b4e");
  render(
    <>
      <UpdatePrompt />
      <AppVersion />
    </>,
  );
  expect(watching).toHaveBeenCalledTimes(1);
});

it("shows the running version with a Reload button", async () => {
  health("f1c5b4e");
  const reload = vi.spyOn(newBuild, "reloadApp").mockResolvedValue();
  render(<AppVersion />);
  expect(await screen.findByText("Version f1c5b4e")).toBeInTheDocument();
  expect(screen.queryByText("Update available")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(reload).toHaveBeenCalled();
});

it("offers the update in the profile, also after the prompt was dismissed", async () => {
  health("f1c5b4e");
  const reload = vi.spyOn(newBuild, "reloadApp").mockResolvedValue();
  render(
    <>
      <UpdatePrompt />
      <AppVersion />
    </>,
  );
  act(() => report("/assets/index-new.js"));
  await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  const app = screen.getByRole("region", { name: "App" });
  expect(app).toHaveTextContent("Update available");
  expect(screen.queryByRole("button", { name: "Reload" })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Update" }));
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
