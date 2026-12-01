ALTER TABLE listing_sales ADD COLUMN IF NOT EXISTS listing_title text;
UPDATE listing_sales s SET listing_title = l.title
FROM listings l
WHERE l.id = s.listing_id AND s.listing_title IS NULL;
ALTER TABLE listing_sales ALTER COLUMN listing_title SET NOT NULL;

ALTER TABLE listing_sales ALTER COLUMN listing_id DROP NOT NULL;
ALTER TABLE listing_sales DROP CONSTRAINT IF EXISTS listing_sales_listing_id_fkey;
ALTER TABLE listing_sales ADD CONSTRAINT listing_sales_listing_id_fkey
  FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS listing_sales_confirmed_responded_idx
  ON listing_sales(responded_at) WHERE status = 'confirmed';

DELETE FROM reviews;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS sale_id uuid NOT NULL
  REFERENCES listing_sales(id) ON DELETE CASCADE;
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_listing_id_reviewer_id_reviewed_user_id_key;
ALTER TABLE reviews ADD CONSTRAINT reviews_sale_id_reviewer_id_key UNIQUE (sale_id, reviewer_id);
