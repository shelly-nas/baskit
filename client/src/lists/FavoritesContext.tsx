import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import { uuid } from "../lib/uuid";
import type { Favorite } from "./types";

type FavoritesState = {
  /** null until loaded. */
  favorites: Favorite[] | null;
  error: string | null;
  isFavorite(name: string): boolean;
  add(name: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Removes the favorite with this name, if there is one. */
  removeByName(name: string): Promise<void>;
};

const FavoritesContext = createContext<FavoritesState | null>(null);

export function useFavorites(): FavoritesState {
  const state = useContext(FavoritesContext);
  if (!state) throw new Error("useFavorites needs a FavoritesProvider");
  return state;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Groceries the user buys often (FR-010), kept in the account; no limit. */
export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [favorites, setFavorites] = useState<Favorite[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setFavorites(await api<Favorite[]>("GET", "favorites"));
      setError(null);
    } catch (e) {
      setError((e as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const value = useMemo<FavoritesState>(() => {
    const remove = async (id: string) => {
      setFavorites((old) => old && old.filter((f) => f.id !== id));
      try {
        await api("DELETE", `favorites/${id}`);
      } catch (e) {
        await load();
        throw e;
      }
    };
    return {
      favorites,
      error,
      isFavorite: (name) => !!favorites?.some((f) => sameName(f.name, name)),
      async add(name) {
        const created = await api<Favorite>("POST", "favorites", { id: uuid(), name: name.trim() });
        setFavorites((old) =>
          [...(old ?? []), created].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
        );
      },
      remove,
      async removeByName(name) {
        const favorite = favorites?.find((f) => sameName(f.name, name));
        if (favorite) await remove(favorite.id);
      },
    };
  }, [favorites, error, load]);

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}
