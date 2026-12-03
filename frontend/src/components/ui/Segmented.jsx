"use client";

import { useLayoutEffect, useRef } from "react";

import { gsap } from "@/lib/gsap";
import styles from "./ui.module.css";

/** Pill tabs with a GSAP-animated sliding indicator. */
export default function Segmented({ options, value, onChange, className = "" }) {
  const rootRef = useRef(null);
  const indicatorRef = useRef(null);
  const firstRef = useRef(true);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const active = root?.querySelector(`[data-value="${value}"]`);
    if (!active || !indicatorRef.current) return;
    const props = { x: active.offsetLeft, width: active.offsetWidth };
    if (firstRef.current) {
      gsap.set(indicatorRef.current, props);
      firstRef.current = false;
    } else {
      gsap.to(indicatorRef.current, { ...props, duration: 0.5, ease: "expo.out" });
    }
  }, [value, options.length]);

  return (
    <div ref={rootRef} className={`${styles.segmented} ${className}`} role="tablist">
      <span ref={indicatorRef} className={styles.segIndicator} />
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          data-value={opt.value}
          className={`${styles.segItem} ${value === opt.value ? styles.segActive : ""}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}
