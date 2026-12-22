import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { FormDialog } from "../components/FormDialog";
import { Icon } from "../components/Icon";
import { useLists } from "../lists/ListsContext";
import { sharedLabel, type ShoppingList } from "../lists/types";

/** The user's lists and the lists shared with them. */
export default function Lists() {
  const { lists, error, reload, createList, orderLists } = useLists();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [params, setParams] = useSearchParams();

  // The New list button at the top (Shell) opens the dialog through ?new=1.
  useEffect(() => {
    if (!params.has("new")) return;
    setCreating(true);
    setParams({}, { replace: true });
  }, [params, setParams]);

  const newList = (
    <button type="button" className="btn btn-primary" data-tour="new-list" onClick={() => setCreating(true)}>
      New list
    </button>
  );

  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Lists</h1>
        <p className="t-small">Your shopping lists and the lists shared with you. Hold a list to drag it into place.</p>
      </header>

      {lists === null && !error && (
        <div className="list-cards" aria-busy="true">
          <div className="skel list-card-skeleton" />
          <div className="skel list-card-skeleton" />
        </div>
      )}

      {lists === null && error && (
        <section className="empty card">
          <h2 className="t-heading">Couldn't load your lists</h2>
          <p className="t-small">{error} Your lists are safe in your account.</p>
          <button type="button" className="btn btn-primary" onClick={() => void reload()}>
            Try again
          </button>
        </section>
      )}

      {lists?.length === 0 && (
        <section className="empty card">
          <span className="empty-icon">
            <Icon name="list" />
          </span>
          <h2 className="t-heading">No lists yet</h2>
          <p className="t-small">Create a list for your next shop, and share it with your household.</p>
          {newList}
        </section>
      )}

      {lists && lists.length > 0 && (
        <SortableLists lists={lists} onOrder={(ids) => void orderLists(ids).catch(() => {})} />
      )}

      {creating && (
        <FormDialog
          title="New list"
          fields={[{ name: "name", label: "Name" }]}
          confirmLabel="Create"
          onCancel={() => setCreating(false)}
          onConfirm={async ({ name }) => {
            if (!name.trim()) throw new Error("Give the list a name, like Weekend");
            const list = await createList(name.trim());
            setCreating(false);
            navigate(`/lists/${list.id}`);
          }}
        />
      )}
    </>
  );
}

/** How long a finger rests on a list before it can be dragged. */
export const HOLD_MS = 400;
/** Moving further than this before the hold ends is a scroll, not a drag. */
const HOLD_SLOP = 8;

type Drag = { id: string; pointerId: number; grab: number; y: number; order: string[] };

/**
 * The lists in the user's own order: hold a list, then drag it up or down
 * (Alt+Up or Alt+Down from the keyboard). The order stays until the user
 * changes it; a change to a list does not move it.
 */
function SortableLists({ lists, onOrder }: { lists: ShoppingList[]; onOrder(ids: string[]): void }) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const hold = useRef<{ timer: number; x: number; y: number } | null>(null);
  const cards = useRef(new Map<string, HTMLLIElement>());
  // A drag ends in a click on the list under the finger; that click does not open it.
  const dragged = useRef(false);
  const dragRef = useRef(drag);
  dragRef.current = drag;

  const byId = new Map(lists.map((l) => [l.id, l]));
  const shown = drag ? drag.order.map((id) => byId.get(id)).filter((l): l is ShoppingList => !!l) : lists;

  // The dragged list follows the finger from wherever its place in the order is now.
  useLayoutEffect(() => {
    if (!drag) return;
    const el = cards.current.get(drag.id);
    if (!el) return;
    el.style.transform = "";
    el.style.transform = `translateY(${drag.y - drag.grab - el.getBoundingClientRect().top}px)`;
    return () => {
      el.style.transform = "";
    };
  }, [drag]);

  // While dragging, the page must not scroll under the finger.
  const active = drag !== null;
  useEffect(() => {
    if (!active) return;
    const stop = (e: TouchEvent) => e.preventDefault();
    document.addEventListener("touchmove", stop, { passive: false });
    return () => document.removeEventListener("touchmove", stop);
  }, [active]);

  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  };

  const onPointerDown = (id: string) => (event: PointerEvent<HTMLLIElement>) => {
    if (event.button > 0) return;
    dragged.current = false;
    cancelHold();
    const { clientY: y, pointerId } = event;
    const el = event.currentTarget;
    hold.current = {
      x: event.clientX,
      y,
      timer: window.setTimeout(() => {
        const start = hold.current;
        hold.current = null;
        if (!start) return;
        el.setPointerCapture?.(pointerId);
        navigator.vibrate?.(10);
        setDrag({
          id,
          pointerId,
          grab: start.y - el.getBoundingClientRect().top,
          y: start.y,
          order: lists.map((l) => l.id),
        });
      }, HOLD_MS),
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLLIElement>) => {
    const h = hold.current;
    if (h) {
      if (Math.hypot(event.clientX - h.x, event.clientY - h.y) > HOLD_SLOP) cancelHold();
      else h.y = event.clientY;
      return;
    }
    const d = dragRef.current;
    if (!d || event.pointerId !== d.pointerId) return;
    const y = event.clientY;
    // The dragged list goes before the first other list whose middle is below the finger.
    const others = d.order.filter((id) => id !== d.id);
    let at = others.findIndex((id) => {
      const r = cards.current.get(id)?.getBoundingClientRect();
      return r ? y < r.top + r.height / 2 : false;
    });
    if (at < 0) at = others.length;
    const order = [...others.slice(0, at), d.id, ...others.slice(at)];
    setDrag({ ...d, y, order });
  };

  const onPointerUp = () => {
    cancelHold();
    const d = dragRef.current;
    if (!d) return;
    dragged.current = true;
    setDrag(null);
    if (d.order.join() !== lists.map((l) => l.id).join()) onOrder(d.order);
  };

  const onPointerCancel = () => {
    cancelHold();
    setDrag(null);
  };

  const onKeyDown = (id: string) => (event: KeyboardEvent<HTMLLIElement>) => {
    if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
    event.preventDefault();
    const ids = lists.map((l) => l.id);
    const from = ids.indexOf(id);
    const to = from + (event.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    onOrder(ids);
  };

  return (
    <ul
      className={`list-cards${drag ? " is-sorting" : ""}`}
      onClickCapture={(event) => {
        if (!dragged.current) return;
        dragged.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onContextMenu={(event) => (hold.current || drag ? event.preventDefault() : undefined)}
      // A link would start the browser's own drag and cancel ours.
      onDragStart={(event) => event.preventDefault()}
    >
      {shown.map((list) => (
        <li
          key={list.id}
          ref={(el) => {
            if (el) cards.current.set(list.id, el);
            else cards.current.delete(list.id);
          }}
          className={drag?.id === list.id ? "is-dragging" : undefined}
          onPointerDown={onPointerDown(list.id)}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onKeyDown={onKeyDown(list.id)}
        >
          <ListCard list={list} />
        </li>
      ))}
    </ul>
  );
}

function ListCard({ list }: { list: ShoppingList }) {
  const total = list.items.length;
  const done = list.items.filter((i) => i.is_completed).length;
  const shared = sharedLabel(list);
  const counts = `${done}/${total} ${total === 1 ? "item" : "items"} completed`;
  return (
    <Link
      to={`/lists/${list.id}`}
      className="card card-link list-card"
      aria-label={`${list.name}${list.is_new ? ", new" : list.added_by_name ? `, ${list.added_by_name} added items` : ""}, ${counts}${shared ? `, ${shared}` : ""}`}
    >
      <span className="list-card-top">
        <span className="t-heading">{list.name}</span>
        {list.is_new ? (
          <span className="badge badge-new" aria-hidden="true">
            New
          </span>
        ) : (
          list.added_by_name && <span className="news-dot" aria-hidden="true" />
        )}
        <Icon name="chevron" size={20} />
      </span>
      <span className="t-small">
        {!list.is_new && list.added_by_name && <span className="list-card-news">{list.added_by_name} added items · </span>}
        {counts}
        {shared && (
          <>
            {" · "}
            <span className="list-card-shared">{shared}</span>
          </>
        )}
      </span>
      <span className="progress" aria-hidden="true">
        <span style={{ width: total ? `${(done / total) * 100}%` : 0 }} />
      </span>
    </Link>
  );
}
