import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import { api, ApiError } from "../lib/api";
import * as storage from "../lib/storage";
import { uuid } from "../lib/uuid";
import type { ListItem, ShoppingList } from "./types";

/** How often the lists are fetched again while the app is in view (FR-003). */
export const REFRESH_MS = 10_000;

/** A change for the server, kept as data so it can wait on the device. */
export type Change = { method: "POST" | "PUT" | "PATCH" | "DELETE"; path: string; body?: unknown };

type ListsState = {
  /** null until the first load. */
  lists: ShoppingList[] | null;
  error: string | null;
  /** True while the server cannot be reached. */
  offline: boolean;
  /** Changes kept on the device, waiting to be sent. */
  waiting: number;
  reload(): Promise<void>;
  createList(name: string): Promise<ShoppingList>;
  renameList(listId: string, name: string): Promise<void>;
  deleteList(listId: string): Promise<void>;
  /** The user dragged the lists into this order (ids, top first); kept per user, also offline. */
  orderLists(ids: string[]): Promise<void>;
  /**
   * Adds an item; a checked-off item with the same name is put back instead,
   * unless the item comes from an offer (it carries that offer).
   */
  addItem(listId: string, name: string, extra?: Pick<ListItem, "category" | "offer">): Promise<void>;
  updateItem(
    listId: string,
    itemId: string,
    changes: Partial<Pick<ListItem, "is_completed" | "quantity" | "name" | "category" | "offer">>,
  ): Promise<void>;
  removeItem(listId: string, itemId: string): Promise<void>;
  /** Puts a removed item back as it was (Undo): same id, quantity, offer and place. */
  restoreItem(listId: string, item: ListItem): Promise<void>;
  removeCompleted(listId: string): Promise<void>;
  share(listId: string, email: string): Promise<void>;
  removeMember(listId: string, memberId: string): Promise<void>;
  /** The user looked at a list: no longer new, and what others added is seen. */
  markSeen(listId: string): Promise<void>;
};

const ListsContext = createContext<ListsState | null>(null);

export function useLists(): ListsState {
  const state = useContext(ListsContext);
  if (!state) throw new Error("useLists needs a ListsProvider");
  return state;
}

function readJson<T>(key: string, fallback: T): T {
  const raw = storage.read(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const send = (change: Change) => api(change.method, change.path, change.body);

/**
 * The user's lists, loaded from the server and fetched again every 10
 * seconds while the app is in view, so changes made on another device show
 * up (FR-003). Changes show at once and are sent to the server.
 *
 * Offline (FR-007): the lists are kept on the device, so the app opens with
 * them without a connection. A change that cannot reach the server waits on
 * the device, in order, and is sent when the connection is back; later
 * changes queue behind it. Ids are made on the device, so sending a change
 * twice is harmless. A change the server refuses is dropped and the lists
 * are loaded again.
 */
export function ListsProvider({ children }: { children: ReactNode }) {
  const user = useAuth().user!;
  const userId = user.id;
  const copyKey = `baskit.lists.copy.${userId}`;
  const outboxKey = `baskit.lists.outbox.${userId}`;

  const [lists, setLists] = useState<ShoppingList[] | null>(() => readJson(copyKey, null));
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [outbox, setOutbox] = useState<Change[]>(() => readJson(outboxKey, []));
  // A refresh that started before a change, or while one is on its way to
  // the server, could undo that change on screen, so it is not applied.
  const pending = useRef(0);
  const version = useRef(0);
  const current = useRef(lists);
  current.current = lists;
  const queue = useRef(outbox);
  const flushing = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (lists) storage.write(copyKey, JSON.stringify(lists));
  }, [lists, copyKey]);

  const saveQueue = useCallback(
    (next: Change[]) => {
      queue.current = next;
      setOutbox(next);
      if (next.length) storage.write(outboxKey, JSON.stringify(next));
      else storage.remove(outboxKey);
    },
    [outboxKey],
  );

  /** Send the waiting changes in order; stops at the first that cannot reach the server. */
  const flush = useCallback(() => {
    flushing.current ??= (async () => {
      while (queue.current.length) {
        try {
          await send(queue.current[0]);
        } catch (e) {
          if ((e as ApiError).isOffline) {
            setOffline(true);
            break;
          }
          // Refused (the list is gone, or no longer shared): drop it.
          version.current++;
        }
        saveQueue(queue.current.slice(1));
      }
    })().finally(() => (flushing.current = null));
    return flushing.current;
  }, [saveQueue]);

  const reload = useCallback(async () => {
    if (queue.current.length) {
      await flush();
      if (queue.current.length) return;
    }
    const started = version.current;
    try {
      const fresh = await api<ShoppingList[]>("GET", "lists");
      setOffline(false);
      if (pending.current === 0 && version.current === started) setLists(fresh);
      setError(null);
    } catch (e) {
      if ((e as ApiError).isOffline) setOffline(true);
      if (current.current === null) setError((e as ApiError).message);
    }
  }, [flush]);

  useEffect(() => {
    void reload();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && void reload();
    const onOnline = () => void reload();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [reload]);

  /** Change the lists on screen at once, then send the changes (or let them wait). */
  const change = useCallback(
    async (update: (lists: ShoppingList[]) => ShoppingList[], changes: Change[]) => {
      setLists((old) => (old ? update(old) : old));
      version.current++;
      if (queue.current.length) {
        saveQueue([...queue.current, ...changes]);
        return;
      }
      pending.current++;
      try {
        for (let i = 0; i < changes.length; i++) {
          try {
            await send(changes[i]);
          } catch (e) {
            if (!(e as ApiError).isOffline) throw e;
            setOffline(true);
            saveQueue([...queue.current, ...changes.slice(i)]);
            return;
          }
        }
      } catch (e) {
        version.current++;
        pending.current--;
        await reload();
        throw e;
      }
      pending.current--;
    },
    [reload, saveQueue],
  );

  const value = useMemo<ListsState>(() => {
    const mapList = (listId: string, fn: (list: ShoppingList) => ShoppingList) => (all: ShoppingList[]) =>
      all.map((list) => (list.id === listId ? fn(list) : list));
    const me = { id: userId, display_name: user.display_name, email: user.email };

    const updateItem: ListsState["updateItem"] = (listId, itemId, changes) =>
      change(
        mapList(listId, (list) => ({
          ...list,
          items: list.items.map((item) => (item.id === itemId ? { ...item, ...changes } : item)),
        })),
        [{ method: "PATCH", path: `lists/${listId}/items/${itemId}`, body: changes }],
      );

    return {
      lists,
      error,
      offline,
      waiting: outbox.length,
      reload,
      async createList(name) {
        const now = new Date().toISOString();
        const created: ShoppingList = {
          id: uuid(),
          name,
          is_shared: false,
          created_at: now,
          updated_at: now,
          role: "owner",
          owner: me,
          members: [],
          items: [],
        };
        await change((all) => [created, ...all], [{ method: "POST", path: "lists", body: { id: created.id, name } }]);
        return created;
      },
      renameList: (listId, name) =>
        change(
          mapList(listId, (list) => ({ ...list, name })),
          [{ method: "PATCH", path: `lists/${listId}`, body: { name } }],
        ),
      deleteList: (listId) =>
        change((all) => all.filter((list) => list.id !== listId), [{ method: "DELETE", path: `lists/${listId}` }]),
      orderLists: (ids) =>
        change(
          (all) => {
            const at = (list: ShoppingList) => (ids.includes(list.id) ? ids.indexOf(list.id) : -1);
            return [...all].sort((a, b) => at(a) - at(b));
          },
          [{ method: "PUT", path: "lists/order", body: { ids } }],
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
          [{ method: "POST", path: `lists/${listId}/items`, body: { id: item.id, name, ...extra } }],
        );
      },
      updateItem,
      removeItem: (listId, itemId) =>
        change(
          mapList(listId, (list) => ({ ...list, items: list.items.filter((i) => i.id !== itemId) })),
          [{ method: "DELETE", path: `lists/${listId}/items/${itemId}` }],
        ),
      restoreItem: (listId, item) =>
        change(
          mapList(listId, (list) => {
            const after = list.items.findIndex((i) => i.created_at > item.created_at);
            const items = [...list.items];
            items.splice(after < 0 ? items.length : after, 0, item);
            return { ...list, items };
          }),
          [{ method: "POST", path: `lists/${listId}/items`, body: item }],
        ),
      removeCompleted(listId) {
        const done = current.current?.find((l) => l.id === listId)?.items.filter((i) => i.is_completed) ?? [];
        return change(
          mapList(listId, (list) => ({ ...list, items: list.items.filter((i) => !i.is_completed) })),
          done.map((i) => ({ method: "DELETE" as const, path: `lists/${listId}/items/${i.id}` })),
        );
      },
      // Sharing needs the server's answer (does the account exist?), so it is never kept for later.
      async share(listId, email) {
        const updated = await api<ShoppingList>("POST", `lists/${listId}/members`, { email });
        setLists((old) => old && old.map((l) => (l.id === listId ? updated : l)));
      },
      markSeen: (listId) =>
        change(mapList(listId, (list) => ({ ...list, is_new: false, added_by_name: null })), [
          { method: "POST", path: `lists/${listId}/seen` },
        ]),
      removeMember: (listId, memberId) =>
        change(
          (all) =>
            memberId === "me"
              ? all.filter((l) => l.id !== listId)
              : mapList(listId, (list) => {
                  const members = list.members.filter((m) => m.id !== memberId);
                  return { ...list, members, is_shared: members.length > 0 };
                })(all),
          [{ method: "DELETE", path: `lists/${listId}/members/${memberId}` }],
        ),
    };
  }, [lists, error, offline, outbox, reload, change, userId, user.display_name, user.email]);

  return <ListsContext.Provider value={value}>{children}</ListsContext.Provider>;
}
