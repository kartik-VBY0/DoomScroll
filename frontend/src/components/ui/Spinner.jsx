import styles from "./ui.module.css";

export default function Spinner({ size = 24, center = false }) {
  const el = <span className={styles.spinner} style={{ width: size, height: size }} role="status" aria-label="Loading" />;
  return center ? <div className={styles.center}>{el}</div> : el;
}
