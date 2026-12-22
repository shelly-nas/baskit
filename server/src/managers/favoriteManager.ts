import dbContext from "../context/dbContext";
import { HttpError } from "../middleware/errors";
import { idOrNew, optionalText, requiredId, requiredText } from "./validation";

const COLUMNS = "id, name, quantity, created_at, product_id, supermarket_key, supermarket_name";

/** One product at one store, for a favorite that only matches that product. */
type Product = { id: number; supermarket_key: string; supermarket_name: string };

/** The API shape: product is null for a favorite that matches every store. */
function toFavorite({ product_id, supermarket_key, supermarket_name, ...favorite }: any) {
  return {
    ...favorite,
    product: product_id === null ? null : { id: product_id, supermarket_key, supermarket_name },
  };
}

function optionalProduct(value: unknown): Product | null {
  if (value === undefined || value === null) return null;
  const product = value as Record<string, unknown>;
  if (typeof product !== "object" || !Number.isInteger(product.id) || (product.id as number) < 1) {
    throw new HttpError(400, "Invalid product");
  }
  return {
    id: product.id as number,
    supermarket_key: requiredText(product.supermarket_key, "Store", 100),
    supermarket_name: requiredText(product.supermarket_name, "Store name", 255),
  };
}

/** The user's favorites, by name; the one for any store before those for one product. */
export async function list(userId: string) {
  const result = await dbContext.query(
    `SELECT ${COLUMNS} FROM favorites WHERE user_id = $1
     ORDER BY LOWER(name), product_id IS NOT NULL, LOWER(supermarket_name)`,
    [userId]
  );
  return result.rows.map(toFavorite);
}

/** Adds a favorite. The same id again returns it (a retried request). */
export async function add(userId: string, body: any) {
  const id = idOrNew(body?.id);
  const name = requiredText(body?.name, "Name", 255);
  const quantity = optionalText(body?.quantity, "Quantity", 50);
  const product = optionalProduct(body?.product);
  const existing = await dbContext.query(`SELECT ${COLUMNS}, user_id FROM favorites WHERE id = $1`, [id]);
  if (existing.rows[0]) {
    if (existing.rows[0].user_id !== userId) throw new HttpError(409, "A favorite with this id already exists");
    const { user_id: _owner, ...favorite } = existing.rows[0];
    return toFavorite(favorite);
  }
  const label = (n: string) => (product ? `${n} at ${product.supermarket_name}` : n);
  const same = product
    ? await dbContext.query("SELECT name FROM favorites WHERE user_id = $1 AND product_id = $2", [userId, product.id])
    : await dbContext.query(
        "SELECT name FROM favorites WHERE user_id = $1 AND product_id IS NULL AND LOWER(name) = LOWER($2)",
        [userId, name]
      );
  if (same.rows[0]) throw new HttpError(409, `${label(same.rows[0].name)} is already a favorite`);
  try {
    const result = await dbContext.query(
      `INSERT INTO favorites (id, user_id, name, quantity, product_id, supermarket_key, supermarket_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
      [id, userId, name, quantity, product?.id ?? null, product?.supermarket_key ?? null, product?.supermarket_name ?? null]
    );
    return toFavorite(result.rows[0]);
  } catch (e) {
    // Two requests for the same favorite at once: the unique index stops one.
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, `${label(name)} is already a favorite`);
    throw e;
  }
}

/**
 * Renames a favorite of the user, to make a name more specific ("Pindakaas"
 * to "Pindakaas crunchy"). A favorite by name keeps one per name in any case.
 */
export async function rename(userId: string, id: unknown, body: any) {
  const favoriteId = requiredId(id);
  const name = requiredText(body?.name, "Name", 255);
  const clash = await dbContext.query(
    `SELECT f.name FROM favorites f JOIN favorites me ON me.id = $2 AND me.user_id = $1 AND me.product_id IS NULL
     WHERE f.user_id = $1 AND f.id <> $2 AND f.product_id IS NULL AND LOWER(f.name) = LOWER($3)`,
    [userId, favoriteId, name]
  );
  if (clash.rows[0]) throw new HttpError(409, `${clash.rows[0].name} is already a favorite`);
  try {
    const result = await dbContext.query(
      `UPDATE favorites SET name = $3 WHERE id = $2 AND user_id = $1 RETURNING ${COLUMNS}`,
      [userId, favoriteId, name]
    );
    if (!result.rows[0]) throw new HttpError(404, "Favorite not found");
    return toFavorite(result.rows[0]);
  } catch (e) {
    // Renamed to the same name at the same moment elsewhere: the unique index stops it.
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, `${name} is already a favorite`);
    throw e;
  }
}

/** Removes a favorite of the user; one that is not there is already gone. */
export async function remove(userId: string, id: unknown): Promise<void> {
  await dbContext.query("DELETE FROM favorites WHERE id = $1 AND user_id = $2", [requiredId(id), userId]);
}
