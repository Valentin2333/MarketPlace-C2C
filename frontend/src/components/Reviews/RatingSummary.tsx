import type { RatingSummary as Summary } from "../../lib/reviews/reviewsApi";
import styles from "./Reviews.module.css";

export default function RatingSummary({ summary }: { summary: Summary }) {
  if (summary.count === 0 || summary.average === null) {
    return <span className={styles.noRating}>No reviews yet</span>;
  }
  return (
    <span className={styles.rating}>
      <span className={styles.ratingStar} aria-hidden="true">
        ★
      </span>
      <strong>{summary.average.toFixed(1)}</strong>
      <span className={styles.ratingCount}>
        ({summary.count} {summary.count === 1 ? "review" : "reviews"})
      </span>
    </span>
  );
}
