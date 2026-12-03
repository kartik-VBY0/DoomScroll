import styles from "./ui.module.css";

export function Field({ label, hint, htmlFor, children }) {
  return (
    <div className={styles.field}>
      {label ? (
        <label className={styles.fieldLabel} htmlFor={htmlFor}>
          {label}
        </label>
      ) : null}
      {children}
      {hint ? <span className={styles.fieldHint}>{hint}</span> : null}
    </div>
  );
}

export function Input({ multiline, className = "", ...props }) {
  const Tag = multiline ? "textarea" : "input";
  return <Tag className={`${styles.input} ${className}`} {...props} />;
}
