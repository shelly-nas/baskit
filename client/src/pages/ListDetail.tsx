import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FormDialog } from "../components/FormDialog";
import { Icon } from "../components/Icon";
import { Menu, type MenuItem } from "../components/Menu";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { api } from "../lib/api";
import { dealLabel, expiry, perUnit, price } from "../offers/format";
import { snapshotOf } from "../offers/OfferSheet";
import { useNameSuggestions } from "../offers/ProductSuggestions";
import { useFavoriteDeals, type FavoriteDeal } from "../offers/favoriteDeals";
import { useItemCategories, useItemDeals, useUnknownItems, type NameCheck } from "../offers/itemDeals";
import { useStores } from "../offers/StoresContext";
import { brandColor, itemCategory, type Offer } from "../offers/types";
import * as storage from "../lib/storage";
import { groupByShop } from "../lib/storeLayout";
import { useFavorites } from "../lists/FavoritesContext";
import { useLists } from "../lists/ListsContext";
import { sharedLabel, type ListItem, type ShoppingList } from "../lists/types";

/** Grouped by shop section, or in the order the items were added. */
const SORT_KEY = "baskit.lists.sort_by_layout";

type Dialog = "rename" | "share" | "delete" | "leave" | "favorites" | { item: ListItem } | { hint: ListItem } | null;

export default function ListDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const lists = useLists();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [byShop, setByShop] = useState(() => storage.read(SORT_KEY) !== "false");
  const list = lists.lists?.find((l) => l.id === id);
  // Hooks before the early return below.
  const deals = useItemDeals(list?.items ?? []);
  // Favorites on offer now, behind the tag in the add field.
  const favoriteDeals = useFavoriteDeals(useFavorites().favorites);
  // Items no store sells (a typo, usually): marked, with the name they probably meant.
  const unknown = useUnknownItems(list?.items ?? [], deals);
  // Typed items in no shop section ("labneh") get the catalog's, saved on the item for everyone on the list.
  const categories = useItemCategories(list?.items ?? []);
  useEffect(() => {
    if (!id) return;
    categories.forEach((category, itemId) => lists.updateItem(id, itemId, { category }).catch(() => undefined));
  }, [categories, id]);
  // Looking at the list takes its news (new, or items others added) off the red dot on the Lists tab,
  // also when items come in while it is open.
  const news = !!(list?.is_new || list?.added_by_name);
  useEffect(() => {
    if (news && id) lists.markSeen(id).catch(() => undefined);
  }, [news, id]);

  const back = (
    <button
      type="button"
      className="glass topbar-button back-button"
      aria-label="Back"
      onClick={() => navigate("/lists")}
    >
      <Icon name="back" size={20} />
    </button>
  );

  if (!list) {
    return (
      <>
        <div className="detail-head">{back}</div>
        {lists.lists === null ? (
          <div className="skel list-card-skeleton" aria-busy="true" />
        ) : (
          <section className="empty card">
            <h1 className="t-heading">This list no longer exists</h1>
            <p className="t-small">It may have been deleted, or the owner stopped sharing it with you.</p>
          </section>
        )}
      </>
    );
  }

  /** Run a change; show the server's message when it fails. */
  const run = (action: Promise<unknown>) => action.catch((e: Error) => toast(e.message));

  const open = list.items.filter((i) => !i.is_completed);
  const done = list.items.filter((i) => i.is_completed);
  const shared = sharedLabel(list);
  const owner = list.role === "owner";
  const onListNames = new Set(open.map((i) => i.name.toLowerCase()));
  const newOffers = favoriteDeals.filter((d) => !onListNames.has(d.favorite.name.toLowerCase())).length;

  function checkOff(item: ListItem) {
    void run(lists.updateItem(list!.id, item.id, { is_completed: true }));
    toast(`Checked off ${item.name}`, {
      label: "Undo",
      onClick: () => void run(lists.updateItem(list!.id, item.id, { is_completed: false })),
    });
  }

  function remove(item: ListItem) {
    void run(lists.removeItem(list!.id, item.id));
    toast(`Removed ${item.name}`, {
      label: "Undo",
      onClick: () => void run(lists.restoreItem(list!.id, item)),
    });
  }

  function sortByShop(value: boolean) {
    setByShop(value);
    storage.write(SORT_KEY, String(value));
  }

  const menu: MenuItem[] = [
    { label: "Rename", onSelect: () => setDialog("rename") },
    { label: "Share", onSelect: () => setDialog("share") },
    byShop
      ? { label: "Sort as added", onSelect: () => sortByShop(false) }
      : { label: "Sort by shop layout", onSelect: () => sortByShop(true) },
    ...(done.length > 0
      ? [{ label: "Remove completed items", onSelect: () => void run(lists.removeCompleted(list.id)) }]
      : []),
    owner
      ? { label: "Delete list", danger: true, onSelect: () => setDialog("delete") }
      : { label: "Leave list", danger: true, onSelect: () => setDialog("leave") },
  ];

  const row = (item: ListItem) => (
    <ItemRow
      key={item.id}
      item={item}
      onToggle={() =>
        item.is_completed ? run(lists.updateItem(list.id, item.id, { is_completed: false })) : checkOff(item)
      }
      onOpen={() => setDialog({ item })}
      onDelete={() => remove(item)}
      unknown={!item.is_completed && unknown.has(item.id)}
      onHint={!item.is_completed && (item.offer || deals.has(item.id)) ? () => setDialog({ hint: item }) : undefined}
    />
  );

  return (
    <>
      <div className="detail-head">
        {back}
        <div className="detail-actions">
          {/* The favorites on offer (the Favorites star), to put on the list; a red count of those not on it yet. */}
          <button
            type="button"
            className="glass topbar-button topbar-offers"
            aria-label={newOffers ? `Favorites on offer, ${newOffers} not on the list` : "Favorites on offer"}
            onClick={() => setDialog("favorites")}
          >
            <Icon name="star" size={20} />
            {newOffers > 0 && (
              <span className="tab-badge" aria-hidden="true">
                {newOffers > 9 ? "9+" : newOffers}
              </span>
            )}
          </button>
          <button
            type="button"
            className="glass topbar-button"
            aria-label="Share list"
            onClick={() => setDialog("share")}
          >
            <Icon name="share" size={20} />
          </button>
          <Menu label="List options" items={menu} />
        </div>
      </div>

      <header className="page-header detail-header">
        <h1 className="t-title">{list.name}</h1>
        {shared && <p className="t-small">{shared}</p>}
      </header>

      <AddItem
        list={list}
        onAdd={(name, category) =>
          run(lists.addItem(list.id, name, category ? { category, offer: null } : undefined))
        }
      />

      {open.length === 0 && done.length === 0 && (
        <p className="t-small list-empty">This list is empty. Type an item above, or tap the star at the top for your favorites on offer.</p>
      )}

      {/* One card, the shop sections as thin headers inside it (like Reminders). */}
      {byShop
        ? open.length > 0 && (
            <div className="card item-list item-groups">
              {groupByShop(open).map((group) => (
                <section key={group.section} className="item-group" aria-label={group.label}>
                  <h2 className="t-label item-group-label">{group.label}</h2>
                  {group.items.map(row)}
                </section>
              ))}
            </div>
          )
        : open.length > 0 && <div className="card item-list item-groups">{open.map(row)}</div>}

      {done.length > 0 && (
        <section className="item-section" aria-label="Completed">
          <h2 className="t-label">Completed ({done.length})</h2>
          <div className="card item-list is-done">{done.map(row)}</div>
        </section>
      )}

      {dialog === "rename" && (
        <FormDialog
          title="Rename list"
          fields={[{ name: "name", label: "Name", value: list.name }]}
          confirmLabel="Save"
          onCancel={() => setDialog(null)}
          onConfirm={async ({ name }) => {
            if (!name.trim()) throw new Error("Give the list a name, like Weekend");
            await lists.renameList(list.id, name.trim());
            setDialog(null);
          }}
        />
      )}
      {dialog === "delete" && (
        <FormDialog
          title="Delete list"
          description={`Delete "${list.name}" and all its items? This cannot be undone.`}
          fields={[]}
          confirmLabel="Delete"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            await lists.deleteList(list.id);
            navigate("/lists");
          }}
        />
      )}
      {dialog === "leave" && (
        <FormDialog
          title="Leave list"
          description={`Stop seeing "${list.name}"? ${list.owner.display_name} can share it with you again.`}
          fields={[]}
          confirmLabel="Leave"
          danger
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            await lists.removeMember(list.id, "me");
            navigate("/lists");
          }}
        />
      )}
      {dialog === "share" && <ShareSheet list={list} onClose={() => setDialog(null)} />}
      {dialog === "favorites" && (
        <FavoriteOffersSheet
          list={list}
          deals={favoriteDeals}
          onAdd={(name) => run(lists.addItem(list.id, name))}
          onRemove={remove}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog && typeof dialog === "object" && "hint" in dialog && (
        <HintSheet
          list={list}
          item={dialog.hint}
          offers={deals.get(dialog.hint.id) ?? []}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog && typeof dialog === "object" && "item" in dialog && (
        <ItemSheet
          list={list}
          item={list.items.find((i) => i.id === dialog.item.id) ?? dialog.item}
          check={unknown.get(dialog.item.id)}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

/** How far a row stays open to show its Delete button, and from where a swipe deletes at once. */
const SWIPE_OPEN = 88;
const SWIPE_DELETE = 160;
/** As long as the slide-out and collapse in app.css (.item-swipe.is-leaving). */
const LEAVE_MS = 400;

/**
 * One item. Swipe it to the left to delete it: a long swipe deletes at once,
 * a short one leaves the Delete button showing.
 */
function ItemRow({
  item,
  onToggle,
  onOpen,
  onDelete,
  onHint,
  unknown = false,
}: {
  item: ListItem;
  onToggle(): void;
  onOpen(): void;
  onDelete(): void;
  /** No store sells anything by this name: a dotted underline, explained in the item's sheet. */
  unknown?: boolean;
  /** Set when the item is on offer somewhere or has an offer picked: the tag on the row opens the offers. */
  onHint?(): void;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const drag = useRef<{ x: number; y: number; from: number; to: number; swiping: boolean; width: number } | null>(
    null,
  );
  // A swipe ends in a click on whatever was under the finger; that click is not a tap.
  const swiped = useRef(false);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button > 0) return;
    swiped.current = false;
    const { clientX: x, clientY: y } = event;
    drag.current = { x, y, from: offset, to: offset, swiping: false, width: event.currentTarget.offsetWidth };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.swiping) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) drag.current = null;
      if (Math.abs(dx) <= 10 || !drag.current) return;
      d.swiping = true;
      setDragging(true);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    d.to = Math.min(0, d.from + dx);
    setOffset(d.to);
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.swiping) return;
    swiped.current = true;
    setDragging(false);
    if (d.to <= -Math.max(SWIPE_DELETE, d.width / 2)) {
      leave();
    } else {
      setOffset(d.to < -SWIPE_OPEN / 2 ? -SWIPE_OPEN : 0);
    }
  };
  // Slide out and close the gap (app.css .is-leaving), then delete.
  const leave = () => {
    setLeaving(true);
    window.setTimeout(onDelete, LEAVE_MS);
  };
  const onPointerCancel = () => {
    if (drag.current) setOffset(drag.current.from);
    drag.current = null;
    setDragging(false);
  };

  return (
    <div role="group" aria-label={item.name} className={`item-swipe${leaving ? " is-leaving" : ""}`}>
      <button
        type="button"
        className="item-delete"
        aria-label={`Delete ${item.name}`}
        aria-hidden={offset === 0}
        tabIndex={offset === 0 ? -1 : 0}
        onClick={leave}
      >
        <Icon name="trash" size={20} />
        <span>Delete</span>
      </button>
      <div
        className={`item-row${dragging ? " is-dragging" : ""}`}
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClickCapture={(event) => {
          // Swallow the click that ends a swipe, and close an open row on a tap.
          if (!swiped.current && offset === 0) return;
          event.preventDefault();
          event.stopPropagation();
          if (swiped.current) swiped.current = false;
          else setOffset(0);
        }}
      >
        <label className="item-check">
          <input
            type="checkbox"
            checked={item.is_completed}
            aria-label={item.is_completed ? "Mark as not done" : "Mark as done"}
            onChange={onToggle}
          />
        </label>
        <button
          type="button"
          className="item-name"
          aria-label={`Open ${item.name}${unknown ? ", not found in any store" : ""}`}
          onClick={onOpen}
        >
          <span className="item-text">
            <span className={unknown ? "item-unknown" : undefined}>{item.name}</span>
            {item.offer && (
              <span className="item-offer">
                {/* The tag shows the store of a picked offer; a checked-off item has no tag. */}
                {onHint ? price(item.offer.price) : `${item.offer.supermarket_name} ${price(item.offer.price)}`}
                {item.offer.special_discount && (
                  <span className="tag tag-deal">{dealLabel(item.offer.special_discount)}</span>
                )}
              </span>
            )}
          </span>
          {item.quantity && <span className="item-quantity">{item.quantity}</span>}
        </button>
        {onHint && (
          <button
            type="button"
            className={`item-hint${item.offer ? " is-picked" : ""}`}
            aria-label={item.offer ? `${item.name}: offer at ${item.offer.supermarket_name}` : `${item.name} is on offer`}
            onClick={onHint}
          >
            <Icon name="tag" size={16} />
            <span aria-hidden="true">{item.offer ? `@ ${item.offer.supermarket_name}` : "On offer"}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The field to add an item. Suggestions are plain names: the user's earlier
 * items, then names from the catalog ("Chocomel Vol", never one product at one
 * store), which also bring their shop section (FR-002).
 */
function AddItem({
  list,
  onAdd,
}: {
  list: ShoppingList;
  onAdd(name: string, category?: string | null): void;
}) {
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [names, clearNames] = useNameSuggestions(text);

  useEffect(() => {
    const q = text.trim();
    if (!q) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      api<{ name: string }[]>("GET", `items/suggestions?q=${encodeURIComponent(q)}&limit=6`)
        .then((rows) => !cancelled && setSuggestions(rows.map((r) => r.name)))
        .catch(() => !cancelled && setSuggestions([]));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text]);

  const onList = new Set(list.items.filter((i) => !i.is_completed).map((i) => i.name.toLowerCase()));
  const earlier = suggestions.filter((name) => !onList.has(name.toLowerCase()));
  const seen = new Set(earlier.map((name) => name.toLowerCase()));
  const catalog = names.filter((n) => !onList.has(n.name.toLowerCase()) && !seen.has(n.name.toLowerCase()));

  function add(name: string, category?: string | null) {
    const value = name.trim();
    if (!value) return;
    onAdd(value, category);
    clear();
  }

  function clear() {
    setText("");
    setSuggestions([]);
    clearNames();
  }

  return (
    <div className="add-item">
      <form
        className="add-item-form"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          add(text);
        }}
      >
        <span className="add-item-icon">
          <Icon name="plus" size={18} />
        </span>
        <input
          className="input"
          aria-label="Add an item"
          placeholder="Add an item"
          enterKeyHint="done"
          autoComplete="off"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="btn btn-primary icon-btn" aria-label="Add" disabled={!text.trim()}>
          <Icon name="arrowUp" size={18} />
        </button>
      </form>
      {earlier.length + catalog.length > 0 && (
        <div className="chip-row" aria-label="Suggestions">
          {earlier.map((name) => (
            <button key={name} type="button" className="chip chip-sm" onClick={() => add(name)}>
              {name}
            </button>
          ))}
          {catalog.map((n) => (
            <button key={n.name} type="button" className="chip chip-sm" onClick={() => add(n.name, n.category)}>
              {n.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The star at the top of a list: the favorites on offer now at the user's stores,
 * to put on the list. + puts one on (back, when it was checked off); one
 * already on the list shows a check, and a tap on it takes it off again (with
 * Undo). Only those on offer, so the sheet stays short.
 */
function FavoriteOffersSheet({
  list,
  deals,
  onAdd,
  onRemove,
  onClose,
}: {
  list: ShoppingList;
  deals: FavoriteDeal[];
  onAdd(name: string): void;
  onRemove(item: ListItem): void;
  onClose(): void;
}) {
  const navigate = useNavigate();
  const open = new Map(list.items.filter((i) => !i.is_completed).map((i) => [i.name.toLowerCase(), i]));

  return (
    <Sheet title="Favorites on offer" onClose={onClose}>
      {deals.length === 0 ? (
        <div className="favorites-empty">
          <p className="t-small">
            None of your favorites is on offer at your stores right now. When one is, it shows up here.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              onClose();
              navigate("/favorites");
            }}
          >
            Go to Favorites
          </button>
        </div>
      ) : (
        <ul className="favorites-pick" aria-label="Your favorites on offer">
          {deals.map(({ favorite, offer, offers }) => {
            const item = open.get(favorite.name.toLowerCase());
            const more = offers.length - 1;
            return (
              <li key={favorite.id} className={`favorite-pick${item ? " is-on-list" : ""}`}>
                <span className="favorite-pick-name">
                  <span>{favorite.name}</span>
                  <span className="t-small">
                    {offer.supermarket.name} {price(offer.price)}
                    {more > 0 && ` · and ${more} more ${more === 1 ? "offer" : "offers"}`}
                  </span>
                </span>
                {offer.specialDiscount && <span className="tag tag-deal">{dealLabel(offer.specialDiscount)}</span>}
                {item ? (
                  <button
                    type="button"
                    className="favorite-pick-button is-on-list"
                    aria-label={`${favorite.name} is on the list. Take it off`}
                    onClick={() => onRemove(item)}
                  >
                    <Icon name="check" size={18} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="favorite-pick-button"
                    aria-label={`Add ${favorite.name}`}
                    onClick={() => onAdd(favorite.name)}
                  >
                    <Icon name="plus" size={18} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}

/**
 * Where an item is on offer now, cheapest per unit first. Pick keeps the item
 * as it is and notes the offer behind it (the tag then shows its store);
 * Unpick takes it off again.
 */
function HintSheet({
  list,
  item,
  offers,
  onClose,
}: {
  list: ShoppingList;
  item: ListItem;
  offers: Offer[];
  onClose(): void;
}) {
  const lists = useLists();
  const toast = useToast();
  const { usual } = useStores();

  const picked = item.offer;
  const isPicked = (offer: Offer) =>
    picked !== null && picked.product_id === offer.productId && picked.supermarket_key === offer.supermarket.key;
  // A picked offer that has ended, or no longer matches the name, is still shown, to unpick it.
  const pickedElsewhere = picked !== null && !offers.some(isPicked);

  function unpick() {
    void lists.updateItem(list.id, item.id, { offer: null }).then(
      () => toast(`${picked!.supermarket_name} offer taken off ${item.name}`),
      (e: Error) => toast(e.message),
    );
    onClose();
  }

  function pick(offer: Offer) {
    const changes = { offer: snapshotOf(offer), ...(item.category ? {} : { category: itemCategory(offer) }) };
    void lists.updateItem(list.id, item.id, changes).then(
      () => toast(`${offer.supermarket.name} offer noted on ${item.name}`),
      (e: Error) => toast(e.message),
    );
    onClose();
  }

  return (
    <Sheet title={`${item.name} on offer`} onClose={onClose}>
      <p className="t-small">
        {offers.length === 0
          ? "No offers this week."
          : `${offers.length === 1 ? "1 offer" : `${offers.length} offers`} this week, cheapest per unit first.`}{" "}
        {picked
          ? `You picked the one at ${picked.supermarket_name}; pick another or unpick it.`
          : `Pick one to note it behind ${item.name} on your list.`}
      </p>
      <div className="hint-offers">
        {pickedElsewhere && (
          <div className="hint-offer is-picked">
            <span className="offer-accent" style={{ background: brandColor(picked.supermarket_key) }} aria-hidden="true" />
            <span className="offer-main">
              <span className="offer-name">{item.name}</span>
              <span className="offer-meta">{picked.supermarket_name} · picked earlier</span>
              {picked.special_discount && (
                <span className="offer-badges">
                  <span className="tag tag-deal">{dealLabel(picked.special_discount)}</span>
                </span>
              )}
            </span>
            <span className="offer-price">
              <span className="offer-now">{price(picked.price)}</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                aria-label={`Unpick the offer at ${picked.supermarket_name}`}
                onClick={unpick}
              >
                Unpick
              </button>
            </span>
          </div>
        )}
        {offers.map((offer) => (
          <div
            key={`${offer.supermarket.key}-${offer.productId}`}
            className={`hint-offer${isPicked(offer) ? " is-picked" : ""}`}
          >
            <span className="offer-accent" style={{ background: brandColor(offer.supermarket.key) }} aria-hidden="true" />
            <span className="offer-main">
              <span className="offer-name">{offer.name}</span>
              <span className="offer-meta">
                {[offer.supermarket.name, offer.packSize ?? "size unknown"].join(" · ")}
                {usual.includes(offer.supermarket.key) && <span className="store-mine"> · Your store</span>}
              </span>
              <span className="offer-badges">
                {offer.specialDiscount && <span className="tag tag-deal">{dealLabel(offer.specialDiscount)}</span>}
                {offer.expireDate && <span className="tag">{expiry(offer.expireDate)}</span>}
              </span>
            </span>
            <span className="offer-price">
              <span className="offer-now">{price(offer.price)}</span>
              {offer.originalPrice !== null && offer.originalPrice > offer.price && (
                <span className="offer-was">
                  <s>{price(offer.originalPrice)}</s>
                </span>
              )}
              <span className="offer-unit">{offer.pricePerUnit ? perUnit(offer.pricePerUnit) : "per unit unknown"}</span>
              {isPicked(offer) ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  aria-label={`Unpick ${offer.name} at ${offer.supermarket.name}`}
                  onClick={unpick}
                >
                  Unpick
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-label={`Pick ${offer.name} at ${offer.supermarket.name}`}
                  onClick={() => pick(offer)}
                >
                  Pick
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

function ItemSheet({
  list,
  item,
  check,
  onClose,
}: {
  list: ShoppingList;
  item: ListItem;
  /** Set when no store sells anything by this name. */
  check?: NameCheck;
  onClose(): void;
}) {
  const lists = useLists();
  const favorites = useFavorites();
  const toast = useToast();
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity ?? "");
  const favorite = favorites.isFavorite(item.name);

  const act = (action: Promise<unknown>, done?: string) =>
    action.then(
      () => done && toast(done),
      (e: Error) => toast(e.message),
    );

  return (
    <Sheet title={item.name} onClose={onClose}>
      {check && (
        <div className="alert alert-info item-unknown-note" role="status">
          <Icon name="search" size={20} />
          <div>
            <p>
              No store sells "{item.name}", so Baskit can't find offers for it.
              {check.suggestion ? "" : " Check the spelling, or keep it as it is."}
            </p>
            {check.suggestion && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  void act(lists.updateItem(list.id, item.id, { name: check.suggestion! }), `Changed to ${check.suggestion}`);
                  onClose();
                }}
              >
                Change to {check.suggestion}
              </button>
            )}
          </div>
        </div>
      )}
      <form
        className="quantity-form"
        onSubmit={(event) => {
          event.preventDefault();
          const changes: { quantity: string | null; name?: string } = { quantity: quantity.trim() || null };
          if (name.trim() && name.trim() !== item.name) changes.name = name.trim();
          void act(lists.updateItem(list.id, item.id, changes));
          onClose();
        }}
      >
        <label className="field">
          <span className="field-label">Name</span>
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Quantity</span>
          <input
            className="input"
            placeholder="For example 2 or 500 g"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
          />
        </label>
        <button type="submit" className="btn btn-secondary">
          Save
        </button>
      </form>
      <div className="sheet-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            void act(
              favorite ? favorites.removeByName(item.name) : favorites.add(item.name),
              favorite ? `Removed ${item.name} from favorites` : `Added ${item.name} to favorites`,
            );
            onClose();
          }}
        >
          <Icon name="star" size={16} filled={favorite} />
          {favorite ? "Remove from favorites" : "Add to favorites"}
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={() => {
            void act(lists.removeItem(list.id, item.id));
            onClose();
          }}
        >
          Remove from list
        </button>
      </div>
    </Sheet>
  );
}

function ShareSheet({ list, onClose }: { list: ShoppingList; onClose(): void }) {
  const lists = useLists();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const owner = list.role === "owner";

  async function share(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await lists.share(list.id, email.trim());
      setEmail("");
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <Sheet title={`Share "${list.name}"`} onClose={onClose}>
      <p className="t-small">People you share with can add, check off and remove items. They need a Baskit account.</p>
      {owner ? (
        <form className="share-form" onSubmit={share}>
          <label className="field">
            <span className="field-label">Email address</span>
            <input
              className={`input${error ? " is-error" : ""}`}
              type="email"
              inputMode="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          {error && (
            <p className="field-error" role="alert">
              <Icon name="alert" size={16} />
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
            {busy && <span className="spinner" aria-hidden="true" />}
            Share
          </button>
        </form>
      ) : (
        <p className="t-small">Only {list.owner.display_name} can share this list with others.</p>
      )}
      <ul className="members">
        <li className="member">
          <span className="avatar" aria-hidden="true">
            {list.owner.display_name[0]?.toUpperCase()}
          </span>
          <span className="member-who">
            <span>{list.owner.display_name}</span>
            <span className="t-small">Owner</span>
          </span>
        </li>
        {list.members.map((member) => (
          <li key={member.id} className="member">
            <span className="avatar" aria-hidden="true">
              {member.display_name[0]?.toUpperCase()}
            </span>
            <span className="member-who">
              <span>{member.display_name}</span>
              <span className="t-small">{member.email}</span>
            </span>
            {owner && (
              <button
                type="button"
                className="btn btn-quiet icon-btn"
                aria-label={`Stop sharing with ${member.display_name}`}
                onClick={() => void lists.removeMember(list.id, member.id).catch((e: Error) => toast(e.message))}
              >
                <Icon name="close" size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
