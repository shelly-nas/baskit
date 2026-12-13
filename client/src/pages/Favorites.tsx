import { useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { useFavorites } from "../lists/FavoritesContext";
import type { Favorite } from "../lists/types";
import { useFavoriteDeals, type FavoriteDeal } from "../offers/favoriteDeals";
import { dealLabel, price } from "../offers/format";
import { OfferSheet } from "../offers/OfferSheet";
import { brandColor } from "../offers/types";
import { ProductSuggestions, useProductSuggestions } from "../offers/ProductSuggestions";
import type { Offer } from "../offers/types";

/**
 * Groceries you buy often (FR-010). In a list, one tap puts one on it. A
 * favorite on offer says so in its row; a tap shows where.
 *
 * Two kinds, kept apart on screen because they match very differently: a
 * typed name is for any store and matches every offer with that name; a
 * picked product is that product at its store only.
 */
export default function Favorites() {
  const { favorites, error, add, remove } = useFavorites();
  const toast = useToast();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // Products from the whole catalog while typing; a tap adds that product at its store.
  const [products, clearProducts] = useProductSuggestions(name);
  const deals = useFavoriteDeals(favorites);
  const [shown, setShown] = useState<string | null>(null);
  const [open, setOpen] = useState<Offer | null>(null);

  async function save(value: string, product?: Offer) {
    if (!value.trim()) return;
    setBusy(true);
    setAddError(null);
    try {
      await add(
        value,
        product && {
          id: product.productId,
          supermarket_key: product.supermarket.key,
          supermarket_name: product.supermarket.name,
        },
      );
      setName("");
      clearProducts();
    } catch (e) {
      setAddError((e as Error).message);
    }
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save(name);
  }

  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Favorites</h1>
        <p className="t-small">Groceries you buy often. In a list, tap one to put it on.</p>
      </header>

      <div className="add-item">
        <form className="add-item-form" data-tour="add-favorite" onSubmit={submit}>
          <span className="add-item-icon">
            <Icon name="plus" size={18} />
          </span>
          <input
            className={`input${addError ? " is-error" : ""}`}
            aria-label="Add a favorite"
            placeholder="Add a favorite"
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary icon-btn"
            aria-label="Add favorite"
            disabled={busy || !name.trim()}
          >
            <Icon name="arrowUp" size={18} />
          </button>
        </form>
        {addError && (
          <p className="field-error add-error" role="alert">
            <Icon name="alert" size={16} />
            {addError}
          </p>
        )}
        {products.length > 0 && (
          <p className="t-small favorites-pick-hint">
            Add &ldquo;{name.trim()}&rdquo; to match it at every store, or pick one product to follow it at its store
            only:
          </p>
        )}
        <ProductSuggestions products={products} onPick={(product) => void save(product.name, product)} />
      </div>

      {favorites === null && !error && <div className="skel list-card-skeleton" aria-busy="true" />}
      {favorites === null && error && <p className="t-small list-empty">{error}</p>}
      {favorites?.length === 0 && (
        <section className="empty card">
          <span className="empty-icon">
            <Icon name="star" />
          </span>
          <h2 className="t-heading">No favorites yet</h2>
          <p className="t-small">
            Type a name, like Pindakaas, to match it at every store. Or pick a product to follow it at one store.
          </p>
        </section>
      )}
      {(
        [
          ["Any store", "Matches every offer with this name, at all stores.", false],
          ["One product at one store", "Only this product, only at that store.", true],
        ] as const
      ).map(([title, explanation, forProduct]) => {
        const shownHere = favorites?.filter((f) => !!f.product === forProduct) ?? [];
        if (shownHere.length === 0) return null;
        const headingId = `favorites-${forProduct ? "product" : "any"}`;
        return (
          <section key={title} className="favorites-section" aria-labelledby={headingId}>
            <h2 id={headingId} className="t-label">
              {title}
            </h2>
            <p className="t-small">{explanation}</p>
            <ul className="card item-list">
              {shownHere.map((favorite) => (
                <FavoriteRow
                  key={favorite.id}
                  favorite={favorite}
                  deal={deals.find((d) => d.favorite.id === favorite.id) ?? null}
                  shown={shown === favorite.id}
                  onToggle={() => setShown(shown === favorite.id ? null : favorite.id)}
                  onOpen={setOpen}
                  onRemove={() => void remove(favorite.id).catch((e: Error) => toast(e.message))}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {open && <OfferSheet offer={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * A favorite; on offer, a tap shows the supermarkets that have it on offer.
 * A product favorite has its store's color and name, as in the offers.
 */
function FavoriteRow({
  favorite,
  deal,
  shown,
  onToggle,
  onOpen,
  onRemove,
}: {
  favorite: Favorite;
  deal: FavoriteDeal | null;
  shown: boolean;
  onToggle(): void;
  onOpen(offer: Offer): void;
  onRemove(): void;
}) {
  const offersId = `favorite-offers-${favorite.id}`;
  const store = favorite.product;
  const name = (
    <span className="favorite-name">
      <span>{favorite.name}</span>
      {store && <span className="t-small">Only at {store.supermarket_name}</span>}
    </span>
  );
  return (
    <li className={`favorite-item${shown ? " is-open" : ""}`}>
      <div className="item-row">
        <span className="favorite-star">
          {store ? (
            <span
              className="offer-accent favorite-store"
              style={{ background: brandColor(store.supermarket_key) }}
              aria-hidden="true"
            />
          ) : (
            <Icon name="star" size={20} filled />
          )}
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
        <button
          type="button"
          className="btn btn-quiet icon-btn"
          aria-label={`Remove ${favorite.name}${store ? ` at ${store.supermarket_name}` : ""} from favorites`}
          onClick={onRemove}
        >
          <Icon name="close" size={16} />
        </button>
      </div>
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
