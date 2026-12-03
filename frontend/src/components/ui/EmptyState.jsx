import Icon from "./Icon";
import styles from "./ui.module.css";

export default function EmptyState({ icon = "reels", title, children, action }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <Icon name={icon} size={34} strokeWidth={1.6} />
      </span>
      <h3>{title}</h3>
      {children ? <p>{children}</p> : null}
      {action}
    </div>
  );
}
