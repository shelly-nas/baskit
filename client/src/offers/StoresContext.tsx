import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { getSupermarkets } from "./api";
import type { Supermarket } from "./types";

/**
 * How often the user shops at a store, for the whole app: "usual" (their own
 * store), "sometimes" (worth a trip for a good offer; every store until set)
 * or "never" (hidden everywhere: offers, search, hints on lists, favorites).
 */
export type Level = "usual" | "sometimes" | "never";

type StoresState = {
  /**
   * False until the stores and the user's levels are in. Until then nothing
   * that a store set to Never would change is looked up, so such a store
   * never shows for a moment.
   */
  ready: boolean;
  /** Every store, supermarkets and drugstores; empty until loaded. */
  stores: Supermarket[];
  level(key: string): Level;
  /**
   * The store keys to search: [] for all stores (nothing hidden), else every
   * store that is not "never".
   */
  shown: string[];
  /** The stores marked "usual". */
  usual: string[];
  setLevel(key: string, level: Level): Promise<void>;
};

// Without a provider (tests of one component): every store, nothing hidden.
const StoresContext = createContext<StoresState>({
  ready: true,
  stores: [],
  level: () => "sometimes",
  shown: [],
  usual: [],
  setLevel: async () => {},
});

export const useStores = () => useContext(StoresContext);

export function StoresProvider({ children }: { children: ReactNode }) {
  const [stores, setStores] = useState<Supermarket[]>([]);
  const [levels, setLevels] = useState<Record<string, Level>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Ready once both answered; a failed one counts as answered (every store shown), so the app never stalls.
    void Promise.allSettled([
      getSupermarkets().then((s) => !cancelled && setStores(s)),
      api<{ levels: Record<string, Level> }>("GET", "stores").then((r) => !cancelled && setLevels(r.levels)),
    ]).then(() => !cancelled && setReady(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const setLevel = useCallback(
    async (key: string, level: Level) => {
      const before = levels;
      const next = { ...levels, [key]: level };
      if (stores.length > 0 && stores.every((s) => (next[s.key] ?? "sometimes") === "never")) {
        throw new Error("Keep at least one store you shop at");
      }
      setLevels(next);
      try {
        setLevels((await api<{ levels: Record<string, Level> }>("PUT", "stores", { levels: next })).levels);
      } catch (e) {
        setLevels(before);
        throw e;
      }
    },
    [levels, stores],
  );

  const value = useMemo<StoresState>(() => {
    const level = (key: string) => levels[key] ?? "sometimes";
    const hidden = stores.some((s) => level(s.key) === "never");
    return {
      ready,
      stores,
      level,
      shown: hidden ? stores.filter((s) => level(s.key) !== "never").map((s) => s.key) : [],
      usual: stores.filter((s) => level(s.key) === "usual").map((s) => s.key),
      setLevel,
    };
  }, [ready, stores, levels, setLevel]);

  return <StoresContext.Provider value={value}>{children}</StoresContext.Provider>;
}
