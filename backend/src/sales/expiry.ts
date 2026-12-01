import { expireStaleSales, deleteSoldListings } from "../db/sales.js";
import { deleteOwnedFiles } from "../storage/deleteFiles.js";
import { sendToUser } from "../ws/server.js";

const SWEEP_INTERVAL_MS = 15 * 60 * 1000;

export async function runSaleExpiry(): Promise<void> {
  const expired = await expireStaleSales();
  for (const sale of expired) {
    const payload = { listingId: sale.listingId, buyerId: sale.buyerId };
    sendToUser(sale.sellerId, "sale:expired", payload);
    sendToUser(sale.buyerId, "sale:expired", payload);
  }
}

export async function runSoldListingCleanup(): Promise<void> {
  const deleted = await deleteSoldListings();
  for (const listing of deleted) {
    await deleteOwnedFiles(listing.imageUrls, listing.ownerId).catch((err) =>
      console.error(`Failed to delete images of listing ${listing.id}`, err),
    );
  }
}

export function startSaleExpirySweep(): NodeJS.Timeout {
  const sweep = () => {
    runSaleExpiry().catch((err) => console.error("Sale expiry failed", err));
    runSoldListingCleanup().catch((err) =>
      console.error("Sold listing cleanup failed", err),
    );
  };
  sweep();
  return setInterval(sweep, SWEEP_INTERVAL_MS);
}
