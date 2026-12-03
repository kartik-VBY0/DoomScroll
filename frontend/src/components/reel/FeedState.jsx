import styles from "./feedState.module.css";

/** Full-height placeholder shown in place of the reels stage (loading / empty / error). */
export default function FeedState({ header, loading, children }) {
  return (
    <div className={styles.wrap}>
      {header ? <div className={styles.header}>{header}</div> : null}
      {loading ? (
        <div className={styles.skeleton}>
          <div className={styles.shimmer} />
          <div className={styles.skelInfo}>
            <span className={styles.skelAvatar} />
            <span className={styles.skelLine} style={{ width: "46%" }} />
          </div>
        </div>
      ) : (
        <div className={styles.card}>{children}</div>
      )}
    </div>
  );
}
