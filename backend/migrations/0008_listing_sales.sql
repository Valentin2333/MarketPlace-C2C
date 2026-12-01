ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_status_check;
ALTER TABLE listings ADD CONSTRAINT listings_status_check
  CHECK (status IN ('active', 'reserved', 'sold', 'removed'));

CREATE TABLE IF NOT EXISTS listing_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  seller_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  buyer_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'declined', 'expired', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  CHECK (seller_id <> buyer_id),
  UNIQUE (listing_id, buyer_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS listing_sales_one_open_per_listing
  ON listing_sales(listing_id) WHERE status IN ('pending', 'confirmed');
CREATE INDEX IF NOT EXISTS listing_sales_pending_expires_idx
  ON listing_sales(expires_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS listing_sales_buyer_id_idx ON listing_sales(buyer_id);
CREATE INDEX IF NOT EXISTS listing_sales_seller_id_idx ON listing_sales(seller_id);
