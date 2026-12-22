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
import { FilterChoices, FilterSheet, useProductFilters } from "../offers/productFilters";
import { SORTS, type Category, type Offer, type Supermarket } from "../offers/types";

/**
 * Products: the offers at the user's stores (Your stores in the profile, never
 * the ones set to Never), like a weekly folder; with "On offer only" switched
 * off every product at its regular price too (FR-002). A search (`?q=`, from
 * the field at the top) answers with the compare by price per unit instead.
 * The filters sit behind the Filters button at the top (offers/productFilters.tsx).
 */
export default function Offers() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const text = params.get("q") ?? "";
  // Opening Products sees the new offers: the tab's count goes, the line below says where they are.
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
        <h1 className="t-title">Products</h1>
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

/** The week's offers without a search; category, sort and regular prices in the Filters panel. */
function Browse({ fresh }: { fresh: Supermarket[] }) {
  const { ready, shown } = useStores();
  const filters = useProductFilters();
  const query = {
    text: "",
    supermarkets: shown,
    category: filters.category,
    sort: filters.sort,
    offersOnly: filters.offersOnly,
  };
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

  // Categories are optional; the search itself reports connection errors.
  const storeKey = shown.join(",");
  useEffect(() => {
    getCategories(storeKey ? storeKey.split(",") : [], filters.offersOnly).then(setCategories, () => {});
  }, [storeKey, filters.offersOnly]);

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

  // Auto load: the next page comes when the end of the results scrolls into view.
  // The button stays for a failed page and for browsers without IntersectionObserver.
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  const busy = useRef(false);
  busy.current = loadingMore;
  const hasMore = !error && offers.length > 0 && offers.length < total;
  const [sentinel, setSentinel] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !busy.current) void loadMoreRef.current();
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, offers.length]);

  const unit = filters.offersOnly ? (total === 1 ? "offer" : "offers") : total === 1 ? "product" : "products";

  return (
    <>
      <header className="page-header">
        <h1 className="t-title">Products</h1>
        <p className="t-small">This week's offers at your stores</p>
      </header>

      {fresh.length > 0 && (
        <p className="card new-offers" role="status">
          New offers since your last visit at {fresh.map((s) => s.name).join(", ")}.
        </p>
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
          {filters.active > 0 && (
            <button type="button" className="btn btn-secondary" onClick={filters.clear}>
              Clear filters
            </button>
          )}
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

      {hasMore && (
        <div className="load-more" ref={setSentinel}>
          <button type="button" className="btn btn-secondary" disabled={loadingMore} onClick={() => void loadMore()}>
            {loadingMore && <span className="spinner" aria-hidden="true" />}
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        </div>
      )}

      {open && <OfferSheet offer={open} onClose={() => setOpen(null)} />}
      {filters.open && (
        <FilterSheet
          offersOnly={filters.offersOnly}
          onOffersOnly={filters.setOffersOnly}
          active={filters.active}
          onClear={filters.clear}
          onClose={filters.close}
        >
          {categories.length > 0 && (
            <FilterChoices
              title="Category"
              options={[{ value: "", label: "All" }, ...categories.map((c) => ({ value: c.key, label: c.name }))]}
              value={filters.category ?? ""}
              onChange={(key) => filters.setCategory(key || null)}
            />
          )}
          <FilterChoices title="Sort" options={SORTS} value={filters.sort} onChange={filters.setSort} />
        </FilterSheet>
      )}
    </>
  );
}
