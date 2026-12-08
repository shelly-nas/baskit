import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../App";
import { fakeBackend } from "../test/backend";

function open(path: string) {
  window.history.pushState({}, "", path);
  return render(<App />);
}

const stores = [
  { key: "albert-heijn", name: "Albert Heijn", kind: "supermarket" },
  { key: "jumbo", name: "Jumbo", kind: "supermarket" },
  { key: "kruidvat", name: "Kruidvat", kind: "drugstore" },
  { key: "etos", name: "Etos", kind: "drugstore" },
];

/** A browser with Web Push: permission is asked, the subscription is made. */
function withPush(permission: NotificationPermission = "default", answer: NotificationPermission = "granted") {
  const subscription = {
    endpoint: "https://push.example.com/1",
    toJSON: () => ({ endpoint: "https://push.example.com/1", keys: { p256dh: "p", auth: "a" } }),
    unsubscribe: vi.fn(async () => true),
  };
  let subscribed = permission === "granted";
  const pushManager = {
    getSubscription: vi.fn(async () => (subscribed ? subscription : null)),
    subscribe: vi.fn(async () => {
      subscribed = true;
      return subscription;
    }),
  };
  const registration = { pushManager };
  const notification = { permission, requestPermission: vi.fn(async () => answer) };
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", notification);
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
      getRegistration: vi.fn(async () => registration),
    },
  });
  return { pushManager, notification, subscription };
}

afterEach(() => {
  vi.unstubAllGlobals();
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
});

describe("notifications in the profile", () => {
  it("picks favorite supermarkets and drugstores, and what to hear about", async () => {
    const { state } = fakeBackend({ supermarkets: stores });
    open("/profile");
    const section = await screen.findByRole("region", { name: "Notifications" });
    const drugstores = await within(section).findByRole("group", { name: "Drugstores" });
    expect(within(section).getByRole("group", { name: "Supermarkets" })).toHaveTextContent("Albert HeijnJumbo");

    await userEvent.click(within(drugstores).getByRole("button", { name: "Kruidvat" }));
    await userEvent.click(within(section).getByRole("button", { name: "Jumbo" }));
    await waitFor(() => expect(state.notifications.stores).toEqual(["kruidvat", "jumbo"]));
    expect(within(drugstores).getByRole("button", { name: "Kruidvat" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(within(section).getByRole("button", { name: "Jumbo" }));
    await waitFor(() => expect(state.notifications.stores).toEqual(["kruidvat"]));

    const favorites = within(section).getByRole("switch", { name: /Favorites on offer/ });
    const folders = within(section).getByRole("switch", { name: /New offers/ });
    expect(favorites).toBeChecked();
    expect(folders).not.toBeChecked();
    await userEvent.click(folders);
    await userEvent.click(favorites);
    await waitFor(() => expect(state.notifications).toMatchObject({ favorites: false, new_offers: true }));
    expect(within(section).getByText("At most one notification a day, in the morning.")).toBeInTheDocument();
  });

  it("explains a browser without notifications, such as Safari outside the Home Screen", async () => {
    fakeBackend({ supermarkets: stores });
    open("/profile");
    expect(await screen.findByText(/add Baskit to the Home Screen first/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Turn on notifications" })).not.toBeInTheDocument();
  });

  it("says when the server has no notifications set up", async () => {
    fakeBackend({ notifications: { public_key: null, stores: [], favorites: true, new_offers: false } });
    open("/profile");
    expect(await screen.findByText("Notifications are not set up on this server yet.")).toBeInTheDocument();
  });

  it("turns notifications on for this device, sends a test and turns them off", async () => {
    const push = withPush();
    const { state, fetch } = fakeBackend({ supermarkets: stores });
    open("/profile");
    await userEvent.click(await screen.findByRole("button", { name: "Turn on notifications" }));
    expect(push.notification.requestPermission).toHaveBeenCalled();
    expect(push.pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(await screen.findByText("Notifications are on for this device.")).toBeInTheDocument();
    expect(state.devices).toEqual(["https://push.example.com/1"]);

    await userEvent.click(screen.getByRole("button", { name: "Send a test" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Test notification sent");
    expect(fetch).toHaveBeenCalledWith("/api/notifications/test", expect.objectContaining({ method: "POST" }));

    await userEvent.click(screen.getByRole("button", { name: "Turn off" }));
    expect(await screen.findByRole("button", { name: "Turn on notifications" })).toBeInTheDocument();
    expect(push.subscription.unsubscribe).toHaveBeenCalled();
    expect(state.devices).toEqual([]);
  });

  it("tells the server about a device that is on already, and stops it on sign-out", async () => {
    const push = withPush("granted");
    const { state } = fakeBackend({ supermarkets: stores });
    open("/profile");
    expect(await screen.findByText("Notifications are on for this device.")).toBeInTheDocument();
    expect(state.devices).toEqual(["https://push.example.com/1"]);
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(push.subscription.unsubscribe).toHaveBeenCalled());
  });

  it("says when notifications are blocked", async () => {
    withPush("denied");
    fakeBackend({ supermarkets: stores });
    open("/profile");
    expect(await screen.findByText(/Notifications are blocked for Baskit/)).toBeInTheDocument();
  });

  it("stays off when the permission is not given", async () => {
    withPush("default", "default");
    fakeBackend({ supermarkets: stores });
    open("/profile");
    await userEvent.click(await screen.findByRole("button", { name: "Turn on notifications" }));
    expect(await screen.findByRole("button", { name: "Turn on notifications" })).toBeInTheDocument();
  });
});
