import type { ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Sheet } from "../components/Sheet";
import type { Sort } from "./types";

/**
 * The filters of Products live in the address, so the Filters button at the
 * top (shell/Shell.tsx) can count them and Back undoes a change. Which stores
 * show is not a filter here: that is Your stores in the profile.
 *
 * Browsing: `all=1` also shows products at their regular price (default:
 * offers only), `cat` a Baskit category, `sort`. Searching: `offers=1` only
 * offers (default: everything, to compare), `size` a pack size. `filters=1`
 * opens the panel.
 */
export type Mode = "browse" | "search";

const KEYS: Record<Mode, string[]> = { browse: ["all", "cat", "sort"], search: ["offers", "size"] };

export const modeOf = (params: URLSearchParams): Mode => (params.get("q") ? "search" : "browse");

/** How many filters differ from the default, for the Filters button. */
export const activeFilters = (params: URLSearchParams) => KEYS[modeOf(params)].filter((k) => params.get(k)).length;

export function useProductFilters() {
  const [params, setParams] = useSearchParams();
  const mode = modeOf(params);
  const set = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value === null || value === "") next.delete(key);
          else next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );
  return {
    mode,
    open: params.get("filters") === "1",
    close: () => set({ filters: null }),
    clear: () => set(Object.fromEntries(KEYS[mode].map((k) => [k, null]))),
    active: activeFilters(params),
    // Browsing
    offersOnly: mode === "browse" ? params.get("all") !== "1" : params.get("offers") === "1",
    setOffersOnly: (on: boolean) =>
      mode === "browse" ? set({ all: on ? null : "1", cat: null }) : set({ offers: on ? "1" : null }),
    category: params.get("cat"),
    setCategory: (key: string | null) => set({ cat: key }),
    sort: (params.get("sort") as Sort | null) ?? "relevance",
    setSort: (sort: Sort) => set({ sort: sort === "relevance" ? null : sort }),
    // Searching
    size: params.get("size"),
    setSize: (size: string | null) => set({ size }),
  };
}

/** The panel behind the Filters button: the filters of this mode, Clear filters and Done. */
export function FilterSheet({
  offersOnly,
  onOffersOnly,
  active,
  onClear,
  onClose,
  children,
}: {
  offersOnly: boolean;
  onOffersOnly(on: boolean): void;
  active: number;
  onClear(): void;
  onClose(): void;
  children?: ReactNode;
}) {
  return (
    <Sheet title="Filters" onClose={onClose}>
      <div className="filter-sheet">
        <label className="switch filter-switch">
          <span>On offer only</span>
          <input
            type="checkbox"
            role="switch"
            checked={offersOnly}
            onChange={(event) => onOffersOnly(event.target.checked)}
          />
          <span className="switch-track" aria-hidden="true" />
        </label>
        {children}
        <div className="filter-actions">
          <button type="button" className="btn btn-quiet" disabled={active === 0} onClick={onClear}>
            Clear filters
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** One group of choices in the panel, as chips; one of them is chosen. */
export function FilterChoices<T extends string>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: { value: T; label: string }[];
  value: T;
  onChange(value: T): void;
}) {
  return (
    <div className="filter-group" role="radiogroup" aria-label={title}>
      <p className="t-label">{title}</p>
      <div className="chip-row">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={`chip chip-sm${value === option.value ? " is-active" : ""}`}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
