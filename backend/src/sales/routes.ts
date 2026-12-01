import { Router, type Request, type Response } from "express";
import { getListingOwnerId } from "../db/listings.js";
import {
  listBuyerCandidates,
  getLatestSaleFor,
  requestSale,
  respondToSale,
} from "../db/sales.js";
import { hasTwoWayConversation } from "../db/reviews.js";
import { sendToUser } from "../ws/server.js";
import {
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/requireAuth.js";
import { runSaleExpiry } from "./expiry.js";

const router = Router();

function paramId(req: Request): string {
  const { id } = req.params;
  return Array.isArray(id) ? id[0] : id;
}

router.get(
  "/:id/buyer-candidates",
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const listingId = paramId(req);
    const ownerId = await getListingOwnerId(listingId);
    if (!ownerId) {
      res.status(404).json({ error: "Listing not found" });
      return;
    }
    if (ownerId !== req.user!.id) {
      res.status(403).json({ error: "Only the seller can see buyers" });
      return;
    }

    const candidates = await listBuyerCandidates(listingId, ownerId);
    res.json({ candidates });
  },
);

router.get("/:id/sale", requireAuth, async (req: AuthenticatedRequest, res) => {
  await runSaleExpiry();
  const sale = await getLatestSaleFor(paramId(req), req.user!.id);
  res.json({ sale });
});

router.post("/:id/sale", requireAuth, async (req: AuthenticatedRequest, res) => {
  const { buyerId } = req.body ?? {};
  if (typeof buyerId !== "string" || !buyerId) {
    res.status(400).json({ error: "buyerId is required" });
    return;
  }

  const listingId = paramId(req);
  const sellerId = req.user!.id;
  await runSaleExpiry();

  const ownerId = await getListingOwnerId(listingId);
  if (!ownerId) {
    res.status(404).json({ error: "Listing not found" });
    return;
  }
  if (ownerId !== sellerId) {
    res.status(403).json({ error: "Only the seller can mark this listing as sold" });
    return;
  }
  if (
    buyerId === sellerId ||
    !(await hasTwoWayConversation(listingId, sellerId, buyerId))
  ) {
    res.status(400).json({
      error: "The buyer must have exchanged messages with you about this listing",
    });
    return;
  }

  const result = await requestSale(listingId, sellerId, buyerId);
  if (result === "not_found") {
    res.status(404).json({ error: "Listing not found" });
    return;
  }
  if (result === "forbidden") {
    res.status(403).json({ error: "Only the seller can mark this listing as sold" });
    return;
  }
  if (result === "not_active") {
    res.status(409).json({ error: "Only an active listing can be marked as sold" });
    return;
  }
  if (result === "already_asked") {
    res.status(409).json({
      error: "You've already asked this buyer to confirm. Choose a different buyer.",
    });
    return;
  }

  sendToUser(buyerId, "sale:requested", { listingId, sellerId });
  res.status(201).json({ sale: result });
});

function respondRoute(response: "confirmed" | "declined") {
  return async (req: AuthenticatedRequest, res: Response) => {
    const listingId = paramId(req);
    await runSaleExpiry();

    const result = await respondToSale(listingId, req.user!.id, response);
    if (result === "not_found") {
      res.status(404).json({ error: "There is no sale waiting for your confirmation" });
      return;
    }
    if (result === "expired") {
      res.status(409).json({ error: "This sale request has expired" });
      return;
    }

    sendToUser(
      result.sellerId,
      response === "confirmed" ? "sale:confirmed" : "sale:declined",
      { listingId, buyerId: result.buyerId },
    );
    res.json({ sale: result });
  };
}

router.post("/:id/sale/confirm", requireAuth, respondRoute("confirmed"));
router.post("/:id/sale/decline", requireAuth, respondRoute("declined"));

export default router;
