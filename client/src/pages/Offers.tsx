import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { useFavorites } from "../lists/FavoritesContext";
import { getCategories, searchOffers } from "../offers/api";
import { CompareResults } from "../offers/CompareResults";
import { useFavoriteDeals } from "../offers/favoriteDeals";
import { OfferCard } from "../offers/OfferCard";
import { OfferSheet } from "../offers/OfferSheet";
import { useStores } from "../offers/StoresContext";
import { SORTS, type Category, type Offer, type OfferQuery, type Sort, type Supermarket } from "../offers/types";

/**
 * Offers at the user's stores (not the ones set to Never), like a weekly
 * folder; with "On offer" switched off every product at its regular price
 * too (FR-002). A search (`?q=`, from the field at the top) answers with the
 * compare by price per unit instead.
 */
export default function Offers() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const text = params.get("q") ?? "";
  // Opening Offers sees the new offers: the tab's count goes, the line below says where they are.
  const { newOffers, markOffersSeen } = useStores();
  const [fresh, setFresh] = useState<Supermarket[]>([]);
  useEffect(() => {
    if (newOffers.length === 0) return;
    setFresh(newOffers);
    markOffersSeen();
  }, [newOffers, markOffersSeen]);
  if (text) return <SearchResults text={text} onClear={() => navigate("/offers")} />;
  return <Browse fresh={fresh} />;
}

/** A search: what matches it, every store, cheapest per unit first. */
function SearchResults({ text, onClear }: { text: string; onClear(): void }) {
  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Offers</h1>
      </header>
      <div className="search-summary">
        <p className="t-heading">Results for "{text}"</p>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onClear}>
          <Icon name="close" size={16} />
          Clear search
        </button>
      </div>
      <CompareResults text={text} />
    </>
  );
}

/** The week's offers without a search, with store, category and sort filters. */
function Browse({ fresh }: { fresh: Supermarket[] }) {
  const { ready, stores, usual, shown: visible } = useStores();
  // Your own stores first, the ones set to Never left out.
  const supermarkets = [...stores]
    .filter((s) => !visible.length || visible.includes(s.key))
    .sort((a, b) => Number(usual.includes(b.key)) - Number(usual.includes(a.key)));
  const [filters, setFilters] = useState<Omit<OfferQuery, "text">>({
    supermarkets: [],
    category: null,
    sort: "relevance",
    offersOnly: true,
  });
  // No store picked: every store that is shown.
  const query = { ...filters, supermarkets: filters.supermarkets.length ? filters.supermarkets : visible, text: "" };
  const queryKey = JSON.stringify(query);

  const [offers, setOffers] = useState<Offer[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [open, setOpen] = useState<Offer | null>(null);
  const { favorites } = useFavorites();
  const deals = useFavoriteDeals(favorites);
  // Answers of an older search are ignored.
  const request = useRef(0);

  const search = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError(null);
    // Not before the stores are known: the skeleton shows meanwhile.
    if (!ready) return;
    try {
      const page = await searchOffers(JSON.parse(queryKey));
      if (id !== request.current) return;
      setOffers(page.items);
      setTotal(page.total);
    } catch (e) {
      if (id !== request.current) return;
      setOffers([]);
      setError((e as Error).message);
    }
    setLoading(false);
  }, [queryKey, ready]);

  useEffect(() => {
    void search();
  }, [search]);

  // Filters are optional; the search itself reports connection errors.
  const supermarketKey = query.supermarkets.join(",");
  useEffect(() => {
    getCategories(supermarketKey ? supermarketKey.split(",") : [], filters.offersOnly).then(setCategories, () => {});
  }, [supermarketKey, filters.offersOnly]);

  async function loadMore() {
    const id = request.current;
    setLoadingMore(true);
    try {
      const page = await searchOffers(query, offers.length);
      if (id === request.current) {
        setOffers([...offers, ...page.items]);
        setTotal(page.total);
      }
    } catch {
      // The button stays; trying again is one tap.
    }
    setLoadingMore(false);
  }

  const toggleSupermarket = (key: string) =>
    setFilters((f) => ({
      ...f,
      // A category may not exist for the new supermarket selection.
      category: null,
      supermarkets: f.supermarkets.includes(key) ? f.supermarkets.filter((k) => k !== key) : [...f.supermarkets, key],
    }));

  const unit = filters.offersOnly ? (total === 1 ? "offer" : "offers") : total === 1 ? "product" : "products";

  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Offers</h1>
        <p className="t-small">This week's offers at your stores</p>
      </header>

      {fresh.length > 0 && (
        <section className="card new-offers" aria-label="New offers">
          <p className="t-small">New offers since your last visit</p>
          <div className="chip-row">
            {fresh.map((store) => (
              <button
                key={store.key}
                type="button"
                className="chip chip-sm"
                onClick={() => setFilters((f) => ({ ...f, category: null, supermarkets: [store.key] }))}
              >
                Show {store.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="filter-row" aria-label="Filters" data-tour="offer-filters">
        <button
          type="button"
          className={`chip chip-sm${filters.offersOnly ? " is-active" : ""}`}
          aria-pressed={filters.offersOnly}
          onClick={() => setFilters((f) => ({ ...f, offersOnly: !f.offersOnly }))}
        >
          On offer
        </button>
        {supermarkets.map((s) => (
          <button
            key={s.key}
            type="button"
            className={`chip chip-sm${filters.supermarkets.includes(s.key) ? " is-active" : ""}`}
            aria-pressed={filters.supermarkets.includes(s.key)}
            onClick={() => toggleSupermarket(s.key)}
          >
            {s.name}
          </button>
        ))}
      </div>
      {categories.length > 0 && (
        <div className="filter-row" aria-label="Categories">
          <button
            type="button"
            className={`chip chip-sm${filters.category === null ? " is-active" : ""}`}
            aria-pressed={filters.category === null}
            onClick={() => setFilters((f) => ({ ...f, category: null }))}
          >
            All categories
          </button>
          {categories.map((c) => (
            <button
              key={c.key}
              type="button"
              className={`chip chip-sm${filters.category === c.key ? " is-active" : ""}`}
              aria-pressed={filters.category === c.key}
              onClick={() => setFilters((f) => ({ ...f, category: c.key }))}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {deals.length > 0 && (
        <section className="item-section" aria-labelledby="deals-heading">
          <h2 id="deals-heading" className="t-label">
            Your favorites on offer
          </h2>
          <div className="offer-grid">
            {deals.map((deal) => (
              <OfferCard key={deal.favorite.id} offer={deal.offer} onOpen={() => setOpen(deal.offer)} />
            ))}
          </div>
        </section>
      )}

      <div className="results-bar">
        <p className="t-small" aria-live="polite">
          {loading ? "Searching…" : `${total} ${unit}`}
        </p>
        <label className="sort">
          <span className="sr-only">Sort</span>
          <select
            className="input sort-select"
            value={filters.sort}
            onChange={(event) => setFilters((f) => ({ ...f, sort: event.target.value as Sort }))}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && offers.length === 0 && (
        <div className="offer-grid" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skel offer-skeleton" />
          ))}
        </div>
      )}

      {error && (
        <section className="empty card">
          <h2 className="t-heading">Couldn't load offers</h2>
          <p className="t-small">{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void search()}>
            Try again
          </button>
        </section>
      )}

      {!loading && !error && offers.length === 0 && (
        <section className="empty card">
          <span className="empty-icon">
            <Icon name="search" />
          </span>
          <h2 className="t-heading">{filters.offersOnly ? "No offers found" : "No products found"}</h2>
          <p className="t-small">There is nothing for these filters.</p>
        </section>
      )}

      {offers.length > 0 && (
        <div className="offer-grid">
          {offers.map((offer) => (
            <OfferCard
              key={`${offer.supermarket.key}-${offer.productId}`}
              offer={offer}
              onOpen={() => setOpen(offer)}
            />
          ))}
        </div>
      )}

      {!error && offers.length > 0 && offers.length < total && (
        <div className="load-more">
          <button type="button" className="btn btn-secondary" disabled={loadingMore} onClick={() => void loadMore()}>
            {loadingMore && <span className="spinner" aria-hidden="true" />}
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      )}

      {open && <OfferSheet offer={open} onClose={() => setOpen(null)} />}
    </>
  );
}
