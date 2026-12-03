import type { PoolClient } from "pg";
import { pool } from "./pool.js";

export const SALE_CONFIRM_HOURS = 72;
export const REVIEW_WINDOW_DAYS = 30;
export const SOLD_LISTING_TTL_DAYS = 7;

export type SaleStatus =
  | "pending"
  | "confirmed"
  | "declined"
  | "expired"
  | "cancelled";

export interface SaleRow {
  id: string;
  listingId: string | null;
  listingTitle: string;
  sellerId: string;
  buyerId: string;
  status: SaleStatus;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
}

export interface BuyerCandidate {
  id: string;
  name: string | null;
  avatarUrl: string | null;
  previousStatus: SaleStatus | null;
}

export interface ExpiredSale {
  listingId: string;
  sellerId: string;
  buyerId: string;
}

export interface DeletedSoldListing {
  id: string;
  ownerId: string;
  imageUrls: string[];
}

const SALE_COLUMNS = `id, listing_id AS "listingId", listing_title AS "listingTitle",
  seller_id AS "sellerId",
  buyer_id AS "buyerId", status, created_at AS "createdAt",
  expires_at AS "expiresAt", responded_at AS "respondedAt"`;

interface LockedListing {
  id: string;
  userId: string;
  title: string;
  status: string;
}

async function withListingLock<T>(
  listingId: string,
  fn: (client: PoolClient, listing: LockedListing) => Promise<T>,
): Promise<T | "not_found"> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query<LockedListing>(
      `SELECT id, user_id AS "userId", title, status
       FROM listings WHERE id = $1 FOR UPDATE`,
      [listingId],
    );
    const listing = locked.rows[0];
    if (!listing) {
      await client.query("ROLLBACK");
      return "not_found";
    }
    const result = await fn(client, listing);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "23505"
  );
}

export async function expireStaleSales(): Promise<ExpiredSale[]> {
  const result = await pool.query<ExpiredSale>(
    `WITH expired AS (
       UPDATE listing_sales
       SET status = 'expired', responded_at = now()
       WHERE status = 'pending' AND expires_at <= now()
       RETURNING listing_id, seller_id, buyer_id
     ),
     reopened AS (
       UPDATE listings l SET status = 'active'
       FROM expired e
       WHERE l.id = e.listing_id AND l.status = 'reserved'
       RETURNING l.id
     )
     SELECT listing_id AS "listingId", seller_id AS "sellerId", buyer_id AS "buyerId"
     FROM expired`,
  );
  return result.rows;
}

export async function listBuyerCandidates(
  listingId: string,
  sellerId: string,
): Promise<BuyerCandidate[]> {
  const result = await pool.query<BuyerCandidate>(
    `SELECT u.id, u.name, u.avatar_url AS "avatarUrl",
            (SELECT s.status FROM listing_sales s
             WHERE s.listing_id = $1 AND s.buyer_id = u.id) AS "previousStatus"
     FROM users u
     WHERE u.id <> $2
       AND EXISTS (SELECT 1 FROM messages
                   WHERE listing_id = $1 AND sender_id = u.id AND receiver_id = $2)
       AND EXISTS (SELECT 1 FROM messages
                   WHERE listing_id = $1 AND sender_id = $2 AND receiver_id = u.id)
     ORDER BY u.name NULLS LAST, u.id`,
    [listingId, sellerId],
  );
  return result.rows;
}

export async function getLatestSaleFor(
  listingId: string,
  userId: string,
): Promise<SaleRow | null> {
  const result = await pool.query<SaleRow>(
    `SELECT ${SALE_COLUMNS} FROM listing_sales
     WHERE listing_id = $1 AND (seller_id = $2 OR buyer_id = $2)
     ORDER BY created_at DESC LIMIT 1`,
    [listingId, userId],
  );
  return result.rows[0] ?? null;
}

export async function getSaleById(saleId: string): Promise<SaleRow | null> {
  const result = await pool.query<SaleRow>(
    `SELECT ${SALE_COLUMNS} FROM listing_sales WHERE id = $1`,
    [saleId],
  );
  return result.rows[0] ?? null;
}

export async function deleteSoldListings(): Promise<DeletedSoldListing[]> {
  const result = await pool.query<DeletedSoldListing>(
    `WITH due AS (
       SELECT l.id, l.user_id,
              COALESCE(
                (SELECT array_agg(li.url) FROM listing_images li WHERE li.listing_id = l.id),
                '{}'
              ) AS urls
       FROM listings l
       JOIN listing_sales s ON s.listing_id = l.id
       WHERE s.status = 'confirmed'
         AND s.responded_at <= now() - make_interval(days => $1)
     ),
     deleted AS (
       DELETE FROM listings WHERE id IN (SELECT id FROM due) RETURNING id
     )
     SELECT due.id, due.user_id AS "ownerId", due.urls AS "imageUrls"
     FROM due JOIN deleted ON deleted.id = due.id`,
    [SOLD_LISTING_TTL_DAYS],
  );
  return result.rows;
}

export async function requestSale(
  listingId: string,
  sellerId: string,
  buyerId: string,
): Promise<
  SaleRow | "not_found" | "forbidden" | "not_active" | "already_asked"
> {
  return withListingLock(listingId, async (client, listing) => {
    if (listing.userId !== sellerId) return "forbidden" as const;
    if (listing.status !== "active") return "not_active" as const;

    await client.query("SAVEPOINT insert_sale");
    try {
      const inserted = await client.query<SaleRow>(
        `INSERT INTO listing_sales
           (listing_id, listing_title, seller_id, buyer_id, expires_at)
         VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5))
         RETURNING ${SALE_COLUMNS}`,
        [listingId, listing.title, sellerId, buyerId, SALE_CONFIRM_HOURS],
      );
      await client.query(
        "UPDATE listings SET status = 'reserved' WHERE id = $1",
        [listingId],
      );
      return inserted.rows[0];
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      await client.query("ROLLBACK TO SAVEPOINT insert_sale");
      return "already_asked" as const;
    }
  });
}

export async function respondToSale(
  listingId: string,
  buyerId: string,
  response: "confirmed" | "declined",
): Promise<SaleRow | "not_found" | "expired"> {
  return withListingLock(listingId, async (client) => {
    const pending = await client.query<SaleRow & { isExpired: boolean }>(
      `SELECT ${SALE_COLUMNS}, expires_at <= now() AS "isExpired"
       FROM listing_sales
       WHERE listing_id = $1 AND buyer_id = $2 AND status = 'pending'
       FOR UPDATE`,
      [listingId, buyerId],
    );
    const sale = pending.rows[0];
    if (!sale) return "not_found" as const;

    if (sale.isExpired) {
      await client.query(
        `UPDATE listing_sales SET status = 'expired', responded_at = now()
         WHERE id = $1`,
        [sale.id],
      );
      await client.query(
        "UPDATE listings SET status = 'active' WHERE id = $1 AND status = 'reserved'",
        [listingId],
      );
      return "expired" as const;
    }

    const updated = await client.query<SaleRow>(
      `UPDATE listing_sales SET status = $2, responded_at = now()
       WHERE id = $1
       RETURNING ${SALE_COLUMNS}`,
      [sale.id, response],
    );
    await client.query("UPDATE listings SET status = $2 WHERE id = $1", [
      listingId,
      response === "confirmed" ? "sold" : "active",
    ]);
    return updated.rows[0];
  });
}

export async function setStatusBySeller(
  listingId: string,
  status: "active" | "sold",
): Promise<
  | { cancelledBuyerId: string | null }
  | "not_found"
  | "sale_confirmed"
  | "sale_pending"
> {
  return withListingLock(listingId, async (client) => {
    const open = await client.query<{ id: string; status: SaleStatus; buyerId: string }>(
      `SELECT id, status, buyer_id AS "buyerId" FROM listing_sales
       WHERE listing_id = $1 AND status IN ('pending', 'confirmed')
       FOR UPDATE`,
      [listingId],
    );
    const sale = open.rows[0];
    if (sale?.status === "confirmed") return "sale_confirmed" as const;

    let cancelledBuyerId: string | null = null;
    if (sale?.status === "pending") {
      if (status === "sold") return "sale_pending" as const;
      await client.query(
        `UPDATE listing_sales SET status = 'cancelled', responded_at = now()
         WHERE id = $1`,
        [sale.id],
      );
      cancelledBuyerId = sale.buyerId;
    }

    await client.query("UPDATE listings SET status = $2 WHERE id = $1", [
      listingId,
      status,
    ]);
    return { cancelledBuyerId };
  });
}
