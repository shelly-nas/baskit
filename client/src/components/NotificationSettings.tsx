import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { pushState, turnOff, turnOn, type PushState } from "../lib/push";
import { getSupermarkets } from "../offers/api";
import type { Supermarket } from "../offers/types";
import { useToast } from "./Toast";

type Settings = { public_key: string | null; stores: string[]; favorites: boolean; new_offers: boolean };

/**
 * Push notifications in the profile: this device on or off, the favorite
 * stores (supermarkets and drugstores) and what to hear about them. At most
 * one notification a day; the server decides when (server/src/notifications).
 */
export function NotificationSettings() {
  const toast = useToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stores, setStores] = useState<Supermarket[]>([]);
  const [device, setDevice] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api<Settings>("GET", "notifications").then(
      (s) => !cancelled && setSettings(s),
      () => undefined,
    );
    getSupermarkets().then(
      (s) => !cancelled && setStores(s),
      () => undefined,
    );
    pushState().then(
      (s) => !cancelled && setDevice(s),
      () => !cancelled && setDevice("off"),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (!settings) return null;

  async function save(changes: Partial<Settings>) {
    const before = settings!;
    const next = { ...before, ...changes };
    setSettings(next);
    try {
      const { stores: s, favorites, new_offers } = next;
      setSettings(await api<Settings>("PUT", "notifications", { stores: s, favorites, new_offers }));
    } catch (e) {
      setSettings(before);
      toast((e as Error).message);
    }
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      toast((e as Error).message);
    }
    setBusy(false);
  }

  const toggleStore = (key: string) =>
    void save({
      stores: settings.stores.includes(key) ? settings.stores.filter((s) => s !== key) : [...settings.stores, key],
    });

  const groups: [string, Supermarket[]][] = [
    ["Supermarkets", stores.filter((s) => s.kind !== "drugstore")],
    ["Drugstores", stores.filter((s) => s.kind === "drugstore")],
  ];

  return (
    <section className="section" aria-labelledby="notifications-heading">
      <h2 id="notifications-heading" className="t-label">
        Notifications
      </h2>
      <div className="card notification-card">
        <DeviceRow
          state={settings.public_key ? device : "not-set-up"}
          busy={busy}
          onOn={() => run(async () => setDevice(await turnOn(settings.public_key!)))}
          onOff={() =>
            run(async () => {
              await turnOff();
              setDevice("off");
            })
          }
          onTest={() =>
            run(async () => {
              await api("POST", "notifications/test");
              toast("Test notification sent");
            })
          }
        />

        <div className="notification-part">
          <p className="t-heading">Your stores</p>
          <p className="t-small">You only hear about offers at the stores you pick.</p>
          {groups.map(
            ([title, group]) =>
              group.length > 0 && (
                <div key={title} className="notification-stores" role="group" aria-label={title}>
                  <p className="t-small">{title}</p>
                  <div className="chip-row">
                    {group.map((store) => (
                      <button
                        key={store.key}
                        type="button"
                        className={`chip${settings.stores.includes(store.key) ? " is-active" : ""}`}
                        aria-pressed={settings.stores.includes(store.key)}
                        onClick={() => toggleStore(store.key)}
                      >
                        {store.name}
                      </button>
                    ))}
                  </div>
                </div>
              ),
          )}
        </div>

        <div className="notification-part">
          <Switch
            label="Favorites on offer"
            hint="When one of your favorites is newly on offer at your stores."
            checked={settings.favorites}
            onChange={(favorites) => void save({ favorites })}
          />
          <Switch
            label="New offers"
            hint="When your stores have new offers, such as a new weekly folder."
            checked={settings.new_offers}
            onChange={(new_offers) => void save({ new_offers })}
          />
          <p className="t-small">At most one notification a day, in the morning.</p>
        </div>
      </div>
    </section>
  );
}

function DeviceRow({
  state,
  busy,
  onOn,
  onOff,
  onTest,
}: {
  state: PushState | "not-set-up" | null;
  busy: boolean;
  onOn(): void;
  onOff(): void;
  onTest(): void;
}) {
  if (state === null) return null;
  const text: Record<Exclude<PushState, "on" | "off">, string> & { "not-set-up": string } = {
    "not-set-up": "Notifications are not set up on this server yet.",
    unsupported:
      "This browser cannot show notifications. On an iPhone or iPad, add Baskit to the Home Screen first (Share, Add to Home Screen) and open it from there.",
    denied: "Notifications are blocked for Baskit. Allow them in your browser's or phone's settings.",
  };
  if (state !== "on" && state !== "off") {
    return <p className="t-small notification-part">{text[state]}</p>;
  }
  return (
    <div className="notification-part notification-device">
      <p className="t-heading">This device</p>
      {state === "off" ? (
        <>
          <p className="t-small">Get a notification on this device when there is news for you.</p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={onOn}>
            Turn on notifications
          </button>
        </>
      ) : (
        <>
          <p className="t-small">Notifications are on for this device.</p>
          <div className="notification-actions">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={onTest}>
              Send a test
            </button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={onOff}>
              Turn off
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Switch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange(value: boolean): void;
}) {
  return (
    <label className="switch notification-switch">
      <span className="notification-switch-text">
        <span className="notification-switch-label">{label}</span>
        <span className="t-small">{hint}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" aria-hidden="true" />
    </label>
  );
}
