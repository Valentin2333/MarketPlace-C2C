import styles from "./Reviews.module.css";

export default function StarRating({ value }: { value: number }) {
  const rounded = Math.round(value);
  return (
    <span className={styles.stars} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          aria-hidden="true"
          className={n <= rounded ? styles.starOn : styles.starOff}
        >
          ★
        </span>
      ))}
    </span>
  );
}
