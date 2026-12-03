import { Router, type Request, type Response } from "express";
import {
  upsertReview,
  findOwnReview,
  deleteOwnReview,
  listUserReviews,
  type ReviewRole,
} from "../db/reviews.js";
import { getSaleById, REVIEW_WINDOW_DAYS, type SaleRow } from "../db/sales.js";
import { sendToUser } from "../ws/server.js";
import { reviewLimiter } from "../middleware/rateLimit.js";
import {
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/requireAuth.js";

const router = Router();

const MAX_COMMENT_LENGTH = 1000;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;

function param(req: Request, name: string): string {
  const value = req.params[name];
  return Array.isArray(value) ? value[0] : value;
}

function parsePositiveInt(value: unknown, fallback: number): number {
  const n = typeof value === "string" ? Number(value) : NaN;
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

interface Eligibility {
  sale: SaleRow;
  reviewedUserId: string;
  role: ReviewRole;
  windowEndsAt: Date;
  windowOpen: boolean;
}

async function loadEligibility(
  saleId: string,
  userId: string,
  res: Response,
): Promise<Eligibility | null> {
  const sale = await getSaleById(saleId);
  if (!sale || (sale.buyerId !== userId && sale.sellerId !== userId)) {
    res.status(404).json({ error: "Sale not found" });
    return null;
  }
  if (sale.status !== "confirmed" || !sale.respondedAt) {
    res.status(403).json({ error: "Only a confirmed sale can be reviewed" });
    return null;
  }

  const isBuyer = sale.buyerId === userId;
  const windowEndsAt = new Date(
    new Date(sale.respondedAt).getTime() + REVIEW_WINDOW_DAYS * 86_400_000,
  );
  return {
    sale,
    reviewedUserId: isBuyer ? sale.sellerId : sale.buyerId,
    role: isBuyer ? "seller" : "buyer",
    windowEndsAt,
    windowOpen: windowEndsAt.getTime() > Date.now(),
  };
}

router.get("/user/:userId", async (req, res) => {
  const role = req.query.role;
  if (role !== undefined && role !== "buyer" && role !== "seller") {
    res.status(400).json({ error: "role must be 'buyer' or 'seller'" });
    return;
  }

  const limit = Math.min(
    parsePositiveInt(req.query.limit, DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
  );
  const offset = parsePositiveInt(req.query.offset, 0);

  const result = await listUserReviews(
    param(req, "userId"),
    limit,
    offset,
    role,
  );
  res.json(result);
});

router.get(
  "/sale/:saleId/mine",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const eligibility = await loadEligibility(
      param(req, "saleId"),
      req.user!.id,
      res,
    );
    if (!eligibility) return;

    const review = await findOwnReview(req.user!.id, eligibility.sale.id);
    res.json({
      review,
      reviewedUserId: eligibility.reviewedUserId,
      role: eligibility.role,
      windowEndsAt: eligibility.windowEndsAt.toISOString(),
      canEdit: eligibility.windowOpen && !review?.isPublic,
    });
  },
);

router.put(
  "/sale/:saleId",
  requireAuth,
  reviewLimiter,
  async (req: AuthenticatedRequest, res) => {
    const { rating, comment } = req.body ?? {};
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: "rating must be a whole number from 1 to 5" });
      return;
    }
    if (comment !== undefined && comment !== null && typeof comment !== "string") {
      res.status(400).json({ error: "comment must be text" });
      return;
    }
    const trimmed = typeof comment === "string" ? comment.trim() : "";
    if (trimmed.length > MAX_COMMENT_LENGTH) {
      res.status(400).json({
        error: `comment must be at most ${MAX_COMMENT_LENGTH} characters`,
      });
      return;
    }

    const eligibility = await loadEligibility(
      param(req, "saleId"),
      req.user!.id,
      res,
    );
    if (!eligibility) return;
    if (!eligibility.windowOpen) {
      res.status(403).json({
        error: `Reviews can be left up to ${REVIEW_WINDOW_DAYS} days after the sale`,
      });
      return;
    }

    const existing = await findOwnReview(req.user!.id, eligibility.sale.id);
    const review = await upsertReview({
      saleId: eligibility.sale.id,
      listingId: eligibility.sale.listingId,
      listingTitle: eligibility.sale.listingTitle,
      reviewerId: req.user!.id,
      reviewedUserId: eligibility.reviewedUserId,
      role: eligibility.role,
      rating,
      comment: trimmed || null,
      windowEndsAt: eligibility.windowEndsAt,
    });
    if (!review) {
      res.status(409).json({ error: "This review is already public and can't be changed" });
      return;
    }

    if (!existing) {
      sendToUser(eligibility.reviewedUserId, "review:received", {
        saleId: eligibility.sale.id,
      });
    }
    res.status(existing ? 200 : 201).json({ review });
  },
);

router.delete(
  "/sale/:saleId",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const eligibility = await loadEligibility(
      param(req, "saleId"),
      req.user!.id,
      res,
    );
    if (!eligibility) return;

    const deleted = await deleteOwnReview(req.user!.id, eligibility.sale.id);
    if (!deleted) {
      res.status(409).json({ error: "There is no review you can still delete" });
      return;
    }
    res.status(204).send();
  },
);

export default router;
