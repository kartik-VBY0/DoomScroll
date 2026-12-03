"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { gsap, useGSAP } from "@/lib/gsap";
import Icon from "./Icon";
import styles from "./ui.module.css";

/**
 * Centered dialog on desktop, bottom sheet on mobile. GSAP animates it in; closing
 * animates out before calling onClose.
 */
export default function Modal({ open, onClose, title, width = 420, children }) {
  const backdropRef = useRef(null);
  const panelRef = useRef(null);
  const closingRef = useRef(false);

  const isSheet = () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;

  useGSAP(
    () => {
      if (!open) return;
      closingRef.current = false;
      gsap.fromTo(backdropRef.current, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: "power2.out" });
      gsap.fromTo(
        panelRef.current,
        isSheet() ? { yPercent: 100 } : { y: 24, scale: 0.96, opacity: 0 },
        isSheet()
          ? { yPercent: 0, duration: 0.5, ease: "expo.out" }
          : { y: 0, scale: 1, opacity: 1, duration: 0.45, ease: "expo.out" }
      );
    },
    { dependencies: [open] }
  );

  const requestClose = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    gsap.to(backdropRef.current, { opacity: 0, duration: 0.2 });
    gsap.to(panelRef.current, {
      ...(isSheet() ? { yPercent: 100 } : { y: 16, scale: 0.97, opacity: 0 }),
      duration: 0.25,
      ease: "power2.in",
      onComplete: onClose,
    });
  };

  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  });
  // Stable handle for render-prop children; only ever invoked from event handlers.
  const [close] = useState(() => () => requestCloseRef.current());

  // Escape to close + lock page scroll while open (runs once per open/close).
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && requestCloseRef.current();
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={backdropRef}
      className={styles.backdrop}
      onMouseDown={(e) => e.target === e.currentTarget && requestClose()}
      data-no-swipe
    >
      <div
        ref={panelRef}
        className={styles.modal}
        style={{ "--modal-w": `${width}px` }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <span className={styles.handle} />
        {title ? (
          <header className={styles.modalHeader}>
            {title}
            <button type="button" className={styles.modalClose} onClick={requestClose} aria-label="Close">
              <Icon name="close" size={20} />
            </button>
          </header>
        ) : null}
        <div className={`${styles.modalBody} scroll-thin`}>
          {typeof children === "function" ? children({ close }) : children}
        </div>
      </div>
    </div>,
    document.body
  );
}

export function MenuList({ children }) {
  return <div className={styles.menuList}>{children}</div>;
}

export function MenuItem({ icon, danger, children, ...props }) {
  return (
    <button type="button" className={`${styles.menuItem} ${danger ? styles.menuDanger : ""}`} {...props}>
      {icon ? <Icon name={icon} size={22} /> : null}
      {children}
    </button>
  );
}
