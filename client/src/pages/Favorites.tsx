import { useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import { useToast } from "../components/Toast";
import { useFavorites } from "../lists/FavoritesContext";
import { ProductSuggestions, useProductSuggestions } from "../offers/ProductSuggestions";

/** Groceries you buy often (FR-010). In a list, one tap puts one on it. */
export default function Favorites() {
  const { favorites, error, add, remove } = useFavorites();
  const toast = useToast();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // Products from the whole catalog while typing; a tap adds the product's name.
  const [products, clearProducts] = useProductSuggestions(name);

  async function save(value: string) {
    if (!value.trim()) return;
    setBusy(true);
    setAddError(null);
    try {
      await add(value);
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
        <form className="add-item-form" onSubmit={submit}>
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
        <ProductSuggestions products={products} onPick={(product) => void save(product.name)} />
      </div>

      {favorites === null && !error && <div className="skel list-card-skeleton" aria-busy="true" />}
      {favorites === null && error && <p className="t-small list-empty">{error}</p>}
      {favorites?.length === 0 && (
        <section className="empty card">
          <span className="empty-icon">
            <Icon name="star" />
          </span>
          <h2 className="t-heading">No favorites yet</h2>
          <p className="t-small">Add the groceries you buy every week, or star an item in a list.</p>
        </section>
      )}
      {favorites && favorites.length > 0 && (
        <ul className="card item-list">
          {favorites.map((favorite) => (
            <li key={favorite.id} className="item-row">
              <span className="favorite-star">
                <Icon name="star" size={20} filled />
              </span>
              <span className="item-name is-static">{favorite.name}</span>
              <button
                type="button"
                className="btn btn-quiet icon-btn"
                aria-label={`Remove ${favorite.name} from favorites`}
                onClick={() => void remove(favorite.id).catch((e: Error) => toast(e.message))}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
