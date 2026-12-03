"use client";

import Link from "next/link";
import { useRef } from "react";

import { gsap, useGSAP } from "@/lib/gsap";
import Logo from "@/components/layout/Logo";
import { FloatingReels } from "@/components/three/Scenes";
import styles from "./auth.module.css";

/** Only allow same-site relative redirects. */
export function safeNext(value) {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/auth")
    ? value
    : "/";
}

export const GOOGLE_NEXT_KEY = "auth:next";

export function googleAuthUrl() {
  return process.env.NEXT_PUBLIC_GOOGLE_AUTH_URL || `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"}/api/auth/google`;
}

export function GoogleButton({ next, disabled }) {
  return (
    <button
      type="button"
      className={styles.google}
      disabled={disabled}
      onClick={() => {
        try {
          sessionStorage.setItem(GOOGLE_NEXT_KEY, next);
        } catch {
          /* storage unavailable */
        }
        window.location.href = googleAuthUrl();
      }}
    >
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      Continue with Google
    </button>
  );
}

export default function AuthLayout({ title, subtitle, children, footer }) {
  const rootRef = useRef(null);

  useGSAP(
    () => {
      gsap.from("[data-reveal]", { y: 26, opacity: 0, stagger: 0.07, duration: 0.9, delay: 0.1 });
      gsap.from("[data-hero-line]", { yPercent: 110, opacity: 0, stagger: 0.12, duration: 1.1, ease: "expo.out" });
    },
    { scope: rootRef }
  );

  return (
    <main className={styles.page} ref={rootRef}>
      <section className={styles.hero} aria-hidden>
        <div className={styles.heroScene}>
          <FloatingReels />
        </div>
        <div className={styles.heroCopy}>
          <h2>
            <span className={styles.line}>
              <span data-hero-line>Watch.</span>
            </span>
            <span className={styles.line}>
              <span data-hero-line>Create.</span>
            </span>
            <span className={styles.line}>
              <span data-hero-line className="gradient-text">
                Keep scrolling.
              </span>
            </span>
          </h2>
          <p data-reveal>Short videos from creators you&apos;ll love, picked just for you.</p>
        </div>
      </section>

      <section className={styles.panel}>
        <div className={styles.card}>
          <Link href="/" className={styles.logo} data-reveal>
            <Logo />
          </Link>
          <div className={styles.heading} data-reveal>
            <h1>{title}</h1>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          {children}
        </div>
        {footer ? (
          <div className={styles.footer} data-reveal>
            {footer}
          </div>
        ) : null}
      </section>
    </main>
  );
}
