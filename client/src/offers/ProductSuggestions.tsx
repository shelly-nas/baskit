import { useEffect, useState } from "react";
import { searchOffers } from "./api";
import { dealLabel, price } from "./format";
import { useStores } from "./StoresContext";
import { compareText, isOnOffer, itemCategory, type Offer } from "./types";

/**
 * Products matching what is being typed, from the whole catalog: on offer
 * or at their regular price (FR-002). Waits a moment after the last key, and
 * forgets an answer that arrives after the text changed.
 */
export function useProductSuggestions(text: string, limit = 4): [Offer[], () => void] {
  const [products, setProducts] = useState<Offer[]>([]);
  const { ready, shown } = useStores();
  const stores = shown.join(",");

  useEffect(() => {
    const q = text.trim();
    if (!q || !ready) {
      setProducts([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      const supermarkets = stores ? stores.split(",") : [];
      searchOffers({ text: q, supermarkets, category: null, sort: "relevance", offersOnly: false }, 0, limit)
        .then((page) => !cancelled && setProducts(page.items))
        .catch(() => !cancelled && setProducts([]));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [text, limit, stores, ready]);

  return [products, () => setProducts([])];
}

/** A plain name from the catalog, with the shop section of the products it came from. */
export type NameSuggestion = { name: string; category: string | null };

/**
 * Plain names for what is being typed, from the products that match it:
 * "Chocomel Vol 1L" suggests "Chocomel Vol", never one product at one store.
 * Only names that still contain every typed word.
 */
export function useNameSuggestions(text: string, limit = 4): [NameSuggestion[], () => void] {
  const [products, clear] = useProductSuggestions(text, 12);
  const typed = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const names = new Map<string, NameSuggestion>();
  for (const product of products) {
    const name = compareText(product.name);
    const key = name.toLowerCase();
    if (names.has(key) || !typed.every((word) => key.includes(word))) continue;
    names.set(key, { name, category: itemCategory(product) });
  }
  return [[...names.values()].slice(0, limit), clear];
}

/** The product suggestions under an add field; a tap picks one. */
export function ProductSuggestions({ products, onPick }: { products: Offer[]; onPick(product: Offer): void }) {
  if (products.length === 0) return null;
  return (
    <div className="offer-suggestions" aria-label="Products">
      {products.map((product) => (
        <button
          key={`${product.supermarket.key}-${product.productId}`}
          type="button"
          className="offer-suggestion"
          aria-label={`Add ${product.name} from ${product.supermarket.name}, ${price(product.price)}`}
          onClick={() => onPick(product)}
        >
          <span className="offer-name">{product.name}</span>
          <span className="offer-meta">
            {product.supermarket.name} {price(product.price)}
            {product.specialDiscount ? (
              <span className="tag tag-deal">{dealLabel(product.specialDiscount)}</span>
            ) : (
              isOnOffer(product) && <span className="tag tag-deal">On offer</span>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
