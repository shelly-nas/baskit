import { dealLabel, expiry, perUnit, price } from "./format";
import { brandColor, categoryLabel, isOnOffer, type Offer } from "./types";

/** A compact card for an offer or a product at its regular price. */
export function OfferCard({ offer, onOpen }: { offer: Offer; onOpen(): void }) {
  const onOffer = isOnOffer(offer);
  const reduced = offer.originalPrice !== null && offer.originalPrice > offer.price;
  return (
    <button
      type="button"
      className="card card-link offer-card"
      aria-label={`${offer.name}, ${offer.supermarket.name}, ${price(offer.price)}`}
      onClick={onOpen}
    >
      <span className="offer-accent" style={{ background: brandColor(offer.supermarket.key) }} aria-hidden="true" />
      <span className="offer-main">
        <span className="offer-name">{offer.name}</span>
        <span className="offer-meta">{[offer.supermarket.name, categoryLabel(offer)].filter(Boolean).join(" / ")}</span>
        <span className="offer-badges">
          {offer.specialDiscount && <span className="tag tag-deal">{dealLabel(offer.specialDiscount)}</span>}
          <span className="tag">{onOffer ? expiry(offer.expireDate!) : "Regular price"}</span>
        </span>
      </span>
      <span className="offer-price">
        <span className="offer-now">{price(offer.price)}</span>
        {(reduced || (offer.discountPercentage ?? 0) > 0) && (
          <span className="offer-was">
            {reduced && <s>{price(offer.originalPrice!)}</s>}
            {(offer.discountPercentage ?? 0) > 0 && <span className="offer-pct">-{offer.discountPercentage}%</span>}
          </span>
        )}
        {offer.pricePerUnit && <span className="offer-unit">{perUnit(offer.pricePerUnit)}</span>}
      </span>
    </button>
  );
}
