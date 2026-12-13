import { useToast } from "./Toast";
import { useStores, type Level } from "../offers/StoresContext";
import type { Supermarket } from "../offers/types";

const LEVELS: { value: Level; label: string }[] = [
  { value: "usual", label: "My store" },
  { value: "sometimes", label: "Sometimes" },
  { value: "never", label: "Never" },
];

/**
 * Your stores, in the profile: per store how often you shop there. It shapes
 * the whole app (offers, search, hints on lists, favorites on offer); a store
 * set to Never is hidden everywhere.
 */
export function StoreSettings() {
  const { stores, level, setLevel } = useStores();
  const toast = useToast();
  if (stores.length === 0) return null;

  const groups: [string, Supermarket[]][] = [
    ["Supermarkets", stores.filter((s) => s.kind !== "drugstore")],
    ["Drugstores", stores.filter((s) => s.kind === "drugstore")],
  ];

  return (
    <section className="section" aria-labelledby="stores-heading" data-tour="stores">
      <h2 id="stores-heading" className="t-label">
        Your stores
      </h2>
      <div className="card store-card">
        <p className="t-small store-intro">
          <b>My store</b>: where you usually shop. <b>Sometimes</b>: worth a trip for a good offer. <b>Never</b>:
          hidden in offers, search, your lists and favorites.
        </p>
        {groups.map(
          ([title, group]) =>
            group.length > 0 && (
              <div key={title} className="store-group" role="group" aria-label={title}>
                <p className="t-label">{title}</p>
                {group.map((store) => (
                  <div key={store.key} className="store-row">
                    <span className="store-name">{store.name}</span>
                    <div className="store-levels" role="radiogroup" aria-label={store.name}>
                      {LEVELS.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={level(store.key) === option.value}
                          className={`chip chip-sm${level(store.key) === option.value ? " is-active" : ""}`}
                          onClick={() => setLevel(store.key, option.value).catch((e: Error) => toast(e.message))}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ),
        )}
      </div>
    </section>
  );
}
