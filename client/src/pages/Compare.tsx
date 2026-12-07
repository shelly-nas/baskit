import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { useLists } from "../lists/ListsContext";
import { compare, type Comparison, type StoreComparison } from "../offers/api";
import { countFromQuantity, dealLabel, perUnit, price } from "../offers/format";
import { brandColor } from "../offers/types";

/**
 * What the open items of a list cost at each supermarket, with current
 * offers and regular prices; the cheapest store with the most items first.
 * Within a store the products are matched on price per kilo, liter or piece;
 * where the pack size is unknown (often at Lidl), only on price.
 */
export default function Compare() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { lists } = useLists();
  const list = lists?.find((l) => l.id === id);
  const [result, setResult] = useState<Comparison | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const open = list?.items.filter((i) => !i.is_completed) ?? [];
  const request = JSON.stringify(
    open.map((item) => ({
      id: item.id,
      query: item.name,
      count: countFromQuantity(item.quantity),
      ...(item.offer ? { productId: item.offer.product_id } : {}),
    })),
  );

  useEffect(() => {
    const items = JSON.parse(request);
    if (!items.length) return;
    let cancelled = false;
    setError(null);
    setResult(null);
    compare(items).then(
      (r) => !cancelled && setResult(r),
      (e: Error) => !cancelled && setError(e.message),
    );
    return () => {
      cancelled = true;
    };
  }, [request, attempt]);

  const names = new Map(open.map((i) => [i.id, i.name]));
  const stores = [...(result?.supermarkets ?? [])]
    .filter((s) => s.matched > 0)
    .sort((a, b) => b.matched - a.matched || a.total - b.total);

  return (
    <>
      <div className="detail-head">
        <button
          type="button"
          className="glass topbar-button"
          aria-label="Back"
          onClick={() => navigate(list ? `/lists/${list.id}` : "/lists")}
        >
          <Icon name="back" size={20} />
        </button>
      </div>
      <header className="page-header detail-header">
        <h1 className="t-title">Compare prices</h1>
        <p className="t-small">
          {list ? `${list.name}: ` : ""}uses current offers and regular prices. Products are compared on price per kilo,
          liter or piece; where the pack size is unknown, on price only. Stores with the most items found come first.
        </p>
      </header>

      {list && open.length === 0 && <p className="t-small list-empty">There is nothing left to buy on this list.</p>}
      {open.length > 0 && !result && !error && (
        <div className="list-cards" aria-busy="true">
          <div className="skel list-card-skeleton" />
          <div className="skel list-card-skeleton" />
        </div>
      )}
      {error && (
        <section className="empty card">
          <h2 className="t-heading">Could not compare prices</h2>
          <p className="t-small">{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </section>
      )}
      {result && stores.length === 0 && (
        <section className="empty card">
          <h2 className="t-heading">No prices found</h2>
          <p className="t-small">None of the supermarkets has products matching these items.</p>
        </section>
      )}

      <div className="list-cards">
        {stores.map((store, index) => (
          <details key={store.key} className="card compare-card" open={index === 0}>
            <summary>
              <span className="offer-accent" style={{ background: brandColor(store.key) }} aria-hidden="true" />
              <span className="compare-store">
                <span className="t-heading">{store.name}</span>
                <span className="t-small">
                  {store.matched === result!.itemCount
                    ? `All ${result!.itemCount} items found`
                    : `${store.matched} of ${result!.itemCount} items found`}
                </span>
                {priceOnly(store) > 0 && (
                  <span className="t-small">
                    {priceOnly(store) === 1 ? "1 item" : `${priceOnly(store)} items`} compared on price only
                  </span>
                )}
                {index === 0 && <span className="badge badge-success">Best choice</span>}
              </span>
              <span className="offer-now">{price(store.total)}</span>
            </summary>
            <ul className="compare-lines">
              {store.lines.map((line) => (
                <li key={line.itemId}>
                  <span className="compare-line-name">
                    <span className="t-small">
                      {line.count > 1 ? `${line.count} x ` : ""}
                      {names.get(line.itemId) ?? ""}
                    </span>
                    <span>{line.product ? line.product.name : "Not found"}</span>
                    {line.product && (
                      <span className="t-small">
                        {line.product.pricePerUnit
                          ? [line.product.packSize, perUnit(line.product.pricePerUnit)].filter(Boolean).join(" · ")
                          : "Price per unit unknown"}
                      </span>
                    )}
                    {line.product?.discount && (
                      <span className="tag tag-deal">
                        {line.product.discount.specialDiscount
                          ? dealLabel(line.product.discount.specialDiscount)
                          : "Offer"}
                      </span>
                    )}
                  </span>
                  <span className="compare-line-price">{line.lineTotal !== null ? price(line.lineTotal) : "–"}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </>
  );
}

/** Found products without a known pack size, so matched on price alone. */
const priceOnly = (store: StoreComparison) => store.lines.filter((l) => l.product && !l.product.pricePerUnit).length;
