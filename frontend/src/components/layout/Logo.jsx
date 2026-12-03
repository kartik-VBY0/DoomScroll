import Link from "next/link";
import styles from "./layout.module.css";

export function LogoMark({ size = 30 }) {
  return (
    <span className={styles.logoMark} style={{ width: size, height: size, borderRadius: size * 0.32 }}>
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="6" fill="none" stroke="#fff" strokeWidth="2.2" />
        <path d="M10 8.6v6.8l5.6-3.4z" fill="#fff" />
      </svg>
    </span>
  );
}

export default function Logo({ compact = false }) {
  return (
    <Link href="/" className={styles.logo} aria-label="doomscroll home">
      <LogoMark />
      {compact ? null : <span className={styles.wordmark}>doomscroll</span>}
    </Link>
  );
}
