import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  fetchUserReviews,
  type PublicReview,
  type ReviewRole,
  type UserRatingStats,
} from "../../lib/reviews/reviewsApi";
import { formatDate } from "../../lib/format";
import Spinner from "../Spinner/Spinner";
import StarRating from "./StarRating";
import RatingSummary from "./RatingSummary";
import styles from "./Reviews.module.css";

type Props = { userId: string; stats: UserRatingStats };

type Page = {
  key: string;
  reviews: PublicReview[];
  total: number;
  error: boolean;
};

const TABS: { role: ReviewRole; label: string }[] = [
  { role: "seller", label: "As seller" },
  { role: "buyer", label: "As buyer" },
];

export default function UserReviews({ userId, stats }: Props) {
  const [role, setRole] = useState<ReviewRole>(() =>
    stats.asSeller.count === 0 && stats.asBuyer.count > 0 ? "buyer" : "seller",
  );
  const [page, setPage] = useState<Page | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const key = `${userId}:${role}`;
  const current = page?.key === key ? page : null;
  const loading = current === null;
  const reviews = current?.reviews ?? [];
  const total = current?.total ?? 0;
  const error = current?.error ?? false;

  useEffect(() => {
    let active = true;
    fetchUserReviews(userId, role)
      .then((result) => {
        if (active) setPage({ key, ...result, error: false });
      })
      .catch(() => {
        if (active) setPage({ key, reviews: [], total: 0, error: true });
      });
    return () => {
      active = false;
    };
  }, [userId, role, key]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const result = await fetchUserReviews(userId, role, reviews.length);
      setPage((prev) =>
        prev && prev.key === key
          ? {
              key,
              reviews: [...prev.reviews, ...result.reviews],
              total: result.total,
              error: false,
            }
          : prev,
      );
    } catch {
      setPage((prev) => (prev ? { ...prev, error: true } : prev));
    } finally {
      setLoadingMore(false);
    }
  };

  const summary = role === "seller" ? stats.asSeller : stats.asBuyer;

  return (
    <section className={styles.section}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>Reviews</h3>
        <RatingSummary summary={summary} />
      </div>

      <div className={styles.tabs} role="tablist">
        {TABS.map((tab) => {
          const count =
            tab.role === "seller" ? stats.asSeller.count : stats.asBuyer.count;
          return (
            <button
              key={tab.role}
              type="button"
              role="tab"
              aria-selected={role === tab.role}
              className={role === tab.role ? styles.tabActive : styles.tab}
              onClick={() => setRole(tab.role)}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className={styles.state}>
          <Spinner />
        </div>
      ) : error && reviews.length === 0 ? (
        <p className={styles.empty}>Could not load reviews.</p>
      ) : reviews.length === 0 ? (
        <p className={styles.empty}>
          {role === "seller"
            ? "No reviews as a seller yet."
            : "No reviews as a buyer yet."}
        </p>
      ) : (
        <ul className={styles.list}>
          {reviews.map((review) => (
            <li key={review.id} className={styles.item}>
              <div className={styles.itemHeader}>
                <Link
                  to={`/profile/${review.reviewer.id}`}
                  className={styles.reviewer}
                >
                  <span className={styles.reviewerAvatar}>
                    {review.reviewer.avatarUrl ? (
                      <img
                        src={review.reviewer.avatarUrl}
                        alt={review.reviewer.name ?? "Reviewer"}
                      />
                    ) : (
                      (review.reviewer.name ?? "?").slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <span className={styles.reviewerName}>
                    {review.reviewer.name || "Unnamed user"}
                  </span>
                </Link>
                <span className={styles.date}>
                  {formatDate(review.createdAt)}
                </span>
              </div>
              <StarRating value={review.rating} />
              {review.comment && (
                <p className={styles.comment}>{review.comment}</p>
              )}
              <p className={styles.listing}>
                {review.listingId ? (
                  <Link to={`/listings/${review.listingId}`}>
                    {review.listingTitle}
                  </Link>
                ) : (
                  review.listingTitle
                )}
              </p>
            </li>
          ))}
        </ul>
      )}

      {!loading && reviews.length < total && (
        <button
          type="button"
          className={styles.loadMore}
          onClick={loadMore}
          disabled={loadingMore}
        >
          {loadingMore ? "Loading…" : `Show more (${total - reviews.length})`}
        </button>
      )}
    </section>
  );
}
