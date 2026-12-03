"use client";

import { useRef } from "react";

import { gsap, useGSAP } from "@/lib/gsap";
import { dismissToast, useToasts } from "@/store/toastStore";
import styles from "./ui.module.css";

function Toast({ item }) {
  const ref = useRef(null);
  useGSAP(() => {
    gsap.from(ref.current, { y: 20, opacity: 0, scale: 0.95, duration: 0.45, ease: "back.out(1.7)" });
  });
  const tone = item.tone === "success" ? styles.toastSuccess : item.tone === "error" ? styles.toastError : "";
  return (
    <div ref={ref} className={`${styles.toast} ${tone}`} onClick={() => dismissToast(item.id)} role="status">
      {item.message}
    </div>
  );
}

export default function Toaster() {
  const toasts = useToasts();
  return (
    <div className={styles.toasts} aria-live="polite">
      {toasts.map((t) => (
        <Toast key={t.id} item={t} />
      ))}
    </div>
  );
}
