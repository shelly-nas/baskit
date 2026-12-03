import { useState } from "react";
import { FormDialog } from "../components/FormDialog";
import { Icon } from "../components/Icon";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";
import { useFavorites } from "../lists/FavoritesContext";
import { useLists } from "../lists/ListsContext";
import type { OfferSnapshot } from "../lists/types";
import { expiry, price } from "./format";
import { categoryLabel, isOnOffer, itemCategory, type Offer } from "./types";

export function snapshotOf(offer: Offer): OfferSnapshot {
  return {
    product_id: offer.productId,
    supermarket_key: offer.supermarket.key,
    supermarket_name: offer.supermarket.name,
    price: offer.price,
    original_price: offer.originalPrice,
    special_discount: offer.specialDiscount,
    expire_date: offer.expireDate,
  };
}

/**
 * The details of an offer, and from there onto a list: pick a list, or
 * create a new one.
 */
export function OfferSheet({ offer, onClose }: { offer: Offer; onClose(): void }) {
  const lists = useLists();
  const favorites = useFavorites();
  const toast = useToast();
  const [step, setStep] = useState<"details" | "lists" | "new">("details");
  const favorite = favorites.isFavorite(offer.name);

  async function addTo(listId: string, listName: string) {
    await lists.addItem(listId, offer.name, { category: itemCategory(offer), offer: snapshotOf(offer) });
    toast(`Added to ${listName}`);
    onClose();
  }

  if (step === "new") {
    return (
      <FormDialog
        title="New list"
        fields={[{ name: "name", label: "Name", value: "Groceries" }]}
        confirmLabel="Create"
        onCancel={() => setStep("lists")}
        onConfirm={async ({ name }) => {
          if (!name.trim()) throw new Error("Give the list a name, like Groceries");
          const list = await lists.createList(name.trim());
          await addTo(list.id, list.name);
        }}
      />
    );
  }

  if (step === "lists") {
    const own = lists.lists ?? [];
    return (
      <Sheet title="Add to list" onClose={onClose}>
        <p className="t-small">{offer.name}</p>
        <div className="sheet-actions">
          {own.map((list) => (
            <button
              key={list.id}
              type="button"
              className="menu-row"
              onClick={() => void addTo(list.id, list.name).catch((e: Error) => toast(e.message))}
            >
              <Icon name="list" size={20} />
              <span>{list.name}</span>
            </button>
          ))}
          <button type="button" className="btn btn-secondary" onClick={() => setStep("new")}>
            <Icon name="plus" size={16} />
            New list
          </button>
        </div>
      </Sheet>
    );
  }

  const rows: [string, string][] = [
    ["Supermarket", offer.supermarket.name],
    ...(categoryLabel(offer) ? [["Category", categoryLabel(offer)] as [string, string]] : []),
    [isOnOffer(offer) ? "Offer price" : "Price", price(offer.price)],
    ...(offer.originalPrice !== null && offer.originalPrice > offer.price
      ? ([
          ["Regular price", price(offer.originalPrice)],
          ["You save", price(offer.originalPrice - offer.price)],
        ] as [string, string][])
      : []),
    ...(offer.unitPrice ? [["Unit price", offer.unitPrice] as [string, string]] : []),
    ...(offer.specialDiscount ? [["Deal", offer.specialDiscount] as [string, string]] : []),
    ...(offer.expireDate ? [["Valid", expiry(offer.expireDate)] as [string, string]] : []),
  ];

  return (
    <Sheet title={offer.name} onClose={onClose}>
      <dl className="details">
        {rows.map(([label, value]) => (
          <div key={label} className="details-row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="sheet-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={() => setStep("lists")}>
          <Icon name="plus" size={16} />
          Add to list
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() =>
            void (favorite ? favorites.removeByName(offer.name) : favorites.add(offer.name)).then(
              () => toast(favorite ? `Removed ${offer.name} from favorites` : `Added ${offer.name} to favorites`),
              (e: Error) => toast(e.message),
            )
          }
        >
          <Icon name="star" size={16} filled={favorite} />
          {favorite ? "Remove from favorites" : "Add to favorites"}
        </button>
        {offer.productUrl && (
          <a className="btn btn-quiet" href={offer.productUrl} target="_blank" rel="noreferrer">
            View at {offer.supermarket.name}
          </a>
        )}
      </div>
    </Sheet>
  );
}
