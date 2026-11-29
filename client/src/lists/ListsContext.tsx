import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import { uuid } from "../lib/uuid";
import type { ListItem, ShoppingList } from "./types";

/** How often the lists are fetched again while the app is in view (FR-003). */
export const REFRESH_MS = 10_000;

type ListsState = {
  /** null until the first load. */
  lists: ShoppingList[] | null;
  error: string | null;
  reload(): Promise<void>;
  createList(name: string): Promise<ShoppingList>;
  renameList(listId: string, name: string): Promise<void>;
  deleteList(listId: string): Promise<void>;
  /**
   * Adds an item; a checked-off item with the same name is put back instead,
   * unless the item comes from an offer (it carries that offer).
   */
  addItem(listId: string, name: string, extra?: Pick<ListItem, "category" | "offer">): Promise<void>;
  updateItem(
    listId: string,
    itemId: string,
    changes: Partial<Pick<ListItem, "is_completed" | "quantity" | "name">>,
  ): Promise<void>;
  removeItem(listId: string, itemId: string): Promise<void>;
  removeCompleted(listId: string): Promise<void>;
  share(listId: string, email: string): Promise<void>;
  removeMember(listId: string, memberId: string): Promise<void>;
};

const ListsContext = createContext<ListsState | null>(null);

export function useLists(): ListsState {
  const state = useContext(ListsContext);
  if (!state) throw new Error("useLists needs a ListsProvider");
  return state;
}

/**
 * The user's lists, loaded from the server and fetched again every 10
 * seconds while the app is in view, so changes made on another device show
 * up. Changes show at once (optimistic) and are sent to the server; when the
 * server refuses one, the lists are loaded again and the error is thrown.
 */
export function ListsProvider({ children }: { children: ReactNode }) {
  const [lists, setLists] = useState<ShoppingList[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A refresh that started before a change, or while one is on its way to
  // the server, could undo that change on screen, so it is not applied.
  const pending = useRef(0);
  const version = useRef(0);
  const current = useRef<ShoppingList[] | null>(null);
  current.current = lists;

  const reload = useCallback(async () => {
    const started = version.current;
    try {
      const fresh = await api<ShoppingList[]>("GET", "lists");
      if (pending.current === 0 && version.current === started) setLists(fresh);
      setError(null);
    } catch (e) {
      if (current.current === null) setError((e as ApiError).message);
    }
  }, []);

  useEffect(() => {
    void reload();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && void reload();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reload]);

  /** Change the lists on screen at once, then send the change. */
  const change = useCallback(
    async (update: (lists: ShoppingList[]) => ShoppingList[], send: () => Promise<unknown>) => {
      setLists((old) => (old ? update(old) : old));
      version.current++;
      pending.current++;
      try {
        await send();
      } catch (e) {
        pending.current--;
        version.current++;
        await reload();
        throw e;
      }
      pending.current--;
    },
    [reload],
  );

  const mapList = (listId: string, fn: (list: ShoppingList) => ShoppingList) => (all: ShoppingList[]) =>
    all.map((list) => (list.id === listId ? fn(list) : list));

  const value = useMemo<ListsState>(() => {
    const updateItem: ListsState["updateItem"] = (listId, itemId, changes) =>
      change(
        mapList(listId, (list) => ({
          ...list,
          items: list.items.map((item) => (item.id === itemId ? { ...item, ...changes } : item)),
        })),
        () => api("PATCH", `lists/${listId}/items/${itemId}`, changes),
      );

    return {
      lists,
      error,
      reload,
      async createList(name) {
        const created = await api<ShoppingList>("POST", "lists", { id: uuid(), name });
        setLists((old) => [created, ...(old ?? [])]);
        return created;
      },
      renameList: (listId, name) =>
        change(
          mapList(listId, (list) => ({ ...list, name })),
          () => api("PATCH", `lists/${listId}`, { name }),
        ),
      deleteList: (listId) =>
        change(
          (all) => all.filter((list) => list.id !== listId),
          () => api("DELETE", `lists/${listId}`),
        ),
      addItem(listId, name, extra) {
        const list = current.current?.find((l) => l.id === listId);
        const done = list?.items.find((i) => i.is_completed && i.name.toLowerCase() === name.toLowerCase());
        if (done && !extra?.offer) return updateItem(listId, done.id, { is_completed: false });
        const item: ListItem = {
          id: uuid(),
          name,
          quantity: null,
          category: extra?.category ?? null,
          is_completed: false,
          offer: extra?.offer ?? null,
          created_at: new Date().toISOString(),
        };
        return change(
          mapList(listId, (l) => ({ ...l, items: [...l.items, item] })),
          () => api("POST", `lists/${listId}/items`, { id: item.id, name, ...extra }),
        );
      },
      updateItem,
      removeItem: (listId, itemId) =>
        change(
          mapList(listId, (list) => ({ ...list, items: list.items.filter((i) => i.id !== itemId) })),
          () => api("DELETE", `lists/${listId}/items/${itemId}`),
        ),
      removeCompleted(listId) {
        const done = current.current?.find((l) => l.id === listId)?.items.filter((i) => i.is_completed) ?? [];
        return change(
          mapList(listId, (list) => ({ ...list, items: list.items.filter((i) => !i.is_completed) })),
          () => Promise.all(done.map((i) => api("DELETE", `lists/${listId}/items/${i.id}`))),
        );
      },
      async share(listId, email) {
        const updated = await api<ShoppingList>("POST", `lists/${listId}/members`, { email });
        setLists((old) => old && old.map((l) => (l.id === listId ? updated : l)));
      },
      removeMember: (listId, memberId) =>
        change(
          (all) =>
            memberId === "me"
              ? all.filter((l) => l.id !== listId)
              : mapList(listId, (list) => {
                  const members = list.members.filter((m) => m.id !== memberId);
                  return { ...list, members, is_shared: members.length > 0 };
                })(all),
          () => api("DELETE", `lists/${listId}/members/${memberId}`),
        ),
    };
  }, [lists, error, reload, change]);

  return <ListsContext.Provider value={value}>{children}</ListsContext.Provider>;
}
