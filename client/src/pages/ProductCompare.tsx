import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { searchOffers } from "../offers/api";
import { dealLabel, perUnit, price, type PricePerUnit } from "../offers/format";
import { OfferSheet } from "../offers/OfferSheet";
import { brandColor, byUnitPrice, isOnOffer, type Offer } from "../offers/types";

/** As many products as one page of the scraper API gives. */
const LIMIT = 100;
const MAX_SIZES = 4;
const UNIT_LABELS: Record<PricePerUnit["unit"], string> = { l: "Per litre", kg: "Per kilo", stuk: "Per piece" };

/**
 * Every product matching a search, offers and regular prices together, from
 * cheapest per kg, litre or piece, so an offer can be judged against the rest.
 * Products without a known pack size come last, by price only.
 */
export default function ProductCompare() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const text = params.get("q") ?? "";
  const [draft, setDraft] = useState(text);
  const [products, setProducts] = useState<Offer[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [size, setSize] = useState<string | null>(null);
  const [offersOnly, setOffersOnly] = useState(false);
  const [open, setOpen] = useState<Offer | null>(null);
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    setProducts(null);
    setError(null);
    try {
      const page = await searchOffers(
        { text, supermarkets: [], category: null, sort: "unitPrice", offersOnly: false },
        0,
        LIMIT,
      );
      if (id !== request.current) return;
      setProducts([...page.items].sort(byUnitPrice));
      setTotal(page.total);
    } catch (e) {
      if (id === request.current) setError((e as Error).message);
    }
  }, [text]);

  useEffect(() => {
    setDraft(text);
    setSize(null);
    if (text) void load();
  }, [text, load]);

  const shown = (products ?? []).filter((p) => (!size || p.packSize === size) && (!offersOnly || isOnOffer(p)));
  const known = shown.filter((p) => p.pricePerUnit);
  const unknown = shown.filter((p) => !p.pricePerUnit);
  // One group per unit, the unit with the most products first.
  const groups = (["l", "kg", "stuk"] as const)
    .map((unit) => ({ unit, items: known.filter((p) => p.pricePerUnit!.unit === unit) }))
    .filter((g) => g.items.length > 0)
    .sort((a, b) => b.items.length - a.items.length);
  const sizes = commonSizes(products ?? []);

  return (
    <>
      <div className="detail-head">
        <button type="button" className="glass topbar-button back-button" aria-label="Back" onClick={() => navigate(-1)}>
          <Icon name="back" size={20} />
        </button>
      </div>
      <header className="page-header detail-header">
        <h1 className="t-title">Compare</h1>
        <p className="t-small">Every product, cheapest per kilo, litre or piece first</p>
      </header>

      <form
        className="compare-search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) setParams({ q: draft.trim() });
        }}
      >
        <input
          className="input"
          type="search"
          aria-label="Product to compare"
          placeholder="For example chocomel"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="btn btn-secondary" disabled={!draft.trim()}>
          Compare
        </button>
      </form>

      {products && products.length > 0 && (
        <div className="filter-row" aria-label="Pack sizes">
          <button
            type="button"
            className={`chip chip-sm${size === null ? " is-active" : ""}`}
            aria-pressed={size === null}
            onClick={() => setSize(null)}
          >
            All sizes
          </button>
          {sizes.map((s) => (
            <button
              key={s}
              type="button"
              className={`chip chip-sm${size === s ? " is-active" : ""}`}
              aria-pressed={size === s}
              onClick={() => setSize(size === s ? null : s)}
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            className={`chip chip-sm${offersOnly ? " is-active" : ""}`}
            aria-pressed={offersOnly}
            onClick={() => setOffersOnly(!offersOnly)}
          >
            On offer only
          </button>
        </div>
      )}

      {!text && (
        <section className="empty card">
          <span className="empty-icon">
            <Icon name="compare" />
          </span>
          <h2 className="t-heading">What do you want to compare?</h2>
          <p className="t-small">Type a product, like chocomel or pindakaas, to see every one by price per unit.</p>
        </section>
      )}

      {text && products === null && !error && (
        <div className="offer-grid" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skel offer-skeleton" />
          ))}
        </div>
      )}

      {error && (
        <section className="empty card">
          <h2 className="t-heading">Couldn't load products</h2>
          <p className="t-small">{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => void load()}>
            Try again
          </button>
        </section>
      )}

      {products && shown.length === 0 && (
        <section className="empty card">
          <h2 className="t-heading">No products found</h2>
          <p className="t-small">
            {products.length ? "Nothing matches these filters." : `Nothing matches "${text}". Try another word.`}
          </p>
        </section>
      )}

      {products && shown.length > 0 && (
        <p className="t-small compare-count" aria-live="polite">
          {total > products.length ? `The first ${products.length} of ${total} products` : `${shown.length} products`}
        </p>
      )}

      {groups.map((group) => {
        const max = Math.max(...group.items.map((p) => p.pricePerUnit!.value));
        return (
          <section key={group.unit} className="item-section" aria-label={UNIT_LABELS[group.unit]}>
            {groups.length > 1 && <h2 className="t-label">{UNIT_LABELS[group.unit]}</h2>}
            <div className="card item-list">
              {group.items.map((p, index) => (
                <CompareRow
                  key={`${p.supermarket.key}-${p.productId}`}
                  product={p}
                  rank={index + 1}
                  best={index === 0 && group.items.length > 1}
                  share={max > 0 ? p.pricePerUnit!.value / max : 1}
                  onOpen={() => setOpen(p)}
                />
              ))}
            </div>
          </section>
        );
      })}

      {unknown.length > 0 && (
        <section className="item-section" aria-label="Pack size unknown">
          <h2 className="t-label">Pack size unknown ({unknown.length}), price only</h2>
          <div className="card item-list">
            {unknown.map((p) => (
              <CompareRow key={`${p.supermarket.key}-${p.productId}`} product={p} onOpen={() => setOpen(p)} />
            ))}
          </div>
        </section>
      )}

      {open && <OfferSheet offer={open} onClose={() => setOpen(null)} />}
    </>
  );
}

/** The pack sizes most products come in, most common first. */
function commonSizes(products: Offer[]): string[] {
  const counts = new Map<string, number>();
  for (const p of products) if (p.packSize) counts.set(p.packSize, (counts.get(p.packSize) ?? 0) + 1);
  return [...counts]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SIZES)
    .map(([s]) => s);
}

function CompareRow({
  product,
  rank,
  best = false,
  share,
  onOpen,
}: {
  product: Offer;
  rank?: number;
  best?: boolean;
  /** Its price per unit as a part of the highest in the group, for the bar. */
  share?: number;
  onOpen(): void;
}) {
  const onOffer = isOnOffer(product);
  return (
    <button
      type="button"
      className="compare-row"
      aria-label={`${product.name}, ${product.supermarket.name}, ${product.pricePerUnit ? perUnit(product.pricePerUnit) : price(product.price)}`}
      onClick={onOpen}
    >
      {rank !== undefined && <span className="compare-rank">{rank}</span>}
      <span className="offer-accent" style={{ background: brandColor(product.supermarket.key) }} aria-hidden="true" />
      <span className="offer-main">
        <span className="offer-name">{product.name}</span>
        <span className="offer-meta">{[product.supermarket.name, product.packSize].filter(Boolean).join(" · ")}</span>
        {share !== undefined && (
          <span className="compare-track" aria-hidden="true">
            <span
              className={`compare-bar${onOffer ? " is-offer" : ""}`}
              style={{ width: `${Math.max(8, Math.round(share * 100))}%` }}
            />
          </span>
        )}
        <span className="offer-badges">
          {onOffer && (
            <span className="tag tag-deal">
              {product.specialDiscount ? dealLabel(product.specialDiscount) : "On offer"}
            </span>
          )}
          {best && <span className="tag tag-best">Best value</span>}
        </span>
      </span>
      <span className="offer-price">
        {product.pricePerUnit ? (
          <>
            <span className="offer-now">{perUnit(product.pricePerUnit)}</span>
            <span className="offer-unit">{price(product.price)}</span>
          </>
        ) : (
          <span className="offer-now">{price(product.price)}</span>
        )}
      </span>
    </button>
  );
}
