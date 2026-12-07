import { apiJson } from "../api/client";

export type ReviewRole = "buyer" | "seller";

export type RatingSummary = { count: number; average: number | null };

export type UserRatingStats = {
  asSeller: RatingSummary;
  asBuyer: RatingSummary;
  soldCount: number;
};

export type PublicReview = {
  id: string;
  role: ReviewRole;
  rating: number;
  comment: string | null;
  listingId: string | null;
  listingTitle: string;
  createdAt: string;
  reviewer: { id: string; name: string | null; avatarUrl: string | null };
};

export const REVIEWS_PAGE_SIZE = 10;

export async function fetchUserReviews(
  userId: string,
  role: ReviewRole,
  offset = 0,
): Promise<{ reviews: PublicReview[]; total: number }> {
  const params = new URLSearchParams({
    role,
    limit: String(REVIEWS_PAGE_SIZE),
    offset: String(offset),
  });
  return apiJson<{ reviews: PublicReview[]; total: number }>(
    `/reviews/user/${userId}?${params}`,
  );
}
