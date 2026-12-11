import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { useFavorites } from "../lists/FavoritesContext";
import { getCategories, getSupermarkets, searchOffers } from "../offers/api";
import { useFavoriteDeals } from "../offers/favoriteDeals";
import { OfferCard } from "../offers/OfferCard";
import { OfferSheet } from "../offers/OfferSheet";
import { SORTS, type Category, type Offer, type OfferQuery, type Sort, type Supermarket } from "../offers/types";

/**
 * Offers of all supermarkets, and with "On offer" switched off every product
 * at its regular price too (FR-002). The search text comes from the search
 * field at the top (`?q=`).
 */
export default function Offers() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const text = params.get("q") ?? "";
  const [filters, setFilters] = useState<Omit<OfferQuery, "text">>({
    supermarkets: [],
    category: null,
    sort: "relevance",
    offersOnly: true,
  });
  const query = { ...filters, text };
  const queryKey = JSON.stringify(query);

  const [offers, setOffers] = useState<Offer[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supermarkets, setSupermarkets] = useState<Supermarket[]>([]);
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
  }, [queryKey]);

  useEffect(() => {
    void search();
  }, [search]);

  // Filters are optional; the search itself reports connection errors.
  useEffect(() => {
    getSupermarkets().then(setSupermarkets, () => {});
  }, []);
  const supermarketKey = filters.supermarkets.join(",");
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
        <p className="t-small">Find the best offers across all supermarkets</p>
      </header>

      {text && (
        <div className="search-summary">
          <p className="t-heading">Results for "{text}"</p>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => navigate("/offers")}>
            <Icon name="close" size={16} />
            Clear search
          </button>
        </div>
      )}

      <div className="filter-row" aria-label="Filters">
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

      {!text && deals.length > 0 && (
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

      {text && (
        <button
          type="button"
          className="card offers-compare"
          onClick={() => navigate(`/offers/compare?q=${encodeURIComponent(text)}`)}
        >
          <span className="offers-compare-icon" aria-hidden="true">
            <Icon name="compare" size={20} />
          </span>
          <span className="offers-compare-text">
            <strong>Compare by price per unit</strong>
            <span>Every "{text}", on offer and at regular price</span>
          </span>
          <Icon name="chevron" size={18} />
        </button>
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
          <p className="t-small">
            {text
              ? `Nothing matches "${text}". Try another word, ${filters.offersOnly ? 'or switch off "On offer"' : "or remove filters"}.`
              : "There is nothing for these filters."}
          </p>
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
