/** Lists and items as the Baskit server sends them (GET /api/lists). */
export type Person = { id: string; display_name: string; email: string };

export type ListItem = {
  id: string;
  name: string;
  quantity: string | null;
  category: string | null;
  is_completed: boolean;
  /** A snapshot of the offer the item was added from. */
  offer: OfferSnapshot | null;
  created_at: string;
  updated_at?: string;
};

/** The offer an item was added from, as stored on the server (the Flutter app's shape). */
export type OfferSnapshot = {
  product_id: number;
  supermarket_key: string;
  supermarket_name: string;
  price: number;
  original_price: number | null;
  special_discount: string | null;
  expire_date: string | null;
};

export type ShoppingList = {
  id: string;
  name: string;
  is_shared: boolean;
  created_at: string;
  updated_at: string;
  role: "owner" | "editor";
  owner: Person;
  members: Person[];
  items: ListItem[];
};

export type Favorite = { id: string; name: string; quantity: string | null; created_at: string };

/** "Shared by Anna", "Shared with Bram", "Shared with 3 people", or null. */
export function sharedLabel(list: ShoppingList): string | null {
  if (list.role !== "owner") return `Shared by ${list.owner.display_name}`;
  if (list.members.length === 0) return null;
  if (list.members.length === 1) return `Shared with ${list.members[0].display_name}`;
  return `Shared with ${list.members.length} people`;
}
