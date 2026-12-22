import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FormDialog } from "../components/FormDialog";
import { Icon } from "../components/Icon";
import { SwipeRow } from "../components/SwipeRow";
import { useToast } from "../components/Toast";
import { useFavorites } from "../lists/FavoritesContext";
import type { Favorite } from "../lists/types";
import { CompareResults } from "../offers/CompareResults";
import { useFavoriteDeals, type FavoriteDeal } from "../offers/favoriteDeals";
import { dealLabel, price } from "../offers/format";
import { OfferSheet } from "../offers/OfferSheet";
import type { Offer } from "../offers/types";

/** How long typing rests before the search runs. */
const TYPING_MS = 350;

/**
 * Groceries you buy often (FR-010). In a list, the star at the top shows the
 * ones on offer. A favorite on offer says so in its row; a tap shows where.
 * Swipe a favorite left to remove it (with Undo), right to rename it.
 *
 * A favorite is found with the search of Products (`?q=`, the compare by
 * price per unit), which runs while typing; a tap on a product opens its
 * details, where it becomes a favorite. Two kinds, kept apart on screen (once
 * there are both) because they match differently: by name (every product with
 * that name, any brand) or this product (at every store that sells it). Which
 * stores count is Your stores in the profile.
 */
export default function Favorites() {
  const { favorites, error, isFavorite, add, rename, remove } = useFavorites();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const searched = params.get("q")?.trim() ?? "";
  const [text, setText] = useState(searched);
  const deals = useFavoriteDeals(favorites);
  const [shown, setShown] = useState<string | null>(null);
  const [open, setOpen] = useState<Offer | null>(null);
  const [editing, setEditing] = useState<Favorite | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // The search this page put in the address; any other change (Back) sets the field.
  const sent = useRef(searched);

  useEffect(() => {
    if (searched !== sent.current) {
      sent.current = searched;
      setText(searched);
    }
  }, [searched]);

  const search = (value: string) => {
    const q = value.trim();
    if (q === sent.current) return;
    sent.current = q;
    navigate(q ? `/favorites?q=${encodeURIComponent(q)}` : "/favorites", { replace: true });
  };

  // Searches while typing, once the typing rests.
  useEffect(() => {
    const timer = window.setTimeout(() => search(text), TYPING_MS);
    return () => window.clearTimeout(timer);
    // search only reads a ref and navigate: the text is what changes.
  }, [text]);

  function submit(event: FormEvent) {
    event.preventDefault();
    search(text);
    input.current?.blur();
  }

  const byName = (name: string) =>
    void add(name).then(
      () => toast(`${name} is a favorite by name`),
      (e: Error) => toast(e.message),
    );

  const removeWithUndo = (favorite: Favorite) =>
    void remove(favorite.id).then(
      () =>
        toast(`Removed ${favorite.name}`, {
          label: "Undo",
          onClick: () => void add(favorite.name, favorite.product ?? undefined).catch((e: Error) => toast(e.message)),
        }),
      (e: Error) => toast(e.message),
    );

  const kinds = new Set(favorites?.map((f) => !!f.product));
  const rows = (list: Favorite[]) =>
    list.map((favorite) => (
      <FavoriteRow
        key={favorite.id}
        favorite={favorite}
        deal={deals.find((d) => d.favorite.id === favorite.id) ?? null}
        shown={shown === favorite.id}
        onToggle={() => setShown(shown === favorite.id ? null : favorite.id)}
        onOpen={setOpen}
        onEdit={() => setEditing(favorite)}
        onRemove={() => removeWithUndo(favorite)}
      />
    ));

  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Favorites</h1>
        <p className="t-small">Groceries you buy often. In a list, the star at the top shows the ones on offer.</p>
      </header>

      <div className="add-item">
        <form className="add-item-form" role="search" data-tour="add-favorite" onSubmit={submit}>
          <span className="add-item-icon">
            <Icon name="search" size={18} />
          </span>
          <input
            ref={input}
            className="input"
            type="search"
            enterKeyHint="search"
            aria-label="Search a product to favorite"
            placeholder="Search a product to favorite"
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {text && (
            <button
              type="button"
              className="topbar-search-clear"
              aria-label="Clear search"
              onClick={() => {
                setText("");
                search("");
                input.current?.focus();
              }}
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </form>
      </div>

      {searched ? (
        <>
          <div className="favorites-search-actions">
            <p className="t-small">Tap a product to see it and make it a favorite, or follow every product with this name:</p>
            {isFavorite(searched) ? (
              <p className="t-small favorites-search-done">
                <Icon name="check" size={16} />
                &ldquo;{searched}&rdquo; is a favorite by name
              </p>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => byName(searched)}>
                <Icon name="star" size={16} />
                Favorite &ldquo;{searched}&rdquo; by name
              </button>
            )}
          </div>
          <CompareResults text={searched} />
        </>
      ) : (
        <>
          {favorites === null && !error && <div className="skel list-card-skeleton" aria-busy="true" />}
          {favorites === null && error && <p className="t-small list-empty">{error}</p>}
          {favorites?.length === 0 && (
            <section className="empty card">
              <span className="empty-icon">
                <Icon name="star" />
              </span>
              <h2 className="t-heading">No favorites yet</h2>
              <p className="t-small">
                Search something, like Pindakaas. Tap a product to follow exactly that one, or follow every product with
                the name.
              </p>
            </section>
          )}
          {/* One kind needs no headings; with both, each says what it matches. */}
          {favorites && kinds.size === 1 && (
            <ul className="card item-list" aria-label="Your favorites">
              {rows(favorites)}
            </ul>
          )}
          {favorites &&
            kinds.size === 2 &&
            (
              [
                ["By name", "Every product with this name at your stores, any brand.", false],
                ["This product", "Exactly this product, at each of your stores that sells it.", true],
              ] as const
            ).map(([title, explanation, forProduct]) => {
              const headingId = `favorites-${forProduct ? "product" : "name"}`;
              return (
                <section key={title} className="favorites-section" aria-labelledby={headingId}>
                  <h2 id={headingId} className="t-label">
                    {title}
                  </h2>
                  <p className="t-small">{explanation}</p>
                  <ul className="card item-list">{rows(favorites.filter((f) => !!f.product === forProduct))}</ul>
                </section>
              );
            })}
        </>
      )}
      {open && <OfferSheet offer={open} onClose={() => setOpen(null)} />}
      {editing && (
        <FormDialog
          title="Rename favorite"
          description={
            editing.product
              ? "Only the name you see changes: it still follows this product."
              : "A longer name, like Pindakaas crunchy, matches fewer products."
          }
          fields={[{ name: "name", label: "Name", value: editing.name }]}
          confirmLabel="Save"
          onCancel={() => setEditing(null)}
          onConfirm={async ({ name }) => {
            if (!name.trim()) throw new Error("Give the favorite a name, like Pindakaas");
            await rename(editing.id, name);
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

/** A favorite; on offer, a tap shows the supermarkets that have it on offer. Swipe left to remove, right to rename. */
function FavoriteRow({
  favorite,
  deal,
  shown,
  onToggle,
  onOpen,
  onEdit,
  onRemove,
}: {
  favorite: Favorite;
  deal: FavoriteDeal | null;
  shown: boolean;
  onToggle(): void;
  onOpen(offer: Offer): void;
  onEdit(): void;
  onRemove(): void;
}) {
  const offersId = `favorite-offers-${favorite.id}`;
  const name = (
    <span className="favorite-name">
      <span>{favorite.name}</span>
    </span>
  );
  return (
    <li className={`favorite-item${shown ? " is-open" : ""}`}>
      <SwipeRow
        label={favorite.name}
        deleteLabel={`Remove ${favorite.name} from favorites`}
        deleteText="Remove"
        onDelete={onRemove}
        editLabel={`Rename ${favorite.name}`}
        onEdit={onEdit}
      >
        <span className="favorite-star">
          <Icon name="star" size={20} filled />
        </span>
        {deal ? (
          <button type="button" className="item-name" aria-expanded={shown} aria-controls={offersId} onClick={onToggle}>
            {name}
            <span className="favorite-deal">
              <span className="tag tag-deal">On offer</span>
              <span className="favorite-chevron">
                <Icon name="chevron" size={16} />
              </span>
            </span>
          </button>
        ) : (
          <span className="item-name is-static">{name}</span>
        )}
      </SwipeRow>
      {deal && shown && (
        <ul id={offersId} className="favorite-offers" aria-label={`${favorite.name} on offer`}>
          {deal.offers.map((offer) => (
            <li key={`${offer.supermarket.key}-${offer.productId}`}>
              <button
                type="button"
                className="favorite-offer"
                aria-label={`${offer.name}, ${offer.supermarket.name}, ${price(offer.price)}`}
                onClick={() => onOpen(offer)}
              >
                <span className="offer-name">{offer.name}</span>
                <span className="offer-meta">
                  {offer.supermarket.name} {price(offer.price)}
                  {offer.specialDiscount && <span className="tag tag-deal">{dealLabel(offer.specialDiscount)}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
