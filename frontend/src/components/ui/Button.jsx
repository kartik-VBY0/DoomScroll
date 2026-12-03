import Link from "next/link";
import styles from "./ui.module.css";
import Spinner from "./Spinner";

export default function Button({
  variant = "secondary",
  size,
  block,
  pill,
  href,
  loading,
  children,
  className = "",
  ...props
}) {
  const cls = [
    styles.btn,
    styles[variant],
    size ? styles[size] : "",
    block ? styles.block : "",
    pill ? styles.pill : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (href) {
    return (
      <Link href={href} className={cls} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <button type="button" className={cls} disabled={loading || props.disabled} {...props}>
      {loading ? <Spinner size={16} /> : null}
      {children}
    </button>
  );
}
