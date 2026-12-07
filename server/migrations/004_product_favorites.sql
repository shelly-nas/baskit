-- A favorite is either a name that matches offers at every store ("pindakaas"),
-- or one product at one store (product_id from supermarket-scraper). The
-- store's name is kept so the app can show it without asking the scraper.
ALTER TABLE favorites ADD COLUMN IF NOT EXISTS product_id INTEGER;
ALTER TABLE favorites ADD COLUMN IF NOT EXISTS supermarket_key VARCHAR(100);
ALTER TABLE favorites ADD COLUMN IF NOT EXISTS supermarket_name VARCHAR(255);

ALTER TABLE favorites ADD CONSTRAINT favorites_product_complete CHECK (
    (product_id IS NULL AND supermarket_key IS NULL AND supermarket_name IS NULL)
    OR (product_id IS NOT NULL AND supermarket_key IS NOT NULL AND supermarket_name IS NOT NULL)
);

-- One favorite per name for any store, and one per product.
DROP INDEX IF EXISTS idx_favorites_user_name;
CREATE UNIQUE INDEX idx_favorites_user_name ON favorites (user_id, LOWER(name)) WHERE product_id IS NULL;
CREATE UNIQUE INDEX idx_favorites_user_product ON favorites (user_id, product_id) WHERE product_id IS NOT NULL;

COMMENT ON COLUMN favorites.product_id IS 'supermarket-scraper product id; null for a favorite that matches every store';
