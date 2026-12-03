import styles from "./ui.module.css";

/** User avatar with initial fallback and optional story-style gradient ring. */
export default function Avatar({ src, name, size = 32, ring = false, className = "" }) {
  const initial = (name || "?").replace(/^@/, "")[0]?.toUpperCase() || "?";
  const inner = (
    <span
      className={`${styles.avatar} ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(11, size * 0.4) }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- Cloudinary/Google URLs are pre-sized
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : (
        initial
      )}
    </span>
  );
  if (!ring) return inner;
  return (
    <span className={styles.ring}>
      <span className={styles.ringInner}>{inner}</span>
    </span>
  );
}
