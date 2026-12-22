import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import { uuid } from "../lib/uuid";
import type { Favorite, FavoriteProduct } from "./types";

type FavoritesState = {
  /** null until loaded. */
  favorites: Favorite[] | null;
  error: string | null;
  /** A favorite for any store with this name. */
  isFavorite(name: string): boolean;
  /** A favorite for this product at its store. */
  isProductFavorite(productId: number): boolean;
  /** For any store, or with a product for that product at its store only. */
  add(name: string, product?: FavoriteProduct): Promise<void>;
  /** A new name, to make it more specific. */
  rename(id: string, name: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Removes the favorite for any store with this name, if there is one. */
  removeByName(name: string): Promise<void>;
  /** Removes the favorite for this product, if there is one. */
  removeProduct(productId: number): Promise<void>;
};

const FavoritesContext = createContext<FavoritesState | null>(null);

export function useFavorites(): FavoritesState {
  const state = useContext(FavoritesContext);
  if (!state) throw new Error("useFavorites needs a FavoritesProvider");
  return state;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const anyStoreNamed = (f: Favorite, name: string) => !f.product && sameName(f.name, name);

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
      isFavorite: (name) => !!favorites?.some((f) => anyStoreNamed(f, name)),
      isProductFavorite: (productId) => !!favorites?.some((f) => f.product?.id === productId),
      async add(name, product) {
        const created = await api<Favorite>("POST", "favorites", {
          id: uuid(),
          name: name.trim(),
          ...(product ? { product } : {}),
        });
        setFavorites((old) =>
          [...(old ?? []), created].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
        );
      },
      async rename(id, name) {
        const renamed = await api<Favorite>("PATCH", `favorites/${id}`, { name: name.trim() });
        setFavorites((old) =>
          (old ?? [])
            .map((f) => (f.id === id ? renamed : f))
            .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())),
        );
      },
      remove,
      async removeByName(name) {
        const favorite = favorites?.find((f) => anyStoreNamed(f, name));
        if (favorite) await remove(favorite.id);
      },
      async removeProduct(productId) {
        const favorite = favorites?.find((f) => f.product?.id === productId);
        if (favorite) await remove(favorite.id);
      },
    };
  }, [favorites, error, load]);

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}
