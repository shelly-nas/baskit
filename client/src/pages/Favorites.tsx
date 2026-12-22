import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { useFavorites } from "../lists/FavoritesContext";
import type { Favorite } from "../lists/types";
import { CompareResults } from "../offers/CompareResults";
import { useFavoriteDeals, type FavoriteDeal } from "../offers/favoriteDeals";
import { dealLabel, price } from "../offers/format";
import { OfferSheet } from "../offers/OfferSheet";
import type { Offer } from "../offers/types";

/**
 * Groceries you buy often (FR-010). In a list, the star at the top shows the
 * ones on offer. A favorite on offer says so in its row; a tap shows where.
 *
 * A favorite is found with the search of Products (`?q=`, the compare by
 * price per unit); a tap on a product opens its details, where it becomes a
 * favorite. Two kinds, kept apart on screen because they match differently:
 * by name (every product with that name, any brand) or this product (at every
 * store that sells it). Which stores count is Your stores in the profile.
 */
export default function Favorites() {
  const { favorites, error, isFavorite, add, remove } = useFavorites();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const searched = params.get("q")?.trim() ?? "";
  const [text, setText] = useState(searched);
  const deals = useFavoriteDeals(favorites);
  const [shown, setShown] = useState<string | null>(null);
  const [open, setOpen] = useState<Offer | null>(null);

  // Back and Clear search change the address; the field follows.
  useEffect(() => setText(searched), [searched]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const q = text.trim();
    navigate(q ? `/favorites?q=${encodeURIComponent(q)}` : "/favorites");
  }

  const byName = (name: string) =>
    void add(name).then(
      () => toast(`${name} is a favorite by name`),
      (e: Error) => toast(e.message),
    );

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
            className="input"
            type="search"
            enterKeyHint="search"
            aria-label="Search a product to favorite"
            placeholder="Search a product to favorite"
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <button type="submit" className="btn btn-primary icon-btn" aria-label="Search to favorite" disabled={!text.trim()}>
            <Icon name="arrowUp" size={18} />
          </button>
        </form>
      </div>

      {searched ? (
        <>
          <div className="search-summary">
            <p className="t-heading">Results for "{searched}"</p>
            <button type="button" className="btn btn-quiet btn-sm" onClick={() => navigate("/favorites")}>
              <Icon name="close" size={16} />
              Clear search
            </button>
          </div>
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
          {(
            [
              ["By name", "Every product with this name at your stores, any brand.", false],
              ["This product", "Exactly this product, at each of your stores that sells it.", true],
            ] as const
          ).map(([title, explanation, forProduct]) => {
            const shownHere = favorites?.filter((f) => !!f.product === forProduct) ?? [];
            if (shownHere.length === 0) return null;
            const headingId = `favorites-${forProduct ? "product" : "name"}`;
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
        </>
      )}
      {open && <OfferSheet offer={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** A favorite; on offer, a tap shows the supermarkets that have it on offer. */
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
  const name = (
    <span className="favorite-name">
      <span>{favorite.name}</span>
    </span>
  );
  return (
    <li className={`favorite-item${shown ? " is-open" : ""}`}>
      <div className="item-row">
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
        <button
          type="button"
          className="btn btn-quiet icon-btn"
          aria-label={`Remove ${favorite.name} from favorites`}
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
