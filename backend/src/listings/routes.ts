import { Router, type Request } from "express";
import {
  listListings,
  getListingById,
  createListing,
  updateListing,
  deleteListing,
  replaceListingImages,
  getListingOwnerId,
  listActiveCities,
} from "../db/listings.js";
import { setStatusBySeller } from "../db/sales.js";
import { getUserRatingStats } from "../db/reviews.js";
import { runSaleExpiry } from "../sales/expiry.js";
import { createListingReport } from "../db/reports.js";
import {
  broadcastToAll,
  broadcastToAdmins,
  sendToUser,
} from "../ws/server.js";
import {
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/requireAuth.js";

const router = Router();

function paramId(req: Request): string {
  const { id } = req.params;
  return Array.isArray(id) ? id[0] : id;
}

const SORT_VALUES = ["newest", "oldest", "price_asc", "price_desc"] as const;
type SortValue = (typeof SORT_VALUES)[number];

function parseSort(value: unknown): SortValue | undefined {
  return typeof value === "string" &&
    (SORT_VALUES as readonly string[]).includes(value)
    ? (value as SortValue)
    : undefined;
}

function parseNumber(value: unknown): number | undefined {
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const n = Number(value);
  return Number.isNaN(n) ? undefined : n;
}

router.get("/cities", async (_req, res) => {
  const cities = await listActiveCities();
  res.json({ cities });
});

router.get("/", async (req, res) => {
  const { q, category, city, min, max, sort, userId, ids, limit, offset } =
    req.query;

  const { rows, total } = await listListings({
    q: typeof q === "string" ? q : undefined,
    categoryId: parseNumber(category),
    city: typeof city === "string" ? city : undefined,
    minPrice: parseNumber(min),
    maxPrice: parseNumber(max),
    sort: parseSort(sort),
    userId: typeof userId === "string" ? userId : undefined,
    ids:
      typeof ids === "string"
        ? ids.split(",").filter((id) => id.length > 0)
        : undefined,
    limit: parseNumber(limit),
    offset: parseNumber(offset) ?? 0,
  });

  res.json({ listings: rows, total });
});

router.get("/:id", async (req, res) => {
  await runSaleExpiry();
  const listing = await getListingById(paramId(req));
  if (!listing) {
    res.status(404).json({ error: "Listing not found" });
    return;
  }
  const sellerStats = listing.seller
    ? await getUserRatingStats(listing.seller.id)
    : null;
  res.json({ listing, sellerStats });
});

function validateListingBody(body: unknown):
  | {
      title: string;
      description: string;
      price: number;
      city: string;
      categoryId: number;
    }
  | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;

  if (typeof b.title !== "string" || b.title.trim().length === 0) return null;
  if (typeof b.description !== "string") return null;
  if (typeof b.price !== "number" || Number.isNaN(b.price)) return null;
  if (typeof b.city !== "string" || b.city.trim().length === 0) return null;
  if (typeof b.categoryId !== "number") return null;

  return {
    title: b.title.trim(),
    description: b.description.trim(),
    price: b.price,
    city: b.city.trim(),
    categoryId: b.categoryId,
  };
}

function validateImages(
  body: unknown,
): { url: string; position: number }[] | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const images = (body as Record<string, unknown>).images;
  if (images === undefined) return undefined;
  if (!Array.isArray(images)) return undefined;

  return images
    .filter(
      (img): img is { url: string; position: number } =>
        typeof img === "object" &&
        img !== null &&
        typeof (img as Record<string, unknown>).url === "string" &&
        typeof (img as Record<string, unknown>).position === "number",
    )
    .map((img) => ({ url: img.url, position: img.position }));
}

router.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  const fields = validateListingBody(req.body);
  if (!fields) {
    res.status(400).json({ error: "Invalid listing data" });
    return;
  }

  const { id } = await createListing({ userId: req.user!.id, ...fields });

  const images = validateImages(req.body);
  if (images && images.length > 0) {
    await replaceListingImages(id, images);
  }

  broadcastToAll("listing:new", { listingId: id });

  res.status(201).json({ id });
});

router.put("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  const ownerId = await getListingOwnerId(paramId(req));
  if (!ownerId) {
    res.status(404).json({ error: "Listing not found" });
    return;
  }
  if (ownerId !== req.user!.id && req.user!.role !== "admin") {
    res
      .status(403)
      .json({ error: "You don't have permission to edit this listing" });
    return;
  }

  const fields = validateListingBody(req.body);
  if (!fields) {
    res.status(400).json({ error: "Invalid listing data" });
    return;
  }

  await updateListing(paramId(req), fields);

  const images = validateImages(req.body);
  if (images !== undefined) {
    await replaceListingImages(paramId(req), images);
  }

  res.status(204).send();
});

router.delete("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  const ownerId = await getListingOwnerId(paramId(req));
  if (!ownerId) {
    res.status(404).json({ error: "Listing not found" });
    return;
  }
  if (ownerId !== req.user!.id && req.user!.role !== "admin") {
    res
      .status(403)
      .json({ error: "You don't have permission to delete this listing" });
    return;
  }

  await deleteListing(paramId(req));
  res.status(204).send();
});

router.patch(
  "/:id/status",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const { status } = req.body ?? {};
    if (status !== "active" && status !== "sold") {
      res.status(400).json({ error: "status must be 'active' or 'sold'" });
      return;
    }

    const ownerId = await getListingOwnerId(paramId(req));
    if (!ownerId) {
      res.status(404).json({ error: "Listing not found" });
      return;
    }
    if (ownerId !== req.user!.id) {
      res
        .status(403)
        .json({ error: "Only the seller can change this listing's status" });
      return;
    }

    await runSaleExpiry();
    const result = await setStatusBySeller(paramId(req), status);
    if (result === "not_found") {
      res.status(404).json({ error: "Listing not found" });
      return;
    }
    if (result === "sale_confirmed") {
      res.status(409).json({ error: "A confirmed sale is final" });
      return;
    }
    if (result === "sale_pending") {
      res.status(409).json({
        error: "This listing is waiting for the buyer to confirm",
      });
      return;
    }

    if (result.cancelledBuyerId) {
      sendToUser(result.cancelledBuyerId, "sale:cancelled", {
        listingId: paramId(req),
      });
    }
    res.status(204).send();
  },
);

router.post(
  "/:id/reports",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const { reason } = req.body ?? {};
    if (typeof reason !== "string" || !reason.trim()) {
      res.status(400).json({ error: "A reason is required" });
      return;
    }

    const { duplicate } = await createListingReport(
      paramId(req),
      req.user!.id,
      reason,
    );
    if (duplicate) {
      res.status(409).json({ error: "You've already reported this listing." });
      return;
    }

    broadcastToAdmins("report:new", { kind: "listing", listingId: paramId(req) });

    res.status(201).send();
  },
);

export default router;
